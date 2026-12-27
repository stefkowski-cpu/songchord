const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const slice=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const fields=new Map();
const field=id=>{if(!fields.has(id))fields.set(id,{textContent:'',innerHTML:'',hidden:true,style:{}});return fields.get(id);};
let instrument='guitar';
const own={name:'C · own',frets:[-1,3,2,0,1,0],capo:2,barre:null,color:'#abcdef'};
const ownPiano={name:'Piano own',kind:'piano',notes:[48,52,55]};
const ctx={byId:field,esc:s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;'),customGripFor:s=>s===own.name?own:s===ownPiano.name?ownPiano:null,gripDiagram:g=>({frets:g.frets,baseFret:1,barre:null,capo:g.capo}),gripMidi:(f,c=0)=>f.flatMap((v,i)=>v<0?[]:[[40,45,50,55,59,64][i]+v+c]),pianoLabel:n=>'M'+n,pianoPreview:n=>'<p>Piano '+n.join(',')+'</p>',selectedStudioInstrument:()=>instrument,chordBg:()=>'',playerDiagram:true,playerDiagramKind:'auto',cpChords:[{chord:'Dmaj7'},{chord:'Bm7'},{chord:'Em7'},{chord:'A7'}],cpIndex:1,cpIsPlaying:true};
vm.createContext(ctx);
vm.runInContext(slice('const CHORD_DB =','// ===============================================\n// TRANSPOSE')+slice('const CHROMATIC_SHARP =','function transposeSong(')+slice('function getChordIntervals(','// ===== Studio audio:')+slice('const studioIsGuitar =','function nearestStudioSample(')+slice('function guitarPlayerShape(','function playerPianoNotes(')+slice('const playerDiagramType =','function applyPlayerLayout('),ctx);
for(const i of ['guitar','eguitar','guitarFinger','guitarNylon','guitarClean','guitarCrunch']){
  instrument=i;
  assert.equal(vm.runInContext('playerDiagramType()',ctx),'guitar');
  for(const {chord} of ctx.cpChords){
    const out=ctx.playerGuitar(chord);
    assert.match(out,/<svg class="pl-guitar"/,chord+' must have a playable shape');
    assert.match(out,new RegExp('Gitarrengriff '+chord));
  }
}
instrument='guitar';
assert.match(ctx.playerGuitar('Bm7'),/<path class="bar" d="M[\d.]+ [\d.]+H[\d.]+"/);
assert.match(ctx.playerGuitar(own.name),/Kapo 2/);
assert.match(ctx.playerGuitar(ownPiano.name),/Kein passender Gitarrengriff/);
assert.match(ctx.playerGuitar('C/E'),/Kein passender Gitarrengriff/);
// Automatik folgt dem Instrument, die feste Griffbild-Art nicht
for(const i of ['piano','epiano','pianoWarm','pianoBright','synth','xylophone']){instrument=i;assert.equal(vm.runInContext('playerDiagramType()',ctx),'piano');}
ctx.playerDiagramKind='guitar';assert.equal(vm.runInContext('playerDiagramType()',ctx),'guitar');assert.match(ctx.playerGuitar('Em7'),/<svg class="pl-guitar"/,'guitar shape with piano sound');
ctx.playerDiagram=false;assert.equal(vm.runInContext('playerDiagramType()',ctx),'off');
assert.match(html,/function setInstrument\(v\)[^]{0,900}relayoutPlayer\(\)/);
// Wechsel zwischen Gitarre und Tasten stellt ein fest gewaehltes Griffbild zurueck auf Automatisch
assert.match(html,/studioIsGuitar\(v\) !== studioIsGuitar\(selectedStudioInstrument\(\)\)[^\n]+playerDiagramKind = 'auto'/);
assert.match(html,/function playCpAt\(i, at\)[\s\S]*?renderPlayer\(\)/);
assert.match(html,/container.innerHTML = data \? guitarDiagramMarkup\(data,chordName\)/);
console.log('Player guitar shapes: Dmaj7, Bm7, Em7, A7, barre, capo, missing/custom piano shape, instrument and diagram kind.');
