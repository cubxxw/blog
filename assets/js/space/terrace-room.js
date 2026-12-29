import * as THREE from 'three';

// Cubemap capture needs six room draws. Wait for the first real frame,
// the arrival overlay and the active tab, even in a motionless room.
export function afterTerraceEntry(firstFrame,signal,visible,capture){
  let painted=false,queued=0,done=false;
  function schedule(){
    if(!painted||done||queued||signal.aborted||!visible())return;
    queued=requestAnimationFrame(()=>{
      queued=0;
      if(signal.aborted||!visible())return;
      done=true;
      capture();
    });
  }
  firstFrame.then(value=>{painted=value;schedule();});
  signal.addEventListener('abort',()=>{if(queued)cancelAnimationFrame(queued);},{once:true});
  return schedule;
}

// Only the active furniture and facade belong to the raycast and render trees.
// Keep the two built layouts with their renderer, including the instanced
// buffers. Their shared material, geometry and texture owners live in the world.
export function terraceLayouts(interior,exterior,build){
  const layouts=new Map();
  let active;
  function select(id){
    if(id!=='coast'&&id!=='mountain')throw new RangeError('Unknown terrace');
    if(!layouts.has(id)){
      const setting=new THREE.Group(),outdoors=new THREE.Group();
      const {pool,objectCount}=build(id,setting,outdoors);
      layouts.set(id,{setting,outdoors,pool,objectCount});
    }
    const next=layouts.get(id);
    if(active!==next){
      active?.setting.removeFromParent();
      active?.outdoors.removeFromParent();
      interior.add(next.setting);
      exterior.add(next.outdoors);
      active=next;
    }
    return next;
  }
  function dispose(){
    for(const {setting,outdoors} of layouts.values()){
      for(const group of [setting,outdoors]){
        group.removeFromParent();
        group.traverse(object=>{if(object.isInstancedMesh)object.dispose();});
        group.clear();
      }
    }
    active=null;
    layouts.clear();
  }
  return {select,dispose};
}

// Opaque fittings in either group can stand between a visitor and a detail.
// A hidden coffee counter must not intercept rays in the winter room.
export function firstTerraceHit(raycaster,room,outdoors){
  return raycaster.intersectObjects([room,outdoors],true).find(({object})=>{
    if(object.material?.transparent)return false;
    for(let node=object;node;node=node.parent)if(!node.visible)return false;
    return true;
  });
}

const halves=[-1,1];
function paperSurface(kit,warm){
  const c=document.createElement('canvas');c.width=256;c.height=512;
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(128,240,12,128,235,310);
  g.addColorStop(0,warm?'#fff5cf':'#e5d8b3');
  g.addColorStop(.54,warm?'#f4c483':'#bea480');
  g.addColorStop(1,warm?'#85512c':'#71604d');
  ctx.fillStyle=g;ctx.fillRect(0,0,256,512);
  const grain=ctx.getImageData(0,0,256,512);
  for(let i=0;i<grain.data.length;i+=4){
    const f=1+.057*Math.sin(i*34.54)*Math.cos(i*.712+i*i*.7);
    for(let k=0;k<3;k++)grain.data[i+k]*=f;
  }
  ctx.putImageData(grain,0,0);
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
  kit.owner.add(map);
  return kit.mat('#dac7a7',{map,emissiveMap:map,emissive:warm?'#ffdda6':'#d1b898',emissiveIntensity:warm?1.32:.58});
}

function porto(kit){
  const {parent,mesh,geo,mat,brass,plaster,grainMap,finishes,block,rod,iron,drum,wood}=kit;
  const frame=mat('#3d655b',{roughness:.53,bumpMap:grainMap,bumpScale:.004});
  const enamel=mat('#264740',{roughness:.28,metalness:.29});
  const edge=mat('#d6c19c',{roughness:.81,bumpMap:grainMap,bumpScale:.004});
  const tile=mat('#fdf3dc',{map:finishes('azulejo','#9eacb2'),roughness:.29,bumpMap:grainMap,bumpScale:.0008});
  const eggshell=mat('#f3dec3',{roughness:.63});
  const z=-4.49;
  const arch=(cx,r,spring,depth)=>{
    // A solid spandrel with a real curved opening, deep reveal and a
    // stepped moulding. Clockwise inner edge so the clear span stays open.
    const shape=new THREE.Shape();shape.moveTo(-r,3.98);shape.lineTo(-r,spring);
    shape.absellipse(0,spring,r,r,Math.PI,0,true,0);
    shape.lineTo(r,3.98);shape.closePath();
    const g=geo(new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:26}));
    mesh(g,plaster,cx,0,z-depth/2,parent);
    for(const [radius,width,dz,surface] of [[r-.02,.067,.095,frame],[r+.057,.061,.203,eggshell],[r+.124,.025,.229,edge]]){
      const section=new THREE.Shape();
      section.absarc(0,spring,radius+width,0,Math.PI,false);
      section.absarc(0,spring,radius,Math.PI,0,true);section.closePath();
      mesh(geo(new THREE.ExtrudeGeometry(section,{depth:.066,bevelEnabled:true,bevelThickness:.006,bevelSize:.004,bevelSegments:2,curveSegments:30})),surface,cx,0,z+dz,parent);
    }
    for(const side of halves){
      block(cx+side*(r+.022),spring/2,z+.11,.086,spring,.145,frame);
      block(cx+side*(r+.072),spring/2,z+.24,.08,spring,.094,eggshell);
      block(cx+side*(r+.078),spring-.025,z+.235,.196,.14,.18,edge);
      block(cx+side*(r+.078),spring+.038,z+.235,.23,.024,.226,eggshell);
    }
  };
  // The central French doors have their own arched fanlight. Flanking
  // windows are narrower and land on the blue tiled dado.
  arch(0,1.52,2.06,.39);
  block(0,2.09,z+.068,3.08,.064,.114,frame);
  for(let i=1;i<6;i++){
    const a=i*Math.PI/6;
    rod([0,2.09,z+.07],[1.5*Math.cos(a),2.064+1.5*Math.sin(a),z+.07],.019,frame);
  }
  const fan=geo(new THREE.TorusGeometry(.285,.028,7,36,Math.PI));
  mesh(fan,frame,0,2.088,z+.07,parent);
  for(const s of halves){
    const cx=s*3.02;
    arch(cx,1.14,2.14,.39);
    block(s*1.70,1.99,z,.36,3.98,.39,plaster);
    block(s*5.48,1.99,z,2.64,3.98,.39,plaster);
    block(s*3.87,.357,z,5.6,.714,.33,plaster);
    block(s*3.87,.726,z+.075,5.65,.073,.542,edge);
    block(s*3.87,.765,z+.105,5.65,.025,.55,eggshell);
    block(s*1.088,.365,z+.13,.073,.73,.39,frame);
    block(s*3.87,.083,z+.187,5.57,.156,.098,frame);
    block(s*3.87,.644,z+.202,5.57,.038,.07,frame);
    for(let i=0;i<12;i++)block(s*(1.344+i*.46),.393,z+.178,.459,.46,.036,tile);
    // Folded shutters with louvers inside stiles. One leaf sits ajar.
    for(let n=0;n<2;n++){
      const x=s*(4.063+n*.58);
      block(x,1.65,z+.34,.55,1.76,.042,enamel);
      for(const side of halves)block(x+side*.267,1.65,z+.39,.054,1.76,.098,frame);
      for(let k=0;k<21;k++)block(x,.843+k*.08,z+.397,.483,.084,.04,frame).rotation.x=-.57;
      for(const y of [.81,1.61,2.48])block(x,y,z+.405,.559,.067,.078,frame);
      for(const y of [1.03,2.23])block(x+s*.22,y,z+.456,.125,.044,.015,brass);
    }
    block(cx,1.465,z+.107,.052,1.415,.098,frame);
    block(cx,2.16,z+.096,2.29,.067,.113,frame);
    // Slim brass rail with turned painted balusters beyond the windows.
    block(s*3.91,.92,-4.97,5.46,.055,.08,wood);
    for(let k=0;k<18;k++){
      const x=s*(1.23+k*.316);
      drum(x,.45,-4.97,.012,.9,iron);
      drum(x,.64,-4.97,.024,.129,iron);
    }
  }
  // A fluted milk-glass globe with bronze galleries at the near end of the bar.
  const globe=mat('#f6e5be',{emissive:'#ffd583',emissiveIntensity:1.73});
  for(const [x,y,d,r] of [[-2.32,2.16,-.63,.214],[-4.94,2.14,-2.47,.139]]){
    rod([x,y,d],[x,4.06,d],.007,iron);
    const profile=[[0,-1],[.4,-.94],[.77,-.73],[.965,-.385],[1,-.04],[.954,.287],[.84,.52],[.495,.86],[.475,.91],[0,.91]];
    const globeGeo=geo(new THREE.LatheGeometry(profile.map(([u,v])=>new THREE.Vector2(u*r,v*r)),84));
    const p=globeGeo.attributes.position;
    for(let i=0;i<p.count;i++){
      const f=1+.022*Math.sin(28*Math.atan2(p.getX(i),p.getZ(i)));
      p.setXYZ(i,p.getX(i)*f,p.getY(i),p.getZ(i)*f);
    }
    globeGeo.computeVertexNormals();
    const lamp=mesh(globeGeo,globe,x,y,d,parent);lamp.castShadow=false;
    drum(x,y+r*.9,d,r*.55,.049,brass);
    drum(x,y+r*1.1,d,r*.29,.081,enamel);
    drum(x,y+r*1.41,d,.024,.074,brass);
  }
  // Shelves of coffee tins on the solid wall behind the counter.
  const labels=[mat('#984d36'),mat('#365956'),mat('#41403b')];
  for(const y of [1.39,1.99,2.59]){
    block(-5.26,y,-4.074,1.648,.045,.31,wood);
    block(-5.26,y+.037,-3.918,1.64,.021,.013,brass);
    for(let i=0;i<6;i++){
      const x=-5.86+i*.212,h=.22+.03*(i%3);
      drum(x,y+.024+h/2,-4.04,.081,h,labels[i%3]);
      drum(x,y+.03+h,-4.04,.084,.023,brass);
      block(x,y+.16,-3.959,.091,.064,.003,edge);
    }
  }
}

function nagawa(kit){
  const {block,rod,mat,mesh,geo,drum,parent,wood,grainMap,brass,iron,sphere,finishes}=kit;
  const soot=mat('#493626',{map:finishes('zelkova','#aa7545'),roughness:.63});
  const shoji=paperSurface(kit,false);
  const plaster=mat('#806950',{bumpMap:grainMap,bumpScale:.004});
  const ledge=mat('#918174',{map:finishes('zelkova','#aa7545'),roughness:.42});
  // Low lintel, exposed beams and the two channels of the sliding screens.
  block(0,3.47,-4.49,13.61,1.39,.31,plaster);
  block(0,2.87,-4.21,13.6,.276,.38,wood);
  block(0,2.733,-4.16,13.58,.033,.41,ledge);
  for(const z of [-3.79,-1.79,.46,3.02]){
    block(0,3.32,z,13.57,.28,.24,soot);
    for(const x of [-4.58,-2.78,0,2.78,4.58])block(x,3.568,z,.14,.26,2.63,wood);
  }
  for(const s of halves){
    const x=s*3.87;
    block(x,.21,-4.52,5.6,.42,.32,wood);
    block(x,.439,-4.4,5.65,.073,.59,ledge);
    block(x,.481,-4.4,5.65,.014,.53,iron);
    block(s*4.923,1.62,-4.51,3.76,2.73,.38,plaster);
    block(s*2.898,1.88,-4.23,.224,3.76,.24,wood);
    for(let k=0;k<14;k++)block(s*(3.108+.26*k),1.65,-4.25,.252,3.3,.124,k%3?soot:wood);
    for(const y of [.29,2.72])block(s*4.92,y,-4.143,3.99,.14,.16,wood);
    const center=s*(s<0?2.47:2.27),width=s<0?1.02:1.405;
    block(center,1.594,-4.25,width,2.24,.06,shoji);
    for(let i=0;i<=5;i++)block(center+(i/5-.5)*width,1.59,-4.184,i===0||i===5?.054:.016,2.265,.063,wood);
    for(let i=0;i<=11;i++)block(center,.488+.2*i,-4.174,width+.05,i===0||i===11?.05:.014,.065,wood);
    // Narrow slatted transom, no divisions over the mountain itself.
    for(let i=0;i<25;i++)block(s*(i+.5)*.111,3.08,-4.23,.023,.284,.117,wood);
    block(s*1.401,3.22,-4.223,2.847,.052,.137,wood);
    block(s*1.39,3.075,-4.31,2.81,.3,.029,shoji);
    for(const y of [.44,2.71])block(s*1.89,y,-4.101,1.624,.021,.025,brass);
  }
  // The low shelf hugs the left jamb. A mix of sizes, bands, sideways folios.
  block(-2.24,.218,-4.095,2.15,.422,.41,wood);
  block(-2.24,.222,-3.883,2.035,.342,.015,iron);
  const spines=['#674431','#424747','#694434','#958163','#5b3734','#384341','#51412f'].map(color=>mat(color));
  const endpaper=mat('#baa781');
  for(let i=0;i<19;i++){
    const h=.197+.105*Math.abs(Math.cos(i*1.25)),x=-3.172+.062*i;
    block(x,.055+h/2,-3.854,.059,h,.093,spines[i%7]);
    for(const v of [.081,.024+h])block(x,v,-3.803,.044,.008,.008,endpaper);
  }
  for(let i=0;i<4;i++){
    const y=.09+i*.049;
    block(-1.585,y,-3.855,.521,.049,.115,spines[i]);
    block(-1.585,y,-3.796,.48,.034,.007,endpaper);
  }
  // Offset paper pendant, spiral cane ribs, wood end caps.
  const x=-1.85,z=-2.58,y=1.991;
  rod([x,y,z],[x,3.39,z],.007,iron);
  const shade=paperSurface(kit,true);
  const globe=sphere(x,y,z,1,shade,parent);globe.scale.set(.306,.386,.306);globe.castShadow=false;
  const ring=geo(new THREE.TorusGeometry(1,.009,4,48));
  for(let i=-10;i<=10;i++){
    const band=mesh(ring,i%10===0?wood:mat('#b67e4c',{emissive:'#c97024',emissiveIntensity:.27}),x,y+i*.035,z,parent);
    band.rotation.x=Math.PI/2;band.scale.setScalar(.308*Math.sqrt(1-(i*.035/.386)**2));band.castShadow=false;
  }
  for(const t of halves)drum(x,y+t*.365,z,.124,.052,soot);
  // A hand-hung fabric strip with a simple moon and mountain ink wash.
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=634;
  const c=canvas.getContext('2d');
  c.fillStyle='#b8a278';c.fillRect(0,0,256,634);
  c.fillStyle='#dacba8';c.fillRect(16,68,224,489);
  c.fillStyle='#bd6740';c.beginPath();c.arc(159,201,45,0,Math.PI*2);c.fill();
  for(let i=0;i<5;i++){
    c.fillStyle=['#c2b293','#aa9d82','#888573','#5e6961','#3f5150'][i];
    c.beginPath();c.moveTo(16,557);
    for(let j=16;j<=240;j++)c.lineTo(j,385+i*34-Math.abs(Math.cos(j/71+i*4))*114+3*Math.sin(j/9)+2*Math.cos(j));
    c.lineTo(240,557);c.fill();
  }
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;kit.owner.add(map);
  block(4.607,1.89,-4.051,.613,1.515,.021,mat('#e4d6c5',{map,emissive:'#cf9954',emissiveMap:map,emissiveIntensity:.16}));
  for(const v of [1.126,2.66])rod([4.268,v,-4.041],[4.948,v,-4.041],.02,wood);
}

export function buildTerraceRoom(id,kit){
  const {parent,box,cyl,segment,sphere,geo,mesh,mat,finishes,grainMap,walnut,brass}=kit;
  const sea=id==='coast';
  const block=(x,y,z,w,h,d,m)=>box(x,y,z,w,h,d,m,parent);
  const rod=(a,b,r,m)=>segment(a,b,r,m,parent);
  const drum=(x,y,z,r,h,m)=>cyl(x,y,z,r,h,m,parent);
  const wall=sea?kit.plaster:mat('#8d7455',{bumpMap:grainMap,bumpScale:.003});
  const frame=sea?mat('#3f655d'):walnut;
  const paper=mat('#b7a88f',{emissive:'#c5874c',emissiveIntensity:.21});
  const ledge=sea?mat('#dcc6ac'):walnut;
  const iron=mat('#332b24',{roughness:.58,metalness:.45});
  const wood=mat('#937962',{map:finishes('zelkova','#996348'),roughness:.52});
  const front={...kit,wood,block,rod,drum,iron};
  if(sea)porto(front);else nagawa(front);
  for(const sign of halves){
    block(sign*6.7,2.05,.4,.18,4.1,10.2,wall);
    block(sign*6.58,.12,.4,.085,.22,10.2,frame);
  }
  block(0,3.97,.28,5.58,.09,10.38,wall);
  block(0,-.055,-4.91,13.4,.109,.34,ledge);
  block(0,3.8,-5.02,14,.13,1.08,frame);
  for(let i=-8;i<=8;i++)block(i*.81,3.67,-5.02,.093,.16,1.08,frame);

  // The floor rolls out to a small sheltered porch behind the reader.
  // Timber screens enclose the rear instead of repeating the same skyline.
  block(0,-.105,7.48,13.5,.21,4.18,walnut);
  block(0,1.98,9.48,13.52,4.12,.2,wall);
  block(0,4.02,7.47,13.56,.17,4.17,wall);
  for(const sign of [-1,1]){
    block(sign*6.7,1.98,7.46,.18,4.12,4.26,wall);
    for(let i=0;i<9;i++)block(sign*(.82+i*.72),1.99,9.3,.063,4.04,.19,frame);
    for(const y of [.36,2.83,3.79])block(sign*3.72,y,9.27,5.82,.123,.24,frame);
    block(sign*.394,1.4,9.315,.76,2.81,.121,frame);
    block(sign*.394,1.95,9.23,.616,1.331,.056,paper);
    sphere(sign*.139,1.126,9.21,.052,brass,parent);
  }
  const sand=mat(sea?'#ccb285':'#e1eaff',{roughness:1,emissive:sea?'#463421':'#9cb2da',emissiveIntensity:sea?.16:.46});
  const bank=geo(sea?new THREE.IcosahedronGeometry(1,1):new THREE.SphereGeometry(1,16,10));
  for(const side of [-1,1]){
    for(let i=0;i<13;i++){
      const z=-6-i*.55,x=side*(6.67+.18*Math.sin(i*19));
      const ridge=mesh(bank,sand,x,-.08,z,parent);
      ridge.scale.set(.53+.17*Math.sin(i*4),.27+.16*Math.cos(i*3),.89);
      ridge.rotation.y=i*.57;
    }
  }
  if(!sea){
    // Real accumulation on the two ledges, clear of the doorway.
    for(const x of [-1.68,1.68])mesh(bank,sand,x,.492,-4.741,parent).scale.set(.59,.075,.125);
  }
}
