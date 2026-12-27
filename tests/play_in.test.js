const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const slice=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i,'missing '+a);return html.slice(i,j);};
const ctx={Float32Array};vm.createContext(ctx);vm.runInContext(slice('const MIC_FFT =','let chordMic =')+slice('// Klangfarbe aus dem Spektrum','function micPrefer('),ctx);
// Klang mit Obertoenen und Rauschen als Spektrum in dB
const rate=48000,bin=rate/8192;
function spectrum(notes,partials,seed=1){const p=new Float64Array(4096).fill(1e-9);let r=seed;for(let i=0;i<4096;i++){r=(r*16807)%2147483647;p[i]+=1e-8*(r/2147483647);}
 for(const n of notes)partials.forEach((a,k)=>{const f=440*2**((n-69)/12)*(k+1)/bin;for(let i=Math.max(0,Math.floor(f)-6);i<f+7&&i<4096;i++){const d=i-f,w=Math.exp(-d*d/1.1);p[i]+=(a*w)**2;}});
 return Float32Array.from(p,x=>10*Math.log10(x));}
const NAMES=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const hear=(notes,partials)=>{const c=ctx.micChroma(spectrum(notes,partials),rate);const t=ctx.micRank(c.v,c.bass,new Set())[0];return NAMES[t.root]+t.mod;};
const soft=[1,.5,.33,.2,.12,.08],bright=[1,.9,.7,.5,.4,.3,.2];
let ok=0,all=0;const bad=[];
for(let root=0;root<12;root++)for(const [mod,iv] of [['',[0,7,12,16,19]],['m',[0,7,12,15,19]]])for(const timbre of [soft,bright]){all++;const got=hear(iv.map(i=>45+root+i),timbre);if(got===NAMES[(45+root)%12]+mod)ok++;else bad.push(NAMES[(45+root)%12]+mod+'→'+got);}
assert(ok/all>=.95,ok+'/'+all+' '+bad.join(' '));
assert.equal(hear([48,52,55,58],soft),'C7');assert.equal(hear([45,48,52,55],soft),'Am7');assert.equal(hear([50,55,57,62],soft),'Dsus4');
assert.equal(ctx.micChroma(new Float32Array(4096).fill(-Infinity),rate),null,'silence');
console.log('Play-in: major and minor in all keys with overtones, seventh, sus4, silence ('+ok+'/'+all+').');
