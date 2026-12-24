// Remove Notion exports that no published article uses any more.
// The exporter never deletes old files, so every renamed Notion page left a full copy (text + original images) behind.
// Source of truth: TIL/blog-index.json (published) and archive-publication-policy.json (retired articles).
// Old ?file= links keep working through TIL/legacy-paths.json, which js/post.js reads.
// Usage: node scripts/prune-til.mjs [--check]
import {readFile,writeFile,readdir,rm} from 'node:fs/promises';
import {join,sep} from 'node:path';
const check=process.argv.includes('--check'),LEGACY='TIL/legacy-paths.json';
const json=async(f,fallback)=>{try{return JSON.parse(await readFile(f,'utf8'));}catch(e){if(fallback!==undefined&&e.code==='ENOENT')return fallback;throw e;}};
const id=v=>String(v||'').replace(/-/g,'').toLowerCase();

const {posts}=await json('TIL/blog-index.json');
if(!Array.isArray(posts)||!posts.length)throw Error('TIL/blog-index.json has no posts: nothing was changed');
const published=new Set(posts.map(p=>p.path)),slugById=new Map(posts.filter(p=>p.notion_page_id).map(p=>[id(p.notion_page_id),p.seo_slug]));
const policy=(await json('archive-publication-policy.json')).excluded_notion_pages||{};
for(const [page,rule] of Object.entries(policy))slugById.set(id(page),rule.replacement_slug);

const markdown=[],folders=[];
const walk=async dir=>{for(const e of await readdir(dir,{withFileTypes:true})){
  const path=join(dir,e.name).split(sep).join('/');
  if(e.isDirectory()){if(e.name.endsWith('_assets'))folders.push(path);else await walk(path);}
  else if(e.name.toLowerCase().endsWith('.md'))markdown.push(path);
}};
await walk('TIL');
const missing=[...published].filter(p=>!markdown.includes(p));
if(missing.length)throw Error('Published source files are missing, stopping: '+missing.join(', '));

const staleText=markdown.filter(p=>!published.has(p)),staleFolders=folders.filter(p=>!published.has(p.replace(/_assets$/,'.md')));
const legacy=await json(LEGACY,{});
for(const path of staleText){
  const page=(await readFile(path,'utf8')).match(/<!--\s*notion-page-id:\s*([0-9a-f-]{32,36})\s*-->/i);
  // An empty value means the note was never published or was withdrawn: js/post.js opens the archive list instead.
  legacy[path]=(page&&slugById.get(id(page[1])))||'';
}
if(check){
  if(staleText.length||staleFolders.length){
    console.error(`Unused Notion exports: ${staleText.length} notes, ${staleFolders.length} image folders\nRun node scripts/prune-til.mjs`);process.exit(1);
  }
  console.log(`TIL is clean (${published.size} published notes, ${folders.length} image folders)`);
}else{
  // Save the redirects before deleting the files they are built from.
  if(staleText.length)await writeFile(LEGACY,JSON.stringify(Object.fromEntries(Object.entries(legacy).sort(([a],[b])=>a<b?-1:1)),null,1)+'\n');
  for(const path of [...staleText,...staleFolders])await rm(path,{recursive:true});
  console.log(`Removed ${staleText.length} notes and ${staleFolders.length} image folders; ${Object.keys(legacy).length} old links mapped`);
}
