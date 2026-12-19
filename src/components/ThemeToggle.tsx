import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Appearance,
  DynamicColorIOS,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type ColorSchemeName,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import Svg, { Circle, Line, Path } from 'react-native-svg';

const THEME_KEY = 'cj_theme_preference';

type ThemePreference = 'light' | 'dark';

function dynamicColor(light: string, dark: string) {
  return Platform.OS === 'ios' ? DynamicColorIOS({ light, dark }) : dark;
}

function SunIcon({ active, verde }: { active: boolean; verde?: boolean }) {
  const color = verde ? (active ? '#123D2D' : 'rgba(255,255,255,0.55)') : active ? dynamicColor('#0b7a56', '#5fd4a4') : dynamicColor('#89867f', '#74716c');
  return (
    <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="3.6" stroke={color} strokeWidth="1.8" />
      <Line x1="12" y1="2.5" x2="12" y2="5.2" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Line x1="12" y1="18.8" x2="12" y2="21.5" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Line x1="2.5" y1="12" x2="5.2" y2="12" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Line x1="18.8" y1="12" x2="21.5" y2="12" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Line x1="5.3" y1="5.3" x2="7.2" y2="7.2" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Line x1="16.8" y1="16.8" x2="18.7" y2="18.7" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Line x1="16.8" y1="7.2" x2="18.7" y2="5.3" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Line x1="5.3" y1="18.7" x2="7.2" y2="16.8" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </Svg>
  );
}

function MoonIcon({ active, verde }: { active: boolean; verde?: boolean }) {
  const color = verde ? (active ? '#123D2D' : 'rgba(255,255,255,0.55)') : active ? dynamicColor('#0b7a56', '#5fd4a4') : dynamicColor('#89867f', '#74716c');
  return (
    <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
      <Path d="M19.6 15.1A8.2 8.2 0 0 1 8.9 4.4 8.2 8.2 0 1 0 19.6 15.1Z" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

// sobreVerde: versão para a faixa verde-floresta do topo (home e jornada).
export default function ThemeToggle({ sobreVerde = false }: { sobreVerde?: boolean } = {}) {
  const [scheme, setScheme] = useState<ColorSchemeName>('dark');
  const thumb = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let active = true;

    SecureStore.getItemAsync(THEME_KEY).then(async (stored) => {
      if (!active) return;
      if (stored === 'light' || stored === 'dark') {
        Appearance.setColorScheme(stored);
        setScheme(stored);
        thumb.setValue(stored === 'dark' ? 1 : 0);
      } else {
        Appearance.setColorScheme('dark');
        setScheme('dark');
        thumb.setValue(1);
        try {
          await SecureStore.setItemAsync(THEME_KEY, 'dark');
        } catch {
          // O tema escuro continua ativo mesmo se a preferência não puder ser persistida.
        }
      }
    }).catch(() => {
      Appearance.setColorScheme('dark');
      thumb.setValue(1);
      if (active) setScheme('dark');
    });

    const subscription = Appearance.addChangeListener(({ colorScheme }) => {
      if (!active) return;
      const next = colorScheme ?? 'dark';
      setScheme(next);
      Animated.spring(thumb, {
        toValue: next === 'dark' ? 1 : 0,
        damping: 20,
        stiffness: 260,
        mass: 0.72,
        useNativeDriver: true,
      }).start();
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, [thumb]);

  const dark = scheme !== 'light';

  async function toggle() {
    const next: ThemePreference = dark ? 'light' : 'dark';
    Animated.spring(thumb, {
      toValue: next === 'dark' ? 1 : 0,
      damping: 20,
      stiffness: 280,
      mass: 0.68,
      useNativeDriver: true,
    }).start();
    Appearance.setColorScheme(next);
    setScheme(next);
    try {
      await SecureStore.setItemAsync(THEME_KEY, next);
    } catch {
      // A troca visual continua funcionando mesmo se a preferência não puder ser persistida.
    }
  }

  const translateX = thumb.interpolate({ inputRange: [0, 1], outputRange: [0, 27] });
  const sunSpin = thumb.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-120deg'] });
  const sunScale = thumb.interpolate({ inputRange: [0, 1], outputRange: [1, 0.78] });
  const moonSpin = thumb.interpolate({ inputRange: [0, 1], outputRange: ['40deg', '0deg'] });
  const moonScale = thumb.interpolate({ inputRange: [0, 1], outputRange: [0.78, 1] });

  // No Android as cores do app são sempre as do modo escuro (themeColor não muda em tempo real lá).
  // Esconder a chave evita um botão que não faz nada.
  if (Platform.OS === 'android') return null;

  return (
    <Pressable
      onPress={toggle}
      style={({ pressed }) => [styles.root, sobreVerde && styles.rootVerde, pressed && styles.pressed]}
      accessibilityRole="switch"
      accessibilityState={{ checked: dark }}
      accessibilityLabel={dark ? 'Ativar modo claro' : 'Ativar modo escuro'}
    >
      <Animated.View style={[styles.thumb, sobreVerde && styles.thumbVerde, { transform: [{ translateX }] }]} />
      <Animated.View style={[styles.side, { transform: [{ rotate: sunSpin }, { scale: sunScale }] }]}><SunIcon active={!dark} verde={sobreVerde} /></Animated.View>
      <Animated.View style={[styles.side, { transform: [{ rotate: moonSpin }, { scale: moonScale }] }]}><MoonIcon active={dark} verde={sobreVerde} /></Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    width: 62,
    height: 32,
    padding: 3,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: dynamicColor('#e6ebe7', '#1f2a25'),
    overflow: 'hidden',
  },
  thumb: {
    position: 'absolute',
    left: 3,
    top: 3,
    width: 29,
    height: 26,
    borderRadius: 13,
    backgroundColor: dynamicColor('#ffffff', '#33453c'),
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  side: {
    width: 28,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  pressed: {
    opacity: 0.78,
  },
  rootVerde: { backgroundColor: 'rgba(255,255,255,0.12)' },
  thumbVerde: { backgroundColor: '#8BDD86' },
});
