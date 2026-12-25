const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const slice=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i,'missing '+a);return html.slice(i,j);};
const json=x=>JSON.parse(JSON.stringify(x));
let n=0;const ctx={uid:()=>'n'+(++n)};vm.createContext(ctx);
vm.runInContext(slice('// ===== Editor-Dokument =====','// ===== Ende Editor-Dokument =====')+slice('function detectSectionType(','function titleFromHeading('),ctx);
const c=(id,chord,charIndex)=>({id,chord,charIndex}),l=(id,text,...chords)=>({id,text,chords});
const song=()=>[{id:'i',type:'Intro',label:'Intro',lines:[],_spacerChords:{__pre0:[c('a','C',0),c('b','G',12)]}},
 {id:'v',type:'Verse',label:'Verse 1',extra:1,lines:[l('1','Hey du da',c('c','D',0),c('d','A7',4)),l('2',''),{...l('3','',c('e','G',30)),_chordPlaceholder:true},l('4','Schluss hier',c('f','D',20))],_spacerChords:{__post0:[c('g','Em',5)],__post3:[c('h','A',0)]}},
 {id:'r',type:'Chorus',label:'',lines:[l('5','Na na',c('i','G',0))]}];
const doc=()=>ctx.docFromSections(song()),out=d=>json(ctx.sectionsFromDoc(d));
const all=s=>s.flatMap(x=>[...x.lines.flatMap(y=>y.chords),...Object.values(x._spacerChords||{}).flat()]).map(x=>x.id).sort().join('');
// Oeffnen und speichern aendert nichts: Kennungen, Zusatzfelder, Zwischenakkorde, Akkorde hinter dem Text
assert.deepEqual(out(doc()),song());
{const d=doc();out(d);assert.deepEqual(out(d),song(),'stable on repeated saves');}
assert.deepEqual(out(ctx.docFromSections([])),[]);
// Tippen: next = neuer Text, Einfuegemarke dahinter
const put=(d,p,s,del=0,paste)=>{const t=d.t.slice(0,p)+s+d.t.slice(p+del);ctx.editDoc(d,t,p+s.length,paste);return d;};
const at=(d,w)=>{const i=d.t.indexOf(w);assert(i>=0,w);return i;};
const where=s=>s.flatMap(x=>x.lines.flatMap(y=>y.chords.map(z=>z.chord+'@'+(y.text.slice(z.charIndex).split(' ')[0]||z.charIndex)))).join('|');
{let d=doc();put(d,at(d,'du'),'ach ');let s=out(d);assert.equal(s[1].lines[0].text,'Hey ach du da');assert.equal(s[1].lines[0].chords[1].charIndex,8,'chord follows its word');assert.equal(all(s),all(song()));
 assert.equal(s[1].lines[0].id,'1');assert.equal(s[1]._spacerChords.__post0[0].charIndex,5);}
{let d=doc();put(d,at(d,'Hey')+8,'\n');const s=out(d);assert.deepEqual(s[1].lines.map(x=>x.text),['Hey du d','a','','','Schluss hier']);assert.equal(s[1]._spacerChords.__post1[0].id,'g','chord row moves along');assert.equal(s[1]._spacerChords.__post4[0].id,'h');assert.equal(all(s),all(song()));}
{let d=doc();put(d,at(d,'Hey'),'\n');const s=out(d);assert.deepEqual(s[1].lines.slice(0,2).map(x=>[x.id,x.text]).map(x=>x[1]),['','Hey du da']);assert.equal(s[1].lines[1].id,'1');assert.equal(s[1].lines[1].chords.length,2);}
{let d=doc();for(let i=0;i<9;i++)put(d,at(d,'Verse 1')+8+8-i,'',1);const s=out(d);assert.equal(all(s),all(song()),'deleting letters one by one keeps the chords');}
{let d=doc();const p=at(d,'Hey');put(d,p,'',10);const s=out(d);assert.equal(s[1].lines.length,3,'whole line removed');assert.equal(all(s),'abefghi'.split('').sort().join(''),'its chords go with it');}
{let d=doc();put(d,at(d,'Verse 1'),'X');const s=out(d);assert.equal(s[1].label,'XVerse 1');assert.equal(s[1].id,'v');}
{let d=doc();const p=at(d,'Verse 1');put(d,p,'Refrain',7);const s=out(d);assert.equal(s[1].type,'Chorus');assert.equal(s[1].label,'Refrain');assert.equal(s[1].id,'v');assert.equal(s[1].extra,1);}
{let d=doc();const p=at(d,'Verse 1');put(d,p,'',8);const s=out(d);assert.equal(s.length,2,'removing a heading joins sections');assert.equal(all(s),all(song()));}
// Akkordzeile: Text hineinschreiben macht eine Textzeile daraus, Akkorde bleiben in ihrer Spalte
{let d=doc();const p=at(d,'Hey')+10;put(d,p,'O');put(d,p+1,'h');const s=out(d);assert.equal(s[1].lines[1].text,'Oh');assert.deepEqual(s[1].lines[1].chords.map(x=>[x.id,x.charIndex]),[['g',5]]);assert.equal(s[1]._spacerChords.__post0,undefined);assert.equal(s[1]._spacerChords.__post4[0].id,'h');}
// Kopieren und einfuegen: Akkorde kommen mit, mit neuen Kennungen
{let d=doc();const a=at(d,'Hey'),clip=ctx.copyDoc(d,a,a+9);put(d,d.t.length,'\n');put(d,d.t.length,clip.t,0,clip);const s=out(d);const last=s[2].lines.at(-1);assert.equal(last.text,'Hey du da');assert.equal(last.chords.map(x=>x.chord+x.charIndex).join(),'D0,A74');const ids=all(s);assert.equal(s.flatMap(x=>x.lines).length,6);assert.notEqual(last.chords[0].id,'c');}
// Leerer Song und Text ohne Ueberschrift
{const d=ctx.docFromSections([]);put(d,0,'Eins\nZwei');const s=out(d);assert.equal(s.length,1);assert.equal(s[0].type,'Verse');assert.deepEqual(s[0].lines.map(x=>x.text),['Eins','Zwei']);assert.deepEqual(out(d),s,'same ids next time');}
// Zufallsprobe: Einfuegen einzelner Zeichen verliert nie einen Akkord, Kennungen bleiben eindeutig
let seed=7;const rnd=k=>(seed=(seed*1103515245+12345)%2147483648)%k;
for(let r=0;r<300;r++){const d=doc();for(let i=0;i<25;i++){const p=rnd(d.t.length+1);if(rnd(3)&&d.t.length)put(d,Math.min(p,d.t.length-1),'',1);else put(d,p,[' ','x','\n','ab c'][rnd(4)]);}
 const s=out(d);assert.equal(all(s),all(song()),'run '+r);const ids=s.flatMap(x=>[x.id,...x.lines.map(y=>y.id)]);assert.equal(new Set(ids).size,ids.length);
 s.forEach(x=>[...x.lines.map(y=>y.chords),...Object.values(x._spacerChords||{})].forEach(list=>assert.equal(new Set(list.map(z=>z.charIndex)).size,list.length,'no two chords at one place')));
 assert.deepEqual(out(ctx.docFromSections(s)),s);}
for(const id of ['edText','edMirror','edLayer','songSheet','songDock','songKeySelect','songBpmInput','songMeterSelect'])assert.equal(html.split('id="'+id+'"').length,2,id);
console.log('Song editor: lossless round trip, chords follow words, lines, headings, chord rows, copy with chords, empty song, 300 random edit runs.');
