import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createRequire} from 'node:module';
import * as THREE from '../assets/js/vendor/three.module.min.js';
import {ridgeGrid,rockPoint,mossPoint,waterLevel,waterNormal,waterDetail,shoreZ,groundLevel,sampleWater,distantRidgePlan,pineCrownPlan,CAFE_LIGHT} from '../assets/js/space/world-landscape.mjs';
import {mossMound} from '../assets/js/space/world-garden.mjs';

test('adjacent terrain patches share exact global seams while their ridges have real depth and asymmetric peaks',()=>{
  const left=ridgeGrid({x:-50,z:-65,width:100,seed:17}),right=ridgeGrid({x:50,z:-65,width:100,seed:17}),columns=128,rows=32;
  for(let row=0;row<=rows;row++){const a=(row*(columns+1)+columns)*3,b=row*(columns+1)*3;assert.deepEqual([...left.positions.slice(a,a+3)],[...right.positions.slice(b,b+3)]);}
  const heights=Array.from(left.positions).filter((_,i)=>i%3===1);assert.ok(Math.max(...heights)>5);assert.ok(new Set(heights.map(y=>Math.round(y*10))).size>60);assert.ok(left.triangles<10000);assert.ok(Math.abs(heights[500]-heights[1000])>.1);
});

test('shared rock families have distinct eroded volumes and stay buried; moss edges are irregular without gaining pillow height',()=>{
  const source=new THREE.IcosahedronGeometry(1,3),p=source.attributes.position,families=[];
  for(let variant=0;variant<4;variant++){const points=Array.from({length:p.count},(_,i)=>rockPoint(p.getX(i),p.getY(i),p.getZ(i),variant));families.push(points);assert.ok(p.count/3<3000);for(const size of [.4,1,1.5]){const ys=points.map(point=>-.1+size*.28+point[1]*size);assert.ok(Math.min(...ys)<-.1);assert.ok(Math.max(...ys)>-.1);}}
  assert.notDeepEqual(families[0],families[1]);const radii=[];for(let i=0;i<64;i++){const a=i*Math.PI*2/64,point=mossPoint(Math.cos(a),0,Math.sin(a),1);radii.push(Math.hypot(point[0],point[2]));assert.ok(Math.abs(mossPoint(0,.8,1,1)[1])<=.8);}assert.ok(Math.max(...radii)-Math.min(...radii)>.2);const edge=mossMound(0,{x:5.85,z:-13,width:.6,height:.2,depth:.8,edge:1.165});assert.ok(edge.position[1]<-.10,'expanded irregular edge uses the lower support, not floating beyond the gravel');source.dispose();
});

test('water normals agree with the actual geometric displacement rather than a flat reflective sheet',()=>{
  const e=1e-4;for(const time of [0,1,37])for(const x of [-5,0,12])for(const z of [-80,-13,0]){const dx=(waterLevel(x+e,z,time)-waterLevel(x-e,z,time))/(2*e),dz=(waterLevel(x,z+e,time)-waterLevel(x,z-e,time))/(2*e),expected=new THREE.Vector3(-dx,1,-dz).normalize(),normal=new THREE.Vector3(...waterNormal(x,z,time));assert.ok(normal.distanceTo(expected)<1e-8);assert.ok(Math.abs(normal.length()-1)<1e-10);}
});

test('the tighter daylight shadow volume still contains the actual room and rain reduces directional exposure',()=>{
  const c=CAFE_LIGHT.shadow,camera=new THREE.OrthographicCamera(c.left,c.right,c.top,c.bottom,c.near,c.far);camera.position.set(-8,11,-9);camera.lookAt(0,.5,0);camera.updateMatrixWorld();for(const x of [-7,7])for(const y of [0,4.2])for(const z of [-4.7,5.5]){const p=new THREE.Vector3(x,y,z).project(camera);assert.ok(Math.abs(p.x)<=1&&Math.abs(p.y)<=1&&Math.abs(p.z)<=1,`${x},${y},${z}: ${p.toArray()}`);}assert.ok((c.right-c.left)*(c.top-c.bottom)<26*26);assert.ok(CAFE_LIGHT.rainSun<CAFE_LIGHT.sun*.3);
});

async function materialsModule(extra={}){const {build}=createRequire(import.meta.url)('esbuild'),cwd=new URL('../',import.meta.url).pathname,result=await build({entryPoints:[path.join(cwd,'assets/js/space/world-materials.js')],bundle:true,write:false,format:'cjs',platform:'node',external:['three']}),module={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(name=>{assert.equal(name,'three');return {...THREE,...extra};},module,module.exports);return module.exports;}

test('shared local PBR requests respect channel colour spaces, detached materials and late disposal without waking a dead world',async t=>{
  const pending=[],old=THREE.TextureLoader.prototype.load;THREE.TextureLoader.prototype.load=function(url,onLoad,progress,onError){pending.push({url,onLoad,onError});return new THREE.Texture();};t.after(()=>{THREE.TextureLoader.prototype.load=old;});
  const {createWorldMaterials}=await materialsModule(),resources=new Set(),textures=new Set(),root={dataset:{}},renderer={capabilities:{getMaxAnisotropy:()=>8},shadowMap:{}},wakes=[];let disposed=false;
  const pbr=createWorldMaterials({base:'/local/',renderer,resources,textures,isDisposed:()=>disposed,wake:()=>wakes.push(1),root}),a=new THREE.MeshStandardMaterial(),b=new THREE.MeshStandardMaterial();pbr.bind(a,'wood_floor');pbr.bind(b,'wood_floor');assert.equal(pending.length,3);
  const color=new THREE.Texture();pending[0].onLoad(color);assert.equal(a.map,color);assert.equal(b.map,color);assert.equal(color.colorSpace,THREE.SRGBColorSpace);pbr.detach(b);const normal=new THREE.Texture();pending[1].onLoad(normal);assert.equal(a.normalMap,normal);assert.equal(b.normalMap,null);assert.equal(normal.colorSpace,THREE.NoColorSpace);assert.equal(renderer.shadowMap.needsUpdate,undefined,'opaque colour/normal/roughness channels do not invalidate occlusion');assert.equal(wakes.length,2,'new surface maps still redraw');
  const c=new THREE.MeshStandardMaterial();pbr.bind(c,'wood_floor');assert.equal(c.map,color);assert.equal(pending.length,3);const before=wakes.length;disposed=true;pbr.dispose();let releases=0;const late=new THREE.Texture();late.addEventListener('dispose',()=>releases++);pending[2].onLoad(late);assert.equal(releases,1);assert.equal(wakes.length,before);assert.equal(textures.has(late),false);for(const texture of textures)texture.dispose();a.dispose();b.dispose();c.dispose();
});

test('pure sky background stays separate from late landscape reflections, rain hides both and dead loads dispose',async t=>{
  const pending=[],old=THREE.DataTextureLoader.prototype.load;THREE.DataTextureLoader.prototype.load=function(url,onLoad){pending.push({url,onLoad});return new THREE.DataTexture();};t.after(()=>{THREE.DataTextureLoader.prototype.load=old;});let generators=0,transients=0;
  class PMREM{constructor(){generators++;}fromEquirectangular(){return {texture:new THREE.Texture(),dispose(){this.texture.dispose();}};}dispose(){transients++;}}
  const {createWorldMaterials}=await materialsModule({PMREMGenerator:PMREM}),resources=new Set(),textures=new Set(),scene=new THREE.Scene(),mesh={visible:true},root={dataset:{}},renderer={},pbr=createWorldMaterials({base:'/local/',renderer,resources,textures,isDisposed:()=>false,wake(){},root});pbr.sky(scene,mesh);pbr.setTheme('lake');assert.equal(pending.length,3);assert.match(pending[0].url,/overcast-sky/);assert.match(pending[1].url,/forest_grove/);assert.match(pending[2].url,/shudu_lake/);
  const forest=new THREE.DataTexture();pending[1].onLoad(forest);assert.equal(scene.background,null,'a real forest panorama is never a visible backdrop');assert.equal(scene.environment,null,'late forest cannot replace lake light');const sky=new THREE.DataTexture();pending[0].onLoad(sky);assert.equal(scene.background,sky);pbr.setTheme('rain');const lake=new THREE.DataTexture();pending[2].onLoad(lake);assert.equal(scene.background,null);assert.equal(scene.environment,null);assert.equal(mesh.visible,true);assert.equal(generators,2);assert.equal(transients,2);pbr.setTheme('lake');assert.equal(scene.background,sky);assert.notEqual(scene.background,lake);const lakeReflection=scene.environment;assert.ok(lakeReflection?.isTexture);assert.equal(mesh.visible,false);pbr.setTheme('garden');assert.equal(scene.background,sky);assert.notEqual(scene.environment,lakeReflection);assert.equal(pending.length,3,'forest and pure sky are reused');pbr.dispose();for(const resource of resources)resource.dispose();for(const texture of textures)texture.dispose();
  const scene2=new THREE.Scene(),late=createWorldMaterials({base:'/local/',renderer,resources:new Set(),textures:new Set(),isDisposed:()=>false,wake(){throw Error('late wake');},root:{dataset:{}}});late.sky(scene2,{visible:true});late.dispose();let released=0;for(const request of pending.slice(3)){const map=new THREE.DataTexture();map.addEventListener('dispose',()=>released++);request.onLoad(map);}assert.equal(released,2);assert.equal(scene2.background,null);assert.equal(generators,2);
});

// These are geometry / resource contracts. Rendered naturalness remains a
// separate desktop/mobile visual review; no test assigns a design score.
test('pine crown limbs meet the tapered trunk and photographed branch cards overlap their support with a bounded geometry cost',async t=>{
  for(const height of [3,5,7]){const plan=pineCrownPlan(3,-20,height);assert.equal(plan.branches.length,40);assert.equal(plan.cards.length,640);assert.ok(plan.cards.length*6*15<60000);for(const branch of plan.branches){assert.ok(Math.abs(branch.start[0]-(3+.08*branch.start[1]/height))<1e-10);assert.equal(branch.start[2],-20);assert.ok(branch.end[1]>branch.elbow[1]);assert.ok(branch.radius>0);}for(const card of plan.cards){assert.ok(card.position.every(Number.isFinite));assert.ok(card.position[1]>height*.15&&card.position[1]<height);assert.ok(card.scale>.2&&card.scale<2);assert.ok(Math.hypot(card.position[0]-3,card.position[2]+20)<height*.4);}assert.ok(Math.max(...plan.cards.map(c=>c.position[1]+c.scale*.8))>=height*.95);}
  const old=Object.getOwnPropertyDescriptor(globalThis,'document');globalThis.document={createElement(){return {getContext(){return {fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}};}};}};t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document;});
  const {build}=createRequire(import.meta.url)('esbuild'),cwd=new URL('../',import.meta.url).pathname,result=await build({entryPoints:[path.join(cwd,'assets/js/space/world-nature.js')],bundle:true,write:false,format:'cjs',platform:'node',external:['three']}),module={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(()=>THREE,module,module.exports);const resources=new Set(),textures=new Set(),nature=module.exports.createWorldNature({resources,textures,pbr:{bind:m=>m,foliage:m=>m}}),parent=new THREE.Group();nature.pine(3,-20,5,parent,-.18);parent.updateMatrixWorld(true);let foliage;parent.traverse(object=>{if(object.isInstancedMesh)foliage=object;});assert.ok(foliage);const triangleCount=foliage.geometry.index.count/3*foliage.count;assert.ok(triangleCount*15<60000);assert.equal(foliage.customDepthMaterial.alphaMap,foliage.material.alphaMap);assert.equal(foliage.customDistanceMaterial.alphaMap,foliage.material.alphaMap);const uv=foliage.geometry.attributes.uv;for(let i=0;i<uv.count;i++){assert.ok(uv.getX(i)>=0&&uv.getX(i)<.25);assert.ok(uv.getY(i)>.56&&uv.getY(i)<1);}const box=new THREE.Box3().setFromObject(parent);assert.ok(box.min.y<=-.18&&box.max.y>4.6);for(const item of resources)item.dispose();for(const texture of textures)texture.dispose();
});

test('natural shore has coves and dry land meets a submerged bed instead of a straight water/ground cut',()=>{
  for(const theme of ['lake','coast']){const shore=Array.from({length:161},(_,i)=>shoreZ(i-80,theme));assert.ok(Math.max(...shore)-Math.min(...shore)>7);for(let x=-75;x<=75;x+=3){const edge=shoreZ(x,theme);assert.ok(Math.abs(groundLevel(x,edge,theme)+.18)<1e-10);assert.ok(groundLevel(x,edge+6,theme)>-.12);assert.ok(groundLevel(x,edge-6,theme)<-1.7);}}
  for(const theme of ['zen','garden','mountain'])for(let x=-12;x<=12;x++)assert.equal(groundLevel(x,-9,theme),-.1,'terrace stays at the same support');
  for(const x of [0,.7,4])assert.ok(Math.abs(waterDetail(x,1)-waterDetail(x+Math.PI*2,1))<1e-12,'fine normal tile has a seamless period');
});

test('foliage commits colour/alpha as a pair and keeps identical cutout shadows while a dead world rejects late channels',async t=>{
  const pending=[],old=THREE.TextureLoader.prototype.load;THREE.TextureLoader.prototype.load=function(url,onLoad){pending.push({url,onLoad});return new THREE.Texture();};t.after(()=>{THREE.TextureLoader.prototype.load=old;});const {createWorldMaterials}=await materialsModule(),textures=new Set(),renderer={capabilities:{getMaxAnisotropy:()=>4},shadowMap:{}},pbr=createWorldMaterials({base:'/local/',renderer,resources:new Set(),textures,isDisposed:()=>false,wake(){},root:{dataset:{}}}),fallback=new THREE.Texture(),a=new THREE.MeshStandardMaterial({alphaMap:fallback}),b=new THREE.MeshStandardMaterial({alphaMap:fallback}),depth=new THREE.MeshDepthMaterial({alphaMap:fallback});pbr.foliage(a,'pine-twig',[depth]);pbr.foliage(b,'pine-twig');assert.equal(pending.length,2);const color=new THREE.Texture(),alpha=new THREE.Texture();pending[0].onLoad(color);assert.equal(a.map,null);assert.equal(a.alphaMap,fallback);pending[1].onLoad(alpha);assert.equal(a.map,color);assert.equal(b.map,color);assert.equal(a.alphaMap,alpha);assert.equal(depth.alphaMap,alpha);assert.equal(color.colorSpace,THREE.SRGBColorSpace);assert.equal(alpha.colorSpace,THREE.NoColorSpace);assert.equal(a.transparent,false);assert.equal(a.depthWrite,true);assert.equal(renderer.shadowMap.needsUpdate,true,'a new cutout alpha still invalidates shadow geometry');
  pbr.foliage(new THREE.MeshStandardMaterial(),'late-twig');pbr.dispose();let released=0;const late=new THREE.Texture();late.addEventListener('dispose',()=>released++);pending[2].onLoad(late);assert.equal(released,1);assert.equal(textures.has(late),false);for(const texture of textures)texture.dispose();a.dispose();b.dispose();depth.dispose();fallback.dispose();
});

test('terrain blends all three photographed channels and releasing a ground patch removes its auxiliary material subscription',async t=>{
  const pending=[],old=THREE.TextureLoader.prototype.load;THREE.TextureLoader.prototype.load=function(url,onLoad){pending.push({url,onLoad});return new THREE.Texture();};t.after(()=>{THREE.TextureLoader.prototype.load=old;});const {createWorldMaterials}=await materialsModule(),textures=new Set(),resources=new Set(),renderer={capabilities:{getMaxAnisotropy:()=>4},shadowMap:{}},pbr=createWorldMaterials({base:'/local/',renderer,resources,textures,isDisposed:()=>false,wake(){},root:{dataset:{}}}),material=pbr.ground(new THREE.MeshStandardMaterial(),'forest_leaves_04','aerial_grass_rock');assert.equal(pending.length,6);const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};material.onBeforeCompile(shader);assert.match(shader.vertexShader,/vec2 cafeUv=cafePosition\.xz;/);assert.doesNotMatch(shader.vertexShader,/cafeNormal\.y>=/);assert.match(shader.fragmentShader,/mix\(texture2D\(map/);assert.match(shader.fragmentShader,/mix\(texture2D\(roughnessMap/);assert.match(shader.fragmentShader,/mix\(texture2D\(normalMap/);assert.equal(shader.uniforms.cafeGroundReady.value,0);for(let i=0;i<3;i++)pending[i].onLoad(new THREE.Texture());assert.equal(shader.uniforms.cafeGroundReady.value,1);const second=material.userData.cafeGroundSecond;assert.equal(resources.has(second),true);let disposed=0;second.addEventListener('dispose',()=>disposed++);pbr.detach(material);assert.equal(disposed,1);assert.equal(resources.has(second),false);pending[3].onLoad(new THREE.Texture());assert.equal(material.map,null);pbr.dispose();for(const texture of textures)texture.dispose();material.dispose();
});


test('the actual forest ground has continuous support, bounded material weights and rooted moss groups instead of a separate rectangular bed',async()=>{
  const {build}=createRequire(import.meta.url)('esbuild'),cwd=new URL('../',import.meta.url).pathname,result=await build({entryPoints:[path.join(cwd,'assets/js/space/world-ground.js')],bundle:true,write:false,format:'cjs',platform:'node',external:['three']}),module={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(name=>{assert.equal(name,'three');return THREE;},module,module.exports);const {createForestGround,groundMossPlans}=module.exports;
  for(const theme of ['zen','mountain','lake','coast']){const parent=new THREE.Group(),owner=new Set(),mesh=createForestGround({theme,parent,owner,pbr:{ground:m=>m}}),p=mesh.geometry.attributes.position,blend=mesh.geometry.attributes.cafeBlend;assert.equal(parent.children.length,1);assert.ok(mesh.geometry.index.count/3<24000);for(let i=0;i<p.count;i++){assert.ok(Number.isFinite(p.getY(i)));assert.ok(Math.abs(p.getY(i)-groundLevel(p.getX(i),p.getZ(i),theme))<1e-6);assert.ok(blend.getX(i)>=0&&blend.getX(i)<=1);}assert.ok(Math.max(...blend.array)-Math.min(...blend.array)>.35);for(const item of owner)item.dispose();}
  const bases=[{x:-4,z:-13,size:.8},{x:6,z:-16,size:1}],mounds=groundMossPlans(bases,'zen');assert.equal(mounds.length,4);for(const mound of mounds){const [x,y,z]=mound.position;assert.ok(y<groundLevel(x,z,'zen'));assert.ok(mound.scale[1]<.04);assert.ok(bases.some(base=>Math.hypot(base.x-x,base.z-z)<base.size*.7));assert.equal(mound.rotation[0],0);assert.equal(mound.rotation[2],0);}
});

test('all six actual stepping stones meet the triangulated ground across their unchanged circular footprints',async()=>{
  const {build}=createRequire(import.meta.url)('esbuild'),cwd=new URL('../',import.meta.url).pathname;
  async function load(entry){const result=await build({entryPoints:[path.join(cwd,entry)],bundle:true,write:false,format:'cjs',platform:'node',external:['three']}),module={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(name=>{assert.equal(name,'three');return THREE;},module,module.exports);return module.exports;}
  const {createForestGround}=await load('assets/js/space/world-ground.js'),{createCafeSteppingStones}=await load('assets/js/space/world-cafe.js'),geometry=new THREE.CylinderGeometry(1,1,1,20),material=new THREE.MeshStandardMaterial(),ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
  for(const theme of ['zen','garden']){const parent=new THREE.Group(),owner=new Set(),ground=createForestGround({theme,parent,owner,pbr:{ground:m=>m}}),stones=createCafeSteppingStones(ground,parent,geometry,material);parent.updateMatrixWorld(true);assert.equal(stones.length,6);
    for(const [i,stone] of stones.entries()){assert.equal(stone.position.x,-.4+Math.sin(i)*.2);assert.equal(stone.position.z,-10.8-i*.65);const bounds=new THREE.Box3().setFromObject(stone);assert.ok(Math.abs(bounds.max.y-bounds.min.y-.07)<1e-7);let minEmbedding=Infinity,maxEmbedding=-Infinity;
      for(const radius of [0,.15,.3])for(let j=0;j<40;j++){const angle=j*Math.PI/20;ray.ray.origin.set(stone.position.x+Math.cos(angle)*radius,1,stone.position.z+Math.sin(angle)*radius);const hit=ray.intersectObject(ground,false)[0];assert.ok(hit,'the whole unchanged footprint has real triangle support');const embedding=hit.point.y-bounds.min.y;assert.ok(embedding>=.0039,'no positive gap under the stone');assert.ok(embedding<.018,'the thin stone is not buried');assert.ok(bounds.max.y-hit.point.y>.05,'its walking surface remains clear of the soil');minEmbedding=Math.min(minEmbedding,embedding);maxEmbedding=Math.max(maxEmbedding,embedding);}
      assert.ok(minEmbedding<.0041,'the minimum support is embedded only four millimetres');assert.ok(maxEmbedding-minEmbedding<.014);
    }for(const resource of owner)resource.dispose();
  }geometry.dispose();material.dispose();
});


test('lake and sea land/water meshes share the same continuous shore edge and wave displacement settles exactly at that edge',async()=>{
  const {build}=createRequire(import.meta.url)('esbuild'),cwd=new URL('../',import.meta.url).pathname,result=await build({entryPoints:[path.join(cwd,'assets/js/space/world-ground.js')],bundle:true,write:false,format:'cjs',platform:'node',external:['three']}),module={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(()=>THREE,module,module.exports);const {createForestGround,createCafeWaterGeometry}=module.exports;
  for(const theme of ['lake','coast']){const owner=new Set(),ground=createForestGround({theme,parent:new THREE.Group(),owner,pbr:{ground:m=>m}}),water=createCafeWaterGeometry({width:160,depth:100,x:0,z:-65,theme}),land=ground.geometry.attributes.position,p=water.attributes.position,columns=128,landRow=48,waterRow=64;
    for(let c=0;c<=columns;c++){const a=landRow*(columns+1)+c,b=waterRow*(columns+1)+c;assert.equal(land.getX(a),p.getX(b));assert.ok(Math.abs(land.getZ(a)-(p.getZ(b)-65))<1e-5);assert.ok(Math.abs(land.getY(a)+.18)<1e-7);for(const time of [0,1,37]){const wave=sampleWater(p.getX(b),p.getZ(b)-65,time,theme);assert.ok(Math.abs(wave[0])<1e-10,'shore vertices remain on the bed in every static/dynamic pose');assert.ok(Math.abs(wave[1])+Math.abs(wave[3])<1e-6);}for(let r=1;r<=88;r++)assert.ok(land.getZ(r*129+c)>land.getZ((r-1)*129+c),'the aligned terrain has no folded cells');}
    water.dispose();for(const item of owner)item.dispose();
    const e=1e-5;for(const x of [-20,.3,17])for(const distance of [.2,.6,1.1,2]){const z=shoreZ(x,theme)-distance,sample=sampleWater(x,z,5,theme),dx=(sampleWater(x+e,z,5,theme)[0]-sampleWater(x-e,z,5,theme)[0])/(2*e),dz=(sampleWater(x,z+e,5,theme)[0]-sampleWater(x,z-e,5,theme)[0])/(2*e),normal=new THREE.Vector3(-dx,1,-dz).normalize();assert.ok(normal.distanceTo(new THREE.Vector3(...sample.slice(1)))<1e-8);}
  }
});


test('the four actual shared rock geometries have welded smooth normals and retain buried non-spherical volumes',async()=>{
  const {build}=createRequire(import.meta.url)('esbuild'),cwd=new URL('../',import.meta.url).pathname,result=await build({entryPoints:[path.join(cwd,'assets/js/space/world-nature.js')],bundle:true,write:false,format:'cjs',platform:'node',external:['three']}),module={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(()=>THREE,module,module.exports);const {createCafeRockGeometry}=module.exports,shapes=[];
  for(let variant=0;variant<4;variant++){const g=createCafeRockGeometry(variant),p=g.attributes.position,n=g.attributes.normal;assert.ok(g.index);assert.ok(g.index.count/3>=900&&g.index.count/3<1500);assert.ok(p.count<g.index.count/2);let flatFaces=0;for(let i=0;i<g.index.count;i+=3){const a=g.index.getX(i),b=g.index.getX(i+1),c=g.index.getX(i+2),na=new THREE.Vector3().fromBufferAttribute(n,a),nb=new THREE.Vector3().fromBufferAttribute(n,b),nc=new THREE.Vector3().fromBufferAttribute(n,c);if(na.distanceTo(nb)<1e-6&&na.distanceTo(nc)<1e-6)flatFaces++;assert.ok(Math.abs(na.length()-1)<1e-6);}assert.ok(flatFaces<g.index.count/3*.01);g.computeBoundingBox();const size=g.boundingBox.getSize(new THREE.Vector3());assert.ok(size.y<size.x*.85);assert.ok(g.boundingBox.min.y+.28<-.05);shapes.push([...p.array.slice(0,30)]);g.dispose();}assert.notDeepEqual(shapes[0],shapes[1]);
});

test('distant terrain preserves an open foreground while static grass is batched outside the stepping lane and near-water belt',async()=>{
  const row=Array.from({length:8},(_,i)=>({x:-70+i*22,width:35,height:34}));for(const theme of ['zen','garden','mountain','lake'])for(let layer=0;layer<3;layer++){const plan=distantRidgePlan(theme,row,layer),g=ridgeGrid(plan);let angle=0;for(let i=0;i<g.positions.length;i+=3)angle=Math.max(angle,Math.atan2(g.positions[i+1]-1.52,Math.hypot(g.positions[i],g.positions[i+2]+8)));assert.ok(angle<.19,'distant peaks do not occupy the human-scale foreground');assert.ok(plan.z+plan.depth/2<-65);}
  const {build}=createRequire(import.meta.url)('esbuild'),cwd=new URL('../',import.meta.url).pathname,result=await build({entryPoints:[path.join(cwd,'assets/js/space/world-ground.js')],bundle:true,write:false,format:'cjs',platform:'node',external:['three']}),module={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(()=>THREE,module,module.exports);const {addGroundTufts}=module.exports;
  for(const theme of ['zen','mountain','coast','lake']){const parent=new THREE.Group(),owner=new Set(),tufts=addGroundTufts({theme,parent,owner});assert.equal(parent.children.length,1);assert.ok(tufts.isInstancedMesh&&tufts.count>40&&tufts.count<800);assert.ok(tufts.count*tufts.geometry.attributes.position.count/3<4000);const matrix=new THREE.Matrix4(),point=new THREE.Vector3();for(let i=0;i<tufts.count;i++){tufts.getMatrixAt(i,matrix);point.setFromMatrixPosition(matrix);assert.ok(Math.abs(point.x+.4)>1.19);assert.ok(point.y<groundLevel(point.x,point.z,theme));if(theme==='lake'||theme==='coast')assert.ok(point.z-shoreZ(point.x,theme)>3.9);}for(const item of owner)item.dispose();tufts.dispose();}
});

test('rock triplanar composes the actual r160 colour/roughness/normal channels in fragment space with a separate cache path',async t=>{
  const pending=[],old=THREE.TextureLoader.prototype.load;THREE.TextureLoader.prototype.load=function(url,onLoad){pending.push({url,onLoad});return new THREE.Texture();};t.after(()=>{THREE.TextureLoader.prototype.load=old;});const {createWorldMaterials}=await materialsModule(),textures=new Set(),pbr=createWorldMaterials({base:'/local/',renderer:{capabilities:{getMaxAnisotropy:()=>4},shadowMap:{}},resources:new Set(),textures,isDisposed:()=>false,wake(){},root:{dataset:{}}}),rock=pbr.bind(new THREE.MeshStandardMaterial(),'rock_boulder_dry',{metres:1.4,normal:.5,roughness:.72,projection:'triplanar'}),legacy=pbr.bind(new THREE.MeshStandardMaterial(),'rock_boulder_dry',{metres:1.4,normal:.5,roughness:.72});assert.equal(pending.length,3,'same shared three maps, without per-axis downloads');for(const request of pending)request.onLoad(new THREE.Texture());assert.equal(rock.map,legacy.map);assert.equal(rock.normalMap,legacy.normalMap);assert.equal(rock.roughnessMap,legacy.roughnessMap);
  const shader={uniforms:THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms),vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};rock.onBeforeCompile(shader);assert.notEqual(rock.customProgramCacheKey(),legacy.customProgramCacheKey());assert.doesNotMatch(shader.vertexShader,/cafeNormal\.y>=/);assert.match(shader.vertexShader,/vCafeRockPosition=cafePosition\.xyz/);assert.match(shader.fragmentShader,/cafeTriSample\(map,mapTransform,cafeRockX,cafeRockY,cafeRockZ,cafeRockWeights\)/);assert.match(shader.fragmentShader,/cafeTriSample\(roughnessMap,roughnessMapTransform,cafeRockX,cafeRockY,cafeRockZ,cafeRockWeights\)/);assert.doesNotMatch(shader.fragmentShader,/#include <normal_fragment_maps>/);
  for(const axis of ['X','Y','Z'])assert.ok(shader.fragmentShader.includes('normalMapTransform*vec3(cafeRock'+axis+',1.0)'));assert.ok(shader.fragmentShader.includes('cafeRockGradient-=cafeRockN*dot(cafeRockN,cafeRockGradient)'));assert.ok(shader.fragmentShader.includes('normalize(cafeRockN+cafeRockGradient)'));for(const uniform of ['mapTransform','normalMapTransform','roughnessMapTransform'])assert.ok(shader.uniforms[uniform].value.isMatrix3,'all channel matrices exist in the real r160 uniform set');assert.equal(shader.uniforms.cafeTile.value,1.4);assert.equal(shader.uniforms.cafeRoughnessFloor.value,.72);
  pbr.dispose();for(const texture of textures)texture.dispose();rock.dispose();legacy.dispose();
});

test('a dropped surface channel shares one retry across subscribers and stops on disposal',async t=>{
  const pending=[],textures=new Set(),root={dataset:{}};
  t.mock.method(THREE.TextureLoader.prototype,'load',(url,load,progress,fail)=>pending.push({url,load,fail}));
  const {createWorldMaterials}=await materialsModule();
  const pbr=createWorldMaterials({base:'/local/',renderer:{capabilities:{getMaxAnisotropy:()=>8}},
    resources:new Set(),textures,isDisposed:()=>false,wake(){},root});
  const a=new THREE.MeshStandardMaterial(),b=new THREE.MeshStandardMaterial();
  pbr.bind(a,'wood_floor');
  pending[0].fail({type:'error'});
  pbr.bind(b,'wood_floor');
  assert.equal(pending.length,4);
  assert.equal(pending[3].url,'/local/wood_floor-color.jpg?retry=1');
  const color=new THREE.Texture();
  pending[3].load(color);
  assert.equal(a.map,color);
  assert.equal(b.map,color);
  assert.equal(root.dataset.worldPbrMaps,'1');
  pending[1].fail({type:'error'});
  pending[4].fail({type:'error'});
  assert.equal(pending.length,5);
  pbr.dispose();
  pending[2].fail({type:'error'});
  assert.equal(pending.length,5);
  color.dispose();a.dispose();b.dispose();
});
