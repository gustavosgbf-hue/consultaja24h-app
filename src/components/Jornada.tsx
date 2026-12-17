// Peças visuais da jornada da consulta, com a identidade da home:
// faixa verde-floresta em cima, folha clara que sobe sobre ela, um único
// botão principal por tela, pouco texto e resposta visual a cada toque.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator, Animated, DynamicColorIOS, Easing, Platform, Pressable, SafeAreaView, StatusBar, StyleSheet, Text,
  TextInput, type TextInputProps, View,
} from 'react-native';
import * as Font from 'expo-font';
import ThemeToggle from './ThemeToggle';

export function themeColor(light: string, dark: string) {
  return Platform.OS === 'ios' ? DynamicColorIOS({ light, dark }) : dark;
}

export const COR = {
  floresta: '#123D2D',
  musgo: '#1C5240',
  folha: '#8BDD86',
  nevoa: '#9FC7B1',
  papel: themeColor('#F3F5F1', '#0c1110'),
  tinta: themeColor('#10231B', '#ffffff'),
  apagado: themeColor('#5E6B65', '#94a39c'),
  campo: themeColor('#ffffff', '#151c19'),
  linha: 'rgba(128,140,134,0.32)',
  destaque: themeColor('#123D2D', '#8BDD86'),
  suave: themeColor('#e6f4e3', '#132a21'),
};

// ── Logo: a mesma do site (Playfair Display itálico, "Já" verde, "24h" Outfit) ──
let fontesProntas = false;
const fontes = Font.loadAsync({
  'PlayfairDisplay-BoldItalic': require('../assets/fonts/PlayfairDisplay_700Bold_Italic.ttf'),
  'Outfit-Medium': require('../assets/fonts/Outfit_500Medium.ttf'),
}).then(() => { fontesProntas = true; }).catch(() => {});

export function Logo({ tamanho = 20 }: { tamanho?: number }) {
  const [pronta, setPronta] = useState(fontesProntas);
  useEffect(() => { if (!pronta) void fontes.then(() => setPronta(fontesProntas)); }, [pronta]);
  const serif = pronta
    ? { fontFamily: 'PlayfairDisplay-BoldItalic' }
    : { fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif', fontStyle: 'italic' as const, fontWeight: '700' as const };
  return (
    <Text accessibilityRole="header" accessibilityLabel="ConsultaJá24h" style={[{ fontSize: tamanho, color: '#F2EEE4', letterSpacing: -0.3 }, serif]}>
      Consulta<Text style={{ color: COR.folha }}>Já</Text>
      <Text style={[{ fontSize: tamanho * 0.6, color: 'rgba(255,255,255,0.45)', fontStyle: 'normal' }, pronta ? { fontFamily: 'Outfit-Medium' } : { fontWeight: '500' }]}> 24h</Text>
    </Text>
  );
}

export const PASSOS = ['Seus dados', 'Pagamento', 'Triagem'] as const;

// Faixa verde com voltar, logo, tema, progresso animado e título.
export function CabecalhoJornada({ passo, titulo, sub, onVoltar }: {
  passo?: number;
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
        <View style={j.progresso} accessibilityLabel={`Passo ${passo} de ${PASSOS.length}, ${PASSOS[passo - 1]}`}>
          {PASSOS.map((p, i) => (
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
export function BotaoPrincipal({ texto, onPress, carregando, desativado, cor }: { texto: string; onPress: () => void; carregando?: boolean; desativado?: boolean; cor?: string }) {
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
        {carregando ? <ActivityIndicator color="#fff" /> : <Text style={[j.btnText, cor === COR.folha && { color: COR.floresta }]}>{texto}</Text>}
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
  band: { position: 'absolute', top: 0, left: 0, right: 0, height: 160, backgroundColor: COR.floresta },
  over: { position: 'absolute', left: 0, right: 0, top: -800, height: 800, backgroundColor: COR.floresta },
  head: { backgroundColor: COR.floresta, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 36 },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  voltar: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.10)', alignItems: 'center', justifyContent: 'center' },
  voltarSeta: { color: '#fff', fontSize: 26, lineHeight: 28, marginTop: -2, fontWeight: '400' },
  progresso: { flexDirection: 'row', gap: 6, marginTop: 18 },
  barra: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.16)', overflow: 'hidden' },
  barraCheia: { position: 'absolute', left: 0, top: 0, bottom: 0, width: '100%', borderRadius: 2, backgroundColor: COR.folha },
  titulo: { color: '#fff', fontSize: 27, fontWeight: '800', letterSpacing: -0.8, marginTop: 16 },
  sub: { color: COR.nevoa, fontSize: 14.5, lineHeight: 20, marginTop: 4 },
  folha: { flex: 1, backgroundColor: COR.papel, borderTopLeftRadius: 26, borderTopRightRadius: 26, marginTop: -22 },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(128,140,134,0.35)', marginTop: 10, marginBottom: 4 },
  pad: { paddingHorizontal: 22, paddingTop: 14, paddingBottom: 40 },
  campoBox: { marginTop: 14 },
  rotulo: { color: COR.tinta, fontSize: 13.5, fontWeight: '700', marginBottom: 6 },
  input: { height: 52, borderRadius: 14, paddingHorizontal: 15, fontSize: 16, color: COR.tinta, backgroundColor: COR.campo, borderWidth: 1.5, borderColor: COR.linha },
  inputFoco: { borderColor: themeColor('#2E8A5E', '#8BDD86') },
  inputErro: { borderColor: '#c4473a' },
  dica: { color: COR.apagado, fontSize: 12.5, lineHeight: 17, marginTop: 6 },
  erro: { color: '#c4473a', fontSize: 12.5, marginTop: 6, fontWeight: '600' },
  secao: { color: COR.tinta, fontSize: 16, fontWeight: '800', letterSpacing: -0.3, marginTop: 26 },
  segmento: { flexDirection: 'row', backgroundColor: themeColor('#e4e9e4', '#0f1513'), borderRadius: 14, padding: 4, borderWidth: StyleSheet.hairlineWidth, borderColor: COR.linha },
  segIndicador: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: 11, backgroundColor: themeColor('#ffffff', '#24362d'), shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 5, shadowOffset: { width: 0, height: 1 } },
  segItem: { flex: 1, height: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  segText: { color: COR.apagado, fontSize: 14.5, fontWeight: '600' },
  segTextOn: { color: COR.tinta, fontWeight: '700' },
  btn: { height: 54, borderRadius: 16, backgroundColor: COR.floresta, alignItems: 'center', justifyContent: 'center', marginTop: 24 },
  btnText: { color: '#fff', fontSize: 16.5, fontWeight: '700' },
  link: { alignSelf: 'center', paddingVertical: 14 },
  linkText: { color: COR.destaque, fontSize: 14.5, fontWeight: '600' },
  nota: { color: COR.apagado, fontSize: 12.5, lineHeight: 18, textAlign: 'center', marginTop: 10 },
  cartao: { backgroundColor: COR.campo, borderRadius: 18, padding: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: COR.linha },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 99, borderWidth: 1.5, borderColor: themeColor('#2E8A5E', '#8BDD86'), backgroundColor: COR.campo },
  chipOn: { backgroundColor: COR.suave },
  chipText: { color: COR.destaque, fontSize: 14.5, fontWeight: '700' },
  inst: { marginTop: 26, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COR.linha, gap: 2 },
  instText: { color: COR.apagado, fontSize: 11, lineHeight: 15, textAlign: 'center', opacity: 0.85 },
});
