// Gemeinsame Regeln beider Apps: dieselbe Datei liegt in SongChord und RubiChord
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const slice=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i,'missing '+a);return html.slice(i,j);},fn=a=>slice(a,'\n}\n')+'\n}\n';
let n=0;const ctx={uid:()=>'neu'+(++n)};vm.createContext(ctx);
vm.runInContext(slice('const CREDIT_FIELDS=','let creditSongId=')+slice('const CAPO_MAX','const notedCapo')+slice('// Zwei Fassungen sind nur gleich','// Erst alles pruefen')+fn('function replaceSong(')+slice('const BPM_MIN','const CHORD_EVERY')+slice('const CHORD_EVERY','\n')+'\nconst clamp=(v,a,b)=>Math.max(a,Math.min(b,v));'+fn('function beatsPerChord(')+fn('function everyOptions(')+fn('function tempoOf(')+fn('function chordSecOf('),ctx);
const run=s=>vm.runInContext(s,ctx),json=s=>JSON.parse(run('JSON.stringify('+s+')'));
const song=(o={},sec={})=>({id:'a',title:'T',key:'C',sections:[{id:'s',type:'Verse',label:'V',lines:[{id:'l',text:'x',chords:[{id:'c',chord:'C',charIndex:0}]}],_spacerChords:{},...sec}],...o});
const same=(x,y)=>{ctx.x=x;ctx.y=y;return run('songContent(x)===songContent(y)');};
// Nur Kennungen, Datum und Verlauf duerfen sich unterscheiden
assert(same(song(),song({id:'b',createdAt:'2026',history:[1],folderIds:['f'],meter:'4/4',bpm:null,artist:''})));
for(const o of [{title:'U'},{artist:'B'},{key:'D'},{bpm:90},{meter:'3/4'},{chordEvery:'2'},{notes:'n'},{capo:2},{credits:{music:'M',rights:'own'}},{image:'data:x'},{customGrips:[{name:'C'}]}])assert(!same(song(),song(o)),JSON.stringify(o));
for(const s of [{label:'W'},{type:'Chorus'},{_spacerChords:{__post0:[{id:'z',chord:'G',charIndex:0}]}},{lines:[]}])assert(!same(song(),song({},s)),JSON.stringify(s));
assert(same(song({credits:{rights:'own',music:'M'}}),song({credits:{music:'M',rights:'own'}})));
// Doppelte Kennung: gleich einmal, verschieden beide
ctx.list=[song({title:'1'}),song({title:'2'}),song({title:'1'})];const u=json('uniqueSongs(list)');assert.deepEqual(u.map(s=>s.title),['1','2']);assert.notEqual(u[0].id,u[1].id);
// Ersetzen laesst nichts Altes stehen, ausser den eigenen Ordnern
ctx.e=song({credits:{music:'Alt'},meter:'3/4',folderIds:['f'],folderId:'f'});ctx.i=song({id:'z',title:'Neu'});run('replaceSong(e,i)');const e=json('e');assert.equal(e.id,'a');assert.equal(e.title,'Neu');assert.equal(e.credits,undefined);assert.equal(e.meter,undefined);assert.deepEqual(e.folderIds,['f']);
// Takt und Tempo
assert.equal(run('chordSecOf({meter:"2/4",bpm:100})'),1.2);assert.equal(run('chordSecOf({meter:"4/4",bpm:100})'),2.4);assert.deepEqual(json('everyOptions("2/4").map(x=>x[0])'),['beat','1','2','4']);
assert.deepEqual(json('[BPM_MIN,BPM_MAX]'),[20,300]);assert.match(html,/id="plTempo" min="20" max="300"/);assert.match(html,/id="songBpmInput"[^>]*min="20" max="300"/);
console.log('Gemeinsame Regeln: Vergleich, doppelte Kennungen, Ersetzen, Takt und Tempo.');
