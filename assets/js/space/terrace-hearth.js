import * as THREE from 'three';

// A single, deterministic fire bed. No video, animation loop or external request.
// The contours widen at the embers and shear as the hot gas rises.
function embers() {
  const canvas=document.createElement('canvas');
  const w=canvas.width=384, h=canvas.height=256;
  const context=canvas.getContext('2d');
  const pixels=context.createImageData(w,h);
  let seed=397;
  const noiseTable=Float32Array.from({length:4096},()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  });
  const sample=(x,y)=>noiseTable[(x&63)+64*(y&63)];
  const mix=(a,b,t)=>a+(b-a)*t;
  function noise(x,y){
    const i=Math.floor(x),j=Math.floor(y);
    let u=x-i,v=y-j;
    u=u*u*(3-2*u);v=v*v*(3-2*v);
    return mix(mix(sample(i,j),sample(i+1,j),u),mix(sample(i,j+1),sample(i+1,j+1),u),v);
  }
  const clip=x=>Math.max(0,Math.min(1,x));
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=i/w,y=1-j/h;
    const u=x+.19*(noise(x*5,y*4)-.5)+.057*(noise(14*x,9*y)-.5);
    const flow=noise(12*u,2.8*y)+.41*noise(25*u,5*y)+.14*noise(66*u,12*y);
    const grain=noise(81*x,73*y);
    const edge=clip((.5-Math.abs(x-.5))*10)*clip((1-y)*6);
    let heat=(flow-.51-y*.71+.22*noise(x*6,2*y))*1.65;
    heat+=.56*Math.exp(-Math.pow((y-.28)*5,2))+.065*grain;
    // Crossed charred splits. Break their dark outlines with glowing fissures.
    const split=Math.min(Math.abs(y-.18-.18*x),Math.abs(y-.35+.29*x));
    if(y<.38){
      const wood=noise(x*16,y*65)+grain*.38;
      heat*=.56+.76*grain;
      if(split<.052+.046*wood)heat*=.024+.28*grain+.71*clip((wood-.75)*5);
    }
    const t=clip((heat+.04)*edge);
    const offset=4*(i+w*j);
    pixels.data[offset]=14+38*edge+210*clip(t*2.75);
    pixels.data[offset+1]=6+11*edge+232*Math.pow(t,1.19);
    pixels.data[offset+2]=3+5*edge+133*Math.pow(t,3.15);
    pixels.data[offset+3]=255;
  }
  context.putImageData(pixels,0,0);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

// Cast iron and split slate share a pitted surface. The slab gets a soft
// contact shadow beneath the stove and wood rack, including all four feet.
function hearthMaps(owner){
  const grit=document.createElement('canvas');
  grit.width=grit.height=128;
  const ctx=grit.getContext('2d');
  const p=ctx.createImageData(128,128);
  let seed=226;
  for(let i=0;i<p.data.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    p.data[i]=p.data[i+1]=p.data[i+2]=seed>>>24;p.data[i+3]=255;
  }
  ctx.putImageData(p,0,0);
  const bumpMap=new THREE.CanvasTexture(grit);
  owner.add(bumpMap);
  const slab=document.createElement('canvas');
  slab.width=384;slab.height=240;
  const paint=slab.getContext('2d');
  paint.fillStyle='#fff';paint.fillRect(0,0,384,240);
  paint.scale(384/1.62,240/.98);paint.translate(.72,.596);
  function soot(x,z,w,h){
    paint.save();paint.translate(x,z);paint.scale(w,h);
    const gradient=paint.createRadialGradient(0,0,0,0,0,1);
    gradient.addColorStop(0,'#151211');gradient.addColorStop(.66,'#231d19ab');
    gradient.addColorStop(1,'#231d1900');
    paint.fillStyle=gradient;paint.fillRect(-1,-1,2,2);
    paint.restore();
  }
  soot(0,0,.66,.43);soot(.691,-.126,.27,.31);
  for(const x of [-.373,.373])for(const z of [-.251,.251])soot(x,z,.117,.096);
  const map=new THREE.CanvasTexture(slab);
  map.colorSpace=THREE.SRGBColorSpace;owner.add(map);
  return {map,bumpMap};
}

function panel(w,h,r){
  const a=w/2,b=h/2,shape=new THREE.Shape();
  shape.moveTo(-a+r,-b);shape.lineTo(a-r,-b);shape.quadraticCurveTo(a,-b,a,-b+r);
  shape.lineTo(a,b-r);shape.quadraticCurveTo(a,b,a-r,b);shape.lineTo(-a+r,b);
  shape.quadraticCurveTo(-a,b,-a,b-r);shape.lineTo(-a,-b+r);shape.quadraticCurveTo(-a,-b,-a+r,-b);
  return shape;
}

export function buildHearth({parent,box,cyl,sphere,mesh,segment,geo,mat,owner,brass,walnut,clock}){
  const stove=new THREE.Group();
  stove.name='Nagawa cast iron stove';
  stove.position.set(3.14,0,-1.92);
  stove.rotation.y=-.45;
  parent.add(stove);
  const block=(x,y,z,w,h,d,m)=>box(x,y,z,w,h,d,m,stove);
  const drum=(x,y,z,r,h,m)=>cyl(x,y,z,r,h,m,stove);
  const bar=(a,b,r,m)=>segment(a,b,r,m,stove);
  const part=(g,m,x,y,z)=>mesh(geo(g),m,x,y,z,stove);
  const {map,bumpMap}=hearthMaps(owner);
  const cast=mat('#353536',{metalness:.46,roughness:.64,bumpMap,bumpScale:.00048});
  const rim=mat('#55504a',{metalness:.64,roughness:.43});
  const dark=mat('#131418',{metalness:.28,roughness:.87});
  const slate=mat('#65605a',{roughness:.87,map,bumpMap,bumpScale:.0014});
  const edge={depth:.58,bevelSize:.012,bevelThickness:.012,bevelSegments:2,curveSegments:4};
  // Slate with a recessed bed and splayed feet. The finished surface is 85 mm.
  block(.09,.037,-.106,1.58,.064,.946,dark);
  block(.09,.069,-.106,1.62,.032,.98,slate);
  for(const side of [-1,1])for(const end of [-1,1]){
    const x=side*.373,z=end*.251;
    drum(x,.096,z,.061,.022,cast);
    bar([x,.103,z],[x*.91,.255,z*.88],.04,cast);
  }
  block(0,.27,0,.917,.052,.652,cast);
  block(0,.295,0,.892,.014,.634,rim);
  part(new THREE.ExtrudeGeometry(panel(.841,.807,.035),edge),cast,0,.71,-.29);
  block(0,1.122,0,.902,.032,.627,dark);
  block(0,1.146,0,.939,.023,.665,rim);
  block(0,1.165,0,.948,.028,.673,cast);

  // Door with a raised chamfered rim. The fire sits behind its grate.
  const door=panel(.755,.609,.065);
  door.holes.push(panel(.636,.474,.043));
  part(new THREE.ExtrudeGeometry(door,{...edge,depth:.038}),rim,0,.766,.304);
  const fire=embers();
  // Hand-painted embers stay fixed. Only the hot air above the logs shimmers.
  const glass=new THREE.ShaderMaterial({
    uniforms:{hearth:{value:fire},seconds:clock},toneMapped:false,
    vertexShader:`varying vec2 v;
      void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform float seconds;uniform sampler2D hearth;
      void main(){
        float p=seconds*4.2+v.x*18.-v.y*5.;
        float rise=smoothstep(.21,.67,v.y)*(1.-smoothstep(.76,1.,v.y));
        vec2 drift=vec2(.014*sin(p+sin(seconds*2.)),.055*sin(p*.72)+.026*sin(2.1*p));
        vec3 flame=texture2D(hearth,v+rise*drift).rgb;
        gl_FragColor=vec4(flame*(1.+.087*sin(p)+.044*sin(2.69*p)),1.);
        #include <colorspace_fragment>
      }`
  });
  owner.add(fire);owner.add(glass);
  const opening=new THREE.ShapeGeometry(panel(.665,.5,.05),4);
  const {position,uv}=opening.attributes;
  for(let i=0;i<uv.count;i++)uv.setXY(i,position.getX(i)/.665+.5,position.getY(i)/.5+.5);
  part(opening,glass,0,.766,.31).castShadow=false;
  block(0,.545,.344,.645,.021,.023,dark);
  for(let i=-4;i<=4;i++)block(i*.071,.575,.345,.012,.067,.017,cast);
  for(const y of [.565,.948]){
    drum(-.394,y,.319,.026,.108,dark);
    drum(-.394,y+.049,.319,.027,.012,rim);
  }
  drum(.388,.762,.341,.028,.093,brass).rotation.x=Math.PI/2;
  bar([.388,.762,.386],[.388,.607,.405],.016,walnut);
  block(0,.386,.313,.659,.096,.035,dark);
  for(let i=-3;i<=3;i++)block(i*.061,.386,.334,.018,.061,.013,cast).rotation.z=-.31;
  block(0,.394,.35,.124,.02,.018,brass);
  block(0,.315,.352,.717,.017,.126,cast);

  // A flue collar, a longitudinal joint and rolled seams catch the light.
  drum(.109,2.536,-.135,.101,2.728,cast);
  drum(.109,1.21,-.135,.148,.062,dark);
  drum(.109,2.547,-.037,.005,2.6,rim);
  for(const y of [1.25,2.455,3.704]){
    drum(.109,y,-.135,.111,.036,dark);
    drum(.109,y+.021,-.135,.111,.007,rim);
  }
  drum(.109,3.87,-.135,.171,.06,dark);

  // Tetsubin. The handle swings from two ears at the shoulder.
  const cx=-.175,cz=.073;
  const shape=[[0,0],[.084,0],[.092,.01],[.122,.032],[.134,.08],[.128,.108],
    [.109,.139],[.081,.155],[.081,.16],[0,.16]];
  part(new THREE.LatheGeometry(shape.map(p=>new THREE.Vector2(...p)),36),cast,cx,1.179,cz);
  drum(cx,1.343,cz,.089,.012,rim);
  sphere(cx,1.352,cz,.07,dark,stove).scale.set(.077,.019,.077);
  sphere(cx,1.377,cz,.014,brass,stove);
  for(const sign of [-1,1])drum(cx+.116*sign,1.298,cz,.017,.046,rim);
  part(new THREE.TorusGeometry(.116,.008,7,28,Math.PI),dark,cx,1.312,cz);
  const spout=part(new THREE.CylinderGeometry(.022,.042,.124,20,1,true),cast,cx-.162,1.294,cz);
  spout.rotation.z=.91;
  drum(cx-.211,1.332,cz,.019,.002,dark).rotation.z=.91;

  // Three close-packed rows of split oak on a steel cradle.
  block(.691,.103,-.126,.4,.036,.415,cast);
  for(const side of [-1,1])for(const z of [-.272,.02])drum(.691+side*.191,.261,z,.012,.32,rim);
  const ends=document.createElement('canvas');ends.width=ends.height=128;
  const g=ends.getContext('2d');
  g.fillStyle='#704426';g.fillRect(0,0,128,128);
  g.translate(64,64);
  // An eccentric heart, growth rings and a check in the drying wood.
  for(let i=28;i>0;i--){
    g.beginPath();
    for(let a=0;a<6.4;a+=.08){
      const r=i*(2+.096*Math.sin(3*a+i*.071)+.04*Math.sin(9*a));
      g.lineTo(r*Math.cos(a)+6-i*.2,r*Math.sin(a)-2);
    }
    g.closePath();
    g.fillStyle=i>24?'#c8a67b':i%2?'#ae7648':'#bd8a58';g.fill();
    g.strokeStyle='#603f232a';g.stroke();
  }
  g.fillStyle='#442914';g.fill(new Path2D('M-48 32L-21 14L-18 15L-6 6L-17 18L-22 18L-45 36ZM6-58L14-41L10-36L17-25L8-35L10-41L3-56Z'));
  const cuts=new THREE.CanvasTexture(ends);cuts.colorSpace=THREE.SRGBColorSpace;owner.add(cuts);
  const endGrain=mat('#ead6bc',{map:cuts,roughness:.94});
  for(let row=0;row<3;row++)for(let n=0;n<3-row;n++){
    const x=.691+(n-1+.5*row)*.118,y=.18+row*.102;
    const depth=.49+.046*Math.sin(4*n+row);
    drum(x,y,-.12,.059,depth,walnut).rotation.x=Math.PI/2;
    const end=drum(x,y,-.12+depth/2,.056,.003,endGrain);
    end.rotation.set(Math.PI/2,n*1.9-row,0);
  }
}
