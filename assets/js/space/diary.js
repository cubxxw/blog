// Two separate surfaces: flags refer only to already public IDs. The
// visitor's writing never enters the journal stream, its forms or links.
export function mountDiary(root,book,signal){
  const sheet=root.querySelector('#diary-sheet');
  const date=sheet.querySelector('input'),ink=sheet.querySelector('textarea');
  const status=sheet.querySelector('small'),pin=sheet.querySelector('[data-diary-pin]');
  const days=sheet.querySelector('select'),prefix='space:diary:day:v1:';
  const fallback=new Map();
  const t=(zh,en)=>book.lang==='zh'?zh:en;
  const flagKey=id=>'space:diary:flag:v1:'+id;
  const listen=(node,event,listener)=>node.addEventListener(event,listener,{signal});

  function read(key){
    if(fallback.has(key))return fallback.get(key);
    try{return localStorage.getItem(key)||'';}catch{return '';}
  }
  function save(key,value){
    try{
      if(value)localStorage.setItem(key,value);
      else localStorage.removeItem(key);
      fallback.delete(key);
    }catch{fallback.set(key,value);}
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

  let key,trigger;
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
    for(const [item,value] of fallback){
      if(!item.startsWith(prefix))continue;
      const day=item.slice(prefix.length);
      if(value)entries.add(day);
      else entries.delete(day);
    }
    const dates=[...entries].filter(day=>/^\d{4}-\d\d-\d\d$/.test(day)).sort().reverse();
    days.parentElement.hidden=!dates.length;
    days.replaceChildren(new Option(t('已写的日记','Saved days'),''),...dates.map(day=>
      new Option((read(flagKey(prefix+day))?'★ ':'')+day,day)));
    days.value=entries.has(date.value)?date.value:'';
    pin.disabled=!ink.value;
    pin.setAttribute('aria-pressed',String(Boolean(ink.value&&read(flagKey(key)))));
  }
  function report(){
    status.textContent=fallback.has(key)||fallback.has(flagKey(key))
      ?t('保存失败，仅保留到刷新前','Couldn’t save. Kept until reload only.')
      :t('仅保存在此浏览器','Saved in this browser only');
  }
  function load(){
    if(!date.validity.valid||!date.value){
      date.value=key.slice(-10);
      return;
    }
    key=prefix+date.value;
    ink.value=read(key);
    indexDays();
    report();
  }
  function write(source){
    if(sheet.open||root.hidden||signal.aborted)return;
    const now=new Date();
    date.value=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
    load();
    trigger=source;
    sheet.showModal();
    ink.focus({preventScroll:true});
  }
  listen(book.querySelector('.nb-write'),'click',event=>write(event.currentTarget));
  listen(date,'change',load);
  listen(days,'change',()=>{
    if(days.value){date.value=days.value;load();ink.focus();}
    else days.value=date.value;
  });
  listen(ink,'input',()=>{
    save(key,ink.value);
    if(!ink.value)save(flagKey(key),'');
    if(pin.disabled===Boolean(ink.value))indexDays();
    report();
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
    ink.value='';
    if(trigger?.isConnected&&!trigger.closest('[hidden],[inert],dialog:not([open])'))trigger.focus({preventScroll:true});
  });
  return {write,mark,close:()=>sheet.close(),get active(){return sheet.open;}};
}
