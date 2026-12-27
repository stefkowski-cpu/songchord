// Akkordlaengen, Takte und Metronom: dieselbe Datei liegt in SongChord und RubiChord
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const slice=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i,'missing '+a);return html.slice(i,j);},fn=a=>slice(a,'\n}\n')+'\n}\n';
const ctx={};vm.createContext(ctx);
vm.runInContext('const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));let currentSongId;const getSong=()=>null;'+slice('const METERS =','function playerPref(')+slice('function beatsPerChord(','const fmtNum =')+slice('// --- Akkordlaengen: Schalter pro Song','function setTempo(')+slice('const METRO_GRID =','let metro =')+fn('function barPulses(')+fn('function collectPlaybackChords(')+fn('function eachChord(')+fn('function putLen('),ctx);
const run=s=>vm.runInContext(s,ctx),json=s=>JSON.parse(run('JSON.stringify('+s+')'));
const ch=(chord,o={})=>({id:'c'+Math.random(),chord,charIndex:0,...o}),sec=(id,list,o={})=>({id,type:'Verse',lines:list.map((c,i)=>({id:id+i,text:'x',chords:[c]})),...o});
const line=song=>{ctx.s=song;return json('timelineOf(s,collectPlaybackChords(s))');},starts=l=>l.slots.map(x=>x.start),bars=l=>l.bars.map(b=>b.beats);
const parts=()=>[sec('a',[ch('C',{len:'2'}),ch('G',{len:'2'}),ch('Am',{len:'m2'})]),sec('b',[ch('F',{len:'3',newBar:true}),ch('G',{wait:true})],{meter:'3/4'})];
// Aus: gleichmaessig wie bisher, gespeicherte Laengen aendern nichts
let l=line({sections:parts()});assert.deepEqual(starts(l),[0,4,8,12,16]);assert.equal(l.total,20);assert(!l.on&&l.slots.every(x=>!x.wait&&x.meter==='4/4'));
// An: eigene Laengen, Taktart im Abschnitt, Warten
l=line({chordLengths:true,sections:parts()});assert.deepEqual(starts(l),[0,2,4,12,15]);assert.equal(l.total,18);assert.deepEqual(bars(l),[4,4,4,3,3]);assert.equal(l.slots[4].wait,true);assert.equal(l.slots[3].meter,'3/4');
// Neuer Abschnitt und "danach neuer Takt" schneiden den Takt ab, ohne Zeit einzufuegen
l=line({chordLengths:true,sections:[sec('a',[ch('C',{len:'2',newBar:true}),ch('G',{len:'5'})]),sec('b',[ch('F')])]});assert.deepEqual(bars(l),[2,4,1,4]);assert.deepEqual(l.bars.map(b=>b.start),[0,2,6,7]);assert.equal(l.total,11);
// Ganze Takte bleiben beim Wechsel der Taktart ganze Takte
for(const [m,n] of [['4/4',4],['3/4',3],['6/8',2],['2/4',2],['12/8',4],['5/4',5],['7/8',3.5]]){l=line({chordLengths:true,meter:m,chordEvery:'1',sections:[sec('a',[ch('C',{len:'m2'}),ch('G')])]});assert.deepEqual(starts(l),[0,2*n],m);assert.deepEqual(bars(l),[n,n,n],m);}
// Abweichung nur speichern, wenn sie vom Standard abweicht
ctx.x=ch('C');run("putLen(x,'4','4/4',{})");assert(!('len' in ctx.x));run("putLen(x,'m2','4/4',{})");assert.equal(ctx.x.len,'m2');run("putLen(x,'m1','4/4',{})");assert(!('len' in ctx.x));run("putLen(x,'m1','4/4',{chordEvery:'2'})");assert.equal(ctx.x.len,'m1');
assert.deepEqual(json("['m2','3','0.5','m0.5','0','m','-1','99999',3,'m2x'].map(validLen)"),[true,true,true,true,false,false,false,false,false,false]);
assert.deepEqual(json("[lenLabel(4,'4/4'),lenLabel(2,'4/4'),lenLabel(3,'4/4'),lenLabel(1.5,'3/4'),lenLabel(3.5,'7/8'),lenLabel(10,'5/4')]"),['1 Takt','½ Takt','3 Schläge','1½ Schläge','1 Takt','2 Takte']);
// Metronom: immer genau eine Eins, Gruppen im 5/4 und 7/8
const levels=m=>json(`barPulses('${m}',METERS['${m}'])`).filter(p=>p.level).map(p=>p.level).join('');
assert.deepEqual(['4/4','3/4','6/8','2/4','12/8','5/4','7/8'].map(levels),['3111','311','31','31','3111','31121','3121211']);
console.log('Akkordlaengen: Schalter, Zeitstrahl, Takte, Taktarten und Metronom-Muster.');
