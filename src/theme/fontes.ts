// Fonte da identidade visual (a mesma da landing): Outfit.
// Cada peso é uma família registrada; use fw('700') no lugar de fontWeight.
import * as Font from 'expo-font';

export const FONTE = {
  r: 'Outfit-Regular',
  m: 'Outfit-Medium',
  s: 'Outfit-SemiBold',
  b: 'Outfit-Bold',
  x: 'Outfit-ExtraBold',
};

export function fw(peso: string | number = '400') {
  const p = String(peso);
  if (p === 'bold') return FONTE.b;
  const n = Number(p) || 400;
  if (n >= 800) return FONTE.x;
  if (n >= 700) return FONTE.b;
  if (n >= 600) return FONTE.s;
  if (n >= 500) return FONTE.m;
  return FONTE.r;
}

let carregando: Promise<void> | null = null;
export function carregarFontes(): Promise<void> {
  if (!carregando) {
    carregando = Font.loadAsync({
      [FONTE.r]: require('../assets/fonts/Outfit_400Regular.ttf'),
      [FONTE.m]: require('../assets/fonts/Outfit_500Medium.ttf'),
      [FONTE.s]: require('../assets/fonts/Outfit_600SemiBold.ttf'),
      [FONTE.b]: require('../assets/fonts/Outfit_700Bold.ttf'),
      [FONTE.x]: require('../assets/fonts/Outfit_800ExtraBold.ttf'),
    }).catch(() => {});
  }
  return carregando;
}
