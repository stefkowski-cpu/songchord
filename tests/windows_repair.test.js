// Mehrere Fenster und beschaedigte Eintraege (nur SongChord: RubiChord prueft Revisionen in IndexedDB)
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),i=html.indexOf('// --- Pruefen und Heilen'),j=html.indexOf('function saveSongs()',i);assert(i>0&&j>i);
let n=0;const ctx={uid:()=>'n'+(++n),localStorage:{},normalizeCredits:c=>c&&c.music?c:undefined,validGrip:()=>true,parseChordRoot:k=>/^[A-G]/.test(k)?{root:k[0]}:null,noteToSemitone:()=>0,toast(){}};vm.createContext(ctx);vm.runInContext(html.slice(i,j),ctx);
const run=s=>vm.runInContext(s,ctx),S=(id,t)=>({id,title:t}),merge=(b,t,m,busy)=>{Object.assign(ctx,{b,t,m,busy:busy||null});const r=JSON.parse(run('JSON.stringify(mergeWindows(b,t,m,"title",busy))'));return [r.list.map(x=>x.title).join(),r.conflicts];};
const base=[S('a','A'),S('b','B')];
assert.deepEqual(merge(base,[S('a','A2'),S('b','B')],[S('a','A'),S('b','B2')]),['A2,B2',0]);
assert.deepEqual(merge(base,[S('a','A2'),S('b','B')],[S('a','A3'),S('b','B')]),['A3,A2 (anderes Fenster),B',1]);
assert.deepEqual(merge(base,[S('b','B')],[S('a','A'),S('b','B2')]),['B2',0],'drueben geloescht');
assert.deepEqual(merge(base,[S('b','B')],[S('a','A2'),S('b','B')]),['A2,B',0],'geaendert schlaegt geloescht');
assert.deepEqual(merge(base,base,[S('b','B')]),['B',0],'hier geloescht');
assert.deepEqual(merge(base,[S('c','C'),...base],[S('d','D'),...base]),['C,D,A,B',0],'beide neu');
assert.deepEqual(merge(base,[S('a','A2'),S('b','B')],base,'a'),['A,A2 (anderes Fenster),B',1],'offener Song wird nicht unter dem Editor ausgetauscht');
const L=c=>({id:'x',title:'T',sections:[{id:'s',lines:[{id:'l',text:'t',chords:c}]}]});
ctx.g=L([{id:'c',chord:'C',charIndex:0}]);ctx.k=L([null,{chord:'G'}]);assert.equal(run('songSound(g)'),true);assert.equal(run('songSound(k)'),false);
assert.throws(()=>run('cleanSong(k,true)'),/Akkord/);assert.throws(()=>run('cleanSong({title:"T",sections:[{lines:"x"}]},true)'),/Abschnitt/);
assert.equal(run('songSound(cleanSong(k,false))'),true);assert.equal(run('cleanSong(k,false).sections[0].lines[0].chords.length'),1);for(const v of ['null','7','{}','{sections:[null]}','{title:"T",sections:[{lines:[null]}]}'])assert.equal(run('songSound(cleanSong('+v+',false))'),true,v);
console.log('Fenster-Abgleich und Heilung: getrennte Aenderungen, Konflikt, Loeschen, neue Songs, kaputte Zeilen.');
