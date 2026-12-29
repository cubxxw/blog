import { TERRACE, terraceStep, waterFall, submergedPose, rippleSurface } from './water-passage.mjs';
import { createJiangnanDoorExcursion } from './jiangnan-door-state.mjs';
import { createJiangnanDoorFade } from './jiangnan-door-fade.mjs';
import { movePreservingState } from '../dom-transfer.mjs';
import { roomRenderer } from './room-renderer.js';
import * as THREE from 'three';
import { buildDesktopCase, buildKeycaps } from './retro-computer.mjs';
import { CSS3DRenderer, CSS3DObject } from '../vendor/CSS3DRenderer.js';
import { worldRenderBudget, worldPixelRatio } from './world-render-budget.mjs';
import { stepWalk, travelPose, screenFit } from './world-state.mjs';
import { createCafeResident } from './world-cat.js';
import { createCafeDetails } from './world-details.js';
import { inspectView, tabletopProfile, TABLE_VIEWS } from './world-details.mjs';
import { createWorldMaterials } from './world-materials.js';
import { addLivedDetails, arrangeTable, placeSettings } from './world-props.js';
import { buildTerraceRoom } from './terrace-room.js';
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
export function createCafeWorld({ root, theme, workspaceScroll, doorWater, preparePassage, crossWater, onComputer, onTravel, onFailure, isBlocked, catAsset, photoAsset, latteAsset, themes, materialBase, books=[], onDetail, onInspect, onCat, composition='human' }) {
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
  const pbr=createWorldMaterials({base:materialBase,renderer,resources,textures,isDisposed:()=>disposed,wake,root});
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
  pbr.bind(oak,'wood_table_001',{metres:1.2,normal:.20,roughness:.58});pbr.bind(walnut,'wood_table_001',{metres:1.2,normal:.20,roughness:.58});pbr.bind(plaster,'painted_plaster_wall',{metres:2,normal:.12,roughness:.85});pbr.bind(stone,'rock_boulder_dry',{metres:.8,normal:.12,roughness:.65});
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
  const tabletopGeometry=geometry(new THREE.LatheGeometry(tabletopProfile().map(p=>new THREE.Vector2(...p)),64));
  const tablePositions=tabletopGeometry.attributes.position,tableUV=tabletopGeometry.attributes.uv;
  for(let i=0;i<tableUV.count;i++)tableUV.setXY(i,tablePositions.getX(i)*.5+.5,tablePositions.getZ(i)*.5+.5);
  const setting=new THREE.Group(),editions=new Map();
  room.add(setting);
  const veneer=mat('#ffffff',.63,{map:oakMap,bumpMap:oakMap,bumpScale:.004});
  pbr.bind(veneer,'wood_table_001',{metres:1.2,normal:.17,roughness:.59,
    onMap(){veneer.color.set(placeSettings[themeId].wood);}});
  // Both tabletops support the same raycast targets at 785 mm.
  const stoneTop=mat('#f8edd4',.82,{map:grainMap,bumpMap:grainMap,bumpScale:.002});
  const coastTable=mesh(tabletopGeometry,stoneTop,-.2,.75,1.4);
  coastTable.scale.set(.515,1,.515);
  const tableBand=torus(-.2,.736,1.4,.514,.004,brass);tableBand.rotation.x=Math.PI/2;
  const winterTable=box(-.2,.746,1.4,1.28,.078,.91,veneer);
  const winterApron=box(-.2,.68,1.4,1.22,.06,.86,walnut);
  function table(x,z,r=.58,bookVariant=0) {
    if(bookVariant)mesh(tabletopGeometry,veneer,x,.75,z).scale.set(r,1,r);
    cyl(x,.39,z,.055,.74,black);cyl(x,.035,z,.27,.045,black);
    cup(x+.15,.785,z-.1);
    if(bookVariant){
      const volume=details.tableBook(x-.17,.785,z+.10,room,bookVariant);
      if(volume)detailGroups.push(volume);
      chair(x,z+.95,Math.PI);chair(x,z-.9,0);
    }
  }
  // The fixed floor carries the furniture and live workspace. Window
  // frames, threshold and exterior belong to the selected terrace.
  box(0,-.12,.3,14,.22,10.4,oak);
  const floorMap=oak.map.clone();textures.add(floorMap);floorMap.repeat.set(4,4);
  floorMap.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const floor=mat('#f7f1e6',.86,{map:floorMap});box(0,.001,.3,13.8,.014,10.2,floor);
  const floorTint=()=>floor.color.set(themeId==='coast'?'#fff0d3':'#977464');
  pbr.bind(floor,'wood_floor',{metres:2.4,normal:.22,roughness:.56,onMap:floorTint});
  // Sparse low-contrast seams avoid the old screen-space moiré of black strips.
  // A woven runner gives the open aisle a human scale without blocking paths.
  const weave=document.createElement('canvas');weave.width=weave.height=128;const wc=weave.getContext('2d');
  wc.fillStyle='#b4b6a0';wc.fillRect(0,0,128,128);wc.strokeStyle='#7c887036';wc.lineWidth=1;
  for(let i=0;i<128;i+=4){wc.beginPath();wc.moveTo(i,0);wc.lineTo(i,128);wc.moveTo(0,i);wc.lineTo(128,i);wc.stroke();}
  const weaveMap=new THREE.CanvasTexture(weave);weaveMap.colorSpace=THREE.SRGBColorSpace;weaveMap.wrapS=weaveMap.wrapT=THREE.RepeatWrapping;weaveMap.repeat.set(5,8);weaveMap.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());textures.add(weaveMap);
  const rug=mat('#f3f0dd',1,{map:weaveMap});box(2,.018,1.5,1.8,.015,3.6,rug).castShadow=false;
  // Roof and joists shared by both terraces.
  box(-4.9,4.22,.3,4.2,.14,10.6,plaster);box(4.9,4.22,.3,4.2,.14,10.6,plaster);
  for(let z=-4.5;z<5.8;z+=1.35)box(0,4.11,z,14,.2,.12,walnut);
  // Window seats and low shelving.
  box(-5.9,.28,3.2,1.1,.5,2.5,oak);box(-5.88,.58,3.2,1.06,.16,2.45,linen);
  for(const z of [2.5,3.6])box(-6.35,.82,z,.17,.48,.65,linen).rotation.z=-.08;
  detailGroups.push(details.bookshelf(room,oak,brass));
  table(-3.1,1.25,.55,1);table(-.2,1.4,.5);
  const lampGlass=mat('#f6d09d',.46,{emissive:'#ff9d44'});
  cyl(-.245,.791,1.074,.045,.012,brass);
  cyl(-.245,.835,1.074,.008,.081,brass);
  const shadeGeometry=geometry(new THREE.CylinderGeometry(.038,.061,.075,64));
  const pleats=shadeGeometry.attributes.position;
  for(let i=0;i<pleats.count;i++){
    const angle=Math.atan2(pleats.getX(i),pleats.getZ(i));
    const r=.978+.022*Math.cos(angle*32);
    pleats.setXYZ(i,r*pleats.getX(i),pleats.getY(i),r*pleats.getZ(i));
  }
  shadeGeometry.computeVertexNormals();
  mesh(shadeGeometry,lampGlass,-.245,.908,1.074);
  cyl(-.245,.948,1.074,.02,.005,brass);
  const readingLight=new THREE.PointLight('#ffb55b',.07,.93,2);
  readingLight.position.set(-.245,.872,1.135);
  room.add(readingLight);
  // Soft contact shadows help furniture sit on the timber, even away from sun.
  const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=128;
  const sc=shadowCanvas.getContext('2d'),sg=sc.createRadialGradient(64,64,5,64,64,64);sg.addColorStop(0,'rgba(23,27,17,.14)');sg.addColorStop(.5,'rgba(23,27,17,.05)');sg.addColorStop(1,'rgba(23,27,17,0)');sc.fillStyle=sg;sc.fillRect(0,0,128,128);
  const contactTexture=new THREE.CanvasTexture(shadowCanvas);textures.add(contactTexture);const shadowMaterial=new THREE.MeshBasicMaterial({map:contactTexture,transparent:true,depthWrite:false});resources.add(shadowMaterial);
  for(const [x,z,w,d] of [[-3.1,1.25,.8,.8],[-.2,1.4,.8,.8],[-5,-2.45,2.7,2.7],[3.65,-2.5,3.2,1.3]]){const s=mesh(geometry(new THREE.PlaneGeometry(w,d)),shadowMaterial,x,.025,z);s.rotation.x=-Math.PI/2;s.castShadow=s.receiveShadow=false;}
  const tableShade=geometry(new THREE.PlaneGeometry(1,1));
  for(const [x,z,w,d] of [[-.43,1.17,.21,.21],[-.245,1.074,.18,.18],[-.37,1.5,.34,.43]]){
    const contact=mesh(tableShade,shadowMaterial,x,.7852,z);
    contact.scale.set(w,d,1);
    contact.rotation.set(-Math.PI/2,0,.15);
    contact.castShadow=contact.receiveShadow=false;
  }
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
  // Owner's desk. This computer is raycastable, not a flat image hotspot.
  box(3.65,1.02,-2.5,3.1,.12,1.2,oak);
  for(const x of [2.27,5.03])for(const z of [-3,-2])box(x,.51,z,.07,1,.07,walnut);
  chair(3.65,-1.17,Math.PI);cup(4.72,1.08,-2.12);
  box(2.58,1.13,-2.24,.4,.065,.55,mat('#45564b')).rotation.y=-.08;
  box(2.61,1.18,-2.29,.35,.028,.5,paper).rotation.y=.12;
  // A real travel photograph, mounted with a matte rather than stretched.
  box(2.52,1.5,-2.78,.7,.49,.045,walnut);
  box(2.52,1.5,-2.75,.64,.43,.01,paper);
  if(photoAsset){
    const photoMaterial=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.85});resources.add(photoMaterial);
    const picture=mesh(geometry(new THREE.PlaneGeometry(1,1)),photoMaterial,2.52,1.5,-2.739);picture.visible=false;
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
  // Pendants are small warm islands, rather than overexposed global lighting.
  const lampMaterial=mat('#e9dbc0',.6,{emissive:'#ffe0a0',emissiveIntensity:.3});
  const pendantLights=[];
  for(const [x,z] of [[-5,-2.4],[-3.1,1.25],[-.2,1.4],[3.65,-2.5]]){
    cyl(x,3.52,z,.007,1.2,black);const shade=mesh(geometry(new THREE.ConeGeometry(.32,.22,32,1,true)),lampMaterial,x,2.96,z);shade.material.side=THREE.DoubleSide;
    sphere(x,2.91,z,.045,mat('#fff1ce',.4,{emissive:'#ffce83',emissiveIntensity:2}));
    const light=new THREE.PointLight('#ffe0b2',7,5,2);light.position.set(x,2.84,z);room.add(light);pendantLights.push(light);
  }
  // A plant by the desk and a quietly curved earthen vase on the counter.
  for(let i=0;i<24;i++)random(); // Preserve the old plant's outer RNG boundary.
  addLivedDetails({room,resources,pbr,materials:{wood:walnut,cloth:linen,steel}});
  const windowLight=new THREE.PointLight('#ffd49d',4,4,2);
  windowLight.position.set(-2.23,2.03,-2.08);scene.add(windowLight);
  const ambient=new THREE.HemisphereLight('#d7e3e1','#70695b',CAFE_LIGHT.ambient);scene.add(ambient);
  const sun=new THREE.DirectionalLight('#fff8e9',CAFE_LIGHT.sun);sun.position.set(-8,11,-9);sun.castShadow=true;sun.target.position.set(0,.5,0);scene.add(sun.target);
  sun.shadow.mapSize.set(renderBudget.shadowSize,renderBudget.shadowSize);Object.assign(sun.shadow.camera,CAFE_LIGHT.shadow);sun.shadow.radius=3;sun.shadow.bias=-.0003;sun.shadow.normalBias=.006;scene.add(sun);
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
  batchStatic(room,[computer,coastTable,tableBand,winterTable,winterApron,...detailGroups]);
  function disposeEnvironment() {
    outdoors.traverse(object=>{if(object.isInstancedMesh)object.dispose();});
    setting.traverse(object=>{if(object.isInstancedMesh)object.dispose();});
    setting.clear();
    outdoors.clear();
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
  function buildPool(){
    const {edge,waterY}=TERRACE;
    pool=rippleSurface(THREE,environmentResources,{width:2.92,depth:2.2,x:0,y:waterY,z:edge-1.1});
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
  }
  function setTheme(id) {
    themeId=id;disposeEnvironment();
    vista.select(id);
    const sea=id==='coast';
    coastTable.visible=tableBand.visible=sea;
    winterTable.visible=winterApron.visible=!sea;
    floorTint();
    paintStandby(sea);
    ambient.color.set(sea?'#fffaed':'#c8d4ff');
    ambient.groundColor.set(sea?'#e7bb93':'#aa7867');
    ambient.intensity=sea?1.4:.65;
    sun.position.set(sea?-6:6,sea?4.9:5.8,-14);
    sun.color.set(sea?'#ffe1ad':'#ffdac6');
    sun.intensity=sea?2.75:1.38;
    for(const light of pendantLights)light.intensity=sea?4.3:6.8;
    windowLight.color.set(sea?'#fff0c6':'#ffaf66');
    windowLight.intensity=sea?1.6:5.6;
    rug.color.set(sea?'#90c7c7':'#b75347');
    linen.color.set(sea?'#9fc9c0':'#aa5342');
    lampMaterial.emissiveIntensity=sea?.12:.82;
    renderer.toneMappingExposure=sea?1.18:1.09;
    const {wood,edition,lamp,light}=placeSettings[id];
    veneer.color.set(wood);
    readingLight.color.set(lamp);
    readingLight.intensity=light;
    lampGlass.emissive.set(lamp);
    lampGlass.emissiveIntensity=light*7+.28;
    arrangeTable(id,setting,{geo:envGeo,mat:envMat,mesh,segment,sphere,grainMap,brass});
    // A folded linen napkin and brass-tipped pencil lie clear of the cup,
    // the book's click target and the strip where the writing UI appears.
    const note=new THREE.Group();setting.add(note);
    note.position.set(.019,.786,1.586);note.rotation.y=-.17;
    box(0,.001,0,.176,.002,.21,envMat(sea?'#668a90':'#985744',{bumpMap:grainMap,bumpScale:.002}),note);
    for(const x of [-.079,-.074,.074,.079])box(x,.0024,0,.0016,.0004,.208,paper,note);
    const a=[-.044,.007,.072],b=[.038,.007,-.068];
    segment(a,b,.005,black,note);segment(b,[.043,.007,-.077],.0048,brass,note);
    batchStatic(setting);
    // Attach only the visible book so a hidden cover cannot catch a ray.
    if(!editions.has(edition))editions.set(edition,details.tableBook(-.37,.785,1.5,setting,edition));
    const volume=editions.get(edition);
    if(volume&&volume.parent!==setting)setting.add(volume);
    bindReflection(setting);
    box(0,DECK_TOP-.08,-8,13.4,.16,6,floor,outdoors);
    for(let x=-6.3;x<6.5;x+=.3)box(x,DECK_TOP,-8,.008,.004,6,walnut,outdoors).castShadow=false;
    buildPool();
    buildTerraceRoom(id,{parent:outdoors,box,cyl,sphere,mesh,segment,geo:envGeo,mat:envMat,
      owner:environmentResources,brass,plaster,walnut,grainMap});
    const objectCount=outdoors.children.length;
    batchStatic(outdoors,[pool]);renderer.shadowMap.needsUpdate=true;
    root.dataset.worldTheme=id;root.dataset.worldObjects=String(objectCount);
    wake();
  }
  setTheme(theme);
  // One small local reflection capture, before the live DOM plane or resident
  // exists. Reflections describe this room; no HDR/network or idle render loop.
  let reflectionCube,reflectionGenerator,reflectionCamera;
  try {
    reflectionCube=new THREE.WebGLCubeRenderTarget(64,{type:THREE.HalfFloatType,generateMipmaps:false});
    reflectionGenerator=new THREE.PMREMGenerator(renderer);
    reflectionCamera=new THREE.CubeCamera(.06,220,reflectionCube);reflectionCamera.position.set(0,1.6,.4);scene.add(reflectionCamera);
    outdoors.visible=false;reflectionCamera.update(renderer,scene);
    const reflection=reflectionGenerator.fromCubemap(reflectionCube.texture);
    resources.add(reflection);
    roomReflection=reflection.texture;
    bindReflection(room);
    root.dataset.worldReflection='room';
  } catch { root.dataset.worldReflection='direct'; }
  finally {outdoors.visible=true;reflectionCamera?.removeFromParent();reflectionGenerator?.dispose();reflectionCube?.dispose();renderer.shadowMap.needsUpdate=true;}
  const screen=document.createElement('div');screen.className='space-spatial-screen';screen.setAttribute('aria-label','CUBXXW OS');css.domElement.append(screen);
  const anchors=[];
  for(const node of [root.querySelector('[data-space-windows]'),root.querySelector('[data-space-snap]'),root.querySelector('.space-bottom'),root.querySelector('.space-menu')]){
    const anchor=document.createComment('spatial workspace return');node.before(anchor);anchors.push([node,anchor]);movePreservingState(screen,node);
  }
  const cssObject=new CSS3DObject(screen);screen.style.userSelect='auto';cssObject.position.set(3.65,1.98,-1.5);scene.add(cssObject);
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
  function walkingPose(){
    if(composition==='miniature')return lookPose([4.9,3.25,8.4],[.7,1.1,-1],48);
    const view=TABLE_VIEWS[themeId];
    return lookPose(view.position,view.target,view.fov);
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
    setTheme(id);
    if(atTable(returnPose))returnPose=walkingPose();
    if(atTable(inspection?.pose))inspection.pose=walkingPose();
    if(atTable(moving?.to))moving.to=walkingPose();
    if(mode==='roam'&&!moving&&atTable(pose))applyPose(walkingPose());
  }
  const detailPose=kind=>{const view=kind==='cat'?resident.view(camera.aspect,inspection?.catYaw):inspectView(kind,camera.aspect);return lookPose(view.position,view.target,view.fov);};
  const workspacePose=()=>({x:3.65,y:1.98,z:-1.5+fit.distance,yaw:0,pitch:0,fov:38});
  let pose=introPose(),returnPose=walkingPose(),inspection=null;
  function applyPose(value) {pose=value;camera.position.set(value.x,value.y,value.z);camera.rotation.set(value.pitch,value.yaw,0,'YXZ');if(camera.fov!==value.fov){camera.fov=value.fov;camera.updateProjectionMatrix();}wake();}
  function setMode(value) {if(mode==='workspace'&&value!=='workspace')workspaceScroll.capture(screen);if(mode!==value)resident?.resetClock();mode=value;root.dataset.worldMode=value;screen.inert=value!=='workspace';screen.style.visibility=value==='workspace'?'visible':'hidden';if(value==='workspace')workspaceScroll.restore(screen);root.dataset.worldTravel='false';if(value==='workspace'||value==='inspect'&&inspection?.kind!=='cat')resident?.settle();wake();}
  function travel(target,nextMode,duration=1700) {
    keys.clear();touchKeys.clear();moving?.resolve();moving=null;
    if(reduced.matches||quiet){applyPose(target);setMode(nextMode);onTravel?.(false);return Promise.resolve();}
    root.dataset.worldTravel='true';onTravel?.(true);
    return new Promise(resolve=>{moving={from:{...pose},to:target,start:performance.now(),duration,nextMode,resolve};wake();});
  }
  function finishMoving(){if(!moving)return;const previous=moving;moving=null;applyPose(previous.to);setMode(previous.nextMode);onTravel?.(false);previous.resolve();}
  function clearInspection(){if(!inspection)return;inspection=null;delete root.dataset.worldInspect;onInspect?.(null);}
  function inspect(kind){
    if(disposed||!(kind==='cat'?resident?.loaded:inspectView(kind))||isBlocked()||!['roam','inspect'].includes(mode))return Promise.resolve(false);
    if(!inspection)inspection={kind,pose:{...pose}};else inspection.kind=kind;
    if(kind==='cat')inspection.catYaw=resident.snapshot().yaw;
    root.dataset.worldInspect=kind;onInspect?.(kind);setMode('inspect');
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
  function leave() {cancelDive();clearInspection();screen.inert=true;screen.style.visibility='hidden';setMode('roam');renderer.domElement.focus({preventScroll:true});return travel({...returnPose,fov:54},'roam',1200);}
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
    raycaster.setFromCamera(pointer,camera);const hit=raycaster.intersectObjects(room.children,true).find(hit=>hit.object.visible&&!hit.object.material?.transparent);
    if(pose.z<-5.2&&Math.abs(pose.x)<2.5&&raycaster.intersectObject(pool).length)return 'pool';
    const cat=resident?.hit(raycaster);if(cat&&(!hit||cat.distance<hit.distance))return 'cat';
    for(let object=hit?.object;object&&object!==room;object=object.parent)if(object.userData.inspect)return object.userData.inspect;
    return null;
  }
  listen(renderer.domElement,'pointerdown',event=>{
    if(!(mode==='roam'||mode==='inspect'&&inspection?.kind==='cat')||isBlocked()||moving)return;drag={id:event.pointerId,x:event.clientX,y:event.clientY,distance:0};renderer.domElement.setPointerCapture(event.pointerId);
  });
  listen(renderer.domElement,'pointermove',event=>{
    if(!(mode==='roam'||mode==='inspect'&&inspection?.kind==='cat')||isBlocked())return;
    if(!drag){renderer.domElement.style.cursor=hitDetail(event)?'pointer':mode==='roam'?'grab':'default';return;}
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;drag.distance+=Math.abs(dx)+Math.abs(dy);drag.x=event.clientX;drag.y=event.clientY;
    if(mode==='inspect')return;
    walkToPool=false;pose.yaw-=dx*.0035;pose.pitch=Math.max(-.75,Math.min(.65,pose.pitch-dy*.003));applyPose({...pose});
  });
  listen(renderer.domElement,'pointerup',event=>{if(drag?.id!==event.pointerId)return;const click=drag.distance<6;drag=null;if(!click||isBlocked())return;const hit=hitDetail(event);if(mode==='roam'){if(hit==='pool'){walkToPool=!walkToPool;wake();}else if(hit==='computer')onComputer();else if(hit)onDetail?.(hit,renderer.domElement);}else if(mode==='inspect'&&inspection?.kind==='cat'&&hit==='cat')interactCat('pet');});
  listen(renderer.domElement,'pointercancel',()=>{drag=null;});
  listen(document,'keydown',event=>{
    if(event.key==='Escape'&&departure&&!root.dataset.waterPassage){event.preventDefault();cancelDive();return;}
    if(mode!=='roam'||isBlocked()||event.metaKey||event.ctrlKey||event.altKey||event.target.closest('input,textarea,[contenteditable="true"]'))return;
    if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.code)){event.preventDefault();if(event.repeat&&!keys.has(event.code))return;walkToPool=false;keys.add(event.code);wake();}
    if(event.code==='KeyE'){event.preventDefault();onComputer();}
  });
  listen(document,'keyup',event=>keys.delete(event.code));
  listen(window,'blur',()=>{keys.clear();touchKeys.clear();drag=null;});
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
  function tick(time) {
    if(disposed)return;frame=0;if(!active)return;
    let lifeActive=mode==='roam'&&!quiet&&!reduced.matches&&!isBlocked();
    let catInteractive=!quiet&&!reduced.matches&&!isBlocked()&&(mode==='roam'||mode==='inspect'&&inspection?.kind==='cat')&&resident.pending;
    // rAF timestamps fluctuate around the display interval. A 1 ms tolerance
    // avoids accidentally waiting a third refresh on a nominal 60 Hz display.
    if(lifeActive&&!moving&&!walkToPool&&!keys.size&&!touchKeys.size&&!drag&&time-lastPaint<1000/30-1){frame=requestAnimationFrame(tick);return;}
    lastPaint=time;
    drawing=true;
    const catSeconds=last?(time-last)/1000:0;
    const dt=last?Math.min((time-last)/1000,.04):0;last=time;elapsed+=dt;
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
      const next=stepWalk(pose,yaw,walkToPool?{forward:1}:input,dt);
      const step=terraceStep(pose,next);
      if(pose.z>=-7&&next.z<-7)preparePassage();
      applyPose(step.pose);
      if(step.crossed)void dive();
    }
    if(mode==='excursion'&&passage.phase==='submerged'&&departure.contact){
      applyPose(submergedPose(departure.contact,fade.value,-1));
    }
    if(lifeActive)pool.material.uniforms.seconds.value=elapsed;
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
    if(!disposed&&(moving||fade.pending||(mode==='roam'&&!isBlocked()&&(walkToPool||keys.size||touchKeys.size))||(lifeActive&&(pool||resident.loaded))||(catInteractive&&resident.pending)))frame=requestAnimationFrame(tick);
    else last=0;
  }
  function visibility() {resident.resetClock();active=visible();passage.setPaused(!active);fade.setActive(active);if(!active&&moving?.flight){moving.start=null;moving.elapsed??=0;}keys.clear();touchKeys.clear();last=0;if(active&&!frame){resize();wake();}else if(!active&&frame){cancelAnimationFrame(frame);frame=0;}}
  listen(root,'space:readingpage',visibility);
  listen(document,'visibilitychange',visibility);const hiddenObserver=new MutationObserver(visibility);hiddenObserver.observe(root,{attributes:true,attributeFilter:['hidden']});
  listen(reduced,'change',()=>{stillWater();resident.resetClock();if(reduced.matches){finishMoving();resident?.settle();}wake();});
  listen(renderer.domElement,'webglcontextlost',event=>{event.preventDefault();active=false;cancelAnimationFrame(frame);frame=0;moving?.resolve();moving=null;onTravel?.(false);onFailure?.({code:'context-lost'});});
  listen(window,'pagehide',event=>{if(event.persisted){active=false;cancelAnimationFrame(frame);frame=0;}else dispose();});listen(window,'pageshow',visibility);
  function dispose() {
    if(disposed)return;disposed=true;delete root.dataset.atPool;passage.dispose();fade.dispose();delete root.dataset.roomDoorState;delete root.dataset.roomDoorStill;clearInspection();cancelAnimationFrame(frame);moving?.resolve();moving=null;abort.abort();observer.disconnect();hiddenObserver.disconnect();blockedObserver.disconnect();
    settleFirst(false);resident?.dispose();vista.dispose();pbr.dispose();
    for(const [node,anchor] of anchors){movePreservingState(anchor.parentNode,node,anchor);anchor.remove();}cssObject.removeFromParent();disposeEnvironment();
    room.traverse(object=>{if(object.isInstancedMesh)object.dispose();});sun.shadow.map?.dispose();sun.shadow.mapPass?.dispose();
    for(const r of resources)r.dispose();for(const t of textures)t.dispose();renderer.dispose();renderer.forceContextLoss();host.remove();
  }
  initialized=true;wake();
  return {start,focus,leave,outside,inspect,restoreInspection,interactCat,setTheme:changePlace,dispose,firstFrame,wake,setQuiet(value){resident.resetClock();quiet=value;stillWater();if(value){finishMoving();resident?.settle();}wake();},get mode(){return mode;}};
}
