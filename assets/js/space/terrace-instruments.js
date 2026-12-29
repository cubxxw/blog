import * as THREE from 'three';

// Enamel ship's clock and a wood-cased mantel clock. The only painted layer
// is the printed dial. The hands, bezels and polished spindle have depth.
function dialMap(sea,textures){
  const c=document.createElement('canvas');c.width=c.height=512;
  const g=c.getContext('2d');
  g.translate(256,256);
  const wash=g.createRadialGradient(-36,-72,30,0,0,256);
  wash.addColorStop(0,sea?'#fff8d6':'#fff1c6');
  wash.addColorStop(.87,sea?'#eadbb5':'#edc882');wash.addColorStop(1,'#9a764d');
  g.fillStyle=wash;g.fillRect(-256,-256,512,512);
  g.fillStyle=sea?'#153844':'#321f19';
  g.textBaseline='middle';g.textAlign='center';g.font=sea?'bold 39px Georgia':'36px serif';
  for(let i=0;i<60;i++){
    const a=Math.PI*i/30;
    g.save();g.rotate(a);g.fillRect(i%5?-1.4:-4,-231,i%5?2.8:8,i%5?10:26);g.restore();
    if(i%5===0&&(sea||i%15===0))g.fillText(String(i/5||12),Math.sin(a)*173,-Math.cos(a)*173+3);
  }
  g.strokeStyle='#8b613e';g.lineWidth=2;g.beginPath();g.arc(0,0,237,0,Math.PI*2);g.stroke();
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
  textures.add(map);return map;
}

export function terraceInstruments(id,{parent,mesh,box,cyl,mat,geo,torus,textures,walnut,oak,grainMap,shadow}){
  const sea=id==='coast',moving=[];
  const group=(p,x,y,z,kind)=>{
    const node=new THREE.Group();node.position.set(x,y,z);p.add(node);
    if(kind)node.userData.inspect=kind;
    return node;
  };
  const cabinet=group(parent,...(sea?[-2.12,0,-1.08]:[1.32,0,-.78]));
  cabinet.rotation.y=sea?.48:-.46;
  const top=sea?.87:.66,metal=mat('#e1b169',{metalness:.57,roughness:.28,envMapIntensity:.64});
  const lacquer=mat(sea?'#126365':'#713b22',{roughness:.34,bumpMap:grainMap,bumpScale:.0009});
  const ebony=mat('#221a19',{roughness:.4}),ivory=mat('#f5dcaa',{roughness:.48});
  const iron=mat('#262c30',{roughness:.52,metalness:.32});
  const timber=sea?walnut:oak;
  const block=(p,x,y,z,w,h,d,m,r)=>{
    if(!r)return box(x,y,z,w,h,d,m,p);
    const geometry=geo(new THREE.BoxGeometry(w,h,d,10,8,6));
    const pos=geometry.attributes.position,n=geometry.attributes.normal;
    const edge=new THREE.Vector3(w/2-r,h/2-r,d/2-r),lo=edge.clone().negate();
    const a=new THREE.Vector3(),b=new THREE.Vector3();
    for(let i=0;i<pos.count;i++){
      a.fromBufferAttribute(pos,i);b.copy(a).clamp(lo,edge);a.sub(b).normalize();
      n.setXYZ(i,a.x,a.y,a.z);b.addScaledVector(a,r);pos.setXYZ(i,b.x,b.y,b.z);
    }
    return mesh(geometry,m,x,y,z,p);
  };
  const disc=(p,x,y,z,r,h,m)=>{
    const a=cyl(x,y,z,r,h,m,p);a.rotation.x=Math.PI/2;return a;
  };
  // The café has a narrow open-legged stand. The lodge has a low slatted
  // cedar cabinet, with the clock stacked over the amplifier.
  shadow(cabinet.position.x,.009,cabinet.position.z,1.86,1.17,.79,-cabinet.rotation.y);
  for(const x of [-.455,.455])for(const z of [-.162,.162]){
    block(cabinet,x,top/2,z,.049,top,.049,timber);
    cyl(x,.037,z,.034,.069,sea?metal:iron,cabinet);
  }
  block(cabinet,0,top-.031,0,1.1,.062,.485,timber,.017);
  block(cabinet,0,top-.071,0,1.034,.019,.43,sea?metal:ebony);
  block(cabinet,0,.16,0,1.01,.034,.416,timber);
  if(!sea){
    block(cabinet,0,.36,0,.985,.37,.39,ebony);
    for(let j=-14;j<=14;j++)block(cabinet,j*.033,.36,.205,.016,.37,.024,walnut);
  }else{
    block(cabinet,0,.74,0,.91,.113,.357,walnut);
    for(const x of [-.27,.27])disc(cabinet,x,.74,.19,.018,.027,metal);
    for(let i=0;i<3;i++)block(cabinet,-.19+i*.01,.193+i*.044,.018,.37,.043,.29,[lacquer,ivory,ebony][i]);
  }

  const clock=group(cabinet,sea?.318:0,top+(sea?.211:.523),-.008,'clock');
  const faceRadius=sea?.157:.129;
  block(clock,0,sea?-.19:-.151,0,.32,.042,.185,sea?metal:walnut,.011);
  if(!sea)block(clock,0,0,0,.33,.296,.173,walnut,.036);
  disc(clock,0,0,.005,faceRadius+.027,.15,sea?lacquer:ebony);
  torus(0,0,.084,faceRadius+.007,.014,metal,clock);
  torus(0,0,.091,faceRadius-.003,.004,ebony,clock);
  const map=dialMap(sea,textures);
  const face=mat('#fff5df',{map,emissive:'#ffdaa1',emissiveMap:map,emissiveIntensity:.65});
  mesh(geo(new THREE.CircleGeometry(faceRadius,60)),face,0,0,.088,clock);
  const hands=[.57,.82,.86].map((length,i)=>{
    const pivot=group(clock,0,0,.094+i*.003);
    block(pivot,0,faceRadius*(length/2-.066),0,[.014,.008,.003][i],faceRadius*length,.002,i===2?mat('#b64220'):ebony);
    moving.push(pivot);return pivot;
  });
  disc(clock,0,0,.103,.012,.006,metal);

  const radio=group(cabinet,sea?-.199:0,top+.184,0,'speaker');
  const width=sea?.613:.95;
  block(radio,0,-.168,0,width-.063,.032,.223,ebony);
  block(radio,0,0,0,width,.336,.273,sea?lacquer:oak,sea?.046:.014);
  block(radio,0,0,.134,width-.028,.303,.019,sea?ivory:ebony,.009);
  const cones=[],meters=[];
  const cone=geo(new THREE.LatheGeometry([[.001,-.033],[.041,-.036],[.091,-.008],[.104,0],[.117,-.01]].map(p=>new THREE.Vector2(...p)),48));
  const rubber=mat('#4e4d47',{emissive:'#251e18',emissiveIntensity:.47,side:THREE.DoubleSide,bumpMap:grainMap,bumpScale:.0011});
  for(const x of sea?[-.127]:[-.305,.305]){
    disc(radio,x,0,.149,.14,.012,iron);
    torus(x,0,.157,.137,.006,metal,radio);
    torus(x,0,.162,.116,.011,ebony,radio);
    const woofer=group(radio,x,0,.187);
    mesh(cone,rubber,0,0,0,woofer).rotation.x=Math.PI/2;
    disc(woofer,0,0,-.018,.045,.029,sea?metal:oak);
    torus(0,0,-.005,.041,.005,iron,woofer);
    moving.push(woofer);cones.push(woofer);
  }
  const center=sea?.147:0,band=sea?.213:.261;
  block(radio,center,.058,.152,band,.092,.019,iron);
  const led=mat(sea?'#91e2cb':'#ffb758',{emissive:sea?'#61ffcf':'#ff8124',emissiveIntensity:.55});
  for(let i=0;i<11;i++){
    const x=center+(i-5)*band*.078;
    block(radio,x,.08,.164,.002,.009,.002,ivory);
    const bar=block(radio,x,.033,.165,band*.044,.006,.003,led);
    bar.castShadow=false;meters.push(bar);moving.push(bar);
  }
  const knobs=[];
  for(const side of [-1,1]){
    const x=center+side*band*.289;
    const knob=group(radio,x,-.067,.164,side===1?'volume':'tuner');
    moving.push(knob);knobs.push(knob);
    disc(knob,0,0,0,.044,.037,iron);
    disc(knob,0,0,.021,.037,.018,metal);
    torus(0,0,.031,.028,.002,ivory,knob);
    block(knob,0,.023,.031,.004,.022,.003,ebony);
  }
  disc(radio,center,-.067,.158,.009,.013,led);
  if(sea){
    for(const x of [-.172,.172])block(radio,x,.193,0,.023,.061,.04,metal);
    block(radio,0,.225,0,.368,.031,.05,walnut,.012);
  }else{
    for(const x of [-.398,.398])for(let j=0;j<4;j++)block(radio,x+Math.sign(x)*j*.015,0,.191,.005,.288,.006,oak);
  }
  const at=(x,y,z)=>cabinet.localToWorld(new THREE.Vector3(x,y,z)).toArray();
  const targets={speaker:at(radio.position.x,radio.position.y,.16),clock:at(clock.position.x,clock.position.y,.095)};
  for(const knob of knobs)targets[knob.userData.inspect]=knob.localToWorld(new THREE.Vector3(0,0,.031)).toArray();
  return {moving,targets,
    view(aspect){
      const phone=aspect<1.05,dist=phone?Math.max(1.62,1.36/aspect):Math.max(1.6,2.8/aspect);
      const x=sea&&!phone?-.1:0,y=radio.position.y;
      return {position:at(x+.14,y+.275,dist),target:at(x+(phone?0:Math.min(.55,.162*dist*aspect)),y-(phone?.215*dist:.069),0),fov:phone?51:43};
    },
    update({seconds},hover,playing,bins,volume,track){
      knobs[0].rotation.z=(1-track)*1.83;
      knobs[1].rotation.z=(.5-volume)*4.72;
      const turn=-2*Math.PI*seconds;
      hands[0].rotation.z=turn/43200;hands[1].rotation.z=turn/3600;hands[2].rotation.z=turn/60;
      face.emissiveIntensity=hover==='clock'?1.15:.61;
      led.emissiveIntensity=playing?2.8:hover==='speaker'?1.62:.48;
      for(let i=0;i<meters.length;i++){
        const h=.005+(bins?.[Math.floor(i*i*.37)]||0)*.000157;
        const bar=meters[i];bar.scale.y=h;bar.position.y=.026+h/2;
      }
      for(const cone of cones)cone.position.z=.187+(bins?.[1]||0)*.000027;
    }
  };
}
