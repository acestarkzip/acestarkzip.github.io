function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders
    }
  });
}

/* Published gallery: public read-only access; R2 remains private.
   Photos: visitors only ever receive watermarked public copies (R2 keys under public/, generated in the
   admin centre). Original photo bytes are never sent from this Worker; there is no public original URL.
   Videos are unchanged (served as uploaded, with Range support). */
const PROTECT_DEFAULT = { enabled: true, contextmenu: true, longpress: true, drag: true, hotlink: true };
const SITE_HOSTS = new Set(["www.sssrobotics.com", "sssrobotics.com"]);
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const ALBUMS_TTL = 60; // published-album list: browser + edge copy for 60 s, then refreshed in the background
const VIDEO_TTL = 86400; // browser cache for video bytes (Range requests re-use it on replay / revisit)
const EDGE_TTL = 86400; // edge copy of a watermarked image; every hit is re-authorised against D1 (unpublish/delete take effect immediately)
const RATE = { windowMs: 60000, max: 600 }; // per IP per isolate (best effort; pair with a Cloudflare WAF rule)
const hits = new Map();
const protectCaches = new WeakMap(); // per D1 binding

async function protectConfig(db) {
  const cached = protectCaches.get(db);
  if (cached && cached.expires > Date.now()) return cached.value;
  let value = { ...PROTECT_DEFAULT };
  try {
    const row = await db.prepare("SELECT settings FROM gallery_settings WHERE scope='global' AND scope_id=''").first();
    const p = row ? JSON.parse(row.settings).protect : null;
    if (p && typeof p === "object") for (const k of Object.keys(PROTECT_DEFAULT)) if (typeof p[k] === "boolean") value[k] = p[k];
  } catch {}
  protectCaches.set(db, { value, expires: Date.now() + 60000 });
  return value;
}
async function variantMap(db) {
  try {
    const { results } = await db.prepare("SELECT asset_id,variant,fingerprint FROM gallery_public_variants").all();
    const map = new Map();
    for (const r of results) (map.get(r.asset_id) || map.set(r.asset_id, {}).get(r.asset_id))[r.variant] = r.fingerprint;
    return map;
  } catch { return new Map(); } // migration not applied yet: photos stay hidden (never fall back to originals)
}
async function excludedAssets(db) {
  /* Photos the admin marked "exclude" (third-party / educational material): shown with a rights note, never claimed as SSS Robotics content. */
  try {
    const { results } = await db.prepare("SELECT scope_id FROM gallery_settings WHERE scope='asset' AND json_extract(settings,'$.mode')='exclude'").all();
    return new Set(results.map((r) => r.scope_id));
  } catch { return new Set(); }
}
const publicURL = (id, variant, fp) => "/api/gallery/media/" + id + "?" + (variant === "thumb" ? "variant=thumb&" : "") + "v=" + encodeURIComponent(fp);

function hotlinked(request) {
  if (request.headers.get("Sec-Fetch-Site") === "cross-site") return true;
  const ref = request.headers.get("Referer");
  if (!ref) return false; // direct visits and privacy-stripped referrers stay allowed
  try { return !SITE_HOSTS.has(new URL(ref).hostname); } catch { return true; }
}
function limited(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown", now = Date.now();
  let h = hits.get(ip);
  if (!h || h.reset <= now) { h = { n: 0, reset: now + RATE.windowMs }; hits.set(ip, h); }
  h.n++;
  if (hits.size > 5000) for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
  return h.n > RATE.max;
}

async function handleGallery(request,env,url,ctx){
 if(!["GET","HEAD"].includes(request.method))return jsonResponse({error:"method_not_allowed"},405);
 if(!env.GALLERY_DB||!env.GALLERY_MEDIA)return jsonResponse({error:"gallery_bindings_missing"},503);
 const db=env.GALLERY_DB,bucket=env.GALLERY_MEDIA;
 try{
 if(url.pathname==="/api/gallery/projects"){
 const {results}=await db.prepare("SELECT payload,added_at FROM project_items ORDER BY added_at DESC").all();
 return jsonResponse(results.map(row=>({...JSON.parse(row.payload),addedAt:row.added_at}))); 
 }
 if(url.pathname==="/api/gallery/albums"){
 /* Edge copy keyed on the path only (query strings ignored), so every visitor shares one D1 read per minute. */
 const listCache=typeof caches!=="undefined"?caches.default:null,listKey=new Request(url.origin+"/api/gallery/albums");
 if(listCache&&request.method==="GET"){const hit=await listCache.match(listKey);if(hit)return hit}
 const [{results},variants,thirdParty]=await Promise.all([db.prepare("SELECT id,payload FROM gallery_albums WHERE status='published' ORDER BY updated_at DESC").all(),variantMap(db),excludedAssets(db)]);
 const albums=results.map(x=>({...JSON.parse(x.payload),id:x.id}));
 for(const a of albums){
  const coverId=typeof a.cover==="string"?a.cover.match(/^\/api\/gallery\/media\/([a-f0-9-]{36})$/)?.[1]:null;
  a.media=a.media.filter(m=>{
   if(m.type==="video"){const pv=variants.get(m.assetId)?.thumb;if(pv)m.poster=publicURL(m.assetId,"thumb",pv);delete m.assetId;return true}
   if(m.type!=="photo"){delete m.assetId;return true}
   const v=variants.get(m.assetId);if(!v?.display)return false; // no watermarked copy yet: hide rather than expose the original
   if(thirdParty.has(m.assetId))m.thirdParty=true;m.src=publicURL(m.assetId,"display",v.display);m.thumb=v.thumb?publicURL(m.assetId,"thumb",v.thumb):m.src;delete m.assetId;return true});
  const cv=coverId&&variants.get(coverId);
  if(coverId){if(cv?.display)a.cover=cv.thumb?publicURL(coverId,"thumb",cv.thumb):publicURL(coverId,"display",cv.display);else delete a.cover}
 }
 const response=jsonResponse(albums,200,{"Cache-Control":"public, max-age="+ALBUMS_TTL+", stale-while-revalidate=300"});
 if(listCache&&request.method==="GET"){const put=listCache.put(listKey,response.clone()).catch(()=>{});ctx?.waitUntil?ctx.waitUntil(put):await put}
 return request.method==="HEAD"?new Response(null,{status:200,headers:response.headers}):response;
 }
 if(url.pathname==="/api/gallery/config"){
  const protect=await protectConfig(db);
  return jsonResponse({protect,originals:"private",watermark:"composited"},200,{"Cache-Control":"public, max-age=60"});
 }
 const id=url.pathname.match(/^\/api\/gallery\/media\/([a-f0-9-]{36})$/)?.[1];
 if(!id||!UUID.test(id))return jsonResponse({error:"not_found"},404);
 if(limited(request))return jsonResponse({error:"rate_limited"},429,{"Retry-After":"60"});
 const variant=url.searchParams.get("variant")==="thumb"?"thumb":"display",v=url.searchParams.get("v")||"";
 /* Fast path: an immutable edge copy of a watermarked image (never an original). */
 const cache=typeof caches!=="undefined"?caches.default:null;
 const cacheKey=v?new Request(url.origin+"/api/gallery/media/"+id+"?variant="+variant+"&v="+encodeURIComponent(v)):null;
 const asset=await db.prepare("SELECT mime,bytes FROM gallery_assets WHERE id=? AND EXISTS (SELECT 1 FROM gallery_albums AS a,json_each(a.payload,'$.media') AS m WHERE a.status='published' AND json_extract(m.value,'$.assetId')=?)").bind(id,id).first();
 if(!asset||!["image/jpeg","image/png","image/webp","video/mp4","video/webm"].includes(asset.mime))return jsonResponse({error:"not_found"},404);
 /* A video's "thumb" variant is its watermarked poster frame: served exactly like a photo variant. */
 const still=asset.mime.startsWith("image/")||(asset.mime.startsWith("video/")&&variant==="thumb");
 if(still&&cache&&cacheKey&&request.method==="GET"){
  /* Authorisation (published album) is checked above on every request, so a cached copy is never served after unpublish/delete. */
  if((await protectConfig(db)).hotlink&&hotlinked(request))return jsonResponse({error:"hotlink_blocked"},403);
  const hit=await cache.match(cacheKey);if(hit)return withClientCache(hit);
 }
 if(still)return servePhoto(request,db,bucket,id,variant,v,cache,cacheKey,ctx);
 const size=Number(asset.bytes),range=request.headers.get("Range");let offset=0,length=size,partial=false;
 if(!Number.isSafeInteger(size)||size<=0)return jsonResponse({error:"not_found"},404);
 if(range&&request.method==="GET"){const match=range.match(/^bytes=(\d*)-(\d*)$/);let valid=!!match;
 if(valid){const [,start,end]=match;if(!start&&!end)valid=false;else if(!start){const suffix=Number(end);valid=Number.isSafeInteger(suffix)&&suffix>0;offset=Math.max(0,size-suffix);length=size-offset}else{offset=Number(start);const last=end?Math.min(Number(end),size-1):size-1;valid=Number.isSafeInteger(offset)&&Number.isSafeInteger(last)&&offset<size&&last>=offset;length=last-offset+1}}
 if(!valid)return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+size,"Cache-Control":"no-store"}});
 partial=true}
 const headers=new Headers({"Content-Type":asset.mime,"Content-Length":String(length),"Accept-Ranges":"bytes","Cache-Control":"private, max-age="+VIDEO_TTL,"X-Content-Type-Options":"nosniff","Content-Disposition":"inline","Cross-Origin-Resource-Policy":"same-origin"});
 if(partial)headers.set("Content-Range","bytes "+offset+"-"+(offset+length-1)+"/"+size);
 if(request.method==="HEAD")return new Response(null,{status:200,headers});
 const object=await bucket.get(id,partial?{range:{offset,length}}:undefined);
 if(!object)return jsonResponse({error:"not_found"},404);
 return new Response(object.body,{status:partial?206:200,headers});
 }catch{return jsonResponse({error:"gallery_unavailable"},503)}
}

function withClientCache(response){
 const r=new Response(response.body,response);r.headers.set("Cache-Control","private, max-age=31536000, immutable");return r;
}
async function servePhoto(request,db,bucket,id,variant,v,cache,cacheKey,ctx){
 if((await protectConfig(db)).hotlink&&hotlinked(request))return jsonResponse({error:"hotlink_blocked"},403);
 const row=await db.prepare("SELECT r2_key,mime,bytes,fingerprint FROM gallery_public_variants WHERE asset_id=? AND variant=?").bind(id,variant).first().catch(()=>null);
 /* Only public/ keys are ever read here; the original object (key = asset id) is unreachable. */
 if(!row||typeof row.r2_key!=="string"||!row.r2_key.startsWith("public/"))return jsonResponse({error:"not_found"},404);
 const current=v===row.fingerprint;
 const headers=new Headers({"Content-Type":row.mime,"Content-Length":String(row.bytes),"Cache-Control":current?"private, max-age=31536000, immutable":"private, max-age=300","X-Content-Type-Options":"nosniff","Content-Disposition":'inline; filename="sssrobotics-'+id.slice(0,8)+"-"+variant+(row.mime==="image/webp"?".webp":".jpg")+'"',"Cross-Origin-Resource-Policy":"same-origin","ETag":'"'+row.fingerprint+"-"+variant+'"'});
 if(request.method==="HEAD")return new Response(null,{status:200,headers});
 const object=await bucket.get(row.r2_key);
 if(!object)return jsonResponse({error:"not_found"},404);
 const response=new Response(object.body,{status:200,headers});
 if(cache&&cacheKey&&current){const edge=response.clone();const h=new Headers(edge.headers);h.set("Cache-Control","public, max-age="+EDGE_TTL);const put=cache.put(cacheKey,new Response(edge.body,{status:200,headers:h})).catch(()=>{});ctx?.waitUntil?ctx.waitUntil(put):await put}
 return response;
}

export default {
 async fetch(request,env,ctx){
  const url=new URL(request.url);
  if(url.hostname!=="www.sssrobotics.com"||!url.pathname.startsWith("/api/gallery/"))return jsonResponse({error:"not_found"},404);
  return handleGallery(request,env,url,ctx);
 }
};
