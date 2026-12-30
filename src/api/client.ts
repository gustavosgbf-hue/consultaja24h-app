import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { getSessionToken } from '../auth/session';
import { chaveDoAtendimento, registrarChaveVisitante } from '../auth/guestAccess';
import { getAndroidAttributionPayload } from '../attribution/installAttribution';
import { trackIosEvent } from '../attribution/iosTelemetry';
import type { Agendamento, AtendimentoHistorico, DocumentoPaciente, Paciente } from '../types';

const API_BASE_URL = 'https://triagem-api.onrender.com';

// O backend às vezes devolve a lista de erros do PagBank em vez de um texto.
function mensagemErro(error: unknown): string {
  if (typeof error === 'string' && error.trim()) return error;
  if (Array.isArray(error)) {
    const codigos = error.map((e: any) => String(e?.code || ''));
    if (codigos.includes('40002')) return 'O e-mail do seu cadastro não pode ser usado neste pagamento. Atualize o e-mail no seu perfil e tente novamente.';
    const textos = error.map((e: any) => e?.description || e?.message).filter(Boolean);
    if (textos.length) return 'Não foi possível gerar a cobrança: ' + textos.join(' · ');
  }
  return 'Erro ao acessar o servidor';
}

async function parseJson<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(mensagemErro(data?.error));
  }
  return data as T;
}

// Chave do atendimento (visitante) e, se houver, a sessão do paciente.
export async function credenciaisAtendimento(atendimentoId: number): Promise<Record<string, string>> {
  const h: Record<string, string> = {};
  const chave = await chaveDoAtendimento(atendimentoId).catch(() => null);
  if (chave) h['X-Atendimento-Chave'] = chave;
  const token = await getSessionToken().catch(() => null);
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

async function postJson<T>(path: string, body: unknown, authenticated = false, extra: Record<string, string> = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...extra };
  headers['X-ConsultaJa-Platform'] = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';
  if (authenticated) {
    const token = await getSessionToken();
    if (!token) throw new Error('Sessão não encontrada');
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (response.status === 401 && authenticated) throw new Error('Sessão expirada');
  return parseJson<T>(response);
}

export type SolicitarOtpResponse = {
  ok: boolean;
  precisa_dados?: boolean;
  precisa_cpf?: boolean;
  email_opcional?: boolean;
  challenge_id?: string;
  email_mascarado?: string;
  canal?: 'whatsapp' | 'sms' | 'email';
  destino_mascarado?: string;
  tem_email?: boolean;
  aviso?: string;
};

export type VerificarOtpResponse = {
  ok: boolean;
  token: string;
  paciente: Paciente;
};

export type IniciarAtendimentoInput = {
  nome: string;
  telefone: string;
  cpf: string;
  email?: string;
  dataNascimento?: string;
  triagem: string;
  atendimentoParaTerceiro?: boolean;
  // Visitante: cria o atendimento sem sessão, como o site (chave de acesso por atendimento).
  visitante?: boolean;
};

export type IniciarAtendimentoResponse = {
  ok: boolean;
  atendimentoId: number;
  pagamentoConfirmado?: boolean;
  tipo?: string;
  error?: string;
};

export type IniciarAtendimentoBetaInput = {
  nome: string;
  cpf: string;
  email?: string;
  dataNascimento?: string;
  atendimentoParaTerceiro?: boolean;
};

export type IniciarAtendimentoBetaResponse = {
  ok: boolean;
  beta: boolean;
  reutilizado?: boolean;
  atendimentoId: number;
  pagamentoConfirmado: true;
};

export type GerarPixConsultaResponse = {
  ok: boolean;
  order_id: string;
  qr_code_text: string;
  valor?: number;
};

export type StatusPagBankResponse = {
  ok: boolean;
  pago: boolean;
  status?: string;
};

export type CobrarCartaoResponse = {
  ok: boolean;
  charge_id?: string | number;
  status?: string;
};

export type AtendimentoEmAndamento = {
  id: number;
  nome?: string | null;
  cpf?: string | null;
  tel?: string | null;
  email?: string | null;
  data_nascimento?: string | null;
  tipo?: string | null;
  status?: string | null;
  pagamento_status?: string | null;
  pagamento_metodo?: string | null;
  pagamento_confirmado_em?: string | null;
  pagbank_order_id?: string | null;
  pagbank_qr_text?: string | null;
  pagbank_qr_expira_em?: string | null;
  efi_charge_id?: string | null;
  triagem?: string | null;
  queixa?: string | null;
  atendimento_para_terceiro?: boolean | null;
  medico_id?: number | null;
  medico_nome?: string | null;
  criado_em?: string | null;
  etapa: 'pagamento' | 'triagem' | 'fila' | 'chat';
};

export type MensagemChat = {
  id: number;
  atendimento_id: number;
  autor: 'paciente' | 'medico';
  texto: string;
  arquivo_url?: string | null;
  arquivo_tipo?: string | null;
  arquivo_nome?: string | null;
  criado_em: string;
};

export type TriageMessage = {
  role: 'user' | 'assistant';
  content: string;
};

export type CanalCodigo = 'whatsapp' | 'sms' | 'email';

/** Canal omitido = fluxo por e-mail de sempre (versões antigas do servidor também entendem). */
export async function solicitarOtpPaciente(telefone: string, email?: string, cpf?: string, canal?: CanalCodigo) {
  return postJson<SolicitarOtpResponse>('/api/paciente/otp/solicitar', { telefone, email, cpf, canal: canal === 'email' ? undefined : canal });
}

/** Canais de código ligados no servidor. Falhou ou servidor antigo: só e-mail. */
export async function carregarCanaisCodigo(): Promise<Record<CanalCodigo, boolean>> {
  try {
    const r = await fetch(`${API_BASE_URL}/api/paciente/otp/canais`);
    const d = await r.json();
    return { whatsapp: !!d?.canais?.whatsapp, sms: !!d?.canais?.sms, email: true };
  } catch {
    return { whatsapp: false, sms: false, email: true };
  }
}

export async function verificarOtpPaciente(challengeId: string, codigo: string) {
  return postJson<VerificarOtpResponse>('/api/paciente/otp/verificar', {
    challenge_id: challengeId,
    codigo,
  });
}

export async function conversarTriagem(system: string, messages: TriageMessage[]) {
  const systemComDocumentos = `${system}\n\nREGRA OBRIGATÓRIA ADICIONAL: antes de concluir a triagem, faça uma pergunta específica sobre a solicitação do paciente: \"Além do atendimento, você precisa de atestado, receita, declaração ou outro documento?\". Essa pergunta deve ocorrer dentro do limite total de perguntas. Não conclua com TRIAGEM_CONCLUIDA antes de obter essa resposta. Inclua a resposta em Solicitação/observações no resumo final.`;
  return postJson<{ text: string }>('/api/triage', { system: systemComDocumentos, messages });
}

async function authenticatedFetch<T>(path: string): Promise<T> {
  const token = await getSessionToken();
  if (!token) throw new Error('Sessão não encontrada');

  const separator = path.includes('?') ? '&' : '?';
  const url = `${API_BASE_URL}${path}${separator}_ts=${Date.now()}`;
  const response = await fetch(url, {
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${token}`,
      'Cache-Control': 'no-cache, no-store, max-age=0',
      Pragma: 'no-cache',
    },
  });

  if (response.status === 401) throw new Error('Sessão expirada');
  return parseJson<T>(response);
}

export async function carregarPaciente() {
  return authenticatedFetch<{ ok: boolean; paciente: Paciente }>('/api/paciente/me');
}

export async function completarPerfilPaciente(nome: string, dataNascimento: string) {
  return postJson<{ ok: boolean; paciente: Paciente }>(
    '/api/paciente/perfil-completar',
    { nome, data_nascimento: dataNascimento },
    true,
  );
}

export async function carregarAgendamentos() {
  return authenticatedFetch<{ ok: boolean; agendamentos: Agendamento[] }>('/api/paciente/agendamentos');
}

export async function carregarHistoricoPaciente() {
  return authenticatedFetch<{ ok: boolean; atendimentos: AtendimentoHistorico[] }>('/api/paciente/historico');
}

export async function carregarDocumentosPaciente() {
  return authenticatedFetch<{ ok: boolean; documentos: DocumentoPaciente[] }>('/api/paciente/documentos');
}

export async function carregarAtendimentoEmAndamento() {
  return authenticatedFetch<{ ok: boolean; atendimento: AtendimentoEmAndamento | null }>('/api/paciente/atendimento-em-andamento');
}

export async function carregarChatPaciente(atendimentoId: number) {
  return authenticatedFetch<{
    ok: boolean;
    atendimento: { id: number; status?: string | null; medico_nome?: string | null; etapa?: AtendimentoEmAndamento['etapa'] };
    mensagens: MensagemChat[];
  }>(`/api/paciente/atendimento/${encodeURIComponent(String(atendimentoId))}/chat`);
}

export async function enviarMensagemChatPaciente(atendimentoId: number, texto: string) {
  return postJson<{ ok: boolean; mensagem: MensagemChat }>(
    `/api/paciente/atendimento/${encodeURIComponent(String(atendimentoId))}/chat`,
    { texto },
    true,
  );
}

export async function iniciarAtendimento(input: IniciarAtendimentoInput) {
  const attribution = await getAndroidAttributionPayload().catch(() => undefined);
  if (input.visitante) return iniciarAtendimentoVisitante(input, attribution);
  const result = await postJson<IniciarAtendimentoResponse>('/api/notify', {
    nome: input.nome,
    tel: input.telefone,
    cpf: input.cpf,
    triagem: input.triagem,
    tipo: 'chat',
    data_nascimento: input.dataNascimento || '',
    email: input.email || '',
    atendimento_para_terceiro: !!input.atendimentoParaTerceiro,
    origem: `app_${Platform.OS}`,
    attribution,
  }, !input.visitante);
  if (result.atendimentoId) void trackIosEvent('ios_consulta_started', result.atendimentoId);
  return result;
}

// Visitante: sem sessão. O servidor devolve a chave do atendimento no cabeçalho;
// ela é a única credencial para acompanhar este atendimento.
async function iniciarAtendimentoVisitante(input: IniciarAtendimentoInput, attribution: unknown) {
  const response = await fetch(`${API_BASE_URL}/api/notify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-ConsultaJa-Platform': Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web' },
    body: JSON.stringify({
      nome: input.nome,
      tel: input.telefone,
      cpf: input.cpf,
      triagem: input.triagem,
      tipo: 'chat',
      data_nascimento: input.dataNascimento || '',
      email: input.email || '',
      atendimento_para_terceiro: !!input.atendimentoParaTerceiro,
      origem: `app_${Platform.OS}`,
      attribution,
    }),
  });
  const result = await parseJson<IniciarAtendimentoResponse>(response);
  const chave = response.headers.get('X-Atendimento-Chave-Nova') || '';
  const idChave = Number(response.headers.get('X-Atendimento-Id') || result.atendimentoId);
  if (!chave || idChave !== Number(result.atendimentoId)) {
    throw new Error('Não foi possível proteger o acesso a esta consulta. Tente novamente.');
  }
  await registrarChaveVisitante(idChave, chave);
  if (result.atendimentoId) void trackIosEvent('ios_consulta_started', result.atendimentoId);
  return result;
}

export async function iniciarAtendimentoBeta(input: IniciarAtendimentoBetaInput) {
  return postJson<IniciarAtendimentoBetaResponse>(
    '/api/paciente/beta/iniciar',
    {
      nome: input.nome,
      cpf: input.cpf,
      email: input.email || undefined,
      dataNascimento: input.dataNascimento || undefined,
      atendimentoParaTerceiro: !!input.atendimentoParaTerceiro,
    },
    true,
  );
}

export async function concluirTriagemAtendimento(atendimentoId: number, input: IniciarAtendimentoInput) {
  return postJson<{ ok: boolean; atendimentoId: number }>('/api/atendimento/atualizar-triagem', {
    atendimentoId,
    nome: input.nome,
    tel: input.telefone,
    cpf: input.cpf,
    triagem: input.triagem,
    data_nascimento: input.dataNascimento || '',
    email: input.email || '',
  }, false, await credenciaisAtendimento(atendimentoId));
}

// Compatibilidade com o App atual: concluirTriagem ainda chama atualizarAtendimento.
// Internamente usamos a rota que realmente libera o atendimento para a fila médica.
export async function atualizarAtendimento(atendimentoId: number, input: IniciarAtendimentoInput) {
  return concluirTriagemAtendimento(atendimentoId, input);
}

export async function gerarPixConsulta(args: {
  atendimentoId: number;
  pagadorNome: string;
  pagadorCpf: string;
  pagadorEmail?: string;
  pacienteNome: string;
  pacienteCpf: string;
  atendimentoParaTerceiro?: boolean;
}) {
  return postJson<GerarPixConsultaResponse>('/api/pagbank/order', {
    atendimentoId: args.atendimentoId,
    nome: args.pagadorNome,
    cpf: args.pagadorCpf,
    email: args.pagadorEmail || undefined,
    paciente_nome: args.pacienteNome,
    paciente_cpf: args.pacienteCpf,
    atendimento_para_terceiro: !!args.atendimentoParaTerceiro,
  });
}

export async function cobrarCartaoConsulta(args: {
  atendimentoId: number;
  paymentToken: string;
  pagadorNome: string;
  pagadorCpf: string;
  pagadorEmail: string;
  telefone: string;
  nascimento?: string;
  parcelas?: number;
  pacienteNome: string;
  pacienteCpf: string;
  atendimentoParaTerceiro?: boolean;
}) {
  return postJson<CobrarCartaoResponse>('/api/efi/cartao/cobrar', {
    payment_token: args.paymentToken,
    nome: args.pagadorNome,
    cpf: args.pagadorCpf,
    email: args.pagadorEmail,
    telefone: args.telefone,
    nascimento: args.nascimento || '',
    parcelas: args.parcelas || 1,
    atendimentoId: args.atendimentoId,
    paciente_nome: args.pacienteNome,
    paciente_cpf: args.pacienteCpf,
    atendimento_para_terceiro: !!args.atendimentoParaTerceiro,
  });
}

export async function vincularPixAoAtendimento(atendimentoId: number, orderId: string) {
  return postJson<{ ok: boolean }>('/api/atendimento/vincular-order', {
    atendimentoId,
    orderId,
  });
}

export async function consultarStatusPix(orderId: string) {
  const response = await fetch(`${API_BASE_URL}/api/pagbank/order/${encodeURIComponent(orderId)}?_ts=${Date.now()}`, {
    cache: 'no-store',
    headers: { 'Cache-Control': 'no-cache, no-store, max-age=0', Pragma: 'no-cache' },
  });
  return parseJson<StatusPagBankResponse>(response);
}

export async function consultarStatusAtendimento(atendimentoId: number) {
  const response = await fetch(`${API_BASE_URL}/api/atendimento/status/${atendimentoId}?_ts=${Date.now()}`, {
    cache: 'no-store',
    headers: { 'Cache-Control': 'no-cache, no-store, max-age=0', Pragma: 'no-cache', ...(await credenciaisAtendimento(atendimentoId)) },
  });
  return parseJson<{
    ok: boolean;
    atendimento?: {
      id?: number;
      pagamento_status?: string;
      status?: string;
      medico_id?: number | null;
      medico_nome?: string | null;
      tipo?: string | null;
      encerrado_em?: string | null;
      modo_teste?: boolean;
    };
    fila?: { posicao?: number; total?: number };
  }>(response);
}

export type RenovacaoPaciente = {
  id: number;
  tipo: string;
  etapa: 'pagamento' | 'analise' | 'pronta' | 'enviada';
  status?: string | null;
  pagamento_status?: string | null;
  criado_em?: string | null;
  medicamento?: string | null;
  receita_pronta_em?: string | null;
  receita_url?: string | null;
  receita_nome?: string | null;
  enviada_em?: string | null;
  rastreio?: string | null;
};

export async function registrarPushTokenPaciente(expoPushToken: string, plataforma: string) {
  return postJson<{ ok: boolean }>(
    '/api/paciente/push-token',
    { expo_push_token: expoPushToken, plataforma },
    true,
  );
}

export async function carregarRenovacoesPaciente() {
  return authenticatedFetch<{ ok: boolean; renovacoes: RenovacaoPaciente[] }>('/api/paciente/renovacoes');
}

export async function carregarRenovacaoPaciente(id: number) {
  return authenticatedFetch<{ ok: boolean; renovacao: RenovacaoPaciente }>(
    '/api/paciente/renovacao/' + encodeURIComponent(String(id)),
  );
}

export async function solicitarExclusaoConta() {
  return postJson<{ ok: boolean; message?: string }>(
    '/api/paciente/exclusao-conta',
    {},
    true,
  );
}

// Stripe Checkout Sessions: apenas o backend cria cobranças e reconcilia pagamentos.
export async function buscarConfigStripe() {
  const response = await fetch(`${API_BASE_URL}/api/stripe/config`);
  return parseJson<{ ok: boolean; enabled: boolean; publishableKey: string | null; mode: string }>(response);
}

export async function criarSessaoStripe(atendimentoId: number, email?: string) {
  return postJson<{ ok: boolean; sessionId: string; clientSecret: string }>('/api/stripe/checkout-session', { atendimentoId, email });
}

export async function consultarSessaoStripe(sessionId: string) {
  const response = await fetch(`${API_BASE_URL}/api/stripe/session-status?session_id=${encodeURIComponent(sessionId)}`);
  return parseJson<{ ok: boolean; paid: boolean; atendimentoId?: number; payment_status?: string }>(response);
}

export async function carregarPushMarketing() {
  return authenticatedFetch<{ok:boolean; autorizado:boolean|null}>('/api/paciente/push-marketing');
}
/** versao: v1 = chave do perfil; v2 = cartão "avisos e lembretes" da tela inicial. */
export async function salvarPushMarketing(autorizado:boolean, versao: 'v1' | 'v2' = 'v1') {
  return postJson<{ok:boolean; autorizado:boolean}>('/api/paciente/push-marketing',{autorizado, versao},true);
}

// Conta de teste (telefone 98900000000): encerra atendimentos demonstrativos abertos.
export const TELEFONE_CONTA_TESTE = '98900000000';
export function isContaTeste(tel?: string | null) {
  return String(tel || '').replace(/\D/g, '').slice(-11) === TELEFONE_CONTA_TESTE;
}
export async function encerrarTesteBeta() {
  return postJson<{ ok: boolean; encerrados: number }>('/api/paciente/beta/encerrar', {}, true);
}

// ── Renovação de receita nativa: as mesmas rotas do site, com os dados da conta logada ──
export type DadosRenovacao = {
  nome: string; tel: string; cpf: string; data_nascimento: string; email?: string;
  medicamentos: string; questionario: Record<string, string>;
  sourceId?: number; reuseDocument?: boolean; changed?: boolean; healthChanged?: boolean; agreeEvaluation?: boolean;
};

async function authRenovacao(){const token=await getSessionToken().catch(()=>null);return token?{Authorization: "Bearer "+token}:{} as Record<string,string>}
export async function buscarRenovacoesInteligentes(){
 const r=await fetch(API_BASE_URL+"/api/paciente/renovacao-inteligente",{headers:await authRenovacao()});
 return parseJson<{ok:boolean; pedidos:{id:number;medicamentos:string;completed_at:string;data_nascimento:string;tipo_receita?:string|null}[]}>(r);
}

export async function criarRenovacao(dados: DadosRenovacao, vincular = false) {
  return postJson<{ ok: boolean; atendimentoId: number; valorCentavos: number; enderecoToken?: string; documentReused?: boolean }>('/api/renovacao/criar-pre', {
    ...dados, tipo_renovacao: 'digital', ads: { utm_source: 'app', attribution_stage: 'touch' },
  }, false, vincular ? await authRenovacao() : {});
}

export async function salvarEnderecoRenovacao(id: number, token: string, endereco: Record<string, string>) {
  return postJson<{ok: boolean}>('/api/renovacao/'+id+'/endereco-residencial', {endereco}, false, {Authorization: 'Bearer '+token});
}

export async function enviarReceitaAnterior(atendimentoId: number, arquivo: { uri: string; nome: string; tipo: string }) {
  // O fetch do Expo não aceita {uri,name,type} no FormData: envia pelo uploadAsync, como os anexos do chat.
  const permitidas = ['jpg', 'jpeg', 'png', 'webp', 'pdf'];
  const extDe = (v: string) => (v.split('?')[0].split('.').pop() || '').toLowerCase();
  const ext = permitidas.find((e) => e === extDe(arquivo.nome)) || (arquivo.tipo.includes('pdf') ? 'pdf' : arquivo.tipo.includes('png') ? 'png' : arquivo.tipo.includes('webp') ? 'webp' : 'jpg');
  let uri = arquivo.uri;
  // O backend valida pela extensão do nome do arquivo, que o uploadAsync tira do caminho.
  if (extDe(uri) !== ext) {
    const destino = `${FileSystem.cacheDirectory}receita-${Date.now()}.${ext}`;
    await FileSystem.copyAsync({ from: uri, to: destino });
    uri = destino;
  }
  const result = await FileSystem.uploadAsync(`${API_BASE_URL}/api/renovacao/upload-anexo`, uri, {
    httpMethod: 'POST',
    uploadType: FileSystem.FileSystemUploadType.MULTIPART,
    fieldName: 'arquivo',
    mimeType: arquivo.tipo || (ext === 'pdf' ? 'application/pdf' : 'image/jpeg'),
    parameters: { atendimentoId: String(atendimentoId), tipo_anexo: 'receita_anterior' },
    headers: await authRenovacao(),
  });
  let data: any = {};
  try { data = result.body ? JSON.parse(result.body) : {}; } catch { data = {}; }
  if (result.status < 200 || result.status >= 300 || !data?.ok) throw new Error(typeof data?.error === 'string' ? data.error : 'Não foi possível enviar a receita anterior.');
  return data as { ok: boolean; url: string };
}

export async function gerarPixRenovacao(atendimentoId: number, nome: string, cpf: string, email?: string) {
  return postJson<{ ok: boolean; order_id: string; qr_code_text: string; valor: number }>('/api/renovacao/pagbank/order', { atendimentoId, nome, cpf, email },false,await authRenovacao());
}

export async function criarCartaoRenovacao(atendimentoId: number) {
  return postJson<{ ok: boolean; sessionId: string; clientSecret: string; already_paid?: boolean }>('/api/renovacao/stripe/checkout-session', { atendimentoId, app: true },false,await authRenovacao());
}

export async function verificarCartaoRenovacao(sessionId: string) {
  const response = await fetch(`${API_BASE_URL}/api/renovacao/stripe/session-status?session_id=${encodeURIComponent(sessionId)}`);
  return parseJson<{ ok: boolean; paid: boolean }>(response);
}

export async function statusRenovacao(atendimentoId: number) {
  const response = await fetch(`${API_BASE_URL}/api/renovacao/${atendimentoId}/status`,{headers:await authRenovacao()});
  return parseJson<{ ok: boolean; status: string; pagamento_status: string }>(response);
}
