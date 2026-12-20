// Homologação isolada: não cria consultas nem pagamentos reais.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CabecalhoJornada, TelaJornada, COR, BotaoPrincipal, j } from './Jornada';
import { IconConta, IconSeta } from './HomeIcons';
import { fw } from '../theme/fontes';

import VideoTesteTela, { VIDEO_TESTE_ATIVO } from './VideoTesteTela';

export const ESPECIALISTAS_PREVIEW = VIDEO_TESTE_ATIVO;
const options = ['Todos','Psiquiatria','Cardiologia','Gastroenterologia'] as const;
const demo = [
 {nome:'Psiquiatra de demonstração',esp:'Psiquiatria',bio:'Perfil fictício para validar a exibição do currículo.'},
 {nome:'Cardiologista de demonstração',esp:'Cardiologia',bio:'Perfil fictício para validar o fluxo de agendamento.'},
 {nome:'Gastroenterologista de demonstração',esp:'Gastroenterologia',bio:'Perfil fictício para validar a interface.'},
];
export function EspecialistasHomeCard({onPress}:{onPress:()=>void}) {
 if(!ESPECIALISTAS_PREVIEW)return null;
 return <Pressable accessibilityRole="button" onPress={onPress} style={s.home}><View style={{flex:1,gap:4}}><Text style={s.title}>Especialistas</Text><Text style={s.muted}>Consulta por chat ou vídeo</Text><Text style={s.note}>Homologação · perfis fictícios</Text></View><IconSeta color="#287751"/></Pressable>;
}
export default function EspecialistasPreview({onVoltar}:{onVoltar:()=>void}){
 const [filter,setFilter]=useState<(typeof options)[number]>('Todos');
 const [detail,setDetail]=useState<(typeof demo)[number]|null>(null);
 const [video,setVideo]=useState(false);
 if(!ESPECIALISTAS_PREVIEW)return null;
 if(video)return <VideoTesteTela onVoltar={()=>setVideo(false)}/>;
 return <TelaJornada cabecalho={<CabecalhoJornada titulo={detail?detail.esp:'Especialistas'} sub="Ambiente de homologação · nenhum atendimento real" onVoltar={detail?()=>setDetail(null):onVoltar}/>}>
 <ScrollView contentContainerStyle={j.pad}>
 {detail?<View style={s.card}><Text style={s.title}>{detail.nome}</Text><Text style={s.muted}>CRM e RQE: demonstrativos, sem validade</Text><Text style={s.text}>{detail.bio}</Text><Text style={s.muted}>Chat ou vídeo conforme disponibilidade. Agendamento e pagamento ainda desativados neste teste.</Text></View>:<>
 <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>{options.map(o=><Pressable key={o} accessibilityRole="button" accessibilityState={{selected:o===filter}} onPress={()=>setFilter(o)} style={[s.filter,o===filter&&s.selected]}><Text style={s.text}>{o}</Text></Pressable>)}</ScrollView>
 {demo.filter(d=>filter==='Todos'||filter===d.esp).map(d=><Pressable key={d.esp} style={s.card} onPress={()=>setDetail(d)}><View style={s.row}><View style={s.avatar}><IconConta color="#31825D" size={28}/></View><View style={{flex:1,gap:4}}><Text style={s.title}>{d.esp}</Text><Text style={s.muted}>{d.nome}</Text><Text style={s.note}>CRM / RQE demonstrativos</Text></View><IconSeta/></View><Text style={s.muted}>Chat ou vídeo · perfil de teste</Text></Pressable>)}
 </>}
 <BotaoPrincipal texto="Testar videochamada" onPress={()=>setVideo(true)}/>
 </ScrollView></TelaJornada>
}

const s=StyleSheet.create({
 home:{flexDirection:'row',alignItems:'center',gap:12,borderRadius:18,padding:16,marginVertical:10,backgroundColor:COR.campo,borderWidth:StyleSheet.hairlineWidth,borderColor:COR.linha},
 card:{...j.cartao,gap:12,marginTop:12},row:{flexDirection:'row',alignItems:'center',gap:10},avatar:{width:48,height:48,borderRadius:24,alignItems:'center',justifyContent:'center',backgroundColor:COR.suave},
 title:{fontFamily:fw('800'),fontSize:19,color:COR.tinta},text:{fontFamily:fw('600'),fontSize:15,color:COR.tinta},muted:{fontFamily:fw('400'),fontSize:14,color:COR.apagado},note:{fontFamily:fw('600'),fontSize:12,color:COR.destaque},
 filters:{gap:8,paddingVertical:6},filter:{borderRadius:14,borderWidth:1,borderColor:COR.linha,padding:10,backgroundColor:COR.campo},selected:{backgroundColor:COR.suave,borderColor:COR.destaque},
 link:{fontFamily:fw('600'),color:COR.destaque,paddingVertical:16,textAlign:'center'},video:{backgroundColor:'#08130F',minHeight:260,alignItems:'center',justifyContent:'center',borderRadius:16,overflow:'hidden'},videoSmall:{alignSelf:'flex-end',marginVertical:10}
});
