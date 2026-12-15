import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, DynamicColorIOS, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import QRCode from 'react-native-qrcode-svg';
import {
  cobrarCartaoConsulta,
  buscarConfigStripe,
  criarSessaoStripe,
  consultarSessaoStripe,
  consultarStatusAtendimento,
  consultarStatusPix,
  carregarAtendimentoEmAndamento,
  gerarPixConsulta,
  type AtendimentoEmAndamento,
  iniciarAtendimento,
  vincularPixAoAtendimento,
} from '../api/client';
import type { Paciente } from '../types';
import { trackIosEvent } from '../attribution/iosTelemetry';
import StripeCardForm from './StripeCardForm';

type Props = {
  pacienteLogado: Paciente;
  visitante?: boolean;
  atendimentoParaTerceiro: boolean;
  pacienteNome: string;
  pacienteCpf: string;
  pacienteNascimento?: string;
  atendimentoInicial?: AtendimentoEmAndamento | null;
  onVoltar: () => void;
  onPagamentoConfirmado: (atendimentoId: number) => void;
};

type Metodo = 'pix' | 'cartao';

// Mesmo padrão do restante do app: claro/escuro no iOS, escuro no Android.
function themeColor(light: string, dark: string) {
  return Platform.OS === 'ios' ? DynamicColorIOS({ light, dark }) : dark;
}

const CARD_ENABLED = true;

function digits(value?: string | null) {
  return String(value || '').replace(/\D/g, '');
}

function formatarValor(valor?: number) {
  if (!valor || !Number.isFinite(valor)) return 'R$ 49,90';
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export default function PagamentoConsulta({
  pacienteLogado,
  visitante = false,
  atendimentoParaTerceiro,
  pacienteNome,
  pacienteCpf,
  pacienteNascimento,
  atendimentoInicial,
  onVoltar,
  onPagamentoConfirmado,
}: Props) {
  const pagamentoConcluidoRef = useRef(false);
  const confirmarCallbackRef = useRef(onPagamentoConfirmado);
  confirmarCallbackRef.current = onPagamentoConfirmado;
  const [metodo, setMetodo] = useState<Metodo>('pix');
  const [loading, setLoading] = useState(false);
  const [atendimentoId, setAtendimentoId] = useState<number | null>(atendimentoInicial?.id || null);
  const [orderId, setOrderId] = useState(atendimentoInicial?.pagbank_order_id || '');
  const [pixCode, setPixCode] = useState(atendimentoInicial?.pagbank_qr_text || '');
  const [pixExpira, setPixExpira] = useState(atendimentoInicial?.pagbank_qr_expira_em || '');
  const [agora, setAgora] = useState(Date.now());

  // Funil do Pix no iPhone (só registra, não muda nada no pagamento).
  const pixMostradoEm = useRef<number | null>(null);
  const funilRef = useRef({ id: 0, saiu: false });
  function eventoPix(nome: Parameters<typeof trackIosEvent>[0]) {
    const id = funilRef.current.id;
    if (!id) return;
    const decorrido = pixMostradoEm.current ? Date.now() - pixMostradoEm.current : undefined;
    void trackIosEvent(nome, id, decorrido);
  }
  useEffect(() => {
    if (!pixCode || !atendimentoId) return;
    funilRef.current.id = atendimentoId;
    if (!pixMostradoEm.current) pixMostradoEm.current = Date.now();
    eventoPix('ios_pix_shown');
    const sub = AppState.addEventListener('change', (estado) => {
      if (pagamentoConcluidoRef.current) return;
      if (estado === 'background') { funilRef.current.saiu = true; eventoPix('ios_pix_app_left'); }
      if (estado === 'active' && funilRef.current.saiu) eventoPix('ios_pix_app_returned');
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pixCode, atendimentoId]);
  useEffect(() => () => {
    if (funilRef.current.id && !pagamentoConcluidoRef.current) eventoPix('ios_pix_screen_closed');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [valor, setValor] = useState<number | undefined>();
  const [status, setStatus] = useState('');
  const [copiado, setCopiado] = useState(false);
  const [cartaoPendente, setCartaoPendente] = useState(false);
  const [cartaoMask, setCartaoMask] = useState('');
  const [cartaoFormKey, setCartaoFormKey] = useState(0);
  const [stripeConfig, setStripeConfig] = useState<{ publishableKey: string } | null>(null);
  const [stripeSession, setStripeSession] = useState<{ clientSecret: string; sessionId: string } | null>(null);

  const pagadorCpf = useMemo(() => digits(pacienteLogado.cpf), [pacienteLogado.cpf]);
  const telefoneContato = useMemo(() => digits(pacienteLogado.tel), [pacienteLogado.tel]);
  // Rehydration is required when the bank app backgrounds or remounts the
  // consultation. A pending payment always resumes the SAME attendance.
  useEffect(() => {
    if (!atendimentoInicial?.id || pagamentoConcluidoRef.current) return;
    setAtendimentoId(atendimentoInicial.id);
    setOrderId(atendimentoInicial.pagbank_order_id || '');
    setPixCode(atendimentoInicial.pagbank_qr_text || '');
    setPixExpira(atendimentoInicial.pagbank_qr_expira_em || '');
  }, [atendimentoInicial?.id]);

  useEffect(() => {
    const tick = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  const pixExpirado = !!pixCode && !!pixExpira && new Date(pixExpira).getTime() <= agora;

  const modoReview = telefoneContato === '98900000000';
  const cardEnabled = CARD_ENABLED || modoReview;

  function confirmarPagamento(id: number) {
    if (pagamentoConcluidoRef.current) return;
    pagamentoConcluidoRef.current = true;
    void trackIosEvent('ios_payment_confirmed', id);
    confirmarCallbackRef.current(id);
  }

  async function garantirAtendimento() {
    if (atendimentoId) return atendimentoId;
    if (!telefoneContato) throw new Error('Celular não encontrado no seu cadastro.');
    if (digits(pacienteCpf).length !== 11) throw new Error('Não foi possível identificar um CPF válido para o paciente.');

    const criado = await iniciarAtendimento({
      nome: pacienteNome,
      telefone: telefoneContato,
      cpf: digits(pacienteCpf),
      email: pacienteLogado.email || undefined,
      dataNascimento: pacienteNascimento || undefined,
      triagem: '(aguardando pagamento)',
      atendimentoParaTerceiro,
      visitante,
    });
    if (!criado.atendimentoId) throw new Error('Não foi possível criar o atendimento.');
    setAtendimentoId(criado.atendimentoId);
    if (criado.pagamentoConfirmado) {
      confirmarPagamento(criado.atendimentoId);
    }
    return criado.atendimentoId;
  }

  useEffect(() => {
    if (!orderId || !atendimentoId) return;
    let ativo = true;
    let checando = false;

    async function verificar() {
      if (!ativo || checando) return;
      checando = true;
      try {
        // A consulta do PagBank pode falhar temporariamente; isso não deve
        // impedir a checagem do estado confirmado no backend.
        let pagoNoProvedor = false;
        try {
          const pix = await consultarStatusPix(orderId);
          pagoNoProvedor = pix.pago === true;
        } catch {
          // Continua para a reconciliação pelo atendimento.
        }
        if (!ativo) return;
        if (pagoNoProvedor) {
          setStatus('Pagamento confirmado');
          ativo = false;
          confirmarPagamento(atendimentoId!);
          return;
        }
        const atendimento = await consultarStatusAtendimento(atendimentoId!);
        if (!ativo) return;
        if (atendimento.atendimento?.pagamento_status === 'confirmado') {
          setStatus('Pagamento confirmado');
          ativo = false;
          confirmarPagamento(atendimentoId!);
          return;
        }
        setStatus('Aguardando pagamento…');
      } catch {
        if (ativo) setStatus('Aguardando confirmação…');
      } finally {
        checando = false;
      }
    }

    verificar();
    const timer = setInterval(verificar, 3000);
    return () => {
      ativo = false;
      clearInterval(timer);
    };
  }, [orderId, atendimentoId]);

  useEffect(() => {
    if (!cartaoPendente || !atendimentoId) return;
    let ativo = true;
    let checando = false;

    async function verificarCartao() {
      if (!ativo || checando) return;
      checando = true;
      try {
        const atendimento = await consultarStatusAtendimento(atendimentoId!);
        if (!ativo) return;
        if (atendimento.atendimento?.pagamento_status === 'confirmado') {
          setStatus('Pagamento confirmado');
          setCartaoPendente(false);
          ativo = false;
          confirmarPagamento(atendimentoId!);
          return;
        }
        setStatus('Aguardando confirmação da Stripe…');
      } catch {
        if (ativo) setStatus('Aguardando confirmação da Stripe…');
      } finally {
        checando = false;
      }
    }

    verificarCartao();
    const timer = setInterval(verificarCartao, 3000);
    return () => {
      ativo = false;
      clearInterval(timer);
    };
  }, [cartaoPendente, atendimentoId]);

  async function gerarPix() {
    if (loading || pixCode) return;
    if (pagadorCpf.length !== 11) {
      Alert.alert('CPF do pagador', 'Seu perfil precisa ter um CPF válido para gerar o PIX.');
      return;
    }
    setLoading(true);
    setStatus('Criando atendimento…');
    try {
      const id = await garantirAtendimento();
      if (pagamentoConcluidoRef.current) return;
      setStatus('Gerando PIX…');
      const pix = await gerarPixConsulta({
        atendimentoId: id,
        pagadorNome: pacienteLogado.nome,
        pagadorCpf,
        pagadorEmail: pacienteLogado.email || undefined,
        pacienteNome,
        pacienteCpf: digits(pacienteCpf),
        atendimentoParaTerceiro,
      });
      if (!pix.order_id || !pix.qr_code_text) throw new Error('O PagBank não retornou o código PIX.');
      await vincularPixAoAtendimento(id, pix.order_id);
      setOrderId(pix.order_id);
      setPixCode(pix.qr_code_text);
      setPixExpira('');
      void carregarAtendimentoEmAndamento().then(({ atendimento }) => {
        if (atendimento?.id === id) setPixExpira(atendimento.pagbank_qr_expira_em || '');
      }).catch(() => {});
      setValor(pix.valor);
      setStatus('Aguardando pagamento…');
    } catch (error) {
      setStatus('');
      Alert.alert('Não foi possível gerar o PIX', error instanceof Error ? error.message : 'Tente novamente em instantes.');
    } finally {
      setLoading(false);
    }
  }

  async function processarTokenCartao(payload: {
    paymentToken: string;
    cardMask?: string;
    holderName: string;
    holderDocument: string;
  }) {
    if (loading || cartaoPendente) return;
    if (!pacienteLogado.email || !/^\S+@\S+\.\S+$/.test(pacienteLogado.email)) {
      Alert.alert('E-mail necessário', 'Seu cadastro precisa ter um e-mail válido para pagamento no cartão.');
      setCartaoFormKey((v) => v + 1);
      return;
    }
    if (telefoneContato.length < 10 || telefoneContato.length > 11) {
      Alert.alert('Celular necessário', 'Seu cadastro precisa ter um celular válido com DDD.');
      setCartaoFormKey((v) => v + 1);
      return;
    }

    setLoading(true);
    setStatus('Processando cartão…');
    try {
      const id = await garantirAtendimento();
      if (pagamentoConcluidoRef.current) return;
      const resposta = await cobrarCartaoConsulta({
        atendimentoId: id,
        paymentToken: payload.paymentToken,
        pagadorNome: payload.holderName,
        pagadorCpf: digits(payload.holderDocument),
        pagadorEmail: pacienteLogado.email,
        telefone: telefoneContato,
        nascimento: pacienteNascimento,
        parcelas: 1,
        pacienteNome,
        pacienteCpf: digits(pacienteCpf),
        atendimentoParaTerceiro,
      });
      setCartaoMask(payload.cardMask || '');
      if (resposta.status === 'paid' || resposta.status === 'approved') {
        setStatus('Pagamento confirmado');
        confirmarPagamento(id);
        return;
      }
      if (resposta.ok && resposta.status === 'waiting') {
        setCartaoPendente(true);
        setStatus('Cartão recebido · aguardando confirmação…');
        return;
      }
      throw new Error('O pagamento não foi aprovado.');
    } catch (error) {
      setStatus('');
      setCartaoPendente(false);
      setCartaoFormKey((v) => v + 1);
      Alert.alert('Pagamento não concluído', error instanceof Error ? error.message : 'Confira os dados do cartão e tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  async function iniciarCartaoStripe() {
    if (loading || stripeSession) return;
    setLoading(true);
    try {
      const cfg = await buscarConfigStripe();
      if (!cfg.enabled || !cfg.publishableKey || cfg.mode !== 'live') throw new Error('Pagamento com cartão temporariamente indisponível.');
      const id = await garantirAtendimento();
      if (pagamentoConcluidoRef.current) return;
      const sessao = await criarSessaoStripe(id, pacienteLogado.email || undefined);
      if (!sessao.clientSecret || !sessao.sessionId) throw new Error('A Stripe não retornou uma sessão válida.');
      setStripeConfig({ publishableKey: cfg.publishableKey });
      setStripeSession({ clientSecret: sessao.clientSecret, sessionId: sessao.sessionId });
      setStatus('Pagamento seguro pela Stripe');
    } catch (error) {
      Alert.alert('Cartão', error instanceof Error ? error.message : 'Não foi possível iniciar o pagamento.');
    } finally {
      setLoading(false);
    }
  }

  async function verificarStripe() {
    if (!atendimentoId || !stripeSession) return;
    try {
      let pagoNaStripe = false;
      try {
        const resultado = await consultarSessaoStripe(stripeSession.sessionId);
        pagoNaStripe = resultado.paid && Number(resultado.atendimentoId) === atendimentoId;
      } catch {
        // A sessão Stripe pode falhar mesmo depois do webhook confirmar.
      }
      const confirmado = pagoNaStripe || (await consultarStatusAtendimento(atendimentoId)).atendimento?.pagamento_status === 'confirmado';
      if (confirmado) {
        setStatus('Pagamento confirmado');
        confirmarPagamento(atendimentoId);
      } else {
        setStatus('Aguardando confirmação da Stripe…');
      }
    } catch {
      // O próximo polling tenta novamente.
    }
  }

  useEffect(() => {
    if (!stripeSession || !atendimentoId || pagamentoConcluidoRef.current) return;
    void verificarStripe();
    const timer = setInterval(() => { void verificarStripe(); }, 3000);
    return () => clearInterval(timer);
  }, [stripeSession, atendimentoId]);

  async function renovarPixExpirado() {
    if (!atendimentoId || loading) return;
    setLoading(true);
    setStatus('Conferindo a cobrança anterior…');
    try {
      const statusAtual = await consultarStatusAtendimento(atendimentoId);
      if (statusAtual.atendimento?.pagamento_status === 'confirmado') {
        confirmarPagamento(atendimentoId);
        return;
      }
      if (orderId) {
        const anterior = await consultarStatusPix(orderId);
        if (anterior.pago) {
          confirmarPagamento(atendimentoId);
          return;
        }
      }
      // The backend reuses active orders and replaces only expired ones.
      const pix = await gerarPixConsulta({
        atendimentoId,
        pagadorNome: pacienteLogado.nome,
        pagadorCpf,
        pagadorEmail: pacienteLogado.email || undefined,
        pacienteNome,
        pacienteCpf: digits(pacienteCpf),
        atendimentoParaTerceiro,
      });
      setOrderId(pix.order_id);
      setPixCode(pix.qr_code_text);
      setPixExpira('');
      void carregarAtendimentoEmAndamento().then(({ atendimento }) => {
        if (atendimento?.id === atendimentoId) setPixExpira(atendimento.pagbank_qr_expira_em || '');
      }).catch(() => {});
      setValor(pix.valor);
      setStatus('Novo PIX disponível. Confira o código antes de pagar.');
    } catch (error) {
      Alert.alert('PIX', error instanceof Error ? error.message : 'Não foi possível renovar o PIX. Tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  async function copiarPix() {
    if (!pixCode) return;
    await Clipboard.setStringAsync(pixCode);
    eventoPix('ios_pix_copied');
    setCopiado(true);
    setTimeout(() => setCopiado(false), 1800);
  }

  async function verificarAgora() {
    if (!atendimentoId) return;
    eventoPix('ios_pix_verify_tapped');
    setStatus('Verificando pagamento…');
    try {
      if (orderId) {
        let pagoNoProvedor = false;
        try { pagoNoProvedor = (await consultarStatusPix(orderId)).pago === true; } catch { /* consultar backend abaixo */ }
        if (pagoNoProvedor) {
          setStatus('Pagamento confirmado');
          confirmarPagamento(atendimentoId);
          return;
        }
      }
      const atendimento = await consultarStatusAtendimento(atendimentoId);
      if (atendimento.atendimento?.pagamento_status === 'confirmado') {
        setStatus('Pagamento confirmado');
        confirmarPagamento(atendimentoId);
        return;
      }
      setStatus('Ainda aguardando confirmação…');
    } catch {
      setStatus('Não foi possível verificar agora. Tentaremos automaticamente.');
    }
  }

  const bloqueado = loading || cartaoPendente || !!pixCode;

  return (
    <View>
      <View style={styles.stepBadge}><Text style={styles.stepBadgeText}>PAGAMENTO SEGURO</Text></View>
      <Text style={styles.title}>Finalize sua consulta</Text>
      <Text style={styles.lead}>Assim que o pagamento for confirmado, o app libera uma triagem rápida antes de entrar na fila médica.</Text>
      {modoReview ? (
        <View style={styles.patientCard}>
          <Text style={styles.patientLabel}>AMBIENTE DE REVISÃO</Text>
          <Text style={styles.patientHint}>PIX e cartão são demonstrativos. Nenhuma cobrança real será realizada.</Text>
        </View>
      ) : null}

      <View style={styles.patientCard}>
        <Text style={styles.patientLabel}>PACIENTE</Text>
        <Text style={styles.patientName}>{pacienteNome}</Text>
        {atendimentoParaTerceiro ? <Text style={styles.patientHint}>O titular do pagamento pode ser diferente do paciente.</Text> : null}
      </View>

      {!pixCode && !cartaoPendente ? (
        <>
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>Consulta médica online</Text>
            <Text style={styles.priceValue}>{formatarValor(valor)}</Text>
          </View>
          <View style={styles.tabs}>
            <Pressable onPress={() => setMetodo('pix')} style={[styles.tab, metodo === 'pix' && styles.tabActive]}>
              <Text style={[styles.tabText, metodo === 'pix' && styles.tabTextActive]}>PIX</Text>
              <Text style={styles.tabHint}>PagBank</Text>
            </Pressable>
            <Pressable
              onPress={() => { if (cardEnabled) { setMetodo('cartao'); if (atendimentoId) void trackIosEvent('ios_card_selected', atendimentoId); } }}
              disabled={!cardEnabled}
              accessibilityState={{ disabled: !cardEnabled }}
              style={[styles.tab, metodo === 'cartao' && styles.tabActive, !cardEnabled && styles.tabDisabled]}
            >
              <Text style={[styles.tabText, metodo === 'cartao' && styles.tabTextActive, !cardEnabled && styles.tabTextDisabled]}>Cartão</Text>
              <Text style={[styles.tabHint, !cardEnabled && styles.tabHintDisabled]}>{cardEnabled ? 'Stripe' : 'Temporariamente indisponível'}</Text>
            </Pressable>
          </View>

          {metodo === 'pix' ? (
            <View style={styles.methodCard}>
              <View style={styles.methodHeader}>
                <View>
                  <Text style={styles.methodTitle}>PIX</Text>
                  <Text style={styles.methodSubtitle}>QR Code + copia e cola</Text>
                </View>
                <View style={styles.recommended}><Text style={styles.recommendedText}>RECOMENDADO</Text></View>
              </View>
              <Text style={styles.methodText}>Geração pelo PagBank e confirmação automática após o pagamento.</Text>
              <Pressable onPress={gerarPix} disabled={loading} style={[styles.primaryButton, loading && { opacity: .65 }]}>
                {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>Gerar PIX</Text>}
              </Pressable>
            </View>
          ) : (
            <View style={styles.methodCard}>
              <View style={styles.methodHeader}>
                <View>
                  <Text style={styles.methodTitle}>Cartão de crédito</Text>
                  <Text style={styles.methodSubtitle}>Processamento seguro pela Stripe</Text>
                </View>
                <View style={styles.secureBadge}><Text style={styles.secureBadgeText}>TOKENIZADO</Text></View>
              </View>
              <Text style={styles.methodText}>Os dados do cartão são processados pela Stripe e não passam pelos servidores da ConsultaJá24h.</Text>
              {modoReview ? (
                <>
                  <Text style={styles.methodText}>Para a revisão da App Store, use o cartão de teste abaixo. Nenhum dado real é necessário.</Text>
                  <Pressable
                    onPress={() => processarTokenCartao({
                      paymentToken: 'APP_REVIEW_TEST_TOKEN',
                      cardMask: '•••• 4242',
                      holderName: pacienteLogado.nome || 'Apple Review Patient',
                      holderDocument: pagadorCpf,
                    })}
                    disabled={bloqueado}
                    style={[styles.primaryButton, bloqueado && { opacity: .65 }]}
                  >
                    {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>Usar cartão de teste</Text>}
                  </Pressable>
                </>
              ) : (
                stripeSession && stripeConfig ? (
                  <>
                    <StripeCardForm publishableKey={stripeConfig.publishableKey} clientSecret={stripeSession.clientSecret} email={pacienteLogado.email || ''} onCheck={() => { void verificarStripe(); }} onError={(message) => setStatus(message)} />
                    <Pressable onPress={() => { void verificarStripe(); }} style={styles.verifyButton}><Text style={styles.verifyText}>Já paguei · verificar agora</Text></Pressable>
                  </>
                ) : (
                  <Pressable onPress={() => { void iniciarCartaoStripe(); }} disabled={loading} style={[styles.primaryButton, loading && { opacity: .65 }]}>
                    {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>Pagar com cartão</Text>}
                  </Pressable>
                )
              )}
              {loading ? <View style={styles.inlineStatus}><ActivityIndicator color="#12a875" /><Text style={styles.statusText}>{status || 'Processando…'}</Text></View> : null}
            </View>
          )}

          <Pressable onPress={onVoltar} style={styles.backLink}><Text style={styles.backLinkText}>Voltar</Text></Pressable>
        </>
      ) : pixCode ? (
        <View style={styles.pixCard}>
          <Text style={styles.pixEyebrow}>PAGAMENTO VIA PIX</Text>
          <Text style={styles.pixValue}>{formatarValor(valor)}</Text>
          <Text style={styles.pixInstruction}>{pixExpirado ? 'Este PIX expirou. Confira o pagamento anterior antes de gerar um novo código.' : 'Abra o app do seu banco e escaneie o QR Code ou copie o código abaixo.'}</Text>
          {modoReview ? <Text style={styles.safeText}>QR Code demonstrativo para App Review. A confirmação acontece automaticamente e não gera cobrança.</Text> : null}
          {!pixExpirado ? (
            <>
              <View style={styles.qrWrap}><QRCode value={pixCode} size={205} quietZone={10} /></View>
              <Pressable onPress={copiarPix} style={styles.copyButton}><Text style={styles.copyButtonText}>{copiado ? '✓ Código copiado' : 'Copiar código PIX'}</Text></Pressable>
              <View style={styles.codeBox}><Text numberOfLines={3} style={styles.codeText}>{pixCode}</Text></View>
            </>
          ) : (
            <Pressable onPress={() => void renovarPixExpirado()} disabled={loading} style={[styles.copyButton, loading && { opacity: .6 }]}>
              <Text style={styles.copyButtonText}>{loading ? 'Conferindo pagamento…' : 'Gerar novo PIX para esta consulta'}</Text>
            </Pressable>
          )}
          <View style={styles.statusRow}><ActivityIndicator size="small" color="#12a875" /><Text style={styles.statusText}>{status || 'Aguardando pagamento…'}</Text></View>
          <Pressable onPress={verificarAgora} style={styles.verifyButton}><Text style={styles.verifyText}>Já paguei · verificar agora</Text></Pressable>
          <Text style={styles.safeText}>Assim que o PagBank confirmar, a triagem será liberada automaticamente. Você não precisará pagar novamente.</Text>
        </View>
      ) : (
        <View style={styles.cardWaiting}>
          <View style={styles.waitingIcon}><Text style={styles.waitingIconText}>✓</Text></View>
          <Text style={styles.waitingTitle}>Cartão enviado para análise</Text>
          <Text style={styles.waitingText}>{cartaoMask ? `Cartão ${cartaoMask}. ` : ''}Estamos concluindo a confirmação. Esta tela avança automaticamente quando o pagamento for aprovado.</Text>
          <View style={styles.statusRow}><ActivityIndicator size="small" color="#12a875" /><Text style={styles.statusText}>{status || 'Aguardando confirmação da Stripe…'}</Text></View>
          <Pressable onPress={verificarAgora} style={styles.verifyButton}><Text style={styles.verifyText}>Verificar agora</Text></Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stepBadge: { alignSelf: 'flex-start', backgroundColor: themeColor('#efefee', '#1d1c1a'), borderWidth: 1, borderColor: 'rgba(128,140,134,0.28)', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 7, marginBottom: 14 },
  stepBadgeText: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 10, fontWeight: '700', letterSpacing: .7 },
  title: { color: themeColor('#1b1a19', '#fff'), fontSize: 27, fontWeight: '700', letterSpacing: -.5, marginBottom: 9 },
  lead: { color: themeColor('#686560', '#b2b0ac'), lineHeight: 21, marginBottom: 18 },
  patientCard: { backgroundColor: '#f9f9f9', borderRadius: 17, padding: 16, marginBottom: 14 },
  patientLabel: { color: '#0b7a56', fontSize: 10, fontWeight: '700', letterSpacing: .8 },
  patientName: { color: '#1b1a19', fontSize: 17, fontWeight: '700', marginTop: 6 },
  patientHint: { color: '#716e68', fontSize: 12, lineHeight: 17, marginTop: 5 },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: themeColor('#ffffff', '#161618'), borderWidth: 1, borderColor: 'rgba(128,140,134,0.28)', borderRadius: 15, paddingHorizontal: 16, paddingVertical: 13, marginBottom: 12 },
  priceLabel: { color: themeColor('#353330', '#dcdbd9'), fontSize: 13.5, fontWeight: '700' },
  priceValue: { color: themeColor('#1b1a19', '#fff'), fontSize: 20, fontWeight: '700' },
  tabs: { flexDirection: 'row', gap: 9, marginBottom: 10 },
  tab: { flex: 1, borderRadius: 15, borderWidth: 1, borderColor: 'rgba(128,140,134,0.28)', backgroundColor: themeColor('#ffffff', '#161618'), paddingVertical: 12, alignItems: 'center' },
  tabActive: { borderColor: '#1f9a6c', backgroundColor: themeColor('#ffffff', '#161618') },
  tabDisabled: { opacity: .45, backgroundColor: themeColor('#ffffff', '#161618'), borderColor: 'rgba(128,140,134,0.28)' },
  tabText: { color: themeColor('#686560', '#b2b0ac'), fontWeight: '700', fontSize: 14 },
  tabTextActive: { color: themeColor('#1b1a19', '#fff') },
  tabTextDisabled: { color: themeColor('#94918c', '#7f7c75') },
  tabHint: { color: themeColor('#77736d', '#7d7a74'), fontSize: 10.5, marginTop: 2 },
  tabHintDisabled: { color: themeColor('#94918c', '#62605b'), fontSize: 9.5 },
  methodCard: { backgroundColor: themeColor('#ffffff', '#161618'), borderWidth: 1, borderColor: 'rgba(128,140,134,0.28)', borderRadius: 19, padding: 17 },
  methodHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  methodTitle: { color: themeColor('#1b1a19', '#fff'), fontSize: 18, fontWeight: '700' },
  methodSubtitle: { color: themeColor('#77736d', '#8d8a85'), fontSize: 12, marginTop: 3 },
  recommended: { backgroundColor: themeColor('#efefee', '#1d1c1a'), borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 },
  recommendedText: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 9, fontWeight: '700', letterSpacing: .5 },
  secureBadge: { backgroundColor: themeColor('#efefee', '#1d1c1a'), borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 },
  secureBadgeText: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 9, fontWeight: '700', letterSpacing: .5 },
  methodText: { color: themeColor('#686560', '#b2b0ac'), fontSize: 12.5, lineHeight: 19, marginTop: 15, marginBottom: 10 },
  primaryButton: { minHeight: 54, backgroundColor: '#12a875', borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  primaryButtonText: { color: '#ffffff', fontSize: 16, fontWeight: '700' },
  backLink: { alignItems: 'center', paddingVertical: 17 },
  backLinkText: { color: themeColor('#77736d', '#7d7a74'), fontSize: 13, fontWeight: '700' },
  pixCard: { backgroundColor: themeColor('#ffffff', '#161618'), borderWidth: 1, borderColor: 'rgba(128,140,134,0.28)', borderRadius: 21, padding: 18, alignItems: 'center' },
  pixEyebrow: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 10, fontWeight: '700', letterSpacing: .9 },
  pixValue: { color: themeColor('#1b1a19', '#fff'), fontSize: 28, fontWeight: '700', marginTop: 7 },
  pixInstruction: { color: themeColor('#686560', '#b2b0ac'), fontSize: 12.5, textAlign: 'center', lineHeight: 18, marginTop: 7, marginBottom: 16 },
  qrWrap: { backgroundColor: '#fff', padding: 8, borderRadius: 16 },
  copyButton: { alignSelf: 'stretch', minHeight: 50, borderRadius: 14, backgroundColor: '#12a875', alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  copyButtonText: { color: '#ffffff', fontWeight: '700', fontSize: 14 },
  codeBox: { alignSelf: 'stretch', backgroundColor: themeColor('#ffffff', '#161618'), borderRadius: 12, borderWidth: 1, borderColor: 'rgba(128,140,134,0.28)', padding: 11, marginTop: 9 },
  codeText: { color: themeColor('#686560', '#8f8b85'), fontSize: 10.5, lineHeight: 15 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 17 },
  inlineStatus: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 10 },
  statusText: { color: themeColor('#353330', '#dcdbd9'), fontSize: 12.5, fontWeight: '700' },
  verifyButton: { paddingVertical: 13, paddingHorizontal: 8 },
  verifyText: { color: themeColor('#0f9466', '#12a875'), fontSize: 12.5, fontWeight: '700' },
  safeText: { color: themeColor('#77736d', '#7d7a74'), fontSize: 11, lineHeight: 16, textAlign: 'center', marginTop: 1 },
  cardWaiting: { backgroundColor: themeColor('#ffffff', '#161618'), borderWidth: 1, borderColor: 'rgba(128,140,134,0.28)', borderRadius: 21, padding: 20, alignItems: 'center' },
  waitingIcon: { width: 54, height: 54, borderRadius: 27, backgroundColor: themeColor('#efefee', '#1d1c1a'), alignItems: 'center', justifyContent: 'center' },
  waitingIconText: { color: themeColor('#0b7a56', '#5fd4a4'), fontSize: 24, fontWeight: '700' },
  waitingTitle: { color: themeColor('#1b1a19', '#fff'), fontSize: 19, fontWeight: '700', marginTop: 13 },
  waitingText: { color: themeColor('#686560', '#b2b0ac'), fontSize: 12.5, lineHeight: 19, textAlign: 'center', marginTop: 7 },
});