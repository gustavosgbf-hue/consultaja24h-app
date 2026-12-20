// Tela de teste do vídeo Daily, visível SOMENTE em builds internos (EXPO_PUBLIC_VIDEO_TESTE=1).
// Fluxo: o médico convida pelo painel, o paciente recebe o convite aqui e aceita ou recusa.
// O backend só aceita atendimentos fictícios (IDs negativos) e entrega url + token temporário.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, Text, TextInput, Vibration, View } from 'react-native';
import * as Updates from 'expo-updates';
import { WebView } from 'react-native-webview';
import { Platform, PermissionsAndroid } from 'react-native';

const NativeVideo = React.lazy(() => import('./VideoConsultaDaily'));

import { chamadaVideoReview } from '../api/reviewEspecialistas';
import { CabecalhoJornada, TelaJornada, COR, j } from './Jornada';
import { fw } from '../theme/fontes';
export const VIDEO_TESTE_ATIVO = process.env.EXPO_PUBLIC_VIDEO_TESTE === '1' && Updates.channel === 'video-teste';

export function lerLinkVideoTeste(link: string): { id: string; k: string } | null {
  const hash = String(link || '').split('#')[1] || '';
  const p = new URLSearchParams(hash);
  const id = p.get('id') || '';
  const k = p.get('k') || '';
  return /^-[1-9]\d{0,14}$/.test(id) && k.length > 0 && k.length <= 1024 ? { id, k } : null;
}

type Estado = 'inativo' | 'chamando' | 'em_chamada' | 'recusado' | 'sem_resposta' | 'encerrado';

export default function VideoTesteTela({ onVoltar, permitido }: { onVoltar: () => void; permitido: boolean }) {
  const [link, setLink] = useState('');
  const [modo, setModo] = useState<'nativo' | 'webview'>(VIDEO_TESTE_ATIVO ? 'nativo' : 'webview');
  const [alvo, setAlvo] = useState<{ id: string; k: string } | null>(null);
  const [estado, setEstado] = useState<Estado>('inativo');
  const [sala, setSala] = useState<{ url: string; token: string } | null>(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const seqVisto = useRef(0);

  const chamar = useCallback(async (caminho: string, metodo = 'GET', corpo?: object) => {
    if (!alvo || !permitido) throw new Error('Acesso indisponível');
    return chamadaVideoReview(alvo.id, alvo.k, caminho, metodo, corpo);
  }, [alvo, permitido]);

  const checar = useCallback(async () => {
    if (!alvo || sala) return;
    try {
      const e = await chamar('estado');
      setEstado(e.status);
      if (e.status === 'chamando' && e.seq !== seqVisto.current) { seqVisto.current = e.seq; Vibration.vibrate([0, 400, 200, 400]); }
    } catch (e: any) { if ([401,403,404].includes(e?.status)) { setAlvo(null); setErro('Link inválido para este atendimento de teste.'); } }
  }, [alvo, sala, chamar]);

  useEffect(() => {
    if (!alvo) return;
    checar();
    const t = setInterval(checar, 2500);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') checar(); });
    return () => { clearInterval(t); sub.remove(); };
  }, [alvo, checar]);

  async function responder(aceitar: boolean) {
    setOcupado(true); setErro('');
    try { const d = await chamar('responder', 'POST', { aceitar }); if (aceitar) setSala({ url: d.url, token: d.token }); else setEstado('recusado'); }
    catch (e: any) { setErro(e?.message || 'Convite expirado.'); checar(); } finally { setOcupado(false); }
  }
  async function reconectar() {
    setOcupado(true);
    try { const d = await chamar('entrar', 'POST'); setSala({ url: d.url, token: d.token }); } catch (e: any) { setErro(e?.message || 'Não foi possível voltar.'); } finally { setOcupado(false); }
  }

  if (!permitido) return null;
  if (sala) {
    const sair = () => setSala(null);
    return modo === 'webview' || !VIDEO_TESTE_ATIVO
      ? <VideoWebTeste url={sala.url} token={sala.token} onSair={sair} />
      : <React.Suspense fallback={<ActivityIndicator />}><NativeVideo url={sala.url} token={sala.token} onSair={sair} /></React.Suspense>;
  }

  const B = ({ t, onPress, pri }: { t: string; onPress: () => void; pri?: boolean }) => (
    <Pressable onPress={onPress} disabled={ocupado} style={{ backgroundColor: pri ? COR.cta : COR.campo, borderWidth: 1, borderColor: pri ? '#1f9a59' : 'rgba(18,48,33,.2)', borderRadius: 12, padding: 14, alignItems: 'center' }}>
      <Text style={{ color: pri ? '#fff' : COR.tinta, fontFamily: fw('700') }}>{t}</Text>
    </Pressable>
  );

  return (
    <TelaJornada cabecalho={<CabecalhoJornada titulo="Videochamada" sub="Ambiente de homologação" onVoltar={onVoltar}/>}><View style={[j.pad,{gap:12}]}>

      <View style={{flexDirection:'row', gap:8}}>
        {VIDEO_TESTE_ATIVO && <B t="SDK nativo" pri={modo==='nativo'} onPress={()=>setModo('nativo')}/>}
        <B t="WebView" pri={modo==='webview'} onPress={()=>setModo('webview')}/>
      </View>
      {!alvo ? (
        <>
          <Text style={{ color: COR.apagado }}>Só para atendimentos fictícios. Cole o link de vídeo do paciente copiado no painel.</Text>
          <TextInput value={link} onChangeText={setLink} placeholder="https://painel.consultaja24h.com.br/video-teste.html#id=..." autoCapitalize="none" autoCorrect={false}
            style={{ borderWidth: 1, borderColor: 'rgba(18,48,33,.2)', borderRadius: 12, padding: 12, backgroundColor: COR.campo, color: COR.tinta, fontFamily: fw('400'), fontSize: 16 }} />
          <B pri t="Conectar a esta consulta" onPress={() => { const p = lerLinkVideoTeste(link.trim()); if (p) { setAlvo(p); setErro(''); } else setErro('Link inválido.'); }} />
        </>
      ) : estado === 'chamando' ? (
        <>
          <Text style={{ fontSize: 18, fontFamily: fw('600'), color: COR.tinta }}>O médico quer iniciar uma videochamada</Text>
          <B pri t="Aceitar vídeo" onPress={() => responder(true)} />
          <B t="Continuar pelo chat" onPress={() => responder(false)} />
        </>
      ) : estado === 'em_chamada' ? (
        <>
          <Text style={{ fontSize: 18, fontFamily: fw('600'), color: COR.tinta }}>Videochamada em andamento</Text>
          <B pri t="Voltar à chamada" onPress={reconectar} />
        </>
      ) : (
        <Text style={{ color: COR.apagado }}>{estado === 'encerrado' ? 'Vídeo encerrado. A consulta continua pelo chat.' : estado === 'recusado' ? 'Combinado, a consulta continua pelo chat.' : 'Aguardando o médico iniciar o vídeo.'}</Text>
      )}
      {ocupado ? <ActivityIndicator /> : null}
      {erro ? <Text style={{ color: '#a8322b' }}>{erro}</Text> : null}
      <Pressable onPress={onVoltar} style={{ padding: 12, alignItems: 'center' }}><Text style={{color:COR.destaque,fontFamily:fw("600")}}>Voltar</Text></Pressable>
    </View></TelaJornada>
  );
}

// Prebuilt somente para sala fictícia privada; credenciais temporárias não são persistidas.
function VideoWebTeste({ url, token, onSair }: { url: string; token: string; onSair: () => void }) {
  const [permitido, setPermitido] = useState(Platform.OS !== 'android');
  const [erro, setErro] = useState('');
  const salaValida = /^https:[/][/][a-z0-9-]+[.]daily[.]co[/][a-zA-Z0-9_-]+$/.test(url) && typeof token === 'string' && token.length > 0;
  const origin = salaValida ? new URL(url).origin : '';
  useEffect(() => {
    if (!salaValida || Platform.OS !== 'android') return;
    let ativo = true;
    PermissionsAndroid.requestMultiple([PermissionsAndroid.PERMISSIONS.CAMERA, PermissionsAndroid.PERMISSIONS.RECORD_AUDIO])
      .then(result => {
        if (!ativo) return;
        if (Object.values(result).every(v => v === PermissionsAndroid.RESULTS.GRANTED)) setPermitido(true);
        else setErro('Autorize câmera e microfone nas configurações para testar o vídeo.');
      }).catch(() => { if (ativo) setErro('Não foi possível solicitar as permissões.'); });
    return () => { ativo = false; };
  }, [salaValida]);
  return <View style={{flex:1, backgroundColor:'#0b1410', paddingTop:44}}>
    <Pressable onPress={onSair} style={{padding:16}}><Text style={{color:'#fff',fontWeight:'600'}}>Voltar ao teste</Text></Pressable>
    {!salaValida || erro ? <Text style={{color:'#fff',padding:20}}>{erro || 'Sala de teste inválida.'}</Text> : permitido ?
      <WebView source={{uri:url+'?t='+encodeURIComponent(token)}} originWhitelist={['*']}
        onShouldStartLoadWithRequest={r=>r.url===url || r.url.startsWith(origin+'/') }
        allowsInlineMediaPlayback mediaPlaybackRequiresUserAction={false}
        mediaCapturePermissionGrantType="grantIfSameHostElseDeny"
        setSupportMultipleWindows={false} incognito sharedCookiesEnabled={false} thirdPartyCookiesEnabled={false}
        onError={()=>setErro('O vídeo pelo navegador interno não abriu. Volte e tente o SDK nativo.')}
        style={{flex:1}} /> : <ActivityIndicator color="#8bdd86"/>}
  </View>;
}
