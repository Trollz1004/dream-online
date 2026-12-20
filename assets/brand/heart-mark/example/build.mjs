// Builds the heart scene, the date app front-door reference page and the mark-and-method page.
// Usage, from the repository root: node assets/brand/heart-mark/example/build.mjs
// Output goes to assets/brand/heart-mark/example/out (ignored by git). Needs the repository's three and esbuild.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { markSvg } from '../mark.mjs';

const root = path.dirname(fileURLToPath(import.meta.url)), out = p => path.join(root, 'out', p);
for (const d of ['site', 'art', 'art2', 'site2', 'mark']) fs.mkdirSync(out(d), { recursive: true });

// three.js names its scene objects with ids made from Math.random(). They are not secrets, but code scanners flag the pattern,
// so the build swaps in the browser's own random source for those four lines.
let swaps = 0;
const ids = { name: 'three-ids', setup(b) {
  b.onLoad({ filter: /node_modules[\\/]three[\\/]build[\\/]three\.core\.js$/ }, async a => {
    let src = await fs.promises.readFile(a.path, 'utf8');
    src = src.replace(/Math\.random\(\) \* 0xffffffff \| 0/g, () => { swaps++; return '_r32()'; });
    return { contents: 'const _r32 = () => crypto.getRandomValues( new Uint32Array( 1 ) )[ 0 ] | 0;\n' + src, loader: 'js' };
  });
} };
await build({
  entryPoints: [path.join(root, '../scene.js')], bundle: true, minify: true, format: 'iife', globalName: 'HeartMark', target: 'es2019', plugins: [ids],
  outfile: out('site/scene.js'), legalComments: 'none',
  banner: { js: '/* Heart mark scene. Includes three.js, copyright 2010-2026 three.js authors, MIT License: https://github.com/mrdoob/three.js/blob/dev/LICENSE */' }
});
if (swaps !== 4) throw new Error('three.js id lines not found (' + swaps + '): check the library version');
for (const d of ['art', 'art2', 'site2']) fs.copyFileSync(out('site/scene.js'), out(d + '/scene.js'));

const page = fs.readFileSync(path.join(root, 'page.html'), 'utf8')
  .replace('<!--MARK-->', () => markSvg({ height: 32, text: false, weight: 2.3, vars: true, title: 'YouAndINotAI' }))
  .replace('<!--MARK2-->', () => markSvg({ height: 26, text: false, weight: 2.4, animate: false, vars: true, title: 'YouAndINotAI' }));
if (/<!--MARK/.test(page)) throw new Error('mark not placed');
const title = 'YouAndINotAI front door';
fs.writeFileSync(out('site/index.html'), '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<meta name="robots" content="noindex">\n<title>' + title + '</title>\n</head>\n<body>\n' + page + '\n</body>\n</html>\n');
fs.writeFileSync(out('art/page.html'), '<title>' + title + '</title>\n<meta name="claude:search" content="Preview of the youandinotai.com front page rebuilt on the house heart mark: a 3D heart inside an infinity loop that carries a heartbeat trace, in red and pink on dark carbon fibre. Scroll through eight stops: overview, platform, Bot or Not, verification, trust, founder tiers, support and start.">\n<meta name="claude:viewport-fit-sides" content="cover">\n' + page + '\n');
// the mark and method page: the same styles and the same scene, one stop, three accents
const nums = fs.existsSync(out('mot/motion.json')) ? JSON.parse(fs.readFileSync(out('mot/motion.json'), 'utf8')) : null;
const pct = (a, b) => nums ? 'between ' + Math.floor(a) + ' and ' + Math.ceil(b) + ' percent' : 'a measured share';
const rest = nums ? Object.values(nums.rest) : [0, 0];
const head = page.slice(0, page.indexOf('</style>')) + `
.frame.flow{min-height:0;justify-content:flex-start;padding-top:28px;padding-bottom:56px}
.frame.flow:last-of-type{padding-bottom:140px}
.pts{list-style:none;margin:0;padding:0;display:grid;gap:14px}.pts li{padding-left:24px;position:relative}.pts li::before{content:"";position:absolute;left:0;top:.72em;width:12px;height:2px;background:var(--sig)}
.pts b,.how b{color:var(--porc);font-weight:600}
.how{list-style:none;counter-reset:h;margin:0;padding:0;display:grid;gap:10px}
.how li{counter-increment:h;display:grid;grid-template-columns:44px minmax(0,1fr);gap:4px 12px;padding:14px 18px;background:var(--glass);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);border:1px solid var(--hull);border-radius:4px}
.how li::before{content:counter(h);grid-row:1/span 2;font:700 30px/1 var(--fd);color:var(--sig);font-variant-numeric:tabular-nums}
.how li b{display:block}
.brand .wm{font-size:24px}.brand .wm b{font-family:var(--ft);font-weight:600}
@media (max-width:820px){.frame.flow::before{display:none}.frame.flow{padding-top:18px;padding-bottom:30px}.brand .wm{display:inline}}
</style>
`;
const method = head + fs.readFileSync(path.join(root, 'method.html'), 'utf8')
  .replace('<!--MARK-->', () => markSvg({ height: 32, text: false, weight: 2.3, vars: true, title: 'you&i' }))
  .replace('<!--WHEEL-->', () => nums ? pct(nums.wheel.min, nums.wheel.max) : 'a measured share').replace('<!--REST-->', () => nums ? pct(Math.min(...rest), Math.max(...rest)) : 'a measured share');
fs.writeFileSync(out('site2/index.html'), '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<title>Heart mark and method</title>\n</head>\n<body>\n' + method + '\n</body>\n</html>\n');
fs.writeFileSync(out('art2/page.html'), '<title>Heart mark and method</title>\n<meta name="claude:search" content="The house heart mark in motion: a 3D heart with the lowercase words you and i on it, inside an infinity loop that carries a heartbeat, on dark carbon fibre. Switch its accent between red and pink for the date app, yellow for Mission OS and green for recycling. Below it, the five rules of the mark and the ten steps for making a house page.">\n<meta name="claude:viewport-fit-sides" content="cover">\n' + method + '\n');
for (const a of ['date', 'os', 'recycle']) fs.writeFileSync(out('mark/heart-mark-' + a + '.svg'), markSvg({ accent: a }) + '\n');
const kb = f => (fs.statSync(out(f)).size / 1024).toFixed(0) + ' KB';
console.log('built: site/index.html', kb('site/index.html'), '| site/scene.js', kb('site/scene.js'), '| mark svg', kb('mark/heart-mark-date.svg'));
