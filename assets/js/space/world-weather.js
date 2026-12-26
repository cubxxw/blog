import * as THREE from 'three';

// Each location has its own aerial perspective. The HDR photograph remains
// the source of skylight, with a translucent layer behind the actual terrain.
const weather = {
  zen:      ['#e6dbbd',16,125,'#ffe1aa','#80b2be',.46],
  garden:   ['#c4d4c6',14,110,'#e8f0d4','#759fac',.15],
  coast:    ['#d2e6dd',32,170,'#fff1d4','#1675ae',.22],
  mountain: ['#dedacc',22,144,'#fce1ba','#7da1bf',.55],
  lake:     ['#eabf90',25,170,'#ffcb8c','#8a96af',.87],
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
        float sun=max(0.,dot(d,normalize(vec3(-.55,.17,-1.))));
        hue=mix(hue,vec3(1.,.69,.35),pow(sun,18.)*warmth);
        hue=mix(hue,mix(horizon,vec3(1.),.45),smoothstep(.43,.72,cloud)*above*.70);
        gl_FragColor=vec4(hue,.84-.08*above);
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
