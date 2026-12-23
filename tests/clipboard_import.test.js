const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
let id=0;
const ctx={uid:()=>String(++id)};
vm.createContext(ctx);
vm.runInContext(html.slice(html.indexOf('const CHORD_RE ='),html.indexOf('function createImportedSong(')),ctx);
const json=x=>JSON.parse(JSON.stringify(x));
function parse(raw){
  const cleaned=ctx.cleanChordSource(raw);
  return json(ctx.sectionsFromItems(ctx.itemizeSong(cleaned.text,cleaned.adsAt)).map(s=>({label:s.label,lines:s.lines.map(l=>({text:l.text,chords:l.chords.map(c=>[c.chord,c.charIndex])}))})));
}
// Same clipboard structure as a browser selection with collapsed line breaks,
// but original fixture lyrics, not material copied from a song.
const flat='\\###\nIntro: **D** **Bm** **Em** **A**   **D**   Morning light across the floor           **Bm**                   Every window opens wide   **Em**   We can watch the clouds go by         **A**                     Waiting for the rising tide.    **D** **Bm** **Em** **A**     **D**  Walk another mile     **Bm**    Underneath the sky    **Em**   (Quietly) we sing    **A**   And let the rhythm fly';
const result=parse(flat);
assert.equal(result[0].label,'Intro');
assert.deepEqual(result[0].lines,[{text:'',chords:[['D',0],['Bm',2],['Em',5],['A',8]]}]);
assert.equal(result[1].label,'Verse');
assert.deepEqual(result[1].lines.map(l=>l.text),['Morning light across the floor','Every window opens wide','We can watch the clouds go by','Waiting for the rising tide.','','Walk another mile','Underneath the sky','(Quietly) we sing','And let the rhythm fly']);
assert.deepEqual(result[1].lines.map(l=>l.chords.map(c=>c[0])),[['D'],['Bm'],['Em'],['A'],['D','Bm','Em','A'],['D'],['Bm'],['Em'],['A']]);
assert(result[1].lines.filter(l=>l.text).every(l=>l.chords[0][1]===0));
assert.deepEqual(parse('**Am** A quiet **G** morning')[0].lines,[{text:'A quiet morning',chords:[['Am',0],['G',8]]}]);
assert.deepEqual(parse('**Am**       **G**\nWords in the sky')[0].lines,[{text:'Words in the sky',chords:[['Am',0],['G',9]]}]);
assert.deepEqual(parse('Am       G\nWords in the sky')[0].lines,[{text:'Words in the sky',chords:[['Am',0],['G',9]]}]);
assert.deepEqual(parse('[Am]Hello [G]world')[0].lines,[{text:'Hello world',chords:[['Am',0],['G',6]]}]);
assert.deepEqual(parse('Ordinary **emphasis** is not a chord')[0].lines,[{text:'Ordinary **emphasis** is not a chord',chords:[]}]);
const panel=html.slice(html.indexOf('id="newSongPanel"'),html.indexOf('id="catalogPanel"'));
assert.match(panel,/onclick="showPasteModal\(\)"[\s\S]*?Text &amp; Akkorde einfügen/);
assert.match(html,/onpaste="pasteChordText\(event\)"/);
// Test rich clipboard extraction with a detached DOM double.
const elem=(tag,children=[],attrs={})=>({tagName:tag,nodeType:1,childNodes:children,textContent:children.map(n=>n.textContent||'').join(''),getAttribute:k=>attrs[k]||null});
const txt=s=>({nodeType:3,nodeValue:s,textContent:s});
const fragment=elem('',[elem('DIV',[elem('B',[txt('Am')]),txt(' Hello '),elem('STRONG',[txt('G')]),txt(' world')]),elem('SCRIPT',[txt('bad')]),elem('DIV',[txt('another '),elem('SPAN',[txt('D/F#')],{class:'chord'}),txt(' line')])]);
ctx.document={createElement:()=>({content:fragment})};
vm.runInContext(html.slice(html.indexOf('function richChordClipboard('),html.indexOf('function pasteChordText(')),ctx);
const rich=ctx.richChordClipboard('<html>','plain source');
assert.match(rich,/\*\*Am\*\* Hello \*\*G\*\* world/);
assert.match(rich,/\*\*D\/F#\*\*/);
assert.doesNotMatch(rich,/bad/);
assert.equal(ctx.richChordClipboard('<html>','**Am** already marked'),'**Am** already marked');
console.log('Clipboard import: collapsed bold chord groups, intro, inline positions, text-over-chord rows, ordinary text, rich clipboard and direct UI.');
