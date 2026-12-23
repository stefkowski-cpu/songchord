const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
let id=0;
const ctx={uid:()=>String(++id)};
vm.createContext(ctx);
const parser=html.slice(html.indexOf('const CHORD_RE ='),html.indexOf('function createImportedSong('));
const doubts=html.slice(html.indexOf('function markDoubts('),html.indexOf('function renderReview()'));
vm.runInContext(parser+doubts,ctx);
const original='Intro: / Am - - - / x8\n\n[Verse]\nAm\nAn original line\n\n\nWe watch the moon\n\n\nA short phrase\n\n\nF\nThe wind is warm\nStill here';
for(const ai of [false,true]){
  const cleaned=ctx.cleanChordSource(original,ai);
  assert.equal(Object.keys(cleaned.adsAt).length,0,'short isolated lyrics must not be deleted');
  const items=ctx.markDoubts(ctx.itemizeSong(cleaned.text,cleaned.adsAt),ai);
  assert.equal(items.filter(it=>it.ad!==undefined||it.doubt).length,0);
  const sections=ctx.sectionsFromItems(items);
  assert.equal(sections[0].label,'Intro');
  assert.equal(sections[0].lines[0].chords[0].chord,'Am');
  assert.match(sections[0].lines[0].text,/x8/);
  const lyrics=sections.flatMap(sec=>sec.lines.map(line=>line.text)).join('\n');
  for(const line of ['We watch the moon','A short phrase','Still here']) assert(lyrics.includes(line));
}
const manual=ctx.cleanChordSource('Am F\nOriginal text\nAdvertisement\nG C\nMore original text');
assert(Object.values(manual.adsAt).flat().includes('Advertisement'));
const ai=ctx.cleanChordSource('Am F\nOriginal text\nAd\nG C\nMore original text',true);
assert.equal(Object.keys(ai.adsAt).length,0);
assert.match(ai.text,/\nAd\n/);

// Cancel/back from either review restores exactly the previous list and scroll.
const actions=[];
const modal={classList:{add(x){actions.push(['modal',x])}}};
const nodes={duckBrowserModal:modal,duckStatus:{}};
const nav={rv:null,duckSong:{title:'Test song'},window:{scrollTo(x,y){actions.push(['scroll',y])}},
  document:{body:{dataset:{view:'reviewView'}}},byId:id=>nodes[id],
  showNewSongMenu(){actions.push(['new']);},showSongList(){throw Error('wrong destination');},
  reviewToText(){throw Error('wrong destination');},
  confirm(){throw Error('unnecessary confirmation');}};
vm.createContext(nav);
vm.runInContext(html.slice(html.indexOf('function pageScrollTarget()'),html.indexOf('const LAST_SONG_KEY')), nav);
vm.runInContext(html.slice(html.indexOf('function navigateBack()'),html.indexOf('// Zentrale Stelle fuer Ansichtswechsel'))+
  html.slice(html.indexOf('function discardReview()'),html.indexOf('function saveReview()')),nav);
nav.rv={fromDirectory:true,fromDuckBrowser:true,returnScroll:140};
nav.navigateBack();
assert.deepEqual(actions,[['new'],['scroll',140],['modal','visible']]);
assert.equal(nav.rv,null);
actions.length=0;
nav.rv={fromDirectory:true,fromDuckBrowser:false,returnScroll:55};
nav.discardReview();
assert.deepEqual(actions,[['new'],['scroll',55]]);
assert.equal(nav.rv,null);
console.log('Review tests passed (no false ad or chordless lyric warnings, intro/repeat recognition, back to exact song/source result lists).');
