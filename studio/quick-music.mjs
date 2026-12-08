// Estimate a cut grid from energy transients in a decoded local AudioBuffer.
// The advanced Sound Lab remains the reference for detailed audio measurements.
export function quickPulse(buffer) {
  const windowSize=Math.max(1,Math.round(buffer.sampleRate*.02));
  const channels=Array.from({length:Math.min(buffer.numberOfChannels,2)},(_,i)=>buffer.getChannelData(i));
  const values=[];
  let previous=0;
  let maximum=0;
  for(let offset=0;offset<buffer.length;offset+=windowSize) {
    let energy=0;
    for(let i=offset;i<Math.min(buffer.length,offset+windowSize);i+=4)for(const track of channels)energy+=track[i]**2;
    const power=Math.sqrt(energy/(windowSize*.25*channels.length));
    const onset=Math.max(0,power-previous*.8);
    values.push(onset);
    maximum=Math.max(maximum,onset);
    previous=power;
  }
  const peaks=[];
  for(let i=2;i<values.length-2;i++){
    if(values[i]<Math.max(.018,maximum*.28)||values[i]<values[i-1]||values[i]<=values[i+1])continue;
    if(!peaks.length||i-peaks.at(-1)>13)peaks.push(i);
    else if(values[i]>values[peaks.at(-1)])peaks[peaks.length-1]=i;
  }
  const spacings=peaks.slice(1).map((peak,i)=>peak-peaks[i]).sort((a,b)=>a-b);
  const center=spacings.length?spacings[Math.floor(spacings.length/2)]:0;
  const regular=spacings.length>5&&spacings.filter(value=>Math.abs(value-center)<3).length/spacings.length>.62;
  return {version:1,duration:buffer.duration,beats:regular?peaks.map(peak=>peak*windowSize/buffer.sampleRate):[]};
}
