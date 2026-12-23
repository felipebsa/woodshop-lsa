// Sistema da oficina (demonstração). Tudo fica no navegador, sem servidor.
type Etapa = 'Orçamento' | 'Aprovado' | 'Corte' | 'Montagem' | 'Acabamento' | 'Instalação' | 'Entregue';
interface Pedido { id: string; cliente: string; item: string; etapa: Etapa; entrega: string; valor: number; material: number; horas: number; pago: number; tarefas: [string, boolean][] }
interface Material { id: string; nome: string; un: string; qtd: number; min: number; preco: number }
interface DoSite { id: string; nome: string; fone: string; ambiente: string; largura: string; obs: string; quando: number }
interface Linha { mat: string; qtd: number }
interface Estado { pedidos: Pedido[]; materiais: Material[]; hora: number }

const ETAPAS: Etapa[] = ['Orçamento', 'Aprovado', 'Corte', 'Montagem', 'Acabamento', 'Instalação', 'Entregue'];
const CHAVE = 'lsa-oficina-v1', CHAVE_SITE = 'lsa-pedidos';
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const esc = (v: unknown) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const reais = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daqui = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const dias = (s: string) => Math.round((new Date(`${s}T12:00`).getTime() - new Date(`${iso(new Date())}T12:00`).getTime()) / 864e5);
const data = (s: string) => new Date(`${s}T12:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '').replace(' de ', ' ');
const prazo = (p: Pedido) => {
  const n = dias(p.entrega);
  if (n < 0) return `atrasado ${plural(-n, 'dia', 'dias')}`;
  return n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`;
};
const HORA = 65;
const lucro = (p: Pedido) => p.valor - p.material - p.horas * db.hora;

function exemplo(): Estado {
  const t = (feitas: number, ...n: string[]): [string, boolean][] => n.map((x, i) => [x, i < feitas]);
  return {
    hora: HORA,
    pedidos: [
      { id: 'p1', cliente: 'Helena Prado', item: 'Cozinha em L com ilha', etapa: 'Montagem', entrega: daqui(4), valor: 38500, material: 15200, horas: 120, pago: 19250, tarefas: t(3, 'Conferir medida no local', 'Comprar ferragens', 'Cortar chapas', 'Montar caixas', 'Regular portas') },
      { id: 'p2', cliente: 'Caio Furtado', item: 'Guarda-roupa 2,60 m', etapa: 'Acabamento', entrega: daqui(-2), valor: 14800, material: 5900, horas: 52, pago: 7400, tarefas: t(3, 'Cortar chapas', 'Fitar bordas', 'Montar', 'Aplicar verniz', 'Embalar') },
      { id: 'p3', cliente: 'Clínica Arco', item: 'Balcão de recepção', etapa: 'Instalação', entrega: daqui(1), valor: 11200, material: 4300, horas: 38, pago: 8400, tarefas: t(3, 'Cortar', 'Montar', 'Laquear', 'Instalar no local') },
      { id: 'p4', cliente: 'Renata Lobo', item: 'Estante com escrivaninha', etapa: 'Corte', entrega: daqui(13), valor: 16900, material: 6700, horas: 64, pago: 8450, tarefas: t(1, 'Plano de corte', 'Cortar chapas', 'Fitar bordas') },
      { id: 'p5', cliente: 'Otávio Reis', item: 'Aparador 1,80 m', etapa: 'Corte', entrega: daqui(9), valor: 6400, material: 2100, horas: 26, pago: 3200, tarefas: t(0, 'Cortar', 'Montar gavetas', 'Instalar pés') },
      { id: 'p6', cliente: 'Café Miúdo', item: 'Banquetas e mesa coletiva', etapa: 'Aprovado', entrega: daqui(20), valor: 9800, material: 3600, horas: 44, pago: 0, tarefas: t(0, 'Receber entrada', 'Comprar madeira') },
      { id: 'p7', cliente: 'Sônia Alencar', item: 'Painel de TV ripado', etapa: 'Orçamento', entrega: daqui(25), valor: 7300, material: 2600, horas: 28, pago: 0, tarefas: t(0, 'Enviar proposta') },
      { id: 'p8', cliente: 'Davi Porto', item: 'Gabinete de banheiro', etapa: 'Entregue', entrega: daqui(-9), valor: 4200, material: 1500, horas: 16, pago: 4200, tarefas: t(2, 'Montar', 'Instalar') },
    ],
    materiais: [
      { id: 'm1', nome: 'MDF freijó 18 mm', un: 'chapa', qtd: 9, min: 6, preco: 389 },
      { id: 'm2', nome: 'MDF branco 15 mm', un: 'chapa', qtd: 3, min: 5, preco: 219 },
      { id: 'm3', nome: 'Compensado naval 15 mm', un: 'chapa', qtd: 4, min: 3, preco: 268 },
      { id: 'm4', nome: 'Fita de borda freijó', un: 'rolo', qtd: 2, min: 2, preco: 84 },
      { id: 'm5', nome: 'Dobradiça com amortecedor', un: 'par', qtd: 14, min: 20, preco: 23 },
      { id: 'm6', nome: 'Corrediça telescópica 45 cm', un: 'par', qtd: 18, min: 10, preco: 41 },
      { id: 'm7', nome: 'Puxador de latão', un: 'peça', qtd: 22, min: 12, preco: 36 },
      { id: 'm8', nome: 'Verniz fosco', un: 'litro', qtd: 5, min: 4, preco: 72 },
    ],
  };
}
let guarda = true;
const ler = <T>(k: string, padrao: () => T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : padrao(); } catch { guarda = false; return padrao(); } };
const gravar = () => { if (guarda) try { localStorage.setItem(CHAVE, JSON.stringify(db)); localStorage.setItem(CHAVE_SITE, JSON.stringify(doSite)); } catch { guarda = false; } };
let db = ler<Estado>(CHAVE, exemplo);
let doSite = ler<DoSite[]>(CHAVE_SITE, () => []);

const novoOrc = () => ({ cliente: '', item: '', entrega: daqui(30), linhas: [{ mat: 'm1', qtd: 6 }, { mat: 'm5', qtd: 8 }] as Linha[], horas: 32, margem: 35, origem: '' });
let orc = novoOrc();
let vista = 'hoje', aberto = '';

const abertos = () => db.pedidos.filter((p) => p.etapa !== 'Entregue' && p.etapa !== 'Orçamento');
const porData = (a: Pedido, b: Pedido) => a.entrega.localeCompare(b.entrega);
const selo = (p: Pedido) => `<span class="selo ${dias(p.entrega) < 0 ? 'ruim' : dias(p.entrega) <= 2 ? 'perto' : ''}">${prazo(p)}</span>`;

function hoje() {
  const a = abertos().sort(porData), atras = a.filter((p) => dias(p.entrega) < 0), sem = a.filter((p) => dias(p.entrega) >= 0 && dias(p.entrega) <= 7);
  const rec = a.filter((p) => p.valor > p.pago), total = rec.reduce((s, p) => s + p.valor - p.pago, 0), falta = db.materiais.filter((m) => m.qtd < m.min);
  const frase = `${plural(sem.length, 'entrega', 'entregas')} nos próximos 7 dias${atras.length ? ` e ${plural(atras.length, 'pedido atrasado', 'pedidos atrasados')}` : ''}`;
  return `<h1>${frase}</h1>
  ${doSite.length ? `<section class="novos"><h2>${plural(doSite.length, 'pedido novo', 'pedidos novos')} pelo site</h2>${doSite.map((s) => `<div class="linha"><div><b>${esc(s.nome)}</b><span>${esc(s.ambiente)}, ${esc(s.largura)}. ${esc(s.fone)}</span>${s.obs ? `<span>“${esc(s.obs)}”</span>` : ''}</div><button class="bt" data-orcar="${esc(s.id)}">Fazer orçamento</button></div>`).join('')}</section>` : ''}
  <div class="duas"><section><h2>Entregas</h2>${a.map((p) => `<button class="linha" data-abrir="${p.id}"><span class="dia">${data(p.entrega)}</span><span class="cresce"><b>${esc(p.cliente)}</b><span>${esc(p.item)}, em ${p.etapa.toLowerCase()}</span></span>${selo(p)}</button>`).join('') || '<p class="vazio">Nenhum pedido em produção.</p>'}</section>
  <div><section><h2>A receber <strong>${reais(total)}</strong></h2>${rec.map((p) => `<button class="linha" data-abrir="${p.id}"><span class="cresce"><b>${esc(p.cliente)}</b><span class="barra" aria-hidden="true"><i style="width:${(p.pago / p.valor) * 100}%"></i></span></span><span class="num">${reais(p.valor - p.pago)}</span></button>`).join('') || '<p class="vazio">Tudo recebido.</p>'}</section>
  <section><h2>Comprar</h2>${falta.map((m) => `<div class="linha"><span class="cresce"><b>${esc(m.nome)}</b><span>Tem ${m.qtd}, o mínimo é ${m.min}</span></span><button class="bt sec" data-repor="${m.id}">Marcar comprado</button></div>`).join('') || '<p class="vazio">Estoque acima do mínimo.</p>'}</section></div></div>`;
}
function producao() {
  return `<h1>Produção</h1><p class="dica">Arraste o pedido de etapa ou toque nele para abrir.</p><div class="quadro" tabindex="0" aria-label="Quadro de produção">${ETAPAS.map((e) => {
    const l = db.pedidos.filter((p) => p.etapa === e).sort(porData);
    return `<section data-etapa="${e}"><h2>${e} <small>${l.length}</small></h2>${l.map((p) => `<button class="ficha" draggable="true" data-abrir="${p.id}"><b>${esc(p.cliente)}</b><span>${esc(p.item)}</span><span class="pe"><span class="num">${reais(p.valor)}</span>${e === 'Entregue' ? '' : selo(p)}</span></button>`).join('') || '<p class="vazio">Vazio</p>'}</section>`;
  }).join('')}</div>`;
}
const conta = () => {
  const mat = orc.linhas.reduce((s, l) => s + (db.materiais.find((m) => m.id === l.mat)?.preco ?? 0) * l.qtd, 0), mao = orc.horas * db.hora;
  return { mat, mao, preco: Math.round((mat + mao) / (1 - orc.margem / 100) / 10) * 10 };
};
function resumo() {
  const c = conta(), parte = (n: number) => (c.preco ? (n / c.preco) * 100 : 0), sobra = c.preco - c.mat - c.mao;
  return `<p>Preço sugerido</p><p class="preco">${reais(c.preco)}</p><div class="fatias" aria-hidden="true"><i class="f1" style="width:${parte(c.mat)}%"></i><i class="f2" style="width:${parte(c.mao)}%"></i><i class="f3" style="width:${parte(sobra)}%"></i></div>
  <dl><div><dt><i class="f1"></i>Material</dt><dd>${reais(c.mat)}</dd></div><div><dt><i class="f2"></i>Mão de obra</dt><dd>${reais(c.mao)}</dd></div><div><dt><i class="f3"></i>Lucro</dt><dd>${reais(sobra)}</dd></div></dl>`;
}
function orcamento() {
  return `<h1>Novo orçamento</h1><form id="orc" class="duas orc" novalidate><div>
  <div class="campos"><label>Cliente<input id="o-cliente" value="${esc(orc.cliente)}" autocomplete="off"></label><label>Móvel<input id="o-item" value="${esc(orc.item)}" placeholder="Ex.: Armário de cozinha" autocomplete="off"></label><label>Entrega<input id="o-entrega" type="date" value="${orc.entrega}"></label></div>
  <h2>Material</h2><div id="linhas">${orc.linhas.map((l, i) => `<div class="mat"><select data-lm="${i}" aria-label="Material">${db.materiais.map((m) => `<option value="${m.id}" ${m.id === l.mat ? 'selected' : ''}>${esc(m.nome)}</option>`).join('')}</select><input type="number" min="0" inputmode="numeric" data-lq="${i}" value="${l.qtd}" aria-label="Quantidade"><button type="button" class="tira" data-tira="${i}" aria-label="Tirar material"><svg viewBox="0 0 20 20"><path d="M5 5l10 10M15 5L5 15"/></svg></button></div>`).join('')}</div>
  <button type="button" class="bt sec" id="mais">Adicionar material</button>
  <h2>Trabalho e lucro</h2><label class="faixa" for="o-horas"><span>Horas de oficina</span><output>${orc.horas} h</output></label><input type="range" id="o-horas" min="4" max="200" step="2" value="${orc.horas}"><label class="faixa" for="o-margem"><span>Margem de lucro</span><output>${orc.margem}%</output></label><input type="range" id="o-margem" min="5" max="60" value="${orc.margem}">
  </div><aside class="total"><div id="resumo" aria-live="polite">${resumo()}</div><p id="o-erro" class="erro" hidden></p><button class="bt claro">Salvar orçamento</button></aside></form>`;
}
function estoque() {
  return `<h1>Materiais</h1><div class="rolagem"><table><thead><tr><th>Material</th><th class="num">Preço</th><th>Em estoque</th><th class="num opc">Mínimo</th></tr></thead><tbody>${db.materiais.map((m) => `<tr class="${m.qtd < m.min ? 'baixo' : ''}"><td><b>${esc(m.nome)}</b>${m.qtd < m.min ? '<span>Abaixo do mínimo</span>' : ''}</td><td class="num">${reais(m.preco)}</td><td><span class="passo"><button data-menos="${m.id}" aria-label="Tirar um de ${esc(m.nome)}">−</button><output>${m.qtd}</output><button data-mais="${m.id}" aria-label="Somar um em ${esc(m.nome)}">+</button><em>${esc(m.un)}</em></span></td><td class="num opc">${m.min}</td></tr>`).join('')}</tbody></table></div>`;
}
function detalhe() {
  const el = $('#lado'), p = db.pedidos.find((x) => x.id === aberto);
  el.classList.toggle('on', !!p); el.inert = !p;
  if (!p) return;
  const i = ETAPAS.indexOf(p.etapa), falta = p.valor - p.pago;
  el.innerHTML = `<div class="topo"><div><h2>${esc(p.item)}</h2><p>${esc(p.cliente)}</p></div><button class="tira" data-fechar aria-label="Fechar"><svg viewBox="0 0 20 20"><path d="M5 5l10 10M15 5L5 15"/></svg></button></div>
  <label class="etapa">Etapa<select id="d-etapa">${ETAPAS.map((e) => `<option ${e === p.etapa ? 'selected' : ''}>${e}</option>`).join('')}</select></label>
  ${i < ETAPAS.length - 1 ? `<button class="bt" data-avancar>Passar para ${ETAPAS[i + 1].toLowerCase()}</button>` : ''}
  <p class="ent">Entrega em <b>${data(p.entrega)}</b> ${p.etapa === 'Entregue' ? '' : selo(p)}</p>
  <h3>Tarefas</h3>${p.tarefas.map(([n, ok], k) => `<label class="tarefa"><input type="checkbox" data-tar="${k}" ${ok ? 'checked' : ''}><span>${esc(n)}</span></label>`).join('')}
  <h3>Dinheiro</h3><dl><div><dt>Valor combinado</dt><dd>${reais(p.valor)}</dd></div><div><dt>Já recebido</dt><dd>${reais(p.pago)}</dd></div><div><dt>Material</dt><dd>${reais(p.material)}</dd></div><div><dt>Mão de obra (${p.horas} h)</dt><dd>${reais(p.horas * db.hora)}</dd></div><div class="fim"><dt>Lucro previsto</dt><dd>${reais(lucro(p))}</dd></div></dl>
  ${falta > 0 && i > 0 ? `<button class="bt sec" data-receber>Registrar ${reais(falta)} recebidos</button>` : ''}`;
}
const TELAS: Record<string, () => string> = { hoje, producao, orcamento, materiais: estoque };
function pintar(foco = false) {
  const q = document.querySelector('.quadro')?.scrollLeft ?? 0;
  $('#tela').innerHTML = TELAS[vista]();
  if (q) { const n = document.querySelector('.quadro'); if (n) n.scrollLeft = q; }
  document.querySelectorAll<HTMLAnchorElement>('[data-vista]').forEach((a) => a.toggleAttribute('aria-current', a.dataset.vista === vista));
  detalhe(); gravar();
  if (foco) $('#tela').focus({ preventScroll: true });
}
let tempo = 0;
function avisar(t: string) { const a = $('#aviso'); a.textContent = t; a.classList.add('on'); clearTimeout(tempo); tempo = window.setTimeout(() => a.classList.remove('on'), 3200); }
function mover(id: string, e: Etapa) {
  const p = db.pedidos.find((x) => x.id === id);
  if (!p || p.etapa === e) return;
  p.etapa = e; pintar(); avisar(`${p.item}: ${e.toLowerCase()}`);
}
function ir(v: string) { vista = TELAS[v] ? v : 'hoje'; aberto = ''; pintar(true); scrollTo(0, 0); }

document.addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLElement>('button,a'); if (!b) return;
  const d = b.dataset, mat = (id?: string) => db.materiais.find((m) => m.id === id)!;
  const p = db.pedidos.find((x) => x.id === aberto);
  if (d.abrir) { aberto = d.abrir; detalhe(); $('#lado').querySelector<HTMLElement>('select')?.focus(); }
  else if ('fechar' in d) { const id = aberto; aberto = ''; detalhe(); document.querySelector<HTMLElement>(`[data-abrir="${id}"]`)?.focus(); }
  else if ('avancar' in d && p) mover(p.id, ETAPAS[ETAPAS.indexOf(p.etapa) + 1]);
  else if ('receber' in d && p) { p.pago = p.valor; pintar(); avisar(`Pagamento de ${p.cliente} registrado`); }
  else if (d.repor) { const m = mat(d.repor); m.qtd = m.min * 2; pintar(); avisar(`${m.nome}: ${m.qtd} em estoque`); }
  else if (d.mais || d.menos) { const m = mat(d.mais || d.menos); m.qtd = Math.max(0, m.qtd + (d.mais ? 1 : -1)); pintar(); document.querySelector<HTMLElement>(`[data-${d.mais ? 'mais' : 'menos'}="${m.id}"]`)?.focus(); }
  else if (d.tira) { orc.linhas.splice(Number(d.tira), 1); pintar(); }
  else if (b.id === 'mais') { orc.linhas.push({ mat: db.materiais[0].id, qtd: 1 }); pintar(); }
  else if (d.orcar) {
    const s = doSite.find((x) => x.id === d.orcar); if (!s) return;
    orc = { ...novoOrc(), cliente: s.nome, item: `${s.ambiente}, ${s.largura}`, origem: s.id };
    if (location.hash === '#orcamento') ir('orcamento'); else location.hash = 'orcamento';
  } else if (b.id === 'zerar') {
    confirmar('Restaurar os dados de exemplo?', 'O que foi mudado neste aparelho será apagado, e os pedidos vindos do site também.', 'Restaurar', () => { db = exemplo(); doSite = []; orc = novoOrc(); aberto = ''; pintar(); avisar('Dados de exemplo de volta'); });
  } else if (b.id === 'sair') {
    confirmar('Sair do sistema da LSA?', 'Você volta para o site. Pedidos e tarefas continuam salvos neste aparelho.', 'Sair', () => { location.href = 'index.html'; });
  }
});
document.addEventListener('input', (ev) => {
  const t = ev.target as HTMLInputElement, d = t.dataset;
  if (d.lm) orc.linhas[Number(d.lm)].mat = t.value;
  else if (d.lq) orc.linhas[Number(d.lq)].qtd = Math.max(0, Number(t.value) || 0);
  else if (t.id === 'o-horas') { orc.horas = Number(t.value); t.previousElementSibling!.querySelector('output')!.textContent = `${t.value} h`; }
  else if (t.id === 'o-margem') { orc.margem = Number(t.value); t.previousElementSibling!.querySelector('output')!.textContent = `${t.value}%`; }
  else if (t.id === 'o-cliente') orc.cliente = t.value;
  else if (t.id === 'o-item') orc.item = t.value;
  else if (t.id === 'o-entrega') { if (t.value) orc.entrega = t.value; }
  else return;
  $('#resumo').innerHTML = resumo();
});
document.addEventListener('change', (ev) => {
  const t = ev.target as HTMLInputElement, p = db.pedidos.find((x) => x.id === aberto);
  if (!p) return;
  if (t.id === 'd-etapa') { mover(p.id, t.value as Etapa); $('#d-etapa').focus(); }
  else if (t.dataset.tar) { p.tarefas[Number(t.dataset.tar)][1] = t.checked; gravar(); }
});
document.addEventListener('submit', (ev) => {
  if ((ev.target as HTMLElement).closest('dialog')) return; // a caixa de confirmação se resolve sozinha
  ev.preventDefault();
  const erro = $('#o-erro'), falta = !orc.cliente.trim() ? ['o-cliente', 'Falta o nome do cliente.'] : !orc.item.trim() ? ['o-item', 'Falta dizer qual é o móvel.'] : null;
  if (falta) { erro.textContent = falta[1]; erro.hidden = false; $(`#${falta[0]}`).focus(); return; }
  const c = conta();
  db.pedidos.push({ id: `p${Date.now()}`, cliente: orc.cliente.trim(), item: orc.item.trim(), etapa: 'Orçamento', entrega: orc.entrega, valor: c.preco, material: c.mat, horas: orc.horas, pago: 0, tarefas: [['Enviar proposta', false], ['Receber entrada', false]] });
  doSite = doSite.filter((s) => s.id !== orc.origem);
  orc = novoOrc(); gravar(); location.hash = 'producao'; avisar('Orçamento salvo na produção');
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && aberto) $('[data-fechar]').click(); });
document.addEventListener('dragstart', (e) => { const f = (e.target as HTMLElement).closest<HTMLElement>('.ficha'); if (f) e.dataTransfer!.setData('text/plain', f.dataset.abrir!); });
document.addEventListener('dragover', (e) => { const s = (e.target as HTMLElement).closest('[data-etapa]'); document.querySelectorAll('.alvo').forEach((x) => x !== s && x.classList.remove('alvo')); if (s) { e.preventDefault(); s.classList.add('alvo'); } });
document.addEventListener('drop', (e) => { const s = (e.target as HTMLElement).closest<HTMLElement>('[data-etapa]'); if (s) { e.preventDefault(); mover(e.dataTransfer!.getData('text/plain'), s.dataset.etapa as Etapa); } });
document.addEventListener('dragend', () => document.querySelectorAll('.alvo').forEach((x) => x.classList.remove('alvo')));
addEventListener('hashchange', () => ir(location.hash.slice(1)));
vista = TELAS[location.hash.slice(1)] ? location.hash.slice(1) : 'hoje';
pintar();

/* ---------- Confirmação e aparência ---------- */
/** Pergunta antes de fazer algo que a pessoa pode ter clicado sem querer. O foco começa em Cancelar. */
function confirmar(titulo: string, texto: string, acao: string, fazer: () => void) {
  const d = document.querySelector<HTMLDialogElement>('#confirma')!;
  d.querySelector('h2')!.textContent = titulo; d.querySelector('p')!.textContent = texto; d.querySelector('[value=sim]')!.textContent = acao;
  d.returnValue = ''; d.onclose = () => { if (d.returnValue === 'sim') fazer(); }; d.showModal();
}
const raiz = document.documentElement, botaoTema = document.querySelector<HTMLButtonElement>('#tema')!;
function nomearTema() {
  const escuro = raiz.dataset.tema === 'escuro';
  botaoTema.querySelector('span')!.textContent = escuro ? 'Modo claro' : 'Modo escuro';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', escuro ? '#141c37' : '#1d2b63');
}
botaoTema.addEventListener('click', () => {
  raiz.dataset.tema = raiz.dataset.tema === 'escuro' ? 'claro' : 'escuro'; nomearTema();
  try { localStorage.setItem('lsa-tema', raiz.dataset.tema); } catch { /* sem armazenamento, vale só nesta visita */ }
});
nomearTema();
