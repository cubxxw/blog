// Refract a shallow wave field into a small light map. Several rays reaching
// the same pixel form a bright caustic. Prepare once on the way to the door,
// never while building the room or drawing a frame.
export function paintUnderwater(water){
  if(water.querySelector('canvas'))return;
  const layer=name=>{
    const canvas=document.createElement('canvas');
    canvas.className=name;
    canvas.width=768;canvas.height=256;
    water.prepend(canvas);
    return canvas.getContext('2d');
  };
  const surface=layer('space-water-light');
  if(!surface)return;
  const w=surface.canvas.width,h=surface.canvas.height,light=new Uint8Array(w*h);
  const image=surface.createImageData(w,h);
  for(let y=-12;y<h+12;y++)for(let x=-12;x<w+12;x++){
    const a=x*.07+y*.12,b=x*.126-y*.061,c=x*.049-y*.158;
    const u=Math.round(x+6*Math.sin(a)+4*Math.cos(b)+1.8*Math.sin(c));
    const v=Math.round(y+5*Math.sin(a)-2*Math.cos(b)-5*Math.sin(c));
    if(u>=0&&u<w&&v>=0&&v<h)light[v*w+u]++;
  }
  for(let i=0;i<light.length;i++){
    const offset=i*4;
    image.data[offset]=183;image.data[offset+1]=255;image.data[offset+2]=243;
    image.data[offset+3]=Math.min(235,light[i]*28);
  }
  surface.putImageData(image,0,0);

  // A school with the folded silhouette of the little fish over the step.
  const school=layer('space-water-school');
  if(!school)return;
  const outline=new Path2D('M 24 0 Q 12 -11 1 -8 L -5 -12 L -4 -7 L -15 -1 L -24 -7 L -21 0 L -24 6 L -15 1 Q -5 8 8 6 Z');
  const fin=new Path2D('M 13 4 L -4 -2 L 2 10 Z');
  for(let i=0;i<18;i++){
    school.save();
    const t=i/18,size=.23+.45*((i*17)%11)/11;
    school.translate(42+t*417,92+Math.cos(i*2.4)*26+Math.sin(i*1.73)*21-t*32);
    school.rotate(-.12+Math.sin(i*4)*.14);
    school.scale(size,size);
    school.fillStyle=`rgba(3,47,62,${size*.9})`;
    school.fill(outline);school.fill(fin);
    school.restore();
  }
  for(let i=0;i<350;i++){
    school.fillStyle=`rgba(208,250,236,${.06+.28*((i*23)%13)/13})`;
    school.beginPath();
    school.arc(384+383*Math.sin(i*91.4),128+127*Math.cos(i*175.6),.22+i%7*.07,0,2*Math.PI);
    school.fill();
  }
}
