import { useEffect, useState } from 'react';
import { registerRootComponent } from 'expo';
import AppRoot from './AppRoot';
import { carregarFontes } from './theme/fontes';

// Carrega a fonte da marca antes da primeira tela (no máximo 1,5 s; depois segue sem ela).
function Entrada() {
  const [pronto, setPronto] = useState(false);
  useEffect(() => {
    const limite = setTimeout(() => setPronto(true), 1500);
    void carregarFontes().finally(() => { clearTimeout(limite); setPronto(true); });
    return () => clearTimeout(limite);
  }, []);
  return pronto ? <AppRoot /> : null;
}

registerRootComponent(Entrada);
