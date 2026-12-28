import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {mountBrowser} from '../assets/js/space/browser.js';
import {createBrowserHistory} from '../assets/js/space/browser-state.mjs';

function fixture(t,language='zh'){
 const {window}=new JSDOM('<section data-space-window><button data-title></button><main></main></section>',{url:'https://blog.test/zh/projects/'});
 const document=window.document,host=document.querySelector('main');
 const products=[
  {id:'book',name:'Book',url:'https://book.test/',embed:true},
  {id:'place',name:'Place',url:'https://place.test/'},
 ];
 const browser=mountBrowser({host,catalog:{language,products},escapeHTML:String});
 t.after(()=>{browser.dispose();window.close();});
 const get=name=>host.querySelector(`[data-browser-${name}]`);
 const address=get('address');
 function key(node,key,options={}){
  return !node.dispatchEvent(new window.KeyboardEvent('keydown',{bubbles:true,cancelable:true,key,...options}));
 }
 function input(value){
  address.focus();address.value=value;address.dispatchEvent(new window.Event('input',{bubbles:true}));
 }
 const submit=()=>get('form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
 const frame=()=>host.querySelector('iframe');
 const load=(node=frame())=>node.dispatchEvent(new window.Event('load'));
 return {window,document,host,browser,address,get,key,input,submit,frame,load};
}

test('Back restores the exact home scroll and bookmark, Forward reopens it and a new visit branches',t=>{
 const {document,host,get,key,frame}=fixture(t);
 const content=get('content'),mark=()=>get('bookmark="book"');
 assert.equal(get('back').disabled,true);
 assert.equal(get('forward').disabled,true);
 assert.equal(content.getAttribute('aria-busy'),'false');
 content.scrollTop=174;mark().click();
 assert.equal(frame().src,'https://book.test/');
 assert.match(get('back').title,/浏览器主页/);
 assert.equal(content.scrollTop,0);
 assert.ok(key(content,'ArrowLeft',{altKey:true}));
 assert.equal(content.scrollTop,174);
 assert.equal(document.activeElement,mark());
 assert.match(get('forward').title,/Book/);
 assert.ok(key(mark(),'ArrowRight',{altKey:true}));
 assert.equal(frame().src,'https://book.test/');
 get('back').click();
 assert.equal(document.activeElement,mark());
 host.querySelector('[href="/zh/travel/"]').click();
 assert.equal(frame().src,'https://blog.test/zh/travel/');
 assert.equal(get('forward').disabled,true);
 assert.equal(key(document.querySelector('[data-title]'),'ArrowLeft',{altKey:true}),false);
});

test('bookmarks use the same arrow keys and initial-letter navigation as Finder',t=>{
 const {document,get,key}=fixture(t,'en');
 const first=get('bookmark="book"'),second=get('bookmark="place"');
 first.focus();
 assert.ok(key(first,'ArrowRight'));
 assert.equal(document.activeElement,second);
 assert.ok(key(second,'b'));
 assert.equal(document.activeElement,first);
 assert.equal(key(first,'ArrowRight',{isComposing:true}),false);
 assert.equal(document.activeElement,first);
});

test('same-origin section links keep their URL and the frame can navigate back without claiming text editing keys',t=>{
 const {browser,frame,load,key,address,get}=fixture(t);
 browser.visit('/travel/');
 const child=frame().contentDocument,view=child.defaultView;
 load();
 view.history.pushState(null,'','#mountains');
 view.dispatchEvent(new view.HashChangeEvent('hashchange'));
 assert.equal(address.value,'https://blog.test/travel/#mountains');
 assert.equal(get('external').href,address.value);
 const input=child.createElement('textarea');
 child.append(child.createElement('html'));child.documentElement.append(input);
 assert.equal(key(input,'ArrowLeft',{altKey:true}),false);
 assert.ok(key(child.documentElement,'ArrowLeft',{altKey:true}));
 assert.equal(address.value,'https://blog.test/travel/');
 assert.equal(get('forward').disabled,false);
});

for(const native of [true,false]){
 test('same-document filters and anchors keep drafts, state and scroll ('+(native?'Navigation API':'History fallback')+')',t=>{
  const {browser,frame,load,get,input,address,key}=fixture(t);
  browser.visit('/zh/articles/');
  const first=frame(),child=first.contentDocument,view=first.contentWindow;
  const push=view.history.pushState,replace=view.history.replaceState;
  const navigation=native?new view.EventTarget():undefined;
  Object.defineProperty(view,'navigation',{value:navigation});
  const scroller={scrollTop:0,scrollTo({top,behavior}){assert.equal(behavior,'instant');this.scrollTop=top;}};
  Object.defineProperty(child,'scrollingElement',{value:scroller});
  Object.defineProperty(view,'scrollY',{get:()=>scroller.scrollTop});
  const draft=child.createElement('textarea');
  child.append(child.createElement('html'));child.documentElement.append(draft);
  draft.value='Still writing';
  const write=(kind,url,state)=>{
   view.history[kind+'State'](state,'',url);
   navigation?.dispatchEvent(Object.assign(new view.Event('currententrychange'),{navigationType:kind}));
  };
  const scroll=top=>{scroller.scrollTop=top;child.dispatchEvent(new view.Event('scroll'));};
  load();
  if(native){assert.equal(view.history.pushState,push);assert.equal(view.history.replaceState,replace);}
  write('replace','?cat=travel',{filter:'travel'});
  assert.equal(address.value,'https://blog.test/zh/articles/?cat=travel');
  scroll(160);
  input('my unfinished address');
  write('push','#chapter',{section:'chapter'});
  scroll(730);
  assert.equal(get('external').href,'https://blog.test/zh/articles/?cat=travel#chapter');
  assert.equal(address.value,'my unfinished address');
  get('back').click();
  assert.equal(frame(),first);
  assert.equal(scroller.scrollTop,160);
  assert.equal(address.value,'my unfinished address');
  assert.equal(view.location.hash,'');
  assert.equal(view.history.state.filter,'travel');
  assert.ok(key(address,'Escape'));
  assert.equal(address.value,'https://blog.test/zh/articles/?cat=travel');
  get('forward').click();
  assert.equal(frame(),first);
  assert.equal(view.location.hash,'#chapter');
  assert.equal(get('external').href,address.value);
  assert.equal(view.history.state.section,'chapter');
  assert.equal(scroller.scrollTop,730);
  assert.equal(child.querySelector('textarea'),draft);
  assert.equal(draft.value,'Still writing');
  get('back').click();get('back').click();
  assert.ok(get('start'),'replaceState never adds an extra step');
  assert.equal(view.history.pushState,push);assert.equal(view.history.replaceState,replace);
 });
}

test('URL changes outside a live document fragment load fresh content, including after reloading an anchor',t=>{
 const {browser,frame,load,get}=fixture(t);
 browser.visit('/articles/');load();
 const first=frame();
 first.contentWindow.history.pushState(null,'','?cat=travel');
 get('back').click();
 assert.notEqual(frame(),first);
 assert.equal(frame().src,'https://blog.test/articles/');
 load();
 frame().contentWindow.history.pushState(null,'','#three');
 get('reload').click();load();
 const reloaded=frame();
 get('back').click();
 assert.notEqual(frame(),reloaded);
 assert.equal(frame().src,'https://blog.test/articles/');
});

test('a link into another Space instance stays outside the frame and restricted bookmarks stay in the browser history',t=>{
 const {window,get,browser,frame,load}=fixture(t);
 const external=get('bookmark="place"');
 let intercepted;
 function record(event){intercepted=event.defaultPrevented;event.preventDefault();}
 window.document.addEventListener('click',record,{once:true});
 external.click();
 assert.equal(intercepted,true);
 assert.equal(external.target,'');
 assert.equal(frame(),null);
 assert.match(get('preview').textContent,/Place/);
 assert.equal(get('external').href,'https://place.test/');
 assert.equal(get('external').target,'_blank');
 assert.ok(get('external').relList.contains('noopener'));
 get('back').click();
 assert.equal(window.document.activeElement,get('bookmark="place"'));
 browser.visit('/zh/');load();
 frame().contentWindow.history.pushState(null,'','/zh/projects/');
 load();
 assert.equal(frame(),null);
 assert.equal(get('external').href,'https://blog.test/zh/projects/');
 get('back').click();
 assert.equal(frame().src,'https://blog.test/zh/');
});

test('outstanding page loads preserve invalid or in-progress text, Esc uses the canonical destination',t=>{
 const {browser,get,address,load,key,frame,input,submit}=fixture(t);
 browser.visit('/zh/travel');
 const child=frame().contentDocument;
 child.defaultView.history.replaceState(null,'','/zh/travel/');
 input('javascript:alert(1)');submit();
 assert.equal(address.getAttribute('aria-invalid'),'true');
 load();
 assert.equal(get('content').getAttribute('aria-busy'),'false');
 assert.equal(get('external').href,'https://blog.test/zh/travel/');
 assert.equal(address.value,'javascript:alert(1)');
 assert.match(get('status').textContent,/请输入有效/);
 input('example');
 assert.equal(address.hasAttribute('aria-invalid'),false);
 assert.doesNotMatch(get('status').textContent,/请输入有效/);
 load();
 assert.equal(address.value,'example');
 assert.equal(key(address,'ArrowLeft',{altKey:true}),false);
 assert.equal(key(address,'Escape',{isComposing:true}),false);
 assert.equal(address.value,'example');
 assert.ok(key(address,'Escape'));
 assert.equal(address.value,'https://blog.test/zh/travel/');
 assert.equal(address.selectionEnd,address.value.length);
 get('back').click();
 assert.ok(get('start'),'a canonical redirect does not trap Back');
});

test('a first mouse click selects the URL, later cursor placement, drag and touch selections stay intact',t=>{
 const {window,browser,address,document,get,key}=fixture(t,'en');
 browser.visit('/travel/');
 function click(pointerType,start,end){
  address.dispatchEvent(new window.PointerEvent('pointerdown',{pointerType,button:0}));
  address.focus();address.setSelectionRange(start,end);
  address.dispatchEvent(new window.MouseEvent('click',{detail:1}));
  return [address.selectionStart,address.selectionEnd];
 }
 assert.deepEqual(click('mouse',4,4),[0,address.value.length]);
 assert.deepEqual(click('mouse',3,3),[3,3]);
 address.blur();assert.deepEqual(click('mouse',3,8),[3,8]);
 address.blur();assert.deepEqual(click('touch',4,4),[4,4]);
 assert.ok(key(address,'Escape'));
 assert.equal(document.activeElement,get('content'));
 assert.ok(key(get('content'),'F6'));
 assert.equal(document.activeElement,address);
 assert.equal(address.selectionStart,0);
 assert.equal(address.selectionEnd,address.value.length);
});

test('returning to a local page restores its scroll and stale frames cannot change the new view',t=>{
 const {window,browser,get,frame,load}=fixture(t);
 browser.visit('/articles/');
 const first=frame(),child=first.contentDocument;
 load();
 Object.defineProperty(child.defaultView,'scrollY',{value:410});
 child.dispatchEvent(new window.Event('scroll'));
 browser.visit('/travel/');
 load(first);
 assert.equal(get('content').getAttribute('aria-busy'),'true');
 assert.equal(get('address').value,'https://blog.test/travel/');
 get('back').click();
 const scroller={scrollTop:0};
 Object.defineProperty(frame().contentDocument,'scrollingElement',{value:scroller});
 load();
 assert.equal(scroller.scrollTop,410);
 get('reload').click();
 assert.equal(get('forward').disabled,false);
 get('back').click();
 assert.ok(get('start'));
});

test('history stores separate, bounded return points and drops stale forward entries',()=>{
 const history=createBrowserHistory();
 history.entry().scrollTop=10;
 history.visit('/a');history.visit('');
 assert.equal(history.entry().scrollTop,0);
 history.entry().scrollTop=22;
 history.back();history.back();
 assert.equal(history.entry().scrollTop,10);
 history.forward();history.forward();
 assert.equal(history.entry().scrollTop,22);
 history.back();history.visit('/b');
 assert.equal(history.canForward(),false);
 for(let n=0;n<50;++n)history.visit('/'+n);
 for(let n=0;n<50;++n)history.back();
 assert.equal(history.current(),'/10');
});

test('an HTTPS address outside the catalog gets a sandboxed page and a separate exit',t=>{
 const {input,submit,frame,get}=fixture(t);
 input('example.org/visit');submit();
 const page=frame();
 assert.equal(page.src,'https://example.org/visit');
 assert.equal(page.referrerPolicy,'no-referrer');
 assert.doesNotMatch(page.getAttribute('sandbox'),/allow-popups|allow-top-navigation/);
 assert.equal(get('external').href,page.src);
 get('back').click();assert.equal(frame(),null);
});

test('a local room link exits the frame before starting another renderer',t=>{
 const {browser,frame,load,get}=fixture(t);
 browser.visit('/zh/');load();
 const child=frame().contentDocument;
 const link=child.createElement('a');link.href='/zh/projects/#studio-products';
 child.append(link);link.click();
 assert.equal(frame(),null);
 assert.equal(get('external').href,'https://blog.test/zh/projects/#studio-products');
 get('back').click();assert.equal(frame().src,'https://blog.test/zh/');
});

test('address submission and new-context links in the blog stay in the same browser', t=>{
 const {window,get,address,frame,load,input,submit,browser}=fixture(t);
 window.open=()=>assert.fail('unexpected popup');
 input('place.test');submit();
 assert.ok(get('preview'));
 browser.visit('/zh/');load();
 const child=frame().contentDocument;
 const a=child.createElement('a');a.target='_blank';a.href='https://book.test/';
 child.append(a);a.click();
 assert.equal(frame().src,'https://book.test/');
 assert.doesNotMatch(frame().sandbox?.value||frame().getAttribute('sandbox'),/allow-popups/);
 get('back').click();
 assert.equal(address.value,'https://blog.test/zh/');
});
