const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const slice=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i,'missing '+a);return html.slice(i,j);};
const store={},run=(song,saved)=>{
  const ctx={song,playerPref:(k,allowed,f)=>allowed.includes(saved)?saved:f,savePlayerPref:(k,v)=>{store[k]=v;},METERS:{'4/4':4,'3/4':3,'6/8':2},tempoOf:s=>s,getSong:()=>song,currentSongId:1,document:{querySelectorAll:()=>[]}};
  vm.createContext(ctx);vm.runInContext(slice('// --- Klangdauer','function soundLenHtml(')+slice('function updateSoundLenUi(','// Nach dem Loslassen'),ctx);return s=>vm.runInContext(s,ctx);
};
const s44={bpm:120,meter:'4/4'};
// Standard: klingt bis zum naechsten Akkord; Unbekanntes faellt darauf zurueck
for(const v of [undefined,'quatsch','b:9'])assert.equal(run(s44,v)('soundLen+soundLenSec(song)'),'b:hold60');
// Schlaege und Takte folgen Tempo und Taktart, Sekunden nicht
assert.equal(run(s44,'b:0.5')('soundLenSec(song)'),.25);assert.equal(run({bpm:60,meter:'4/4'},'b:0.5')('soundLenSec(song)'),.5);
assert.equal(run(s44,'b:m1')('soundLenSec(song)'),2);assert.equal(run({bpm:120,meter:'3/4'},'b:m1')('soundLenSec(song)'),1.5);
assert.equal(run({bpm:60,meter:'4/4'},'s:1.5')('soundLenSec(song)'),1.5);
// Aufsteigende Stufen, "dauerhaft" immer zuletzt, keine doppelten Laengen
for(const meter of ['4/4','3/4','6/8'])for(const u of ['b','s']){const a=run({bpm:100,meter})(`soundLenSteps('${u}',song).map(s=>s.sec)`);assert(a.every((x,i)=>!i||x>a[i-1]),meter+u);assert.equal(a.at(-1),60);}
// 3 Schlaege gibt es im 3/4 nicht: naechstkuerzere bzw. gleiche Stufe
assert.equal(run({bpm:60,meter:'3/4'},'b:3')('soundLenSec(song)'),3);assert.equal(run({bpm:60,meter:'6/8'},'b:3')('soundLenSec(song)'),2);
// Einheit wechseln bleibt gleich lang, dauerhaft bleibt dauerhaft
let r=run(s44,'b:1');r("setSoundLenUnit('s')");assert.equal(r('soundLen'),'s:0.5');r("setSoundLenUnit('b')");assert.equal(r('soundLen'),'b:1');
r=run(s44,'b:hold');r("setSoundLenUnit('s')");assert.equal(r('soundLen'),'s:hold');
r('setSoundLen(0)');assert.equal(r('soundLenSec(song)'),.15);assert.equal(Object.values(store)[0],'s:0.15');
assert.equal(run(s44,'b:0.5')('soundLenText(soundLenAt(song))'),'½ Schlag · 0,25 s');
console.log('Sound length: steps, units, tempo, meter and default.');
