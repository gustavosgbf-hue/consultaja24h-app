// Fluxo do visitante (quem ainda não entrou no app).
// Mostra o serviço antes de pedir dados, pede tudo numa única tela na hora de
// pagar e, depois do pagamento, segue direto para a triagem.
// Segurança e privacidade:
//  - os sintomas digitados aqui ficam só na memória do app; não são gravados no
//    aparelho nem enviados antes do pagamento (o atendimento é criado com
//    "(aguardando pagamento)" e a queixa segue só na triagem);
//  - depois de pagar, o acesso é pela chave daquele atendimento (emitida pelo
//    servidor e guardada no armazenamento seguro): abre a triagem e o chat
//    dessa consulta, nunca o histórico; histórico e documentos exigem login.
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, Easing, KeyboardAvoidingView, Linking, Platform, Pressable, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text,
  TextInput, View,
} from 'react-native';
import TypingText from './TypingText';
import BarraInferior, { type AbaInferior } from './BarraInferior';
import PagamentoConsulta from './PagamentoConsulta';
import { IconCheck, SetaChamativa } from './HomeIcons';
import {
  BotaoPrincipal, CabecalhoJornada, Campo, CartaoSelo, COR, FundoMarca, j, LinkSecundario, Logo, Pulso, Segmento, TelaJornada, themeColor,
} from './Jornada';
import ThemeToggle from './ThemeToggle';
import Svg, { Path } from 'react-native-svg';
import EspecialidadesEmBreve from './EspecialidadesEmBreve';
import { consultarStatusAtendimento } from '../api/client';
import { lerAcessoVisitante, limparAcessoVisitante, prepararAcessoVisitante, type AcessoVisitante } from '../auth/guestAccess';
import { trackIosEvent } from '../attribution/iosTelemetry';
import type { Paciente } from '../types';
import { FONTE, fw } from '../theme/fontes';

const digits = (v?: string | null) => String(v || '').replace(/\D/g, '');
function fmtTel(v: string) {
  const n = digits(v).slice(0, 11);
  if (n.length <= 2) return n;
  if (n.length <= 7) return `(${n.slice(0, 2)}) ${n.slice(2)}`;
  if (n.length <= 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
  return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
}
function fmtCpf(v: string) {
  const n = digits(v).slice(0, 11);
  if (n.length <= 3) return n;
  if (n.length <= 6) return `${n.slice(0, 3)}.${n.slice(3)}`;
  if (n.length <= 9) return `${n.slice(0, 3)}.${n.slice(3, 6)}.${n.slice(6)}`;
  return `${n.slice(0, 3)}.${n.slice(3, 6)}.${n.slice(6, 9)}-${n.slice(9)}`;
}
function fmtData(v: string) {
  const n = digits(v).slice(0, 8);
  if (n.length <= 2) return n;
  if (n.length <= 4) return `${n.slice(0, 2)}/${n.slice(2)}`;
  return `${n.slice(0, 2)}/${n.slice(2, 4)}/${n.slice(4)}`;
}
function cpfValido(v: string) {
  const c = digits(v);
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  const calc = (base: string, peso: number) => {
    let s = 0;
    for (let i = 0; i < base.length; i += 1) s += Number(base[i]) * (peso - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(c.slice(0, 9), 10) === Number(c[9]) && calc(c.slice(0, 10), 11) === Number(c[10]);
}
function dataValida(v: string) {
  const m = v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
  return d.getUTCDate() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getTime() <= Date.now() && +m[3] > 1900;
}
const emailValido = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
const nomeValido = (v: string) => v.trim().split(/\s+/).filter(Boolean).length >= 2;

type Etapa = 'inicio' | 'portao' | 'dados' | 'pagamento';

// O que a triagem do visitante precisa para começar.
export type ConsultaVisitante = {
  atendimentoId: number;
  queixa: string;
  titular: Paciente;
  paraTerceiro: boolean;
  pacienteNome: string;
  pacienteCpf: string;
  pacienteNascimento: string;
  etapa: 'triagem' | 'fila' | 'chat' | 'pagamento';
  medicoNome?: string | null;
};

function consultaDoAcesso(a: AcessoVisitante, etapa: ConsultaVisitante['etapa'], medicoNome?: string | null): ConsultaVisitante {
  return {
    atendimentoId: a.atendimentoId,
    queixa: '',
    titular: { id: 0, nome: a.nome || '', email: a.email || '', cpf: a.cpf || '', tel: a.tel || '', data_nascimento: a.nascimento || '' },
    paraTerceiro: !!a.paraTerceiro,
    pacienteNome: a.pacienteNome || a.nome || '',
    pacienteCpf: a.pacienteCpf || a.cpf || '',
    pacienteNascimento: a.pacienteNascimento || a.nascimento || '',
    etapa,
    medicoNome,
  };
}

export default function Visitante({ onEntrar, onConsulta, onRenovar }: {
  onEntrar: () => void;
  onRenovar: () => void;
  onConsulta: (c: ConsultaVisitante) => void;
}) {
  const [etapa, setEtapa] = useState<Etapa>('inicio');
  const [aba, setAba] = useState<AbaInferior>('inicio');
  const [queixa, setQueixa] = useState('');
  const [para, setPara] = useState<'mim' | 'outra'>('mim');
  const [tel, setTel] = useState('');
  const [nome, setNome] = useState('');
  const [cpf, setCpf] = useState('');
  const [nasc, setNasc] = useState('');
  const [email, setEmail] = useState('');
  const [nomeOutro, setNomeOutro] = useState('');
  const [cpfOutro, setCpfOutro] = useState('');
  const [nascOutro, setNascOutro] = useState('');
  const [erros, setErros] = useState<Record<string, string>>({});
  const limpa = (campo: string) => setErros((e) => (e[campo] ? { ...e, [campo]: '' } : e));
  const [emAndamento, setEmAndamento] = useState<{ acesso: AcessoVisitante; etapa: ConsultaVisitante['etapa']; medico?: string | null } | null>(null);
  const [retomando, setRetomando] = useState(false);

  useEffect(() => { void trackIosEvent('ios_guest_home_view'); }, []);

  // Consulta paga (ou Pix aberto) neste aparelho: oferece continuar.
  useEffect(() => {
    let ativo = true;
    (async () => {
      const a = await lerAcessoVisitante();
      if (!a) return;
      try {
        const st = await consultarStatusAtendimento(a.atendimentoId);
        const at = st.atendimento;
        if (!ativo || !at) return;
        const status = String(at.status || '').toLowerCase();
        if (at.encerrado_em || ['encerrado', 'finalizado', 'cancelado', 'reembolsado'].includes(status)) {
          await limparAcessoVisitante();
          return;
        }
        const pago = at.pagamento_status === 'confirmado';
        const etapaAtual: ConsultaVisitante['etapa'] = !pago ? 'pagamento' : status === 'assumido' ? 'chat' : status === 'aguardando' ? 'fila' : 'triagem';
        setEmAndamento({ acesso: a, etapa: etapaAtual, medico: at.medico_nome || null });
      } catch {
        // Sem rede agora: tenta de novo na próxima abertura.
      }
    })();
    return () => { ativo = false; };
  }, []);

  const queixaOk = queixa.trim().length >= 5;
  const campoQueixa = useRef<TextInput>(null);
  const [dicaQueixa, setDicaQueixa] = useState(false);
  const tremor = useRef(new Animated.Value(0)).current;

  function consultar() {
    if (!queixaOk) {
      // Sem alerta por cima da tela: o campo já abre com o teclado e uma dica curta logo abaixo.
      setDicaQueixa(true);
      campoQueixa.current?.focus();
      tremor.setValue(0);
      Animated.sequence([
        Animated.timing(tremor, { toValue: 1, duration: 60, useNativeDriver: true }),
        Animated.timing(tremor, { toValue: -1, duration: 90, useNativeDriver: true }),
        Animated.timing(tremor, { toValue: 0.6, duration: 80, useNativeDriver: true }),
        Animated.timing(tremor, { toValue: 0, duration: 90, useNativeDriver: true }),
      ]).start();
      void trackIosEvent('ios_guest_complaint_empty_tap');
      return;
    }
    void trackIosEvent('ios_guest_complaint_submitted');
    setEtapa('dados');
  }

  function selecionarAba(a: AbaInferior) {
    setAba(a);
    setEtapa(a === 'inicio' ? 'inicio' : 'portao');
  }

  async function continuarConsulta() {
    if (!emAndamento) return;
    setRetomando(true);
    try {
      if (emAndamento.etapa === 'pagamento') {
        const a = emAndamento.acesso;
        setPara(a.paraTerceiro ? 'outra' : 'mim');
        setTel(fmtTel(a.tel || '')); setNome(a.nome || ''); setCpf(fmtCpf(a.cpf || '')); setNasc(a.nascimento || ''); setEmail(a.email || '');
        setNomeOutro(a.paraTerceiro ? a.pacienteNome || '' : ''); setCpfOutro(a.paraTerceiro ? fmtCpf(a.pacienteCpf || '') : ''); setNascOutro(a.paraTerceiro ? a.pacienteNascimento || '' : '');
        setEtapa('pagamento');
        return;
      }
      onConsulta(consultaDoAcesso(emAndamento.acesso, emAndamento.etapa, emAndamento.medico));
    } finally {
      setRetomando(false);
    }
  }

  function validarDados() {
    const e: Record<string, string> = {};
    if (digits(tel).length < 10) e.tel = 'Digite o celular com DDD.';
    if (!nomeValido(nome)) e.nome = 'Digite nome e sobrenome.';
    if (!cpfValido(cpf)) e.cpf = 'CPF inválido.';
    if (!dataValida(nasc)) e.nasc = 'Use dd/mm/aaaa.';
    if (!emailValido(email)) e.email = 'Confira o e-mail.';
    if (para === 'outra') {
      if (!nomeValido(nomeOutro)) e.nomeOutro = 'Digite o nome completo do paciente.';
      if (!cpfValido(cpfOutro)) e.cpfOutro = 'CPF inválido.';
      if (!dataValida(nascOutro)) e.nascOutro = 'Use dd/mm/aaaa.';
    }
    setErros(e);
    return Object.keys(e).length === 0;
  }

  function irParaPagamento() {
    if (!validarDados()) return;
    void trackIosEvent('ios_guest_phone_submitted');
    void trackIosEvent('ios_guest_identity_submitted');
    // Entram no aparelho junto com a chave, para retomar a consulta se o app fechar.
    prepararAcessoVisitante({
      nome: nome.trim(), cpf: digits(cpf), tel: digits(tel), email: email.trim().toLowerCase(), nascimento: nasc,
      paraTerceiro: para === 'outra',
      pacienteNome: para === 'outra' ? nomeOutro.trim() : nome.trim(),
      pacienteCpf: para === 'outra' ? digits(cpfOutro) : digits(cpf),
      pacienteNascimento: para === 'outra' ? nascOutro : nasc,
    });
    setEtapa('pagamento');
  }

  // Titular provisório usado só para montar a cobrança, como no site.
  const titular: Paciente = useMemo(() => ({
    id: 0, nome: nome.trim(), email: email.trim().toLowerCase(), cpf: digits(cpf), tel: digits(tel), data_nascimento: nasc,
  }), [nome, email, cpf, tel, nasc]);

  const [confirmado, setConfirmado] = useState(false);
  const check = useRef(new Animated.Value(0)).current;

  function pagamentoConfirmado(id: number) {
    void trackIosEvent('ios_guest_paid', id);
    void trackIosEvent('ios_guest_access_confirmed', id);
    setConfirmado(true);
    Animated.spring(check, { toValue: 1, damping: 11, stiffness: 180, mass: 0.8, useNativeDriver: true }).start();
    setTimeout(() => seguirParaTriagem(id), 1300);
  }

  function seguirParaTriagem(id: number) {
    onConsulta({
      atendimentoId: id,
      queixa: queixa.trim(),
      titular,
      paraTerceiro: para === 'outra',
      pacienteNome: para === 'outra' ? nomeOutro.trim() : nome.trim(),
      pacienteCpf: para === 'outra' ? digits(cpfOutro) : digits(cpf),
      pacienteNascimento: para === 'outra' ? nascOutro : nasc,
      etapa: 'triagem',
    });
  }

  // ── Pagamento confirmado: um instante de alívio antes da triagem ──
  if (confirmado) {
    return (
      <View style={[v.root, v.confirmado]}>
        <StatusBar barStyle="light-content" />
        <FundoMarca />
        <Animated.View style={[v.okCirculo, { opacity: check, transform: [{ scale: check.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }]}>
          <IconCheck color="#0E2119" size={34} />
        </Animated.View>
        <Animated.Text style={[v.okTitulo, { opacity: check }]}>Pagamento confirmado</Animated.Text>
        <Animated.Text style={[v.okSub, { opacity: check }]}>Agora, a triagem rápida.</Animated.Text>
      </View>
    );
  }

  // ── Pagamento ──
  if (etapa === 'pagamento') {
    const retomada = emAndamento?.etapa === 'pagamento' ? emAndamento.acesso.atendimentoId : null;
    return (
      <TelaJornada cabecalho={<CabecalhoJornada passo={2} titulo="Pagamento" onVoltar={() => setEtapa(retomada ? 'inicio' : 'dados')} />}>
        <ScrollView contentContainerStyle={j.pad} keyboardShouldPersistTaps="handled">
          <PagamentoConsulta
            pacienteLogado={titular}
            visitante
            atendimentoParaTerceiro={para === 'outra'}
            pacienteNome={para === 'outra' ? nomeOutro.trim() : nome.trim()}
            pacienteCpf={para === 'outra' ? digits(cpfOutro) : digits(cpf)}
            pacienteNascimento={para === 'outra' ? nascOutro : nasc}
            atendimentoInicial={retomada ? { id: retomada } as any : null}
            onVoltar={() => setEtapa('dados')}
            onPagamentoConfirmado={pagamentoConfirmado}
          />
        </ScrollView>
      </TelaJornada>
    );
  }

  // ── Dados (uma tela só) ──
  if (etapa === 'dados') {
    return (
      <TelaJornada cabecalho={<CabecalhoJornada passo={1} titulo="Seus dados" onVoltar={() => setEtapa('inicio')} />}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <ScrollView contentContainerStyle={j.pad} keyboardShouldPersistTaps="handled">
            <Text style={j.rotulo}>A consulta é para</Text>
            <Segmento opcoes={[{ valor: 'mim', rotulo: 'Mim' }, { valor: 'outra', rotulo: 'Outra pessoa' }]} valor={para} onMudar={setPara} />

            {para === 'outra' ? <Text style={j.secao}>Quem paga</Text> : null}
            <Campo rotulo="Celular com DDD" value={tel} onChangeText={(x) => { limpa('tel'); setTel(fmtTel(x)); }} placeholder="(98) 99999-9999" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={15} erro={erros.tel} />
            <Campo rotulo="Nome completo" value={nome} onChangeText={(x) => { limpa('nome'); setNome(x); }} placeholder="Nome e sobrenome" autoComplete="name" textContentType="name" autoCapitalize="words" erro={erros.nome} />
            <View style={v.duas}>
              <View style={{ flex: 1, minWidth: 0 }}><Campo rotulo="CPF" value={cpf} onChangeText={(x) => { limpa('cpf'); setCpf(fmtCpf(x)); }} placeholder="000.000.000-00" keyboardType="number-pad" maxLength={14} erro={erros.cpf} /></View>
              <View style={{ flex: 1, minWidth: 0 }}><Campo rotulo="Nascimento" value={nasc} onChangeText={(x) => { limpa('nasc'); setNasc(fmtData(x)); }} placeholder="dd/mm/aaaa" keyboardType="number-pad" maxLength={10} erro={erros.nasc} /></View>
            </View>
            <Campo rotulo="E-mail" value={email} onChangeText={(x) => { limpa('email'); setEmail(x); }} placeholder="voce@email.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" dica="Para o comprovante." erro={erros.email} />

            {para === 'outra' ? (
              <>
                <Text style={j.secao}>Dados do paciente</Text>
                <Campo rotulo="Nome completo do paciente" value={nomeOutro} onChangeText={(x) => { limpa('nomeOutro'); setNomeOutro(x); }} placeholder="Nome e sobrenome" autoCapitalize="words" erro={erros.nomeOutro} />
                <View style={v.duas}>
                  <View style={{ flex: 1, minWidth: 0 }}><Campo rotulo="CPF" value={cpfOutro} onChangeText={(x) => { limpa('cpfOutro'); setCpfOutro(fmtCpf(x)); }} placeholder="000.000.000-00" keyboardType="number-pad" maxLength={14} erro={erros.cpfOutro} /></View>
                  <View style={{ flex: 1, minWidth: 0 }}><Campo rotulo="Nascimento" value={nascOutro} onChangeText={(x) => { limpa('nascOutro'); setNascOutro(fmtData(x)); }} placeholder="dd/mm/aaaa" keyboardType="number-pad" maxLength={10} erro={erros.nascOutro} /></View>
                </View>
              </>
            ) : null}

            <BotaoPrincipal seta texto="Continuar para o pagamento" onPress={irParaPagamento} />
            <Text style={j.nota}>Protegido por sigilo médico.</Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </TelaJornada>
    );
  }

  // ── Abas que mostram informação clínica: exigem login ──
  if (etapa === 'portao') {
    const titulo = aba === 'consultas' ? 'Suas consultas' : aba === 'documentos' ? 'Seus documentos' : 'Sua conta';
    return (
      <View style={v.root}>
        <TelaJornada cabecalho={<CabecalhoJornada titulo={titulo} />}>
          <View style={j.pad}>
            <BotaoPrincipal texto="Entrar" onPress={onEntrar} />
            <LinkSecundario texto="Voltar ao início" onPress={() => selecionarAba('inicio')} />
          </View>
        </TelaJornada>
        <BarraInferior ativa={aba} onSelecionar={selecionarAba} />
      </View>
    );
  }

  // ── Início do visitante ──
  return (
    <View style={v.root}>
      <StatusBar barStyle="light-content" />
      <View style={v.band} pointerEvents="none" />
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <ScrollView contentContainerStyle={{ paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
            <View style={v.head}>
              <View style={v.over} pointerEvents="none" />
              <FundoMarca />
              <View style={v.topo}>
                <Logo tamanho={23} />
                <View style={v.topoAcoes}>
                <ThemeToggle sobreVerde />
                <Pressable onPress={onEntrar} style={({ pressed }) => [v.entrar, pressed && { opacity: 0.8 }]} hitSlop={6} accessibilityRole="button">
                  <Text style={v.entrarText}>Entrar</Text>
                </Pressable>
                </View>
              </View>
              <View style={v.bolhaRow}>
                <View style={v.av}><Text style={v.avText}>Já</Text></View>
                <View style={v.bolha}>
                  <TypingText style={v.bolhaText} text="Oi! Um médico pode te atender agora, por chat. Me conta o que você está sentindo." />
                </View>
              </View>
              <Animated.View style={[v.composer, dicaQueixa && !queixaOk && v.composerAviso, { transform: [{ translateX: tremor.interpolate({ inputRange: [-1, 1], outputRange: [-6, 6] }) }] }]}>
                <TextInput ref={campoQueixa} value={queixa} onChangeText={setQueixa} placeholder="Descreva seus sintomas" placeholderTextColor="#5E6B65" multiline numberOfLines={1} maxLength={1200} style={v.composerInput} accessibilityHint="Escreva em poucas palavras o que você está sentindo" />
                <Pressable onPress={consultar} style={({ pressed }) => [v.pill, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel="Consultar">
                  <Text style={v.pillText}>Consultar</Text>
                  <SetaChamativa ativa={!queixa} color={COR.ctaTexto} />
                </Pressable>
              </Animated.View>
              {dicaQueixa && !queixaOk ? <Text style={v.dicaQueixa} accessibilityLiveRegion="polite">Escreva em poucas palavras o que você está sentindo.</Text> : null}
              <View style={v.precoRow}>
                <Text style={v.preco}>R$ 49,90</Text>
                <Text style={v.precoSub}>Pagamento único,{'\n'}sem mensalidade</Text>
              </View>
              <View style={v.selosRow}>
                <CartaoSelo icone="escudo" titulo="Sigilo médico" />
                <CartaoSelo icone="relogio" titulo="Sem agendar" />
                <CartaoSelo icone="doc" titulo="Receita digital" />
              </View>
            </View>
            <View style={v.corpo}>
              <View style={v.handle} />
              {emAndamento ? (
                <Pressable onPress={continuarConsulta} disabled={retomando} style={({ pressed }) => [v.retomar, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                  <Pulso cor={COR.folha} tamanho={9} />
                  <View style={{ flex: 1 }}>
                    <Text style={v.retomarT}>{emAndamento.etapa === 'pagamento' ? 'Pagamento em aberto' : emAndamento.etapa === 'chat' ? 'O médico está te atendendo' : 'Sua consulta continua'}</Text>
                  </View>
                  <Text style={v.retomarBtn}>Continuar</Text>
                </Pressable>
              ) : null}
              {/* Renovação logo no topo: é um serviço próprio e não pode ficar escondido no fim da tela. */}
              <Pressable onPress={onRenovar} accessibilityRole="button" accessibilityLabel="Renovar receita" style={({ pressed }) => [v.renova, pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] }]}>
                <View style={v.renovaIcone}>
                  <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
                    <Path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4M14 3l5 5M14 3v5h5M19 8v2" stroke="#9AD88C" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
                    <Path d="M20.5 17a3.5 3.5 0 1 1-1.2-2.65M20.5 13.5v2.2h-2.2" stroke="#9AD88C" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
                  </Svg>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={v.renovaT}>Receita acabou?</Text>
                  <Text style={v.renovaSub}>Renove a receita do remédio de uso contínuo, sem sair de casa.</Text>
                </View>
                <View style={v.renovaBtn}><Text style={v.renovaBtnT}>Renovar</Text></View>
              </Pressable>
              <EspecialidadesEmBreve />
              {['Conte o que sente', 'Pague por Pix ou cartão', 'Converse com o médico'].map((t, i) => (
                <View key={t} style={v.passoRow}>
                  <View style={v.num}><Text style={v.numText}>{i + 1}</Text></View>
                  <Text style={v.passoT}>{t}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
      <BarraInferior ativa="inicio" onSelecionar={selecionarAba} />
    </View>
  );
}

const v = StyleSheet.create({
  root: { flex: 1, backgroundColor: COR.papel },
  band: { position: 'absolute', top: 0, left: 0, right: 0, height: 120, backgroundColor: COR.noite },
  head: { backgroundColor: COR.noite, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 40 },
  over: { position: 'absolute', left: 0, right: 0, top: -800, height: 800, backgroundColor: COR.noite },
  topo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  topoAcoes: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  confirmado: { backgroundColor: COR.noite, alignItems: 'center', justifyContent: 'center', padding: 30 },
  okCirculo: { width: 84, height: 84, borderRadius: 42, backgroundColor: '#9AD88C', alignItems: 'center', justifyContent: 'center' },
  okTitulo: { color: '#fff', fontSize: 26, fontFamily: fw('800'), letterSpacing: -0.7, marginTop: 22 },
  okSub: { fontFamily: FONTE.r, color: COR.nevoa, fontSize: 15.5, marginTop: 6 },
  entrar: { backgroundColor: '#F8FBF9', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 },
  entrarText: { color: '#0e2119', fontSize: 14, fontFamily: fw('800') },
  bolhaRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 18 },
  av: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(154,216,140,0.16)', alignItems: 'center', justifyContent: 'center' },
  avText: { color: COR.folha, fontSize: 15, fontFamily: fw('900'), letterSpacing: -0.6 },
  bolha: { flexShrink: 1, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', borderRadius: 18, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 11 },
  bolhaText: { color: '#fff', fontSize: 16, lineHeight: 22, fontFamily: fw('500'), letterSpacing: -0.2 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', minHeight: 58, borderRadius: 24, backgroundColor: '#F3F5F1', paddingLeft: 18, paddingRight: 7, paddingBottom: 7, marginTop: 20 },
  composerAviso: { borderWidth: 1.5, borderColor: '#F2B27A' },
  dicaQueixa: { fontFamily: FONTE.m, color: '#F6C79C', fontSize: 13.5, marginTop: 8, marginLeft: 6 },
  composerInput: { fontFamily: FONTE.r, flex: 1, minWidth: 0, color: '#10231B', fontSize: 16, minHeight: 44, maxHeight: 96, paddingTop: 12, paddingBottom: 10 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, borderRadius: 14, paddingHorizontal: 16, backgroundColor: COR.cta },
  pillText: { color: COR.ctaTexto, fontSize: 15, fontFamily: fw('800') },
  nota: { fontFamily: FONTE.r, color: COR.nevoa, fontSize: 13, marginTop: 12, marginLeft: 4 },
  precoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18, marginLeft: 2 },
  preco: { color: '#F8FBF9', fontSize: 30, fontFamily: fw('800'), letterSpacing: -1.6 },
  precoSub: { color: 'rgba(244,249,246,0.66)', fontSize: 12.5, lineHeight: 16, fontFamily: FONTE.r, paddingLeft: 12, borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.18)' },
  selosRow: { flexDirection: 'row', gap: 6, marginTop: 16 },
  corpo: { backgroundColor: COR.papel, borderTopLeftRadius: 26, borderTopRightRadius: 26, marginTop: -22, paddingHorizontal: 22, paddingTop: 12 },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(128,140,134,0.35)', marginBottom: 18 },
  retomar: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 15, marginBottom: 18, backgroundColor: COR.noite },
  vivo: { width: 10, height: 10, borderRadius: 5, backgroundColor: COR.folha },
  retomarT: { color: '#fff', fontSize: 15.5, fontFamily: fw('700') },
  retomarD: { fontFamily: FONTE.r, color: COR.nevoa, fontSize: 13, marginTop: 2 },
  retomarBtn: { color: COR.folha, fontSize: 14.5, fontFamily: fw('700') },
  passoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  num: { width: 26, height: 26, borderRadius: 13, backgroundColor: themeColor('#DDF3DA', '#173a2c'), alignItems: 'center', justifyContent: 'center' },
  numText: { color: COR.destaque, fontSize: 12.5, fontFamily: fw('800') },
  passoT: { color: COR.tinta, fontSize: 15.5, fontFamily: fw('700'), letterSpacing: -0.2 },
  passoD: { fontFamily: FONTE.r, color: COR.apagado, fontSize: 13, marginTop: 2 },
  renova: { flexDirection: 'row', alignItems: 'center', gap: 13, borderRadius: 20, padding: 16, marginBottom: 22, backgroundColor: themeColor('#0F3B2B', '#163A2C') },
  renovaIcone: { width: 46, height: 46, borderRadius: 14, backgroundColor: 'rgba(154,216,140,0.14)', alignItems: 'center', justifyContent: 'center' },
  renovaT: { color: '#FFFFFF', fontSize: 17, fontFamily: fw('700'), letterSpacing: -0.3 },
  renovaSub: { color: 'rgba(255,255,255,0.72)', fontSize: 13, lineHeight: 18, fontFamily: fw('400'), marginTop: 3 },
  renovaBtnT: { color: '#0F2A1F', fontSize: 14.5, fontFamily: fw('700') },
  jaSou: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 15, marginTop: 10, marginBottom: 6, backgroundColor: COR.campo, borderWidth: StyleSheet.hairlineWidth, borderColor: COR.linha },
  renovaBtn: { backgroundColor: '#9AD88C', borderRadius: 999, paddingHorizontal: 15, paddingVertical: 9 },
  selos: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 14, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COR.linha },
  selo: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  seloText: { fontFamily: FONTE.r, color: COR.apagado, fontSize: 12.5 },
  duas: { flexDirection: 'row', gap: 10 },
});
