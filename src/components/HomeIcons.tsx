import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

type P = { color?: string; size?: number };

export function IconChat({ color = '#ffffff', size = 22 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.4c-.5.4-1.3 0-1.3-.6V16A2.5 2.5 0 0 1 4 13.5v-8Z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
      <Path d="M8.5 9.5h7M8.5 12.5h4.5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

// Realce único e discreto; respeita a preferência de movimento reduzido.
export function IconVideoRealce({color='#116848',size=14}:P){
  const glow=useRef(new Animated.Value(0)).current;
  useEffect(()=>{
    let active=true;
    let animation: Animated.CompositeAnimation | undefined;
    AccessibilityInfo.isReduceMotionEnabled().then(reduzir=>{
      if(!active||reduzir)return;
      animation=Animated.sequence([
        Animated.timing(glow,{toValue:1,duration:420,easing:Easing.out(Easing.quad),useNativeDriver:true}),
        Animated.timing(glow,{toValue:0,duration:620,easing:Easing.inOut(Easing.quad),useNativeDriver:true}),
      ]);
      animation.start();
    }).catch(()=>{});
    return()=>{active=false;animation?.stop();};
  },[glow]);
  return <View style={{width:size+6,height:size+6,alignItems:'center',justifyContent:'center'}}>
    <Animated.View pointerEvents="none" style={{...StyleSheet.absoluteFill,backgroundColor:'#8BDD86',borderRadius:20,opacity:glow.interpolate({inputRange:[0,1],outputRange:[0,.4]}),transform:[{scale:glow.interpolate({inputRange:[0,1],outputRange:[1,1.15]})}]}}/>
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={2.5} y={5.5} width={13} height={13} rx={3} stroke={color} strokeWidth={1.9}/>
      <Path d="m15.5 10 5.5-3.5v11L15.5 14" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round"/>
    </Svg>
  </View>;
}

export function IconReceita({ color = '#12a875', size = 22 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={5} y={3} width={14} height={18} rx={2.5} stroke={color} strokeWidth={1.8} />
      <Path d="M9 8h6M9 11.5h6M9 15h3.5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

export function IconPasta({ color = '#12a875', size = 22 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M3.5 7A2 2 0 0 1 5.5 5h4l2 2.2h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7Z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
    </Svg>
  );
}

export function IconCheck({ color = '#12a875', size = 14 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={2} />
      <Path d="m8 12.3 2.7 2.7L16 9.7" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function IconSeta({ color = '#9a978f', size = 18 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="m9 6 6 6-6 6" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function LogoMarca({ size = 30 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Rect width={32} height={32} rx={9} fill="#12a875" />
      <Path d="M16 9v14M9 16h14" stroke="#ffffff" strokeWidth={3.2} strokeLinecap="round" />
    </Svg>
  );
}

// Brilho suave (degradê radial) para o cartão principal.
export function BrilhoHero() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="hA" cx="88%" cy="0%" r="75%">
            <Stop offset="0" stopColor="#2fd394" stopOpacity={0.55} />
            <Stop offset="1" stopColor="#2fd394" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="hB" cx="0%" cy="100%" r="65%">
            <Stop offset="0" stopColor="#5fb4e6" stopOpacity={0.28} />
            <Stop offset="1" stopColor="#5fb4e6" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#hA)" />
        <Rect width="100%" height="100%" fill="url(#hB)" />
      </Svg>
    </View>
  );
}

export function IconEnviar({ color = '#123D2D', size = 20 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function IconInicio({ color = '#2E8A5E', size = 22, ativo = false }: { color?: string; size?: number; ativo?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M3.5 10.2 12 3.5l8.5 6.7V20a.5.5 0 0 1-.5.5h-5v-6.2h-6v6.2H4a.5.5 0 0 1-.5-.5z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" fill={ativo ? 'rgba(139,221,134,.35)' : 'none'} />
    </Svg>
  );
}

export function IconConta({ color = '#7d8a84', size = 22 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="8" r="4" stroke={color} strokeWidth={1.8} />
      <Path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

// Degradê menta discreto, da esquerda para a direita, para o bloco de renovação.
export function FadeMenta() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="fm" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#8BDD86" stopOpacity={0.32} />
            <Stop offset="1" stopColor="#8BDD86" stopOpacity={0.06} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#fm)" />
      </Svg>
    </View>
  );
}

// Efeito "vidro" desenhado em SVG (não depende de módulo nativo, sai por OTA):
// verde translúcido, reflexo claro no topo, brilho na base e borda clara.
export function VidroPilula({ raio = 22 }: { raio?: number }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="vpBase" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#2f8f66" stopOpacity={0.92} />
            <Stop offset="1" stopColor="#174f3a" stopOpacity={0.94} />
          </LinearGradient>
          <LinearGradient id="vpTopo" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#ffffff" stopOpacity={0.5} />
            <Stop offset="0.48" stopColor="#ffffff" stopOpacity={0.08} />
            <Stop offset="0.5" stopColor="#ffffff" stopOpacity={0} />
          </LinearGradient>
          <RadialGradient id="vpBase2" cx="50%" cy="115%" r="70%">
            <Stop offset="0" stopColor="#8BDD86" stopOpacity={0.55} />
            <Stop offset="1" stopColor="#8BDD86" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" rx={raio} fill="url(#vpBase)" />
        <Rect x="0" y="0" width="100%" height="100%" rx={raio} fill="url(#vpBase2)" />
        <Rect x="1.5" y="1.5" width="97%" height="52%" rx={raio - 2} fill="url(#vpTopo)" />
        <Rect x="0.5" y="0.5" width="99%" height="96%" rx={raio - 0.5} fill="none" stroke="#ffffff" strokeOpacity={0.45} strokeWidth={1} />
      </Svg>
    </View>
  );
}

// Seta que dá um "pulinho" para cima a cada poucos segundos, chamando para a ação.
// Para quando o paciente começa a digitar e respeita "Reduzir movimento".
export function SetaChamativa({ ativa = true, color = '#ffffff', size = 16 }: { ativa?: boolean; color?: string; size?: number }) {
  const y = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!ativa) { y.setValue(0); return; }
    let loop: Animated.CompositeAnimation | null = null;
    let vivo = true;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduzir) => {
      if (!vivo || reduzir) return;
      loop = Animated.loop(Animated.sequence([
        Animated.delay(2600),
        Animated.timing(y, { toValue: -4, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(y, { toValue: 0, duration: 260, easing: Easing.bounce, useNativeDriver: true }),
        Animated.delay(140),
        Animated.timing(y, { toValue: -4, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(y, { toValue: 0, duration: 260, easing: Easing.bounce, useNativeDriver: true }),
      ]));
      loop.start();
    });
    return () => { vivo = false; loop?.stop(); };
  }, [ativa, y]);
  return (
    <Animated.View style={{ transform: [{ translateY: y }] }}>
      <IconEnviar color={color} size={size} />
    </Animated.View>
  );
}
