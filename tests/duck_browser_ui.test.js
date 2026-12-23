const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(require('node:path').join(__dirname, '../index.html'), 'utf8');
class Element {
  constructor(tag='div',text='') {
    this.tag=tag;this._text=text;this.children=[];this.value='';this.hidden=false;this.disabled=false;this.attrs={};this.listeners={};
    const classes=new Set();
    this.classList={add:(...args)=>args.forEach(c=>classes.add(c)),remove:(...args)=>args.forEach(c=>classes.delete(c)),contains:c=>classes.has(c)};
  }
  get textContent(){return this._text;}
  set textContent(value){this._text=value;this.children=[];}
  append(...nodes){this.children.push(...nodes);}
  setAttribute(k,v){this.attrs[k]=v;}
  removeAttribute(k){delete this.attrs[k];delete this[k];}
  addEventListener(type,fn){this.listeners[type]=fn;}
  querySelectorAll(selector){return this.children.flatMap(n=>[...(selector==='[data-ddg-action]'&&'data-ddg-action' in n.attrs?[n]:[]),...n.querySelectorAll(selector)]);}
  blur(){}
  click(){return this.listeners.click?.();}
}
const ids=['newSongQuery','importModal','duckBrowserModal','importTitle','nasSearchStatus','duckQuery','duckManualUrl','duckResults','duckExternalSearch','duckStatus','duckManualForm','duckProvider','rvReject'];
const nodes=Object.fromEntries(ids.map(id=>[id,new Element()]));
const calls=[], reviews=[];
let delay=false, resolveAuto, blockSearch=false, alternative=false;
const data={text:'G\nOriginal test song',title:'Test song',artist:'Own artist',sourceUrl:'https://second.example/test',sourcesChecked:2};
let epoch=0;
const api={
  async searchBrowser(query){calls.push(['duck',query]);if(blockSearch)throw Error('HTTP 202');return {provider:alternative?'OpenAI':'DuckDuckGo',results:Array.from({length:6},(_,i)=>({title:'Source '+(i+1),url:'https://'+(i===1?'second':'source'+i)+'.example/test'}))};},
  async importBrowserUrl(url,song){calls.push(['exact',url,song.title,song.artist]);return {...data,sourceUrl:url};},
  async autoImport(song,progress){calls.push(['auto',song.title,song.artist]);progress('KI vergleicht');
    if(delay)await new Promise(r=>resolveAuto=r);return data;}
};
const ctx={URL,byId:id=>nodes[id],window:{SongChordNAS:api},SongChordNAS:api,toast(){},rv:null,
  get verifiedSearchEpoch(){return epoch;},
  showImportModal(){epoch++;nodes.importModal.classList.add('visible');},
  closeImportModal(){epoch++;nodes.importModal.classList.remove('visible');},
  createPreviewElement:(tag,cls,text)=>new Element(tag,text),
  openReview(text,meta,suggested){reviews.push({text,meta,suggested});ctx.rv={};},
  normalizeImportedImage:async()=>'',setTimeout
};
vm.createContext(ctx);
vm.runInContext(html.slice(html.indexOf('function pageScrollTarget()'),html.indexOf('const LAST_SONG_KEY')), ctx);
const start=html.indexOf('async function chooseDirectoryHit(i, directlyImport) {'),end=html.indexOf('function browserSearchFromModal()',start);
vm.runInContext('function directoryHitAt(){return {title:"Test song",artist:"Own artist"};}'+html.slice(start,end),ctx);
(async()=>{
  await ctx.chooseDirectoryHit(0,false);
  assert.deepEqual(calls,[['duck','Own artist Test song chords lyrics']]);
  assert(nodes.duckBrowserModal.classList.contains('visible'));
  assert.equal(nodes.duckResults.children.length,5);
  assert.equal(nodes.duckManualForm.hidden,true);
  assert.equal(reviews.length,0);
  // The actual second link opens the original in a new tab; its import button selects exactly that URL.
  const [view,imp]=nodes.duckResults.children[1].children[1].children;
  assert.equal(view.href,'https://second.example/test');
  assert.equal(view.target,'_blank');
  assert.equal(view.textContent,'Im Browser öffnen');
  assert.equal(nodes.duckResults.children[1].children[0].children[0].href,view.href);
  assert.match(nodes.duckProvider.textContent,/DuckDuckGo · Suchergebnisse/);
  assert.equal(imp.textContent,'KI-Import');
  await imp.click();
  assert.deepEqual(calls.at(-1),['exact','https://second.example/test','Test song','Own artist']);
  assert.equal(reviews[0].meta.sourceUrl,'https://second.example/test');
  assert.equal(ctx.rv.fromDuckBrowser,true);
  // KI selects through autoImport, no DuckDuckGo call or first-source import.
  await ctx.chooseDirectoryHit(0,true);
  assert.deepEqual(calls.at(-1),['auto','Test song','Own artist']);
  assert.equal(reviews[1].meta.sourceUrl,'https://second.example/test');
  assert.equal(reviews[1].meta.sourcesChecked,2);
  assert.equal(ctx.rv.fromDuckBrowser,false);
  // A closed UI cannot open a draft from a late AI response.
  delay=true;
  const pending=ctx.chooseDirectoryHit(0,true);
  ctx.closeImportModal();
  resolveAuto();await pending;
  assert.equal(reviews.length,2);
  alternative=true;
  await ctx.chooseDirectoryHit(0,false);
  assert.equal(nodes.duckResults.children.length,5,'202 fallback must render actual rows');
  assert.match(nodes.duckProvider.textContent,/KI-Websuche.*nicht DuckDuckGo/);
  assert.match(nodes.duckExternalSearch.href,/duckduckgo\.com/);
  assert.equal(nodes.duckManualForm.hidden,true);
  assert.equal(reviews.length,2,'search must not automatically import');
  const altImport=nodes.duckResults.children[1].children[1].children[1];
  await altImport.click();
  assert.deepEqual(calls.at(-1),['exact','https://second.example/test','Test song','Own artist']);
  assert.equal(reviews.length,3);
  assert.equal(ctx.rv.fromDuckBrowser,true);
  blockSearch=true;
  await ctx.chooseDirectoryHit(0,false);
  assert.match(nodes.duckStatus.textContent,/HTTP 202/);
  assert.equal(nodes.duckManualForm.hidden,false);
  assert.match(nodes.duckExternalSearch.href,/duckduckgo\.com/);
  assert.equal(reviews.length,3);
  ctx.closeDuckBrowser();
  assert.match(html,/id="duckExternalSearch"[^>]*>DuckDuckGo-Ergebnisse im Browser öffnen/);
  console.log('DuckDuckGo modal tests passed (independent search, exact second-source import, automatic KI selection, cancellation, external fallback).');
})().catch(err=>{console.error(err);process.exitCode=1;});
