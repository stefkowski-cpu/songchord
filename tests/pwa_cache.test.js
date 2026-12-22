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
  URL,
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
  assert(versions[0].includes('v41'));
  assert(stored.has(scope+'songchord-nas.js?v=41'));
  function intercept(url, method='GET', mode='navigate') {
    let answer;
    listeners.fetch({request:{url,method,mode,headers:{get:()=>''}},respondWith:p=>{answer=p;}});
    return answer;
  }
  assert.equal((await intercept(scope+'index.html')).file,'index.html');
  assert.equal((await intercept(scope+'other-entry')).file,'index.html');
  assert.equal((await intercept(scope+'songchord-nas.js?v=41','GET','cors')).file,'songchord-nas.js');
  assert.equal(intercept(scope+'api/library'),undefined);
  assert.equal(intercept('https://songchord-heim.synology.me:8794/songchord/api/library'),undefined);
  assert.equal(intercept(scope+'api/pair/redeem','POST','cors'),undefined);
  console.log('PWA cache tests passed (offline navigation, versioned assets, no API or cross-origin caching).');
})().catch(err=>{console.error(err);process.exit(1);});
