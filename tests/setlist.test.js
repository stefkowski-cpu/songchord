const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const slice=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i,'missing '+a);return html.slice(i,j);};
let n=0;const saved=new Map(),store={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};
const ctx={uid:()=>'u'+(++n),localStorage:store,rcStore:store,window:{},toast(){},byId:()=>null,ALL_KEYS:['C','D','Eb','G','Am','Bm'],CHROMATIC:0};
vm.createContext(ctx);
vm.runInContext('let songs=[],folders=[];function saveFolders(){}function noteStored(){}function storeList(k,v){localStorage.setItem(k,JSON.stringify(v));return v;};function getSong(id){return songs.find(s=>s.id===id);}function songHasCustomGrips(s){return !!s.grips;}function playSeconds(s){return sectionChords(s).flat().length*2;}'+slice('function sectionChords(','\n}\n')+'\n}\n'+
 slice('// --- Tonart und Kapodaster ---','// Klavier spielt die')+slice('const SETLIST_KEY =','// --- Startseite: Umschalter')+slice('const stageItems =','function saveStage(')+slice('// Andere Tonart nur','function stageGo(')+
 slice('function noteToSemitone(','\n}\n')+'\n}\n'+slice('function parseChordRoot(','\n}\n')+'\n}\n'+slice('function getAccidentalPreference(','\n}\n')+'\n}\n'+slice('function transposeChord(','\n}\n')+'\n}\n'+slice('function transposeNote(','\n}\n')+'\n}\n'+slice('function preferredRoot(','\n}\n')+'\n}\n'+
 html.match(/^const ENHARMONIC_PAIRS[^]*?;$/m)[0]+'\n'+(/^const CHROMATIC_SHARP/m.test(html)?html.match(/^const CHROMATIC_SHARP.*$/m)[0]+html.match(/^const CHROMATIC_FLAT.*$/m)[0]:''),ctx);
const run=s=>vm.runInContext(s,ctx),json=s=>JSON.parse(run('JSON.stringify('+s+')'));
const chords=(...c)=>[{id:'s',type:'Verse',lines:[{id:'l',text:'eins zwei drei',chords:c.map((chord,i)=>({id:'c'+i,chord,charIndex:i*5}))}],_spacerChords:{__post0:[{id:'x',chord:'G',charIndex:0}]}}];
ctx.data=[{id:'a',title:'A',key:'C',bpm:90,sections:chords('C','Am','G')},{id:'b',title:'B',key:'Am',sections:chords('Am')},{id:'g',title:'G',key:'C',grips:1,sections:chords('C')}];run('songs=data');
// Pruefung von aussen kommender Daten
assert.equal(run('cleanSetlist(null)'),null);assert.equal(run('cleanSetlist({id:"<x>",name:"N",items:[]})'),null);
const c=json('cleanSetlist({id:"s1",name:"Hof",date:"2026-13",time:"20:00",items:[{songId:"a",key:"D",note:"  Kapo 2 "},{pause:999},{songId:"a b"},{songId:"weg"},7]})');
assert.deepEqual(c.items.map(x=>[x.songId,x.pause,x.key,x.note]),[['a',undefined,'D','Kapo 2'].map(v=>v??null),[null,240,null,null],['weg',null,null,null]].map(r=>r.map(v=>v??undefined)));
assert.equal(c.kind,'setlist');assert.match(c.color,/^#[0-9a-f]{6}$/);assert.equal(c.time,'20:00');
// Geloeschte Songs fallen heraus, Pausen zaehlen nicht als Song
ctx.raw=c;run('setlists=[raw]');assert.deepEqual(json('setFacts(raw)'),{count:1,min:1,text:'1 Song, etwa 1 Min'});assert.equal(run('setItems(raw).length'),2);
// Abgeglichene Setlists aus dem Ordner-Bestand uebernehmen
run('setlists=[];folders=[{id:"f",name:"Ordner"},raw];loadSetlists()');assert.equal(run('setlists.length'),1);assert.deepEqual(json('folders.map(f=>f.id)'),['f']);run('loadSetlists()');assert.equal(run('setlists[0].name'),'Hof');
// Tonart nur fuer den Auftritt: Kopie, Original bleibt
const copy=json('stageCopy({songId:"a",key:"D"})');assert.equal(copy.key,'D');assert.deepEqual(copy.sections[0].lines[0].chords.map(x=>x.chord),['D','Bm','A']);assert.equal(copy.sections[0]._spacerChords.__post0[0].chord,'A');
assert.equal(run('songs[0].key+songs[0].sections[0].lines[0].chords[0].chord'),'CC');
for(const x of ['{songId:"a"}','{songId:"a",key:"C"}','{songId:"g",key:"D"}','{songId:"weg",key:"D"}'])assert.equal(run('stageCopy('+x+')'),null,x);
// Kapo: Griffe um den Bund tiefer, Klang bleibt; notierter Kapo zaehlt erst, wenn er benutzt wird
const tune=x=>{ctx.x=x;const s=json('(()=>{const c=stageCopy(x);return c&&[c.key,c.capo,soundKey(c),c.sections[0].lines[0].chords.map(k=>k.chord).join(" ")]})()');return s;};
assert.deepEqual(tune({songId:'a',capo:3}),['A',3,'C','A F#m E']);assert.deepEqual(tune({songId:'a',key:'D',capo:2}),['C',2,'D','C Am G']);
run('songs[0].notes="Kapo 2 bitte"');assert.deepEqual(tune({songId:'a',capo:2}),['C',2,'D','C Am G']);assert.deepEqual(tune({songId:'a',capo:0}),['D',0,'D','D Bm A']);assert.equal(run('soundKey(songs[0])'),'C');run('songs[0].notes="";songs[0].capo=2');
assert.equal(run('soundKey(songs[0])'),'D');assert.equal(tune({songId:'a'}),null);assert.equal(tune({songId:'a',key:'D'}),null);assert.deepEqual(tune({songId:'a',capo:0}),['D',0,'D','D Bm A']);assert.deepEqual(tune({songId:'a',key:'E'}),['D',2,'E','D Bm A']);run('delete songs[0].capo');
assert.deepEqual(json('cleanSetlist({id:"s",name:"n",items:[{songId:"a",capo:0},{songId:"a",capo:99},{songId:"a",capo:"2"}]})').items.map(x=>x.capo),[0,11,undefined]);
for(const [k,s,w] of [['C',2,'D'],['Am',2,'Bm'],['D',-2,'C'],['C',1,'C#'],['Em',12,'Em']])assert.equal(run('shiftKey("'+k+'",'+s+')'),w);
// Tempo auf der Buehne gehoert zum Song
run('stageSong=stageCopy({songId:"a",key:"D"});stageSong.bpm=120;keepStageSettings()');assert.equal(run('songs[0].bpm'),120);assert.equal(run('songs[0].key'),'C');
// Alle Ansichten, die den Bildschirm anlassen
assert.match(html,/AWAKE_VIEWS = \['viewPlay', 'stageView', 'viewJam', 'jamRecorderView'\]/);
console.log('Setlists: validation, deleted songs, folder migration, key for one gig, tempo.');
