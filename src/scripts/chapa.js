// A mesma chapa do começo ao fim: as peças cortadas aqui são as que montam o armário.
// Medidas em metros. p vai de 0 (topo) a 1 (fim da cena) e decide tudo: nada depende do tempo.
import * as T from 'three';

const $ = (s) => document.querySelector(s), calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
const tr = (p, a, b) => lim((p - a) / (b - a)), suave = (x) => x * x * x * (x * (x * 6 - 15) + 10);
const V = (x, y, z) => new T.Vector3(x, y, z);

/* ---------- Atos: onde cada texto aparece e para onde o menu leva ---------- */
const ATOS = [['Chapa', 0, 0.13, 0], ['Corte', 0.15, 0.33, 0.24], ['Fita', 0.35, 0.53, 0.45], ['Entrega', 0.56, 0.76, 0.68], ['Montagem', 0.82, 0.94, 0.88], ['Pronto', 0.955, 1.01, 1]];

/* ---------- Plano de corte: chapa de 2,75 x 1,84 m, 18 mm ---------- */
const CX = 2.75, CY = 1.84, E = 0.018;
// x, y, comprimento, largura, tipo
const PLANO = [
  [0, 0, 1.8, 0.42, 'ladoE'], [0, 0.43, 1.8, 0.42, 'ladoD'], [0, 0.86, 1.69, 0.475, 'portaE'], [0, 1.345, 1.69, 0.475, 'portaD'],
  [1.81, 0, 0.92, 0.4, 'base'], [1.81, 0.41, 0.92, 0.4, 'topo'], [1.81, 0.82, 0.92, 0.4, 'prat1'], [1.81, 1.23, 0.92, 0.4, 'prat2'], [1.81, 1.64, 0.92, 0.1, 'rodape'],
];
// caminho da serra: [x1, y1, x2, y2]
const CORTES = [[1.805, 0, 1.805, CY], [1.805, 1.34, 0, 1.34], [0, 0.855, 1.805, 0.855], [1.805, 0.425, 0, 0.425], [1.695, 0.855, 1.695, CY], [1.805, 1.745, CX, 1.745], [CX, 1.635, 1.805, 1.635], [1.805, 1.225, CX, 1.225], [CX, 0.815, 1.805, 0.815], [1.805, 0.405, CX, 0.405]];

/* ---------- Cena ---------- */
const tela = $('#tela');
let gl;
try { gl = new T.WebGLRenderer({ canvas: tela, antialias: true, powerPreference: 'high-performance' }); } catch { /* sem 3D: ficam os textos sobre o fundo */ }

function montar() {
  const cel = innerWidth < 800;
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap;
  gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.12;
  const cena = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, 0.1, 60);
  const NOITE = new T.Color('#0d1430'), SALA = new T.Color('#e4ddd1');
  cena.background = NOITE.clone(); cena.fog = new T.Fog(NOITE.clone(), 9, 24);

  // Estúdio desenhado em código: painéis de luz que só aparecem nos reflexos.
  const est = new T.Scene(); est.background = new T.Color('#1a2140');
  for (const [x, y, z, w, h, c, f] of [[0, 6, 0, 8, 8, '#fff3e2', 5], [-7, 2, 3, 3, 6, '#ffb27a', 4], [7, 3, 2, 3, 7, '#9db4ff', 3], [0, 2, 8, 7, 2, '#ffffff', 2]]) {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(f), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); est.add(m);
  }
  const pm = new T.PMREMGenerator(gl); cena.environment = pm.fromScene(est, 0.05).texture; cena.environmentIntensity = 0.5; pm.dispose();

  const sol = new T.DirectionalLight('#ffe9cf', 3.1); sol.castShadow = true; sol.shadow.mapSize.setScalar(cel ? 1024 : 2048); sol.shadow.radius = 5; sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.02;
  Object.assign(sol.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: 0.5, far: 18 });
  const borda = new T.DirectionalLight('#7f9bff', 0.7); cena.add(sol, sol.target, borda, borda.target);

  const mat = (cor, r = 0.6, m = 0, x = {}) => new T.MeshStandardMaterial({ color: cor, roughness: r, metalness: m, ...x });
  const caixa = (pai, w, h, d, x, y, z, m, sombra = true) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = sombra; o.receiveShadow = true; pai.add(o); return o; };
  const rolo = (pai, r, l, x, y, z, m, eixo = 'z') => { const o = new T.Mesh(new T.CylinderGeometry(r, r, l, 36), m); if (eixo === 'z') o.rotation.x = Math.PI / 2; if (eixo === 'x') o.rotation.z = Math.PI / 2; const g = new T.Group(); g.add(o); g.position.set(x, y, z); o.castShadow = true; pai.add(g); return g; };
  const grafite = mat('#2a3150', 0.45, 0.6), escuro = mat('#151b33', 0.6, 0.4), aco = mat('#b9c1d6', 0.28, 0.9), laranja = mat('#f5842b', 0.42), branco = mat('#f3f1ec', 0.42), preto = mat('#0b0d14', 0.75);

  // Madeira desenhada num canvas. O veio corre no comprimento da chapa e continua de uma peça para a outra.
  const madeira = (() => {
    const c = document.createElement('canvas'), L = cel ? 1024 : 2048, A = Math.round(L * CY / CX), x = c.getContext('2d'); c.width = L; c.height = A;
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    x.fillStyle = '#c39768'; x.fillRect(0, 0, L, A);
    for (let i = 0; i < 26; i++) { const y = r() * A, h = A * (0.02 + r() * 0.09), g = x.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(120,76,38,0)'); g.addColorStop(0.5, `rgba(${r() > 0.5 ? '118,74,38' : '226,186,138'},${0.1 + r() * 0.14})`); g.addColorStop(1, 'rgba(120,76,38,0)'); x.fillStyle = g; x.fillRect(0, y, L, h); }
    for (let i = 0; i < 420; i++) {
      const y = r() * A, f = 1 + r() * 2.2, a = A * (0.002 + r() * 0.011), k = r() * 6.3;
      x.strokeStyle = `rgba(${r() > 0.25 ? '92,54,26' : '236,202,158'},${0.05 + r() * 0.17})`; x.lineWidth = L / 2048 * (0.7 + r() * 2.4); x.beginPath();
      for (let j = 0; j <= 40; j++) { const u = j / 40; x.lineTo(u * L, y + Math.sin(u * 6.3 * f + k) * a + Math.sin(u * 17 + k) * a * 0.25); } x.stroke();
    }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
  })();
  const face = mat('#ffffff', 0.55, 0, { map: madeira }), crua = mat('#6f4526', 0.95), fitada = mat('#d3a878', 0.5);

  /** Caixa cujas faces grandes mostram o pedaço certo da chapa. */
  function peca(x, y, w, h) {
    const g = new T.BoxGeometry(w, h, E), uv = g.attributes.uv, pos = g.attributes.position;
    for (let i = 16; i < 24; i++) uv.setXY(i, (x + w / 2 + pos.getX(i)) / CX, (y + h / 2 + pos.getY(i)) / CY);
    const m = new T.Mesh(g, [crua, crua, crua, crua, face, face]); m.castShadow = m.receiveShadow = true; return m;
  }
  const chapa = peca(0, 0, CX, CY); cena.add(chapa);

  /* chão */
  const chaoM = mat('#0f1636', 0.95), chao = new T.Mesh(new T.PlaneGeometry(140, 60), chaoM); chao.rotation.x = -Math.PI / 2; chao.position.x = 30; chao.receiveShadow = true; cena.add(chao);

  /* ---------- Estação 1: corte ---------- */
  const MESA = 0.9, corte = new T.Group(); cena.add(corte);
  caixa(corte, 3.3, 0.12, 2.3, 0, MESA - 0.075, 0, grafite); caixa(corte, 3.0, 0.5, 1.9, 0, 0.52, 0, escuro);
  for (const x of [-1.45, 1.45]) for (const z of [-0.95, 0.95]) caixa(corte, 0.16, 0.78, 0.16, x, 0.39, z, grafite);
  for (const z of [-1.17, 1.17]) caixa(corte, 3.5, 0.07, 0.07, 0, MESA, z, aco);
  const portico = new T.Group(); corte.add(portico);
  for (const z of [-1.2, 1.2]) caixa(portico, 0.26, 0.62, 0.1, 0.1, MESA + 0.3, z, laranja);
  caixa(portico, 0.2, 0.24, 2.5, 0.12, MESA + 0.55, 0, grafite); caixa(portico, 0.03, 0.05, 2.3, 0.005, MESA + 0.55, 0, aco);
  const cabeca = new T.Group(); portico.add(cabeca);
  caixa(cabeca, 0.16, 0.36, 0.2, -0.05, MESA + 0.5, 0, grafite); rolo(cabeca, 0.055, 0.24, -0.05, MESA + 0.25, 0, aco, 'y'); rolo(cabeca, 0.014, 0.16, -0.05, MESA + 0.08, 0, aco, 'y');
  const brasa = new T.PointLight('#ff9b45', 0, 2.2, 1.8); cabeca.add(brasa); brasa.position.set(-0.05, MESA + 0.1, 0);
  const riscoM = new T.MeshBasicMaterial({ color: '#24130a' });
  const riscos = CORTES.map(() => { const r = new T.Mesh(new T.PlaneGeometry(1, 0.009), riscoM); r.rotation.x = -Math.PI / 2; corte.add(r); return r; });
  // pó de serra: a posição sai da conta, então rolar para trás também funciona
  const NP = cel ? 90 : 200, poG = new T.BufferGeometry(), poV = new Float32Array(NP * 3); poG.setAttribute('position', new T.BufferAttribute(poV, 3));
  const po = new T.Points(poG, new T.PointsMaterial({ color: '#f0c592', size: 0.013, transparent: true, opacity: 0.9 })); po.frustumCulled = false; corte.add(po);
  // trajeto com os deslocamentos no alto entre um corte e outro
  const trajeto = []; let total = 0, ant = null;
  CORTES.forEach((c, i) => { if (ant) { const d = Math.hypot(c[0] - ant[0], c[1] - ant[1]) * 0.45; if (d > 0.001) { trajeto.push({ a: ant, b: [c[0], c[1]], de: total, ate: total += d }); } } const d = Math.hypot(c[2] - c[0], c[3] - c[1]); trajeto.push({ i, a: [c[0], c[1]], b: [c[2], c[3]], de: total, ate: total += d }); ant = [c[2], c[3]]; });
  const naMesa = (x, y) => [x - CX / 2, -(y - CY / 2)];

  /* ---------- Estação 2: coladeira de borda ---------- */
  const FX = 7, fita = new T.Group(); fita.position.x = FX; cena.add(fita);
  // gabinete branco comprido, trilhos amarelos e mangueiras azuis, como a coladeira da LSA
  const amarelo = mat('#f4c51c', 0.45), gab = mat('#eceef0', 0.5), azul = mat('#1f6fd1', 0.4), vermelho = mat('#d8361f', 0.45);
  caixa(fita, 4.4, 0.66, 0.56, 0, 0.5, -0.04, gab); caixa(fita, 4.2, 0.17, 0.44, 0, 0.085, -0.04, escuro);
  caixa(fita, 5.0, 0.06, 0.05, 0, 0.835, 0.27, amarelo); caixa(fita, 5.0, 0.05, 0.5, 0, 0.825, 0, grafite);
  for (const x of [-1.1, 0, 1.1]) caixa(fita, 0.008, 0.5, 0.002, x, 0.5, 0.241, grafite, false);
  for (let i = -8; i <= 8; i++) rolo(fita, 0.026, 0.46, i * 0.29, 0.862, 0, aco);
  caixa(fita, 3.0, 0.62, 0.62, 0.95, 1.36, -0.2, gab); caixa(fita, 3.0, 0.07, 0.05, 0.95, 1.03, 0.1, amarelo); caixa(fita, 3.0, 0.24, 0.3, 0.95, 1.0, -0.36, gab);
  caixa(fita, 0.01, 0.16, 0.12, -0.556, 1.54, -0.02, amarelo); caixa(fita, 0.1, 0.13, 0.12, -0.6, 1.5, -0.2, vermelho); caixa(fita, 0.05, 0.3, 0.05, -0.67, 1.42, -0.2, preto).rotation.x = 0.5; rolo(fita, 0.024, 0.13, -0.73, 1.3, -0.27, preto, 'x');
  rolo(fita, 0.03, 0.22, -0.6, 1.2, 0.0, aco, 'y'); caixa(fita, 0.06, 0.1, 0.07, -0.6, 1.33, 0, azul);
  for (const d of [0, 0.05]) { const t = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([V(-0.6, 1.36, d), V(-0.72, 1.5, d + 0.02), V(-0.78, 1.3, -0.3 - d), V(-0.7, 0.9, -0.42), V(-0.8, 0.3, -0.45)]), 40, 0.011, 8), azul); t.castShadow = true; fita.add(t); }
  const bobina = new T.Group(); bobina.position.set(-0.42, 1.78, 0.36); fita.add(bobina);
  rolo(bobina, 0.36, 0.045, 0, 0, 0, fitada); rolo(bobina, 0.13, 0.06, 0, 0, 0, grafite); for (let i = 0; i < 3; i++) { const b = caixa(bobina, 0.68, 0.025, 0.012, 0, 0, 0.03, crua); b.rotation.z = i * Math.PI / 3; }
  caixa(fita, 0.05, 0.05, 0.5, -0.42, 1.78, 0.1, grafite); caixa(fita, 0.18, 0.05, 0.05, -0.5, 1.62, -0.12, grafite);
  const desce = caixa(fita, 0.004, 0.84, 0.03, -0.06, 1.34, 0.36, fitada); desce.rotation.z = 0.02;
  const pressao = [0.02, 0.2, 0.38].map((x) => rolo(fita, 0.06, 0.12, x, 0.91, 0.36, x < 0.1 ? laranja : aco, 'y'));
  const quente = new T.PointLight('#ff9b45', 1.6, 2.4, 1.8); quente.position.set(0, 1.05, 0.7); fita.add(quente);

  /* ---------- Estação 3: caminhonete prata ---------- */
  const KX = 15.2, cam3 = new T.Group(); cam3.position.x = KX; cena.add(cam3);
  const PISO = 0.77, PORTA = 3.02, prata = mat('#aeb6c2', 0.27, 0.72, { envMapIntensity: 1.9 }), vidroM = mat('#10182f', 0.08, 0.4, { side: T.DoubleSide });
  const contorno = (pts) => { const f = new T.Shape(); pts.forEach(([t, ...v]) => (t === 'a' ? f.absarc(v[0], 0.4, 0.45, Math.PI, 0, true) : t === 'q' ? f.quadraticCurveTo(...v) : f[t === 'm' ? 'moveTo' : 'lineTo'](...v))); f.closePath(); return f; };
  const chapaLata = (pts, larg, z, b = 0.03) => { const m = new T.Mesh(new T.ExtrudeGeometry(contorno(pts), { depth: larg - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 4, curveSegments: 24 }), prata); m.position.z = z - larg / 2 + b; m.castShadow = m.receiveShadow = true; cam3.add(m); return m; };
  // caçamba aberta: dois lados, fundo e a tampa que fecha
  for (const z of [-0.87, 0.87]) chapaLata([['m', 0.05, 0.45], ['l', 0.52, 0.45], ['a', 1], ['l', 1.96, 0.45], ['l', 1.96, 1.17], ['l', 0.03, 1.17]], 0.1, z);
  caixa(cam3, 2.0, 0.05, 1.7, 1, PISO - 0.025, 0, escuro); caixa(cam3, 0.05, 0.48, 1.7, 1.98, 0.98, 0, prata);
  for (const z of [-0.87, 0.87]) caixa(cam3, 1.94, 0.025, 0.11, 1, 1.21, z, preto);
  const tampa = new T.Group(); tampa.position.set(0.02, PISO - 0.03, 0); caixa(tampa, 0.06, 0.45, 1.62, 0, 0.225, 0, prata); caixa(tampa, 0.02, 0.06, 0.24, -0.035, 0.34, 0, preto); cam3.add(tampa);
  // frente e cabine
  chapaLata([['m', 2.05, 0.45], ['l', 3.73, 0.45], ['a', 4.18], ['l', 5.02, 0.45], ['q', 5.12, 0.45, 5.13, 0.56], ['l', 5.13, 0.84], ['q', 5.12, 0.99, 4.96, 1.03], ['l', 4.05, 1.17], ['l', 2.05, 1.17]], 1.84, 0);
  chapaLata([['m', 2.08, 1.16], ['l', 4.0, 1.16], ['l', 3.32, 1.7], ['q', 3.24, 1.76, 3.12, 1.76], ['l', 2.42, 1.76], ['q', 2.27, 1.76, 2.23, 1.66]], 1.56, 0, 0.05);
  for (const z of [-0.784, 0.784]) for (const j of [[[2.27, 1.24], [2.8, 1.24], [2.8, 1.67], [2.38, 1.67]], [[2.88, 1.24], [3.8, 1.24], [3.28, 1.65], [2.88, 1.67]]]) { const v = new T.Mesh(new T.ShapeGeometry(contorno(j.map((q, i) => [i ? 'l' : 'm', ...q]))), vidroM); v.position.z = z; cam3.add(v); }
  const para = caixa(cam3, 0.02, 0.76, 1.42, 3.7, 1.468, 0, vidroM); para.rotation.z = 0.9;
  for (const z of [-0.925, 0.925]) {
    for (const x of [2.2, 2.84, 3.66]) caixa(cam3, 0.008, 0.62, 0.004, x, 0.86, z, preto, false);
    for (const x of [2.72, 3.5]) caixa(cam3, 0.14, 0.03, 0.025, x, 1.07, z, preto, false);
    caixa(cam3, 1.5, 0.06, 0.03, 2.92, 0.48, z, preto); caixa(cam3, 0.1, 0.14, 0.16, 3.82, 1.27, z * 1.03, preto);
  }
  for (const z of [-0.68, 0.68]) { caixa(cam3, 0.05, 0.15, 0.4, 5.14, 0.88, z, mat('#fff2d8', 0.2, 0, { emissive: '#ffe2b0', emissiveIntensity: 1.3 })); caixa(cam3, 0.03, 0.3, 0.1, 0.0, 0.98, z * 1.28, mat('#b3170f', 0.3, 0, { emissive: '#7a0b06', emissiveIntensity: 0.8 })); }
  caixa(cam3, 0.05, 0.17, 0.92, 5.15, 0.86, 0, preto); caixa(cam3, 0.14, 0.2, 1.8, 5.13, 0.53, 0, grafite); caixa(cam3, 0.14, 0.14, 1.75, -0.04, 0.52, 0, grafite); caixa(cam3, 4.6, 0.2, 1.1, 2.6, 0.5, 0, preto);
  const rodas = []; for (const x of [1, 4.18]) for (const z of [-0.8, 0.8]) { const r = rolo(cam3, 0.37, 0.24, x, 0.37, z, preto); rolo(r, 0.25, 0.25, 0, 0, 0, escuro); for (let i = 0; i < 5; i++) { const b = caixa(r, 0.055, 0.25, 0.262, 0, 0, 0, aco, false), a = i * 1.2566; b.position.set(-Math.sin(a) * 0.12, Math.cos(a) * 0.12, 0); b.rotation.z = a; } rolo(r, 0.06, 0.268, 0, 0, 0, aco); rodas.push(r); }
  const marca = new Image(); marca.onload = () => { const c = document.createElement('canvas'); c.width = 1275; c.height = 450; c.getContext('2d').drawImage(marca, 0, 0, 1275, 450); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const l = new T.Mesh(new T.PlaneGeometry(1.0, 150 / 425), mat('#fff', 0.5, 0, { map: t, transparent: true })); l.position.set(PORTA + 0.04, 0.8, 0.928); cam3.add(l); pedir(); }; marca.src = 'img/lsa-logo.svg';

  /* ---------- Estação 4: sala ---------- */
  const SX = 40, sala = new T.Group(); sala.position.x = SX; cena.add(sala);
  const parede = new T.Mesh(new T.PlaneGeometry(40, 9), mat('#ddd4c5', 0.95)); parede.position.set(0, 4.5, -0.26); parede.receiveShadow = true; sala.add(parede);
  const piso = new T.Mesh(new T.PlaneGeometry(40, 12), mat('#b9aa94', 0.7)); piso.rotation.x = -Math.PI / 2; piso.position.set(0, 0.004, 5.74); piso.receiveShadow = true; sala.add(piso);
  caixa(sala, 40, 0.09, 0.02, 0, 0.045, -0.245, branco);
  const vaso = new T.Mesh(new T.LatheGeometry([[0, 0], [0.13, 0], [0.19, 0.12], [0.2, 0.26], [0.13, 0.42], [0.1, 0.48], [0.12, 0.52]].map(([a, b]) => new T.Vector2(a, b)), 40), mat('#26356f', 0.5, 0, { side: T.DoubleSide })); vaso.position.set(1.05, 0, 0.05); vaso.castShadow = true; sala.add(vaso);
  const folha = mat('#5d7050', 0.8, 0, { side: T.DoubleSide }), folhaG = new T.SphereGeometry(1, 14, 8);
  for (let i = 0; i < 13; i++) { const a = i * 2.4, h = 0.5 + (i % 5) * 0.09, f = new T.Mesh(folhaG, folha); f.scale.set(0.035, 0.2, 0.008); f.position.set(1.05 + Math.cos(a) * (0.08 + i * 0.008), h + 0.14, 0.07 + Math.sin(a) * 0.1); f.rotation.set(Math.sin(a) * 0.7, a, -Math.cos(a) * 0.7); f.castShadow = true; sala.add(f); }

  /* ---------- As peças e as poses delas ---------- */
  const base = (x, y, z) => new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
  const DEITADA = base(V(1, 0, 0), V(0, 0, -1), V(0, 1, 0)), LADO = base(V(0, 1, 0), V(0, 0, 1), V(1, 0, 0)), FRENTE = base(V(0, 1, 0), V(-1, 0, 0), V(0, 0, 1)), RETA = new T.Quaternion();
  const FIM = { ladoE: [LADO, V(-0.469, 0.9, 0), 0, V(-2.6, 0.1, 0.4)], ladoD: [LADO, V(0.469, 0.9, 0), 1, V(2.6, 0.1, 0.4)], base: [DEITADA, V(0, 0.119, 0), 2, V(0.4, 2.4, 0.5)], rodape: [RETA, V(0, 0.05, 0.17), 3, V(0, 0.3, 2.6)], prat1: [DEITADA, V(0, 0.68, 0), 4, V(-0.4, 2.2, 0.5)], prat2: [DEITADA, V(0, 1.24, 0), 5, V(0.4, 2, 0.5)], topo: [DEITADA, V(0, 1.791, 0), 6, V(0, 1.1, 0)], portaE: [FRENTE, V(-0.2395, 0.955, 0.222), 8, V(-0.3, 2.2, 0.9)], portaD: [FRENTE, V(0.2395, 0.955, 0.222), 9, V(0.3, 2.2, 0.9)] };
  let fila = 0, nP = 0;
  const pecas = PLANO.map(([x, y, w, h, tipo], i) => {
    const m = peca(x, y, w, h), [px, pz] = naMesa(x + w / 2, y + h / 2); cena.add(m);
    // fita nas duas bordas compridas: cresce conforme a peça passa pela máquina
    const fitas = [1, -1].map((s) => { const f = new T.Mesh(new T.BoxGeometry(1, 0.003, E + 0.001), fitada); f.position.y = s * (h / 2 + 0.0015); m.add(f); return f; });
    const longo = w > 1.2, no = longo ? i : nP++; const atraso = fila + w / 2; fila += w + 0.16;
    if (tipo.startsWith('porta')) { const s = tipo === 'portaE' ? 1 : -1, pux = new T.Mesh(new T.CylinderGeometry(0.007, 0.007, 0.34, 16), mat('#d9a35a', 0.25, 0.9)); pux.rotation.z = Math.PI / 2; pux.position.set(0.02, -s * (h / 2 - 0.045), E / 2 + 0.028); m.add(pux); m.userData.pux = pux; }
    return { m, w, h, tipo, px, pz, atraso, fitas, sx: KX + (longo ? 1.0 : no % 2 ? 0.56 : 1.5), sy: PISO + 0.011 + (longo ? i : 4 + (no >> 1)) * 0.0205, fim: FIM[tipo] };
  });
  const fundo = caixa(sala, 0.95, 1.7, 0.006, 0, 0.95, -0.213, mat('#cbb08c', 0.8));
  const varao = rolo(sala, 0.012, 0.92, 0, 1.68, 0.02, aco, 'x');
  const led = new T.PointLight('#ffd49a', 0, 2.2, 1.7); led.position.set(0, 1.55, 0.12); sala.add(led);
  const PERCURSO = fila + (KX + 1.5 - 3.6);

  /* ---------- Câmera: [p, posição, alvo] ---------- */
  const CAM = [
    [0, V(1.2, 1.75, 7.4), V(0, 1.75, 0)], [0.13, V(2.6, 2.7, 5.4), V(0, 0.95, 0)], [0.22, V(1.9, 2.2, 3.4), V(0.1, 0.9, 0)], [0.31, V(-2.4, 2.9, 4.3), V(0, 0.9, 0)],
    [0.38, V(5.5, 2.05, 4.9), V(6.7, 1.22, 0)], [0.49, V(8.6, 1.75, 3.9), V(7.0, 1.22, 0.1)], [0.57, V(10.9, 2.35, 5.0), V(14.7, 0.95, 0)], [0.67, V(12.2, 2.15, 5.3), V(17.0, 0.9, 0)],
    [0.73, V(17.2, 1.45, 7.0), V(17.9, 0.95, 0)], [0.785, V(KX + 10.4, 0.86, 1.75), V(KX + 10.4, 0.84, 0)],
    [0.7851, V(SX + 0.7, 1.35, 6.3), V(SX, 0.95, 0)], [0.9, V(SX - 1.5, 1.5, 4.9), V(SX, 0.93, 0)], [1, V(SX + 1.0, 1.25, 4.1), V(SX, 0.93, 0)],
  ];
  const olho = V(), alvo = V(), q1 = new T.Quaternion(), v1 = V(), eul = new T.Euler();
  let folga = 1;

  function pintar(p) {
    /* câmera */
    let k = 0; while (k < CAM.length - 2 && p >= CAM[k + 1][0]) k++;
    const [pa, a, ta] = CAM[k], [pb, b, tb] = CAM[k + 1], u = suave(tr(p, pa, pb)); olho.lerpVectors(a, b, u); alvo.lerpVectors(ta, tb, u);
    // na saída da caminhonete a câmera acompanha a porta com a marca
    if (p > 0.73 && p < 0.7851) { const c = KX + PORTA + tr(p, 0.71, 0.785) ** 2 * 7.4; alvo.x = c - (1 - u) * 0.846; olho.x = c - (1 - u) * 1.546; }
    const perto = p > 0.73 && p < 0.7851 ? mix(folga, 1, tr(p, 0.75, 0.785)) : folga;
    cam.position.copy(olho).sub(alvo).multiplyScalar(perto * (cam.aspect < 1 ? 1 + 0.3 * suave(tr(p, 0.33, 0.38)) * (1 - suave(tr(p, 0.72, 0.78))) : 1)).add(alvo); cam.position.y = Math.max(0.5, cam.position.y); cam.lookAt(alvo);
    const naSala = p >= 0.785;
    corte.visible = p < 0.45; fita.visible = p > 0.28 && p < 0.7; cam3.visible = p > 0.44 && !naSala; sala.visible = naSala; chao.visible = !naSala;
    cena.background.copy(naSala ? SALA : NOITE); cena.fog.color.copy(cena.background); cena.fog.near = 9 * folga; cena.fog.far = 24 * folga;
    cena.environmentIntensity = naSala ? 0.75 : 0.5; sol.intensity = naSala ? 2.5 : 3.1; borda.intensity = naSala ? 0.2 : 0.7;
    sol.target.position.copy(alvo); sol.position.copy(alvo).add(naSala ? v1.set(-3, 4.6, 5) : v1.set(-2.4, 7, 3.4)); borda.target.position.copy(alvo); borda.position.copy(alvo).add(v1.set(4, 3, -6));
    $('#branco').style.opacity = p < 0.785 ? tr(p, 0.768, 0.784) : 1 - tr(p, 0.786, 0.81);

    /* 1. a chapa desce girando e deita na mesa */
    const cai = suave(tr(p, 0, 0.13)), inteira = p < 0.31; chapa.visible = inteira;
    const alto = MESA + E / 2 - 0.013;
    if (inteira) { eul.set(mix(-0.12, -Math.PI / 2, suave(tr(p, 0.045, 0.125))), mix(-0.5, 0, cai), mix(0.05, 0, cai)); chapa.quaternion.setFromEuler(eul); chapa.position.set(mix(0.5, 0, cai), mix(2.15, alto, suave(tr(p, 0, 0.13))) + Math.sin(tr(p, 0, 0.13) * Math.PI) * 0.35, 0); }

    /* 2. corte */
    const d = tr(p, 0.145, 0.3) * total, cortando = p > 0.145 && p < 0.3; let hx = -1.6, hy = 0, corta = false;
    for (const t of trajeto) { const n = tr(d, t.de, t.ate); if (d >= t.de) { hx = mix(t.a[0], t.b[0], n) - CX / 2; hy = -(mix(t.a[1], t.b[1], n) - CY / 2); corta = t.i !== undefined && n < 1; }
      if (t.i !== undefined) { const r = riscos[t.i], w = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]) * n; r.visible = n > 0 && inteira; if (r.visible) { const [mx, mz] = naMesa(mix(t.a[0], t.b[0], n / 2), mix(t.a[1], t.b[1], n / 2)), vert = t.a[0] === t.b[0]; r.scale.x = w; r.rotation.z = vert ? Math.PI / 2 : 0; r.position.set(mx, alto + E / 2 + 0.0008, mz); } } }
    const chega = suave(tr(p, 0.115, 0.145)), sai = suave(tr(p, 0.3, 0.33));
    portico.position.x = mix(mix(-1.55, hx, chega), 1.85, sai) + 0.05; cabeca.position.z = mix(0, hy, chega) * (1 - sai); cabeca.position.y = cortando && corta ? 0 : 0.07;
    brasa.intensity = cortando && corta ? 2.4 : 0; po.visible = cortando && corta;
    if (po.visible) { for (let i = 0; i < NP; i++) { const f = (d * 3.1 + i * 0.618) % 1, ang = i * 2.399, v = 0.12 + (i % 7) * 0.05; poV[i * 3] = hx + Math.cos(ang) * v * f; poV[i * 3 + 1] = Math.max(alto + 0.012, alto + 0.02 + f * (0.1 + (i % 5) * 0.09) - f * f * 0.42); poV[i * 3 + 2] = hy + Math.sin(ang) * v * f; } poG.attributes.position.needsUpdate = true; }

    /* 3 e 4. as peças se soltam, passam pela fita e entram na caminhonete */
    const solta = suave(tr(p, 0.305, 0.345)), anda = tr(p, 0.345, 0.69) * PERCURSO, vai = tr(p, 0.71, 0.785), dx = vai * vai * 7.4;
    for (const o of pecas) {
      o.m.visible = !inteira; if (inteira) continue;
      const passou = [];
      if (!naSala) {
        const x = 3.6 + anda - o.atraso, entra = suave(tr(x, 2.4, 5)), xf = Math.min(Math.max(x, 2.4), o.sx), sobe = suave(tr(x, 9.6, 13)), pousa = suave(tr(x, o.sx - 0.7, o.sx));
        const y = mix(mix(0.9, PISO + 0.36, sobe), o.sy, pousa);
        o.m.quaternion.copy(DEITADA);
        o.m.position.set(mix(o.px * (1 + solta * 0.16), xf, entra) + dx * (x >= o.sx ? 1 : 0), mix(alto + solta * (0.2 + 0.05 * (o.atraso % 1)), y, entra) + Math.sin(entra * Math.PI) * 0.35, mix(o.pz * (1 + solta * 0.2), 0.36 - 0.06 - o.h / 2, entra) * (1 - sobe));
        passou.push(tr(x + o.w / 2, FX + 0.02, FX + 0.02 + o.w));
      } else {
        /* 5. montagem */
        const [q, fim, ordem, longe] = o.fim, n = tr(p, 0.8 + ordem * 0.0125, 0.8 + ordem * 0.0125 + 0.055), s = 1 - Math.pow(1 - n, 4), porta = o.tipo.startsWith('porta');
        o.m.position.copy(fim).addScaledVector(longe, 1 - s); o.m.quaternion.copy(q); o.m.visible = n > 0;
        if (porta) { const l = o.tipo === 'portaE' ? 1 : -1, ang = -l * mix(1.9, mix(0.02, 0.62, suave(tr(p, 0.955, 1))), suave(tr(p, 0.925, 0.955))); q1.setFromAxisAngle(v1.set(0, 1, 0), ang); o.m.quaternion.premultiply(q1); const dob = -l * 0.4765; o.m.position.x += dob - fim.x + Math.cos(ang) * (fim.x - dob); o.m.position.z += -Math.sin(ang) * (fim.x - dob); }
        eul.set((1 - s) * longe.z * 0.5, (1 - s) * longe.x * 0.25, 0); q1.setFromEuler(eul); o.m.quaternion.premultiply(q1); o.m.position.x += SX; passou.push(1);
      }
      const f = passou[0]; o.fitas.forEach((t) => { t.visible = f > 0; t.scale.x = Math.max(0.001, o.w * f); t.position.x = o.w / 2 - o.w * f / 2; });
      if (f > 0.5 !== o.pronta) { o.pronta = f > 0.5; const e = o.pronta ? fitada : crua; o.m.material = [e, e, e, e, face, face]; }
      if (o.m.userData.pux) o.m.userData.pux.visible = naSala;
    }
    bobina.rotation.z = -anda * 1.4; pressao.forEach((r) => { r.rotation.y = anda * 8; });
    cam3.position.x = KX + dx; rodas.forEach((r) => { r.rotation.z = -dx / 0.37; });
    tampa.rotation.z = mix(Math.PI / 2, 0, suave(tr(p, 0.69, 0.72)));
    if (naSala) { const n = suave(tr(p, 0.875, 0.915)); fundo.visible = n > 0; fundo.position.y = 0.95 + (1 - n) * 1.6; fundo.scale.y = 1; varao.visible = p > 0.9; led.intensity = 1.5 * suave(tr(p, 0.93, 0.97)); }
    gl.render(cena, cam);
  }

  let larg = 0, altu = 0;
  function medir() {
    const w = tela.clientWidth, h = tela.clientHeight; if (w === larg && h === altu) return; larg = w; altu = h;
    gl.setPixelRatio(Math.min(devicePixelRatio, w < 800 ? 1.75 : 1.5)); gl.setSize(w, h, false); cam.aspect = w / h;
    // tela em pé: câmera mais longe e assunto acima do texto; tela larga: assunto à direita do texto
    folga = w < h ? lim(1.02 / cam.aspect, 1, 2.05) : lim(1.7 / cam.aspect, 1, 1.4);
    if (w < h) cam.setViewOffset(w, h, 0, h * 0.13, w, h); else cam.setViewOffset(w, h, -w * 0.13, 0, w, h);
    cam.updateProjectionMatrix();
  }
  medir(); return { pintar, medir };
}

/* ---------- Rolagem ---------- */
const palco = $('#palco'), textos = [...document.querySelectorAll('.ato')], menu = $('#passos');
const ir = (p) => scrollTo({ top: palco.offsetTop + p * (palco.offsetHeight - innerHeight), behavior: calmo ? 'auto' : 'smooth' });
ATOS.forEach(([n, , , onde]) => { const li = document.createElement('li'), b = document.createElement('button'); b.textContent = n; b.addEventListener('click', () => ir(onde)); li.append(b); menu.append(li); });
const botoes = [...menu.querySelectorAll('button')];
const mundo = gl ? montar() : null;
let atual = -1, laco = 0, antes = 0, forcar = true;
const lido = () => lim(scrollY / (palco.offsetHeight - innerHeight));
/** Com menos movimento, a cena mostra uma imagem parada por ato. */
const parada = (p) => ATOS.findLast(([, a]) => p >= a - 0.02)[3];
function quadro(agora) {
  laco = 0; const dt = Math.min(0.05, (agora - antes) / 1000 || 0.016); antes = agora;
  const quer = calmo ? parada(lido()) : lido();
  if (atual < 0 || calmo) atual = quer;
  else { // segue a rolagem de perto, mas com velocidade máxima: rolar forte não pula cena
    const passo = (quer - atual) * (1 - Math.exp(-dt * 7)); atual += lim(passo, -0.42 * dt, 0.42 * dt); if (Math.abs(quer - atual) < 0.0002) atual = quer;
  }
  mundo?.pintar(atual); forcar = false;
  textos.forEach((t, i) => t.classList.toggle('on', atual >= ATOS[i][1] && atual < ATOS[i][2]));
  const i = ATOS.findLastIndex(([, a]) => atual >= a - 0.02); botoes.forEach((b, k) => b.toggleAttribute('aria-current', k === i));
  $('#fixo').classList.toggle('claro', atual > 0.79);
  if (atual !== quer) pedir();
}
function pedir() { if (!laco) laco = requestAnimationFrame(quadro); }
addEventListener('scroll', () => { if (lido() !== atual || forcar) pedir(); }, { passive: true });
addEventListener('resize', () => { mundo?.medir(); pedir(); });
tela.addEventListener('webglcontextlost', (e) => e.preventDefault()); tela.addEventListener('webglcontextrestored', pedir);
pedir();
