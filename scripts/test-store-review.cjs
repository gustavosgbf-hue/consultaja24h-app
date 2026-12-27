const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync('src/storeReview.ts','utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }}).outputText;
const stateCode = ts.transpileModule(fs.readFileSync('src/api/reaberturaState.ts','utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const stateExports={}; vm.runInNewContext(stateCode,{exports:stateExports,setTimeout,clearTimeout});
function setup({id=77,status='encerrado',payment='confirmado',available=true,backgroundDuringDelay=false,reabertura=null,reaberturaAtDelay=null,erroReabertura=false}={}) {
  const stored = new Map(), events=[], requests=[], links=[], appState={currentState:'active'};
  const modules={
    'react-native':{AppState:appState,Platform:{OS:'android'},Linking:{openURL:async url=>{links.push(url)}}},
    'expo-secure-store':{getItemAsync:async key=>stored.get(key)??null,setItemAsync:async(key,value)=>{stored.set(key,value)}},
    'expo-store-review':{isAvailableAsync:async()=>available,requestReview:async()=>{requests.push(1)}},
    './api/client':{consultarStatusAtendimento:async()=>({atendimento:{status,pagamento_status:payment}}),carregarPaciente:async()=>({paciente:{id}})},
    './retencao':{registrarEventoRetencao:async(...args)=>events.push(args)},
    './api/chatV2':{carregarReaberturaPaciente:async()=>{if(erroReabertura) throw Error('rede');return reabertura;}},
    './api/reaberturaState':stateExports,
  };
  const exports={};
  vm.runInNewContext(code,{exports,require:key=>modules[key],setTimeout:fn=>{if(backgroundDuringDelay)appState.currentState='background';if(reaberturaAtDelay)reabertura=reaberturaAtDelay;fn()},Date,Number,Promise});
  const history=(days=1)=>[{id:101,status:'encerrado',data_atendimento:new Date(Date.now()-days*86400000).toISOString()}];
  return {api:exports,stored,events,requests,links,appState,history};
}
(async()=>{
  let t=setup();await t.api.verificarAvaliacaoPendenteNoRetorno(77,t.history(),false);
  assert.equal(t.requests.length,1,'recent first return includes patient outside old rollout');
  assert.equal(t.events[0][1],'retorno_7d');
  await t.api.verificarAvaliacaoPendenteNoRetorno(77,t.history(),false);
  assert.equal(t.requests.length,1,'no repeated prompt');
  t=setup({backgroundDuringDelay:true});await t.api.verificarAvaliacaoPendenteNoRetorno(77,t.history(),false);
  assert.equal(t.requests.length,0);assert.equal(t.stored.size,0,'background must not consume marker');
  t=setup({available:false});await t.api.verificarAvaliacaoPendenteNoRetorno(77,t.history(),false);
  assert.equal(t.stored.size,0,'unavailable must not consume marker');
  t=setup();await t.api.verificarAvaliacaoPendenteNoRetorno(77,t.history(),true);assert.equal(t.requests.length,0);
  t=setup({status:'cancelado'});await t.api.tentarAvaliacaoAposEncerramento(101);assert.equal(t.requests.length,0);
  t=setup({payment:'pendente'});await t.api.tentarAvaliacaoAposEncerramento(101);assert.equal(t.requests.length,0);
  t=setup({id:25});await t.api.verificarAvaliacaoPendenteNoRetorno(25,t.history(30),false);assert.equal(t.requests.length,1);assert.equal(t.events[0][1],'paciente_antigo');
  t=setup();await t.api.verificarAvaliacaoPendenteNoRetorno(77,t.history(30),false);assert.equal(t.requests.length,0);
  t=setup();await t.api.abrirAvaliacaoNaLoja('pos_encerramento',101);assert.match(t.links[0],/com\.consultaja24h\.app/);assert.equal(t.events[0][2],101);
  await t.api.tentarAvaliacaoAposEncerramento(101);assert.equal(t.requests.length,0,'manual review suppresses next auto prompt');
  // Accepted reopening (still active or already reclosed) never prompts on recovery.
  for (const chat_aberto of [true,false]) {
    t=setup({reabertura:{status:'aceita',chat_aberto,pode_solicitar:false}});
    await t.api.verificarAvaliacaoPendenteNoRetorno(77,t.history(),false);
    assert.equal(t.requests.length,0);assert.equal(t.events.length,0);
    assert.equal(t.stored.get('cj24_review_latest_finished_77_v2'),'101');
  }
  t=setup({erroReabertura:true});await t.api.verificarAvaliacaoPendenteNoRetorno(77,t.history(),false);assert.equal(t.requests.length,0);assert.equal(t.stored.size,0);
  t=setup({reaberturaAtDelay:{status:'aceita',chat_aberto:true,pode_solicitar:false}});await t.api.tentarAvaliacaoAposEncerramento(101);assert.equal(t.requests.length,0);
  t=setup({reabertura:{status:'recusada',chat_aberto:false,pode_solicitar:false}});await t.api.tentarAvaliacaoAposEncerramento(101);assert.equal(t.requests.length,1);
  console.log('OK: 15 cenários de avaliação (inclui reabertura)');
})().catch(e=>{console.error(e);process.exitCode=1});
