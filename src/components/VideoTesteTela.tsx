// Tela de teste do vídeo Daily, visível SOMENTE em builds internos (EXPO_PUBLIC_VIDEO_TESTE=1).
// Usa o link "Copiar link de vídeo do paciente" do Ambiente de Testes do painel.
// O backend só aceita atendimentos fictícios (IDs negativos) e entrega url + token temporário.
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import VideoConsultaDaily from './VideoConsultaDaily';

const API = 'https://triagem-api.onrender.com';
export const VIDEO_TESTE_ATIVO = process.env.EXPO_PUBLIC_VIDEO_TESTE === '1';

export function lerLinkVideoTeste(link: string): { id: string; k: string } | null {
  const hash = String(link || '').split('#')[1] || '';
  const p = new URLSearchParams(hash);
  const id = p.get('id') || '';
  const k = p.get('k') || '';
  return /^-\d+$/.test(id) && k ? { id, k } : null;
}

export default function VideoTesteTela({ onVoltar }: { onVoltar: () => void }) {
  const [link, setLink] = useState('');
  const [sala, setSala] = useState<{ url: string; token: string } | null>(null);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);

  async function entrar() {
    setErro('');
    const p = lerLinkVideoTeste(link.trim());
    if (!p) { setErro('Cole o link de vídeo do paciente copiado no Ambiente de Testes.'); return; }
    setCarregando(true);
    try {
      const r = await fetch(`${API}/api/admin/modo-teste/video/${encodeURIComponent(p.id)}/entrar`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Teste-Chave': p.k }, body: '{}',
      });
      const d = await r.json();
      if (!r.ok || !d.ok) { setErro(d?.error || 'Não foi possível entrar.'); return; }
      setSala({ url: d.url, token: d.token });
    } catch { setErro('Sem conexão com o servidor.'); } finally { setCarregando(false); }
  }

  if (sala) return <VideoConsultaDaily url={sala.url} token={sala.token} onSair={() => { setSala(null); }} />;
  return (
    <View style={{ flex: 1, padding: 20, paddingTop: 64, gap: 12, backgroundColor: '#f3f5f3' }}>
      <Text style={{ fontSize: 22, fontWeight: '700' }}>Vídeo · Ambiente de testes</Text>
      <Text style={{ color: '#617069' }}>Só para atendimentos fictícios. Cole o link de vídeo do paciente copiado no painel.</Text>
      <TextInput value={link} onChangeText={setLink} placeholder="https://painel.consultaja24h.com.br/video-teste.html#id=..." autoCapitalize="none" autoCorrect={false}
        style={{ borderWidth: 1, borderColor: 'rgba(18,48,33,.2)', borderRadius: 12, padding: 12, backgroundColor: '#fff', fontSize: 15 }} />
      {erro ? <Text style={{ color: '#a8322b' }}>{erro}</Text> : null}
      <Pressable onPress={entrar} disabled={carregando} style={{ backgroundColor: '#1f9a59', borderRadius: 12, padding: 14, alignItems: 'center' }}>
        {carregando ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '700' }}>Entrar na chamada</Text>}
      </Pressable>
      <Pressable onPress={onVoltar} style={{ padding: 12, alignItems: 'center' }}><Text>Voltar</Text></Pressable>
    </View>
  );
}
