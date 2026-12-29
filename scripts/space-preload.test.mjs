import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../assets/js/space/preload.js',import.meta.url),'utf8');
const config={workspace:'/desktop.js',module:'/controller.js',vendor:'/three.js',jiangnan:'/jiangnan.js',spatial:'/world.js'};
function mockLink(){
  return {addEventListener(type,fn){if(type==='load')this.loaded=fn;}};
}
function preload({hold=false,styles=[],saved=null,denied=false,nested=false,vista,terraces,materialRoot,connection}={}){
  const links=[],window={navigator:{connection},addEventListener(){}};window.parent=nested?{}:window;
  runInNewContext(source,{window,localStorage:{getItem(){if(denied)throw Error('Storage denied');return saved;}},document:{querySelectorAll:()=>styles,addEventListener(){},querySelector:()=>({dataset:{workspaceIntegrity:'sha256-abcd'},textContent:JSON.stringify({...config,vista,terraces,materialRoot})}),createElement:mockLink,head:{append:link=>links.push(link)}}});
  if(!hold)links.slice().forEach(link=>link.loaded());
  return links;
}
test('a first visit preloads the default room, workspace and shared engine together',()=>{
  const links=preload();assert.deepEqual(links.map(link=>link.href),['/desktop.js','/controller.js','/three.js','/jiangnan.js']);
  assert.ok(links.every(link=>link.rel==='modulepreload'));
  assert.equal(links[0].integrity,'sha256-abcd');
  assert.ok(links.slice(1).every(link=>!link.integrity));
});
test('a saved outdoor room preloads only its renderer',()=>{
  for(const saved of ['coast','mountain']){
    assert.deepEqual(preload({saved}).map(link=>link.href),['/desktop.js','/controller.js','/three.js','/world.js']);
  }
});
test('unavailable or invalid storage cannot prevent the default preload',()=>{
  for(const options of [...['zen','garden','lake','rain'].map(saved=>({saved})),{denied:true},{saved:'https://untrusted.test/module.js'},{saved:'__proto__'}]){
    assert.equal(preload(options).at(-1).href,'/jiangnan.js');
  }
});
test('an embedded project page does not preload another GPU engine',()=>{
  assert.deepEqual(preload({nested:true}),[]);
});
test('the selected photographic room preloads its full vista at high priority without loading optional images',()=>{
  const links=preload({vista:'/vista.webp'}),image=links.find(link=>link.rel==='preload');
  assert.ok(image);assert.equal(image.href,'/vista.webp');assert.equal(image.as,'image');assert.equal(image.fetchPriority,'high');assert.equal(image.crossOrigin,'anonymous');
  for(const options of [{saved:'coast'},{nested:true}])assert.equal(preload({...options,vista:'/vista.webp'}).some(link=>link.as==='image'),false);
});

test('only the saved panorama preloads before the room materials',()=>{
  const terraces={coast:'/coast.webp',mountain:'/snow.webp'},vista='/river.webp';
  for(const saved of ['coast','mountain','jiangnan','zen']){
    const images=preload({saved,vista,terraces}).filter(link=>link.as==='image');
    assert.deepEqual(images.map(link=>link.href),[terraces[saved]||vista]);
    assert.equal(images[0].crossOrigin,'anonymous');
    assert.equal(images[0].fetchPriority,'high');
  }
  assert.deepEqual(preload({saved:'coast',vista,terraces,nested:true}),[]);
});

test('a lost connection preloads the selected recovery graph without starting a second workspace',()=>{
  for(const [saved,renderer] of [['jiangnan','jiangnan'],['coast','world']]){
    const links=preload({saved});
    links[1].onerror();
    links[2].onerror();
    assert.deepEqual(links.slice(4).map(link=>link.href),['/controller.js?retry=1','/three.js?retry=1','/'+renderer+'.js?retry=engine']);
    assert.ok(links.slice(4).every(link=>link.rel==='modulepreload'&&!link.onerror));
  }
});

test('the workspace fallback preloads only one fresh URL and retains its integrity check',()=>{
  const links=preload();
  links[0].onerror();
  assert.equal(links.length,5);
  assert.equal(links.at(-1).href,'/desktop.js?retry=1');
  assert.equal(links.at(-1).integrity,links[0].integrity);
  assert.equal(links.at(-1).rel,'modulepreload');
  assert.equal(links.at(-1).onerror,undefined);
});

test('only the active room gets early finish maps, below the engine and vista',()=>{
  const materialRoot='/cafe/';
  for(const saved of ['jiangnan','coast','mountain']){
    const images=preload({saved,materialRoot,vista:'/study',terraces:{coast:'/sea',mountain:'/snow'}}).filter(link=>link.as==='image');
    const study=saved==='jiangnan';
    assert.equal(images.shift().fetchPriority,'high');
    const maps=['wood_table_001',study?'wood_floor_grain':'wood_floor'].flatMap(wood=>
      ['normal','roughness','color'].map(channel=>materialRoot+(study?'materials-v1/':'interiors-v1/')+wood+'-'+channel+'.jpg'));
    if(study)maps.push('/cafe/materials-v1/painted_plaster_wall-color.jpg','/cafe/materials-v1/rock_boulder_dry-color.jpg');
    assert.deepEqual(images.map(link=>link.href),maps);
    assert.ok(images.every(link=>link.fetchPriority==='low'&&link.crossOrigin==='anonymous'));
  }
  for(const connection of [{saveData:true},{effectiveType:'slow-2g'},{effectiveType:'3g'}]){
    assert.deepEqual(preload({materialRoot,connection,vista:'/study'}).filter(link=>link.as==='image').map(link=>link.href),['/study']);
  }
});

function bootWorker({saved='jiangnan',connection,blocked=false}={}){
  const calls=[],links=[],listeners=new Map();
  const node={dataset:{},textContent:JSON.stringify({...config,boards:'code',materialRoot:'/cafe/'})};
  let worker,expire;
  class Worker{
    constructor(url){calls.push(url);if(blocked)throw Error('Worker disabled');worker=this;}
    terminate(){calls.push('stop');}
  }
  const window={Worker,navigator:{connection},addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name)};
  window.parent=window;
  runInNewContext(source,{
    window,Worker,Blob,URL:{createObjectURL:()=>'/worker',revokeObjectURL:()=>calls.push('revoke')},
    localStorage:{getItem:()=>saved},setTimeout:fn=>{expire=fn;},clearTimeout(){expire=null;},
    document:{querySelectorAll:()=>[],querySelector:()=>node,createElement:mockLink,head:{append:link=>links.push(link)}}
  });
  links.slice().forEach(link=>link.loaded());
  return {node,calls,links,listeners,get worker(){return worker;},get expire(){return expire;}};
}

test('the worker transfers completed boards once, then releases its resources without waiting for the rest',()=>{
  const fixture=bootWorker();
  const bytes=new Uint8Array([1,2,3,4]);
  fixture.worker.onmessage({data:bytes});
  const samples=fixture.node.takeBoards();
  assert.equal(samples.length,1);
  assert.equal(samples[0],bytes);
  assert.equal(fixture.node.takeBoards,undefined);
  assert.equal(fixture.listeners.has('pagehide'),false);
  assert.equal(fixture.expire,null);
  assert.deepEqual(fixture.calls,['/worker','stop','revoke']);
});

test('a worker is optional, bounded, and never warms an unselected study on entry',()=>{
  const terrace=bootWorker({saved:'coast'});
  assert.deepEqual(terrace.calls,[]);
  terrace.node.warmMaterials('mountain');
  terrace.node.warmMaterials('jiangnan');
  terrace.node.warmMaterials('jiangnan');
  assert.equal(terrace.links.filter(link=>link.as==='image').length,12);
  terrace.node.warmBoards();
  assert.equal(terrace.node.warmBoards,undefined);
  terrace.listeners.get('pagehide')();
  assert.deepEqual(terrace.calls,['/worker','stop','revoke']);
  const abandoned=bootWorker();
  abandoned.expire();
  assert.equal(abandoned.node.takeBoards,undefined);
  assert.deepEqual(abandoned.calls,['/worker','stop','revoke']);
  const blocked=bootWorker({blocked:true});
  assert.equal(blocked.node.takeBoards,undefined);
  assert.deepEqual(blocked.calls,['/worker','revoke']);
  const failed=bootWorker();
  failed.worker.onerror({preventDefault(){}});
  assert.deepEqual(failed.calls,['/worker','stop','revoke']);
  assert.equal(failed.node.takeBoards,undefined);
  assert.deepEqual(bootWorker({connection:{saveData:true}}).calls,[]);
});

test('the panorama and material batch leave request slots for every entry module',()=>{
  for(let held=0;held<4;held++){
    const links=preload({hold:true,materialRoot:'/cafe/',vista:'/study'});
    const modules=links.slice();
    modules.forEach((link,i)=>{if(i!==held)link.loaded();});
    assert.equal(links.length,4);
    modules[held].loaded();
    assert.equal(links[4].href,'/study');
    assert.equal(links.length,13);
  }
});

test('a slow blocking style keeps its place ahead of scenery even after the entire engine arrives',()=>{
  const styles=[mockLink(),mockLink()];
  const links=preload({styles,materialRoot:'/cafe/',vista:'/study'});
  styles[1].loaded();
  assert.equal(links.length,4);
  styles[0].loaded();
  assert.equal(links[4].href,'/study');
  assert.equal(links.length,13);
});
