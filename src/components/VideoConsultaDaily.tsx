// Vídeo nativo (Daily) para consultas com especialista.
// Ainda NÃO está ligado à navegação: só será usado depois da liberação do backend
// (rota /api/admin/modo-teste/video/:id/entrar no Ambiente de Testes, e depois a rota real).
// A API key da Daily nunca vem para o app: o app recebe só url da sala + token temporário.
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Daily, { DailyCall, DailyMediaView, DailyParticipant } from '@daily-co/react-native-daily-js';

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

  return (
    <View style={s.tela}>
      {outro ? (
        <DailyMediaView videoTrack={outro.tracks.video.persistentTrack ?? null} audioTrack={outro.tracks.audio.persistentTrack ?? null} mirror={false} zOrder={0} style={s.grande} objectFit="cover" />
      ) : (
        <View style={[s.grande, s.centro]}><Text style={s.txt}>Aguardando o outro participante…</Text></View>
      )}
      {eu && (
        <DailyMediaView videoTrack={eu.tracks.video.persistentTrack ?? null} audioTrack={null} mirror zOrder={1} style={s.pequeno} objectFit="cover" />
      )}
      {instavel ? <Text style={[s.txt, { position: 'absolute', top: 60, left: 16, right: 16 }]}>Conexão instável, reconectando…</Text> : null}
      <View style={s.barra}>
        <Pressable style={s.btn} onPress={() => { callRef.current?.setLocalAudio(!mic); setMic(!mic); }}><Text style={s.btnTxt}>{mic ? 'Mudo' : 'Ativar som'}</Text></Pressable>
        <Pressable style={s.btn} onPress={() => { callRef.current?.setLocalVideo(!cam); setCam(!cam); }}><Text style={s.btnTxt}>{cam ? 'Câmera off' : 'Câmera on'}</Text></Pressable>
        <Pressable style={[s.btn, s.sair]} onPress={() => { callRef.current?.leave(); onSair(); }}><Text style={s.btnTxt}>Sair</Text></Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: '#0b1410' },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: '#0b1410', padding: 24 },
  grande: { flex: 1 },
  pequeno: { position: 'absolute', right: 16, top: 56, width: 110, height: 150, borderRadius: 14, overflow: 'hidden' },
  barra: { flexDirection: 'row', justifyContent: 'center', gap: 10, padding: 16, paddingBottom: 34 },
  btn: { backgroundColor: 'rgba(255,255,255,0.12)', paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14 },
  sair: { backgroundColor: '#a8322b' },
  btnTxt: { color: '#fff', fontWeight: '600' },
  txt: { color: '#cfe0d7', fontSize: 15, textAlign: 'center' },
});
