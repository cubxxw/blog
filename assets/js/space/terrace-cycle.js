import {createJiangnanTime} from './jiangnan-time.mjs';
import {mountMagicClock} from './magic-clock.js';
import {mountRoomAudio} from './room-audio.js';
import {createRecordCatalog} from './record-catalog.js';

const day=86400;
const clamp=n=>Math.max(0,Math.min(1,n));
const ease=n=>n*n*(3-2*n);

export function terraceCycle({root,vista,sun,ambient,windowLight,pendant,renderer,still,quiet,wake,onClose}){
  const zh=document.documentElement.lang.startsWith('zh'),clocks=new Map();
  const records=createRecordCatalog();
  const label=root.querySelector('[data-terrace-time]');
  let storage,clock,sea,audio,transition,shadowKey,stamp;
  try{storage=window.localStorage;}catch{}
  const getTime=()=>clock.at();
  function finish(){
    if(!transition)return;
    if(transition.present)clock.returnNow();
    else clock.travelTo(transition.to);
    transition=null;stamp=null;wake();
  }
  function go(hour){
    const {unwrapped,seconds}=getTime(),present=hour===undefined;
    const delta=present?clock.presentAt().unwrapped-unwrapped:hour*3600-seconds;
    const span=((delta+day/2)%day+day)%day-day/2;
    clock.hold();
    transition={from:unwrapped,to:unwrapped+span,start:performance.now(),present};
    if(still())finish();
    wake();
  }
  const dial=mountMagicClock({root,zh,getTime,onClose,terrace:true,
    onGrab(){transition=null;clock.hold();},
    onTravel(seconds){transition=null;clock.travelTo(seconds,{persist:false});wake();},
    onCommit(){clock.commit();stamp=null;wake();},onPresent:()=>go(),onPreset:go});
  const midday=sun.color.clone().set('#fff3df');
  const amber=sun.color.clone().set('#ffb05a');
  const moon=sun.color.clone().set('#97baff');
  const pale=windowLight.color.clone().set('#c7deff');
  const lamp=windowLight.color.clone().set('#ffb16c');

  function light(state){
    const {hour,daylight,golden,sunStrength}=state;
    const altitude=Math.cos((hour-12)*Math.PI/12),az=clamp((hour-6)/12);
    const dayLight=ease(clamp((hour-5.03)/1.78))*ease(clamp((19.15-hour)/1.83));
    vista.solar.set(dayLight,golden,altitude,az);
    // Keep the summer and winter window bearings distinct. Quantize the
    // shadow pass only, so normal time does not redraw a depth map every frame.
    const key=Math.floor(hour*20);
    if(shadowKey!==key){
      shadowKey=key;
      sun.position.set((sea?-5.9:6.45)+(sea?11.8:-9.6)*az,3.2+Math.max(0,altitude)*(sea?9:7),-14);
      renderer.shadowMap.needsUpdate=true;
    }
    sun.color.copy(moon).lerp(midday,daylight).lerp(amber,golden*.78);
    sun.intensity=.13+sunStrength*(sea?3.1:1.36)*(.86+.14*dayLight);
    ambient.intensity=(sea?.23:.165)+(sea?.4:.33)*dayLight;
    windowLight.color.copy(moon).lerp(pale,dayLight).lerp(lamp,golden*.58);
    windowLight.intensity=1.18+(sea?2.66:2.07)*dayLight;
    pendant.intensity=(sea?1.83:2.77)+1.32*(1-dayLight);
  }
  function tick(time,animate,instruments,hover){
    if(transition){
      const progress=clamp((time-transition.start)/1050);
      if(still()||progress>=1)finish();
      else clock.travelTo(transition.from+(transition.to-transition.from)*ease(progress),{persist:false});
    }
    const state=getTime();
    light(state);
    // Readouts and accessibility state don't need frame-rate DOM mutations.
    if(stamp!==Math.floor(state.seconds)||transition){
      stamp=Math.floor(state.seconds);
      if(label&&label.textContent!==state.label)label.textContent=state.label;
      dial.update(state);
      const {hour,label:timeLabel,phase,seconds,borrowed,golden}=state;
      root.dataset.roomTime=JSON.stringify({hour,label:timeLabel,phase,seconds,borrowed,golden,rate:10});
    }
    const playing=root.dataset.roomSound==='playing';
    const track=Math.max(0,records.findIndex(r=>r.id===root.dataset.roomTrack));
    instruments.update(state,hover,playing,animate&&playing?audio?.musicSpectrum():null,Number(root.dataset.roomVolume??.6),track);
  }
  function player(){
    if(!audio)audio=mountRoomAudio({root,zh,assets:{},embedded:true,tracks:records,initialQuiet:quiet(),
      independentAmbience:true,rememberPlayback:false,
      onStateChange:detail=>{root.dispatchEvent(new CustomEvent('space:roomaudio',{detail}));wake();}});
    return audio;
  }
  return {
    select(id){
      finish();dial.hide();
      sea=id==='coast';
      if(!clocks.has(id))clocks.set(id,createJiangnanTime({storage,room:id,initialHour:sea?17.32:6.7}));
      clock=clocks.get(id);stamp=shadowKey=null;light(getTime());
    },
    open(kind){
      if(kind==='clock')dial.show();else dial.hide();
      if(kind==='speaker')player();
    },
    close(){dial.hide();finish();},
    toggleMusic:()=>player().toggle(),selectRecord:id=>player().selectTrack(id),
    tune(){
      if(quiet())return;
      const next=(records.findIndex(r=>r.id===root.dataset.roomTrack)+1)%records.length;
      player().selectTrack(records[next].id);
    },
    volume:value=>player().setVolume(value),
    setQuiet:value=>audio?.setQuiet(value),
    get moving(){return Boolean(transition);},
    tick,
    dispose(){dial.dispose();audio?.dispose();delete root.dataset.roomTime;}
  };
}
