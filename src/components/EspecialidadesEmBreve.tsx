import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { COR, themeColor } from './Jornada';
import { fw } from '../theme/fontes';

function EspecialidadeIcone({ tipo }: { tipo: 'endocrino' | 'psiquiatria' }) {
  return (
    <View style={s.icone} accessible={false}>
      <Svg width={19} height={19} viewBox="0 0 24 24" fill="none">
        {tipo === 'endocrino' ? (
          <>
            <Path d="M12 5v14M12 10c-2.8-4.1-8-3.4-8 .7 0 3.6 3.5 5.7 8 3.1m0-3.8c2.8-4.1 8-3.4 8 .7 0 3.6-3.5 5.7-8 3.1" stroke="#238258" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
            <Circle cx={12} cy={12} r={1.5} fill="#238258" />
          </>
        ) : (
          <Path d="M9 20H5v-5l-2-1.4L5 9a7.5 7.5 0 1 1 11 9v2h-4m1-12.5c0-2 3.5-2.5 4.2 0 .7-2.5 4.2-2 4.2 0 0 2.3-4.2 4.5-4.2 4.5S13 9.8 13 7.5Z" stroke="#238258" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
        )}
      </Svg>
    </View>
  );
}

/** Divulgação somente: não abre catálogo, agenda, checkout ou fluxo Review. */
export default function EspecialidadesEmBreve() {
  return (
    <View style={s.cartao} testID="especialidades-em-breve">
      <View style={s.cabecalho}>
        <Text style={s.titulo} accessibilityRole="header">Novas especialidades</Text>
        <View style={s.selo}><Text style={s.seloTexto}>EM BREVE</Text></View>
      </View>
      <Text style={s.descricao}>Estamos preparando o atendimento com especialistas.</Text>
      <View style={s.lista}>
        <View style={s.item}>
          <EspecialidadeIcone tipo="endocrino" />
          <Text style={s.nome}>Endocrinologia</Text>
        </View>
        <View style={s.item}>
          <EspecialidadeIcone tipo="psiquiatria" />
          <Text style={s.nome}>Psiquiatria</Text>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  cartao: { backgroundColor: COR.campo, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: COR.linha, padding: 15, marginBottom: 14 },
  cabecalho: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 9, rowGap: 6 },
  titulo: { color: COR.tinta, fontFamily: fw('700'), fontSize: 17, letterSpacing: -.35 },
  selo: { backgroundColor: COR.suave, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 4 },
  seloTexto: { color: COR.destaque, fontFamily: fw('700'), fontSize: 10, letterSpacing: .45 },
  descricao: { color: COR.apagado, fontFamily: fw('400'), fontSize: 13, lineHeight: 18, marginTop: 6, marginBottom: 12 },
  lista: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  item: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 7, paddingRight: 9, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: COR.linha },
  icone: { width: 32, height: 32, borderRadius: 9, marginLeft: 3, backgroundColor: themeColor('#E6F4E3', '#CDEDDC'), alignItems: 'center', justifyContent: 'center' },
  nome: { color: COR.tinta, fontFamily: fw('600'), fontSize: 13 },
});
