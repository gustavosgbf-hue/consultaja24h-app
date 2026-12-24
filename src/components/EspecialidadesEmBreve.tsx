import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { validContact, submitRequest, type Specialty, type Modality, type Period, type RequestBody } from '../api/specialistRequest';
import { fetchSpecialistCatalog, formatCentavos, type Specialist } from '../api/specialistCatalog';
import Svg, { Circle, Path } from 'react-native-svg';
import { COR, themeColor } from './Jornada';
import { fw } from '../theme/fontes';

function EspecialidadeIcone({ tipo }: { tipo: 'endocrino' | 'psiquiatria' | 'gineco' }) {
  return (
    <View style={s.icone} accessible={false}>
      <Svg width={19} height={19} viewBox="0 0 24 24" fill="none">
        {tipo === 'endocrino' ? (
          <>
            <Path d="M12 5v14M12 10c-2.8-4.1-8-3.4-8 .7 0 3.6 3.5 5.7 8 3.1m0-3.8c2.8-4.1 8-3.4 8 .7 0 3.6-3.5 5.7-8 3.1" stroke="#238258" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
            <Circle cx={12} cy={12} r={1.5} fill="#238258" />
          </>
        ) : tipo === 'gineco' ? (
          <><Circle cx={12} cy={8} r={5} stroke="#238258" strokeWidth={1.7}/><Path d="M12 13v8M8.5 17h7" stroke="#238258" strokeWidth={1.7} strokeLinecap="round"/></>
        ) : (
          <Path d="M9 20H5v-5l-2-1.4L5 9a7.5 7.5 0 1 1 11 9v2h-4m1-12.5c0-2 3.5-2.5 4.2 0 .7-2.5 4.2-2 4.2 0 0 2.3-4.2 4.5-4.2 4.5S13 9.8 13 7.5Z" stroke="#238258" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
        )}
      </Svg>
    </View>
  );
}

const specialties = {
  endocrinologia: { name: 'Endocrinologia', icon: 'endocrino' },
  psiquiatria: { name: 'Psiquiatria', icon: 'psiquiatria' },
  ginecologia: { name: 'Ginecologia', icon: 'gineco' },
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
const PRIVACY = 'https://consultaja24h.com.br/privacy';

/** Solicitação manual de horário; sem checkout, dados clínicos ou eventos de analytics. */
export default function EspecialidadesEmBreve() {
  const [selected, setSelected] = useState<Specialty | null>(null);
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
  function open(specialty: Specialty) {
    setSelected(specialty);setDoctor(null);setPage('list');setError('');
    if(catalogState !== 'loading') void refreshCatalog();
  }
  function choose(specialty: Specialty, professional: Specialist|null) {
    const prior = pending.current[`${specialty}:${professional?.id ?? 'general'}`];
    setDoctor(professional);setPage(prior ? 'form':'profile');
    setModality(prior?.modalidade ?? professional?.modalidades[0]?.id ?? 'chat');
    setName(prior?.nome ?? '');setContact(prior?.contato ?? '');
    setPeriod(prior?.preferencia ?? 'qualquer');setConsent(!!prior);setLocked(!!prior);
    setError(prior ? 'Não foi possível confirmar o envio. Tente novamente sem duplicar a solicitação.' : '');
  }
  function close() {
    if (inFlight.current) return;
    setSelected(null);setDoctor(null);setPage('list');setName('');setContact('');setConsent(false);setError('');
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
    const body = pending.current[key] ?? {especialidade:selected,modalidade:modality,nome:cleanName,contato:cleanContact,preferencia:period,consentimento:true,request_id:randomUUID(),...(doctor ? {especialista_id:doctor.id}: {})};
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

  const professionals = catalog.filter(d=>d.especialidade===selected);
  const modes = doctor ? doctor.modalidades : generalOptions;
  return (
    <View style={s.cartao} testID="especialidades-em-breve">
      <View style={s.cabecalhoEspecialistas}>
        <Text style={s.titulo} accessibilityRole="header">Especialistas</Text>
        <View style={s.contagemEspecialistas}><Text style={s.contagemTexto}>{Object.keys(specialties).length} áreas</Text></View>
      </View>
      <Text style={s.descricao}>Médicos com RQE, por chat ou vídeo.</Text>
      <View style={s.lista}>
        {(Object.keys(specialties) as Specialty[]).map(key=>(
          <Pressable key={key} accessibilityRole="button" accessibilityLabel={specialties[key].name} onPress={()=>open(key)} style={({pressed})=>[s.item,pressed&&s.pressed]}>
            <EspecialidadeIcone tipo={specialties[key].icon}/>
            <Text style={s.nome}>{specialties[key].name}</Text>
            <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" accessible={false}><Path d="m9 5 7 7-7 7" stroke="#238258" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"/></Svg>
          </Pressable>
        ))}
      </View>
      <Modal visible={!!selected} transparent={false} animationType="slide" onRequestClose={close}>
        <SafeAreaView style={s.safe}>
          <KeyboardAvoidingView style={s.flex} behavior={Platform.OS==='ios'?'padding':undefined}>
            <ScrollView contentContainerStyle={s.sheet} keyboardShouldPersistTaps="handled">
              <View style={s.top}>
                <Text accessibilityRole="header" style={s.titulo}>{selected && specialties[selected].name}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Fechar" disabled={busy} onPress={close} style={s.close}>
                  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none"><Path d="m6 6 12 12M18 6 6 18" stroke="#238258" strokeWidth={2} strokeLinecap="round"/></Svg>
                </Pressable>
              </View>
              {page==='list'?(
                <>
                  <Text style={s.hero}>Escolha seu profissional</Text>
                  {!!error && <Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}
                  {catalogState==='loading' && <ActivityIndicator color="#238258"/>}
                  {catalogState==='error' && <View style={s.profile}><View style={s.flex}><Text style={s.body}>Não foi possível atualizar os profissionais agora.</Text><Pressable accessibilityRole="button" onPress={()=>void refreshCatalog()} style={s.retry}><Text style={s.link}>Tentar novamente</Text></Pressable></View></View>}
                  {catalogState==='ready' && professionals.map(professional=>(
                    <Pressable key={professional.id} accessibilityRole="button" accessibilityLabel={professional.nome_exibicao} onPress={()=>selected&&choose(selected,professional)} style={({pressed})=>[s.profile,pressed&&s.pressed]}>
                      <ProfilePhoto doctor={professional}/>
                      <View style={s.flex}><Text style={s.professionalName}>{professional.nome_exibicao}</Text><Text style={s.body}>{selected && specialties[selected].name}</Text><Text style={s.verified}>Ver perfil e modalidades</Text></View>
                      <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" accessible={false}><Path d="m9 5 7 7-7 7" stroke="#238258" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"/></Svg>
                    </Pressable>
                  ))}
                  {catalogState==='ready' && !professionals.length && <Text style={s.body}>Ainda não há profissionais disponíveis para escolha direta. Você pode enviar uma solicitação para nossa equipe, sem compromisso.</Text>}
                  {catalogState!=='loading' && <Pressable accessibilityRole="button" onPress={()=>selected&&choose(selected,null)} style={s.cta}><Text style={s.ctaText}>Solicitar consulta por especialidade</Text></Pressable>}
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
  cartao:{backgroundColor:COR.campo,borderRadius:18,borderWidth:StyleSheet.hairlineWidth,borderColor:COR.linha,padding:15,marginBottom:14},
  cabecalhoEspecialistas:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},
  titulo:{color:COR.tinta,fontFamily:fw('700'),fontSize:17,letterSpacing:-.35},
  contagemEspecialistas:{paddingHorizontal:9,paddingVertical:5,borderRadius:99,backgroundColor:themeColor('#E6F4E3','#20392d')},
  contagemTexto:{color:themeColor('#238258','#a7d9b7'),fontFamily:fw('700'),fontSize:11.5},
  descricao:{color:COR.apagado,fontFamily:fw('400'),fontSize:13,lineHeight:18,marginTop:6,marginBottom:12},
  lista:{flexDirection:'column',gap:0},
  item:{width:'100%',minHeight:62,flexDirection:'row',alignItems:'center',gap:12,paddingVertical:8,paddingRight:4,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:COR.linha},
  icone:{width:32,height:32,borderRadius:9,marginLeft:3,backgroundColor:themeColor('#E6F4E3','#CDEDDC'),alignItems:'center',justifyContent:'center'},
  nome:{flex:1,color:COR.tinta,fontFamily:fw('600'),fontSize:15},
  pressed:{opacity:.83,transform:[{scale:.985}]},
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
