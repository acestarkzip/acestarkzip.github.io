const UUID="[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const post=new RegExp("^/api/community/posts/"+UUID+"$","i");
const comment=new RegExp("^/api/community/posts/"+UUID+"/comments$","i");
const like=new RegExp("^/api/community/posts/"+UUID+"/like$","i");
export function communityRoute(path,method){
 if(path==="/api/community/posts")return ["GET","POST"].includes(method);
 if(post.test(path))return method==="GET";
 if(comment.test(path))return method==="POST";
 if(like.test(path))return ["PUT","DELETE"].includes(method);
 if(path==="/api/community/bookmarks")return ["GET","POST","DELETE"].includes(method);
 if(path==="/api/members/activity")return method==="GET";
 return false;
}
