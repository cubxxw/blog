import {safeURL} from './state.mjs';

// The café reader listens during capture. Let desktop and journal links
// reach the workspace handler before the full-page reader claims them.
export const desktopLinkSelector='[data-window-body] a[href], [data-desk-journal] :is(.nb-source,.nb-tail a)[href]';

export function browserBookmarks(products,origin){
 const seen=new Set();
 return (products||[]).flatMap(product=>{
  const url=safeURL(product.browserURL||product.url||product.github,origin);
  if(!url||seen.has(product.id))return [];
  seen.add(product.id);return [{...product,url,host:new URL(url).hostname,embed:product.embed===true}];
 });
}
export function browserDestination(value,bookmarks,origin,languageRoutes={}){
 const raw=String(value||'');
 if(/[\u0000-\u001f\\]/.test(raw))return {kind:'invalid'};
 const text=raw.trim();if(text.startsWith('//'))return {kind:'invalid'};if(!text)return {kind:'home',url:'',title:''};
 const input=/^[a-z][\w+.-]*:/i.test(text)||text.startsWith('/')?text:'https://'+text;
 let url=safeURL(input,origin);if(!url)return {kind:'invalid'};
 const target=new URL(url);
 const github=target.hostname==='github.com';
 // A shared host is not one project. Match only the repository's exact root.
 const project=bookmarks.find(p=>p.url===url)||bookmarks.find(p=>{
  if(github)return [p.github,p.url].some(repo=>repo &&
   safeURL(repo,origin)?.replace(/\/$/,'')===target.origin+target.pathname.replace(/\/$/,''));
  return new URL(p.url).origin===target.origin;
 });
 if(!github&&project?.browserURL&&target.pathname==='/'&&!target.search&&!target.hash)url=project.url;
 const local=target.origin===new URL(origin).origin;
 // Hugo's localized routes include the mount point on a subdirectory backup.
 const prefix=(languageRoutes.en||languageRoutes.zh||'').match(/^(\/(?:[^/]+\/)*?)(?:(?:zh|en)\/)?(?:space|projects)\/$/)?.[1];
 const path=local&&prefix&&target.pathname.startsWith(prefix)?target.pathname.slice(prefix.length-1):target.pathname;
 const recursive=(local||['cubxxw.com','www.cubxxw.com'].includes(target.hostname))&&/^(?:\/(?:zh|en))?\/(?:projects|space)(?:\/(?:index\.html?)?)?$/.test(path);
 // Keep sites with a no-framing policy on the local preview surface.
 const embeddable=local||(!project&&target.protocol==='https:')||project?.embed;
 return {kind:!recursive&&!github&&embeddable?'page':'external',url,title:project?.name||target.hostname,project,recursive};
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
