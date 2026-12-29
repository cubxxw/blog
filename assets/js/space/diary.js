// Public bookmarks only reference entry IDs. The visitor's own pages
// never enter the public stream, its forms, or the page-turn animation.
export function mountDiary(root,book,signal){
  const sheet=root.querySelector('#diary-sheet');
  const date=sheet.querySelector('input'),ink=sheet.querySelector('textarea');
  const status=sheet.querySelector('small'),pin=sheet.querySelector('[data-diary-pin]');
  const days=sheet.querySelector('select'),prefix='space:diary:day:v1:';
  const fallback=new Map();
  const t=(zh,en)=>book.lang==='zh'?zh:en;
  const flagKey=id=>'space:diary:flag:v1:'+id;
  const listen=(node,event,listener)=>node.addEventListener(event,listener,{signal});

  function stored(key){
    try{return localStorage.getItem(key)||'';}catch{return null;}
  }
  function read(key){
    return fallback.get(key)?.value??stored(key)??'';
  }
  function save(key,value,base){
    try{
      if(value)localStorage.setItem(key,value);
      else localStorage.removeItem(key);
      fallback.delete(key);
    }catch{fallback.set(key,{value,base});}
  }
  function mark(node,id){
    const on=Boolean(read(flagKey(id)));
    node.toggleAttribute('data-important',on);
    const flag=node.querySelector('.nb-flag');
    if(flag){
      flag.setAttribute('aria-pressed',String(on));
      flag.title=on?t('移除标记','Remove highlight'):flag.getAttribute('aria-label');
    }
  }
  listen(book,'click',event=>{
    const article=event.target.closest('.nb-flag')?.closest('.nb-stream article');
    if(!article)return;
    const id=article.dataset.id,key=flagKey(id);
    save(key,read(key)?'':'1');
    mark(article,id);
    for(const card of book.querySelectorAll('.nb-index [data-id]')){
      if(card.dataset.id===id)mark(card,id);
    }
  });

  let key,trigger,baseline,pending,changed=false;
  const entryId=()=>key.slice(prefix.length);
  const currentDate=()=>entryId().split('~')[0];
  // List only dates. A day's contents are read on demand, never copied
  // into the public notebook or its offscreen page-turn animation.
  function indexDays(){
    const entries=new Set();
    try{
      for(let i=0;i<localStorage.length;i++){
        const item=localStorage.key(i);
        if(item?.startsWith(prefix))entries.add(item.slice(prefix.length));
      }
    }catch{/* Storage disabled; the in-tab dates below remain usable. */}
    for(const [item,{value}] of fallback){
      if(!item.startsWith(prefix))continue;
      const day=item.slice(prefix.length);
      if(value)entries.add(day);
      else entries.delete(day);
    }
    const dates=[...entries].filter(day=>/^\d{4}-\d\d-\d\d(?:~[a-z0-9-]+)?$/.test(day)).sort().reverse();
    days.parentElement.hidden=!dates.length;
    const counts=new Map();
    days.replaceChildren(new Option(t('已写的日记','Saved days'),''),...dates.map(id=>{
      const [day,copy]=id.split('~');
      const star=read(flagKey(prefix+id))?'★ ':'';
      if(!copy)return new Option(star+day,id);
      const n=(counts.get(day)||0)+1;
      counts.set(day,n);
      return new Option(star+day+t(' · 副本 ',' · Copy ')+n,id);
    }));
    days.value=!changed&&entries.has(entryId())?entryId():'';
    pin.disabled=changed||!ink.value;
    pin.setAttribute('aria-pressed',String(Boolean(ink.value&&read(flagKey(key)))));
  }
  function report(){
    let message=t('仅保存在此浏览器','Saved in this browser only');
    if(entryId().includes('~'))message=t('本机副本 · 原日记仍在目录中','Local copy · Original kept in saved days');
    if(changed)message=t('其他窗口已更新，继续写将另存副本','Changed in another tab. Edits will save a copy.');
    if(fallback.has(key)||fallback.has(flagKey(key)))message=t('保存失败，仅保留到刷新前','Couldn’t save. Kept until reload only.');
    if(status.textContent!==message)status.textContent=message;
  }
  function load(id){
    flush();
    key=prefix+id;
    date.value=currentDate();
    const draft=fallback.get(key);
    baseline=draft?draft.base:stored(key);
    ink.value=draft?.value??baseline??'';
    changed=false;
    indexDays();
    report();
  }
  function write(source){
    if(sheet.open||root.hidden||signal.aborted)return;
    const now=new Date();
    load(new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10));
    trigger=source;
    sheet.showModal();
    ink.focus({preventScroll:true});
  }
  listen(book.querySelector('.nb-write'),'click',event=>write(event.currentTarget));
  listen(date,'change',()=>{
    if(date.validity.valid&&date.value)load(date.value);
    else date.value=currentDate();
  });
  listen(days,'change',()=>{
    if(days.value){load(days.value);ink.focus();}
    else days.value=changed?'':entryId();
  });
  listen(window,'storage',event=>{
    if(!sheet.open||event.key!==null&&!event.key.startsWith(prefix))return;
    if(!event.key||event.key===key)changed=stored(key)!==baseline;
    indexDays();
    report();
  });
  function commit(ticket,copy=false){
    if(!ticket||ticket!==pending)return;
    pending=null;
    // Storage events can arrive late. Compare and replace under the
    // same per-entry lock, even if both tabs started typing together.
    const latest=stored(key);
    const conflict=latest!==ink.value&&(copy||latest!==baseline);
    if(conflict){
      const id=globalThis.crypto?.randomUUID?.()??(Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
      fallback.delete(key);
      key=prefix+currentDate()+'~'+id;
      baseline='';
    }
    changed=false;
    save(key,ink.value,baseline);
    if(!fallback.has(key))baseline=ink.value;
    if(!ink.value)save(flagKey(key),'');
    if(conflict||pin.disabled!==!ink.value)indexDays();
    report();
  }
  // Never wait on another window during navigation. If an edit is
  // still queued, preserve it under its own key before leaving the day.
  function flush(){
    if(!pending)return;
    if(ink.value)return commit(pending,true);
    // An empty copy cannot represent a deletion. Keep the original
    // key and compare it under the queued lock after the sheet moves.
    const target=key,base=baseline;
    pending.erase=()=>{
      if(stored(target)===base){
        save(target,'',base);
        save(flagKey(target),'');
      }else fallback.delete(target);
      if(!sheet.open)return;
      if(key===target)changed=stored(key)!==baseline;
      indexDays();
      report();
    };
    pending=null;
  }
  listen(window,'pagehide',flush);
  signal.addEventListener('abort',flush,{once:true});
  listen(ink,'input',()=>{
    if(pending)return; // the queued commit reads the latest textarea value
    const ticket=pending={};
    if(!navigator.locks)return commit(ticket);
    const finish=()=>ticket.erase?ticket.erase():commit(ticket);
    navigator.locks.request(key,finish).catch(finish);
  });
  listen(pin,'click',()=>{
    const flag=flagKey(key);
    save(flag,read(flag)?'':'1');
    indexDays();
    report();
  });
  listen(sheet.querySelector('[data-diary-close]'),'click',()=>sheet.close());
  listen(sheet,'close',()=>{
    if(sheet.open)return;
    flush();
    ink.value='';
    baseline=null;
    days.replaceChildren();
    if(trigger?.isConnected&&!trigger.closest('[hidden],[inert],dialog:not([open])'))trigger.focus({preventScroll:true});
  });
  return {write,mark,close:()=>sheet.close(),get active(){return sheet.open;}};
}
