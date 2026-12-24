import { useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { validContact, submitRequest, type Specialty, type Modality, type Period, type RequestBody } from '../api/specialistRequest';
import Svg, { Circle, Path } from 'react-native-svg';
import { COR, themeColor } from './Jornada';
import { fw } from '../theme/fontes';

function EspecialidadeIcone({ tipo }: { tipo: 'endocrino' | 'psiquiatria' }) {
  return (
    <View style={s.icone} accessible={false}>
      <Svg width={19} height={19} viewBox="0 0 24 24" fill="none">
        {tipo === 'endocrino' ? (
          <>
            <Path d="M12 5v14M12 10c-2.8-4.1-8-3.4-8 .7 0 3.6 3.5 5.7 8 3.1m0-3.8c2.8-4.1 8-3.4 8 .7 0 3.6-3.5 5.7-8 3.1" stroke="#238258" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
            <Circle cx={12} cy={12} r={1.5} fill="#238258" />
          </>
        ) : (
          <Path d="M9 20H5v-5l-2-1.4L5 9a7.5 7.5 0 1 1 11 9v2h-4m1-12.5c0-2 3.5-2.5 4.2 0 .7-2.5 4.2-2 4.2 0 0 2.3-4.2 4.5-4.2 4.5S13 9.8 13 7.5Z" stroke="#238258" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
        )}
      </Svg>
    </View>
  );
}

const doctors = {
  endocrinologia: { specialty: 'Endocrinologia', name: 'Dr. Jonathan Oliveira de Medeiros', initials: 'JM', crm: 'CRM-RJ 1097270', rqe: 'RQE 44825', icon: 'endocrino' },
  psiquiatria: { specialty: 'Psiquiatria', name: 'Dr. Augusto Cézar de Carvalho Souza', initials: 'AC', crm: 'CRM-MA 5409', rqe: 'RQE 2351', icon: 'psiquiatria' },
} as const;
const periods: { id: Period; label: string }[] = [{id:'manha',label:'Manhã'}, {id:'tarde',label:'Tarde'}, {id:'noite',label:'Noite'}, {id:'qualquer',label:'Qualquer'}];
const options: { id: Modality; label: string; price: string }[] = [{id:'chat',label:'Chat',price:'R$ 119,90'}, {id:'video',label:'Videochamada + chat',price:'R$ 199,90'}];
const PRIVACY = 'https://consultaja24h.com.br/privacy';

/** Solicitação manual de horário; sem checkout, dados clínicos ou eventos de analytics. */
export default function EspecialidadesEmBreve() {
  const [selected, setSelected] = useState<Specialty | null>(null);
  const [page, setPage] = useState<'profile'|'form'|'done'>('profile');
  const [modality, setModality] = useState<Modality>('chat');
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [period, setPeriod] = useState<Period>('qualquer');
  const [consent,setConsent] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [locked,setLocked] = useState(false);
  const pending = useRef<Partial<Record<Specialty,RequestBody>>>({});
  const inFlight = useRef(false);

  function open(specialty: Specialty) {
    const prior = pending.current[specialty];
    setSelected(specialty);setPage(prior ? 'form':'profile');
    setModality(prior?.modalidade ?? 'chat');setName(prior?.nome ?? '');setContact(prior?.contato ?? '');
    setPeriod(prior?.preferencia ?? 'qualquer');setConsent(!!prior);setLocked(!!prior);
    setError(prior ? 'Não foi possível confirmar o envio. Tente novamente sem duplicar a solicitação.' : '');
  }
  function close() {
    if (inFlight.current) return;
    setSelected(null);setPage('profile');setName('');setContact('');setConsent(false);setError('');
    setLocked(false);
  }
  async function send() {
    if (!selected || inFlight.current) return;
    const cleanName = name.trim().replace(/\s+/g,' ');
    const cleanContact = contact.trim();
    if (!consent || !/^[\p{L}\p{M} .'-]{2,120}$/u.test(cleanName) || !validContact(cleanContact)) {
      setError('Confira seu nome e e-mail ou telefone com DDD e autorize o contato.'); return;
    }
    const body = pending.current[selected] ?? {especialidade:selected,modalidade:modality,nome:cleanName,contato:cleanContact,preferencia:period,consentimento:true,request_id:randomUUID()};
    pending.current[selected] = body;
    inFlight.current = true;setBusy(true);setError('');
    const result = await submitRequest(body);
    inFlight.current = false;setBusy(false);
    if (result === 'ok') {
      delete pending.current[selected];setName('');setContact('');setConsent(false);setLocked(false);setPage('done');
    } else if (result === 'invalid') {
      delete pending.current[selected];setLocked(false);setError('Revise os dados e tente novamente.');
    } else {
      setLocked(true);setError('Não foi possível confirmar o envio. Tente novamente sem duplicar a solicitação.');
    }
  }

  const doctor = selected ? doctors[selected] : null;
  return (
    <View style={s.cartao} testID="especialidades-em-breve">
      <Text style={s.titulo} accessibilityRole="header">Especialistas</Text>
      <Text style={s.descricao}>Escolha a especialidade e solicite sua consulta.</Text>
      <View style={s.lista}>
        {(Object.keys(doctors) as Specialty[]).map(key=>(
          <Pressable key={key} accessibilityRole="button" accessibilityLabel={doctors[key].specialty} onPress={()=>open(key)} style={({pressed})=>[s.item,pressed&&s.pressed]}>
            <EspecialidadeIcone tipo={doctors[key].icon}/>
            <Text style={s.nome}>{doctors[key].specialty}</Text>
            <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" accessible={false}><Path d="m9 5 7 7-7 7" stroke="#238258" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"/></Svg>
          </Pressable>
        ))}
      </View>
      <Modal visible={!!doctor} transparent={false} animationType="slide" onRequestClose={close}>
        <SafeAreaView style={s.safe}>
          <KeyboardAvoidingView style={s.flex} behavior={Platform.OS==='ios'?'padding':undefined}>
            <ScrollView contentContainerStyle={s.sheet} keyboardShouldPersistTaps="handled">
              <View style={s.top}>
                <Text accessibilityRole="header" style={s.titulo}>{doctor?.specialty}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Fechar" disabled={busy} onPress={close} style={s.close}>
                  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none"><Path d="m6 6 12 12M18 6 6 18" stroke="#238258" strokeWidth={2} strokeLinecap="round"/></Svg>
                </Pressable>
              </View>
              {page==='done'?(
                <View style={s.success}>
                  <Text style={s.hero}>Solicitação enviada</Text>
                  <Text style={s.body}>Aguarde a confirmação do horário pela nossa equipe. Nenhuma cobrança foi realizada.</Text>
                  <Pressable accessibilityRole="button" onPress={close} style={s.cta}><Text style={s.ctaText}>Concluir</Text></Pressable>
                </View>
              ):(
                <>
                  <View style={s.profile}>
                    <View style={s.avatar}><Text style={s.initials}>{doctor?.initials}</Text></View>
                    <View style={s.flex}>
                      <Text style={s.hero}>{doctor?.name}</Text>
                      <Text style={s.body}>{doctor?.crm} · {doctor?.rqe}</Text>
                      <Text style={s.verified}>Especialista com RQE</Text>
                    </View>
                  </View>
                  <Text style={s.label}>Modalidade</Text>
                  {options.map(option=>(
                    <Pressable key={option.id} disabled={busy||locked} accessibilityRole="radio" accessibilityState={{checked:modality===option.id,disabled:busy||locked}} onPress={()=>setModality(option.id)} style={[s.option,modality===option.id&&s.selected]}>
                      <Text style={s.nome}>{option.label}</Text><Text style={s.price}>{option.price}</Text>
                    </Pressable>
                  ))}
                  <Text style={s.body}>Solicite um horário. Nossa equipe entrará em contato para confirmar a consulta. Sem cobrança agora.</Text>
                  {page==='profile'?(
                    <Pressable accessibilityRole="button" onPress={()=>setPage('form')} style={s.cta}><Text style={s.ctaText}>Quero me consultar</Text></Pressable>
                  ):(
                    <>
                      <Text style={s.label}>Seu nome</Text>
                      <TextInput accessibilityLabel="Seu nome" placeholder="Nome completo" placeholderTextColor="#88968e" editable={!busy&&!locked} maxLength={120} value={name} onChangeText={setName} autoComplete="name" style={s.input}/>
                      <Text style={s.label}>E-mail ou telefone</Text>
                      <TextInput accessibilityLabel="E-mail ou telefone" placeholder="E-mail (preferencial) ou telefone" placeholderTextColor="#88968e" editable={!busy&&!locked} maxLength={254} value={contact} onChangeText={setContact} autoCapitalize="none" autoCorrect={false} style={s.input}/>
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
  titulo:{color:COR.tinta,fontFamily:fw('700'),fontSize:17,letterSpacing:-.35},
  descricao:{color:COR.apagado,fontFamily:fw('400'),fontSize:13,lineHeight:18,marginTop:6,marginBottom:12},
  lista:{flexDirection:'row',flexWrap:'wrap',gap:8},
  item:{minHeight:44,flexDirection:'row',alignItems:'center',gap:7,paddingRight:8,borderRadius:12,borderWidth:1,borderColor:COR.linha},
  icone:{width:32,height:32,borderRadius:9,marginLeft:3,backgroundColor:themeColor('#E6F4E3','#CDEDDC'),alignItems:'center',justifyContent:'center'},
  nome:{color:COR.tinta,fontFamily:fw('600'),fontSize:13},
  pressed:{opacity:.68},
  safe:{flex:1,backgroundColor:COR.papel},
  flex:{flex:1},
  sheet:{padding:20,paddingBottom:44,gap:12},
  top:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:10},
  close:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:22,backgroundColor:COR.suave},
  profile:{flexDirection:'row',alignItems:'center',gap:14,padding:17,borderRadius:18,borderColor:COR.linha,borderWidth:1,backgroundColor:COR.campo},
  avatar:{width:58,height:58,borderRadius:29,backgroundColor:COR.suave,justifyContent:'center',alignItems:'center'},
  initials:{fontSize:19,fontFamily:fw('700'),color:COR.destaque},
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
