import { Platform } from 'react-native';
import { requireNativeModule } from 'expo-modules-core';

export type InstallReferrerDetails = {
  rawReferrer: string;
  referrerClickTimestampSeconds: number;
  referrerClickTimestampServerSeconds: number;
  installBeginTimestampSeconds: number;
  installBeginTimestampServerSeconds: number;
  installVersion: string | null;
  googlePlayInstant: boolean;
};

type ExpoInstallReferrerModule = {
  getInstallReferrerAsync(): Promise<InstallReferrerDetails>;
};

export async function readInstallReferrer(): Promise<InstallReferrerDetails | null> {
  if (Platform.OS !== 'android') return null;
  try {
    const native = requireNativeModule<ExpoInstallReferrerModule>('ExpoInstallReferrer');
    return await native.getInstallReferrerAsync();
  } catch {
    // Play Store indisponível, sideload ou módulo ainda não incluído na build.
    return null;
  }
}
