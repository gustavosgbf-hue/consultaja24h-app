import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, useColorScheme, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

type Blob = { cor: string; opacidade: number; tamanho: number; x: number; y: number; dx: number; dy: number; duracao: number };

const CLARO: Blob[] = [
  { cor: '#2fbf86', opacidade: .30, tamanho: 1.15, x: -.35, y: -.18, dx: .22, dy: .10, duracao: 14000 },
  { cor: '#8fe3c0', opacidade: .40, tamanho: 1.0, x: .45, y: .05, dx: -.20, dy: .14, duracao: 17000 },
  { cor: '#7fc4e8', opacidade: .20, tamanho: .95, x: -.10, y: .55, dx: .18, dy: -.12, duracao: 19000 },
];

const ESCURO: Blob[] = [
  { cor: '#12a875', opacidade: .30, tamanho: 1.15, x: -.35, y: -.18, dx: .22, dy: .10, duracao: 14000 },
  { cor: '#0b7a56', opacidade: .38, tamanho: 1.0, x: .45, y: .05, dx: -.20, dy: .14, duracao: 17000 },
  { cor: '#1d6a8a', opacidade: .22, tamanho: .95, x: -.10, y: .55, dx: .18, dy: -.12, duracao: 19000 },
];

function Mancha({ blob, largura, altura, id }: { blob: Blob; largura: number; altura: number; id: string }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.loop(Animated.sequence([
      Animated.timing(t, { toValue: 1, duration: blob.duracao, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(t, { toValue: 0, duration: blob.duracao, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    anim.start();
    return () => anim.stop();
  }, [blob.duracao, t]);

  const d = largura * blob.tamanho;
  const translateX = t.interpolate({ inputRange: [0, 1], outputRange: [0, blob.dx * largura] });
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [0, blob.dy * altura] });
  const scale = t.interpolate({ inputRange: [0, .5, 1], outputRange: [1, 1.08, .96] });

  return (
    <Animated.View
      style={{ position: 'absolute', left: blob.x * largura, top: blob.y * altura, width: d, height: d, transform: [{ translateX }, { translateY }, { scale }] }}
    >
      <Svg width={d} height={d}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={blob.cor} stopOpacity={blob.opacidade} />
            <Stop offset=".55" stopColor={blob.cor} stopOpacity={blob.opacidade * .45} />
            <Stop offset="1" stopColor={blob.cor} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={d / 2} cy={d / 2} r={d / 2} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

// Manchas desfocadas que se movem devagar atrás da tela de entrada. Só JS e SVG, entra por OTA.
export default function AuroraBackground() {
  const esquema = useColorScheme();
  const { width, height } = useWindowDimensions();
  const blobs = esquema === 'light' ? CLARO : ESCURO;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      {blobs.map((b, i) => <Mancha key={`${esquema}-${i}`} id={`aurora-${esquema}-${i}`} blob={b} largura={width} altura={height} />)}
    </View>
  );
}
