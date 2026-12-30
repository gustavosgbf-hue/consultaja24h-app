import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { getAppleAttributionToken } from '../../modules/expo-apple-adservices';

const API_URL = 'https://triagem-api.onrender.com/api/tracking/apple-search-ads';
const KEY = 'consultaja_apple_search_ads_attribution_v1';
export type AppleSearchAdsAttribution = {
  install_id: string;
  attribution_id: string;
  utm_source: 'apple_search_ads';
  utm_medium: 'cpc';
  utm_campaign: string;
  utm_content?: string;
  captured_at: string;
};
let pending: Promise<AppleSearchAdsAttribution | null> | null = null;

export async function initializeAppleSearchAdsAttribution(): Promise<AppleSearchAdsAttribution | null> {
  if (Platform.OS !== 'ios') return null;
  if (!pending) pending = (async () => {
    const cached = await SecureStore.getItemAsync(KEY).catch(() => null);
    if (cached) { try { return JSON.parse(cached) as AppleSearchAdsAttribution; } catch {} }
    try {
      const token = await getAppleAttributionToken();
      if (!token) return null;
      const installId = `ios_${(await import('expo-crypto')).randomUUID()}`;
      const response = await fetch(API_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ install_id: installId, attribution_token: token }),
      });
      if (!response.ok) return null;
      const result = await response.json() as { ok?: boolean; attribution?: AppleSearchAdsAttribution };
      if (!result.ok || !result.attribution) return null;
      await SecureStore.setItemAsync(KEY, JSON.stringify(result.attribution));
      return result.attribution;
    } catch { return null; }
  })().finally(() => { pending = null; });
  return pending;
}

export async function getAppleSearchAdsAttributionPayload(): Promise<Record<string, unknown> | undefined> {
  const value = await initializeAppleSearchAdsAttribution();
  if (!value) return undefined;
  return { ...value, first_touch_at: value.captured_at, attribution_stage: 'attendance_start' };
}
