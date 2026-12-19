import { useEffect, useState } from 'react';
import { AccessibilityInfo, Text, type StyleProp, type TextStyle } from 'react-native';

// Digita o texto uma vez, como uma mensagem chegando no chat.
// Respeita "Reduzir movimento": nesse caso mostra o texto inteiro.
// Textos já digitados nesta sessão do app: ao voltar para a home, aparecem prontos.
const jaDigitados = new Set<string>();

export default function TypingText({ text, style, speed = 28 }: { text: string; style?: StyleProp<TextStyle>; speed?: number }) {
  const [n, setN] = useState(() => (jaDigitados.has(text) ? text.length : 0));
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    let ativo = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduzir) => {
        if (!ativo) return;
        if (reduzir || jaDigitados.has(text)) { setN(text.length); return; }
        setN(0);
        timer = setInterval(() => {
          setN((atual) => {
            if (atual >= text.length) { jaDigitados.add(text); if (timer) clearInterval(timer); return atual; }
            return atual + 1;
          });
        }, speed);
      });
    return () => { ativo = false; if (timer) clearInterval(timer); };
  }, [text, speed]);
  return (
    <Text style={style} accessibilityLabel={text}>
      {text.slice(0, n)}
      {/* Reserva o espaço final para o balão não mudar de tamanho. */}
      <Text style={{ opacity: 0 }}>{text.slice(n)}</Text>
    </Text>
  );
}
