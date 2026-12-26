const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(require('node:path').join(__dirname, '../index.html'), 'utf8');
const start = html.indexOf('// ===== Songsuche beim Tippen =====');
const end = html.indexOf('async function chooseDirectoryHit(', start);
const hits = {innerHTML:'',hidden:true};
const query = {value:'',focus(){}};
const clear = {hidden:true};
let tasks=[], calls=[], resolves=[];
const ctx = {
  byId:id=>({newSongHits:hits,newSongQuery:query,newSongClear:clear})[id],
  setTimeout(fn,ms){tasks.push(fn);return tasks.length-1;},
  clearTimeout(id){tasks[id]=null;},
  artistKey:s=>s.toLowerCase().replace(/^the /,'').replace(/\s/g,''),
  esc:s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'),
  ic:()=>'<svg></svg>'
};
vm.createContext(ctx);
vm.runInContext(html.slice(start,end),ctx);
const cover='https://e-cdn-images.dzcdn.net/images/cover/test/56x56.jpg';
const raw=[
  {title:'Hey Jude (Remastered 2015)',artist:'The Beatles',cover},
  {title:'Hey Jude',artist:'The Beatles',cover},
  {title:'Hey Jude (Take 1)',artist:'The Beatles',cover},
  {title:'Hey Jude (Take 2 - Remastered)',artist:'The Beatles',cover},
  {title:'Hey Jude (2015 Mix)',artist:'The Beatles',cover},
  {title:'Hey Jude',artist:'The Temptations',cover:'javascript:alert(1)'},
  {title:'Hey Jude Karaoke',artist:'Karaoke',cover},
  {title:'(I Can’t Get No) Satisfaction',artist:'Rolling Stones',cover},
  null
];
const result=ctx.normalizeDirectoryResults(raw,'beatles hey jude');
assert.equal(result.length,3);
assert.equal(result[0].title,'Hey Jude');assert.equal(result[0].artist,'The Beatles');assert.equal(result[0].cover,cover);
assert.equal(result[1].cover,'');assert.equal(result[2].title,'(I Can’t Get No) Satisfaction');
assert.equal(ctx.normalizeDirectoryResults(null,'x'),null);
const realSearch=ctx.searchDirectory;
ctx.searchDirectory=q=>new Promise(resolve=>{calls.push(q);resolves.push(resolve);});
(async()=>{
  query.value='be';ctx.onNewSongQuery();
  assert.match(hits.innerHTML,/Suche/);
  assert.match(hits.innerHTML,/chooseDirectoryHit\(-1, false\)/);
  assert.equal(calls.length,0);
  const first=tasks.at(-1)();
  query.value='beatles hey jude';ctx.onNewSongQuery();
  const second=tasks.at(-1)();
  assert.deepEqual(calls,['be','beatles hey jude']);
  resolves[1](result);await second;
  assert.match(hits.innerHTML,/Hey Jude/);
  assert.match(hits.innerHTML,/Selbst suchen/);
  assert.match(hits.innerHTML,/KI-Import/);
  assert.match(hits.innerHTML,/chooseDirectoryHit\(0, false\)/);
  assert.match(hits.innerHTML,/chooseDirectoryHit\(0, true\)/);
  assert.match(hits.innerHTML,/dzcdn\.net/);
  assert.doesNotMatch(hits.innerHTML,/Remastered|Take 1|javascript:alert/);
  const before=hits.innerHTML;
  resolves[0]([{title:'Old result',artist:'Old artist'}]);await first;
  assert.equal(hits.innerHTML,before,'late search cannot replace current results');
  query.value='';ctx.onNewSongQuery();
  assert.equal(hits.hidden,true);assert.equal(hits.innerHTML,'');
  // Ersatzverzeichnisse: der Reihe nach, Ausfall merken, veraltete Suche abbrechen
  assert.equal(ctx.normalizeDirectoryResults([{title:'a',artist:'b',cover:'https://is1-ssl.mzstatic.com/x/60x60bb.jpg'}],'a')[0].cover.length>0,true);
  assert.equal(ctx.normalizeDirectoryResults([{title:'a',artist:'b',cover:'https://mzstatic.com.evil.de/x.jpg'}],'a')[0].cover,'');
  const asked=[];ctx.Date=Date;ctx.asked=asked;ctx.answers={deezer:null,itunes:[{title:'vampire',artist:'Olivia Rodrigo'}],musicbrainz:[]};
  vm.runInContext("DIRECTORIES.forEach(d=>{const n=d[0];d[1]=async()=>{asked.push(n);const a=answers[n];if(a==='boom')throw Error('x');return a;};})",ctx);
  assert.equal((await realSearch('vampire'))[0].title,'vampire');assert.equal(asked.splice(0).join(),'deezer,itunes');
  await realSearch('vampire');assert.equal(asked.splice(0).join(),'itunes','unreachable directory is skipped for a while');
  ctx.answers.itunes='boom';assert.equal((await realSearch('x')).length,0);assert.equal(asked.splice(0).join(),'itunes,musicbrainz');
  ctx.answers.musicbrainz=null;assert.equal(await realSearch('x'),null);assert.equal(asked.splice(0).join(),'musicbrainz,deezer,itunes');
  assert.equal(await realSearch('x',()=>false),null);assert.equal(asked.length,0);
  console.log('Live directory tests passed (debounce, stale results, safe cover, deduplication, two actions, exact text fallback).');
})().catch(err=>{console.error(err);process.exitCode=1;});
