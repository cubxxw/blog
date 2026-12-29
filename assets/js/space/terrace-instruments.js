import * as THREE from 'three';
import {joinery} from './terrace-joinery.js';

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

export function terraceInstruments(id,{parent,mesh,box,cyl,mat,geo,torus,textures,walnut,oak,grainMap,shadow,finishes}){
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
  const grain=finishes('zelkova','#a86a39');
  const timber=mat(sea?'#b79579':'#e3c6a0',{map:grain,bumpMap:grainMap,bumpScale:.0011,
    emissive:sea?'#25150f':'#311a10',roughness:.49});
  const block=joinery({box,mesh,geo});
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
    // Sliding cedar doors. Recessed handles, a dark bead at the meeting
    // stile and a warm washi backing stay legible in firelight.
    const lining=mat('#59432c',{map:grainMap,emissive:'#9b5623',emissiveIntensity:.34});
    block(cabinet,0,.36,0,.985,.37,.39,ebony);
    for(const dir of [-1,1]){
      const x=dir*.247;
      block(cabinet,x,.36,.196,.485,.36,.019,timber,.008);
      block(cabinet,x,.36,.209,.423,.30,.009,lining);
      for(let i=-7;i<=7;i++)block(cabinet,x+i*.028,.36,.218,.012,.308,.016,timber);
      block(cabinet,dir*.062,.36,.23,.045,.112,.012,iron);
      block(cabinet,dir*.062,.36,.237,.022,.082,.005,ebony);
      for(const y of [.315,.405])disc(cabinet,dir*.062,y,.238,.004,.006,metal);
    }
    for(const y of [.178,.546])block(cabinet,0,y,.201,1.01,.021,.062,walnut);
  }else{
    // The chamfered rails catch the sunset, even with the table lamp off.
    block(cabinet,0,.726,0,.93,.153,.364,ebony);
    for(const x of [-.235,.235]){
      block(cabinet,x,.726,.181,.454,.134,.037,timber,.009);
      block(cabinet,x,.726,.201,.389,.086,.007,walnut);
      disc(cabinet,x,.726,.209,.028,.013,metal);
      disc(cabinet,x,.726,.224,.013,.022,ebony);
      disc(cabinet,x,.726,.237,.021,.009,metal);
    }
    for(const x of [-.455,.455])for(const y of [.196,.627])cyl(x,y,.162,.038,.018,metal,cabinet);
    block(cabinet,0,.159,.207,1.008,.006,.008,metal);
    // A print and a half-sleeved record share the speaker's hit target.
    const rack=group(cabinet,0,.177,.01,'speaker');
    for(let i=0;i<9;i++){
      const x=-.382+i*.022,h=.33+.012*Math.cos(i*7);
      block(rack,x,h*.5,.003,.019,h,.295,[lacquer,ivory,walnut,ebony][i%4]);
      block(rack,x,.277,.153,.016,.036,.006,i%2?metal:ivory);
    }
    const sleeve=group(rack,.032,.187,.106);
    sleeve.rotation.x=-.21;
    disc(sleeve,.15,0,0,.181,.011,ebony);
    disc(sleeve,.15,0,.008,.061,.004,ivory);
    for(const r of [.071,.112,.152,.172])torus(.15,0,.007,r,.0013,iron,sleeve);
    block(sleeve,-.035,0,.016,.37,.374,.016,ivory);
    const jacket=mat('#ffffff',{map:harbourPrint(textures),emissive:'#251812',roughness:.77});
    mesh(geo(new THREE.PlaneGeometry(.341,.345)),jacket,-.035,0,.025,sleeve);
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

// A small two-ink harbour print on the record sleeve.
function harbourPrint(textures){
  const c=document.createElement('canvas');c.width=c.height=192;
  const g=c.getContext('2d');
  g.fillStyle='#f8d588';g.fillRect(0,0,192,192);
  g.fillStyle='#d54921';g.beginPath();g.arc(126,62,43,0,Math.PI*2);g.fill();
  g.fillStyle='#124048';
  g.fill(new Path2D('M0 87L36 74L51 84L59 31L73 31L83 90L128 105L145 128H0ZM48 27L66 13L84 27Z'));
  for(let y=100;y<206;y+=15){
    g.fillStyle=y%2?'#1b6f78':'#10394e';
    g.beginPath();g.moveTo(0,y);
    for(let x=0;x<=192;x+=3)g.lineTo(x,y+9*Math.sin(x*.052+y*.4));
    g.lineTo(192,192);g.lineTo(0,192);g.fill();
  }
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
  textures.add(map);return map;
}
