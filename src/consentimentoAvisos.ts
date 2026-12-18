/**
 * Pedido único de permissão para avisos e lembretes (marketing), separado dos avisos do atendimento.
 * Aparece uma vez por paciente, só depois de pelo menos uma consulta concluída e sem atendimento ativo.
 * Vale para pacientes novos e antigos que ainda não responderam (autorizado === null no servidor).
 * "Agora não" não é registrado como recusa no servidor: só esconde o cartão neste aparelho.
 */
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { carregarPushMarketing, salvarPushMarketing } from './api/client';
import { registrarPushDoPaciente } from './notifications/push';
import { registrarEventoRetencao, type OrigemRetencao } from './retencao';

export const VERSAO_TEXTO_CONSENTIMENTO = 'v2';
const CHAVE = (id: number) => `cj24_consent_prompt_${VERSAO_TEXTO_CONSENTIMENTO}_${id}`;

export async function deveMostrarConsentimento(pacienteId: number, consultasConcluidas: number, temAtendimentoAtivo: boolean): Promise<boolean> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return false;
  if (temAtendimentoAtivo || consultasConcluidas < 1 || !Number.isInteger(pacienteId) || pacienteId <= 0) return false;
  try {
    if (await SecureStore.getItemAsync(CHAVE(pacienteId))) return false;
    const r = await carregarPushMarketing();
    return r?.ok !== false && r?.autorizado === null;
  } catch {
    return false;
  }
}

/** pos_encerramento: última consulta há até 7 dias; paciente_antigo: antes disso. */
export type OrigemConsentimento = Extract<OrigemRetencao, 'pos_encerramento' | 'paciente_antigo'>;

export function registrarCartaoExibido(origem: OrigemConsentimento) {
  void registrarEventoRetencao('consent_prompt_shown', origem);
}

async function marcarRespondido(pacienteId: number) {
  try { await SecureStore.setItemAsync(CHAVE(pacienteId), String(Date.now())); } catch { /* opcional */ }
}

/** Grava o aceite com a versão do texto e, se preciso, pede a permissão de notificação do sistema. */
export async function aceitarAvisos(pacienteId: number, origem: OrigemConsentimento): Promise<boolean> {
  await marcarRespondido(pacienteId);
  void registrarEventoRetencao('consent_prompt_accepted', origem);
  try {
    const r = await salvarPushMarketing(true, VERSAO_TEXTO_CONSENTIMENTO);
    void registrarPushDoPaciente();
    return r.autorizado === true;
  } catch {
    return false;
  }
}

export async function dispensarAvisos(pacienteId: number, origem: OrigemConsentimento): Promise<void> {
  await marcarRespondido(pacienteId);
  void registrarEventoRetencao('consent_prompt_dismissed', origem);
}
