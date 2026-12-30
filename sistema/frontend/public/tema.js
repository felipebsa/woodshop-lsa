// Antes de pintar a tela, para não piscar: vale a escolha salva neste aparelho; sem ela, a do sistema.
;(() => {
  const ler = k => { try { return localStorage.getItem(k) } catch { return null } }
  const escuro = matchMedia('(prefers-color-scheme: dark)')
  const pintar = () => {
    const tema = ler('lsa-tema')
    document.documentElement.dataset.tema = tema === 'claro' || tema === 'escuro' ? tema : escuro.matches ? 'escuro' : 'claro'
    document.documentElement.dataset.letra = ler('lsa-letra') || ''
  }
  pintar()
  escuro.addEventListener('change', pintar)
  window.pintarTema = pintar
})()
