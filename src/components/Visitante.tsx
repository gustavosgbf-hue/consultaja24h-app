// Fluxo do visitante (quem ainda não entrou no app).
// Mostra o serviço antes de pedir dados, pede o celular e a identificação só na
// hora de pagar e confirma o acesso por código logo depois do pagamento.
// Regras de privacidade:
//  - os sintomas digitados aqui ficam só na memória do app; não são gravados no
//    aparelho nem enviados antes do pagamento (o atendimento é criado com
//    "(aguardando pagamento)" e a queixa só segue na triagem, já com login);
//  - nenhuma aba com informação clínica abre sem login.
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, DynamicColorIOS, KeyboardAvoidingView, Linking, Platform, Pressable, SafeAreaView,
  ScrollView, StatusBar, StyleSheet, Text, TextInput, View,
} from 'react-native';
import ThemeToggle from './ThemeToggle';
import TypingText from './TypingText';
import BarraInferior, { type AbaInferior } from './BarraInferior';
import PagamentoConsulta from './PagamentoConsulta';
import { IconCheck, IconEnviar, SetaChamativa } from './HomeIcons';
import { solicitarOtpPaciente, verificarOtpPaciente } from '../api/client';
import { trackIosEvent } from '../attribution/iosTelemetry';
import type { Paciente } from '../types';

function themeColor(light: string, dark: string) {
  return Platform.OS === 'ios' ? DynamicColorIOS({ light, dark }) : dark;
}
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

type Etapa = 'inicio' | 'portao' | 'contato' | 'identificacao' | 'pagamento' | 'acesso';

export type ResultadoVisitante = { token: string; paciente: Paciente; atendimentoId: number; queixa: string };

export default function Visitante({ onEntrar, onConcluido }: {
  onEntrar: () => void;
  onConcluido: (r: ResultadoVisitante) => void;
}) {
  const [etapa, setEtapa] = useState<Etapa>('inicio');
  const [aba, setAba] = useState<AbaInferior>('inicio');
  const [queixa, setQueixa] = useState('');
  const [tel, setTel] = useState('');
  const [para, setPara] = useState<'mim' | 'outra'>('mim');
  // Quem paga e acessa o app (titular da conta).
  const [nome, setNome] = useState('');
  const [cpf, setCpf] = useState('');
  const [nasc, setNasc] = useState('');
  const [email, setEmail] = useState('');
  // Paciente, quando a consulta é para outra pessoa.
  const [nomeOutro, setNomeOutro] = useState('');
  const [cpfOutro, setCpfOutro] = useState('');
  const [nascOutro, setNascOutro] = useState('');
  const [atendimentoId, setAtendimentoId] = useState<number | null>(null);
  const [challenge, setChallenge] = useState('');
  const [emailMascarado, setEmailMascarado] = useState('');
  const [codigo, setCodigo] = useState('');
  const [carregando, setCarregando] = useState(false);

  useEffect(() => { void trackIosEvent('ios_guest_home_view'); }, []);

  const queixaOk = queixa.trim().length >= 5;

  function consultar() {
    if (!queixaOk) { Alert.alert('Conte um pouco mais', 'Escreva em poucas palavras o que você está sentindo.'); return; }
    void trackIosEvent('ios_guest_complaint_submitted');
    setEtapa('contato');
  }

  function selecionarAba(a: AbaInferior) {
    setAba(a);
    setEtapa(a === 'inicio' ? 'inicio' : 'portao');
  }

  function avancarContato() {
    if (digits(tel).length < 10) { Alert.alert('Confira o celular', 'Digite um celular válido com DDD.'); return; }
    void trackIosEvent('ios_guest_phone_submitted');
    setEtapa('identificacao');
  }

  function avancarIdentificacao() {
    if (nome.trim().split(/\s+/).length < 2) return Alert.alert('Nome completo', 'Digite nome e sobrenome.');
    if (!cpfValido(cpf)) return Alert.alert('CPF', 'Confira o CPF.');
    if (!dataValida(nasc)) return Alert.alert('Data de nascimento', 'Use o formato dd/mm/aaaa.');
    if (!emailValido(email)) return Alert.alert('E-mail', 'Confira o e-mail. Ele recebe o comprovante e o código de acesso.');
    if (para === 'outra') {
      if (nomeOutro.trim().split(/\s+/).length < 2) return Alert.alert('Paciente', 'Digite o nome completo do paciente.');
      if (!cpfValido(cpfOutro)) return Alert.alert('Paciente', 'Confira o CPF do paciente.');
      if (!dataValida(nascOutro)) return Alert.alert('Paciente', 'Confira a data de nascimento do paciente.');
    }
    void trackIosEvent('ios_guest_identity_submitted');
    setEtapa('pagamento');
  }

  // Titular provisório usado só para montar a cobrança, como no site.
  const titular: Paciente = useMemo(() => ({
    id: 0, nome: nome.trim(), email: email.trim().toLowerCase(), cpf: digits(cpf), tel: digits(tel), data_nascimento: nasc,
  }), [nome, email, cpf, tel, nasc]);

  async function pagamentoConfirmado(id: number) {
    setAtendimentoId(id);
    void trackIosEvent('ios_guest_paid', id);
    setEtapa('acesso');
    await pedirCodigo();
  }

  async function pedirCodigo() {
    setCarregando(true);
    try {
      const r = await solicitarOtpPaciente(digits(tel), email.trim().toLowerCase(), digits(cpf));
      if (!r.challenge_id) throw new Error('sem_desafio');
      setChallenge(r.challenge_id);
      setEmailMascarado(r.email_mascarado || email.trim());
    } catch {
      Alert.alert('Código de acesso', 'Não conseguimos enviar o código agora. Toque em Reenviar código. Seu pagamento está confirmado.');
    } finally {
      setCarregando(false);
    }
  }

  async function confirmarCodigo() {
    if (digits(codigo).length !== 6 || !challenge || !atendimentoId) return;
    setCarregando(true);
    try {
      const r = await verificarOtpPaciente(challenge, digits(codigo));
      void trackIosEvent('ios_guest_access_confirmed', atendimentoId);
      onConcluido({ token: r.token, paciente: r.paciente, atendimentoId, queixa: queixa.trim() });
    } catch (e) {
      Alert.alert('Código', e instanceof Error ? e.message : 'Código inválido. Confira e tente de novo.');
    } finally {
      setCarregando(false);
    }
  }

  // ── Pagamento: reaproveita a tela do app, com o titular informado agora ──
  if (etapa === 'pagamento') {
    return (
      <SafeAreaView style={s.paper}>
        <ScrollView contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
          <PagamentoConsulta
            pacienteLogado={titular}
            visitante
            atendimentoParaTerceiro={para === 'outra'}
            pacienteNome={para === 'outra' ? nomeOutro.trim() : nome.trim()}
            pacienteCpf={para === 'outra' ? digits(cpfOutro) : digits(cpf)}
            pacienteNascimento={para === 'outra' ? nascOutro : nasc}
            onVoltar={() => setEtapa('identificacao')}
            onPagamentoConfirmado={(id) => { void pagamentoConfirmado(id); }}
          />
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ── Depois do pagamento: confirmar o acesso para seguir com a triagem ──
  if (etapa === 'acesso') {
    return (
      <SafeAreaView style={s.paper}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
            <View style={s.okCircle}><IconCheck color="#123D2D" size={26} /></View>
            <Text style={s.h1}>Pagamento confirmado</Text>
            <Text style={s.sub}>Para proteger sua conversa com o médico, digite o código que enviamos para {emailMascarado || 'seu e-mail'}.</Text>
            <TextInput
              value={codigo}
              onChangeText={(v) => setCodigo(digits(v).slice(0, 6))}
              placeholder="000000"
              placeholderTextColor="#a3aca7"
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={6}
              style={[s.input, s.codigo]}
            />
            <Pressable onPress={confirmarCodigo} disabled={carregando} style={({ pressed }) => [s.btn, (pressed || carregando) && s.btnPressed]}>
              {carregando ? <ActivityIndicator color="#fff" /> : <Text style={s.btnText}>Continuar para a triagem</Text>}
            </Pressable>
            <Pressable onPress={pedirCodigo} disabled={carregando} style={s.link}><Text style={s.linkText}>Reenviar código</Text></Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ── Contato e identificação (folhas curtas, uma decisão por tela) ──
  if (etapa === 'contato' || etapa === 'identificacao') {
    const contato = etapa === 'contato';
    return (
      <SafeAreaView style={s.paper}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
            <Pressable onPress={() => setEtapa(contato ? 'inicio' : 'contato')} hitSlop={10} style={s.voltar}><Text style={s.voltarText}>‹ Voltar</Text></Pressable>
            <View style={s.resumo}>
              <View style={{ flex: 1 }}>
                <Text style={s.resumoTitulo}>Consulta médica por chat</Text>
                <Text style={s.resumoSub}>Pix ou cartão, sem mensalidade</Text>
              </View>
              <Text style={s.preco}>R$ 49,90</Text>
            </View>
            <Text style={s.passo}>{contato ? '1 de 2' : '2 de 2'}</Text>
            {contato ? (
              <>
                <Text style={s.h1}>Seu celular</Text>
                <Text style={s.sub}>Para avisar quando o médico assumir.</Text>
                <View style={s.telRow}>
                  <View style={s.ddi}><Text style={s.ddiText}>+55</Text></View>
                  <TextInput value={tel} onChangeText={(v) => setTel(fmtTel(v))} placeholder="(98) 99999-9999" placeholderTextColor="#a3aca7" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={15} style={[s.input, { flex: 1, minWidth: 0, marginTop: 0 }]} />
                </View>
                <Text style={s.rotulo}>A consulta é para</Text>
                <View style={s.segmento}>
                  {(['mim', 'outra'] as const).map((op) => (
                    <Pressable key={op} onPress={() => setPara(op)} style={[s.segItem, para === op && s.segOn]}>
                      <Text style={[s.segText, para === op && s.segTextOn]}>{op === 'mim' ? 'Mim' : 'Outra pessoa'}</Text>
                    </Pressable>
                  ))}
                </View>
                <Pressable onPress={avancarContato} style={({ pressed }) => [s.btn, pressed && s.btnPressed]}><Text style={s.btnText}>Continuar</Text></Pressable>
              </>
            ) : (
              <>
                <Text style={s.h1}>{para === 'outra' ? 'Seus dados' : 'Seus dados'}</Text>
                <Text style={s.sub}>{para === 'outra' ? 'De quem paga e acompanha a consulta.' : 'Exigidos para o atendimento e a receita.'}</Text>
                <TextInput value={nome} onChangeText={setNome} placeholder="Nome completo" placeholderTextColor="#a3aca7" autoComplete="name" textContentType="name" style={s.input} />
                <View style={s.duas}>
                  <TextInput value={cpf} onChangeText={(v) => setCpf(fmtCpf(v))} placeholder="CPF" placeholderTextColor="#a3aca7" keyboardType="number-pad" maxLength={14} style={[s.input, { flex: 1, minWidth: 0 }]} />
                  <TextInput value={nasc} onChangeText={(v) => setNasc(fmtData(v))} placeholder="Nascimento" placeholderTextColor="#a3aca7" keyboardType="number-pad" maxLength={10} style={[s.input, { flex: 1, minWidth: 0 }]} />
                </View>
                <TextInput value={email} onChangeText={setEmail} placeholder="E-mail" placeholderTextColor="#a3aca7" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" style={s.input} />
                {para === 'outra' ? (
                  <>
                    <Text style={[s.rotulo, { marginTop: 22 }]}>Paciente</Text>
                    <TextInput value={nomeOutro} onChangeText={setNomeOutro} placeholder="Nome completo do paciente" placeholderTextColor="#a3aca7" style={s.input} />
                    <View style={s.duas}>
                      <TextInput value={cpfOutro} onChangeText={(v) => setCpfOutro(fmtCpf(v))} placeholder="CPF" placeholderTextColor="#a3aca7" keyboardType="number-pad" maxLength={14} style={[s.input, { flex: 1, minWidth: 0 }]} />
                      <TextInput value={nascOutro} onChangeText={(v) => setNascOutro(fmtData(v))} placeholder="Nascimento" placeholderTextColor="#a3aca7" keyboardType="number-pad" maxLength={10} style={[s.input, { flex: 1, minWidth: 0 }]} />
                    </View>
                  </>
                ) : null}
                <Pressable onPress={avancarIdentificacao} style={({ pressed }) => [s.btn, pressed && s.btnPressed]}><Text style={s.btnText}>Ir para o pagamento</Text></Pressable>
                <Text style={s.lgpd}>Seus dados ficam protegidos por sigilo médico e pela LGPD.</Text>
              </>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ── Abas que mostram informação clínica: exigem login ──
  if (etapa === 'portao') {
    const titulo = aba === 'consultas' ? 'Suas consultas' : aba === 'documentos' ? 'Seus documentos' : 'Sua conta';
    return (
      <View style={s.root}>
        <SafeAreaView style={s.paperFlex}>
          <View style={s.portao}>
            <Text style={s.h1}>{titulo}</Text>
            <Text style={s.sub}>Entre com seu celular para ver seu histórico com segurança.</Text>
            <Pressable onPress={onEntrar} style={({ pressed }) => [s.btn, pressed && s.btnPressed]}><Text style={s.btnText}>Entrar</Text></Pressable>
          </View>
        </SafeAreaView>
        <BarraInferior ativa={aba} onSelecionar={selecionarAba} />
      </View>
    );
  }

  // ── Início do visitante ──
  return (
    <View style={s.root}>
      <StatusBar barStyle="light-content" />
      <View style={s.band} pointerEvents="none" />
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={{ paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
            <View style={s.head}>
              <View style={s.over} pointerEvents="none" />
              <View style={s.topo}>
                <Text style={s.marca}>Consulta<Text style={{ color: '#8BDD86' }}>Já</Text><Text style={s.marca24}>24h</Text></Text>
                <View style={s.topoAcoes}>
                  <ThemeToggle />
                  <Pressable onPress={onEntrar} style={s.entrar} hitSlop={6}><Text style={s.entrarText}>Entrar</Text></Pressable>
                </View>
              </View>
              <View style={s.bolhaRow}>
                <View style={s.av}><Text style={s.avText}>Já</Text></View>
                <View style={s.bolha}>
                  <TypingText style={s.bolhaText} text="Oi! Um médico pode te atender agora, por chat. Me conta o que você está sentindo." />
                </View>
              </View>
              <View style={s.composer}>
                <TextInput value={queixa} onChangeText={setQueixa} placeholder="Descreva seus sintomas" placeholderTextColor="#5E6B65" multiline numberOfLines={1} maxLength={1200} style={s.composerInput} />
                <Pressable onPress={consultar} style={({ pressed }) => [s.pill, pressed && s.btnPressed]} accessibilityRole="button" accessibilityLabel="Consultar">
                  <Text style={s.pillText}>Consultar</Text>
                  <SetaChamativa ativa={!queixa} />
                </Pressable>
              </View>
              <Text style={s.nota}><Text style={{ color: '#fff', fontWeight: '700' }}>R$ 49,90</Text> por consulta, sem mensalidade</Text>
            </View>
            <View style={s.corpo}>
              <View style={s.handle} />
              {[
                ['Conte o que sente', 'Sem criar conta antes.'],
                ['Pague por Pix ou cartão', 'R$ 49,90, valor único.'],
                ['Converse com o médico', 'Receita e atestado digitais, se indicados.'],
              ].map(([t, d], i) => (
                <View key={t} style={s.passoRow}>
                  <View style={s.num}><Text style={s.numText}>{i + 1}</Text></View>
                  <View style={{ flex: 1 }}><Text style={s.passoT}>{t}</Text><Text style={s.passoD}>{d}</Text></View>
                </View>
              ))}
              <Pressable onPress={() => { void Linking.openURL('https://consultaja24h.com.br/renovacao-de-receita'); }} style={({ pressed }) => [s.renova, pressed && s.btnPressed]}>
                <View style={{ flex: 1 }}><Text style={s.passoT}>Sua receita acabou?</Text><Text style={s.passoD}>Renove a receita de uso contínuo.</Text></View>
                <Text style={s.renovaBtn}>Renovar</Text>
              </Pressable>
              <View style={s.selos}>
                {['Atendimento médico', '24 horas', 'Sigilo médico'].map((t) => (
                  <View key={t} style={s.selo}><IconCheck color="#2E8A5E" size={13} /><Text style={s.seloText}>{t}</Text></View>
                ))}
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
      <BarraInferior ativa="inicio" onSelecionar={selecionarAba} />
    </View>
  );
}

const PAPER = themeColor('#F3F5F1', '#0c1110');
const TINTA = themeColor('#10231B', '#ffffff');
const MUTED = themeColor('#5E6B65', '#94a39c');
const CAMPO = themeColor('#ffffff', '#151c19');

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: PAPER },
  paper: { flex: 1, backgroundColor: PAPER },
  paperFlex: { flex: 1, backgroundColor: PAPER },
  pad: { padding: 22, paddingBottom: 40 },
  band: { position: 'absolute', top: 0, left: 0, right: 0, height: 120, backgroundColor: '#123D2D' },
  head: { backgroundColor: '#123D2D', paddingHorizontal: 20, paddingTop: 4, paddingBottom: 34 },
  over: { position: 'absolute', left: 0, right: 0, top: -800, height: 800, backgroundColor: '#123D2D' },
  topo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  topoAcoes: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  marca: { color: '#fff', fontSize: 20, fontWeight: '800', letterSpacing: -0.6 },
  marca24: { color: '#9FC7B1', fontSize: 13, fontWeight: '600' },
  entrar: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.24)', borderRadius: 99, paddingHorizontal: 14, paddingVertical: 7 },
  entrarText: { color: '#dff2e6', fontSize: 13.5, fontWeight: '600' },
  bolhaRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 18 },
  av: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#1C5240', alignItems: 'center', justifyContent: 'center' },
  avText: { color: '#8BDD86', fontSize: 15, fontWeight: '900', letterSpacing: -0.6 },
  bolha: { flexShrink: 1, backgroundColor: '#1C5240', borderRadius: 18, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 11 },
  bolhaText: { color: '#fff', fontSize: 16, lineHeight: 22, fontWeight: '500', letterSpacing: -0.2 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', minHeight: 58, borderRadius: 24, backgroundColor: '#F3F5F1', paddingLeft: 18, paddingRight: 7, paddingBottom: 7, marginTop: 20 },
  composerInput: { flex: 1, color: '#10231B', fontSize: 16, minHeight: 44, maxHeight: 96, paddingTop: 12, paddingBottom: 10 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, borderRadius: 22, paddingHorizontal: 18, backgroundColor: '#123D2D' },
  pillText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  nota: { color: '#9FC7B1', fontSize: 13, marginTop: 12, marginLeft: 4 },
  corpo: { backgroundColor: PAPER, borderTopLeftRadius: 26, borderTopRightRadius: 26, marginTop: -22, paddingHorizontal: 22, paddingTop: 12 },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(128,140,134,0.35)', marginBottom: 18 },
  passoRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  num: { width: 24, height: 24, borderRadius: 12, backgroundColor: themeColor('#DDF3DA', '#173a2c'), alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  numText: { color: themeColor('#123D2D', '#8BDD86'), fontSize: 12.5, fontWeight: '800' },
  passoT: { color: TINTA, fontSize: 15.5, fontWeight: '700', letterSpacing: -0.2 },
  passoD: { color: MUTED, fontSize: 13, marginTop: 2 },
  selos: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 8, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(128,140,134,0.35)' },
  selo: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  seloText: { color: MUTED, fontSize: 12.5 },
  renova: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 15, marginTop: 4, marginBottom: 6, backgroundColor: themeColor('#e6f4e3', '#132a21') },
  renovaBtn: { color: themeColor('#123D2D', '#8BDD86'), fontSize: 14.5, fontWeight: '700' },
  voltar: { alignSelf: 'flex-start', paddingVertical: 6, marginBottom: 10 },
  voltarText: { color: MUTED, fontSize: 15, fontWeight: '600' },
  resumo: { flexDirection: 'row', alignItems: 'center', backgroundColor: CAMPO, borderRadius: 18, padding: 15, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(128,140,134,0.28)' },
  resumoTitulo: { color: TINTA, fontSize: 15, fontWeight: '700' },
  resumoSub: { color: MUTED, fontSize: 12.5, marginTop: 2 },
  preco: { color: themeColor('#123D2D', '#8BDD86'), fontSize: 18, fontWeight: '800' },
  passo: { color: MUTED, fontSize: 12.5, fontWeight: '600', marginTop: 24 },
  h1: { color: TINTA, fontSize: 25, fontWeight: '800', letterSpacing: -0.7, marginTop: 6 },
  sub: { color: MUTED, fontSize: 14.5, lineHeight: 20, marginTop: 6 },
  rotulo: { color: MUTED, fontSize: 13, fontWeight: '600', marginTop: 18 },
  telRow: { flexDirection: 'row', gap: 8, marginTop: 16 },
  ddi: { height: 54, borderRadius: 14, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: CAMPO, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(128,140,134,0.4)' },
  ddiText: { color: MUTED, fontSize: 16 },
  input: { height: 54, borderRadius: 14, paddingHorizontal: 15, fontSize: 16, color: TINTA, backgroundColor: CAMPO, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(128,140,134,0.4)', marginTop: 10 },
  duas: { flexDirection: 'row', gap: 10 },
  segmento: { flexDirection: 'row', backgroundColor: themeColor('#e7ebe7', '#151c19'), borderRadius: 14, padding: 4, marginTop: 8 },
  segItem: { flex: 1, height: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: CAMPO },
  segText: { color: MUTED, fontSize: 14.5, fontWeight: '600' },
  segTextOn: { color: TINTA },
  btn: { height: 54, borderRadius: 16, backgroundColor: '#123D2D', alignItems: 'center', justifyContent: 'center', marginTop: 22 },
  btnPressed: { opacity: 0.8 },
  btnText: { color: '#fff', fontSize: 16.5, fontWeight: '700' },
  lgpd: { color: MUTED, fontSize: 12, textAlign: 'center', marginTop: 12 },
  okCircle: { width: 54, height: 54, borderRadius: 27, backgroundColor: '#8BDD86', alignItems: 'center', justifyContent: 'center', marginTop: 30, marginBottom: 10 },
  codigo: { fontSize: 24, letterSpacing: 8, textAlign: 'center', marginTop: 22 },
  link: { alignSelf: 'center', marginTop: 16 },
  linkText: { color: themeColor('#123D2D', '#8BDD86'), fontSize: 14.5, fontWeight: '600' },
  portao: { flex: 1, justifyContent: 'center', padding: 26 },
});
