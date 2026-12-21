const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync('src/storeReview.ts','utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }}).outputText;
function setup({id=77,status='encerrado',payment='confirmado',available=true,backgroundDuringDelay=false}={}) {
  const stored = new Map(), events=[], requests=[], links=[], appState={currentState:'active'};
  const modules={
    'react-native':{AppState:appState,Platform:{OS:'android'},Linking:{openURL:async url=>{links.push(url)}}},
    'expo-secure-store':{getItemAsync:async key=>stored.get(key)??null,setItemAsync:async(key,value)=>{stored.set(key,value)}},
    'expo-store-review':{isAvailableAsync:async()=>available,requestReview:async()=>{requests.push(1)}},
    './api/client':{consultarStatusAtendimento:async()=>({atendimento:{status,pagamento_status:payment}}),carregarPaciente:async()=>({paciente:{id}})},
    './retencao':{registrarEventoRetencao:async(...args)=>events.push(args)},
  };
  const exports={};
  vm.runInNewContext(code,{exports,require:key=>modules[key],setTimeout:fn=>{if(backgroundDuringDelay)appState.currentState='background';fn()},Date,Number,Promise});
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
  console.log('OK: 10 cenários de avaliação');
})().catch(e=>{console.error(e);process.exitCode=1});
