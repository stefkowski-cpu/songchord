const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const slice=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i,'missing '+a);return html.slice(i,j);};
const ctx={};vm.createContext(ctx);
vm.runInContext(slice('const plainChord =','function chordId(')+slice('function bandChordName(','function renderBand('),ctx);
for(const [a,b] of [['C','C'],['Dm7','Dm7'],['Cmaj7','Cmaj7'],['F#m7b5','F#m'],['Bbmaj9','Bb'],['E7sus4','E'],['G/B','G'],['C#dim7','C#']])assert.equal(ctx.bandChordName(a),b,a);
// Startseite: letzter Song, Sortierung als Auswahl, Umschalter nur als Icon mit Beschriftung fuer Screenreader
assert.match(html,/<div id="songHero"><\/div>/);assert.match(html,/class="sort-pick"><svg class="i lead"[^]{0,200}<select aria-label="Songs sortieren"/);
assert.match(html,/class="cover-toggle"[^]{0,260}aria-label=/);assert.doesNotMatch(html,/renderWall|cover-switch/);
assert.match(html,/knownOn = false, knownOpen = false/);
console.log('Home: chord names in the song stack, last song, sorting and cover toggle.');
