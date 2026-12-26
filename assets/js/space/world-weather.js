import * as THREE from 'three';

// Each location has its own aerial perspective. The HDR photograph remains
// the source of skylight, with a translucent layer behind the actual terrain.
const weather = {
  zen:      ['#e6dbbd',16,125,'#ffe1aa','#80b2be',.46],
  garden:   ['#c4d4c6',14,110,'#e8f0d4','#759fac',.15],
  coast:    ['#d2e6dd',32,170,'#fff1d4','#1675ae',.22],
  mountain: ['#dedacc',22,144,'#fce1ba','#7da1bf',.55],
  lake:     ['#f6be80',25,170,'#ffcb8c','#797d9b',.94],
  rain:     ['#436579', 6, 49,'#a3c4d3','#233447',0]
};

export function cafeAtmosphere({scene,skyDome,sun,resources}) {
  const uniforms={horizon:{value:new THREE.Color()},zenith:{value:new THREE.Color()},warmth:{value:0}};
  const material=new THREE.ShaderMaterial({
    side:THREE.BackSide,transparent:true,depthWrite:false,uniforms,
    vertexShader:`varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
      }`,
    fragmentShader:`uniform vec3 horizon,zenith;uniform float warmth;varying vec3 ray;
      float hash(vec2 p){return fract(sin(dot(p,vec2(47.8,89.3)))*31245.17);}
      float cloudNoise(vec2 p){
        vec2 i=floor(p),t=fract(p);t=t*t*(3.-2.*t);
        return mix(mix(hash(i),hash(i+vec2(1,0)),t.x),mix(hash(i+vec2(0,1)),hash(i+1.),t.x),t.y);
      }
      void main(){
        vec3 d=normalize(ray);
        float above=smoothstep(-.04,.245,d.y);
        vec3 hue=mix(horizon,zenith,above);
        vec2 p=d.xz*2./max(.09,d.y+.11);
        float cloud=cloudNoise(p)*.58+cloudNoise(2.4*p)*.28+cloudNoise(5.6*p)*.14;
        float sun=length(d-normalize(vec3(-.044,.121,-1.)));
        float halo=exp(-sun*12.)*warmth;
        hue=mix(hue,vec3(1.75,.68,.24),halo);
        hue=mix(hue,mix(horizon,vec3(1.),.45),smoothstep(.43,.72,cloud)*above*.70);
        hue+=vec3(3.,1.9,.69)*halo*(.45+1.-smoothstep(.009,.011,sun));
        gl_FragColor=vec4(hue,.87-.09*above);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  resources.add(material);
  const veil=new THREE.Mesh(skyDome.geometry,material);
  veil.name='terrace sky haze';
  veil.renderOrder=-1;
  scene.add(veil);
  return id=>{
    const [mist,near,far,key,sky,warmth]=weather[id]||weather.zen;
    scene.fog=new THREE.Fog(mist,near,far);
    sun.color.set(key);
    veil.visible=id!=='rain';
    uniforms.horizon.value.set(mist);
    uniforms.zenith.value.set(sky);
    uniforms.warmth.value=warmth;
  };
}

// The room clock advances a single uniform. Rain streaks use an immutable
// buffer so a resting tab, a quiet room and an active frame share geometry.
export function streetRain(random,resources) {
  const geometry=new THREE.BufferGeometry(),positions=new Float32Array(900*6),tails=new Uint8Array(900*2);
  for(let i=0;i<positions.length;i+=6){
    const x=-14+random()*28,y=random()*12,z=-7-random()*30;
    positions.set([x,y,z,x,y,z],i);
    tails[i/3+1]=1;
  }
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  geometry.setAttribute('tail',new THREE.BufferAttribute(tails,1));
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{seconds:{value:0}},
    vertexShader:`attribute float tail;uniform float seconds;varying float opacity;
      void main(){
        vec3 p=position;
        p.y=mod(p.y-seconds*(4.6+.055*p.z),12.)+.15*tail;
        p.x+=.032*tail+.08*sin(seconds*.8+p.z);
        opacity=mix(.28,.04,tail)*smoothstep(-26.,-7.,p.z);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying float opacity;
      void main(){gl_FragColor=vec4(.76,.88,.94,opacity);}`
  });
  resources.add(geometry);
  resources.add(material);
  return new THREE.LineSegments(geometry,material);
}

// Keep Three's physical normals and real shore geometry. A narrow reflection
// path follows the sky disc as the viewer walks, broken by capillary ripples.
export function waterLight(material,id) {
  const clock={value:0};
  const style=id==='lake'?1:id==='coast'?0:2;
  material.customProgramCacheKey=()=> 'cafe-waterlight-v1';
  material.onBeforeCompile=shader=>{
    shader.uniforms.tideTime=clock;
    shader.uniforms.tideStyle={value:style};
    shader.vertexShader='varying vec3 tidePoint;\n'+shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\ntidePoint=(modelMatrix*vec4(transformed,1.)).xyz;'
    );
    shader.fragmentShader='varying vec3 tidePoint; uniform float tideTime,tideStyle;\n'+
      shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 ray=normalize(tidePoint-cameraPosition);
        vec2 p=tidePoint.xz;
        float depth=length(tidePoint-cameraPosition);
        float farBank=smoothstep(18.,88.,depth);
        float drift=tideTime*.6;
        float chop=sin(p.y*3.1+1.7*sin(p.x*1.12+p.y)+drift);
        float crest=sin(p.y*8.+p.x*2.1+chop+sin(p.x*3.5-drift));
        float ripple=mix(chop,crest,.62*(1.-smoothstep(.09,.86,fwidth(p.y))));
        float path=ray.x-.044*ray.z+.042*ripple;
        float sheen=exp(-abs(path)*18.)*(.16+smoothstep(.18,.83,ripple));
        vec3 tint=tideStyle<.5?vec3(.035,.32,.41):vec3(.12,.21,.26);
        vec3 light=tideStyle<.5?vec3(1.5,1.8,1.9):vec3(2.1,.91,.35);
        if(tideStyle>1.5){
          tint=vec3(.07,.205,.157);
          sheen*=.28;
        }
        outgoingLight=mix(outgoingLight,tint,.44+.22*ripple);
        outgoingLight+=light*(.06*farBank+sheen*.54+smoothstep(.55,.96,ripple)*.048);
        #include <opaque_fragment>`);
  };
  return clock;
}

// One batch of luminous recesses and their broken reflections on the road.
// Each footprint converges on its own window as the visitor moves sideways.
export function streetLight(street,owner) {
  const points=[],indices=[],corners=[],centres=[];
  const quad=(x,y,z,w,h,road)=>{
    const first=points.length/3;
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      points.push(x+u*w,road?-.024:y+v*h,road?-15+v*2.97:z+.85);
      centres.push(x,z,road?1:0);
      corners.push(u,v);
    }
    indices.push(first,first+1,first+2,first,first+2,first+3);
  };
  for(const window of street.getObjectsByProperty('name','rain room back')){
    if(window.material.emissive.getHex()===0)continue;
    const {x,y,z}=window.position;
    quad(x,y,z,1.78,2.1,false);
    if(y<3)quad(x,y,z,1.58,0,true);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geometry.setAttribute('source',new THREE.Float32BufferAttribute(centres,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(corners,2));
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
    vertexShader:`attribute vec3 source;varying vec3 patchPoint;
      void main(){
        vec3 p=position;
        if(source.z>.5)p.x+=(cameraPosition.x-source.x)*(p.z-source.y)/max(1.,cameraPosition.z-source.y);
        patchPoint=vec3(uv,source.z);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 patchPoint;
      void main(){
        vec2 p=patchPoint.xy;
        float strength=.28*pow(max(0.,1.-length(p)),2.);
        if(patchPoint.z>.5){
          float noise=sin(p.y*47.+sin(p.x*17.))*.49+sin(p.y*23.+p.x*3.)*.51;
          strength=exp(-abs(p.x+.086*noise)*4.)*(.56+.29*noise)*(1.-p.y*p.y);
        }
        gl_FragColor=vec4(1.,.53,.17,strength);
      }`
  });
  material.forceSinglePass=true;
  owner.add(geometry);
  owner.add(material);
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='street light on wet asphalt';
  mesh.frustumCulled=false;
  return mesh;
}
