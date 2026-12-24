import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Dimensions, Easing, PanResponder, StyleSheet, View } from 'react-native';

/**
 * Entrada de tela: telas "empurradas" (renovação, documento, chat antigo) entram deslizando da direita;
 * trocas de aba e voltar para o início fazem um fade curto. Opcionalmente, deslizar da borda esquerda volta.
 */
export default function Transicao({ chave, tipo, onDeslizarVoltar, children }: {
  chave: string;
  tipo: 'empurrar' | 'fade';
  onDeslizarVoltar?: () => void;
  children: ReactNode;
}) {
  const largura = Dimensions.get('window').width;
  const entrada = useRef(new Animated.Value(0)).current;
  const arrasto = useRef(new Animated.Value(0)).current;
  const voltarRef = useRef(onDeslizarVoltar);
  voltarRef.current = onDeslizarVoltar;

  useEffect(() => {
    let ativo = true;
    entrada.setValue(0);
    arrasto.setValue(0);
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduzir) => {
      if (!ativo) return;
      if (reduzir) { entrada.setValue(1); return; }
      if (tipo === 'empurrar') Animated.spring(entrada, { toValue: 1, damping: 24, stiffness: 230, mass: 0.85, useNativeDriver: true }).start();
      else Animated.timing(entrada, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    });
    return () => { ativo = false; };
  }, [chave, tipo, entrada, arrasto]);

  // Só a faixa da borda esquerda inicia o gesto, para não brigar com rolagem e carrosséis.
  const gesto = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponderCapture: () => false,
    onMoveShouldSetPanResponderCapture: (e, g) => !!voltarRef.current && g.x0 < 28 && g.dx > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
    onPanResponderMove: (_e, g) => arrasto.setValue(Math.max(0, g.dx)),
    onPanResponderRelease: (_e, g) => {
      if (g.dx > largura * 0.33 || g.vx > 0.6) {
        Animated.timing(arrasto, { toValue: largura, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => voltarRef.current?.());
      } else Animated.spring(arrasto, { toValue: 0, damping: 20, stiffness: 260, useNativeDriver: true }).start();
    },
    onPanResponderTerminate: () => Animated.spring(arrasto, { toValue: 0, damping: 20, stiffness: 260, useNativeDriver: true }).start(),
  }), [arrasto, largura]);

  const deslocamento = tipo === 'empurrar'
    ? Animated.add(entrada.interpolate({ inputRange: [0, 1], outputRange: [largura * 0.28, 0] }), arrasto)
    : arrasto;
  return (
    <Animated.View
      style={[s.tela, { opacity: entrada.interpolate({ inputRange: [0, 1], outputRange: [tipo === 'empurrar' ? 0.4 : 0, 1] }), transform: [{ translateX: deslocamento }] }]}
      {...(onDeslizarVoltar ? gesto.panHandlers : {})}
    >
      {children}
      {onDeslizarVoltar ? <View pointerEvents="none" style={s.borda} /> : null}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1 },
  borda: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 28 },
});
