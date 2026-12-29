import * as THREE from 'three';
import {imageRetryURL} from './image-recovery.mjs';
import { buildHearth } from './terrace-hearth.js';

// One renderer owns these images. Keep the warm undercoat visible during a
// cold start, and never apply a late image to a disposed room material.
export function createFinishes({base,textures,wake,isDisposed}){
  const cache=new Map();
  return (name,undercoat)=>{
    if(cache.has(name))return cache.get(name);
    const canvas=document.createElement('canvas');
    const size=name==='rush'?256:512;
    canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=undercoat;ctx.fillRect(0,0,size,size);
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=4;
    textures.add(map);cache.set(name,map);
    const loader=new THREE.ImageLoader();
    const url=base+name+'.webp';
    function paint(image){
      if(isDisposed())return;
      ctx.drawImage(image,0,0,size,size);map.needsUpdate=true;wake();
    }
    loader.load(url,paint,undefined,error=>{
      if(isDisposed())return;
      const next=imageRetryURL(url,error);
      if(next)loader.load(next,paint);
    });
    return map;
  };
}

function softContacts({parent,geo,owner,mesh}){
  const sheet=geo(new THREE.PlaneGeometry(1,1));
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64);
  for(const [at,alpha] of [[0,1],[.29,.88],[.56,.42],[.82,.065],[1,0]])g.addColorStop(at,'rgba(17,9,6,'+alpha+')');
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
  owner.add(map);
  const shades=new Map();
  return (x,y,z,w,d,strength=.5,turn=0)=>{
    const alpha=Math.round(strength*10)/10;
    if(!shades.has(alpha)){
      const m=new THREE.MeshBasicMaterial({map,transparent:true,opacity:alpha,depthWrite:false,toneMapped:false});
      shades.set(alpha,m);owner.add(m);
    }
    const plane=mesh(sheet,shades.get(alpha),x,y+.0005,z,parent);
    plane.scale.set(w,d,1);plane.rotation.set(-Math.PI/2,0,turn);
    plane.castShadow=plane.receiveShadow=false;
  };
}


// All time-dependent details share the vista's paused or reduced-motion clock.
// The steam faces the visitor, so the plumes stay thin when circling the table.
export function cupSteam({parent,geo,mesh,owner,clock}){
  const vapor=new THREE.ShaderMaterial({
    uniforms:{seconds:clock},transparent:true,depthWrite:false,
    vertexShader:`varying vec2 v;
      void main(){
        v=uv;
        vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);
        p.xyz+=vec3(position.x,0.,0.)+uv.y*.231*modelViewMatrix[1].xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`varying vec2 v; uniform float seconds;
      float plume(float phase,float x){
        float u=v.y*9.-seconds*1.82+phase;
        float drift=.067*sin(u+sin(1.14*u))+.10*sin(v.y*4.+phase);
        float d=(v.x-x-drift)/(.068+.11*v.y);
        return exp(-d*d)*(.78+.22*sin(1.68*u));
      }
      void main(){
        float mist=plume(0.,.40)+plume(2.4,.57);
        float fade=smoothstep(0.,.14,v.y)*(1.-smoothstep(.10,.96,v.y));
        gl_FragColor=vec4(1.,.94,.82,mist*fade*.155);
        #include <colorspace_fragment>
      }`
  });
  owner.add(vapor);
  const steam=mesh(geo(new THREE.PlaneGeometry(.164,.231)),vapor,-.05,.869,1.30,parent);
  steam.castShadow=steam.receiveShadow=false;
  steam.frustumCulled=false;
  steam.raycast=()=>{};
}

// A soft halo at the actual diffuser, depth-tested so walls and furniture
// occlude it. There is no fullscreen bloom pass or second render target.
function lampHalos({parent,owner}){
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64);
  for(const [r,a] of [[0,.84],[.21,.42],[.44,.15],[.68,.046],[1,0]])g.addColorStop(r,'rgba(255,184,95,'+a+')');
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
  owner.add(map);
  return (x,y,z,width,height,intensity)=>{
    const m=new THREE.SpriteMaterial({map,transparent:true,depthWrite:false,
      blending:THREE.AdditiveBlending,opacity:intensity,toneMapped:false});
    owner.add(m);
    const sprite=new THREE.Sprite(m);sprite.position.set(x,y,z);sprite.scale.set(width,height,1);
    sprite.raycast=()=>{};parent.add(sprite);return sprite;
  };
}

export function dressInterior(id,kit){
  const {parent,box,mesh,cyl,segment,sphere,geo,mat,walnut,brass,finishes,grainMap,tabletopProfile}=kit;
  const sea=id==='coast',shadow=softContacts(kit),halo=lampHalos(kit);
  if(sea){
    halo(-2.32,2.16,-.63,1.59,1.59,.47);
    halo(2.948,1.34,-2.34,.95,.82,.53);
  }else{
    halo(-1.85,1.991,-2.58,2.5,2.5,.63);
    halo(2.96,.777,-1.53,2.46,1.83,.53);
    halo(-4.18,1.113,-2.13,1.67,2.04,.58);
  }
  const block=(x,y,z,w,h,d,m)=>box(x,y,z,w,h,d,m,parent);
  const rod=(a,b,r,m)=>segment(a,b,r,m,parent);
  const drum=(x,y,z,r,h,m)=>cyl(x,y,z,r,h,m,parent);
  const oak=finishes('zelkova','#a86a39');
  const timber=mat('#b6a695',{map:oak,roughness:.47,bumpMap:grainMap,bumpScale:.001});
  const dark=mat('#6e6052',{map:oak,roughness:.56});
  const iron=mat('#272321',{roughness:.51,metalness:.45});
  const lathe=(x,y,z,profile,m,n=48)=>mesh(geo(new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),n)),m,x,y,z,parent);
  const pale=mat('#d7c795',{roughness:.45,metalness:.67});
  const rope=mat('#584632',{roughness:1});
  // The shadow at the foot of the cup is sharper than its outer penumbra.
  shadow(-.05,.785,1.30,.237,.221,.99);
  shadow(-.055,.785,1.342,.33,.264,.48);
  for(const side of [-1,1]){
    shadow(side*3.55,.008,-4.29,7.6,1.45,.68);
    shadow(side*6.53,.008,.15,2.86,14.2,.76);
  }
  shadow(-5.01,.008,-2.42,4.4,4.5,.71);
  shadow(-3.08,.008,1.35,2.85,3.9,.7);
  shadow(-5.92,.008,3.13,2.3,4.12,.6);
  shadow(5.93,.008,-3.59,1.18,1.32,.8);
  if(sea){
    const stone=finishes('marble','#e0cdaf');
    const surface=mat('#fff7e9',{map:stone,roughness:.55,bumpMap:grainMap,bumpScale:.0006,envMapIntensity:.46});
    const top=geo(new THREE.LatheGeometry(tabletopProfile().map(p=>new THREE.Vector2(...p)),96));
    const {position,uv}=top.attributes;
    for(let i=0;i<uv.count;i++)uv.setXY(i,position.getX(i)*.496+.5,position.getZ(i)*.496+.5);
    mesh(top,surface,-.2,.75,1.4,parent).scale.set(.58,1,.58);
    const ring=mesh(geo(new THREE.TorusGeometry(.58,.005,8,96)),brass,-.2,.74,1.4,parent);
    ring.rotation.x=-Math.PI/2;
    const pedestal=[[0,0],[.285,0],[.285,.014],[.267,.03],[.17,.04],[.107,.092],[.085,.118],[.085,.147],[.068,.163],[.047,.51],[.071,.557],[.089,.609],[.18,.684],[.24,.704],[0,.704]];
    lathe(-.2,.009,1.4,pedestal,iron);
    for(const y of [.15,.562,.58])drum(-.2,y,1.4,.079,.009,brass);
    shadow(-.2,.008,1.4,1.6,1.42,.69);
    shadow(3.6,.008,-2.38,4.3,2.8,.62);
    for(const x of [2.56,4.74])for(const z of [-2.9,-2.1])shadow(x,.008,z,.51,.43,.72);
    // Deep bottle-green banquette with piping and a beaded walnut kick.
    const hide=mat('#25443d',{roughness:.52,bumpMap:grainMap,bumpScale:.008});
    const welt=mat('#50634e',{roughness:.61});
    block(-3.62,.22,1.34,.64,.43,1.74,dark);
    block(-3.87,.79,1.34,.145,1.12,1.78,timber).rotation.z=.09;
    block(-3.6,.417,1.34,.685,.018,1.72,brass);
    for(let j=0;j<10;j++){
      const z=.56+j*.173;
      const pad=sphere(-3.74,.919,z,1,hide,parent);
      pad.scale.set(.131,.418,.104);pad.rotation.z=.097;
      block(-3.745,.94,z,.112,.762,.154,hide).rotation.z=.097;
    }
    block(-3.55,.5,1.34,.67,.14,1.72,hide);
    for(const y of [.45,.556])rod([-3.211,y,.49],[-3.211,y,2.19],.006,welt);
    drum(-2.79,.384,1.29,.043,.751,iron);
    drum(-2.79,.039,1.29,.22,.053,iron);
    const sideTop=mesh(top,surface,-2.79,.771,1.29,parent);sideTop.scale.set(.405,.69,.405);
    // A folded napkin and a fluted espresso cup on the café side table.
    block(-2.91,.797,1.27,.187,.005,.26,mat('#e1d4b2')).rotation.y=.19;
    const porcelain=mat('#e4dcc9',{roughness:.29});
    lathe(-2.705,.797,1.334,[[0,.003],[.06,.003],[.096,.012],[.097,.017],[.05,.008],[0,.008]],porcelain);
    lathe(-2.705,.805,1.334,[[0,0],[.03,0],[.034,.013],[.044,.067],[.04,.067],[.03,.012],[0,.01]],porcelain);
    drum(-2.705,.862,1.334,.038,.001,mat('#502811'));
    mesh(geo(new THREE.TorusGeometry(.019,.004,6,24)),porcelain,-2.705,.843,1.383,parent).rotation.y=Math.PI/2;
    shadow(-2.705,.796,1.334,.244,.232,.6);
    // Bentwood arch and spindles on the outer side of the banquette.
    const bent=geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(
      [[0,.4,-.202],[.035,.71,-.22],[.063,.935,-.15],[.067,.981,0],[.063,.935,.15],[.035,.71,.22],[0,.4,.202]]
      .map(v=>new THREE.Vector3(...v))),30,.018,8,false));
    const seatX=-2.045,seatZ=1.32;
    mesh(bent,walnut,seatX+.208,0,seatZ,parent);
    drum(seatX,.469,seatZ,.246,.048,timber);
    drum(seatX,.499,seatZ,.21,.013,rope);
    for(const side of [-1,1])for(const t of [-1,1]){
      rod([seatX+.158*side,.453,seatZ+.137*t],[seatX+.213*side,.01,seatZ+.189*t],.019,walnut);
      shadow(seatX+.213*side,.008,seatZ+.189*t,.23,.21,.66);
    }
    for(let i=-2;i<=2;i++)rod([seatX+.177,.479,seatZ+i*.063],[seatX+.27,.961-.011*i*i,seatZ+i*.063],.009,walnut);
    // Carved, recessed fronts on the espresso counter.
    for(let i=0;i<4;i++){
      const z=-3.39+i*.623;
      block(-3.742,.54,z,.04,.9,.588,dark);
      block(-3.713,.54,z,.023,.766,.46,timber);
      for(const h of [.13,.95])block(-3.702,h,z,.045,.03,.541,walnut);
      sphere(-3.67,.813,z,.03,brass,parent);
    }
    rod([-3.577,.176,-3.67],[-3.577,.176,-1.26],.023,pale);
    for(const z of [-3.53,-2.4,-1.37])rod([-3.76,.176,z],[-3.577,.176,z],.019,brass);
    const smallLamp=mat('#f5ddaa',{emissive:'#ffbc6a',emissiveIntensity:.85});
    drum(2.948,.87,-2.34,.108,.026,brass);
    drum(2.948,1.11,-2.34,.014,.487,brass);
    lathe(2.948,1.29,-2.34,[[.161,0],[.16,.041],[.114,.101],[.06,.124],[0,.128]],smallLamp).material.side=THREE.DoubleSide;
  }else{
    const rush=finishes('rush','#bcaa7a');
    const tatami=mat('#c9bda1',{map:rush,roughness:.97,bumpMap:grainMap,bumpScale:.002});
    const selvedge=mat('#283632',{roughness:.87,bumpMap:grainMap,bumpScale:.002});
    // Raised tatami dais with an open leg well, not a pedestal café table.
    // Its 39 cm rise makes the writing surface 38 cm above the straw.
    const front=1.4;
    block(-.2,.195,front,1.86,.377,1.24,dark);
    block(-.2,.384,front,1.9,.029,1.27,timber);
    for(const sign of [-1,1]){
      block(-.2+.66*sign,.4,front,.52,.026,1.236,tatami);
      block(-.2+.415*sign,.414,front,.027,.003,1.24,selvedge);
      block(-.2+.869*sign,.414,front,.034,.003,1.24,selvedge);
      for(const k of [-1,1])block(-.2+sign*.71,.555,front+k*.36,.09,.327,.083,dark);
      block(-.2,.673,front+sign*.395,1.489,.083,.036,dark);
    }
    shadow(-.2,.008,front,3.46,2.688,.71);
    const slab=mat('#b9a392',{map:oak,roughness:.63,envMapIntensity:.12,bumpMap:grainMap,bumpScale:.001});
    // A hand-planed, softly chamfered slab with a subtly wavy live edge.
    const solid=geo(new THREE.BoxGeometry(1.65,.077,.93,72,4,14)),p=solid.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i),y=p.getY(i);
      const depth=z+Math.pow(Math.abs(z)/.465,5)*(.008*Math.cos(x*17)+.007*Math.sin(x*8)+.003*Math.cos(x*39));
      const bevel=Math.pow(y/.0385,6);
      p.setXYZ(i,x*(1-.006*bevel),y,depth*(1-.014*bevel));
    }
    solid.computeVertexNormals();mesh(solid,slab,-.2,.7465,front,parent);
    block(-.2,.698,front,1.523,.026,.81,iron);
    const paper=mat('#e2b973',{map:grainMap,emissiveMap:grainMap,emissive:'#ffaf57',emissiveIntensity:1.46});
    // A second, lower tea alcove over real mats with indigo edge binding.
    block(-3.02,.119,1.31,1.87,.221,2.32,dark);
    for(const s of [-1,1]){
      block(-3.02+s*.45,.237,1.31,.896,.028,2.25,tatami);
      for(const j of [-1,1])block(-3.02+s*.45+j*.426,.253,1.31,.04,.006,2.25,selvedge);
    }
    const indigo=mat('#303e4c',{roughness:.97,bumpMap:grainMap,bumpScale:.01});
    for(let i=0;i<2;i++){
      const pad=sphere(-2.91,.299,.7+i*1.19,1,indigo,parent);
      pad.scale.set(.467,.09,.397);
      block(-2.91,.303,.7+i*1.19,.7,.068,.64,indigo);
    }
    teaRunner(kit);
    buildHearth(kit);
    shadow(3.15,.008,-1.91,3.55,2.63,.91);
    shadow(5.62,.008,.95,2.48,3.86,.74);
    // Tokonoma at the old bar. Floor-to-ceiling pillars bound a shallow
    // recess with a tansu chest and a warm paper lantern.
    block(-5.05,.315,-2.73,2.56,.62,2.81,dark);
    for(const x of [-6.25,-3.81])block(x,1.98,-1.42,.16,3.95,.16,walnut);
    block(-5,.654,-2.73,2.59,.068,2.825,timber);
    for(let row=0;row<3;row++)for(let i=0;i<4;i++){
      const z=-1.75-i*.64,y=.13+row*.18;
      block(-3.743,y,z,.038,.17,.618,timber);
      block(-3.707,y,z,.035,.024,.152,iron);
    }
    block(-4.18,.71,-2.13,.345,.043,.345,iron);
    block(-4.18,1.113,-2.13,.286,.776,.286,paper);
    for(let i=0;i<9;i++)block(-4.18,.764+.089*i,-2.13,.301,.011,.301,dark);
    block(-4.18,1.525,-2.13,.35,.052,.35,dark);
  }
  return {shadow,lamp:readingLamp(sea,kit,shadow,halo)};
}


// An indigo sashiko runner. Follow the table edge and roll over it with
// a rounded fold, so the woven border is also visible from the aisle.
function teaRunner({geo,mesh,mat,owner,parent,grainMap}){
  const c=document.createElement('canvas');c.width=384;c.height=768;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#2c4966';ctx.fillRect(0,0,384,768);
  ctx.strokeStyle='#94acb8';ctx.lineWidth=1.5;
  ctx.setLineDash([4,2.7]);
  for(let row=-1;row<=24;row++)for(let col=-1;col<=6;col++){
    const x=64*col+32*(row%2),y=row*32;
    ctx.fillStyle='#2c4966';ctx.beginPath();ctx.arc(x,y,46,Math.PI,2*Math.PI);ctx.fill();
    for(let r=10;r<46;r+=9){ctx.beginPath();ctx.arc(x,y,r,Math.PI,2*Math.PI);ctx.stroke();}
  }
  for(const x of [0,364]){
    ctx.fillStyle='#1a334b';ctx.fillRect(x,0,20,768);
    ctx.fillStyle='#b59972';ctx.fillRect(x+8,0,3,768);
  }
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;owner.add(map);
  const linen=mat('#e2e3df',{map,side:THREE.DoubleSide,bumpMap:grainMap,bumpScale:.001,roughness:1});
  const vertices=[],uv=[],indices=[];
  for(let i=0;i<=32;i++){
    const u=i/32,x=.30+(u-.5)*.48;
    const edge=1.865+.008*Math.cos((x+.2)*17)+.007*Math.sin((x+.2)*8)+.003*Math.cos((x+.2)*39);
    const fold=.004*Math.sin(39*x)+.003*Math.sin(133*x);
    const rows=[[.7866,1.018],[.7866,edge-.009],[.7864,edge+.003],[.782,edge+.009],
      [.752,edge+.012],[.707,edge+.012+fold],[.636+fold,edge+.016+fold*1.5]];
    for(const [j,[y,z]] of rows.entries()){
      const k=vertices.length/3;
      vertices.push(x,y,z);uv.push(u,1-(z-1.018+.7866-y)/.996);
      if(i<32&&j<6)indices.push(k,k+1,k+7,k+1,k+8,k+7);
    }
  }
  const g=geo(new THREE.BufferGeometry());
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();
  mesh(g,linen,0,0,0,parent);
}

// A real switch controls the shade, the halo and the same point light that
// grazes the handwriting surface. The other lanterns keep their own glaze.
function readingLamp(sea,{parent,geo,mat,mesh,box,cyl,walnut,grainMap},shadow,halo){
  const lamp=new THREE.Group(),x=sea?-.598:-.56,z=sea?1.33:1.07;
  lamp.userData.inspect='lamp';lamp.position.set(x,.785,z);parent.add(lamp);
  const trim=mat('#efbd6e',{roughness:.3,metalness:.52});
  const shade=mat(sea?'#fff5d9':'#ffc288',{roughness:.57,bumpMap:grainMap,bumpScale:.0006,
    emissive:sea?'#ffd897':'#ffb655',side:THREE.DoubleSide});
  if(sea){
    // Opaline dome with rolled brass lip and a turned foot.
    const turned=(profile,m)=>mesh(geo(new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),40)),m,0,0,0,lamp);
    turned([[0,0],[.081,0],[.081,.008],[.077,.012],[.058,.014],[.05,.019],[.026,.022],
      [.014,.031],[.009,.057],[.009,.238],[.027,.244],[.027,.251],[0,.251]],trim);
    turned([[.122,.247],[.121,.27],[.114,.298],[.098,.319],[.074,.334],[.041,.343],[0,.347]],shade).castShadow=false;
    turned([[.119,.244],[.123,.245],[.123,.249],[.121,.25]],trim);
    cyl(0,.348,0,.012,.007,trim,lamp);
    cyl(0,.046,0,.014,.022,walnut,lamp);
    cyl(.029,.205,0,.022,.006,trim,lamp).rotation.z=Math.PI/2;
  }else{
    // The paper sits just behind the four rails of the andon.
    box(0,.01,0,.162,.019,.158,walnut,lamp);
    box(0,.145,0,.128,.25,.128,shade,lamp).castShadow=false;
    for(const i of [-1,1])for(const j of [-1,1]){
      box(.067*i,.145,.067*j,.009,.26,.009,walnut,lamp);
      box(.067*i,.145,.044*j,.004,.222,.003,walnut,lamp);
      box(.044*i,.145,.067*j,.003,.222,.004,walnut,lamp);
    }
    for(const y of [.027,.271])box(0,y,0,.147,.012,.147,walnut,lamp);
    for(const y of [.042,.255])for(const j of [-1,1])box(0,y,j*.067,.131,.004,.004,walnut,lamp);
    box(0,.021,0,.151,.002,.152,trim,lamp);
  }
  shadow(x,.785,z,.32,.28,.83);
  const y=sea?1.064:.934;
  const glow=halo(x,y,z,.74,.69,.5);
  let brightness=1;
  return {target:[x,y,z],on:true,
    update(light,dt){
      const target=Number(this.on);
      brightness=dt?THREE.MathUtils.damp(brightness,target,16,dt):target;
      if(Math.abs(brightness-target)<.005)brightness=target;
      light.position.set(x,sea?1.03:.993,z+.065);
      light.intensity=brightness*(sea?.29:.42);
      shade.emissiveIntensity=brightness*(sea?1.3:1.04);
      glow.material.opacity=brightness*(sea?.47:.54);
    }
  };
}
