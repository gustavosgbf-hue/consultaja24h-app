import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCatalog,fetchSpecialistCatalog,formatCentavos,resolveCatalog,specialtyOptions,specialtyInterestOptions} from '../src/api/specialistCatalog.ts';
import {FIXOS} from '../src/api/specialistFallback.ts';
import {submitRequest, validContact} from '../src/api/specialistRequest.ts';

const doc = {key:'ginecologia',name:'Dra. Exemplo',area:'Ginecologia',specialty:'Ginecologista',credentials:'CRM-SP 123 · RQE 456',initials:'EX',id:7,agendavel:true,bio:'Perfil de teste',photo:'https://arquivos.consultaja24h.com.br/especialistas/7_1798091000.jpg',modalidades:[{id:'chat',valor_centavos:11990},{id:'video',valor_centavos:19990}]};
const cardio = {...doc,key:'cardiologia',name:'Dr. Novo',area:'Cardiologia',specialty:'Cardiologista',credentials:'CRM-SP 999 · RQE 998',initials:'NO',id:8,agendavel:false,modalidades:[],prices:{video:'R$ 299,90'}};
test('authoritative vitrine accepts new specialties and keeps distinct doctors in the same area',()=>{
 const parsed=parseCatalog({ok:true,especialistas:[doc,doc,{...doc,name:'Outra Médica'},{...doc,key:'x',credentials:''},cardio]});
 assert.equal(parsed.length,3);
 assert.deepEqual(specialtyOptions(parsed),[{id:'ginecologia',name:'Ginecologia'},{id:'cardiologia',name:'Cardiologia'}]);
 assert.deepEqual(parsed[0].modalidades,doc.modalidades);
 assert.equal(parsed[0].foto_url,doc.photo);
 assert.equal(parsed[2].id,undefined);
 assert.equal(parsed[2].agendavel,false);
 assert.deepEqual(parsed[2].modalidades,[{id:'video',valor_centavos:29990}]);
 assert.deepEqual(specialtyInterestOptions(parsed,'cardiologia'),[{id:'video',valor_centavos:29990}]);
 assert.equal(resolveCatalog(parsed,'ready',FIXOS),parsed);
 assert.throws(()=>parseCatalog({ok:false,especialistas:[doc]}));
});
test('non-bookable video-only profile retains explicit interest modality and no appointment id',()=>{
 const raw={...cardio,modalidades:[{id:'video',valor_centavos:29990}],prices:{chat:'R$ 119,90',video:'R$ 299,90'}};
 const [parsed]=parseCatalog({ok:true,especialistas:[raw]});
 assert.equal(parsed.id,undefined);
 assert.equal(parsed.agendavel,false);
 assert.deepEqual(parsed.modalidades,[{id:'video',valor_centavos:29990}]);
 assert.deepEqual(specialtyInterestOptions([parsed],'cardiologia'),[{id:'video',valor_centavos:29990}]);
});
test('fallback is exactly the five fixed doctors, only on errors; authoritative empty never restores them',()=>{
 assert.deepEqual(FIXOS.map(d=>d.nome_exibicao),['Dr. Jonathan Oliveira de Medeiros','Dra. Mariana J. Franco','Dr. Augusto Cézar de Carvalho Souza','Dra. Margareth Menezes Siqueira','Dr. Jetro da Silva Torquato Costa']);
 assert.deepEqual(resolveCatalog([], 'loading',FIXOS),[]);
 assert.deepEqual(resolveCatalog(parseCatalog({ok:true,especialistas:[]}), 'ready',FIXOS),[]);
 assert.equal(resolveCatalog([], 'error',FIXOS),FIXOS);
 assert.ok(FIXOS.every(d=>!d.agendavel && d.id===undefined));
});
test('reject unsafe photo and do not invent modality or price',()=>{
 const parsed=parseCatalog({ok:true,especialistas:[{...doc,photo:'https://evil.com/track.png',modalidades:[{id:'video',valor_centavos:19990,disponivel:false}]},{...cardio,photo:'https://consultaja24h.com.br/assets/especialistas/novo.jpg',prices:undefined}]});
 assert.equal(parsed[0].foto_url,undefined);
 assert.deepEqual(parsed[0].modalidades,[]);
 assert.equal(parsed[1].foto_url,'https://consultaja24h.com.br/assets/especialistas/novo.jpg');
 assert.deepEqual(parsed[1].modalidades,[]);
 assert.equal(formatCentavos(29990),'R$ 299,90');
});
test('catalog uses public vitrine; network failure throws',async()=>{
 const prior=globalThis.fetch;
 try {
  globalThis.fetch=async(url)=>{assert.match(url,/\/api\/especialistas\/vitrine$/);return new Response(JSON.stringify({ok:true,especialistas:[]}),{status:200});};
  assert.deepEqual(await fetchSpecialistCatalog(),[]);
  globalThis.fetch=async()=>new Response('',{status:503});
  await assert.rejects(fetchSpecialistCatalog);
 } finally {globalThis.fetch=prior;}
});
test('specialist request sends exact chosen professional and protocol, no payment',async()=>{
 const prior=globalThis.fetch;
 const body={especialidade:'ginecologia',especialista_id:7,modalidade:'chat',nome:'Paciente Exemplo',contato:'exemplo@example.invalid',preferencia:'noite',consentimento:true,request_id:'aaaaaaaa-0000-4000-8000-000000000111'};
 globalThis.fetch=async(url,init)=>{assert.match(url,/\/api\/especialistas\/solicitacoes$/);assert.equal(init.method,'POST');assert.deepEqual(JSON.parse(init.body),body); return new Response(JSON.stringify({ok:true,id:body.request_id,status:'pendente'}),{status:200});};
 try {assert.equal(await submitRequest(body),'ok');}
 finally {globalThis.fetch=prior;}
 assert.equal(validContact('00 90000-0001'),false);
 assert.equal(validContact('11912345678'),true);
});

test('unavailable specialist 409 distinct from uncertain protocol conflict', async()=>{
 const prior=globalThis.fetch;
 const body={especialidade:'ginecologia',especialista_id:7,modalidade:'chat',nome:'Paciente Exemplo',contato:'exemplo@example.invalid',preferencia:'noite',consentimento:true,request_id:'aaaaaaaa-0000-4000-8000-000000000111'};
 try {
   globalThis.fetch=async()=>new Response(JSON.stringify({ok:false,code:'ESPECIALISTA_INDISPONIVEL'}),{status:409});
   assert.equal(await submitRequest(body),'unavailable');
   globalThis.fetch=async()=>new Response(JSON.stringify({ok:false,error:'Protocolo já utilizado.'}),{status:409});
   assert.equal(await submitRequest(body),'retry');
 } finally {globalThis.fetch=prior;}
});
