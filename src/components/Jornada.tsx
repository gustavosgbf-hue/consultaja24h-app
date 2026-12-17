// Peças visuais da jornada da consulta, com a identidade da home:
// faixa verde-floresta em cima, folha clara que sobe sobre ela, um único
// botão principal por tela e a mesma contagem de passos do início ao fim.
import type { ReactNode } from 'react';
import {
  ActivityIndicator, DynamicColorIOS, Platform, Pressable, SafeAreaView, StatusBar, StyleSheet, Text, TextInput,
  type TextInputProps, View,
} from 'react-native';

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

export const PASSOS = ['Seus dados', 'Pagamento', 'Triagem'] as const;

// Faixa verde com voltar, progresso e título. `passo` começa em 1.
export function CabecalhoJornada({ passo, titulo, sub, onVoltar }: {
  passo?: number;
  titulo: string;
  sub?: string;
  onVoltar?: () => void;
}) {
  return (
    <View style={j.head}>
      <StatusBar barStyle="light-content" />
      <View style={j.over} pointerEvents="none" />
      <View style={j.topo}>
        {onVoltar ? (
          <Pressable onPress={onVoltar} hitSlop={10} style={j.voltar} accessibilityRole="button" accessibilityLabel="Voltar">
            <Text style={j.voltarSeta}>‹</Text>
          </Pressable>
        ) : <View style={{ width: 36 }} />}
        <Text style={j.marca}>Consulta<Text style={{ color: COR.folha }}>Já</Text><Text style={j.marca24}>24h</Text></Text>
        <View style={{ width: 36 }} />
      </View>
      {passo ? (
        <View style={j.progresso} accessibilityLabel={`Passo ${passo} de ${PASSOS.length}, ${PASSOS[passo - 1]}`}>
          <View style={j.barras}>
            {PASSOS.map((p, i) => <View key={p} style={[j.barra, i < passo && j.barraOn]} />)}
          </View>
          <Text style={j.passoTexto}>Passo {passo} de {PASSOS.length} · {PASSOS[passo - 1]}</Text>
        </View>
      ) : null}
      <Text style={j.titulo}>{titulo}</Text>
      {sub ? <Text style={j.sub}>{sub}</Text> : null}
    </View>
  );
}

// Tela inteira: cabeçalho + folha clara rolável.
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

export function Campo({ rotulo, dica, erro, ...props }: TextInputProps & { rotulo: string; dica?: string; erro?: string }) {
  return (
    <View style={j.campoBox}>
      <Text style={j.rotulo}>{rotulo}</Text>
      <TextInput placeholderTextColor="#a3aca7" {...props} style={[j.input, erro ? j.inputErro : null, props.style]} />
      {erro ? <Text style={j.erro}>{erro}</Text> : dica ? <Text style={j.dica}>{dica}</Text> : null}
    </View>
  );
}

export function Segmento<T extends string>({ opcoes, valor, onMudar }: {
  opcoes: { valor: T; rotulo: string }[];
  valor: T;
  onMudar: (v: T) => void;
}) {
  return (
    <View style={j.segmento} accessibilityRole="radiogroup">
      {opcoes.map((op) => (
        <Pressable key={op.valor} onPress={() => onMudar(op.valor)} style={[j.segItem, valor === op.valor && j.segOn]} accessibilityRole="radio" accessibilityState={{ selected: valor === op.valor }}>
          <Text style={[j.segText, valor === op.valor && j.segTextOn]}>{op.rotulo}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function BotaoPrincipal({ texto, onPress, carregando, desativado }: { texto: string; onPress: () => void; carregando?: boolean; desativado?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={carregando || desativado}
      accessibilityRole="button"
      style={({ pressed }) => [j.btn, (pressed || carregando) && { opacity: 0.82 }, desativado && { opacity: 0.45 }]}
    >
      {carregando ? <ActivityIndicator color="#fff" /> : <Text style={j.btnText}>{texto}</Text>}
    </Pressable>
  );
}

export function LinkSecundario({ texto, onPress }: { texto: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} style={j.link} accessibilityRole="button">
      <Text style={j.linkText}>{texto}</Text>
    </Pressable>
  );
}

// Identificação institucional exigida em publicidade e cobrança médica.
export function RodapeInstitucional() {
  return (
    <View style={j.inst}>
      <Text style={j.instText}>JG Fonseca Serviços Médicos LTDA</Text>
      <Text style={j.instText}>CNPJ 55.789.896/0001-21 · São Luís, MA</Text>
      <Text style={j.instText}>Responsável técnico: Dr. Gustavo Fonseca, CRM-MA 14325</Text>
    </View>
  );
}

export const j = StyleSheet.create({
  root: { flex: 1, backgroundColor: COR.papel },
  band: { position: 'absolute', top: 0, left: 0, right: 0, height: 160, backgroundColor: COR.floresta },
  over: { position: 'absolute', left: 0, right: 0, top: -800, height: 800, backgroundColor: COR.floresta },
  head: { backgroundColor: COR.floresta, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 38 },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  voltar: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.10)', alignItems: 'center', justifyContent: 'center' },
  voltarSeta: { color: '#fff', fontSize: 26, lineHeight: 28, marginTop: -2, fontWeight: '400' },
  marca: { color: '#fff', fontSize: 17, fontWeight: '800', letterSpacing: -0.5 },
  marca24: { color: COR.nevoa, fontSize: 11.5, fontWeight: '600' },
  progresso: { marginTop: 18 },
  barras: { flexDirection: 'row', gap: 6 },
  barra: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.16)' },
  barraOn: { backgroundColor: COR.folha },
  passoTexto: { color: COR.nevoa, fontSize: 12.5, fontWeight: '600', marginTop: 8 },
  titulo: { color: '#fff', fontSize: 26, fontWeight: '800', letterSpacing: -0.7, marginTop: 14 },
  sub: { color: COR.nevoa, fontSize: 14.5, lineHeight: 20, marginTop: 6 },
  folha: { flex: 1, backgroundColor: COR.papel, borderTopLeftRadius: 26, borderTopRightRadius: 26, marginTop: -22 },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(128,140,134,0.35)', marginTop: 10, marginBottom: 4 },
  pad: { paddingHorizontal: 22, paddingTop: 14, paddingBottom: 40 },
  campoBox: { marginTop: 14 },
  rotulo: { color: COR.tinta, fontSize: 13.5, fontWeight: '700', marginBottom: 6 },
  input: { height: 52, borderRadius: 14, paddingHorizontal: 15, fontSize: 16, color: COR.tinta, backgroundColor: COR.campo, borderWidth: 1, borderColor: COR.linha },
  inputErro: { borderColor: '#c4473a' },
  dica: { color: COR.apagado, fontSize: 12.5, lineHeight: 17, marginTop: 6 },
  erro: { color: '#c4473a', fontSize: 12.5, marginTop: 6, fontWeight: '600' },
  secao: { color: COR.tinta, fontSize: 16, fontWeight: '800', letterSpacing: -0.3, marginTop: 26 },
  segmento: { flexDirection: 'row', backgroundColor: themeColor('#e4e9e4', '#0f1513'), borderRadius: 14, padding: 4, borderWidth: StyleSheet.hairlineWidth, borderColor: COR.linha },
  segItem: { flex: 1, height: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: themeColor('#ffffff', '#24362d'), shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  segText: { color: COR.apagado, fontSize: 14.5, fontWeight: '600' },
  segTextOn: { color: COR.tinta },
  btn: { height: 54, borderRadius: 16, backgroundColor: COR.floresta, alignItems: 'center', justifyContent: 'center', marginTop: 24 },
  btnText: { color: '#fff', fontSize: 16.5, fontWeight: '700' },
  link: { alignSelf: 'center', paddingVertical: 14 },
  linkText: { color: COR.destaque, fontSize: 14.5, fontWeight: '600' },
  nota: { color: COR.apagado, fontSize: 12.5, lineHeight: 18, textAlign: 'center', marginTop: 10 },
  cartao: { backgroundColor: COR.campo, borderRadius: 18, padding: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: COR.linha },
  inst: { marginTop: 26, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COR.linha, gap: 3 },
  instText: { color: COR.apagado, fontSize: 11.5, lineHeight: 16, textAlign: 'center' },
});
