const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const scope = 'https://stefkowski-cpu.github.io/songchord/';
const listeners = {};
const stored = new Map();
const versions = [];
const ctx = {
  URL, AbortController, setTimeout, clearTimeout,
  self: {
    registration: {scope}, location:{origin:new URL(scope).origin},
    addEventListener:(name, fn)=>listeners[name]=fn,
    skipWaiting:async()=>{}, clients:{claim:async()=>{}},
  },
  caches:{open:async name=>{
    versions.push(name);
    return {addAll:async urls=>{
      for(const url of urls){const p=new URL(url); const file=p.pathname.slice(new URL(scope).pathname.length)||'index.html';
        assert(fs.existsSync(path.join(root,file)),`Missing cache asset: ${file}`);stored.set(url,{file});}
    }, put:async()=>{}};
  },match:async key=>stored.get(typeof key==='string'?key:key.url),keys:async()=>[],delete:async()=>{}},
  fetch:async()=>{throw new TypeError('offline');},
};
vm.runInNewContext(fs.readFileSync(path.join(root,'sw.js'),'utf8'),ctx);
(async()=>{
  let pending;
  listeners.install({waitUntil:p=>{pending=p;}});await pending;
  assert(versions[0].includes('v44'));
  assert(stored.has(scope+'songchord-nas.js?v=44'));
  function intercept(url, method='GET', mode='navigate') {
    let answer;
    listeners.fetch({request:{url,method,mode,headers:{get:()=>''}},respondWith:p=>{answer=p;}});
    return answer;
  }
  assert.equal((await intercept(scope+'index.html')).file,'index.html');
  assert.equal((await intercept(scope+'other-entry')).file,'index.html');
  assert.equal((await intercept(scope+'songchord-nas.js?v=44','GET','cors')).file,'songchord-nas.js');
  assert.equal(intercept(scope+'api/library'),undefined);
  assert.equal(intercept('https://songchord-heim.synology.me:8794/songchord/api/library'),undefined);
  assert.equal(intercept(scope+'api/pair/redeem','POST','cors'),undefined);
  const messages=[], requests=[];
  ctx.fetch=async (url,options)=>{requests.push({url,options});return {status:url.endsWith('library')?401:400};};
  const ports=[{postMessage:value=>messages.push(value)}];
  listeners.message({data:{type:'SONGCHORD_NAS_PROBE',url:'https://example.com/secret'},source:{url:scope+'index.html'},ports,waitUntil:p=>{pending=p;}});
  await pending;
  assert.equal(requests.length,2);
  assert(requests.every(r=>r.url.startsWith('https://songchord-heim.synology.me:8794/songchord/api/')));
  assert.equal(requests[0].options.headers.Authorization,'Diagnostic');
  assert.equal(requests[1].options.body,'{');
  assert.equal(messages[1].results[0],'Bibliothek: HTTP 401');
  assert.equal(messages[1].results[1],'Anmeldung: HTTP 400');
  listeners.message({data:{type:'SONGCHORD_NAS_PROBE'},source:{url:'https://stefkowski-cpu.github.io/other-app/'},ports,waitUntil:()=>{throw Error('wrong scope');}});
  assert.equal(requests.length,2);
  // Test the reversible actual UI switch, including the scope guard.
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const section=html.slice(html.indexOf('// Temporary, reversible A/B test in this installed GitHub PWA only.'),html.indexOf('// ===============================================\n// JAM RECORDER (BETA)'));
  const values=new Map([['chordsheet_songs','keep songs'],['songchord_nas_config_v1','keep config']]);
  const nodes=new Map();let unregisters=0,reloads=0,toasts=[];
  let registration={scope,unregister:async()=>{unregisters++;return true;}};
  const ui={URL,Date,location:{hostname:'stefkowski-cpu.github.io',href:scope,reload:()=>{reloads++;}},
    navigator:{serviceWorker:{controller:{},getRegistration:async url=>{assert.equal(url,scope);return registration;},addEventListener(){}}},
    localStorage:{getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)},
    byId:k=>{if(!nodes.has(k))nodes.set(k,{});return nodes.get(k);},
    window:{addEventListener(){}},toast:s=>toasts.push(s),fetch:async()=>({ok:true,json:async()=>({name:'SongChord'})})};
  vm.createContext(ui);vm.runInContext(section,ui);
  await ui.togglePwaCache();
  assert.equal(unregisters,1);assert.equal(reloads,1);
  assert.equal(values.get('songchord_pwa_cache_paused_v1'),'1');
  assert.equal(values.get('chordsheet_songs'),'keep songs');assert.equal(values.get('songchord_nas_config_v1'),'keep config');
  await ui.togglePwaCache();assert.equal(reloads,2);assert.equal(values.get('songchord_pwa_cache_paused_v1'),'0');
  registration={scope:'https://stefkowski-cpu.github.io/',unregister:async()=>{throw Error('must not unregister root');}};
  await ui.togglePwaCache();assert.equal(reloads,2);assert.equal(values.get('songchord_pwa_cache_paused_v1'),'0');assert.match(toasts.at(-1),/Andere Service-Worker/);
  // New iOS installations default to pause; explicit opt-in remains possible.
  ui.window.songChordIOSStandalone=true;values.delete('songchord_pwa_cache_paused_v1');assert.equal(ui.pwaCachePaused(),true);
  values.set('songchord_pwa_cache_paused_v1','0');assert.equal(ui.pwaCachePaused(),false);
  const scrollCalls=[];const active={scrollTop:75,scrollTo:(...a)=>scrollCalls.push(a),scrollBy:(...a)=>scrollCalls.push(a)};
  const scrollContext={window:{songChordIOSStandalone:true,scrollY:20,scrollTo:(...a)=>scrollCalls.push(a)},document:{querySelector:()=>active}};
  vm.createContext(scrollContext);vm.runInContext(html.slice(html.indexOf('function pageScrollTarget()'),html.indexOf('const LAST_SONG_KEY')),scrollContext);
  assert.equal(scrollContext.pageScrollY(),75);scrollContext.pageScrollTo(0,83);scrollContext.pageScrollBy(0,10);
  scrollContext.window.songChordIOSStandalone=false;assert.equal(scrollContext.pageScrollY(),20);
  assert.deepEqual(scrollCalls,[[0,83],[0,10]]);
  // The actual startup code moves the original tab nodes into the visible header,
  // only on installed iOS; existing event handlers and button IDs remain intact.
  function node(id) {
    return {id, children:[], parentNode:null, get firstChild(){return this.children[0];},
      appendChild(child){if(child.parentNode)child.parentNode.children.splice(child.parentNode.children.indexOf(child),1);this.children.push(child);child.parentNode=this;return child;}};
  }
  const header=node('header'), nav=node('bottomNav'), body=node('body');
  const title=node('headerTitle'), back=node('backBtn');
  body.appendChild(header);body.appendChild(nav);header.appendChild(title);header.appendChild(back);
  const tabs=['navList','navJam','navRec','navPrefs'].map(node);tabs.forEach(t=>nav.appendChild(t));
  const mountContext={window:{songChordIOSStandalone:false},document:{getElementById:id=>({header,bottomNav:nav})[id],createElement:()=>node('row')}};
  vm.createContext(mountContext);
  vm.runInContext(html.slice(html.indexOf('function mountIOSNavigation()'),html.indexOf('</script>',html.indexOf('function mountIOSNavigation()'))),mountContext);
  assert.equal(nav.parentNode,body);
  mountContext.window.songChordIOSStandalone=true;
  mountContext.mountIOSNavigation();mountContext.mountIOSNavigation();
  assert.equal(nav.parentNode,header);assert.equal(header.children.length,2);
  assert.deepEqual(header.children[0].children,[title,back]);assert.deepEqual(nav.children,tabs);
  assert.match(html,/html\.sc-ios-shell #header #bottomNav \{ position:static;/);
  assert.match(html,/setHeader\('Einstellungen', window.songChordIOSStandalone === true\)/);
  console.log('PWA cache tests passed (offline navigation, versioned assets, no API or cross-origin caching).');
})().catch(err=>{console.error(err);process.exit(1);});
