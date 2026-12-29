import { terraceSky } from './terrace-sky.js';
import { terraceWeather } from './terrace-weather.js';
import * as THREE from 'three';
import {imageRetryURL} from './image-recovery.mjs';

// The painted view is distant, the window, plants, sill and terrace are in
// world space. Eye translation produces parallax without dragging the horizon.
export function terraceVista({scene, resources, textures, root, themes, wake}) {
  const clock={value:0}, image={value:null}, progress={value:0}, sea={value:false};
  const solar={value:new THREE.Vector4(1,0,1,.5)};
  const geometry=new THREE.SphereGeometry(145,48,32);
  const material=new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,toneMapped:false,
    uniforms:{seconds:clock,viewMap:image,loaded:progress,sea,solar},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
      }`,
    fragmentShader:terraceSky
  });
  const dome=new THREE.Mesh(geometry,material);
  dome.frustumCulled=false;
  scene.add(dome);
  const weather=terraceWeather({scene,resources,seconds:clock,solar,sea});
  resources.add(geometry);resources.add(material);
  // Cache the two decoded views for this renderer only. A slow load from the
  // previous seat must never replace the newly selected panorama.
  const cache=new Map();
  let selected,dead=false;
  function show(id,record){
    if(dead||selected!==id)return;
    image.value=record.full||record.preview||null;
    progress.value=image.value?1:0;
    root.dataset.terraceVista=record.full?'ready':record.preview?'preview':record.unavailable?'unavailable':'loading';
    wake();
  }
  function select(id){
    selected=id;sea.value=id==='coast';
    const scene=themes.find(item=>item.id===id);
    if(!cache.has(id))cache.set(id,{});
    const record=cache.get(id);
    record.unavailable=false;
    show(id,record);
    const requests= [['preview',scene.preview],['full',scene.vista]]
      .filter(([type])=>!record[type]&&!record[type+'Pending']);
    for(const [type] of requests)record[type+'Pending']=true;
    if(requests.some(([type])=>type==='full'))record.retried=false;
    function load(type,url){
      new THREE.TextureLoader().load(url,texture=>{
        record[type+'Pending']=false;
        if(dead){texture.dispose();return;}
        texture.colorSpace=THREE.SRGBColorSpace;
        textures.add(texture);record[type]=texture;show(id,record);
      },undefined,error=>{
        record[type+'Pending']=false;
        if(dead||selected!==id||record.full||record.fullPending)return;
        // A working preview should stay visible while the original panorama
        // recovers. Preview failure must not spend another retry on the full.
        const retry=type==='full'&&!record.retried&&imageRetryURL(url,error);
        const noView=!record.preview&&!record.previewPending;
        if(retry||(noView&&!record.retried&&globalThis.navigator?.onLine!==false&&!error?.type)){
          record.retried=true;
          record.fullPending=true;
          load('full',retry||scene.vista);
        }else if(noView){
          record.unavailable=true;
          show(id,record);
        }
      });
    }
    for(const [type,url] of requests)load(type,url);
  }
  return {select,clock,solar:solar.value,weather,dispose(){dead=true;cache.clear();delete root.dataset.terraceVista;}};
}
