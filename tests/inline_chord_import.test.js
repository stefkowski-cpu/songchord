const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
let id=0;
const ctx={uid:()=>String(++id)};
vm.createContext(ctx);
vm.runInContext(html.slice(html.indexOf('const CHORD_RE ='),html.indexOf('function createImportedSong(')),ctx);
function parse(raw,ai=true){
  const cleaned=ctx.cleanChordSource(raw,ai);
  const items=ctx.itemizeSong(cleaned.text,cleaned.adsAt);
  const result=ctx.sectionsFromItems(items);
  return JSON.parse(JSON.stringify(result.flatMap(sec => sec.lines.map(line=>({text:line.text,chords:line.chords.map(c=>[c.chord,c.charIndex])})))));
}
assert.deepEqual(parse('(Am) Der Himmel (G) wird hell'),[{text:'Der Himmel wird hell',chords:[['Am',0],['G',11]]}]);
assert.deepEqual(parse('[Am]Der Himmel [G]wird hell'),[{text:'Der Himmel wird hell',chords:[['Am',0],['G',11]]}]);
assert.deepEqual(parse('Am         G\n(Am) Der Himmel (G) wird hell'),[{text:'Der Himmel wird hell',chords:[['Am',0],['G',11]]}]);
assert.deepEqual(parse('Am G\n(Am) Der Himmel (G) wird hell (F) heute'),[{text:'Der Himmel wird hell heute',chords:[['Am',0],['G',11],['F',21]]}]);
assert.deepEqual(parse('Am\n(Am) Der Himmel (Am) wird hell'),[{text:'Der Himmel wird hell',chords:[['Am',0],['Am',11]]}]);
assert.deepEqual(parse('Am                    F\n(Am) Der Himmel wird hell'),[{text:'Der Himmel wird hell',chords:[['Am',0],['F',22]]}]);
assert.deepEqual(parse('Am\nDer Himmel (oh yeah) wird (G) hell!'),[{text:'Der Himmel (oh yeah) wird hell!',chords:[['Am',0],['G',26]]}]);
assert.deepEqual(parse('[Verse]\n(G7(b9))Weit (D/F#) weg [G♭] jetzt'),[{text:'Weit weg jetzt',chords:[['G7(b9)',0],['D/F#',7],['Gb',12]]}]); // packed long chord names need separate text columns
assert.deepEqual(parse('Wir warten (noch immer) [leise].'),[{text:'Wir warten (noch immer) [leise].',chords:[]}]);
assert.deepEqual(parse('[ Am ]\nDer Himmel wird hell'),[{text:'Der Himmel wird hell',chords:[['Am',0]]}]);
assert.deepEqual(parse('Am\n[Chorus]\n(G) Eine neue Zeile'),[{text:'',chords:[['Am',0]]},{text:'Eine neue Zeile',chords:[['G',0]]}]);
assert.deepEqual(parse('Am\nAnzeige\n(Am) Der Himmel wird hell',false),[{text:'Der Himmel wird hell',chords:[['Am',0]]}]);
assert.deepEqual(parse('(Am) Der Him(G)mel wird hell'),[{text:'Der Himmel wird hell',chords:[['Am',0],['G',7]]}]);
// Manual edits in the review use the same normalized source.
const manual=ctx.sectionsFromItems(ctx.itemizeSong('Am\n(Am) Neuer Text'));
assert.equal(manual[0].lines[0].text,'Neuer Text'); assert.equal(manual[0].lines[0].chords.length,1);
console.log('Inline chord import: brackets, existing rows, missing/repeated chords, alterations, section boundaries, ad markers, manual edits.');
