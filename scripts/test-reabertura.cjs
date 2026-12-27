const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function load(rel, modules = {}, globals = {}) {
  const code = fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
  const compiled = ts.transpileModule(code, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  const exports = {};
  vm.runInNewContext(compiled, { exports, require(name) {
    if (!(name in modules)) throw new Error('Unexpected require: ' + name);
    return modules[name];
  }, ...globals });
  return exports;
}
const state = load('src/api/reaberturaState.ts', {}, {setTimeout,clearTimeout});
const response = (status, open = false, eligible = false) => ({ok:true,reabertura:{status,chat_aberto:open,pode_solicitar:eligible}});
test('unsupported, malformed and unknown capability fail closed', () => {
  for (const data of [undefined, {}, {ok:true}, {ok:true,reabertura:{status:'disponivel',pode_solicitar:true}}, response('inventada',true,true)]) {
    assert.equal(state.parseReabertura(data),null);
  }
  assert.equal(state.chatSomenteLeitura(null,true),true);
  assert.equal(state.chatSomenteLeitura(null,false),false);
});
test('only available may request, only accepted active opens chat; reclosure read-only', () => {
  assert.equal(state.parseReabertura(response('disponivel',false,true)).pode_solicitar,true);
  for (const status of ['pendente','recusada','expirada','indisponivel']) {
    const parsed = state.parseReabertura(response(status,true,true));
    assert.equal(parsed.pode_solicitar,false);
    assert.equal(state.chatSomenteLeitura(parsed,true),true);
  }
  assert.equal(state.chatSomenteLeitura(state.parseReabertura(response('aceita',true)),true),false);
  assert.equal(state.chatSomenteLeitura(state.parseReabertura(response('aceita',false)),true),true);
  assert.equal(state.parseReabertura(response('aceita',true,true)).pode_solicitar,false);
});
test('push only accepts reabertura with positive safe numeric id', () => {
  assert.equal(state.idPushReabertura({kind:'reabertura',atendimentoId:8}),8);
  assert.equal(state.idPushReabertura({kind:'reabertura',atendimentoId:'8'}),8);
  for (const payload of [{kind:'chat',atendimentoId:8},{kind:'reabertura',atendimentoId:-1},{kind:'reabertura',atendimentoId:'abc'},{kind:'reabertura',atendimentoId:true},{kind:'reabertura',atendimentoId:1.2}]) assert.equal(state.idPushReabertura(payload),null);
});
function api(session, key, fetch) {
  return load('src/api/chatV2.ts', {
    '../auth/session':{getSessionToken:async()=>session},
    '../auth/guestAccess':{chaveDoAtendimento:async(id)=>{assert.equal(id,77);return key;}},
    'expo-file-system/legacy':{}, './reaberturaState':state
  }, {fetch});
}
test('signed-in patient sends bearer and fixed purpose only; existing status updated', async () => {
  const client = api('test-token',null,async(url,opts)=>{
    assert.match(url,/\/api\/atendimento\/77\/reabertura$/);
    assert.equal(opts.headers.Authorization,'Bearer test-token');
    if (opts.method === 'POST') {
      assert.equal(opts.headers['Content-Type'],'application/json');
      assert.deepEqual(JSON.parse(opts.body),{motivo:'falha_comunicacao'});
    } else assert.equal(opts.body,undefined);
    return new Response(JSON.stringify(response(opts.method==='POST'?'pendente':'disponivel',false,opts.method!=='POST')));
  });
  assert.equal((await client.carregarReaberturaPaciente(77)).pode_solicitar,true);
  assert.equal((await client.solicitarReaberturaPaciente(77)).status,'pendente');
});
test('guest uses only existing per-attendance key; no auth means no network',async()=>{
  const client = api(null,'guest-test',async(url,opts)=>{
    assert.equal(opts.headers['X-Atendimento-Chave'],'guest-test');
    return new Response(JSON.stringify(response('pendente')));
  });
  assert.equal((await client.carregarReaberturaPaciente(77)).status,'pendente');
  let contacted=false;
  const noAuth=api(null,null,async()=>{contacted=true;});
  await assert.rejects(noAuth.carregarReaberturaPaciente(77),/Sessão/);
  assert.equal(contacted,false);
});
test('old API is hidden; denial and malformed request never enable chat',async()=>{
  const absent=api('test',null,async()=>new Response('{}',{status:404}));
  assert.equal(await absent.carregarReaberturaPaciente(77),null);
  const denied=api('test',null,async()=>new Response(JSON.stringify({error:'Acesso negado'}),{status:403}));
  await assert.rejects(denied.solicitarReaberturaPaciente(77),/Acesso negado/);
  const malformed=api('test',null,async()=>new Response('{}'));
  await assert.rejects(malformed.solicitarReaberturaPaciente(77),/confirmar/);
  await assert.rejects(malformed.carregarReaberturaPaciente(77),/inválido/);
});

test('closure classification preserves original/old API and suppresses accepted active or reclosed', async()=>{
  for (const status of ['disponivel','pendente','recusada','expirada','indisponivel']) assert.equal(await state.classificarEncerramento(77,async id=>{assert.equal(id,77);return state.parseReabertura(response(status));}),'original');
  assert.equal(await state.classificarEncerramento(77,async()=>null),'original');
  for (const open of [true,false]) assert.equal(await state.classificarEncerramento(77,async()=>state.parseReabertura(response('aceita',open))),'reabertura');
  assert.equal(await state.classificarEncerramento(77,async()=>{throw Error('offline');}),'incerto');
  assert.equal(await state.classificarEncerramento(77,()=>new Promise(()=>{}),5),'incerto');
  const root=fs.readFileSync(path.join(__dirname,'..','src/AppRoot.tsx'),'utf8');
  assert.match(root,/if \(tipoEncerramento === 'original'\) \{\s*setConclusaoAtendimentoId\(idEncerrado\);\s*void tentarAvaliacaoAposEncerramento\(idEncerrado\);\s*\} else/);
});
