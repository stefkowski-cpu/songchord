const assert = require('node:assert/strict');
const {webcrypto} = require('node:crypto');
global.crypto = webcrypto;
const {mergeBooks, hashes, countPending} = require('../songchord-nas.js');
const book = (songs=[], folders=[]) => ({songs, folders});
const S = (id, title, extra={}) => ({id, title, sections:[], createdAt:'2026-12-21', ...extra});
(async () => {
  let seq=0, id=()=> 'copy'+(++seq);
  let result = await mergeBooks(book([S('a','Local',{image:'data:image/jpeg;base64,QQ=='})]), book([S('b','Remote')]), {}, id);
  assert.equal(result.book.songs.length, 2);
  assert.equal(result.book.songs.find(s=>s.id==='a').image,'data:image/jpeg;base64,QQ==');
  let old=book([S('a','Old')]); let base=await hashes(old);
  result = await mergeBooks(book([S('a','Edited')]), old, base, id);
  assert.equal(result.book.songs[0].title,'Edited');
  result = await mergeBooks(old, book([S('a','Server edit')]), base, id);
  assert.equal(result.book.songs[0].title,'Server edit');
  result = await mergeBooks(book([S('a','New local')]), book([S('a','New remote')]), base, id);
  assert.equal(result.conflicts,1); assert.equal(result.book.songs.length,2);
  assert(result.book.songs.some(x=>x.title==='New local (Sync-Konflikt)'));
  assert(result.book.songs.some(x=>x.title==='New remote'));
  result = await mergeBooks(book(),old,base,id); assert.equal(result.book.songs.length,0);
  result = await mergeBooks(old,book(),base,id); assert.equal(result.book.songs.length,0);
  result = await mergeBooks(book([S('a','Edited')]),book(),base,id);
  assert.equal(result.conflicts,1); assert.equal(result.book.songs.length,1); assert.equal(result.book.songs[0].title,'Edited'); assert.equal(result.book.songs[0].id,'a','geaendert schlaegt geloescht, Setlists zeigen weiter darauf');
  result = await mergeBooks(book(),book([S('a','Edited remote')]),base,id);
  assert.equal(result.book.songs[0].title,'Edited remote');
  assert.equal(countPending(await hashes(book()),base),1);
  assert.equal(countPending(await hashes(old),base),0);
  result = await mergeBooks(book([S('a','Old',{folderId:'f'})],[{id:'f',name:'Band'}]),book(),{},id);
  assert.equal(result.book.songs[0].folderId,'f'); assert.equal(result.book.folders.length,1);
  console.log('Sync tests passed (merge, image, add/edit/delete, conflicts, pending, folders).');
})().catch(err=>{console.error(err);process.exit(1);});

// Setlists reisen als Ordner-Eintrag: unveraendert, mit Loeschen und Konflikt wie Ordner
(async()=>{
  const assert=require('node:assert/strict'),{hashes,mergeBooks}=require('../songchord-nas.js');
  const set={id:'g1',name:'Hof',color:'#0f3460',kind:'setlist',date:'',time:'',items:[{id:'i',songId:'s'}],createdAt:'2026-12-27T10:00:00Z'};
  let m=await mergeBooks({songs:[],folders:[set]},{songs:[],folders:[]},{},()=>'neu');assert.deepEqual(m.book.folders,[set]);
  const base=await hashes({songs:[],folders:[set]});
  m=await mergeBooks({songs:[],folders:[]},{songs:[],folders:[set]},base,()=>'neu');assert.equal(m.book.folders.length,0,'local delete wins over unchanged remote');
  m=await mergeBooks({songs:[],folders:[{...set,items:[]}]},{songs:[],folders:[{...set,date:'2027-01-01'}]},base,()=>'neu');assert.equal(m.conflicts,1);assert.equal(m.book.folders.length,2);assert(m.book.folders.every(f=>f.kind==='setlist'));
  // Beide Seiten benennen Song, Ordner und Setlist um: Kopien dieses Geraets gehoeren zusammen
  const all=(n)=>({songs:[{id:'s',title:'Song '+n,createdAt:'2026-01-01',sections:[],folderIds:['o'],folderId:'o'}],folders:[{id:'o',name:'Ordner '+n},{...set,name:'Liste '+n}]});let k=0;
  m=await mergeBooks(all('lokal'),all('fern'),await hashes(all('alt')),()=>'neu'+(++k));assert.equal(m.conflicts,3);
  const by=(l,x,f)=>l.find(y=>y[f].startsWith(x)),song=by(m.book.songs,'Song lokal','title'),far=by(m.book.songs,'Song fern','title');
  assert.equal(song.folderId,by(m.book.folders,'Ordner lokal','name').id);assert.equal(far.folderId,'o');
  assert.equal(by(m.book.folders,'Liste lokal','name').items[0].songId,song.id);assert.equal(by(m.book.folders,'Liste fern','name').items[0].songId,'s');
  console.log('Setlists over NAS merge passed');
})().catch(e=>{console.error(e);process.exit(1);});
