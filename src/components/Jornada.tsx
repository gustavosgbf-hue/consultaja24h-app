// Peças visuais da jornada da consulta, com a identidade da home:
// faixa verde-floresta em cima, folha clara que sobe sobre ela, um único
// botão principal por tela, pouco texto e resposta visual a cada toque.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator, Animated, DynamicColorIOS, Easing, Platform, Pressable, SafeAreaView, StatusBar, StyleSheet, Text,
  TextInput, type TextInputProps, View,
} from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import ThemeToggle from './ThemeToggle';
import { FONTE, fw } from '../theme/fontes';

export function themeColor(light: string, dark: string) {
  return Platform.OS === 'ios' ? DynamicColorIOS({ light, dark }) : dark;
}

export const COR = {
  // Identidade da landing: verde quase preto, CTA verde-claro com texto escuro.
  noite: '#08130F',
  cta: '#116848',
  ctaTexto: '#FFFFFF',
  floresta: '#14402F',
  musgo: '#1C5240',
  folha: '#8BDD86',
  nevoa: '#9FC7B1',
  papel: themeColor('#F3F5F1', '#0c1110'),
  tinta: themeColor('#10231B', '#ffffff'),
  apagado: themeColor('#5E6B65', '#94a39c'),
  campo: themeColor('#ffffff', '#151c19'),
  linha: 'rgba(128,140,134,0.32)',
  destaque: themeColor('#116848', '#9AD88C'),
  suave: themeColor('#e6f4e3', '#132a21'),
};

// Fundo da landing: gradiente verde quase preto.
export function FundoMarca() {
  return (
    <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100" pointerEvents="none">
      <Defs>
        <LinearGradient id="cjFundo" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#07110D" />
          <Stop offset="0.55" stopColor="#0E241B" />
          <Stop offset="1" stopColor="#1A3B2D" />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100" height="100" fill="url(#cjFundo)" />
    </Svg>
  );
}

// ── Logo: a da landing (Outfit, "Já" verde, "24h" pequeno e apagado) ──
export function Logo({ tamanho = 20 }: { tamanho?: number }) {
  return (
    <Text accessibilityRole="header" accessibilityLabel="ConsultaJá24h" style={{ color: '#ffffff', fontSize: tamanho, fontFamily: fw('800'), letterSpacing: -0.035 * tamanho }}>
      Consulta<Text style={{ color: '#9AD88C' }}>Já</Text>
      <Text style={{ color: 'rgba(255,255,255,0.48)', fontSize: tamanho * 0.7, fontFamily: fw('700'), letterSpacing: -0.02 * tamanho }}>24h</Text>
    </Text>
  );
}

export const PASSOS = ['Seus dados', 'Pagamento', 'Triagem'] as const;

// Bolhas translúcidas em movimento lento: brilho de vidro líquido sem dependência nativa.
function BolhasLiquidGlass() {
  const a = useRef(new Animated.Value(0)).current;
  const b = useRef(new Animated.Value(0)).current;
  const c = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = (v: Animated.Value, duration: number, delay: number) => {
      const animation = Animated.loop(Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, { toValue: 1, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]));
      animation.start();
      return animation;
    };
    const one = loop(a, 5200, 0), two = loop(b, 6800, 450), three = loop(c, 6100, 900);
    return () => { one.stop(); two.stop(); three.stop(); };
  }, [a,b,c]);
  const bubble = (v: Animated.Value, size: number, left: number | `${number}%`, top: number, opacity: number) => (
    <Animated.View pointerEvents="none" style={{ position:'absolute', left, top, width:size, height:size, borderRadius:size/2,
      borderWidth:1, borderColor:`rgba(218,255,231,${opacity})`, backgroundColor:`rgba(180,244,207,${opacity * .12})`,
      opacity:v.interpolate({inputRange:[0,1],outputRange:[.55,1]}),
      transform:[{translateY:v.interpolate({inputRange:[0,1],outputRange:[8,-13]})},{translateX:v.interpolate({inputRange:[0,1],outputRange:[-5,8]})},{scale:v.interpolate({inputRange:[0,1],outputRange:[.94,1.08]})}],
    }} />
  );
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    {bubble(a,74, '70%', 14, .26)}
    {bubble(b,38, '84%', 86, .32)}
    {bubble(c,22, '60%', 112, .22)}
  </View>;
}

// Faixa verde com voltar, logo, tema, progresso animado e título.
export function CabecalhoJornada({ passo, passos = PASSOS, titulo, sub, onVoltar }: {
  passo?: number;
  passos?: readonly string[];
  titulo: string;
  sub?: string;
  onVoltar?: () => void;
}) {
  const enche = useRef(new Animated.Value(0)).current;
  const entra = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(enche, { toValue: 1, duration: 520, delay: 120, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
      Animated.timing(entra, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [enche, entra]);
  const largura = enche.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  return (
    <View style={j.head}>
      <StatusBar barStyle="light-content" />
      <View style={j.over} pointerEvents="none" />
      <FundoMarca />
      <BolhasLiquidGlass />
      <View style={j.topo}>
        {onVoltar ? (
          <Pressable onPress={onVoltar} hitSlop={10} style={({ pressed }) => [j.voltar, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel="Voltar">
            <Text style={j.voltarSeta}>‹</Text>
          </Pressable>
        ) : <View style={{ width: 36 }} />}
        <Logo tamanho={18} />
        <ThemeToggle sobreVerde />
      </View>
      {passo ? (
        <View style={j.progresso} accessibilityLabel={`Passo ${passo} de ${passos.length}, ${passos[passo - 1]}`}>
          {passos.map((p, i) => (
            <View key={p} style={j.barra}>
              {i < passo - 1 ? <View style={j.barraCheia} /> : null}
              {i === passo - 1 ? <Animated.View style={[j.barraCheia, { width: largura }]} /> : null}
            </View>
          ))}
        </View>
      ) : null}
      <Animated.View style={{ opacity: entra, transform: [{ translateY: entra.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
        <Text style={j.titulo}>{titulo}</Text>
        {sub ? <Text style={j.sub}>{sub}</Text> : null}
      </Animated.View>
    </View>
  );
}

// Tela inteira: cabeçalho + folha clara.
export function TelaJornada({ cabecalho, children, rodape }: { cabecalho: ReactNode; children: ReactNode; rodape?: ReactNode }) {
  return (
    <View style={j.root}>
      <View style={j.band} pointerEvents="none" />
      <SafeAreaView style={{ flex: 1 }}>
        {cabecalho}
        <View style={j.folha}>
          <View style={j.handle} />
          {children}
        </View>
        {rodape}
      </SafeAreaView>
    </View>
  );
}

// Campo com rótulo; a borda acende ao focar e o erro aparece no próprio campo.
export function Campo({ rotulo, dica, erro, ...props }: TextInputProps & { rotulo: string; dica?: string; erro?: string }) {
  const [foco, setFoco] = useState(false);
  return (
    <View style={j.campoBox}>
      <Text style={[j.rotulo, foco && { color: COR.destaque }]}>{rotulo}</Text>
      <TextInput
        placeholderTextColor="#a3aca7"
        {...props}
        onFocus={(e) => { setFoco(true); props.onFocus?.(e); }}
        onBlur={(e) => { setFoco(false); props.onBlur?.(e); }}
        style={[j.input, foco && j.inputFoco, erro ? j.inputErro : null, props.style]}
      />
      {erro ? <Text style={j.erro}>{erro}</Text> : dica ? <Text style={j.dica}>{dica}</Text> : null}
    </View>
  );
}

// Seleção com indicador que desliza até a opção tocada.
export function Segmento<T extends string>({ opcoes, valor, onMudar }: {
  opcoes: { valor: T; rotulo: string }[];
  valor: T;
  onMudar: (v: T) => void;
}) {
  const [largura, setLargura] = useState(0);
  const idx = Math.max(0, opcoes.findIndex((o) => o.valor === valor));
  const x = useRef(new Animated.Value(idx)).current;
  useEffect(() => {
    Animated.spring(x, { toValue: idx, damping: 18, stiffness: 240, mass: 0.7, useNativeDriver: true }).start();
  }, [idx, x]);
  const w = largura ? (largura - 8) / opcoes.length : 0;
  return (
    <View style={j.segmento} accessibilityRole="radiogroup" onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      {w ? <Animated.View style={[j.segIndicador, { width: w, transform: [{ translateX: Animated.multiply(x, w) }] }]} /> : null}
      {opcoes.map((op) => (
        <Pressable key={op.valor} onPress={() => onMudar(op.valor)} style={j.segItem} accessibilityRole="radio" accessibilityState={{ selected: valor === op.valor }}>
          <Text style={[j.segText, valor === op.valor && j.segTextOn]}>{op.rotulo}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// Botão principal: afunda levemente ao toque.
export function BotaoPrincipal({ texto, onPress, carregando, desativado, cor, seta }: { texto: string; onPress: () => void; carregando?: boolean; desativado?: boolean; cor?: string; seta?: boolean }) {
  const escala = useRef(new Animated.Value(1)).current;
  const mola = (v: number) => Animated.spring(escala, { toValue: v, damping: 14, stiffness: 320, mass: 0.6, useNativeDriver: true }).start();
  return (
    <Animated.View style={{ transform: [{ scale: escala }] }}>
      <Pressable
        onPress={onPress}
        onPressIn={() => mola(0.97)}
        onPressOut={() => mola(1)}
        disabled={carregando || desativado}
        accessibilityRole="button"
        style={[j.btn, cor ? { backgroundColor: cor } : null, desativado && { opacity: 0.45 }]}
      >
        {carregando ? <ActivityIndicator color={COR.ctaTexto} /> : <Text style={[j.btnText, cor && cor !== COR.cta ? { color: '#0E2119' } : null]}>{texto}{seta ? '  →' : ''}</Text>}
      </Pressable>
    </Animated.View>
  );
}

export function LinkSecundario({ texto, onPress }: { texto: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} style={({ pressed }) => [j.link, pressed && { opacity: 0.6 }]} accessibilityRole="button">
      <Text style={j.linkText}>{texto}</Text>
    </Pressable>
  );
}

// Ponto vivo que pulsa: algo está acontecendo agora.
export function Pulso({ cor = '#2E8A5E', tamanho = 10 }: { cor?: string; tamanho?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View style={{ width: tamanho * 2.4, height: tamanho * 2.4, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ position: 'absolute', width: tamanho * 2.4, height: tamanho * 2.4, borderRadius: tamanho * 1.2, backgroundColor: cor, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }} />
      <View style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2, backgroundColor: cor }} />
    </View>
  );
}

// Respostas rápidas: um toque no lugar de digitar.
export function Chips({ opcoes, onEscolher, desativado }: { opcoes: string[]; onEscolher: (t: string) => void; desativado?: boolean }) {
  return (
    <View style={j.chips}>
      {opcoes.map((o) => (
        <Pressable key={o} disabled={desativado} onPress={() => onEscolher(o)} style={({ pressed }) => [j.chip, pressed && j.chipOn]} accessibilityRole="button">
          <Text style={j.chipText}>{o}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// Cartões claros sobre o fundo escuro, como os da landing (CRM ativo, Sem agendar...).
const ICONES = {
  escudo: 'M12 3l7 3v5c0 4.5-3 8.3-7 9.5C8 19.3 5 15.5 5 11V6l7-3z M9 12l2 2 4-4',
  relogio: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5l3 2',
  doc: 'M7 3h7l4 4v14H7z M14 3v4h4 M10 12h6 M10 16h6',
};
export function CartaoSelo({ icone, titulo }: { icone: keyof typeof ICONES; titulo: string }) {
  return (
    <View style={j.selo}>
      <View style={j.seloIcone}>
        <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
          <Path d={ICONES[icone]} stroke="#19845f" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </View>
      <Text style={j.seloTexto} numberOfLines={1}>{titulo}</Text>
    </View>
  );
}

// Identificação institucional exigida em publicidade e cobrança médica.
export function RodapeInstitucional() {
  return (
    <View style={j.inst}>
      <Text style={j.instText}>JG Fonseca Serviços Médicos LTDA · CNPJ 55.789.896/0001-21</Text>
      <Text style={j.instText}>Resp. técnico: Dr. Gustavo Fonseca, CRM-MA 14325</Text>
    </View>
  );
}

export const j = StyleSheet.create({
  root: { flex: 1, backgroundColor: COR.papel },
  band: { position: 'absolute', top: 0, left: 0, right: 0, height: 160, backgroundColor: COR.noite },
  over: { position: 'absolute', left: 0, right: 0, top: -800, height: 800, backgroundColor: COR.noite },
  head: { backgroundColor: COR.noite, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 36, overflow: 'visible' },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  voltar: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.10)', alignItems: 'center', justifyContent: 'center' },
  voltarSeta: { color: '#fff', fontSize: 26, lineHeight: 28, marginTop: -2, fontFamily: fw('400') },
  progresso: { flexDirection: 'row', gap: 6, marginTop: 18 },
  barra: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.16)', overflow: 'hidden' },
  barraCheia: { position: 'absolute', left: 0, top: 0, bottom: 0, width: '100%', borderRadius: 2, backgroundColor: '#9AD88C' },
  titulo: { color: '#F8FBF9', fontSize: 30, fontFamily: fw('800'), letterSpacing: -1.4, lineHeight: 32, marginTop: 16 },
  sub: { fontFamily: FONTE.r, color: 'rgba(244,249,246,0.72)', fontSize: 15, lineHeight: 21, marginTop: 6 },
  folha: { flex: 1, backgroundColor: COR.papel, borderTopLeftRadius: 26, borderTopRightRadius: 26, marginTop: -22 },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(128,140,134,0.35)', marginTop: 10, marginBottom: 4 },
  pad: { paddingHorizontal: 22, paddingTop: 14, paddingBottom: 40 },
  campoBox: { marginTop: 14 },
  rotulo: { color: COR.tinta, fontSize: 13.5, fontFamily: fw('700'), marginBottom: 6 },
  input: { fontFamily: FONTE.r, height: 52, borderRadius: 14, paddingHorizontal: 15, fontSize: 16, color: COR.tinta, backgroundColor: COR.campo, borderWidth: 1.5, borderColor: COR.linha },
  inputFoco: { borderColor: themeColor('#19845f', '#9AD88C') },
  inputErro: { borderColor: '#c4473a' },
  dica: { fontFamily: FONTE.r, color: COR.apagado, fontSize: 12.5, lineHeight: 17, marginTop: 6 },
  erro: { color: '#c4473a', fontSize: 12.5, marginTop: 6, fontFamily: fw('600') },
  secao: { color: COR.tinta, fontSize: 16, fontFamily: fw('800'), letterSpacing: -0.3, marginTop: 26 },
  segmento: { flexDirection: 'row', backgroundColor: themeColor('#e4e9e4', '#0f1513'), borderRadius: 14, padding: 4, borderWidth: StyleSheet.hairlineWidth, borderColor: COR.linha },
  segIndicador: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: 11, backgroundColor: themeColor('#ffffff', '#24362d'), shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 5, shadowOffset: { width: 0, height: 1 } },
  segItem: { flex: 1, height: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  segText: { color: COR.apagado, fontSize: 14.5, fontFamily: fw('600') },
  segTextOn: { color: COR.tinta, fontFamily: fw('700') },
  btn: { height: 56, borderRadius: 16, backgroundColor: COR.cta, alignItems: 'center', justifyContent: 'center', marginTop: 24, shadowColor: '#0b3d2a', shadowOpacity: 0.22, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } },
  btnText: { color: COR.ctaTexto, fontSize: 16.5, fontFamily: fw('800'), letterSpacing: -0.2 },
  link: { alignSelf: 'center', paddingVertical: 14 },
  linkText: { color: COR.destaque, fontSize: 14.5, fontFamily: fw('600') },
  nota: { fontFamily: FONTE.r, color: COR.apagado, fontSize: 12.5, lineHeight: 18, textAlign: 'center', marginTop: 10 },
  cartao: { backgroundColor: COR.campo, borderRadius: 18, padding: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: COR.linha },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },
  chip: { paddingHorizontal: 15, paddingVertical: 10, borderRadius: 99, borderWidth: 1.5, borderColor: themeColor('#19845f', '#9AD88C'), backgroundColor: COR.campo },
  chipOn: { backgroundColor: COR.suave },
  chipText: { color: COR.destaque, fontSize: 14.5, fontFamily: fw('700') },
  selo: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#EEF2EC', borderRadius: 12, paddingVertical: 7, paddingLeft: 6, paddingRight: 9, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 6 } },
  seloIcone: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#DDEBE2', alignItems: 'center', justifyContent: 'center' },
  seloTexto: { color: '#15211d', fontSize: 12, fontFamily: fw('700'), letterSpacing: -0.2 },
  inst: { marginTop: 26, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COR.linha, gap: 2 },
  instText: { fontFamily: FONTE.r, color: COR.apagado, fontSize: 11, lineHeight: 15, textAlign: 'center', opacity: 0.85 },
});
