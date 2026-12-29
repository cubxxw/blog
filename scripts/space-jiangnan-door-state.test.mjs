import {waterFall,submergedPose,passageStep,terraceStep,TERRACE} from '../assets/js/space/water-passage.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createJiangnanDoorExcursion, jiangnanDoorPoses, JIANGNAN_DOOR} from '../assets/js/space/jiangnan-door-state.mjs';
import {JIANGNAN_BOUNDS, jiangnanWalk} from '../assets/js/space/jiangnan-state.mjs';

function fixture() {
  let time = 0, id = 0;
  const timers = new Map(), phases = [];
  const machine = createJiangnanDoorExcursion({now:() => time,
    setTimer(fn, delay) {const key = ++id; timers.set(key, {fn, at:time + delay}); return key;},
    clearTimer(key) {timers.delete(key);}, onPhase:phase => phases.push(phase)});
  const advance = ms => {
    const end = time + ms;
    for (;;) {
      const next = [...timers].filter(([, timer]) => timer.at <= end).sort((a,b) => a[1].at-b[1].at)[0];
      if (!next) break;
      time = next[1].at; timers.delete(next[0]); next[1].fn();
    }
    time = end;
  };
  return {machine, timers, phases, advance};
}
const flush = () => Promise.resolve();
function complete(machine, run) {
  for (const next of ['opening','threshold','falling','submerged','returning','indoor']) assert.equal(machine.advance(run,next),true,next);
}

test('an excursion follows its deliberate ring once and ignores duplicate activation', () => {
  const f = fixture(), run = f.machine.begin();
  assert.ok(run > 0); assert.equal(f.machine.begin(),0);
  assert.equal(f.machine.advance(run,'submerged'),false);
  complete(f.machine,run);
  assert.equal(f.machine.phase,'indoor'); assert.equal(f.machine.check(run),false);
  assert.equal(f.machine.activeRun,0);
  assert.deepEqual(f.phases,['approaching','opening','threshold','falling','submerged','returning','indoor']);
});

test('a delayed camera callback from an aborted visit cannot advance a reopened door', async () => {
  const f = fixture(), first = f.machine.begin();
  let resolve;
  const delayed = new Promise(r => {resolve=r;}).then(() => f.machine.check(first) && f.machine.advance(first,'opening'));
  assert.equal(f.machine.abort(),true);
  const generation = f.machine.token, second = f.machine.begin();
  assert.ok(second > generation && second > first);
  resolve(); assert.equal(await delayed,false);
  assert.equal(f.machine.phase,'approaching'); assert.equal(f.machine.check(second),true);
});

test('a delayed callback after normal completion is also stale on the next visit', async () => {
  const f = fixture(), first = f.machine.begin();
  let resolve;
  const delayed = new Promise(r => {resolve=r;}).then(() => f.machine.advance(first,'opening'));
  complete(f.machine,first);
  assert.equal(f.machine.check(first),false);
  const second = f.machine.begin(); assert.ok(second > first);
  resolve(); assert.equal(await delayed,false); assert.equal(f.machine.phase,'approaching');
});

test('Escape invalidates pending camera work and beats from every active phase', async () => {
  for (const target of ['approaching','opening','threshold','falling','submerged','returning']) {
    const f = fixture(), first = f.machine.begin();
    for (const next of ['opening','threshold','falling','submerged','returning']) {
      if (f.machine.phase === target) break;
      assert.equal(f.machine.advance(first,next),true);
    }
    const beat = f.machine.wait(first,680), recovery = f.machine.recover();
    assert.ok(recovery > first,target); assert.equal(f.machine.phase,'returning');
    assert.equal(await beat,false); assert.equal(f.machine.check(first),false);
    assert.equal(f.machine.advance(recovery,'indoor'),true); assert.equal(f.timers.size,0);
  }
});

test('hidden time does not spend the remaining opening beat', async () => {
  const f = fixture(), run = f.machine.begin(); let done = false;
  const beat = f.machine.wait(run,680).then(value => {done=true; return value;});
  f.advance(220); f.machine.setPaused(true);
  assert.equal(f.timers.size,0); f.advance(8000); await flush(); assert.equal(done,false);
  f.machine.setPaused(false); f.advance(459); await flush(); assert.equal(done,false);
  f.advance(1); assert.equal(await beat,true);
});

test('a camera promise resolving while hidden waits at the visibility gate', async () => {
  const f = fixture(), run = f.machine.begin(); f.machine.setPaused(true);
  let done = false; const gate = f.machine.wait(run,0).then(value => {done=true; return value;});
  f.advance(4000); await flush(); assert.equal(done,false); assert.equal(f.timers.size,0);
  f.machine.setPaused(false); f.advance(0); assert.equal(await gate,true);
});

test('enabling quiet or reduced motion settles a current beat immediately without losing its run', async () => {
  const f = fixture(), run = f.machine.begin(), beat = f.machine.wait(run,680);
  f.advance(30); f.machine.setStill(true);
  assert.equal(await beat,true); assert.equal(f.timers.size,0);
  assert.equal(f.machine.check(run),true); assert.equal(f.machine.advance(run,'opening'),true);
  f.machine.setStill(false); const next = f.machine.wait(run,60); f.advance(60); assert.equal(await next,true);
});

test('quiet enabled while hidden preserves that freeze, then skips the beat on return', async () => {
  const f = fixture(), run = f.machine.begin(); let done = false;
  const beat = f.machine.wait(run,680).then(value => {done=true; return value;});
  f.machine.setPaused(true); f.machine.setStill(true); f.advance(2000); await flush(); assert.equal(done,false);
  f.machine.setPaused(false); f.advance(0); assert.equal(await beat,true); assert.equal(f.timers.size,0);
});

test('scene abort and disposal settle hidden beats and retain no timers or late callbacks', async () => {
  for (const method of ['abort','dispose']) {
    const f = fixture(), run = f.machine.begin(), beat = f.machine.wait(run,680);
    f.machine.setPaused(true); f.machine[method]();
    assert.equal(await beat,false); assert.equal(f.timers.size,0); assert.equal(f.machine.phase,'indoor');
    const phases = [...f.phases]; f.advance(5000); f.machine.setPaused(false); assert.deepEqual(f.phases,phases);
    assert.equal(f.machine.check(run),false);
    if (method === 'dispose') {assert.equal(f.machine.begin(),0); f.machine.dispose();}
  }
});

test('the visitor stays inside the open jambs, and the ordinary collision box remains closed', () => {
  const {threshold} = jiangnanDoorPoses(1.6), {opening,landing} = JIANGNAN_DOOR;
  for(const right of [-1,0,1]){
    let step=threshold;
    for(let i=0;i<80;i++){
      step=passageStep(step,{forward:1,right},.04,JIANGNAN_DOOR);
      assert.ok(step.x>opening.minX+.2&&step.x<opening.maxX-.2);
    }
    assert.equal(step.z,landing.z+landing.depth);
  }
  for(const x of [opening.minX+.081,opening.maxX-.081]){
    let view={...threshold,x,z:JIANGNAN_BOUNDS.maxZ,yaw:Math.PI};
    while(view.z<JIANGNAN_DOOR.wall.z-JIANGNAN_DOOR.wall.depth/2){
      const next=passageStep(view,{forward:1,right:0},1/60,JIANGNAN_DOOR);
      assert.ok(Math.abs(next.x-view.x)<=1.56/60);
      view=next;
    }
    assert.ok(view.x>opening.minX+.2&&view.x<opening.maxX-.2);
  }
  let pose={...threshold,yaw:Math.PI,pitch:0};
  for(let i=0;i<180;i++) pose=jiangnanWalk(pose,{forward:1},.04);
  assert.ok(pose.z <= JIANGNAN_BOUNDS.maxZ);
  for (const aspect of [.32,.55,1,1.6,3,NaN,-1]) {
    for (const view of Object.values(jiangnanDoorPoses(aspect))) for (const number of Object.values(view)) assert.ok(Number.isFinite(number));
  }
});

test('only an outward step between the terrace lanterns commits a crossing',()=>{
  for(const x of [-2,-1,0,1,2]){
    const start={x,z:TERRACE.edge+.04};
    const step=terraceStep(start,{x,z:start.z-.08});
    assert.equal(step.crossed,Math.abs(x)<=TERRACE.halfWidth);
    assert.equal(step.pose.z,TERRACE.edge);
    assert.equal(terraceStep(step.pose,{x:0,z:TERRACE.edge}).crossed,false);
    assert.equal(terraceStep(step.pose,start).crossed,false);
  }
  const f=fixture(),run=f.machine.beginDive();
  assert.ok(run);assert.equal(f.machine.beginDive(),0);
  assert.equal(f.machine.advance(run,'submerged'),true);
  f.machine.abort();assert.equal(f.machine.check(run),false);
});

test('walking up to the pool and back does not accumulate camera pitch',()=>{
  const start={x:0,z:-8.25,yaw:0,pitch:-.2};
  let view=start;
  for(let i=0;i<4;i++){
    view=terraceStep(view,{x:0,z:-10.5}).pose;
    assert.ok(view.pitch<-.5&&view.pitch>=-.75);
    view=terraceStep(view,{x:0,z:start.z}).pose;
    assert.ok(Math.abs(view.pitch-start.pitch)<1e-9);
  }
  const indoor={...start,z:3};
  assert.equal(terraceStep(indoor,{x:.1,z:2.96}).pose.pitch,start.pitch);
  const side={...start,x:3.5};
  assert.equal(terraceStep(side,{x:3.5,z:-10.5}).pose.pitch,start.pitch);
  const turned={...start,yaw:Math.PI};
  assert.equal(terraceStep(turned,{x:0,z:-10.5}).pose.pitch,turned.pitch);
});

test('both falls are continuous, frame-rate independent, forward facing and actually sink below the water',()=>{
  for(const direction of [-1,1]){
    const level=direction===1?JIANGNAN_DOOR.waterY:TERRACE.waterY;
    const start={x:.2,y:1.4,z:direction*3,yaw:direction===1?-Math.PI:0,pitch:-.06,fov:55};
    const motion=waterFall(start,level,direction);
    assert.deepEqual(motion.at(0),start);
    for(const hz of [24,30,60,120]){
      let previous=start;
      for(let i=1;i<=Math.ceil(motion.duration*hz/1000);i++){
        const pose=motion.at(i*1000/hz);
        assert.ok(pose.y<=previous.y&&(pose.z-previous.z)*direction>=0);
        assert.ok(Math.abs(pose.yaw-start.yaw)<.01);
        assert.ok(Object.values(pose).every(Number.isFinite));
        previous=pose;
      }
      assert.deepEqual(previous,motion.at(motion.duration));
      assert.deepEqual(submergedPose(previous,0,direction),previous);
      assert.ok(submergedPose(previous,1,direction).y<level-.45);
    }
  }
});
