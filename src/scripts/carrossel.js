// Fotos: com mouse, a rolagem da página puxa a fita para o lado. No toque ela desliza com o dedo,
// para ninguém ficar preso no meio da página; com menos movimento, também.
const trilho = document.querySelector('.fotos'), fita = trilho.querySelector('.fita');
const comMouse = matchMedia('(min-width: 801px) and (hover: hover) and (prefers-reduced-motion: no-preference)');
let sobra = 0, atual = 0, laco = 0;

function medir() {
  trilho.classList.toggle('preso', comMouse.matches);
  sobra = comMouse.matches ? Math.max(0, fita.scrollWidth - innerWidth) : 0;
  trilho.style.height = sobra ? `${innerHeight + sobra}px` : '';
  if (sobra) andar(); else { cancelAnimationFrame(laco); laco = 0; fita.style.transform = ''; }
}
function quadro() {
  laco = 0;
  const quer = Math.min(sobra, Math.max(0, -trilho.getBoundingClientRect().top));
  atual = Math.abs(quer - atual) < 0.4 ? quer : atual + (quer - atual) * 0.16;
  fita.style.transform = `translate3d(${-atual}px, 0, 0)`;
  if (atual !== quer) andar();
}
function andar() { if (!laco && sobra) laco = requestAnimationFrame(quadro); }

addEventListener('scroll', andar, { passive: true });
addEventListener('resize', medir);
comMouse.addEventListener('change', medir);
new ResizeObserver(medir).observe(fita); // fontes e fotos mudam a largura da fita
medir();
