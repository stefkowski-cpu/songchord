const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const slice=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i,'missing '+a);return html.slice(i,j);};
// Gespeicherte Auswahl, Standardwerte und Uebernahme der alten Griffanzeige
function prefs(stored,broken){
  const c={localStorage:{getItem:k=>{if(broken)throw new Error('blocked');return stored[k]??null;},setItem(){}},CP_AUTO_KEY:'chordsheet_cp_auto'};
  vm.createContext(c);
  vm.runInContext(slice('function playerPref(','let playReturnToList'),c);
  vm.runInContext(slice('let cpAuto =','let cpTimer'),c);
  return vm.runInContext("[playScreenMode,playerView,playerDiagram,playerDiagramKind,cpAuto].join()",c);
}
assert.equal(prefs({}),'chords,sheet,true,auto,true');
assert.equal(prefs({},true),'chords,sheet,true,auto,true','works without storage');
assert.equal(prefs({songchord_player_sound:'0',songchord_player_view:'track',songchord_player_diagram:'0',chordsheet_cp_auto:'0'}),'teleprompter,track,false,auto,false');
assert.equal(prefs({songchord_player_view:'quatsch',songchord_player_sound:'x'}),'chords,sheet,true,auto,true');
assert.equal(prefs({songchord_tp_grip_mode:'piano'}),'chords,sheet,true,auto,true');
assert.equal(prefs({songchord_tp_grip_mode:'off'}),'chords,sheet,true,auto,true');
assert.equal(prefs({songchord_player_diagram_kind:'piano',songchord_player_diagram_kind_v72:'guitar'}),'chords,sheet,true,guitar,true');

// Position, Pfeile und Wechsel zwischen Ton und Text
const log=[],store={};
const sheet={scrollTop:0};
const ctx={clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),window:{innerWidth:390,innerHeight:844},byId:()=>sheet,
  cpChords:['C','G','C','G','Am'].map(chord=>({chord})),stage:null,playScreenMode:'chords',cpIndex:0,cpIsPlaying:false,cpTimer:null,cpWaiting:false,stopClock(){},cpAuto:true,tpIndex:0,autoScroll:{on:false},
  clearTimeout(){},savePlayerPref:(k,v)=>{store[k]=v;},stopCpSustain(){log.push('stille');},renderPlayer(){},updateScrollUi(){},highlightCurrentLine(i){log.push('zeile '+i);},setSheetScroll(){},
  playCpAt(i){ctx.cpIsPlaying=true;ctx.cpIndex=i+1;log.push('ton '+i);},scheduleCpAuto(){ctx.cpTimer=1;log.push('takt');},
  tpJumpTo(i){ctx.tpIndex=i;sheet.scrollTop=i*50;log.push('sprung '+i);},toggleAutoScroll(){ctx.autoScroll.on=true;log.push('scroll');},stopAutoScroll(){ctx.autoScroll.on=false;},switchPlayMode(m){ctx.playScreenMode=m;}};
vm.createContext(ctx);
vm.runInContext(slice('function playerIndex()','function playerLayout(')+slice('function playerLayout(','const playerDiagramType')+slice('function setPlayerSound(','function onPlayerPlay('),ctx);
const take=()=>log.splice(0).join();
assert.equal(ctx.playerIndex(),0,'first chord is previewed before start');
ctx.playerStep(-1);assert.equal(take(),'','no chord before the first');
ctx.playerStep(1);assert.equal(take(),'ton 1');ctx.playerStep(1);assert.equal(take(),'ton 2','second C, not the first one');
ctx.playerStep(-1);assert.equal(take(),'ton 1');ctx.playerGoto(4);take();ctx.playerStep(1);assert.equal(take(),'','no chord after the last');
ctx.playerGoto(2);ctx.cpTimer=1;take();
ctx.setPlayerSound(false);assert.equal(take(),'stille,sprung 2,scroll');assert.equal(ctx.playScreenMode,'teleprompter');assert.equal(ctx.cpTimer,null);assert.equal(store.songchord_player_sound,'0');
assert.equal(ctx.playerIndex(),2);
ctx.playerStep(1);assert.equal(take(),'sprung 3');ctx.playerStep(1);ctx.playerStep(1);assert.equal(take(),'sprung 4');
ctx.playerGoto(3);take();ctx.setPlayerSound(true);assert.equal(take(),'ton 3,takt');assert.equal(ctx.playerIndex(),3);assert.equal(store.songchord_player_sound,'1');
// Pausiert: nur die Stelle merken, nichts starten
ctx.cpTimer=null;ctx.setPlayerSound(false);assert.equal(take(),'stille,sprung 3');ctx.setPlayerSound(true);assert.equal(take(),'zeile 3');assert.equal(ctx.playerIndex(),3);
ctx.cpChords=[];assert.equal(ctx.playerIndex(),-1);ctx.playerStep(1);assert.equal(take(),'');
// Formate
assert.equal(ctx.playerLayout(390,844),'phone');assert.equal(ctx.playerLayout(844,390),'land');assert.equal(ctx.playerLayout(1180,820),'pad');assert.equal(ctx.playerLayout(820,1180),'phone');assert.equal(ctx.playerLayout(700,600),'phone');

// Ein Tempo fuer beide Betriebsarten, angezeigt in BPM und Takten pro Minute
const t={clamp:ctx.clamp};vm.createContext(t);
vm.runInContext(slice('const LINE_BARS =','function playerPref(')+slice('function beatsPerChord(','function setTempo(change, save)'),t);
const lied=o=>({bpm:92,sections:[{lines:[{text:'a',chords:[1,2]},{text:'b',chords:[1,2]},{text:'',chords:[]}]}],...o});
assert.equal(t.barsPerMinText(lied()),'23 Takte/min');assert.equal(t.barsPerMinText(lied({meter:'3/4'})),'30,7 Takte/min');assert.equal(t.barsPerMinText(lied({meter:'6/8'})),'46 Takte/min');
assert.equal(t.scrollSpeedOf(lied()),11.5,'two chords per line, one bar each: same length as with sound');
assert.equal(t.scrollSpeedOf(lied({chordEvery:'2'})),5.75);assert.equal(t.scrollSpeedOf(lied({lineBars:4})),5.75);assert.equal(t.scrollSpeedOf({bpm:80,sections:[]}),10,'no chords: two bars per line');
const alt=lied({scrollSpeed:10});assert.equal(t.scrollSpeedOf(alt),10,'older setting keeps its pace');assert.equal(t.lineBarsChoice(alt),'own');t.keepLineBars(alt);assert.equal(alt.scrollSpeed,undefined);assert.equal(alt.lineBars,2.3);
assert.equal(t.lineBarsChoice(lied()),'auto');assert.equal(t.lineBarsChoice(lied({lineBars:2})),'2');
assert(!html.includes('Zeilen/min'));

// Instrumentgruppen enthalten jedes vorhandene Instrument genau einmal
const g={};vm.createContext(g);vm.runInContext(slice('const INSTRUMENTS =','const instrumentOptions')+slice('const PLAYER_INSTRUMENTS =','const DIAGRAM_KINDS'),g);
assert.deepEqual(vm.runInContext("PLAYER_INSTRUMENTS.flatMap(x=>x[1].map(y=>y[0])).sort().join()",g),vm.runInContext("Object.keys(INSTRUMENTS).sort().join()",g));
// Sichtbarer Schalter fuer das automatische Abspielen, nur im Betrieb mit Ton
assert.match(html,/id="plAuto" onclick="setCpAuto\(!cpAuto\)" aria-label="Automatisch abspielen"/);
assert.match(html,/\[data-mode=teleprompter\] \.pl-auto \{ display: none; \}/);
// Akkordspur: Reihenfolge der Bloecke
assert.match(html,/\.pl-grid \.play-section-label::before \{ content: counter\(block\)/);assert.match(html,/classList\.toggle\('now', k === now\)/);
for(const id of ['playSheet','playSheetInner','plMirror','plTrack','plTempo','plPlay','playerSheet'])assert.equal(html.split('id="'+id+'"').length,2,id);
console.log('Player views: stored choices, migration, arrows in both modes and at both ends, repeated chords, sound/text switch, tempo in BPM and bars, layouts, instrument groups.');
