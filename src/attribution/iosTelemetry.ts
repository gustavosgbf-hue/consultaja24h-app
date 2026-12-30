import { randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const API_URL = 'https://triagem-api.onrender.com/api/tracking/app-event';
// Mesmo funil no iPhone e no Android. No Android os eventos saem com prefixo android_.
const INSTALL_ID_KEY = Platform.OS === 'android' ? 'consultaja_android_install_id_v1' : 'consultaja_ios_install_id_v1';

export type IosTelemetryEvent =
  | 'ios_first_open'
  | 'ios_login'
  | 'ios_consulta_started'
  | 'ios_payment_confirmed'
  // Funil do Pix no iPhone: onde o paciente para entre ver o código e pagar.
  | 'ios_pix_shown'
  | 'ios_pix_copied'
  | 'ios_pix_app_left'
  | 'ios_pix_app_returned'
  | 'ios_pix_verify_tapped'
  | 'ios_pix_screen_closed'
  | 'ios_card_selected'
  // Fluxo do visitante (entrada sem login)
  | 'ios_guest_home_view'
  | 'ios_guest_complaint_submitted'
  | 'ios_guest_phone_submitted'
  | 'ios_guest_identity_submitted'
  | 'ios_guest_paid'
  | 'ios_guest_access_confirmed';

let installIdPromise: Promise<string> | null = null;

export async function getInstallId(): Promise<string> {
  if (!installIdPromise) {
    installIdPromise = (async () => {
      const existing = await SecureStore.getItemAsync(INSTALL_ID_KEY).catch(() => null);
      if (existing) return existing;
      const created = `${Platform.OS === 'android' ? 'android' : 'ios'}_${randomUUID()}`;
      await SecureStore.setItemAsync(INSTALL_ID_KEY, created);
      return created;
    })().catch((erro) => { installIdPromise = null; throw erro; });
  }
  return installIdPromise;
}

/** Telemetria passiva (iPhone e Android): nunca interfere no fluxo do paciente. */
export async function trackIosEvent(eventName: IosTelemetryEvent, atendimentoId?: number, elapsedMs?: number): Promise<void> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
  const nome = Platform.OS === 'android' ? eventName.replace(/^ios_/, 'android_') : eventName;
  try {
    const installId = await getInstallId();
    await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-ConsultaJa-Platform': Platform.OS,
      },
      body: JSON.stringify({
        event_name: nome,
        install_id: installId,
        atendimento_id: atendimentoId || undefined,
        elapsed_ms: typeof elapsedMs === 'number' && elapsedMs >= 0 ? Math.round(elapsedMs) : undefined,
        captured_at: new Date().toISOString(),
      }),
    });
  } catch {
    // Tracking failures must never affect opening, login, consultation or payment.
  }
}

const ASA_URL = 'https://triagem-api.onrender.com/api/tracking/ios-attribution';
const ASA_DONE_KEY = 'consultaja_ios_asa_done_v2';
const ASA_ATTEMPTS_KEY = 'consultaja_ios_asa_attempts_v2';
const ASA_MAX_ATTEMPTS = 8;
const ASA_TIMEOUT_MS = 10000;
let asaPromise: Promise<void> | null = null;

async function postWithTimeout(url: string, body: unknown): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ASA_TIMEOUT_MS);
  try {
    return await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-ConsultaJa-Platform': 'ios' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Envia o token do Apple Ads (AdServices) até o backend confirmar que a Apple
 * respondeu (com ou sem atribuição). Sem token, sem rede, pendente na Apple ou
 * token inválido: tenta de novo na próxima abertura, com token novo, até
 * ASA_MAX_ATTEMPTS. O backend é idempotente por install_id. Falhas nunca
 * afetam o app.
 */
export function reportAppleAdsAttribution(): Promise<void> {
  if (Platform.OS !== 'ios') return Promise.resolve();
  if (!asaPromise) {
    asaPromise = (async () => {
      try {
        const done = await SecureStore.getItemAsync(ASA_DONE_KEY).catch(() => null);
        if (done) return;
        const attempts = Number((await SecureStore.getItemAsync(ASA_ATTEMPTS_KEY).catch(() => null)) || 0);
        if (attempts >= ASA_MAX_ATTEMPTS) return;
        await SecureStore.setItemAsync(ASA_ATTEMPTS_KEY, String(attempts + 1));

        const { getAppleAdsAttributionToken } = await import('../../modules/expo-asa-attribution');
        const token = await getAppleAdsAttributionToken();
        const installId = await getInstallId();
        const response = await postWithTimeout(ASA_URL, {
          install_id: installId,
          token: token || undefined,
          attempt: attempts + 1,
          captured_at: new Date().toISOString(),
        });
        if (!response.ok) return;
        const result = (await response.json().catch(() => null)) as { resolved?: boolean } | null;
        if (result?.resolved === true) {
          await SecureStore.setItemAsync(ASA_DONE_KEY, new Date().toISOString());
        }
      } catch {
        // Sem rede, timeout ou sem suporte: tenta de novo na próxima abertura.
      }
    })();
  }
  return asaPromise;
}
