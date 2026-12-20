// Measures what a still picture hides. Usage: node motion.cjs <url> <outdir> [fontdir]
// 1) alive at rest: two pictures 1.5 s apart at several stops, nothing touched. 2) one wheel click at a time down the page.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path');
const changed = (a, b) => { let out = ''; try { out = execFileSync('compare', ['-metric', 'AE', '-fuzz', '4%', a, b, 'null:'], { stdio: ['ignore', 'pipe', 'pipe'] }).toString(); } catch (e) { out = String(e.stderr || ''); } return parseFloat(out) / (1280 * 800) * 100; };
(async () => {
  const [url, out, fontDir] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })).newPage();
  if (fontDir) {
    await page.route(/fonts\.googleapis\.com/, r => r.fulfill({ contentType: 'text/css', body: fs.readFileSync(path.join(fontDir, 'fonts.css'), 'utf8') }));
    await page.route(/local-fonts\//, r => r.fulfill({ contentType: 'font/woff2', body: fs.readFileSync(path.join(fontDir, decodeURIComponent(r.request().url().split('local-fonts/')[1]))) }));
  }
  await page.goto(url, { waitUntil: 'load' }); await page.waitForTimeout(6000);
  const rest = {};
  for (const id of ['about', 'platform', 'game', 'trust', 'pricing', 'join']) {
    await page.evaluate(i => scrollTo(0, document.getElementById(i).getBoundingClientRect().top + scrollY), id); await page.waitForTimeout(2600);
    const a = path.join(out, 'rest-' + id + '-a.png'), b = path.join(out, 'rest-' + id + '-b.png');
    await page.screenshot({ path: a }); await page.waitForTimeout(1500); await page.screenshot({ path: b });
    rest[id] = +changed(a, b).toFixed(1);
  }
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(2500);
  await page.mouse.move(640, 400);
  const clicks = []; let prev = path.join(out, 'w-00.png'); await page.screenshot({ path: prev });
  for (let i = 1; i <= 40; i++) {
    await page.mouse.wheel(0, 100); await page.waitForTimeout(420);
    const cur = path.join(out, 'w-' + String(i).padStart(2, '0') + '.png'); await page.screenshot({ path: cur });
    clicks.push(+changed(prev, cur).toFixed(1)); prev = cur;
  }
  const rep = { rest, wheel: { min: Math.min(...clicks), max: Math.max(...clicks), dead: clicks.filter(c => c < 0.3).length, clicks } };
  fs.writeFileSync(path.join(out, 'motion.json'), JSON.stringify(rep)); console.log(JSON.stringify(rep));
  await browser.close();
})().catch(e => { console.error('MOTION FAILED', e); process.exit(1); });
