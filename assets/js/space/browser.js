import {safeURL} from './state.mjs';
import {browserBookmarks,browserDestination,createBrowserHistory} from './browser-state.mjs';
import {bindCollectionKeys} from './finder-navigation.js';

const paths={
 back:'M15 5l-7 7 7 7', forward:'M9 5l7 7-7 7',
 home:'M3 10l9-7 9 7M5 9v11h5v-6h4v6h5V9',
 reload:'M20 10a8 8 0 1 0-1.3 6.4M20 4v6h-6',
 go:'M4 12h15m-6-6 6 6-6 6',
 external:'M13 4h7v7m0-7L10 14m-1-9H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-4'
};
const icon=name=>`<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;

// History API writes by article filters and heading links do not fire load
// or hashchange. Observe only the currently loaded, same-origin child.
function observeEntryChanges(view,signal,changed){
 const options={signal};
 view.addEventListener('hashchange',()=>changed('hash'),options);
 view.addEventListener('popstate',()=>changed('traverse'),options);
 if(view.navigation?.addEventListener){
  view.navigation.addEventListener('currententrychange',event=>changed(event.navigationType),options);
  return;
 }
 // Legacy engines lack currententrychange. Leave the prototype and the
 // host page alone and undo our own wrappers when this document goes away.
 const local=view.history;
 for(const method of ['pushState','replaceState']){
  const original=local[method],descriptor=Object.getOwnPropertyDescriptor(local,method);
  const wrapped=function(...args){
   const result=original.apply(this,args);
   if(!signal.aborted)changed(method==='pushState'?'push':'replace');
   return result;
  };
  try{Object.defineProperty(local,method,{configurable:true,writable:true,value:wrapped});}
  catch{continue;}
  signal.addEventListener('abort',()=>{
   if(local[method]!==wrapped)return;
   if(descriptor)Object.defineProperty(local,method,descriptor);else delete local[method];
  },{once:true});
 }
}

function restoreScroll(child,top){
 const scroller=child.scrollingElement;
 if(!scroller)return;
 // Interrupt an unfinished smooth heading jump before restoring a visit.
 if(scroller.scrollTo)scroller.scrollTo({top,behavior:'instant'});
 else scroller.scrollTop=top;
}

// Both the browser and the smaller project view use the same frame policy.
export function websiteFrame(document,url,title){
 const frame=document.createElement('iframe');
 frame.title=title;
 frame.setAttribute('sandbox','allow-scripts allow-forms allow-same-origin');
 frame.referrerPolicy='no-referrer';
 frame.setAttribute('allow',"autoplay 'none'; camera 'none'; microphone 'none'; geolocation 'none'");
 frame.src=url;
 return frame;
}

export function mountBrowser({host,catalog,escapeHTML:html,payload=''}){
 const document=host.ownerDocument,window=document.defaultView,origin=window.location.origin;
 const zh=catalog.language==='zh',t=(cn,en)=>zh?cn:en,abort=new window.AbortController();
 const bookmarks=browserBookmarks(catalog.products,origin),history=createBrowserHistory();
 const resolveDestination=value=>browserDestination(value,bookmarks,origin,catalog.languageRoutes);
 const listen=(node,type,fn)=>node.addEventListener(type,fn,{signal:abort.signal});
 const button=(name,label)=>`<button type="button" data-browser-${name} aria-label="${label}" title="${label}">${icon(name)}</button>`;
 host.innerHTML=`<section class="space-browser" data-space-browser>
  <header class="space-browser__chrome">
   <div class="space-browser__navigation">
    ${button('back',t('返回上个站点','Previous site'))}
    ${button('forward',t('前往下个站点','Next site'))}
    ${button('home',t('浏览器主页','Browser home'))}
    ${button('reload',t('重新打开站点','Reload website'))}
   </div>
   <form data-browser-form class="space-browser__address">
    <label><span class="space-sr-only">${t('网址','Website address')}</span>
     <input data-browser-address type="text" inputmode="url" enterkeyhint="go" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="2048" placeholder="${t('输入网址，或从主页选一个站点','Enter an address, or choose a website')}">
    </label>
    <button type="submit" aria-label="${t('访问网址','Go to address')}">${icon('go')}</button>
   </form>
   <a data-browser-external target="_blank" rel="noopener noreferrer" aria-label="${t('在新标签页打开当前网站','Open this website in a new tab')}" title="${t('在新标签页打开','Open in a new tab')}" hidden>${icon('external')}</a>
  </header>
  <div class="space-browser__content" data-browser-content tabindex="-1"></div>
  <p class="space-browser__status" data-browser-status role="status"></p>
 </section>`;
 const shell=host.querySelector('[data-space-browser]'),content=host.querySelector('[data-browser-content]'),address=host.querySelector('[data-browser-address]');
 const status=host.querySelector('[data-browser-status]'),external=host.querySelector('[data-browser-external]');
 const back=host.querySelector('[data-browser-back]'),forward=host.querySelector('[data-browser-forward]'),reload=host.querySelector('[data-browser-reload]');
 let frameEvents=null,loadingTimer=0,pageStatus='',editing=false,restoreAnchor=null;
 bindCollectionKeys(content,'[data-browser-bookmark]',{
  grid:true,signal:abort.signal,label:link=>link.querySelector('.space-browser-bookmark__name').textContent
 });

 function sync(){
  back.disabled=!history.canBack();forward.disabled=!history.canForward();
  for(const [control,offset] of [[back,-1],[forward,1]]){
   const title=history.entry(offset)?.title;
   control.title=control.getAttribute('aria-label')+(title?' · '+title:'');
  }
  reload.disabled=shell.dataset.browserView!=='page';
 }
 function loading(value){
  clearTimeout(loadingTimer);
  shell.dataset.browserLoading=String(value);
  content.setAttribute('aria-busy',String(value));
 }
 function setStatus(message){
  pageStatus=message;
  if(!address.hasAttribute('aria-invalid'))status.textContent=message;
 }
 function clearError(){
  address.removeAttribute('aria-invalid');
  if(status.textContent!==pageStatus)status.textContent=pageStatus;
 }
 function resetAddress(){
  address.value=history.current();
  editing=false;clearError();
 }
 function rememberHome(link){
  if(shell.dataset.browserView!=='home')return;
  const entry=history.entry();
  entry.scrollTop=content.scrollTop;
  const selected=link||content.querySelector('[data-browser-visit]:focus');
  if(selected)entry.focusURL=selected.href;
 }
 function home(){
  shell.dataset.browserView='home';external.hidden=true;external.removeAttribute('href');
  setStatus(t('我的站点与作品','My websites and projects'));
  content.innerHTML=`<div class="space-browser-home" data-browser-start><header><h2>${t('做过的东西，常去的地方。','Things I make. Places I return to.')}</h2><p>${t('写作、阅读、旅行，还有一些正在做的产品。','Writing, reading, travel, and a few things in progress.')}</p></header>
   <nav class="space-browser-home__places" aria-label="${t('博客与生活','Writing and life')}"><a href="${zh?'/zh/':'/'}" data-browser-visit>${t('博客首页','Blog')}</a><a href="${zh?'/zh/articles/':'/articles/'}" data-browser-visit>${t('文章','Writing')}</a><a href="${zh?'/zh/travel/':'/travel/'}" data-browser-visit>${t('旅途','Travel')}</a><button type="button" data-open="products" data-payload="">${t('作品集','Projects')}</button></nav>
   <div class="space-browser-bookmarks">${bookmarks.map(p=>`<a class="space-browser-bookmark" data-browser-visit data-browser-bookmark="${html(p.id)}" data-site-color="${html(p.color||'sage')}" href="${html(p.url)}" rel="noopener noreferrer" title="${html(p.name)} · ${p.embed?t('在电脑中浏览','Browse in this computer'):t('项目预览','Project preview')}">
    <span class="space-browser-bookmark__picture" aria-hidden="true">${p.image?`<img src="${html(p.image)}" alt="" loading="lazy">`:`<span>${html(p.mark||p.name?.slice(0,2)||'W')}</span>`}</span>
    <span class="space-browser-bookmark__name">${html(p.name)}</span><small>${html(p.host)}</small></a>`).join('')}</div></div>`;
  content.scrollTop=history.entry().scrollTop;
 }
 function focusContent(){
  const link=[...content.querySelectorAll('[data-browser-visit]')].find(a=>a.href===history.entry().focusURL);
  (link||content).focus({preventScroll:true});
 }
 // Only display material from our own catalog. Never mirror a blocked page.
 function preview({url,project,recursive,title}){
  shell.dataset.browserView='external';
  const image=project?.image && safeURL(project.image,origin);
  const host=new URL(url).hostname;
  const label=recursive?t('你已在 Space 里','You’re in Space'):title;
  const reason=recursive?t('在这台电脑里继续浏览。','Continue on this desktop.')
   : t('该网站不允许嵌入。如需访问原站，请用右上角的外部打开按钮。','This site blocks embedding. Use the top right button to open the original.');
  const action=recursive
   ? `<button type="button" class="space-button" data-open="products" data-payload="">${t('浏览作品','Explore projects')}</button>`
   : project?.id==='tormie'
   ? `<button type="button" class="space-button" data-paper-journal aria-haspopup="dialog" aria-controls="notebook">${t('读熊的日记','Read Bear’s journal')}</button>`
   : project ? `<button type="button" class="space-button" data-open="products" data-payload="${html(project.id)}">${t('查看项目详情','Project details')}</button>` : '';
  content.innerHTML=`<article class="space-browser-preview" data-browser-preview>
   ${image?`<img src="${html(image)}" alt="${html(project.alt||title)}">`:''}
   <div><small>${html(host)}${project?' · '+t('项目预览','Project preview'):''}</small>
   <h2>${html(label)}</h2>
   ${project?.description?`<p>${html(project.description)}</p>`:''}
   ${action}<p class="space-browser-preview__hint">${reason}</p></div></article>`;
  setStatus(project?t('来自 Space 作品集','From Space projects'):label);
  sync();
 }
 function show(url,{keepDraft=false}={}){
  frameEvents?.abort();frameEvents=null;loading(false);
  if(!keepDraft)resetAddress();
  const destination=resolveDestination(url);
  history.entry().title||=destination.title||t('浏览器主页','Browser home');
  if(destination.kind==='home'){home();sync();return;}
  content.scrollTop=0;external.href=destination.url;external.hidden=false;
  if(destination.kind==='external'){preview(destination);return;}
  shell.dataset.browserView='page';loading(true);
  const frame=websiteFrame(document,destination.url,t('浏览网页：','Website: ')+destination.title);
  frame.className='space-browser__page';
  frameEvents=new window.AbortController();
  const {signal}=frameEvents;
  let firstLoad=true,documentEvents;
  signal.addEventListener('abort',()=>documentEvents?.abort(),{once:true});
  frame.addEventListener('load',()=>{
   documentEvents?.abort();
   const initial=firstLoad;firstLoad=false;
   loading(false);
   const hostname=new URL(destination.url).hostname;
   setStatus(destination.title===hostname?hostname:destination.title+' · '+hostname);
   // A cross-origin document owns its navigation. Only track our own blog.
   const child=frame.contentDocument;
   if(!child||child.location.origin!==origin){
    setStatus(hostname+t(' · 无法显示时请在右上角用新标签页打开',' · If unavailable, open in a new tab at the top right'));
    return;
   }
   const actual=resolveDestination(child.location.href);
   if(actual.kind==='invalid')return;
   if(initial)history.replace(actual.url);else history.visit(actual.url);
   if(actual.kind==='external'){show(actual.url,{keepDraft:editing});return;}
   if(!editing)address.value=actual.url;
   external.href=actual.url;
   history.entry().title=child.title||actual.title;
   if(child.title){frame.title=child.title;setStatus(child.title);}
   sync();
   let entry=history.entry(),restoring=false;
   const view=child.defaultView;
   // Never store a child document or its history state on a durable entry.
   // Once its frame unloads, previously visited URLs require a fresh load.
   const states=new WeakMap([[entry,view.history.state]]);
   if(entry.scrollTop)restoreScroll(child,entry.scrollTop);
   else entry.scrollTop=view.scrollY;
   documentEvents=new window.AbortController();
   const options={signal:documentEvents.signal};
   // Own outbound and new-context links, while leaving ordinary same-page
   // and article navigation to the blog (including its scroll restoration).
   child.addEventListener('click',event=>{
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const link=event.target.closest?.('a[href]');
    if(!link||link.hasAttribute('download'))return;
    const next=resolveDestination(link.href);
    if(next.kind==='invalid')return;
    const target=link.target||child.querySelector('base[target]')?.target;
    if(next.kind==='page'&&new URL(next.url).origin===origin&&(!target||target==='_self'))return;
    event.preventDefault();
    visit(next.url);
    focusContent();
   },options);
   child.addEventListener('scroll',()=>{
    if(frame.contentDocument===child&&child.location.href===entry.url)entry.scrollTop=view.scrollY;
   },{...options,passive:true});
   observeEntryChanges(view,options.signal,kind=>{
    if(restoring||frame.contentDocument!==child)return;
    const next=resolveDestination(child.location.href);
    if(next.kind!=='page')return;
    if(next.url===entry.url){states.set(entry,view.history.state);return;}
    const match=offset=>states.has(history.entry(offset))&&history.entry(offset).url===next.url;
    if(kind==='replace')history.replace(next.url);
    else if(kind==='traverse'&&match(-1))history.back();
    else if(kind==='traverse'&&match(1))history.forward();
    else history.visit(next.url);
    entry=history.entry();entry.scrollTop=view.scrollY;entry.title=child.title||next.title;
    states.set(entry,view.history.state);
    if(!editing)address.value=next.url;
    external.href=next.url;sync();
   });
   restoreAnchor=target=>{
    if(frame.contentDocument!==child||!states.has(target)||child.location.href!==entry.url)return false;
    // Only a fragment may differ. A changed query or route needs a real
    // document load to run the destination's filtering and initialization.
    if(target.url.split('#')[0]!==entry.url.split('#')[0])return false;
    entry.scrollTop=view.scrollY;
    restoring=true;
    try{view.history.replaceState(states.get(target),'',target.url);}
    catch{return false;}
    finally{restoring=false;}
    entry=target;
    restoreScroll(child,entry.scrollTop);
    if(!editing)address.value=entry.url;
    external.href=entry.url;sync();
    return true;
   };
   options.signal.addEventListener('abort',()=>{restoreAnchor=null;},{once:true});
   child.addEventListener('keydown',onKey,options);
  },{signal});
  // Cross-origin failures are opaque, so keep a real escape to the website.
  setStatus(t('正在打开 ','Opening ')+destination.title+'…');
  loadingTimer=setTimeout(()=>setStatus(t('连接比平常慢，可以在右上角用新标签页继续打开。','Taking longer than usual. You can open this website in a new tab at the top right.')),12000);
  content.replaceChildren(frame);sync();
 }
 function visit(value,{refresh=false,link}={}){
  const destination=resolveDestination(value);
  if(destination.kind==='invalid'){
   address.setAttribute('aria-invalid','true');status.textContent=t('请输入有效的网址。','Enter a valid website address.');address.focus({preventScroll:true});return;
  }
  if(!refresh&&destination.url===history.current()&&shell.dataset.browserView===destination.kind){resetAddress();return;}
  rememberHome(link);
  history.visit(destination.url);show(destination.url);
 }
 function traverse(direction){
  rememberHome();
  const url=history[direction]();
  if(!restoreAnchor?.(history.entry()))show(url);
  if(shell.dataset.browserView==='home'||!shell.contains(document.activeElement))focusContent();
 }
 listen(host.querySelector('[data-browser-form]'),'submit',event=>{
  event.preventDefault();visit(address.value,{refresh:true});
  if(!address.hasAttribute('aria-invalid'))focusContent();
 });
 listen(back,'click',()=>traverse('back'));listen(forward,'click',()=>traverse('forward'));
 listen(host.querySelector('[data-browser-home]'),'click',()=>{
  visit('');content.scrollTop=0;history.entry().focusURL='';
 });
 listen(reload,'click',()=>visit(history.current(),{refresh:true}));
 listen(content,'click',event=>{
  const link=event.target.closest('a[data-browser-visit]');
  if(!link||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();visit(link.href,{link});focusContent();
 });

 // Select once on mouse entry without fighting text drags or touch handles.
 let selectOnClick=false;
 listen(address,'pointerdown',event=>{selectOnClick=event.pointerType==='mouse'&&event.button===0&&document.activeElement!==address;});
 listen(address,'click',event=>{
  if(selectOnClick&&event.detail===1&&address.selectionStart===address.selectionEnd)address.select();
  selectOnClick=false;
 });
 listen(address,'input',()=>{editing=true;clearError();});
 function onKey(event){
  if(event.defaultPrevented||event.isComposing||event.keyCode===229||event.shiftKey)return;
  if(event.key==='Escape'&&event.target===address){
   event.preventDefault();
   if(editing||address.hasAttribute('aria-invalid')){resetAddress();address.select();}
   else focusContent();
   return;
  }
  if(!event.altKey&&((event.key==='F6'&&!event.ctrlKey&&!event.metaKey)||((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='l'))){
   event.preventDefault();address.focus({preventScroll:true});address.select();return;
  }
  if(!event.altKey||event.metaKey||event.ctrlKey||event.target.closest?.('input,textarea,select,[contenteditable]'))return;
  if(event.target.ownerDocument===document&&!shell.contains(event.target))return;
  // Leave window movement shortcuts intact on the title bar, and preserve
  // word navigation while editing a URL.
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
   event.preventDefault();
   const control=event.key==='ArrowLeft'?back:forward;
   if(!control.disabled)control.click();
  }
 }
 listen(host.closest('[data-space-window]')||shell,'keydown',onKey);
 if(payload&&resolveDestination(payload).kind!=='invalid')visit(payload);
 else show('');
 return {visit,dispose(){clearTimeout(loadingTimer);frameEvents?.abort();abort.abort();content.replaceChildren();}};
}
