import * as THREE from 'three';

// The flakes occupy the open deck and valley, never the room. The flock
// crosses behind the parapet. A single draw per coast / mountain view.
export function terraceWeather({scene,resources,seconds,solar,sea}){
  let seed=103;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const size={value:800},gust={value:-10};
  const snowGeometry=new THREE.BufferGeometry();
  const flakes=Float32Array.from({length:1650*3},rand);
  snowGeometry.setAttribute('position',new THREE.BufferAttribute(flakes,3));
  const snowMaterial=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    uniforms:{seconds,solar,size,gust},
    vertexShader:`
      uniform float seconds,size,gust;
      uniform vec4 solar;
      varying float alpha;
      void main(){
        float id=position.x*837.,t=seconds;
        float burst=exp(-pow(abs(t-gust-1.)*.98,2.));
        vec3 p=vec3((position.x-.5)*29.,mod(position.y*10.-t*(.44+.46*fract(id)),10.)-1.,-5.6-position.z*17.);
        p.x+=.8*sin(.46*t+id)+.21*sin(t*1.91+position.y*29.)+burst*sin(p.y*.7)*1.8;
        p.y+=.135*cos(t*1.72+id)+burst*.43*sin(id+2.*t);
        vec4 eye=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        float d=-eye.z;
        gl_PointSize=clamp(size*(.018+.05*fract(id*17.))/max(1.,d),1.4,11.);
        alpha=(.46+.39*fract(id*31.))*smoothstep(1.,4.,d)*smoothstep(-1.,.2,p.y)*
          (1.-smoothstep(8.,9.,p.y))*(1.-.45*position.z)*(.67+.33*solar.x);
      }`,
    fragmentShader:`
      varying float alpha;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(.92,.956,1.,alpha*(1.-smoothstep(.065,.50,r)));
        #include <colorspace_fragment>
      }`
  });
  const snow=new THREE.Points(snowGeometry,snowMaterial);
  const flockGeometry=new THREE.BufferGeometry();
  const flockMaterial=new THREE.MeshBasicMaterial({color:'#3c3841',side:THREE.DoubleSide,toneMapped:false});
  const birds=5,vertices=new THREE.BufferAttribute(new Float32Array(birds*2*9*3),3);
  vertices.setUsage(THREE.DynamicDrawUsage);flockGeometry.setAttribute('position',vertices);
  const flock=new THREE.Mesh(flockGeometry,flockMaterial);
  for(const object of [snow,flock]){
    object.frustumCulled=false;
    scene.add(object);resources.add(object.geometry);resources.add(object.material);
  }
  return {
    stir(){gust.value=seconds.value;},
    update(height){
      size.value=height;
      snow.visible=!sea.value;
      flock.visible=sea.value&&solar.value.x>.15;
      if(!flock.visible)return;
      const t=seconds.value,burst=Math.exp(-(((t-gust.value-1.1)*.77)**2));
      let i=0;
      for(let bird=0;bird<birds;bird++){
        const phase=bird*13.91,flap=Math.sin(t*(4.8+.3*bird)+phase)*(burst+.45+.44*Math.sin(t*1.8+phase));
        const x=((t*1.64+19)%62)-20-bird*1.63;
        const y=5.55+Math.sin(phase)*.48+.39*Math.cos(t*.59+phase)+burst*(.9+.72*bird);
        const z=-20-bird*2.45+2.15*Math.sin(t*.24+phase);
        for(const side of [-1,1]){
          const joint=side*.39,tip=side*(.88-Math.abs(flap)*.105);
          // Taper from the shoulder via the wrist to the primary feathers.
          const put=(dx,dy,dz)=>vertices.setXYZ(i++,x+.47*dx+.74*dz,y+dy*.82+.13*dx,z+.51*dz-.77*dx);
          const wrist=.127+flap*.106,high=flap*.3;
          put(.18,0,0);put(-.19,0,0);put(.09,wrist,joint);
          put(.09,wrist,joint);put(-.19,0,0);put(-.12,wrist-.04,joint);
          put(.09,wrist,joint);put(-.12,wrist-.04,joint);put(-.23,high,tip);
        }
      }
      vertices.needsUpdate=true;
    }
  };
}
