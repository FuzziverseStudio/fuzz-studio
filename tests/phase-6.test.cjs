const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFile}=require('node:fs/promises');
const {join}=require('node:path');

test('Freistellung hängt vom Rand ab und erhält eingeschlossene gleichfarbige Pixel',async()=>{
  const {edgeCutout}=await import('../studio/cutout.mjs');
  const w=30,h=30;
  const pixels=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const inside=x>=8&&x<22&&y>=8&&y<22;
    const hole=x>=13&&x<17&&y>=13&&y<17;
    pixels.set(inside&&!hole?[239,40,40,255]:[0,182,0,255],(y*w+x)*4);
  }
  const out=edgeCutout(pixels,w,h);
  assert.equal(out.removed,704);
  assert.equal(out.pixels[3],0);
  assert.equal(out.pixels[(15*w+15)*4+3],255);
  assert.equal(pixels[3],255);
  const flat=new Uint8ClampedArray(w*h*4).fill(255);
  assert.throws(()=>edgeCutout(flat,w,h),/nicht zuverlässig/);
});

test('Optionales Langprofil wird validiert und bleibt auf 480p Musikvideos begrenzt',async()=>{
  const {makeMusicJob}=await import('../studio/vision.mjs');
  const {prepareJob,writeJob}=await import('../studio/bridge.mjs');
  const input={version:1,duration:245,beats:[12,24,36]};
  const raw=makeMusicJob(input,{duration:220,media:'song.wav',resolution:1080});
  assert.equal(raw.export.resolution,480);
  assert.equal(raw.longMusic,true);
  assert.equal(prepareJob(writeJob(prepareJob(raw))).longMusic,true);
  assert.throws(()=>prepareJob({...raw,longMusic:false}),/Gesamtdauer/);
  assert.throws(()=>prepareJob({...raw,export:{...raw.export,resolution:720}}),/480p/);
  assert.throws(()=>prepareJob({...raw,audio:[{...raw.audio[0],role:'voice'}]}),/Musikdatei/);
  assert.throws(()=>makeMusicJob(input,{duration:245,media:'song.wav'}),/240/);
});

test('Mimik, weiche Mundformwechsel und Herkunftsfilter',async()=>{
  const {actingPose,blendMouth,validatePerformance}=await import('../studio/performance.mjs');
  const cfg={emotion:'happy',smoothMouth:true,cues:[{type:'emphasis',start:1,end:3,intensity:.8}]};
  validatePerformance(cfg,'Figur');
  assert.ok(actingPose(2,cfg).lift>actingPose(0,cfg).lift);
  assert.throws(()=>validatePerformance({emotion:'angry-unknown'},'Figur'),/ungültiges Mimikprofil/);
  const shapes={open:[1,2.2],closed:[1.15,.55]};
  const cues=[{start:0,end:.3,shape:'open'},{start:.3,end:.6,shape:'closed'}];
  const a=blendMouth(.29999,cues,shapes,[1,1],true),b=blendMouth(.30001,cues,shapes,[1,1],true);
  assert.ok(Math.abs(a[1]-b[1])<.01);
  const {validAmbient}=await import('../studio/asset-catalog.mjs');
  const data=JSON.parse(await readFile(join(__dirname,'../studio/ambient-catalog.json')));
  assert.ok(data.assets.length>10);
  assert.ok(data.assets.every(validAmbient));
  assert.equal(validAmbient({...data.assets[0],source:'https://ambientcg.com.example.org/a/Wood099'}),false);
  assert.equal(validAmbient({...data.assets[0],original:'javascript:void(0)'}),false);
});
