import * as THREE from 'three';
import {localRandom} from './world-landscape.mjs';

// The four covers refer to the author's books in the existing travel shelf.
// Their anchors stay fixed so the same raycast works in every location.
export const placeSettings={
  zen:      {edition:1,wood:'#c8b296',glaze:'#364843',green:'#485e2d',flower:'#7c9941',lamp:'#ffe1a2',light:.09},
  garden:   {edition:3,wood:'#d4b994',glaze:'#b4c7ae',green:'#6d8540',flower:'#f5a7a2',lamp:'#f9d593',light:.1},
  coast:    {edition:0,wood:'#fce7ca',glaze:'#427a86',green:'#315f4b',flower:'#f8ecdc',lamp:'#ffedc3',light:.045},
  mountain: {edition:2,wood:'#a18361',glaze:'#a46442',green:'#425f40',flower:'#728c57',lamp:'#ffba6d',light:.16},
  lake:     {edition:2,wood:'#e5b48b',glaze:'#8b6748',green:'#b29051',flower:'#ffe5a2',lamp:'#ffa64d',light:.27},
  rain:     {edition:3,wood:'#a68073',glaze:'#ddd8b4',green:'#74833d',flower:'#fff1ca',lamp:'#ff9d44',light:.35}
};

export function arrangeTable(id,parent,{geo,mat,mesh,segment,sphere,grainMap,brass}){
  const palette=placeSettings[id];
  const clay=mat(palette.glaze,{roughness:.35,bumpMap:grainMap,bumpScale:.001,envMapIntensity:.72});
  const foliage=mat(palette.green),petal=mat(palette.flower,{emissive:palette.flower,emissiveIntensity:.15});
  const profile=id==='zen'||id==='mountain'
    ? [[0,0],[.053,0],[.065,.012],[.079,.062],[.069,.062],[.064,.043],[0,.043]]
    : id==='coast'||id==='lake'
      ? [[0,0],[.039,0],[.042,.012],[.038,.084],[.019,.107],[.019,.183],[.014,.183],[.014,.135],[0,.09]]
      : [[0,0],[.039,0],[.046,.006],[.057,.04],[.058,.064],[.05,.091],[.023,.12],[.021,.143],[.024,.147],[.018,.147],[.016,.128],[0,.095]];
  const x=-.43,y=.785,z=1.17;
  const rim=Math.max(...profile.map(point=>point[1]));
  mesh(geo(new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),40)),clay,x,y,z,parent);
  function oval(tip,size,material,angle=0){
    const piece=sphere(...tip,1,material,parent);
    piece.scale.set(...size);
    piece.rotation.z=angle;
  }
  if(id==='zen'||id==='mountain'){
    const bark=mat('#4b3424');
    const twig=geo(new THREE.IcosahedronGeometry(1,0));
    const random=localRandom(id==='zen'?71:44);
    oval([x,y+.053,z],[.072,.029,.071],foliage);
    const elbow=[x+.034,y+.161,z],tip=[x-.042,y+.269,z];
    segment([x,y+.062,z],elbow,.011,bark,parent);
    segment(elbow,tip,.009,bark,parent);
    for(const [i,dx] of [-.073,.096,-.026].entries()){
      const level=y+.204+.044*i,root=new THREE.Vector3(...elbow).lerp(new THREE.Vector3(...tip),i*.45);
      segment(root.toArray(),[x+dx,level,z],.005,bark,parent);
      for(let j=0;j<55;j++){
        const a=j*2.4,r=.068*Math.sqrt(j/55);
        const piece=mesh(twig,j%5===0?petal:foliage,x+dx+r*Math.cos(a),
          level+.019*(1-r/.068)+random()*.013,z+.69*r*Math.sin(a),parent);
        piece.scale.set(.014+random()*.009,.008+random()*.009,.014);
        piece.rotation.set(.42*random(),a,random()*.9-.45);
      }
    }
  }else{
    const reeds=id==='lake',broad=id==='coast';
    const geoLeaf=broad?geo(new THREE.SphereGeometry(1,7,5)):null;
    const stems=reeds?[-.098,-.061,-.018,.025,.053,.091]:[-.102,.014,.105];
    for(const [i,dx] of stems.entries()){
      const stem=[x,y+rim-.012,z];
      const h=(broad ? .294 : .35)+Math.sin(i*2.7)*.058+(reeds ? .068 : 0);
      const tip=[x+dx,y+h,z+.028*Math.cos(i*2.4)];
      segment(stem,tip,.0019,foliage,parent);
      if(reeds){
        oval(tip,[.008,.047,.008],petal,-dx*4.6);
        continue;
      }
      if(broad){
        // One curved frond with paired, tapering pinnae along the midrib.
        const direction=new THREE.Vector3(...tip).sub(new THREE.Vector3(...stem)).normalize();
        const base=new THREE.Vector3(...tip).addScaledVector(direction,-.086);
        const end=base.clone().addScaledVector(direction,.17);
        segment(tip,end.toArray(),.0016,foliage,parent);
        for(let j=1;j<=12;j++){
          const root=base.clone().lerp(end,j/13);
          const width=.037*Math.sin(j/13*Math.PI)**.65;
          for(const side of [-1,1]){
            const angle=side*.82-dx*6;
            const pin=mesh(geoLeaf,foliage,root.x-Math.sin(angle)*width*.42,
              root.y+Math.cos(angle)*width*.42,root.z,parent);
            pin.scale.set(.005,width*.63,.003);
            pin.rotation.z=angle;
          }
        }
        continue;
      }
      for(let j=0;j<5;j++){
        const t=.25+j*.13,sign=j%2?1:-1;
        const level=stem[1]+(tip[1]-stem[1])*t;
        oval([x+dx*t+sign*.017,level+.01,z+(tip[2]-z)*t],[.026,.008,.004],foliage,sign*.59);
      }
      for(let j=0;j<6;j++){
        const a=j*Math.PI/3,r=id==='garden' ? .018 : .011;
        oval([tip[0]+r*Math.cos(a),tip[1]+r*Math.sin(a),tip[2]],[r,.007,.009],petal,a);
      }
      sphere(...tip,.008,brass,parent);
    }
  }
}


export function addLivedDetails({room,deskGroup,barGroup,resources,materials}){
  const own=g=>{resources.add(g);return g;},mat=m=>{resources.add(m);return m;},up=new THREE.Vector3(0,1,0),board=own(new THREE.BoxGeometry(1,1,1));
  function box(x,y,z,w,h,d,material){const mesh=new THREE.Mesh(board,material);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);mesh.castShadow=mesh.receiveShadow=true;room.add(mesh);return mesh;}
  function lathe(profile,material,x,y,z){const g=own(new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),48)),mesh=new THREE.Mesh(g,material);mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=true;room.add(mesh);return mesh;}
  function tube(points,radius,material){const g=own(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),18,radius,6,false)),mesh=new THREE.Mesh(g,material);mesh.castShadow=mesh.receiveShadow=true;room.add(mesh);return mesh;}
  // The skirting and window sill meet actual wall and frame faces.
  box(-6.745,.075,.2,.035,.13,10.35,materials.wood);box(6.64,.065,.4,.035,.11,10.1,materials.wood);
  for(const [x,w] of [[-5.05,3.1],[-2.2,2.1],[2.2,2.1],[5.05,3.1]])box(x,.22,-4.415,w,.055,.13,materials.wood);
  // A pencil on the desk and a folded cloth at the bar.
  const pencil=tube([[2.94,1.084,-2.14],[3.10,1.084,-2.12]],.003,materials.wood);pencil.name='desk pencil';deskGroup.add(pencil);
  const beforeCloth=room.children.length;
  box(-4.45,1.145,-1.69,.32,.020,.24,materials.cloth);box(-4.45,1.158,-1.69,.31,.005,.12,materials.cloth);
  lathe([[0,0],[.062,0],[.068,.006],[.073,.15],[.07,.17],[.065,.17],[.063,.018],[0,.018]],materials.steel,-4.83,1.135,-1.74);
  tube([[-4.765,1.27,-1.74],[-4.72,1.28,-1.74],[-4.70,1.21,-1.74],[-4.77,1.18,-1.74]],.006,materials.steel);
  barGroup.add(...room.children.slice(beforeCloth));
  // A cat's water bowl sits on its mat, off the existing walking network.
  box(2.6,.012,4.3,.58,.008,.46,materials.cloth);
  const ceramic=mat(new THREE.MeshPhysicalMaterial({color:'#cbcbbf',roughness:.35,clearcoat:.2}));lathe([[0,0],[.10,0],[.125,.012],[.13,.052],[.118,.052],[.108,.016],[0,.016]],ceramic,2.6,.0166,4.3);
  const water=new THREE.Mesh(own(new THREE.CircleGeometry(.112,40)),mat(new THREE.MeshPhysicalMaterial({color:'#a8b5aa',roughness:.17,transparent:true,opacity:.72,envMapIntensity:.7})));water.rotation.x=-Math.PI/2;water.position.set(2.6,.052,4.3);water.receiveShadow=true;room.add(water);
  // A real floor plant: hollow pot, soil, curved stems, petioles and thin leaves.
  const pot=mat(new THREE.MeshStandardMaterial({color:'#a88265',roughness:.86})),soil=mat(new THREE.MeshStandardMaterial({color:'#40392e',roughness:1}));
  lathe([[.18,0],[.22,.04],[.29,.52],[.30,.55],[.265,.55],[.252,.49],[.19,.035]],pot,5.9,.008,-3.62);
  const soilMesh=new THREE.Mesh(own(new THREE.CircleGeometry(.253,40)),soil);soilMesh.rotation.x=-Math.PI/2;soilMesh.position.set(5.9,.49,-3.62);room.add(soilMesh);
  const leafGeo=own(new THREE.PlaneGeometry(1,1,6,14)),positions=leafGeo.attributes.position;for(let i=0;i<positions.count;i++){const t=positions.getY(i)+.5,s=positions.getX(i);positions.setXYZ(i,s*Math.sin(t*Math.PI)*.65,t,Math.sin(t*Math.PI)*(.10-Math.abs(s)*.14));}leafGeo.computeVertexNormals();
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const c=canvas.getContext('2d');c.fillStyle='#527744';c.fillRect(0,0,128,128);c.strokeStyle='#839861';c.lineWidth=1.5;c.beginPath();c.moveTo(64,128);c.lineTo(64,0);for(let y=15;y<118;y+=14){c.moveTo(64,y);c.lineTo(12,y+24);c.moveTo(64,y);c.lineTo(116,y+24);}c.stroke();const texture=own(new THREE.CanvasTexture(canvas));texture.colorSpace=THREE.SRGBColorSpace;
  const leafMaterial=mat(new THREE.MeshStandardMaterial({map:texture,color:'#d1dcc2',roughness:.67,side:THREE.DoubleSide,envMapIntensity:.16})),stem=mat(new THREE.MeshStandardMaterial({color:'#4e6340',roughness:.9})),random=localRandom(438);
  for(let i=0;i<12;i++){
    const angle=i*2.4,height=.45+random()*.65,out=.22+random()*.25,base=[5.9,.49,-3.62],end=[5.9+Math.cos(angle)*out,.49+height,-3.62+Math.sin(angle)*out];tube([base,[5.9+Math.cos(angle)*out*.15,.49+height*.65,-3.62+Math.sin(angle)*out*.15],end],.008,stem);
    for(let side of [-1,1]){const origin=new THREE.Vector3(...end),tip=origin.clone().add(new THREE.Vector3(Math.cos(angle+side*.4)*.13,.07,Math.sin(angle+side*.4)*.13));tube([origin.toArray(),tip.toArray()],.004,stem);const leaf=new THREE.Mesh(leafGeo,leafMaterial);leaf.position.copy(tip);leaf.quaternion.setFromUnitVectors(up,new THREE.Vector3(Math.cos(angle+side*.4)*.8,.35,Math.sin(angle+side*.4)*.8).normalize());leaf.scale.setScalar(.36+random()*.18);leaf.castShadow=leaf.receiveShadow=true;room.add(leaf);}
  }
}
