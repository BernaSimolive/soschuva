// Armazenamento local (só neste aparelho). Nunca guardamos a localização exata.
const PREFIXO = 'soschuva.';

export function ler(chave, padrao = null) {
  try {
    const valor = localStorage.getItem(PREFIXO + chave);
    return valor === null ? padrao : JSON.parse(valor);
  } catch {
    return padrao;
  }
}

export function gravar(chave, valor) {
  try {
    localStorage.setItem(PREFIXO + chave, JSON.stringify(valor));
  } catch {
    /* navegador sem armazenamento (ex.: modo privado): segue sem salvar */
  }
}

export function apagarTudo() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIXO))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignora */
  }
  // também apaga o que o service worker usa para conferir o risco em segundo plano
  try { globalThis.caches?.delete('soschuva-config'); } catch { /* ignora */ }
}
