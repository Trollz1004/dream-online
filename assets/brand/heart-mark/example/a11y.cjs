// Runs axe on the page. Usage: node a11y.cjs <url> [fontdir]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const [url, fontDir] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  if (fontDir) {
    await page.route(/fonts\.googleapis\.com/, r => r.fulfill({ contentType: 'text/css', body: fs.readFileSync(path.join(fontDir, 'fonts.css'), 'utf8') }));
    await page.route(/local-fonts\//, r => r.fulfill({ contentType: 'font/woff2', body: fs.readFileSync(path.join(fontDir, decodeURIComponent(r.request().url().split('local-fonts/')[1]))) }));
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });   // every block visible, nothing mid-fade
  await page.goto(url, { waitUntil: 'load' }); await page.waitForTimeout(3500);
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });   // axe-core is not a repository dependency: npm i --no-save axe-core
  const r = await page.evaluate(async () => { const x = await axe.run(document, { resultTypes: ['violations', 'incomplete'] }); return { violations: x.violations.map(v => v.id + ' x' + v.nodes.length + ': ' + v.nodes.slice(0, 2).map(n => n.target.join(' ')).join(' | ')), incomplete: x.incomplete.map(v => v.id + ' x' + v.nodes.length) }; });
  console.log(JSON.stringify(r)); await browser.close();
})().catch(e => { console.error('A11Y FAILED', e); process.exit(1); });
