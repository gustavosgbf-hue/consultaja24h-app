// Tela de teste do vídeo Daily, visível SOMENTE em builds internos (EXPO_PUBLIC_VIDEO_TESTE=1).
// Fluxo: o médico convida pelo painel, o paciente recebe o convite aqui e aceita ou recusa.
// O backend só aceita atendimentos fictícios (IDs negativos) e entrega url + token temporário.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, Text, TextInput, Vibration, View } from 'react-native';
import VideoConsultaDaily from './VideoConsultaDaily';

const API = 'https://triagem-api.onrender.com';
export const VIDEO_TESTE_ATIVO = process.env.EXPO_PUBLIC_VIDEO_TESTE === '1';

export function lerLinkVideoTeste(link: string): { id: string; k: string } | null {
  const hash = String(link || '').split('#')[1] || '';
  const p = new URLSearchParams(hash);
  const id = p.get('id') || '';
  const k = p.get('k') || '';
  return /^-\d+$/.test(id) && k ? { id, k: decodeURIComponent(k) } : null;
}

type Estado = 'inativo' | 'chamando' | 'em_chamada' | 'recusado' | 'sem_resposta' | 'encerrado';

export default function VideoTesteTela({ onVoltar }: { onVoltar: () => void }) {
  const [link, setLink] = useState('');
  const [alvo, setAlvo] = useState<{ id: string; k: string } | null>(null);
  const [estado, setEstado] = useState<Estado>('inativo');
  const [sala, setSala] = useState<{ url: string; token: string } | null>(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const seqVisto = useRef(0);

  const chamar = useCallback(async (caminho: string, metodo = 'GET', corpo?: object) => {
    if (!alvo) throw new Error('sem alvo');
    const r = await fetch(`${API}/api/admin/modo-teste/video/${encodeURIComponent(alvo.id)}/${caminho}`, {
      method: metodo, headers: { 'Content-Type': 'application/json', 'X-Teste-Chave': alvo.k }, body: corpo ? JSON.stringify(corpo) : undefined,
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d?.error || 'Erro'), { status: r.status });
    return d;
  }, [alvo]);

  const checar = useCallback(async () => {
    if (!alvo || sala) return;
    try {
      const e = await chamar('estado');
      setEstado(e.status);
      if (e.status === 'chamando' && e.seq !== seqVisto.current) { seqVisto.current = e.seq; Vibration.vibrate([0, 400, 200, 400]); }
    } catch (e: any) { if (e?.status === 401) setErro('Link inválido para este atendimento de teste.'); }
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

  if (sala) return <VideoConsultaDaily url={sala.url} token={sala.token} onSair={() => { setSala(null); checar(); }} />;

  const B = ({ t, onPress, pri }: { t: string; onPress: () => void; pri?: boolean }) => (
    <Pressable onPress={onPress} disabled={ocupado} style={{ backgroundColor: pri ? '#1f9a59' : '#fff', borderWidth: 1, borderColor: pri ? '#1f9a59' : 'rgba(18,48,33,.2)', borderRadius: 12, padding: 14, alignItems: 'center' }}>
      <Text style={{ color: pri ? '#fff' : '#0f1f18', fontWeight: '700' }}>{t}</Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, padding: 20, paddingTop: 64, gap: 12, backgroundColor: '#f3f5f3' }}>
      <Text style={{ fontSize: 22, fontWeight: '700' }}>Vídeo · Ambiente de testes</Text>
      {!alvo ? (
        <>
          <Text style={{ color: '#617069' }}>Só para atendimentos fictícios. Cole o link de vídeo do paciente copiado no painel.</Text>
          <TextInput value={link} onChangeText={setLink} placeholder="https://painel.consultaja24h.com.br/video-teste.html#id=..." autoCapitalize="none" autoCorrect={false}
            style={{ borderWidth: 1, borderColor: 'rgba(18,48,33,.2)', borderRadius: 12, padding: 12, backgroundColor: '#fff', fontSize: 16 }} />
          <B pri t="Conectar a esta consulta" onPress={() => { const p = lerLinkVideoTeste(link.trim()); if (p) { setAlvo(p); setErro(''); } else setErro('Link inválido.'); }} />
        </>
      ) : estado === 'chamando' ? (
        <>
          <Text style={{ fontSize: 18, fontWeight: '600' }}>O médico quer iniciar uma videochamada</Text>
          <B pri t="Aceitar vídeo" onPress={() => responder(true)} />
          <B t="Continuar pelo chat" onPress={() => responder(false)} />
        </>
      ) : estado === 'em_chamada' ? (
        <>
          <Text style={{ fontSize: 18, fontWeight: '600' }}>Videochamada em andamento</Text>
          <B pri t="Voltar à chamada" onPress={reconectar} />
        </>
      ) : (
        <Text style={{ color: '#617069' }}>{estado === 'encerrado' ? 'Vídeo encerrado. A consulta continua pelo chat.' : estado === 'recusado' ? 'Combinado, a consulta continua pelo chat.' : 'Aguardando o médico iniciar o vídeo.'}</Text>
      )}
      {ocupado ? <ActivityIndicator /> : null}
      {erro ? <Text style={{ color: '#a8322b' }}>{erro}</Text> : null}
      <Pressable onPress={onVoltar} style={{ padding: 12, alignItems: 'center' }}><Text>Voltar</Text></Pressable>
    </View>
  );
}
