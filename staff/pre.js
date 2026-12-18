/* ============================ صفحة الفريق — قبل ملفات اللعبة ============================
 *
 * هذا الملف لازم ينحمّل بعد مكتبة supabase وقبل js/db-and-supabase.js.
 *
 * ليش؟ js/db-and-supabase.js يسوي عميل اللعبة (sb) بـ createClient العادي، وهذا
 * العميل لو ترك على حاله ياخذ أي جلسة محفوظة بالمتصفح. صفحة الفريق تنفتح على
 * نفس الدومين مال نسخة الويب، فإذا واحد من الفريق مسجّل بحسابه هناك، اللعب يطلع
 * «عنده حساب» وزر الصداقة يبين للاعب. فنلزم أول عميل (عميل اللعبة) يكون بلا جلسة
 * أبداً: ما يحفظ، ما يقرا، ما يجدّد. يعني عضو الفريق يلعب كضيف بلا حساب.
 *
 * والحساب الحقيقي (إيميل وكلمة سر عضو الفريق) يعيش بعميل ثاني منفصل بمفتاح
 * تخزين ثاني، ونستخدمه بس لدوال لوحة الفريق (tajammo_staff_*). ما يلمس اللعب.
 */
(function(){
  if(typeof window.supabase === 'undefined' || !window.supabase ||
     typeof window.supabase.createClient !== 'function') return;

  const lib = window.supabase;
  const origCreate = lib.createClient;
  let gameDone = false;
  let url = '', key = '';
  let authClient = null;

  /* إعدادات عميل اللعبة: بلا جلسة نهائياً */
  const GAME_AUTH = {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
    storageKey: 'tajammo-staff-game'
  };
  /* إعدادات عميل الفريق: يحفظ الجلسة (حتى ما يكتب كلمة السر كل مرة) بمفتاح خاص بيه */
  const STAFF_AUTH = {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storageKey: 'tajammo-staff-auth'
  };

  lib.createClient = function(u, k, opts){
    if(gameDone) return origCreate.apply(this, arguments);
    gameDone = true;
    url = u; key = k;
    const o = Object.assign({}, opts || {});
    o.auth = Object.assign({}, (opts && opts.auth) || {}, GAME_AUTH);
    return origCreate.call(this, u, k, o);
  };

  /* عميل الفريق — ينسوى أول مرة ينطلب، بنفس الرابط والمفتاح العام مال اللعبة */
  window.staffAuthClient = function(){
    if(authClient) return authClient;
    if(!url || !key) return null;          // عميل اللعبة بعده ما انسوى (ماكو نت للمكتبة؟)
    authClient = origCreate.call(lib, url, key, { auth: Object.assign({}, STAFF_AUTH) });
    return authClient;
  };

  /* للاختبار والتشخيص بس: شنو انطى لكل عميل */
  window.__staffAuthOpts = { game: GAME_AUTH, staff: STAFF_AUTH };

  /* الخطوة ٢ (Web Push): الـservice worker (staff/sw.js) ينسجّل من staff.js بعد الدخول —
     مو هنا، لأن هذا الملف شغلته بس العميلين. */
})();
