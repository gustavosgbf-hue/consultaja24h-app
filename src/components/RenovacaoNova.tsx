/**
 * Renovação de receita nativa (substitui o site aberto dentro do app).
 * Usa as mesmas rotas do site: criar-pre, upload da receita anterior, Pix PagBank e cartão Stripe.
 * Quem está logado não digita nome, CPF nem telefone de novo; o histórico de renovações sugere o remédio.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, AppState, Easing, LayoutAnimation, PanResponder, Image, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import QRCode from 'react-native-qrcode-svg';
import Svg, { Path } from 'react-native-svg';
import {
  buscarConfigStripe, criarCartaoRenovacao, criarRenovacao, enviarReceitaAnterior, gerarPixRenovacao,
  statusRenovacao, verificarCartaoRenovacao, salvarEnderecoRenovacao, buscarRenovacoesInteligentes, type RenovacaoPaciente,
} from '../api/client';
import type { Paciente } from '../types';
import StripeCardForm from './StripeCardForm';
import { BotaoPrincipal, CabecalhoJornada, Campo, COR, j, LinkSecundario, Pulso, Segmento, TelaJornada, themeColor } from './Jornada';
import { fw } from '../theme/fontes';

const PASSOS = ['Receita', 'Remédio', 'Tratamento', 'Dados', 'Pagamento'] as const;
type Etapa = 'tipo' | 'remedio' | 'tratamento' | 'dados' | 'pagamento' | 'pronto';

const TIPOS = [
  { id: 'branca', titulo: 'Branca comum', sub: 'A maioria dos remédios de uso contínuo', cor: '#FFFFFF' },
  { id: 'c1', titulo: 'Branca C1', sub: 'Controle especial, em duas vias', cor: '#C9D3CE' },
  { id: 'azul', titulo: 'Azul', sub: 'Notificação B1 ou B2', cor: '#5B8DEF' },
  { id: 'amarela', titulo: 'Amarela', sub: 'Notificação A', cor: '#F2C94C' },
  { id: 'nao_sei', titulo: 'Não sei qual é', sub: 'O médico identifica pela receita anterior', cor: 'transparent' },
] as const;
const TEMPO = ['Menos de 1 mês', '1 a 3 meses', '3 a 6 meses', '6 meses a 1 ano', '1 a 3 anos', 'Mais de 3 anos'];
const ACOMP = ['Sim, mensal', 'Sim, a cada 3 meses', 'Sim, a cada 6 meses', 'Sim, anualmente', 'Não, há mais de 1 ano sem consulta'];
const LAUDO = ['Sim, posso enviar se necessário', 'Não tenho, mas tenho receitas anteriores', 'Não tenho documentação'];

type Arquivo = { uri: string; nome: string; tipo: string; imagem: boolean };

const digitos = (v?: string | null) => String(v || '').replace(/\D/g, '');
function mascaraCpf(v: string) { const d = digitos(v).slice(0, 11); return d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2'); }
function mascaraData(v: string) { const d = digitos(v).slice(0, 8); return d.replace(/(\d{2})(\d)/, '$1/$2').replace(/(\d{2})(\d)/, '$1/$2'); }
function mascaraTel(v: string) { const d = digitos(v).slice(-11); return d.length === 11 ? d.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3') : d.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3'); }
/** O cadastro guarda a data como AAAA-MM-DD; o formulário do site envia DD/MM/AAAA. */
function dataParaBr(v?: string | null) { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : mascaraData(String(v || '')); }

function Escolha({ texto, ativo, onPress }: { texto: string; ativo: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: ativo }} style={({ pressed }) => [r.escolha, ativo && r.escolhaOn, pressed && { opacity: 0.85 }]}>
      <Text style={[r.escolhaT, ativo && r.escolhaTOn]}>{texto}</Text>
    </Pressable>
  );
}

function TipoReceitaCard({ item, active, onPress }: { item: typeof TIPOS[number]; active: boolean; onPress: () => void }) {
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.spring(scale, { toValue: active ? 1.012 : 1, damping: 16, stiffness: 260, mass: .7, useNativeDriver: true }).start();
  }, [active, scale]);
  return (
    <Animated.View style={{ transform:[{scale}] }}>
      <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{checked:active}}
        style={({pressed})=>[r.tipoCard,active&&r.tipoCardOn,pressed&&{opacity:.88}]}>
        <View style={[r.tipoCor,{backgroundColor:item.cor},item.id==='nao_sei'&&r.tipoCorVazia]} />
        <View style={{flex:1}}>
          <Text style={r.tipoT}>{item.titulo}</Text>
          <Text style={r.tipoSub}>{item.sub}</Text>
        </View>
        <View style={[r.radio,active&&r.radioOn]}>{active?<View style={r.radioMiolo}/>:null}</View>
        {active?<View pointerEvents="none" style={r.tipoShine}/>:null}
      </Pressable>
    </Animated.View>
  );
}

/** Lista de tipos com um anel de seleção que desliza de um cartão para o outro. */
function ListaTipos({ tipo, onEscolher }: { tipo: string; onEscolher: (id: string) => void }) {
  const posicoes = useRef<Record<string, { y: number; h: number }>>({});
  const y = useRef(new Animated.Value(0)).current;
  const h = useRef(new Animated.Value(74)).current;
  const visivel = useRef(new Animated.Value(0)).current;
  const mover = (id: string, animar: boolean) => {
    const p = posicoes.current[id];
    if (!p) return;
    if (!animar) { y.setValue(p.y); h.setValue(p.h); }
    else {
      Animated.spring(y, { toValue: p.y, damping: 19, stiffness: 230, mass: 0.75, useNativeDriver: false }).start();
      Animated.spring(h, { toValue: p.h, damping: 19, stiffness: 230, mass: 0.75, useNativeDriver: false }).start();
    }
    Animated.timing(visivel, { toValue: 1, duration: 180, useNativeDriver: false }).start();
  };
  return (
    <View style={{ gap: 9 }}>
      {tipo ? <Animated.View pointerEvents="none" style={[r.anel, { top: y, height: h, opacity: visivel }]} /> : null}
      {TIPOS.map((t) => (
        <View key={t.id} onLayout={(e) => { const { y: py, height } = e.nativeEvent.layout; posicoes.current[t.id] = { y: py, h: height }; if (t.id === tipo) mover(t.id, false); }}>
          <TipoReceitaCard item={t} active={tipo === t.id} onPress={() => { const primeiro = !tipo; onEscolher(t.id); mover(t.id, !primeiro); }} />
        </View>
      ))}
    </View>
  );
}

export default function RenovacaoNova({ paciente, renovacoes, onFechar, onConcluida }: {
  paciente: Paciente;
  renovacoes: RenovacaoPaciente[];
  onFechar: () => void;
  onConcluida: (atendimentoId: number) => void;
}) {
  const [etapa, setEtapa] = useState<Etapa>('tipo');
  const [tipo, setTipo] = useState<string>('');
  const [remedio, setRemedio] = useState('');
  const [arquivo, setArquivo] = useState<Arquivo | null>(null);
  const [tempo, setTempo] = useState('');
  const [medico, setMedico] = useState('');
  const [acomp, setAcomp] = useState('');
  const [efeitos, setEfeitos] = useState('');
  const [laudo, setLaudo] = useState('');
  const [nome, setNome] = useState(paciente.nome || '');
  const [cpf, setCpf] = useState(mascaraCpf(paciente.cpf || ''));
  const [nasc, setNasc] = useState(dataParaBr(paciente.data_nascimento));
  const [tel, setTel] = useState(mascaraTel(paciente.tel || ''));
  const [email, setEmail] = useState(paciente.email || '');
  const [editarDados, setEditarDados] = useState(false);
  const [atendimentoId, setAtendimentoId] = useState<number | null>(null);
  const [enderecoToken, setEnderecoToken] = useState<string|null>(null);
  const [endereco, setEndereco] = useState<Record<string,string>>({});
  const [enderecoSalvo, setEnderecoSalvo] = useState(false);
  const [enderecoErro, setEnderecoErro] = useState('');
  const [historicoSeguro,setHistoricoSeguro]=useState<{id:number;medicamentos:string;completed_at:string;data_nascimento:string;tipo_receita?:string|null}[]>([]);
  const [smartHabilitado,setSmartHabilitado]=useState(false);
  const [anterior,setAnterior]=useState<{id:number;medicamentos:string;tipo_receita?:string|null}|null>(null);
  const [reutilizar,setReutilizar]=useState(false);
  useEffect(()=>{let ativo=true;setHistoricoSeguro([]);setAnterior(null);setReutilizar(false);buscarRenovacoesInteligentes().then(x=>{if(ativo){setHistoricoSeguro(x.pedidos);setSmartHabilitado(true)}}).catch(()=>{});return()=>{ativo=false}},[paciente.cpf,paciente.tel]);
  const mesmoPaciente=digitos(cpf)===digitos(paciente.cpf||'')&&digitos(tel).slice(-11)===digitos(paciente.tel||'').slice(-11);
  const podeReusar=!!(mesmoPaciente&&anterior&&(tipo==='nao_sei'||tipo===anterior.tipo_receita)&&reutilizar&&!arquivo&&remedio.trim()===anterior.medicamentos.trim()&&!efeitos.trim());


  const [anexoEnviado, setAnexoEnviado] = useState(false);
  const [valor, setValor] = useState(5990);
  const [meio, setMeio] = useState<'pix' | 'cartao'>('pix');
  const [pix, setPix] = useState('');
  const [verQr, setVerQr] = useState(false);
  const [stripe, setStripe] = useState<{ key: string; secret: string; sessionId: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const confirmado = useRef(false);
  const stageMotion = useRef(new Animated.Value(1)).current;
  const swipeX = useRef(new Animated.Value(0)).current;
  const previousStage = useRef(etapa);
  const voltarRef = useRef<() => void>(() => {});

  // Troca de etapa com slide curto, fade e spring, sem bloquear a rolagem vertical.
  useEffect(() => {
    if (previousStage.current !== etapa) {
      const ordem: Etapa[] = ['tipo','remedio','tratamento','dados','pagamento','pronto'];
      const forward = ordem.indexOf(etapa) >= ordem.indexOf(previousStage.current);
      previousStage.current = etapa;
      stageMotion.setValue(0);
      Animated.spring(stageMotion, {toValue:1, damping:20, stiffness:190, mass:.72, useNativeDriver:true}).start();
      swipeX.setValue(forward ? 14 : -14);
      Animated.timing(swipeX, {toValue:0,duration:260,easing:Easing.out(Easing.cubic),useNativeDriver:true}).start();
    }
  }, [etapa,stageMotion,swipeX]);

  const swipeBack = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) => gesture.dx > 48 && gesture.dx > Math.abs(gesture.dy) * 1.35,
    onPanResponderMove: (_event, gesture) => { if (gesture.dx > 0) swipeX.setValue(Math.min(gesture.dx * .42, 72)); },
    onPanResponderRelease: (_event, gesture) => {
      if (gesture.dx > 92 || gesture.vx > .75) voltarRef.current();
      Animated.spring(swipeX,{toValue:0,damping:18,stiffness:220,useNativeDriver:true}).start();
    },
    onPanResponderTerminate: () => Animated.spring(swipeX,{toValue:0,damping:18,stiffness:220,useNativeDriver:true}).start(),
  }), [swipeX]);

  // Remédios das renovações anteriores do mesmo CPF e celular, para repetir com um toque.
  const anteriores = Array.from(new Set(renovacoes.map((x) => String(x.medicamento || '').trim()).filter((m) => m.length >= 3))).slice(0, 3);
  const dadosOk = nome.trim().split(/\s+/).length >= 2 && digitos(cpf).length === 11 && /^\d{2}\/\d{2}\/\d{4}$/.test(nasc) && digitos(tel).length >= 10;

  // Pagamento: confere a cada 4 s e quando o paciente volta do app do banco.
  useEffect(() => {
    if (etapa !== 'pagamento' || !atendimentoId) return;
    const conferir = async () => {
      if (confirmado.current) return;
      try {
        const s = await statusRenovacao(atendimentoId);
        if (s.pagamento_status === 'confirmado') { confirmado.current = true; setEtapa('pronto'); }
      } catch { /* tenta de novo */ }
    };
    const t = setInterval(conferir, 4000);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') void conferir(); });
    return () => { clearInterval(t); sub.remove(); };
  }, [etapa, atendimentoId]);

  async function escolherFoto(camera: boolean) {
    setErro('');
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert('Permissão necessária', camera ? 'Permita o uso da câmera para fotografar a receita.' : 'Permita o acesso às fotos para escolher a receita.'); return; }
    const res = camera
      ? await ImagePicker.launchCameraAsync({ quality: 0.7, mediaTypes: ['images'] })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.7, mediaTypes: ['images'] });
    const a = res.assets?.[0];
    if (res.canceled || !a) return;
    setArquivo({ uri: a.uri, nome: a.fileName || `receita-${Date.now()}.jpg`, tipo: a.mimeType || 'image/jpeg', imagem: true });
    setAnexoEnviado(false);
  }
  async function escolherPdf() {
    setErro('');
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
    const a = res.assets?.[0];
    if (res.canceled || !a) return;
    if ((a.size || 0) > 10 * 1024 * 1024) { Alert.alert('Arquivo grande', 'Envie um arquivo de até 10 MB.'); return; }
    setArquivo({ uri: a.uri, nome: a.name, tipo: a.mimeType || 'application/pdf', imagem: String(a.mimeType || '').startsWith('image/') });
    setAnexoEnviado(false);
  }

  /** Cria o pedido (uma vez) e envia a receita anterior antes de qualquer cobrança. */
  async function prepararPedido(): Promise<number | null> {
    let id = atendimentoId;
    if (!id) {
      const questionario: Record<string, string> = Object.fromEntries(Object.entries({
        tipo_receita: tipo, tempo_uso: tempo, medico_original: medico.trim(), acompanhamento: acomp,
        efeitos_colaterais: efeitos.trim(), laudo_diagnostico: laudo, origem_pedido: 'app',
      }).filter(([, v]) => !!v));
      const r = await criarRenovacao({ nome: nome.trim(), tel: digitos(tel), cpf: digitos(cpf), data_nascimento: nasc, email: email.trim() || undefined, medicamentos: remedio.trim(), questionario, ...(podeReusar&&anterior?{sourceId:anterior.id,reuseDocument:true,changed:false,healthChanged:false,agreeEvaluation:true}:{}) },smartHabilitado&&mesmoPaciente);
      if(podeReusar&&!r.documentReused)throw new Error('Não foi possível utilizar o PDF anterior. Anexe uma receita atualizada.');
      if (!r.ok || !r.atendimentoId) throw new Error('Não foi possível criar o pedido.');
      id = r.atendimentoId;
      setAtendimentoId(id);
      setEnderecoToken(r.enderecoToken || null);
      if (r.valorCentavos) setValor(r.valorCentavos);
    }
    if (arquivo && !anexoEnviado) {
      const up = await enviarReceitaAnterior(id, arquivo);
      if (!up.ok) throw new Error('Não foi possível enviar a receita anterior.');
      setAnexoEnviado(true);
    }
    return id;
  }

  async function irParaPagamento() {
    if (!arquivo&&!podeReusar) {setErro('Anexe a receita anterior ou confirme a reutilização.');setEtapa('remedio');return;}
    if (!dadosOk) { setEditarDados(true); setErro('Confira nome completo, CPF, data de nascimento e WhatsApp.'); return; }
    setOcupado(true); setErro('');
    try { await prepararPedido(); setEtapa('pagamento'); }
    catch (e) { setErro(e instanceof Error ? e.message : 'Tente novamente.'); }
    finally { setOcupado(false); }
  }

  async function pagarPix() {
    if (!atendimentoId) return;
    setOcupado(true); setErro('');
    try {
      const r = await gerarPixRenovacao(atendimentoId, nome.trim(), digitos(cpf), email.trim() || undefined);
      if (!r.ok || !r.qr_code_text) throw new Error('Não foi possível gerar o Pix.');
      setPix(r.qr_code_text);
    } catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível gerar o Pix.'); }
    finally { setOcupado(false); }
  }
  async function abrirCartao() {
    if (!atendimentoId) return;
    setOcupado(true); setErro('');
    try {
      const [cfg, s] = await Promise.all([buscarConfigStripe(), criarCartaoRenovacao(atendimentoId)]);
      if (s.already_paid) { confirmado.current = true; setEtapa('pronto'); return; }
      if (!cfg.enabled || !cfg.publishableKey || !s.clientSecret) throw new Error('Cartão indisponível agora. Use o Pix.');
      setStripe({ key: cfg.publishableKey, secret: s.clientSecret, sessionId: s.sessionId });
    } catch (e) { setErro(e instanceof Error ? e.message : 'Cartão indisponível agora. Use o Pix.'); }
    finally { setOcupado(false); }
  }
  async function conferirCartao() {
    if (!stripe) return;
    try { const r = await verificarCartaoRenovacao(stripe.sessionId); if (r.paid) { confirmado.current = true; setEtapa('pronto'); } }
    catch { /* o acompanhamento confere de novo */ }
  }

  const voltar = () => {
    setErro('');
    const ordem: Etapa[] = ['tipo', 'remedio', 'tratamento', 'dados', 'pagamento'];
    const i = ordem.indexOf(etapa);
    if (i <= 0 || etapa === 'pronto') onFechar(); else setEtapa(ordem[i - 1]);
  };
  voltarRef.current = voltar;
  const passo = { tipo: 1, remedio: 2, tratamento: 3, dados: 4, pagamento: 5, pronto: undefined }[etapa];
  const titulo = { tipo: 'Renovar receita', remedio: 'Seu remédio', tratamento: 'Sobre o tratamento', dados: 'Confira seus dados', pagamento: 'Pagamento', pronto: 'Pedido enviado' }[etapa];
  const sub = {
    tipo: 'Qual tipo de receita você usa?',
    remedio: 'Nome, dose e como você toma, mais a foto da receita anterior.',
    tratamento: 'Opcional. Ajuda o médico a avaliar mais rápido.',
    dados: 'Já preenchemos com o seu cadastro.',
    pagamento: `R$ ${(valor / 100).toFixed(2).replace('.', ',')}, pagamento único.`,
    pronto: 'O médico vai avaliar sua receita.',
  }[etapa];

  return (
    <TelaJornada cabecalho={<CabecalhoJornada key={etapa} passo={passo} passos={PASSOS} titulo={titulo} sub={sub} onVoltar={etapa === 'pronto' ? undefined : voltar} />}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <Animated.View style={{flex:1,opacity:stageMotion,transform:[{translateX:Animated.add(swipeX,stageMotion.interpolate({inputRange:[0,1],outputRange:[12,0]}))},{translateY:stageMotion.interpolate({inputRange:[0,1],outputRange:[7,0]})}]}} {...swipeBack.panHandlers}>
        <ScrollView contentContainerStyle={j.pad} keyboardShouldPersistTaps="handled" scrollEventThrottle={16}>
          {etapa === 'tipo' && (
            <>
              {anteriores.length ? (
                <View style={{ marginBottom: 10 }}>
                  <Text style={j.rotulo}>Renovar de novo</Text>
                  {anteriores.map((m) => (
                    <Pressable key={m} onPress={() => { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setRemedio(m); if (!tipo) setTipo('nao_sei'); setEtapa('remedio'); }} style={({ pressed }) => [r.repetir, pressed && r.repetirPressed]} accessibilityRole="button">
                      <View style={r.repetirIcon}><Text style={r.repetirIconText}>Rx</Text></View>
                      <Text style={r.repetirT} numberOfLines={2}>{m}</Text>
                      <Text style={r.repetirSeta}>↗</Text>
                    </Pressable>
                  ))}
                  <Text style={[j.rotulo, { marginTop: 18 }]}>Ou escolha o tipo de receita</Text>
                </View>
              ) : null}
              {historicoSeguro.map(x=><Pressable key={x.id} style={r.repetir} onPress={()=>{setAnterior(x);setReutilizar(false);setRemedio(x.medicamentos);setTipo(TIPOS.some(t=>t.id===x.tipo_receita)?x.tipo_receita!:'nao_sei');if(x.data_nascimento)setNasc(dataParaBr(x.data_nascimento));setEtapa('remedio')}}><Text style={r.repetirT}>Renovação de {new Date(x.completed_at).toLocaleDateString('pt-BR')} · {x.medicamentos}</Text></Pressable>)}
              <ListaTipos tipo={tipo} onEscolher={v=>{setTipo(v);setAnterior(null);setReutilizar(false);if(anterior)setRemedio('')}} />
              {tipo === 'azul' || tipo === 'amarela' ? <Text style={j.dica}>Para receitas azul e amarela, o médico pode pedir informações adicionais. A forma de emissão segue as regras vigentes.</Text> : null}
              <BotaoPrincipal seta texto="Continuar" desativado={!tipo} onPress={() => setEtapa('remedio')} />
            </>
          )}

          {etapa === 'remedio' && (
            <>
              <Campo rotulo="Remédio, dose e como toma" value={remedio} onChangeText={setRemedio} placeholder="Ex: Losartana 50 mg, 1 comprimido por dia" multiline style={r.multi} />
              <Text style={[j.rotulo, { marginTop: 20 }]}>Receita anterior</Text>
              {anterior&&!arquivo?<><Escolha texto="Enviar outra receita" ativo={false} onPress={()=>{setAnterior(null);setReutilizar(false);setRemedio('')}}/><Text style={j.dica}>Se nada mudou no tratamento ou na sua saúde, você pode usar o PDF disponibilizado anteriormente. Há nova avaliação médica.</Text><Escolha texto={reutilizar?"PDF anterior selecionado":"Usar PDF anterior"} ativo={reutilizar} onPress={()=>setReutilizar(!reutilizar)}/></>:null}
              {arquivo ? (
                <View style={r.anexo}>
                  {arquivo.imagem ? <Image source={{ uri: arquivo.uri }} style={r.anexoImg} /> : <View style={r.anexoPdf}><Text style={r.anexoPdfT}>PDF</Text></View>}
                  <Text style={r.anexoNome} numberOfLines={1}>{arquivo.nome}</Text>
                  <Pressable onPress={() => { setArquivo(null); setAnexoEnviado(false); }} hitSlop={8}><Text style={r.trocar}>Trocar</Text></Pressable>
                </View>
              ) : (
                <View style={r.anexoBotoes}>
                  {[
                    { t: 'Tirar foto', d: 'M4 8h3l2-3h6l2 3h3v11H4z M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', f: () => void escolherFoto(true) },
                    { t: 'Galeria', d: 'M4 5h16v14H4z M4 15l4-4 4 4 3-3 5 5 M15 9h.01', f: () => void escolherFoto(false) },
                    { t: 'PDF', d: 'M7 3h7l4 4v14H7z M14 3v4h4 M10 13h5 M10 17h5', f: () => void escolherPdf() },
                  ].map((b) => (
                    <Pressable key={b.t} onPress={b.f} style={({ pressed }) => [r.anexoBtn, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel={b.t}>
                      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none"><Path d={b.d} stroke={themeColor('#2E6A4F', '#9AD88C') as string} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" /></Svg>
                      <Text style={r.anexoBtnT}>{b.t}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
              <Text style={j.dica}>O médico confere o remédio e a dose pela receita que você enviar.</Text>
              <BotaoPrincipal seta texto="Continuar" desativado={remedio.trim().length < 3 || (!arquivo&&!podeReusar)} onPress={() => setEtapa('tratamento')} />
            </>
          )}

          {etapa === 'tratamento' && (
            <>
              <Text style={[j.rotulo, { marginTop: 4 }]}>Há quanto tempo usa?</Text>
              <View style={r.escolhas}>{TEMPO.map((o) => <Escolha key={o} texto={o} ativo={tempo === o} onPress={() => setTempo(tempo === o ? '' : o)} />)}</View>
              <Text style={[j.rotulo, { marginTop: 20 }]}>Faz acompanhamento médico?</Text>
              <View style={r.escolhas}>{ACOMP.map((o) => <Escolha key={o} texto={o} ativo={acomp === o} onPress={() => setAcomp(acomp === o ? '' : o)} />)}</View>
              <Campo rotulo="Quem receitou originalmente?" value={medico} onChangeText={setMedico} placeholder="Ex: psiquiatra, Dr. João Silva" />
              <Campo rotulo="Algum efeito colateral?" value={efeitos} onChangeText={setEfeitos} placeholder="Ex: nenhum" />
              <Text style={[j.rotulo, { marginTop: 20 }]}>Tem laudo ou diagnóstico?</Text>
              <View style={r.escolhas}>{LAUDO.map((o) => <Escolha key={o} texto={o} ativo={laudo === o} onPress={() => setLaudo(laudo === o ? '' : o)} />)}</View>
              <BotaoPrincipal seta texto="Continuar" onPress={() => setEtapa('dados')} />
              <LinkSecundario texto="Pular" onPress={() => setEtapa('dados')} />
            </>
          )}

          {etapa === 'dados' && (
            <>
              {editarDados || !dadosOk ? (
                <>
                  <Campo rotulo="Nome completo" value={nome} onChangeText={setNome} autoComplete="name" />
                  <Campo rotulo="CPF" value={cpf} onChangeText={(v) => setCpf(mascaraCpf(v))} keyboardType="number-pad" maxLength={14} />
                  <Campo rotulo="Data de nascimento" value={nasc} onChangeText={(v) => setNasc(mascaraData(v))} placeholder="DD/MM/AAAA" keyboardType="number-pad" maxLength={10} />
                  <Campo rotulo="WhatsApp" value={tel} onChangeText={(v) => setTel(mascaraTel(v))} keyboardType="phone-pad" maxLength={15} />
                  <Campo rotulo="E-mail (opcional)" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} dica="A receita digital chega no WhatsApp e, se informar, também por e-mail." />
                </>
              ) : (
                <View style={r.resumo}>
                  {[['Nome', nome], ['CPF', cpf], ['Nascimento', nasc], ['WhatsApp', tel], ['E-mail', email || 'Não informado']].map(([k, v], i) => (
                    <View key={k} style={[r.linha, i > 0 && r.tipoDiv]}>
                      <Text style={r.linhaK}>{k}</Text>
                      <Text style={r.linhaV} numberOfLines={1}>{v}</Text>
                    </View>
                  ))}
                </View>
              )}
              {erro ? <Text style={j.erro}>{erro}</Text> : null}
              <BotaoPrincipal seta texto="Ir para o pagamento" carregando={ocupado} onPress={() => void irParaPagamento()} />
              {!editarDados && dadosOk ? <LinkSecundario texto="Alterar dados" onPress={() => setEditarDados(true)} /> : null}
            </>
          )}

          {etapa === 'pagamento' && (
            <>
              <Segmento opcoes={[{ valor: 'pix', rotulo: 'Pix' }, { valor: 'cartao', rotulo: 'Cartão' }]} valor={meio} onMudar={(m) => { setMeio(m); setErro(''); }} />
              {meio === 'pix' ? (
                pix ? (
                  <View style={{ marginTop: 18 }}>
                    <BotaoPrincipal texto="Copiar código Pix" onPress={() => { void Clipboard.setStringAsync(pix); Alert.alert('Código copiado', 'Cole no app do seu banco para pagar.'); }} />
                    <View style={r.aguardando}><Pulso tamanho={9} /><Text style={r.aguardandoT}>Aguardando o pagamento. Pode voltar aqui depois de pagar.</Text></View>
                    <LinkSecundario texto={verQr ? 'Esconder QR Code' : 'Mostrar QR Code'} onPress={() => setVerQr(!verQr)} />
                    {verQr ? <View style={r.qr}><QRCode value={pix} size={190} quietZone={10} /></View> : null}
                  </View>
                ) : (
                  <BotaoPrincipal seta texto="Pagar com Pix" carregando={ocupado} onPress={() => void pagarPix()} />
                )
              ) : stripe ? (
                <View style={{ marginTop: 16, minHeight: 420 }}>
                  <StripeCardForm publishableKey={stripe.key} clientSecret={stripe.secret} email={email} onCheck={() => void conferirCartao()} onError={(m) => setErro(m)} />
                </View>
              ) : (
                <BotaoPrincipal seta texto="Pagar com cartão" carregando={ocupado} onPress={() => void abrirCartao()} />
              )}
              {erro ? <Text style={j.erro}>{erro}</Text> : null}
              <Text style={[j.dica, { marginTop: 16 }]}>A emissão depende da avaliação médica. Reembolso se a renovação não for realizada.</Text>
            </>
          )}

          {etapa === 'pronto' && (
            <>
              <View style={r.pronto}>
                <Pulso tamanho={11} />
                <Text style={r.prontoT}>Pagamento confirmado. Você recebe a receita aqui no app e no WhatsApp quando o médico concluir.</Text>
              </View>
              {enderecoToken && !enderecoSalvo ? <View style={{marginVertical:16}}>
                <Text style={j.dica}>Se necessário para o documento, complete seu endereço residencial. Isso não altera o pagamento.</Text>
                {([['cep','CEP'],['rua','Rua / logradouro'],['numero','Número'],['complemento','Complemento (opcional)'],['bairro','Bairro'],['cidade','Cidade'],['uf','UF']] as const).map(([k,label])=><Campo key={k} rotulo={label} value={endereco[k]||''} onChangeText={v=>setEndereco(prev=>({...prev,[k]:v}))} maxLength={k==='uf'?2:k==='cep'?9:100} keyboardType={k==='cep'?'numeric':'default'}/>)}
                {enderecoErro ? <Text style={j.erro}>{enderecoErro}</Text> : null}
                <BotaoPrincipal texto="Salvar endereço" carregando={ocupado} onPress={()=>{
                  if(!atendimentoId||ocupado)return;
                  setOcupado(true);setEnderecoErro('');
                  void salvarEnderecoRenovacao(atendimentoId,enderecoToken,endereco)
                    .then(()=>{setEnderecoSalvo(true);setEnderecoToken(null);setEndereco({})})
                    .catch(e=>setEnderecoErro(e instanceof Error?e.message:'Não foi possível salvar o endereço.'))
                    .finally(()=>setOcupado(false));
                }} />
              </View> : enderecoSalvo ? <Text style={j.dica}>Endereço salvo.</Text> : null}
              <BotaoPrincipal seta texto="Acompanhar pedido" onPress={() => atendimentoId ? onConcluida(atendimentoId) : onFechar()} />
            </>
          )}
          {ocupado && etapa === 'pagamento' ? <ActivityIndicator style={{ marginTop: 12 }} color={COR.destaque as string} /> : null}
        </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </TelaJornada>
  );
}

const r = StyleSheet.create({
  anel: { position:'absolute', left:0, right:0, borderRadius:18, borderWidth:2, borderColor:themeColor('#2E8A5E','#9AD88C'), zIndex:2 },
  tipoDiv: { borderTopWidth:StyleSheet.hairlineWidth, borderTopColor:COR.linha },
  tipoCard: { minHeight:74, flexDirection:'row', alignItems:'center', gap:13, paddingHorizontal:14, paddingVertical:12, borderRadius:18, backgroundColor:COR.campo, borderWidth:1, borderColor:COR.linha, overflow:'hidden' },
  tipoCardOn: { backgroundColor:themeColor('#F1FAF0','#17291f'), shadowColor:'#4DAD79', shadowOpacity:.14, shadowRadius:12, shadowOffset:{width:0,height:5}, elevation:2 },
  tipoShine: {position:'absolute',top:0,left:0,right:0,height:1,backgroundColor:'rgba(255,255,255,0.72)'},
  tipoCor: { width: 10, height: 40, borderRadius: 5, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(120,135,128,0.45)' },
  tipoCorVazia: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: COR.linha },
  tipoT: { color: COR.tinta, fontSize: 16.5, fontFamily: fw('700'), letterSpacing: -0.2 },
  tipoSub: { color: COR.apagado, fontSize: 13, fontFamily: fw('400'), marginTop: 2 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.6, borderColor: COR.linha, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: COR.destaque },
  radioMiolo: { width: 11, height: 11, borderRadius: 6, backgroundColor: COR.destaque },
  repetir: { flexDirection:'row', alignItems:'center', gap:11, padding:13, borderRadius:17, backgroundColor:themeColor('rgba(230,244,227,0.88)','rgba(27,61,45,0.72)'), marginTop:8, borderWidth:1, borderColor:themeColor('rgba(91,163,117,0.24)','rgba(139,221,134,0.20)') },
  repetirPressed:{transform:[{scale:.985}],opacity:.86},
  repetirIcon:{width:38,height:38,borderRadius:12,alignItems:'center',justifyContent:'center',backgroundColor:themeColor('rgba(255,255,255,0.78)','rgba(255,255,255,0.10)'),borderWidth:1,borderColor:'rgba(255,255,255,0.45)'},
  repetirIconText:{fontSize:12,fontFamily:fw('800'),color:COR.destaque},
  repetirT: { flex: 1, color: COR.tinta, fontSize: 15, fontFamily: fw('600') },
  repetirSeta: { color: COR.destaque, fontSize: 24, fontFamily: fw('400') },
  multi: { height: 96, paddingTop: 14, textAlignVertical: 'top' },
  anexoBotoes: { flexDirection: 'row', gap: 10 },
  anexoBtn: { flex: 1, height: 78, borderRadius: 16, backgroundColor: COR.campo, borderWidth: 1.5, borderColor: COR.linha, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 6 },
  anexoBtnT: { color: COR.tinta, fontSize: 13.5, fontFamily: fw('600') },
  anexo: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 16, backgroundColor: COR.campo, borderWidth: 1, borderColor: COR.linha },
  anexoImg: { width: 52, height: 52, borderRadius: 10 },
  anexoPdf: { width: 52, height: 52, borderRadius: 10, backgroundColor: COR.suave, alignItems: 'center', justifyContent: 'center' },
  anexoPdfT: { color: COR.destaque, fontFamily: fw('800'), fontSize: 13 },
  anexoNome: { flex: 1, color: COR.tinta, fontSize: 14, fontFamily: fw('500') },
  trocar: { color: COR.destaque, fontSize: 14, fontFamily: fw('700') },
  escolhas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  escolha: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: 999, borderWidth: 1.2, borderColor: COR.linha, backgroundColor: COR.campo },
  escolhaOn: { borderColor: COR.destaque, backgroundColor: COR.suave },
  escolhaT: { color: COR.tinta, fontSize: 13.5, fontFamily: fw('500') },
  escolhaTOn: { color: COR.destaque, fontFamily: fw('700') },
  resumo: { borderRadius: 18, backgroundColor: COR.campo, borderWidth: StyleSheet.hairlineWidth, borderColor: COR.linha, paddingHorizontal: 16, marginTop: 6 },
  linha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, gap: 12 },
  linhaK: { color: COR.apagado, fontSize: 14, fontFamily: fw('500') },
  linhaV: { flexShrink: 1, color: COR.tinta, fontSize: 15, fontFamily: fw('600') },
  aguardando: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 },
  aguardandoT: { flex: 1, color: COR.apagado, fontSize: 13.5, lineHeight: 19, fontFamily: fw('400') },
  qr: { alignSelf: 'center', marginTop: 10, padding: 8, borderRadius: 16, backgroundColor: '#fff' },
  pronto: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 18, backgroundColor: COR.suave, marginTop: 6 },
  prontoT: { flex: 1, color: COR.tinta, fontSize: 15, lineHeight: 21, fontFamily: fw('600') },
});
