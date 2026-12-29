import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../assets/js/vendor/three.module.min.js';
import {buildDesktopCase} from '../assets/js/space/retro-computer.mjs';
import {screenFit} from '../assets/js/space/world-state.mjs';
import {TABLE_VIEWS} from '../assets/js/space/world-details.mjs';
import {deskPose,mountWritingDesk} from '../assets/js/space/terrace-desk.mjs';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} differs from ${b}`);
const vector=(v,expected)=>v.toArray().forEach((value,i)=>close(value,expected[i]));

test('changing desks repeatedly preserves the physical pivot, clearance and original local coordinates',()=>{
  const group=new THREE.Group(),point=new THREE.Object3D();
  group.add(point);
  point.position.set(3.65,1.08,-2.5);
  const cases=[
    ['coast',[3.65,.8532,-2.5],[3.65,0,-1.4493]],
    ['mountain',[5.85,.8208,.95],[4.8392,0,.95]]
  ];
  for(let i=0;i<10;i++){
    const [theme,top,chair]=cases[i%2];
    mountWritingDesk({THREE,group,theme,screen:null});
    vector(point.getWorldPosition(new THREE.Vector3()),top);
    vector(point.position,[3.65,1.08,-2.5]);
    vector(group.localToWorld(new THREE.Vector3(3.65,0,-1.17)),chair);
  }
});

for(const theme of ['coast','mountain'])test(`${theme} keeps the entire live desktop centred at its original size`,()=>{
  const group=new THREE.Group(),screen=new THREE.Object3D();
  for(const [width,height] of [[1440,900],[390,844],[320,740],[568,320],[1024,320]]){
    const fit=screenFit({width,height});
    screen.scale.setScalar(fit.scale);
    mountWritingDesk({THREE,group,screen,theme});
    const pose=deskPose(theme,fit),camera=new THREE.PerspectiveCamera(pose.fov,width/height,.08,220);
    camera.position.set(pose.x,pose.y,pose.z);
    camera.rotation.set(pose.pitch,pose.yaw,0,'YXZ');
    camera.updateMatrixWorld();
    for(const side of [-1,1]){
      const corner=screen.localToWorld(new THREE.Vector3(side*width/2,side*height/2,0)).project(camera);
      close(corner.x,side*fit.visibleFraction);
      close(corner.y,side*fit.visibleFraction);
    }
    const eye=group.worldToLocal(camera.position.clone());
    assert.ok(eye.z>-1.17+.35,'the camera stays beyond the desk chair');
    assert.ok(theme==='coast'?pose.z<2.2:pose.x>1.85,'the workspace avoids the near coffee table');
    const monitor=group.localToWorld(new THREE.Vector3(3.65,1.89,-2.63)).project(camera);
    close(monitor.x,0);
    close(monitor.y,0);
  }
});

test('the original Porto monitor pick still strikes the smaller physical housing',t=>{
  const saved=Object.getOwnPropertyDescriptor(globalThis,'document');
  t.after(()=>{if(saved)Object.defineProperty(globalThis,'document',saved);else delete globalThis.document;});
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})};
  const group=new THREE.Group(),computer=new THREE.Group();
  group.add(computer);
  computer.position.set(3.65,0,-2.68);
  const shell=new THREE.MeshStandardMaterial(),resources=new Set([shell]),textures=new Set();
  t.after(()=>{for(const item of [...resources,...textures])item.dispose();});
  const body=buildDesktopCase({THREE,parent:computer,resources,textures,shell,trim:shell});
  body.position.set(0,1.89,.052);
  body.scale.set(1.875,1.8,1.6);
  mountWritingDesk({THREE,group,theme:'coast'});
  const origin=new THREE.Vector3(...TABLE_VIEWS.coast.position);
  const direction=new THREE.Vector3(3.65,1.86,-2.63).sub(origin).normalize();
  const ray=new THREE.Raycaster(origin,direction);
  assert.ok(ray.intersectObject(computer,true).length,'the original drag and click target is inside the bezel');
});
