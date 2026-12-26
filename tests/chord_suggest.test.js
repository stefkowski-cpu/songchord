const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const slice=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i,'missing '+a);return html.slice(i,j);};
const ctx={CHROMATIC_SHARP:['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']};vm.createContext(ctx);
vm.runInContext(slice('const ALL_KEYS = [','// Filter chordRoots')+slice('function noteToSemitone(','}\nfunction')+'}\n'+slice('function parseChordRoot(','function transposeChord(')+slice('// ===== Passende naechste Akkorde =====','// ===== Ende passende naechste Akkorde ====='),ctx);
const next=(p,k)=>[...ctx.suggestChords(p,k).best].join(),more=(p,k)=>[...ctx.suggestChords(p,k).more];
assert.equal(next('','C'),'C,Am,F,G,Dm');assert.equal(next('C','C'),'G,F,Am,Dm,Em');assert.equal(next('G7','C'),'C,Am,F,Dm,Em');
assert.equal(next('Bm','D'),'G,A,Em,D,F#m');assert.equal(next('Am','Am'),'F,G,Dm,C,Em');assert(more('Am','Am').includes('E7'));assert(more('G','C').includes('Bb'));
assert.equal(next('Bb','F'),'C,F,Gm,Dm,Am','flat keys keep flat names');
assert.equal(next('D7','C').split(',')[0],'G','secondary dominant resolves');assert.equal(next('A','C').split(',')[0],'Dm');
assert.equal(ctx.suggestKey('C',[]),'C');assert.equal(ctx.suggestKey('C',['D']),'D','first chord sets the home key');
assert.equal(ctx.suggestKey('C',['Am','F','C','G','D7']),'C','one foreign chord does not change the key');
assert.equal(ctx.suggestKey('C',['D','A7','G','Bm']),'D');assert.equal(ctx.suggestKey('Am',['Am','F','E7']),'Am');assert.equal(ctx.suggestKey('',['Em','B7']),'Em');
const keys=vm.runInContext('ALL_KEYS',ctx),valid=new Set(['','m','dim','7','maj7','m7']);
for(const k of keys)for(const p of ['',...[...ctx.suggestChords('',k).best],'C','F#7','Bbm','Edim','G/B']){const x=ctx.suggestChords(p,k),all=[...x.best,...x.more];
 assert(x.best.length>=4&&all.length===new Set(all).size,k+p);assert(!all.includes(p));for(const c of all)assert(valid.has(ctx.parseChordRoot(c).modifier),k+' '+p+' '+c);}
console.log('Chord suggestions: usual progressions in major and minor, foreign dominants, key guess, all keys, no duplicates.');
