import * as THREE from 'three';
import {joinery} from './terrace-joinery.js';

// Printed cloth, laid flat before it is bound. The harbour and the winter
// ridge use the same circular seal as the notebook in the night study.
function clothMap(sea,textures){
  const c=document.createElement('canvas');
  c.width=384;c.height=544;
  const g=c.getContext('2d');
  const ink=sea?'#164440':'#ffdb89',foil=sea?'#fff2bd':'#fce8b0';
  g.fillStyle=sea?'#e9a646':'#354e75';g.fillRect(0,0,384,544);
  g.fillStyle='#220d0821';
  for(let i=0;i<384;i+=4)g.fillRect(i,0,1,544);
  g.fillStyle='#fff8d51a';
  for(let i=0;i<544;i+=3)g.fillRect(0,i,384,1);
  const fold=g.createLinearGradient(0,0,51,0);
  for(const [x,col] of [[0,'#0006'],[.35,'#fff2'],[.55,'#0005'],[.7,'#fff2'],[1,'#fff0']])fold.addColorStop(x,col);
  g.fillStyle=fold;g.fillRect(0,0,51,544);
  g.lineWidth=2;g.strokeStyle=foil;g.setLineDash([7,5]);g.strokeRect(38,15,330,514);g.setLineDash([]);
  g.translate(184,225);
  g.strokeStyle=ink;g.lineCap='round';g.lineJoin='round';
  for(const r of [99,89]){
    g.lineWidth=r===99?5:2;g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.stroke();
  }
  g.lineWidth=7;
  const outline=sea
    ?'M-65 15H66L47 35H-45ZM-8 1V-68L-53 1ZM6-56Q36-40 48 1H6M-39 49Q-20 41 -1 49T38 49'
    :'M-72 23L-24-50L9-5L28-24L68 23ZM-42-22L-25-18L-19-26L-6-20M-9 15L9-5M-43 39H7M18 39H42M-23 53H23';
  g.stroke(new Path2D(outline));
  g.fillStyle=sea?foil:'#f88c55';g.beginPath();g.arc(sea?46:34,-48,16,0,Math.PI*2);g.fill();
  g.fillStyle=ink;g.font='600 21px Georgia';g.textAlign='center';g.fillText(sea?'P O R T O':'N A G A W A',0,154);
  g.lineWidth=2;g.beginPath();g.moveTo(-36,177);g.lineTo(36,177);g.stroke();
  const map=new THREE.CanvasTexture(c);map.anisotropy=4;map.colorSpace=THREE.SRGBColorSpace;
  textures.add(map);return map;
}

export function terraceDiary(id,kit){
  const {parent,mat,geo,mesh,segment,grainMap,textures,shadow}=kit;
  const sea=id==='coast',block=joinery(kit);
  const book=new THREE.Group(),hinge=new THREE.Group();
  book.position.set(-.37,.785,1.5);book.rotation.y=sea?-.16:.18;
  book.userData.inspect='notebook';parent.add(book);
  const cloth=mat(sea?'#ad6921':'#243856',{roughness:.86,bumpMap:grainMap,bumpScale:.0006});
  const gold=mat('#eabc71',{metalness:.48,roughness:.28});
  const ink=mat(sea?'#15433c':'#552527',{roughness:.36});
  const thread=mat('#f4d392',{roughness:.9});
  const pages=mat('#ffe9b2',{roughness:.91,emissive:'#301e09'});
  const saffron=mat('#ffc43d',{emissive:'#7a3902',roughness:.69});
  const d=.292;
  block(book,0,.0025,0,.206,.005,d,cloth,.002);
  block(book,-.101,.016,0,.01,.032,d,cloth,.004);
  block(book,0,.015,0,.198,.02,d-.008,thread);
  for(let i=0;i<4;i++)block(book,.0002,.0073+i*.005,0,.199,.0043,d-.007,pages);
  // Two tabs in the cut edge, a ribbon lying down on the desk.
  for(const z of [-.081,-.034])block(book,.104,z<-.04?.013:.019,z,.034,.0018,.027,saffron);
  block(book,.04,.008,.159,.014,.0015,.05,ink).rotation.x=.26;
  block(book,.04,.002,.183,.015,.002,.005,gold);
  hinge.position.set(-.102,.025,0);book.add(hinge);
  block(hinge,.102,.0025,0,.206,.005,d,cloth,.002);
  const map=clothMap(sea,textures);
  const print=mat('#ffffff',{map,emissive:'#ffdfb0',emissiveMap:map,emissiveIntensity:.29,roughness:.72});
  mesh(geo(new THREE.PlaneGeometry(.203,.289)),print,.102,.0052,0,hinge).rotation.x=-Math.PI/2;
  if(sea){
    block(hinge,.181,.006,0,.011,.002,d,ink);
    block(hinge,.181,.007,.09,.014,.002,.018,gold);
  }else{
    for(let i=0;i<5;i++)block(hinge,.006,.006,(i-2)*.061,.022,.002,.004,thread);
    block(hinge,.016,.006,0,.003,.002,.25,thread);
  }
  // The capped fountain pen rests alongside the fore edge, clear of the cup.
  const pen=new THREE.Group();book.add(pen);pen.position.set(.163,.008,.024);pen.rotation.y=sea?.085:-.105;
  pen.userData.inspect='pen';
  for(const [z,end,r,m] of [[-.084,.075,.0065,ink],[-.081,-.018,.008,ink],[-.024,-.018,.0083,gold],[.069,.076,.0066,gold]])
    segment([0,0,z],[0,0,end],r,m,pen);
  block(pen,0,.008,-.058,.004,.003,.043,gold);
  const shade=(x,z,w,d,strength)=>{
    const p=new THREE.Vector3(x,0,z).applyEuler(book.rotation).add(book.position);
    shadow(p.x,p.y,p.z,w,d,strength,book.rotation.y);
  };
  shade(.163,.024,.049,.269,.85);
  shade(0,.01,.415,.536,.68);
  for(const x of [-.068,.068])for(const z of [-.097,.097])shade(x,z,.196,.238,.65);
  // Give the narrow barrel a forgiving pickup area without covering the tabs.
  const pick=mat('#ffffff',{visible:false});
  const hit=block(pen,0,.004,0,.056,.026,.191,pick);
  hit.castShadow=hit.receiveShadow=false;
  return {hinge,pen:pen.localToWorld(new THREE.Vector3()).toArray(),target:[book.position.x,book.position.y+.03,book.position.z],
    update(hover,dt){
      const lift=hover?.135:0;
      hinge.rotation.z=dt?THREE.MathUtils.damp(hinge.rotation.z,lift,16,dt):0;
      print.emissiveIntensity=hover?.54:.29;
    }
  };
}
