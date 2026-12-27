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
const lines=[{top:60,height:50},{top:135,height:50},{top:230,height:30},{top:330,height:70}].map(l=>({getBoundingClientRect:()=>({top:50+l.top-sheet.scrollTop,height:l.height})}));
const fields={playSheet:sheet,playSheetInner:{querySelectorAll:()=>badges}};
let shown=[];
const ctx={document:{body:{dataset:{view:'viewPlay'}}},window:{innerWidth:390},playerWidth:390,byId:k=>fields[k],playScreenMode:'teleprompter',plLines:lines,autoScroll:{},tpHold:null,cpWaiting:false,cpLine:{on:false,slots:[],bars:[],total:0},
  clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),setSheetScroll:v=>{sheet.scrollTop=Math.max(0,Math.ceil(v));},updatePlayerProgress(){},updateScrollUi(){},
  renderPlayer(){shown.push(vm.runInContext('[tpIndex,tpLine]',ctx));}};
vm.createContext(ctx);
vm.runInContext(slice('// --- Teleprompter: scroll-position-driven chord diagrams ---','// --- Teleprompter: Auto-Scroll ---'),ctx);
// y ist die Scrollposition bei fester Leselinie 31.5 px unter der Oberkante
const at=y=>{sheet.scrollTop=ctx.tpScrollFor(y+31.5);shown=[];ctx.updateTpGripPreview();const i=vm.runInContext('tpIndex',ctx);return badges[i]?.dataset.chord+':'+vm.runInContext('tpLine',ctx);};
// Leseposition wie bisher, mehrere Akkorde pro Zeile, Halten ueber akkordlose Zeilen, zurueckscrollen
assert.equal(at(0),'C:0');
assert.equal(at(70),'F:0');
assert.equal(at(128),'Am:1');
assert.equal(at(205),'Am:2','chordless line becomes the reading line, chord is held');
assert.equal(at(280),'Am:2','hold through chordless lyrics');
assert.equal(at(313),'G:3');
assert.equal(at(360),'Dm:3');
assert.equal(at(0),'C:0');
assert.equal(shown.length,1);
for(let y=0,last=-1;y<900;y+=7){const anchor=y+ctx.tpReadingOffset(y);assert(anchor>last);assert(Math.abs(ctx.tpScrollFor(anchor)-y)<1e-6);last=anchor;}
// Sprung trifft jeden sichtbaren Akkord genau, auch mehrere in einer Zeile
for(let i=0;i<5;i++){ctx.tpJumpTo(i);assert.equal(vm.runInContext('tpIndex',ctx),i,'jump to '+i);}
for(let i=4;i>=0;i--){ctx.tpJumpTo(i);assert.equal(vm.runInContext('tpIndex',ctx),i,'jump back to '+i);}
const before=sheet.scrollTop;ctx.tpJumpTo(5);assert.equal(sheet.scrollTop,before,'invisible chord is no target');
// Waehrend des Drehens bleibt die gemerkte Stelle erhalten
ctx.tpJumpTo(3);ctx.window.innerWidth=844;sheet.scrollTop=0;ctx.updateTpGripPreview();assert.equal(vm.runInContext('tpIndex',ctx),3);ctx.window.innerWidth=390;
ctx.playScreenMode='chords';shown=[];sheet.scrollTop=0;ctx.updateTpGripPreview();assert.equal(shown.length,0,'no teleprompter updates while playing with sound');
ctx.playScreenMode='teleprompter';badges=[];ctx.resetTpGripLayout();ctx.updateTpGripPreview();assert.equal(vm.runInContext('tpIndex',ctx),0);
assert.match(html,/function autoScrollTick\(now\)[\s\S]*?updateTpGripPreview\(\)/);
assert.match(html,/function tpChangeFontSize\(delta\)[\s\S]*?relayoutPlayer\(/);
assert.match(html,/function relayoutPlayer\(change\)[\s\S]*?resetTpGripLayout\(\)/);
assert.match(html,/if \(!force && key === plKey\) return;/,'no unnecessary redraw');
console.log('Teleprompter position: multi-chord row, forward/back scroll, chordless gap, exact jumps, rotation, mode switch, no chords.');
