// Both rooms measure distances in metres. The old study faces south (+Z),
// the shared terrace faces north (-Z). Stop on the dry side of the water.
export const TERRACE = Object.freeze({edge:-11, halfWidth:1.18, waterY:-.32});
const clamp = x => Math.max(0, Math.min(1, x));
const ease = x => x*x*(3-2*x);

export function passageStep(pose, input, seconds, door) {
  const {opening,landing} = door;
  const step = Math.min(.12, seconds)*1.55/Math.max(1,Math.hypot(input.forward,input.right));
  const dx = Math.cos(pose.yaw)*input.right-Math.sin(pose.yaw)*input.forward;
  const dz = -Math.cos(pose.yaw)*input.forward-Math.sin(pose.yaw)*input.right;
  // Leave shoulder room on both sides, including the hinge and brass handle.
  // When approaching off-centre, ease into the clear lane as we walk
  // the last few centimetres before the jamb. Never snap sideways on entry.
  const target = Math.max(opening.minX+.21,Math.min(opening.maxX-.21,pose.x+dx*step));
  const x = pose.x+Math.max(-step,Math.min(step,target-pose.x));
  const edge = landing.z+landing.depth;
  const z = Math.min(edge,pose.z+dz*step);
  return {...pose,x,z};
}

export function terraceStep(from, next) {
  const {edge,halfWidth}=TERRACE;
  // Sideways movement along the deck must never count as stepping off.
  const crossed=next.z<=edge && next.z<from.z && Math.abs(next.x)<=halfWidth;
  const pose={...from,...next,z:Math.max(edge,next.z)};
  // Derive the change from the distance to the pool, so walking back or
  // leaving to either side unwinds the tilt. Stay within the drag range.
  if((pose.x!==from.x||pose.z!==from.z)&&Math.min(from.z,pose.z)<edge+3&&Number.isFinite(from.pitch)&&Math.cos(from.yaw)>.7){
    const dip=p=>.48*ease(clamp((edge+3-p.z)/3))*(1-ease(clamp((Math.abs(p.x)-halfWidth)/1.5)));
    pose.pitch=Math.max(-.75,Math.min(.65,from.pitch+dip(from)-dip(pose)));
  }
  return {crossed,pose};
}

// Keep the horizon in front of the walker. Gravity pulls the eye down until
// impact, then drag slows it just above the surface as the waterline rises.
export function waterFall(from, waterY, direction) {
  const height=from.y-waterY-.105;
  const duration=Math.sqrt(2*height/(.7*9.81))*1000;
  const yaw=Math.atan2(Math.sin((direction>0?Math.PI:0)-from.yaw),Math.cos((direction>0?Math.PI:0)-from.yaw));
  function at(ms) {
    const t=clamp(ms/duration),turn=ease(t);
    const drop=t<.7 ? t*t/.7 : 1-(1-t)**2/.3;
    return {...from,
      y:from.y-height*drop,z:from.z+direction*(1.18*t-.33*t*t),
      yaw:from.yaw+yaw*turn*.68,
      pitch:from.pitch*(1-turn)-.47*Math.sin(Math.PI*t)-.12*turn,
      fov:from.fov+5*turn};
  }
  return {duration,at,velocityAt:()=>({})};
}

// Ease the eye through the surface after the splash. The meniscus covers
// the near plane before the reverse side of the water can become visible.
export function submergedPose(contact, depth, direction) {
  const t=clamp(depth);
  return {...contact,y:contact.y-.62*t**8,z:contact.z+direction*.18*t,pitch:contact.pitch+.18*t};
}

// A single surface pass. Moving wave slopes break the reflected sky into
// glints. No framebuffer copy, texture request or second render loop.
export function rippleSurface(THREE, owner, {width,depth,x,y,z,night=false,overlay=false}) {
  const material=new THREE.ShaderMaterial({
    transparent:overlay,depthWrite:!overlay,
    uniforms:{seconds:{value:0},night:{value:night?1:0},overlay:{value:overlay?1:0}},
    vertexShader:`
      varying vec2 point;
      void main(){
        point=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 point;
      uniform float seconds,night,overlay;
      void main(){
        float t=seconds;
        float x=point.x, z=point.y;
        float bend=sin(x*4.8+z*3.1+t*.84)+.55*sin(x*9.-z*4.-t*.86);
        float crossWave=sin(14.*x+6.*z-t*1.1)+.65*sin(19.*z-12.*x+t*1.3);
        float crest=sin(z*35.+bend*2.1+crossWave+t*1.45)+.53*sin(z*64.+x*8.-t*2.1+crossWave);
        float wave=clamp(.38+.12*crest+.13*bend+.09*crossWave,0.,1.);
        float shine=smoothstep(.86,1.46,crest)*smoothstep(-.5,1.,crossWave);
        float light=exp(-3.2*abs(x+.12*bend));
        vec3 base=mix(vec3(.006,.038,.052),vec3(.105,.295,.27),wave)*(1.-.72*night);
        base+=vec3(.53,.87,.88)*shine*(.24+.65*light);
        float reflection=abs(abs(x)-1.34+.06*bend+.08*crossWave);
        base+=vec3(1.,.59,.24)*exp(-16.*reflection)*smoothstep(-.4,1.35,crest);
        float edge=1.-smoothstep(2.,4.,length(point));
        gl_FragColor=vec4(base,mix(1.,(.13+shine*.65)*edge,overlay));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const surface=new THREE.Mesh(new THREE.PlaneGeometry(width,depth),material);
  owner.add(surface.geometry);owner.add(material);
  surface.rotation.x=-Math.PI/2;
  surface.position.set(x,y,z);
  return surface;
}
