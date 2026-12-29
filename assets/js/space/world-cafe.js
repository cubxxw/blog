import { TERRACE, terraceStep, waterFall, submergedPose, rippleSurface } from './water-passage.mjs';
import { createJiangnanDoorExcursion } from './jiangnan-door-state.mjs';
import { createJiangnanDoorFade } from './jiangnan-door-fade.mjs';
import { movePreservingState } from '../dom-transfer.mjs';
import { roomRenderer } from './room-renderer.js';
import * as THREE from 'three';
import { buildDesktopCase, buildKeycaps } from './retro-computer.mjs';
import { CSS3DRenderer, CSS3DObject } from '../vendor/CSS3DRenderer.js';
import { worldRenderBudget, worldPixelRatio } from './world-render-budget.mjs';
import { cafeWalk, travelPose, screenFit } from './world-state.mjs';
import { createCafeResident } from './world-cat.js';
import { createCafeDetails } from './world-details.js';
import { inspectView, tabletopProfile, TABLE_VIEWS } from './world-details.mjs';
import { createWorldMaterials } from './world-materials.js';
import { addLivedDetails } from './world-props.js';
import { buildTerraceRoom, firstTerraceHit, terraceLayouts } from './terrace-room.js';
import { mountWritingDesk,deskPose } from './terrace-desk.mjs';
import { cupSteam, createFinishes, dressInterior } from './terrace-interior.js';
import { setStillLife } from './terrace-still-life.js';
import { terraceCycle } from './terrace-cycle.js';
import { terraceDiary } from './terrace-diary.js';
import { terraceInstruments } from './terrace-instruments.js';
import { terraceVista } from './terrace-vista.js';
import { CAFE_LIGHT, DECK_TOP } from './world-landscape.mjs';

// Read the actual tessellated surface rather than the analytic height field:
// metre-sized ground triangles can sit slightly above/below that function.
export function createCafeSteppingStones(ground,parent,geometry,material,offset=0){
  const p=ground.geometry.attributes.position,index=ground.geometry.index,{widthSegments:columns,heightSegments:rows}=ground.geometry.parameters,firstX=p.getX(0),firstZ=p.getZ(0),dx=p.getX(1)-firstX,dz=p.getZ(columns+1)-firstZ;
  const ray=new THREE.Ray(new THREE.Vector3(),new THREE.Vector3(0,-1,0)),a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),hit=new THREE.Vector3();
  const support=(x,z)=>{const col=Math.max(0,Math.min(columns-1,Math.floor((x-firstX)/dx))),row=Math.max(0,Math.min(rows-1,Math.floor((z-firstZ)/dz))),start=(row*columns+col)*6;ray.origin.set(x,1,z);for(let t=0;t<2;t++){a.fromBufferAttribute(p,index.getX(start+t*3));b.fromBufferAttribute(p,index.getX(start+t*3+1));c.fromBufferAttribute(p,index.getX(start+t*3+2));if(ray.intersectTriangle(a,b,c,false,hit))return hit.y;}throw new Error('Stepping stone has no ground support');};
  const stones=[];for(let i=0;i<6;i++){const x=offset-.4+Math.sin(i)*.2,z=-10.8-i*.65;let lowest=support(x,z);for(let j=0;j<40;j++){const angle=j*Math.PI/20;lowest=Math.min(lowest,support(x+Math.cos(angle)*.3,z+Math.sin(angle)*.3));}const stone=new THREE.Mesh(geometry,material);stone.position.set(x,lowest-.004+.07/2,z);stone.scale.set(.3,.07,.3);stone.castShadow=stone.receiveShadow=true;parent.add(stone);stones.push(stone);}return stones;
}

// Three r160 and its CSS3D renderer share one camera. The live workspace is a
// real DOM plane in the room; apps and their private state are never duplicated.
export function createCafeWorld({ root, theme, workspaceScroll, doorWater, preparePassage, crossWater, onComputer, onNotebook, onPen, onTravel, onFailure, isBlocked, catAsset, photoAsset, latteAsset, themes, materialBase, books=[], onDetail, onInspect, onRetreat, onCat, composition='human' }) {
  const host=document.createElement('div');host.className='space-world';
  const renderer=roomRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
  root.prepend(host);
  const renderBudget=worldRenderBudget(renderer.getContext());
  renderer.setPixelRatio(worldPixelRatio(root.clientWidth||innerWidth,root.clientHeight||innerHeight,devicePixelRatio,renderBudget));
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.08;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.domElement.className='space-world__canvas';renderer.domElement.tabIndex=0;
  renderer.domElement.setAttribute('aria-label',document.documentElement.lang.startsWith('zh')?'三维咖啡馆。WASD 或方向键行走，拖动看四周。':'3D café. Walk with WASD or arrow keys; drag to look around.');
  host.append(renderer.domElement);
  const css=new CSS3DRenderer();css.domElement.className='space-world__css';host.append(css.domElement);
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(48,1,.08,220);
  camera.rotation.order='YXZ';
  const room=new THREE.Group(), outdoors=new THREE.Group();scene.add(room,outdoors);
  const resources=new Set(), textures=new Set();
  let disposed=false,mode='intro',moving=null,frame=0,last=0,elapsed=0,drag=null,themeId=theme,initialized=false,drawing=false;
  let quiet=false,resident,lastPaint=0,catStamp=0,firstPending=true,resolveFirst;
  const firstFrame=new Promise(resolve=>{resolveFirst=resolve;});
  const settleFirst=value=>{if(firstPending){firstPending=false;resolveFirst(value);}};
  function wake(){if(initialized&&!disposed&&!frame&&!drawing){last=0;frame=requestAnimationFrame(tick);}}
  const keys=new Set(),touchKeys=new Set();const abort=new AbortController();
  const listen=(target,type,fn,opts={})=>target.addEventListener(type,fn,{...opts,signal:abort.signal});
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const finishesBase=materialBase+'../interiors-v1/';
  root.dataset.worldPbrMaps='0';
  const pbr=createWorldMaterials({base:finishesBase,renderer,resources,textures,isDisposed:()=>disposed,wake,root});
  const finishes=createFinishes({base:finishesBase,textures,wake,isDisposed:()=>disposed});
  let seed=79;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const mat=(color,roughness=.75,extra={})=>{const m=new THREE.MeshStandardMaterial({color,roughness,envMapIntensity:.24,...extra});resources.add(m);return m;};
  const geometry=g=>{resources.add(g);return g;};
  const boxGeometry=geometry(new THREE.BoxGeometry(1,1,1));
  const cylinderGeometry=geometry(new THREE.CylinderGeometry(1,1,1,20));
  const sphereGeometry=geometry(new THREE.SphereGeometry(1,20,14));
  const woodTexture=(base,streak)=>{
    const c=document.createElement('canvas');c.width=512;c.height=512;const ctx=c.getContext('2d');
    ctx.fillStyle=base;ctx.fillRect(0,0,512,512);
    for(let i=0;i<320;i++){const y=random()*512;ctx.strokeStyle=streak;ctx.globalAlpha=.012+random()*.04;ctx.lineWidth=.4+random()*1.4;ctx.beginPath();ctx.moveTo(0,y);ctx.bezierCurveTo(170,y+random()*12,340,y-random()*12,512,y+random()*5);ctx.stroke();}
    ctx.globalAlpha=1;const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;textures.add(texture);return texture;
  };
  const oakMap=woodTexture('#c8ac82','#6c5236'),walnutMap=woodTexture('#96714f','#30241b');
  const oak=mat('#f0e7d7',.66,{map:oakMap,bumpMap:oakMap,bumpScale:.004});
  const walnut=mat('#d5c3ad',.68,{map:walnutMap,bumpMap:walnutMap,bumpScale:.003});
  const grain=document.createElement('canvas');grain.width=grain.height=128;const gc=grain.getContext('2d');gc.fillStyle='#808080';gc.fillRect(0,0,128,128);for(let i=0;i<3600;i++){const shade=120+Math.floor(random()*16);gc.fillStyle=`rgb(${shade},${shade},${shade})`;gc.fillRect(random()*128,random()*128,1,1);}const grainMap=new THREE.CanvasTexture(grain);grainMap.wrapS=grainMap.wrapT=THREE.RepeatWrapping;grainMap.repeat.set(8,8);textures.add(grainMap);
  const plaster=mat('#d9d3c7',.96,{bumpMap:grainMap,bumpScale:.003}),paper=mat('#eee8d8',.95),stone=mat('#aaa99e',.7,{bumpMap:grainMap,bumpScale:.003}),black=mat('#282c29',.48),brass=mat('#b89a57',.28,{metalness:.78,envMapIntensity:.65}),linen=mat('#b7b6a7');
  pbr.bind(oak,'wood_table_001',{metres:1.2,normal:.20,roughness:.58});pbr.bind(walnut,'wood_table_001',{metres:1.55,normal:.24,roughness:.47,tint:'#b59477'});pbr.bind(plaster,'painted_plaster_wall',{metres:2,normal:.12,roughness:.85});pbr.bind(stone,'rock_boulder_dry',{metres:.8,normal:.12,roughness:.65});
  const mesh=(g,m,x,y,z,parent=room)=>{const v=new THREE.Mesh(g,m);v.position.set(x,y,z);v.castShadow=true;v.receiveShadow=true;parent.add(v);return v;};
  const box=(x,y,z,w,h,d,m,parent=room)=>{const v=mesh(boxGeometry,m,x,y,z,parent);v.scale.set(w,h,d);return v;};
  const cyl=(x,y,z,r,h,m,parent=room)=>{const v=mesh(cylinderGeometry,m,x,y,z,parent);v.scale.set(r,h,r);return v;};
  const sphere=(x,y,z,r,m,parent=room)=>{const v=mesh(sphereGeometry,m,x,y,z,parent);v.scale.setScalar(r);return v;};
  const segment=(a,b,r,m,parent=room)=>{const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),v=cyl(...start.clone().add(end).multiplyScalar(.5).toArray(),r,start.distanceTo(end),m,parent);v.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),end.sub(start).normalize());return v;};
  const torus=(x,y,z,r,tube,m,parent=room,arc=Math.PI*2)=>mesh(geometry(new THREE.TorusGeometry(r,tube,8,40,arc)),m,x,y,z,parent);
  const details=createCafeDetails({resources,textures,isDisposed:()=>disposed,wake,latteAsset,books,signal:abort.signal});
  const detailGroups=[],cup=(x,supportSurfaceY,z,parent=room,variant='latte')=>{const group=details.cup(x,supportSurfaceY,z,parent,variant);if(Math.abs(x+.05)<.001&&Math.abs(z-1.3)<.001)detailGroups.push(group);return group;};
  const backShape=new THREE.Shape();backShape.moveTo(-.28,0);backShape.lineTo(.28,0);backShape.lineTo(.28,.12);backShape.quadraticCurveTo(.28,.24,.15,.24);backShape.lineTo(-.15,.24);backShape.quadraticCurveTo(-.28,.24,-.28,.12);backShape.closePath();
  const chairBack=geometry(new THREE.ExtrudeGeometry(backShape,{depth:.045,bevelEnabled:true,bevelSize:.015,bevelThickness:.012,bevelSegments:2,steps:1}));
  function chair(x,z,rotation=0,parent=room) {
    const group=new THREE.Group();group.position.set(x,0,z);group.rotation.y=rotation;parent.add(group);
    box(0,.48,0,.56,.1,.55,walnut,group);box(0,.545,0,.49,.05,.48,linen,group);
    for(const dx of [-.22,.22])for(const dz of [-.2,.2])box(dx,.25,dz,.042,.48,.042,walnut,group);
    for(const dx of [-.23,.23])box(dx,.83,-.21,.04,.64,.04,walnut,group);
    mesh(chairBack,walnut,0,.94,-.25,group);
  }
  const setting=new THREE.Group();
  room.add(setting);
  cup(-.05,.785,1.30);
  // The fixed floor carries the furniture and live workspace. Window
  // frames, threshold and exterior belong to the selected terrace.
  box(0,-.12,.3,14,.22,10.4,oak);
  const floorMap=oak.map.clone();textures.add(floorMap);floorMap.repeat.set(4,4);
  floorMap.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const floor=mat('#f7f1e6',.86,{map:floorMap});box(0,.001,.3,13.8,.014,10.2,floor);
  const floorTint=()=>floor.color.set(themeId==='coast'?'#d5b38f':'#9c8070');
  pbr.bind(floor,'wood_floor',{metres:2.4,normal:.22,roughness:.71,onMap:floorTint});
  // Roof and joists shared by both terraces.
  box(-4.9,4.22,.3,4.2,.14,10.6,plaster);box(4.9,4.22,.3,4.2,.14,10.6,plaster);
  for(let z=-4.5;z<5.8;z+=1.35)box(0,4.11,z,14,.2,.12,walnut);
  // Window seats and low shelving.
  box(-5.9,.28,3.2,1.1,.5,2.5,oak);box(-5.88,.58,3.2,1.06,.16,2.45,linen);
  for(const z of [2.5,3.6])box(-6.35,.82,z,.17,.48,.65,linen).rotation.z=-.08;
  detailGroups.push(details.bookshelf(room,oak,brass));
  // The complete writing desk changes sides with its live display.
  const deskGroup=new THREE.Group();
  let cssObject=null;
  const barGroup=new THREE.Group();
  const barStart=room.children.length;
  // Espresso bar: a stone counter, coffee machine, cups and supplies.
  box(-5, .53,-2.45,2.5,1.02,2.5,walnut);box(-5,1.07,-2.45,2.65,.13,2.65,stone);
  for(let x=-6.1;x<-3.8;x+=.12)box(x,.52,-1.18,.035,.85,.02,oak);
  box(-5.15,1.44,-2.85,1.02,.63,.6,black);box(-5.15,1.73,-2.85,1.08,.05,.65,brass);
  box(-5.15,1.29,-2.52,.98,.04,.21,brass);
  const steel=mat('#a5aaa4',.24,{metalness:.86,envMapIntensity:.85});
  for(let i=0;i<15;i++)box(-5.59+i*.063,1.312,-2.52,.007,.004,.18,steel).castShadow=false;
  box(-5.15,1.48,-2.542,.82,.19,.012,steel);
  for(const x of [-5.54,-4.76]){const dial=torus(x,1.63,-2.538,.028,.006,brass);cyl(x,1.63,-2.53,.017,.025,black).rotation.x=Math.PI/2;dial.castShadow=false;}
  for(const x of [-5.4,-5.0]){cyl(x,1.49,-2.5,.07,.12,brass);box(x,1.48,-2.38,.04,.03,.21,black);cup(x,1.31,-2.51,room,'empty');}
  for(let i=0;i<3;i++)cup(-5.48+i*.33,1.755,-2.85,room,'empty');
  cyl(-4.15,1.485,-3.02,.13,.7,black);sphere(-4.15,1.95,-3.02,.17,mat('#a17e52',.3,{transparent:true,opacity:.65}));
  const jars=mat('#8c8064',.45);for(let i=0;i<3;i++){cyl(-5.8+i*.55,1.305,-3.36,.12,.34,jars);cyl(-5.8+i*.55,1.49,-3.36,.13,.03,walnut);}
  for(let i=0;i<3;i++)cup(-4.35,1.135,-2.35+i*.32,room,'empty');
  barGroup.add(...room.children.slice(barStart));
  const deskStart=room.children.length;
  // Owner's desk. This computer is raycastable, not a flat image hotspot.
  box(3.65,1.02,-2.5,3.1,.12,1.2,oak);
  for(const x of [2.27,5.03])for(const z of [-3,-2])box(x,.51,z,.07,1,.07,walnut);
  // Recessed apron and brass label pulls follow the desk when it turns
  // against the lodge wall. Keep the knee space free under the monitor.
  box(3.65,.9,-2.032,2.76,.115,.061,walnut);
  box(3.65,.953,-1.937,3.07,.015,.014,brass);
  box(2.65,.544,-2.501,.694,.83,1.039,walnut);
  for(let i=0;i<3;i++){
    const y=.275+i*.269;
    box(2.65,y,-1.972,.638,.245,.052,oak);
    box(2.65,y,-1.943,.579,.194,.013,walnut);
    box(2.65,y+.017,-1.933,.19,.077,.014,brass);
    box(2.65,y+.024,-1.924,.154,.04,.005,paper);
    box(2.65,y-.007,-1.905,.19,.015,.053,brass);
  }
  for(const x of [2.27,5.03])for(const z of [-3,-2])box(x,.045,z,.077,.085,.077,brass);
  chair(3.65,-1.17,Math.PI);cup(4.72,1.08,-2.12);
  box(2.36,1.1125,-2.24,.4,.065,.55,mat('#45564b')).rotation.y=-.08;
  box(2.39,1.159,-2.29,.35,.028,.5,paper).rotation.y=.12;
  // A real travel photograph, mounted with a matte rather than stretched.
  box(2.52,1.325,-2.78,.7,.49,.045,walnut);
  box(2.52,1.325,-2.75,.64,.43,.01,paper);
  if(photoAsset){
    const photoMaterial=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.85});resources.add(photoMaterial);
    const picture=mesh(geometry(new THREE.PlaneGeometry(1,1)),photoMaterial,2.52,1.325,-2.739);picture.visible=false;
    new THREE.TextureLoader().load(photoAsset,texture=>{
      if(disposed){texture.dispose();return;}textures.add(texture);texture.colorSpace=THREE.SRGBColorSpace;
      const ratio=texture.image.width/texture.image.height;picture.scale.set(Math.min(.57,.36*ratio),Math.min(.36,.57/ratio),1);
      photoMaterial.map=texture;photoMaterial.needsUpdate=true;picture.visible=true;wake();
    },undefined,()=>{});
  }
  const computer=new THREE.Group();computer.position.set(3.65,0,-2.68);room.add(computer);
  computer.userData.inspect='computer';
  const chassis=buildDesktopCase({THREE,parent:computer,resources,textures,shell:paper,trim:stone});
  chassis.position.set(0,1.89,.052);chassis.scale.set(1.875,1.8,1.6);
  box(0,1.125,-.11,1.38,.09,.48,stone,computer);
  const c=document.createElement('canvas');c.width=1024;c.height=640;const ctx=c.getContext('2d');
  // The sleeping display echoes the room palette without an illuminated
  // logo competing with the view. The live DOM takes over on approach.
  function paintStandby(sea){
    const wash=ctx.createLinearGradient(0,0,0,640);
    wash.addColorStop(0,sea?'#547488':'#464357');wash.addColorStop(1,sea?'#ffdfb3':'#df9f80');
    ctx.fillStyle=wash;ctx.fillRect(0,0,1024,640);
    ctx.fillStyle='#ffedce';ctx.beginPath();ctx.arc(sea?648:326,223,57,0,2*Math.PI);ctx.fill();
    const colors=sea?['#526e7c','#375764','#25434e','#192f35']:['#66607a','#48455a','#363043','#211f2d'];
    colors.forEach((color,i)=>{
      ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(0,640);
      for(let x=0;x<=1024;x+=8){
        const wave=Math.sin(x*.009+i*3)+.47*Math.sin(x*.023+i*.7)+.15*Math.sin(x*.067+i);
        ctx.lineTo(x,315+i*76+wave*(sea?9:58));
      }
      ctx.lineTo(1024,640);ctx.fill();
    });
    ctx.textAlign='left';ctx.fillStyle='#f0eadb';ctx.font='36px monospace';
    ctx.fillText(sea?'PORTO':'NAGAWA',48,586);
    screenTexture.needsUpdate=true;
  }
  const screenTexture=new THREE.CanvasTexture(c);screenTexture.colorSpace=THREE.SRGBColorSpace;textures.add(screenTexture);
  const display=mesh(geometry(new THREE.PlaneGeometry(1.5,.9)),new THREE.MeshBasicMaterial({map:screenTexture}),0,1.89,.051,computer);resources.add(display.material);
  box(0,1.11,.55,.83,.035,.3,paper,computer);
  const keysOnDesk=buildKeycaps({THREE,parent:computer,resources,material:paper});
  keysOnDesk.position.set(0,1.1275,.55);keysOnDesk.scale.setScalar(1.5);
  box(.59,1.11,.57,.15,.035,.24,stone,computer);
  // Reparent before batching. Desk coordinates remain local, so the
  // cabinet, chair, keycaps and CSS screen share a single pivot.
  deskGroup.add(...room.children.slice(deskStart));
  addLivedDetails({room,deskGroup,barGroup,resources,materials:{wood:walnut,cloth:linen,steel}});
  batchStatic(deskGroup,[computer]);
  batchStatic(barGroup);
  room.add(deskGroup,barGroup);

  const readingLight=new THREE.PointLight('#ffbb71',.1,1.2,2);
  const barLight=new THREE.SpotLight('#ffcf94',5.2,5,1,.83,2);
  const pendant=new THREE.PointLight('#ffdb9d',1.5,4,2);
  const hearthLight=new THREE.PointLight('#ff873a',2.2,2.9,2);
  scene.add(readingLight,barLight,barLight.target,pendant,hearthLight);
  const windowLight=new THREE.PointLight('#ffd49d',4,4,2);
  windowLight.position.set(-2.23,2.03,-2.08);scene.add(windowLight);
  const ambient=new THREE.HemisphereLight('#d7e3e1','#70695b',CAFE_LIGHT.ambient);scene.add(ambient);
  const sun=new THREE.DirectionalLight('#fff8e9',CAFE_LIGHT.sun);sun.position.set(-8,11,-9);sun.castShadow=true;sun.target.position.set(0,.5,0);scene.add(sun.target);
  sun.shadow.mapSize.set(renderBudget.shadowSize,renderBudget.shadowSize);Object.assign(sun.shadow.camera,CAFE_LIGHT.shadow);Object.assign(sun.shadow.camera,{left:-7.6,right:7.6,top:6.1,bottom:-6.1});sun.shadow.camera.updateProjectionMatrix();sun.shadow.radius=3;sun.shadow.bias=-.0003;sun.shadow.normalBias=.006;scene.add(sun);
  const vista=terraceVista({scene,resources,textures,root,themes,wake});
  const environmentResources=new Set(),environmentMaterials=new Map();
  const envMat=(color,extra={})=>{const key=color+JSON.stringify(Object.entries(extra).map(([k,v])=>[k,v?.uuid||v]));if(environmentMaterials.has(key))return environmentMaterials.get(key);const m=new THREE.MeshStandardMaterial({color,roughness:.9,...extra});environmentResources.add(m);environmentMaterials.set(key,m);return m;};
  const envGeo=g=>{environmentResources.add(g);return g;};
  function batchStatic(group,keep=[]) {
    group.updateMatrixWorld(true);const buckets=new Map();
    group.traverse(object=>{
      if(!object.isMesh||object.isInstancedMesh||keep.includes(object))return;
      let parent=object.parent,detail=object.userData.inspect;while(parent&&parent!==group){if(keep.includes(parent))return;detail ||= parent.userData.inspect;parent=parent.parent;}
      const key=object.geometry.uuid+':'+object.material.uuid+':'+object.castShadow+':'+(detail||'');
      if(detail)object.userData.inspect=detail;
      if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(object);
    });
    for(const meshes of buckets.values()){
      if(meshes.length<2)continue;
      const first=meshes[0],instances=new THREE.InstancedMesh(first.geometry,first.material,meshes.length);
      meshes.forEach((object,index)=>{instances.setMatrixAt(index,object.matrixWorld);object.removeFromParent();});
      instances.castShadow=first.castShadow;instances.receiveShadow=first.receiveShadow;if(first.userData.inspect)instances.userData.inspect=first.userData.inspect;group.add(instances);
    }
  }
  batchStatic(room,[deskGroup,barGroup,...detailGroups]);
  const layouts=terraceLayouts(setting,outdoors,buildLayout);
  function disposeEnvironment() {
    layouts.dispose();
    for(const r of environmentResources){if(r.isMaterial)pbr.detach(r);r.dispose();}
    environmentResources.clear();environmentMaterials.clear();
  }
  let roomReflection;
  function bindReflection(group){
    if(!roomReflection)return;
    group.traverse(object=>{
      const materials=Array.isArray(object.material)?object.material:[object.material];
      for(const material of materials){
        if(!material?.isMeshStandardMaterial||material.envMap===roomReflection)continue;
        material.envMap=roomReflection;
        material.needsUpdate=true;
      }
    });
  }
  // A recessed pool set into the bank immediately beyond the open doors.
  // Both lanterns sit outside the walkable width, with the same opening in
  // every landscape. The near rim is the actual end of the oak boards.
  let pool;
  function buildPool(outdoors){
    const {edge,waterY}=TERRACE;
    const pool=rippleSurface(THREE,environmentResources,{width:2.92,depth:2.2,x:0,y:waterY,z:edge-1.1});
    pool.material.uniforms.seconds=vista.clock;
    outdoors.add(pool);
    const glow=envMat('#fff1cb',{emissive:'#ffab55',emissiveIntensity:1.7});
    for(const side of [-1,1]){
      const x=side*1.48;
      box(side*2.09,-.41,edge-1.1,1.34,.67,2.22,stone,outdoors);
      box(x,-.05,edge-1.1,.14,.09,2.27,walnut,outdoors);
      box(x,.14,edge+.11,.105,.47,.105,walnut,outdoors);
      for(const y of [.36,.66])box(x,y,edge+.11,.235,.035,.235,walnut,outdoors);
      box(x,.51,edge+.11,.168,.29,.168,glow,outdoors);
      for(const dx of [-.09,.09])for(const dz of [-.09,.09])box(x+dx,.51,edge+.11+dz,.015,.29,.015,walnut,outdoors);
    }
    box(0,-.41,edge-2.61,5.52,.67,.92,stone,outdoors);
    box(0,-.045,edge-2.21,3.1,.09,.14,walnut,outdoors);
    box(0,-.44,edge+.08,3.1,.52,.16,walnut,outdoors);
    return pool;
  }
  const still=()=>quiet||reduced.matches;
  const cycle=terraceCycle({root,vista,sun,ambient,windowLight,pendant,renderer,still,quiet:()=>quiet,wake,onClose:onRetreat});
  let instruments,diary,lamp,hover=null;
  const lightButton=root.querySelector('[data-terrace-lamp]');
  function toggleLamp(){
    if(!lamp||mode!=='roam'||isBlocked())return;
    lamp.on=!lamp.on;
    lightButton.setAttribute('aria-pressed',String(lamp.on));
    wake();
  }
  listen(lightButton,'click',toggleLamp);
  function setTheme(id) {
    themeId=id;
    vista.select(id);
    const sea=id==='coast';
    mountWritingDesk({THREE,group:deskGroup,screen:cssObject,theme:id});
    floorTint();paintStandby(sea);
    barGroup.visible=sea;
    ambient.color.set(sea?'#fffbeb':'#bbcaff');
    ambient.groundColor.set(sea?'#d1a47e':'#bd815c');
    windowLight.position.set(sea?-.82:-.6,2,-3.9);
    windowLight.distance=6;
    pendant.position.set(sea?-2.32:-1.87,sea?2.14:1.85,sea?-.63:-2.48);
    barLight.position.set(sea?-4.58:-4.3,2.84,-1.68);
    barLight.target.position.set(-4.8,1.05,-3.19);
    barLight.intensity=sea?9:4;
    hearthLight.position.set(...(sea?[2.91,1.44,-2.09]:[2.82,.68,-1.157]));
    hearthLight.intensity=sea?.48:2.34;
    renderer.toneMappingExposure=sea?1.03:1.08;
    const layout=layouts.select(id);
    pool=layout.pool;
    instruments=layout.instruments;
    diary=layout.diary;
    lamp=layout.lamp;
    lamp.update(readingLight,0);
    lightButton.setAttribute('aria-pressed',String(lamp.on));
    hover=null;
    cycle.select(id);
    root.dataset.worldTargets=JSON.stringify({...instruments.targets,notebook:diary.target,pen:diary.pen,lamp:lamp.target});
    if(roomReflection&&layout.reflection!==roomReflection){
      bindReflection(layout.setting);bindReflection(layout.outdoors);
      layout.reflection=roomReflection;
    }
    renderer.shadowMap.needsUpdate=true;
    root.dataset.worldTheme=id;root.dataset.worldObjects=String(layout.objectCount);
    wake();
  }
  function buildLayout(id,setting,outdoors){
    const kit={box,cyl,sphere,mesh,segment,geo:envGeo,mat:envMat,
      owner:environmentResources,clock:vista.clock,brass,plaster,walnut,grainMap,finishes,tabletopProfile};
    const {shadow,lamp}=dressInterior(id,{...kit,parent:setting});
    setStillLife(id,{...kit,shadow,parent:setting});
    cupSteam({...kit,parent:setting});
    const instruments=terraceInstruments(id,{...kit,torus,textures,oak,parent:setting,shadow});
    const diary=terraceDiary(id,{...kit,textures,parent:setting,shadow});
    batchStatic(setting,[...instruments.moving,diary.hinge]);
    box(0,DECK_TOP-.08,-8,13.4,.16,6,floor,outdoors);
    for(let x=-6.3;x<6.5;x+=.3)box(x,DECK_TOP,-8,.008,.004,6,walnut,outdoors).castShadow=false;
    const pool=buildPool(outdoors);
    buildTerraceRoom(id,{...kit,parent:outdoors});
    const objectCount=outdoors.children.length;
    batchStatic(outdoors,[pool]);
    return {pool,objectCount,instruments,diary,lamp};
  }
  setTheme(theme);
  // Capture static lighting only. Never bake the moving cat into the room.
  function reflectRoom(){
    let cube,generator,capture;
    const cat=scene.getObjectByName('cafe-resident'),catVisible=cat?.visible;
    const target=renderer.getRenderTarget();
    try {
      cube=new THREE.WebGLCubeRenderTarget(64,{type:THREE.HalfFloatType,generateMipmaps:false});
      generator=new THREE.PMREMGenerator(renderer);
      capture=new THREE.CubeCamera(.06,220,cube);capture.position.set(0,1.6,.4);scene.add(capture);
      outdoors.visible=false;
      if(cat)cat.visible=false;
      capture.update(renderer,scene);
      const reflection=generator.fromCubemap(cube.texture);
      resources.add(reflection);
      roomReflection=reflection.texture;
      bindReflection(room);bindReflection(outdoors);
      root.dataset.worldReflection='room';
    } catch {root.dataset.worldReflection='direct';}
    finally {
      outdoors.visible=true;
      if(cat)cat.visible=catVisible;
      renderer.setRenderTarget(target);
      capture?.removeFromParent();generator?.dispose();cube?.dispose();
      renderer.shadowMap.needsUpdate=true;
    }
  }
  const screen=document.createElement('div');screen.className='space-spatial-screen';screen.setAttribute('aria-label','CUBXXW OS');css.domElement.append(screen);
  const anchors=[];
  for(const node of [root.querySelector('[data-space-windows]'),root.querySelector('[data-space-snap]'),root.querySelector('.space-bottom'),root.querySelector('.space-menu')]){
    const anchor=document.createComment('spatial workspace return');node.before(anchor);anchors.push([node,anchor]);movePreservingState(screen,node);
  }
  cssObject=new CSS3DObject(screen);screen.style.userSelect='auto';scene.add(cssObject);
  mountWritingDesk({THREE,group:deskGroup,screen:cssObject,theme:themeId});
  let fit=screenFit({width:root.clientWidth||innerWidth,height:root.clientHeight||innerHeight});function resize() {
    const width=root.clientWidth||innerWidth,height=root.clientHeight||innerHeight;if(!width||!height)return;
    camera.aspect=width/height;camera.updateProjectionMatrix();const ratio=worldPixelRatio(width,height,devicePixelRatio,renderBudget);if(renderer.getPixelRatio()!==ratio)renderer.setPixelRatio(ratio);renderer.setSize(width,height);css.setSize(width,height);
    screen.style.width=width+'px';screen.style.height=height+'px';fit=screenFit({width,height});cssObject.scale.setScalar(fit.scale);
    if(mode==='workspace')applyPose(workspacePose());
    else if(inspection){finishMoving();applyPose(detailPose(inspection.kind));setMode('inspect');}
    wake();
  }
  function lookPose(position,target,fov=48) {
    const direction=new THREE.Vector3(...target).sub(new THREE.Vector3(...position));
    return {x:position[0],y:position[1],z:position[2],yaw:Math.atan2(-direction.x,-direction.z),pitch:Math.atan2(direction.y,Math.hypot(direction.x,direction.z)),fov};
  }
  const introPose=()=>lookPose([4.9,3.25,8.4],[.7,1.8,-2.7],48);
  // Keep a chosen camera pose through inspection, zoom and rotation. Frame
  // a fresh seat for the available width only when entering a new room.
  let seatAspect=(root.clientWidth||innerWidth)/(root.clientHeight||innerHeight);
  function walkingPose(){
    if(composition==='miniature')return lookPose([4.9,3.25,8.4],[.7,1.1,-1],48);
    const view=TABLE_VIEWS[themeId];
    const narrow=THREE.MathUtils.smoothstep(.86-seatAspect,0,.4);
    const [x,y,z]=view.target;
    const aim=x+(themeId==='mountain'?-.06:.045)*narrow;
    // On a tall phone the bottom action row sits over the right saucer.
    const tilt=themeId==='mountain'?.038:.108;
    return lookPose(view.position,[aim,y-tilt*narrow,z],view.fov+13*narrow);
  }
  let departure=null,walkToPool=false;
  const fade=createJiangnanDoorFade({still:()=>quiet||reduced.matches,setTimer:setTimeout,
    onChange:value=>{doorWater.style.opacity=String(value);}});
  const passage=createJiangnanDoorExcursion({still:()=>quiet||reduced.matches,onPhase:phase=>{
    root.dataset.roomDoorState=phase;
    fade.setPhase(phase,{at:performance.now()/1000});
    wake();
  }});
  function stillWater(){
    root.dataset.roomDoorStill=String(passage.setStill(quiet||reduced.matches));
    fade.update(0);
  }
  root.dataset.roomDoorState='indoor';
  stillWater();
  function cancelDive(){
    walkToPool=false;
    if(!departure)return;
    const {contact,...back}=departure;
    departure=null;
    passage.abort();
    fade.setPhase('indoor',{instant:true});
    moving?.resolve();moving=null;
    applyPose(back);setMode('roam');
  }
  async function dive(){
    const run=passage.beginDive();
    if(!run)return;
    departure={...pose,z:TERRACE.edge+.6};
    keys.clear();touchKeys.clear();drag=null;walkToPool=false;
    setMode('excursion');
    const flight=waterFall(pose,TERRACE.waterY,-1);
    if(quiet||reduced.matches)applyPose(flight.at(flight.duration));
    else await new Promise(resolve=>{
      moving={flight,to:flight.at(flight.duration),nextMode:'excursion',start:performance.now(),duration:flight.duration,resolve};
      wake();
    });
    if(!passage.advance(run,'submerged'))return;
    departure.contact={...pose};
    if(await passage.wait(run,800)&&passage.check(run))crossWater(()=>passage.check(run),cancelDive);
  }
  function changePlace(id){
    cancelDive();
    // Reframe only untouched views. Moving, turning or visiting the terrace
    // gives the visitor ownership of the camera across subsequent changes.
    const previous=walkingPose();
    const atTable=value=>value&&Object.keys(previous).every(key=>Math.abs(value[key]-previous[key])<1e-6);
    seatAspect=camera.aspect;
    if(inspection&&['clock','speaker','window'].includes(inspection.kind)){
      finishMoving();applyPose(inspection.pose);clearInspection();setMode('roam');
    }
    setTheme(id);
    if(moving?.nextMode==='workspace')moving.to=workspacePose();
    else if(mode==='workspace'&&!moving)applyPose(workspacePose());
    if(atTable(returnPose))returnPose=walkingPose();
    if(atTable(inspection?.pose))inspection.pose=walkingPose();
    if(atTable(moving?.to))moving.to=walkingPose();
    if(mode==='roam'&&!moving&&atTable(pose))applyPose(walkingPose());
  }
  const landscape=kind=>kind==='clock'||kind==='window';
  const detailPose=kind=>{
    if(landscape(kind)){
      const sea=themeId==='coast',portrait=camera.aspect<.82;
      const y=portrait?1.72:sea?2.39:2.63;
      return lookPose([0,1.58,kind==='clock'?-2.4:-3.85],[sea?.46:1.65,y,-14],portrait?56:49);
    }
    const view=kind==='speaker'?instruments.view(camera.aspect):kind==='cat'?resident.view(camera.aspect,inspection?.catYaw):inspectView(kind,camera.aspect);
    return lookPose(view.position,view.target,view.fov);
  };
  const workspacePose=()=>deskPose(themeId,fit);
  let pose=introPose(),returnPose=walkingPose(),inspection=null;
  function applyPose(value) {pose=value;camera.position.set(value.x,value.y,value.z);camera.rotation.set(value.pitch,value.yaw,0,'YXZ');if(camera.fov!==value.fov){camera.fov=value.fov;camera.updateProjectionMatrix();}wake();}
  function setMode(value) {if(mode==='workspace'&&value!=='workspace')workspaceScroll.capture(screen);if(mode!==value)resident?.resetClock();mode=value;root.dataset.worldMode=value;screen.inert=value!=='workspace';screen.style.visibility=value==='workspace'?'visible':'hidden';if(value==='workspace')workspaceScroll.restore(screen);root.dataset.worldTravel='false';if(value==='workspace'||value==='inspect'&&inspection?.kind!=='cat')resident?.settle();wake();}
  function travel(target,nextMode,duration=1700) {
    resetLook();keys.clear();touchKeys.clear();moving?.resolve();moving=null;
    if(reduced.matches||quiet){applyPose(target);setMode(nextMode);onTravel?.(false);return Promise.resolve();}
    root.dataset.worldTravel='true';onTravel?.(true);
    return new Promise(resolve=>{moving={from:{...pose},to:target,start:performance.now(),duration,nextMode,resolve};wake();});
  }
  function finishMoving(){if(!moving)return;const previous=moving;moving=null;applyPose(previous.to);setMode(previous.nextMode);onTravel?.(false);previous.resolve();}
  function clearInspection(){if(!inspection)return;cycle.close();inspection=null;delete root.dataset.worldInspect;onInspect?.(null);}
  function inspect(kind){
    if(disposed||!(kind==='cat'?resident?.loaded:landscape(kind)||kind==='speaker'||inspectView(kind))||isBlocked()||!['roam','inspect'].includes(mode))return Promise.resolve(false);
    if(!inspection)inspection={kind,pose:{...pose}};else inspection.kind=kind;
    if(kind==='cat')inspection.catYaw=resident.snapshot().yaw;
    root.dataset.worldInspect=kind;onInspect?.(kind);setMode('inspect');
    cycle.open(kind);
    if(landscape(kind)&&!still())vista.weather.stir();
    if(kind==='cat'){const view=detailPose(kind);resident.attend(view);catEvent('watching');}
    return travel(detailPose(kind),'inspect',650).then(()=>!disposed&&inspection?.kind===kind);
  }
  function restoreInspection(){
    if(!inspection)return Promise.resolve(false);const previous={...inspection.pose};clearInspection();setMode('roam');
    return travel(previous,'roam',650).then(()=>!disposed&&mode==='roam');
  }
  function start({animate=true,focus=true}={}) {
    cancelDive();clearInspection();
    setMode('roam');if(focus)renderer.domElement.focus({preventScroll:true});
    if(!animate){applyPose(walkingPose());return Promise.resolve();}
    return travel(walkingPose(),'roam',1100);
  }
  function focus(animate=true) {cancelDive();if(inspection){returnPose={...inspection.pose};clearInspection();}if(mode==='workspace'&&!moving)return Promise.resolve();if(mode==='roam')returnPose={...pose};screen.style.visibility='hidden';if(!animate){moving?.resolve();moving=null;onTravel?.(false);applyPose(workspacePose());setMode('workspace');css.render(scene,camera);return Promise.resolve();}return travel(workspacePose(),'workspace',1850);}
  function leave() {cancelDive();clearInspection();screen.inert=true;screen.style.visibility='hidden';setMode('roam');renderer.domElement.focus({preventScroll:true});return travel({...returnPose},'roam',1200);}
  function outside() {cancelDive();preparePassage();clearInspection();setMode('roam');screen.style.visibility='hidden';renderer.domElement.focus({preventScroll:true});return travel(lookPose([0,1.60,-8.25],[0,.64,-13],58),'roam',2000);}
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
  function catEvent(code){root.dataset.catInteraction=code;onCat?.(code);}
  function interactCat(kind){
    if(disposed||isBlocked()||moving||!(mode==='roam'||mode==='inspect'&&inspection?.kind==='cat'))return false;
    const visitor=kind==='call'&&inspection?inspection.pose:pose;
    return resident?.interact(kind,visitor,{instant:quiet||reduced.matches,nearby:inspection?.kind==='cat',now:performance.now()/1000});
  }
  function hitDetail(event) {
    const bounds=renderer.domElement.getBoundingClientRect();pointer.set(((event.clientX-bounds.left)/bounds.width)*2-1,-((event.clientY-bounds.top)/bounds.height)*2+1);
    raycaster.setFromCamera(pointer,camera);const hit=firstTerraceHit(raycaster,room,outdoors);
    if(pose.z<-5.2&&Math.abs(pose.x)<2.5&&raycaster.intersectObject(pool).length)return 'pool';
    const cat=resident?.hit(raycaster);if(cat&&(!hit||cat.distance<hit.distance))return 'cat';
    for(let object=hit?.object;object&&object!==room;object=object.parent){
      const kind=object.userData.inspect;
      if(!kind)continue;
      // In the wide shot the entire radio is one generous target.
      if(inspection?.kind!=='speaker'&&(kind==='tuner'||kind==='volume'))return 'speaker';
      return kind;
    }
    if(!hit&&raycaster.ray.direction.z<-.7&&pose.z>-4)return 'window';
    return null;
  }
  // Movement of the head relative to the walking camera is transient. Never
  // feed that offset back into collisions, the CSS desktop or a saved seat.
  const canvas=renderer.domElement;
  const look={x:0,y:0,roll:0,aimX:0,aimY:0};
  const limit=n=>Math.max(-1,Math.min(1,n));
  function resetLook(){
    drag=null;hover=null;canvas.style.cursor='';
    look.x=look.y=look.roll=look.aimX=look.aimY=0;
  }
  function lean(dt){
    const k=1-Math.exp(-dt*8.7);
    look.x+=(look.aimX-look.x)*k;look.y+=(look.aimY-look.y)*k;
    look.roll*=Math.exp(-dt*8.1);
    camera.translateX(look.x*.061);camera.translateY(look.y*.038);
    camera.rotateY(-look.x*.012);camera.rotateX(look.y*.009);camera.rotateZ(look.roll*.017);
  }
  const dragThreshold=6;
  const writingTool=hit=>hit==='pen'||hit==='notebook';
  const canLook=()=>!moving&&!isBlocked()&&(mode==='roam'||mode==='inspect'&&inspection?.kind==='window');
  listen(canvas,'pointerdown',event=>{
    if(event.button!==0||drag||moving||isBlocked()||!(mode==='roam'||mode==='inspect'))return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,distance:0};
    if(mode==='roam'){
      const hit=hitDetail(event);
      if(writingTool(hit))drag.tool=hit;
    }
    if(inspection?.kind==='speaker'&&hitDetail(event)==='volume'){
      drag.volume=Number(root.dataset.roomVolume);canvas.style.cursor='ns-resize';
    }
    canvas.setPointerCapture(event.pointerId);
    if(canLook()){
      canvas.style.cursor='grabbing';
      if(!drag.tool)look.aimX=look.aimY=0;
    }
  });
  listen(canvas,'pointermove',event=>{
    if(!canLook()&&!(mode==='inspect'&&['speaker','cat'].includes(inspection?.kind)&&!moving&&!isBlocked()))return;
    if(!drag){
      if(event.pointerType==='touch')return;
      const hit=hitDetail(event);
      if(hit!==hover){hover=hit;wake();}
      canvas.style.cursor=hit==='window'?'zoom-in':hit==='volume'?'ns-resize':hit?'pointer':mode==='roam'?'grab':'zoom-out';
      if(mode==='roam'&&!still()){
        // Stop the settling camera under a precise target. Otherwise a pen
        // can slide out from under a stationary cursor and turn into a book.
        look.aimX=writingTool(hit)?look.x:limit(pointer.x);
        look.aimY=writingTool(hit)?look.y:limit(pointer.y);
      }
      return;
    }
    if(drag.id!==event.pointerId)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    drag.distance+=Math.abs(dx)+Math.abs(dy);drag.x=event.clientX;drag.y=event.clientY;
    if(Number.isFinite(drag.volume)){
      drag.volume=Math.min(1,Math.max(0,drag.volume+(dx-dy)/152));
      cycle.volume(drag.volume);return;
    }
    if(!canLook()||drag.distance<dragThreshold)return;
    walkToPool=false;
    if(drag.tool)look.aimX=look.aimY=0;
    if(!still())look.roll=limit(look.roll-dx*.019);
    const yaw=pose.yaw-dx*.0035;
    pose.yaw=mode==='inspect'?Math.max(-.68,Math.min(.68,yaw)):yaw;
    pose.pitch=Math.max(-.75,Math.min(.65,pose.pitch-dy*.003));applyPose({...pose});
  });
  listen(canvas,'pointerup',event=>{
    if(drag?.id!==event.pointerId)return;
    const click=drag.distance+Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<dragThreshold;
    const tool=drag.tool;
    drag=null;canvas.style.cursor='';
    if(!click||moving||isBlocked())return;
    const hit=tool||hitDetail(event);
    if(mode==='roam'){
      if(hit==='pool'){walkToPool=!walkToPool;wake();}
      else if(hit==='computer')onComputer();
      else if(hit==='pen')onPen?.(canvas);
      else if(hit==='lamp')toggleLamp();
      else if(hit==='notebook')onNotebook?.(canvas,{x:event.clientX,y:event.clientY});
      else if(hit){
        if(hit==='speaker'&&!quiet)cycle.toggleMusic();
        onDetail?.(hit,canvas);
      }
    }else if(mode==='inspect'){
      if(inspection?.kind==='cat'&&hit==='cat')interactCat('pet');
      else if(inspection?.kind==='speaker'&&hit==='speaker')cycle.toggleMusic();
      else if(inspection?.kind==='speaker'&&hit==='volume')root.querySelector('[data-room-volume]')?.focus({preventScroll:true});
      else if(inspection?.kind==='speaker'&&hit==='tuner')cycle.tune();
      else if(inspection?.kind==='speaker'&&hit==='clock')onDetail?.('clock',canvas);
      else if(landscape(inspection?.kind)||inspection?.kind==='speaker')onRetreat?.();
    }
  });
  listen(canvas,'pointerleave',()=>{if(!drag){hover=null;look.aimX=look.aimY=0;wake();}});
  for(const event of ['pointercancel','lostpointercapture'])listen(canvas,event,e=>{if(drag?.id===e.pointerId)resetLook();});
  listen(document,'keydown',event=>{
    if(event.key==='Escape'&&departure&&!root.dataset.waterPassage){event.preventDefault();cancelDive();return;}
    if(mode!=='roam'||isBlocked()||event.metaKey||event.ctrlKey||event.altKey||event.target.closest('input,textarea,[contenteditable="true"]'))return;
    if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.code)){event.preventDefault();if(event.repeat&&!keys.has(event.code))return;walkToPool=false;keys.add(event.code);wake();}
    if(event.code==='KeyE'){event.preventDefault();onComputer();}
  });
  listen(document,'keyup',event=>keys.delete(event.code));
  listen(window,'blur',()=>{keys.clear();touchKeys.clear();resetLook();});
  for(const button of root.querySelectorAll('[data-world-walk]')){
    listen(button,'pointerdown',event=>{if(mode!=='roam'||isBlocked())return;event.preventDefault();walkToPool=false;touchKeys.add(button.dataset.worldWalk);button.setPointerCapture(event.pointerId);wake();});
    const release=()=>touchKeys.delete(button.dataset.worldWalk);listen(button,'pointerup',release);listen(button,'pointercancel',release);listen(button,'lostpointercapture',release);
  }
  const observer=new ResizeObserver(resize);observer.observe(root);resize();setMode('intro');applyPose(pose);
  const visible=()=>!document.hidden&&!root.hidden&&root.dataset.roomPageOpen!=='true';
  let active=visible();
  resident=createCafeResident({scene,asset:catAsset,wake,onChange:catEvent});catEvent('loading');
  resident.ready.then(loaded=>{if(!disposed){root.dataset.catLoaded=String(loaded);catEvent(loaded?'ready':'unavailable');wake();}});
  let blocked=isBlocked();
  const blockedObserver=new MutationObserver(()=>{const next=isBlocked();if(next!==blocked){blocked=next;if(blocked&&!root.dataset.waterPassage)cancelDive();resident.resetClock();if(!next)wake();}});
  blockedObserver.observe(root,{attributes:true,subtree:true,attributeFilter:['open','hidden','data-water-passage']});
  let firstViewPending=true;
  function tick(time) {
    if(disposed)return;frame=0;if(!active)return;
    // Give the embedded vista and cached textures one task turn to settle.
    // Avoid compiling a temporary untextured variant before their callbacks.
    if(firstPending&&root.dataset.terraceVista==='loading'&&firstViewPending){
      firstViewPending=false;frame=requestAnimationFrame(tick);return;
    }
    const running=!still()&&!isBlocked();
    const liveInspection=running&&mode==='inspect'&&(landscape(inspection?.kind)||inspection?.kind==='speaker');
    let lifeActive=running&&mode==='roam';
    let catInteractive=running&&(lifeActive||mode==='inspect'&&inspection?.kind==='cat')&&resident.pending;
    const animate=lifeActive||liveInspection;
    // rAF timestamps fluctuate around the display interval. A 1 ms tolerance
    // avoids accidentally waiting a third refresh on a nominal 60 Hz display.
    if(animate&&!cycle.moving&&!moving&&!walkToPool&&!keys.size&&!touchKeys.size&&!drag&&time-lastPaint<1000/30-1){frame=requestAnimationFrame(tick);return;}
    lastPaint=time;
    drawing=true;
    // Bind the final environment before the first on-screen draw. Capturing
    // after reveal recompiles the visible materials and stalls the first input.
    cycle.tick(time,animate,instruments,hover);
    vista.weather.update(renderer.domElement.height);
    if(firstPending)reflectRoom();
    const catSeconds=last?(time-last)/1000:0;
    const dt=last?Math.min((time-last)/1000,.04):0;last=time;if(animate)elapsed+=dt;
    lamp.update(readingLight,lifeActive?dt:0);
    diary.update(hover==='notebook'&&lifeActive&&!drag,lifeActive?dt:0);
    fade.update(catSeconds,{at:time/1000});
    if(moving) {
      if(moving.start===null)moving.start=time-moving.elapsed;
      moving.elapsed=Math.max(0,time-moving.start);
      const t=Math.min(1,moving.elapsed/moving.duration);
      applyPose(moving.flight?moving.flight.at(moving.elapsed):travelPose(moving.from,moving.to,t));
      if(t===1){const done=moving;moving=null;setMode(done.nextMode);onTravel?.(false);lifeActive=mode==='roam'&&!quiet&&!reduced.matches&&!isBlocked();catInteractive=!quiet&&!reduced.matches&&!isBlocked()&&(mode==='roam'||mode==='inspect'&&inspection?.kind==='cat')&&resident.pending;done.resolve();}
    } else if(mode==='roam'&&!isBlocked()) {
      const has=(...names)=>names.some(name=>keys.has(name)||touchKeys.has(name));
      const input={forward:Number(has('KeyW','ArrowUp','forward'))-Number(has('KeyS','ArrowDown','back')),right:Number(has('KeyD','ArrowRight','right'))-Number(has('KeyA','ArrowLeft','left'))};
      const yaw=walkToPool?Math.atan2(pose.x,pose.z-TERRACE.edge+.4):pose.yaw;
      const next=cafeWalk(themeId,pose,yaw,walkToPool?{forward:1}:input,dt);
      const step=terraceStep(pose,next);
      if(pose.z>=-7&&next.z<-7)preparePassage();
      applyPose(step.pose);
      if(step.crossed)void dive();
    }
    if(mode==='excursion'&&passage.phase==='submerged'&&departure.contact){
      applyPose(submergedPose(departure.contact,fade.value,-1));
    }
    if(animate){
      if(!moving&&(mode==='roam'||mode==='inspect'&&inspection?.kind==='window')){
        if(mode==='inspect')applyPose(pose);
        lean(dt);
      }
      vista.clock.value=elapsed;
      if(themeId==='mountain')hearthLight.intensity=2.34+.179*Math.sin(4.2*elapsed)+.097*Math.sin(9.03*elapsed);
    }
    resident.update(catSeconds,{active:lifeActive,interactive:catInteractive});
    if(inspection?.kind==='cat'&&!moving)applyPose(detailPose('cat'));
    try{renderer.render(scene,camera);css.render(scene,camera);}catch{drawing=false;onFailure?.({code:'render'});settleFirst(false);return;}
    root.dataset.worldRenderedMode=mode;
    const atPool=mode==='roam'&&pose.z<-7.5&&Math.abs(pose.x)<2.75;
    if(atPool&&!root.dataset.atPool)root.dataset.atPool='true';
    else if(!atPool&&root.dataset.atPool)delete root.dataset.atPool;
    if(firstPending){root.dataset.worldReady='true';settleFirst(true);}
    if(time-catStamp>250||root.dataset.catActive!==String((lifeActive||catInteractive)&&resident.loaded)){
      const cat=resident.snapshot();root.dataset.catState=cat.phase;root.dataset.catPose=JSON.stringify({x:cat.x,z:cat.z,yaw:cat.yaw});root.dataset.catActive=String((lifeActive||catInteractive)&&cat.loaded);catStamp=time;
    }
    root.dataset.worldPose=JSON.stringify(Object.fromEntries(Object.entries(pose).map(([key,value])=>[key,+value.toFixed(3)])));
    root.dataset.worldFrames=String(renderer.info.render.frame);root.dataset.worldTriangles=String(renderer.info.render.triangles);root.dataset.worldDraws=String(renderer.info.render.calls);
    drawing=false;
    // The DOM workspace paints itself. Keep the GPU quiet while its camera is
    // still; a new pose, theme, viewport or input wakes the real scene again.
    const walking=mode==='roam'&&!isBlocked()&&(walkToPool||keys.size||touchKeys.size);
    const watch=liveInspection&&mode==='inspect';
    if(!disposed&&(moving||watch||cycle.moving||fade.pending||walking||lifeActive||catInteractive&&resident.pending))frame=requestAnimationFrame(tick);
    else last=0;
  }
  function visibility() {resident.resetClock();active=visible();passage.setPaused(!active);fade.setActive(active);if(!active&&moving?.flight){moving.start=null;moving.elapsed??=0;}keys.clear();touchKeys.clear();last=0;if(active){if(!frame){resize();wake();}}else if(frame){cancelAnimationFrame(frame);frame=0;}}
  listen(root,'space:readingpage',visibility);
  listen(document,'visibilitychange',visibility);const hiddenObserver=new MutationObserver(visibility);hiddenObserver.observe(root,{attributes:true,attributeFilter:['hidden']});
  listen(reduced,'change',()=>{stillWater();resident.resetClock();if(reduced.matches){finishMoving();resident?.settle();}wake();});
  listen(renderer.domElement,'webglcontextlost',event=>{event.preventDefault();active=false;cancelAnimationFrame(frame);frame=0;moving?.resolve();moving=null;onTravel?.(false);onFailure?.({code:'context-lost'});});
  listen(window,'pagehide',event=>{if(event.persisted){active=false;cancelAnimationFrame(frame);frame=0;}else dispose();});listen(window,'pageshow',visibility);
  function dispose() {
    if(disposed)return;disposed=true;delete root.dataset.atPool;passage.dispose();fade.dispose();delete root.dataset.roomDoorState;delete root.dataset.roomDoorStill;clearInspection();cancelAnimationFrame(frame);moving?.resolve();moving=null;abort.abort();observer.disconnect();hiddenObserver.disconnect();blockedObserver.disconnect();
    settleFirst(false);resident?.dispose();cycle.dispose();vista.dispose();pbr.dispose();delete root.dataset.worldTargets;
    delete root.dataset.worldReflection;
    for(const [node,anchor] of anchors){movePreservingState(anchor.parentNode,node,anchor);anchor.remove();}cssObject.removeFromParent();disposeEnvironment();
    room.traverse(object=>{if(object.isInstancedMesh)object.dispose();});sun.shadow.map?.dispose();sun.shadow.mapPass?.dispose();
    for(const r of resources)r.dispose();for(const t of textures)t.dispose();renderer.dispose();renderer.forceContextLoss();host.remove();
  }
  initialized=true;wake();
  return {start,focus,leave,outside,inspect,restoreInspection,interactCat,setTheme:changePlace,dispose,firstFrame,wake,toggleMusic:cycle.toggleMusic,selectRecord:cycle.selectRecord,setQuiet(value){resident.resetClock();quiet=value;cycle.setQuiet(value);stillWater();if(value){finishMoving();resident?.settle();}wake();},get mode(){return mode;}};
}
