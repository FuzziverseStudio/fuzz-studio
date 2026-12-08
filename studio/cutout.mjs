const maxPixels = 2_000_000;

export function edgeCutout(input, width, height, tolerance = 36) {
  const size = width * height;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 4 || height < 4 ||
      size > maxPixels || input.length !== size * 4 || !Number.isFinite(tolerance) || tolerance < 10 || tolerance > 100) {
    throw new Error('Das Bild oder die Stärke für die Freistellung ist ungültig.');
  }
  const pixels = new Uint8ClampedArray(input);
  const corners = new Map();
  const patch = Math.max(2, Math.floor(Math.min(width,height) * .06));
  for (const [left,top] of [[0,0],[width-patch,0],[0,height-patch],[width-patch,height-patch]]) {
    for (let y=top; y<top+patch; y++) for (let x=left; x<left+patch; x++) {
      const i=(y*width+x)*4;
      if (pixels[i+3]<64) continue;
      const r=pixels[i], g=pixels[i+1], b=pixels[i+2];
      const key=(Math.floor(r/24)*12+Math.floor(g/24))*12+Math.floor(b/24);
      const group=corners.get(key) ?? [0,0,0,0];
      group[0]+=r;group[1]+=g;group[2]+=b;group[3]++;
      corners.set(key,group);
    }
  }
  const groups=[...corners.values()].sort((a,b)=>b[3]-a[3]);
  const dominant=groups[0];
  const count=groups.reduce((sum,value)=>sum+value[3],0);
  if (!dominant || dominant[3]<count*.31) throw new Error('Kein gleichmäßiger Hintergrund in den Bildecken gefunden.');
  const bg=dominant.slice(0,3).map(sum=>sum/dominant[3]);
  const distance = index => {
    const i=index*4;
    return (pixels[i]-bg[0])**2+(pixels[i+1]-bg[1])**2+(pixels[i+2]-bg[2])**2;
  };
  const mask=new Uint8Array(size);
  const queue=new Int32Array(size);
  const threshold=tolerance*tolerance;
  let head=0,end=0,removed=0;
  function enqueue(index) {
    if (mask[index]) return;
    if (pixels[index*4+3]>35 && distance(index)>threshold) return;
    mask[index]=1;queue[end++]=index;
  }
  for(let x=0;x<width;x++){enqueue(x);enqueue((height-1)*width+x);}
  for(let y=1;y<height-1;y++){enqueue(y*width);enqueue(y*width+width-1);}
  while (head<end) {
    const i=queue[head++],x=i%width;
    if(pixels[i*4+3]) removed++;
    pixels[i*4+3]=0;
    if(x>0) enqueue(i-1);
    if(x+1<width) enqueue(i+1);
    if(i>=width) enqueue(i-width);
    if(i+width<size) enqueue(i+width);
  }
  let remaining=0;
  for(let i=0;i<size;i++) {
    if(mask[i] || !pixels[i*4+3]) continue;
    remaining++;
    const close=(i%width>0&&mask[i-1])||(i%width+1<width&&mask[i+1])||
      (i>=width&&mask[i-width])||(i+width<size&&mask[i+width]);
    if(close) {
      const fade=Math.min(1,Math.max(.18,(Math.sqrt(distance(i))-tolerance)/(tolerance*.6)));
      pixels[i*4+3]=Math.round(pixels[i*4+3]*fade);
    }
  }
  if(removed<size*.012 || remaining<size*.008) throw new Error('Motiv und Hintergrund konnten hier nicht zuverlässig getrennt werden.');
  return {pixels,removed,remaining,width,height};
}

export async function makeCutout(file,tolerance) {
  if(!file?.type.startsWith('image/') || file.size>20*1024*1024) throw new Error('Wähle ein Bild bis 20 MB.');
  const url=URL.createObjectURL(file);
  try {
    const image=new Image();
    image.src=url;
    await image.decode();
    const scale=Math.min(1,Math.sqrt(maxPixels/(image.naturalWidth*image.naturalHeight)));
    const canvas=document.createElement('canvas');
    canvas.width=Math.floor(image.naturalWidth*scale);
    canvas.height=Math.floor(image.naturalHeight*scale);
    const context=canvas.getContext('2d',{willReadFrequently:true});
    context.drawImage(image,0,0,canvas.width,canvas.height);
    const source=context.getImageData(0,0,canvas.width,canvas.height);
    const result=edgeCutout(source.data,canvas.width,canvas.height,tolerance);
    context.putImageData(new ImageData(result.pixels,canvas.width,canvas.height),0,0);
    const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!png) throw new Error('Freigestellte PNG konnte nicht gespeichert werden.');
    return {file:new File([png], file.name.replace(/\.[^.]+$/,'')+'-freigestellt.png',{type:'image/png'}),
      width:canvas.width,height:canvas.height,removed:result.removed};
  } finally { URL.revokeObjectURL(url); }
}
