import { requireNativeModule } from 'expo-modules-core';
type AppleAdServicesNative = { getAttributionTokenAsync(): Promise<string | null> };
export async function getAppleAttributionToken(): Promise<string | null> {
  return requireNativeModule<AppleAdServicesNative>('AppleAdServices').getAttributionTokenAsync();
}
