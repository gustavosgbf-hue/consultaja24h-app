/**
 * Convite nativo de avaliação após o encerramento REAL de uma consulta.
 * Não condiciona a avaliação ao resultado clínico nem pede nota antes de abrir a API.
 * As lojas podem optar por não mostrar o diálogo mesmo após requestReview(): por isso o servidor
 * registra "tentativa" (review_prompt_requested), nunca "avaliação feita".
 */
import { AppState, Linking, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as StoreReview from 'expo-store-review';
import { carregarPaciente, consultarStatusAtendimento } from './api/client';
import { registrarEventoRetencao, type OrigemRetencao } from './retencao';
import type { AtendimentoHistorico } from './types';

const INTERVALO_DIAS = 90;
const INTERVALO_MS = INTERVALO_DIAS * 24 * 60 * 60 * 1000;
const CHAVE_DISPOSITIVO = 'cj24_review_attempt_device_v1';
const CHAVE_PACIENTE = (id: number) => `cj24_review_attempt_patient_${id}_v1`;
const CHAVE_HISTORICO = (id: number) => `cj24_review_latest_finished_${id}_v1`;
const CHAVE_ANTIGO = (id: number) => `cj24_review_legacy_checked_${id}_v1`;
// Paciente que reabre o app até 7 dias depois da consulta ainda recebe o convite (antes: 48 horas).
const JANELA_RECUPERACAO_MS = 7 * 24 * 60 * 60 * 1000;
/**
 * Inclusão gradual de quem consultou antes desta funcionalidade existir.
 * Percentual de pacientes (pelo id) elegíveis. Aumentar por OTA: 20 → 50 → 100.
 */
export const PERCENTUAL_PACIENTES_ANTIGOS = 20;
const APP_STORE_URL = 'https://apps.apple.com/br/app/id6803718849?action=write-review';
const GOOGLE_PLAY_URL = 'https://play.google.com/store/apps/details?id=com.consultaja24h.app&showAllReviews=true';
const STATUS_CONCLUIDO = ['encerrado', 'finalizado', 'finalizada', 'concluido', 'concluído'];
let verificando = false;

function bloqueadoPorIntervalo(ultimo: string | null, agora: number) {
  const instante = Number(ultimo);
  return !!ultimo && Number.isFinite(instante) && instante > 0 && instante <= agora && agora - instante < INTERVALO_MS;
}

export function pacienteAntigoNoLote(pacienteId: number, percentual = PERCENTUAL_PACIENTES_ANTIGOS) {
  return Number.isInteger(pacienteId) && pacienteId > 0 && (pacienteId % 100) < Math.max(0, Math.min(100, percentual));
}

/**
 * Pede a janela da loja. Usado após detectar o fim de um chat ativo, no retorno ao app
 * e na inclusão gradual de pacientes antigos.
 */
export async function tentarAvaliacaoAposEncerramento(atendimentoId: number, origem: OrigemRetencao = 'pos_encerramento'): Promise<void> {
  if (verificando || !Number.isInteger(atendimentoId) || atendimentoId <= 0) return;
  if (AppState.currentState !== 'active') return;
  verificando = true;
  try {
    const resultado = await consultarStatusAtendimento(atendimentoId);
    if (String(resultado.atendimento?.status || '').trim().toLowerCase() !== 'encerrado') return;
    // O paciente autenticado determina a chave; não salvamos CPF nem conteúdo clínico.
    const { paciente } = await carregarPaciente();
    if (!Number.isInteger(paciente?.id) || paciente.id <= 0) return;
    if (!(await StoreReview.isAvailableAsync())) {
      void registrarEventoRetencao('review_prompt_unavailable', origem, atendimentoId);
      return;
    }

    const agora = Date.now();
    const [ultimoDispositivo, ultimoPaciente] = await Promise.all([
      SecureStore.getItemAsync(CHAVE_DISPOSITIVO),
      SecureStore.getItemAsync(CHAVE_PACIENTE(paciente.id)),
    ]);
    if (bloqueadoPorIntervalo(ultimoDispositivo, agora) || bloqueadoPorIntervalo(ultimoPaciente, agora)) return;
    // Aguarda a transição de volta ao início e evita abrir o modal durante navegação.
    await new Promise<void>((resolve) => setTimeout(resolve, 1500));
    if (AppState.currentState !== 'active') return;
    // Registramos tentativa (não uma avaliação confirmada: as APIs não informam se foi exibida).
    await Promise.all([
      SecureStore.setItemAsync(CHAVE_DISPOSITIVO, String(agora)),
      SecureStore.setItemAsync(CHAVE_PACIENTE(paciente.id), String(agora)),
    ]);
    if (AppState.currentState === 'active') {
      await StoreReview.requestReview();
      void registrarEventoRetencao('review_prompt_requested', origem, atendimentoId);
    }
  } catch {
    // Falha de rede/loja nunca bloqueia retorno ao início nem mensagens do paciente.
  } finally {
    verificando = false;
  }
}

/**
 * Recupera uma oportunidade perdida se a consulta terminou com o aplicativo fechado (até 7 dias)
 * e inclui aos poucos quem já tinha consultado antes desta funcionalidade.
 * O histórico só é consultado se não houver atendimento em andamento.
 */
export async function verificarAvaliacaoPendenteNoRetorno(
  pacienteId: number,
  historico: AtendimentoHistorico[],
  temAtendimentoAtivo: boolean,
): Promise<void> {
  if (temAtendimentoAtivo || !Number.isInteger(pacienteId) || pacienteId <= 0) return;
  const concluidos = historico
    .filter((item) => STATUS_CONCLUIDO.includes(String(item.status || '').trim().toLowerCase()))
    .filter((item) => Number.isInteger(item.id) && item.id > 0)
    .sort((a, b) => b.id - a.id);
  if (!concluidos.length) return;
  const chave = CHAVE_HISTORICO(pacienteId);
  try {
    const anterior = await SecureStore.getItemAsync(chave);
    const maior = concluidos[0];
    if (anterior === null || maior.id <= Number(anterior)) {
      // Nenhuma consulta nova desde o último marco: vale a inclusão gradual de pacientes antigos.
      if (anterior === null) await SecureStore.setItemAsync(chave, String(maior.id));
      await incluirPacienteAntigo(pacienteId, maior.id);
      return;
    }
    const data = Date.parse(maior.data_atendimento || maior.criado_em || '');
    // Registrar como visto antes do pedido impede convites repetidos no refresh.
    await SecureStore.setItemAsync(chave, String(maior.id));
    if (!Number.isFinite(data) || Date.now() - data > JANELA_RECUPERACAO_MS || data > Date.now()) return;
    await tentarAvaliacaoAposEncerramento(maior.id, 'retorno_7d');
  } catch {
    // Avaliação opcional: não deve atrasar login, pagamento ou documentos.
  }
}

/** Uma única tentativa por paciente antigo, só para o lote liberado. O intervalo de 90 dias continua valendo. */
async function incluirPacienteAntigo(pacienteId: number, ultimoAtendimentoId: number) {
  if (!pacienteAntigoNoLote(pacienteId)) return;
  const chave = CHAVE_ANTIGO(pacienteId);
  if (await SecureStore.getItemAsync(chave)) return;
  await SecureStore.setItemAsync(chave, String(Date.now()));
  await tentarAvaliacaoAposEncerramento(ultimoAtendimentoId, 'paciente_antigo');
}

/** Acesso voluntário pelo Perfil: abrir a página da loja, nunca forçar o prompt nativo via botão. */
export async function abrirAvaliacaoNaLoja(): Promise<void> {
  const url = Platform.OS === 'ios' ? APP_STORE_URL : GOOGLE_PLAY_URL;
  void registrarEventoRetencao('review_store_page_opened', 'perfil');
  await Linking.openURL(url);
}
