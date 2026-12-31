// One draw for the moving layer between the glazing and the far bank. All
// positions are in room metres, so a turn or a walk changes the parallax.
export function buildRiverDrift(THREE, group, resources, software) {
  const count = software ? 1850 : 4700;
  const positions = new Float32Array(count * 3);
  let seed = 12631;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < count; i++) {
    const depth = 3.35 + random() ** 1.45 * 25;
    positions.set([(random() - 0.5) * (depth * 2.2 + 2), random(), -depth], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const uniforms = { seconds: { value: 0 }, kind: { value: 0 }, intensity: { value: 0 }, light: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms,
    vertexShader: `
    uniform float seconds,kind,intensity,light;
    varying vec4 dye;
    varying vec2 tilt;
    void main(){
      float r=fract(-position.z*13.73),s=fract(position.x*27.56),angle=position.x*23.+seconds*(.68+r);
      float depth=-position.z;
      float h=1.7+depth*.7;
      bool snow=kind<.5,firefly=kind>1.5&&kind<2.5;
      float speed=snow?.40+r*.55:.48+r*.37;
      vec3 p=position;
      p.y=fract(position.y-seconds*speed/h)*h-.48;
      p.x+=.27*sin(angle)+.74*sin(seconds*.32+position.z*.5)+.08*sin(p.y*2.6+angle);
      p.z+=.16*sin(seconds*1.2+position.x*7.);
      float fade=smoothstep(-.48,-.07,p.y)*(1.-smoothstep(h-.98,h-.48,p.y));
      float size=.018+s*.032;
      if(snow){
        dye=vec4(mix(vec3(1.),vec3(.81,.91,1.),r),fade*(.56+.44*r));
      }else if(firefly){
        p.y=.28+position.y*2.4+.28*sin(angle*.7);
        float pulse=pow(.5+.5*cos(angle*1.52),2.);
        size=.085+.09*s;
        dye=vec4(1.,.87,.35,pulse*.92);
      }else{
        size=.048+.039*s;
        vec3 petal=mix(vec3(1.,.48,.61),vec3(1.,.94,.88),s);
        vec3 leaf=mix(vec3(.98,.24,.04),vec3(1.,.77,.21),s);
        dye=vec4((kind<1.5?petal:leaf)*(.7+.3*light),fade*.94);
      }
      tilt=vec2(cos(angle),sin(angle));
      dye.a*=intensity;
      vec4 eye=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*eye;
      gl_PointSize=clamp(size*920./max(1.,-eye.z),firefly?6.:1.8,firefly?50.:23.);
    }`,
    fragmentShader: `
    uniform float kind;
    varying vec4 dye;
    varying vec2 tilt;
    void main(){
      vec2 q=gl_PointCoord*2.-1.;
      float r=dot(q,q);
      float a=1.-smoothstep(.02,.94,r);
      if(kind>1.5&&kind<2.5){
        a=exp(-r*47.)+.29*exp(-r*5.);
      }else if(kind>.5){
        vec2 p=mat2(tilt.x,-tilt.y,tilt.y,tilt.x)*q;
        p.x=(p.x+.09*p.y*p.y)/(.2+.38*abs(tilt.y));
        float leaf=length(p)*(.98+.15*p.y);
        a=1.-smoothstep(.65,.94,leaf);
      }
      gl_FragColor=vec4(dye.rgb,dye.a*a);
    }`,
  });
  resources.add(geometry);
  resources.add(material);
  const points = new THREE.Points(geometry, material);
  points.name = 'Drift over the canal';
  points.frustumCulled = false;
  points.renderOrder = 3;
  group.add(points);
  return (time, day) => {
    const snow = day.snow > 0.001,
      summer = day.season === 'summer';
    const blossom = day.month === 3 || day.month === 4;
    const leaf = day.season === 'autumn';
    const strength = snow ? day.snow : summer ? day.stars : blossom || leaf ? 1 - 0.85 * day.overcast : 0;
    points.visible = strength > 0.001;
    if (!points.visible) return;
    uniforms.seconds.value = time;
    uniforms.kind.value = snow ? 0 : summer ? 2 : blossom ? 1 : 3;
    uniforms.light.value = day.daylight;
    uniforms.intensity.value = strength;
    geometry.setDrawRange(0, snow ? count : summer ? 105 : blossom ? 245 : 125);
  };
}
