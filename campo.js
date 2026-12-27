// A malha de pontos: reage ao cursor, solta uma onda a cada clique e desenha o cursor da marca na entrada.
const cv = document.getElementById('campo'), cx = cv.getContext('2d'), app = document.getElementById('app');
const calmo = matchMedia('(prefers-reduced-motion:reduce)');
const SETA = [[36, 24], [36, 72], [48, 61], [56, 79], [66, 75], [58, 57], [75, 57]];
let W, H, G, pts = [], ondas = [], raio = 0, saindo = false, vivo = 0, antes = 0;
const mouse = { x: -999, y: -999, tx: -999, ty: -999, f: 0, tf: 0 };

const dentro = (x, y) => { let c = false; for (let i = 0, j = 6; i < 7; j = i++) { const [a, b] = SETA[i], [d, e] = SETA[j]; if (b > y !== e > y && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
function medir() {
  const dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; G = W < 700 ? 15 : 20;
  cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const largo = W >= 900, alt = largo ? Math.min(H * .74, W * .52) : H * .27, mx = largo ? W * .3 : W * .5, my = largo ? H * .5 : H * .19, s = alt / 55;
  pts = [];
  for (let y = G / 2; y < H; y += G) for (let x = G / 2; x < W; x += G) pts.push({ x, y, m: dentro((x - mx) / s + 55.5, (y - my) / s + 51.5), d: Math.hypot(x - (mx - 19.5 * s), y - (my - 27.5 * s)) });
  acordar();
}
function desenhar(t) {
  const dt = Math.min(t - antes, 40) / 1000; antes = t;
  const fim = Math.hypot(W, H), entrada = app.hidden; let mexe = false;
  if (entrada && saindo) { saindo = false; raio = 0; }
  if (!entrada && !saindo) { saindo = true; raio = 0; }
  if (raio < fim) { raio = calmo.matches ? fim : raio + dt * (saindo ? 2600 : 900); mexe = true; }
  ondas = ondas.filter(o => (o.r += dt * 720) < o.max); if (ondas.length) mexe = true;
  mouse.x += (mouse.tx - mouse.x) * .22; mouse.y += (mouse.ty - mouse.y) * .22; mouse.f += (mouse.tf - mouse.f) * .1;
  if (Math.abs(mouse.tx - mouse.x) + Math.abs(mouse.ty - mouse.y) > .4 || Math.abs(mouse.tf - mouse.f) > .01) mexe = true;
  cx.clearRect(0, 0, W, H);
  const verm = new Path2D(), claro = new Path2D(), base = new Path2D(), cheio = G * .43;
  for (const p of pts) {
    let k = 0;
    const borda = raio - p.d;
    if (p.m) k = saindo ? (borda < 0 ? 1 : Math.max(0, 1 - borda / 160)) : Math.min(1, Math.max(0, borda / 90));
    const cursor = k > .5;
    for (const o of ondas) { const e = Math.abs(Math.hypot(p.x - o.x, p.y - o.y) - o.r); if (e < 46) k = Math.max(k, (1 - e / 46) * (1 - o.r / o.max) * o.f); }
    let q = 0; if (mouse.f > .01) { const d = Math.hypot(p.x - mouse.x, p.y - mouse.y); if (d < 120) q = (1 - d / 120) * mouse.f; }
    if (cursor && q > .05) { const r = cheio * (1 - q * .45); claro.moveTo(p.x + r, p.y); claro.arc(p.x, p.y, r, 0, 6.3); continue; }
    k = Math.max(k, q * (entrada ? .5 : .32));
    if (k > .06) { const r = 1 + (cheio - 1) * k; verm.moveTo(p.x + r, p.y); verm.arc(p.x, p.y, r, 0, 6.3); }
    else base.rect(p.x - .9, p.y - .9, 1.8, 1.8);
  }
  cx.fillStyle = '#484848'; cx.fill(base); cx.fillStyle = '#E10600'; cx.fill(verm); cx.fillStyle = '#fff'; cx.fill(claro);
  vivo = mexe && !document.hidden ? requestAnimationFrame(desenhar) : 0;
}
function acordar() { if (!vivo) { antes = performance.now(); vivo = requestAnimationFrame(desenhar); } }
function onda(x, y, f, max) { if (calmo.matches) return; ondas.push({ x, y, r: 0, f, max }); if (ondas.length > 5) ondas.shift(); acordar(); }

addEventListener('resize', medir);
document.addEventListener('visibilitychange', acordar);
addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || calmo.matches) return; if (mouse.f < .02) { mouse.x = e.clientX; mouse.y = e.clientY; } mouse.tx = e.clientX; mouse.ty = e.clientY; mouse.tf = 1; acordar(); });
document.documentElement.addEventListener('pointerleave', () => { mouse.tf = 0; acordar(); });
addEventListener('pointerdown', e => {
  if (e.target.closest('input,select,textarea,dialog')) return;
  const forte = e.target.closest('.dot,.btn'); onda(e.clientX, e.clientY, forte ? .9 : .5, forte ? 900 : 380);
});
addEventListener('pc-mensagem', () => onda(0, H, .9, 1100));
new MutationObserver(acordar).observe(app, { attributes: true, attributeFilter: ['hidden'] });
medir();
