/* ============================ صفحة الفريق — service worker (إشعارات بس) ============================
 *
 * شغلته وحدة: لمن يوصل إشعار (Web Push) من دالة tajammo-staff-notify نطلّعه، ولمن عضو الفريق
 * يضغطه نفتح صفحة الفريق (أو نرجّعه لها إذا مفتوحة) ونكلها «go» — هي تاخذ اللاعب.
 *
 * ⚠️ ماكو fetch handler عن قصد: هذا الملف ما يكيّش ولا يخدم أي ملف (لا ملفات اللعبة بـ../js ولا
 * الصفحة نفسها) — كلشي ينزل من النت عادي، فما يصير أبداً إن الفريق يلعب بنسخة قديمة.
 *
 * ينسجّل من staff.js بـ scope './' (يعني /tajammo-game/staff/ بس، مو اللعبة). وهذا الملف بلا
 * ?v= (المتصفح يفحص تحديثه وحده كل ما تنفتح الصفحة) — فـstamp.js ما يلمسه.
 *
 * شكل الإشعار من السيرفر (JSON، بلا أي شي عن اللاعب):
 *   {"web_push":8030,"mutable":true,"kind":"search"|"test","notification":{"title","body","navigate","lang","dir","tag"}}
 * web_push: 8030 = Declarative Web Push. ويّا "mutable": true الآيفون 18.4+ هم يشغّل هذا الملف (push
 * ← نطلّعه إحنا، والضغط ← notificationclick ← الصفحة المفتوحة تاخذ {go:1} بلا ما تنعاد)؛ وإذا هذا
 * الملف ما طلّع شي، الآيفون يطلّعه من نفس الـJSON. الأندرويد والآيفون الأقدم: نقرا نفس الشكل هنا.
 * إذا الرسالة فاضية أو خربانة نطلّع إشعار عام، لأن المتصفح يلزمنا نطلّع شي.
 */

const SW_TAG = 'tajammo-duel';
/* الإشعار العام — إذا الرسالة ما انقرت */
const SW_GENERIC = { title: '🔔 فريق تجمّع', body: 'افتح صفحة الفريق — يمكن أكو لاعب يدوّر' };

function swScope(){
  try{ return self.registration.scope; }catch(e){ return ''; }
}

/* الرابط اللي ينفتح بالضغط: لازم داخل صفحة الفريق — غير هيچ نرجع للافتراضي (?go=1) */
function swUrl(u){
  const scope = swScope();
  const def = scope ? new URL('./?go=1', scope).href : './?go=1';
  if(typeof u !== 'string' || !u || !scope) return def;
  try{
    const abs = new URL(u, scope).href;
    return abs.indexOf(scope) === 0 ? abs : def;
  }catch(e){ return def; }
}

function swIcon(){
  const scope = swScope();
  try{ return new URL('icon-192.png', scope).href; }catch(e){ return 'icon-192.png'; }
}

/* نص قصير (حتى إشعار غريب ما يطلع طويل) */
function swText(s, max, def){
  s = (typeof s === 'string') ? s.trim() : '';
  if(!s) return def;
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

/* من بيانات الإشعار ← [العنوان، الخيارات] */
function swBuild(data){
  let p = null;
  try{ p = data ? data.json() : null; }catch(e){ p = null; }
  const n = (p && typeof p === 'object' && p.notification && typeof p.notification === 'object') ? p.notification : null;
  const kind = p && (p.kind === 'search' || p.kind === 'test') ? p.kind : '';
  const title = swText(n && n.title, 80, SW_GENERIC.title);
  const opts = {
    body: swText(n && n.body, 200, SW_GENERIC.body),
    tag: SW_TAG,
    renotify: true,                      // نفس التاك: الجديد يرن مرة ثانية (مو يبدّل بصمت)
    requireInteraction: kind === 'search', // البحث: يبقى لحد ما يضغطه أو يشيله
    lang: 'ar',
    dir: 'rtl',
    icon: swIcon(),
    /* بلا badge: الأندرويد يريدها صورة بلون واحد وشفافة — الأيقونة الملوّنة تطلع مربع أبيض */
    data: { url: swUrl(n && n.navigate), kind: kind }
  };
  if(kind === 'search') opts.vibrate = [250, 120, 250, 120, 250];
  return [title, opts];
}

self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(self.clients.claim()); });

self.addEventListener('push', e => {
  const b = swBuild(e.data);
  e.waitUntil(self.registration.showNotification(b[0], b[1]));
});

self.addEventListener('notificationclick', e => {
  const n = e.notification;
  const url = swUrl(n && n.data && n.data.url);
  try{ n.close(); }catch(err){}
  e.waitUntil((async () => {
    const scope = swScope();
    let list = [];
    try{ list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); }catch(err){ list = []; }
    /* بس نوافذ صفحة الفريق (نفس الـorigin بيه نسخة الويب مال اللعبة — هذيچ ما نلمسها) */
    const mine = list.filter(c => c && typeof c.url === 'string' && scope && c.url.indexOf(scope) === 0);
    const c = mine.find(x => x.focused) || mine.find(x => x.visibilityState === 'visible') || mine[0];
    if(c){
      try{ if(typeof c.focus === 'function') await c.focus(); }catch(err){}
      /* الصفحة مفتوحة: نكلها تاخذ اللاعب هسه (نفس ?go=1) */
      try{ c.postMessage({ go: 1 }); }catch(err){}
      return;
    }
    if(self.clients.openWindow) await self.clients.openWindow(url);
  })());
});

/* المتصفح بدّل الاشتراك لحاله: نشترك من جديد بنفس المفتاح. الحفظ بالسيرفر يصير من الصفحة
   أول ما تنفتح (هي اللي عندها جلسة عضو الفريق — هنا ماكو) */
self.addEventListener('pushsubscriptionchange', e => {
  const old = e.oldSubscription;
  const key = old && old.options && old.options.applicationServerKey;
  if(!key || !self.registration.pushManager) return;
  e.waitUntil(self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }).catch(() => null));
});
