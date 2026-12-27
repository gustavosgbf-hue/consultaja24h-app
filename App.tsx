import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  Animated,
  Dimensions,
  DynamicColorIOS,
  Image,
  KeyboardAvoidingView,
  LayoutAnimation,
  Linking,
  PanResponder,
  Platform,
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

// Telas estreitas (iPhone SE, Androids de 360 dp): fontes e espaços um pouco menores na home.
const COMPACTO = Dimensions.get('window').width < 375;
const VARIANTE_CTA: 'A' | 'B' | 'C' = 'B';

function themeColor(light: string, dark: string) {
  return Platform.OS === 'ios' ? DynamicColorIOS({ light, dark }) : dark;
}
import {
  atualizarAtendimento,
  carregarAgendamentos,
  carregarHistoricoPaciente,
  carregarDocumentosPaciente,
  carregarPaciente,
  carregarAtendimentoEmAndamento,
  completarPerfilPaciente,
  carregarPushMarketing,
  salvarPushMarketing,
  carregarRenovacoesPaciente,
  carregarRenovacaoPaciente,
  conversarTriagem,
  consultarStatusAtendimento,
  solicitarExclusaoConta,
  solicitarOtpPaciente, carregarCanaisCodigo, type CanalCodigo, type SolicitarOtpResponse,
  verificarOtpPaciente,
  type RenovacaoPaciente,
  type TriageMessage,
  type AtendimentoEmAndamento,
  encerrarTesteBeta,
  isContaTeste,
} from './src/api/client';
import {
  clearSessionToken,
  getSessionToken,
  saveSessionToken,
} from './src/auth/session';
import PagamentoConsulta from './src/components/PagamentoConsulta';
import ChatPaciente from './src/components/ChatPaciente';
import { abrirAvaliacaoNaLoja, verificarAvaliacaoPendenteNoRetorno } from './src/storeReview';
import { aceitarAvisos, deveMostrarConsentimento, dispensarAvisos, registrarCartaoExibido, type OrigemConsentimento } from './src/consentimentoAvisos';
import ThemeToggle from './src/components/ThemeToggle';
import Visitante, { type ConsultaVisitante } from './src/components/Visitante';
import { BotaoPrincipal, CabecalhoJornada, Campo, Chips, Segmento, COR, j as jornada, LinkSecundario, Logo, Pulso, TelaJornada } from './src/components/Jornada';
import RenovacaoNova from './src/components/RenovacaoNova';
import Transicao from './src/components/Transicao';
import EspecialistasPreview from './src/components/EspecialistasPreview';
import EspecialidadesEmBreve from './src/components/EspecialidadesEmBreve';
import BarraInferior, { type AbaInferior } from './src/components/BarraInferior';
import { IconReceita, IconPasta, IconSeta, IconEnviar, SetaChamativa, IconVideoRealce } from './src/components/HomeIcons';
import TypingText from './src/components/TypingText';
import { FadeMenta } from './src/components/HomeIcons';
import AuroraBackground from './src/components/AuroraBackground';
import DocumentViewer from './src/components/DocumentViewer';
import { setPushNavigationHandler } from './src/navigation/pushNavigation';
import { trackIosEvent } from './src/attribution/iosTelemetry';
import { WebView } from 'react-native-webview';
import type { Agendamento, AtendimentoHistorico, DocumentoPaciente, Paciente } from './src/types';
import { FONTE, fw } from './src/theme/fontes';
import VideoTesteTela from './src/components/VideoTesteTela';
import { acessoEspecialistasReview } from './src/api/reviewEspecialistas';

const URL_RENOVACAO = 'https://consultaja24h.com.br/renovacao-de-receita';
const SUPPORT_WHATSAPP = '5598989272727';

const PERGUNTA_DOCUMENTO = 'Você precisa de atestado, receita, declaração ou outro documento nesta consulta?';

const SYSTEM_TRIAGE = `Você é o assistente de triagem do ConsultaJá24h para uma consulta médica por chat.
O paciente já informou a queixa inicial. NÃO peça nome, telefone ou CPF.
Conduza uma anamnese breve, em português brasileiro, com UMA pergunta por vez.
Faça NO MÁXIMO 3 perguntas clínicas adicionais, priorizando somente o que muda a segurança e a condução: tempo de evolução, intensidade, febre, sintomas associados, sinais de alarme, alergias, doenças crônicas, medicamentos em uso e possibilidade de gestação quando pertinente.
Depois das perguntas clínicas e ANTES de concluir, pergunte obrigatoriamente, em uma pergunta separada, se o paciente precisa de atestado, receita, declaração ou outro documento nesta consulta.
Não faça diagnóstico, não prescreva, não prometa atestado e não substitua o médico.
Se houver um sinal de alarme importante, deixe isso claro sem alarmismo e ainda finalize o resumo para o médico.
Nunca presuma ausência de alergias, medicamentos, comorbidades ou gestação: se não foram perguntados ou respondidos, escreva "Não informado". Preserve o relato original e não transforme suposições em fatos. Depois que a solicitação de documento tiver sido respondida, NÃO faça outra pergunta. Responda exatamente começando por TRIAGEM_CONCLUIDA: e depois gere um resumo clínico objetivo com: Queixa principal; Tempo/evolução; Intensidade/febre; Sintomas associados; Alergias; Comorbidades; Medicações em uso; Sinais de alarme; Solicitação/observações.
Nunca use o prefixo TRIAGEM_CONCLUIDA: antes de ter feito pelo menos uma pergunta clínica adicional e antes de o paciente responder sobre atestado/receita/declaração/outro documento.`;

type Tela = 'home' | 'finalizacao' | 'perfil' | 'nova-consulta' | 'documentos' | 'historico-chat' | 'web' | 'renovacao' | 'renovacao-nova' | 'consultas' | 'video-teste';

// Fluxo de visitante (sem login na entrada). Em teste nesta branch.
const FLUXO_VISITANTE = true;
type AtendimentoPara = 'mim' | 'outra-pessoa';
type EtapaConsulta = 'dados' | 'pagamento' | 'triagem' | 'fila' | 'chat';
const finalNavigationPolishApplied = true;

function atendimentoConcluido(status?: string | null) {
  const valor = String(status || '').trim().toLowerCase();
  return ['encerrado', 'finalizado', 'finalizada', 'concluido', 'concluído', 'arquivado'].includes(valor);
}

function digits(value?: string | null) {
  return String(value || '').replace(/\D/g, '');
}

function formatarTelefone(valor: string) {
  const numeros = digits(valor).slice(0, 11);
  if (numeros.length <= 2) return numeros;
  if (numeros.length <= 7) return `(${numeros.slice(0, 2)}) ${numeros.slice(2)}`;
  if (numeros.length <= 10) return `(${numeros.slice(0, 2)}) ${numeros.slice(2, 6)}-${numeros.slice(6)}`;
  return `(${numeros.slice(0, 2)}) ${numeros.slice(2, 7)}-${numeros.slice(7)}`;
}

function formatarNascimentoInput(valor: string) {
  const n = digits(valor).slice(0, 8);
  if (n.length <= 2) return n;
  if (n.length <= 4) return n.slice(0, 2) + '/' + n.slice(2);
  return n.slice(0, 2) + '/' + n.slice(2, 4) + '/' + n.slice(4);
}

function nascimentoValido(valor: string) {
  const m = String(valor || '').trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return false;
  const dia = Number(m[1]), mes = Number(m[2]), ano = Number(m[3]);
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia && d.getTime() <= Date.now();
}

function formatarCpf(valor: string) {
  const n = digits(valor).slice(0, 11);
  if (n.length <= 3) return n;
  if (n.length <= 6) return `${n.slice(0, 3)}.${n.slice(3)}`;
  if (n.length <= 9) return `${n.slice(0, 3)}.${n.slice(3, 6)}.${n.slice(6)}`;
  return `${n.slice(0, 3)}.${n.slice(3, 6)}.${n.slice(6, 9)}-${n.slice(9)}`;
}

function formatarData(data?: string | null) {
  if (!data) return '';
  const d = new Date(data);
  if (Number.isNaN(d.getTime())) return '';
  return d
    .toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
    .replace('.', '');
}

function resumirTexto(texto?: string | null, limite = 120) {
  const limpo = String(texto || '').replace(/\s+/g, ' ').trim();
  if (!limpo) return 'Registro clínico disponível neste atendimento.';
  return limpo.length > limite ? `${limpo.slice(0, limite).trim()}…` : limpo;
}

function formatarStatus(status?: string | null) {
  const valor = String(status || '').trim().toLowerCase();
  if (!valor) return 'Finalizado';
  const mapa: Record<string, string> = {
    pagamento_pendente: 'Pagamento pendente',
    aguardando_pagamento: 'Pagamento pendente',
    pago: 'Pagamento confirmado',
    triagem: 'Triagem',
    aguardando: 'Aguardando médico',
    fila: 'Aguardando médico',
    assumido: 'Em atendimento',
    encerrado: 'Finalizado',
    finalizado: 'Finalizado',
  };
  return mapa[valor] || valor.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
}

function mascararEmail(email?: string | null) {
  const valor = String(email || '').trim();
  const [local, dominio] = valor.split('@');
  if (!local || !dominio) return valor || 'Não informado';
  return `${local.slice(0, Math.min(2, local.length))}${'*'.repeat(Math.max(3, local.length - 2))}@${dominio}`;
}

function mascararCpf(cpf?: string | null) {
  const n = digits(cpf);
  if (n.length !== 11) return cpf || 'Não informado';
  return `${n.slice(0, 3)}.•••.•••-${n.slice(9)}`;
}

function mascararTelefone(tel?: string | null) {
  const n = digits(tel).slice(-11);
  if (n.length < 10) return tel || 'Não informado';
  return `(${n.slice(0, 2)}) ${'•'.repeat(n.length - 6)}-${n.slice(-4)}`;
}

function jaPerguntouSobreDocumento(history: TriageMessage[]) {
  return history.some(
    (mensagem) =>
      mensagem.role === 'assistant' &&
      /(atestado|receita|declara[cç][aã]o|documento)/i.test(mensagem.content),
  );
}

async function abrirLink(url: string) {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('Não foi possível abrir', 'Tente novamente em instantes.');
  }
}

async function abrirSuporte() {
  const mensagem = encodeURIComponent('Olá, preciso de ajuda com meu atendimento.');
  await abrirLink(`https://wa.me/${SUPPORT_WHATSAPP}?text=${mensagem}`);
}

function usePageSlide(onClose: () => void) {
  const x = useRef(new Animated.Value(28)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const largura = Dimensions.get('window').width;
  const fechar = useRef(onClose);
  fechar.current = onClose;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(x, { toValue: 0, duration: 230, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 190, useNativeDriver: true }),
    ]).start();
  }, [opacity, x]);

  function close() {
    Animated.parallel([
      Animated.timing(x, { toValue: 34, duration: 170, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0, duration: 145, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) fechar.current();
    });
  }

  // Deslizar da borda esquerda para a direita volta para a tela anterior, como no iOS.
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_e, g) => g.x0 < 36 && g.dx > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
    onPanResponderMove: (_e, g) => { x.setValue(Math.max(0, g.dx)); },
    onPanResponderRelease: (_e, g) => {
      if (g.dx > largura * 0.32 || g.vx > 0.6) {
        Animated.parallel([
          Animated.timing(x, { toValue: largura, duration: 180, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 0, duration: 180, useNativeDriver: true }),
        ]).start(() => fechar.current());
      } else {
        Animated.spring(x, { toValue: 0, damping: 22, stiffness: 260, useNativeDriver: true }).start();
      }
    },
    onPanResponderTerminate: () => { Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(); },
  }), [largura, opacity, x]);

  return {
    style: { flex: 1, opacity, transform: [{ translateX: x }] },
    close,
    panHandlers: pan.panHandlers,
  };
}

export default function App({ resumeTriagem = null, conclusaoAtendimentoId = null, onFecharConclusao }: { resumeTriagem?: AtendimentoEmAndamento | null; conclusaoAtendimentoId?: number | null; onFecharConclusao?: () => void }) {
  const [booting, setBooting] = useState(true);
  const [loading, setLoading] = useState(false);
  const [homeLoading, setHomeLoading] = useState(false);
  const [etapa, setEtapa] = useState<'telefone' | 'dados' | 'codigo'>('telefone');
  const [tela, setTela] = useState<Tela>('home');
  const [especialistasPreview, setEspecialistasPreview] = useState(false);
  const [telefone, setTelefone] = useState('');
  const [email, setEmail] = useState('');
  const [cpf, setCpf] = useState('');
  const [codigo, setCodigo] = useState('');
  const otpEmValidacao = useRef(false);
  const [challengeId, setChallengeId] = useState('');
  const [emailMascarado, setEmailMascarado] = useState('');
  // Código pelo celular: WhatsApp primeiro, SMS como alternativa, e-mail opcional.
  const [canais, setCanais] = useState<Record<CanalCodigo, boolean>>({ whatsapp: false, sms: false, email: true });
  const [canal, setCanal] = useState<CanalCodigo>('email');
  const [canalEnviado, setCanalEnviado] = useState<CanalCodigo>('email');
  const [emailOpcional, setEmailOpcional] = useState(false);
  const [paciente, setPaciente] = useState<Paciente | null>(null);
  const [reviewId, setReviewId] = useState<number | null>(null);
  const reviewAprovado = !!paciente && paciente.id === reviewId && paciente.id === 5;
  useEffect(() => {
    let active = true;
    setReviewId(null);
    if (paciente?.id === 5) {
      void (async () => {
        for (let tentativa = 0; tentativa < 3 && active; tentativa++) {
          const ok = await acessoEspecialistasReview();
          if (!active) return;
          if (ok) { setReviewId(paciente.id); return; }
          if (tentativa < 2) await new Promise(resolve => setTimeout(resolve, 650 * (tentativa + 1)));
        }
      })();
    }
    return () => { active = false; };
  }, [paciente?.id, paciente?.tel]);
  const [agendamentos, setAgendamentos] = useState<Agendamento[]>([]);
  const [historico, setHistorico] = useState<AtendimentoHistorico[]>([]);
  const [documentos, setDocumentos] = useState<DocumentoPaciente[]>([]);
  const [renovacoes, setRenovacoes] = useState<RenovacaoPaciente[]>([]);
  const [renovacaoSelecionada, setRenovacaoSelecionada] = useState<RenovacaoPaciente | null>(null);
  const [historicoSelecionado, setHistoricoSelecionado] = useState<AtendimentoHistorico | null>(null);
  const [historicoOrigem, setHistoricoOrigem] = useState<'home' | 'documentos' | 'consultas'>('home');
  const [mostrarHistoricoCompleto, setMostrarHistoricoCompleto] = useState(false);
  const [webPage, setWebPage] = useState<{ title: string; url: string } | null>(null);
  const [atendimentoEmAndamento, setAtendimentoEmAndamento] = useState<AtendimentoEmAndamento | null>(null);
  const [retomarAtendimento, setRetomarAtendimento] = useState<AtendimentoEmAndamento | null>(null);
  const [queixaHome, setQueixaHome] = useState('');
  const [mostrarLogin, setMostrarLogin] = useState(!FLUXO_VISITANTE);
  const [consultaVisitante, setConsultaVisitante] = useState<ConsultaVisitante | null>(null);
  const homeScrollOffsetRef = useRef(0);

  useEffect(() => {
    restaurarSessao();
  }, []);

  useEffect(() => {
    if (paciente && conclusaoAtendimentoId && tela === 'home') setTela('finalizacao');
  }, [paciente, conclusaoAtendimentoId, tela]);

  // Se a consulta terminou enquanto o app estava em segundo plano, recuperar o histórico
  // ao voltar para a home. Não solicitar avaliações durante uma nova consulta.
  useEffect(() => {
    if (!paciente?.id || tela !== 'home') return;
    const pacienteId = paciente.id;
    let ativo = true;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void Promise.all([carregarHistoricoPaciente(), carregarAtendimentoEmAndamento()])
        .then(([history, active]) => {
          if (ativo && history.ok && active.ok) {
            void verificarAvaliacaoPendenteNoRetorno(pacienteId, history.atendimentos, !!active.atendimento);
          }
        }).catch(() => {});
    });
    return () => { ativo = false; sub.remove(); };
  }, [paciente?.id, tela]);

  // Retomar tanto a triagem paga quanto o PIX pendente após voltar do banco,
  // preservando o atendimento e o código de pagamento já gerados.
  // Retoma automaticamente uma única vez por atendimento/etapa. Sem isso, ao
  // tocar em Voltar a tela ia para a home e era reaberta na hora (loop).
  const retomadaAutomaticaRef = useRef('');
  useEffect(() => {
    if (!paciente || !resumeTriagem || !['triagem', 'pagamento'].includes(resumeTriagem.etapa) || tela !== 'home') return;
    const chave = `${resumeTriagem.id}:${resumeTriagem.etapa}`;
    if (retomadaAutomaticaRef.current === chave) return;
    retomadaAutomaticaRef.current = chave;
    setAtendimentoEmAndamento(resumeTriagem);
    setRetomarAtendimento((atual) => atual?.id === resumeTriagem.id ? { ...atual, ...resumeTriagem } : resumeTriagem);
    setTela('nova-consulta');
  }, [paciente, resumeTriagem?.id, resumeTriagem?.etapa, tela]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (tela !== 'home') {
        setWebPage(null);
        setRenovacaoSelecionada(null);
        setHistoricoSelecionado(null);
        setTela('home');
        return true;
      }
      if (!paciente && etapa !== 'telefone') {
        setEtapa('telefone');
        setCodigo('');
        setChallengeId('');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [etapa, paciente, tela]);

  useEffect(() => {
    setPushNavigationHandler((action) => {
      if (action.kind === 'reabertura') {
        void abrirConversaEncerrada(action.atendimentoId);
        return;
      }
      if (action.kind !== 'renovacao') return;
      setTela('renovacao');
      setRenovacaoSelecionada(null);
      carregarRenovacaoPaciente(action.atendimentoId)
        .then((data) => setRenovacaoSelecionada(data.renovacao))
        .catch(() => {
          setTela('home');
          Alert.alert('Renovação', 'Não foi possível abrir esta renovação agora.');
        });
    });
    return () => setPushNavigationHandler(null);
  }, []);

  async function abrirConversaEncerrada(atendimentoId: number) {
    try {
      const data = await carregarHistoricoPaciente();
      const item = data.atendimentos.find((atendimento) => Number(atendimento.id) === atendimentoId);
      if (!item) throw new Error('Atendimento não encontrado');
      onFecharConclusao?.();
      setHistoricoOrigem('home');
      setHistoricoSelecionado(item);
      setTela('historico-chat');
    } catch {
      Alert.alert('Atendimento', 'Não foi possível abrir a conversa agora. Consulte seu histórico de atendimentos.');
    }
  }

  async function restaurarSessao() {
    try {
      const token = await getSessionToken();
      if (!token) return;

      // No cold start, wait only for the minimum needed to identify the patient.
      // The rest of the home data loads after the first useful screen is already visible.
      const me = await carregarPaciente();
      if (!me?.paciente) throw new Error('Paciente não encontrado');
      setPaciente(me.paciente);
      setBooting(false);

      void carregarHome().catch(() => {
        // Keep the already-restored session visible if secondary home data is temporarily unavailable.
      });
      return;
    } catch {
      await clearSessionToken();
    } finally {
      setBooting(false);
    }
  }

  async function carregarHome() {
    setHomeLoading(true);
    const esperar = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    async function comRetry<T>(fn: () => Promise<T>, tentativas = 3): Promise<T | null> {
      for (let i = 0; i < tentativas; i += 1) {
        try {
          return await fn();
        } catch {
          if (i < tentativas - 1) await esperar(450 * (i + 1));
        }
      }
      return null;
    }

    try {
      const me = await comRetry(carregarPaciente);
      if (!me?.paciente) return;
      setPaciente(me.paciente);

      const [agenda, history, docs, renewalData, activeData] = await Promise.all([
        comRetry(carregarAgendamentos),
        comRetry(carregarHistoricoPaciente),
        comRetry(carregarDocumentosPaciente),
        comRetry(carregarRenovacoesPaciente),
        comRetry(carregarAtendimentoEmAndamento),
      ]);

      if (agenda) setAgendamentos(agenda.agendamentos || []);
      if (history) setHistorico(history.atendimentos || []);
      if (docs) setDocumentos(docs.documentos || []);
      if (renewalData) setRenovacoes(renewalData.renovacoes || []);
      setAtendimentoEmAndamento(activeData?.atendimento || null);
      if (history?.atendimentos && activeData?.ok) {
        // Nunca prender o carregamento da página numa API de avaliação.
        void verificarAvaliacaoPendenteNoRetorno(me.paciente.id, history.atendimentos, !!activeData?.atendimento);
      }
    } finally {
      setHomeLoading(false);
    }
  }

  function abrirCodigo(challenge: string, maskedEmail?: string, resposta?: SolicitarOtpResponse) {
    const enviadoPor: CanalCodigo = resposta?.canal || 'email';
    setChallengeId(challenge);
    setCanalEnviado(enviadoPor);
    setEmailMascarado(enviadoPor === 'email' ? (maskedEmail || 'seu e-mail') : (resposta?.destino_mascarado || 'seu celular'));
    setCodigo('');
    setEtapa('codigo');
    if (resposta?.aviso) Alert.alert('Código enviado por e-mail', resposta.aviso);
  }

  useEffect(() => {
    if (paciente || !mostrarLogin) return;
    let ativo = true;
    void carregarCanaisCodigo().then((c) => {
      if (!ativo) return;
      setCanais(c);
      setCanal(c.whatsapp ? 'whatsapp' : c.sms ? 'sms' : 'email');
    });
    return () => { ativo = false; };
  }, [paciente, mostrarLogin]);

  async function continuarComTelefone() {
    const numeros = digits(telefone);
    if (numeros.length < 10) {
      Alert.alert('Confira o celular', 'Digite um número de celular válido com DDD.');
      return;
    }
    setLoading(true);
    try {
      const data = await solicitarOtpPaciente(numeros, undefined, undefined, canal);
      if (data.precisa_dados) {
        setEmailOpcional(!!data.email_opcional);
        setEtapa('dados');
        return;
      }
      if (!data.challenge_id) throw new Error('Não foi possível iniciar a verificação.');
      abrirCodigo(data.challenge_id, data.email_mascarado, data);
    } catch (error) {
      Alert.alert('Não foi possível continuar', error instanceof Error ? error.message : 'Tente novamente em instantes.');
    } finally {
      setLoading(false);
    }
  }

  async function enviarDadosPrimeiroAcesso() {
    const numeros = digits(telefone);
    const cpfNumeros = digits(cpf);
    const emailLimpo = email.trim().toLowerCase();
    if (cpfNumeros.length !== 11) {
      Alert.alert('Confira o CPF', 'Digite um CPF com 11 números.');
      return;
    }
    if ((!emailOpcional || emailLimpo) && !/^\S+@\S+\.\S+$/.test(emailLimpo)) {
      Alert.alert('Confira o e-mail', emailOpcional ? 'O e-mail é opcional, mas precisa estar completo.' : 'Digite um e-mail válido para receber o código.');
      return;
    }
    setLoading(true);
    try {
      const data = await solicitarOtpPaciente(numeros, emailLimpo || undefined, cpfNumeros, emailOpcional ? canal : 'email');
      if (!data.challenge_id) throw new Error('Não foi possível enviar o código.');
      abrirCodigo(data.challenge_id, data.email_mascarado, data);
    } catch (error) {
      Alert.alert('Não foi possível vincular o cadastro', error instanceof Error ? error.message : 'Confira seus dados e tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  async function confirmarCodigo(valor = codigo) {
    if (otpEmValidacao.current) return;
    const numeros = digits(valor);
    if (numeros.length !== 6) {
      Alert.alert('Confira o código', 'Digite os 6 dígitos do código de acesso.');
      return;
    }
    if (!challengeId) {
      Alert.alert('Código expirado', 'Solicite um novo código.');
      return;
    }
    otpEmValidacao.current = true;
    setLoading(true);
    try {
      const data = await verificarOtpPaciente(challengeId, numeros);
      if (!data.token || !data.paciente) throw new Error('Não foi possível concluir o acesso.');
      await saveSessionToken(data.token);
      void trackIosEvent('ios_login');
      setPaciente(data.paciente);
      setTela('home');
      await carregarHome();
    } catch (error) {
      setCodigo('');
      Alert.alert('Não foi possível entrar', error instanceof Error ? error.message : 'Confira o código e tente novamente.');
    } finally {
      otpEmValidacao.current = false;
      setLoading(false);
    }
  }

  async function reenviarCodigo(por: CanalCodigo = canalEnviado) {
    setLoading(true);
    try {
      const data = await solicitarOtpPaciente(
        digits(telefone),
        email.trim() || undefined,
        digits(cpf) || undefined,
        por,
      );
      if (data.precisa_dados) {
        setCanal(por);
        setEmailOpcional(!!data.email_opcional);
        setEtapa('dados');
        return;
      }
      if (!data.challenge_id) throw new Error('Não foi possível reenviar o código.');
      abrirCodigo(data.challenge_id, data.email_mascarado, data);
      const onde = data.canal === 'whatsapp' ? 'pelo WhatsApp' : data.canal === 'sms' ? 'por SMS' : `para ${data.email_mascarado || 'seu e-mail'}`;
      if (!data.aviso) Alert.alert('Código enviado', `Enviamos um novo código ${onde}.`);
    } catch (error) {
      Alert.alert('Não foi possível reenviar', error instanceof Error ? error.message : 'Tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  function voltarTelefone() {
    setEtapa('telefone');
    setCodigo('');
    setChallengeId('');
    setEmailMascarado('');
  }

  function irParaAba(aba: AbaInferior) {
    if (aba === 'inicio') setTela('home');
    if (aba === 'consultas') setTela('consultas');
    if (aba === 'documentos') setTela('documentos');
    if (aba === 'conta') setTela('perfil');
  }

  async function sair() {
    setReviewId(null);
    setEspecialistasPreview(false);
    await clearSessionToken();
    setPaciente(null);
    setMostrarLogin(!FLUXO_VISITANTE);
    setAgendamentos([]);
    setHistorico([]);
    setDocumentos([]);
    setRenovacoes([]);
    setRenovacaoSelecionada(null);
    setHistoricoSelecionado(null);
    setTela('home');
    setTelefone('');
    setEmail('');
    setCpf('');
    setCodigo('');
    setChallengeId('');
    setEtapa('telefone');
  }

  // Telas empurradas deslizam da direita; abas e início fazem fade. Bordas esquerdas voltam onde é seguro.
  const telaEmpurrada = ['renovacao-nova', 'renovacao', 'web', 'historico-chat', 'nova-consulta', 'finalizacao', 'video-teste'].includes(tela);
  const chaveTela = booting ? 'boot' : !paciente ? (mostrarLogin ? 'login' : webPage ? 'v-web' : consultaVisitante ? 'v-consulta' : 'visitante') : tela;
  const voltarPorGesto = !paciente ? undefined
    : tela === 'renovacao' ? () => { setRenovacaoSelecionada(null); setTela('home'); carregarHome(); }
    : tela === 'web' && webPage ? () => { const eraRenovacao = webPage.title === 'Renovar receita'; setWebPage(null); setTela('home'); if (eraRenovacao) carregarHome(); }
    : undefined;
  const conteudo = (() => {
    if (booting) {
      return <AppSkeleton />;
    }

    if (!paciente && !mostrarLogin && consultaVisitante) {
      const c = consultaVisitante;
      return (
        <NovaConsulta
          key={`visitante-${c.atendimentoId}`}
          paciente={c.titular}
          visitante
          queixaInicial={c.queixa}
          atendimentoInicial={{
            id: c.atendimentoId,
            etapa: c.etapa === 'pagamento' ? 'triagem' : c.etapa,
            nome: c.pacienteNome,
            cpf: c.pacienteCpf,
            tel: c.titular.tel,
            email: c.titular.email,
            data_nascimento: c.pacienteNascimento,
            atendimento_para_terceiro: c.paraTerceiro,
            medico_nome: c.medicoNome || null,
            queixa: c.queixa,
            pagamento_status: 'confirmado',
          }}
          onVoltar={() => setConsultaVisitante(null)}
          onPerfilAtualizado={() => {}}
        />
      );
    }

    if (paciente && reviewAprovado && especialistasPreview) return <EspecialistasPreview permitido={reviewAprovado} onVoltar={()=>setEspecialistasPreview(false)} />;

    // Renovação de receita do visitante: dentro do app, como para quem está logado.
    if (!paciente && !mostrarLogin && webPage) {
      return <InternalWebScreen title={webPage.title} url={webPage.url} onVoltar={() => setWebPage(null)} />;
    }

    if (!paciente && !mostrarLogin) {
      return (
        <Visitante
          onEntrar={() => setMostrarLogin(true)}
          onRenovar={() => setWebPage({ title: 'Renovar receita', url: URL_RENOVACAO })}
          onConsulta={setConsultaVisitante}
        />
      );
    }

    if (!paciente) {
      // Entrar / primeiro acesso: mesma identidade da jornada (faixa verde, folha clara, um botão por tela).
      const tituloLogin = etapa === 'telefone' ? 'Entrar' : etapa === 'dados' ? 'Confirme seus dados' : 'Digite o código';
      const subLogin = etapa === 'telefone'
        ? 'Use o celular das suas consultas.'
        : etapa === 'dados'
          ? 'É seu primeiro acesso neste celular.'
          : canalEnviado === 'whatsapp'
            ? `Enviamos pelo WhatsApp para ${emailMascarado}.`
            : canalEnviado === 'sms'
              ? `Enviamos por SMS para ${emailMascarado}.`
              : `Enviamos 6 dígitos para ${emailMascarado || 'seu e-mail'}.`;
      const opcoesCanal = ([['whatsapp', 'WhatsApp'], ['sms', 'SMS'], ['email', 'E-mail']] as const)
        .filter(([c]) => canais[c])
        .map(([valor, rotulo]) => ({ valor, rotulo }));
      const voltarLogin = etapa === 'telefone' ? (FLUXO_VISITANTE ? () => setMostrarLogin(false) : undefined) : voltarTelefone;
      return (
        <TelaJornada cabecalho={<CabecalhoJornada key={etapa} titulo={tituloLogin} sub={subLogin} onVoltar={voltarLogin} />}>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
            <ScrollView contentContainerStyle={jornada.pad} keyboardShouldPersistTaps="handled">
              {etapa === 'telefone' && (
                <>
                  <Campo rotulo="Celular com DDD" value={telefone} onChangeText={(valor) => setTelefone(formatarTelefone(valor))} placeholder="(98) 99999-9999" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={15} autoFocus returnKeyType="done" onSubmitEditing={continuarComTelefone} />
                  {opcoesCanal.length > 1 ? (
                    <View style={{ marginTop: 18 }}>
                      <Text style={jornada.rotulo}>Receber o código por</Text>
                      <Segmento opcoes={opcoesCanal} valor={canal} onMudar={setCanal} />
                    </View>
                  ) : null}
                  <BotaoPrincipal seta texto="Continuar" carregando={loading} onPress={continuarComTelefone} />
                  <Text style={jornada.nota}>Primeiro acesso? Confirmamos seus dados antes de mostrar seu histórico.</Text>
                </>
              )}

              {etapa === 'dados' && (
                <>
                  <Campo rotulo="CPF do paciente" value={cpf} onChangeText={(valor) => setCpf(formatarCpf(valor))} placeholder="000.000.000-00" keyboardType="number-pad" maxLength={14} autoFocus />
                  <Campo rotulo={emailOpcional ? 'E-mail (opcional)' : 'E-mail'} value={email} onChangeText={setEmail} placeholder="voce@email.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" dica={emailOpcional ? 'Para receber comprovantes. O código vai pelo ' + (canal === 'sms' ? 'SMS.' : 'WhatsApp.') : 'O código de acesso chega por aqui.'} returnKeyType="send" onSubmitEditing={enviarDadosPrimeiroAcesso} />
                  <BotaoPrincipal texto="Enviar código" carregando={loading} onPress={enviarDadosPrimeiroAcesso} />
                  <LinkSecundario texto="Alterar número" onPress={voltarTelefone} />
                </>
              )}

              {etapa === 'codigo' && (
                <>
                  <Campo rotulo="Código de acesso" value={codigo} onChangeText={(valor) => { if (otpEmValidacao.current) return; const n = digits(valor).slice(0, 6); setCodigo(n); if (n.length === 6) void confirmarCodigo(n); }} placeholder="000000" keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} autoFocus style={styles.codigoJornada} />
                  {loading ? <ActivityIndicator color={COR.destaque} /> : null}
                  <View style={styles.loginLinks}>
                    <LinkSecundario texto="Reenviar código" onPress={() => { if (!loading) void reenviarCodigo(); }} />
                    <LinkSecundario texto="Alterar número" onPress={voltarTelefone} />
                  </View>
                  {canalEnviado !== 'email' ? (
                    <View style={styles.loginLinks}>
                      {canais.sms && canalEnviado !== 'sms' ? <LinkSecundario texto="Receber por SMS" onPress={() => { if (!loading) void reenviarCodigo('sms'); }} /> : null}
                      <LinkSecundario texto="Receber por e-mail" onPress={() => { if (!loading) void reenviarCodigo('email'); }} />
                    </View>
                  ) : null}
                </>
              )}
              <Text style={[jornada.nota, { marginTop: 18 }]}>Protegido por sigilo médico.</Text>
            </ScrollView>
          </KeyboardAvoidingView>
        </TelaJornada>
      );
    }

    if (tela === 'finalizacao') {
      return (
        <SafeAreaView style={styles.safe}>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 24, gap: 15 }}>
            <View style={{ width: 58, height: 58, borderRadius: 29, justifyContent: 'center', alignItems: 'center', backgroundColor: '#103f2d' }}>
              <Text style={{ color: '#5fd4a4', fontSize: 31, fontFamily: fw('700') }}>✓</Text>
            </View>
            <Text style={{ fontSize: 29, fontFamily: fw('700'), color: themeColor('#1b1a19', '#f4f4f4') }}>Atendimento finalizado</Text>
            <Text style={{ fontFamily: FONTE.r, color: themeColor('#716e68', '#adaba6'), fontSize: 15, lineHeight: 23 }}>Obrigado por utilizar a ConsultaJá24h. Você pode consultar seu histórico e os documentos disponíveis a qualquer momento.</Text>
            <Pressable onPress={() => { onFecharConclusao?.(); setTela('documentos'); void carregarHome(); }} style={{ backgroundColor: '#12a875', paddingVertical: 16, borderRadius: 14, alignItems: 'center', marginTop: 18 }} accessibilityRole="button">
              <Text style={{ color: '#ffffff', fontFamily: fw('700') }}>Ver meus documentos</Text>
            </Pressable>
            {conclusaoAtendimentoId ? <Pressable onPress={() => { void abrirConversaEncerrada(conclusaoAtendimentoId); }} style={[styles.reviewButton, { marginTop: 0 }]} accessibilityRole="button">
              <Text style={styles.reviewButtonText}>Ver conversa do atendimento</Text>
            </Pressable> : null}
            <Pressable onPress={() => { void abrirAvaliacaoNaLoja('pos_encerramento', conclusaoAtendimentoId ?? undefined).catch(() => Alert.alert('Avaliar o app', 'Não foi possível abrir a loja agora.')); }} style={[styles.reviewButton, { marginTop: 0, backgroundColor: themeColor('#e8f6ee', '#0c2a20') }]} accessibilityRole="link">
              <Text style={[styles.reviewButtonText, { color: themeColor('#16714d', '#5fd4a4') }]}>Avaliar o aplicativo</Text>
            </Pressable>
            <Pressable onPress={() => { onFecharConclusao?.(); setTela('home'); void carregarHome(); }} style={{ paddingVertical: 15, alignItems: 'center' }} accessibilityRole="button">
              <Text style={{ color: themeColor('#1b1a19', '#dfdedd'), fontFamily: fw('700') }}>Voltar ao início</Text>
            </Pressable>
          </ScrollView>
        </SafeAreaView>
      );
    }

    if (tela === 'video-teste' && reviewAprovado) {
      return <VideoTesteTela permitido={reviewAprovado} onVoltar={() => setTela('perfil')} />;
    }

    if (tela === 'perfil') {
      return (
        <View style={{ flex: 1 }}>
          <Perfil paciente={paciente} onVoltar={() => setTela('home')} onSair={sair} />
          {reviewAprovado ? (
            <Pressable onPress={() => setTela('video-teste')} style={{ margin: 12, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#1f9a59', alignItems: 'center' }}>
              <Text style={{ color: '#13764a', fontWeight: '600' }}>Ambiente de testes: vídeo</Text>
            </Pressable>
          ) : null}
          <BarraInferior ativa="conta" onSelecionar={irParaAba} />
        </View>
      );
    }

    if (tela === 'nova-consulta') {
      return <NovaConsulta paciente={paciente} atendimentoInicial={retomarAtendimento} queixaInicial={queixaHome} onVoltar={() => { setRetomarAtendimento(null); setQueixaHome(''); setTela('home'); carregarHome(); }} onPerfilAtualizado={setPaciente} />;
    }

    if (tela === 'documentos') {
      return (
        <View style={{ flex: 1 }}>
          <DocumentosPaciente documentos={documentos} onVoltar={() => setTela('home')} onAbrirConsulta={(id) => {
            const item = historico.find((h) => h.id === id) || null;
            if (item) { setHistoricoOrigem('documentos'); setHistoricoSelecionado(item); setTela('historico-chat'); }
          }} />
          <BarraInferior ativa="documentos" onSelecionar={irParaAba} />
        </View>
      );
    }

    if (tela === 'renovacao') {
      return <RenovacaoAcompanhamento renovacao={renovacaoSelecionada} onVoltar={() => { setRenovacaoSelecionada(null); setTela('home'); carregarHome(); }} onAtualizar={async () => { if (!renovacaoSelecionada?.id) return; const data = await carregarRenovacaoPaciente(renovacaoSelecionada.id); setRenovacaoSelecionada(data.renovacao); await carregarHome(); }} />;
    }

    if (tela === 'renovacao-nova' && paciente) {
      return <RenovacaoNova paciente={paciente} renovacoes={renovacoes} onFechar={() => { setTela('home'); carregarHome(); }} onConcluida={(id) => {
        setTela('renovacao');
        carregarRenovacaoPaciente(id).then((data) => setRenovacaoSelecionada(data.renovacao)).catch(() => setTela('home'));
        carregarHome();
      }} />;
    }

    if (tela === 'web' && webPage) {
      return <InternalWebScreen title={webPage.title} url={webPage.url} onVoltar={() => { const eraRenovacao = webPage.title === 'Renovar receita'; setWebPage(null); setTela('home'); if (eraRenovacao) carregarHome(); }} />;
    }

    if (tela === 'consultas') {
      return (
        <View style={{ flex: 1 }}>
          <ConsultasPaciente
            historico={historico}
            atendimentoEmAndamento={atendimentoEmAndamento}
            onRetomar={(item) => { setRetomarAtendimento(item); setTela('nova-consulta'); }}
            onAbrir={(item) => { setHistoricoOrigem('consultas'); setHistoricoSelecionado(item); setTela('historico-chat'); }}
          />
          <BarraInferior ativa="consultas" onSelecionar={irParaAba} />
        </View>
      );
    }

    if (tela === 'historico-chat' && historicoSelecionado) {
      return (
        <HistoricoChatPage
          key={historicoSelecionado.id}
          item={historicoSelecionado}
          onVoltar={() => { setTela(historicoOrigem === 'documentos' ? 'documentos' : historicoOrigem === 'consultas' ? 'consultas' : 'home'); setHistoricoSelecionado(null); }}
        />
      );
    }

    return (
      <PacienteHome
        paciente={paciente}
        agendamentos={agendamentos}
        historico={historico}
        atendimentoEmAndamento={atendimentoEmAndamento}
        documentos={documentos}
        renovacoes={renovacoes}
        loading={homeLoading}
        initialScrollOffset={homeScrollOffsetRef.current}
        onScrollOffset={(y) => { homeScrollOffsetRef.current = y; }}
        mostrarTudo={mostrarHistoricoCompleto}
        onMostrarTudo={() => setMostrarHistoricoCompleto((valor) => !valor)}
        onAtualizar={carregarHome}
        onPerfil={() => setTela('perfil')}
        onNovaConsulta={(texto?: string) => { setRetomarAtendimento(null); setQueixaHome(texto || ''); setTela('nova-consulta'); }}
        onRetomarAtendimento={(item) => { setRetomarAtendimento(item); setTela('nova-consulta'); }}
        onDocumentos={() => setTela('documentos')}
        onRenovacao={() => setTela('renovacao-nova')}
        reviewEspecialistas={reviewAprovado}
        onEspecialistas={() => { if (reviewAprovado) setEspecialistasPreview(true); }}
        onAbrirRenovacao={(item) => { setRenovacaoSelecionada(item); setTela('renovacao'); }}
        onAbrirAtendimento={(item) => { setHistoricoOrigem('home'); setHistoricoSelecionado(item); setTela('historico-chat'); }}
        onAba={irParaAba}
      />
    );
  })();
  return <Transicao chave={chaveTela} tipo={(telaEmpurrada && !!paciente) || chaveTela === 'v-web' || chaveTela === 'v-consulta' ? 'empurrar' : 'fade'} onDeslizarVoltar={voltarPorGesto}>{conteudo}</Transicao>;
}

function PacienteHome({ reviewEspecialistas, paciente, agendamentos, historico, atendimentoEmAndamento, documentos, renovacoes, loading, initialScrollOffset, onScrollOffset, mostrarTudo, onMostrarTudo, onAtualizar, onPerfil, onNovaConsulta, onRetomarAtendimento, onDocumentos, onRenovacao, onEspecialistas, onAbrirRenovacao, onAbrirAtendimento, onAba }: {
  reviewEspecialistas: boolean;
  paciente: Paciente;
  agendamentos: Agendamento[];
  historico: AtendimentoHistorico[];
  atendimentoEmAndamento: AtendimentoEmAndamento | null;
  documentos: DocumentoPaciente[];
  renovacoes: RenovacaoPaciente[];
  loading: boolean;
  initialScrollOffset: number;
  onScrollOffset: (y: number) => void;
  mostrarTudo: boolean;
  onMostrarTudo: () => void;
  onAtualizar: () => void;
  onPerfil: () => void;
  onNovaConsulta: (queixa?: string) => void;
  onRetomarAtendimento: (item: AtendimentoEmAndamento) => void;
  onDocumentos: () => void;
  onRenovacao: () => void;
  onEspecialistas: () => void;
  onAbrirRenovacao: (item: RenovacaoPaciente) => void;
  onAbrirAtendimento: (item: AtendimentoHistorico) => void;
  onAba: (aba: AbaInferior) => void;
}) {
  const nomeExibicao = String(paciente.nome || '').trim();
  const nomeValido = nomeExibicao && !/^(paciente|paciente whatsapp|-)$/i.test(nomeExibicao);
  const primeiroNome = nomeValido ? nomeExibicao.split(/\s+/)[0] : '';
  const historicoConsultas = historico.filter((item) => !String(item.tipo || '').toLowerCase().startsWith('renovacao_'));
  const atendimentoAtivoHistorico = historicoConsultas.find((item) => String(item.status || '').trim().toLowerCase() === 'assumido');
  const atendimentoAtivo = atendimentoEmAndamento || atendimentoAtivoHistorico || null;
  const historicoFinalizados = historicoConsultas.filter((item) => atendimentoConcluido(item.status));
  const ultimo = historicoFinalizados[0] || null;
  const itensHistorico = mostrarTudo ? historicoFinalizados : historicoFinalizados.slice(0, 4);
  const renovacaoAtual = renovacoes.find((item) => String(item.pagamento_status || '').toLowerCase() === 'confirmado') || null;
  const proximos = useMemo(
    () => agendamentos.filter((item) => new Date(item.horario_agendado).getTime() >= Date.now()).slice(0, 2),
    [agendamentos],
  );

  const [queixaRascunho, setQueixaRascunho] = useState('');
  const queixaPronta = queixaRascunho.trim().length >= 5;

  // Pedido único de permissão para avisos e lembretes (novos e antigos). Não bloqueia nada.
  const [avisosOrigem, setAvisosOrigem] = useState<OrigemConsentimento | null>(null);
  const [avisosResposta, setAvisosResposta] = useState<'aceito' | null>(null);
  useEffect(() => {
    if (loading || atendimentoAtivo || !historicoFinalizados.length) return;
    let ativo = true;
    void deveMostrarConsentimento(paciente.id, historicoFinalizados.length, false).then((mostrar) => {
      if (!ativo || !mostrar) return;
      const dataUltima = Date.parse(historicoFinalizados[0]?.criado_em || '');
      const origem: OrigemConsentimento = Number.isFinite(dataUltima) && Date.now() - dataUltima <= 7 * 24 * 60 * 60 * 1000 ? 'pos_encerramento' : 'paciente_antigo';
      setAvisosOrigem(origem);
      registrarCartaoExibido(origem);
    });
    return () => { ativo = false; };
  }, [paciente.id, loading, !!atendimentoAtivo, historicoFinalizados.length]);
  function responderAvisos(aceitou: boolean) {
    const origem = avisosOrigem;
    if (!origem) return;
    if (aceitou) {
      setAvisosResposta('aceito');
      void aceitarAvisos(paciente.id, origem);
      setTimeout(() => setAvisosOrigem(null), 1800);
    } else {
      setAvisosOrigem(null);
      void dispensarAvisos(paciente.id, origem);
    }
  }
  function enviarQueixa() {
    if (!queixaPronta) {
      onNovaConsulta(queixaRascunho.trim());
      return;
    }
    const texto = queixaRascunho.trim();
    setQueixaRascunho('');
    onNovaConsulta(texto);
  }
  const hora = new Date().getHours();
  const saudacao = hora < 5 ? 'Boa noite' : hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';

  return (
    <View style={styles.homeRoot}>
    <StatusBar barStyle="light-content" />
    <View style={styles.homeStatusBand} pointerEvents="none" />
    <SafeAreaView style={styles.homeSafe}>
      <ScrollView
        contentContainerStyle={styles.homeScroll}
        showsVerticalScrollIndicator={false}
        contentOffset={{ x: 0, y: initialScrollOffset }}
        onScroll={(event) => onScrollOffset(event.nativeEvent.contentOffset.y)}
        scrollEventThrottle={32}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={onAtualizar} tintColor="#12a875" colors={["#12a875"]} />}
      >
        <View style={styles.homeHead}>
          <View style={styles.homeHeadOverscroll} pointerEvents="none" />
          <View style={[styles.topbar, { marginBottom: 4 }]}>
            <View>
              <Text style={styles.homeHello}>{primeiroNome ? `Olá, ${primeiroNome}` : 'Olá!'}</Text>
              {historicoFinalizados.length > 0 ? (
                <Pressable onPress={() => { void abrirAvaliacaoNaLoja().catch(() => Alert.alert('Avaliar o app', 'Não foi possível abrir a loja agora.')); }} hitSlop={8} accessibilityRole="link" style={styles.rateLink}>
                  <Text style={styles.rateLinkText}>★ Avaliar o app</Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.topActions}>
              <ThemeToggle />
              <Pressable onPress={onPerfil} style={styles.brandAvatar} accessibilityLabel="Abrir conta">
                <Text style={styles.brandAvatarText}>{primeiroNome.slice(0, 1).toUpperCase()}</Text>
              </Pressable>
            </View>
          </View>

          {atendimentoAtivo ? (
            <Pressable onPress={() => atendimentoEmAndamento ? onRetomarAtendimento(atendimentoEmAndamento) : onAbrirAtendimento(atendimentoAtivo as AtendimentoHistorico)} style={({ pressed }) => [styles.headActive, pressed && styles.primaryPressed]}>
              <View style={styles.liveRow}><View style={styles.heroLiveDot} /><Text style={styles.headActiveEyebrow}>Atendimento em andamento</Text></View>
              <Text style={styles.headActiveText}>{atendimentoEmAndamento?.etapa === 'pagamento' ? 'Seu pagamento ainda precisa ser concluído.' : atendimentoEmAndamento?.etapa === 'triagem' ? 'Pagamento confirmado. Continue sua triagem.' : atendimentoEmAndamento?.etapa === 'fila' ? 'Triagem concluída. Acompanhe o atendimento.' : atendimentoAtivo.medico_nome ? 'Voltar para a conversa com ' + atendimentoAtivo.medico_nome + '.' : 'Retome de onde você parou.'}</Text>
              <View style={styles.headActiveButton}><Text style={styles.headActiveButtonText}>Continuar atendimento</Text></View>
            </Pressable>
          ) : null}
          {atendimentoAtivo && isContaTeste(paciente.tel) ? (
            <Pressable onPress={() => confirmarEncerrarTeste(onAtualizar)} hitSlop={8} style={styles.testeLink}>
              <Text style={styles.testeLinkText}>Encerrar teste e voltar ao início</Text>
            </Pressable>
          ) : null}
          {atendimentoAtivo ? null : (
            <>
              <View style={styles.bubbleRow}>
                <View style={styles.bubbleAvatar}><Text style={styles.bubbleAvatarText}>Já</Text></View>
                <View style={styles.bubble}>
                  <TypingText style={styles.bubbleText} text="Oi! Estou aqui para ajudar. O que você está sentindo hoje?" />
                </View>
              </View>
              <View style={styles.composer}>
                <TextInput
                  value={queixaRascunho}
                  onChangeText={setQueixaRascunho}
                  placeholder="Descreva seus sintomas"
                  placeholderTextColor="#5E6B65"
                  style={styles.composerInput}
                  multiline
                  numberOfLines={1}
                  maxLength={1200}
                />
                {VARIANTE_CTA === 'B' ? (
                  <Pressable onPress={enviarQueixa} style={({ pressed }) => [styles.composerPill, pressed && styles.primaryPressed]} accessibilityRole="button" accessibilityLabel="Começar consulta">
                    <View style={styles.composerPillInner}>
                      <Text style={styles.composerPillText}>Consultar</Text>
                      <SetaChamativa ativa={!queixaRascunho} />
                    </View>
                  </Pressable>
                ) : (
                  <Pressable onPress={enviarQueixa} style={({ pressed }) => [styles.composerSend, !queixaPronta && styles.composerSendOff, pressed && styles.primaryPressed]} accessibilityRole="button" accessibilityLabel="Começar consulta">
                    <IconEnviar color="#ffffff" size={20} />
                  </Pressable>
                )}
              </View>
              {VARIANTE_CTA === 'A' ? (
                <Pressable onPress={enviarQueixa} style={({ pressed }) => [styles.headCtaA, pressed && styles.primaryPressed]} accessibilityRole="button">
                  <Text style={styles.headCtaAText}>Falar com um médico agora</Text>
                </Pressable>
              ) : VARIANTE_CTA === 'C' ? (
                <Pressable onPress={enviarQueixa} style={({ pressed }) => [styles.headCtaC, pressed && styles.primaryPressed]} accessibilityRole="button">
                  <Text style={styles.headCtaCText}>Falar com um médico agora</Text>
                </Pressable>
              ) : null}
              <View style={styles.headNoteRow}>
                <Text style={styles.headNote}><Text style={styles.headNoteStrong}>R$ 49,90</Text> sem mensalidade</Text>
                <Pressable onPress={() => onNovaConsulta()} hitSlop={8}><Text style={styles.headNoteLink}>É para outra pessoa?</Text></Pressable>
              </View>
            </>
          )}
        </View>

        <View style={styles.homeBody}>
          <View style={styles.sheetHandle} />
          {avisosOrigem ? (
            <View style={[styles.docCard, styles.avisosCard]}>
              <Text style={styles.lineTitle}>{avisosResposta === 'aceito' ? 'Pronto, avisos ativados' : 'Quer receber avisos da ConsultaJá24h?'}</Text>
              <Text style={styles.lineText}>{avisosResposta === 'aceito' ? 'Você pode desligar quando quiser em Meu perfil.' : 'Lembretes e novidades do app. Você pode desligar quando quiser.'}</Text>
              {avisosResposta === 'aceito' ? null : (
                <View style={styles.avisosAcoes}>
                  <Pressable onPress={() => responderAvisos(false)} hitSlop={8} accessibilityRole="button" style={styles.avisosAgoraNao}>
                    <Text style={styles.avisosAgoraNaoText}>Agora não</Text>
                  </Pressable>
                  <Pressable onPress={() => responderAvisos(true)} accessibilityRole="button" style={({ pressed }) => [styles.renewButton, pressed && styles.primaryPressed]}>
                    <Text style={styles.renewButtonText}>Sim, quero</Text>
                  </Pressable>
                </View>
              )}
            </View>
          ) : null}
          <Pressable onPress={onRenovacao} style={({ pressed }) => [styles.renewBand, pressed && styles.primaryPressed]} accessibilityRole="button" accessibilityLabel="Renovar receita de medicamento de uso contínuo">
            <FadeMenta />
            <View style={styles.renewIconWrap}><IconReceita color={styles.lineIconColor.color as string} size={22} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.renewTitle}>Sua receita acabou?</Text>
              <Text style={styles.renewText}>Renove a receita do remédio de uso contínuo, com avaliação médica online.</Text>
            </View>
            <View style={styles.renewButton}><Text style={styles.renewButtonText}>Renovar</Text></View>
          </Pressable>
          {!reviewEspecialistas && <EspecialidadesEmBreve />}
          {reviewEspecialistas && (
            <Pressable onPress={onEspecialistas} accessibilityRole="button" accessibilityLabel="Explorar especialistas por chat ou vídeo, ambiente de demonstração" style={({ pressed }) => [styles.renewBand, pressed && [styles.primaryPressed, { transform: [{ scale: .99 }] }]]}>
              <FadeMenta />
              <View style={{ flex: 1 }}>
                <View style={styles.specialistBadge}>
                  <IconVideoRealce color={styles.specialistBadgeText.color as string} size={14}/>
                  <Text style={styles.specialistBadgeText}>Chat ou vídeo</Text>
                </View>
                <Text style={styles.renewTitle}>Precisa de um especialista?</Text>
                <Text style={styles.renewText}>Cardiologia, Psiquiatria e mais</Text>
              </View>
              <View style={[styles.renewButton, { maxWidth: 132, paddingHorizontal: 12 }]}>
                <Text style={[styles.renewButtonText, { fontSize: 13, textAlign: 'center' }]}>Explorar</Text>
              </View>
            </Pressable>
          )}
          <Pressable onPress={onDocumentos} style={({ pressed }) => [styles.lineRow, styles.docCard, pressed && styles.homeServiceRowPressed]}>
            <IconPasta color={styles.lineIconColor.color as string} size={22} />
            <View style={{ flex: 1 }}>
              <Text style={styles.lineTitle}>Meus documentos</Text>
              <Text style={styles.lineText}>Receitas, atestados e pedidos</Text>
            </View>
            {documentos.length ? <View style={styles.lineCount}><Text style={styles.lineCountText}>{documentos.length}</Text></View> : null}
            <IconSeta />
          </Pressable>

        {renovacaoAtual ? (
          <Pressable onPress={() => onAbrirRenovacao(renovacaoAtual)} style={({ pressed }) => [styles.renewalStatusCard, pressed && styles.quickCardPressed]}>
            <View style={styles.renewalStatusTop}>
              <Text style={styles.renewalStatusKicker}>RENOVAÇÃO DE RECEITA</Text>
              <View style={[styles.renewalStatusPill, renovacaoAtual.etapa === 'pronta' && styles.renewalStatusPillReady]}>
                <Text style={[styles.renewalStatusPillText, renovacaoAtual.etapa === 'pronta' && styles.renewalStatusPillTextReady]}>
                  {renovacaoAtual.etapa === 'pronta' ? 'RECEITA PRONTA' : renovacaoAtual.etapa === 'enviada' ? 'ENVIADA' : 'EM ANÁLISE'}
                </Text>
              </View>
            </View>
            <Text style={styles.renewalStatusTitle}>{renovacaoAtual.tipo === 'renovacao_fisica' ? 'Receita física' : 'Receita digital'}</Text>
            <Text style={styles.renewalStatusText}>{renovacaoAtual.etapa === 'pronta' ? 'Seu documento já está disponível no app.' : renovacaoAtual.etapa === 'enviada' ? 'A receita foi enviada. Toque para acompanhar.' : 'Sua solicitação foi recebida e está sendo analisada.'}</Text>
            <Text style={styles.renewalStatusAction}>{renovacaoAtual.etapa === 'pronta' ? 'Ver receita' : 'Acompanhar solicitação'} ›</Text>
          </Pressable>
        ) : null}

        {ultimo && (
          <>
            <SectionHeader title="Último atendimento" />
            <Pressable onPress={() => onAbrirAtendimento(ultimo)} style={styles.lastCard}>
              <View style={styles.lastTop}>
                <View style={styles.datePill}><Text style={styles.datePillText}>{formatarData(ultimo.criado_em)}</Text></View>
                <Text style={styles.statusText}>{formatarStatus(ultimo.status)}</Text>
              </View>
              <Text style={styles.lastDoctor}>{ultimo.medico_nome || 'Consulta médica'}</Text>
              <Text style={styles.lastSummary}>{resumirTexto(ultimo.triagem)}</Text>
              <Text style={styles.openHistoryHint}>Ver conversa e documentos ›</Text>
            </Pressable>
          </>
        )}

        <SectionHeader title="Meus atendimentos" action={historicoFinalizados.length > 4 ? (mostrarTudo ? 'Ver menos' : 'Ver todos') : undefined} onAction={onMostrarTudo} />
        {loading && historicoFinalizados.length === 0 ? (
          <HomeHistorySkeleton />
        ) : itensHistorico.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.historyCarousel} snapToInterval={286} decelerationRate="fast">
            {itensHistorico.map((item) => (
              <Pressable key={String(item.id)} onPress={() => onAbrirAtendimento(item)} style={[styles.historyCard, styles.historyCardHorizontal]}>
                <View style={styles.historyLine}><View style={styles.timelineDot} /><View style={styles.historyBody}>
                  <Text style={styles.historyTitle}>{item.medico_nome || 'Atendimento médico'}</Text>
                  <Text style={styles.historyMeta}>{formatarData(item.criado_em)}</Text>
                  <Text style={styles.historyText}>{resumirTexto(item.triagem, 105)}</Text>
                  <Text style={styles.historyOpen}>Abrir conversa ›</Text>
                </View></View>
              </Pressable>
            ))}
          </ScrollView>
        ) : (
          <EmptyCard title="Seu histórico aparecerá aqui" text="Os atendimentos vinculados ao seu cadastro ficam organizados no app." />
        )}

        {proximos.length > 0 && (
          <>
            <SectionHeader title="Próximos atendimentos" />
            {proximos.map((item) => (
              <View key={String(item.id)} style={styles.appointmentCard}>
                <Text style={styles.appointmentName}>{item.profissional_nome || item.psicologo_nome || 'Profissional'}</Text>
                <Text style={styles.appointmentMeta}>{new Date(item.horario_agendado).toLocaleString('pt-BR')}</Text>
              </View>
            ))}
          </>
        )}

        </View>

      </ScrollView>
    </SafeAreaView>
    <BarraInferior ativa="inicio" onSelecionar={onAba} />
    </View>
  );
}

function HistoricoChatPage({ item, onVoltar }: { item: AtendimentoHistorico; onVoltar: () => void }) {
  const motion = usePageSlide(onVoltar);
  return (
    <Animated.View style={motion.style} {...motion.panHandlers}>
      <ChatPaciente
        atendimentoId={item.id}
        medicoNome={item.medico_nome || item.profissional_nome}
        somenteLeitura={String(item.status || '').trim().toLowerCase() !== 'assumido'}
        avaliavel={atendimentoConcluido(item.status)}
        onVoltar={motion.close}
      />
    </Animated.View>
  );
}

function RenovacaoAcompanhamento({ renovacao, onVoltar, onAtualizar }: { renovacao: RenovacaoPaciente | null; onVoltar: () => void; onAtualizar: () => Promise<void> | void }) {
  const motion = usePageSlide(onVoltar);
  const [docAberto, setDocAberto] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  async function atualizar() {
    setRefreshing(true);
    try { await onAtualizar(); } finally { setRefreshing(false); }
  }

  const pronta = renovacao?.etapa === 'pronta' || renovacao?.etapa === 'enviada';
  const fisica = renovacao?.tipo === 'renovacao_fisica';

  return (
    <Animated.View style={motion.style} {...motion.panHandlers}>
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.pageWrap} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={atualizar} tintColor="#12a875" colors={["#12a875"]} />}>
          <PageHeader title="Renovação de receita" onVoltar={motion.close} />
          {!renovacao ? (
            <View style={styles.renewalLoading}><ActivityIndicator color="#12a875" /><Text style={styles.renewalLoadingText}>Carregando solicitação...</Text></View>
          ) : (
            <>
              <View style={styles.renewalHero}>
                <Text style={styles.renewalHeroKicker}>{fisica ? 'RECEITA FÍSICA' : 'RECEITA DIGITAL'}</Text>
                <Text style={styles.renewalHeroTitle}>{renovacao.etapa === 'pronta' ? 'Sua receita está pronta' : renovacao.etapa === 'enviada' ? 'Sua receita foi enviada' : 'Sua solicitação está em análise'}</Text>
                <Text style={styles.renewalHeroText}>{renovacao.etapa === 'pronta' ? 'O documento já pode ser aberto, salvo ou compartilhado pelo app.' : renovacao.etapa === 'enviada' ? 'A emissão foi concluída e o envio já foi realizado.' : 'Assim que a emissão for concluída, o documento aparecerá aqui automaticamente.'}</Text>
              </View>

              <View style={styles.renewalTimeline}>
                <RenewalStep done title="Pagamento confirmado" />
                <RenewalStep done={pronta} active={!pronta} title="Análise e emissão" />
                <RenewalStep done={pronta} active={renovacao.etapa === 'pronta'} title={fisica ? 'Receita emitida' : 'Receita disponível'} />
                {fisica ? <RenewalStep done={renovacao.etapa === 'enviada'} active={renovacao.etapa === 'enviada'} title="Envio" last /> : null}
              </View>

              {renovacao.receita_url ? (
                <Pressable onPress={() => setDocAberto(true)} style={({ pressed }) => [styles.renewalDocumentCard, pressed && styles.quickCardPressed]}>
                  <View style={styles.documentPdf}><Text style={styles.documentPdfText}>PDF</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.renewalDocumentTitle}>{renovacao.receita_nome || 'Receita médica.pdf'}</Text>
                    <Text style={styles.renewalDocumentText}>Abrir receita no app</Text>
                  </View>
                  <Text style={styles.chevron}>›</Text>
                </Pressable>
              ) : null}

              {fisica && renovacao.rastreio ? (
                <View style={styles.renewalTracking}>
                  <Text style={styles.renewalTrackingLabel}>CÓDIGO DE RASTREIO</Text>
                  <Text style={styles.renewalTrackingCode}>{renovacao.rastreio}</Text>
                </View>
              ) : null}

              <Text style={styles.renewalUpdatedHint}>Puxe a tela para baixo para atualizar o status.</Text>
            </>
          )}
        </ScrollView>
        <DocumentViewer visible={docAberto} url={renovacao?.receita_url} name={renovacao?.receita_nome || 'Receita médica.pdf'} type="pdf" onClose={() => setDocAberto(false)} />
      </SafeAreaView>
    </Animated.View>
  );
}

function RenewalStep({ title, done, active, last }: { title: string; done?: boolean; active?: boolean; last?: boolean }) {
  return <View style={[styles.renewalStep, last && { marginBottom: 0 }]}>
    <View style={styles.renewalStepRail}>
      <View style={[styles.renewalStepDot, done && styles.renewalStepDotDone, active && styles.renewalStepDotActive]}>{done ? <Text style={styles.renewalStepCheck}>✓</Text> : null}</View>
      {!last ? <View style={[styles.renewalStepLine, done && styles.renewalStepLineDone]} /> : null}
    </View>
    <Text style={[styles.renewalStepText, (done || active) && styles.renewalStepTextActive]}>{title}</Text>
  </View>;
}

function ConsultasPaciente({ historico, atendimentoEmAndamento, onRetomar, onAbrir }: {
  historico: AtendimentoHistorico[];
  atendimentoEmAndamento: AtendimentoEmAndamento | null;
  onRetomar: (item: AtendimentoEmAndamento) => void;
  onAbrir: (item: AtendimentoHistorico) => void;
}) {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        <Text style={styles.consultasTitulo}>Consultas</Text>
        {atendimentoEmAndamento ? (
          <Pressable onPress={() => onRetomar(atendimentoEmAndamento)} style={({ pressed }) => [styles.consultaAtiva, pressed && styles.primaryPressed]}>
            <Text style={styles.consultaAtivaRotulo}>Em andamento</Text>
            <Text style={styles.consultaAtivaTexto}>Continuar atendimento</Text>
          </Pressable>
        ) : null}
        {historico.length === 0 ? (
          <Text style={styles.consultasVazio}>Suas consultas aparecem aqui depois do primeiro atendimento.</Text>
        ) : historico.map((item) => (
          <Pressable key={item.id} onPress={() => onAbrir(item)} style={({ pressed }) => [styles.lineRow, styles.docCard, pressed && styles.homeServiceRowPressed]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.lineTitle}>{item.medico_nome ? 'Consulta com ' + item.medico_nome : 'Consulta médica'}</Text>
              <Text style={styles.lineText}>{formatarData(item.criado_em) || 'Atendimento'}</Text>
            </View>
            <IconSeta />
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function DocumentosPaciente({ documentos, onVoltar, onAbrirConsulta }: {
  documentos: DocumentoPaciente[];
  onVoltar: () => void;
  onAbrirConsulta: (atendimentoId: number) => void;
}) {
  const [docAberto, setDocAberto] = useState<DocumentoPaciente | null>(null);
  const motion = usePageSlide(onVoltar);

  return (
    <Animated.View style={motion.style} {...motion.panHandlers}>
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.pageWrap}>
        <PageHeader title="Meus documentos" onVoltar={motion.close} />
        <Text style={styles.pageLead}>Documentos recebidos nas suas consultas ficam disponíveis aqui e também dentro da conversa original.</Text>
        {documentos.length ? documentos.map((doc) => (
          <View key={String(doc.id)} style={styles.documentItem}>
            <Pressable onPress={() => setDocAberto(doc)} style={styles.documentMain}>
              <View style={styles.documentPdf}><Text style={styles.documentPdfText}>PDF</Text></View>
              <View style={styles.documentInfo}>
                <Text style={styles.documentName} numberOfLines={2}>{doc.arquivo_nome || 'Documento médico.pdf'}</Text>
                <Text style={styles.documentMeta}>{doc.profissional_nome || 'Profissional da ConsultaJá24h'} · {formatarData(doc.criado_em)}</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
            <Pressable onPress={() => onAbrirConsulta(doc.atendimento_id)} style={styles.documentConsultButton}>
              <Text style={styles.documentConsultText}>Ver consulta original</Text>
            </Pressable>
          </View>
        )) : (
          <EmptyCard title="Nenhum documento ainda" text="Quando um profissional enviar um PDF pelo atendimento, ele aparecerá automaticamente aqui." />
        )}
      </ScrollView>
      <DocumentViewer
        visible={!!docAberto}
        url={docAberto?.arquivo_url}
        name={docAberto?.arquivo_nome}
        type="pdf"
        onClose={() => setDocAberto(null)}
      />
    </SafeAreaView>
    </Animated.View>
  );
}

function Perfil({ paciente, onVoltar, onSair }: { paciente: Paciente; onVoltar: () => void; onSair: () => void }) {
  const primeiroNome = paciente.nome?.split(' ')[0] || 'Paciente';
  const motion = usePageSlide(onVoltar);
  const [excluindoConta, setExcluindoConta] = useState(false);

  function confirmarExclusaoConta() {
    if (excluindoConta) return;
    Alert.alert(
      'Excluir minha conta',
      'Ao confirmar, sua solicitação de exclusão será registrada. Alguns dados médicos e documentos podem precisar ser preservados pelo prazo legal aplicável.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Solicitar exclusão',
          style: 'destructive',
          onPress: async () => {
            setExcluindoConta(true);
            try {
              await solicitarExclusaoConta();
              Alert.alert(
                'Solicitação registrada',
                'Recebemos seu pedido de exclusão da conta. Dados sujeitos a obrigação legal de guarda poderão ser preservados pelo prazo aplicável.',
                [{ text: 'OK', onPress: onSair }],
              );
            } catch (error) {
              Alert.alert('Não foi possível solicitar a exclusão', error instanceof Error ? error.message : 'Tente novamente em alguns instantes.');
            } finally {
              setExcluindoConta(false);
            }
          },
        },
      ],
    );
  }

  const [marketing, setMarketing] = useState<boolean|null>(null);
  const [marketingReady, setMarketingReady] = useState(false);
  useEffect(() => {
    let ativo = true;
    carregarPushMarketing().then(r => { if (ativo) { setMarketing(r.autorizado); setMarketingReady(true); } }).catch(() => {});
    return () => { ativo = false; };
  }, []);
  async function alterarMarketing() {
    if (!marketingReady) return;
    setMarketingReady(false);
    try { const r = await salvarPushMarketing(marketing !== true); setMarketing(r.autorizado); }
    catch { Alert.alert('Notificações', 'Não foi possível salvar. Tente novamente.'); }
    finally { setMarketingReady(true); }
  }
  return (
    <Animated.View style={motion.style} {...motion.panHandlers}>
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.pageWrap}>
        <PageHeader title="Meu perfil" onVoltar={motion.close} />
        <View style={styles.profileHero}>
          <View style={styles.profileAvatar}><Text style={styles.profileAvatarText}>{primeiroNome.slice(0, 1).toUpperCase()}</Text></View>
          <Text style={styles.profileName}>{paciente.nome}</Text>
          <Text style={styles.profileHint}>Dados usados para identificar você nos seus atendimentos.</Text>
        </View>

        <Text style={styles.profileSection}>Seus dados</Text>
        <View style={styles.profileCard}>
          <InfoRow label="Celular" value={mascararTelefone(paciente.tel)} />
          <InfoRow label="CPF" value={mascararCpf(paciente.cpf)} />
          <InfoRow label="E-mail" value={mascararEmail(paciente.email)} last />
        </View>

        <Text style={styles.profileSection}>Ajuda e preferências</Text>
        <View style={styles.profileList}>
          <Pressable onPress={abrirSuporte} style={({ pressed }) => [styles.profileRow, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel="Falar com o suporte">
            <View style={{ flex: 1 }}>
              <Text style={styles.profileRowTitle}>Suporte</Text>
              <Text style={styles.profileRowText}>Fale com a equipe da ConsultaJá24h</Text>
            </View>
            <Text style={styles.supportArrow}>›</Text>
          </Pressable>
          <View style={styles.profileRowDivider} />
          <View style={styles.profileRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.profileRowTitle}>Novidades e ofertas</Text>
              <Text style={styles.profileRowText}>Notificações promocionais opcionais. Avisos do atendimento continuam ativos.</Text>
            </View>
            <Switch
              value={marketing === true}
              disabled={!marketingReady}
              onValueChange={() => void alterarMarketing()}
              trackColor={{ false: themeColor('#d6d5d2', '#343330'), true: '#12a875' }}
              accessibilityLabel="Receber notificações promocionais"
            />
          </View>
          <View style={styles.profileRowDivider} />
          <Pressable onPress={() => { void abrirAvaliacaoNaLoja().catch(() => Alert.alert('Avaliar aplicativo', 'Não foi possível abrir a loja neste momento.')); }} style={({ pressed }) => [styles.profileRow, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel="Avaliar nosso aplicativo">
            <View style={{ flex: 1 }}>
              <Text style={styles.profileRowTitle}>Avaliar o aplicativo</Text>
              <Text style={styles.profileRowText}>Sua avaliação ajuda outros pacientes</Text>
            </View>
            <Text style={styles.supportArrow}>›</Text>
          </Pressable>
        </View>

        <Text style={styles.profileFootnote}>Seus dados clínicos e documentos ficam vinculados ao paciente, não ao titular do cartão usado no pagamento.</Text>

        <Pressable onPress={onSair} style={({ pressed }) => [styles.profileLogout, pressed && { opacity: 0.7 }]} accessibilityRole="button">
          <Text style={styles.profileLogoutText}>Sair da conta</Text>
        </Pressable>
        <Pressable onPress={confirmarExclusaoConta} disabled={excluindoConta} style={styles.profileDelete} accessibilityRole="button" accessibilityLabel="Excluir minha conta">
          <Text style={styles.profileDeleteText}>{excluindoConta ? 'Enviando solicitação...' : 'Excluir minha conta'}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
    </Animated.View>
  );
}

function NovaConsulta({ paciente, atendimentoInicial, queixaInicial, onVoltar, onPerfilAtualizado, visitante = false }: { paciente: Paciente; atendimentoInicial?: AtendimentoEmAndamento | null; queixaInicial?: string; onVoltar: () => void; onPerfilAtualizado: (paciente: Paciente) => void; visitante?: boolean }) {
  const [para, setPara] = useState<AtendimentoPara>('mim');
  const [etapaConsulta, setEtapaConsulta] = useState<EtapaConsulta>('dados');
  const [pagamentoRecuperado, setPagamentoRecuperado] = useState<AtendimentoEmAndamento | null>(atendimentoInicial || null);
  const [nomeOutro, setNomeOutro] = useState('');
  const [cpfOutro, setCpfOutro] = useState('');
  const [nascimentoOutro, setNascimentoOutro] = useState('');
  const [nomeProprio, setNomeProprio] = useState(() => {
    const atual = String(paciente.nome || '').trim();
    return /^(paciente|paciente whatsapp|-)$/i.test(atual) ? '' : atual;
  });
  const [nascimentoProprio, setNascimentoProprio] = useState(() => {
    const atual = String(paciente.data_nascimento || '').trim();
    const iso = atual.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return iso ? iso[3] + '/' + iso[2] + '/' + iso[1] : atual;
  });
  const [salvandoPerfil, setSalvandoPerfil] = useState(false);
  const [queixa, setQueixa] = useState(() => (atendimentoInicial ? '' : String(queixaInicial || '')));
  const avancouDaHome = useRef(false);
  const [triageMessages, setTriageMessages] = useState<TriageMessage[]>([]);
  const [perguntaAtual, setPerguntaAtual] = useState('');
  const [respostaTriagem, setRespostaTriagem] = useState('');
  const [triagemResumo, setTriagemResumo] = useState('');
  const [nomeParaFinalizar, setNomeParaFinalizar] = useState('');
  const [precisaConfirmarNome, setPrecisaConfirmarNome] = useState(false);
  const [resumoParaFinalizar, setResumoParaFinalizar] = useState('');
  const [triagemLoading, setTriagemLoading] = useState(false);
  const [triagemErro, setTriagemErro] = useState(false);
  const [atendimentoPagoId, setAtendimentoPagoId] = useState<number | null>(null);
  const [medicoChat, setMedicoChat] = useState<string | null>(null);
  const motion = usePageSlide(onVoltar);
  const stageX = useRef(new Animated.Value(0)).current;
  const stageOpacity = useRef(new Animated.Value(1)).current;

  function mudarEtapa(next: EtapaConsulta, direction: 1 | -1 = 1) {
    Animated.parallel([
      Animated.timing(stageX, { toValue: direction === 1 ? -28 : 28, duration: 150, useNativeDriver: true }),
      Animated.timing(stageOpacity, { toValue: 0, duration: 120, useNativeDriver: true }),
    ]).start(() => {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setEtapaConsulta(next);
      stageX.setValue(direction === 1 ? 34 : -34);
      requestAnimationFrame(() => {
        Animated.parallel([
          Animated.timing(stageX, { toValue: 0, duration: 220, useNativeDriver: true }),
          Animated.timing(stageOpacity, { toValue: 1, duration: 180, useNativeDriver: true }),
        ]).start();
      });
    });
  }

  const stageStyle = { opacity: stageOpacity, transform: [{ translateX: stageX }] };
  const stagePan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => etapaConsulta === 'pagamento' && g.dx > 24 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderRelease: (_, g) => {
      if (etapaConsulta === 'pagamento' && g.dx > 68) mudarEtapa('dados', -1);
    },
  }), [etapaConsulta]);

  const nomeCadastro = String(paciente.nome || '').trim();
  const perfilIncompleto = !nomeCadastro || /^(paciente|paciente whatsapp|-)$/i.test(nomeCadastro) || !String(paciente.data_nascimento || '').trim();
  const pacienteNomeSelecionado = para === 'outra-pessoa' ? nomeOutro.trim() : (perfilIncompleto ? nomeProprio.trim() : paciente.nome);
  const pacienteCpfSelecionado = para === 'outra-pessoa' ? digits(cpfOutro) : digits(paciente.cpf);
  const pacienteNascimentoSelecionado = para === 'outra-pessoa' ? nascimentoOutro.trim() : (perfilIncompleto ? nascimentoProprio.trim() : (paciente.data_nascimento || undefined));
  const telefoneContato = digits(paciente.tel);

  useEffect(() => {
    if (!atendimentoInicial?.id) return;
    setAtendimentoPagoId(atendimentoInicial.id);
    if (atendimentoInicial.atendimento_para_terceiro) {
      setPara('outra-pessoa');
      setNomeOutro(String(atendimentoInicial.nome || ''));
      setCpfOutro(digits(atendimentoInicial.cpf));
      setNascimentoOutro(String(atendimentoInicial.data_nascimento || ''));
    }
    const queixaSalva = String(atendimentoInicial.queixa || atendimentoInicial.triagem || '').trim();
    const queixaBase = queixaSalva && !queixaSalva.startsWith('(') && !/^(queixa (não |nao )?informada|queixa informada anteriormente)$/i.test(queixaSalva) ? queixaSalva : '';
    setQueixa(queixaBase || String(queixaInicial || '').trim());

    setPagamentoRecuperado(atendimentoInicial);
    if (atendimentoInicial.etapa === 'pagamento') {
      setEtapaConsulta('pagamento');
      return;
    }
    if (atendimentoInicial.etapa === 'chat') {
      setMedicoChat(atendimentoInicial.medico_nome || null);
      setEtapaConsulta('chat');
      return;
    }
    if (atendimentoInicial.etapa === 'fila') {
      setEtapaConsulta('fila');
      return;
    }
    if (atendimentoInicial.etapa === 'triagem') {
      // An older app could save the clinical summary but fail to join the queue
      // because its account name was still 'Paciente'. Resume directly at name
      // confirmation, without redoing the clinical triage or losing payment.
      const savedSummary = String(atendimentoInicial.triagem || '').trim();
      const savedName = String(atendimentoInicial.nome || '').trim();
      if (savedSummary && !savedSummary.startsWith('(') &&
          !/^(queixa (não |nao )?informada|queixa informada anteriormente)$/i.test(savedSummary) &&
          (!savedName || /^(paciente|paciente whatsapp|-)$/i.test(savedName))) {
        setResumoParaFinalizar(savedSummary);
        setNomeParaFinalizar('');
        setPrecisaConfirmarNome(true);
        setEtapaConsulta('triagem');
        setTriagemLoading(false);
        return;
      }
      const queixaTriagem = queixaBase || String(queixaInicial || '').trim();
      const history: TriageMessage[] = [{ role: 'user', content: queixaTriagem ? `Queixa inicial informada pelo paciente: ${queixaTriagem}` : 'O paciente não conseguiu registrar sua queixa inicial. Pergunte qual é o motivo da consulta antes das outras perguntas.' }];
      setTriageMessages(history);
      setPerguntaAtual('');
      setRespostaTriagem('');
      setEtapaConsulta('triagem');
      setTriagemErro(false);
      setTriagemLoading(true);
      conversarTriagem(SYSTEM_TRIAGE, history)
        .then((data) => tratarRetornoTriagem(data.text, history, atendimentoInicial.id))
        .catch(() => { setTriagemErro(true); Alert.alert('Triagem', 'Não foi possível retomar a triagem agora. Toque em Tentar novamente.'); })
        .finally(() => setTriagemLoading(false));
    }
  }, [atendimentoInicial?.id]);

  // This screen can be mounted independently of AppRoot after resuming a
  // consultation. Always recover the exact authenticated visit, not another
  // visit or a stale queue state.
  useEffect(() => {
    if (etapaConsulta !== 'fila' || !atendimentoPagoId) return;
    let ativo = true;
    let checking = false;
    async function recuperarChat() {
      if (!ativo || checking) return;
      checking = true;
      try {
        if (visitante) {
          // Sem login: só o status deste atendimento, pela chave dele.
          const st = await consultarStatusAtendimento(atendimentoPagoId!);
          if (!ativo) return;
          if (String(st.atendimento?.status || '').toLowerCase() === 'assumido') {
            setMedicoChat(st.atendimento?.medico_nome || null);
            setEtapaConsulta('chat');
          }
          return;
        }
        const { atendimento } = await carregarAtendimentoEmAndamento();
        if (!ativo || Number(atendimento?.id) !== atendimentoPagoId) return;
        if (atendimento?.etapa === 'chat') {
          setMedicoChat(atendimento.medico_nome || null);
          setEtapaConsulta('chat');
        }
      } catch {
        // The authenticated endpoint is retried on the next poll.
      } finally { checking = false; }
    }
    void recuperarChat();
    const timer = setInterval(recuperarChat, 3000);
    return () => { ativo = false; clearInterval(timer); };
  }, [etapaConsulta, atendimentoPagoId]);

  function validarDados() {
    if (para === 'outra-pessoa') {
      if (nomeOutro.trim().split(/\s+/).length < 2) {
        Alert.alert('Confira o nome', 'Informe o nome completo do paciente.');
        return false;
      }
      if (digits(cpfOutro).length !== 11) {
        Alert.alert('Confira o CPF', 'Informe o CPF do paciente.');
        return false;
      }
      if (nascimentoOutro.trim().length < 8) {
        Alert.alert('Confira a data', 'Informe a data de nascimento do paciente.');
        return false;
      }
    } else {
      if (digits(paciente.cpf).length !== 11) {
        Alert.alert('CPF não encontrado', 'Seu cadastro precisa ter um CPF válido antes de iniciar a consulta.');
        return false;
      }
      if (perfilIncompleto && nomeProprio.trim().split(/\s+/).filter(Boolean).length < 2) {
        Alert.alert('Confira o nome', 'Informe seu nome completo.');
        return false;
      }
      if (perfilIncompleto && !nascimentoValido(nascimentoProprio)) {
        Alert.alert('Confira a data', 'Informe sua data de nascimento no formato DD/MM/AAAA.');
        return false;
      }
    }
    if (queixa.trim().length < 5) {
      Alert.alert('Conte um pouco mais', 'Descreva brevemente o que está acontecendo.');
      return false;
    }
    return true;
  }

  useEffect(() => {
    // Queixa já escrita na home: para o próprio paciente com cadastro completo,
    // pula a tela de dados e vai direto ao pagamento.
    if (avancouDaHome.current || atendimentoInicial || !queixaInicial || queixaInicial.trim().length < 5 || perfilIncompleto) return;
    avancouDaHome.current = true;
    irParaPagamento();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function irParaPagamento() {
    if (!validarDados() || salvandoPerfil) return;

    const modoReviewFluxo = digits(paciente.tel).slice(-11) === '98900000000';
    if (!modoReviewFluxo) {
      try {
        const existente = await carregarAtendimentoEmAndamento();
        if (existente.atendimento?.etapa === 'pagamento') {
          // A pessoa pode ter voltado aos dados após gerar o PIX. Reabrir
          // a mesma cobrança, sem criar outro atendimento nem outro QR.
          setPagamentoRecuperado(existente.atendimento);
          mudarEtapa('pagamento', 1);
          return;
        }
        if (existente.atendimento) {
          Alert.alert('Atendimento em andamento', 'Você já tem uma consulta em andamento. Continue o atendimento atual antes de iniciar outra.');
          onVoltar();
          return;
        }
      } catch {
        // Se a checagem temporária falhar, o fluxo existente continua normalmente.
      }
    }

    if (para === 'mim' && perfilIncompleto) {
      setSalvandoPerfil(true);
      try {
        const salvo = await completarPerfilPaciente(nomeProprio.trim(), nascimentoProprio.trim());
        if (!salvo?.paciente) throw new Error('Não foi possível atualizar o cadastro.');
        onPerfilAtualizado(salvo.paciente);
      } catch (error) {
        Alert.alert('Não foi possível salvar seus dados', error instanceof Error ? error.message : 'Tente novamente em instantes.');
        return;
      } finally {
        setSalvandoPerfil(false);
      }
    }

    mudarEtapa('pagamento', 1);
    return;
  }

  async function iniciarTriagemAposPagamento(atendimentoId: number) {
    setAtendimentoPagoId(atendimentoId);
    const history: TriageMessage[] = [
      { role: 'user', content: `Queixa inicial informada pelo paciente: ${queixa.trim()}` },
    ];
    setTriagemErro(false);
    setTriagemLoading(true);
    mudarEtapa('triagem', 1);
    setTriageMessages(history);
    setPerguntaAtual('');
    setRespostaTriagem('');
    try {
      const data = await conversarTriagem(SYSTEM_TRIAGE, history);
      await tratarRetornoTriagem(data.text, history, atendimentoId);
    } catch (error) {
      setTriagemErro(true);
      Alert.alert('Pagamento confirmado', 'A consulta já está paga. Toque em Tentar novamente para iniciar a triagem.');
    } finally {
      setTriagemLoading(false);
    }
  }

  function nomeClinicoValido(value: string) {
    const name = String(value || '').trim().replace(/\s+/g, ' ');
    return name.split(' ').filter(Boolean).length >= 2 &&
      !/^(paciente|paciente whatsapp|-)$/i.test(name);
  }

  async function concluirTriagem(resumo: string, history: TriageMessage[], atendimentoId: number, nomeConfirmado?: string) {
    const resumoFinal = String(resumo || queixa.trim()).trim();
    setTriagemResumo(resumoFinal);
    setPerguntaAtual('');
    setTriageMessages(history);
    const nomeAtual = String(nomeConfirmado || pacienteNomeSelecionado || nomeProprio || atendimentoInicial?.nome || '').trim();
    // Never send the generic 'Paciente' to the server after payment.
    // Ask once for the real name, for both Android and iOS (Alert.prompt is iOS only).
    if (!nomeClinicoValido(nomeAtual)) {
      setResumoParaFinalizar(resumoFinal);
      setNomeParaFinalizar(nomeClinicoValido(nomeProprio) ? nomeProprio : '');
      setPrecisaConfirmarNome(true);
      setTriagemErro(false);
      return;
    }
    setTriagemLoading(true);
    try {
      await atualizarAtendimento(atendimentoId, {
        nome: nomeAtual,
        telefone: telefoneContato || digits(atendimentoInicial?.tel),
        cpf: pacienteCpfSelecionado || digits(atendimentoInicial?.cpf),
        email: paciente.email || undefined,
        dataNascimento: pacienteNascimentoSelecionado || String(atendimentoInicial?.data_nascimento || ''),
        triagem: resumoFinal,
        atendimentoParaTerceiro: para === 'outra-pessoa',
      });
      setPrecisaConfirmarNome(false);
      setResumoParaFinalizar('');
      mudarEtapa('fila', 1);
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      // Preserve summary for retry; never send the patient back through the LLM.
      setResumoParaFinalizar(resumoFinal);
      setNomeParaFinalizar(nomeAtual);
      setPrecisaConfirmarNome(true);
      Alert.alert('Não foi possível finalizar',
        msg === 'nome_paciente_obrigatorio'
          ? 'Confirme o nome completo do paciente para liberar a consulta já paga.'
          : 'A consulta já está paga. O resumo foi mantido; confirme os dados e tente enviar novamente.');
    } finally {
      setTriagemLoading(false);
    }
  }

  async function tratarRetornoTriagem(texto: string, history: TriageMessage[], atendimentoId = atendimentoPagoId) {
    const limpo = String(texto || '').trim();
    if (!limpo) throw new Error('A triagem não retornou uma resposta.');
    if (limpo.startsWith('TRIAGEM_CONCLUIDA:')) {
      if (!atendimentoId) throw new Error('Atendimento pago não encontrado.');

      // Fallback determinístico: mesmo que o modelo tente concluir cedo,
      // a pergunta de solicitação documental é obrigatória antes da fila.
      if (!jaPerguntouSobreDocumento(history)) {
        const historyComPergunta: TriageMessage[] = [
          ...history,
          { role: 'assistant', content: PERGUNTA_DOCUMENTO },
        ];
        setPerguntaAtual(PERGUNTA_DOCUMENTO);
        setTriageMessages(historyComPergunta);
        return;
      }

      const resumo = limpo.replace(/^TRIAGEM_CONCLUIDA:\s*/i, '').trim();
      await concluirTriagem(resumo || queixa.trim(), history, atendimentoId);
      return;
    }
    setPerguntaAtual(limpo);
    setTriageMessages([...history, { role: 'assistant', content: limpo }]);
  }

  async function enviarRespostaTriagem(direta?: string) {
    const resposta = (direta ?? respostaTriagem).trim();
    if (!resposta || triagemLoading || !atendimentoPagoId) return;
    const perguntaAnterior = perguntaAtual;
    const history: TriageMessage[] = [...triageMessages, { role: 'user', content: resposta }];
    setRespostaTriagem('');
    setPerguntaAtual('');
    setTriageMessages(history);
    setTriagemLoading(true);
    try {
      const data = await conversarTriagem(SYSTEM_TRIAGE, history);
      await tratarRetornoTriagem(data.text, history, atendimentoPagoId);
    } catch (error) {
      setRespostaTriagem(resposta);
      setPerguntaAtual(perguntaAnterior);
      setTriageMessages(triageMessages);
      Alert.alert('Não foi possível continuar', 'Sua resposta foi mantida. Tente enviar novamente.');
    } finally {
      setTriagemLoading(false);
    }
  }

  function voltarEtapa() {
    if (etapaConsulta === 'dados') return motion.close();
    if (etapaConsulta === 'pagamento') return mudarEtapa('dados', -1);
    if (etapaConsulta === 'fila') return motion.close();
    if (etapaConsulta === 'triagem') {
      if (isContaTeste(paciente.tel)) return confirmarEncerrarTeste(onVoltar);
      if (visitante) {
        Alert.alert('Sua consulta já está paga', 'Você pode sair e voltar depois. Ela continua na tela inicial deste aparelho.', [
          { text: 'Continuar triagem', style: 'cancel' },
          { text: 'Sair por agora', onPress: onVoltar },
        ]);
        return;
      }
      Alert.alert('Pagamento já confirmado', 'Conclua a triagem para seguir ao atendimento.');
    }
  }

  if (etapaConsulta === 'chat' && atendimentoPagoId) {
    return <ChatPaciente atendimentoId={atendimentoPagoId} medicoNome={medicoChat} onVoltar={onVoltar} />;
  }

  if (etapaConsulta === 'pagamento') {
    return (
      <Animated.View style={[{ flex: 1 }, motion.style]}>
        <TelaJornada cabecalho={<CabecalhoJornada passo={2} titulo="Pagamento" sub="R$ 49,90, valor único. Sem mensalidade." onVoltar={voltarEtapa} />}>
          <Animated.View style={[{ flex: 1 }, stageStyle]} {...stagePan.panHandlers}>
            <ScrollView contentContainerStyle={jornada.pad} keyboardShouldPersistTaps="handled">
              <PagamentoConsulta
                pacienteLogado={paciente}
                atendimentoParaTerceiro={para === 'outra-pessoa'}
                pacienteNome={pacienteNomeSelecionado}
                pacienteCpf={pacienteCpfSelecionado}
                pacienteNascimento={pacienteNascimentoSelecionado}
                atendimentoInicial={pagamentoRecuperado || atendimentoInicial}
                onVoltar={voltarEtapa}
                onPagamentoConfirmado={iniciarTriagemAposPagamento}
              />
            </ScrollView>
          </Animated.View>
        </TelaJornada>
      </Animated.View>
    );
  }

  if (etapaConsulta === 'triagem') {
    return (
      <Animated.View style={[{ flex: 1 }, motion.style]}>
        <TelaJornada cabecalho={<CabecalhoJornada passo={3} titulo="Triagem rápida" sub={precisaConfirmarNome ? 'Falta só o nome do paciente.' : 'Pago. Poucas perguntas e o médico já chega sabendo.'} onVoltar={voltarEtapa} />}>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={0}>
            <Animated.View style={[{ flex: 1 }, stageStyle]}>
              {precisaConfirmarNome ? (
                <View style={jornada.pad}>
                  <View style={jornada.cartao}>
                    <Text style={tj.cardT}>Nome completo do paciente</Text>
                    <TextInput
                      value={nomeParaFinalizar}
                      onChangeText={setNomeParaFinalizar}
                      placeholder="Nome e sobrenome"
                      placeholderTextColor="#a3aca7"
                      autoCapitalize="words"
                      autoComplete="name"
                      accessibilityLabel="Nome completo do paciente"
                      style={[jornada.input, { marginTop: 12 }]}
                    />
                  </View>
                  <BotaoPrincipal
                    texto="Enviar ao médico"
                    carregando={triagemLoading}
                    desativado={!nomeClinicoValido(nomeParaFinalizar)}
                    onPress={() => { if (atendimentoPagoId) concluirTriagem(resumoParaFinalizar || triagemResumo || queixa.trim(), triageMessages, atendimentoPagoId, nomeParaFinalizar); }}
                  />
                </View>
              ) : (
                <>
                  <ScrollView style={{ flex: 1 }} contentContainerStyle={tj.lista} keyboardShouldPersistTaps="handled">
                    {queixa.trim() ? (
                      <View style={tj.eu}><Text style={tj.euT}>{queixa.trim()}</Text></View>
                    ) : null}
                    {triageMessages.slice(1).map((msg, index) => (
                      msg.role === 'assistant' ? (
                        <View key={`${index}-${msg.content.slice(0, 8)}`} style={tj.ela}><Text style={tj.elaT}>{msg.content}</Text></View>
                      ) : (
                        <View key={`${index}-${msg.content.slice(0, 8)}`} style={tj.eu}><Text style={tj.euT}>{msg.content}</Text></View>
                      )
                    ))}
                    {triagemErro && !triagemLoading ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={async () => {
                          if (!atendimentoPagoId) return;
                          setTriagemErro(false);
                          setTriagemLoading(true);
                          try {
                            const history = triageMessages.length ? triageMessages : [{ role: 'user' as const, content: 'Pergunte o motivo da consulta do paciente.' }];
                            const data = await conversarTriagem(SYSTEM_TRIAGE, history);
                            await tratarRetornoTriagem(data.text, history, atendimentoPagoId);
                          } catch {
                            setTriagemErro(true);
                            Alert.alert('Não foi possível conectar', 'Sua consulta continua paga. Tente novamente.');
                          } finally {
                            setTriagemLoading(false);
                          }
                        }}
                        style={tj.tentar}
                      >
                        <Text style={tj.tentarT}>Tentar novamente</Text>
                      </Pressable>
                    ) : null}
                    {!triagemLoading && perguntaAtual && respostasRapidas(perguntaAtual).length ? (
                      <Chips opcoes={respostasRapidas(perguntaAtual)} onEscolher={(t) => { void enviarRespostaTriagem(t); }} />
                    ) : null}
                    {triagemLoading && !perguntaAtual ? (
                      <View style={[tj.ela, tj.digitando]}>
                        <View style={tj.ponto} /><View style={tj.ponto} /><View style={tj.ponto} />
                      </View>
                    ) : null}
                  </ScrollView>
                  <View style={tj.composer}>
                    <TextInput
                      value={respostaTriagem}
                      onChangeText={setRespostaTriagem}
                      placeholder={triagemLoading ? 'Aguarde a próxima pergunta…' : 'Digite sua resposta'}
                      placeholderTextColor="#7d8a84"
                      style={tj.input}
                      maxLength={700}
                      returnKeyType="send"
                      blurOnSubmit={false}
                      onSubmitEditing={() => { if (!triagemLoading && respostaTriagem.trim()) enviarRespostaTriagem(); }}
                    />
                    <Pressable onPress={() => { void enviarRespostaTriagem(); }} disabled={triagemLoading || !respostaTriagem.trim()} style={[tj.enviar, (triagemLoading || !respostaTriagem.trim()) && { opacity: 0.4 }]} accessibilityRole="button" accessibilityLabel="Enviar resposta">
                      {triagemLoading ? <ActivityIndicator color="#ffffff" /> : <IconEnviar color="#ffffff" size={18} />}
                    </Pressable>
                  </View>
                </>
              )}
            </Animated.View>
          </KeyboardAvoidingView>
        </TelaJornada>
      </Animated.View>
    );
  }

  if (etapaConsulta === 'fila') {
    return (
      <Animated.View style={[{ flex: 1 }, motion.style]} {...motion.panHandlers}>
        <TelaJornada cabecalho={<CabecalhoJornada titulo="Tudo certo" sub="A equipe médica já recebeu sua triagem." onVoltar={motion.close} />}>
          <Animated.View style={[{ flex: 1 }, stageStyle]}>
            <ScrollView contentContainerStyle={jornada.pad}>
              <View style={jornada.cartao}>
                <View style={tj.vivoRow}><Pulso /><Text style={tj.cardT}>Chamando um médico</Text></View>
                <Text style={tj.cardD}>{visitante ? 'A conversa abre aqui sozinha. Mantenha o app aberto.' : 'A conversa abre aqui sozinha. Você também recebe uma notificação.'}</Text>
              </View>
              <BotaoPrincipal texto="Voltar ao início" onPress={onVoltar} />
            </ScrollView>
          </Animated.View>
        </TelaJornada>
      </Animated.View>
    );
  }

  return (
    <Animated.View style={motion.style} {...motion.panHandlers}>
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <Animated.View style={[{ flex: 1 }, stageStyle]}>
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={styles.consultDataScroll}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <PageHeader title="Nova consulta" onVoltar={voltarEtapa} />
              <ConsultaProgress current="dados" />
              <Text style={styles.consultIntro}>Quem será atendido?</Text>

              <View style={styles.choiceRow}>
                <ChoiceCard active={para === 'mim'} title="Para mim" subtitle={paciente.nome?.split(' ')[0] || 'Paciente'} onPress={() => setPara('mim')} />
                <ChoiceCard active={para === 'outra-pessoa'} title="Outra pessoa" subtitle="Filho ou familiar" onPress={() => setPara('outra-pessoa')} />
              </View>

              {para === 'mim' ? (
                perfilIncompleto ? (
                  <View style={styles.formCard}>
                    <Text style={styles.inputLabelDark}>Nome completo</Text>
                    <TextInput value={nomeProprio} onChangeText={setNomeProprio} placeholder="Nome e sobrenome" placeholderTextColor="#716e68" style={styles.darkInput} autoCapitalize="words" />
                    <Text style={styles.inputLabelDark}>Data de nascimento</Text>
                    <TextInput value={nascimentoProprio} onChangeText={(v) => setNascimentoProprio(formatarNascimentoInput(v))} placeholder="DD/MM/AAAA" placeholderTextColor="#716e68" style={styles.darkInput} keyboardType="number-pad" maxLength={10} />
                    <Text style={styles.identityMeta}>CPF {mascararCpf(paciente.cpf)}</Text>
                  </View>
                ) : (
                  <View style={styles.identityCard}>
                    <Text style={styles.identityKicker}>PACIENTE</Text>
                    <Text style={styles.identityName}>{paciente.nome}</Text>
                    <Text style={styles.identityMeta}>{mascararCpf(paciente.cpf)} · {mascararTelefone(paciente.tel)}</Text>
                  </View>
                )
              ) : (
                <View style={styles.formCard}>
                  <Text style={styles.inputLabelDark}>Nome completo do paciente</Text>
                  <TextInput value={nomeOutro} onChangeText={setNomeOutro} placeholder="Nome e sobrenome" placeholderTextColor="#716e68" style={styles.darkInput} autoCapitalize="words" />
                  <Text style={styles.inputLabelDark}>CPF</Text>
                  <TextInput value={cpfOutro} onChangeText={(v) => setCpfOutro(formatarCpf(v))} placeholder="000.000.000-00" placeholderTextColor="#716e68" style={styles.darkInput} keyboardType="number-pad" maxLength={14} />
                  <Text style={styles.inputLabelDark}>Data de nascimento</Text>
                  <TextInput value={nascimentoOutro} onChangeText={(v) => setNascimentoOutro(formatarNascimentoInput(v))} placeholder="DD/MM/AAAA" placeholderTextColor="#716e68" style={styles.darkInput} keyboardType="number-pad" maxLength={10} />
                </View>
              )}

              <Text style={styles.formSectionTitle}>O que está acontecendo?</Text>
              <TextInput
                value={queixa}
                onChangeText={setQueixa}
                placeholder="Ex.: dor de garganta, febre desde ontem..."
                placeholderTextColor="#716e68"
                style={[styles.darkInput, styles.textArea]}
                multiline
                textAlignVertical="top"
                maxLength={1200}
              />
              <Text style={styles.counter}>{queixa.length}/1200</Text>

            </ScrollView>

            <View style={styles.stickyCta}>
              <PrimaryButton label="Continuar para pagamento" loading={salvandoPerfil} onPress={irParaPagamento} />
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Animated.View>
  );
}

function ConsultaProgress({ current }: { current: EtapaConsulta }) {
  const etapas: { key: EtapaConsulta; label: string }[] = [
    { key: 'dados', label: 'Queixa' },
    { key: 'pagamento', label: 'Pagamento' },
    { key: 'triagem', label: 'Triagem' },
    { key: 'fila', label: 'Atendimento' },
  ];
  const atual = etapas.findIndex((item) => item.key === current);
  return (
    <View style={styles.consultaProgressWrap}>
      <View style={styles.consultaProgressHead}>
        <Text style={styles.consultaProgressLabel}>{etapas[atual]?.label}</Text>
        <Text style={styles.consultaProgressCount}>{atual + 1} de {etapas.length}</Text>
      </View>
      <View style={styles.consultaProgress}>
        {etapas.map((item, index) => (
          <View key={item.key} style={[styles.consultaSegment, index <= atual && styles.consultaSegmentActive]} />
        ))}
      </View>
      {current === 'pagamento' ? <Text style={styles.consultaSwipeHint}>Deslize para a direita para voltar</Text> : null}
    </View>
  );
}

const renewalWebCleanupScript = `
(function() {
  function hideInternalHeader() {
    var links = Array.from(document.querySelectorAll('a, button'));
    var plantao = links.find(function(el) {
      return /Plantão\s*24h/i.test((el.innerText || el.textContent || '').trim());
    });
    if (!plantao) return false;

    var target = plantao.closest('header, nav');
    if (!target) {
      var node = plantao.parentElement;
      while (node && node !== document.body) {
        var text = (node.innerText || '').replace(/\s+/g, ' ').trim();
        if (/ConsultaJá24h/i.test(text) && /Plantão\s*24h/i.test(text)) {
          target = node;
          break;
        }
        node = node.parentElement;
      }
    }

    if (!target) target = plantao.parentElement && plantao.parentElement.parentElement;
    if (!target) return false;

    target.style.setProperty('display', 'none', 'important');
    target.style.setProperty('height', '0', 'important');
    target.style.setProperty('min-height', '0', 'important');
    target.style.setProperty('margin', '0', 'important');
    target.style.setProperty('padding', '0', 'important');
    target.style.setProperty('border', '0', 'important');
    return true;
  }

  hideInternalHeader();
  var attempts = 0;
  var timer = setInterval(function() {
    attempts += 1;
    if (hideInternalHeader() || attempts >= 30) clearInterval(timer);
  }, 200);

  var observer = new MutationObserver(function() { hideInternalHeader(); });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(function() { observer.disconnect(); }, 8000);
})();
true;
`;

function InternalWebScreen({ title, url, onVoltar }: { title: string; url: string; onVoltar: () => void }) {
  const motion = usePageSlide(onVoltar);
  const webRef = useRef<WebView>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [loadingWeb, setLoadingWeb] = useState(true);
  function voltar() {
    if (canGoBack) webRef.current?.goBack();
    else motion.close();
  }
  return (
    <Animated.View style={motion.style} {...motion.panHandlers}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.internalWebHeader}>
          <Pressable onPress={voltar} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable>
          <Text style={styles.pageTitle} numberOfLines={1}>{title}</Text>
          <View style={{ width: 42 }} />
        </View>
        {/* Android com tela de ponta a ponta não redimensiona a janela: o teclado cobriria o formulário da página. */}
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <View style={styles.webWrap}>
          {loadingWeb ? <View style={styles.webLoading}><ActivityIndicator color="#12a875" /><Text style={styles.webLoadingText}>Carregando...</Text></View> : null}
          <WebView
            ref={webRef}
            source={{ uri: url }}
            injectedJavaScriptBeforeContentLoaded={title === 'Renovar receita' ? renewalWebCleanupScript : undefined}
            injectedJavaScript={title === 'Renovar receita' ? renewalWebCleanupScript : undefined}
            style={styles.webView}
            startInLoadingState={false}
            onLoadStart={() => setLoadingWeb(true)}
            onLoadEnd={() => setLoadingWeb(false)}
            onNavigationStateChange={(nav) => setCanGoBack(nav.canGoBack)}
            setSupportMultipleWindows={false}
            javaScriptEnabled
            domStorageEnabled
          />
        </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Animated.View>
  );
}

function confirmarEncerrarTeste(aoEncerrar: () => void) {
  Alert.alert('Conta de teste', 'Encerrar este atendimento de teste e voltar ao início?', [
    { text: 'Cancelar', style: 'cancel' },
    {
      text: 'Encerrar teste',
      style: 'destructive',
      onPress: () => {
        encerrarTesteBeta()
          .then(() => aoEncerrar())
          .catch(() => Alert.alert('Conta de teste', 'Não foi possível encerrar o teste agora.'));
      },
    },
  ]);
}

function PageHeader({ title, onVoltar }: { title: string; onVoltar: () => void }) {
  return <View style={styles.pageHeader}><Pressable onPress={onVoltar} style={styles.backButton}><Text style={styles.backText}>‹</Text></Pressable><Text style={styles.pageTitle}>{title}</Text><View style={{ width: 42 }} /></View>;
}

function ChoiceCard({ active, title, subtitle, onPress }: { active: boolean; title: string; subtitle: string; onPress: () => void }) {
  return <Pressable onPress={onPress} style={[styles.choiceCard, active && styles.choiceCardActive]}><View style={[styles.radio, active && styles.radioActive]}>{active && <View style={styles.radioInner} />}</View><Text style={styles.choiceTitle}>{title}</Text><Text style={styles.choiceSubtitle}>{subtitle}</Text></Pressable>;
}

function FlowRow({ number, title, text, last }: { number: string; title: string; text: string; last?: boolean }) {
  return <View style={[styles.flowRow, last && { borderBottomWidth: 0, paddingBottom: 0 }]}><View style={styles.flowNumber}><Text style={styles.flowNumberText}>{number}</Text></View><View style={{ flex: 1 }}><Text style={styles.flowTitle}>{title}</Text><Text style={styles.flowText}>{text}</Text></View></View>;
}

function FlowChip({ number, title }: { number: string; title: string }) {
  return <View style={styles.flowChip}><View style={styles.flowChipNumber}><Text style={styles.flowChipNumberText}>{number}</Text></View><Text style={styles.flowChipTitle}>{title}</Text></View>;
}

function InfoRow({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return <View style={[styles.infoRow, last && { borderBottomWidth: 0 }]}><Text style={styles.infoLabel}>{label}</Text><Text style={styles.infoValue}>{value}</Text></View>;
}

function Badge({ text }: { text: string }) {
  return <View style={styles.badge}><Text style={styles.badgeText}>{text}</Text></View>;
}

function PrimaryButton({ label, loading, onPress }: { label: string; loading: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} disabled={loading} style={({ pressed }) => [styles.primaryButton, loading && styles.buttonLoading, pressed && !loading && styles.primaryPressed]}>{loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>{label}</Text>}</Pressable>;
}

function QuickCard({ title, subtitle, onPress, featured }: { title: string; subtitle: string; onPress: () => void; featured?: boolean }) {
  return <Pressable onPress={onPress} style={({ pressed }) => [styles.quickCard, featured && styles.quickCardFeatured, pressed && styles.quickCardPressed]}><Text style={[styles.quickTitle, featured && styles.quickTitleFeatured]}>{title}</Text><Text style={styles.quickSubtitle}>{subtitle}</Text></Pressable>;
}

function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>{title}</Text>{action ? <Pressable onPress={onAction}><Text style={styles.sectionAction}>{action}</Text></Pressable> : null}</View>;
}

function EmptyCard({ title, text }: { title: string; text: string }) {
  return <View style={styles.emptyCard}><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.emptyText}>{text}</Text></View>;
}

function SkeletonPulse({ children }: { children: React.ReactNode }) {
  const opacity = useRef(new Animated.Value(0.42)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.82, duration: 720, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0.42, duration: 720, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
}

function HomeHistorySkeleton() {
  return (
    <SkeletonPulse>
      <View style={styles.skeletonHistoryCard}>
        <View style={styles.skeletonDot} />
        <View style={{ flex: 1 }}>
          <View style={[styles.skeletonLine, { width: '48%', height: 13 }]} />
          <View style={[styles.skeletonLine, { width: '30%', height: 9, marginTop: 9 }]} />
          <View style={[styles.skeletonLine, { width: '88%', height: 10, marginTop: 13 }]} />
          <View style={[styles.skeletonLine, { width: '68%', height: 10, marginTop: 7 }]} />
        </View>
      </View>
      <View style={[styles.skeletonHistoryCard, { opacity: 0.72 }]}>
        <View style={styles.skeletonDot} />
        <View style={{ flex: 1 }}>
          <View style={[styles.skeletonLine, { width: '42%', height: 13 }]} />
          <View style={[styles.skeletonLine, { width: '26%', height: 9, marginTop: 9 }]} />
          <View style={[styles.skeletonLine, { width: '80%', height: 10, marginTop: 13 }]} />
        </View>
      </View>
    </SkeletonPulse>
  );
}

function AppSkeleton() {
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.skeletonPage}>
        <SkeletonPulse>
          <View style={styles.skeletonTop}>
            <View>
              <View style={[styles.skeletonLine, { width: 92, height: 9 }]} />
              <View style={[styles.skeletonLine, { width: 150, height: 25, marginTop: 9 }]} />
              <View style={[styles.skeletonLine, { width: 126, height: 10, marginTop: 9 }]} />
            </View>
            <View style={styles.skeletonAvatar} />
          </View>
          <View style={styles.skeletonHero}>
            <View style={[styles.skeletonLine, { width: 86, height: 9 }]} />
            <View style={[styles.skeletonLine, { width: '83%', height: 20, marginTop: 15 }]} />
            <View style={[styles.skeletonLine, { width: '68%', height: 20, marginTop: 8 }]} />
            <View style={[styles.skeletonLine, { width: '92%', height: 10, marginTop: 15 }]} />
            <View style={[styles.skeletonLine, { width: '74%', height: 10, marginTop: 7 }]} />
            <View style={styles.skeletonButton} />
          </View>
          <View style={styles.skeletonGrid}>
            <View style={styles.skeletonQuick} />
            <View style={styles.skeletonQuick} />
          </View>
          <View style={[styles.skeletonLine, { width: 170, height: 17, marginBottom: 13 }]} />
          <View style={styles.skeletonLast} />
        </SkeletonPulse>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: themeColor('#f5f5f3', '#0b0b0c') },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: themeColor('#f5f5f3', '#0b0b0c') },
  loginWrap: { flex: 1, justifyContent: 'center', paddingHorizontal: 22 },
  brandBlock: { marginBottom: 22 },
  loginTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  brand: { color: themeColor('#1b1a19', '#fff'), fontSize: 34, fontFamily: fw('700'), letterSpacing: -1.2 },
  subtitle: { fontFamily: FONTE.r, color: themeColor('#716e68', '#8d8a85'), marginTop: 6, fontSize: 16 },
  loginPrice: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: themeColor('#e8f5ef', '#13241d') },
  loginPriceTitle: { color: themeColor('#1b1a19', '#fff'), fontSize: 15, fontFamily: fw('600') },
  loginPriceHint: { fontFamily: FONTE.r, color: themeColor('#716e68', '#a9a6a0'), fontSize: 12.5, marginTop: 2 },
  loginPriceValue: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 20, fontFamily: fw('700'), letterSpacing: -.3 },
  card: { backgroundColor: themeColor('#ffffff', '#161618'), borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.07)', borderRadius: 24, padding: 22 },
  badge: { alignSelf: 'flex-start', backgroundColor: themeColor('#eafaf3', '#13241d'), borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, marginBottom: 14 },
  badgeText: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 10, fontFamily: fw('700'), letterSpacing: .9 },
  cardTitle: { color: themeColor('#1b1a19', '#ffffff'), fontFamily: fw('700'), fontSize: 25, letterSpacing: -.5 },
  cardSubtitle: { color: themeColor('#716e68', '#a9a6a0'), marginTop: 7, marginBottom: 20, lineHeight: 21 },
  inputLabel: { color: themeColor('#2d2c2a', '#e6e4e0'), fontSize: 13, fontFamily: fw('700'), marginBottom: 7 },
  input: { fontFamily: FONTE.r, backgroundColor: themeColor('#f9f9f9', '#1f1f22'), borderWidth: 1, borderColor: 'rgba(128,140,134,0.28)', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 15, marginBottom: 12, color: themeColor('#1b1a19', '#ffffff'), fontSize: 17 },
  phoneRow: { flexDirection: 'row', gap: 8 },
  countryBox: { minWidth: 58, height: 54, borderWidth: 1, borderColor: 'rgba(128,140,134,0.28)', borderRadius: 14, backgroundColor: themeColor('#f3f3f2', '#1f1f22'), alignItems: 'center', justifyContent: 'center' },
  countryText: { color: themeColor('#2d2c2a', '#e6e4e0'), fontSize: 16, fontFamily: fw('700') },
  phoneInput: { flex: 1, height: 54 },
  codeInput: { textAlign: 'center', fontSize: 28, fontFamily: fw('700'), letterSpacing: 10, paddingLeft: 24 },
  primaryButton: { minHeight: 54, backgroundColor: '#12a875', borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  primaryPressed: { opacity: 0.86, transform: [{ scale: 0.985 }] },
  buttonLoading: { opacity: .75 },
  primaryButtonText: { color: '#ffffff', fontSize: 15.5, fontFamily: fw('700') },
  privacyText: { fontFamily: FONTE.r, color: themeColor('#716e68', '#8f8b85'), fontSize: 11.5, lineHeight: 17, marginTop: 14 },
  helperText: { fontFamily: FONTE.r, color: themeColor('#716e68', '#8d8a85'), fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 16, paddingHorizontal: 16 },
  secondaryActions: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 20 },
  singleSecondary: { alignItems: 'center', marginTop: 18 },
  secondaryActionText: { color: '#0b7a56', fontSize: 13, fontFamily: fw('700') },
  actionDivider: { width: 1, height: 14, backgroundColor: '#e5e4e3', marginHorizontal: 13 },

  home: { padding: 20, paddingBottom: 48 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  plantaoRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  plantaoText: { fontFamily: FONTE.r, color: '#9FC7B1', fontSize: 12.5 },
  composerInput: { fontFamily: FONTE.r, flex: 1, color: '#10231B', fontSize: 16, minHeight: 44, maxHeight: 96, paddingTop: 12, paddingBottom: 10 },
  composerSendOff: { opacity: .8 },
  headNoteRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, paddingHorizontal: 4 },
  headNoteStrong: { color: '#ffffff', fontFamily: fw('700') },
  headNoteLink: { color: '#8BDD86', fontSize: 13, fontFamily: fw('600') },
  tabBar: { flexDirection: 'row', backgroundColor: themeColor('#ffffff', '#111816'), borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(128,140,134,0.28)', paddingTop: 9, paddingBottom: Platform.OS === 'ios' ? 28 : 12 },
  tabItem: { flex: 1, alignItems: 'center', gap: 4 },
  tabText: { fontFamily: FONTE.r, color: themeColor('#5E6B65', '#94a39c'), fontSize: 11 },
  tabTextOn: { color: themeColor('#123D2D', '#8BDD86'), fontFamily: fw('700') },
  tabIconColor: { color: '#7d8a84' },
  specialistBadge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 3, marginBottom: 5, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 8, backgroundColor: themeColor('#d8edda', '#20392d') },
  specialistBadgeText: { fontFamily: fw('600'), fontSize: 11, color: themeColor('#116848', '#a7d9b7') },
  renewIconWrap: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: themeColor('#e7f4e6', '#20392d') },
  renewBand: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: themeColor('#ffffff', '#111a16'), borderRadius: 20, padding: 18, marginTop: 6, marginBottom: 12, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(139,221,134,0.34)' },
  sheetHandle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: themeColor('#d3d9d4', '#2b3631'), marginBottom: 12 },
  renewTitle: { color: themeColor('#123D2D', '#ffffff'), fontSize: COMPACTO ? 16 : 18, fontFamily: fw('800'), letterSpacing: -.4 },
  renewText: { fontFamily: FONTE.r, color: themeColor('#2f5e4a', '#a7d9b7'), fontSize: 13, lineHeight: 18, marginTop: 4 },
  renewButton: { backgroundColor: themeColor('#123D2D', '#1F6B4D'), borderRadius: 14, paddingHorizontal: 16, paddingVertical: 11 },
  renewButtonText: { color: themeColor('#8BDD86', '#ffffff'), fontSize: 14.5, fontFamily: fw('800') },
  trustLine: { fontFamily: FONTE.r, color: '#7FAE95', fontSize: 11.5, marginTop: 14, paddingHorizontal: 4 },
  rateLink: { marginTop: 4, alignSelf: 'flex-start' },
  rateLinkText: { color: '#8BDD86', fontSize: 13, fontFamily: fw('600') },
  avisosCard: { paddingVertical: 16 },
  avisosAcoes: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 18, marginTop: 14 },
  avisosAgoraNao: { paddingVertical: 8 },
  avisosAgoraNaoText: { color: themeColor('#5E6B65', '#94a39c'), fontSize: 14.5, fontFamily: fw('600') },
  docCard: { backgroundColor: themeColor('#ffffff', '#141c18'), borderRadius: 18, paddingHorizontal: 16, marginBottom: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(128,140,134,0.28)' },
  testeLink: { alignSelf: 'center', marginTop: 14 },
  testeLinkText: { color: '#8BDD86', fontSize: 13.5, fontFamily: fw('600'), textDecorationLine: 'underline' },
  headCta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, minHeight: 54, borderRadius: 18, backgroundColor: '#8BDD86', marginTop: 12 },
  headCtaText: { color: '#123D2D', fontSize: 16.5, fontFamily: fw('800'), letterSpacing: -.2 },
  headCtaA: { alignItems: 'center', justifyContent: 'center', minHeight: 52, borderRadius: 18, backgroundColor: '#ffffff', marginTop: 10 },
  headCtaAText: { color: '#123D2D', fontSize: 16, fontFamily: fw('700'), letterSpacing: -.2 },
  headCtaC: { alignItems: 'center', justifyContent: 'center', minHeight: 50, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', marginTop: 10 },
  headCtaCText: { color: '#ffffff', fontSize: 16, fontFamily: fw('600'), letterSpacing: -.2 },
  composerPill: { flexDirection: 'row', alignItems: 'center', height: 44, borderRadius: 22, paddingHorizontal: 18, backgroundColor: '#123D2D' },
  composerPillInner: { flexDirection: 'row', alignItems: 'center', gap: 6, zIndex: 1 },
  composerPillText: { color: '#ffffff', fontSize: 15, fontFamily: fw('600'), letterSpacing: -.1 },
  consultasTitulo: { color: themeColor('#10231B', '#ffffff'), fontSize: 28, fontFamily: fw('800'), letterSpacing: -0.8, marginBottom: 16 },
  consultasVazio: { fontFamily: FONTE.r, color: themeColor('#5E6B65', '#94a39c'), fontSize: 14.5, lineHeight: 20, marginTop: 8 },
  consultaAtiva: { backgroundColor: '#123D2D', borderRadius: 18, padding: 16, marginBottom: 14 },
  consultaAtivaRotulo: { color: '#8BDD86', fontSize: 12.5, fontFamily: fw('700') },
  consultaAtivaTexto: { color: '#ffffff', fontSize: 16.5, fontFamily: fw('700'), marginTop: 4 },
  homeRoot: { flex: 1, backgroundColor: themeColor('#F3F5F1', '#0c1110') },
  homeStatusBand: { position: 'absolute', top: 0, left: 0, right: 0, height: 120, backgroundColor: '#123D2D' },
  homeSafe: { flex: 1 },
  homeScroll: { paddingBottom: 48 },
  homeHead: { backgroundColor: '#123D2D', paddingHorizontal: 20, paddingTop: 4, paddingBottom: 34 },
  homeHeadOverscroll: { position: 'absolute', left: 0, right: 0, top: -800, height: 800, backgroundColor: '#123D2D' },
  bubbleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: COMPACTO ? 12 : 18 },
  bubbleAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#1C5240', alignItems: 'center', justifyContent: 'center' },
  bubbleAvatarText: { color: '#8BDD86', fontSize: 15, fontFamily: fw('900'), letterSpacing: -.6 },
  bubble: { flexShrink: 1, backgroundColor: '#1C5240', borderRadius: 18, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 11 },
  bubbleText: { color: '#ffffff', fontSize: COMPACTO ? 15 : 16, lineHeight: COMPACTO ? 20 : 22, fontFamily: fw('500'), letterSpacing: -.2 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', minHeight: 58, borderRadius: 24, backgroundColor: '#F3F5F1', paddingLeft: 18, paddingRight: 7, paddingBottom: 7, marginTop: COMPACTO ? 16 : 20 },
  composerPlaceholder: { fontFamily: FONTE.r, flex: 1, color: '#5E6B65', fontSize: 16 },
  composerSend: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#1F6B4D', alignItems: 'center', justifyContent: 'center' },
  headNote: { fontFamily: FONTE.r, color: '#9FC7B1', fontSize: 13 },
  headActive: { backgroundColor: '#1C5240', borderRadius: 22, padding: 18, marginTop: 26 },
  headActiveEyebrow: { color: '#8BDD86', fontSize: 13, fontFamily: fw('700') },
  headActiveText: { color: '#ffffff', fontSize: 18, lineHeight: 24, fontFamily: fw('600'), marginTop: 10 },
  headActiveButton: { backgroundColor: '#8BDD86', borderRadius: 16, minHeight: 50, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  headActiveButtonText: { color: '#123D2D', fontSize: 16, fontFamily: fw('800') },
  homeBody: { backgroundColor: themeColor('#F3F5F1', '#0c1110'), borderTopLeftRadius: 26, borderTopRightRadius: 26, marginTop: -22, paddingHorizontal: 20, paddingTop: 12 },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 17 },
  lineIconColor: { color: '#2E8A5E' },
  lineTitle: { color: themeColor('#10231B', '#ffffff'), fontSize: 16.5, fontFamily: fw('700'), letterSpacing: -.2 },
  lineText: { fontFamily: FONTE.r, color: themeColor('#5E6B65', '#94a39c'), fontSize: 13, marginTop: 2 },
  lineDivider: { height: StyleSheet.hairlineWidth, backgroundColor: themeColor('#d6ddd8', '#26302c'), marginLeft: 36 },
  lineCount: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, backgroundColor: '#8BDD86', alignItems: 'center', justifyContent: 'center' },
  lineCountText: { color: '#123D2D', fontSize: 12.5, fontFamily: fw('800') },
  homeHello: { color: '#ffffff', fontSize: COMPACTO ? 18 : 20, fontFamily: fw('700'), letterSpacing: -.4 },
  brandAvatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1C5240' },
  brandAvatarText: { color: '#8BDD86', fontSize: 17, fontFamily: fw('800') },
  heroBrand: { backgroundColor: '#123D2D', borderRadius: 28, padding: 22, paddingTop: 20, marginTop: 20, marginBottom: 12, overflow: 'hidden', borderWidth: 1, borderColor: '#1d5a43' },
  heroBrandMark: { position: 'absolute', right: -18, bottom: -64, fontSize: 230, fontFamily: fw('900'), color: '#8BDD86', opacity: .07, letterSpacing: -12 },
  heroBrandPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 99, backgroundColor: 'rgba(139,221,134,.13)' },
  heroBrandPillText: { color: '#8BDD86', fontSize: 12.5, fontFamily: fw('700') },
  heroBrandTitle: { color: '#ffffff', fontSize: 34, fontFamily: fw('800'), lineHeight: 38, letterSpacing: -1.1, marginTop: 16 },
  heroBrandAccent: { color: '#8BDD86' },
  heroBrandText: { fontFamily: FONTE.r, color: 'rgba(255,255,255,.72)', fontSize: 14.5, lineHeight: 21, marginTop: 10, maxWidth: 300 },
  heroBrandCta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 58, borderRadius: 18, backgroundColor: '#8BDD86', marginTop: 22, paddingLeft: 20, paddingRight: 8 },
  heroBrandCtaText: { color: '#0d2b20', fontSize: 17, fontFamily: fw('800'), letterSpacing: -.2 },
  heroBrandCtaPrice: { backgroundColor: '#123D2D', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 },
  heroBrandCtaPriceText: { color: '#8BDD86', fontSize: 14.5, fontFamily: fw('800') },
  tileRow: { flexDirection: 'row', gap: 12, marginBottom: 24 },
  tile: { flex: 1, borderRadius: 22, padding: 16, minHeight: 136, backgroundColor: themeColor('#ffffff', '#141917'), borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(128,140,134,0.28)' },
  tileMint: { backgroundColor: themeColor('#DDF3DA', '#173a2c'), borderColor: 'rgba(139,221,134,0.34)' },
  tileIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: themeColor('#eef5ef', '#1b2622') },
  tileIconMint: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#8BDD86' },
  tileTitle: { color: themeColor('#141413', '#ffffff'), fontSize: 16, fontFamily: fw('800'), marginTop: 'auto', letterSpacing: -.3 },
  tileText: { fontFamily: FONTE.r, color: themeColor('#716e68', '#9aa39f'), fontSize: 12.5, marginTop: 3 },
  tileTitleMint: { color: themeColor('#123D2D', '#ffffff'), fontSize: 16, fontFamily: fw('800'), marginTop: 'auto', letterSpacing: -.3 },
  tileTextMint: { fontFamily: FONTE.r, color: themeColor('#2f5e4a', '#a7d9b7'), fontSize: 12.5, marginTop: 3 },
  brandWord: { color: themeColor('#141413', '#ffffff'), fontSize: 17, fontFamily: fw('700'), letterSpacing: -.3 },
  brandWordAccent: { color: '#12a875' },
  heroPremium: { backgroundColor: themeColor('#0b4a37', '#0c3a2c'), borderRadius: 26, padding: 22, paddingTop: 20, marginBottom: 14, overflow: 'hidden' },
  heroGlowA: { position: 'absolute', width: 260, height: 260, borderRadius: 130, backgroundColor: '#1fb47a', opacity: .35, top: -120, right: -90 },
  heroGlowB: { position: 'absolute', width: 200, height: 200, borderRadius: 100, backgroundColor: '#5fb4e6', opacity: .14, bottom: -110, left: -60 },
  heroLiveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#6ff0b4' },
  heroPremiumEyebrow: { color: '#bdf2da', fontSize: 12.5, fontFamily: fw('600'), letterSpacing: .2 },
  heroPremiumTitle: { color: '#ffffff', fontSize: 27, fontFamily: fw('700'), lineHeight: 32, marginTop: 12, letterSpacing: -.6 },
  heroPremiumText: { fontFamily: FONTE.r, color: 'rgba(255,255,255,.78)', fontSize: 14, lineHeight: 20, marginTop: 8 },
  heroPriceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 7, marginTop: 18 },
  heroPrice: { color: '#ffffff', fontSize: 30, fontFamily: fw('700'), letterSpacing: -.8 },
  heroPriceUnit: { fontFamily: FONTE.r, color: 'rgba(255,255,255,.7)', fontSize: 13.5 },
  heroCta: { flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center', minHeight: 54, borderRadius: 16, backgroundColor: '#ffffff', marginTop: 14 },
  heroCtaText: { color: '#0b5c42', fontSize: 16, fontFamily: fw('700') },
  heroTrustRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 6, marginTop: 15 },
  heroTrustItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  heroTrustText: { fontFamily: FONTE.r, color: 'rgba(255,255,255,.75)', fontSize: 11.5 },
  homeServiceList: { backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 20, marginBottom: 22, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(128,140,134,0.28)' },
  homeServiceRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 16, paddingVertical: 15 },
  homeServiceRowPressed: { opacity: .6 },
  homeServiceIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: themeColor('#e8f5ef', '#13241d') },
  homeServiceIconColor: { color: '#3c9a6c' },
  homeServiceTitle: { color: themeColor('#1b1a19', '#ffffff'), fontSize: 15.5, fontFamily: fw('600') },
  homeServiceText: { fontFamily: FONTE.r, color: themeColor('#716e68', '#a9a6a0'), fontSize: 12.5, marginTop: 2 },
  homeServiceDivider: { height: StyleSheet.hairlineWidth, backgroundColor: themeColor('#ebe9e4', '#2a2a2e'), marginLeft: 69 },
  topbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  kicker: { color: '#12a875', fontSize: 11, fontFamily: fw('700'), letterSpacing: 1.2 },
  greeting: { color: themeColor('#141413', '#fff'), fontSize: 30, fontFamily: fw('800'), letterSpacing: -.9, marginTop: 1 },
  homeSubtitle: { fontFamily: FONTE.r, color: themeColor('#716e68', '#8d8a85'), fontSize: 14.5, marginTop: 3, marginBottom: 18 },
  avatarButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: themeColor('#efefec', '#1f1f22'), alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 17, fontFamily: fw('700') },
  heroCard: { backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 24, padding: 22, marginBottom: 14 },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#5fd4a4' },
  heroEyebrow: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 10.5, fontFamily: fw('700'), letterSpacing: 1.1 },
  heroTitle: { color: themeColor('#1b1a19', '#fff'), fontSize: 24, fontFamily: fw('600'), lineHeight: 30, marginTop: 10, letterSpacing: -.3 },
  heroText: { fontFamily: FONTE.r, color: themeColor('#6a6761', '#b2b0ac'), lineHeight: 20, marginTop: 8, marginBottom: 15, fontSize: 13.5 },
  activeCareCard: { backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 20, padding: 18, marginBottom: 12 },
  activeCareEyebrow: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 10, fontFamily: fw('700'), letterSpacing: 1 },
  activeCareTitle: { color: themeColor('#1b1a19', '#f6f6f5'), fontSize: 19, fontFamily: fw('600'), marginTop: 9 },
  activeCareText: { fontFamily: FONTE.r, color: themeColor('#64615c', '#aba9a4'), fontSize: 13, lineHeight: 19, marginTop: 5 },
  activeCareAction: { color: '#12a875', fontSize: 12.5, fontFamily: fw('600'), marginTop: 11 },
  quickGrid: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  quickCard: { flex: 1, minHeight: 100, borderRadius: 18, backgroundColor: themeColor('#ffffff', '#161618'), padding: 15 },
  quickCardFeatured: { borderColor: 'rgba(128,140,134,0.28)', backgroundColor: themeColor('#ffffff', '#161618') },
  quickTitle: { color: themeColor('#1b1a19', '#fff'), fontSize: 15, fontFamily: fw('700') },
  quickTitleFeatured: { color: themeColor('#0b7a56', '#9be7c6') },
  quickSubtitle: { fontFamily: FONTE.r, color: themeColor('#716e68', '#8f8b85'), fontSize: 12, lineHeight: 17, marginTop: 5 },
  quickArrow: { fontFamily: FONTE.r, color: '#12a875', fontSize: 20, marginTop: 'auto' },
  quickCardPressed: { opacity: 0.84, transform: [{ scale: 0.985 }] },
  psychologyHomeCard: { minHeight: 76, borderRadius: 18, paddingHorizontal: 15, paddingVertical: 14, marginBottom: 28, flexDirection: 'row', alignItems: 'center', gap: 13, backgroundColor: themeColor('#eef2f9', '#141a22') },
  psychologyHomeBadge: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: themeColor('#eef2f9', '#141a22') },
  psychologyHomeBadgeText: { color: themeColor('#315b93', '#8ab9f5'), fontSize: 10, fontFamily: fw('700'), letterSpacing: .8 },
  psychologyHomeTitle: { color: themeColor('#1b1a19', '#fff'), fontSize: 15.5, fontFamily: fw('700') },
  psychologyHomeText: { fontFamily: FONTE.r, color: themeColor('#716e68', '#8d8a85'), fontSize: 12, marginTop: 3 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, marginBottom: 12 },
  sectionTitle: { color: themeColor('#1b1a19', '#fff'), fontSize: 18.5, fontFamily: fw('600') },
  sectionAction: { color: '#12a875', fontSize: 13, fontFamily: fw('700') },
  lastCard: { backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 20, padding: 18, marginBottom: 27 },
  lastTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  datePill: { backgroundColor: themeColor('#e8f5ef', '#13241d'), paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999 },
  datePillText: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 11, fontFamily: fw('700') },
  statusText: { color: themeColor('#716e68', '#807d77'), fontSize: 11, fontFamily: fw('700') },
  lastDoctor: { color: themeColor('#1b1a19', '#f2f2f1'), fontSize: 17, fontFamily: fw('700'), marginTop: 14 },
  lastSummary: { color: themeColor('#64615c', '#9f9d98'), lineHeight: 20, marginTop: 6 },
  historyCard: { marginBottom: 9 },
  historyCarousel: { gap: 10, paddingBottom: 9, paddingRight: 12 },
  historyCardHorizontal: { width: 276, marginBottom: 0 },
  historyLine: { flexDirection: 'row', backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 17, padding: 15 },
  timelineDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#12a875', marginTop: 5, marginRight: 12 },
  historyBody: { flex: 1 },
  historyTitle: { color: themeColor('#1b1a19', '#fff'), fontFamily: fw('700'), fontSize: 15 },
  historyMeta: { fontFamily: FONTE.r, color: '#88857e', fontSize: 12, marginTop: 4 },
  historyText: { fontFamily: FONTE.r, color: themeColor('#64615c', '#a6a39e'), fontSize: 13, lineHeight: 19, marginTop: 8 },
  emptyCard: { backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 16, padding: 18, marginBottom: 24 },
  emptyTitle: { color: themeColor('#1b1a19', '#fff'), fontFamily: fw('700') },
  emptyText: { color: themeColor('#716e68', '#8d8a85'), fontFamily: fw('400'), marginTop: 5, lineHeight: 19 },
  appointmentCard: { backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 16, padding: 17, marginBottom: 10 },
  appointmentName: { color: themeColor('#1b1a19', '#fff'), fontFamily: fw('700'), fontSize: 16 },
  appointmentMeta: { color: themeColor('#6a6761', '#b2b0ac'), marginTop: 5 },
  docsCard: { flexDirection: 'row', gap: 13, alignItems: 'center', backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 18, padding: 16, marginTop: 25 },
  docsIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: themeColor('#efefee', '#1d1c1a'), alignItems: 'center', justifyContent: 'center' },
  docsIconText: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 25, fontFamily: fw('400'), marginTop: -2 },
  docsGlyph: { width: 18, height: 22, borderWidth: 1.7, borderColor: '#1f9a6c', borderRadius: 3, paddingTop: 8, paddingHorizontal: 3 },
  docsGlyphFold: { position: 'absolute', right: -1.7, top: -1.7, width: 7, height: 7, borderLeftWidth: 1.7, borderBottomWidth: 1.7, borderColor: '#1f9a6c', backgroundColor: themeColor('#efefee', '#1d1c1a'), borderBottomLeftRadius: 2 },
  docsGlyphLine: { height: 1.5, borderRadius: 1, backgroundColor: themeColor('#0b7a56', '#5fd4a4'), marginBottom: 3 },
  docsGlyphLineShort: { width: '65%' },
  docsTitle: { color: themeColor('#1b1a19', '#fff'), fontSize: 15, fontFamily: fw('700') },
  openHistoryHint: { marginTop: 12, color: '#4fbf8f', fontSize: 12, fontFamily: fw('700') },
  historyOpen: { marginTop: 7, color: '#4fbf8f', fontSize: 11, fontFamily: fw('700') },
  documentItem: { backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 18, marginBottom: 12, overflow: 'hidden' },
  documentMain: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 15 },
  documentPdf: { width: 44, height: 50, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: themeColor('#ffffff', '#161618') },
  documentPdfText: { color: '#a6a49f', fontSize: 9, fontFamily: fw('700'), letterSpacing: 0.6 },
  documentInfo: { flex: 1, minWidth: 0 },
  documentName: { color: themeColor('#1b1a19', '#f2f2f1'), fontSize: 14, lineHeight: 19, fontFamily: fw('700') },
  documentMeta: { fontFamily: FONTE.r, color: themeColor('#716e68', '#838079'), fontSize: 11, marginTop: 4 },
  documentConsultButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: themeColor('#ffffff', '#161618') },
  documentConsultText: { color: '#4fbf8f', fontSize: 12, fontFamily: fw('700') },
  docsText: { fontFamily: FONTE.r, color: themeColor('#716e68', '#8f8b85'), fontSize: 12, lineHeight: 17, marginTop: 3 },
  chevron: { fontFamily: FONTE.r, color: '#716e68', fontSize: 27 },
  refreshButton: { alignItems: 'center', marginTop: 22, paddingVertical: 12 },
  refreshText: { color: themeColor('#716e68', '#7d7a74'), fontFamily: fw('700'), fontSize: 13 },
  skeletonPage: { flex: 1, paddingHorizontal: 20, paddingTop: 12, backgroundColor: themeColor('#f5f5f3', '#0b0b0c') },
  skeletonTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 },
  skeletonLine: { borderRadius: 999, backgroundColor: themeColor('#dddcdb', '#232221') },
  skeletonAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: themeColor('#dddcdb', '#21201e') },
  skeletonHero: { minHeight: 225, borderRadius: 24, padding: 22, backgroundColor: themeColor('#e8e7e6', '#171615'), marginBottom: 14 },
  skeletonButton: { height: 48, borderRadius: 15, backgroundColor: themeColor('#d7d6d4', '#262523'), marginTop: 20 },
  skeletonGrid: { flexDirection: 'row', gap: 10, marginBottom: 30 },
  skeletonQuick: { flex: 1, height: 116, borderRadius: 18, backgroundColor: themeColor('#e6e5e3', '#131211') },
  skeletonLast: { height: 150, borderRadius: 20, backgroundColor: themeColor('#e6e5e3', '#141312') },
  skeletonHistoryCard: { minHeight: 120, flexDirection: 'row', borderRadius: 17, padding: 15, marginBottom: 9, backgroundColor: themeColor('#e8e8e7', '#131211') },
  skeletonDot: { width: 9, height: 9, borderRadius: 5, marginTop: 3, marginRight: 12, backgroundColor: themeColor('#cfcdca', '#2c2b29') },

  renewalStatusCard: { backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 20, padding: 17, marginBottom: 22 },
  renewalStatusTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  renewalStatusKicker: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 9.5, fontFamily: fw('700'), letterSpacing: .9 },
  renewalStatusPill: { backgroundColor: themeColor('#efefec', '#1f1f22'), borderRadius: 999, paddingHorizontal: 8, paddingVertical: 5 },
  renewalStatusPillReady: { backgroundColor: themeColor('#efefee', '#1d1c1a') },
  renewalStatusPillText: { color: themeColor('#716e68', '#a4a29d'), fontSize: 9, fontFamily: fw('700') },
  renewalStatusPillTextReady: { color: themeColor('#0b7a56', '#5fd4a4') },
  renewalStatusTitle: { color: themeColor('#1b1a19', '#fff'), fontSize: 17, fontFamily: fw('700'), marginTop: 12 },
  renewalStatusText: { fontFamily: FONTE.r, color: themeColor('#64615c', '#a6a39e'), fontSize: 12.5, lineHeight: 18, marginTop: 5 },
  renewalStatusAction: { color: '#12a875', fontSize: 12, fontFamily: fw('700'), marginTop: 11 },
  renewalLoading: { minHeight: 300, alignItems: 'center', justifyContent: 'center', gap: 10 },
  renewalLoadingText: { fontFamily: FONTE.r, color: themeColor('#716e68', '#8d8a85'), fontSize: 12 },
  renewalHero: { backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 22, padding: 20, marginBottom: 18 },
  renewalHeroKicker: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 10, fontFamily: fw('700'), letterSpacing: 1 },
  renewalHeroTitle: { color: themeColor('#1b1a19', '#fff'), fontSize: 22, lineHeight: 28, fontFamily: fw('700'), marginTop: 9 },
  renewalHeroText: { fontFamily: FONTE.r, color: themeColor('#64615c', '#a6a39e'), fontSize: 13, lineHeight: 20, marginTop: 8 },
  renewalTimeline: { backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 18, padding: 17, marginBottom: 14 },
  renewalStep: { flexDirection: 'row', minHeight: 48, marginBottom: 2 },
  renewalStepRail: { width: 30, alignItems: 'center' },
  renewalStepDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: 'rgba(128,140,134,0.28)', alignItems: 'center', justifyContent: 'center', backgroundColor: themeColor('#ffffff', '#161618') },
  renewalStepDotDone: { borderColor: '#12a875', backgroundColor: '#12a875' },
  renewalStepDotActive: { borderColor: '#12a875' },
  renewalStepCheck: { color: '#ffffff', fontSize: 12, fontFamily: fw('700') },
  renewalStepLine: { flex: 1, width: 1.5, backgroundColor: themeColor('#ffffff', '#161618'), marginVertical: 4 },
  renewalStepLineDone: { backgroundColor: '#12a875' },
  renewalStepText: { color: themeColor('#7d7a74', '#807d77'), fontSize: 13, fontFamily: fw('700'), paddingTop: 2, marginLeft: 9 },
  renewalStepTextActive: { color: themeColor('#1b1a19', '#f2f2f1') },
  renewalDocumentCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 18, padding: 15, marginBottom: 14 },
  renewalDocumentTitle: { color: themeColor('#1b1a19', '#f2f2f1'), fontSize: 14, fontFamily: fw('700') },
  renewalDocumentText: { color: '#4fbf8f', fontSize: 11.5, fontFamily: fw('700'), marginTop: 4 },
  renewalTracking: { backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 16, padding: 15, marginBottom: 14 },
  renewalTrackingLabel: { color: themeColor('#716e68', '#807d77'), fontSize: 9.5, fontFamily: fw('700'), letterSpacing: .8 },
  renewalTrackingCode: { color: themeColor('#1b1a19', '#fff'), fontSize: 16, fontFamily: fw('700'), marginTop: 7, letterSpacing: .5 },
  renewalUpdatedHint: { fontFamily: FONTE.r, color: themeColor('#7d7a74', '#807d77'), textAlign: 'center', fontSize: 11, marginTop: 8, marginBottom: 8 },

  pageWrap: { padding: 20, paddingBottom: 50 },
  pageWrapFlex: { flex: 1, minHeight: 0, padding: 20, paddingBottom: 10 },
  consultaProgressWrap: { marginTop: -10, marginBottom: 20 },
  consultaProgressHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 },
  consultaProgressLabel: { color: themeColor('#3d3b38', '#e3e2e0'), fontSize: 12, fontFamily: fw('700') },
  consultaProgressCount: { color: themeColor('#7d7a74', '#807d77'), fontSize: 11, fontFamily: fw('700') },
  consultaProgress: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  consultaSegment: { flex: 1, height: 4, borderRadius: 999, backgroundColor: themeColor('#ffffff', '#161618') },
  consultaSegmentActive: { backgroundColor: '#12a875' },
  consultaSwipeHint: { fontFamily: FONTE.r, color: themeColor('#7d7a74', '#807d77'), fontSize: 10.5, marginTop: 7, textAlign: 'right' },
  pageHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 },
  serviceList: { gap: 12 },
  serviceCard: { minHeight: 148, borderRadius: 22, padding: 18, backgroundColor: themeColor('#ffffff', '#161618') },
  serviceCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 },
  serviceCode: { color: themeColor('#a5a29d', '#5f5c57'), fontSize: 12, fontFamily: fw('700'), letterSpacing: 1 },
  serviceStatus: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 999, backgroundColor: themeColor('#efefee', '#1d1c1a') },
  serviceStatusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#12a875' },
  serviceStatusText: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 9, fontFamily: fw('700'), letterSpacing: .8 },
  serviceTitle: { color: themeColor('#1b1a19', '#fff'), fontSize: 21, fontFamily: fw('700'), letterSpacing: -.3 },
  serviceText: { fontFamily: FONTE.r, color: themeColor('#716e68', '#8d8a85'), fontSize: 12.5, lineHeight: 18, marginTop: 5 },
  serviceAction: { color: '#12a875', fontSize: 12, fontFamily: fw('700'), marginTop: 16 },
  internalWebHeader: { height: 62, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  codigoJornada: { fontSize: 26, letterSpacing: 10, textAlign: 'center', fontFamily: fw('700') },
  loginLinks: { flexDirection: 'row', justifyContent: 'center', gap: 22 },
  webWrap: { flex: 1, overflow: 'hidden', backgroundColor: themeColor('#f5f5f3', '#0b0b0c') },
  webView: { flex: 1, backgroundColor: 'transparent' },
  webLoading: { position: 'absolute', zIndex: 5, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: themeColor('#f5f5f3', '#0b0b0c') },
  webLoadingText: { fontFamily: FONTE.r, color: themeColor('#716e68', '#8d8a85'), fontSize: 12 },
  backButton: { width: 42, height: 42, borderRadius: 14, backgroundColor: themeColor('#efefec', '#1f1f22'), alignItems: 'center', justifyContent: 'center' },
  backText: { fontFamily: FONTE.r, color: themeColor('#1b1a19', '#fff'), fontSize: 30, lineHeight: 32, marginTop: -3 },
  pageTitle: { color: themeColor('#1b1a19', '#fff'), fontSize: 20, fontFamily: fw('700') },
  pageLead: { color: themeColor('#6a6761', '#b2b0ac'), lineHeight: 21, marginTop: -7, marginBottom: 18 },
  profileHero: { alignItems: 'center', marginBottom: 22 },
  profileAvatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: themeColor('#efefec', '#1f1f22'), alignItems: 'center', justifyContent: 'center' },
  profileAvatarText: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 27, fontFamily: fw('700') },
  profileName: { color: themeColor('#1b1a19', '#fff'), fontSize: 22, fontFamily: fw('700'), marginTop: 13, textAlign: 'center' },
  profileHint: { fontFamily: FONTE.r, color: themeColor('#716e68', '#8d8a85'), fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 5, maxWidth: 290 },
  profileCard: { backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 18, paddingHorizontal: 17 },
  infoRow: { paddingVertical: 15, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(128,140,134,0.28)' },
  infoLabel: { color: themeColor('#716e68', '#7d7a74'), fontSize: 11, fontFamily: fw('700'), letterSpacing: .6, textTransform: 'uppercase' },
  infoValue: { color: themeColor('#1b1a19', '#fff'), fontSize: 15, fontFamily: fw('700'), marginTop: 5 },
  supportButton: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 66, borderRadius: 18, paddingHorizontal: 15, marginTop: 14, backgroundColor: themeColor('#ffffff', '#161618') },
  supportIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: themeColor('#ffffff', '#161618') },
  supportBubble: { width: 19, height: 15, borderWidth: 1.6, borderColor: '#1f9a6c', borderRadius: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2.2 },
  supportBubbleDot: { width: 2.5, height: 2.5, borderRadius: 2, backgroundColor: themeColor('#0b7a56', '#5fd4a4') },
  supportTitle: { color: themeColor('#1b1a19', '#f2f2f1'), fontSize: 14.5, fontFamily: fw('700') },
  supportText: { fontFamily: FONTE.r, color: themeColor('#716e68', '#8d8a85'), fontSize: 11.5, marginTop: 3 },
  supportArrow: { fontFamily: FONTE.r, color: themeColor('#88857e', '#7d7a73'), fontSize: 24, marginTop: -1 },
  profileSection: { color: themeColor('#716e68', '#8b8882'), fontSize: 11, fontFamily: fw('700'), letterSpacing: .7, textTransform: 'uppercase', marginTop: 22, marginBottom: 8, marginLeft: 4 },
  profileList: { backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 18, paddingHorizontal: 16 },
  profileRow: { flexDirection: 'row', alignItems: 'center', minHeight: 64, paddingVertical: 12 },
  profileRowDivider: { height: StyleSheet.hairlineWidth, backgroundColor: themeColor('#ffffff', '#161618') },
  profileRowTitle: { color: themeColor('#1b1a19', '#f2f2f1'), fontSize: 15, fontFamily: fw('700') },
  profileRowText: { fontFamily: FONTE.r, color: themeColor('#716e68', '#8d8a85'), fontSize: 12, lineHeight: 17, marginTop: 3 },
  profileFootnote: { fontFamily: FONTE.r, color: themeColor('#86827b', '#7b7871'), fontSize: 11.5, lineHeight: 17, marginTop: 14, marginHorizontal: 6 },
  profileLogout: { borderRadius: 15, minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 26, backgroundColor: themeColor('#ffffff', '#161618') },
  profileLogoutText: { color: themeColor('#1b1a19', '#f2f2f1'), fontSize: 14.5, fontFamily: fw('700') },
  profileDelete: { alignItems: 'center', paddingVertical: 18, marginBottom: 12 },
  profileDeleteText: { color: themeColor('#c2413b', '#f0898f'), fontSize: 13, fontFamily: fw('700') },
  profileNotice: { backgroundColor: themeColor('#efefee', '#1d1c1a'), borderRadius: 16, padding: 16, marginTop: 14 },
  profileNoticeTitle: { color: themeColor('#0b7a56', '#5fd4a4'), fontFamily: fw('700'), fontSize: 13 },
  profileNoticeText: { fontFamily: FONTE.r, color: themeColor('#6a6761', '#b2b0ac'), lineHeight: 19, fontSize: 12.5, marginTop: 6 },
  reviewButton: { borderWidth: 1, borderColor: '#12a875', backgroundColor: '#0c2a20', borderRadius: 15, minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 24 },
  reviewButtonText: { color: '#5fd4a4', fontSize: 14, fontFamily: fw('700') },
  logoutButton: { borderWidth: 1, borderColor: '#603438', backgroundColor: '#1a1112', borderRadius: 15, minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 28 },
  logoutButtonText: { color: '#ff9ca5', fontSize: 14, fontFamily: fw('700') },

  consultDataScroll: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 14 },
  consultIntro: { fontFamily: FONTE.r, color: themeColor('#6a6761', '#b2b0ac'), fontSize: 13, marginTop: -5, marginBottom: 10 },
  choiceRow: { flexDirection: 'row', gap: 10, marginBottom: 11 },
  choiceCard: { flex: 1, minHeight: 94, borderRadius: 17, backgroundColor: themeColor('#ffffff', '#161618'), padding: 13 },
  choiceCardActive: { backgroundColor: themeColor('#ffffff', '#161618') },
  radio: { width: 19, height: 19, borderRadius: 10, borderWidth: 1.5, borderColor: '#5c5954', alignItems: 'center', justifyContent: 'center', marginBottom: 9 },
  radioActive: { borderColor: '#12a875' },
  radioInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#12a875' },
  choiceTitle: { color: themeColor('#1b1a19', '#fff'), fontSize: 15, fontFamily: fw('700') },
  choiceSubtitle: { fontFamily: FONTE.r, color: themeColor('#716e68', '#8f8b85'), fontSize: 12, lineHeight: 17, marginTop: 5 },
  identityCard: { backgroundColor: '#f9f9f9', borderRadius: 17, paddingHorizontal: 15, paddingVertical: 12, marginBottom: 14 },
  identityKicker: { color: '#0b7a56', fontSize: 10, fontFamily: fw('700'), letterSpacing: 1 },
  identityName: { color: '#1b1a19', fontSize: 16.5, fontFamily: fw('700'), marginTop: 5 },
  identityMeta: { color: themeColor('#5d5b56', '#8d8a84'), fontSize: 12.5, fontFamily: fw('500'), marginTop: 5 },
  formCard: { backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 18, paddingHorizontal: 16, paddingVertical: 13, marginBottom: 18 },
  inputLabelDark: { color: themeColor('#3d3b38', '#dcdbd9'), fontSize: 12.5, fontFamily: fw('700'), marginBottom: 6 },
  darkInput: { fontFamily: FONTE.r, backgroundColor: themeColor('#efefec', '#1f1f22'), borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 11, color: themeColor('#1b1a19', '#fff'), fontSize: 15 },
  formSectionTitle: { color: themeColor('#1b1a19', '#fff'), fontSize: 16.5, fontFamily: fw('700'), marginBottom: 8 },
  textArea: { minHeight: 92, paddingTop: 12 },
  counter: { fontFamily: FONTE.r, color: '#706d67', fontSize: 10.5, textAlign: 'right', marginTop: -8, marginBottom: 10 },
  flowPreview: { backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 17, padding: 13, marginBottom: 4 },
  flowPreviewTitle: { color: themeColor('#1b1a19', '#fff'), fontSize: 13.5, fontFamily: fw('700'), marginBottom: 10 },
  flowCompact: { flexDirection: 'row', gap: 8 },
  flowChip: { flex: 1, minHeight: 58, borderRadius: 13, paddingHorizontal: 9, paddingVertical: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: themeColor('#efefec', '#1f1f22') },
  flowChipNumber: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: themeColor('#efefee', '#1d1c1a') },
  flowChipNumberText: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 10, fontFamily: fw('700') },
  flowChipTitle: { color: themeColor('#3d3b38', '#eeeeed'), fontSize: 10.5, fontFamily: fw('700'), marginTop: 5, textAlign: 'center' },
  stickyCta: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 8, backgroundColor: themeColor('#f5f5f3', '#0b0b0c') },
  flowRow: { flexDirection: 'row', gap: 12, paddingVertical: 10 },
  flowNumber: { width: 28, height: 28, borderRadius: 14, backgroundColor: themeColor('#efefee', '#1d1c1a'), alignItems: 'center', justifyContent: 'center' },
  flowNumberText: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 12, fontFamily: fw('700') },
  flowTitle: { color: themeColor('#1b1a19', '#fff'), fontSize: 13.5, fontFamily: fw('700') },
  flowText: { fontFamily: FONTE.r, color: themeColor('#716e68', '#8d8a85'), fontSize: 12, lineHeight: 17, marginTop: 3 },

  paidBadge: { alignSelf: 'flex-start', backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, marginTop: -8, marginBottom: 12 },
  paidBadgeText: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 9.5, fontFamily: fw('700'), letterSpacing: .7 },
  triageProgressRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 12 },
  triageProgressText: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 10.5, fontFamily: fw('700'), letterSpacing: .8 },
  triageChat: { flex: 1, minHeight: 0, marginTop: 2 },
  triageChatContent: { paddingBottom: 18, gap: 11 },
  patientBubble: { alignSelf: 'stretch', backgroundColor: themeColor('#efefee', '#1d1c1a'), borderRadius: 17, padding: 15 },
  patientBubbleLabel: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 9.5, fontFamily: fw('700'), letterSpacing: .8, marginBottom: 6 },
  patientBubbleText: { fontFamily: FONTE.r, color: themeColor('#2e2d2b', '#e2e1e0'), lineHeight: 20, fontSize: 14 },
  aiBubble: { alignSelf: 'flex-start', maxWidth: '88%', backgroundColor: '#f9f9f9', borderRadius: 17, borderBottomLeftRadius: 5, padding: 14 },
  aiBubbleLabel: { color: '#0b7a56', fontSize: 9.5, fontFamily: fw('700'), letterSpacing: .8, marginBottom: 5 },
  aiBubbleText: { fontFamily: FONTE.r, color: '#2e2d2b', lineHeight: 20, fontSize: 14 },
  userBubble: { alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: '#12a875', borderRadius: 17, borderBottomRightRadius: 5, paddingHorizontal: 14, paddingVertical: 11 },
  userBubbleText: { color: '#ffffff', lineHeight: 19, fontSize: 14, fontFamily: fw('600') },
  triageComposer: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 9, paddingTop: 10, paddingBottom: Platform.OS === 'android' ? 34 : 2, backgroundColor: themeColor('#f5f5f3', '#0b0b0c') },
  triageInput: { fontFamily: FONTE.r, flex: 1, minHeight: 50, maxHeight: 105, backgroundColor: themeColor('#efefec', '#1f1f22'), borderRadius: 15, paddingHorizontal: 14, paddingVertical: 13, color: themeColor('#1b1a19', '#fff'), fontSize: 15 },
  sendButton: { width: 50, height: 50, borderRadius: 15, backgroundColor: '#12a875', alignItems: 'center', justifyContent: 'center' },
  sendButtonDisabled: { opacity: .35 },
  sendButtonText: { color: '#ffffff', fontSize: 24, fontFamily: fw('700'), marginTop: -2 },
  typingRow: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 20, paddingHorizontal: 2 },
  typingDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#12a875', opacity: .65 },

  queueHero: { alignItems: 'center', paddingVertical: 22, paddingHorizontal: 8 },
  queueCheck: { width: 68, height: 68, borderRadius: 34, backgroundColor: themeColor('#efefee', '#1d1c1a'), borderWidth: 1, borderColor: 'rgba(128,140,134,0.28)', alignItems: 'center', justifyContent: 'center' },
  queueCheckText: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 31, fontFamily: fw('700') },
  queueTitle: { color: themeColor('#1b1a19', '#fff'), fontSize: 25, fontFamily: fw('700'), marginTop: 15 },
  queueText: { fontFamily: FONTE.r, color: themeColor('#6a6761', '#b2b0ac'), fontSize: 13.5, lineHeight: 20, textAlign: 'center', marginTop: 8 },
  queueCard: { backgroundColor: themeColor('#ffffff', '#161618'), borderWidth: 1, borderColor: 'rgba(128,140,134,0.28)', borderRadius: 18, padding: 17, marginBottom: 15 },
  queueKicker: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 10, fontFamily: fw('700'), letterSpacing: .8 },
  queueCardTitle: { color: themeColor('#1b1a19', '#fff'), fontSize: 18, fontFamily: fw('700'), marginTop: 12 },
  queueCardText: { fontFamily: FONTE.r, color: themeColor('#716e68', '#8d8a85'), fontSize: 12.5, lineHeight: 19, marginTop: 6 },
});

// Respostas de um toque para as perguntas mais comuns da triagem.
function respostasRapidas(pergunta: string): string[] {
  const q = pergunta.toLowerCase();
  if (/atestado|receita|declara[çc][ãa]o|documento/.test(q)) return ['Atestado', 'Receita', 'Atestado e receita', 'Não preciso'];
  if (/h[áa] quanto tempo|desde quando|quando (come[çc]ou|iniciou)/.test(q)) return ['Hoje', '1 a 3 dias', '4 a 7 dias', 'Mais de uma semana'];
  if (/alergi/.test(q) && /medica|rem[ée]dio/.test(q)) return ['Não tenho alergia e não uso remédios', 'Tenho alergia', 'Uso remédio contínuo'];
  if (/alergi/.test(q)) return ['Não tenho alergia', 'Tenho alergia'];
  if (/(uso|usa|toma).*(medica|rem[ée]dio)|medica[çc][ãa]o cont[íi]nua/.test(q)) return ['Não uso', 'Uso remédio contínuo'];
  if (/\?\s*$/.test(q) && /^(voc[êe] (tem|teve|est[áa]|sente)|tem |est[áa] |houve |teve )/.test(q)) return ['Sim', 'Não'];
  return [];
}

// Triagem e espera, na identidade da home.
const tj = StyleSheet.create({
  lista: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 18, gap: 10 },
  eu: { alignSelf: 'flex-end', maxWidth: '84%', backgroundColor: '#1E5A41', borderRadius: 18, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 10 },
  euT: { fontFamily: FONTE.r, color: '#fff', fontSize: 15.5, lineHeight: 21 },
  ela: { alignSelf: 'flex-start', maxWidth: '88%', backgroundColor: COR.campo, borderRadius: 18, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 11, borderWidth: StyleSheet.hairlineWidth, borderColor: COR.linha },
  elaT: { fontFamily: FONTE.r, color: COR.tinta, fontSize: 15.5, lineHeight: 22 },
  digitando: { flexDirection: 'row', gap: 5, paddingVertical: 15 },
  ponto: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#9FC7B1' },
  tentar: { alignSelf: 'center', backgroundColor: '#1E5A41', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 14, marginTop: 6 },
  tentarT: { color: '#fff', fontFamily: fw('700') },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 14, marginBottom: 10, marginTop: 4, minHeight: 56, borderRadius: 24, backgroundColor: COR.campo, paddingLeft: 16, paddingRight: 6, borderWidth: StyleSheet.hairlineWidth, borderColor: COR.linha },
  input: { fontFamily: FONTE.r, flex: 1, minWidth: 0, color: COR.tinta, fontSize: 16, paddingVertical: 12 },
  enviar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#116848', alignItems: 'center', justifyContent: 'center' },
  cardT: { color: COR.tinta, fontSize: 16, fontFamily: fw('700'), letterSpacing: -0.2 },
  cardD: { fontFamily: FONTE.r, color: COR.apagado, fontSize: 14, lineHeight: 20, marginTop: 6 },
  vivoRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: -6 },
  vivo: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#2E8A5E' },
});
