import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Pressable, StyleSheet, Text, View } from 'react-native';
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
import { BotaoPrincipal, COR, j, LinkSecundario, Segmento, themeColor } from './Jornada';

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
  const [mostrarQr, setMostrarQr] = useState(false);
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
      {modoReview ? (
        <View style={[j.cartao, { marginBottom: 12 }]}>
          <Text style={p.cardT}>Ambiente de revisão</Text>
          <Text style={p.cardD}>PIX e cartão são demonstrativos. Nenhuma cobrança real será realizada.</Text>
        </View>
      ) : null}

      {!pixCode && !cartaoPendente ? (
        <>
          <View style={[j.cartao, p.resumo]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={p.cardT}>Consulta médica por chat</Text>
              <Text style={p.cardD} numberOfLines={1}>Paciente: {pacienteNome}</Text>
              {atendimentoParaTerceiro ? <Text style={p.cardD}>Quem paga pode ser outra pessoa.</Text> : null}
            </View>
            <Text style={p.preco}>{formatarValor(valor)}</Text>
          </View>

          <Text style={[j.rotulo, { marginTop: 22 }]}>Como você quer pagar?</Text>
          <Segmento
            opcoes={[{ valor: 'pix', rotulo: 'Pix' }, { valor: 'cartao', rotulo: cardEnabled ? 'Cartão de crédito' : 'Cartão indisponível' }]}
            valor={metodo}
            onMudar={(m) => {
              if (m === 'cartao') {
                if (!cardEnabled) return;
                setMetodo('cartao');
                if (atendimentoId) void trackIosEvent('ios_card_selected', atendimentoId);
              } else setMetodo('pix');
            }}
          />

          {metodo === 'pix' ? (
            <>
              <Text style={p.explica}>Aprovação em segundos. Você copia o código e paga no app do seu banco.</Text>
              <BotaoPrincipal texto="Pagar com Pix" onPress={() => { void gerarPix(); }} carregando={loading} />
              {loading && status ? <Text style={j.nota}>{status}</Text> : null}
            </>
          ) : (
            <>
              <Text style={p.explica}>Os dados do cartão são processados pela Stripe e não passam pelos nossos servidores.</Text>
              {modoReview ? (
                <>
                  <Text style={p.explica}>Para a revisão da App Store, use o cartão de teste abaixo. Nenhum dado real é necessário.</Text>
                  <BotaoPrincipal
                    texto="Usar cartão de teste"
                    carregando={loading}
                    desativado={bloqueado}
                    onPress={() => processarTokenCartao({
                      paymentToken: 'APP_REVIEW_TEST_TOKEN',
                      cardMask: '•••• 4242',
                      holderName: pacienteLogado.nome || 'Apple Review Patient',
                      holderDocument: pagadorCpf,
                    })}
                  />
                </>
              ) : (
                stripeSession && stripeConfig ? (
                  <>
                    <StripeCardForm publishableKey={stripeConfig.publishableKey} clientSecret={stripeSession.clientSecret} email={pacienteLogado.email || ''} onCheck={() => { void verificarStripe(); }} onError={(message) => setStatus(message)} />
                    <LinkSecundario texto="Já paguei, verificar agora" onPress={() => { void verificarStripe(); }} />
                  </>
                ) : (
                  <BotaoPrincipal texto="Pagar com cartão" onPress={() => { void iniciarCartaoStripe(); }} carregando={loading} />
                )
              )}
              {loading && status ? <Text style={j.nota}>{status}</Text> : null}
            </>
          )}
        </>
      ) : pixCode ? (
        <View>
          <View style={[j.cartao, p.pixTopo]}>
            <Text style={p.cardD}>Pix da sua consulta</Text>
            <Text style={p.pixValor}>{formatarValor(valor)}</Text>
          </View>
          {modoReview ? <Text style={j.nota}>Código demonstrativo para App Review. A confirmação acontece automaticamente e não gera cobrança.</Text> : null}
          {!pixExpirado ? (
            <>
              <BotaoPrincipal texto={copiado ? 'Código copiado' : 'Copiar código Pix'} onPress={() => { void copiarPix(); }} />
              <View style={p.passos}>
                {['Abra o app do seu banco e escolha Pix copia e cola.', 'Cole o código e confirme o pagamento.', 'Volte para cá. A consulta continua sozinha.'].map((t, i) => (
                  <View key={t} style={p.passoRow}>
                    <View style={p.num}><Text style={p.numT}>{i + 1}</Text></View>
                    <Text style={p.passoT}>{t}</Text>
                  </View>
                ))}
              </View>
            </>
          ) : (
            <>
              <Text style={p.explica}>Este Pix expirou. Antes de gerar outro, conferimos se o anterior foi pago.</Text>
              <BotaoPrincipal texto="Gerar novo Pix para esta consulta" onPress={() => { void renovarPixExpirado(); }} carregando={loading} />
            </>
          )}
          <View style={p.statusRow}><ActivityIndicator size="small" color="#2E8A5E" /><Text style={p.statusText}>{status || 'Aguardando pagamento…'}</Text></View>
          <LinkSecundario texto="Já paguei, verificar agora" onPress={() => { void verificarAgora(); }} />
          {!pixExpirado ? (
            <Pressable onPress={() => setMostrarQr((x) => !x)} style={p.qrToggle} accessibilityRole="button">
              <Text style={p.qrToggleText}>{mostrarQr ? 'Esconder QR Code' : 'Vai pagar de outro aparelho? Mostrar QR Code'}</Text>
            </Pressable>
          ) : null}
          {mostrarQr && !pixExpirado ? <View style={p.qrWrap}><QRCode value={pixCode} size={190} quietZone={10} /></View> : null}
          <Text style={j.nota}>Se o app fechar, abra de novo: a consulta continua na tela inicial. Você não paga duas vezes.</Text>
        </View>
      ) : (
        <View style={[j.cartao, { alignItems: 'center' }]}>
          <Text style={p.cardT}>Cartão enviado para análise</Text>
          <Text style={[p.cardD, { textAlign: 'center' }]}>{cartaoMask ? `Cartão ${cartaoMask}. ` : ''}Esta tela avança sozinha quando o pagamento for aprovado.</Text>
          <View style={p.statusRow}><ActivityIndicator size="small" color="#2E8A5E" /><Text style={p.statusText}>{status || 'Aguardando confirmação…'}</Text></View>
          <LinkSecundario texto="Verificar agora" onPress={() => { void verificarAgora(); }} />
        </View>
      )}
    </View>
  );
}

const p = StyleSheet.create({
  resumo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardT: { color: COR.tinta, fontSize: 15.5, fontWeight: '700', letterSpacing: -0.2 },
  cardD: { color: COR.apagado, fontSize: 13, lineHeight: 18, marginTop: 3 },
  preco: { color: COR.destaque, fontSize: 19, fontWeight: '800' },
  explica: { color: COR.apagado, fontSize: 13.5, lineHeight: 19, marginTop: 14 },
  pixTopo: { alignItems: 'center', paddingVertical: 18 },
  pixValor: { color: COR.tinta, fontSize: 30, fontWeight: '800', letterSpacing: -0.8, marginTop: 4 },
  passos: { marginTop: 18, gap: 12 },
  passoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  num: { width: 24, height: 24, borderRadius: 12, backgroundColor: themeColor('#DDF3DA', '#173a2c'), alignItems: 'center', justifyContent: 'center' },
  numT: { color: COR.destaque, fontSize: 12.5, fontWeight: '800' },
  passoT: { flex: 1, color: COR.tinta, fontSize: 14.5, lineHeight: 21 },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 22 },
  statusText: { color: COR.tinta, fontSize: 13.5, fontWeight: '600' },
  qrToggle: { alignSelf: 'center', paddingVertical: 8 },
  qrToggleText: { color: COR.apagado, fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' },
  qrWrap: { alignSelf: 'center', backgroundColor: '#fff', padding: 8, borderRadius: 16, marginTop: 8 },
});
