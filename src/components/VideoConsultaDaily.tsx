// Vídeo nativo (Daily) para consultas com especialista.
// Ainda NÃO está ligado à navegação: só será usado depois da liberação do backend
// (rota /api/admin/modo-teste/video/:id/entrar no Ambiente de Testes, e depois a rota real).
// A API key da Daily nunca vem para o app: o app recebe só url da sala + token temporário.
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import Daily, { DailyCall, DailyMediaView, DailyParticipant } from '@daily-co/react-native-daily-js';

import Svg, { Path, Rect, Line } from 'react-native-svg';
import { COR, Logo } from './Jornada';
import ThemeToggle from './ThemeToggle';
import { fw } from '../theme/fontes';
function AcaoIcone({tipo,off=false}:{tipo:'mic'|'cam'|'sair';off?:boolean}){
 return <Svg width={23} height={23} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" fill="none" color="#fff">
 {tipo==='mic'?<><Rect x={9} y={2} width={6} height={12} rx={3}/><Path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M9 22h6"/></>:tipo==='cam'?<><Rect x={2} y={5} width={14} height={14} rx={3}/><Path d="m16 10 6-4v12l-6-4"/></>:<Path d="M4 15c-1-4 3-8 8-8s9 4 8 8l-4 1-2-4h-4l-2 4z"/>}
 {off&&<Line x1={3} y1={3} x2={21} y2={21}/>}
 </Svg>;
}
type Props = {
  url: string;
  token: string;
  onSair: () => void;
};

export default function VideoConsultaDaily({ url, token, onSair }: Props) {
  const callRef = useRef<DailyCall | null>(null);
  const [estado, setEstado] = useState<'entrando' | 'na-chamada' | 'erro' | 'saiu'>('entrando');
  const [participantes, setParticipantes] = useState<Record<string, DailyParticipant>>({});
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [instavel, setInstavel] = useState(false);

  useEffect(() => {
    const call = Daily.createCallObject();
    callRef.current = call;
    const atualizar = () => setParticipantes({ ...call.participants() });
    call
      .on('joined-meeting', () => { setEstado('na-chamada'); atualizar(); })
      .on('participant-joined', atualizar)
      .on('participant-updated', atualizar)
      .on('participant-left', atualizar)
      .on('left-meeting', () => setEstado('saiu'))
      .on('network-connection', (e: any) => setInstavel(e?.event === 'interrupted'))
      .on('error', () => setEstado('erro'));
    call.join({ url, token }).catch(() => setEstado('erro'));
    return () => { call.leave().catch(() => {}).finally(() => call.destroy()); };
  }, [url, token]);

  const lista = Object.values(participantes);
  const eu = lista.find((p) => p.local);
  const outro = lista.find((p) => !p.local);

  if (estado === 'entrando') return <View style={s.centro}><ActivityIndicator color="#8bdd86" /><Text style={s.txt}>Entrando na sala…</Text></View>;
  if (estado === 'erro') return <View style={s.centro}><Text style={s.txt}>Não foi possível entrar na chamada.</Text><Pressable style={s.btn} onPress={onSair}><Text style={s.btnTxt}>Voltar ao chat</Text></Pressable></View>;
  if (estado === 'saiu') return <View style={s.centro}><Text style={s.txt}>Chamada encerrada.</Text><Pressable style={s.btn} onPress={onSair}><Text style={s.btnTxt}>Voltar ao chat</Text></Pressable></View>;

  const remoteVideo = !!outro?.tracks.video.persistentTrack && outro.tracks.video.state === 'playable';
  const localVideo = !!eu?.tracks.video.persistentTrack && eu.tracks.video.state === 'playable';
  return (
    <SafeAreaView style={s.tela}>
      <View style={s.topo}><Logo tamanho={19}/><ThemeToggle sobreVerde/></View>
      <View style={s.stage}>
        {outro && <DailyMediaView videoTrack={remoteVideo ? outro.tracks.video.persistentTrack ?? null : null} audioTrack={outro.tracks.audio.persistentTrack ?? null} mirror={false} zOrder={0} style={StyleSheet.absoluteFill} objectFit="cover" />}
        {!remoteVideo && <View pointerEvents="none" style={s.placeholder}><View style={s.avatar}><Text style={s.initial}>{(outro?.user_name || 'M').charAt(0).toUpperCase()}</Text></View><Text style={s.txt}>{outro ? 'Câmera do médico indisponível' : 'Aguardando o médico'}</Text></View>}
        <View style={s.identidade}><Text style={s.nome}>{outro?.user_name || 'Videochamada'}</Text><Text style={s.detalhe}>{instavel ? 'Reconectando…' : outro ? 'Consulta em andamento' : 'Aguardando conexão'}</Text></View>
        {eu && <View style={s.pequeno}>{localVideo ? <DailyMediaView videoTrack={eu.tracks.video.persistentTrack ?? null} audioTrack={null} mirror zOrder={1} style={StyleSheet.absoluteFill} objectFit="cover"/> : <View style={s.placeholder}><AcaoIcone tipo="cam" off/></View>}<Text style={s.voce}>Você</Text></View>}
      </View>
      <View style={s.barra}>
        <Pressable accessibilityRole="button" accessibilityLabel={mic?'Silenciar microfone':'Ativar microfone'} style={[s.btn,!mic&&s.inativo]} onPress={() => { callRef.current?.setLocalAudio(!mic); setMic(!mic); }}><AcaoIcone tipo="mic" off={!mic}/><Text style={s.btnTxt}>Microfone</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={cam?'Desligar câmera':'Ativar câmera'} style={[s.btn,!cam&&s.inativo]} onPress={() => { callRef.current?.setLocalVideo(!cam); setCam(!cam); }}><AcaoIcone tipo="cam" off={!cam}/><Text style={s.btnTxt}>Câmera</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Sair do vídeo" style={[s.btn,s.sair]} onPress={onSair}><AcaoIcone tipo="sair"/><Text style={s.btnTxt}>Sair do vídeo</Text></Pressable>
      </View>
      <Text style={s.rodape}>Ao sair do vídeo, o atendimento continua pelo chat.</Text>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tela:{flex:1,backgroundColor:COR.noite},
  topo:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:18,paddingVertical:12},
  stage:{flex:1,marginHorizontal:12,borderRadius:24,overflow:'hidden',backgroundColor:'#142C21'},
  centro:{flex:1,alignItems:'center',justifyContent:'center',gap:12,backgroundColor:COR.noite,padding:24},
  placeholder:{position:"absolute",top:0,right:0,bottom:0,left:0,alignItems:'center',justifyContent:'center',gap:12},
  avatar:{width:82,height:82,borderRadius:41,backgroundColor:'#28523D',alignItems:'center',justifyContent:'center'},
  initial:{fontFamily:fw('800'),fontSize:36,color:'#9AD88C'},
  pequeno:{position:'absolute',right:12,top:12,width:96,height:132,borderRadius:15,overflow:'hidden',backgroundColor:'#214532',borderColor:'#648675',borderWidth:1},
  identidade:{position:'absolute',bottom:14,left:14,right:14,padding:12,borderRadius:14,backgroundColor:'rgba(8,19,15,.78)'},
  nome:{fontFamily:fw('700'),color:'#fff',fontSize:18},detalhe:{fontFamily:fw('400'),color:'#A9C9B8',fontSize:13},
  voce:{position:'absolute',bottom:5,left:8,fontFamily:fw('600'),color:'#fff',fontSize:12},
  barra:{flexDirection:'row',justifyContent:'center',gap:10,padding:16},
  btn:{flex:1,maxWidth:132,alignItems:'center',justifyContent:'center',gap:6,backgroundColor:'#20412F',paddingVertical:13,borderRadius:18},
  inativo:{backgroundColor:'#37413C'},sair:{backgroundColor:'#A8322B'},
  btnTxt:{color:'#fff',fontFamily:fw('600'),fontSize:12},
  txt:{color:'#CFE0D7',fontFamily:fw('400'),fontSize:15,textAlign:'center'},
  rodape:{fontFamily:fw('400'),color:'#94AD9E',textAlign:'center',fontSize:12,marginBottom:12,marginHorizontal:16},
});
