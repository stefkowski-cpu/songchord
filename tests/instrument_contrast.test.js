const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const css=html.slice(html.indexOf('<style>'),html.indexOf('</style>'));
const rule=sel=>css.match(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*\\{([^}]+)\\}'))[1];
const value=(s,k)=>s.match(new RegExp('(?:^|;|\\s)'+k+'\\s*:\\s*(#[0-9a-f]+)','i'))[1];
function l(hex){const h=hex.length===4?hex.slice(1).split('').map(v=>v+v).join(''):hex.slice(1);return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);}
function contrast(a,b){const x=l(a),y=l(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
const passive=rule('.piano-switch button');assert.match(passive,/background:var\(--surface-2\)/);assert.match(passive,/color:var\(--ink\)/);
for(const theme of [':root','body.light-mode','body.theme-dusk','body.theme-stone','body.theme-paper'])for(const ink of ['--ink','--ink-2','--ink-3','--accent'])for(const bg of ['--bg','--surface','--surface-2']){const r=rule(theme),v=k=>value(r+(k==='--surface'?'':''),k);if(/dusk|stone|paper/.test(theme)||ink==='--ink')assert.ok(contrast(v(bg),v(ink))>=4.5,theme+' '+ink+' auf '+bg+' '+contrast(v(bg),v(ink)).toFixed(2));}
for(const theme of [':root','body.light-mode']){const r=rule(theme);assert.ok(contrast(value(r,'--surface-2'),value(r,'--ink'))>=4.5,theme);}
const active=rule('.piano-switch button[aria-pressed=true]');assert.ok(contrast(value(active,'background'),value(active,'color'))>=4.5);
assert.equal((html.match(/class="piano-switch"/g)||[]).length,2);
console.log('Instrument switches: readable light/dark passive and active contrast; shared library/popup CSS.');
