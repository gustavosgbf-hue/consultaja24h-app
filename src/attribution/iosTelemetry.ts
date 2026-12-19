import { randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const API_URL = 'https://triagem-api.onrender.com/api/tracking/app-event';
const INSTALL_ID_KEY = 'consultaja_ios_install_id_v1';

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

async function getInstallId(): Promise<string> {
  if (!installIdPromise) {
    installIdPromise = (async () => {
      const existing = await SecureStore.getItemAsync(INSTALL_ID_KEY).catch(() => null);
      if (existing) return existing;
      const created = `ios_${randomUUID()}`;
      await SecureStore.setItemAsync(INSTALL_ID_KEY, created);
      return created;
    })();
  }
  return installIdPromise;
}

/** Passive telemetry: never interferes with the patient flow. */
export async function trackIosEvent(eventName: IosTelemetryEvent, atendimentoId?: number, elapsedMs?: number): Promise<void> {
  if (Platform.OS !== 'ios') return;
  try {
    const installId = await getInstallId();
    await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-ConsultaJa-Platform': 'ios',
      },
      body: JSON.stringify({
        event_name: eventName,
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
