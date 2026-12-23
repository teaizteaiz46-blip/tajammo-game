// يعيد نسخ الـBODY مال bot.sql داخل bot-test.sql (بين «MIGRATION BODY START/END»)، يحدّث md5
// بالرأس، ويولّد bot-test.min.sql (بلا أسطر تعليق كاملة وبلا أسطر فارغة — للـexecute_sql).
// التشغيل: node docs/duel-bot-design/build-test.js        (‎--check = بس يتأكد إن الملفين محدّثين)
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const dir = __dirname;
const START = '-- >>> MIGRATION BODY START\n', END = '-- <<< MIGRATION BODY END';
// git على ويندوز ممكن يرجّع الملفات بـCRLF — نشتغل على LF دايماً (والـmd5 على LF)
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r\n/g, '\n');
const mig = read('bot.sql'), test = read('bot-test.sql');
const between = (s) => {
  const a = s.indexOf(START), b = s.indexOf(END);
  if (a < 0 || b < 0 || b < a || s.indexOf(START, a + 1) >= 0 || s.indexOf(END, b + 1) >= 0) throw new Error('markers');
  return [a + START.length, b];
};
const [ma, mb] = between(mig), [ta, tb] = between(test);
const body = mig.slice(ma, mb);
const md5 = crypto.createHash('md5').update(mig).digest('hex');
let out = test.slice(0, ta) + body + test.slice(tb);
out = out.replace(/md5\(bot\.sql\) = [0-9a-f]{32}/, () => 'md5(bot.sql) = ' + md5);
// min: نشيل الأسطر اللي كلها تعليق والفارغة بس (تعليق بآخر سطر كود يبقى)
const min = out.split('\n').filter((l) => l.trim() !== '' && !/^\s*--/.test(l)).join('\n') + '\n';
if (!min.startsWith('begin;') || !min.trimEnd().endsWith('rollback;')) throw new Error('min: لازم يبدي begin; ويخلص rollback;');
if (process.argv.includes('--check')) {
  const cur = read('bot-test.sql'), curMin = fs.existsSync(path.join(dir, 'bot-test.min.sql')) ? read('bot-test.min.sql') : '';
  if (cur !== out || curMin !== min) { console.error('✗ bot-test.sql مو محدّث — شغّل: node docs/duel-bot-design/build-test.js'); process.exit(1); }
  console.log('✓ bot-test.sql محدّث (md5 ' + md5 + ')');
  process.exit(0);
}
fs.writeFileSync(path.join(dir, 'bot-test.sql'), out, 'utf8');
fs.writeFileSync(path.join(dir, 'bot-test.min.sql'), min, 'utf8');
console.log('md5(bot.sql)', md5, '| body lines', body.split('\n').length - 1,
            '| test lines', out.split('\n').length, '| min lines', min.split('\n').length - 1, '| min bytes', Buffer.byteLength(min));
