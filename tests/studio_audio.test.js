const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname,'../audio/sample-manifest.json'),'utf8'));
const slice = (a,b) => html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const sources=[], amps=[], filters=[], messages=[], requests=[];
let fetchMode='success', pending=[];
class Param {
  constructor(){this.value=0;}
  setValueAtTime(v){this.value=v;}
  linearRampToValueAtTime(v){this.value=v;}
  exponentialRampToValueAtTime(v){this.value=v;}
  setTargetAtTime(v){this.value=v;}
  cancelScheduledValues(){}
  cancelAndHoldAtTime(){}
}
function node(kind='node'){
  const n={kind,connect(){},disconnect(){},start(t){this.started=t;sources.push(this);},stop(t){this.stopped=t;}};
  for(const key of ['gain','frequency','Q','threshold','knee','ratio','attack','release','playbackRate'])n[key]=new Param();
  return n;
}
const audio={currentTime:0,sampleRate:1000,destination:node(),createGain:()=>node(),createDynamicsCompressor:()=>node(),createConvolver:()=>node(),createBiquadFilter(){const n=node();filters.push(n);return n;},
  createWaveShaper(){const n=node();amps.push(n);return n;},
  createBuffer:(channels,length)=>({getChannelData:()=>new Float32Array(length)}),createBufferSource:()=>node('sample'),createOscillator:()=>node('model'),
  decodeAudioData(bytes,ok){ok({duration:5});}};
const ctx={AbortController,URL,setTimeout,clearTimeout,toast:s=>messages.push(s),getAudioCtx:()=>audio,
  INSTRUMENTS:{piano:'Piano',pianoWarm:'Warm',pianoBright:'Bright',guitar:'Acoustic',guitarFinger:'Picked',guitarNylon:'Nylon',guitarClean:'Clean',guitarCrunch:'Crunch',eguitar:'Electric',epiano:'Electric Piano',synth:'Synth',xylophone:'Xylophone'},
  lookupChordDiagram:c=>c==='C'?{frets:[-1,3,2,0,1,0]}:null,
  document:{baseURI:'https://example.test/songchord/',getElementById:()=>null,createElement:()=>({style:{}}),body:{appendChild(){}}},
  fetch(url){
    const p=new URL(url).pathname.replace('/songchord/','');requests.push(p);
    assert.ok(manifest.files.some(f=>f.path===p),'sample exists in manifest: '+p);
    const response={ok:true,arrayBuffer:async()=>new ArrayBuffer(4)};
    if(fetchMode==='fail')return Promise.reject(new Error('offline'));
    if(fetchMode==='defer')return new Promise(resolve=>pending.push(()=>resolve(response)));
    return Promise.resolve(response);
  }};
vm.createContext(ctx);
vm.runInContext(slice('const CHROMATIC_SHARP =','function transposeSong(')+slice('function getChordIntervals(','function getChordFrequencies(')+slice('// ===== Studio audio:','// Collect all chords'),ctx);
(async()=>{
  assert.deepEqual(Array.from(ctx.studioVoicing('C','guitar')),[48,52,55,60,64]);
  assert.equal(ctx.studioVoicing('C/E','piano')[0],40);
  assert.ok(ctx.studioVoicing('G7(b9)','piano').includes(68));
  assert.equal(manifest.files.length,46);
  assert.equal(ctx.nearestStudioSample('piano',51).file,'Ds3');
  assert.equal(ctx.nearestStudioSample('pianoWarm',57).file,'A3');
  assert.equal(ctx.nearestStudioSample('pianoBright',69).file,'A4');
  assert.equal(ctx.nearestStudioSample('guitarNylon',40).folder,'guitar-nylon');
  for(const name of ['guitar','guitarFinger','guitarNylon','guitarClean','guitarCrunch','eguitar']){
    assert.deepEqual(Array.from(ctx.studioVoicing('C',name)),[48,52,55,60,64]);
  }
  assert.equal(await ctx.playStudioChord('C','guitar',0.5,'jam'),true);
  assert.equal(sources.length,5);
  assert.ok(sources.every(s=>s.kind==='sample'));
  assert.ok(sources[1].started>sources[0].started);
  ctx.stopStudioChannel('jam');
  assert.ok(sources.every(s=>s.stopped===0),'cancel scheduled notes immediately');
  const before=requests.length;
  assert.equal(await ctx.playStudioChord('C','guitar',0.5,'jam'),true);
  assert.equal(requests.length,before,'decoded audio cached');
  ctx.stopStudioChannel('jam');
  const old=sources.length;
  fetchMode='defer';
  const deferred=ctx.playStudioChord('C','eguitar',1,'jam');
  ctx.stopStudioChannel('jam');
  pending.forEach(resolve=>resolve());pending=[];
  assert.equal(await deferred,false);
  assert.equal(sources.length,old,'no late notes after stop');
  assert.equal(messages.length,0);
  fetchMode='success';
  assert.equal(await ctx.playStudioChord('C','eguitar',1,'jam'),true);
  assert.ok(amps.some(n=>n.oversample==='4x'));
  const countBeforeClean=amps.length;
  assert.equal(await ctx.playStudioChord('C','guitarClean',0.5,'jam'),true);
  assert.equal(amps.length,countBeforeClean);
  assert.ok(filters.some(n=>n.type==='lowpass'&&n.frequency.value===7200));
  assert.equal(await ctx.playStudioChord('C','guitarCrunch',0.5,'jam'),true);
  assert.equal(amps.length,countBeforeClean+1);
  assert.ok(filters.some(n=>n.frequency.value===4850));
  const nStart=sources.length;
  assert.equal(await ctx.playStudioChord('C','guitarFinger',0.5,'jam'),true);
  assert.ok(sources[nStart+1].started-sources[nStart].started>0.04);
  assert.equal(await ctx.playStudioChord('C','guitarNylon',0.5,'jam'),true);
  assert.ok(requests.some(p=>p.startsWith('audio/guitar-nylon/')));
  assert.equal(await ctx.playStudioChord('C','pianoWarm',0.5,'jam'),true);
  assert.ok(filters.some(n=>n.type==='highshelf'&&n.gain.value===-3));
  assert.equal(await ctx.playStudioChord('C','pianoBright',0.5,'jam'),true);
  assert.ok(filters.some(n=>n.type==='highshelf'&&n.gain.value===4));
  const networkCount=requests.length;
  assert.equal(await ctx.playStudioChord('Am','epiano',1,'song'),true);
  assert.equal(requests.length,networkCount,'models do not fetch recordings');
  ctx.stopStudioChannel('song');ctx.stopStudioChannel('jam');
  fetchMode='fail';
  assert.equal(await ctx.playStudioNotes([84],'piano',1,'preview'),true);
  assert.ok(messages.some(m=>m.includes('Ersatzklang')));
  ctx.stopStudioChannel('preview');
  console.log('Studio audio: guitar voicing, slash bass, altered chords, sample cache, strum, overdrive, asynchronous cancellation, fallback.');
})().catch(err=>{console.error(err);process.exitCode=1;});
