import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

type ExpoAsaAttributionModule = {
  getAttributionTokenAsync(): Promise<string | null>;
};

const native = Platform.OS === 'ios'
  ? requireOptionalNativeModule<ExpoAsaAttributionModule>('ExpoAsaAttribution')
  : null;

export async function getAppleAdsAttributionToken(): Promise<string | null> {
  if (!native) return null;
  try {
    return (await native.getAttributionTokenAsync()) || null;
  } catch {
    return null;
  }
}
