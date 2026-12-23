// A rolagem anda pelos quadros da chapa: ela desce, passa por corte, borda e caminhonete, e vira a porta que
// abre para a cozinha. Os quadros foram renderizados uma vez (public/img/cena) e aqui só são desenhados.
import vaosPc from '../data/cena-pc.json';
import vaosCel from '../data/cena-cel.json';

const $ = (s) => document.querySelector(s), calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, tr = (p, a, b) => lim((p - a) / (b - a));

/* nome no menu, começo e fim do texto, para onde o menu leva (tudo de 0, topo, a 1, fim) */
const ATOS = [['Chapa', 0, 0.165, 0], ['Corte', 0.285, 0.39, 0.33], ['Borda', 0.47, 0.585, 0.53], ['Entrega', 0.65, 0.765, 0.7], ['Resultado', 0.858, 1.01, 0.872]];
const ULTIMO = 0.875, AVALIA = [0.888, 0.99];
const FILMES = { pc: { n: 190, w: 1600, h: 900, vaos: vaosPc }, cel: { n: 140, w: 720, h: 1440, vaos: vaosCel } };

const tela = $('#tela'), ctx = tela.getContext('2d', { alpha: false }), foto = $('#foto');
let filme, arquivos, prontos, larg = 0, altu = 0, vez = 0;

/** Baixa os quadros do mais espaçado para o mais fino: em poucos segundos a cena inteira já responde. */
async function carregar(nome) {
  const minha = ++vez; filme = FILMES[nome]; arquivos = new Map(); prontos?.forEach((b) => b.close?.()); prontos = new Map();
  const fila = []; for (const passo of [16, 8, 4, 2, 1]) for (let i = 0; i < filme.n; i += passo) if (!fila.includes(i)) fila.push(i);
  const puxar = async () => {
    while (fila.length && minha === vez) {
      const i = fila.shift();
      try { const r = await fetch(`img/cena/${nome}/${String(i).padStart(3, '0')}.webp`), b = r.ok && await r.blob(); if (b && minha === vez) { arquivos.set(i, b); pedir(true); } } catch { /* sem este quadro, vale o vizinho */ }
    }
  };
  // o primeiro quadro chega sozinho, para a tela não esperar pelos outros
  const resto = fila.splice(1); await puxar(); fila.push(...resto); await Promise.all(Array.from({ length: 6 }, puxar));
}

const abrindo = new Set();
/** Deixa abertos só os quadros em volta do atual; os outros ficam guardados comprimidos. */
function abrir(alvo, sentido) {
  const minha = vez; prontos.forEach((b, i) => { if (Math.abs(i - alvo) > 12) { b.close?.(); prontos.delete(i); } });
  let perto = -1; arquivos.forEach((_, i) => { if (perto < 0 || Math.abs(i - alvo) < Math.abs(perto - alvo)) perto = i; });
  for (const i of [perto, ...Array.from({ length: 7 }, (_, k) => alvo + (k + 1) * sentido), alvo - sentido]) {
    if (!arquivos.has(i) || prontos.has(i) || abrindo.has(i)) continue;
    abrindo.add(i); createImageBitmap(arquivos.get(i)).then((b) => { if (minha === vez) { prontos.set(i, b); pedir(true); } else b.close(); }).catch(() => {}).finally(() => abrindo.delete(i));
  }
}

function medir() {
  const w = tela.clientWidth, h = tela.clientHeight, nome = w < h ? 'cel' : 'pc'; if (!w || !h) return;
  larg = w; altu = h; const d = Math.min(devicePixelRatio, 2, 2600 / Math.max(w, h)); tela.width = Math.round(w * d); tela.height = Math.round(h * d); ctx.setTransform(d, 0, 0, d, 0, 0); ctx.imageSmoothingQuality = 'high';
  if (filme !== FILMES[nome]) carregar(nome);
}

let desenhado = '';
function pintar(p, sentido) {
  const alvo = Math.round(tr(p, 0, ULTIMO) * (filme.n - 1)); abrir(alvo, sentido);
  let i = -1; prontos.forEach((_, k) => { if (i < 0 || Math.abs(k - alvo) < Math.abs(i - alvo)) i = k; });
  const chave = `${i}|${p > 0.8 ? p.toFixed(4) : ''}|${foto.complete}|${larg}|${altu}`; if (chave === desenhado) return; desenhado = chave;
  // cobre a tela; o que sobra é cortado do lado do texto
  const e = Math.max(larg / filme.w, altu / filme.h), w = filme.w * e, h = filme.h * e, x = (larg - w) * (larg < altu ? 0.5 : 0.85), y = (altu - h) * (larg < altu ? 0.2 : 0.5);
  ctx.fillStyle = '#fafaf8'; ctx.fillRect(0, 0, larg, altu);
  const janela = ([a, b, c, d]) => { const l = Math.max(0, x + a * w), t = Math.max(0, y + b * h); return [l, t, Math.min(larg, x + c * w) - l, Math.min(altu, y + d * h) - t]; };
  if (filme.vaos[i] && foto.complete && foto.naturalWidth) { // a cozinha fica parada atrás; a porta é que abre a janela para ela
    const [l, t, lw, lh] = janela(filme.vaos[filme.n - 1]), s = Math.max(lw / foto.naturalWidth, lh / foto.naturalHeight) * mix(1.2, 1.07, tr(p, 0.81, 1)), fw = foto.naturalWidth * s, fh = foto.naturalHeight * s;
    ctx.save(); ctx.beginPath(); ctx.rect(...janela(filme.vaos[i])); ctx.clip(); ctx.drawImage(foto, l + (lw - fw) * 0.25, t + (lh - fh) * 0.45, fw, fh); ctx.restore();
  }
  if (i >= 0) ctx.drawImage(prontos.get(i), x, y, w, h);
}

/* ---------- Rolagem ---------- */
const palco = $('#palco'), textos = [...document.querySelectorAll('.ato')], menu = $('#passos'), cartas = [...document.querySelectorAll('.avaliacao')];
const curso = () => palco.offsetHeight - innerHeight;
ATOS.forEach(([nome, , , onde]) => { const li = document.createElement('li'), b = document.createElement('button'); b.textContent = nome; b.addEventListener('click', () => scrollTo({ top: palco.offsetTop + onde * curso(), behavior: calmo ? 'auto' : 'smooth' })); li.append(b); menu.append(li); });
const botoes = [...menu.querySelectorAll('button')];
let atual = -1, laco = 0, antes = 0, sentido = 1, deNovo = false;
const lido = () => lim((scrollY - palco.offsetTop) / curso());
/** Com menos movimento, cada ato mostra uma imagem parada; as avaliações seguem a rolagem. */
const parada = (p) => (p >= AVALIA[0] ? p : ATOS.findLast(([, a]) => p >= a - 0.04)[3]);
function marcar(p) {
  textos.forEach((t, i) => t.classList.toggle('on', p >= ATOS[i][1] && p < ATOS[i][2]));
  const i = ATOS.findLastIndex(([, a]) => p >= a - 0.05); botoes.forEach((b, k) => b.toggleAttribute('aria-current', k === i));
  const v = p < AVALIA[0] ? -1 : Math.min(cartas.length - 1, Math.floor(tr(p, ...AVALIA) * cartas.length)); cartas.forEach((c, k) => { c.classList.toggle('on', k === v); c.classList.toggle('foi', k < v); });
  $('#fixo').classList.toggle('avaliando', v >= 0);
}
function quadro(agora) {
  laco = 0; deNovo = false; const dt = lim((agora - antes) / 1000, 0.001, 0.05), quer = calmo ? parada(lido()) : lido(); antes = agora;
  if (atual < 0 || calmo) atual = quer;
  else { // segue a rolagem de perto, mas com velocidade máxima: rolar forte não pula cena
    const d = quer - atual; if (d) sentido = Math.sign(d); atual += lim(d * (1 - Math.exp(-dt * 7)), -0.36 * dt, 0.36 * dt); if (Math.abs(quer - atual) < 0.0002) atual = quer;
  }
  if (filme) pintar(atual, sentido); marcar(atual);
  if (atual !== quer || deNovo) pedir();
}
function pedir(denovo) { if (denovo === true) deNovo = true; if (!laco && !parado) laco = requestAnimationFrame(quadro); }
let parado = false;
medir(); foto.addEventListener('load', () => pedir()); addEventListener('scroll', () => pedir(), { passive: true }); addEventListener('resize', () => { medir(); desenhado = ''; pedir(); });
pedir();
if (import.meta.env.DEV) window.__cena = (p) => { parado = true; pintar(p, 1); marcar(p); return prontos.has(Math.round(tr(p, 0, ULTIMO) * (filme.n - 1))); };
