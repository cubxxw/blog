import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createRequire} from 'node:module';
import * as THREE from '../assets/js/vendor/three.module.min.js';
import {CAFE_LIGHT,DECK_TOP} from '../assets/js/space/world-landscape.mjs';

async function places(file='world-places.js'){const {build}=createRequire(import.meta.url)('esbuild'),cwd=new URL('../',import.meta.url).pathname,result=await build({entryPoints:[path.join(cwd,'assets/js/space',file)],bundle:true,write:false,format:'cjs',platform:'node',external:['three']}),module={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(()=>THREE,module,module.exports);return module.exports;}

test('the six terrace skies share one dome and the street owns a disposable rain buffer',async()=>{
  const {cafeAtmosphere,streetRain}=await places('world-weather.js');
  const scene=new THREE.Scene(),skyDome=new THREE.Mesh(new THREE.SphereGeometry(180)),sun=new THREE.DirectionalLight();
  const resources=new Set(),environment=new Set();
  const select=cafeAtmosphere({scene,skyDome,sun,resources});
  const veil=scene.getObjectByName('terrace sky haze');
  assert.equal(veil.geometry,skyDome.geometry);
  const colors=new Set();
  for(const id of ['zen','garden','coast','lake','mountain','rain','zen']){
    select(id);
    assert.equal(veil.visible,id!=='rain');
    assert.ok(scene.fog.near<scene.fog.far);
    colors.add(scene.fog.color.getHex());
  }
  assert.equal(colors.size,6);
  assert.equal(resources.size,1);
  const rain=streetRain(()=>.45,environment);
  assert.ok(rain.isLineSegments);
  assert.ok(environment.has(rain.material)&&environment.has(rain.geometry));
  const {position,tail}=rain.geometry.attributes;
  assert.equal(position.count,tail.count);
  for(let i=0;i<position.count;i+=2){
    assert.equal(tail.getX(i),0);
    assert.equal(tail.getX(i+1),1);
    assert.equal(position.getY(i),position.getY(i+1));
  }
  for(const resource of [...resources,...environment,skyDome.geometry,skyDome.material])resource.dispose();
});

async function terrain(){const {build}=createRequire(import.meta.url)('esbuild'),cwd=new URL('../',import.meta.url).pathname,result=await build({entryPoints:[path.join(cwd,'assets/js/space/world-ground.js')],bundle:true,write:false,format:'cjs',platform:'node',external:['three']}),module={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(()=>THREE,module,module.exports);return module.exports;}
test('every terrain triangle under the terrace clears the boards through all six scene changes',async()=>{
  const {createForestGround}=await terrain();
  for(const theme of ['rain','garden','zen','coast','lake','mountain']){
    const parent=new THREE.Group(),owner=new Set();
    const {geometry}=createForestGround({theme,parent,owner,pbr:{ground:m=>m}});
    const p=geometry.attributes.position,indices=geometry.index.array;
    let checked=0;
    for(let i=0;i<indices.length;i+=3){
      const ids=[indices[i],indices[i+1],indices[i+2]];
      if(ids.every(j=>p.getX(j)<-6.5)||ids.every(j=>p.getX(j)>6.5)||
         ids.every(j=>p.getZ(j)<-11)||ids.every(j=>p.getZ(j)>-5))continue;
      for(const j of ids)assert.ok(p.getY(j)<DECK_TOP-.01,theme+' deck clearance');
      checked++;
    }
    assert.ok(checked>0);
    clear(owner,parent);
  }
});
function statistics(group){let triangles=0;const batches=new Set();group.traverse(object=>{if(!object.isMesh)return;triangles+=(object.geometry.index?.count||object.geometry.attributes.position.count)/3*(object.isInstancedMesh?object.count:1);batches.add(object.geometry.uuid+':'+object.material.uuid+':'+object.castShadow);});return {triangles,batches:batches.size};}
function clear(owner,group){group.traverse(object=>{if(object.isInstancedMesh)object.dispose();});for(const resource of owner)resource.dispose();}

test('the two curved sail panels sit on opposite sides of the mast and converge at the head',async()=>{
  const {sailcloth}=await places(),sails=sailcloth();
  const p=sails.attributes.position,n=sails.attributes.normal;
  assert.ok(sails.index.count/3<=1000);
  assert.equal(sails.attributes.color.count,p.count);
  for(const side of [-1,1]){
    const panel=Array.from({length:p.count},(_,i)=>i).filter(i=>Math.sign(p.getX(i))===side);
    const foot=panel.filter(i=>p.getY(i)<.2);
    const head=panel.filter(i=>p.getY(i)>3);
    assert.ok(foot.length>5&&head.length>0);
    assert.ok(head.every(i=>Math.abs(p.getX(i))<.55));
    assert.ok(foot.some(i=>Math.abs(p.getX(i))>1.5));
    assert.ok(foot.some(i=>p.getZ(i)>.3));
    for(const i of panel)assert.ok(Math.abs(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))-1)<.001);
  }
  sails.dispose();
});

test('rain reflections are a disposable batch tied to lit rooms, with dry door panels and an alley backdrop',async()=>{
  const {buildRainStreet}=await places(),{streetLight}=await places('world-weather.js');
  const {createForestGround}=await terrain(),parent=new THREE.Group(),owner=new Set();
  const ground=createForestGround({theme:'rain',parent,owner,pbr:{ground:m=>m}});
  const street=buildRainStreet({parent,owner,pbr:{bind:m=>m},ground});
  const lit=street.getObjectsByProperty('name','rain room back').filter(m=>m.material.emissive.getHex()!==0);
  assert.equal(street.getObjectsByProperty('name','rain door base').length,7);
  const awnings=street.getObjectsByProperty('name','rain canopy');
  const shelves=street.getObjectsByProperty('name','shop shelf');
  assert.ok(awnings.length&&shelves.length&&street.getObjectByName('rain balcony'));
  for(const shelf of shelves){
    const canopy=awnings.find(m=>Math.abs(m.position.x-shelf.position.x)<m.scale.x/2);
    assert.ok(canopy&&canopy.position.y>shelf.position.y&&canopy.position.z>shelf.position.z);
  }
  const ray=new THREE.Raycaster(new THREE.Vector3(1.5,1.52,-20),new THREE.Vector3(0,0,-1));
  parent.updateMatrixWorld(true);
  assert.ok(ray.intersectObjects(street.getObjectsByProperty('name','back street')).length);
  const light=streetLight(street,owner);
  assert.ok(owner.has(light.geometry)&&owner.has(light.material));
  assert.equal(light.material.depthWrite,false);
  const sources=light.geometry.attributes.source;
  const nRoad=Array.from({length:sources.count},(_,i)=>sources.getZ(i)).filter(Boolean).length;
  assert.equal(nRoad,lit.filter(w=>w.position.y<3).length*4);
  assert.equal(sources.count-nRoad,lit.length*4);
  clear(owner,parent);
});

test('garden wall has a real full-depth moon opening and bamboo leaf bases remain attached to their branch sprays',async()=>{
  const {buildGardenPlace}=await places(),{createForestGround}=await terrain(),parent=new THREE.Group(),owner=new Set(),ground=createForestGround({theme:'garden',parent,owner,pbr:{ground:m=>m}}),keys=[],bamboo=Array.from({length:28},(_,i)=>({x:7+(i%4)*.7,z:-13-Math.floor(i/4),height:3.6+(i%3)*.3})),group=buildGardenPlace({parent,owner,pbr:{bind(m,key){keys.push(key);return m;}},bamboo,ground});parent.updateMatrixWorld(true);
  const wall=group.getObjectByName('garden moon wall'),arch=group.getObjectByName('moon gate lining'),ray=new THREE.Raycaster(new THREE.Vector3(0,1.38,-16),new THREE.Vector3(0,0,-1));assert.equal(ray.intersectObjects([wall,arch],false).length,0,'the circular aperture is truly open');ray.ray.origin.x=1.7;assert.ok(ray.intersectObject(wall,false).length);wall.geometry.computeBoundingBox();assert.ok(wall.geometry.boundingBox.max.z-wall.geometry.boundingBox.min.z>=.399);arch.geometry.computeBoundingBox();assert.ok(arch.geometry.boundingBox.max.z-arch.geometry.boundingBox.min.z>.46);assert.ok(group.getObjectByName('garden wall cap'));
  const leaves=group.getObjectByName('bamboo leaf sprays'),branches=[];group.traverse(object=>{if(object.name==='bamboo branch')branches.push(object);});assert.ok(leaves.isInstancedMesh&&leaves.count>=1000);const matrix=new THREE.Matrix4(),point=new THREE.Vector3();for(let i=0;i<leaves.count;i+=29){leaves.getMatrixAt(i,matrix);point.setFromMatrixPosition(matrix).applyMatrix4(leaves.matrixWorld);let distance=Infinity;for(const branch of branches){const a=branch.localToWorld(new THREE.Vector3(0,-.5,0)),b=branch.localToWorld(new THREE.Vector3(0,.5,0)),line=new THREE.Line3(a,b),closest=line.closestPointToPoint(point,true,new THREE.Vector3());distance=Math.min(distance,closest.distanceTo(point));}assert.ok(distance<1e-5,'a leaf spray cannot float separately from a branch');}
  const stats=statistics(group);assert.ok(stats.triangles<35000);assert.ok(stats.batches<20,'shared static parts remain batchable');assert.ok(keys.every(key=>['painted_plaster_wall','rock_boulder_dry','wood_table_001'].includes(key)));clear(owner,group);
});

test('rain windows are holes with recessed rooms, real frames/sills and a bounded set of shared facade resources',async()=>{
  const {buildRainStreet}=await places(),{createForestGround}=await terrain(),parent=new THREE.Group(),owner=new Set(),ground=createForestGround({theme:'rain',parent,owner,pbr:{ground:m=>m}}),group=buildRainStreet({parent,owner,pbr:{bind:m=>m},ground});parent.updateMatrixWorld(true);const facades=[],rooms=[],sills=[];group.traverse(object=>{if(object.name==='rain facade')facades.push(object);if(object.name==='rain room back')rooms.push(object);if(object.name==='rain window sill')sills.push(object);});assert.equal(facades.length,7);assert.equal(rooms.length,42);assert.equal(sills.length,35);const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,0,-1));
  for(const facade of facades){facade.geometry.computeBoundingBox();const front=facade.position.z+facade.geometry.boundingBox.max.z;ray.ray.origin.set(facade.position.x-1.66+.2,1.78,front+1);assert.equal(ray.intersectObject(facade,false).length,0,'the window is not pasted over a solid wall');const back=ray.intersectObjects(rooms,false)[0];assert.ok(back);assert.ok(front-back.point.z>.7,'the warm surface is inside the room, not on the facade');ray.ray.origin.x=facade.position.x-1.0;assert.ok(ray.intersectObject(facade,false).length,'solid wall remains between openings');}
  assert.ok(group.getObjectByName('rain eaves'));assert.ok(group.getObjectByName('rain downpipe'));assert.ok(group.getObjectByName('rain curb'));const stats=statistics(group);assert.ok(stats.batches<45,'not hundreds of independent material/geometry draws');assert.ok(stats.triangles<15000);clear(owner,group);
});

test('rain lighting removes the directional sun and restores the exact daytime room intensities through repeated theme changes',async()=>{
  const {syncCafeThemeLights}=await places(),sun=new THREE.DirectionalLight('#fff8e9',CAFE_LIGHT.sun),ambient=new THREE.HemisphereLight('#d7e3e1','#70695b',CAFE_LIGHT.ambient),pendants=Array.from({length:4},()=>new THREE.PointLight('#ffe0b2',7,5,2)),room=new THREE.Group(),a=new THREE.MeshStandardMaterial({envMapIntensity:.24}),b=new THREE.MeshPhysicalMaterial({envMapIntensity:.65}),g=new THREE.BoxGeometry();room.add(new THREE.Mesh(g,a),new THREE.Mesh(g,b));const owner={sun,ambient,pendants,room,dayReflections:new WeakMap()},sky=ambient.color.clone(),floor=ambient.groundColor.clone();
  for(let i=0;i<10;i++){syncCafeThemeLights(owner,'rain');assert.equal(sun.intensity,0);assert.equal(sun.castShadow,false);assert.ok(ambient.intensity<CAFE_LIGHT.ambient*.5);assert.ok(pendants.every(light=>light.intensity>7));assert.ok(a.envMapIntensity<.24);syncCafeThemeLights(owner,['zen','garden','mountain','lake','coast'][i%5]);assert.equal(sun.intensity,CAFE_LIGHT.sun);assert.equal(sun.castShadow,true);assert.ok(ambient.color.equals(sky)&&ambient.groundColor.equals(floor));assert.equal(ambient.intensity,CAFE_LIGHT.ambient);assert.ok(pendants.every(light=>light.intensity===7));assert.equal(a.envMapIntensity,.24);assert.equal(b.envMapIntensity,.65);}
  g.dispose();a.dispose();b.dispose();
});


test('garden and rain foundations meet the actual terrain across their whole footprints and retreating entries join the pavement',async()=>{
  const {buildGardenPlace,buildRainStreet}=await places(),{createForestGround}=await terrain(),ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
  for(const theme of ['garden','rain']){const parent=new THREE.Group(),owner=new Set(),ground=createForestGround({theme,parent,owner,pbr:{ground:m=>m}}),group=theme==='garden'?buildGardenPlace({parent,owner,pbr:{bind:m=>m},bamboo:[],ground}):buildRainStreet({parent,owner,pbr:{bind:m=>m},ground});parent.updateMatrixWorld(true);const bases=[];group.traverse(object=>{if(object.name.includes('foundation')||['rain pavement','rain curb','rain entry apron','rain entry step'].includes(object.name))bases.push(object);});assert.equal(bases.length,theme==='garden'?3:30);
    for(const object of bases){const box=new THREE.Box3().setFromObject(object);let nearest=Infinity;const nx=Math.max(2,Math.ceil((box.max.x-box.min.x)/.35)),nz=Math.max(2,Math.ceil((box.max.z-box.min.z)/.20));for(let ix=0;ix<=nx;ix++)for(let iz=0;iz<=nz;iz++){ray.ray.origin.set(box.min.x+(box.max.x-box.min.x)*ix/nx,2,box.min.z+(box.max.z-box.min.z)*iz/nz);const hit=ray.intersectObject(ground,false)[0];assert.ok(hit,'the complete foundation footprint has triangulated terrain');const buried=hit.point.y-box.min.y;assert.ok(buried>=.0199,object.name+' cannot float over a low corner or edge');nearest=Math.min(nearest,buried);}assert.ok(nearest<.04,'the footing follows local support rather than an arbitrary deep floor');}
    if(theme==='garden'){const left=group.getObjectsByProperty('name','garden foundation')[0],box=new THREE.Box3().setFromObject(left);assert.ok(Math.abs(box.max.y-.06)<1e-7,'original plinth top is unchanged');assert.ok(box.min.y<-.349,'the independently diagnosed left edge is now below the terrain');}
    else{const pavement=new THREE.Box3().setFromObject(group.getObjectByName('rain pavement')),fronts=group.getObjectsByProperty('name','rain front foundation'),aprons=group.getObjectsByProperty('name','rain entry apron'),steps=group.getObjectsByProperty('name','rain entry step');assert.equal(fronts.length,7);for(let i=0;i<7;i++){const front=new THREE.Box3().setFromObject(fronts[i]),apron=new THREE.Box3().setFromObject(aprons[i]),step=new THREE.Box3().setFromObject(steps[i]);assert.ok(apron.max.z>=pavement.min.z+.019,'all three facade setbacks touch the main pavement');assert.ok(apron.min.z<=front.max.z-.019,'the apron reaches the facade foundation');assert.ok(Math.abs(apron.max.y-pavement.max.y)<1e-7);assert.ok(step.max.z>front.max.z&&step.min.z<front.max.z);assert.ok(Math.abs(step.max.y-.145)<1e-7);assert.ok(Math.abs(front.max.y-.26)<1e-7);assert.ok(step.max.y-apron.max.y<.12&&front.max.y-step.max.y<.12,'the original high threshold has a supported intermediate step');}}
    clear(owner,group);
  }
});

test('the active terrace owns its panorama through late images, retries and disposal',async t=>{
  const {terraceVista}=await places('terrace-vista.js');
  const pending=new Map(),scene=new THREE.Scene(),root={dataset:{}};
  t.mock.method(THREE.TextureLoader.prototype,'load',(url,load,progress,fail)=>pending.set(url,{load,fail}));
  const themes=['coast','mountain'].map(id=>({id,vista:id,preview:id+'-small'}));
  const view=terraceVista({scene,root,themes,resources:new Set(),textures:new Set(),wake(){}});
  const {viewMap,sea}=scene.children[0].material.uniforms;
  const small=new THREE.Texture(),snow=new THREE.Texture(),ocean=new THREE.Texture();
  view.select('coast');
  assert.equal(pending.has('mountain'),false);
  pending.get('coast-small').load(small);
  assert.equal(viewMap.value,small);
  pending.get('coast').fail();
  assert.equal(root.dataset.terraceVista,'preview');
  const previous=pending.get('coast');
  view.select('coast');
  assert.notEqual(previous,pending.get('coast'));
  view.select('mountain');
  pending.get('mountain').load(snow);
  pending.get('coast').load(ocean);
  assert.equal(viewMap.value,snow);
  assert.equal(sea.value,false);
  assert.equal(root.dataset.terraceVista,'ready');
  view.select('coast');
  assert.equal(viewMap.value,ocean);
  view.dispose();
  const unused=new THREE.Texture();
  let disposed=false;
  unused.addEventListener('dispose',()=>{disposed=true;});
  pending.get('mountain-small').load(unused);
  assert.equal(disposed,true);
  assert.equal(root.dataset.terraceVista,undefined);
});

test('when both exterior sources fail, retry the panorama once and allow later recovery',async t=>{
  const {terraceVista}=await places('terrace-vista.js');
  const requests=[],root={dataset:{}};
  t.mock.method(THREE.TextureLoader.prototype,'load',(url,load,progress,fail)=>requests.push({url,load,fail}));
  const themes=[{id:'coast',vista:'ocean',preview:'small'}];
  const view=terraceVista({scene:new THREE.Scene(),root,themes,resources:new Set(),textures:new Set(),wake(){}});
  view.select('coast');
  requests[1].fail();
  requests[0].fail();
  assert.deepEqual(requests.map(r=>r.url),['small','ocean','ocean']);
  requests[2].fail();
  assert.equal(requests.length,3);
  assert.equal(root.dataset.terraceVista,'unavailable');
  view.select('coast');
  assert.equal(root.dataset.terraceVista,'loading');
  requests[4].load(new THREE.Texture());
  requests[3].fail();
  assert.equal(root.dataset.terraceVista,'ready');
  assert.equal(requests.length,5);
  view.dispose();
});

test('opaque terrace walls block a detail hit, while a doorway and clear glass allow it',async()=>{
  const {firstTerraceHit}=await places('terrace-room.js');
  const room=new THREE.Group(),outside=new THREE.Group(),shape=new THREE.BoxGeometry(1,1,.1);
  const lamp=new THREE.Mesh(shape),panel=new THREE.Mesh(shape);
  room.add(lamp);outside.add(panel);
  panel.position.z=-4.5;room.updateMatrixWorld();outside.updateMatrixWorld();
  const ray=new THREE.Raycaster(new THREE.Vector3(0,0,-6),new THREE.Vector3(0,0,1));
  assert.equal(firstTerraceHit(ray,room,outside).object,panel);
  panel.material.transparent=true;
  assert.equal(firstTerraceHit(ray,room,outside).object,lamp);
  outside.remove(panel);
  assert.equal(firstTerraceHit(ray,room,outside).object,lamp);
  shape.dispose();lamp.material.dispose();panel.material.dispose();
});

test('a terrace builds only when visited, keeps inactive meshes out of picks and frees both batches once',async()=>{
  const {terraceLayouts,firstTerraceHit}=await places('terrace-room.js');
  const room=new THREE.Group(),exterior=new THREE.Group(),built=[],released=[];
  const box=new THREE.BoxGeometry(),material=new THREE.MeshBasicMaterial();
  const layouts=terraceLayouts(room,exterior,(id,setting,outdoors)=>{
    built.push(id);
    for(const group of [setting,outdoors]){
      const batch=new THREE.InstancedMesh(box,material,1);
      batch.name=id;
      batch.position.z=group===outdoors?-4:id==='coast'?-1:-2;
      batch.addEventListener('dispose',()=>released.push(batch.uuid));
      group.add(batch);
    }
    return {pool:{name:id},objectCount:1};
  });
  const coast=layouts.select('coast');
  assert.deepEqual(built,['coast']);
  const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,0,-1));
  const snow=layouts.select('mountain');
  for(let i=0;i<20;i++){
    const id=i%2?'coast':'mountain',layer=layouts.select(id);
    assert.equal(layer,id==='coast'?coast:snow);
    assert.equal(layer.pool.name,id);
    assert.deepEqual(room.children,[layer.setting]);
    assert.deepEqual(exterior.children,[layer.outdoors]);
    room.updateMatrixWorld();exterior.updateMatrixWorld();
    assert.equal(firstTerraceHit(ray,room,exterior).object.name,id);
  }
  assert.throws(()=>layouts.select('other'),/Unknown terrace/);
  assert.deepEqual(built,['coast','mountain']);
  assert.deepEqual(released,[]);
  layouts.dispose();layouts.dispose();
  assert.equal(room.children.length+exterior.children.length,0);
  assert.equal(released.length,4);
  assert.equal(new Set(released).size,4);
  box.dispose();material.dispose();
});

test('a dropped terrace panorama retries once over the preview and never races a seat change',async t=>{
  const {terraceVista}=await places('terrace-vista.js');
  const requests=[],root={dataset:{}},scene=new THREE.Scene();
  t.mock.method(THREE.TextureLoader.prototype,'load',(url,load,progress,fail)=>requests.push({url,load,fail}));
  const themes=['coast','mountain'].map(id=>({id,vista:id,preview:id+'-small'}));
  const view=terraceVista({scene,root,themes,resources:new Set(),textures:new Set(),wake(){}});
  view.select('coast');
  requests[0].load(new THREE.Texture());
  requests[1].fail({type:'error'});
  view.select('coast');
  assert.equal(root.dataset.terraceVista,'preview');
  assert.deepEqual(requests.map(r=>r.url),['coast-small','coast','coast?retry=1']);
  view.select('mountain');
  const ocean=new THREE.Texture();
  requests[2].load(ocean);
  assert.equal(root.dataset.terraceVista,'loading');
  requests[4].fail({type:'error'});
  requests[5].fail({type:'error'});
  requests[3].fail({type:'error'});
  assert.equal(requests.length,6);
  assert.equal(root.dataset.terraceVista,'unavailable');
  view.select('coast');
  assert.equal(scene.children[0].material.uniforms.viewMap.value,ocean);
  view.dispose();
});

test('a local finish repairs its shared canvas once and ignores a disposed terrace',async t=>{
  const {createFinishes}=await places('terrace-interior.js');
  const requests=[],paints=[],textures=new Set();
  let disposed=false,wakes=0;
  const previous=globalThis.document;
  t.after(()=>{
    if(previous===undefined)delete globalThis.document;
    else globalThis.document=previous;
    for(const map of textures)map.dispose();
  });
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},drawImage:image=>paints.push(image)})})};
  t.mock.method(THREE.ImageLoader.prototype,'load',(url,paint,progress,fail)=>requests.push({url,paint,fail}));
  const finish=createFinishes({base:'/room/',textures,wake:()=>wakes++,isDisposed:()=>disposed});
  const tile=finish('azulejo','#fff'),version=tile.version;
  requests[0].fail({type:'error'});
  assert.equal(finish('azulejo','#fff'),tile);
  assert.deepEqual(requests.map(r=>r.url),['/room/azulejo.webp','/room/azulejo.webp?retry=1']);
  assert.equal(requests[1].fail,undefined);
  requests[1].paint('tile');
  assert.equal(tile.version,version+1);
  finish('rush','#fff');
  finish('marble','#fff');
  requests[2].fail({type:'error'});
  disposed=true;
  requests[3].fail({type:'error'});
  requests[4].paint('late');
  assert.equal(requests.length,5);
  assert.equal(wakes,1);
  assert.deepEqual(paints,['tile']);
});
