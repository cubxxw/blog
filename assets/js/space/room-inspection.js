import {JIANGNAN_ARTWORK} from './jiangnan-artwork.mjs';

const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const localImage=value=>typeof value==='string'&&value.startsWith('/')&&!value.startsWith('//')?value:'';
const bookAddress=value=>{if(!value)return '';try{const url=new URL(value,location.origin);return /^https?:$/.test(url.protocol)?url.href:'';}catch{return '';}};

export function coffeePreferences(zh, {showBack=false}={}){
 const t=(cn,en)=>zh?cn:en;
 return `<div class="room-coffee-preferences">
  <h2 tabindex="-1" data-room-detail-title>${t('我的咖啡','My coffee')}</h2>
  <dl>
   <div><dt>${t('常点','My usual order')}</dt><dd>${t('冰美式和 Black，有双倍浓缩就更好了。','I usually order an iced Americano or a Black. A double shot is even better.')}</dd></div>
   <div><dt>${t('喜欢的豆子','Favorite beans')}</dt><dd>${t('阿拉比卡的 Typica 和越南的 Robusta。','Typica Arabica and Vietnamese Robusta.')}</dd></div>
  </dl>
  <p>${t('大叻那边的咖啡也很好喝。','I like the coffee in Đà Lạt, too.')}</p>
  ${showBack?`<button type="button" data-room-coffee-back>${t('回到咖啡馆','Back to the café')}</button>`:''}
 </div>`;
}

// A light caption stays beside the physical object. The room owns retreat gestures.
export function mountRoomInspection({root,drawers=[],books=[],records=[],zh=true,onInspect,onSelectRecord,onPlayback,onToggleObject}){
 const t=(cn,en)=>zh?cn:en,abort=new AbortController();let current=null,shelf=null,brewing=false;
 const host=document.createElement('section');host.className='space-object-detail';host.dataset.roomInspection='';host.hidden=true;host.setAttribute('aria-label',t('物品近景','Object detail'));
 root.append(host);
 const audio=()=>({trackId:root.dataset.roomTrack,playing:root.dataset.roomSound==='playing',volume:Number(root.dataset.roomVolume??.6)});
 const kind=action=>String(action||'').split(':')[0];
 function title(text){return `<h2 tabindex="-1" data-room-detail-title>${escape(text)}</h2>`;}
 function bookCard(book){return `<button type="button" class="room-book" data-room-book="${escape(book.id)}"><strong>${escape(book.title)}</strong><span>${escape(book.author)}</span></button>`;}
 function recordPlayer(){
  const sleeves=records.map(record=>{
   const label=escape(record.title),cover=localImage(record.cover);
   return `<button type="button" class="room-record" data-room-record="${escape(record.id)}" aria-label="${label}" title="${label}" aria-pressed="false" style="--record-tint:${escape(record.color||'#354f49')}">
    <span class="room-record__disc" aria-hidden="true"></span>
    <span class="room-record__cover" aria-hidden="true"><span>${label}</span>${cover?`<img src="${escape(cover)}" alt="" decoding="async">`:''}</span>
   </button>`;
  }).join('');
  const volume=t('音箱音量','Speaker volume');
  return `<div class="room-records">
   <div class="room-records__sleeves">${sleeves}</div>
   <div class="room-records__transport">
    <button type="button" data-room-playback></button>
    <div aria-live="polite">${title('')}<small data-room-artist></small></div>
    <span class="room-records__meter" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
    <button type="button" data-room-player-close aria-label="${t('收起播放器','Close player')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg></button>
   </div>
   <p data-room-playback-status class="room-records__status" role="status" hidden></p>
   <div class="room-records__footer">
    <label class="room-records__volume">
     <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M19 6q6 6 0 12"/></svg>
     <input type="range" min="0" max="100" step="1" value="60" data-room-volume aria-label="${volume}">
     <output data-room-volume-value aria-live="off"></output>
    </label>
    <a href="${zh?'/zh/articles/':'/articles/'}">${t('听着音乐，读一篇','Read with the music')} ↗</a>
   </div>
  </div>`;
 }
 function render(){
  if(!current){host.hidden=true;host.replaceChildren();shelf=null;return;}
  host.scrollTop=0;
  const family=kind(current);host.hidden=false;host.dataset.kind=family;
  if(!['books','spines','book'].includes(family))shelf=null;
  if(family==='clock'){host.hidden=true;host.replaceChildren();return;}
  if(family==='drawer'){
   const drawer=drawers.find(d=>current==='drawer:'+d.app);
   if(!drawer){host.hidden=true;host.replaceChildren();return;}
   const app=escape(drawer.app);
   host.innerHTML=`<div class="room-drawer">
    <header>${title(drawer.title)}<button type="button" data-drawer-close aria-label="${t('关上抽屉','Close drawer')}">×</button></header>
    ${drawer.items.map((item,i)=>`<button type="button" data-open="${app}" data-payload="${escape(item.payload)}"><small>0${i+1}</small><span>${escape(item.label)}</span></button>`).join('')}
    <button type="button" data-open="${app}" data-payload="">${escape(drawer.all)} →</button>
   </div>`;
  }else if(family==='coffee'){
   host.innerHTML=coffeePreferences(zh,{showBack:true});
  }else if(['records','record','vinyl','speaker'].includes(family)){
   host.innerHTML=recordPlayer();
   for(const image of host.querySelectorAll('.room-record img'))image.addEventListener('error',()=>image.remove(),{once:true});
   refreshAudio();
  }else if(['books','spines','book'].includes(family)){
   const id=current.includes(':')?current.slice(current.indexOf(':')+1):null,selected=books.find(book=>book.id===id);
   if(selected){const url=bookAddress(selected.url);host.innerHTML=`<article class="room-book-detail" data-room-book-detail><button type="button" class="room-book-detail__back" data-room-shelf><svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m10 3-5 5 5 5"/></svg>${t('书架','Bookshelf')}</button>${title(selected.title)}<p class="room-book-detail__author">${escape(selected.author)}</p>${selected.note?`<p>${escape(selected.note)}</p>`:''}${url?`<a href="${escape(url)}" target="_blank" rel="noopener">${t('打开这本书','Open this book')} ↗</a>`:''}<div class="room-book-detail__others">${books.filter(book=>book.id!==id).slice(0,4).map(bookCard).join('')}</div></article>`;}
   else {
    host.innerHTML=`<div class="room-booklist">${title(t('书架','The bookshelf'))}<div class="room-booklist__volumes">${books.map(bookCard).join('')}</div></div>`;
    if(shelf)host.scrollTop=shelf.top;
   }
  }else if(family==='painting'){
   const art=JIANGNAN_ARTWORK;
   host.innerHTML=`<div class="room-object-caption">${title(t(art.title,art.englishTitle))}<p>${escape(art.artist)} · ${art.year}</p><p>${t('我有想去的地方，也愿意认真走过那些支路。','I have somewhere to go, and I am willing to explore the paths along the way.')}<br><small>${t('个人寄语','A personal reflection')}</small></p><a href="${escape(art.source)}" target="_blank" rel="noopener noreferrer">${t('作品资料','About the artwork')} ↗</a></div>`;
  }else{
   const captions={espresso:[t('咖啡角','The coffee corner'),''],vase:[t('窗边的一枝','A branch by the window'),''],cat:[t('小猫','The cat'),t('靠近一点，再轻轻摸摸它。','Come closer and give it a gentle touch.')]};
   const caption=captions[family];if(!caption){host.hidden=true;host.replaceChildren();return;}
   host.innerHTML=`<div class="room-object-caption">${title(caption[0])}${caption[1]?`<p>${escape(caption[1])}</p>`:''}${family==='espresso'?`<p data-room-brew-status role="status"></p><button type="button" data-room-brew></button>`:''}</div>`;
   if(family==='espresso')refreshBrew();
  }
 }
 function refreshBrew(){
  const button=host.querySelector('[data-room-brew]');
  if(!button)return;
  host.querySelector('[data-room-brew-status]').textContent=brewing?t('浓缩咖啡正慢慢落进杯子里。','Espresso is pouring into the cup.'):t('按一下咖啡机，做一杯浓缩。','Press the machine to make an espresso.');
  button.textContent=brewing?t('停止萃取','Stop brewing'):t('开始萃取','Start brewing');
 }
 function refreshAudio(){
  const playback=host.querySelector('[data-room-playback]');
  if(!playback)return;
  const state=audio(),track=records.find(item=>item.id===state.trackId)||records[0];
  host.querySelectorAll('[data-room-record]').forEach(button=>{
   const selected=button.dataset.roomRecord===track?.id;
   button.setAttribute('aria-pressed',String(selected));
   button.dataset.playing=String(selected&&state.playing);
  });
  const heading=host.querySelector('[data-room-detail-title]');
  if(heading.textContent!==track?.title){
   heading.textContent=track?.title||'';
   host.querySelector('[data-room-artist]').textContent=track?.artist||'';
  }
  const phase=root.dataset.roomSound,quiet=root.dataset.environmentPaused==='true',loading=phase==='wanted'&&!quiet;
  playback.textContent=state.playing?t('暂停音乐','Pause music'):loading?t('取消载入','Cancel loading'):phase==='error'?t('重试播放','Retry playback'):t('播放音乐','Play music');
  playback.setAttribute('aria-pressed',String(state.playing));playback.setAttribute('aria-busy',String(loading));playback.disabled=quiet;
  playback.dataset.phase=loading?'loading':state.playing?'playing':'paused';
  const status=host.querySelector('[data-room-playback-status]');
  status.textContent=quiet?t('安静模式已开启，关闭后可播放。','Turn off quiet mode to play music.'):loading?t('正在载入音乐…','Loading music…'):phase==='error'?t('音乐未能载入，请重试。','Music could not load. Please retry.'):phase==='blocked'?t('点按播放，开启声音。','Press play to enable sound.'):state.playing&&state.volume===0?t('音箱已静音，可调高音量。','The speaker is muted. Raise the volume to listen.'):'';
  status.hidden=!status.textContent;
  // Update the existing range in place: playback completion and gain changes
  // can arrive during a drag, when replacing its DOM would lose pointer/focus.
  const slider=host.querySelector('[data-room-volume]'),output=host.querySelector('[data-room-volume-value]');
  if(slider){const percent=String(Math.round(state.volume*100));slider.style.setProperty('--volume',percent+'%');if(slider.value!==percent)slider.value=percent;slider.setAttribute('aria-valuetext',percent+'%');if(output)output.value=percent+'%';}
 }
 host.addEventListener('input',event=>{const slider=event.target.closest('[data-room-volume]');if(slider)root.dispatchEvent(new CustomEvent('space:roomvolume',{detail:{volume:slider.valueAsNumber/100}}));},{signal:abort.signal});
 host.addEventListener('click',event=>{
  const book=event.target.closest('[data-room-book]'),record=event.target.closest('[data-room-record]'),back=event.target.closest('[data-room-shelf]');
  if(book){
   if(book.closest('.room-booklist'))shelf={id:book.dataset.roomBook,top:host.scrollTop};
   onInspect?.('book:'+book.dataset.roomBook,book);
  }
  if(back)onInspect?.('books',back);
  if(record)onSelectRecord?.(record.dataset.roomRecord);
  if(event.target.closest('[data-room-playback]'))onPlayback?.();
  if(event.target.closest('[data-room-brew]'))onToggleObject?.('espresso');
 },{signal:abort.signal});
 host.addEventListener('keydown',event=>{
  if(event.defaultPrevented||event.isComposing||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
  const item=event.target.closest('[data-room-record],[data-room-book]');
  if(!item)return;
  const items=[...item.parentElement.children],at=items.indexOf(item);
  const row=item.hasAttribute('data-room-book')?2:0;
  const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-row,ArrowDown:row}[event.key];
  const next=event.key==='Home'?0:event.key==='End'?items.length-1:step?at+step:null;
  if(next===null)return;
  event.preventDefault();
  items[next]?.focus();
 },{signal:abort.signal});
 root.addEventListener('space:roomobjects',event=>{
  const next=Boolean(event.detail?.espresso);
  if(next!==brewing){brewing=next;refreshBrew();}
 },{signal:abort.signal});
 root.addEventListener('space:roomaudio',refreshAudio,{signal:abort.signal});
 return {show(action){current=action;render();},focus(){
  const previous=shelf&&[...host.querySelectorAll('.room-booklist [data-room-book]')].find(item=>item.dataset.roomBook===shelf.id);
  (previous||host.querySelector('[data-room-detail-title]'))?.focus({preventScroll:true});
 },contains(node){return host.contains(node);},get element(){return host;},dispose(){abort.abort();host.remove();}};
}
