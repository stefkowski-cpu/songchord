const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const a=html.indexOf('// --- Wischen in Songliste'),b=html.indexOf('// SONG CRUD',a);assert(a>0&&b>a);
const saved=new Map([['last','b']]),store={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)};let hint=null,saves=0,draws=0;
const ctx={document:{},localStorage:store,rcStore:store,LAST_SONG_KEY:'last',currentSongId:'b',songs:['a','b','c'].map(id=>({id,title:id.toUpperCase()})),saveSongs(){saves++;},saveSongsSafe(){saves++;return true;},renderSongList(){draws++;},toast(text,label,run){hint={text,label,run};}};
vm.createContext(ctx);vm.runInContext(html.slice(a,b),ctx);const run=s=>vm.runInContext(s,ctx),ids=()=>run('songs.map(s=>s.id).join("")');
// Einrasten: Weg oder Schwung, nie auf die andere Seite durchrutschen
for(const [args,want] of [['-20,0,0',0],['-50,0,0',-1],['-20,-.8,0',-1],['-70,.8,0',0],['60,0,0',0],['100,0,0',1],['30,.6,0',1],['0,0,1',0],['90,0,1',0],['150,0,1',1],['-30,-1,1',0]])assert.equal(run('swipeEnd('+args+')'),want,args);
// Loeschen ohne Rueckfrage, Rueckgaengig an dieselbe Stelle
run('deleteSongNow("b")');assert.equal(ids(),'ac');assert.equal(run('currentSongId'),null);assert.equal(hint.label,'R\u00fcckg\u00e4ngig');
hint.run();assert.equal(ids(),'abc');hint.run();assert.equal(ids(),'abc');assert.equal(saved.get('last'),'b');assert.equal(saves,2);assert.equal(draws,2);
run('deleteSongNow("weg")');assert.equal(ids(),'abc');
run('deleteSongNow("c")');run('songs=[]');hint.run();assert.equal(ids(),'c');
console.log('Swipe: snap positions, instant delete, undo.');
