#!/usr/bin/env node
/* بصمات ?v= بـ staff/index.html — كل سكربت وCSS محلي ياخذ أول ٨ حروف من sha1
 * لمحتواه، فلمن يتغيّر ملف (حتى ملفات اللعبة بـ js/) الرابط يتغيّر والمتصفح
 * ما يقرا نسخة قديمة من الكاش (GitHub Pages يكيّش ١٠ دقايق).
 *
 *   node staff/stamp.js          ← يحدّث البصمات
 *   node staff/stamp.js --check  ← بس يفحص (يطلع برقم ١ إذا أكو بصمة قديمة)
 *
 * الأسطر تنحسب بـ LF دائماً (\r\n ← \n) — حتى البصمة نفسها بويندوز (autocrlf)
 * وبلينكس.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DIR = __dirname;
const HTML = path.join(DIR, 'index.html');
/* src="..." أو href="..." لملف .js/.css محلي (بلا http:) — ويّا بصمته إذا موجودة */
const REF_RE = /(src|href)="([^"?#:]+\.(?:js|css))(?:\?v=([0-9a-f]*))?"/g;

function fileStamp(rel){
  const file = path.resolve(DIR, rel);
  const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  return crypto.createHash('sha1').update(text, 'utf8').digest('hex').slice(0, 8);
}

/* كل الروابط المحلية: [{attr, url, have, want}] */
function refs(html){
  const out = [];
  let m;
  REF_RE.lastIndex = 0;
  while((m = REF_RE.exec(html))) out.push({ attr: m[1], url: m[2], have: m[3] || '', want: fileStamp(m[2]) });
  return out;
}

function stale(){
  return refs(fs.readFileSync(HTML, 'utf8')).filter(r => r.have !== r.want);
}

function stamp(){
  const html = fs.readFileSync(HTML, 'utf8');
  const next = html.replace(REF_RE, (all, attr, url) => `${attr}="${url}?v=${fileStamp(url)}"`);
  if(next !== html) fs.writeFileSync(HTML, next, 'utf8');
  return refs(next);
}

module.exports = { refs, stale, stamp, fileStamp };

if(require.main === module){
  if(process.argv.includes('--check')){
    const bad = stale();
    if(bad.length){
      console.error('بصمات قديمة بـ staff/index.html — شغّل `npm run stamp-staff`:\n' +
        bad.map(r => '  ' + r.url + ' (' + (r.have || 'بلا') + ' ← ' + r.want + ')').join('\n'));
      process.exit(1);
    }
    console.log('بصمات staff/index.html كلها محدّثة ✓');
  } else {
    const all = stamp();
    console.log('انحدّثت ' + all.length + ' بصمة بـ staff/index.html');
  }
}
