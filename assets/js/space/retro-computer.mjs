// A single chassis for both rooms. The origin is the centre of the live
// 800 × 500 mm screen. The housing leaves that plane and its picking intact.
export function buildDesktopCase({ THREE, parent, resources, textures, shell, trim }) {
  const keep = item => { resources.add(item); return item; };
  const body = new THREE.Group();
  body.name = 'space-workstation';
  parent.add(body);
  const graphite = keep(new THREE.MeshStandardMaterial({ color: '#373934', roughness: .66 }));
  const part = (geometry, material, x, y, z, name) => {
    const object = new THREE.Mesh(keep(geometry), material);
    object.name = name;
    object.position.set(x, y, z);
    object.castShadow = object.receiveShadow = true;
    body.add(object);
    return object;
  };
  // Extrude the lip around a real opening. The leading bevel is rounded
  // separately from the moulded corners, including the inner reveal.
  function mould(name, mat, y, z, width, height, depth, corner, bevel, opening) {
    function outline(Path, w, h, r, cy) {
      const p = new Path(), x = w/2, b = cy-h/2, t = cy+h/2;
      p.moveTo(-x+r,b); p.lineTo(x-r,b); p.quadraticCurveTo(x,b,x,b+r);
      p.lineTo(x,t-r); p.quadraticCurveTo(x,t,x-r,t);
      p.lineTo(-x+r,t); p.quadraticCurveTo(-x,t,-x,t-r);
      p.lineTo(-x,b+r); p.quadraticCurveTo(-x,b,-x+r,b);
      return p;
    }
    const shape = outline(THREE.Shape,width-2*bevel,height-2*bevel,corner,0);
    if (opening) shape.holes.push(outline(THREE.Path,opening[0]+2*bevel,opening[1]+2*bevel,opening[2],-y));
    const g = new THREE.ExtrudeGeometry(shape, {
      depth:depth-2*bevel, bevelSize:bevel, bevelThickness:bevel,
      bevelSegments:3, curveSegments:5,
    });
    g.translate(0,0,-depth/2+bevel);
    return part(g,mat,0,y,z,name);
  }
  mould('mac-foot-support',trim,-.382,-.096,.814,.036,.321,.008,.005);
  mould('air-gap',graphite,-.362,-.102,.847,.014,.278,.006,.003);
  mould('rear-housing',trim,-.037,-.187,.875,.60,.182,.04,.016);
  mould('case-joint',graphite,-.034,-.10,.928,.64,.012,.032,.004);
  mould('front-housing',shell,-.029,-.035,.95,.662,.125,.035,.012,[.844,.544,.018]);
  mould('glass-reveal',graphite,0,-.006,.862,.562,.041,.024,.005,[.812,.512,.006]);

  // The vents, drive and speaker openings take a single draw call, including
  // the slots visible from the low angle on phones.
  const slots = [];
  for (let i=0;i<15;i++) slots.push([-.274+i*.013,-.315,.0276,.006,.043,.002]);
  for (let i=0;i<10;i++) {
    for (const side of [-1,1]) slots.push([side*.438,.121,-.121-i*.014,.002,.155,.007]);
    slots.push([0,.263,-.121-i*.014,.656,.002,.007]);
  }
  slots.push([.244,-.307,.028,.224,.012,.003],[.244,-.313,.028,.039,.017,.003],
    [.336,-.329,.028,.04,.01,.003],[.402,-.315,.028,.041,.036,.003]);
  const openings = keep(new THREE.InstancedMesh(keep(new THREE.BoxGeometry()),graphite,slots.length));
  const dummy = new THREE.Object3D();
  slots.forEach(([x,y,z,w,h,d],i) => {
    dummy.position.set(x,y,z); dummy.scale.set(w,h,d); dummy.updateMatrix();
    openings.setMatrixAt(i,dummy.matrix);
  });
  openings.name = 'ventilation-and-drive';
  body.add(openings);
  part(new THREE.BoxGeometry(.034,.006,.008),trim,.336,-.329,.031,'eject');
  part(new THREE.BoxGeometry(.033,.028,.013),trim,.402,-.315,.032,'power');
  // The recessed switch has its own small embossed standby mark.
  const mark = part(new THREE.TorusGeometry(.007,.00085,5,24,Math.PI*1.65),
    graphite,.402,-.316,.0386,'power-ring');
  mark.rotation.z = Math.PI*.675;
  part(new THREE.BoxGeometry(.0016,.009,.0015),graphite,.402,-.311,.039,'power-line');
  part(new THREE.BoxGeometry(.017,.006,.004),
    keep(new THREE.MeshBasicMaterial({ color:'#b8ff94' })),.142,-.329,.029,'phosphor');

  const badge = document.createElement('canvas');
  badge.width = 320; badge.height = 84;
  const ctx = badge.getContext('2d');
  ['#d95424','#e69b29','#448879'].forEach((color,i)=>{
    ctx.fillStyle=color; ctx.fillRect(5,8+i*24,68,20);
  });
  ctx.fillStyle='#353631'; ctx.font='bold 78px Georgia,serif'; ctx.fillText('Space',89,65);
  const ink = new THREE.CanvasTexture(badge);
  ink.colorSpace = THREE.SRGBColorSpace; textures.add(ink);
  const label = part(new THREE.PlaneGeometry(.121,.032),
    keep(new THREE.MeshStandardMaterial({map:ink,transparent:true,depthWrite:false})),
    -.361,-.311,.029,'space-badge');
  label.castShadow = false;
  return body;
}

// Staggered rows, sculpted key tops and a single warm pair of action keys.
// Key colour and size are instance attributes, never individual draw calls.
export function buildKeycaps({ THREE, parent, resources, material }) {
  const key = new THREE.BoxGeometry(.031,.014,.03,1,1,1);
  const p = key.attributes.position;
  for (let i=0;i<p.count;i++) if (p.getY(i)>0) {
    p.setX(i,p.getX(i)*.82); p.setZ(i,p.getZ(i)*.81);
  }
  key.computeVertexNormals();
  const rows = [
    [1,1,1,1,1,1,1,1,1,1,1,1,1,2],
    [1.5,1,1,1,1,1,1,1,1,1,1,1,1,1.5],
    [1.75,1,1,1,1,1,1,1,1,1,1,1,2.25],
    [1.5,1.5,1.5,6,1.5,1.5,1.5],
  ];
  const keys = new THREE.InstancedMesh(key,material,rows.flat().length);
  keys.name='sculpted-keycaps';
  resources.add(key); resources.add(keys);
  const dummy = new THREE.Object3D(), tint = new THREE.Color();
  let i = 0;
  rows.forEach((row,r)=>{
    let x = -.255;
    row.forEach((units,col)=>{
      dummy.scale.x = (units*.034-.003)/.031;
      dummy.scale.y = 1+(3-r)/7;
      dummy.position.set(x+units*.017,.007*dummy.scale.y,(r-1.5)*.039);
      dummy.updateMatrix();
      keys.setMatrixAt(i,dummy.matrix);
      const accent = (r===0 && col===0) || (r===2 && col===row.length-1);
      keys.setColorAt(i++,tint.set(accent?'#ef713c':units>1&&units<5?'#989889':'#fff8de'));
      x+=units*.034;
    });
  });
  keys.castShadow=keys.receiveShadow=true;
  parent.add(keys);
  return keys;
}
