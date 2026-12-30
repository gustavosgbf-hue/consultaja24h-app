import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  DynamicColorIOS,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

function themeColor(light: string, dark: string) {
  return Platform.OS === 'ios' ? DynamicColorIOS({ light, dark }) : dark;
}
import LegacyApp from '../App';
import {
  carregarAtendimentoEmAndamento,
  consultarStatusAtendimento,
  type AtendimentoEmAndamento,
} from './api/client';
import AtendimentoAtual from './components/AtendimentoAtual';
import AtendimentoEmAndamentoCard from './components/AtendimentoEmAndamentoCard';
import { observarToquesEmPush, registrarPushDoPaciente } from './notifications/push';
import { emitPushNavigation } from './navigation/pushNavigation';
import { carregarReaberturaPaciente } from './api/chatV2';
import { classificarEncerramento, idPushReabertura } from './api/reaberturaState';
import { initializeAndroidAttribution } from './attribution/installAttribution';
import { initializeAppleSearchAdsAttribution } from './attribution/appleSearchAds';
import { trackIosEvent } from './attribution/iosTelemetry';
import { tentarAvaliacaoAposEncerramento } from './storeReview';
import { FONTE, fw } from './theme/fontes';

function AtendimentoAtualAnimado({ atendimento, onVoltar, onAtualizado }: {
  atendimento: AtendimentoEmAndamento;
  onVoltar: () => void;
  onAtualizado: (atual: AtendimentoEmAndamento | null) => void;
}) {
  const x = useRef(new Animated.Value(28)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(x, { toValue: 0, duration: 230, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 190, useNativeDriver: true }),
    ]).start();
  }, [opacity, x]);

  function fechar() {
    Animated.parallel([
      Animated.timing(x, { toValue: 34, duration: 170, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0, duration: 145, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) onVoltar();
    });
  }

  return (
    <Animated.View style={{ flex: 1, opacity, transform: [{ translateX: x }] }}>
      <AtendimentoAtual atendimentoInicial={atendimento} onVoltar={fechar} onAtualizado={onAtualizado} />
    </Animated.View>
  );
}

export default function AppRoot() {
  const [atendimento, setAtendimento] = useState<AtendimentoEmAndamento | null>(null);
  const [modoAtendimento, setModoAtendimento] = useState(false);
  const [mostrarInicio, setMostrarInicio] = useState(false);
  const [conclusaoAtendimentoId, setConclusaoAtendimentoId] = useState<number | null>(null);
  const atendimentoIdRef = useRef<number | null>(null);
  const etapaRef = useRef<AtendimentoEmAndamento['etapa'] | null>(null);
  const chatFechadoManualRef = useRef(false);

  useEffect(() => {
    initializeAndroidAttribution().catch(() => {
      // O tracking nunca pode impedir a abertura nem o atendimento no app.
    });
    initializeAppleSearchAdsAttribution().catch(() => {
      // AdServices é passivo; falhas não podem afetar o app.
    });
    void trackIosEvent('ios_first_open');
  }, []);

  useEffect(() => {
    let ativo = true;
    let checando = false;

    async function recuperar() {
      if (!ativo || checando) return;
      checando = true;
      try {
        const data = await carregarAtendimentoEmAndamento();
        if (!ativo) return;
        let atual = data.atendimento || null;
        // A rota de status consulta o PagBank diretamente quando o webhook
        // ainda não confirmou o PIX. Recarregar evita prender o paciente
        // na etapa de pagamento apesar da cobrança já aprovada.
        if (atual?.etapa === 'pagamento' && atual.pagbank_order_id) {
          try {
            const situacao = await consultarStatusAtendimento(atual.id);
            if (situacao.atendimento?.pagamento_status === 'confirmado') {
              const atualizado = await carregarAtendimentoEmAndamento();
              if (!ativo) return;
              atual = atualizado.atendimento || atual;
              if (atual.etapa === 'pagamento') {
                atual = { ...atual, pagamento_status: 'confirmado', etapa: 'triagem' };
              }
            }
          } catch {
            // A sincronização será tentada novamente no próximo polling.
          }
        }

        if (!atual) {
          // Quando a consulta foi encerrada no servidor, não manter o chat antigo
          // aberto indefinidamente; verificação nativa segue fora da navegação.
          if (atendimentoIdRef.current) {
            try {
              const encerrado = await consultarStatusAtendimento(atendimentoIdRef.current);
              if (!ativo) return;
              if (String(encerrado.atendimento?.status || '').toLowerCase() === 'encerrado') {
                const idEncerrado = atendimentoIdRef.current;
                const tipoEncerramento = await classificarEncerramento(idEncerrado, carregarReaberturaPaciente);
                if (!ativo) return;
                if (tipoEncerramento === 'original') {
                  setConclusaoAtendimentoId(idEncerrado);
                  void tentarAvaliacaoAposEncerramento(idEncerrado);
                } else {
                  // A reabertura usa o mesmo atendimento; não repetir finalização, nem avaliações.
                  setConclusaoAtendimentoId((anterior) => anterior === idEncerrado ? null : anterior);
                  setModoAtendimento(false);
                  setMostrarInicio(true);
                }
              } else if (etapaRef.current === 'chat' && !chatFechadoManualRef.current && !['cancelado', 'expirado'].includes(String(encerrado.atendimento?.status || '').toLowerCase())) {
                return;
              }
            } catch {
              if (etapaRef.current === 'chat' && !chatFechadoManualRef.current) return;
            }
          }
          atendimentoIdRef.current = null;
          etapaRef.current = null;
          chatFechadoManualRef.current = false;
          setAtendimento(null);
          return;
        }

        const atendimentoMudou = atendimentoIdRef.current !== atual.id;
        const entrouNoChat = etapaRef.current !== 'chat' && atual.etapa === 'chat';

        if (atendimentoMudou) {
          atendimentoIdRef.current = atual.id;
          chatFechadoManualRef.current = false;
        }

        etapaRef.current = atual.etapa;
        setAtendimento(atual);

        if (atual.etapa === 'chat' && (atendimentoMudou || entrouNoChat) && !chatFechadoManualRef.current) {
          setMostrarInicio(false);
          setModoAtendimento(true);
        }
      } catch {
        // Sem sessão, sessão expirada ou sem atendimento: o fluxo normal cuida disso.
      } finally {
        checando = false;
      }
    }

    recuperar();
    const startup1 = setTimeout(recuperar, 500);
    const startup2 = setTimeout(recuperar, 1400);
    const timer = setInterval(recuperar, 3000);
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') recuperar();
    });
    return () => {
      ativo = false;
      clearTimeout(startup1);
      clearTimeout(startup2);
      clearInterval(timer);
      appStateSubscription.remove();
    };
  }, []);

  useEffect(() => {
    let ativo = true;

    async function registrar() {
      if (!ativo) return;
      await registrarPushDoPaciente();
    }

    registrar();
    const registerTimer = setInterval(registrar, 5000);

    const pararObservacao = observarToquesEmPush(async (data) => {
      const kind = String(data.kind || '');
      const atendimentoId = Number(data.atendimentoId || 0);
      if (!atendimentoId) return;

      if (kind === 'reabertura') {
        const id = idPushReabertura(data);
        if (!id) return;
        try {
          // Um payload push jamais concede acesso. A API verifica a sessão e o atendimento.
          const estado = await carregarReaberturaPaciente(id);
          if (!ativo || estado?.status !== 'aceita') return;
          setModoAtendimento(false);
          setMostrarInicio(true);
          setConclusaoAtendimentoId(null);
          emitPushNavigation({ kind: 'reabertura', atendimentoId: id });
        } catch {
          // Sem acesso, o histórico autenticado continua sendo a entrada.
        }
        return;
      }

      if (kind === 'renovacao') {
        setModoAtendimento(false);
        setMostrarInicio(true);
        emitPushNavigation({
          kind: 'renovacao',
          atendimentoId,
          documentoUrl: typeof data.documentoUrl === 'string' ? data.documentoUrl : null,
        });
        return;
      }

      if (kind === 'chat') {
        try {
          const result = await carregarAtendimentoEmAndamento();
          const atual = result.atendimento || null;
          if (atual && Number(atual.id) === atendimentoId) {
            atendimentoIdRef.current = atual.id;
            etapaRef.current = atual.etapa;
            chatFechadoManualRef.current = false;
            setAtendimento(atual);
            setMostrarInicio(false);
            setModoAtendimento(true);
          }
        } catch {
          // O polling normal recupera a consulta se houver falha temporária.
        }
      }
    });

    return () => {
      ativo = false;
      clearInterval(registerTimer);
      pararObservacao();
    };
  }, []);

  const betaEmTriagem = atendimento?.etapa === 'triagem' && atendimento.pagamento_metodo === 'beta_test';

  if (modoAtendimento && atendimento && atendimento.etapa !== 'triagem' && atendimento.etapa !== 'pagamento' && !betaEmTriagem) {
    return (
      <AtendimentoAtualAnimado
        atendimento={atendimento}
        onVoltar={() => {
          if (atendimento.etapa === 'chat') chatFechadoManualRef.current = true;
          setModoAtendimento(false);
          setMostrarInicio(true);
        }}
        onAtualizado={(atual) => {
          // A ausência no endpoint de atendimento ativo não prova encerramento.
          // O polling da raiz confirma o status antes de mostrar a finalização.
          if (!atual) return;
          setAtendimento(atual);
        }}
      />
    );
  }

  if (atendimento && atendimento.etapa !== 'triagem' && atendimento.etapa !== 'pagamento' && !mostrarInicio && !betaEmTriagem) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.wrap}>
          <View style={styles.brandBlock}>
            <Text style={styles.brand}>ConsultaJá24h</Text>
            <Text style={styles.subtitle}>Você tem um atendimento em andamento.</Text>
          </View>

          <AtendimentoEmAndamentoCard
            atendimento={atendimento}
            onContinuar={() => {
              chatFechadoManualRef.current = false;
              setModoAtendimento(true);
            }}
          />

          <Pressable onPress={() => setMostrarInicio(true)} style={styles.secondaryButton}>
            <Text style={styles.secondaryText}>Ir para o início</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.appWrap}>
      <LegacyApp resumeTriagem={atendimento?.etapa === 'triagem' || atendimento?.etapa === 'pagamento' ? atendimento : null} conclusaoAtendimentoId={conclusaoAtendimentoId} onFecharConclusao={() => setConclusaoAtendimentoId(null)} />
      {atendimento && atendimento.etapa !== 'triagem' && atendimento.etapa !== 'pagamento' && !betaEmTriagem ? (
        <Pressable
          onPress={() => {
            chatFechadoManualRef.current = false;
            setModoAtendimento(true);
          }}
          style={styles.resumeButton}
          accessibilityRole="button"
          accessibilityLabel="Voltar ao atendimento em andamento"
        >
          <View style={styles.resumeDot} />
          <View style={styles.resumeTextWrap}>
            <Text style={styles.resumeTitle}>
              {atendimento.etapa === 'chat' ? 'Médico conectado' : 'Atendimento em andamento'}
            </Text>
            <Text style={styles.resumeText}>
              {atendimento.etapa === 'chat' ? 'Toque para abrir a conversa' : 'Toque para continuar de onde parou'}
            </Text>
          </View>
          <Text style={styles.resumeArrow}>›</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  appWrap: { flex: 1, backgroundColor: themeColor('#f5f5f3', '#0b0b0c') },
  safe: { flex: 1, backgroundColor: themeColor('#f5f5f3', '#0b0b0c') },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: themeColor('#f5f5f3', '#0b0b0c') },
  wrap: { flex: 1, justifyContent: 'center', paddingHorizontal: 20 },
  brandBlock: { marginBottom: 22 },
  brand: { color: themeColor('#1b1a19', '#fff'), fontSize: 30, fontFamily: fw('700'), letterSpacing: -1 },
  subtitle: { fontFamily: FONTE.r, color: themeColor('#716e68', '#8d8a85'), fontSize: 14, marginTop: 6 },
  secondaryButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { color: '#9c9993', fontSize: 13, fontFamily: fw('700') },
  resumeButton: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: Platform.OS === 'android' ? 34 : 18,
    minHeight: 64,
    borderRadius: 18,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: themeColor('#ffffff', '#161618'),
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 5 },
    elevation: 8,
  },
  resumeDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#5fd4a4', marginRight: 11 },
  resumeTextWrap: { flex: 1 },
  resumeTitle: { color: themeColor('#1b1a19', '#fff'), fontSize: 14, fontFamily: fw('700') },
  resumeText: { fontFamily: FONTE.r, color: themeColor('#716e68', '#9e9b95'), fontSize: 11.5, marginTop: 3 },
  resumeArrow: { fontFamily: FONTE.r, color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 28, lineHeight: 30, marginLeft: 8 },
});
