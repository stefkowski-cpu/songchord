const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
let id=0, renders=0;
const fields=Object.fromEntries(['rvKey','rvSourceKey','rvKeyHint','rvTitle','rvArtist','rvCapo'].map(id=>[id,{value:'',innerHTML:'',textContent:'',disabled:false}]));
fields.rvTitle.value='Own test song';fields.rvArtist.value='Own artist';fields.rvCapo.value='2';
const ctx={uid:()=>String(++id), byId:id=>fields[id], document:{getElementById:id=>fields[id]},
  renderReview(){renders++}, commitReviewEdit(){}, esc:s=>s, unifyArtist:s=>s,
  songs:[], addHistory(){}, saveSongs(){ctx.persisted=JSON.parse(JSON.stringify(ctx.songs));}, rememberSong(){},
  onSongSearch(){},currentSongId:"neu",showSong(id){ctx.shown=(ctx.shown||[]).concat(id);},startSongEditing(){ctx.edited=(ctx.edited||0)+1;},toast(){},rv:null};
fields.songSearch={value:''};
vm.createContext(ctx);
const slice=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
vm.runInContext(
  slice('const ALL_KEYS =','function getFilteredRoots(')+
  slice('const CHROMATIC_SHARP =','function transposeSong(')+
  slice('const CHORD_RE =','function importChordJson(')+
  slice('function reviewKeySemitone(','function renderReview()')+
  slice('function reviewMeta()','// Zurueck zum Textfeld')+
  slice('function saveReview(','// Chord-over-lyrics parser'),ctx);
function draft(raw, declared=''){
  const source=ctx.cleanChordSource(raw,true);
  ctx.rv={items:ctx.itemizeSong(source.text,source.adsAt),image:'',sourceUrl:'https://example.com/song'};
  ctx.initReviewKeys(declared);
}
function sections(){return JSON.parse(JSON.stringify(ctx.sectionsFromItems(ctx.rv.items)));}
function names(){return sections().flatMap(sec=>sec.lines.flatMap(line=>line.chords.map(ch=>ch.chord)));}
function words(){return sections().flatMap(sec=>sec.lines.map(line=>line.text));}
assert.match(html,/id="rvKey" onchange="changeReviewKey\(this.value\)"/);
assert.match(html,/id="rvSourceKey" onchange="changeReviewSourceKey\(this.value\)"/);
draft('Intro C G/B\n\n[Verse]\nC     Am7    F    G\nOriginal words here\nAnother short phrase\n\n[Chorus]\nF   C/E   G7   C\nMore original lyrics','C');
const originalNames=names(),originalWords=words();
assert.deepEqual(originalNames,['C','G/B','C','Am7','F','G','F','C/E','G7','C']);
assert.equal(fields.rvKey.value,'C');
assert.equal(fields.rvSourceKey.value,'C');
assert.match(fields.rvKeyHint.textContent,/Songquelle/);
assert.doesNotMatch(fields.rvKey.innerHTML,/value="Am"/);
ctx.changeReviewKey('D');
assert.deepEqual(names(),['D','A/C#','D','Bm7','G','A','G','D/F#','A7','D']);
assert.deepEqual(words(),originalWords);
assert.equal(sections()[0].label,'Intro');
assert.equal(fields.rvKey.value,'D');
assert.equal(fields.rvSourceKey.value,'C');
assert.equal(renders,1,'must refresh preview');
ctx.changeReviewKey('Eb');
assert.deepEqual(names(),['Eb','Bb/D','Eb','Cm7','Ab','Bb','Ab','Eb/G','Bb7','Eb']);
ctx.changeReviewKey('C');
assert.deepEqual(names(),originalNames,'no cumulative pitch drift');
assert.deepEqual(words(),originalWords);
ctx.changeReviewKey('D');
const preview=names();
ctx.saveReview();
assert.equal(ctx.rv,null);
assert.equal(ctx.persisted[0].key,'D');
assert.deepEqual(ctx.persisted[0].sections.flatMap(sec=>sec.lines.flatMap(l=>l.chords.map(c=>c.chord))),preview);
assert.equal(ctx.persisted[0].notes,'Kapo 2');
assert.equal(ctx.persisted[0].sourceUrl,'https://example.com/song');
// Estimate from a clearly tonal progression, not the old arbitrary C.
draft('[Verse]\nEb    Ab    Bb7    Eb\nOriginal verse\nEb   Cm    Ab    Bb7    Eb\nOriginal refrain');
assert.equal(fields.rvKey.value,'Eb');
assert.match(fields.rvKeyHint.textContent,/Geschätzt/);
const estimated=names();
ctx.changeReviewSourceKey('Ab');
assert.equal(fields.rvKey.value,'Ab');
assert.deepEqual(names(),estimated,'correcting the source before transposition leaves pitches untouched');
ctx.changeReviewKey('Bb');
assert.deepEqual(names(),['F','Bb','C7','F','F','Dm','Bb','C7','F']);
ctx.changeReviewSourceKey('Eb');
assert.equal(fields.rvKey.value,'Bb');
assert.deepEqual(names(),['Bb','Eb','F7','Bb','Bb','Gm','Eb','F7','Bb']);
assert.match(fields.rvKeyHint.textContent,/Manuell/);
// Minor stays minor; unknown metadata and no chords never cause bogus transposition.
draft('Am   Dm   E7   Am\nOwn lyrics','Am');
assert.doesNotMatch(fields.rvKey.innerHTML,/value="C"/);
ctx.changeReviewKey('Em');
assert.deepEqual(names(),['Em','Am','B7','Em']);
draft('Just an original lyric without chord symbols');
assert.equal(fields.rvSourceKey.value,'');
assert.equal(fields.rvKey.disabled,true);
ctx.changeReviewSourceKey('G');
assert.equal(fields.rvKey.disabled,false);
assert.equal(fields.rvKey.value,'G');
assert.deepEqual(words(),['Just an original lyric without chord symbols']);
// Compact chords stay in the same original columns on round-trip.
draft('C D F G\nOriginal lyric','C');
const columnsBefore=sections()[0].lines[0].chords.map(c=>c.charIndex);
ctx.changeReviewKey('Db');ctx.changeReviewKey('C');
assert.deepEqual(sections()[0].lines[0].chords.map(c=>c.charIndex),columnsBefore);
// Repeats and slash chords keep their musical meaning.
draft('Intro: / Am - - - / x8\n\n[Verse]\nAm/G   Dm    E7\nOriginal lyrics','Am');
ctx.changeReviewKey('Bm');
assert.deepEqual(names(),['Bm','Bm/A','Em','F#7']);
assert.match(words()[0],/x8/);
// A still-open manual line edit is committed before the target-key change.
vm.runInContext(slice('function commitReviewEdit()','function closeReviewEdit()'),ctx);
draft('C   G\nOriginal lyric','C');
ctx.rv.editing=ctx.rv.items[0].id;
fields.rvEdit={value:'Cmaj7   F\nEdited text'};
ctx.changeReviewKey('D');
assert.deepEqual(names(),['Dmaj7','G']);
assert.deepEqual(words(),['Edited text']);
assert(ctx.shown.length===1&&ctx.shown[0]==="neu"&&!ctx.edited,'saving opens the song');
draft('[C]Noch ein [G]Song');ctx.saveReview(true);assert.equal(ctx.edited,1,'save and edit opens the editor');assert.equal(ctx.rv,null);
assert.match(html,/onclick="saveReview\(true\)">Speichern &amp; editieren</);
console.log('Review transposition tests passed (immediate preview, persisted chords and key, root and slash bass, correctable estimate, minor mode, lyrics and repeats, round-trip positions).');

// Inline markers must become real chord tags before transposition and saving.
draft('C          G\n(C) Der Himmel (G) wird hell (Am) heute','C');
assert.deepEqual(names(),['C','G','Am']);
assert.deepEqual(words(),['Der Himmel wird hell heute']);
ctx.changeReviewKey('D');
assert.deepEqual(names(),['D','A','Bm']);
assert.deepEqual(words(),['Der Himmel wird hell heute']);
ctx.saveReview();
const imported=ctx.persisted[0];
assert.equal(imported.key,'D');
assert.equal(imported.sections[0].lines[0].text,'Der Himmel wird hell heute');
assert.deepEqual(imported.sections[0].lines[0].chords.map(c=>c.chord),['D','A','Bm']);
