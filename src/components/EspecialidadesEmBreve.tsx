import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { validContact, submitRequest, type Specialty, type Modality, type Period, type RequestBody } from '../api/specialistRequest';
import { fetchSpecialistCatalog, formatCentavos, type Specialist } from '../api/specialistCatalog';
import Svg, { Circle, Path } from 'react-native-svg';
import { COR, themeColor } from './Jornada';
import { fw } from '../theme/fontes';

type Icone = 'endocrino' | 'psiquiatria' | 'gineco' | 'ortopedia';

/** Ícones de traço fino, no mesmo estilo visual da home. */
function EspecialidadeIcone({ tipo }: { tipo: Icone }) {
  const cor = themeColor('#2E6A4F', '#9AD88C');
  const traco = { stroke: cor, strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <View style={s.icone} accessible={false}>
      <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
        {tipo === 'endocrino' ? (
          <><Path {...traco} d="M10 2v7.31L4.5 19.2A1.9 1.9 0 0 0 6.16 22h11.68a1.9 1.9 0 0 0 1.66-2.8L14 9.31V2" /><Path {...traco} d="M8.5 2h7M7 16h10" /></>
        ) : tipo === 'psiquiatria' ? (
          <><Path {...traco} d="M12 5a3 3 0 1 0-6 .13 4 4 0 0 0-2.52 5.77 4 4 0 0 0 .55 6.59A4 4 0 1 0 12 18Z" /><Path {...traco} d="M12 5a3 3 0 1 1 6 .13 4 4 0 0 1 2.52 5.77 4 4 0 0 1-.55 6.59A4 4 0 1 1 12 18Z" /><Path {...traco} d="M15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4M12 5v13" /></>
        ) : tipo === 'ortopedia' ? (
          <Path {...traco} d="M7 7a2.6 2.6 0 1 1 3-3l10 10a2.6 2.6 0 1 1-3 3 2.6 2.6 0 1 1-3 3L4 10a2.6 2.6 0 1 1 3-3Z" />
        ) : (
          <><Circle {...traco} cx={12} cy={9} r={5} /><Path {...traco} d="M12 14v7M9 18h6" /></>
        )}
      </Svg>
    </View>
  );
}

const specialties = {
  endocrinologia: { name: 'Endocrinologia', icon: 'endocrino' },
  psiquiatria: { name: 'Psiquiatria', icon: 'psiquiatria' },
  ginecologia: { name: 'Ginecologia', icon: 'gineco' },
  ortopedia: { name: 'Ortopedia', icon: 'ortopedia' },
} as const;
const periods: { id: Period; label: string }[] = [{id:'manha',label:'Manhã'}, {id:'tarde',label:'Tarde'}, {id:'noite',label:'Noite'}, {id:'qualquer',label:'Qualquer'}];
const labels: Record<Modality,string> = {chat:'Chat',video:'Videochamada + chat'};
const generalOptions = [{id:'chat' as const,valor_centavos:11990}];

function ProfilePhoto({doctor}: {doctor: Specialist}) {
  const [failed, setFailed] = useState(false);
  const initials = doctor.nome_exibicao.replace(/^dr(?:a)?\.?(?:\s+|$)/i,'').trim().split(/\s+/).filter(Boolean).slice(0,2).map(n=>n[0]?.toUpperCase()).join('');
  return doctor.foto_url && !failed ? (
    <Image accessibilityLabel="Foto do profissional" source={{uri:doctor.foto_url}} onError={()=>setFailed(true)} style={s.avatar}/>
  ) : <View style={s.avatar} accessible={false}><Text style={s.initials}>{initials || 'CJ'}</Text></View>;
}
/** Perfis fixos (ids negativos): aparecem enquanto o médico não está no catálogo V4. A solicitação vai sem especialista_id. */
const FIXOS: (Specialist & {micro?: string})[] = [
  {id:-2,micro:'Endocrinologia pela UFRJ, Clínica Médica pela UERJ',especialidade:'endocrinologia',nome_exibicao:'Dr. Jonathan Oliveira de Medeiros',crm:'1097270',uf:'RJ',rqe:'34202 · RQE 44825',foto_url:'https://consultaja24h.com.br/assets/especialistas/jonathan.jpg',modalidades:[{id:'chat',valor_centavos:11990},{id:'video',valor_centavos:19990}]},
  {id:-1,micro:'Endocrinologia pelo Hospital Santa Marcelina (SP)',especialidade:'endocrinologia',nome_exibicao:'Dra. Mariana J. Franco',crm:'236748',uf:'SP',rqe:'136829',foto_url:'https://arquivos.consultaja24h.com.br/especialistas/11_1774627222500.jpg',bio:"Sou médica formada pela Universidade Anhembi Morumbi (SP), com especialização em Clínica Médica pelo Hospital do Servidor Público Estadual de São Paulo e Endocrinologia pelo Hospital Santa Marcelina (SP).\n\nAcredito em uma medicina centrada no paciente, com escuta ativa, atenção genuína e cuidado individualizado. Busco compreender não apenas as queixas, mas o contexto de cada pessoa, valorizando uma abordagem completa e humanizada.\n\nMinhas consultas são conduzidas com responsabilidade e propósito: cada orientação e prescrição é pensada de forma criteriosa, respeitando as particularidades de cada paciente, como se fosse único. Meu objetivo é promover saúde de forma consistente, acolhedora e baseada em evidências.",modalidades:[{id:'chat',valor_centavos:25000},{id:'video',valor_centavos:27000}]},
  {id:-3,especialidade:'psiquiatria',nome_exibicao:'Dr. Augusto Cézar de Carvalho Souza',crm:'5409',uf:'MA',rqe:'2351',foto_url:'https://consultaja24h.com.br/assets/especialistas/augusto.jpg',modalidades:[{id:'chat',valor_centavos:11990},{id:'video',valor_centavos:19990}]},
  {id:-4,especialidade:'ginecologia',nome_exibicao:'Dra. Margareth Menezes Siqueira',crm:'55650',uf:'SP',rqe:'138824',modalidades:[{id:'chat',valor_centavos:11990},{id:'video',valor_centavos:19990}]},
  {id:-5,especialidade:'ortopedia',nome_exibicao:'Dr. Jetro da Silva Torquato Costa',crm:'42892',uf:'SC',rqe:'29148',modalidades:[{id:'chat',valor_centavos:11990},{id:'video',valor_centavos:19990}]},
];
const nomeBase = (n: string) => n.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/^dra?\.?\s+/,'').trim();

const PRIVACY = 'https://consultaja24h.com.br/privacy';

/** Solicitação manual de horário; sem checkout, dados clínicos ou eventos de analytics. */
export default function EspecialidadesEmBreve() {
  const [selected, setSelected] = useState<Specialty | null>(null);
  const [todos, setTodos] = useState(false);
  const [filtro, setFiltro] = useState<Specialty | 'todos'>('todos');
  const [page, setPage] = useState<'list'|'profile'|'form'|'done'>('list');
  const [catalog, setCatalog] = useState<Specialist[]>([]);
  const [catalogState, setCatalogState] = useState<'loading'|'ready'|'error'>('loading');
  const [doctor, setDoctor] = useState<Specialist|null>(null);
  const [modality, setModality] = useState<Modality>('chat');
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [period, setPeriod] = useState<Period>('qualquer');
  const [consent,setConsent] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [locked,setLocked] = useState(false);
  const pending = useRef<Record<string,RequestBody>>({});
  const inFlight = useRef(false);

  useEffect(() => { let mounted = true;
    fetchSpecialistCatalog().then(data => {
      if (mounted) {setCatalog(data);setCatalogState('ready');}
    }).catch(()=>{if(mounted)setCatalogState('error');});
    return () => {mounted = false;};
  }, []);

  async function refreshCatalog() {
    setCatalogState('loading');
    try {setCatalog(await fetchSpecialistCatalog());setCatalogState('ready');}
    catch {setCatalog([]);setCatalogState('error');}
  }
  function abrirTodos() {
    setTodos(true);setFiltro('todos');setSelected('endocrinologia');setDoctor(null);setPage('list');setError('');
    if(catalogState !== 'loading') void refreshCatalog();
  }
  function open(specialty: Specialty) {
    setTodos(false);
    setSelected(specialty);setDoctor(null);setPage('list');setError('');
    if(catalogState !== 'loading') void refreshCatalog();
  }
  function choose(specialty: Specialty, professional: Specialist|null) {
    const prior = pending.current[`${specialty}:${professional?.id ?? 'general'}`];
    if(todos) setSelected(specialty);
    setDoctor(professional);setPage(prior ? 'form':'profile');
    setModality(prior?.modalidade ?? professional?.modalidades[0]?.id ?? 'chat');
    setName(prior?.nome ?? '');setContact(prior?.contato ?? '');
    setPeriod(prior?.preferencia ?? 'qualquer');setConsent(!!prior);setLocked(!!prior);
    setError(prior ? 'Não foi possível confirmar o envio. Tente novamente sem duplicar a solicitação.' : '');
  }
  function close() {
    if (inFlight.current) return;
    setSelected(null);setTodos(false);setDoctor(null);setPage('list');setName('');setContact('');setConsent(false);setError('');
    setLocked(false);
  }
  async function send() {
    if (!selected || inFlight.current) return;
    const cleanName = name.trim().replace(/\s+/g,' ');
    const cleanContact = contact.trim();
    if (!consent || !/^[\p{L}\p{M} .'-]{2,120}$/u.test(cleanName) || !/\p{L}/u.test(cleanName) || !validContact(cleanContact)) {
      setError('Confira seu nome e e-mail ou telefone com DDD e autorize o contato.'); return;
    }
    const key = `${selected}:${doctor?.id ?? 'general'}`;
    const modes = doctor ? doctor.modalidades : generalOptions;
    if (!pending.current[key] && !modes.some(m=>m.id===modality)) {
      setError('Esta modalidade não está disponível. Escolha outra opção.');return;
    }
    const body = pending.current[key] ?? {especialidade:selected,modalidade:modality,nome:cleanName,contato:cleanContact,preferencia:period,consentimento:true,request_id:randomUUID(),...(doctor && doctor.id > 0 ? {especialista_id:doctor.id}: {})};
    pending.current[key] = body;
    inFlight.current = true;setBusy(true);setError('');
    const result = await submitRequest(body);
    inFlight.current = false;setBusy(false);
    if (result === 'ok') {
      delete pending.current[key];setName('');setContact('');setConsent(false);setLocked(false);setPage('done');
    } else if (result === 'unavailable') {
      delete pending.current[key];setLocked(false);setDoctor(null);setPage('list');setError('Este especialista não está disponível para novas solicitações. Escolha outro profissional ou solicite por especialidade.');
      void refreshCatalog();
    } else if (result === 'invalid') {
      delete pending.current[key];setLocked(false);setError('Revise os dados e tente novamente.');
    } else {
      setLocked(true);setError('Não foi possível confirmar o envio. Tente novamente sem duplicar a solicitação.');
    }
  }

  const todosProf = [...catalog, ...FIXOS.filter(f=>!catalog.some(d=>nomeBase(d.nome_exibicao)===nomeBase(f.nome_exibicao)))];
  const professionals = todos ? todosProf.filter(d=>filtro==='todos'||d.especialidade===filtro) : todosProf.filter(d=>d.especialidade===selected);
  const modes = doctor ? doctor.modalidades : generalOptions;
  return (
    <View style={s.cartao} testID="especialidades-em-breve">
      <View style={s.cabecalhoEspecialistas}>
        <Text style={s.titulo} accessibilityRole="header">Especialistas</Text>
        <View style={s.contagemEspecialistas}><Text style={s.contagemTexto}>{Object.keys(specialties).length} áreas</Text></View>
      </View>
      <Text style={s.descricao}>Médicos com RQE, por chat ou vídeo.</Text>
      <View style={s.lista}>
        {(Object.keys(specialties) as Specialty[]).map((key,i)=>(
          <Pressable key={key} accessibilityRole="button" accessibilityLabel={specialties[key].name} onPress={()=>open(key)} style={({pressed})=>[s.item,i>0&&s.itemDivisor,pressed&&s.pressed]}>
            <EspecialidadeIcone tipo={specialties[key].icon}/>
            <Text style={s.nome}>{specialties[key].name}</Text>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" accessible={false}><Path d="m9 5 7 7-7 7" stroke={COR.apagado as string} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"/></Svg>
          </Pressable>
        ))}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Ver todos os especialistas" onPress={abrirTodos} style={({pressed})=>[s.verTodos,pressed&&s.pressed]}>
        <View style={s.pilha}>{FIXOS.map((d,i)=><View key={d.id} style={[s.mini,i>0&&{marginLeft:-9}]}>{d.foto_url?<Image source={{uri:d.foto_url}} style={s.miniFoto}/>:<Text style={s.miniTexto}>{d.nome_exibicao.replace(/^dra?\.?\s+/i,'').split(/\s+/).slice(0,2).map(n=>n[0]).join('')}</Text>}</View>)}</View>
        <Text style={[s.nome,s.flex]}>Ver todos os especialistas</Text>
        <View style={s.contador}><Text style={s.contadorTexto}>{FIXOS.length}</Text></View>
      </Pressable>
      <Modal visible={!!selected} transparent={false} animationType="slide" onRequestClose={close}>
        <SafeAreaView style={s.safe}>
          <KeyboardAvoidingView style={s.flex} behavior={Platform.OS==='ios'?'padding':undefined}>
            <ScrollView contentContainerStyle={s.sheet} keyboardShouldPersistTaps="handled">
              <View style={s.top}>
                <Text accessibilityRole="header" style={s.titulo}>{todos && page==='list' ? 'Especialistas' : selected && specialties[selected].name}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Fechar" disabled={busy} onPress={close} style={s.close}>
                  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none"><Path d="m6 6 12 12M18 6 6 18" stroke="#238258" strokeWidth={2} strokeLinecap="round"/></Svg>
                </Pressable>
              </View>
              {page==='list'?(
                <>
                  <Text style={s.hero}>Escolha seu profissional</Text>
                  {todos && <View style={s.chips}>{(['todos', ...Object.keys(specialties)] as (Specialty|'todos')[]).map(f=>(
                    <Pressable key={f} accessibilityRole="button" accessibilityState={{selected:filtro===f}} onPress={()=>setFiltro(f)} style={[s.chip,filtro===f&&s.chipOn]}><Text style={[s.chipText,filtro===f&&s.chipTextOn]}>{f==='todos'?'Todos':specialties[f].name}</Text></Pressable>
                  ))}</View>}
                  {!!error && <Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}
                  {catalogState==='loading' && <ActivityIndicator color="#238258"/>}
                  {catalogState==='error' && !professionals.length && <View style={s.profile}><View style={s.flex}><Text style={s.body}>Não foi possível atualizar os profissionais agora.</Text><Pressable accessibilityRole="button" onPress={()=>void refreshCatalog()} style={s.retry}><Text style={s.link}>Tentar novamente</Text></Pressable></View></View>}
                  {catalogState!=='loading' && professionals.map(professional=>(
                    <Pressable key={professional.id} accessibilityRole="button" accessibilityLabel={professional.nome_exibicao} onPress={()=>choose(professional.especialidade,professional)} style={({pressed})=>[s.profile,pressed&&s.pressed]}>
                      <ProfilePhoto doctor={professional}/>
                      <View style={s.flex}><Text style={s.professionalName}>{professional.nome_exibicao}</Text><Text style={s.body}>{specialties[professional.especialidade].name}</Text>{!!(professional as {micro?: string}).micro && <Text style={s.micro}>{(professional as {micro?: string}).micro}</Text>}<Text style={s.verified}>Ver perfil e modalidades</Text></View>
                      <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" accessible={false}><Path d="m9 5 7 7-7 7" stroke="#238258" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"/></Svg>
                    </Pressable>
                  ))}
                  {catalogState==='ready' && !professionals.length && <Text style={s.body}>Ainda não há profissionais disponíveis para escolha direta. Você pode enviar uma solicitação para nossa equipe, sem compromisso.</Text>}
                  {catalogState!=='loading' && !todos && <Pressable accessibilityRole="button" onPress={()=>selected&&choose(selected,null)} style={s.cta}><Text style={s.ctaText}>Solicitar consulta por especialidade</Text></Pressable>}
                </>
              ):page==='done'?(
                <View style={s.success}>
                  <Text style={s.hero}>Solicitação enviada</Text>
                  <Text style={s.body}>Aguarde a confirmação do horário pela nossa equipe. Nenhuma cobrança foi realizada.</Text>
                  <Pressable accessibilityRole="button" onPress={close} style={s.cta}><Text style={s.ctaText}>Concluir</Text></Pressable>
                </View>
              ):(
                <>
                  {page==='profile' && <Pressable accessibilityRole="button" onPress={()=>setPage('list')} style={s.retry}><Text style={s.link}>Escolher outro profissional</Text></Pressable>}
                  {doctor ? (
                    <View style={s.profile}>
                      <ProfilePhoto key={doctor.id} doctor={doctor}/>
                      <View style={s.flex}>
                        <Text style={s.hero}>{doctor.nome_exibicao}</Text>
                        <Text style={s.body}>CRM-{doctor.uf} {doctor.crm} · RQE {doctor.rqe}</Text>
                        <Text style={s.verified}>Especialista com RQE</Text>
                        {!!doctor.bio && <Text style={s.body}>{doctor.bio}</Text>}
                      </View>
                    </View>
                  ):<Text style={s.hero}>Solicitação de consulta</Text>}
                  <Text style={s.label}>Modalidade</Text>
                  {!modes.length && <Text style={s.body}>Nenhuma modalidade foi liberada para este profissional. Volte para solicitar por especialidade.</Text>}
                  {modes.map(option=>(
                    <Pressable key={option.id} disabled={busy||locked} accessibilityRole="radio" accessibilityState={{checked:modality===option.id,disabled:busy||locked}} onPress={()=>setModality(option.id)} style={[s.option,modality===option.id&&s.selected]}>
                      <Text style={s.nome}>{labels[option.id]}</Text><Text style={s.price}>{formatCentavos(option.valor_centavos)}</Text>
                    </Pressable>
                  ))}
                  <Text style={s.body}>Solicite um horário. Nossa equipe entrará em contato para confirmar a consulta. Sem cobrança agora.</Text>
                  {page==='profile'?(
                    <Pressable accessibilityRole="button" disabled={!modes.length} onPress={()=>setPage('form')} style={[s.cta,!modes.length&&s.disabled]}><Text style={s.ctaText}>Quero me consultar</Text></Pressable>
                  ):(
                    <>
                      <Text style={s.label}>Seu nome</Text>
                      <TextInput accessibilityLabel="Seu nome" placeholder="Nome completo" placeholderTextColor="#88968e" editable={!busy&&!locked} maxLength={120} value={name} onChangeText={setName} autoComplete="name" style={s.input}/>
                      <Text style={s.label}>E-mail ou telefone</Text>
                      <TextInput accessibilityLabel="E-mail ou telefone" placeholder="E-mail ou telefone com DDD" placeholderTextColor="#88968e" editable={!busy&&!locked} maxLength={254} value={contact} onChangeText={setContact} autoCapitalize="none" autoCorrect={false} style={s.input}/>
                      <Text style={s.label}>Melhor período</Text>
                      <View style={s.lista}>
                        {periods.map(p=><Pressable key={p.id} disabled={busy||locked} accessibilityRole="radio" accessibilityState={{checked:period===p.id,disabled:busy||locked}} onPress={()=>setPeriod(p.id)} style={[s.period,period===p.id&&s.selected]}><Text style={s.nome}>{p.label}</Text></Pressable>)}
                      </View>
                      <Pressable disabled={busy||locked} accessibilityRole="checkbox" accessibilityState={{checked:consent,disabled:busy||locked}} onPress={()=>setConsent(!consent)} style={s.consent}>
                        <View style={[s.check,consent&&s.checked]}>{consent&&<Text style={s.ctaText}>✓</Text>}</View>
                        <Text style={[s.body,s.flex]}>Autorizo a ConsultaJá24h a entrar em contato para confirmar esta solicitação.</Text>
                      </Pressable>
                      <Pressable accessibilityRole="link" onPress={()=>{void Linking.openURL(PRIVACY).catch(()=>setError('Não foi possível abrir a Política de Privacidade.'));}}><Text style={s.link}>Política de Privacidade</Text></Pressable>
                      {!!error&&<Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}
                      <Pressable accessibilityRole="button" disabled={busy||!consent} onPress={()=>{void send()}} style={[s.cta,(busy||!consent)&&s.disabled]}>
                        {busy?<ActivityIndicator color="#fff"/>:<Text style={s.ctaText}>{locked?'Tentar novamente':'Enviar solicitação'}</Text>}
                      </Pressable>
                    </>
                  )}
                </>
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  micro:{fontSize:13,lineHeight:18,color:COR.tinta,fontFamily:fw('500'),marginTop:2},
  verTodos:{flexDirection:'row',alignItems:'center',gap:12,marginTop:14,padding:12,borderRadius:18,borderWidth:1,borderColor:COR.linha,backgroundColor:COR.campo},
  pilha:{flexDirection:'row'},
  mini:{width:32,height:32,borderRadius:10,overflow:'hidden',borderWidth:2,borderColor:themeColor('#ffffff','#121a16'),backgroundColor:COR.suave,alignItems:'center',justifyContent:'center'},
  miniFoto:{width:'100%',height:'100%'},
  miniTexto:{fontSize:10,fontFamily:fw('800'),color:COR.destaque},
  contador:{minWidth:28,height:28,paddingHorizontal:8,borderRadius:14,backgroundColor:COR.destaque,alignItems:'center',justifyContent:'center'},
  contadorTexto:{color:'#fff',fontFamily:fw('800'),fontSize:13},
  chips:{flexDirection:'row',flexWrap:'wrap',gap:8,marginBottom:4},
  chip:{paddingHorizontal:13,paddingVertical:8,borderRadius:999,borderWidth:1,borderColor:COR.linha,backgroundColor:COR.campo},
  chipOn:{backgroundColor:COR.destaque,borderColor:COR.destaque},
  chipText:{color:COR.tinta,fontSize:13.5,fontFamily:fw('600')},
  chipTextOn:{color:'#fff'},
  // Lista vertical com ícones generosos, como no desenho aprovado da home.
  cartao:{marginBottom:18},
  cabecalhoEspecialistas:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},
  titulo:{color:COR.tinta,fontFamily:fw('700'),fontSize:19,letterSpacing:-.4},
  contagemEspecialistas:{paddingHorizontal:9,paddingVertical:5,borderRadius:99,backgroundColor:themeColor('#E6F4E3','#20392d')},
  contagemTexto:{color:themeColor('#238258','#a7d9b7'),fontFamily:fw('700'),fontSize:11.5},
  descricao:{color:COR.apagado,fontFamily:fw('400'),fontSize:14,lineHeight:19,marginTop:4,marginBottom:6},
  lista:{flexDirection:'column',gap:0},
  item:{width:'100%',minHeight:68,flexDirection:'row',alignItems:'center',gap:14,paddingVertical:10},
  itemDivisor:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:COR.linha},
  icone:{width:46,height:46,borderRadius:14,backgroundColor:themeColor('#E1EEDD','#1A3327'),alignItems:'center',justifyContent:'center'},
  nome:{flex:1,color:COR.tinta,fontFamily:fw('700'),fontSize:17,letterSpacing:-.3},
  pressed:{opacity:.68},
  safe:{flex:1,backgroundColor:COR.papel},
  flex:{flex:1},
  sheet:{padding:20,paddingBottom:44,gap:12},
  top:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:10},
  close:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:22,backgroundColor:COR.suave},
  profile:{flexDirection:'row',alignItems:'center',gap:14,padding:17,borderRadius:18,borderColor:COR.linha,borderWidth:1,backgroundColor:COR.campo},
  avatar:{width:58,height:58,borderRadius:15,backgroundColor:COR.suave,justifyContent:'center',alignItems:'center'},
  initials:{fontSize:19,fontFamily:fw('700'),color:COR.destaque},
  professionalName:{fontSize:15,lineHeight:19,fontFamily:fw('700'),color:COR.tinta},
  retry:{minHeight:36,justifyContent:'center',alignSelf:'flex-start'},
  hero:{fontSize:21,lineHeight:25,fontFamily:fw('700'),color:COR.tinta,letterSpacing:-.4},
  body:{fontSize:14,lineHeight:20,fontFamily:fw('400'),color:COR.apagado},
  verified:{fontSize:12,color:COR.destaque,fontFamily:fw('700'),marginTop:6},
  label:{fontSize:14,color:COR.tinta,fontFamily:fw('600'),marginTop:8},
  option:{minHeight:52,padding:14,borderWidth:1,borderColor:COR.linha,borderRadius:12,flexDirection:'row',alignItems:'center',justifyContent:'space-between',backgroundColor:COR.campo},
  selected:{borderColor:COR.destaque,backgroundColor:COR.suave},
  price:{color:COR.destaque,fontFamily:fw('700'),fontSize:15},
  input:{minHeight:50,paddingHorizontal:13,borderRadius:12,borderColor:COR.linha,borderWidth:1,backgroundColor:COR.campo,color:COR.tinta,fontFamily:fw('400'),fontSize:15},
  period:{minHeight:44,justifyContent:'center',paddingHorizontal:12,borderWidth:1,borderColor:COR.linha,borderRadius:12,backgroundColor:COR.campo},
  consent:{flexDirection:'row',alignItems:'center',gap:10,minHeight:44,marginTop:4},
  check:{width:26,height:26,borderRadius:7,borderWidth:1,borderColor:COR.destaque,alignItems:'center',justifyContent:'center'},
  checked:{backgroundColor:COR.cta},
  link:{fontSize:13,color:COR.destaque,textDecorationLine:'underline',fontFamily:fw('600'),paddingVertical:5},
  cta:{minHeight:54,backgroundColor:COR.cta,borderRadius:14,alignItems:'center',justifyContent:'center',marginTop:8},
  ctaText:{color:'#fff',fontFamily:fw('700'),fontSize:16},
  disabled:{opacity:.48},
  error:{color:themeColor('#9d332f','#ffaaa6'),fontFamily:fw('500'),fontSize:13,lineHeight:19},
  success:{padding:20,borderRadius:18,backgroundColor:COR.campo,gap:14},
});
