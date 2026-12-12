import {safeURL} from './state.mjs';

export function browserBookmarks(products,origin){
 const seen=new Set();
 return (products||[]).flatMap(product=>{
  const url=safeURL(product.url||product.github,origin);
  if(!url||seen.has(product.id))return [];
  seen.add(product.id);return [{...product,url,host:new URL(url).hostname,embed:product.embed===true}];
 });
}
export function browserDestination(value,bookmarks,origin){
 const raw=String(value||'');
 if(/[\u0000-\u001f\\]/.test(raw)||raw.startsWith('//'))return {kind:'invalid'};
 const text=raw.trim();if(!text)return {kind:'home',url:'',title:''};
 const input=/^[a-z][\w+.-]*:/i.test(text)||text.startsWith('/')?text:'https://'+text;
 const url=safeURL(input,origin);if(!url)return {kind:'invalid'};
 const target=new URL(url),project=bookmarks.find(p=>new URL(p.url).origin===target.origin);
 const local=target.origin===new URL(origin).origin;
 const recursive=local&&/^(?:\/(?:zh|en))?\/projects(?:\/|$)/.test(target.pathname);
 return {kind:!recursive&&(local||project?.embed)?'page':'external',url,title:project?.name||target.hostname,project};
}
// Keep the return point on the individual visit. Two visits to the same
// address can have different scroll positions. Nothing is written to storage.
export function createBrowserHistory(initial=''){
 const entry=url=>({url,scrollTop:0,focusURL:'',title:''});
 let entries=[entry(initial)],index=0;
 const current=()=>entries[index].url;
 return {
  current,entry:(offset=0)=>entries[index+offset],canBack:()=>index>0,canForward:()=>index<entries.length-1,
  visit(url){
   if(url!==current()){
    entries=entries.slice(0,index+1);entries.push(entry(url));
    if(entries.length>40)entries.shift();
    index=entries.length-1;
   }
   return current();
  },
  // A canonical redirect belongs to the requested page. An extra history
  // step would send Back straight into the redirect again.
  replace(url){if(url!==current())entries[index]=entry(url);return current();},
  back(){index=Math.max(0,index-1);return current();},
  forward(){index=Math.min(entries.length-1,index+1);return current();}
 };
}
