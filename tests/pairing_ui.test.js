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

function simulate(paired) {
  const values = new Map(paired ? [[configKey, JSON.stringify({url:OLD_URL,token})]] : []);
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
    URL, TextEncoder, AbortController, crypto:webcrypto,
    localStorage:storage, location:{hostname:'stefkowski-cpu.github.io',href:'https://stefkowski-cpu.github.io/songchord/'},
    document:{getElementById:element,querySelector:()=>null,body:{dataset:{view:'prefsSheet'}},addEventListener(){}},
    window:{addEventListener(){}}, setTimeout:()=>1, clearTimeout(){}, setInterval(){},
    songs:[],folders:[],currentSongId:null,uid:()=> 'fresh', toast(){}, renderSongList(){}, getSong(){return null;},
    openPrefsSheet(){}, confirm(){return true;},
    fetch:async (url, opts)=>{
      const path=url.pathname;
      requests.push({path,opts});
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
  assert.equal(JSON.parse(incoming.requests[0].opts.body).code,'Sonne 42');
  assert.equal(JSON.parse(incoming.values.get(configKey)).token,token);
  assert.equal(incoming.requests[1].opts.headers.Authorization,'Bearer '+token);
  assert.equal(incoming.element('nasPairInput').value,'');
  await settle();
  assert.equal(incoming.element('nasPairJoin').hidden,true);
  assert.equal(incoming.element('nasPairCreate').hidden,false);
  console.log('Pairing UI tests passed (default URL, family code, stored connection, automatic sync).');
})().catch(err=>{console.error(err);process.exit(1);});
