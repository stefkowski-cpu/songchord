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
  assert(versions[0]==='songchord:'+scope+':v86');
  assert(stored.has(scope+'songchord-nas.js?v=83'));
  // Aufraeumen: nur eigene Staende. Ein alter Speicher ohne Pfad gehoert nur dazu, wenn er diese Seite enthaelt
  const own=[],kept={'songchord:https://stefkowski-cpu.github.io/andere/:v83':0,'songchord-other-fixture':0,'songchord-v70-fremd':0};
  const realOpen=ctx.caches.open;
  ctx.caches.keys=async()=>['songchord:'+scope+':v86','songchord:'+scope+':v84','songchord-v82-swipe',...Object.keys(kept)];
  ctx.caches.open=async name=>({match:async url=>name==='songchord-v82-swipe'&&url===scope+'index.html'?{}:undefined});
  ctx.caches.delete=async name=>{own.push(name);};
  listeners.activate({waitUntil:p=>{pending=p;}});await pending;
  assert.deepEqual(own.sort(),['songchord-v82-swipe','songchord:'+scope+':v84']);ctx.caches.open=realOpen;
  function intercept(url, method='GET', mode='navigate') {
    let answer;
    listeners.fetch({request:{url,method,mode,headers:{get:()=>''}},respondWith:p=>{answer=p;}});
    return answer;
  }
  assert.equal((await intercept(scope+'index.html')).file,'index.html');
  assert.equal((await intercept(scope+'other-entry')).file,'index.html');
  assert.equal((await intercept(scope+'songchord-nas.js?v=83','GET','cors')).file,'songchord-nas.js');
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
  // The actual lifecycle module never changes the app's document layout.
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const section=html.slice(html.indexOf('// PWA lifecycle:'),html.indexOf('startSongChordPwa();',html.indexOf('// PWA lifecycle:')));
  const values=new Map([['chordsheet_songs','keep songs'],['songchord_nas_config_v1','keep config'],['songchord_pwa_cache_paused_v1','0']]);
  const nodes=new Map();let unregisters=0,registers=0,fetches=0;
  let registration={scope,unregister:async()=>{unregisters++;return true;}};
  const worker={controller:{},getRegistration:async url=>{assert.equal(url,scope);return registration;},register:async url=>{assert.equal(url,'./sw.js');registers++;},addEventListener(){}};
  const ui={URL,Date,location:{hostname:'stefkowski-cpu.github.io',href:scope},
    navigator:{standalone:true,userAgent:'iPhone',onLine:true,serviceWorker:worker},
    localStorage:{getItem:k=>values.get(k)||null},
    byId:k=>{if(!nodes.has(k))nodes.set(k,{});return nodes.get(k);},
    fetch:async(url,opts)=>{fetches++;assert.match(url.href,/manifest.json\?pwaStart=/);assert.equal(opts.cache,'no-store');return {ok:true,json:async()=>({name:'SongChord'})};}};
  vm.createContext(ui);vm.runInContext(section,ui);
  assert.equal(ui.songChordPwaPolicy().direct,true);
  await ui.startSongChordPwa();
  assert.equal(unregisters,1);assert.equal(registers,0);assert.equal(fetches,1);
  assert.match(nodes.get('pwaCacheStatus').textContent,/schließen/);
  assert.equal(values.get('chordsheet_songs'),'keep songs');assert.equal(values.get('songchord_nas_config_v1'),'keep config');
  registration={scope:'https://stefkowski-cpu.github.io/',unregister:async()=>{throw Error('must not unregister root');}};
  await ui.startSongChordPwa();assert.equal(unregisters,1);assert.equal(fetches,1);
  assert.match(nodes.get('pwaCacheStatus').textContent,/Anderer Service Worker/);
  registration={scope,unregister:async()=>{unregisters++;return true;}};
  ui.navigator.onLine=false;await ui.startSongChordPwa();assert.equal(unregisters,1);assert.equal(fetches,1);
  ui.navigator.onLine=true;registration=undefined;worker.controller=null;
  await ui.startSongChordPwa();assert.equal(registers,0);assert.match(nodes.get('pwaCacheStatus').textContent,/ohne Offline-Cache/);
  ui.navigator.standalone=false;await ui.startSongChordPwa();assert.equal(registers,1);
  values.set('songchord_pwa_cache_paused_v1','1');await ui.startSongChordPwa();assert.equal(registers,1);
  // iPad desktop user agent and display-mode are also covered.
  values.delete('songchord_pwa_cache_paused_v1');ui.navigator.userAgent='Macintosh';ui.navigator.platform='MacIntel';ui.navigator.maxTouchPoints=5;ui.matchMedia=()=>({matches:true});
  assert.equal(ui.songChordPwaPolicy().direct,true);
  ui.location={hostname:'songchord-heim.synology.me',href:'https://songchord-heim.synology.me:8794/songchord/'};
  assert.equal(ui.songChordPwaPolicy().direct,false);await ui.startSongChordPwa();assert.equal(registers,2);
  // Exact same browser scroll path and unchanged bottom navigation in every mode.
  assert.doesNotMatch(html,/sc-ios-shell|songChordIOSStandalone|mountIOSNavigation|--sc-visible-height/);
  const scrollCalls=[];const scrollContext={window:{scrollY:20,scrollTo:(...a)=>scrollCalls.push(a),scrollBy:(...a)=>scrollCalls.push(a)}};
  vm.createContext(scrollContext);vm.runInContext(html.slice(html.indexOf('function pageScrollTarget()'),html.indexOf('const LAST_SONG_KEY')),scrollContext);
  assert.equal(scrollContext.pageScrollY(),20);scrollContext.pageScrollTo(0,83);scrollContext.pageScrollBy(0,10);
  assert.deepEqual(scrollCalls,[[0,83],[0,10]]);
  // Both entry points call exactly the browser's existing actions.
  const clicked=[], details={open:true}, buttons={headerNav:details};
  for(const id of ['navList','navChords','navJam','navRec','navPrefs']) {
    assert.match(html,new RegExp('data-nav-target="'+id+'" onclick="selectHeaderNav'));
  }
  const routeContext={document:{getElementById:id=>buttons[id]},
    showSongList:()=>clicked.push('navList'),showChordLibrary:()=>clicked.push('navChords'),showJamBoard:()=>clicked.push('navJam'),
    openRecorderTab:()=>clicked.push('navRec'),openPrefsSheet:()=>clicked.push('navPrefs')};
  vm.createContext(routeContext);vm.runInContext(html.slice(html.indexOf('function closeHeaderNav()'),html.indexOf('function setActiveNav(')),routeContext);
  for(const id of ['navList','navChords','navJam','navRec','navPrefs']){details.open=true;routeContext.selectHeaderNav(id);assert.equal(details.open,false);}
  routeContext.selectHeaderNav('unknown');assert.deepEqual(clicked,['navList','navChords','navJam','navRec','navPrefs']);
  assert.match(html,/setHeader\('Einstellungen', true\)/);
  assert.match(html,/#bottomNav \{\s*position: fixed; bottom: 0;/);
  console.log('PWA cache tests passed (offline navigation, versioned assets, no API or cross-origin caching).');
})().catch(err=>{console.error(err);process.exit(1);});
