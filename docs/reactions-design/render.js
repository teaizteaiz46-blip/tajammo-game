// يرسم mockup.html لصور PNG — يفتح الملف مباشرة (file://) بلا أي سيرفر.
// التشغيل: node render.js   (يستعمل playwright المنصّب بمشروع tajammo-match، بس يقراه)
const path = require('path');
const { pathToFileURL } = require('url');

const REPO = 'C:/Users/HP/tajammo-match';
let pw;
try { pw = require(path.join(REPO, 'node_modules', 'playwright')); }
catch (e) { pw = require(path.join(REPO, 'node_modules', 'playwright-core')); }

const OUT = __dirname;

(async () => {
  const browser = await pw.chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1720, height: 1200 }, deviceScaleFactor: 2 });
  await page.goto(pathToFileURL(path.join(OUT, 'mockup.html')).href);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, 'reactions-design.png'), fullPage: true });
  const figs = await page.$$('.fig');
  for (let i = 0; i < figs.length; i++) {
    await figs[i].screenshot({ path: path.join(OUT, `frame-${i + 1}.png`) });
  }
  await browser.close();
  console.log('ok: reactions-design.png + ' + figs.length + ' frames');
})().catch(e => { console.error(e); process.exit(1); });
