// The flat mark: a heart inside an infinity loop, with one heartbeat drawn where the loop crosses in front of the heart.
// Same proportions as the 3D scene. markSvg() returns an SVG string; nothing here touches the DOM.
export const ACCENTS = { date: { sig: '#FF6B8A', hot: '#FF2D55' }, os: { sig: '#FFD21E', hot: '#FFB300' }, recycle: { sig: '#4ADE80', hot: '#22C55E' } };
const A = 3.2, B = 1.05, HC = 0.55, X0 = 3.45, Y1 = 2.25, VW = 6.9, VH = 3.6;
const ecg = x => 0.13 * Math.exp(-((x + 0.58) ** 2) / 0.016) - 0.11 * Math.exp(-((x + 0.13) ** 2) / 0.0026) + Math.exp(-(x * x) / 0.006) - 0.24 * Math.exp(-((x - 0.13) ** 2) / 0.0032) + 0.27 * Math.exp(-((x - 0.55) ** 2) / 0.03);
// the same heart as the 3D scene, with its notch and its point closed by one point each
const heart = n => { const p = []; for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2, s = Math.sin(t), x = 1.6 * s ** 3; if (Math.abs(x) < (Math.cos(t) < 0 ? 0.1 : 0.05)) { if (i === 0) p.push([0, 0.8 + HC]); else if (i === n / 2) p.push([0, -1.31 + HC]); continue; } p.push([x, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 10 + 0.25 + HC]); } return p; };
const loop = (t0, t1, n) => Array.from({ length: n + 1 }, (_, i) => { const t = t0 + (t1 - t0) * i / n; return [A * Math.cos(t), B * Math.sin(2 * t)]; });

// vars: true draws with the page's own --sig and --hot colours, for a mark that sits inside a page and follows its accent
export function markSvg({ accent = 'date', height = 340, text = true, weight = 1, animate = true, title = 'you&i heart mark', cls = '', vars = false } = {}) {
  const c = vars ? { sig: 'var(--sig)', hot: 'var(--hot)' } : ACCENTS[accent] || ACCENTS.date, U = height / VH, f = v => (Math.round(v * 100) / 100).toString();
  const P = ([x, y]) => f((x + X0) * U) + ' ' + f((Y1 - y) * U), d = (pts, close) => 'M' + pts.map(P).join('L') + (close ? 'Z' : '');
  const back = loop(0, -Math.PI, 90), base = loop(Math.PI, 0, 360);
  // arc length along the front strand, then the beat pushed out to the left of the travel direction
  const cum = [0]; for (let i = 1; i < base.length; i++) cum.push(cum[i - 1] + Math.hypot(base[i][0] - base[i - 1][0], base[i][1] - base[i - 1][1]));
  const mid = cum[180], amp = 0.62, wc = 1.05;
  const front = base.map((p, i) => { const a = base[Math.max(0, i - 1)], b = base[Math.min(base.length - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1, e = amp * ecg((cum[i] - mid) / wc); return [p[0] - ty / l * e, p[1] + tx / l * e]; });
  const beat = front.filter((_, i) => Math.abs(cum[i] - mid) < wc * 0.95);
  const lw = 0.085 * weight * U, hw = 0.1 * weight * U, fs = 0.5 * U;
  const words = text ? `<text x="${f(X0 * U)}" y="${f((Y1 - HC - 0.2) * U)}" text-anchor="middle" font-family="'Space Grotesk','Segoe UI',system-ui,sans-serif" font-weight="700" font-size="${f(fs)}" fill="#F4F1EA">you<tspan fill="${c.sig}" font-family="'IBM Plex Sans','Segoe UI',system-ui,sans-serif" font-weight="600">&amp;</tspan>i</text>` : '';
  const style = animate ? `<style>.mk-heart{transform-box:fill-box;transform-origin:50% 55%;animation:mk-lub 1.8s infinite}@keyframes mk-lub{0%,100%{transform:scale(1)}4%{transform:scale(1.07)}12%{transform:scale(1)}18%{transform:scale(1.04)}26%{transform:scale(1)}}@media (prefers-reduced-motion:reduce){.mk-heart{animation:none}}</style>` : '';
  const dot = animate ? `<circle r="${f(lw * 1.5)}" fill="${c.hot}" opacity="0"><animateMotion dur="1.8s" repeatCount="indefinite" calcMode="linear" keyPoints="0;1;1" keyTimes="0;0.5;1" path="${d(front)}"/><animate attributeName="opacity" dur="1.8s" repeatCount="indefinite" values="0;1;1;0;0" keyTimes="0;0.06;0.44;0.5;1"/></circle>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(VW * U)} ${f(VH * U)}" width="${f(VW * U)}" height="${f(VH * U)}" fill="none" role="img" aria-label="${title.replace(/&/g, '&amp;')}"${cls ? ` class="${cls}"` : ''}>${style}` +
    `<path d="${d(back)}" stroke="#F4F1EA" stroke-opacity=".5" stroke-width="${f(lw)}" stroke-linecap="round"/>` +
    `<g class="mk-heart"><path d="${d(heart(96), true)}" fill="#0A0B0D" stroke="${c.sig}" stroke-width="${f(hw)}" stroke-linejoin="round"/>${words}</g>` +
    `<path d="${d(front)}" stroke="#F4F1EA" stroke-width="${f(lw)}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${d(beat)}" stroke="${c.hot}" stroke-width="${f(lw)}" stroke-linecap="round" stroke-linejoin="round"/>${dot}</svg>`;
}
