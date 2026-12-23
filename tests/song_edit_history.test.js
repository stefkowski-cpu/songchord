const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const slice=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const engine=slice('// ===== Song edit undo/redo =====','// ===== End song edit undo/redo =====');
const song={id:'a',title:'Keep title',key:'C',notes:'Keep notes',sections:[{id:'s',lines:[{id:'l',text:'My lyric',chords:[{id:'c',chord:'C',charIndex:0}]}]}],history:[]};
const other={id:'b',sections:[{id:'x',lines:[{id:'y',text:'Other',chords:[]}]}],history:[]};
const data=new Map(),fields=new Map();let calls=0,id=0,fail=false;
const field=k=>{if(!fields.has(k))fields.set(k,{value:'',classList:{contains:()=>false,add(){},remove(){}},style:{}});return fields.get(k);};
const ctx={SPACER_COLS:40,currentSongId:'a',chordTextDraft:null,chordTextMode:false,editingChord:null,
 sessionStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},byId:field,
 document:{getElementById:field},getSong:k=>k==='a'?song:k==='b'?other:null,uid:()=>String(++id),
 saveSongs(){if(fail)throw Error('quota');calls++;},addHistory(s,k,d){s.history.push({k,d});},toast(){},
 recordChordUsage(){},gripAttachToSong(s,name){if(name==='My voicing')s.customGrips=[{name,notes:[48,52,55]}];},renderChordTab(){},closeChordPopup(){ctx.editingChord=null;},revealEditingCell(){},updatePositionEditorUI(){},esc:s=>s,
 findEditingChordInData:()=>song.sections[0].lines[0].chords.find(c=>c.id===ctx.editingChord.chordId)};
vm.createContext(ctx);
vm.runInContext(engine+slice('// ===== Direct chord drag and drop =====','let chordDrag=null')+slice('function saveChord()','function closeChordPopup()')+slice('function applyEditingChordPosition','function getWordStarts'),ctx);
const state=()=>ctx.songEditState(song);
const initial=state();
function mutate(s,label,fn){const b=ctx.captureSongEdit(s);fn();return ctx.finishSongEdit(s,b,label);}
const loc=pos=>({secId:'s',lineId:'l',spacerId:null,pos});
assert.equal(ctx.moveDraggedChord(song,'c',loc(0),loc(1)),'moved');const first=state();
ctx.editingChord={secId:'s',lineId:'l',chordId:'c',charIndex:1,isSpacer:false};ctx.applyEditingChordPosition(2);const second=state();
ctx.editingChord={secId:'s',lineId:'l',chordId:'c',charIndex:2,isSpacer:false};field('chordInput').value='Am';ctx.saveChord();const third=state();
ctx.editingChord={secId:'s',lineId:'l',chordId:null,charIndex:3,isSpacer:false};field('chordInput').value='My voicing';ctx.saveChord();const fourth=state();
const custom=song.sections[0].lines[0].chords[1];ctx.editingChord={secId:'s',lineId:'l',chordId:custom.id,charIndex:3,isSpacer:false};ctx.deleteChord();const fifth=state();
assert.equal(ctx.getSongEditTimeline(song).cursor,5);
for(const [i,s] of [[4,fourth],[3,third],[2,second],[1,first],[0,initial],[5,fifth]]){assert.equal(ctx.restoreSongEdit(song,i),true);assert.equal(state(),s);}
assert.equal(ctx.restoreSongEdit(song,4),true);assert.equal(song.customGrips[0].name,'My voicing');
assert.equal(ctx.restoreSongEdit(song,3),true);assert.equal(song.customGrips,undefined);
assert.equal(mutate(song,'Text edit',()=>{song.sections[0].lines[0].text='Changed';}),true);
assert.equal(ctx.getSongEditTimeline(song).entries.length,4);assert.equal(ctx.getSongEditTimeline(song).cursor,4);
assert.equal(ctx.restoreSongEdit(song,5),false);
const changed=state();const priorHistory=JSON.stringify(song.history);fail=true;
assert.equal(ctx.restoreSongEdit(song,0),false);assert.equal(state(),changed);assert.equal(JSON.stringify(song.history),priorHistory);assert.equal(ctx.getSongEditTimeline(song).cursor,4);
assert.equal(mutate(song,'Failed',()=>song.key='D'),false);assert.equal(state(),changed);fail=false;
assert.equal(mutate(other,'Other edit',()=>other.sections[0].lines[0].text='New'),true);
assert.equal(ctx.getSongEditTimeline(other).cursor,1);assert.equal(ctx.getSongEditTimeline(song).cursor,4);
song.title='New title';song.notes='New notes';assert.equal(ctx.restoreSongEdit(song,0),true);assert.equal(song.title,'New title');assert.equal(song.notes,'New notes');
for(let i=0;i<55;i++)mutate(song,'Step '+i,()=>{song.sections[0].lines[0].text='Text '+i;});
assert.equal(ctx.getSongEditTimeline(song).entries.length,50);assert.equal(ctx.getSongEditTimeline(song).cursor,50);
assert.equal(ctx.restoreSongEdit(song,0),true);assert.equal(song.sections[0].lines[0].text,'Text 4');
// Session reload keeps bounded history; a remotely replaced song invalidates stale history.
const ctx2={...ctx};vm.createContext(ctx2);vm.runInContext(engine,ctx2);
assert.equal(ctx2.getSongEditTimeline(song).entries.length,50);
assert.equal(ctx2.restoreSongEdit(song,50),true);assert.equal(song.sections[0].lines[0].text,'Text 54');
song.sections[0].lines[0].text='Changed elsewhere';assert.equal(ctx2.restoreSongEdit(song,0),false);assert.equal(song.sections[0].lines[0].text,'Changed elsewhere');
assert.match(html,/id="songUndoBtn"[^>]+onclick="undoSongEdit/);
assert.match(html,/id="songRedoBtn"[^>]+onclick="redoSongEdit/);
assert.match(html,/id="songUndoTimelineBtn"[^>]+onclick="openSongEditTimeline/);
console.log('Song history: mixed actual edits, 5-step undo/redo, jump, custom snapshots, branch truncation, per-song isolation, rollback, 50-entry cap, session reload, remote conflict, metadata preservation.');
