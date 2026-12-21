// Homologação isolada: não cria consultas nem pagamentos reais.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Dimensions, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CabecalhoJornada, TelaJornada, COR, BotaoPrincipal, j } from './Jornada';
import { IconConta, IconSeta, IconReceita } from './HomeIcons';
import { fw } from '../theme/fontes';

import VideoTesteTela from './VideoTesteTela';

// A mesma linguagem de movimento das demais telas do app; gesto de retorno pela borda.
function ReviewMotion({children,onVoltar,bubble=false}:{children:(close:()=>void)=>ReactNode;onVoltar:()=>void;bubble?:boolean}) {
 const x=useRef(new Animated.Value(28)).current;
 const opacity=useRef(new Animated.Value(0)).current;
 const scale=useRef(new Animated.Value(bubble?0.97:1)).current;
 const closing=useRef(false);
 const action=useRef(onVoltar); action.current=onVoltar;
 const width=Dimensions.get('window').width;
 useEffect(()=>{Animated.parallel([Animated.timing(x,{toValue:0,duration:230,useNativeDriver:true}),Animated.timing(opacity,{toValue:1,duration:190,useNativeDriver:true}),Animated.spring(scale,{toValue:1,damping:20,stiffness:240,useNativeDriver:true})]).start();},[x,opacity,scale]);
 function close(target=34){
  if(closing.current)return; closing.current=true;
  Animated.parallel([Animated.timing(x,{toValue:target,duration:180,useNativeDriver:true}),Animated.timing(opacity,{toValue:0,duration:160,useNativeDriver:true}),Animated.timing(scale,{toValue:bubble?0.97:1,duration:180,useNativeDriver:true})]).start(({finished})=>{if(finished)action.current();else closing.current=false;});
 }
 const pan=useMemo(()=>PanResponder.create({
  onMoveShouldSetPanResponderCapture:(_,g)=>g.x0<36&&g.dx>12&&Math.abs(g.dx)>Math.abs(g.dy)*1.4,
  onPanResponderMove:(_,g)=>x.setValue(Math.max(0,g.dx)),
  onPanResponderRelease:(_,g)=>{if(g.dx>width*.32||g.vx>.6)close(width);else Animated.spring(x,{toValue:0,damping:22,stiffness:260,useNativeDriver:true}).start();},
  onPanResponderTerminate:()=>Animated.spring(x,{toValue:0,damping:22,stiffness:260,useNativeDriver:true}).start()
 }),[x,width]);
 return <Animated.View {...pan.panHandlers} style={{flex:1,opacity,transform:[{translateX:x},{scale}]}}>{children(()=>close())}</Animated.View>;
}

const options = ['Todos','Psiquiatria','Cardiologia','Gastroenterologia'] as const;
const demo = [
 {nome:'Psiquiatra de demonstração',esp:'Psiquiatria',bio:'Exemplo de apresentação profissional voltada à avaliação e ao acompanhamento em saúde mental.', formacao:'Residência médica em Psiquiatria (exemplo)', atuacao:'Avaliação psiquiátrica e acompanhamento clínico (exemplo)', agora:true, horarios:['Hoje, 19:30','Amanhã, 10:00']},
 {nome:'Cardiologista de demonstração',esp:'Cardiologia',bio:'Exemplo de apresentação profissional voltada à saúde cardiovascular e ao acompanhamento clínico.', formacao:'Residência médica em Cardiologia (exemplo)', atuacao:'Saúde cardiovascular e acompanhamento ambulatorial (exemplo)', agora:false, horarios:['Amanhã, 09:00','Amanhã, 14:30']},
 {nome:'Gastroenterologista de demonstração',esp:'Gastroenterologia',bio:'Exemplo de apresentação profissional voltada à saúde do aparelho digestivo.', formacao:'Residência médica em Gastroenterologia (exemplo)', atuacao:'Avaliação e acompanhamento gastroenterológico (exemplo)', agora:true, horarios:['Hoje, 20:00','Amanhã, 16:00']},
];
export default function EspecialistasPreview({onVoltar,permitido}:{onVoltar:()=>void;permitido:boolean}){
 const [filter,setFilter]=useState<(typeof options)[number]>('Todos');
 const [soAgora,setSoAgora]=useState(false);
 const [detail,setDetail]=useState<(typeof demo)[number]|null>(null);
 const [video,setVideo]=useState(false);
 if(!permitido)return null;
 if(video)return <ReviewMotion key="video" onVoltar={()=>setVideo(false)}>{close=><VideoTesteTela permitido={permitido} onVoltar={close}/>}</ReviewMotion>;
 return <ReviewMotion key={detail?.esp||'lista'} bubble={!!detail} onVoltar={detail?()=>setDetail(null):onVoltar}>{close=><TelaJornada cabecalho={<CabecalhoJornada titulo={detail?detail.esp:'Especialistas'} sub="Ambiente de homologação · nenhum atendimento real" onVoltar={close}/>}>
 <ScrollView contentContainerStyle={j.pad}>
 {detail?<View style={s.card}>
   <View style={s.row}>
     <View style={s.avatar}><IconConta color="#31825D" size={28}/></View>
     <View style={{flex:1,gap:3}}><Text style={s.title}>{detail.nome}</Text><Text style={s.muted}>Médico · {detail.esp}</Text></View>
   </View>
   <Credenciais completo/>
   <View style={s.curriculo}>
     <Text style={s.sectionTitle}>Sobre o profissional</Text>
     <Text style={s.muted}>{detail.bio}</Text>
     <Text style={s.sectionTitle}>Formação e currículo</Text>
     <Text style={s.text}>Formação</Text><Text style={s.muted}>{detail.formacao}</Text>
     <Text style={s.text}>Áreas de atuação</Text><Text style={s.muted}>{detail.atuacao}</Text>
   </View>
   <Disponibilidade profissional={detail}/>
   <Text style={s.muted}>Perfil fictício. Chat ou vídeo conforme disponibilidade. Agendamento e pagamento desativados neste teste.</Text>
 </View>:<>
 <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>{options.map(o=><Pressable key={o} accessibilityRole="button" accessibilityState={{selected:o===filter}} onPress={()=>setFilter(o)} style={[s.filter,o===filter&&s.selected]}><Text style={s.text}>{o}</Text></Pressable>)}</ScrollView>
 <Pressable accessibilityRole="button" accessibilityState={{selected:soAgora}} onPress={()=>setSoAgora(v=>!v)} style={[s.filter,s.nowFilter,soAgora&&s.selected]}><View style={s.dot}/><Text style={s.text}>Disponíveis agora</Text></Pressable>
 {demo.filter(d=>(filter==='Todos'||filter===d.esp)&&(!soAgora||d.agora)).length===0&&<Text style={s.muted}>Nenhum profissional de demonstração disponível agora.</Text>}
 {demo.filter(d=>(filter==='Todos'||filter===d.esp)&&(!soAgora||d.agora)).map(d=><Pressable key={d.esp} style={s.card} onPress={()=>setDetail(d)}><View style={s.row}><View style={s.avatar}><IconConta color="#31825D" size={28}/></View><View style={{flex:1,gap:4}}><Text style={s.title}>{d.nome}</Text><Text style={s.muted}>Médico · {d.esp}</Text><Credenciais/></View><IconSeta/></View><View style={s.listFooter}><View style={s.statusRow}>{d.agora&&<View style={s.dot}/>}<Text style={d.agora?s.note:s.muted}>{d.agora?"Disponível agora":d.horarios[0]||"Sem horários"}</Text></View><Text style={s.perfilLink}>Ver perfil</Text></View></Pressable>)}
 </>}
 <BotaoPrincipal texto="Testar videochamada" onPress={()=>setVideo(true)}/>
 </ScrollView></TelaJornada>}</ReviewMotion>
}

function Credenciais({completo=false}:{completo?:boolean}){
 return completo
  ? <View style={s.credBox}>
     <View style={s.credHeading}><IconReceita size={18} color={COR.destaque as string}/><Text style={s.sectionTitle}>Registro profissional</Text></View>
     <View style={s.credRow}><Text style={s.text}>CRM/UF nº</Text><Text style={s.muted}>Demonstrativo</Text></View>
     <View style={s.credRow}><Text style={s.text}>RQE nº · Registro de Qualificação de Especialista</Text><Text style={s.muted}>Sem número real neste teste</Text></View>
     <Text style={s.muted}>Dados de exemplo, sem validação profissional.</Text>
   </View>
  : <View style={s.credTags}>
     <View style={s.credTag}><Text style={s.note}>CRM/UF nº · demo</Text></View>
     <View style={s.credTag}><Text style={s.note}>RQE nº · demo</Text></View>
   </View>;
}
function Disponibilidade({profissional}:{profissional:(typeof demo)[number]}){
 return <View style={s.disponibilidade}>
  <View style={s.statusRow}>{profissional.agora&&<View style={s.dot}/>}<Text style={profissional.agora?s.note:s.muted}>{profissional.agora?'Disponível agora (simulado)':'Próximos horários (simulados)'}</Text></View>
  {profissional.agora&&<Text style={s.muted}>Próximos horários simulados</Text>}
  <View style={s.horarios}>{profissional.horarios.map(h=><View key={h} style={s.horario}><Text style={s.muted}>{h}</Text></View>)}</View>
 </View>;
}
const s=StyleSheet.create({
 credTags:{flexDirection:'row',flexWrap:'wrap',gap:6,marginTop:3},
 credTag:{backgroundColor:COR.suave,borderRadius:8,paddingHorizontal:7,paddingVertical:4},
 credBox:{backgroundColor:COR.suave,borderRadius:14,padding:13,gap:10},
 credHeading:{flexDirection:'row',alignItems:'center',gap:8},
 credRow:{gap:3},
 curriculo:{gap:8,paddingVertical:4},
 sectionTitle:{fontFamily:fw('700'),fontSize:16,color:COR.tinta},
 listFooter:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:8,borderTopWidth:StyleSheet.hairlineWidth,borderColor:COR.linha,paddingTop:10},
 perfilLink:{fontFamily:fw('600'),fontSize:13,color:COR.destaque},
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
