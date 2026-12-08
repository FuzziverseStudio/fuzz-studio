const assert = require('node:assert/strict');
const { test } = require('node:test');

test('SRT und VTT round trip, fehlerhafte Cues und keine erfundenen Lyrics', async () => {
  const { readCaptions,writeCaptions } = await import('../studio/captions.mjs');
  const cues = readCaptions('1\r\n00:00:00,800 --> 00:00:02,200\r\n<i>Light the skyline.</i>\r\n');
  assert.deepEqual(cues,[{start:.8,end:2.2,text:'Light the skyline.'}]);
  for (const kind of ['srt','vtt']) assert.deepEqual(readCaptions(writeCaptions(cues,kind)),cues);
  assert.throws(() => readCaptions('1\n00:00:03,000 --> 00:00:02,000\nGleich.'),/Zeitfenster/);
  assert.throws(() => readCaptions('1\n00:00:61,000 --> 00:01:02,000\nKurz.'),/Zeitcode/);
  assert.deepEqual(readCaptions('WEBVTT\n\nNOTE not a cue\n'),[]);
});

test('Beat-Schnitt, Audioausschnitt, Projektvarianten und zwei Rigs über Serialisierung', async () => {
  const { makeMusicJob } = await import('../studio/vision.mjs');
  const { prepareJob,writeJob } = await import('../studio/bridge.mjs');
  const { mediaNames } = await import('../studio/project.mjs');
  const { audioWindow } = await import('../studio/mix.mjs');
  const analysis={version:1,duration:132,beats:[17.2,29.3,41.1,53.05]};
  const raw=makeMusicJob(analysis,{media:'song.wav',start:5,duration:125,format:'1:1',captions:[{start:4.7,end:6,text:'Line'}]});
  assert.equal(raw.scenes[0].duration,12.2);
  assert.equal(raw.audio[0].sourceOffset,5);
  assert.equal(raw.subtitles[0].start,0);
  assert.equal(Math.round(raw.scenes.reduce((n,shot)=>n+shot.duration,0)*1000),125000);
  const rig={profile:'Fuzzy',x:.1,y:.3,size:.4,intensity:.3,parts:{head:'test-fuzzy.png'}};
  raw.characters={one:rig,two:{...rig,x:.9,profile:'Nyx',parts:{head:'test-nyx.png'}}};
  raw.scenes[0].cast=['one','two'];
  const model=prepareJob(raw);
  assert.equal(model.scenes[0].rigs.length,2);
  assert.deepEqual([...mediaNames(model)],['test-fuzzy.png','test-nyx.png','song.wav']);
  assert.deepEqual(prepareJob(writeJob(model)),model);
  assert.deepEqual(audioWindow({ duration:40 },{ media:'song.wav',sourceOffset:5 }),{offset:5,duration:35,boost:1});
  assert.throws(() => audioWindow({ duration:5 },{ media:'song.wav',sourceOffset:5 }),/endet/);
  assert.throws(() => makeMusicJob(analysis,{media:'song.wav',start:109,duration:25}),/Audiobereich/);
});

test('Rhubarb-Zeiten, Lizenzfilter und vertrauenswürdige Wikimedia-URLs', async () => {
  const { mapLipCues } = await import('../scripts/open-fuzz/lip-cues.mjs');
  const { inspectCommons } = await import('../scripts/open-fuzz/commons.mjs');
  assert.deepEqual(mapLipCues({mouthCues:[{start:0,end:.2,value:'C'},{start:.2,end:.5,value:'D'}]},1),
    [{start:1,end:1.5,shape:'open'}]);
  assert.throws(() => mapLipCues({mouthCues:[{start:0,end:1,value:'<script>'}]}),/Mundform-Cue/);
  const page={pageid:123,title:'File:Demo.jpg',imageinfo:[{
    width:120,height:90,mime:'image/jpeg',size:5000,url:'https://upload.wikimedia.org/wikipedia/commons/a/a0/Demo.jpg?utm=one',
    extmetadata:{Artist:{value:'<b>Artist</b>'},LicenseUrl:{value:'http://creativecommons.org/publicdomain/zero/1.0/deed.en'}},
  }]};
  const asset=inspectCommons(page);
  assert.equal(asset.license,'CC0-1.0');
  assert.equal(asset.author,'Artist');
  assert.equal(new URL(asset.original).search,'');
  page.imageinfo[0].extmetadata.LicenseUrl.value='https://creativecommons.org/licenses/by/4.0/';
  assert.equal(inspectCommons(page).attributionRequired,true);
  page.imageinfo[0].extmetadata.LicenseUrl.value='https://creativecommons.org/licenses/by-nc/4.0/';
  assert.equal(inspectCommons(page),null);
  page.imageinfo[0].extmetadata.LicenseUrl.value='https://creativecommons.org/licenses/by/4.0/';
  page.imageinfo[0].extmetadata.Restrictions={value:'Privacy'};
  assert.equal(inspectCommons(page),null);
  delete page.imageinfo[0].extmetadata.Restrictions;
  page.imageinfo[0].url='https://upload.wikimedia.org.example.com/wikipedia/commons/demo.jpg';
  assert.equal(inspectCommons(page),null);
});
