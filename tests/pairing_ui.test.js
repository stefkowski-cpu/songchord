const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {webcrypto} = require('node:crypto');
const source = fs.readFileSync(require('node:path').join(__dirname,'../songchord-nas.js'),'utf8');
const URL_BASE = 'https://songchord-heim.synology.me:8794/songchord/';
const OLD_URL = 'https://192.168.178.2:8789/songchord/';
const token='z'.repeat(43);
const configKey='songchord_nas_config_v1';
const settle = () => new Promise(resolve=>setImmediate(resolve));

function simulate(paired, behavior = () => null, localSongs = []) {
  const values = new Map(paired ? [[configKey, JSON.stringify({url:OLD_URL,token})]] : []);
  if (localSongs.length) values.set('chordsheet_songs',JSON.stringify(localSongs));
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id,{value:'',textContent:'',hidden:false,disabled:false,focus(){this.focused=true;}});
    return elements.get(id);
  };
  const requests=[];
  const storage={
    getItem:key=>values.has(key)?values.get(key):null,
    setItem:(key,value)=>values.set(key,value),
    removeItem:key=>values.delete(key),
  };
  const ctx={
    URL, TextEncoder, AbortController, TypeError, crypto:webcrypto,
    localStorage:storage, location:{hostname:'stefkowski-cpu.github.io',href:'https://stefkowski-cpu.github.io/songchord/'},
    document:{getElementById:element,querySelector:()=>null,body:{dataset:{view:'prefsSheet'}},addEventListener(){}},
    window:{addEventListener(){}}, setTimeout:(fn,delay)=>{ if(delay===350) queueMicrotask(fn); return 1; }, clearTimeout(){}, setInterval(){},
    songs:[],folders:[],setlists:[],currentSongId:null,uid:()=> 'fresh', toast(){}, renderSongList(){}, getSong(){return null;},
    openPrefsSheet(){}, confirm(){return true;},
    fetch:async (url, opts)=>{
      const path=url.pathname;
      requests.push({path,opts});
      const custom = behavior(path, opts, requests);
      if (custom) return custom;
      let data;
      if(path.endsWith('/pair/code')) data={ok:true};
      else if(path.endsWith('/pair/redeem')) data={token};
      else if(path.endsWith('/library')) data={version:0,serverId:'test',songs:[],folders:[]};
      else throw new Error('Unexpected request '+path);
      return {ok:true,status:200,json:async()=>data};
    }
  };
  vm.createContext(ctx);
  vm.runInContext(source,ctx);
  ctx.window.SongChordNAS.init();
  return {api:ctx.window.SongChordNAS,element,requests,values};
}

(async()=>{
  const existing=simulate(true);
  await settle();
  assert.equal(existing.element('nasAddress').value,OLD_URL);
  existing.element('nasFamilyCode').value='Sonne 42';
  await existing.api.saveFamilyCode();
  assert.match(existing.element('nasPairMessage').textContent,/gespeichert: Sonne 42/);
  assert.equal(JSON.parse(existing.requests[0].opts.body).code,'Sonne 42');
  assert.equal(existing.requests[0].opts.headers.Authorization,'Bearer '+token);

  const incoming=simulate(false);
  await settle();
  assert.equal(incoming.element('nasAddress').value,URL_BASE);
  assert.equal(incoming.element('nasPairJoin').hidden,false);
  incoming.element('nasPairInput').value='123';
  await incoming.api.redeemPairCode();
  assert.equal(incoming.requests.length,0);
  incoming.element('nasPairInput').value='Sonne 42';
  await incoming.api.redeemPairCode();
  assert.equal(incoming.requests[0].opts.headers.Authorization,undefined);
  assert.equal(incoming.requests[0].opts.headers.Accept,undefined);
  assert.equal(incoming.requests[0].opts.headers['Content-Type'],'application/json');
  assert.equal(incoming.requests[0].opts.mode,'cors');
  assert.equal(JSON.parse(incoming.requests[0].opts.body).code,'Sonne 42');
  assert.equal(JSON.parse(incoming.values.get(configKey)).token,token);
  assert.equal(incoming.requests[1].opts.headers.Authorization,'Bearer '+token);
  assert.equal(incoming.element('nasPairInput').value,'');
  await settle();
  assert.equal(incoming.element('nasPairJoin').hidden,true);
  assert.equal(incoming.element('nasPairCreate').hidden,false);
  const count = (requests, suffix, method) => requests.filter(r=>r.path.endsWith(suffix)&&(!method||r.opts.method===method)).length;
  const flaky=simulate(false,(path,opts,requests)=>{
    if(count(requests,'/pair/redeem')===1 && path.endsWith('/pair/redeem')) throw new TypeError('Load failed');
    if(path.endsWith('/library') && count(requests,'/library','GET')===1) throw new TypeError('Load failed');
    return null;
  });
  flaky.element('nasPairInput').value='Sonne 42';
  await flaky.api.redeemPairCode();
  assert.equal(count(flaky.requests,'/pair/redeem'),2);
  assert.equal(count(flaky.requests,'/library','GET'),2);
  assert.equal(JSON.parse(flaky.values.get(configKey)).token,token);
  assert.equal(flaky.element('nasPairMessage').textContent,'Gerät verbunden.');

  const rejected=simulate(false,()=>({ok:false,status:400,json:async()=>({error:'Der Familiencode stimmt nicht.'})}));
  rejected.element('nasPairInput').value='Falsch 42';
  await rejected.api.redeemPairCode();
  assert.equal(count(rejected.requests,'/pair/redeem'),1);
  assert.match(rejected.element('nasPairMessage').textContent,/Familiencode stimmt nicht/);
  assert.equal(rejected.values.has(configKey),false);

  const unreachable=simulate(false,()=>{throw new TypeError('Load failed');});
  unreachable.element('nasPairInput').value='Sonne 42';
  await unreachable.api.redeemPairCode();
  assert.equal(count(unreachable.requests,'/pair/redeem'),2);
  assert.match(unreachable.element('nasPairMessage').textContent,/zwei Verbindungsversuchen/);
  assert.equal(unreachable.values.has(configKey),false);

  const song={id:'local',title:'Local song',sections:[]};
  const writeFail=simulate(false,(path,opts)=>{
    if(path.endsWith('/library')&&opts.method==='POST')throw new TypeError('Load failed');
    return null;
  },[song]);
  writeFail.element('nasPairInput').value='Sonne 42';
  await writeFail.api.redeemPairCode();
  assert.equal(count(writeFail.requests,'/library','POST'),1);
  assert.equal(JSON.parse(writeFail.values.get('chordsheet_songs'))[0].id,'local');
  assert.match(writeFail.element('nasPairMessage').textContent,/Familiencode akzeptiert/);
  const diagnostic=simulate(false,(path,opts)=>{
    assert(!opts.headers.Authorization || opts.headers.Authorization==='Diagnostic');
    assert(!opts.body || opts.body==='{');
    return {ok:false,status:path.endsWith('/library')?401:400,json:async()=>({})};
  });
  diagnostic.element('nasPairInput').value='Do not send this code';
  await diagnostic.api.diagnoseConnection();
  const report=diagnostic.element('nasDiagReport').value;
  assert.match(report,/Bibliothek.*HTTP 401/);
  assert.match(report,/Anmeldung ohne Accept-Header: HTTP 400/);
  assert.match(report,/Anmeldung mit Accept-Header.*HTTP 400/);
  assert(!report.includes('Do not send this code'));
  assert.equal(diagnostic.values.has(configKey),false);
  console.log('Pairing UI tests passed (default URL, family code, stored connection, sync, bounded transport retry, no retry of HTTP rejection or library writes).');
})().catch(err=>{console.error(err);process.exit(1);});
