export async function mockPrefix(subject) {
  if(typeof subject!=="string" || !subject || subject.length>256)return null;
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(subject));
  return "qa-"+Array.from(new Uint8Array(bytes).slice(0,12),b=>b.toString(16).padStart(2,"0")).join("");
}
export function validMockEmail(email,prefix) {
  if(!prefix || typeof email!=="string" || !email.startsWith(prefix+"-"))return false;
  return /^[a-z0-9-]{1,60}@example\.invalid$/.test(email);
}
export function checkVerificationLink(url,rows) {
  return rows.some(row=>{try{const u=new URL(row.link);return u.origin===url.origin && u.pathname===url.pathname && u.searchParams.get("token")===url.searchParams.get("token")}catch{return false}});
}
