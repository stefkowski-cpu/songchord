const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const nas = fs.readFileSync(require('node:path').join(__dirname,'../songchord-nas.js'),'utf8');

const panel = (id, endId) => html.slice(html.indexOf('id="'+id+'"'), html.indexOf('id="'+endId+'"'));
assert.match(html, /id="navNew"[^>]*onclick="showNewSongMenu\(\)"/);
assert.match(html, /id="navList"[^>]*onclick="showSongList\(\)"[^>]*>[\s\S]*?Songkatalog<\/button>/);
const createPanel = panel('newSongPanel','catalogPanel');
assert.match(createPanel, /id="newSongQuery"/);
assert.match(createPanel, /onsubmit="event.preventDefault\(\); searchNewSong\(\)"/);
assert.match(createPanel, /Chords &amp; Lyrics im Internet suchen/);
assert.match(createPanel, /onclick="createNewSong\(\)"/);
assert.match(createPanel, /Song manuell eingeben/);
const catalogPanel = panel('catalogPanel','reviewView');
assert.match(catalogPanel, /id="songSearch"/);
assert.match(catalogPanel, /onclick="createFolder\(\)"/);
assert.doesNotMatch(catalogPanel, /onclick="createNewSong\(\)"/);
assert.match(html, /id="nasSearchBtn"[^>]*>[\s\S]*?Chords &amp; Lyrics suchen/);
assert.match(nas, /\['listView', 'prefsSheet'\]/);

const elements = new Map([
  ['catalogPanel',{hidden:false}], ['newSongPanel',{hidden:true}],
  ['newSongQuery',{value:''}], ['songSearch',{value:'queen bycicle race'}],
  ['nasOtherImportDetails',{open:false}], ['listToolbar',{hidden:false}],
  ['songListContainer',{innerHTML:''}]
]);
const el=id=>elements.get(id);
const calls=[];
const ctx={
  byId:el, document:{body:{dataset:{view:'listView'}},getElementById:el},
  window:{scrollY:87,scrollTo(x,y){calls.push(['scroll',y]);}},
  listScrollY:0, setView(id){ctx.document.body.dataset.view=id;},
  setHeader(title){calls.push(['header',title]);},
  setActiveNav(id){calls.push(['nav',id]);},
  toast(text){calls.push(['toast',text]);},
  openWebSearch(query){calls.push(['search',query]);},
  showImportModal(){calls.push(['importModal']);},
  songQuery:'queen bycicle race', songs:[],folders:[],
  searchSongs(){return [];},ic(){return '';},renderSongCard(s){return s.title;}
};
vm.createContext(ctx);
const start=html.indexOf('function showSongList() {');
const end=html.indexOf('function showSong(id) {',start);
vm.runInContext(html.slice(start,end),ctx);
const renderStart=html.indexOf('function renderSongList() {');
const renderEnd=html.indexOf('// ===============================================\n// SONG CRUD',renderStart);
vm.runInContext(html.slice(renderStart,renderEnd),ctx);
ctx.renderSongList();
assert.match(el('songListContainer').innerHTML,/openNewSongFromCatalog/);
assert.doesNotMatch(el('songListContainer').innerHTML,/openWebSearch/);
ctx.openNewSongFromCatalog();
assert.equal(el('catalogPanel').hidden,true);
assert.equal(el('newSongPanel').hidden,false);
assert.equal(el('newSongQuery').value,'queen bycicle race');
assert(!calls.some(c=>c[0]==='search'),'catalog transition does not start paid search');
assert(calls.some(c=>c[0]==='nav'&&c[1]==='navNew'));
ctx.searchNewSong();
assert(calls.some(c=>c[0]==='search'&&c[1]==='queen bycicle race'));
el('newSongQuery').value='  ';
const oldSearchCount=calls.filter(c=>c[0]==='search').length;
ctx.searchNewSong();
assert.equal(calls.filter(c=>c[0]==='search').length,oldSearchCount);
ctx.showOtherImports();
assert.equal(el('nasOtherImportDetails').open,true);
ctx.showSongList();
assert.equal(el('newSongPanel').hidden,true);
assert.equal(el('catalogPanel').hidden,false);
assert(calls.some(c=>c[0]==='nav'&&c[1]==='navList'));
assert.equal(calls[calls.length-1][1],87);
ctx.searchSongs=()=>[{s:{title:'Saved song'}}];
ctx.renderSongList();
assert.equal(el('songListContainer').innerHTML,'Saved song');
console.log('Navigation tests passed (separate new-song/catalog tabs, explicit web search, local search, alternate imports, scroll preservation).');

// The same verified-source gate works for the installed v25 and v26 clients,
// without changing their APIs. Unverified results are hidden before interaction.
assert.match(html,/type="hidden" id="webArtist" value=""/);
assert.match(html,/\.nas-hit:not\(\[data-verified="yes"\]\) \{ display:none !important; \}/);
const selectionStart=html.indexOf('let verifiedSearchEpoch = 0;');
const selectionEnd=html.indexOf('// Oeffnet die Trefferliste im Browser;',selectionStart);
const clicked=[];
const row=(name,ready,disabled,host='example.com',error='')=>{
  const button={disabled,click(){clicked.push(name);}};
  const attributes={};
  return {
    querySelector(sel){
      if(sel==='button')return button;
      if(sel==='.nas-hit-ok')return ready?{}:null;
      if(sel==='.nas-hit-title')return {href:'https://'+host+'/song'};
      return null;
    },
    querySelectorAll(sel){return sel==='.nas-hit-detail' && error?[{textContent:error}]:[];},
    getAttribute(k){return attributes[k];},setAttribute(k,v){attributes[k]=v;}
  };
};
let rows=[row('unavailable',false,false),row('ready-disabled',true,true),row('ready',true,false)];
const list={hidden:false,querySelectorAll:()=>rows};
const bestButton={hidden:true,disabled:true};
const status={textContent:'3 Treffer. Wähle eine Version.'};
const input={value:'the smiths'};
const calls2=[];
let update;
const compat={
  URL,window:{SongChordNAS:true},SongChordNAS:{searchSongs(){},resetSearch(){}},
  byId:id=>({nasSearchResults:list,nasBestImportBtn:bestButton,nasSearchStatus:status,webTitle:input,importModal:{classList:{contains:()=>true}}})[id],
  toast(){},
  MutationObserver:class {constructor(fn){update=fn;}observe(){}}
};
vm.createContext(compat);vm.runInContext(html.slice(selectionStart,selectionEnd),compat);
compat.installBestImportCompatibility();
assert.equal(bestButton.hidden,false);
assert.equal(bestButton.disabled,false);
assert.equal(rows[0].getAttribute('data-verified'),'no');
assert.equal(rows[2].getAttribute('data-verified'),'yes');
assert.match(status.textContent,/2 importierbare Treffer/);
compat.importBestAvailable();
assert.deepEqual(clicked,['ready']);
rows=[row('blocked',false,false,'www.e-chords.com'),row('unclear',false,false),row('later403',true,false,'example.com','Webseite nicht abrufbar (HTTP 403).')];
status.textContent='3 Treffer. Wähle eine Version.';
update();compat.importBestAvailable();
assert.deepEqual(clicked,['ready']);
assert.equal(bestButton.hidden,true);
assert(rows.every(r=>r.getAttribute('data-verified')==='no'));
assert.match(status.textContent,/Keine direkt importierbaren Treffer/);
rows=[row('waiting',true,true)];update();
assert.equal(bestButton.disabled,true);
list.hidden=true;update();assert.equal(bestButton.hidden,true);
list.hidden=false;
compat.SongChordNAS.importBest=()=>clicked.push('native');
rows=[row('blocked',false,false),row('ready-mixed',true,false)];update();compat.importBestAvailable();
assert.equal(clicked.at(-1),'ready-mixed');
rows=[row('ready-only',true,false)];update();compat.importBestAvailable();
assert.equal(clicked.at(-1),'native');

(async()=>{
  assert.equal(compat.alternateSourceQuery('song',['e-chords.com','e-chords.com','bad host','other.com']),'song -site:e-chords.com -site:other.com');
  assert.equal(compat.alternateSourceQuery('a'.repeat(160),['other.com']),'a'.repeat(160));
  // One extra search on all blocked first results; preserve the visible query.
  compat.SongChordNAS.searchSongs=async()=>{
    calls2.push(input.value);
    rows=calls2.length===1?[row('blocked',false,false,'www.e-chords.com')]:[row('readable',true,false,'other.com')];
    status.textContent='1 Treffer. Wähle eine Version.';
    update();
  };
  await compat.searchVerifiedSources();
  assert.deepEqual(calls2,['the smiths','the smiths -site:e-chords.com']);
  assert.equal(input.value,'the smiths');
  assert.equal(bestButton.hidden,false);
  // No second search when the initial response has at least one approved result.
  calls2.length=0;
  compat.SongChordNAS.searchSongs=async()=>{
    calls2.push(input.value);rows=[row('readable',true,false)];update();
  };
  await compat.searchVerifiedSources();
  assert.equal(calls2.length,1);
  // No endless retry when a search ignores the site exclusion hint.
  calls2.length=0;
  compat.SongChordNAS.searchSongs=async()=>{
    calls2.push(input.value);rows=[row('blocked',false,false,'e-chords.com')];update();
  };
  await compat.searchVerifiedSources();
  assert.equal(calls2.length,2);
  assert.equal(bestButton.hidden,true);
  assert.match(status.textContent,/Keine direkt importierbaren Treffer/);
  console.log('Verified source tests passed (preview gate, late 403, compatible best choice, bounded alternate search and original title).');
})().catch(err=>{console.error(err);process.exitCode=1;});
