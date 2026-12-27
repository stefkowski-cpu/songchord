const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const slice=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i,'missing '+a);return html.slice(i,j);};
const ctx={getChordColor:c=>({C:'#c0392b',D:'#e67e22',E:'#d4ac0d',F:'#27ae60',G:'#1a8a8a',A:'#2980b9',B:'#8e44ad'})[c[0]]||'#565a78',localStorage:{getItem:()=>null}};
vm.createContext(ctx);
vm.runInContext(slice('// --- Tonart und Kapodaster ---','// Klavier spielt die')+slice('// Akkorde je Abschnitt in Spielreihenfolge','function songTile(')+slice('// Gleicher Klang gleich','function readKnown()')+slice('function songChordMap(','function renderKnown()')+slice('const CHROMATIC_SHARP =','function transposeSong(')+slice('function getChordIntervals(','// ===== Studio audio:'),ctx);
const song=(rows,notes='')=>({notes,sections:rows.map(r=>({lines:[{chords:r.split(' ').map((chord,i)=>({chord,charIndex:i})).reverse()}]}))});
// Cover: vier mal vier, Reihenfolge nach Position, leere Songs ohne Muster
for(const rows of [['C G Am F'],['C'],['C G','F'],['C G Am F Dm E7 G C','F G'],['A','B','C','D','E']]){const m=ctx.coverRows(song(rows));assert.equal(m.length,4,rows.join('|'));assert(m.every(r=>r.length===4));}
assert.equal(ctx.coverRows(song(['C G Am F']))[0].join(' '),'C G Am F');
assert.equal(ctx.coverStyle(song([])),'');assert.match(ctx.coverStyle(song(['C G'])),/^background:linear-gradient/);
const spaced=song(['C']);spaced.sections[0]._spacerChords={__pre0:[{chord:'E7',charIndex:0}],__post0:[{chord:'B7',charIndex:0}]};assert.equal(ctx.sectionChords(spaced)[0].join(' '),'E7 C B7');
// Gleicher Klang, gleicher Akkord
for(const [a,b] of [['A#','Bb'],['CM7','Cmaj7'],['G/B','G'],['Hm','Bm'],['C6/9','C69']])assert.equal(ctx.chordId(a),ctx.chordId(b),a+' = '+b);
assert.notEqual(ctx.chordId('Am'),ctx.chordId('A'));assert.equal(ctx.songChordMap(song(['A# Bb G/B G'])).size,2);
// Kapo-Ausweg: klingend gleich, ohne die gemiedenen Akkorde
const out=(rows,cant,notes)=>{const s=song(rows,notes),r=ctx.capoWayOut(s,ctx.songChordMap(s),cant.map(ctx.chordId));return r&&r.capo+':'+[...r.names].join(' ');};
assert.equal(out(['C G Am F'],['F']),'5:G D Em C');assert.equal(out(['Bb F Gm Eb'],['F','Bb']),'3:G D Em C');
assert.equal(out(['Bb F Gm Eb'],['F'],'Kapo 2'),'5:G D Em C','notierter Kapo zaehlt mit');assert.equal(out(['Eb Bb Cm Ab'],['F','Bb']),null);
console.log('Catalog: chord covers, spacer chords, enharmonic matching and capo suggestions.');
