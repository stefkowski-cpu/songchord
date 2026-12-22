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

// Older preview-only NAS client: preserve its search and import API while
// selecting the first usable preview from its already AI-ranked results.
assert.match(html,/type="hidden" id="webArtist" value=""/);
const selectionStart=html.indexOf('function bestPreviewButton() {');
const selectionEnd=html.indexOf('// Oeffnet die Trefferliste im Browser;',selectionStart);
const clicked=[];
const row=(name,ready,disabled,unclear=false)=>({
  querySelector(sel){
    if(sel==='button')return {disabled,click(){clicked.push(name);}};
    if(sel==='.nas-hit-ok')return ready?{}:null;
    if(sel==='.nas-hit-preview')return {textContent:unclear?'Format nicht eindeutig erkannt':'Andere Vorschau'};
    return null;
  }
});
let rows=[row('unavailable',false,false),row('ready-disabled',true,true),row('ready',true,false)];
const list={hidden:false,querySelectorAll:()=>rows,querySelector:()=>rows[0]};
const bestButton={hidden:true,disabled:true};
let update;
const compat={
  window:{SongChordNAS:true},SongChordNAS:{searchSongs(){}},
  byId:id=>id==='nasSearchResults'?list:bestButton,
  MutationObserver:class {constructor(fn){update=fn;}observe(){}}
};
vm.createContext(compat);vm.runInContext(html.slice(selectionStart,selectionEnd),compat);
compat.installBestImportCompatibility();
assert.equal(bestButton.hidden,false);
assert.equal(bestButton.disabled,false);
compat.importBestAvailable();
assert.deepEqual(clicked,['ready']);
rows=[row('unavailable',false,false),row('unclear',false,false,true)];
update();compat.importBestAvailable();
assert.deepEqual(clicked,['ready','unclear']);
rows=[row('waiting',true,true)];update();
assert.equal(bestButton.disabled,true);
list.hidden=true;update();assert.equal(bestButton.hidden,true);
compat.SongChordNAS.importBest=()=>clicked.push('native');
compat.importBestAvailable();
assert.deepEqual(clicked,['ready','unclear','native']);
console.log('Previous preview client compatibility passed (ready result, disabled states, native best path).');
