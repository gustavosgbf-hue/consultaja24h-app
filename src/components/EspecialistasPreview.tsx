// Homologação isolada: não cria consultas nem pagamentos reais.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CabecalhoJornada, TelaJornada, COR, BotaoPrincipal, j } from './Jornada';
import { IconConta, IconSeta } from './HomeIcons';
import { fw } from '../theme/fontes';

import VideoTesteTela from './VideoTesteTela';

const options = ['Todos','Psiquiatria','Cardiologia','Gastroenterologia'] as const;
const demo = [
 {nome:'Psiquiatra de demonstração',esp:'Psiquiatria',bio:'Perfil fictício para validar a exibição do currículo.', agora:true, horarios:['Hoje, 19:30','Amanhã, 10:00']},
 {nome:'Cardiologista de demonstração',esp:'Cardiologia',bio:'Perfil fictício para validar o fluxo de agendamento.', agora:false, horarios:['Amanhã, 09:00','Amanhã, 14:30']},
 {nome:'Gastroenterologista de demonstração',esp:'Gastroenterologia',bio:'Perfil fictício para validar a interface.', agora:true, horarios:['Hoje, 20:00','Amanhã, 16:00']},
];
export default function EspecialistasPreview({onVoltar,permitido}:{onVoltar:()=>void;permitido:boolean}){
 const [filter,setFilter]=useState<(typeof options)[number]>('Todos');
 const [soAgora,setSoAgora]=useState(false);
 const [detail,setDetail]=useState<(typeof demo)[number]|null>(null);
 const [video,setVideo]=useState(false);
 if(!permitido)return null;
 if(video)return <VideoTesteTela permitido={permitido} onVoltar={()=>setVideo(false)}/>;
 return <TelaJornada cabecalho={<CabecalhoJornada titulo={detail?detail.esp:'Especialistas'} sub="Ambiente de homologação · nenhum atendimento real" onVoltar={detail?()=>setDetail(null):onVoltar}/>}>
 <ScrollView contentContainerStyle={j.pad}>
 {detail?<View style={s.card}><Text style={s.title}>{detail.nome}</Text><Text style={s.muted}>CRM e RQE: demonstrativos, sem validade</Text><Text style={s.text}>{detail.bio}</Text><Disponibilidade profissional={detail}/><Text style={s.muted}>Chat ou vídeo conforme disponibilidade. Agendamento e pagamento ainda desativados neste teste.</Text></View>:<>
 <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>{options.map(o=><Pressable key={o} accessibilityRole="button" accessibilityState={{selected:o===filter}} onPress={()=>setFilter(o)} style={[s.filter,o===filter&&s.selected]}><Text style={s.text}>{o}</Text></Pressable>)}</ScrollView>
 <Pressable accessibilityRole="button" accessibilityState={{selected:soAgora}} onPress={()=>setSoAgora(v=>!v)} style={[s.filter,s.nowFilter,soAgora&&s.selected]}><View style={s.dot}/><Text style={s.text}>Disponíveis agora</Text></Pressable>
 {demo.filter(d=>(filter==='Todos'||filter===d.esp)&&(!soAgora||d.agora)).length===0&&<Text style={s.muted}>Nenhum profissional de demonstração disponível agora.</Text>}
 {demo.filter(d=>(filter==='Todos'||filter===d.esp)&&(!soAgora||d.agora)).map(d=><Pressable key={d.esp} style={s.card} onPress={()=>setDetail(d)}><View style={s.row}><View style={s.avatar}><IconConta color="#31825D" size={28}/></View><View style={{flex:1,gap:4}}><Text style={s.title}>{d.esp}</Text><Text style={s.muted}>{d.nome}</Text><Text style={s.note}>CRM / RQE demonstrativos</Text></View><IconSeta/></View><Disponibilidade profissional={d}/></Pressable>)}
 </>}
 <BotaoPrincipal texto="Testar videochamada" onPress={()=>setVideo(true)}/>
 </ScrollView></TelaJornada>
}

function Disponibilidade({profissional}:{profissional:(typeof demo)[number]}){
 return <View style={s.disponibilidade}>
  <View style={s.statusRow}>{profissional.agora&&<View style={s.dot}/>}<Text style={profissional.agora?s.note:s.muted}>{profissional.agora?'Disponível agora (simulado)':'Próximos horários (simulados)'}</Text></View>
  {profissional.agora&&<Text style={s.muted}>Próximos horários simulados</Text>}
  <View style={s.horarios}>{profissional.horarios.map(h=><View key={h} style={s.horario}><Text style={s.muted}>{h}</Text></View>)}</View>
 </View>;
}
const s=StyleSheet.create({
 nowFilter:{alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:8,marginTop:8},
 dot:{width:7,height:7,borderRadius:4,backgroundColor:'#31a36d'},
 disponibilidade:{gap:7,borderTopWidth:StyleSheet.hairlineWidth,borderColor:COR.linha,paddingTop:12},
 statusRow:{flexDirection:'row',alignItems:'center',gap:7},
 horarios:{flexDirection:'row',flexWrap:'wrap',gap:6},
 horario:{paddingHorizontal:9,paddingVertical:6,borderRadius:10,backgroundColor:COR.suave},

 card:{...j.cartao,gap:12,marginTop:12},row:{flexDirection:'row',alignItems:'center',gap:10},avatar:{width:48,height:48,borderRadius:24,alignItems:'center',justifyContent:'center',backgroundColor:COR.suave},
 title:{fontFamily:fw('800'),fontSize:19,color:COR.tinta},text:{fontFamily:fw('600'),fontSize:15,color:COR.tinta},muted:{fontFamily:fw('400'),fontSize:14,color:COR.apagado},note:{fontFamily:fw('600'),fontSize:12,color:COR.destaque},
 filters:{gap:8,paddingVertical:6},filter:{borderRadius:14,borderWidth:1,borderColor:COR.linha,padding:10,backgroundColor:COR.campo},selected:{backgroundColor:COR.suave,borderColor:COR.destaque},
 link:{fontFamily:fw('600'),color:COR.destaque,paddingVertical:16,textAlign:'center'},video:{backgroundColor:'#08130F',minHeight:260,alignItems:'center',justifyContent:'center',borderRadius:16,overflow:'hidden'},videoSmall:{alignSelf:'flex-end',marginVertical:10}
});
