// Prueft ALLE hinterlegten Akkorde gegen eine eigene, von der App unabhaengige Solltabelle.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const slice=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i,'missing '+a);return html.slice(i,j);};
const ctx={customGripFor:()=>null,gripMidi:(f,c=0)=>f.flatMap((v,i)=>v<0?[]:[[40,45,50,55,59,64][i]+v+c])};vm.createContext(ctx);
vm.runInContext(slice('const ALL_KEYS = [','// ===== SECTION TYPES')+slice('const CHORD_RE =','// Schreibweisen anderer')+slice('function normChord(','\n}\n')+'\n}\n'+slice('const CHORD_DB =','function renderChordDiagram(')+slice('const CHROMATIC_SHARP =','function transposeSong(')+slice('function getChordIntervals(','// ===== Studio audio:')+slice('const studioIsGuitar =','function nearestStudioSample(')+slice('function pianoTemplate(','function pianoFit('),ctx);
const get=x=>vm.runInContext(x,ctx),DB=get('CHORD_DB'),pcs=(l,r)=>[...new Set(l.map(n=>((n-r)%12+12)%12))].sort((a,b)=>a-b);
// Solltoene in Halbtonschritten ueber dem Grundton; opt = darf im Gitarrengriff fehlen
const Q={'':'0 4 7',m:'0 3 7','7':'0 4 7 10',maj7:'0 4 7 11',m7:'0 3 7 10',mmaj7:'0 3 7 11','7sus4':'0 5 7 10',sus2:'0 2 7',sus4:'0 5 7',dim:'0 3 6',dim7:'0 3 6 9',aug:'0 4 8',aug7:'0 4 8 10',add9:'0 2 4 7','6':'0 4 7 9',m6:'0 3 7 9','9':'0 2 4 7 10',m9:'0 2 3 7 10',maj9:'0 2 4 7 11','11':'0 2 4 5 7 10','13':'0 2 4 7 9 10','7#9':'0 3 4 7 10','6/9':'0 2 4 7 9','7b5':'0 4 6 10','7#5':'0 4 8 10',m7b5:'0 3 6 10','5':'0 7'};
const ROOT={C:0,'C#':1,Db:1,D:2,'D#':3,Eb:3,E:4,F:5,'F#':6,Gb:6,G:7,'G#':8,Ab:8,A:9,'A#':10,Bb:10,B:11,H:11};
const parts=n=>{const m=/^([A-H][#b]?)(.*)$/.exec(n);return[ROOT[m[1]],m[2]];},tones=q=>Q[q].split(' ').map(Number);
const fingers=(f,s)=>{let n=0;f.forEach((x,i)=>{if(x>0&&!(s.barre!=null&&x===s.barre&&i>=s.barreFrom&&i<=s.barreTo))n++;});return n+(s.barre!=null?1:0);};
let shapes=0;
for(const [name,s] of Object.entries(DB)){
  const [root,q]=parts(name),want=tones(q),f=[...s.frets];assert.equal(f.length,6,name);
  const notes=ctx.gripMidi(f),have=pcs(notes,root),miss=want.filter(t=>!have.includes(t));
  assert(have.every(t=>want.includes(t)),name+': fremder Ton '+f);
  const optional=new Set([...(want.length>3?[7]:[]),...(q==='13'?[2]:q==='11'?[2,4]:[])]);
  assert(miss.every(t=>optional.has(t))&&!(q==='11'&&miss.includes(2)&&miss.includes(4)),name+': fehlt '+miss+' '+f);
  assert.equal(notes[0]%12,root,name+': tiefster Ton ist nicht der Grundton '+f);
  const on=f.filter(x=>x>0);assert(Math.max(...on)-Math.min(...on)<=4,name+': zu weite Spanne');
  if(s.barre!=null){assert(s.barreFrom<s.barreTo&&f[s.barreFrom]===s.barre&&f[s.barreTo]===s.barre,name+': Barre');for(let i=s.barreFrom;i<=s.barreTo;i++)assert(f[i]===-1||f[i]>=s.barre,name+': Barre ueber leerer Saite');}
  const n=fingers(f,s),pairs=f.filter((x,i)=>x>0&&x===f[i-1]&&x!==s.barre).length;assert(n-pairs<=4,name+': '+n+' Finger '+f);
  assert(s.baseFret===1?Math.max(...f)<=7&&(f.includes(0)||Math.max(...f)<=7):!f.includes(0)&&s.baseFret===Math.min(...on),name+': Startbund');
  // Was gezeigt wird, klingt auch
  assert.deepEqual([...ctx.studioVoicing(name,'guitar')],notes,name+': Klang weicht vom Griff ab');shapes++;
}
// Jeder auswaehlbare Akkord: Klaviertasten, Klang und Griff
let count=0;
for(const name of get('allChords')){
  const slash=/\/([A-H][#b]?)$/.exec(name),[root,mod]=parts(slash?name.slice(0,slash.index):name),want=tones(mod),bass=slash?ROOT[slash[1]]:root,full=[...new Set([...want,(bass-root+12)%12])].sort((a,b)=>a-b);
  assert(ctx.isValidChord(name),name);
  for(const [kind,notes] of [['Klavier',[...ctx.pianoTemplate(name)]],['Klang',[...ctx.studioVoicing(name,'piano')]]]){
    assert.deepEqual(pcs(notes,root),full,name+' '+kind);assert.equal(Math.min(...notes)%12,bass,name+' '+kind+' Bass');assert(notes.every(n=>n>=24&&n<=95),name);
  }
  assert.equal(Math.min(...ctx.studioVoicing(name,'guitar'))%12,bass,name+' Gitarrenbass');assert.deepEqual(pcs([...ctx.studioVoicing(name,'guitar')],root).filter(t=>!full.includes(t)),[],name);
  if(!slash||bass===root)assert(ctx.lookupChordDiagram(name),name+': kein Griff');else assert.equal(ctx.lookupChordDiagram(name),null,name);
  // Transponieren verschiebt alle Toene gleich weit
  for(const st of [1,5,-3]){const t=ctx.transposeChord(name,st,'flat');assert.deepEqual(pcs([...ctx.pianoTemplate(t)],root+st),full,name+' '+st+' '+t);}
  count++;
}
// Schreibweisen aus fremden Quellen
const same=(a,b)=>assert.deepEqual([...ctx.getChordIntervals(a)],[...ctx.getChordIntervals(b)],a+' = '+b);
for(const [a,b] of Object.entries({M7:'maj7',Maj7:'maj7',min:'m',min7:'m7',M:'',maj:'',sus:'sus4','7sus':'7sus4','+':'aug','+7':'aug7','7+':'aug7','\u00b0':'dim','\u00b07':'dim7','(add9)':'add9',add2:'add9','m(maj7)':'mmaj7',mM7:'mmaj7','69':'6/9','7(#9)':'7#9','7+9':'7#9','m7(b5)':'m7b5','(b5)7':'7b5','/E':'','m/G':'m',M9:'maj9'}))same(a,b);
const iv=m=>[...ctx.getChordIntervals(m)].join(' ');
for(const [m,w] of Object.entries({'7b9':'0 4 7 10 13','7#11':'0 4 7 10 18',m11:'0 3 7 10 14 17',m13:'0 3 7 10 14 21',maj13:'0 4 7 11 14 21','9sus4':'0 5 7 10 14',madd9:'0 3 7 14',add11:'0 4 7 17','maj7#11':'0 4 7 11 18','7b13':'0 4 7 10 20',sus2sus4:'0 2 5 7','m6/9':'0 3 7 9 14','4':'0 5 7'}))assert.equal(iv(m),w,m);
for(const [a,b] of [['Db7','C#7'],['CM7','Cmaj7'],['Dbm7b5','C#m7b5'],['Csus','Csus4'],['Hbm','A#m'],['Cb','B'],['E#m','Fm'],['C/C','C']])assert.deepEqual([...ctx.lookupChordDiagram(a).frets],[...DB[b].frets],a);
assert.equal(ctx.lookupChordDiagram('C/E'),null);assert.equal(ctx.lookupChordDiagram('C7b9'),null,'nie einen aehnlichen Griff zeigen');
// Notennamen
const names=c=>[...ctx.chordSpelling(c).values()].join(' ');
for(const [c,w] of Object.entries({Cm:'C Eb G',C7:'C E G Bb','D#m':'D# F# A#',Ebm:'Eb Gb Bb',Fm:'F Ab C',A:'A C# E',E7:'E G# B D','F#':'F# A# C#',Bbm:'Bb Db F','C#':'C# E# G#',Gdim:'G Bb Db',Caug:'C E G#',Cdim7:'C Eb Gb A',C9:'C E G Bb D',Dsus4:'D G A',Hm:'H D F#','E7#9':'E G# B D G'}))assert.equal(names(c),w,c);
for(const name of get('allChords'))for(const [pc,label] of ctx.chordSpelling(name)){const v={...ROOT,'E#':5,'B#':0,Cb:11,Fb:4}[label];assert.equal(v,pc,name+' '+label);}
console.log('Chord audit: '+shapes+' guitar shapes and '+count+' piano chords match the theory tables (notes, bass, barre, fingers, sound, names, spellings, transposition).');

// Klaviereditor: der erste Ausschnitt zeigt immer alle Toene
{vm.runInContext(slice('function pianoPos(','function pianoHidden(')+slice('function pianoInversion(','function pianoInvert('),ctx);const pos=n=>ctx.pianoPos(n);let inv=0;
for(const name of get('allChords')){let notes=[...ctx.pianoTemplate(name)];
  for(let i=0;i<notes.length;i++){const f=ctx.pianoFit(notes);assert(f.start>=0&&f.start+f.span<=42&&notes.every(n=>Math.floor(pos(n))>=f.start&&Math.ceil(pos(n))<f.start+f.span),name+' Umkehrung '+i+' '+notes);
    if(!i)assert.equal(f.span,14,name);inv++;notes=[...ctx.pianoInversion(notes)];}}
assert.deepEqual({...ctx.pianoFit([39,48,55])},{start:7,span:14});assert.deepEqual({...ctx.pianoFit([55,59,62,65,69,76])},{start:18,span:14});
console.log(inv+' piano voicings fit the opening view.');}
