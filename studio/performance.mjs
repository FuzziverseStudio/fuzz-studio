const emotions = {
  neutral: [0,0,0], happy: [-.13,.3,.2], worried: [.18,-.12,-.2], emphatic: [-.08,.12,.65],
};
const types=['nod','tilt','emphasis'];

export function validatePerformance(config,path) {
  const valid=message=>{throw new Error(`${path}: ${message}`);};
  if(!config || typeof config!=='object' || Array.isArray(config)
    || !Object.hasOwn(emotions,config.emotion??'neutral')
    || (config.smoothMouth!==undefined&&typeof config.smoothMouth!=='boolean')) valid('ungültiges Mimikprofil');
  if(config.cues===undefined) return;
  if(!Array.isArray(config.cues)||config.cues.length>32)valid('bis zu 32 Gesten erwartet');
  for(const cue of config.cues) {
    if(!cue||!types.includes(cue.type)||!Number.isFinite(cue.start)||!Number.isFinite(cue.end)
      || cue.start<0||cue.end>60||cue.end<=cue.start||!Number.isFinite(cue.intensity)||cue.intensity<0||cue.intensity>1) {
      valid('ungültige Gestenzeit oder Stärke');
    }
  }
}

export function actingPose(time,config) {
  if(!config) return {head:0,brows:0,lift:0,turn:0};
  const mood=emotions[config.emotion??'neutral'];
  let head=mood[0]*.15, brows=mood[1], lift=.014*mood[2],turn=.3*mood[2];
  for(const cue of config.cues??[]) {
    if(time<=cue.start||time>=cue.end)continue;
    const phase=(time-cue.start)/(cue.end-cue.start);
    const envelope=Math.sin(Math.PI*phase)*cue.intensity;
    if(cue.type==='nod')head+=Math.sin(phase*Math.PI*2)*envelope*.16;
    if(cue.type==='tilt')head+=envelope*.21;
    if(cue.type==='emphasis'){brows+=envelope*.47;lift+=envelope*.073;turn+=envelope*.64;}
  }
  return {head,brows,lift,turn};
}

export function blendMouth(time,cues,shapes,fallback,smoothing) {
  const active=cues?.findIndex(cue=>time>=cue.start&&time<cue.end)??-1;
  if(active<0)return fallback;
  const cue=cues[active], target=shapes[cue.shape];
  if(!smoothing)return target;
  const previous=cues[active-1];
  const next=cues[active+1];
  const connectedBefore=previous?.end===cue.start;
  const connectedAfter=next?.start===cue.end;
  const before=connectedBefore?shapes[previous.shape]:fallback;
  const after=connectedAfter?shapes[next.shape]:fallback;
  const ramp=Math.min(.045,(cue.end-cue.start)/3);
  const from=time-cue.start,to=cue.end-time;
  if(from<ramp)return target.map((value,i)=>value+(before[i]-value)*(1-from/ramp)*(connectedBefore ? .5 : 1));
  if(to<ramp)return target.map((value,i)=>value+(after[i]-value)*(1-to/ramp)*(connectedAfter ? .5 : 1));
  return target;
}
