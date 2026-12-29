import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../assets/js/space/preload.js',import.meta.url),'utf8');
const config={workspace:'/desktop.js',module:'/controller.js',vendor:'/three.js',jiangnan:'/jiangnan.js',spatial:'/world.js'};
function preload({saved=null,denied=false,nested=false,vista,terraces}={}){
  const links=[],window={addEventListener(){}};window.parent=nested?{}:window;
  runInNewContext(source,{window,localStorage:{getItem(){if(denied)throw Error('Storage denied');return saved;}},document:{addEventListener(){},querySelector:()=>({dataset:{workspaceIntegrity:'sha256-abcd'},textContent:JSON.stringify({...config,vista,terraces})}),createElement:()=>({}),head:{append:link=>links.push(link)}}});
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
