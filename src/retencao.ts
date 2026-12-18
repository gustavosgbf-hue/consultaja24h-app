/**
 * Telemetria de retenção (iOS e Android): pedido de avaliação nas lojas e pedido de permissão de avisos.
 * "review_prompt_requested" = o app pediu a janela ao sistema. A loja não informa se ela apareceu
 * nem se o paciente avaliou, então isso nunca é contado como avaliação.
 */
import { randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const API_URL = 'https://triagem-api.onrender.com/api/tracking/app-retention-event';
// No iPhone reaproveita o id da telemetria iOS, para cruzar com os demais eventos do aparelho.
const INSTALL_ID_KEY = Platform.OS === 'ios' ? 'consultaja_ios_install_id_v1' : 'consultaja_retencao_install_id_v1';

export type EventoRetencao =
  | 'review_prompt_requested'
  | 'review_prompt_unavailable'
  | 'review_store_page_opened'
  | 'consent_prompt_shown'
  | 'consent_prompt_accepted'
  | 'consent_prompt_dismissed';

export type OrigemRetencao = 'pos_encerramento' | 'retorno_7d' | 'paciente_antigo' | 'perfil';

let installIdPromise: Promise<string> | null = null;

function obterInstallId(): Promise<string> {
  if (!installIdPromise) {
    installIdPromise = (async () => {
      const existente = await SecureStore.getItemAsync(INSTALL_ID_KEY).catch(() => null);
      if (existente) return existente;
      const novo = `${Platform.OS}_${randomUUID()}`;
      await SecureStore.setItemAsync(INSTALL_ID_KEY, novo);
      return novo;
    })().catch((erro) => { installIdPromise = null; throw erro; });
  }
  return installIdPromise;
}

/** Nunca interfere no fluxo do paciente: falha de rede é ignorada. */
export async function registrarEventoRetencao(evento: EventoRetencao, origem: OrigemRetencao, atendimentoId?: number): Promise<void> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
  try {
    const installId = await obterInstallId();
    await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_name: evento,
        platform: Platform.OS,
        install_id: installId,
        origem,
        atendimento_id: atendimentoId && atendimentoId > 0 ? atendimentoId : undefined,
        captured_at: new Date().toISOString(),
      }),
    });
  } catch {
    // Telemetria opcional.
  }
}
