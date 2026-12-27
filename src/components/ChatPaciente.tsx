import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  AppState,
  Alert,
  DynamicColorIOS,
  Linking,
  Image,
  KeyboardAvoidingView,
  Keyboard,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import {
  useAudioPlayer,
  useAudioPlayerStatus,
} from 'expo-audio';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { WebView } from 'react-native-webview';
import ThemeToggle from './ThemeToggle';
import {
  carregarChatPacienteV2,
  carregarReaberturaPaciente,
  solicitarReaberturaPaciente,
  enviarAnexoChatPacienteV2,
  enviarMensagemChatPacienteV2,
  type MensagemChatV2,
  type UploadChatPaciente,
} from '../api/chatV2';
import { carregarAvaliacaoAtendimento, salvarAvaliacaoAtendimento } from '../api/avaliacao';
import { chatSomenteLeitura, type ReaberturaPaciente } from '../api/reaberturaState';
import { FONTE, fw } from '../theme/fontes';

function themeColor(light: string, dark: string) {
  return Platform.OS === 'ios' ? DynamicColorIOS({ light, dark }) : dark;
}

type Props = {
  atendimentoId: number;
  medicoNome?: string | null;
  onVoltar: () => void;
  somenteLeitura?: boolean;
  avaliavel?: boolean;
};

type SwipeProps = {
  mensagem: MensagemChatV2;
  somenteLeitura: boolean;
  onReply: (mensagem: MensagemChatV2) => void;
  children: React.ReactNode;
};

type ViewerState = {
  url: string;
  name: string;
  type: 'pdf' | 'imagem';
} | null;

const MAX_FILE_SIZE = 15 * 1024 * 1024;

function ClipIcon({ color = '#a6a49f' }: { color?: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path d="M8.5 12.7 14.9 6.3a3.1 3.1 0 0 1 4.4 4.4l-8.2 8.2a5 5 0 0 1-7.1-7.1l8-8" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function CameraIcon({ color = '#a6a49f' }: { color?: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path d="M8.2 6.5 9.6 4.5h4.8l1.4 2h2.7a2 2 0 0 1 2 2v8.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V8.5a2 2 0 0 1 2-2h2.7Z" stroke={color} strokeWidth="1.7" strokeLinejoin="round" />
      <Circle cx="12" cy="12.8" r="3.2" stroke={color} strokeWidth="1.7" />
    </Svg>
  );
}

function PhotoIcon({ color = '#a6a49f' }: { color?: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Rect x="3.5" y="4" width="17" height="16" rx="2.4" stroke={color} strokeWidth="1.7" />
      <Circle cx="9" cy="9" r="1.6" stroke={color} strokeWidth="1.5" />
      <Path d="m5.8 17 4.2-4.1 3.1 3 2.2-2.2 2.9 3.3" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function FileIcon({ color = '#a6a49f' }: { color?: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path d="M6 3.8h7.2L18 8.6v11.6H6V3.8Z" stroke={color} strokeWidth="1.7" strokeLinejoin="round" />
      <Path d="M13.2 3.8v4.8H18" stroke={color} strokeWidth="1.7" strokeLinejoin="round" />
      <Line x1="8.8" y1="13" x2="15.4" y2="13" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
      <Line x1="8.8" y1="16" x2="13.2" y2="16" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
    </Svg>
  );
}

function MicIcon({ color = '#a6a49f' }: { color?: string }) {
  return (
    <Svg width={21} height={21} viewBox="0 0 24 24" fill="none">
      <Rect x="8.5" y="3.5" width="7" height="11" rx="3.5" stroke={color} strokeWidth="1.8" />
      <Path d="M5.8 11.5a6.2 6.2 0 0 0 12.4 0M12 17.7v2.8M9.3 20.5h5.4" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </Svg>
  );
}

function SendIcon({ color = '#ffffff' }: { color?: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path d="M5 12h13M13 7l5 5-5 5" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function ReplyIcon({ color = '#9c9994' }: { color?: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Path d="m10 7-5 5 5 5M5 12h7.5c3.8 0 6.5 2 6.5 5.5" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function DeliveryChecks({ read }: { read: boolean }) {
  const color = read ? '#12a875' : themeColor('#7d7a73', '#807d76');
  return (
    <Svg width={read ? 18 : 12} height={11} viewBox={read ? '0 0 18 11' : '0 0 12 11'} fill="none">
      <Path d="M1 5.7 3.6 8.3 8.9 2.5" stroke={color} strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" />
      {read ? <Path d="M6.2 5.7 8.8 8.3 14.1 2.5" stroke={color} strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" /> : null}
    </Svg>
  );
}

function CloseIcon({ color = '#b2b0ac' }: { color?: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Path d="m7 7 10 10M17 7 7 17" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </Svg>
  );
}

function PlayIcon({ playing }: { playing: boolean }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      {playing ? (
        <>
          <Rect x="7" y="6" width="3.5" height="12" rx="1" fill="#5fd4a4" />
          <Rect x="13.5" y="6" width="3.5" height="12" rx="1" fill="#5fd4a4" />
        </>
      ) : (
        <Path d="m8 6 10 6-10 6V6Z" fill="#5fd4a4" />
      )}
    </Svg>
  );
}

function formatDuration(seconds: number) {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.round(seconds)) : 0;
  const min = Math.floor(safe / 60);
  const sec = safe % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

function AudioMessage({ url }: { url: string }) {
  const player = useAudioPlayer(url, { updateInterval: 250, downloadFirst: true });
  const status = useAudioPlayerStatus(player);
  const progress = status.duration > 0 ? Math.min(1, status.currentTime / status.duration) : 0;

  function toggle() {
    if (status.playing) {
      player.pause();
      return;
    }
    if (status.didJustFinish) player.seekTo(0);
    player.play();
  }

  return (
    <View style={styles.audioCard}>
      <Pressable onPress={toggle} style={styles.audioPlay} accessibilityLabel={status.playing ? 'Pausar áudio' : 'Reproduzir áudio'}>
        <PlayIcon playing={status.playing} />
      </Pressable>
      <View style={styles.audioBody}>
        <View style={styles.audioTrack}><View style={[styles.audioProgress, { width: `${progress * 100}%` }]} /></View>
        <Text style={styles.audioTime}>{formatDuration(status.currentTime)} · {formatDuration(status.duration)}</Text>
      </View>
    </View>
  );
}

function SwipeMessage({ mensagem, somenteLeitura, onReply, children }: SwipeProps) {
  const x = useRef(new Animated.Value(0)).current;
  const maxSwipeX = useRef(0);
  const responder = useMemo(
    () => PanResponder.create({
      onMoveShouldSetPanResponder: (_event, gesture) =>
        !somenteLeitura && gesture.dx > 5 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 0.45,
      onPanResponderGrant: () => {
        maxSwipeX.current = 0;
      },
      onPanResponderMove: (_event, gesture) => {
        const dx = Math.max(0, gesture.dx);
        maxSwipeX.current = Math.max(maxSwipeX.current, dx);
        x.setValue(Math.min(78, dx));
      },
      onPanResponderRelease: (_event, gesture) => {
        const alcance = Math.max(maxSwipeX.current, Math.max(0, gesture.dx));
        if (alcance >= 24) onReply(mensagem);
        maxSwipeX.current = 0;
        Animated.spring(x, { toValue: 0, useNativeDriver: true, damping: 18, stiffness: 240 }).start();
      },
      onPanResponderTerminate: () => {
        maxSwipeX.current = 0;
        Animated.spring(x, { toValue: 0, useNativeDriver: true, damping: 18, stiffness: 240 }).start();
      },
    }),
    [mensagem, onReply, somenteLeitura, x],
  );

  const hintOpacity = x.interpolate({ inputRange: [0, 7, 24], outputRange: [0, 0.4, 1], extrapolate: 'clamp' });
  const hintScale = x.interpolate({ inputRange: [0, 24], outputRange: [0.86, 1], extrapolate: 'clamp' });

  return (
    <View style={styles.swipeWrap}>
      {!somenteLeitura ? (
        <Animated.View style={[styles.replyHint, { opacity: hintOpacity, transform: [{ scale: hintScale }] }]} pointerEvents="none">
          <ReplyIcon />
        </Animated.View>
      ) : null}
      <Animated.View style={{ transform: [{ translateX: x }] }} {...responder.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}

function resumoMensagem(mensagem?: MensagemChatV2 | null) {
  if (!mensagem) return '';
  if (mensagem.texto?.trim()) return mensagem.texto.trim().replace(/\s+/g, ' ').slice(0, 105);
  if (mensagem.arquivo_nome) return mensagem.arquivo_nome;
  return mensagem.arquivo_tipo === 'audio' ? 'Mensagem de áudio' : 'Documento';
}

function RatingStar({ active, onPress }: { active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.ratingStarButton} accessibilityRole="button" accessibilityLabel={active ? 'Estrela selecionada' : 'Selecionar estrela'}>
      <Svg width={30} height={30} viewBox="0 0 24 24" fill="none">
        <Path
          d="m12 3.2 2.55 5.18 5.72.83-4.14 4.03.98 5.69L12 16.24l-5.11 2.69.98-5.69-4.14-4.03 5.72-.83L12 3.2Z"
          fill={active ? '#5fd4a4' : 'transparent'}
          stroke={active ? '#5fd4a4' : themeColor('#9b9892', '#6c6964')}
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
      </Svg>
    </Pressable>
  );
}

function AvaliacaoConsulta({ atendimentoId, medicoNome }: { atendimentoId: number; medicoNome?: string | null }) {
  const [carregando, setCarregando] = useState(true);
  const [permitida, setPermitida] = useState(false);
  const [estrelas, setEstrelas] = useState(0);
  const [comentario, setComentario] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [salva, setSalva] = useState(false);

  useEffect(() => {
    let ativo = true;
    carregarAvaliacaoAtendimento(atendimentoId)
      .then((data) => {
        if (!ativo) return;
        setPermitida(!!data.avaliavel);
        if (data.avaliacao) setSalva(true);
      })
      .catch(() => {})
      .finally(() => { if (ativo) setCarregando(false); });
    return () => { ativo = false; };
  }, [atendimentoId]);

  async function salvar() {
    if (estrelas < 1 || salvando) return;
    setSalvando(true);
    try {
      await salvarAvaliacaoAtendimento(atendimentoId, estrelas, comentario);
      setSalva(true);
      setEstrelas(0);
      setComentario('');
    } catch (error) {
      Alert.alert('Não foi possível salvar', error instanceof Error ? error.message : 'Tente novamente em instantes.');
    } finally {
      setSalvando(false);
    }
  }

  if (carregando || !permitida) return null;

  if (salva) {
    return (
      <View style={styles.ratingThanks}>
        <Text style={styles.ratingThanksTitle}>Obrigado pelo seu feedback</Text>
        <Text style={styles.ratingThanksText}>Sua avaliação foi registrada de forma privada pela ConsultaJá24h.</Text>
      </View>
    );
  }

  return (
    <View style={styles.ratingCard}>
      <Text style={styles.ratingEyebrow}>AVALIAÇÃO DO ATENDIMENTO</Text>
      <Text style={styles.ratingTitle}>Como foi seu atendimento{medicoNome ? ' com ' + medicoNome : ''}?</Text>
      <Text style={styles.ratingText}>Sua avaliação é privada e ajuda a ConsultaJá24h a acompanhar a qualidade dos atendimentos.</Text>
      <View style={styles.ratingStars}>
        {[1, 2, 3, 4, 5].map((n) => <RatingStar key={n} active={n <= estrelas} onPress={() => setEstrelas(n)} />)}
      </View>
      {estrelas > 0 ? (
        <>
          <TextInput
            value={comentario}
            onChangeText={(value) => setComentario(value.slice(0, 600))}
            placeholder="Quer deixar um comentário? (opcional)"
            placeholderTextColor={themeColor('#8f8c86', '#77736d')}
            style={styles.ratingInput}
            multiline
            maxLength={600}
            textAlignVertical="top"
          />
          <Pressable onPress={salvar} disabled={salvando} style={[styles.ratingSave, salvando && { opacity: 0.6 }]}>
            {salvando ? <ActivityIndicator size="small" color="#ffffff" /> : <Text style={styles.ratingSaveText}>Enviar avaliação</Text>}
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

export default function ChatPaciente({ atendimentoId, medicoNome, onVoltar, somenteLeitura = false, avaliavel = false }: Props) {
  const [mensagens, setMensagens] = useState<MensagemChatV2[]>([]);
  const [jaEncerrado, setJaEncerrado] = useState(false);
  const [reabertura, setReabertura] = useState<ReaberturaPaciente | null>(null);
  const [reaberturaConsultada, setReaberturaConsultada] = useState(false);
  const [erroReabertura, setErroReabertura] = useState('');
  const [enviandoReabertura, setEnviandoReabertura] = useState(false);
  const [medicoServidor, setMedicoServidor] = useState<string | null>(null);
  const solicitandoRef = useRef(false);
  const versaoReaberturaRef = useRef(0);
  const escopoRef = useRef(atendimentoId);
  escopoRef.current = atendimentoId;
  const historico = somenteLeitura || jaEncerrado;
  const leituraEfetiva = chatSomenteLeitura(reabertura, historico);
  const nomeMedico = medicoNome || medicoServidor;
  const reaberturaAtiva = reabertura?.chat_aberto === true;

  const [texto, setTexto] = useState('');
  const [tecladoAberto, setTecladoAberto] = useState(false);
  const [loading, setLoading] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [respondendo, setRespondendo] = useState<MensagemChatV2 | null>(null);
  const [menuAnexo, setMenuAnexo] = useState(false);
  const [menuAnexoRenderizado, setMenuAnexoRenderizado] = useState(false);
  const [viewer, setViewer] = useState<ViewerState>(null);
  const attachmentAnim = useRef(new Animated.Value(0)).current;
  const scrollRef = useRef<ScrollView | null>(null);
  const inputRef = useRef<TextInput | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', () => setTecladoAberto(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTecladoAberto(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  useEffect(() => {
    let ativo = true;
    let timer: ReturnType<typeof setInterval> | null = null;

    async function carregar(silencioso = false) {
      try {
        const data = await carregarChatPacienteV2(atendimentoId);
        if (!ativo) return;
        setMensagens(data.mensagens || []);
        if (['encerrado', 'finalizado', 'finalizada', 'concluido', 'concluído', 'arquivado', 'cancelado', 'reembolsado', 'expirado'].includes(String(data.atendimento?.status || '').trim().toLowerCase())) setJaEncerrado(true);
        setMedicoServidor(data.atendimento?.medico_nome || null);
        setErro('');
      } catch (error) {
        if (!ativo) return;
        if (!silencioso) setErro(error instanceof Error ? error.message : 'Não foi possível carregar a conversa.');
      } finally {
        if (ativo && !silencioso) setLoading(false);
      }
    }

    carregar();
    if (!leituraEfetiva) timer = setInterval(() => carregar(true), 2500);
    return () => {
      ativo = false;
      if (timer) clearInterval(timer);
    };
  }, [atendimentoId, leituraEfetiva]);

  useEffect(() => {
    setJaEncerrado(false);
    versaoReaberturaRef.current += 1;
    setMedicoServidor(null);
    setReabertura(null);
    setReaberturaConsultada(false);
    setErroReabertura('');
    setEnviandoReabertura(false);
    solicitandoRef.current = false;
  }, [atendimentoId]);

  useEffect(() => {
    if (!historico && !reaberturaAtiva) return;
    let ativo = true;
    let checando = false;
    let suportado = true;
    async function carregarEstado(forcar = false) {
      if (!ativo || checando || solicitandoRef.current || (!forcar && !suportado)) return;
      checando = true;
      const versao = versaoReaberturaRef.current;
      try {
        const estado = await carregarReaberturaPaciente(atendimentoId);
        if (!ativo || solicitandoRef.current || versao !== versaoReaberturaRef.current) return;
        suportado = estado !== null;
        setReabertura(estado);
        if (estado && ['pendente', 'aceita', 'recusada'].includes(estado.status)) setErroReabertura('');
      } catch {
        if (ativo && !solicitandoRef.current && versao === versaoReaberturaRef.current) setReabertura(null);
      } finally {
        if (ativo && versao === versaoReaberturaRef.current) setReaberturaConsultada(true);
        checando = false;
      }
    }
    void carregarEstado(true);
    const timer = setInterval(() => { void carregarEstado(); }, 5000);
    const appSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void carregarEstado(true);
    });
    return () => {
      ativo = false;
      clearInterval(timer);
      appSubscription.remove();
    };
  }, [atendimentoId, historico, reaberturaAtiva]);

  useEffect(() => {
    if (leituraEfetiva) {
      setMenuAnexo(false);
      setRespondendo(null);
    }
  }, [leituraEfetiva]);

  async function solicitarReabertura() {
    if (solicitandoRef.current || reabertura?.pode_solicitar !== true) return;
    solicitandoRef.current = true;
    versaoReaberturaRef.current += 1;
    setEnviandoReabertura(true);
    setErroReabertura('');
    const id = atendimentoId;
    try {
      const estado = await solicitarReaberturaPaciente(id);
      if (escopoRef.current === id) setReabertura(estado);
    } catch (error) {
      if (escopoRef.current !== id) return;
      let confirmado = false;
      try {
        const atual = await carregarReaberturaPaciente(id);
        if (escopoRef.current === id) setReabertura(atual);
        confirmado = !!atual && ['pendente', 'aceita', 'recusada'].includes(atual.status);
      } catch {
        if (escopoRef.current === id) setReabertura(null);
      }
      if (escopoRef.current === id && !confirmado) setErroReabertura(error instanceof Error ? error.message : 'Não foi possível enviar agora.');
    } finally {
      if (escopoRef.current === id) {
        solicitandoRef.current = false;
        setEnviandoReabertura(false);
      }
    }
  }

  function confirmarReabertura() {
    Alert.alert('Solicitar reabertura?', 'Solicite apenas se houve falha de comunicação na consulta original. É permitido um pedido em até 30 minutos após o encerramento. O médico pode avaliá-lo em até 24 horas. Não é uma nova consulta nem um pedido de novos documentos. Para urgências, procure atendimento presencial.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Confirmo e solicito', onPress: () => { void solicitarReabertura(); } },
    ]);
  }

  useEffect(() => {
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  }, [mensagens.length]);

  useEffect(() => {
    if (menuAnexo) {
      setMenuAnexoRenderizado(true);
      attachmentAnim.stopAnimation();
      Animated.spring(attachmentAnim, {
        toValue: 1,
        damping: 19,
        stiffness: 260,
        mass: 0.72,
        useNativeDriver: true,
      }).start();
      return;
    }
    if (!menuAnexoRenderizado) return;
    attachmentAnim.stopAnimation();
    Animated.timing(attachmentAnim, {
      toValue: 0,
      duration: 145,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setMenuAnexoRenderizado(false);
    });
  }, [attachmentAnim, menuAnexo, menuAnexoRenderizado]);

  const mensagensPorId = useMemo(() => {
    const mapa = new Map<number, MensagemChatV2>();
    mensagens.forEach((m) => mapa.set(m.id, m));
    return mapa;
  }, [mensagens]);

  function selecionarResposta(mensagem: MensagemChatV2) {
    if (leituraEfetiva) return;
    setRespondendo(mensagem);
    setMenuAnexo(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function anexarMensagem(mensagem?: MensagemChatV2 | null) {
    if (!mensagem) return;
    setMensagens((atuais) => atuais.some((m) => m.id === mensagem.id) ? atuais : [...atuais, mensagem]);
  }

  async function enviar() {
    const limpo = texto.trim();
    if (!limpo || enviando || leituraEfetiva) return;
    const respostaAtual = respondendo;
    setEnviando(true);
    setTexto('');
    setRespondendo(null);
    try {
      const data = await enviarMensagemChatPacienteV2(atendimentoId, limpo, respostaAtual?.id || null);
      anexarMensagem(data.mensagem);
      setErro('');
    } catch (error) {
      setTexto(limpo);
      setRespondendo(respostaAtual);
      setErro(error instanceof Error ? error.message : 'Não foi possível enviar a mensagem.');
    } finally {
      setEnviando(false);
    }
  }

  async function enviarArquivo(arquivo: UploadChatPaciente, tamanho?: number | null) {
    if (leituraEfetiva || enviando) return;
    if (tamanho && tamanho > MAX_FILE_SIZE) {
      Alert.alert('Arquivo muito grande', 'O limite por anexo é de 15 MB.');
      return;
    }
    const respostaAtual = respondendo;
    setEnviando(true);
    setMenuAnexo(false);
    try {
      const data = await enviarAnexoChatPacienteV2(atendimentoId, arquivo, respostaAtual?.id || null);
      anexarMensagem(data.mensagem);
      setRespondendo(null);
      setErro('');
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Não foi possível enviar o anexo.');
    } finally {
      setEnviando(false);
    }
  }

  function confirmarEnvioArquivo(arquivo: UploadChatPaciente, tamanho?: number | null) {
    if (tamanho && tamanho > MAX_FILE_SIZE) {
      Alert.alert('Arquivo muito grande', 'O limite por anexo é de 15 MB.');
      return;
    }
    Alert.alert(
      'Enviar arquivo?',
      arquivo.name || 'Arquivo selecionado',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Enviar', onPress: () => { void enviarArquivo(arquivo, tamanho); } },
      ],
    );
  }

  async function abrirCamera() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Câmera bloqueada', 'Autorize o acesso à câmera nos Ajustes do iPhone para tirar fotos pelo atendimento.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85, allowsEditing: false });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    confirmarEnvioArquivo({
      uri: asset.uri,
      name: asset.fileName || `Foto_${Date.now()}.jpg`,
      type: asset.mimeType || 'image/jpeg',
    }, asset.fileSize);
  }

  async function abrirFotos() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9, allowsMultipleSelection: false });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    confirmarEnvioArquivo({
      uri: asset.uri,
      name: asset.fileName || `Imagem_${Date.now()}.jpg`,
      type: asset.mimeType || 'image/jpeg',
    }, asset.fileSize);
  }

  async function abrirDocumento() {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    confirmarEnvioArquivo({
      uri: asset.uri,
      name: asset.name || `Documento_${Date.now()}`,
      type: asset.mimeType || 'application/pdf',
    }, asset.size);
  }

  function abrirArquivo(mensagem: MensagemChatV2) {
    const url = String(mensagem.arquivo_url || '').trim();
    if (!/^https:\/\//i.test(url)) {
      setErro('Este arquivo não possui um link válido.');
      return;
    }
    if (mensagem.arquivo_tipo === 'pdf') {
      setViewer({ url, name: mensagem.arquivo_nome || 'Documento.pdf', type: 'pdf' });
      return;
    }
    if (mensagem.arquivo_tipo === 'imagem') {
      setViewer({ url, name: mensagem.arquivo_nome || 'Imagem', type: 'imagem' });
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.topBand} pointerEvents="none" />
      <KeyboardAvoidingView style={styles.screen} behavior="padding" keyboardVerticalOffset={0}>
        <View style={styles.header}>
          <Pressable onPress={onVoltar} style={styles.backButton} accessibilityLabel="Voltar"><Text style={styles.backText}>‹</Text></Pressable>
          <View style={styles.headerCenter}>
            <View style={styles.statusRow}><View style={styles.dot} /><Text style={styles.status}>{leituraEfetiva ? 'Histórico da consulta' : reaberturaAtiva ? 'Atendimento reaberto' : 'Em atendimento'}</Text></View>
            <Text style={styles.doctor} numberOfLines={1} ellipsizeMode="tail">{nomeMedico || 'Médico da ConsultaJá24h'}</Text>
            <Text style={styles.id}>Atendimento #{atendimentoId}</Text>
          </View>
          <View style={styles.headerToggle}><ThemeToggle sobreVerde /></View>
        </View>

        {loading ? (
          <View style={styles.center}><ActivityIndicator color="#12a875" /></View>
        ) : (
          <ScrollView
            ref={scrollRef}
            style={styles.messages}
            contentContainerStyle={styles.messagesContent}
            keyboardShouldPersistTaps="handled"
            onScrollBeginDrag={() => setMenuAnexo(false)}
          >
            <View style={styles.notice}>
              <Text style={styles.noticeText}>{leituraEfetiva ? 'Esta conversa foi encerrada e permanece disponível para consulta e acesso aos documentos.' : 'Você está falando diretamente com o profissional responsável pelo seu atendimento.'}</Text>
            </View>
            {avaliavel && leituraEfetiva && reaberturaConsultada && reabertura?.status !== 'aceita' ? <AvaliacaoConsulta atendimentoId={atendimentoId} medicoNome={nomeMedico} /> : null}
            {mensagens.length === 0 ? (
              <View style={styles.empty}><Text style={styles.emptyTitle}>Conversa iniciada</Text><Text style={styles.emptyText}>Envie uma mensagem quando quiser complementar alguma informação.</Text></View>
            ) : mensagens.map((m) => {
              const respondida = m.reply_to_id ? mensagensPorId.get(m.reply_to_id) : null;
              const isAudio = m.arquivo_tipo === 'audio' && !!m.arquivo_url;
              return (
                <SwipeMessage key={String(m.id)} mensagem={m} somenteLeitura={leituraEfetiva} onReply={selecionarResposta}>
                  <View style={[styles.messageRow, m.autor === 'paciente' ? styles.mineRow : styles.theirRow]}>
                    <View style={[styles.bubble, m.autor === 'paciente' ? styles.mineBubble : styles.theirBubble]}>
                      {respondida ? (
                        <View style={styles.quotedMessage}>
                          <Text style={styles.quotedAuthor}>{respondida.autor === 'paciente' ? 'Você' : (medicoNome || 'Médico')}</Text>
                          <Text style={styles.quotedText} numberOfLines={2}>{resumoMensagem(respondida)}</Text>
                        </View>
                      ) : null}
                      {isAudio ? <AudioMessage url={String(m.arquivo_url)} /> : null}
                      {m.arquivo_url && !isAudio ? (
                        <Pressable onPress={() => abrirArquivo(m)} style={styles.fileCard}>
                          <View style={styles.fileIcon}>{m.arquivo_tipo === 'imagem' ? <PhotoIcon color="#5fd4a4" /> : <FileIcon color="#5fd4a4" />}</View>
                          <View style={styles.fileMeta}>
                            <Text style={styles.fileName} numberOfLines={2}>{m.arquivo_nome || 'Documento'}</Text>
                            <Text style={styles.fileType}>{m.arquivo_tipo === 'pdf' ? 'Documento PDF' : m.arquivo_tipo === 'imagem' ? 'Imagem' : 'Arquivo'}</Text>
                          </View>
                          <Text style={styles.fileArrow}>›</Text>
                        </Pressable>
                      ) : null}
                      {m.texto ? <Text style={[styles.messageText, m.autor === 'paciente' && styles.mineText]}>{m.texto}</Text> : null}
                      <View style={styles.metaRow}>
                        <Text style={[styles.time, m.autor === 'paciente' && styles.mineTime]}>{new Date(m.criado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</Text>
                        {m.autor === 'paciente' ? <View style={styles.delivery}><DeliveryChecks read={!!m.lido_medico_em} /></View> : null}
                      </View>
                    </View>
                  </View>
                </SwipeMessage>
              );
            })}
            {erro ? <Text style={styles.error}>{erro}</Text> : null}
          </ScrollView>
        )}

        {!loading && (reabertura?.pode_solicitar || reabertura?.status === 'pendente' || reabertura?.status === 'recusada' || reabertura?.status === 'expirada' || (reabertura?.status === 'aceita' && !reaberturaAtiva) || erroReabertura) ? (
          <View style={styles.reaberturaCard} accessibilityLiveRegion="polite">
            {reabertura?.pode_solicitar ? <>
              <Text style={styles.reaberturaTitle}>Houve falha de comunicação?</Text>
              <Text style={styles.reaberturaText}>Você pode solicitar uma única reabertura em até 30 minutos após o encerramento, somente para falhas de comunicação na consulta original. Não inclui nova consulta ou documentos não emitidos.</Text>
              <Pressable
                onPress={confirmarReabertura}
                disabled={enviandoReabertura}
                accessibilityRole="button"
                accessibilityState={{ disabled: enviandoReabertura, busy: enviandoReabertura }}
                style={[styles.reaberturaButton, enviandoReabertura && { opacity: 0.6 }]}
              >
                {enviandoReabertura ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.reaberturaButtonText}>Solicitar reabertura</Text>}
              </Pressable>
            </> : null}
            {reabertura?.status === 'pendente' ? <>
              <Text style={styles.reaberturaTitle}>Solicitação em análise</Text>
              <Text style={styles.reaberturaText}>O médico responsável pode avaliar o pedido em até 24 horas. A conversa continua encerrada até a aprovação.</Text>
            </> : null}
            {reabertura?.status === 'recusada' ? <>
              <Text style={styles.reaberturaTitle}>Reabertura não autorizada</Text>
              <Text style={styles.reaberturaText}>Se precisar de nova avaliação, solicite uma nova consulta.</Text>
            </> : null}
            {reabertura?.status === 'expirada' ? <Text style={styles.reaberturaText}>O prazo para reabertura terminou.</Text> : null}
            {reabertura?.status === 'aceita' && !reaberturaAtiva ? <Text style={styles.reaberturaText}>A conversa reaberta foi encerrada.</Text> : null}
            {erroReabertura ? <Text style={styles.error}>{erroReabertura}</Text> : null}
          </View>
        ) : null}
        {!leituraEfetiva ? (
          <View style={[styles.composerArea, Platform.OS === 'android' && { paddingBottom: tecladoAberto ? 8 : 84 }]}>
            {respondendo ? (
              <View style={styles.replyComposer}>
                <View style={styles.replyComposerBody}>
                  <Text style={styles.replyComposerLabel}>Respondendo a {respondendo.autor === 'paciente' ? 'você' : (medicoNome || 'médico')}</Text>
                  <Text style={styles.replyComposerText} numberOfLines={1}>{resumoMensagem(respondendo)}</Text>
                </View>
                <Pressable onPress={() => setRespondendo(null)} style={styles.replyClose} accessibilityLabel="Cancelar resposta"><CloseIcon /></Pressable>
              </View>
            ) : null}

            <View style={styles.composer}>
              <Pressable onPress={() => setMenuAnexo((v) => !v)} style={styles.iconButton} accessibilityLabel="Anexar"><ClipIcon /></Pressable>
              <TextInput
                ref={inputRef}
                value={texto}
                onChangeText={setTexto}
                onFocus={() => setMenuAnexo(false)}
                placeholder="Escreva uma mensagem..."
                placeholderTextColor="#7b7871"
                style={styles.input}
                multiline={false}
      maxLength={3000}
                editable={!enviando}
                returnKeyType="send"
      blurOnSubmit={false}
                submitBehavior="submit"
                onSubmitEditing={enviar}
              />
              {texto.trim() ? (
                <Pressable onPress={enviar} disabled={enviando} style={[styles.send, enviando && styles.sendDisabled]} accessibilityLabel="Enviar mensagem">{enviando ? <ActivityIndicator color="#ffffff" size="small" /> : <SendIcon />}</Pressable>
              ) : null}
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>

      {menuAnexoRenderizado ? (
        <View style={styles.attachmentOverlay}>
          <Pressable style={styles.attachmentBackdrop} onPress={() => setMenuAnexo(false)} accessibilityLabel="Fechar menu de anexos" />
          <Animated.View
            style={[
              styles.attachmentMenu,
              {
                opacity: attachmentAnim,
                transform: [
                  { translateY: attachmentAnim.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) },
                  { scale: attachmentAnim.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
                ],
              },
            ]}
          >
            <Pressable onPress={abrirCamera} style={styles.attachmentOption}><View style={styles.attachmentIcon}><CameraIcon /></View><Text style={styles.attachmentLabel}>Câmera</Text></Pressable>
            <Pressable onPress={abrirFotos} style={styles.attachmentOption}><View style={styles.attachmentIcon}><PhotoIcon /></View><Text style={styles.attachmentLabel}>Fotos</Text></Pressable>
            <Pressable onPress={abrirDocumento} style={styles.attachmentOption}><View style={styles.attachmentIcon}><FileIcon /></View><Text style={styles.attachmentLabel}>Documento</Text></Pressable>
          </Animated.View>
        </View>
      ) : null}

      <Modal visible={!!viewer} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setViewer(null)}>
        <SafeAreaView style={styles.viewerSafe}>
          <View style={styles.viewerHeader}>
            <Pressable onPress={() => setViewer(null)} style={styles.viewerBack} accessibilityLabel="Fechar documento"><Text style={styles.backText}>‹</Text></Pressable>
            <Text style={styles.viewerTitle} numberOfLines={1}>{viewer?.name || 'Documento'}</Text>
            <Pressable
              onPress={() => viewer?.url && Linking.openURL(viewer.url)}
              style={styles.viewerExternal}
              accessibilityLabel="Abrir documento no navegador"
            >
              <Text style={styles.viewerExternalText}>↗</Text>
            </Pressable>
          </View>
          {viewer?.type === 'imagem' ? (
            <View style={styles.imageViewer}><Image source={{ uri: viewer.url }} style={styles.viewerImage} resizeMode="contain" /></View>
          ) : viewer?.url ? (
            <WebView source={{ uri: viewer.url }} style={styles.webview} startInLoadingState renderLoading={() => <View style={styles.center}><ActivityIndicator color="#12a875" /></View>} />
          ) : null}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: themeColor('#F3F5F1', '#0c1110') },
  screen: { flex: 1, backgroundColor: themeColor('#F3F5F1', '#0c1110') },
  topBand: { position: 'absolute', top: 0, left: 0, right: 0, height: 160, backgroundColor: '#0B1813' },
  header: { minHeight: 86, paddingHorizontal: 14, paddingTop: Platform.OS === 'android' ? 30 : 7, paddingBottom: 13, flexDirection: 'row', alignItems: 'center', backgroundColor: '#0B1813' },
  backButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.10)' },
  backText: { fontFamily: FONTE.r, color: '#ffffff', fontSize: 30, lineHeight: 32, marginTop: -3 },
  headerCenter: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 6 },
  headerToggle: { width: 62, alignItems: 'flex-end' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#9AD88C' },
  status: { flexShrink: 1, fontSize: 12, fontFamily: fw('600'), color: '#9FC7B1' },
  doctor: { marginTop: 3, maxWidth: '100%', color: '#ffffff', fontSize: 16, fontFamily: fw('800'), letterSpacing: -0.3, textAlign: 'center' },
  id: { fontFamily: FONTE.r, marginTop: 2, color: '#9FC7B1', fontSize: 11 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  messages: { flex: 1 },
  messagesContent: { paddingHorizontal: 14, paddingTop: 8, paddingBottom: 20 },
  notice: { alignSelf: 'center', maxWidth: 310, backgroundColor: themeColor('#e8e7e6', '#141312'), borderRadius: 13, paddingVertical: 8, paddingHorizontal: 12, marginBottom: 16 },
  noticeText: { fontFamily: FONTE.r, textAlign: 'center', color: themeColor('#716e68', '#95928c'), fontSize: 11, lineHeight: 16 },
  reaberturaCard: { padding: 14, marginHorizontal: 14, marginBottom: Platform.OS === 'android' ? 22 : 8, borderRadius: 16, backgroundColor: themeColor('#eef7f1', '#11251e'), borderWidth: 1, borderColor: themeColor('#c7e5d3', '#224637'), gap: 6 },
  reaberturaTitle: { fontFamily: fw('700'), fontSize: 14, color: themeColor('#175d43', '#9ae5c3') },
  reaberturaText: { fontFamily: FONTE.r, fontSize: 12, lineHeight: 18, color: themeColor('#396852', '#b3cfbf') },
  reaberturaButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#12845d', marginTop: 5 },
  reaberturaButtonText: { fontFamily: fw('700'), color: '#ffffff', fontSize: 14 },
  ratingCard: { marginBottom: 16, borderRadius: 18, padding: 16, backgroundColor: themeColor('#ffffff', '#161618'), borderWidth: 1, borderColor: 'rgba(128,140,134,0.28)' },
  ratingEyebrow: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 9, fontFamily: fw('700'), letterSpacing: 1 },
  ratingTitle: { marginTop: 7, color: themeColor('#1b1a19', '#f4f4f4'), fontSize: 15, fontFamily: fw('700'), lineHeight: 20 },
  ratingText: { fontFamily: FONTE.r, marginTop: 5, color: themeColor('#716e68', '#93908a'), fontSize: 11.5, lineHeight: 17 },
  ratingStars: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 12, marginBottom: 4 },
  ratingStarButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  ratingInput: { fontFamily: FONTE.r, minHeight: 72, marginTop: 10, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 10, color: themeColor('#1b1a19', '#eeedec'), backgroundColor: themeColor('#efefec', '#1f1f22'), borderWidth: 1, borderColor: 'rgba(128,140,134,0.28)', fontSize: 12.5, lineHeight: 18 },
  ratingSave: { marginTop: 10, minHeight: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#5fd4a4' },
  ratingSaveText: { color: '#ffffff', fontSize: 12.5, fontFamily: fw('700') },
  ratingThanks: { marginBottom: 16, borderRadius: 16, padding: 14, backgroundColor: themeColor('#efefee', '#1d1c1a'), borderWidth: 1, borderColor: 'rgba(128,140,134,0.28)' },
  ratingThanksTitle: { color: themeColor('#1b1a19', '#f4f4f4'), fontSize: 13.5, fontFamily: fw('700') },
  ratingThanksText: { fontFamily: FONTE.r, marginTop: 4, color: themeColor('#716e68', '#93908a'), fontSize: 11.5, lineHeight: 17 },
  empty: { marginTop: 42, alignItems: 'center', paddingHorizontal: 28 },
  emptyTitle: { color: themeColor('#2e2d2b', '#e2e1df'), fontSize: 16, fontFamily: fw('700') },
  emptyText: { fontFamily: FONTE.r, color: themeColor('#716e68', '#817e77'), fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 6 },
  swipeWrap: { position: 'relative' },
  replyHint: { position: 'absolute', left: 9, top: '50%', marginTop: -16, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: themeColor('#efefee', '#1d1c1a') },
  messageRow: { width: '100%', marginVertical: 4 },
  mineRow: { alignItems: 'flex-end' },
  theirRow: { alignItems: 'flex-start' },
  bubble: { maxWidth: '84%', borderRadius: 17, paddingHorizontal: 10, paddingTop: 8, paddingBottom: 6 },
  mineBubble: { backgroundColor: '#1E5A41', borderBottomRightRadius: 6 },
  theirBubble: { backgroundColor: themeColor('#ffffff', '#161618'), borderBottomLeftRadius: 6 },
  quotedMessage: { backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 9, paddingHorizontal: 9, paddingVertical: 7, marginBottom: 7, minWidth: 150 },
  quotedAuthor: { color: themeColor('#0b7a56', '#96938d'), fontSize: 10, fontFamily: fw('700'), marginBottom: 2 },
  quotedText: { fontFamily: FONTE.r, color: themeColor('#64615c', '#9cad a6'.replace(' ','')), fontSize: 11, lineHeight: 15 },
  messageText: { fontFamily: FONTE.r, color: themeColor('#2e2d2b', '#e2e1e0'), fontSize: 14.5, lineHeight: 19 },
  mineText: { color: '#ffffff' },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6, marginTop: 4 },
  time: { fontFamily: FONTE.r, color: themeColor('#86827b', '#7d7a74'), fontSize: 9.5 },
  mineTime: { color: '#9FC7B1' },
  delivery: { width: 18, alignItems: 'flex-end', justifyContent: 'center' },
  fileCard: { minWidth: 230, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 13, padding: 10, marginBottom: 7 },
  fileIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: themeColor('#efefee', '#1d1c1a') },
  fileMeta: { flex: 1, minWidth: 0 },
  fileName: { color: themeColor('#1b1a19', '#f2f2f1'), fontSize: 12.5, fontFamily: fw('700') },
  fileType: { fontFamily: FONTE.r, color: themeColor('#716e68', '#838079'), fontSize: 10.5, marginTop: 2 },
  fileArrow: { fontFamily: FONTE.r, color: themeColor('#716e68', '#7d7a74'), fontSize: 24 },
  audioCard: { minWidth: 230, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 3, marginBottom: 4 },
  audioPlay: { width: 36, height: 36, borderRadius: 18, backgroundColor: themeColor('#efefee', '#1d1c1a'), alignItems: 'center', justifyContent: 'center' },
  audioBody: { flex: 1 },
  audioTrack: { height: 3, borderRadius: 2, backgroundColor: themeColor('#d8d7d5', '#3a3835'), overflow: 'hidden' },
  audioProgress: { height: 3, borderRadius: 2, backgroundColor: '#12a875' },
  audioTime: { fontFamily: FONTE.r, marginTop: 5, color: themeColor('#716e68', '#8d8a83'), fontSize: 9.5 },
  error: { fontFamily: FONTE.r, color: '#f29aa1', textAlign: 'center', fontSize: 11.5, marginTop: 12 },
  composerArea: { paddingHorizontal: 10, paddingTop: 7, paddingBottom: 6, backgroundColor: themeColor('#f5f5f3', '#0b0b0c') },
  composer: { minHeight: 52, flexDirection: 'row', alignItems: 'flex-end', gap: 7, backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 19, padding: 5 },
  iconButton: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  input: { fontFamily: FONTE.r, flex: 1, minHeight: 42, maxHeight: 110, paddingHorizontal: 4, paddingVertical: 10, color: themeColor('#1b1a19', '#f2f2f1'), fontSize: 15 },
  send: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#1E5A41', alignItems: 'center', justifyContent: 'center' },
  sendDisabled: { opacity: 0.55 },
  attachmentOverlay: { ...StyleSheet.absoluteFill, zIndex: 50 },
  attachmentBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'transparent' },
  attachmentMenu: { position: 'absolute', left: 12, bottom: Platform.OS === 'ios' ? 82 : 126, flexDirection: 'row', gap: 7, backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 18, padding: 8, shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: 0, height: 7 }, elevation: 9 },
  attachmentOption: { width: 76, minHeight: 67, borderRadius: 13, alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: themeColor('#ffffff', '#161618') },
  attachmentIcon: { height: 23, justifyContent: 'center' },
  attachmentLabel: { color: themeColor('#5d5a55', '#b2b0ac'), fontSize: 10.5, fontFamily: fw('600') },
  replyComposer: { flexDirection: 'row', alignItems: 'center', backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 13, marginBottom: 6, paddingLeft: 12, minHeight: 48 },
  replyComposerBody: { flex: 1, minWidth: 0 },
  replyComposerLabel: { color: themeColor('#0b7a56', '#96938d'), fontSize: 10.5, fontFamily: fw('700') },
  replyComposerText: { fontFamily: FONTE.r, color: themeColor('#716e68', '#a19e99'), fontSize: 11.5, marginTop: 2 },
  replyClose: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  recordingBar: { minHeight: 52, flexDirection: 'row', alignItems: 'center', backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 19, padding: 5 },
  recordCancel: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  recordDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#e15b64', marginLeft: 3, marginRight: 8 },
  recordingText: { flex: 1, color: themeColor('#5d5a55', '#e2e1e0'), fontSize: 13.5, fontFamily: fw('700') },
  recordSend: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#1E5A41', alignItems: 'center', justifyContent: 'center' },
  viewerSafe: { flex: 1, backgroundColor: themeColor('#f5f5f3', '#0b0b0c') },
  viewerHeader: { minHeight: 64, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  viewerBack: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: themeColor('#ffffff', '#161618') },
  viewerTitle: { flex: 1, marginHorizontal: 10, textAlign: 'center', color: themeColor('#1b1a19', '#f2f2f1'), fontSize: 15, fontFamily: fw('700') },
  viewerExternal: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: themeColor('#ffffff', '#161618') },
  viewerExternalText: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 22, fontFamily: fw('500'), marginTop: -2 },
  webview: { flex: 1, backgroundColor: themeColor('#f5f5f3', '#0b0b0c') },
  imageViewer: { flex: 1, backgroundColor: themeColor('#ffffff', '#161618'), alignItems: 'center', justifyContent: 'center' },
  viewerImage: { width: '100%', height: '100%' },
});
