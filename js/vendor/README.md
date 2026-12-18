# مكتبات محفوظة ويّا التطبيق

## supabase.js

- النسخة: **@supabase/supabase-js 2.120.1** — ملف `dist/umd/supabase.js` من الحزمة كما هو، بلا تعديل
  (الرخصة: MIT — `supabase.LICENSE.txt`).
- sha256: `cd6b2c20154d569a06b18f3e73493db0e2d59b2ae44dd8317a046a8613ca5246`
- ليش محفوظة هنا: قبل چانت تنزل من unpkg.com وقت فتح التطبيق. بلا نت ما تنزل
  (فلا حساب ولا محتوى)، وبنت «متصل بس ماكو إنترنت» السكربت يعلّك ويوكّف كل
  اللي بعده — الشاشة تبقى فاضية. هسه تنحزم ويّا التطبيق.

### شلون تحدّثها

```powershell
npm pack @supabase/supabase-js@<النسخة>
tar -xzf supabase-supabase-js-<النسخة>.tgz
```

انسخ `package/dist/umd/supabase.js` لهنا بنفس الاسم، وحدّث رقم النسخة والـsha256 فوك،
وشغّل `npm test`. ابقى على 2.x — الكود يستعمل `supabase.createClient` بصيغة النسخة ٢.
