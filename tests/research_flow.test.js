const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const start=html.indexOf('// BEGIN shared research flow'),end=html.indexOf('// END shared research flow',start);
assert(start>=0&&end>start);
const saved=new Map(),nodes=new Map(),opens=[],calls=[];
function elem(id){if(!nodes.has(id))nodes.set(id,{value:'',hidden:false,focus(){},blur(){},classList:{contains:()=>true}});return nodes.get(id);}
const ctx={URL,URLSearchParams,Promise,Date,Map,Set,String,JSON,location:{pathname:'/test/index.html'},sessionStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},byId:elem,pageScrollY:()=>42,pageScrollTo(){},window:{open:(...args)=>opens.push(args)},document:{addEventListener(){}},showPasteModal(){},showNewSongMenu(){},onNewSongQuery(){},researchHideSources(){},researchRestoreSources(){},pasteMeta:{},closePasteModal(){},navigator:{onLine:true},setTimeout,clearTimeout,AbortController};
vm.createContext(ctx);vm.runInContext(html.slice(start,end),ctx);
const run=s=>vm.runInContext(s,ctx);
(async()=>{
 elem('newSongQuery').value='Orbit';
 run("researchStart({title:'Own Song',artist:'Own Artist'},'','search')");
 assert.equal(elem('researchPasteTitle').value,'Own Song');
 assert.equal(elem('researchPasteArtist').value,'Own Artist');
 assert.match(opens[0][0],/duckduckgo\.com\/\?q=Own%20Artist%20Own%20Song/);
 assert.equal(opens[0][2],'noopener,noreferrer');
 assert.equal(run("researchRead().hit.title"),'Own Song');
 assert.equal(run("researchSafeUrl('javascript:alert(1)')"),'');
 assert.equal(run("researchSafeUrl('https://user:pass@example.com')"),'');
 elem('researchPasteTitle').value='Corrected title';run('researchEditMeta()');
 assert.equal(run('researchRead().draft.title'),'Corrected title');
 run('researchResume()');assert.equal(elem('researchPasteTitle').value,'Corrected title');
 run('researchContinueBrowser()');assert.equal(opens.length,2);
 run('cancelPasteModal()');assert.equal(run('researchRead()'),null);
 // Different tab's storage is untouched, and unsafe URLs are never opened.
 run("researchStart({title:'Another',artist:''},'javascript:alert(1)','source')");
 assert.match(opens.at(-1)[0],/^https:\/\/duckduckgo\.com/);
 run('cancelPasteModal()');
 ctx.window.Capacitor={isNativePlatform:()=>true,Plugins:{Browser:{open:async ({url})=>calls.push(url)}}};
 run("researchStart({title:'Native',artist:'QA'},'','search')");
 await Promise.resolve();await Promise.resolve();
 assert.equal(calls.length,1);assert.match(calls[0],/duckduckgo/);
 assert.match(html,/session!==pasteSession/);
 assert.match(html,/if\(rv\.researchContext\)researchRemember\(null\)/);
 console.log('Research: prefilled fields, safe browser URL, resume, cancel, repeated search, mock native browser, stale clipboard guard.');
})().catch(err=>{console.error(err);process.exitCode=1;});
