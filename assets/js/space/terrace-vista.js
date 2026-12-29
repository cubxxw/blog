import * as THREE from 'three';
import {imageRetryURL} from './image-recovery.mjs';

// The painted view is distant, the window, plants, sill and terrace are in
// world space. Eye translation produces parallax without dragging the horizon.
export function terraceVista({scene, resources, textures, root, themes, wake}) {
  const clock={value:0}, image={value:null}, progress={value:0}, sea={value:false};
  const geometry=new THREE.SphereGeometry(145,48,32);
  const material=new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,toneMapped:false,
    uniforms:{seconds:clock,viewMap:image,loaded:progress,sea},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform sampler2D viewMap;
      uniform float seconds,loaded;
      uniform bool sea;
      void main(){
        vec3 dir=normalize(ray);
        float yaw=atan(dir.x,-dir.z);
        float pitch=asin(clamp(dir.y,-1.,1.));
        // Mirrored returns at the sides keep the walk-around view continuous.
        float u=1.-abs(mod((sea?.385:.451)+yaw/1.5707963,2.)-1.);
        float v=(sea?.387:.445)+pitch/(sea?.549:.498);
        vec2 uv=vec2(u,clamp(v,.004,.996));
        vec3 c=texture2D(viewMap,uv).rgb;
        vec3 sky=sea?vec3(.34,.58,.8):vec3(.26,.32,.48);
        vec3 base=sea?vec3(.035,.14,.17):vec3(.47,.56,.74);
        // Small glints in the broken surf only. Neither the boat nor the
        // skyline should oscillate, even when the visitor watches for minutes.
        if(sea){
          float band=smoothstep(.25,.33,v)*(1.-smoothstep(.49,.555,v));
          float crest=sin(184.*u+97.*v+seconds*1.4)*sin(104.*v-1.8*seconds+15.*sin(u*19.));
          float sparkle=pow(max(0.,crest),5.)*smoothstep(.16,.64,c.b);
          c+=band*sparkle*vec3(.18,.21,.22);
        }
        c=mix(c,sky,smoothstep(.94,1.12,v));
        c=mix(base,c,smoothstep(-.06,.07,v));
        gl_FragColor=vec4(mix(mix(base,sky,smoothstep(.4,.66,v)),c,loaded),1.);
        #include <colorspace_fragment>
      }`
  });
  const dome=new THREE.Mesh(geometry,material);
  dome.frustumCulled=false;
  scene.add(dome);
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
  return {select,clock,dispose(){dead=true;cache.clear();delete root.dataset.terraceVista;}};
}
