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
import { carregarReaberturaPaciente } from './api/chatV2';
import { classificarEncerramento } from './api/reaberturaState';
import { registrarEventoRetencao, type OrigemRetencao } from './retencao';
import type { AtendimentoHistorico } from './types';

const INTERVALO_DIAS = 90;
const INTERVALO_MS = INTERVALO_DIAS * 24 * 60 * 60 * 1000;
const CHAVE_DISPOSITIVO = 'cj24_review_attempt_device_v1';
const CHAVE_PACIENTE = (id: number) => `cj24_review_attempt_patient_${id}_v1`;
const CHAVE_HISTORICO = (id: number) => `cj24_review_latest_finished_${id}_v2`;
const CHAVE_ANTIGO = (id: number) => `cj24_review_legacy_checked_${id}_v1`;
// Paciente que reabre o app até 7 dias depois da consulta ainda recebe o convite (antes: 48 horas).
const JANELA_RECUPERACAO_MS = 7 * 24 * 60 * 60 * 1000;
/**
 * Inclusão gradual de quem consultou antes desta funcionalidade existir.
 * Percentual de pacientes (pelo id) elegíveis. Aumentar por OTA: 20 → 50 → 100.
 */
export const PERCENTUAL_PACIENTES_ANTIGOS = 50;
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
export async function tentarAvaliacaoAposEncerramento(atendimentoId: number, origem: OrigemRetencao = 'pos_encerramento'): Promise<boolean> {
  if (verificando || !Number.isInteger(atendimentoId) || atendimentoId <= 0) return false;
  if (AppState.currentState !== 'active') return false;
  verificando = true;
  try {
    const resultado = await consultarStatusAtendimento(atendimentoId);
    if (!STATUS_CONCLUIDO.includes(String(resultado.atendimento?.status || '').trim().toLowerCase())) return false;
    if (resultado.atendimento?.pagamento_status !== 'confirmado' || resultado.atendimento.modo_teste) return false;
    const tipoEncerramento = await classificarEncerramento(atendimentoId, carregarReaberturaPaciente);
    // true means handled: do not retry this attendance from the historical entry point.
    if (tipoEncerramento === 'reabertura') return true;
    if (tipoEncerramento === 'incerto') return false;
    // O paciente autenticado determina a chave; não salvamos CPF nem conteúdo clínico.
    const { paciente } = await carregarPaciente();
    if (!Number.isInteger(paciente?.id) || paciente.id <= 0) return false;
    if (!(await StoreReview.isAvailableAsync())) {
      void registrarEventoRetencao('review_prompt_unavailable', origem, atendimentoId);
      return false;
    }

    const agora = Date.now();
    const [ultimoDispositivo, ultimoPaciente] = await Promise.all([
      SecureStore.getItemAsync(CHAVE_DISPOSITIVO),
      SecureStore.getItemAsync(CHAVE_PACIENTE(paciente.id)),
    ]);
    if (bloqueadoPorIntervalo(ultimoDispositivo, agora) || bloqueadoPorIntervalo(ultimoPaciente, agora)) return true;
    // Aguarda a transição de volta ao início e evita abrir o modal durante navegação.
    await new Promise<void>((resolve) => setTimeout(resolve, 1500));
    if (AppState.currentState !== 'active') return false;
    if (bloqueadoPorIntervalo(await SecureStore.getItemAsync(CHAVE_DISPOSITIVO), Date.now())) return true;
    if (AppState.currentState !== 'active') return false;
    // Recheck just before prompting, in case the physician accepted during the transition.
    const tipoAtual = await classificarEncerramento(atendimentoId, carregarReaberturaPaciente);
    if (tipoAtual === 'reabertura') return true;
    if (tipoAtual === 'incerto' || AppState.currentState !== 'active') return false;
    // Só consumir o intervalo quando o pedido foi efetivamente chamado em primeiro plano.
    await StoreReview.requestReview();
    const instante = String(Date.now());
    void registrarEventoRetencao('review_prompt_requested', origem, atendimentoId);
    await Promise.all([
      SecureStore.setItemAsync(CHAVE_DISPOSITIVO, instante),
      SecureStore.setItemAsync(CHAVE_PACIENTE(paciente.id), instante),
    ]);
    return true;
  } catch {
    // Falhas transitórias não consomem o marco do histórico; tentar no próximo retorno.
    return false;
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
    const data = Date.parse(maior.data_atendimento || maior.criado_em || '');
    const recente = Number.isFinite(data) && data <= Date.now() && Date.now() - data <= JANELA_RECUPERACAO_MS;
    // Primeiro login/OTA também pode ter uma consulta RECENTE: não limitar ao lote antigo.
    if (recente) {
      if ((anterior === null || maior.id > Number(anterior)) && await tentarAvaliacaoAposEncerramento(maior.id, 'retorno_7d')) {
        await SecureStore.setItemAsync(chave, String(maior.id));
      }
      return;
    }
    if (!recente && (anterior === null || maior.id > Number(anterior))) {
      await SecureStore.setItemAsync(chave, String(maior.id));
    }
    await incluirPacienteAntigo(pacienteId, maior.id);
  } catch {
    // Avaliação opcional: não deve atrasar login, pagamento ou documentos.
  }
}

/** Uma única tentativa por paciente antigo, só para o lote liberado. O intervalo de 90 dias continua valendo. */
async function incluirPacienteAntigo(pacienteId: number, ultimoAtendimentoId: number) {
  if (!pacienteAntigoNoLote(pacienteId)) return;
  const chave = CHAVE_ANTIGO(pacienteId);
  if (await SecureStore.getItemAsync(chave)) return;
  if (await tentarAvaliacaoAposEncerramento(ultimoAtendimentoId, 'paciente_antigo')) {
    await SecureStore.setItemAsync(chave, String(Date.now()));
  }
}

/** Acesso voluntário pelo Perfil: abrir a página da loja, nunca forçar o prompt nativo via botão. */
export async function abrirAvaliacaoNaLoja(origem: OrigemRetencao = 'perfil', atendimentoId?: number): Promise<void> {
  const url = Platform.OS === 'ios' ? APP_STORE_URL : GOOGLE_PLAY_URL;
  await Linking.openURL(url);
  void registrarEventoRetencao('review_store_page_opened', origem, atendimentoId);
  // Evita pedir novamente de forma automática logo após abrir a loja voluntariamente.
  try { await SecureStore.setItemAsync(CHAVE_DISPOSITIVO, String(Date.now())); } catch {}
}
