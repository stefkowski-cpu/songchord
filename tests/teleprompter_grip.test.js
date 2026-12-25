const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const slice=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const sheet={scrollTop:0,clientTop:0,clientHeight:420,getBoundingClientRect:()=>({top:50})};
function badge(chord,top,height=18){
  const flags=new Set();
  return {dataset:{chord},classList:{add:k=>flags.add(k),remove:k=>flags.delete(k),contains:k=>flags.has(k)},getBoundingClientRect:()=>({top:50+top-sheet.scrollTop,height})};
}
const a=badge('C',75),b=badge('F',75),c=badge('Am',150),d=badge('G',340),e=badge('Dm',380),invisible=badge('C',400,0);
let badges=[a,b,c,d,e,invisible];
let writes=0,content='';
const preview={hidden:true,dataset:{},get innerHTML(){return content},set innerHTML(v){writes++;content=v;}};
const select={value:''},inner={querySelectorAll:()=>badges};
const fields={'playSheet':sheet,'playSheetInner':inner,'tpGripPreview':preview,'tpGripMode':select};
const storage=new Map();
let selected='guitarNylon';
const ctx={document:{body:{dataset:{view:'viewPlay'}}},byId:k=>fields[k],localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},playScreenMode:'teleprompter',selectedStudioInstrument:()=>selected,
  studioIsGuitar:s=>s.startsWith('guitar'),studioIsPiano:s=>s.startsWith('piano'),chordBg:()=>'',esc:s=>s,
  studioVoicing:(n,i)=>[48,52,55],pianoPreview:()=>'<div class="piano-keyboard"></div>',guitarPlayerPreview:(n,i)=>n==='Dm'?'<div class="cp-guitar-unavailable">No grip</div>':'<div class="cp-guitar-preview">'+n+' '+i+'</div>'};
ctx.updateScrollUi=()=>ctx.updateTpGripPreview();
vm.createContext(ctx);
vm.runInContext(slice('// --- Teleprompter: scroll-position-driven chord diagrams ---','// --- Teleprompter: Auto-Scroll ---'),ctx);
ctx.updateTpGripPreview();assert.equal(preview.hidden,true);
ctx.setTpGripMode('guitar');assert.equal(preview.hidden,false);assert.equal(storage.get('songchord_tp_grip_mode'),'guitar');
assert.match(content,/C guitarNylon/);assert(a.classList.contains('tp-current'));
const w=writes;ctx.updateTpGripPreview();assert.equal(writes,w,'no repeated render');
sheet.scrollTop=70;ctx.updateTpGripPreview();assert.match(content,/F guitarNylon/);assert(b.classList.contains('tp-current'));assert(!a.classList.contains('tp-current'));
sheet.scrollTop=128;ctx.updateTpGripPreview();assert.match(content,/Am guitarNylon/);
sheet.scrollTop=280;ctx.updateTpGripPreview();assert.match(content,/Am guitarNylon/,'hold through chordless lyrics');
sheet.scrollTop=313;ctx.updateTpGripPreview();assert.match(content,/G guitarNylon/);
sheet.scrollTop=360;ctx.updateTpGripPreview();assert.match(content,/Dm/);assert.match(content,/No grip/);
sheet.scrollTop=0;ctx.updateTpGripPreview();assert.match(content,/C guitarNylon/);
ctx.setTpGripMode('piano');assert.match(content,/piano-keyboard/);assert.match(content,/>C</);
ctx.playScreenMode='chords';ctx.updateTpGripPreview();assert.equal(preview.hidden,true);assert(!a.classList.contains('tp-current'));
ctx.playScreenMode='teleprompter';ctx.resetTpGripLayout();ctx.updateTpGripPreview();assert.equal(preview.hidden,false);
ctx.setTpGripMode('off');assert.equal(preview.hidden,true);assert.equal(content,'');assert(!a.classList.contains('tp-current'));
ctx.setTpGripMode('guitar');badges=[];ctx.resetTpGripLayout();ctx.updateTpGripPreview();assert.match(content,/Keine Akkorde/);
assert.match(html,/id="tpGripMode"[^>]+onchange="setTpGripMode/);
assert.match(html,/function autoScrollTick\(now\)[\s\S]*?updateTpGripPreview\(\)/);
assert.match(html,/function tpChangeFontSize\(delta\)[\s\S]*?resetTpGripLayout\(\)/);
console.log('Teleprompter grips: off/guitar/piano, position, multi-chord row, forward/back scroll, no-chord gap, missing grip, mode switch, persistence, no unnecessary redraw.');
