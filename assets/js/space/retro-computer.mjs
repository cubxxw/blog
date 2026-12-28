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
    if (opening) shape.holes.push(outline(THREE.Path,opening[0]+2*bevel,opening[1]+2*bevel,opening[2],opening[3]??-y));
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

  // The vents, drive recess and speaker openings share a draw call, including
  // the slots visible from the low angle on phones.
  const slots = [];
  for (let i=0;i<15;i++) slots.push([-.274+i*.013,-.315,.0276,.006,.043,.002]);
  for (let i=0;i<10;i++) {
    for (const side of [-1,1]) slots.push([side*.438,.121,-.121-i*.014,.002,.155,.007]);
    slots.push([0,.263,-.121-i*.014,.656,.002,.007]);
  }
  // The shadow behind the slot is deeper than the surrounding hairline seam.
  slots.push([.236,-.307,.0305,.225,.012,.0003],[.342,-.329,.0334,.035,.011,.001],
    [.133,-.329,.0334,.020,.008,.001]);
  const openings = keep(new THREE.InstancedMesh(keep(new THREE.BoxGeometry()),graphite,slots.length));
  const dummy = new THREE.Object3D();
  slots.forEach(([x,y,z,w,h,d],i) => {
    dummy.position.set(x,y,z); dummy.scale.set(w,h,d); dummy.updateMatrix();
    openings.setMatrixAt(i,dummy.matrix);
  });
  openings.name = 'ventilation-and-drive';
  body.add(openings);
  // The drive face has a real through-cut. Its inner bevel catches the same
  // light as the screen surround, even viewed from across the table.
  const drive=(name,mat,x,y,z,w,h,d,r,b,hole)=>{
    const mesh=mould(name,mat,y,z,w,h,d,r,b,hole);
    mesh.position.x=x;
    mesh.castShadow=false;
    return mesh;
  };
  drive('drive-lip',trim,.236,-.315,.0288,.259,.054,.003,.006,.001);
  drive('drive-face',shell,.236,-.315,.0311,.255,.050,.0044,.005,.0015,
    [.221,.008,.001,.008]);
  drive('eject',shell,.342,-.329,.035,.032,.009,.005,.0015,.001);
  // Two fine grip ridges and a recessed, round-cornered power switch.
  for(const dx of [-.003,.003]) {
    part(new THREE.BoxGeometry(.001,.004,.0007),trim,.342+dx,-.329,.0376,'eject-ridge').castShadow=false;
  }
  drive('power-seat',graphite,.404,-.315,.029,.043,.043,.004,.009,.0015);
  drive('power',shell,.403,-.314,.034,.036,.036,.009,.007,.002);
  // The recessed switch has its own small embossed standby mark.
  const mark = part(new THREE.TorusGeometry(.007,.00085,5,24,Math.PI*1.65),
    graphite,.403,-.315,.0386,'power-ring');
  mark.rotation.z = Math.PI*.675;
  part(new THREE.BoxGeometry(.0016,.009,.0015),graphite,.403,-.310,.039,'power-line');
  const lamp=keep(new THREE.MeshBasicMaterial({color:'#a9e9ad',toneMapped:false}));
  drive('phosphor',lamp,.133,-.329,.034,.016,.005,.002,.001,.00045);
  // A single soft pulse on launch, sampled by the existing room clock.
  const idle=new THREE.Color('#a9e9ad'), lit=new THREE.Color('#faffca');
  let launchTime=null;
  body.userData.driveLight={
    start(stamp){launchTime=stamp;},
    sample(stamp,active) {
      if(launchTime===null)return;
      const t=active ? Math.max(0,(stamp-launchTime)/480) : 1;
      lamp.color.lerpColors(idle,lit,t>=1?0:Math.sin(t*Math.PI)**2);
      if(t>=1)launchTime=null;
    },
  };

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
