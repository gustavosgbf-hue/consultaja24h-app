// Homologação isolada: não cria consultas nem pagamentos reais.
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { CabecalhoJornada, TelaJornada, COR, Campo, BotaoPrincipal, j } from './Jornada';
import { IconConta, IconSeta } from './HomeIcons';
import { fw } from '../theme/fontes';

export const ESPECIALISTAS_PREVIEW = process.env.EXPO_PUBLIC_ESPECIALISTAS_PREVIEW === '1';
const options = ['Todos','Psiquiatria','Cardiologia','Gastroenterologia'] as const;
const demo = [
 {nome:'Psiquiatra de demonstração',esp:'Psiquiatria',bio:'Perfil fictício para validar a exibição do currículo.'},
 {nome:'Cardiologista de demonstração',esp:'Cardiologia',bio:'Perfil fictício para validar o fluxo de agendamento.'},
 {nome:'Gastroenterologista de demonstração',esp:'Gastroenterologia',bio:'Perfil fictício para validar a interface.'},
];
function VideoIcon(){return <Svg width={22} height={22} viewBox="0 0 24 24" fill="none"><Rect x={3} y={5} width={14} height={14} rx={3} stroke="#9AD88C" strokeWidth={1.8}/><Path d="m17 9 4-2v10l-4-2" stroke="#9AD88C" strokeWidth={1.8} strokeLinejoin="round"/></Svg>}
export function EspecialistasHomeCard({onPress}:{onPress:()=>void}) {
 if(!ESPECIALISTAS_PREVIEW)return null;
 return <Pressable accessibilityRole="button" onPress={onPress} style={s.home}><View style={{flex:1,gap:4}}><Text style={s.title}>Especialistas</Text><Text style={s.muted}>Consulta por chat ou vídeo</Text><Text style={s.note}>Homologação · perfis fictícios</Text></View><IconSeta color="#287751"/></Pressable>;
}
export default function EspecialistasPreview({onVoltar}:{onVoltar:()=>void}){
 const [filter,setFilter]=useState<(typeof options)[number]>('Todos');
 const [detail,setDetail]=useState<(typeof demo)[number]|null>(null);
 const [video,setVideo]=useState(false);
 if(!ESPECIALISTAS_PREVIEW)return null;
 if(video)return <VideoTeste onVoltar={()=>setVideo(false)}/>;
 return <TelaJornada cabecalho={<CabecalhoJornada titulo={detail?detail.esp:'Especialistas'} sub="Ambiente de homologação · nenhum atendimento real" onVoltar={detail?()=>setDetail(null):onVoltar}/>}>
 <ScrollView contentContainerStyle={j.pad}>
 {detail?<View style={s.card}><Text style={s.title}>{detail.nome}</Text><Text style={s.muted}>CRM e RQE: demonstrativos, sem validade</Text><Text style={s.text}>{detail.bio}</Text><Text style={s.muted}>Chat ou vídeo conforme disponibilidade. Agendamento e pagamento ainda desativados neste teste.</Text></View>:<>
 <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>{options.map(o=><Pressable key={o} accessibilityRole="button" accessibilityState={{selected:o===filter}} onPress={()=>setFilter(o)} style={[s.filter,o===filter&&s.selected]}><Text style={s.text}>{o}</Text></Pressable>)}</ScrollView>
 {demo.filter(d=>filter==='Todos'||filter===d.esp).map(d=><Pressable key={d.esp} style={s.card} onPress={()=>setDetail(d)}><View style={s.row}><View style={s.avatar}><IconConta color="#31825D" size={28}/></View><View style={{flex:1,gap:4}}><Text style={s.title}>{d.esp}</Text><Text style={s.muted}>{d.nome}</Text><Text style={s.note}>CRM / RQE demonstrativos</Text></View><IconSeta/></View><Text style={s.muted}>Chat ou vídeo · perfil de teste</Text></Pressable>)}
 </>}
 <BotaoPrincipal texto="Testar videochamada nativa" onPress={()=>setVideo(true)}/>
 </ScrollView></TelaJornada>
}

// A chave de homologação fica apenas na memória. ID real é rejeitado antes de qualquer request.
function VideoTeste({onVoltar}:{onVoltar:()=>void}){
 const [id,setId]=useState(''); const [key,setKey]=useState('');
 const [state,setState]=useState('inativo'); const [busy,setBusy]=useState(false);
 const [error,setError]=useState(''); const [joined,setJoined]=useState(false);
 const [tracks,setTracks]=useState<any>({});const [mic,setMic]=useState(true);const [cam,setCam]=useState(true);
 const call=useRef<any>(null);
 const valid=/^-[1-9]\d{0,14}$/.test(id.trim())&&key.trim().length>0;
 async function request(action:string,body?:object){
  if(!valid)throw new Error('Use somente o ID negativo e a chave do atendimento fictício.');
  const response=await fetch('https://triagem-api.onrender.com/api/admin/modo-teste/video/'+encodeURIComponent(id.trim())+'/'+action,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Teste-Chave':key.trim()},...(body?{body:JSON.stringify(body)}:{})});
  const result=await response.json();if(!response.ok||!result.ok)throw new Error(result.error||'Falha no ambiente de teste.');return result;
 }
 async function leave(){const c=call.current;call.current=null;setJoined(false);setTracks({});if(c){try{await c.leave()}catch{}try{await c.destroy()}catch{}}}
 useEffect(()=>()=>{const c=call.current;call.current=null;if(c)void c.leave().catch(()=>{}).finally(()=>c.destroy().catch(()=>{}));},[]);
 async function run(fn:()=>Promise<void>){setBusy(true);setError('');try{await fn()}catch(e){setError(e instanceof Error?e.message:'Falha no teste de vídeo.')}finally{setBusy(false)}}
 async function refresh(){const r=await request('estado');setState(r.status);}
 async function join(accept:boolean){
  const r=await request('responder',{aceitar:accept});setState(r.status);if(!accept)return;
  if(typeof r.url!=='string'||!/^https:\/\/[^/]+\.daily\.co\//.test(r.url)||typeof r.token!=='string')throw new Error('Sala de teste inválida.');
  const Daily=require('@daily-co/react-native-daily-js').default;const c=Daily.createCallObject();call.current=c;
  const update=()=>setTracks({...c.participants()});
  ['participant-joined','participant-updated','participant-left','track-started','track-stopped'].forEach(e=>c.on(e,update));
  c.on('left-meeting',()=>setJoined(false));
  try{await c.join({url:r.url,token:r.token,startAudioOff:false,startVideoOff:false});setJoined(true);update();}catch(e){await leave();throw e}
 }
 const Media=joined?require('@daily-co/react-native-daily-js').DailyMediaView:null;
 const local=tracks.local;const remote=Object.values(tracks).find((v:any)=>!v.local) as any;
 return <TelaJornada cabecalho={<CabecalhoJornada titulo="Vídeo de teste" sub="Somente atendimento fictício · sem gravação" onVoltar={()=>{void leave();onVoltar()}}/>}><ScrollView contentContainerStyle={j.pad}>
 {!joined?<><Campo rotulo="ID fictício (negativo)" value={id} onChangeText={v=>{setId(v);setState('inativo')}} autoCapitalize="none"/><Campo rotulo="Chave de teste" value={key} onChangeText={v=>{setKey(v);setState('inativo')}} secureTextEntry autoCapitalize="none"/><BotaoPrincipal texto="Verificar convite" carregando={busy} desativado={!valid||busy} onPress={()=>void run(refresh)}/><Text style={s.muted}>Estado: {state}</Text>{state==='chamando'?<><BotaoPrincipal texto="Aceitar vídeo" desativado={busy} onPress={()=>void run(()=>join(true))}/><Pressable onPress={()=>void run(()=>join(false))}><Text style={s.link}>Continuar pelo chat</Text></Pressable></>:null}</>:<>
 <View style={s.video}>{remote?<Media style={{width:'100%',height:260}} videoTrack={remote?.tracks?.video?.persistentTrack??null} audioTrack={remote?.tracks?.audio?.persistentTrack??null} objectFit="contain"/>:<Text style={{color:'#fff'}}>Aguardando o médico</Text>}</View>
 <View style={s.videoSmall}>{local?.tracks?.video?.persistentTrack?<Media style={{width:110,height:150}} videoTrack={local.tracks.video.persistentTrack} audioTrack={null} mirror/>:null}</View>
 <View style={s.row}><Pressable style={s.filter} onPress={()=>{call.current?.setLocalAudio(!mic);setMic(!mic)}}><Text style={s.text}>Mic {mic?'ligado':'desligado'}</Text></Pressable><Pressable style={s.filter} onPress={()=>{call.current?.setLocalVideo(!cam);setCam(!cam)}}><Text style={s.text}>Câmera {cam?'ligada':'desligada'}</Text></Pressable></View>
 <BotaoPrincipal texto="Sair do vídeo" onPress={()=>void leave()}/></>}
 {error?<Text style={{color:'#B4433C',marginTop:12,fontFamily:fw('600')}}>{error}</Text>:null}
 </ScrollView></TelaJornada>;
}
const s=StyleSheet.create({
 home:{flexDirection:'row',alignItems:'center',gap:12,borderRadius:18,padding:16,marginVertical:10,backgroundColor:COR.campo,borderWidth:StyleSheet.hairlineWidth,borderColor:COR.linha},
 card:{...j.cartao,gap:12,marginTop:12},row:{flexDirection:'row',alignItems:'center',gap:10},avatar:{width:48,height:48,borderRadius:24,alignItems:'center',justifyContent:'center',backgroundColor:COR.suave},
 title:{fontFamily:fw('800'),fontSize:19,color:COR.tinta},text:{fontFamily:fw('600'),fontSize:15,color:COR.tinta},muted:{fontFamily:fw('400'),fontSize:14,color:COR.apagado},note:{fontFamily:fw('600'),fontSize:12,color:COR.destaque},
 filters:{gap:8,paddingVertical:6},filter:{borderRadius:14,borderWidth:1,borderColor:COR.linha,padding:10,backgroundColor:COR.campo},selected:{backgroundColor:COR.suave,borderColor:COR.destaque},
 link:{fontFamily:fw('600'),color:COR.destaque,paddingVertical:16,textAlign:'center'},video:{backgroundColor:'#08130F',minHeight:260,alignItems:'center',justifyContent:'center',borderRadius:16,overflow:'hidden'},videoSmall:{alignSelf:'flex-end',marginVertical:10}
});
