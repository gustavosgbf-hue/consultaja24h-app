import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCatalog,fetchSpecialistCatalog,formatCentavos} from '../src/api/specialistCatalog.ts';
import {submitRequest, validContact} from '../src/api/specialistRequest.ts';

const doc = {id:7,especialidade:'ginecologia',nome_exibicao:'Dra. Exemplo',crm:'123',uf:'SP',rqe:'456',bio:'Perfil de teste',foto_url:'https://arquivos.consultaja24h.com.br/especialistas/7_1798091000.jpg',modalidades:[{id:'chat',valor_centavos:11990},{id:'video',valor_centavos:19990}]};
test('catalog only accepts valid verified V4 payload, deduplicates and hides video by default',()=>{
 const parsed=parseCatalog({ok:true,especialistas:[doc,doc,{...doc,id:8,rqe:''},{...doc,id:9,especialidade:'cardiologia'}]});
 assert.equal(parsed.length,1);
 assert.deepEqual(parsed[0].modalidades,[{id:'chat',valor_centavos:11990}]);
 assert.equal(parsed[0].foto_url,doc.foto_url);
 assert.throws(()=>parseCatalog({ok:false,especialistas:[doc]}));
});
test('explicitly released video + actual modality and safe first-party photos',()=>{
 const docs=parseCatalog({ok:true,video_liberado:true,especialistas:[{...doc,foto_url:'https://evil.com/track.png'}, {...doc,id:8,foto_url:'https://arquivos.consultaja24h.com.br/outro.jpg',modalidades:[{id:'video',valor_centavos:19990,disponivel:false}]}]});
 assert.deepEqual(docs[0].modalidades,doc.modalidades);
 assert.equal(docs[0].foto_url,undefined);
 assert.equal(docs[1].foto_url,undefined);
 assert.deepEqual(docs[1].modalidades,[]);
 assert.equal(formatCentavos(19990),'R$ 199,90');
 assert.deepEqual(parseCatalog({ok:true,especialistas:[]}),[]);
});
test('catalog uses only dedicated V4 route, fails closed',async()=>{
 const prior=globalThis.fetch;
 globalThis.fetch=async (url)=>{assert.match(url,/\/api\/especialistas\/v4\/catalogo$/);return new Response(JSON.stringify({ok:true,especialistas:[]}),{status:200});};
 try {assert.deepEqual(await fetchSpecialistCatalog(),[]);}
 finally {globalThis.fetch=prior;}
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
