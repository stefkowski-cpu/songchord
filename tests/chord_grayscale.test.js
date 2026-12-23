const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const code=html.slice(html.indexOf('// ===== CHORD COLORS ====='),html.indexOf('// ===== PREFERENCES ====='));
const storage=new Map(), classes=new Set(),toggle={checked:false};
const ctx={localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},document:{body:{classList:{toggle:(k,on)=>on?classes.add(k):classes.delete(k)}},getElementById:()=>toggle},customGripFor:name=>name==='Own'?{color:'#67fd12'}:null};
vm.createContext(ctx);vm.runInContext(code,ctx);
ctx.initChordGrayscale();assert.equal(toggle.checked,false);
const customColors=JSON.stringify({C:'#123456',G:'#abc123'});storage.set('chordColors',customColors);
const colored=ctx.chordBg('Own');
assert.match(colored,/background:#67fd12/);
assert.match(colored,/--chord-mono-bg:#[0-9a-f]{6}/);
ctx.setChordGrayscale(true);
assert.equal(classes.has('chord-grayscale'),true);assert.equal(toggle.checked,true);
assert.equal(storage.get('songchord_chord_grayscale_v1'),'1');
assert.equal(storage.get('chordColors'),customColors);
assert.equal(ctx.chordBg('Own'),colored,'existing badge declarations stay unchanged');
function luminance(gray){const s=parseInt(gray.slice(1,3),16)/255;return s<=.04045?s/12.92:((s+.055)/1.055)**2.4;}
for(const hex of ['#000000','#ffffff','#c0392b','#e67e22','#d4ac0d','#27ae60','#1a8a8a','#2980b9','#8e44ad','#ab527c','#777777','#757575']){
 const g=ctx.chordGrayColor(hex);assert.match(g.bg,/^#([0-9a-f]{2})\1\1$/);
 const l=luminance(g.bg);const ratio=g.ink==='#fff'?1.05/(l+.05):(l+.05)/.05;assert.ok(ratio>=4.5,hex+' contrast '+ratio);
}
assert.doesNotMatch(ctx.colorStyle('#ff0000',true),/--chord-mono/);
ctx.setChordGrayscale(false);assert.equal(classes.has('chord-grayscale'),false);assert.equal(toggle.checked,false);
storage.set('songchord_chord_grayscale_v1','1');ctx.initChordGrayscale();assert.equal(classes.has('chord-grayscale'),true);
assert.match(html,/body\.chord-grayscale \[style\*="--chord-mono-bg"\]/);
assert.match(html,/id="chordGrayscaleToggle"[^>]+onchange="setChordGrayscale\(this.checked\)"/);
assert.match(html,/initDarkMode\(\);\s*initChordGrayscale\(\);/);
assert.match(html,/colorStyle\(g.color\)/); // own voicings use the same style path
assert.match(html,/colorStyle\(base,true\)/); // real color setting preview
console.log('Chord grayscale: default color, persistent toggle, contrast, original settings, custom chord, settings previews and global CSS.');
