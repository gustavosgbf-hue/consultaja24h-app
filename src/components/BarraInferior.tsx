import type { ReactElement } from 'react';
import { DynamicColorIOS, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { IconConta, IconInicio, IconPasta } from './HomeIcons';
import { FONTE, fw } from '../theme/fontes';

export type AbaInferior = 'inicio' | 'consultas' | 'documentos' | 'conta';

function themeColor(light: string, dark: string) {
  return Platform.OS === 'ios' ? DynamicColorIOS({ light, dark }) : dark;
}

const ATIVO = '#2E8A5E';
const INATIVO = '#8A958F';

function IconConsultas({ color, size = 22 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-2.5 2 .9-4A7.5 7.5 0 1 1 20 11.5Z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
      <Rect x="8.2" y="10.4" width="1.8" height="1.8" rx=".9" fill={color} />
      <Rect x="11.6" y="10.4" width="1.8" height="1.8" rx=".9" fill={color} />
    </Svg>
  );
}

// Navegação inferior fixa: Início, Consultas, Documentos e Conta.
export default function BarraInferior({ ativa, onSelecionar }: { ativa: AbaInferior; onSelecionar: (aba: AbaInferior) => void }) {
  const itens: { id: AbaInferior; rotulo: string; icone: (cor: string) => ReactElement }[] = [
    { id: 'inicio', rotulo: 'Início', icone: (c) => <IconInicio color={c} ativo={ativa === 'inicio'} /> },
    { id: 'consultas', rotulo: 'Consultas', icone: (c) => <IconConsultas color={c} /> },
    { id: 'documentos', rotulo: 'Documentos', icone: (c) => <IconPasta color={c} size={22} /> },
    { id: 'conta', rotulo: 'Conta', icone: (c) => <IconConta color={c} /> },
  ];
  return (
    <View style={styles.barra} accessibilityRole="tablist">
      {itens.map((item) => {
        const on = item.id === ativa;
        const cor = on ? ATIVO : INATIVO;
        return (
          <Pressable
            key={item.id}
            onPress={() => { if (!on) onSelecionar(item.id); }}
            style={styles.item}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={item.rotulo}
            hitSlop={6}
          >
            {item.icone(cor)}
            <Text style={[styles.rotulo, on && styles.rotuloOn]}>{item.rotulo}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  barra: {
    flexDirection: 'row',
    backgroundColor: themeColor('#ffffff', '#101614'),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(128,140,134,0.28)',
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 26 : 10,
  },
  item: { flex: 1, alignItems: 'center', gap: 3 },
  rotulo: { fontFamily: FONTE.r, color: INATIVO, fontSize: 11 },
  rotuloOn: { color: themeColor('#123D2D', '#8BDD86'), fontFamily: fw('700') },
});
