import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Image, KeyboardAvoidingView, LayoutAnimation, Linking, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useColorScheme, useWindowDimensions } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { validContact, submitRequest, type Specialty, type Modality, type Period, type RequestBody } from '../api/specialistRequest';
import { fetchSpecialistCatalog, formatCentavos, menorPreco, proximoHorario, resolveCatalog, rotuloDia, rotuloHora, specialtyOptions, specialtyInterestOptions, type Specialist, type InterestModality } from '../api/specialistCatalog';
import { FIXOS } from '../api/specialistFallback';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { COR, themeColor } from './Jornada';
import { fw } from '../theme/fontes';

type Icone = 'endocrino' | 'psiquiatria' | 'gineco' | 'ortopedia' | 'cirurgia' | 'generico';

/** Ícones cheios sobre azulejo menta, no mesmo desenho da lista de especialidades do site. */
// Mesma regra de tema do themeColor: no Android o app usa a paleta escura.
function useEscuro() { const esquema = useColorScheme(); return Platform.OS === 'android' || esquema === 'dark'; }
function EspecialidadeIcone({ tipo }: { tipo: Icone }) {
  const escuro = useEscuro();
  const cor = escuro ? '#A7E0B4' : '#1F5A40';
  return (
    <View style={s.icone} accessible={false}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id={'az-' + tipo} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={escuro ? '#21402F' : '#EEF7EB'} />
            <Stop offset="1" stopColor={escuro ? '#18321F' : '#D5EAD0'} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" rx={14} fill={'url(#az-' + tipo + ')'} />
        <Rect x="0.5" y="0.5" width="98%" height="50%" rx={13.5} fill="#ffffff" fillOpacity={escuro ? 0.04 : 0.35} />
      </Svg>
      <Svg width={21} height={21} viewBox="0 0 24 24" fill={cor}>
        {tipo === 'endocrino' ? (
          <Path d="M12 7.6c-1.3-2.6-5-3.3-6.6-1.1-1.8 2.4-1 6.6 1.1 9.1 1.5 1.8 3.6 2.2 4.6 1 .5-.6.9-1.5.9-2.6 0 1.1.4 2 .9 2.6 1 1.2 3.1.8 4.6-1 2.1-2.5 2.9-6.7 1.1-9.1-1.6-2.2-5.3-1.5-6.6 1.1Z" />
        ) : tipo === 'psiquiatria' ? (
          <Path fillRule="evenodd" d="M12.6 3.5c4.1 0 7.1 3 7.1 6.9 0 2.5-1.3 4.6-3.4 5.8V20a.8.8 0 0 1-.8.8H9.2a.8.8 0 0 1-.8-.8v-1.5H6.8a1.4 1.4 0 0 1-1.4-1.4v-2.4l-1.1-.6a.7.7 0 0 1-.3-.9l1.2-2.6C5.3 6.6 8.4 3.5 12.6 3.5Zm-.3 4.6c-.7-1-2.6-.8-2.6.8 0 1.5 2.6 3.1 2.6 3.1s2.6-1.6 2.6-3.1c0-1.6-1.9-1.8-2.6-.8Z" />
        ) : tipo === 'gineco' ? (
          <Path d="M12 7.4c-2.4 0-4-.8-5.4-2.1-.8-.7-2.6-.3-2.6 1.2 0 1.3 1 2.3 2.4 2.7.8 3 2.4 5 4.5 5.7v4.6a1.1 1.1 0 0 0 2.2 0v-4.6c2.1-.7 3.7-2.7 4.5-5.7 1.4-.4 2.4-1.4 2.4-2.7 0-1.5-1.8-1.9-2.6-1.2-1.4 1.3-3 2.1-5.4 2.1Z" />
        ) : tipo === 'ortopedia' ? (
          <G rotation={-45} origin="12, 12"><Circle cx={5.6} cy={10} r={2.4} /><Circle cx={5.6} cy={14} r={2.4} /><Circle cx={18.4} cy={10} r={2.4} /><Circle cx={18.4} cy={14} r={2.4} /><Rect x={6} y={10.4} width={12} height={3.2} rx={1} /></G>
        ) : tipo === 'cirurgia' ? (
          <Path fill="none" stroke={cor} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" d="m4 19 2 1 12-12-3-3L3 17l1 2ZM15 5l2-2c1.1-1.1 2.9-1.1 4 0s1.1 2.9 0 4l-2 2M6 14l4 4" />
        ) : (
          <Path d="M9 4h6v5h5v6h-5v5H9v-5H4V9h5Z" />
        )}
      </Svg>
    </View>
  );
}

/** Linha de preço e disponibilidade, a mesma do site. */
function Disponibilidade({ d, compacto }: { d: Specialist; compacto?: boolean }) {
  const p = proximoHorario(d);
  return p ? (
    <View style={s.dispo}><View style={s.ponto} /><Text style={s.dispoTexto} numberOfLines={1}>{(compacto ? '' : 'Próximo: ') + rotuloDia(p) + ', ' + rotuloHora(p)}</Text></View>
  ) : <Text style={s.dispoPedir} numberOfLines={1}>Solicitar disponibilidade</Text>;
}

function ordenar(lista: Specialist[]): Specialist[] {
  return lista.map((d, i) => ({ d, i, p: proximoHorario(d) })).sort((a, b) => {
    const ra = a.p ? 0 : a.d.agendavel ? 1 : 2, rb = b.p ? 0 : b.d.agendavel ? 1 : 2;
    if (ra !== rb) return ra - rb;
    if (a.p && b.p && a.p !== b.p) return a.p < b.p ? -1 : 1;
    return a.i - b.i;
  }).map(x => x.d);
}

const specialtyIcons: Record<string,Icone> = {endocrinologia:'endocrino',psiquiatria:'psiquiatria',ginecologia:'gineco',ortopedia:'ortopedia','cirurgia-geral':'cirurgia'};
const periods: { id: Period; label: string }[] = [{id:'manha',label:'Manhã'}, {id:'tarde',label:'Tarde'}, {id:'noite',label:'Noite'}, {id:'qualquer',label:'Qualquer'}];
const labels: Record<Modality,string> = {chat:'Chat',video:'Videochamada + chat'};

function ProfilePhoto({doctor}: {doctor: Specialist}) {
  const [failed, setFailed] = useState(false);
  const initials = doctor.initials;
  return doctor.foto_url && !failed ? (
    <Image accessibilityLabel="Foto do profissional" source={{uri:doctor.foto_url}} onError={()=>setFailed(true)} style={s.avatar}/>
  ) : <View style={s.avatar} accessible={false}><Text style={s.initials}>{initials || 'CJ'}</Text></View>;
}
const PRIVACY = 'https://consultaja24h.com.br/privacy';

/** Solicitação manual de horário; sem checkout, dados clínicos ou eventos de analytics. */
export default function EspecialidadesEmBreve() {
  const [selected, setSelected] = useState<Specialty | null>(null);
  const [todos, setTodos] = useState(false);
  const [filtro, setFiltro] = useState<Specialty | 'todos'>('todos');
  const [page, setPage] = useState<'list'|'profile'|'form'|'done'>('list');
  const [catalog, setCatalog] = useState<Specialist[]>([]);
  const [listOpen, setListOpen] = useState(false);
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
  const { height: alturaTela } = useWindowDimensions();
  const [montado, setMontado] = useState(false);
  const sobe = useRef(new Animated.Value(0)).current; // 0 = fechado, 1 = aberto
  const arrasto = useRef(new Animated.Value(0)).current;
  const calma = useRef(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(v => { calma.current = v; }).catch(() => {}); }, []);
  useEffect(() => {
    if (!listOpen) return;
    setMontado(true);arrasto.setValue(0);sobe.setValue(0);
    const anim = calma.current
      ? Animated.timing(sobe, { toValue: 1, duration: 180, useNativeDriver: true })
      : Animated.spring(sobe, { toValue: 1, damping: 24, stiffness: 240, mass: 0.9, useNativeDriver: true });
    requestAnimationFrame(() => anim.start());
  }, [listOpen, sobe, arrasto]);
  const mudar = () => { if (Platform.OS === 'ios' && !calma.current) LayoutAnimation.configureNext(LayoutAnimation.create(240, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity)); };
  const fecharRef = useRef<() => void>(() => {});
  const arrastar = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_e, g) => { arrasto.setValue(Math.max(0, g.dy)); },
    onPanResponderRelease: (_e, g) => {
      if (g.dy > 110 || g.vy > 1.1) fecharRef.current();
      else Animated.spring(arrasto, { toValue: 0, damping: 20, stiffness: 260, useNativeDriver: true }).start();
    },
    onPanResponderTerminate: () => { Animated.spring(arrasto, { toValue: 0, useNativeDriver: true }).start(); },
  })).current;

  useEffect(() => { let mounted = true;
    fetchSpecialistCatalog().then(data => {
      if (mounted) {setCatalog(data);setCatalogState('ready');}
    }).catch(()=>{if(mounted)setCatalogState('error');});
    return () => {mounted = false;};
  }, []);

  async function refreshCatalog() {
    // Keep last authoritative/fallback result while updating. No fallback during initial load.
    try {setCatalog(await fetchSpecialistCatalog());setCatalogState('ready');}
    catch {setCatalog([]);setCatalogState('error');}
  }
  function abrirTodos() {
    setTodos(true);setListOpen(true);setFiltro('todos');setSelected(null);setDoctor(null);setPage('list');setError('');
    if(catalogState !== 'loading') void refreshCatalog();
  }
  function open(specialty: Specialty) {
    setTodos(false);setListOpen(true);
    setSelected(specialty);setDoctor(null);setPage('list');setError('');
    if(catalogState !== 'loading') void refreshCatalog();
  }
  function choose(specialty: Specialty, professional: Specialist|null) {
    const prior = pending.current[`${specialty}:${professional?.key ?? 'general'}`];
    if(todos) setSelected(specialty);
    mudar();setDoctor(professional);setPage(prior ? 'form':'profile');
    setModality(prior?.modalidade ?? professional?.modalidades[0]?.id ?? optionsFor(specialty)[0]?.id ?? 'chat');
    setName(prior?.nome ?? '');setContact(prior?.contato ?? '');
    setPeriod(prior?.preferencia ?? 'qualquer');setConsent(!!prior);setLocked(!!prior);
    setError(prior ? 'Não foi possível confirmar o envio. Tente novamente sem duplicar a solicitação.' : '');
  }
  function close() {
    if (inFlight.current) return;
    const limpar = () => {
      setMontado(false);setSelected(null);setListOpen(false);setTodos(false);setDoctor(null);setPage('list');setName('');setContact('');setConsent(false);setError('');
      setLocked(false);
    };
    Animated.parallel([
      Animated.timing(sobe, { toValue: 0, duration: calma.current ? 120 : 230, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
    ]).start(limpar);
  }
  fecharRef.current = close;
  async function send() {
    if (!selected || inFlight.current) return;
    const cleanName = name.trim().replace(/\s+/g,' ');
    const cleanContact = contact.trim();
    if (!consent || !/^[\p{L}\p{M} .'-]{2,120}$/u.test(cleanName) || !/\p{L}/u.test(cleanName) || !validContact(cleanContact)) {
      setError('Confira seu nome e e-mail ou telefone com DDD e autorize o contato.'); return;
    }
    const key = `${selected}:${doctor?.key ?? 'general'}`;
    const modes = doctor ? doctor.modalidades : optionsFor(selected);
    if (!pending.current[key] && catalogState === 'ready' && (doctor ? !todosProf.some(d=>d.key===doctor.key) : !todosProf.some(d=>d.especialidade===selected))) {
      setDoctor(null);setPage('list');setError('O catálogo foi atualizado. Escolha novamente a especialidade ou o profissional.');return;
    }
    if (!pending.current[key] && !modes.some(m=>m.id===modality)) {
      setError('Esta modalidade não está disponível. Escolha outra opção.');return;
    }
    const body = pending.current[key] ?? {especialidade:selected,modalidade:modality,nome:cleanName,contato:cleanContact,preferencia:period,consentimento:true,request_id:randomUUID(),...(doctor?.agendavel && doctor.id !== undefined ? {especialista_id:doctor.id}: {})};
    pending.current[key] = body;
    inFlight.current = true;setBusy(true);setError('');
    const result = await submitRequest(body);
    inFlight.current = false;setBusy(false);
    if (result === 'ok') {
      delete pending.current[key];setName('');setContact('');setConsent(false);setLocked(false);mudar();setPage('done');
    } else if (result === 'unavailable') {
      delete pending.current[key];setLocked(false);setDoctor(null);setPage('list');setError('Este especialista não está disponível para novas solicitações. Escolha outro profissional ou solicite por especialidade.');
      void refreshCatalog();
    } else if (result === 'invalid') {
      delete pending.current[key];setLocked(false);setError('Revise os dados e tente novamente.');
    } else {
      setLocked(true);setError('Não foi possível confirmar o envio. Tente novamente sem duplicar a solicitação.');
    }
  }

  const todosProf = resolveCatalog(catalog,catalogState,FIXOS);
  const specialties = specialtyOptions(todosProf);
  const areaNames = new Map(specialties.map(a=>[a.id,a.name]));
  function optionsFor(area: Specialty|null): InterestModality[] {
    if (catalogState==='error') return FIXOS.some(d=>d.especialidade===area) ? [{id:'chat',valor_centavos:11990}] : [];
    return specialtyInterestOptions(todosProf,area);
  }
  const activeFiltro = areaNames.has(filtro) ? filtro : 'todos';
  const professionals = ordenar(todos ? todosProf.filter(d=>activeFiltro==='todos'||d.especialidade===activeFiltro) : todosProf.filter(d=>d.especialidade===selected));
  function resumoArea(area: Specialty) {
    const gente = todosProf.filter(d=>d.especialidade===area);
    const precos = gente.map(menorPreco).filter((v): v is number => v!==undefined);
    const proximos = gente.map(d=>proximoHorario(d)).filter((v): v is string => !!v).sort();
    return { preco: precos.length ? Math.min(...precos) : undefined, hoje: proximos[0] && rotuloDia(proximos[0])==='hoje' ? proximos[0] : undefined };
  }
  const modes = doctor ? doctor.modalidades : optionsFor(selected);
  return (
    <View style={s.cartao} testID="especialidades-em-breve">
      <View style={s.cabecalhoEspecialistas}>
        <Text style={s.titulo} accessibilityRole="header">Especialistas</Text>
        <View style={s.contagemEspecialistas}><Text style={s.contagemTexto}>{specialties.length} áreas</Text></View>
      </View>
      <Text style={s.descricao}>Médicos com RQE, por chat ou vídeo.</Text>
      <View style={s.lista}>
        {catalogState==='loading' && <ActivityIndicator color="#238258"/>}
        {catalogState==='ready' && !specialties.length && <Text style={s.body}>Não há especialistas publicados no momento.</Text>}
        {specialties.map(({id:key,name:area},i)=>(
          <Pressable key={key} accessibilityRole="button" accessibilityLabel={area} onPress={()=>open(key)} style={({pressed})=>[s.item,i>0&&s.itemDivisor,pressed&&s.pressed]}>
            <EspecialidadeIcone tipo={specialtyIcons[key] ?? 'generico'}/>
            {(()=>{const r=resumoArea(key);return(
              <View style={s.flex}>
                <Text style={s.nome}>{area}</Text>
                {(r.preco!==undefined||r.hoje) && <View style={s.linhaSub}>
                  {r.preco!==undefined && <Text style={s.subPreco}>a partir de {formatCentavos(r.preco)}</Text>}
                  {!!r.hoje && <View style={s.pilulaHoje}><View style={s.ponto}/><Text style={s.pilulaHojeTexto}>Hoje, {rotuloHora(r.hoje)}</Text></View>}
                </View>}
              </View>);})()}
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" accessible={false}><Path d="m9 5 7 7-7 7" stroke={COR.apagado as string} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"/></Svg>
          </Pressable>
        ))}
      </View>
      {catalogState!=='loading' && <Pressable accessibilityRole="button" accessibilityLabel="Ver todos os especialistas" onPress={abrirTodos} style={({pressed})=>[s.verTodos,pressed&&s.pressed]}>
        <View style={s.pilha}>{[...todosProf.filter(d=>!!d.foto_url),...todosProf.filter(d=>!d.foto_url)].slice(0,5).map((d,i)=><View key={d.key} style={[s.mini,i>0&&{marginLeft:-9}]}>{d.foto_url?<Image source={{uri:d.foto_url}} style={s.miniFoto}/>:<Text style={s.miniTexto}>{d.initials}</Text>}</View>)}</View>
        <Text style={[s.nome,s.flex]}>Ver todos os especialistas</Text>
        <View style={s.contador}><Text style={s.contadorTexto}>{todosProf.length}</Text></View>
      </Pressable>}
      <Modal visible={montado} transparent animationType="none" statusBarTranslucent onRequestClose={close}>
        <Animated.View style={[StyleSheet.absoluteFill, s.veu, { opacity: sobe }]}>
          <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Fechar" disabled={busy} onPress={close}/>
        </Animated.View>
        <KeyboardAvoidingView style={s.base} behavior={Platform.OS==='ios'?'padding':undefined} pointerEvents="box-none">
          <Animated.View style={[s.folha,{maxHeight:alturaTela*0.92,transform:[{translateY:Animated.add(sobe.interpolate({inputRange:[0,1],outputRange:[alturaTela,0]}),arrasto)}]}]}>
            <View {...arrastar.panHandlers} style={s.puxador} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><View style={s.alca}/></View>
            <ScrollView contentContainerStyle={s.sheet} keyboardShouldPersistTaps="handled" bounces={false}>
              <View style={s.top}>
                <Text accessibilityRole="header" style={s.titulo}>{todos && page==='list' ? 'Especialistas' : (selected && areaNames.get(selected)) || 'Especialistas'}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Fechar" disabled={busy} onPress={close} style={s.close}>
                  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none"><Path d="m6 6 12 12M18 6 6 18" stroke="#238258" strokeWidth={2} strokeLinecap="round"/></Svg>
                </Pressable>
              </View>
              {page==='list'?(
                <>
                  <Text style={s.hero}>Escolha seu profissional</Text>
                  {todos && <View style={s.chips}>{(['todos', ...specialties.map(a=>a.id)]).map(f=>(
                    <Pressable key={f} accessibilityRole="button" accessibilityState={{selected:activeFiltro===f}} onPress={()=>setFiltro(f)} style={[s.chip,activeFiltro===f&&s.chipOn]}><Text style={[s.chipText,activeFiltro===f&&s.chipTextOn]}>{f==='todos'?'Todos':areaNames.get(f)}</Text></Pressable>
                  ))}</View>}
                  {!!error && <Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}
                  {catalogState==='loading' && <ActivityIndicator color="#238258"/>}
                  {catalogState==='error' && !professionals.length && <View style={s.profile}><View style={s.flex}><Text style={s.body}>Não foi possível atualizar os profissionais agora.</Text><Pressable accessibilityRole="button" onPress={()=>void refreshCatalog()} style={s.retry}><Text style={s.link}>Tentar novamente</Text></Pressable></View></View>}
                  {catalogState!=='loading' && professionals.map(professional=>(
                    <Pressable key={professional.key} accessibilityRole="button" accessibilityLabel={professional.nome_exibicao} onPress={()=>choose(professional.especialidade,professional)} style={({pressed})=>[s.profile,pressed&&s.pressed]}>
                      <ProfilePhoto doctor={professional}/>
                      <View style={s.flex}>
                        <Text style={s.professionalName}>{professional.nome_exibicao}</Text>
                        <Text style={s.body}>{professional.specialtyDescription || professional.specialtyLabel}</Text>
                        {!!professional.micro && <Text style={s.micro} numberOfLines={2}>{professional.micro}</Text>}
                        <View style={s.pe}>
                          <Text style={s.peco}>{menorPreco(professional)!==undefined ? formatCentavos(menorPreco(professional)!) : 'Valor no contato'}</Text>
                          <Disponibilidade d={professional}/>
                        </View>
                      </View>
                      <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" accessible={false}><Path d="m9 5 7 7-7 7" stroke="#238258" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"/></Svg>
                    </Pressable>
                  ))}
                  {catalogState==='ready' && !professionals.length && <Text style={s.body}>Não há profissionais publicados nesta seleção.</Text>}
                  {catalogState!=='loading' && !todos && selected && optionsFor(selected).length>0 && <Pressable accessibilityRole="button" onPress={()=>selected&&choose(selected,null)} style={s.linkArea}><Text style={s.linkAreaTexto}>Não sabe quem escolher? <Text style={s.linkAreaForte}>Peça por especialidade</Text></Text></Pressable>}
                </>
              ):page==='done'?(
                <View style={s.success}>
                  <Text style={s.hero}>Solicitação enviada</Text>
                  <Text style={s.body}>Aguarde a confirmação do horário pela nossa equipe. Nenhuma cobrança foi realizada.</Text>
                  <Pressable accessibilityRole="button" onPress={close} style={s.cta}><Text style={s.ctaText}>Concluir</Text></Pressable>
                </View>
              ):(
                <>
                  {page==='profile' && <Pressable accessibilityRole="button" onPress={()=>{mudar();setPage('list');}} style={s.retry}><Text style={s.link}>Escolher outro profissional</Text></Pressable>}
                  {doctor ? (
                    <View style={s.profile}>
                      <ProfilePhoto key={doctor.key} doctor={doctor}/>
                      <View style={s.flex}>
                        <Text style={s.hero}>{doctor.nome_exibicao}</Text>
                        <Text style={s.body}>{doctor.credentials}</Text>
                        {!!doctor.specialtyDescription && <Text style={s.body}>{doctor.specialtyDescription}</Text>}
                        <Text style={s.verified}>Especialista com RQE</Text>
                        {!!doctor.bio && <Text style={s.body}>{doctor.bio}</Text>}
                      </View>
                    </View>
                  ):<Text style={s.hero}>Solicitação de consulta</Text>}
                  <Text style={s.label}>Modalidade</Text>
                  {!modes.length && <Text style={s.body}>Nenhuma modalidade foi liberada para este profissional. Volte para solicitar por especialidade.</Text>}
                  {modes.map(option=>(
                    <Pressable key={option.id} disabled={busy||locked} accessibilityRole="radio" accessibilityState={{checked:modality===option.id,disabled:busy||locked}} onPress={()=>setModality(option.id)} style={[s.option,modality===option.id&&s.selected]}>
                      <Text style={s.nome}>{option.id==='video' && !modes.some(m=>m.id==='chat') ? 'Videochamada' : labels[option.id]}</Text><Text style={s.price}>{option.valor_centavos===undefined?'A confirmar':formatCentavos(option.valor_centavos)}</Text>
                    </Pressable>
                  ))}
                  <Text style={s.body}>Solicite um horário. Nossa equipe entrará em contato para confirmar a consulta. Sem cobrança agora.</Text>
                  {page==='profile'?(
                    <Pressable accessibilityRole="button" disabled={!modes.length} onPress={()=>{mudar();setPage('form');}} style={[s.cta,!modes.length&&s.disabled]}><Text style={s.ctaText}>Quero me consultar</Text></Pressable>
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
          </Animated.View>
        </KeyboardAvoidingView>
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
  icone:{width:46,height:46,borderRadius:14,alignItems:'center',justifyContent:'center',shadowColor:'#0d3222',shadowOpacity:.12,shadowRadius:6,shadowOffset:{width:0,height:3},elevation:2,backgroundColor:'transparent'},
  nome:{flex:1,color:COR.tinta,fontFamily:fw('700'),fontSize:17,letterSpacing:-.3},
  pressed:{opacity:.68},
  veu:{backgroundColor:'rgba(5,18,12,0.46)'},
  base:{flex:1,justifyContent:'flex-end'},
  folha:{backgroundColor:COR.papel,borderTopLeftRadius:28,borderTopRightRadius:28,overflow:'hidden',shadowColor:'#03140c',shadowOpacity:.22,shadowRadius:24,shadowOffset:{width:0,height:-6},elevation:18},
  puxador:{alignItems:'center',paddingTop:10,paddingBottom:4},
  alca:{width:40,height:5,borderRadius:3,backgroundColor:themeColor('rgba(16,35,27,0.18)','rgba(230,239,233,0.22)')},
  linhaSub:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:8,marginTop:3},
  subPreco:{color:COR.apagado,fontFamily:fw('600'),fontSize:13.5},
  pilulaHoje:{flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:8,paddingVertical:3,borderRadius:99,backgroundColor:themeColor('#E3F3E6','#1c3a2a')},
  pilulaHojeTexto:{color:themeColor('#1d7a4f','#a7e0b4'),fontFamily:fw('700'),fontSize:12},
  ponto:{width:7,height:7,borderRadius:4,backgroundColor:'#22b573'},
  pe:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10,marginTop:10,paddingTop:10,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:COR.linha},
  peco:{color:COR.tinta,fontFamily:fw('700'),fontSize:15.5},
  dispo:{flexDirection:'row',alignItems:'center',gap:6,flexShrink:1},
  dispoTexto:{color:themeColor('#1d7a4f','#a7e0b4'),fontFamily:fw('600'),fontSize:13,flexShrink:1},
  dispoPedir:{color:COR.apagado,fontFamily:fw('500'),fontSize:13,flexShrink:1},
  linkArea:{alignSelf:'center',paddingVertical:12,paddingHorizontal:8,marginTop:2},
  linkAreaTexto:{color:COR.apagado,fontFamily:fw('500'),fontSize:14,textAlign:'center'},
  linkAreaForte:{color:COR.destaque,fontFamily:fw('700'),textDecorationLine:'underline'},
  flex:{flex:1},
  sheet:{paddingHorizontal:20,paddingTop:4,paddingBottom:Platform.OS==='ios'?40:24,gap:12},
  top:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:10},
  close:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:22,backgroundColor:COR.suave},
  profile:{flexDirection:'row',alignItems:'flex-start',gap:14,padding:17,borderRadius:18,borderColor:COR.linha,borderWidth:1,backgroundColor:COR.campo},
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
