// Renders the page and saves one picture per stop. Usage: node shoot.cjs <url> <outdir> <d|m> [fontdir]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const [url, out, mode, fontDir] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const vp = mode === 'm' ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: mode === 'm', isMobile: mode === 'm' });
  const page = await ctx.newPage(), errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 240)); });
  page.on('pageerror', e => errs.push('PAGEERROR ' + String(e && e.stack || e).slice(0, 700)));
  if (fontDir) {
    // Google Fonts is not reachable from the build box: serve the same two families from local copies
    await page.route(/fonts\.googleapis\.com/, r => r.fulfill({ contentType: 'text/css', body: fs.readFileSync(path.join(fontDir, 'fonts.css'), 'utf8') }));
    await page.route(/local-fonts\//, r => { const f = path.join(fontDir, decodeURIComponent(r.request().url().split('local-fonts/')[1])); r.fulfill({ contentType: 'font/woff2', body: fs.readFileSync(f) }); });
  }
  const shot = n => page.screenshot({ path: path.join(out, mode + '-' + n + '.png') });
  const settle = async ms => { await page.evaluate(() => { window.__ride.snap = true; }); await page.waitForTimeout(ms || 1500); };
  await page.goto(url, { waitUntil: 'load' }); await page.waitForTimeout(3000); await settle(2200);
  const ids = await page.evaluate(() => Array.from(document.querySelectorAll('.frame')).map(f => f.id));
  for (let i = 0; i < ids.length; i++) {
    const n = String(i + 1).padStart(2, '0');
    if (ids[i] === 'verification') {
      const c = await page.evaluate(() => document.querySelectorAll('.step').length);
      for (let s = 0; s < c; s++) { await page.evaluate(j => { const r = document.querySelectorAll('.step')[j].getBoundingClientRect(); scrollTo(0, scrollY + r.top + r.height / 2 - innerHeight * (window.__ride.line || 0.52)); }, s); await settle(1700); await shot(n + '-verify-' + (s + 1)); }
      continue;
    }
    await page.evaluate(id => scrollTo(0, document.getElementById(id).getBoundingClientRect().top + scrollY), ids[i]); await settle(1900); await shot(n + '-' + ids[i]);
  }
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await settle(1500); await shot('09-end');
  // the game answers a click
  await page.evaluate(() => scrollTo(0, document.getElementById('game').getBoundingClientRect().top + scrollY)); await settle(900);
  await page.click('#bonNot'); await page.waitForTimeout(300);
  const game = await page.evaluate(() => document.querySelector('#bonSay').textContent + ' | ' + document.querySelector('#bonScore').textContent);
  const rep = await page.evaluate(() => {
    let minPx = 99, minEl = '';
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const t = w.currentNode; if (!t.nodeValue.trim()) continue; const el = t.parentElement; if (!el || el.closest('script,style,noscript,[hidden],svg')) continue; const px = parseFloat(getComputedStyle(el).fontSize); if (px < minPx) { minPx = px; minEl = el.className + ': ' + t.nodeValue.trim().slice(0, 30); } }
    const de = document.documentElement;
    return { overflowX: de.scrollWidth - innerWidth, minFontPx: minPx, minFontAt: minEl, noscene: de.classList.contains('noscene'), anim: de.classList.contains('anim'), frames: document.querySelectorAll('.frame').length, links: document.querySelectorAll('a[href^="http"]').length, title: document.title, pageHeight: de.scrollHeight };
  });
  rep.game = game; rep.errors = errs;
  fs.writeFileSync(path.join(out, mode + '-report.json'), JSON.stringify(rep, null, 1));
  console.log(mode, JSON.stringify(rep));
  await browser.close();
})().catch(e => { console.error('SHOOT FAILED', e); process.exit(1); });
