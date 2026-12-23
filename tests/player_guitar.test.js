const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const slice=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const fields=new Map();
const field=id=>{if(!fields.has(id))fields.set(id,{textContent:'',innerHTML:'',hidden:true,style:{}});return fields.get(id);};
let instrument='guitar';
const own={name:'C · own',frets:[-1,3,2,0,1,0],capo:2,barre:null,color:'#abcdef'};
const ownPiano={name:'Piano own',kind:'piano',notes:[48,52,55]};
const ctx={byId:field,esc:s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;'),customGripFor:s=>s===own.name?own:s===ownPiano.name?ownPiano:null,gripDiagram:g=>({frets:g.frets,baseFret:1,barre:null,capo:g.capo}),gripMidi:(f,c=0)=>f.flatMap((v,i)=>v<0?[]:[[40,45,50,55,59,64][i]+v+c]),pianoLabel:n=>'M'+n,pianoPreview:n=>'<p>Piano '+n.join(',')+'</p>',selectedStudioInstrument:()=>instrument,chordBg:()=>'',cpChords:[{chord:'Dmaj7'},{chord:'Bm7'},{chord:'Em7'},{chord:'A7'}],cpIndex:1,cpIsPlaying:true};
vm.createContext(ctx);
vm.runInContext(slice('const CHORD_DB =','// ===============================================\n// TRANSPOSE')+slice('const CHROMATIC_SHARP =','function transposeSong(')+slice('function getChordIntervals(','function getChordFrequencies(')+slice('const studioIsGuitar =','function nearestStudioSample(')+slice('function updateCpDisplay()','function updateCpCta()'),ctx);
const preview=field('cpPianoPreview');
for(const i of ['guitar','eguitar','guitarFinger','guitarNylon','guitarClean','guitarCrunch']){
  instrument=i;
  for(let n=1;n<=ctx.cpChords.length;n++){
    ctx.cpIndex=n;ctx.updateCpDisplay();
    const chord=ctx.cpChords[n-1].chord;
    assert.equal(preview.hidden,false);
    assert.match(preview.innerHTML,/class="cp-guitar-preview"/,chord+' must have a playable shape');
    assert.match(preview.innerHTML,new RegExp('Gitarrengriff '+chord));
    assert.match(preview.innerHTML,/<svg /);
    assert.equal(field('cpCurrentChord').textContent,chord);
  }
}
instrument='guitar';ctx.cpIndex=2;ctx.updateCpDisplay();assert.match(preview.innerHTML,/Gitarrengriff Bm7/);
assert.match(preview.innerHTML,/<rect x="[^"]+" y="[^"]+" width="[^"]+" height="12" rx="6"/);
assert.match(ctx.guitarPlayerPreview(own.name,'eguitar'),/Kapo 2/);
assert.match(ctx.guitarPlayerPreview(ownPiano.name,'guitar'),/Kein passender Gitarrengriff/);
assert.match(ctx.guitarPlayerPreview('C/E','guitar'),/Kein passender Gitarrengriff/);
instrument='piano';ctx.updateCpDisplay();assert.match(preview.innerHTML,/Piano /);
for(const i of ['epiano','pianoWarm','pianoBright']){instrument=i;ctx.updateCpDisplay();assert.match(preview.innerHTML,/Piano /);}
instrument='synth';ctx.updateCpDisplay();assert.equal(preview.hidden,true);assert.equal(preview.innerHTML,'');
instrument='guitar';ctx.cpIsPlaying=false;ctx.updateCpDisplay();assert.equal(preview.hidden,true);assert.equal(preview.innerHTML,'');
assert.match(html,/function setInstrument\(v\)[^\n]+updateCpDisplay\(\)/);
assert.match(html,/function playCpAt\(i\)[\s\S]*?updateCpDisplay\(\)/);
assert.match(html,/container.innerHTML = data \? guitarDiagramMarkup\(data,chordName\)/);
console.log('Chord player: guitar/electric shapes for Dmaj7, Bm7, Em7, A7; previous chord, barre, capo, missing/custom piano shape, instrument switch, reset.');
