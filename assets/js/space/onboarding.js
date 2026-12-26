import {createBoot,advanceBoot} from './onboarding.mjs';

export function mountOnboarding({root,enabled,onReveal}) {
  const panel=root.querySelector('[data-space-boot]');
  const status=panel.querySelector('[data-boot-status]'),skip=panel.querySelector('[data-boot-skip]');
  const progress=panel.querySelector('[data-boot-progress]'),count=panel.querySelector('[data-boot-count]');
  const scene=panel.querySelector('[data-boot-scene]');
  const title=panel.querySelector('[data-boot-title]');
  const zh=document.documentElement.lang.startsWith('zh'),t=(cn,en)=>zh?cn:en;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const controller=new AbortController();let timer,disposed=false,sceneId=root.dataset.cafeTheme||'jiangnan';
  let state=createBoot(performance.now(),{reduced:reduced.matches});
  function hide(){panel.hidden=true;root.dataset.bootState='complete';}
  function reveal(){
    if(disposed||panel.hidden||root.dataset.bootState==='revealing')return;
    const focused=panel.contains(document.activeElement);
    root.dataset.bootState='revealing';
    if(reduced.matches){hide();onReveal?.();}
    else{timer=setTimeout(()=>{hide();onReveal?.();},160);}
    if(focused)root.querySelector(root.dataset.cafeMode==='desktop'?'[data-space-menu-trigger]':'.space-world__canvas')?.focus({preventScroll:true});
  }
  function paint(){
    root.dataset.bootStage=String(state.stage);
    scene.textContent=sceneId;
    if(title)for(const art of panel.querySelectorAll('[data-boot-art]')){
      art.hidden=art.dataset.bootArt!==sceneId;
      if(!art.hidden&&title.textContent!==art.dataset.title)title.textContent=art.dataset.title;
    }
    progress.value=state.stage;
    count.textContent=String(state.stage);
    panel.querySelectorAll('[data-boot-step]').forEach((line,i)=>{
      const value=i<state.stage?'done':i===state.stage?(state.failed?'failed':'current'):'waiting';
      line.dataset.state=value;
      const mark=line.querySelector('[data-boot-mark]');
      if(mark)mark.textContent={done:'OK',current:'LOAD',waiting:'WAIT',failed:'FAIL'}[value];
      const time=line.querySelector('[data-boot-time]');
      if(time&&value==='done'&&!time.textContent)time.textContent=((performance.now()-state.startedAt)/1000).toFixed(3)+'s';
    });
    skip.hidden=state.finished;
    skip.disabled=state.finished;
    skip.textContent=t('打开工作区','Open workspace');
    const messages=[t('正在载入场景…','Loading the scene…'),t('正在准备工作区…','Preparing your workspace…'),t('正在绘制房间…','Drawing the room…'),t('准备好了。','Ready.')];
    const message=state.failed?t('场景暂时无法启动，可以直接打开工作区。','The room is unavailable. You can open the workspace.'):messages[state.stage];
    if(status.textContent!==message)status.textContent=message;
    if(state.finished)reveal();
  }
  function event(name){
    if(disposed)return;
    if(name==='failure'){
      clearTimeout(timer);
      // Once a frame has already started the reveal, failure recovery owns the
      // workspace. Do not leave a transparent, permanently active boot panel.
      if(state.finished){dismiss();return;}
    }
    state=advanceBoot(state,name,performance.now());
    if(!panel.hidden)paint();
  }
  skip.addEventListener('click',()=>{
    if(state.finished)return;
    dismiss();onReveal?.({workspace:true,failed:state.failed});
  },{signal:controller.signal});
  reduced.addEventListener('change',()=>{
    if(reduced.matches&&!panel.hidden){state={...state,quick:true};event('tick');}
  },{signal:controller.signal});
  function dismiss(){clearTimeout(timer);hide();}
  function begin({scene:nextScene=root.dataset.cafeTheme||'jiangnan'}={}){
    if(disposed)return;
    clearTimeout(timer);state=createBoot(performance.now(),{reduced:reduced.matches});sceneId=nextScene;
    panel.querySelectorAll('[data-boot-time]').forEach(time=>{time.textContent='';});
    const log=panel.querySelector('.space-boot__log');
    if(log)log.open=false;
    panel.hidden=false;root.dataset.bootState='loading';
    paint();panel.focus({preventScroll:true});
  }
  function replay(){
    if(disposed)return;
    begin();
    // Replays describe an already painted room; they must not manufacture work.
    event('frame');
  }
  if(!enabled)dismiss();else{root.dataset.bootState='loading';paint();}
  function dispose(){disposed=true;clearTimeout(timer);controller.abort();}
  window.addEventListener('pagehide',e=>{if(!e.persisted)dispose();},{signal:controller.signal});
  return {event,dismiss,begin,replay,get active(){return !panel.hidden;},dispose};
}
