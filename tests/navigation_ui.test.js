const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const nas = fs.readFileSync(require('node:path').join(__dirname,'../songchord-nas.js'),'utf8');

const panel = (id, endId) => html.slice(html.indexOf('id="'+id+'"'), html.indexOf('id="'+endId+'"'));
assert.doesNotMatch(html, /id="navNew"/);
assert.match(html, /id="addSongBtn"[^>]*onclick="addSong\(\)"/);
assert.match(html, /setHeader\('Neuer Song', true\)/);
assert.match(html, /id="navList"[^>]*onclick="showSongList\(\)"[^>]*>[\s\S]*?Songs<\/button>/);
const createPanel = panel('newSongPanel','catalogPanel');
assert.match(createPanel, /id="newSongQuery"/);
assert.match(createPanel, /oninput="onNewSongQuery\(\)"/);
assert.match(html, /api\.deezer\.com/);
assert.match(html, /setAttribute\('sandbox', 'allow-scripts'\)/);
assert.match(createPanel, /onsubmit="event.preventDefault\(\); byId\('newSongQuery'\).blur\(\)"/);
assert.match(createPanel, /id="newSongHits"/);
assert.doesNotMatch(createPanel, /Chords &amp; Lyrics suchen/);
assert.match(createPanel, /onclick="createNewSong\(\)"/);
assert.match(createPanel, /Selbst schreiben/);
const catalogPanel = panel('catalogPanel','reviewView');
assert.match(catalogPanel, /id="songSearch"/);
assert.match(catalogPanel, /onclick="createFolder\(\)"/);
assert.doesNotMatch(catalogPanel, /onclick="createNewSong\(\)"/);
assert.match(html, /id="nasSearchBtn"[^>]*>[\s\S]*?Chords &amp; Lyrics suchen/);
assert.match(nas, /\['listView', 'prefsSheet'\]/);

const elements = new Map([
  ['catalogPanel',{hidden:false}], ['newSongPanel',{hidden:true}],
  ['addSongBtn',{hidden:false}], ['nasPanel',{hidden:false}], ['importTitle',{textContent:''}], ['importModal',{classList:{add(){},contains(){return false;}}}],
  ['newSongQuery',{value:''}], ['songSearch',{value:'queen bycicle race'}],
  ['nasOtherImportDetails',{open:false}], ['listToolbar',{hidden:false}], ['catalogViews',{hidden:true,innerHTML:''}],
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
  onNewSongQuery(){calls.push(['live',el('newSongQuery').value]);},
  showImportModal(){calls.push(['importModal']);},
  homeTab:'songs', renderHomeTabs(){}, catalogView:'artists', songQuery:'queen bycicle race', songs:[],folders:[],
  searchSongs(){return [];},ic(){return '';},renderSongCard(s){return s.title;}
};
vm.createContext(ctx);
vm.runInContext(html.slice(html.indexOf('function pageScrollTarget()'),html.indexOf('const LAST_SONG_KEY')), ctx);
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
assert.equal(el('nasPanel').hidden,true);
assert(calls.some(c=>c[0]==='live'&&c[1]==='queen bycicle race'));
assert(calls.some(c=>c[0]==='header'&&c[1]==='Neuer Song'));
assert.equal(el('addSongBtn').hidden,true);
ctx.showOtherImports();
assert.equal(el('nasOtherImportDetails').open,true);
ctx.showSongList();
assert.equal(el('newSongPanel').hidden,true);
assert.equal(el('catalogPanel').hidden,false);
assert.equal(el('nasPanel').hidden,false);
assert(calls.some(c=>c[0]==='nav'&&c[1]==='navList'));
assert.equal(calls[calls.length-1][1],87);
ctx.searchSongs=()=>[{s:{title:'Saved song'}}];
ctx.renderSongList();
assert.equal(el('songListContainer').innerHTML,'Saved song');
console.log('Navigation tests passed (separate new-song/catalog tabs, explicit web search, local search, alternate imports, scroll preservation).');

// The source preview and reject flow are UI-only and compatible with the
// existing preview clients. Use a small DOM double, including real child order
// and capture-before-bubble click handling.
assert.match(html,/type="hidden" id="webArtist" value=""/);
assert.match(html,/\.nas-hit:not\(\[data-verified="yes"\]\) \{ display:none !important; \}/);
assert.match(html,/id="rvReject"[^>]*>Verwerfen<\/button>/);
const selectionStart=html.indexOf('let verifiedSearchEpoch = 0;');
const selectionEnd=html.indexOf('// Oeffnet die Trefferliste im Browser;',selectionStart);
const clicked=[], focused=[], scrolled=[];
class Element {
  constructor(tag='div',className='',value='') {
    this.tag=tag;this.className=className;this._text=value;this.children=[];this.parentElement=null;
    this.attrs={};this.isConnected=true;this.hidden=false;this.disabled=false;this.listeners={};
    this.classList={
      contains:c=>this.className.split(/\s+/).includes(c),
      add:c=>{if(!this.classList.contains(c)) this.className+=(this.className?' ':'')+c;},
      remove:c=>{this.className=this.className.split(/\s+/).filter(x=>x!==c).join(' ');}
    };
  }
  get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
  set textContent(value){this._text=value;this.children=[];}
  get nextElementSibling(){if(!this.parentElement)return null;return this.parentElement.children[this.parentElement.children.indexOf(this)+1]||null;}
  append(...nodes){for(const node of nodes){if(node.parentElement)node.parentElement.children=node.parentElement.children.filter(n=>n!==node);node.parentElement=this;this.children.push(node);}}
  querySelectorAll(sel){const m=n=>sel.startsWith('.')?n.classList.contains(sel.slice(1)):n.tag===sel;return this.children.flatMap(n=>[...(m(n)?[n]:[]),...n.querySelectorAll(sel)]);}
  querySelector(sel){return this.querySelectorAll(sel)[0]||null;}
  setAttribute(k,v){this.attrs[k]=String(v);}
  getAttribute(k){return this.attrs[k]||null;}
  removeAttribute(k){delete this.attrs[k];delete this[k];}
  addEventListener(type,fn,capture){(this.listeners[type]??=[]).push({fn,capture:!!capture});}
  click(){if(this.disabled)return;let stopped=false;const event={preventDefault(){},stopImmediatePropagation(){stopped=true;}};(this.listeners.click||[]).slice().sort((a,b)=>Number(b.capture)-Number(a.capture)).forEach(x=>{if(!stopped)x.fn(event);});}
  focus(){focused.push(this);}
  scrollIntoView(){scrolled.push(this);}
}
const row=(name,ready,disabled,host='example.com',error='',missingText=false)=>{
  const article=new Element('article','nas-hit');
  const source=new Element('a','nas-hit-title',name);source.href='https://'+host+'/'+name;
  article.append(source,new Element('div','nas-hit-host',host));
  if(ready){
    const chords=new Element('div','nas-hit-chords');
    chords.append(new Element('span','','Am'),new Element('span','','G'));
    article.append(new Element('div','nas-hit-detail','Recognized Test Sheet'),chords);
    if(!missingText)article.append(new Element('div','nas-hit-excerpt','Original test words …'));
    article.append(new Element('div','nas-hit-detail','Verse · Chorus'));
  }
  article.append(new Element('div','nas-hit-preview'+(ready?' nas-hit-ok':''),ready?'Akkorde und Textstruktur erkannt':'Keine Vorschau'));
  if(error)article.append(new Element('div','nas-hit-detail',error));
  const button=new Element('button','btn nas-hit-action','KI-Import');button.disabled=disabled;
  button.addEventListener('click',()=>clicked.push(name));
  article.append(button);
  return article;
};
const list=new Element('div'), bestButton=new Element('button'), status=new Element('p'), cancelButton=new Element('button');
const modal=new Element('div','modal-overlay visible'), input={value:'the smiths'};
const browserNodes=Object.fromEntries(['sourceBrowserModal','sourceBrowserHost','sourceBrowserExternal','sourceBrowserFrame','sourceBrowserHint','sourceBrowserImport','sourceBrowserClose'].map(id=>[id,new Element()]));
assert.match(html,/id="sourceBrowserFrame"[^>]*sandbox="allow-scripts"[^>]*referrerpolicy="no-referrer"/);
function setRows(rows){list.textContent='';list.append(...rows);list.hidden=false;}
let rows=[row('unavailable',false,false),row('ready-disabled',true,true),row('ready',true,false)];
setRows(rows);status.textContent='3 Treffer. Wähle eine Version.';
const calls2=[];let update, resets=0, returned='';
const compat={
  URL,window:{SongChordNAS:true},SongChordNAS:{searchSongs(){},resetSearch(){resets++;setRows([]);list.hidden=true;}},
  document:{createElement:tag=>new Element(tag)},
  byId:id=>({nasSearchResults:list,nasBestImportBtn:bestButton,nasSearchStatus:status,nasCancelImportBtn:cancelButton,webTitle:input,importModal:modal,...browserNodes})[id],
  toast(){},showNewSongMenu(q){returned=q;},showSongList(){throw Error('wrong navigation');},confirm(){throw Error('unexpected confirmation');},
  MutationObserver:class {constructor(fn){update=fn;}observe(){}}
};
vm.createContext(compat);vm.runInContext(html.slice(selectionStart,selectionEnd),compat);
compat.installBestImportCompatibility();
assert.equal(bestButton.hidden,false);
assert.equal(bestButton.disabled,false);
assert.equal(rows[0].getAttribute('data-verified'),'no');
assert.equal(rows[2].getAttribute('data-verified'),'yes');
assert.match(status.textContent,/2 Treffer mit Vorschau/);
const preview=rows[2].querySelector('.nas-source-preview');
assert.match(preview.textContent,/Erkannte ÜberschriftRecognized Test Sheet/);
assert.match(preview.textContent,/Erkannte AkkordeAmG/);
assert.match(preview.textContent,/Erkannte SongabschnitteVerse · Chorus/);
assert.match(preview.textContent,/Textprobe \(Ausschnitt\)Original test words/);
assert.equal(rows[2].querySelector('.nas-hit-browser').textContent,'Webseite prüfen');
const webBtn=rows[2].querySelector('.nas-hit-browser');
webBtn.click();
assert.equal(browserNodes.sourceBrowserModal.classList.contains('visible'),true);
assert.equal(browserNodes.sourceBrowserFrame.src,'https://example.com/ready');
assert.equal(browserNodes.sourceBrowserFrame.hidden,false);
assert.equal(browserNodes.sourceBrowserExternal.href,'https://example.com/ready');
assert.equal(modal.classList.contains('visible'),true,'underlying search remains open');
assert.deepEqual(clicked,[],'opening a browser preview must not import');
compat.closeSourceBrowser();
assert.equal(browserNodes.sourceBrowserModal.classList.contains('visible'),false);
assert.equal(browserNodes.sourceBrowserFrame.src,undefined);
assert.equal(browserNodes.sourceBrowserFrame.hidden,true);
const normalUrl=rows[2].querySelector('.nas-hit-title').href;
rows[2].querySelector('.nas-hit-title').href='http://example.com/ready';
compat.openSourceBrowser('http://example.com/ready',webBtn);
assert.equal(browserNodes.sourceBrowserFrame.hidden,true);
assert.equal(browserNodes.sourceBrowserExternal.href,'http://example.com/ready');
assert.match(browserNodes.sourceBrowserHint.textContent,/HTTP-Seite/);
compat.closeSourceBrowser();
rows[2].querySelector('.nas-hit-title').href=normalUrl;
assert.equal(rows[2].querySelector('.nas-hit-action').textContent,'KI-Import starten');
assert.equal(rows[2].querySelector('.nas-hit-reject').textContent,'Nicht geeignet');
update();assert.equal(rows[2].querySelectorAll('.nas-source-preview').length,1);
compat.SongChordNAS.importBest=()=>{throw Error('best preview must not start paid import');};
compat.importBestAvailable();
assert.deepEqual(clicked,[]);
assert.equal(scrolled.at(-1),rows[2]);
assert.equal(focused.at(-1),rows[2].querySelector('.nas-hit-title'));
// Reject without any paid call; survives rerender of identical source.
// Reject directly from the webpage modal without firing the importer.
rows[2].querySelector('.nas-hit-browser').click();
compat.rejectSourceInBrowser();
assert.deepEqual(clicked,[]);
assert.equal(browserNodes.sourceBrowserModal.classList.contains('visible'),false);
assert.equal(rows[2].getAttribute('data-verified'),'no');
rows=[row('ready',true,false),row('another',true,false)];setRows(rows);update();
assert.equal(rows[0].getAttribute('data-verified'),'no');
assert.equal(rows[1].getAttribute('data-verified'),'yes');
rows[1].querySelector('.nas-hit-reject').click();
assert.equal(rows[1].getAttribute('data-verified'),'no');
assert.deepEqual(clicked,[]);
// A verified sheet with an optional missing short text sample remains eligible.
rows=[row('blocked',false,false,'www.e-chords.com'),row('no-text',true,false,'example.com','',true),row('later403',true,false,'example.com','Webseite nicht abrufbar (HTTP 403).')];
setRows(rows);status.textContent='3 Treffer. Wähle eine Version.';
update();compat.importBestAvailable();
assert.deepEqual(clicked,[]);assert.equal(bestButton.hidden,false);
assert.equal(rows[0].getAttribute('data-verified'),'no');
assert.equal(rows[1].getAttribute('data-verified'),'yes');
assert.equal(rows[2].getAttribute('data-verified'),'no');
assert.match(rows[1].querySelector('.nas-source-preview').textContent,/Keine kurze Textprobe verfügbar/);
// Explicit import remains the only source-selection operation that calls the
// original native importer; cancel advances its epoch via resetSearch.
rows=[row('selected',true,false)];setRows(rows);update();
rows[0].querySelector('.nas-hit-browser').click();
compat.importSourceInBrowser();
assert.equal(browserNodes.sourceBrowserModal.classList.contains('visible'),false);
assert.deepEqual(clicked,['selected']);
assert.equal(cancelButton.hidden,false);
compat.cancelSourceImport();assert.equal(resets,1);
assert.equal(cancelButton.hidden,true);
assert.match(status.textContent,/abgebrochen. Nichts gespeichert/);
// A failed draft returns to the same search and rejects only its source.
rows=[row('draft',true,false),row('next',true,false)];setRows(rows);update();
const discardStart=html.indexOf('function discardReview() {');
const discardEnd=html.indexOf('function saveReview(',discardStart);
vm.runInContext('let rv={searchSelection:{url:"https://example.com/draft",query:"the smiths"}};'+html.slice(discardStart,discardEnd),compat);
modal.classList.remove('visible');
compat.discardReview();
assert.equal(input.value,'the smiths');
assert.equal(modal.classList.contains('visible'),true);
assert.equal(rows[0].getAttribute('data-verified'),'no');
assert.equal(rows[1].getAttribute('data-verified'),'yes');
assert.equal(resets,1,'discard preserves other source results');
(async()=>{
  assert.equal(compat.alternateSourceQuery('song',['e-chords.com','e-chords.com','bad host','other.com']),'song -site:e-chords.com -site:other.com');
  assert.equal(compat.alternateSourceQuery('a'.repeat(160),['other.com']),'a'.repeat(160));
  compat.SongChordNAS.searchSongs=async()=>{
    calls2.push(input.value);
    rows=calls2.length===1?[row('blocked',false,false,'www.e-chords.com')]:[row('readable',true,false,'other.com')];
    setRows(rows);status.textContent='1 Treffer. Wähle eine Version.';update();
  };
  await compat.searchVerifiedSources();
  assert.deepEqual(calls2,['the smiths','the smiths -site:e-chords.com']);
  assert.equal(input.value,'the smiths');
  assert.equal(bestButton.hidden,false);
  calls2.length=0;
  compat.SongChordNAS.searchSongs=async()=>{
    calls2.push(input.value);rows=[row('readable',true,false)];setRows(rows);update();
  };
  await compat.searchVerifiedSources();
  assert.equal(calls2.length,1);
  calls2.length=0;
  compat.SongChordNAS.searchSongs=async()=>{
    calls2.push(input.value);rows=[row('blocked',false,false,'e-chords.com')];setRows(rows);update();
  };
  await compat.searchVerifiedSources();
  assert.equal(calls2.length,2);
  assert.equal(bestButton.hidden,true);
  assert.match(status.textContent,/Keine direkt importierbaren Treffer/);
  console.log('Verified source preview tests passed (actual chord and text preview, browser modal and fallback, best choice without import, reject, draft discard, active cancel, bounded alternate search).');
})().catch(err=>{console.error(err);process.exitCode=1;});
