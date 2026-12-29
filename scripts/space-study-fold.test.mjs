import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createStudyFold} from '../assets/js/space/study-fold.js';

function fixture(t) {
  const {window} = new JSDOM('<main data-world-ready="true" data-cafe-mode="cafe"></main><iframe></iframe>',{pretendToBeVisual:true});
  const {document} = window;
  const root = document.querySelector('main');
  const home = document.querySelector('iframe').contentDocument;
  home.body.innerHTML = '<div class="study-view"></div>';
  home.body.firstChild.getBoundingClientRect = () => ({left:600,top:80,width:360,height:240,bottom:320});
  const abort = new window.AbortController();
  const animations = [];
  root.animate = (keys,options) => {
    const {promise,resolve,reject} = Promise.withResolvers();
    const animation = {keys,options,finished:promise,finish:resolve,cancel:reject};
    animations.push(animation);
    return animation;
  };
  const fold = createStudyFold(root,abort.signal);
  t.after(() => {abort.abort();window.close();});
  return {fold,home,root,window,animations,abort,html:document.documentElement};
}

test('a burst of clicks owns one shot and only the current shot may finish',async t => {
  const {fold,home,html,animations} = fixture(t);
  let opens=0, closes=0;
  fold.play(home,false,()=>opens++);
  assert.equal(opens,1);
  for(let i=0;i<12;i++)fold.play(home,true,()=>closes++);
  await Promise.resolve();
  assert.equal(animations.length,2);
  assert.deepEqual(animations[0].keys[2].transform,animations[1].keys[0].transform);
  assert.equal(html.dataset.studyShot,'enter');
  assert.equal(closes,0);
  animations[1].finish();
  await Promise.resolve();
  assert.equal(closes,1);
  assert.equal(html.dataset.studyShot,undefined);
  assert.equal(home.documentElement.dataset.studyHandoff,undefined);
});

test('resize and tab suspension settle once, disposal releases both documents without navigation',async t => {
  const {fold,home,html,window,abort} = fixture(t);
  let closes=0;
  for (const [target,event] of [[window,'resize'],[window.document,'visibilitychange'],[window,'pagehide']]){
    fold.play(home,true,()=>closes++);
    target.dispatchEvent(new window.Event(event));
    target.dispatchEvent(new window.Event(event));
    assert.equal(html.dataset.studyShot,undefined);
  }
  fold.play(home,true,()=>closes++);
  abort.abort();
  await Promise.resolve();
  assert.equal(closes,3);
  assert.equal(fold.entering,false);
  assert.equal(home.documentElement.dataset.studyHandoff,undefined);
});

test('an out-of-view frame or unavailable animation cannot block the link',t => {
  const {fold,root,home,html,animations} = fixture(t);
  let closes=0;
  root.animate=()=>{throw new Error('unavailable');};
  fold.play(home,true,()=>closes++);
  home.body.firstChild.getBoundingClientRect=()=>({width:360,height:240,top:-100,bottom:140});
  fold.play(home,true,()=>closes++);
  assert.equal(closes,2);
  assert.equal(animations.length,0);
  assert.equal(html.dataset.studyShot,undefined);
});

test('Escape in mid-return reverses the exact running frame only once',async t => {
  const {fold,home,animations,html}=fixture(t);
  let closes=0, reversals=0;
  fold.play(home,false,()=>{});
  const current=animations[0];
  current.currentTime=248;
  current.reverse=()=>reversals++;
  fold.play(home,true,()=>closes++);
  fold.play(home,true,()=>closes++);
  assert.equal(animations.length,1);
  assert.equal(current.currentTime,248);
  assert.equal(reversals,1);
  assert.equal(html.dataset.studyShot,'enter');
  current.finish();
  await Promise.resolve();
  assert.equal(closes,1);
  assert.equal(html.dataset.studyShot,undefined);
});
