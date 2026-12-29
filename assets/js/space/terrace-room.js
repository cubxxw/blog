import * as THREE from 'three';

// The window wall belongs to the replaceable group. Its opaque panels
// obstruct picks from the deck, while the opening still lets a ray through.
export function firstTerraceHit(raycaster,room,outdoors){
  return raycaster.intersectObjects([room,outdoors],true)
    .find(hit=>hit.object.visible&&!hit.object.material?.transparent);
}

// Built into the replaceable group so the two rooms can share the actual
// workspace, cat and camera while changing the building around them.
export function buildTerraceRoom(id, kit){
  const {parent,box,cyl,sphere,mesh,segment,geo,mat,owner,brass,plaster,walnut,grainMap}=kit;
  const sea=id==='coast';
  const block=(x,y,z,w,h,d,m)=>box(x,y,z,w,h,d,m,parent);
  const rod=(a,b,r,m)=>segment(a,b,r,m,parent);
  const frame=mat(sea?'#59867d':'#533529',{roughness:.59,bumpMap:grainMap,bumpScale:.003});
  const wall=sea?plaster:mat('#9c8062',{bumpMap:grainMap,bumpScale:.003});
  const ledge=sea?mat('#eee2c7'):walnut;
  const trim=sea?mat('#d9ddcd'):frame;
  const paper=mat('#ffebc7',{emissive:'#ffb653',emissiveIntensity:.19});
  const iron=mat('#35332d',{roughness:.62,metalness:.55});
  const sill=sea?.72:.58,top=sea?3.18:3.52;
  const opening=sea?3.75:3.18;
  block(0,(4.2+top)/2,-4.52,13.65,4.2-top,.38,wall);
  block(0,top,-4.31,13.55,.155,.26,frame);
  block(0,top-.1,-4.29,13.55,.035,.23,trim);
  // A wide uninterrupted view in the middle. Floor and side walls stay on
  // the exact collision planes. The centre metre either side is walkable.
  const tile=sea?tilePanel(owner,mat):null;
  for(const sign of [-1,1]){
    const x=sign*3.87;
    block(x,sill/2,-4.52,5.6,sill,.32,wall);
    block(x,sill,-4.4,5.65,.11,.59,ledge);
    block(x,sill+.08,-4.49,5.65,.065,.19,frame);
    block(sign*1.12,sill/2,-4.4,.115,sill,.5,frame);
    block(sign*(opening+6.8)/2,(top+sill)/2,-4.51,6.8-opening,top-sill,.38,wall);
    block(sign*opening,(top+sill)/2,-4.34,.165,top-sill,.26,frame);
    block(sign*opening,1.9,-4.14,.075,3.81,.09,trim);
    block(sign*6.7,2.05,.4,.18,4.1,10.2,wall);
    block(sign*6.58,.12,.4,.085,.22,10.2,frame);
    if(sea){
      // Folded wooden shutters on each side, a brass espagnolette and a
      // band of cobalt floral tiles set into limewash.
      block(x,.34,-4.349,5.56,.686,.024,tile);
      for(let i=0;i<2;i++){
        const panel=sign*(opening+.45+i*.78);
        block(panel,1.97,-4.25,.76,2.43,.1,frame);
        for(let row=0;row<22;row++)block(panel,.91+row*.1,-4.176,.61,.077,.067,frame).rotation.x=-.38;
        for(const y of [1.04,2.9])block(panel+sign*.31,y,-4.128,.12,.045,.055,brass);
      }
      block(sign*2.85,1.94,-4.37,.055,2.35,.1,frame);
      block(sign*3.3,2.64,-4.36,.84,.052,.1,frame);
      rod([sign*2.85,1.18,-4.29],[sign*2.85,1.46,-4.29],.015,brass);
      rod([sign*2.85,1.35,-4.29],[sign*2.7,1.35,-4.24],.018,brass);
    }else{
      // Shoji screens slide over the heavy cedar jambs. A double track
      // catches the warm edge light along the top and sill.
      const x=sign*3.09;
      block(x,2.04,-4.29,1.19,2.85,.055,paper);
      for(let i=-2;i<=2;i++)block(x+i*.29,2.04,-4.205,Math.abs(i)===2?.071:.024,2.88,.082,frame);
      for(let i=0;i<=10;i++)block(x,.64+i*.282,-4.197,1.18,i===0||i===10?.072:.023,.07,frame);
      for(let i=0;i<14;i++)block(sign*(3.51+i*.229),2,-4.282,.211,3.87,.13,walnut);
      for(let i=0;i<2;i++)block(sign*3.87,sill+.063,-4.25+i*.10,5.6,.015,.025,brass);
      for(const y of [.32,3.22])block(sign*5.05,y,-4.158,3.5,.14,.19,frame);
    }
  }
  // Lived-in recess by the window. Leave a clear way to the terrace.
  const pottery=mat(sea?'#e3dfcb':'#353638',{roughness:.42});
  const twigs=mat(sea?'#69845d':'#583f34');
  const leaf=mat(sea?'#678559':'#cd4b2e');
  const letters=mat('#efe0bc');
  const covers=['#a95737','#52686c','#d0af77','#425246'].map(color=>mat(color));
  const vaseX=sea?-1.78:-1.85;
  const vaseZ=-4.233;
  const vaseY=sill+.055;
  const profile=[[0,0],[.081,0],[.123,.088],[.118,.174],[.054,.241],[.052,.29],[.041,.29],[.04,.223]];
  const clay=geo(new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),32));
  mesh(clay,pottery,vaseX,vaseY,vaseZ,parent);
  for(let i=0;i<6;i++){
    const x=vaseX+(i-2.5)*.145,y=vaseY+.52+.34*Math.sin(.45+i*.5),z=vaseZ+.08*Math.cos(i*2.4);
    const twig=[x,y,z];
    rod([vaseX,vaseY+.21,vaseZ],twig,.006,twigs);
    for(let j=0;j<5;j++){
      const dx=(j%2?1:-1)*.069,dy=(j-4)*.06;
      const px=x+(x-vaseX)*dy/.6;
      rod([px,y+dy,z],[px+dx,y+dy+.05,z],.003,twigs);
      const bud=sphere(px+dx,y+dy+.05,z,.02,leaf,parent);
      if(sea){bud.scale.set(.0234,.0516,.0144);bud.rotation.z=dx*11;}
    }
  }
  for(let i=0;i<4;i++){
    const x=1.54+i*.014,y=sill+.081+i*.055,z=-4.236;
    block(x,y,z,.32,.052,.18,covers[i]).rotation.y=.09*i;
    block(x+.01,y,z+.002,.31,.035,.185,letters).rotation.y=.09*i;
  }
  // A short cedar bookcase with a folded blanket tucked at one end.
  if(!sea){
    block(-2.24,.27,-4.095,2.15,.5,.41,walnut);
    block(-2.24,.269,-3.883,2.04,.397,.015,iron);
    for(let i=0;i<18;i++){
      const h=.23+.13*Math.abs(Math.cos(i*1.25));
      block(-3.19+.066*i,.07+h/2,-3.85,.06,h,.083,covers[i%4]);
      block(-3.19+.066*i,.107,-3.801,.048,.012,.017,letters);
    }
    for(let i=0;i<3;i++)block(-1.57,.119+i*.095,-3.853,.61,.09,.104,i===1?wall:covers[0]);
  }
  // Extend the threshold to the boards outside, including the side returns
  // so a visitor looking back from the pool sees a finished building.
  block(0,-.055,-4.91,13.4,.109,.34,ledge);
  block(0,3.8,-5.02,14,.13,1.08,frame);
  for(let i=-8;i<=8;i++)block(i*.81,3.67,-5.02,.093,.16,1.08,frame);
  block(0,3.97,.28,5.58,.09,10.38,wall);
  // The counter and the desk flank the view, each with a pendant that
  // leaves the centre of the glass clear from a seated position.
  for(const [x,y,z] of [[-2.34,2.22,-2.12],[2.48,2.62,-3.12]]){
    const shade=sea?mat('#4a837d',{roughness:.35}):mat('#ffdda0',{emissive:'#ffc270',emissiveIntensity:1.8});
    const cap=sea?brass:iron;
    const height=sea?.23:.64;
    rod([x,y+height/2,z],[x,4.05,z],.009,iron);
    cyl(x,y+height/2+.04,z,.065,.13,cap,parent);
    if(sea){
      mesh(geo(new THREE.CylinderGeometry(.105,.305,height,48,1,true)),shade,x,y,z,parent).material.side=THREE.DoubleSide;
      cyl(x,y-height/2,z,.31,.024,brass,parent);
      sphere(x,y-height/2-.024,z,.069,mat('#fff7e3',{emissive:'#ffd193',emissiveIntensity:2.4}),parent);
    }else{
      sphere(x,y,z,1,shade,parent).scale.set(.216,.347,.216);
      const ring=geo(new THREE.TorusGeometry(1,.014,5,40));
      for(let i=-6;i<=6;i++){
        const line=mesh(ring,i%6===0?iron:mat('#e3ae73',{emissive:'#e79155',emissiveIntensity:.42}),x,y+i*.05,z,parent);
        line.rotation.x=Math.PI/2;line.scale.setScalar(.218*Math.sqrt(1-(i*.05/.347)**2));
      }
      cyl(x,y-.33,z,.086,.06,cap,parent);
    }
  }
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
    for(const x of [-1.68,1.68])mesh(bank,sand,x,sill+.053,-4.741,parent).scale.set(.59,.075,.125);
  }
}

function tilePanel(owner,mat){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=192;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#f8f4e6';ctx.fillRect(0,0,192,192);
  ctx.strokeStyle='#bfb6a3';ctx.lineWidth=5;ctx.strokeRect(0,0,192,192);
  ctx.translate(96,96);
  for(let i=0;i<8;i++){
    ctx.rotate(Math.PI/4);
    ctx.fillStyle=i%2?'#6292ac':'#487498';
    ctx.beginPath();ctx.moveTo(0,9);ctx.bezierCurveTo(-35,38,-12,66,0,78);ctx.bezierCurveTo(12,66,35,38,0,9);ctx.fill();
    ctx.beginPath();ctx.arc(0,46,6,0,Math.PI*2);ctx.fillStyle='#fef3d7';ctx.fill();
    if(i%2){ctx.fillStyle='#508db3';ctx.beginPath();ctx.arc(0,134,40,0,Math.PI*2);ctx.fill();}
  }
  ctx.fillStyle='#c5883d';ctx.beginPath();ctx.arc(0,0,12,0,Math.PI*2);ctx.fill();
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(24,3);map.anisotropy=4;
  owner.add(map);return mat('#ffffff',{map,roughness:.38});
}
