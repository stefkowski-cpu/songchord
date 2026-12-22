const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {webcrypto} = require('node:crypto');
const source = fs.readFileSync(require('node:path').join(__dirname,'../songchord-nas.js'),'utf8');
const html = fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');

function node(tag='div') {
  return {
    tag, children:[], _text:'', value:'', hidden:false, disabled:false, listeners:{},
    get textContent(){return this._text;},
    set textContent(value){this._text=value;this.children=[];},
    classList:{contains(name){return name==='visible';}},
    append(...items){this.children.push(...items);},
    addEventListener(name,fn){this.listeners[name]=fn;},
    querySelectorAll(tag){return this.children.flatMap(n=>[...(n.tag===tag?[n]:[]),...n.querySelectorAll(tag)]);}
  };
}
async function run(){
  const url='https://songchord-heim.synology.me:8794/songchord/';
  const token='z'.repeat(43), nodes=new Map();
  const element=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);};
  const values=new Map([['songchord_nas_config_v1',JSON.stringify({url,token})]]);
  const requests=[], reviews=[]; let importAttempts=0, bestAttempts=0, holdImport=false, releaseImport;
  const data={results:[
    {url:'https://test.example/chords',title:'Test chords v1'},
    {url:'https://other.example/song',title:'<img onerror=alert(1)> Test v2'},
    {url:'javascript:alert(1)',title:'bad'}
  ]};
  const ctx={
    URL, TextEncoder, AbortController, crypto:webcrypto,
    localStorage:{getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)},
    location:{hostname:'stefkowski-cpu.github.io',href:'https://stefkowski-cpu.github.io/songchord/'},
    document:{getElementById:element,createElement:tag=>node(tag),querySelector:()=>null,
      body:{dataset:{view:'listView'}},addEventListener(){}},
    window:{addEventListener(){}}, setTimeout:()=>1,clearTimeout(){},setInterval(){},
    songs:[],folders:[],currentSongId:null,uid:()=> 'fresh', toast(){},renderSongList(){},getSong(){},
    closeImportModal(){}, openReview(...args){reviews.push(args);},
    normalizeImportedImage:async image=>image?'data:image/jpeg;base64,QQ==':'',
    fetch:async (url, opts)=>{
      requests.push({url:url.href,opts});
      let result;
      if(url.pathname.endsWith('/search'))result=data;
      else if(url.pathname.endsWith('/preview'))result={previews:[
        {url:'https://test.example/chords',status:'unavailable'},
        {url:'https://other.example/song',status:'ready',heading:'Actual Test Song',chords:['Am','G'],excerpt:'Original test words',sections:['Verse','Chorus']}
      ]};
      else if(url.pathname.endsWith('/auto-import')){
        if (++bestAttempts===1) return {ok:false,status:422,json:async()=>({error:'Kein sicherer Vergleich'})};
        result={text:'G\nOriginal test song',title:'Actual Test Song',artist:'Own artist',sourceUrl:'https://other.example/song',sourcesChecked:1};
      }
      else if(url.pathname.endsWith('/import')){
        if(holdImport) await new Promise(resolve=>{releaseImport=resolve;});
        if (++importAttempts===1) return {ok:false,status:422,json:async()=>({error:'Seite nicht abrufbar'})};
        result={text:'G\nOriginal test song',title:'Actual Test Song',artist:'Own artist',image:'data:image/png;base64,QQ==',imageSource:'https://other.example/song',sourceUrl:'https://other.example/song'};
      }
      else throw Error('Unexpected request '+url);
      return {ok:true,status:200,json:async()=>result};
    }
  };
  vm.createContext(ctx);vm.runInContext(source,ctx);
  const api=ctx.window.SongChordNAS;api.init();
  element('webTitle').value='own artist tset song';
  await api.searchSongs();
  assert.equal(requests.length,2);
  assert.equal(reviews.length,0);
  assert.equal(requests[0].opts.headers.Authorization,'Bearer '+token);
  assert.deepEqual(JSON.parse(requests[0].opts.body),{title:'own artist tset song',artist:''});
  assert.deepEqual(JSON.parse(requests[1].opts.body),{urls:['https://test.example/chords','https://other.example/song']});
  const list=element('nasSearchResults');
  assert.equal(list.children.length,2);
  assert.equal(element('nasBestImportBtn').hidden,false);
  assert.equal(list.children[1].children[0].textContent,data.results[1].title);
  assert(list.children[1].children.some(n=>n.textContent==='Original test words …'));
  await list.children[0].querySelectorAll('button')[0].listeners.click();
  assert.equal(requests.length,3);
  assert.equal(reviews.length,0);
  assert.equal(list.children.length,2);
  await list.children[1].querySelectorAll('button')[0].listeners.click();
  assert.equal(requests.length,4);
  assert.deepEqual(JSON.parse(requests[3].opts.body),{url:'https://other.example/song'});
  assert.equal(reviews.length,1);
  assert.equal(reviews[0][1].title,'Actual Test Song');
  assert.equal(reviews[0][1].image,'data:image/jpeg;base64,QQ==');
  assert.equal(reviews[0][1].imageSource,'https://other.example/song');
  assert.equal(reviews[0][1].sourceUrl,'https://other.example/song');
  assert.equal(reviews[0][2].title,'own artist tset song');

  await api.importBest();
  assert.equal(requests.length,5);
  assert.deepEqual(JSON.parse(requests[4].opts.body),{
    title:'own artist tset song',artist:'',urls:['https://other.example/song','https://test.example/chords'],free_query:true});
  assert.equal(reviews.length,1);
  assert.equal(list.children.length,2);
  await api.importBest();
  assert.equal(requests.length,6);
  assert.equal(reviews.length,2);
  assert.equal(reviews[1][1].title,'Actual Test Song');
  assert.equal(reviews[1][1].sourceUrl,'https://other.example/song');

  // One tap on a directory hit: search, preview gate, import of verified sources only.
  const steps=[];
  const auto=await api.autoImport({title:'Test',artist:'Own artist'},text=>steps.push(text));
  assert.equal(auto.title,'Actual Test Song');
  assert.equal(auto.sourceUrl,'https://other.example/song');
  const bodies=requests.slice(6).map(r=>[new URL(r.url).pathname.split('/').pop(),JSON.parse(r.opts.body)]);
  assert.deepEqual(bodies.map(b=>b[0]).filter(x=>x!=='library').slice(-3),['search','preview','auto-import']);
  assert.deepEqual(bodies.at(-1)[1],{title:'Test',artist:'Own artist',urls:['https://other.example/song'],free_query:true});
  assert(steps.length>=3);
  bestAttempts=0; // next answer is 422
  await assert.rejects(api.autoImport({title:'Test',artist:''},()=>{}),e=>e.none&&/Keine importierbaren Chords/.test(e.message));
  data.results=[];
  await assert.rejects(api.autoImport({title:'Test',artist:''},()=>{}),e=>e.none);
  data.results=[{url:'https://test.example/chords',title:'x'}]; // only blocked pages: one bounded retry
  const before=requests.length;
  await assert.rejects(api.autoImport({title:'Test',artist:''},()=>{}),e=>e.none);
  const retry=requests.slice(before).filter(r=>r.url.endsWith('/search')).map(r=>JSON.parse(r.opts.body).title);
  assert.deepEqual(retry,['Test','Test -site:test.example']);
  api.resetSearch();
  assert.equal(element('nasBestImportBtn').hidden,true);
  assert.equal(list.children.length,0);
  // Directory rows use one action click: find verified sources and either
  // open the exact original page or start its import, without a second CTA.
  let searches=0, imported=0, browsers=0, candidate=true, delay=false, releaseSearch;
  let epoch=0;
  const queryField={value:''}, titleField={textContent:''}, statusField={textContent:''};
  const input={value:'Test song Own artist',blur(){}};
  const classes=new Set();
  const modal={classList:{add(c){classes.add(c);},contains(c){return classes.has(c);}}};
  const button={click(){imported++;}};
  const row={querySelector(){return {id:'browser'};}};
  const hitCtx={
    byId:id=>({newSongQuery:input,importModal:modal,webTitle:queryField,importTitle:titleField,nasSearchStatus:statusField})[id],
    showImportModal(){classes.add('visible');queryField.value='';},
    window:{SongChordNAS:true},verifiedSearchRunning:false,
    get verifiedSearchEpoch(){return epoch;},
    async searchVerifiedSources(){epoch++;searches++;if(delay)await new Promise(r=>releaseSearch=r);},
    sourceRows:()=>candidate?[row]:[],sourceIsVerified:()=>true,sourceURL:r=>{assert.equal(r,row);return 'https://other.example/song';},
    openSourceBrowser(url){assert.equal(url,'https://other.example/song');browsers++;},
    bestPreviewButton:()=>button,toast(){},setTimeout
  };
  vm.createContext(hitCtx);
  const hitStart=html.indexOf('async function chooseDirectoryHit(i, directlyImport) {'),hitEnd=html.indexOf('function browserSearchFromModal()',hitStart);
  vm.runInContext('function directoryHitAt(i){return i===0 ? {title:"Test song",artist:"Own artist"} : {title:byId("newSongQuery").value,artist:""};}'+html.slice(hitStart,hitEnd),hitCtx);
  await hitCtx.chooseDirectoryHit(0,false);
  assert.equal(queryField.value,'Own artist Test song');
  assert.equal(titleField.textContent,'Test song · Own artist');
  assert.equal(searches,1);assert.equal(browsers,1);assert.equal(imported,0);
  classes.clear();
  await hitCtx.chooseDirectoryHit(0,true);
  assert.equal(searches,2);assert.equal(imported,1);
  classes.clear();candidate=false;
  await hitCtx.chooseDirectoryHit(-1,true);
  assert.equal(queryField.value,'Test song Own artist');
  assert.equal(imported,1,'no verified source: no import');
  classes.clear();candidate=true;delay=true;
  const loading=hitCtx.chooseDirectoryHit(0,true);
  classes.clear();epoch++;
  releaseSearch();await loading;
  assert.equal(imported,1,'closing the dialog invalidates late actions');
  // A late server reply from the unchanged client cannot open a cancelled draft.
  data.results=[{url:'https://other.example/song',title:'Test'}];
  holdImport=true;
  await api.searchSongs();
  const lateImport=list.children[0].querySelectorAll('button')[0].listeners.click();
  assert.equal(typeof releaseImport,'function');
  const reviewCount=reviews.length;
  api.resetSearch();
  releaseImport();
  await lateImport;
  assert.equal(reviews.length,reviewCount);
  assert.equal(list.children.length,0);


  // Run the existing song-creation routine to verify image and provenance persistence.
  const start=html.indexOf('function createImportedSong(meta, sections) {');
  const end=html.indexOf('\nfunction importChordJson(',start);
  assert(start>=0&&end>start);
  const songCtx={songs:[],uid:()=> 'id',addHistory(){},saveSongs(){songCtx.saved=true;},
    rememberSong(){},byId:()=>({value:''}),onSongSearch(){},showSongList(){},toast(){}};
  vm.createContext(songCtx);
  vm.runInContext(html.slice(start,end),songCtx);
  assert.equal(songCtx.createImportedSong(reviews[0][1],[]),true);
  assert.equal(songCtx.songs[0].image,'data:image/jpeg;base64,QQ==');
  assert.equal(songCtx.songs[0].imageSource,'https://other.example/song');
  assert.equal(songCtx.songs[0].sourceUrl,'https://other.example/song');
  assert.equal(songCtx.saved,true);
  console.log('Search tests passed (free query, immediate library search, individual and best import, failure fallback, image/source persistence).');
}
run().catch(e=>{console.error(e);process.exit(1);});
