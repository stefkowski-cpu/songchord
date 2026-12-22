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
  const requests=[], reviews=[];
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
      else if(url.pathname.endsWith('/import'))result={text:'G\nOriginal test song',title:'Test',artist:'Own artist',image:'data:image/png;base64,QQ==',imageSource:'https://test.example/chords'};
      else throw Error('Unexpected request '+url);
      return {ok:true,status:200,json:async()=>result};
    }
  };
  vm.createContext(ctx);vm.runInContext(source,ctx);
  const api=ctx.window.SongChordNAS;api.init();
  element('webTitle').value='Test';element('webArtist').value='Own artist';
  await api.searchSongs();
  assert.equal(element('nasSearchResults').children.length,2);
  assert.equal(element('nasSearchResults').children[1].children[0].children[0].textContent,data.results[1].title);
  const button=element('nasSearchResults').children[0].children[1];
  button.listeners.click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(requests.length,2);
  assert.equal(requests[0].opts.headers.Authorization,'Bearer '+token);
  assert.deepEqual(JSON.parse(requests[0].opts.body),{title:'Test',artist:'Own artist'});
  const selected=JSON.parse(requests[1].opts.body);
  assert.equal(selected.url,'https://test.example/chords');
  assert.deepEqual(selected.image_sources,['https://other.example/song']);
  assert.equal(reviews.length,1);
  assert.equal(reviews[0][1].image,'data:image/jpeg;base64,QQ==');
  assert.equal(reviews[0][1].imageSource,'https://test.example/chords');
  assert.equal(reviews[0][2].title,'Test');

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
  assert.equal(songCtx.songs[0].imageSource,'https://test.example/chords');
  assert.equal(songCtx.saved,true);
  console.log('Search UI tests passed (results, selection, original URL, image review, persistent image and provenance).');
}
run().catch(e=>{console.error(e);process.exit(1);});
