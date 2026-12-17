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

/* Published gallery: public read-only access; R2 remains private. */
async function handleGallery(request,env,url){
 if(!["GET","HEAD"].includes(request.method))return jsonResponse({error:"method_not_allowed"},405);
 if(!env.GALLERY_DB||!env.GALLERY_MEDIA)return jsonResponse({error:"gallery_bindings_missing"},503);
 const db=env.GALLERY_DB,bucket=env.GALLERY_MEDIA;
 try{
 if(url.pathname==="/api/gallery/albums"){
 const {results}=await db.prepare("SELECT id,payload FROM gallery_albums WHERE status='published' ORDER BY updated_at DESC").all();
 const albums=results.map(x=>({...JSON.parse(x.payload),id:x.id}));for(const a of albums)for(const m of a.media)delete m.assetId;
 const response=jsonResponse(albums);return request.method==="HEAD"?new Response(null,{status:200,headers:response.headers}):response;
 }
 const id=url.pathname.match(/^\/api\/gallery\/media\/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/)?.[1];
 if(!id)return jsonResponse({error:"not_found"},404);
 const asset=await db.prepare("SELECT mime,bytes FROM gallery_assets WHERE id=? AND EXISTS (SELECT 1 FROM gallery_albums AS a,json_each(a.payload,'$.media') AS m WHERE a.status='published' AND json_extract(m.value,'$.assetId')=?)").bind(id,id).first();
 if(!asset||!["image/jpeg","image/png","image/webp","video/mp4","video/webm"].includes(asset.mime))return jsonResponse({error:"not_found"},404);
 const size=Number(asset.bytes),range=request.headers.get("Range");let offset=0,length=size,partial=false;
 if(!Number.isSafeInteger(size)||size<=0)return jsonResponse({error:"not_found"},404);
 if(range&&request.method==="GET"){const match=range.match(/^bytes=(\d*)-(\d*)$/);let valid=!!match;
 if(valid){const [,start,end]=match;if(!start&&!end)valid=false;else if(!start){const suffix=Number(end);valid=Number.isSafeInteger(suffix)&&suffix>0;offset=Math.max(0,size-suffix);length=size-offset}else{offset=Number(start);const last=end?Math.min(Number(end),size-1):size-1;valid=Number.isSafeInteger(offset)&&Number.isSafeInteger(last)&&offset<size&&last>=offset;length=last-offset+1}}
 if(!valid)return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+size,"Cache-Control":"no-store"}});
 partial=true}
 const headers=new Headers({"Content-Type":asset.mime,"Content-Length":String(length),"Accept-Ranges":"bytes","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Content-Disposition":"inline","Cross-Origin-Resource-Policy":"same-origin"});
 if(partial)headers.set("Content-Range","bytes "+offset+"-"+(offset+length-1)+"/"+size);
 if(request.method==="HEAD")return new Response(null,{status:200,headers});
 const object=await bucket.get(id,partial?{range:{offset,length}}:undefined);
 if(!object)return jsonResponse({error:"not_found"},404);
 return new Response(object.body,{status:partial?206:200,headers});
 }catch{return jsonResponse({error:"gallery_unavailable"},503)}
}

export default {
 async fetch(request,env){
  const url=new URL(request.url);
  if(url.hostname!=="www.sssrobotics.com"||!url.pathname.startsWith("/api/gallery/"))return jsonResponse({error:"not_found"},404);
  return handleGallery(request,env,url);
 }
};
