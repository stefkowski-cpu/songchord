const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const slice=html.slice(html.indexOf('// ===== Direct chord drag and drop ====='),html.indexOf('// ===== End direct chord drag ====='));
const json=x=>JSON.parse(JSON.stringify(x));
const chord=(id,pos)=>({id,chord:'Am',charIndex:pos});
const song={id:'song',history:[],sections:[
 {id:'a',lines:[{id:'one',text:'Original Text',chords:[chord('c',1),chord('other',5)]},{id:'empty',text:'',chords:[chord('long',30)]}],_spacerChords:{__post0:[chord('sp',2)]}},
 {id:'b',lines:[{id:'two',text:'More words here',chords:[chord('b',4)]}]}
]};
const loc=(sec,line,pos)=>({secId:sec,lineId:line,spacerId:null,pos});
const space=(sec,spacer,pos)=>({secId:sec,lineId:null,spacerId:spacer,pos});
let saved=0,fail=false,rendered=0,notices=[];
const btn={hidden:true};
const ctx={SPACER_COLS:40,byId:()=>btn,getSong:()=>song,currentSongId:'song',chordTextMode:false,chordTextDraft:null,
 addHistory(s,c,d){s.history.push({c,d});},saveSongs(){if(fail)throw Error('quota');saved++;},renderChordTab(){rendered++;},toast:s=>notices.push(s)};
vm.createContext(ctx);vm.runInContext(html.slice(html.indexOf('// ===== Song edit undo/redo ====='),html.indexOf('// ===== End song edit undo/redo ====='))+slice,ctx);
const undo=()=>ctx.restoreSongEdit(song,ctx.getSongEditTimeline(song).cursor-1);
const move=(id,a,b)=>ctx.moveDraggedChord(song,id,a,b);
assert.equal(move('c',loc('a','one',1),loc('a','one',5)),'occupied');
assert.equal(saved,0);
assert.equal(move('c',loc('a','one',1),loc('a','one',1)),'same');
assert.equal(move('c',loc('a','one',1),loc('a','one',3)),'moved');
assert.deepEqual(json(song.sections[0].lines[0].chords[0]),chord('c',3));
ctx.updateSongEditControls();assert.equal(ctx.getSongEditTimeline(song).cursor,1);
undo();assert.equal(song.sections[0].lines[0].chords[0].charIndex,1);
assert.equal(move('c',loc('a','one',1),loc('b','two',7)),'moved');
assert.equal(song.sections[0].lines[0].chords.length,1);
assert.equal(song.sections[1].lines[0].chords.find(c=>c.id==='c').charIndex,7);
undo();assert.equal(song.sections[1].lines[0].chords.length,1);
assert.equal(move('sp',space('a','__post0',2),loc('b','two',2)),'moved');
assert.equal(song.sections[0]._spacerChords.__post0.length,0);
undo();assert.equal(song.sections[0]._spacerChords.__post0[0].id,'sp');
assert.equal(move('c',loc('a','one',1),space('b','__pre0',3)),'moved');
assert.equal(song.sections[1]._spacerChords.__pre0[0].id,'c');
undo();
assert.equal(move('long',loc('a','empty',30),loc('b','two',7)),'moved');
undo();assert.equal(song.sections[0].lines[1].chords[0].charIndex,30);
assert.equal(move('c',loc('a','one',1),space('a','__post99',3)),'invalid');
assert.equal(move('c',loc('a','one',1),loc('b','two',99)),'invalid');
fail=true;const original=json(song);
assert.equal(move('c',loc('a','one',1),space('b','__post0',3)),'save-error');
assert.deepEqual(json(song),original);fail=false;
assert.equal(move('c',loc('a','one',1),loc('b','two',1)),'moved');
song.sections[0].lines[0].text='Changed text';assert.equal(ctx.getSongEditTimeline(song),null);assert.ok(song.sections[1].lines[0].chords.some(c=>c.id==='c'));
assert.match(html,/data-drag-section=.*data-drag-spacer/);
assert.match(html,/data-drag-section=.*data-drag-line/);
assert.match(slice,/if\(dist>9\)cancelChordDrag\(\)/);
assert.match(slice,/touchmove.*passive:false/);
console.log('Drag: safe same/cross-line moves, spacer transfer, collision, undo, empty Jam line, save rollback, text edit invalidation.');
// Gesture simulation: short tap/early swipe never writes, long hold activates,
// pointer position resolves to the row's global character index, release saves.
const cl=()=>({add(){},remove(){},toggle(){}});
let timer,hit;
const rect=(left,top=100)=>({left,top,width:10,height:34,bottom:top+34});
const row={dataset:{dragSection:'b',dragLine:'two',dragFrom:'0'},children:[],getBoundingClientRect:()=>rect(10)};
for(let i=0;i<15;i++)row.children.push({dataset:{},getBoundingClientRect:()=>rect(10+i*10),classList:cl(),isConnected:true});
const cell=row.children[1]; cell.dataset.ch='c';cell.closest=()=>row;
const badge={closest:()=>cell,style:{cssText:'background:red'},textContent:'Am'};
const target={closest:()=>badge};
hit={closest:selector=>selector==='#chordSectionsContainer'?true:row};
Object.assign(ctx,{currentTab:'chords',editingChord:null,
 document:{body:{dataset:{view:'songView'},classList:cl(),appendChild(){}},createElement:()=>({style:{},classList:cl(),remove(){}}),elementFromPoint:()=>hit},
 navigator:{},window:{innerHeight:800},requestAnimationFrame:()=>1,cancelAnimationFrame(){},
 setTimeout:fn=>{timer=fn;return 1;},clearTimeout(){},stopPlayback(){},pageScrollBy(){}});
let prevent=0;
const e={cancelable:true,preventDefault(){prevent++;}};
const before=saved;
ctx.dragStart(target,20,110,'touch',1);ctx.endChordDrag(20,110,e);assert.equal(saved,before);assert.equal(prevent,0);
ctx.dragStart(target,20,110,'touch',1);ctx.dragMove(20,150,e);assert.equal(vm.runInContext('chordDrag',ctx),null);assert.equal(prevent,0);
ctx.dragStart(target,20,110,'touch',1);timer();assert.equal(vm.runInContext('chordDrag.active',ctx),true);
ctx.dragMove(90,115,e);ctx.endChordDrag(90,115,e);
assert.equal(saved,before+1);assert.equal(song.sections[1].lines[0].chords.find(c=>c.id==='c').charIndex,8);
assert.ok(prevent>=2);
console.log('Gesture simulation: normal tap, early scroll, long hold, marker and drop.');
