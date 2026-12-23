import {readFile, writeFile, readdir} from 'node:fs/promises';
import {join} from 'node:path';
function deriveArchiveCss(source) {
  const scopes=["hero","focus-card","focus-section","focus-grid","focus-icon","project-card","project-grid","project-heading","about-strip","future-card","future-section","en-hero","en-domain","en-project","en-library","en-article-card","en-contact","archive-blog-section","blog-section","blog-discovery"];
  const excluded=new Set();let removedRules=0;
  // Scan CSS boundaries, ignoring delimiters inside comments, strings, escapes,
  // function arguments and attribute selectors. Preserve every retained rule byte-for-byte.
  function scan(s,start,targets) {
    let paren=0,bracket=0;
    for(let i=start;i<s.length;i++){
      const ch=s[i];
      if(ch==="/"&&s[i+1]==="*"){const end=s.indexOf("*/",i+2);if(end<0)throw Error("Unclosed CSS comment");i=end+1;continue;}
      if(ch==="'"||ch==='"'){let end=i+1;for(;end<s.length;end++){if(s[end]==="\\"){end++;continue}if(s[end]===ch)break;}if(end>=s.length)throw Error("Unclosed CSS string");i=end;continue;}
      if(ch==="\\"){i++;continue}
      if(ch==="(")paren++;else if(ch===")")paren--;else if(ch==="[")bracket++;else if(ch==="]")bracket--;
      if(paren<0||bracket<0)throw Error("Unbalanced CSS delimiters");
      if(!paren&&!bracket&&targets.includes(ch))return i;
    }
    if(paren||bracket)throw Error("Unbalanced CSS delimiters");
    return s.length;
  }
  function selectors(s){const out=[];let pos=0;while(pos<s.length){let end=scan(s,pos,",");out.push(s.slice(pos,end).trim());pos=end+1;}return out;}
  function anchor(s){const name=s.match(/^\.([A-Za-z_][A-Za-z0-9_-]*)/)?.[1];return name&&scopes.some(p=>name===p||name.startsWith(p+"-"))?name:null;}
  function walk(s){
    let out="",pos=0;
    while(pos<s.length){
      let start=pos;
      while(start<s.length){if(/\s/.test(s[start])){start++;continue}if(s.startsWith("/*",start)){const end=s.indexOf("*/",start+2);if(end<0)throw Error("Unclosed CSS comment");start=end+2;continue}break;}
      if(start===s.length){out+=s.slice(pos);break}
      const d=scan(s,start,"{;}");
      if(d===s.length){out+=s.slice(pos);break}
      if(s[d]==="}")throw Error("Unexpected closing brace");
      if(s[d]===";"){out+=s.slice(pos,d+1);pos=d+1;continue}
      let depth=1,end=d+1;
      while(depth){const k=scan(s,end,"{}");if(k>=s.length)throw Error("Unclosed CSS block");depth+=s[k]==="{"?1:-1;end=k+1;}
      const head=s.slice(start,d).trim();
      if(/^@(media|supports|layer|container|document)\b/i.test(head)){
        out+=s.slice(pos,d+1)+walk(s.slice(d+1,end-1))+"}";
      }else if(!head.startsWith("@")){
        const parts=selectors(head),names=parts.map(anchor);
        if(parts.length&&names.every(Boolean)){names.forEach(n=>excluded.add(n));removedRules++;}
        else out+=s.slice(pos,end);
      }else out+=s.slice(pos,end);
      pos=end;
    }
    return out;
  }
  return {css:"/* Generated from css/style.css; only positively scoped homepage/list rules omitted. */\n"+walk(source),excludedClasses:[...excluded].sort(),removedRules};
}
const source=await readFile('css/style.css','utf8');
const result=deriveArchiveCss(source);
const manifest=JSON.stringify({excludedClasses:result.excludedClasses,removedRules:result.removedRules},null,2)+'\n';
const files=[['css/archive-reading.css',result.css],['scripts/archive-css-excluded-classes.json',manifest]];
if(process.argv.includes('--check')){const normalize=s=>s.replace(/\r\n/g,'\n');for(const [file,content] of files)if(normalize(await readFile(file,'utf8'))!==normalize(content))throw Error('Archive stylesheet is stale: '+file);}
else for(const [file,content] of files)await writeFile(file,content);
// All static article DOM class tokens must be outside the removed scopes.
for(const root of ['archive','en/archive']){
 for(const entry of await readdir(root,{withFileTypes:true})){
  if(!entry.isDirectory())continue;
  const path=join(root,entry.name,'index.html');let html;try{html=await readFile(path,'utf8')}catch(e){if(e.code==='ENOENT')continue;throw e}
  if(!/<body[^>]*class="[^"]*post-page/.test(html))continue;
  const classes=new Set();for(const m of html.matchAll(/<[^>]+\bclass\s*=\s*["']([^"']+)["'][^>]*>/g))for(const name of m[1].split(/\s+/))classes.add(name);
  for(const name of result.excludedClasses)if(classes.has(name))throw Error('Archive CSS scope collision: '+path+' '+name);
 }
}
console.log('Archive CSS: '+source.length+' → '+result.css.length+' chars, '+result.removedRules+' positively scoped rules omitted');
