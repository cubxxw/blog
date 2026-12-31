import { JIANGNAN_WINDOW } from '../jiangnan-layout.mjs';

// The far shells are genuine world-space points, behind the glazing and
// furniture. The camera, depth test and existing room clock own the view.
export function decorateRiver(THREE, group, resources) {
  function own(resource) {
    resources.add(resource);
    return resource;
  }
  const settings = { time: { value: 0 }, intensity: { value: 1 } };
  const paths = [],
    cues = [];
  const bursts = [
    [0.15, -8.6, 11.7, 4.4, 0, 356, 251],
    [0.67, 3.35, 12.4, 3.5, 1, 677, 231],
    [4.8, 6, 13.9, 4.6, 0, 845, 210],
    [8.51, -10, 11.8, 3.6, 1, 294, 233],
    [9.06, 3, 14, 4.8, 0, 746, 247],
    [13.45, 5, 12.7, 3.9, 1, 778, 230],
    [14.05, -7, 11.9, 4.7, 0, 435, 239],
  ];
  for (const [at, x, y, r, dye, u, v] of bursts) {
    // Launch just above a courtyard. Invert the panorama angles at the
    // shell's depth so its rising tail meets the first expanding stars.
    const yaw = (u / 1280 - 0.5) * 1.95 + 0.03;
    const sourceX = 53 * Math.tan(yaw);
    const sourceY = 1.3 + (53 * Math.tan((0.62 - v / 488) * 0.82)) / Math.cos(yaw);
    for (let i = 0; i < 42; i++) {
      paths.push(sourceX, sourceY, i);
      cues.push(x, y, at, 20);
    }
    const count = Math.round(21 * r);
    for (let i = 0; i < count; i++) {
      const z = ((i + 0.5) * 2) / count - 1,
        angle = i * 2.3999632;
      const side = Math.sqrt(1 - z * z);
      for (let k = 0; k < 9; k++) {
        paths.push(r * side * Math.cos(angle), r * side * Math.sin(angle), r * z);
        cues.push(x, y, at, k + dye * 10);
      }
    }
  }
  const geometry = own(new THREE.BufferGeometry());
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(paths, 3));
  geometry.setAttribute('cue', new THREE.Float32BufferAttribute(cues, 4));
  const material = own(
    new THREE.ShaderMaterial({
      uniforms: settings,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      vertexShader: `
      uniform float time,intensity;
      attribute vec4 cue;
      varying vec4 fire;
      void main() {
        if(cue.w==20.){
          float segment=position.z;
          float age=mod(time+19.34-cue.z,18.)-segment*.008;
          float k=clamp(age/1.34,0.,1.);
          vec2 from=position.xy;
          vec2 path=mix(from,cue.xy,vec2(k,k*(1.61-.61*k)));
          path.x+=.07*sin(25.*k)*(1.-k);
          float light=step(0.,age)*(1.-smoothstep(1.30,1.40,age));
          fire=vec4(1.,.73,.37,light*intensity*exp(-segment*.064));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(path,-53.,1.);
          gl_PointSize=light>.01?(segment<1.?14.:4.):1.;
          return;
        }
        float trail=mod(cue.w,10.);
        float t=mod(time+18.-cue.z,18.)-trail*.041;
        vec3 p=vec3(cue.xy,-53.)+position*(1.-exp(-max(t,0.)*2.2));
        p.y-=t*t*.88;
        p.x+=t*t*.14;
        float twinkle=.78+.22*sin(t*21.+position.z*74.);
        float life=smoothstep(.0,.19,t)*(1.-smoothstep(1.08+position.z*.083,2.43+position.z*.07,t));
        vec3 color=cue.w<10.?vec3(1.,.74,.33):vec3(1.,.27,.35);
        fire=vec4(mix(color,vec3(1.,.87,.75),.44*step(trail,.01)),intensity*life*twinkle*exp(-trail*.32)*smoothstep(6.6,8.4,p.y));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=fire.a>.01?(trail==0.?8.:4.):1.;
      }`,
      fragmentShader: `
      varying vec4 fire;
      void main(){
        vec2 d=gl_PointCoord-.5;
        float r=dot(d,d);
        gl_FragColor=vec4(fire.rgb,fire.a*(.86*exp(-r*46.)+.22*exp(-r*9.)));
      }`,
    })
  );
  const stars = new THREE.Points(geometry, material);
  stars.name = 'New Year over the far bank';
  stars.frustumCulled = false;
  stars.renderOrder = -2;
  group.add(stars);

  // Join the ledge to the real sash. Group the plush shapes in one instanced
  // mesh so a visitor can look around them from either side of the desk.
  const sill = new THREE.Group();
  sill.name = 'Bear on the outer sill';
  sill.position.set(-0.794, JIANGNAN_WINDOW.bottom, JIANGNAN_WINDOW.glassZ - 0.143);
  sill.scale.setScalar(0.748);
  group.add(sill);
  const fabric = own(new THREE.MeshStandardMaterial({ roughness: 1, emissive: 0x190804 }));
  const round = own(new THREE.SphereGeometry(1, 20, 14));
  const parts = [];
  function shape(color, x, y, z, a, b, d, tilt = 0) {
    const node = new THREE.Object3D();
    node.position.set(x, y, z);
    node.scale.set(a, b, d);
    node.rotation.z = tilt;
    node.updateMatrix();
    parts.push([node.matrix, new THREE.Color(color)]);
  }
  const chestnut = 0x743c25,
    wool = 0xca1b17;
  shape(chestnut, 0, 0.128, 0, 0.128, 0.142, 0.106);
  shape(chestnut, 0, 0.304, 0, 0.138, 0.122, 0.112);
  for (const side of [-1, 1]) {
    shape(chestnut, side * 0.105, 0.388, 0, 0.048, 0.049, 0.039);
    shape(chestnut, side * 0.127, 0.06, -0.005, 0.056, 0.06, 0.092);
    shape(chestnut, side * 0.102, 0.152, -0.052, 0.046, 0.083, 0.06, side * 0.31);
  }
  shape(0xb87b48, 0, 0.061, 0.102, 0.038, 0.036, 0.031);
  shape(wool, 0, 0.219, 0.005, 0.131, 0.039, 0.119);
  shape(wool, 0, 0.238, 0.002, 0.123, 0.029, 0.119);
  shape(wool, -0.03, 0.165, 0.111, 0.028, 0.087, 0.012, -0.23);
  shape(wool, 0.019, 0.16, 0.111, 0.025, 0.091, 0.013, 0.11);
  shape(0x51260c, -0.25, 0.116, 0, 0.043, 0.004, 0.043);
  const plush = own(new THREE.InstancedMesh(round, fabric, parts.length));
  parts.forEach(([matrix, color], i) => {
    plush.setMatrixAt(i, matrix);
    plush.setColorAt(i, color);
  });
  sill.add(plush);
  const china = own(new THREE.MeshStandardMaterial({ color: 0xffe7bc, roughness: 0.5, emissive: 0x291607 }));
  const cup = new THREE.Mesh(own(new THREE.CylinderGeometry(0.051, 0.041, 0.112, 24)), china);
  cup.position.set(-0.25, 0.059, 0);
  sill.add(cup);
  const handle = new THREE.Mesh(own(new THREE.TorusGeometry(0.029, 0.007, 7, 15)), china);
  handle.position.set(-0.3, 0.064, 0);
  sill.add(handle);
  const shelf = new THREE.Mesh(
    own(new THREE.BoxGeometry(0.86, 0.041, 0.46)),
    own(new THREE.MeshStandardMaterial({ color: 0x542b16 }))
  );
  shelf.position.set(-0.055, -0.021, 0);
  sill.add(shelf);
  return function update(time, { daylight, still, celebrate = true }) {
    stars.visible = celebrate && daylight < 0.54;
    settings.time.value = still ? 1.24 : time;
    settings.intensity.value = Math.max(0, 1 - daylight / 0.54);
    let pulse = 0;
    if (stars.visible)
      for (const [at] of bursts) {
        const age = (settings.time.value % 18) - at;
        if (age > 0) pulse += Math.exp(-age * 2.1);
      }
    fabric.emissiveIntensity = 1.3 + pulse * 1.7;
  };
}
