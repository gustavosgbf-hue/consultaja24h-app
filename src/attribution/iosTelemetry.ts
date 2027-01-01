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
  // Tocou em Consultar sem escrever: mede o atrito do campo vazio.
  | 'ios_guest_complaint_empty_tap'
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
