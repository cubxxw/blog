import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

const top=.785;
const vector=xyz=>new THREE.Vector3(...xyz);
const lathe=(profile,n=40)=>new THREE.LatheGeometry(profile.map(pair=>new THREE.Vector2(...pair)),n);
const curve=points=>new THREE.CatmullRomCurve3(points.map(vector));
const tube=(path,r,n=12)=>new THREE.TubeGeometry(path,n,r,7,false);
const ball=(x,y,z,rx,ry=rx,rz=rx,n=12)=>new THREE.SphereGeometry(1,n,Math.max(6,n/2)).scale(rx,ry,rz).translate(x,y,z);
const ring=(r,w,y)=>new THREE.TorusGeometry(r,w,6,48).rotateX(Math.PI/2).translate(0,y,0);

// Bake variation into vertex colour. Flatware, stems, fruit and glazes can
// each share a draw without loading another set of maps on a room change.
function tint(geometry,colour,finish){
  const positions=geometry.attributes.position,base=new THREE.Color(colour),values=[];
  for(let i=0;i<positions.count;i++){
    const c=finish?finish(base.clone(),positions.getX(i),positions.getY(i),positions.getZ(i)):base;
    values.push(c.r,c.g,c.b);
  }
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(values,3));
  return geometry;
}

function leaf(from,delta,width,colour){
  const root=vector(from),axis=vector(delta);
  const side=new THREE.Vector3().crossVectors(axis,new THREE.Vector3(.18,1,.46)).normalize().multiplyScalar(width);
  const vertices=[],indices=[],uv=[];
  for(let i=0;i<=8;i++){
    const t=i/8,arch=Math.sin(t*Math.PI);
    for(let j=-1;j<=1;j++){
      const p=root.clone().addScaledVector(axis,t).addScaledVector(side,j*arch*(1.16-.36*t));
      p.y+=width*arch*(1.37-.44*Math.abs(j));
      vertices.push(p.x,p.y,p.z);uv.push(t,(j+1)*.5);
      if(i<8&&j<1){const k=i*3+j+1;indices.push(k,k+3,k+1,k+1,k+3,k+4);}
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();
  return tint(g,colour,(c,x,y,z)=>c.multiplyScalar(.76+.45*Math.sin(29*x+15*y-24*z)**2));
}

// A trailing plant on the sun-facing sill. Three stems droop over the
// tile edge, with the smaller leaves growing at their tips.
function windowVine(place,shadow){
  const x=2.21,y=.778,z=-4.25;
  const pot=lathe([[0,0],[.094,0],[.098,.009],[.128,.18],[.14,.184],[.14,.213],[.124,.214],[.122,.18],[0,.17]]);
  place('Terracotta on the sill',[tint(pot,'#ad5638',(c,a,b,d)=>c.multiplyScalar(.86+.14*Math.cos(155*b)**2)),
    tint(ring(.129,.005,.167),'#dfaf83'),tint(ball(0,.188,0,.119,.014,.119),'#41301d')],x,y,z);
  shadow(x,y,z,.354,.307,.72);
  const foliage=[],stems=[];
  for(let i=0;i<8;i++){
    const theta=i*2.4,dx=Math.cos(theta)*.215;
    const stem=curve([[0,.185,0],[dx*.48,.35+.067*Math.sin(i*7),.04],
      [dx,.213,.205],[dx*1.32,.029,.224],[dx*1.62,-.073-.44*Math.sin(i*8.1)**2,.24]]);
    stems.push(tint(tube(stem,.003,16),'#658047'));
    for(let n=0;n<10;n++){
      const t=.11+.095*n,p=stem.getPointAt(t),sign=n%2?-1:1,s=.98-.43*t;
      const colour=['#668543','#455e31','#93a54a','#405638'][(n+3*i)%4];
      foliage.push(leaf(p.toArray(),[sign*.095*s,.056-.157*t,.074*s*(1+Math.cos(theta+n))],.045*s,colour));
    }
  }
  place('Trailing stems',stems,x,y,z);
  place('Leaves on the sill',foliage,x,y,z,{side:THREE.DoubleSide,roughness:.62});
}

function olive(place,shadow){
  const x=-.5,z=1.12;
  const glass=lathe([[0,.007],[.029,.005],[.034,0],[.039,0],[.042,.009],[.042,.137],[.04,.149],
    [.032,.16],[.018,.172],[.014,.182],[.014,.242],[.017,.244],[.017,.252],[.012,.252],
    [.011,.246],[.011,.181],[.015,.17],[.035,.146],[.038,.138],[.038,.01],[0,.01]]);
  place('Olive glass',[tint(glass,'#739045'),tint(ring(.015,.002,.251),'#c2c98c'),
    tint(ring(.039,.002,.007),'#304721')],x,top,z,{transparent:true,opacity:.53,depthWrite:false,roughness:.11,metalness:.18,side:THREE.DoubleSide});
  place('Waterline',[tint(lathe([[0,.011],[.037,.011],[.037,.097],[.036,.095],[0,.095]]),'#42632b'),
    tint(ring(.036,.0009,.096),'#b4c493')],x,top,z,{transparent:true,opacity:.43,depthWrite:false,roughness:.15});
  shadow(x,top,z,.158,.143,.68);

  const stem=curve([[.011,.014,.003],[0,.183,0],[-.003,.25,0],[-.021,.336,-.014],[-.005,.47,.005],[-.048,.591,-.017]]);
  const stems=[tint(tube(stem,.0025,19),'#70552b')],leaves=[];
  const shoots=[
    [stem,6,.52],
    [curve([stem.getPointAt(.55).toArray(),[-.071,.383,-.013],[-.148,.422,.012],[-.19,.493,.008]]),5,.18],
    [curve([stem.getPointAt(.62).toArray(),[.032,.397,.033],[.092,.477,.046],[.099,.518,.03]]),5,.16],
    [curve([stem.getPointAt(.73).toArray(),[-.042,.485,-.048],[-.132,.554,-.078]]),4,.28]
  ];
  for(const [i,[branch,count,start]] of shoots.entries()){
    if(i)stems.push(tint(tube(branch,.0016),'#836237'));
    for(let j=0;j<count;j++){
      const p=branch.getPointAt(start+(1-start)*j/count);
      for(const sign of [-1,1]){
        const angle=i*.96+j*1.32+sign*1.46;
        const length=.047+.023*Math.cos(angle*7)**2;
        const delta=[length*Math.cos(angle),.015+.026*Math.sin(j+i+sign),length*Math.sin(angle)];
        leaves.push(leaf(p.toArray(),delta,.009+.003*Math.sin(angle),sign>0?'#829252':'#53682f'));
      }
    }
  }
  place('Olive cuttings',stems,x,top,z);
  place('Olive leaves',leaves,x,top,z,{side:THREE.DoubleSide});
}

function nata(place,shadow){
  const x=.05,z=1.6;
  const dish=lathe([[0,.004],[.047,.004],[.05,0],[.053,0],[.056,.004],[.074,.007],[.097,.015],
    [.097,.018],[.093,.018],[.074,.012],[.062,.009],[0,.009]],56);
  place('Blue rimmed porcelain',[tint(dish,'#fff4e2'),tint(ring(.092,.0015,.0179),'#15478b'),
    tint(ring(.085,.0008,.0155),'#255b92'),tint(ring(.068,.0008,.0107),'#184c7e')],x,top,z,{roughness:.23});
  shadow(x,top,z,.29,.284,.77);
  shadow(x,top+.009,z,.146,.146,.66);

  // Lamination, an uneven crimp and the raised lip of a hand-formed shell.
  const pastry=lathe([[0,0],[.037,0],[.042,.003],[.046,.009],[.045,.01],[.05,.014],[.049,.015],
    [.053,.021],[.052,.022],[.055,.026],[.057,.032],[.055,.036],[.052,.037],[.046,.031],[.044,.027],[0,.026]],96);
  const p=pastry.attributes.position;
  for(let i=0;i<p.count;i++){
    const a=Math.atan2(p.getX(i),p.getZ(i)),rise=p.getY(i)/.037;
    const fold=rise*(.023*Math.sin(24*a)+.015*Math.cos(9*a)+.01*Math.sin(15*a));
    p.setXYZ(i,p.getX(i)*(1+fold),p.getY(i)+rise*.0018*Math.cos(11*a),p.getZ(i)*(1+fold));
  }
  pastry.computeVertexNormals();
  const edge=new THREE.Color('#7e3011');
  const crust=tint(pastry,'#e98b2e',(c,a,b,d)=>{
    const angle=Math.atan2(a,d);
    return c.lerp(edge,.16+.47*Math.sin(angle*12+b*97)**2)
      .multiplyScalar(.83+.55*Math.cos(513*b)**2);
  });
  const cream=lathe(Array.from({length:20},(_,i)=>{
    const r=.05*(1-i/19);
    return [r,.033+.002*Math.cos(76*r)];
  }),64);
  const caramel=new THREE.Color('#672207'),gold=new THREE.Color('#f39b0c');
  const custard=tint(cream,'#ffcd41',(c,a,b,d)=>{
    const bubbles=Math.sin(311*a+Math.sin(178*d))+Math.cos(247*d-124*a)+.59*Math.cos(490*d+112*a);
    const brown=THREE.MathUtils.smoothstep(bubbles+.6*Math.hypot(a,d)/.05,.96,1.98);
    return c.lerp(gold,.45+.31*Math.cos(140*a+218*d)).lerp(caramel,brown);
  });
  place('Pastel de nata',[crust,custard],x,top+.009,z,{roughness:.48});
  const spoon=lathe([[0,0],[.007,.001],[.013,.004],[.014,.006],[.013,.0065],[.007,.002],[0,.001]],24).scale(1,1,1.49);
  const handle=tube(curve([[0,.005,.017],[.002,.007,.036],[-.012,.004,.088],[-.018,.003,.115]]),.0035).scale(1,.72,1);
  place('Brass demitasse spoon',[tint(spoon,'#ecd497'),tint(handle,'#c59141'),
    tint(ball(-.018,.0025,.116,.006,.0025,.011),'#d7ac58')],-.099,top,1.582,{roughness:.24,metalness:.73});
  shadow(-.107,top,1.631,.057,.18,.46,.14);
}

function winterBerries(place,shadow){
  const x=-.8,z=1.12;
  const vase=lathe([[0,.003],[.022,.003],[.022,0],[.026,0],[.026,.004],[.04,.017],[.048,.041],[.047,.056],
    [.041,.072],[.022,.086],[.015,.101],[.015,.122],[.017,.124],[.017,.128],[.011,.128],[.011,.103],[0,.092]]);
  place('Ash glaze',[tint(vase,'#938975',(c,a,b,d)=>c.multiplyScalar(.76+.39*Math.sin(31*a+42*d+12*b)**2)),
    tint(ring(.016,.0015,.127),'#514031')],x,top,z,{roughness:.41});
  shadow(x,top,z,.159,.139,.72);
  const stem=curve([[0,.095,0],[.002,.147,.002],[-.032,.216,-.022],[-.03,.279,-.045],[-.082,.408,-.01],[-.072,.503,-.022]]);
  const pieces=[tint(tube(stem,.003,19),'#503424')],berries=[];
  for(const [t,dx,dy,dz,count] of [[.25,-.148,.065,.033,2],[.36,.096,.109,.024,3],[.58,-.112,.078,-.03,1],[.72,.102,.06,.05,2],[.84,-.038,.067,-.025,2],[.95,.044,.023,-.012,1]]){
    const p=stem.getPointAt(t);
    const sprig=curve([p.toArray(),[p.x+dx*.34,p.y+dy*.55,p.z+dz*.7],[p.x+dx,p.y+dy,p.z+dz]]);
    pieces.push(tint(tube(sprig,.0015,7),'#67412c'));
    for(let i=0;i<count;i++){
      const base=sprig.getPointAt(1-i*.21),tip=base.clone().add(vector([.012*Math.sin(t*45+i),.012-i*.011,.009*Math.cos(i)]));
      pieces.push(tint(tube(curve([base.toArray(),tip.toArray()]),.0009,3),'#54311d'));
      berries.push(tint(ball(...tip.toArray(),.0088+i*.0007),i===1?'#c12e15':'#a82116'));
    }
  }
  place('Winter stems',pieces,x,top,z);
  place('Red winter berries',berries,x,top,z,{roughness:.29});
}

// Shallow six-sided relief follows the iron shoulder. Leave the invisible
// backs open and share one indexed buffer for all four rows of arare.
function ironStuds(){
  const positions=[],indices=[],uv=[];
  const rows=[[.0897,.066],[.0857,.074],[.0817,.082],[.0765,.091]];
  for(const [row,[radius,height]] of rows.entries()){
    for(let i=0;i<36;i++){
      const angle=(i+row*.5)*Math.PI/18,c=Math.cos(angle),s=Math.sin(angle);
      const tip=positions.length/3;
      positions.push((radius+.0022)*c,height+.001,(radius+.0022)*s);
      uv.push(.5,.5);
      for(let j=0;j<6;j++){
        const a=Math.PI*j/3,u=.0028*Math.cos(a),v=.0028*Math.sin(a);
        const r=radius-.00065-.49*v;
        positions.push(r*c+u*s,height+.87*v,r*s-u*c);
        uv.push(.5+u*170,.5+v*170);
        indices.push(tip,tip+j+1,tip+(j+1)%6+1);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}

function teaService(place,shadow){
  const matTop=top+.0016,base=matTop+.015;
  const tray=lathe([[0,0],[.93,0],[.98,.003],[1,.009],[1,.022],[.992,.025],[.96,.025],[.949,.018],[.93,.015],[0,.015]],96);
  const p=tray.attributes.position;
  for(let i=0;i<p.count;i++){
    const a=p.getX(i),b=p.getZ(i),r=Math.hypot(a,b);
    const k=r?r/Math.pow(a**10+b**10,.1):0;
    p.setXYZ(i,a*k*.21,p.getY(i),b*k*.144);
  }
  tray.computeVertexNormals();
  place('Lacquered chestnut tray',[tint(tray,'#a16137',(c,x,y,z)=>c.multiplyScalar(.66+.27*Math.cos(z*538+Math.sin(x*36))**2))],.3,matTop,1.37,{roughness:.34});
  shadow(.3,matTop,1.37,.58,.41,.8);

  const x=.246,z=1.357;
  const iron='#393b3c';
  const pot=lathe([[0,.004],[.059,0],[.065,.003],[.082,.019],[.091,.046],[.09,.065],[.077,.091],
    [.063,.103],[.055,.106],[.056,.11],[0,.11]],48);
  const spout=tube(curve([[-.066,.039,0],[-.091,.065,.012],[-.113,.104,.021],[-.131,.112,.023]]),.022);
  const path=spout.parameters.path,positions=spout.attributes.position;
  for(let i=0;i<positions.count;i++){
    const t=spout.attributes.uv.getX(i),v=new THREE.Vector3().fromBufferAttribute(positions,i).lerp(path.getPointAt(t),.55*t);
    positions.setXYZ(i,v.x,v.y,v.z);
  }
  spout.computeVertexNormals();
  const arc=curve([[-.076,.089,0],[-.09,.159,-.007],[-.056,.214,-.012],[0,.225,-.015],[.062,.209,-.011],[.091,.155,-.004],[.076,.089,0]]);
  const parts=[tint(pot,iron),tint(spout,iron),tint(tube(arc,.006,30),iron),
    tint(ring(.091,.0016,.053),'#4d4840'),tint(ring(.055,.002,.11),'#696254'),
    tint(lathe([[0,.112],[.055,.112],[.051,.116],[.023,.123],[0,.123]]),'#393834'),
    tint(ball(0,.129,0,.011,.01,.011),'#9e713c')];
  for(const side of [-1,1])parts.push(tint(ball(side*.075,.091,0,.011,.013,.009),'#474540'));
  parts.push(tint(ironStuds(),'#555552'));
  place('Cast iron kettle',parts,x,base,z,{roughness:.61,metalness:.42});
  shadow(x,base,z,.243,.234,.86);

  const fruit=[];
  for(const [i,[fx,fz]] of [[.393,1.417],[.43,1.33]].entries()){
    const peel=ball(0,0,0,.046,.039,.045,28);
    const colour=tint(peel,i?'#e97710':'#ff9823',(c,a,b,d)=>c.multiplyScalar(.82+.17*Math.cos(704*a+1277*d)**2+2.8*b));
    fruit.push(colour.translate(fx,base+.039,fz),tint(ball(fx,base+.078,fz,.008,.002,.007),'#64732a'));
    shadow(fx,base,fz,.111,.103,.71);
  }
  place('Two mikan',fruit,0,0,0,{roughness:.55});
  place('Mandarin leaf',[leaf([.393,base+.079,1.417],[.057,.009,.025],.015,'#506929')],0,0,0,{side:THREE.DoubleSide});
}

export function setStillLife(id,{parent,mesh,geo,mat,shadow}){
  function place(name,parts,x,y,z,finish={}){
    const geometry=parts.length===1?parts[0]:mergeGeometries(parts);
    if(parts.length>1)for(const part of parts)part.dispose();
    const surface=mat('#ffffff',{vertexColors:true,roughness:.69,...finish});
    const object=mesh(geo(geometry),surface,x,y,z,parent);
    object.name=name;
    if(finish.transparent)object.castShadow=false;
  }
  if(id==='coast'){olive(place,shadow);nata(place,shadow);windowVine(place,shadow);}
  else{winterBerries(place,shadow);teaService(place,shadow);}
}
