/* ============================ الأصدقاء ============================
 *
 * الصداقة تبدي من نهاية المبارزة: لاعبين عندهم حسابات ولعبوا نفس الجولة،
 * واحد يضغط «➕ صداقة» جنب الثاني، والثاني يقبل أو يرفض (js/game-duel.js).
 * هنا شاشة «أصدقائي»: الطلبات اللي وصلتك، أصدقائك وإحصائياتهم بالمبارزة،
 * والمحظورين.
 *
 * الاسم: «اسم الأصدقاء» — اسم منفصل يختاره اللاعب بنفسه (friend_name)، مو اسم
 * الحساب ولا الإيميل. أصدقاؤه يشوفونه دايماً؛ وبعد ما يراجعه المشرف ويوافق عليه
 * (قرار صاحب التطبيق 2026-12-18) يبين هم للي يدزله طلب، وللاعبين المسجّلين
 * بشاشة نهاية المبارزة بس — أثناء اللعب ماكو أسماء أبداً (js/game-duel.js).
 * لحد الموافقة الغريب يشوفه «لاعب» (أو «لاعب ٢» بالمبارزة)، وحالة المراجعة
 * تبين تحت اسمه هنا (me.review من tajammo_my_friends). لحد ما يختار اسم
 * يطلع «لاعب»، والسيرفر ما يخليه يدز طلب أو يقبل واحد بلاه (NAME_REQUIRED)
 * — فنفتحله نافذة الاسم (friendsEnsureName) ونعيد نفس الشغلة بعدها.
 * وبما إنه نص يكتبه المستخدم ويشوفه غيره، لازم الثلاثة (Apple 1.2): يوافق
 * على الشروط قبل ما يختاره، السيرفر يفلتره (tajammo_name_problem — كلام
 * مسيء، أرقام تلفون، روابط) ويكدر يوقفه (friend_name_locked)، وبكل اسم أكو
 * «بلاغ» و«حظر» — حتى بالطلب اللي يوصلك قبل ما تقبله، وجنب كل لاعب مسجّل
 * بنهاية المبارزة («🚩 بلّغ» بنفس نافذة البلاغ هنا، بالرقم مو بالحساب).
 * اللي اسمه موقوف: الطلب والقبول يرجعون NAME_LOCKED (السيرفر يفحصه قبل
 * NAME_REQUIRED) — نكتبله «اسمك موقوف لأنه خالف الشروط» بس، بلا نافذة
 * الاسم (ما يكدر يغيّره أصلاً). الرفض يمشي عادي.
 *
 * كل شي يمر بدوال السيرفر (tajammo_*) — ماكو قراءة مباشرة من الجداول، فما
 * أحد يكدر يشوف أصدقاء غيره أو يضيف نفسه. وكل اللي يرجع ننظّفه قبل الرسم.
 */

const FRIEND_REPORT_REASONS = [['name', 'اسم مسيء'], ['abuse', 'إساءة'], ['other', 'غير ذلك']];
const FRIEND_NOTE_MAX = 300;
const FRIEND_NAME_MAX = 40;                 // السيرفر ما يرجّع أكثر من ٢٠ — هذا احتياط بس بالعرض
const FRIEND_NAME_MIN_LEN = 2;              // نفس حدود السيرفر (بعد شيل المسافات الزايدة)
const FRIEND_NAME_MAX_LEN = 20;
const FRIEND_COUNT_TTL_MS = 60 * 1000;      // عدد الطلبات بالرئيسية: مرة بالدقيقة أقصى شي
const FRIEND_RESUME_MS = 15 * 1000;         // رجع للتطبيق: نحدّث إذا فات هالكثر من آخر مرة
const FRIEND_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/* حالة مراجعة اسمي للغرباء (me.review) — غيرها = null (ولا سطر) */
const FRIEND_REVIEW_STATUSES = ['pending', 'approved', 'rejected', 'needs_terms', 'locked'];

const friends = {
  uid: null,          // الحساب اللي البيانات إله — تبدّل الحساب = تنمسح
  data: null,         // آخر رد من tajammo_my_friends (بعد التنظيف)
  loading: false,
  loadSeq: 0,         // كل تحميل إله رقم — الجواب القديم ينهمل
  loadedAt: 0,
  kick: false,        // تحميل مأجّل من الرسم (شوف renderFriends)
  error: '',
  msg: null,          // { text, err }
  busy: {},           // id ← true: طلب شغّال على هذا الشخص
  confirm: null,      // { id, act: 'remove' | 'block' } — تأكيد بنفس السطر
  /* نافذة البلاغ — نسختين: kind 'user' (شاشة الأصدقاء، بالحساب): { id, name, ... }
     أو kind 'duel' (نهاية المبارزة، بالرقم): { gid, slot, label, name, ... }؛ والباقي
     للثنتين: { reason, note, block, busy, error, done, blocked, already } */
  report: null,
  termsOnly: false,   // نافذة الشروط انفتحت من «وافق على الشروط الجديدة» (بلا نافذة اسم بعدها)
  nameModal: null,    // نافذة «اسم الأصدقاء»: { value, busy, error, locked }
  gateFrom: null,     // منين انفتحت نافذة الاسم (أو الشروط قبلها): 'duel' | 'friends'
  keepName: '',       // اللي كتبه قبل ما نرجّعه للشروط (TERMS_REQUIRED) — يرجع بالنافذة بعدها
  count: 0,           // طلبات الصداقة الواصلة (شارة الرئيسية)
  countUid: null,
  countAt: 0,
  countLoading: false
};
/* شنو نسوي بعد ما يحفظ اسمه (نعيد الطلب أو القبول اللي وقف) — دالة، فبرّا
   الحالة اللي تنرسم */
let friendsNameAfter = null;

/* رسائل رموز السيرفر (tajammoRpc ← e.code) */
function friendErrorText(code){
  switch(code){
    case 'SIGNIN_REQUIRED': return 'لازم تسجّل دخول.';
    case 'NAME_REQUIRED':   return 'لازم تختار اسم يشوفه أصدقاؤك أول.';
    case 'NAME_LOCKED':     return 'اسمك موقوف لأنه خالف الشروط.';
    case 'TERMS_REQUIRED':  return 'لازم توافق على الشروط أول.';
    case 'NOT_IN_GAME':     return 'ما تكدر تضيف من هاي المبارزة — لازم سكورك ينحفظ بيها، وخلال يوم من اللعب.';
    case 'NOT_READY':       return 'هذا اللاعب بعده ما حفظ سكوره — جرّب بعد شوية.';
    case 'UNAVAILABLE':     return 'ما تكدر تضيف هذا اللاعب.';
    case 'TOO_MANY':        return 'وصلت الحد اليومي — جرّب باچر.';
    case 'NOT_FOUND':       return 'ما لكيناه — يمكن انلغى أو انحذف.';
    case 'BAD_INPUT':       return 'صار خطأ بالبيانات — جرّب مرة ثانية.';
    case 'TOO_SOON':        return 'شوية شوية — جرّب بعد ثواني.';
    case 'SLOT_TAKEN':      return 'هذا المكان بالمبارزة محفوظ لحساب ثاني.';
    case 'BAD_PROOF':       return 'ما كدرنا نتأكد من مكانك بالمبارزة.';
    default:                return 'تعذّر الاتصال — تأكد من الإنترنت وجرّب مرة ثانية.';
  }
}

/* رسائل نافذة «اسم الأصدقاء» (tajammo_set_friend_name) */
function friendNameErrorText(code){
  switch(code){
    case 'NAME_LENGTH':    return 'الاسم لازم يكون من ٢ لـ٢٠ حرف.';
    case 'NAME_CHARS':     return 'استخدم حروف وأرقام ومسافة بس (وممكن _ . -) — بلا رموز أو إيموجي.';
    case 'NAME_CONTACT':   return 'لا تكتب رقم تلفون أو رابط أو حساب سوشيال بالاسم.';
    case 'NAME_OFFENSIVE': return 'الاسم بيه كلمة غير لائقة — اختار اسم ثاني.';
    case 'NAME_LOCKED':    return 'اسمك موقوف لأنه خالف الشروط — ما تكدر تغيّره.';
    case 'TOO_MANY':       return 'غيّرت اسمك هواية اليوم — جرّب باچر.';
    default:               return friendErrorText(code);
  }
}

/* ---------------- تنظيف اللي يرجع من السيرفر ---------------- */

function friendStr(v, max){ return typeof v === 'string' ? v.trim().slice(0, max) : ''; }
function friendInt(v){ const n = Math.round(Number(v)); return isFinite(n) && n > 0 ? Math.min(n, 1e9) : 0; }
function friendId(v){ return typeof v === 'string' && FRIEND_ID_RE.test(v) ? v : null; }
/* الشكل: أرقام من متجر الكوينز بس — نفس فلتر المبارزة (رقم ما نعرفه = افتراضي) */
function friendLook(x){ return duelSafeLook({ a: x.avatar, f: x.frame, t: x.title }); }

/* اسمي: { name, has_name, locked, review } من السيرفر. الموقوف ما إله اسم يطلع،
   وإذا has_name ما وصل (رد قديم) نعتبره موجود إذا أكو اسم. review: حالة مراجعته
   للغرباء — من القائمة بس، وغيرها (أو سيرفر قديم بلاها) = null */
function friendsSanitizeMe(m){
  m = (m && typeof m === 'object') ? m : {};
  const locked = m.locked === true;
  const name = friendStr(m.name, FRIEND_NAME_MAX);
  const has = !locked && !!name && (typeof m.has_name === 'boolean' ? m.has_name : true);
  const review = FRIEND_REVIEW_STATUSES.indexOf(m.review) !== -1 ? m.review : null;
  return { name: has ? name : '', has_name: has, locked, review };
}

function friendsSanitize(d){
  d = (d && typeof d === 'object') ? d : {};
  const list = (arr, fn) => (Array.isArray(arr) ? arr : []).slice(0, 500).map(x => (x && typeof x === 'object') ? fn(x) : null).filter(Boolean);
  return {
    me: friendsSanitizeMe(d.me),
    friends: list(d.friends, f => friendId(f.id) ? {
      id: f.id, name: friendStr(f.name, FRIEND_NAME_MAX) || 'لاعب', look: friendLook(f),
      games: friendInt(f.duel_games), wins: friendInt(f.duel_wins),
      /* أقصى سكور ممكن بأي جولة: ٧ × ٢٠٠ = ١٤٠٠ (زيادة السرعة لحد ١٠٠). 3.3/3.4 تحدّه
         ١٠٥٠ — عرض بس، المحفوظ بالسيرفر صحيح */
      best: Math.min(friendInt(f.duel_best), DUEL_Q_COUNT * DUEL_PTS_MAX)
    } : null),
    incoming: list(d.incoming, r => (friendId(r.request_id) && friendId(r.id)) ? {
      req: r.request_id, id: r.id, name: friendStr(r.name, FRIEND_NAME_MAX) || 'لاعب', look: friendLook(r)
    } : null),
    outgoing: friendInt(d.outgoing_count),
    blocked: list(d.blocked, b => friendId(b.id) ? { id: b.id, name: friendStr(b.name, FRIEND_NAME_MAX) || 'لاعب' } : null)
  };
}

/* ---------------- عدد الطلبات (شارة الرئيسية) ----------------
   ينجاب لمن تنرسم الرئيسية — بس مرة بالدقيقة أقصى شي، مو بكل رسمة —
   ولمن يرجع اللاعب للتطبيق، ولمن يسجّل دخول. */

function friendsBadgeCount(){
  return (state.user && friends.countUid === state.user.uid) ? friends.count : 0;
}

/* الرئيسية تناديها وهي ترسم: ترجع العدد المحفوظ، وتجدّده بالخلفية إذا قدم */
function friendsRequestCount(){
  friendsMaybeRefreshCount(false);
  return friendsBadgeCount();
}

function friendsMaybeRefreshCount(force){
  const u = state.user;
  if(!sb || !u || friends.countLoading) return;
  if(!force && friends.countUid === u.uid && Date.now() - friends.countAt < FRIEND_COUNT_TTL_MS) return;
  const uid = u.uid;
  if(friends.countUid !== uid){ friends.countUid = uid; friends.count = 0; }
  friends.countLoading = true;
  friends.countAt = Date.now();          // حتى لو فشل، ما نعيد قبل الدقيقة
  tajammoRpc('tajammo_friend_requests_count')
    .then(n=>{ if(state.user && state.user.uid === uid) friendsSetCount(n, uid); })
    .catch(e=> console.warn('تعذّر جلب طلبات الصداقة', e && e.code))
    .then(()=>{ friends.countLoading = false; });
}

function friendsSetCount(n, uid){
  n = Math.max(0, Math.min(999, parseInt(n, 10) || 0));
  const changed = n !== friends.count || friends.countUid !== uid;
  friends.count = n;
  friends.countUid = uid;
  friends.countAt = Date.now();
  if(changed && state.screen === 'hub' && !state.showAuthModal) render();
}

/* شي تغيّر (طلب وصل، صرتوا أصدقاء): العدد يتجدد بأول فرصة، وإذا القائمة مفتوحة تتحدث */
function friendsInvalidate(){
  friends.countAt = 0;
  if(state.screen === 'friends') friendsLoad();
}

/* دخل أو طلع أو تبدّل الحساب (من main.js) */
function friendsOnAuthChanged(){
  const uid = state.user ? state.user.uid : null;
  if(friends.uid !== uid){
    friends.uid = uid;
    friends.data = null;
    friends.loadSeq++;
    friends.loading = false;
    friends.error = '';
    friends.msg = null;
    friends.busy = {};
    friends.confirm = null;
    friends.report = null;
    friendsCloseGate(null);          // نافذة الاسم مال الحساب القديم
  }
  if(friends.countUid !== uid){ friends.count = 0; friends.countUid = null; friends.countAt = 0; }
  if(!uid) return;
  friendsMaybeRefreshCount(false);
  if(state.screen === 'friends' && !friends.data && !friends.loading) friendsLoad();
}

/* رجع للتطبيق: يمكن وصله طلب وهو برّا */
document.addEventListener('visibilitychange', ()=>{
  if(document.visibilityState !== 'visible' || !state.user) return;
  if(Date.now() - friends.countAt > FRIEND_RESUME_MS) friendsMaybeRefreshCount(true);
  if(state.screen === 'friends' && !friends.loading && Date.now() - friends.loadedAt > FRIEND_RESUME_MS) friendsLoad();
});

/* ---------------- القائمة ---------------- */

function openFriends(){
  friends.msg = null;
  friends.error = '';
  friends.confirm = null;
  friends.report = null;
  friendsCloseGate('friends');
  /* التحميل يبدي قبل الرسم (loading = true) حتى الرسم ما يبدي تحميل ثاني */
  friendsLoad();
  goto('friends');
}

function friendsRender(){ if(state.screen === 'friends') render(); }

async function friendsLoad(){
  if(!sb || !state.user){ friendsRender(); return; }
  const uid = state.user.uid;
  const seq = ++friends.loadSeq;
  friends.loading = true;
  friends.error = '';
  friendsRender();
  let data = null, code = '';
  try{ data = await tajammoRpc('tajammo_my_friends'); }
  catch(e){ code = (e && e.code) || 'NETWORK'; }
  if(seq !== friends.loadSeq || !state.user || state.user.uid !== uid) return;   // أحدث منه شغّال، أو تبدّل الحساب
  friends.loading = false;
  friends.loadedAt = Date.now();
  if(code){
    friends.error = friendErrorText(code);
    /* عندنا قائمة قديمة: تبقى ظاهرة، ونكتب إن التحديث ما صار */
    if(friends.data && !friends.msg) friends.msg = { text: friends.error, err: true };
  } else {
    friends.uid = uid;
    friends.data = friendsSanitize(data);
    friendsSetCount(friends.data.incoming.length, uid);
  }
  friendsRender();
}

/* السيرفر كال NAME_LOCKED (اسمي موقوف لأنه خالف الشروط — يفحصه قبل
   NAME_REQUIRED): نعلّمه موقوف عندنا هم، فشاشة الأصدقاء تكتب «اسمك موقوف»
   وما نفتح نافذة الاسم أبداً — بس رسالة (friendErrorText) */
function friendsMarkLocked(uid){
  if(friends.data && friends.uid === uid) friends.data.me = { name: '', has_name: false, locked: true, review: 'locked' };
}

/* أي عملية على شخص: نمنع الضغط المكرر، وبعدها نعيد تحميل القائمة من السيرفر.
   retry: إذا السيرفر كال NAME_REQUIRED (ما عنده «اسم الأصدقاء») نفتح نافذة
   الاسم، وبعد ما يحفظه نعيدها. NAME_LOCKED: رسالة بس، بلا نافذة */
async function friendsAct(id, call, okText, retry){
  if(!state.user || !friendId(id) || friends.busy[id]) return;
  const uid = state.user.uid;
  friends.busy[id] = true;
  friends.msg = null;
  friends.confirm = null;
  friendsRender();
  let needName = false;
  try{
    await call();
    if(state.user && state.user.uid === uid) friends.msg = { text: okText, err: false };
  }catch(e){
    const code = e && e.code;
    if(state.user && state.user.uid === uid){
      if(code === 'NAME_LOCKED') friendsMarkLocked(uid);
      if(code === 'NAME_REQUIRED' && retry) needName = true;
      else friends.msg = { text: friendErrorText(code), err: true };
    }
  }
  delete friends.busy[id];
  if(!state.user || state.user.uid !== uid) return;
  if(needName){ friendsEnsureName(retry, 'friends'); return; }
  friends.countAt = 0;
  await friendsLoad();
}

function friendsRespond(req, id, accept){
  return friendsAct(id, ()=> tajammoRpc('tajammo_respond_friend_request', { p_request_id: req, p_accept: !!accept }),
    accept ? 'صرتوا أصدقاء ✓' : 'رفضت الطلب',
    accept ? ()=> friendsRespond(req, id, true) : null);     // الرفض ما يحتاج اسم
}
function friendsRemove(id){
  return friendsAct(id, ()=> tajammoRpc('tajammo_remove_friend', { p_user: id }), 'انشال من أصدقائك');
}
function friendsBlock(id){
  return friendsAct(id, ()=> tajammoRpc('tajammo_block_user', { p_user: id }),
    'انحظر — ما يكدر يضيفك، وما يطلع عندك');
}
function friendsUnblock(id){
  return friendsAct(id, ()=> tajammoRpc('tajammo_unblock_user', { p_user: id }), 'انلغى الحظر');
}

/* ---------------- البلاغ ---------------- */

function openFriendReport(id, name){
  if(!friendId(id)) return;
  friends.report = { kind: 'user', id, name: name || 'لاعب', reason: '', note: '', block: false, busy: false, error: '', done: false, blocked: false, already: false };
  render();
}

/* «🚩 بلّغ» جنب لاعب بنهاية المبارزة (js/game-duel.js): نفس النافذة، بس بالرقم
   (gid + slot) — السيرفر يحلّه لحساب داخل مجموعتي بس، والمتصفح ما يعرف حساب
   اللاعب أبداً. label = «لاعب ٢»، name = اسمه إذا كان يبين بالشاشة (من السيرفر) */
function openDuelReport(gid, slot, label, name){
  slot = parseInt(slot, 10);
  if(!state.user || typeof gid !== 'string' || !DUEL_GID_RE.test(gid) || !(slot >= 1 && slot <= DUEL_MAX_PLAYERS)) return;
  friends.report = { kind: 'duel', gid, slot, label: label || 'لاعب', name: typeof name === 'string' ? name : '',
                     reason: '', note: '', block: false, busy: false, error: '', done: false, blocked: false, already: false };
  render();
}

/* جولة جديدة أو طلعة من المبارزة (duelCloseEndModals): نافذة البلاغ مال الجولة اللي
   فاتت تنسد — بلا رسم */
function friendsCloseDuelReport(){
  if(friends.report && friends.report.kind === 'duel') friends.report = null;
}

function closeFriendReport(){
  const r = friends.report;
  friends.report = null;
  render();
  /* شاشة الأصدقاء: الحظر شال اللاعب من القائمة. بالمبارزة duelOnReported حدّثت الصف */
  if(r && r.blocked && r.kind !== 'duel') friendsLoad();
}

/* رسائل البلاغ/الحظر من نهاية المبارزة (tajammo_duel_report / tajammo_duel_block) —
   نفس رموز طلب الصداقة، بس الجملة تناسب الشغلة */
function friendDuelModErrorText(code, act){
  const block = act === 'block';
  switch(code){
    case 'NOT_IN_GAME': return 'ما تكدر ' + (block ? 'تحظر' : 'تبلّغ') + ' من هاي المبارزة — لازم سكورك ينحفظ بيها، وخلال يوم من اللعب.';
    case 'UNAVAILABLE': return block ? 'ما تكدر تحظر هذا اللاعب.' : 'ما تكدر تبلّغ عن هذا اللاعب.';
    default:            return friendErrorText(code);
  }
}

async function submitFriendReport(){
  const r = friends.report;
  if(!r || r.busy) return;
  if(!r.reason){ r.error = 'اختار سبب البلاغ.'; render(); return; }
  if(!sb || !state.user){ r.error = 'تحتاج اتصال إنترنت وحساب حتى ترسل البلاغ.'; render(); return; }
  r.busy = true; r.error = ''; render();
  const note = (r.note || '').trim().slice(0, FRIEND_NOTE_MAX);
  try{
    if(r.kind === 'duel'){
      const data = await tajammoRpc('tajammo_duel_report', { p_game_id: r.gid, p_slot: r.slot, p_reason: r.reason, p_note: note || null });
      r.already = !!(data && data.already === true);
      if(r.block){
        try{ await tajammoRpc('tajammo_duel_block', { p_game_id: r.gid, p_slot: r.slot }); r.blocked = true; }
        catch(e){ r.blockFailed = true; }
      }
      /* الصف ببطاقة النهاية: «🚩» يختفي، والحظر يشيل الاسم فوراً */
      if(typeof duelOnReported === 'function') duelOnReported(r.gid, r.slot, r.blocked);
    } else {
      await tajammoRpc('tajammo_report_user', { p_user: r.id, p_reason: r.reason, p_note: note || null });
      if(r.block){
        try{ await tajammoRpc('tajammo_block_user', { p_user: r.id }); r.blocked = true; }
        catch(e){ r.blockFailed = true; }
      }
    }
    r.done = true;
  }catch(e){
    r.error = r.kind === 'duel' ? friendDuelModErrorText(e && e.code, 'report') : friendErrorText(e && e.code);
  }
  r.busy = false;
  if(friends.report === r) render();
}

/* ---------------- «اسم الأصدقاء» ----------------
   friendsEnsureName(onDone, from): يفتح نافذة الاسم — وإذا بعده ما وافق على
   الشروط، الشروط أول (نفس نافذة نشر الفئات بنص يناسب، js/custom-topics.js).
   بعد ما ينحفظ الاسم نسوي onDone (نعيد الطلب أو القبول اللي وقف).
   كل شي بالحالة (friends.nameModal) — فلو انرسمت الشاشة تحتها (المبارزة
   تتحدّث) النافذة ترجع بنفس اللي مكتوب. from: 'duel' | 'friends' — النافذة
   تطلع بس على شاشتها، وتنسد إذا بدت جولة ثانية (friendsCloseGate). */

function friendCleanName(v){ return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }

function friendsMe(){
  const u = state.user;
  return (u && friends.data && friends.uid === u.uid) ? friends.data.me : null;
}

function friendsEnsureName(onDone, from){
  if(!state.user) return;
  friendsNameAfter = typeof onDone === 'function' ? onDone : null;
  friends.gateFrom = from === 'duel' ? 'duel' : 'friends';
  friends.nameModal = null;
  friends.termsOnly = false;
  if(typeof needsTermsUpdate === 'function' && needsTermsUpdate()){
    /* الاسم نص يشوفه غيره — موافقة صريحة على آخر نسخة من الشروط قبله (1.1: يبين
       بنهاية المبارزة بعد المراجعة). اللي وافق على 1.0 بس يرجع يوافق */
    state.showTermsModal = true;
    state.termsFor = 'friends';
    state.termsError = '';
    render();
    return;
  }
  friendsOpenNameModal();
}

function friendsOpenNameModal(){
  const me = friendsMe();
  const keep = friends.keepName;
  friends.keepName = '';
  friends.nameModal = { value: keep || ((me && me.has_name) ? me.name : ''), busy: false, error: '', locked: !!(me && me.locked) };
  render();
}

/* من نافذة الشروط (custom-topics.js): وافق ← نكمل للاسم، رجع ← نلغي.
   «وافق على الشروط الجديدة» (termsOnly): عنده اسم أصلاً — بس نحدّث القائمة حتى
   حالة المراجعة تتبدّل (needs_terms ← pending أو approved) */
function friendsAfterTerms(){
  if(!state.user || !friends.gateFrom) return;
  if(friends.termsOnly){
    friends.termsOnly = false;
    friends.gateFrom = null;
    friends.msg = { text: 'انحفظت موافقتك ✓ — اسمك يبين للاعبين بنهاية المبارزة بعد ما نراجعه.', err: false };
    friendsLoad();
    return;
  }
  friendsOpenNameModal();
}
function friendsCancelTerms(){
  friends.gateFrom = null;
  friends.keepName = '';
  friends.termsOnly = false;
  friendsNameAfter = null;
}

/* «وافق على الشروط الجديدة» (سطر الحالة needs_terms): نافذة الشروط بس، بلا نافذة اسم */
function friendsAcceptNewTerms(){
  if(!state.user) return;
  friendsNameAfter = null;
  friends.nameModal = null;
  friends.keepName = '';
  friends.gateFrom = 'friends';
  friends.termsOnly = true;
  friends.msg = null;
  state.showTermsModal = true;
  state.termsFor = 'friends';
  state.termsError = '';
  render();
}

/* سد نافذة الاسم (والشروط إذا انفتحت عشانها) — بلا رسم. from: نسد بس إذا
   انفتحت من هذا المكان؛ null = أي مكان (مثلاً تبدّل الحساب) */
function friendsCloseGate(from){
  if(from && friends.gateFrom !== from) return;
  friends.nameModal = null;
  friends.gateFrom = null;
  friends.keepName = '';
  friends.termsOnly = false;
  friendsNameAfter = null;
  if(state.showTermsModal && state.termsFor === 'friends'){
    state.showTermsModal = false;
    state.termsFor = null;
    state.termsError = '';
  }
}

function closeFriendNameModal(){
  friendsCloseGate(null);
  render();
}

async function submitFriendName(){
  const m = friends.nameModal;
  if(!m || m.busy || m.locked) return;
  const name = friendCleanName(m.value);
  const len = Array.from(name).length;
  /* الطول نفحصه هنا حتى ما نسأل السيرفر على الفاضي — الباقي (الحروف،
     التلفون، الكلام المسيء) السيرفر هو اللي يقرره */
  if(len < FRIEND_NAME_MIN_LEN || len > FRIEND_NAME_MAX_LEN){ m.error = friendNameErrorText('NAME_LENGTH'); render(); return; }
  if(!sb || !state.user){ m.error = friendErrorText('OFFLINE'); render(); return; }
  const uid = state.user.uid;
  m.busy = true; m.error = ''; render();
  let data = null, code = '';
  try{ data = await tajammoRpc('tajammo_set_friend_name', { p_name: name }); }
  catch(e){ code = (e && e.code) || 'NETWORK'; }
  /* انسدت وهي تنتظر، أو تبدّل الحساب */
  if(friends.nameModal !== m || !state.user || state.user.uid !== uid) return;
  if(code === 'TERMS_REQUIRED'){
    /* السيرفر ما عنده موافقتي (مثلاً حفظها ما وصل): نرجّعه لنافذة الشروط،
       وبعد ما يوافق ترجع نافذة الاسم بنفس اللي كتبه ونفس الشغلة اللي بعدها */
    state.user.termsAcceptedAt = null;
    state.user.termsVersion = null;
    friends.keepName = name;
    friends.nameModal = null;
    state.showTermsModal = true;
    state.termsFor = 'friends';
    state.termsError = '';
    render();
    return;
  }
  if(code){
    m.busy = false;
    if(code === 'NAME_LOCKED'){
      m.locked = true;
      friendsMarkLocked(uid);
    }
    m.error = friendNameErrorText(code);
    render();
    return;
  }
  const saved = friendStr(data && data.name, FRIEND_NAME_MAX) || name;
  if(friends.data && friends.uid === uid){
    /* اسم جديد = ينتظر المراجعة (الغرباء يشوفون «لاعب» لحد الموافقة). نفس الاسم = حالته
       مثل ما چانت. التحميل الجاي من السيرفر يصحّحها (مثلاً رجع لآخر اسم انوافق عليه) */
    const prev = friends.data.me || {};
    const review = (prev.has_name && prev.name === saved) ? (prev.review || null) : 'pending';
    friends.data.me = { name: saved, has_name: true, locked: false, review };
  }
  const after = friendsNameAfter;
  const from = friends.gateFrom;
  friends.nameModal = null;
  friends.gateFrom = null;
  friendsNameAfter = null;
  if(from === 'friends' && !after) friends.msg = { text: 'انحفظ اسمك ✓', err: false };
  render();
  if(after) after();
}

function renderFriendNameModal(){
  const m = friends.nameModal;
  const overlay = el(`<div class="overlay"></div>`);
  if(m.locked){
    const box = el(`<div class="q-modal" style="max-width:420px; text-align:center;">
      <div class="section-title" style="justify-content:center;">اسمك موقوف</div>
      <p style="color:var(--muted); font-size:14px; line-height:1.8; margin-bottom:16px;">
        اسمك موقوف لأنه خالف الشروط — ما تكدر تغيّره، وأصدقاؤك يشوفونك «لاعب».</p>
      <div class="btn-row" style="justify-content:center; margin-top:0;">
        <button class="btn btn-gold" id="frname-close">تم</button>
      </div>
    </div>`);
    box.querySelector('#frname-close').addEventListener('click', closeFriendNameModal);
    overlay.appendChild(box);
    return overlay;
  }
  const box = el(`<div class="q-modal" style="max-width:420px; text-align:right;">
    <div class="section-title">اختار اسم يشوفه أصدقاؤك</div>
    <div class="section-sub" style="margin-bottom:12px;">يطلع لأصدقائك؛ وبعد ما نراجعه، للي تدزله طلب وللاعبين بنهاية المبارزة.</div>
    <div class="field">
      <input type="text" id="frname-in" maxlength="${FRIEND_NAME_MAX_LEN}" placeholder="مثلاً: أبو علي" autocomplete="off"
             value="${escapeAttr(m.value || '')}"/>
    </div>
    <div class="fr-name-rules">من ٢ لـ٢٠ حرف · بلا أرقام تلفون أو روابط أو كلام مسيء</div>
    ${m.error ? `<div style="color:var(--rose); font-size:13px; margin:8px 0 0;">${escapeAttr(m.error)}</div>` : ''}
    <div class="btn-row" style="justify-content:center; margin-top:14px;">
      <button class="btn btn-gold" id="frname-save" ${m.busy ? 'disabled' : ''}>${m.busy ? '...' : 'احفظ الاسم'}</button>
      <button class="btn btn-ghost" id="frname-cancel">إلغاء</button>
    </div>
  </div>`);
  const input = box.querySelector('#frname-in');
  input.addEventListener('input', e=>{ m.value = e.target.value; });
  input.addEventListener('keydown', e=>{ if(e.key === 'Enter') submitFriendName(); });
  box.querySelector('#frname-save').addEventListener('click', submitFriendName);
  box.querySelector('#frname-cancel').addEventListener('click', closeFriendNameModal);
  overlay.appendChild(box);
  return overlay;
}

/* يُنادى من render(): نافذة الاسم (على شاشتها بس)، أو نافذة البلاغ — فوق شاشة الأصدقاء
   (kind 'user')، أو فوق بطاقة نهاية نفس الجولة بالمبارزة (kind 'duel') */
function renderFriendsOverlay(){
  if(!state.user) return null;
  if(friends.nameModal){
    const screen = friends.gateFrom === 'duel' ? 'duel-end' : 'friends';
    if(state.screen === screen) return renderFriendNameModal();
  }
  const r = friends.report;
  if(!r) return null;
  const duelKind = r.kind === 'duel';
  if(state.screen !== (duelKind ? 'duel-end' : 'friends')) return null;
  if(duelKind && (typeof duel === 'undefined' || duel.gid !== r.gid)) return null;   // جولة ثانية (duelCloseEndModals تسدها)
  /* «منو»: شاشة الأصدقاء اسمه؛ المبارزة رقمه، واسمه جنبه إذا چان يبين (من السيرفر — نهرّبه) */
  const who = duelKind
    ? (r.name ? `«<bdi>${escapeHtml(r.name)}</bdi>» · ${escapeHtml(r.label)}` : `«${escapeHtml(r.label)}»`)
    : `«${escapeAttr(r.name)}»`;
  const overlay = el(`<div class="overlay"></div>`);
  if(r.done){
    const blockedText = duelKind
      ? '<br>وحظرناه — ما تشوفون أسماء بعض، وما يجمعكم البحث العشوائي (إذا الثنين مسجّلين دخول)، وما يكدر يدزلك طلب.'
      : '<br>وحظرناه — ما يكدر يضيفك وما يطلع عندك.';
    const done = el(`<div class="q-modal" style="max-width:400px; text-align:center;">
      <div style="font-size:38px; margin-bottom:8px;">✓</div>
      <div class="section-title" style="justify-content:center;">${r.already ? 'بلّغت عليه قبل بهاي الجولة' : 'وصلنا بلاغك'}</div>
      <p style="color:var(--muted); font-size:14px; margin-bottom:18px;">
        ${r.already ? 'بلاغك الأول وصلنا — نراجعه خلال ٢٤ ساعة.' : 'راح نراجعه، وإذا الاسم مسيء ينوقف.'}${r.blocked ? blockedText : ''}
        ${r.blockFailed ? (duelKind ? '<br>بس الحظر ما صار — جرّب «🚫 احظر» جنبه.' : '<br>بس الحظر ما صار — جرّبه من القائمة.') : ''}
      </p>
      <div class="btn-row" style="justify-content:center; margin-top:0;">
        <button class="btn btn-gold" id="frep-close">تم</button>
      </div>
    </div>`);
    done.querySelector('#frep-close').addEventListener('click', closeFriendReport);
    overlay.appendChild(done);
    return overlay;
  }
  const modal = el(`<div class="q-modal" style="max-width:440px; text-align:right;">
    <div class="section-title">بلّغ عن لاعب</div>
    <div class="section-sub">${who} — شنو المشكلة؟</div>
    <div id="frep-reasons" style="display:flex; flex-direction:column; gap:7px; margin-bottom:14px;"></div>
    <div class="field">
      <input type="text" id="frep-note" maxlength="${FRIEND_NOTE_MAX}"
             placeholder="تفاصيل إضافية (اختياري)" value="${escapeAttr(r.note || '')}"/>
    </div>
    <label style="display:flex; align-items:flex-start; gap:8px; cursor:pointer;
           font-size:13px; color:var(--muted); margin:2px 0 12px; line-height:1.6;">
      <input type="checkbox" id="frep-block" ${r.block ? 'checked' : ''}
             style="margin-top:3px; width:auto; accent-color:var(--gold);"/>
      <span>${duelKind
        ? 'احظره هم — ما تشوفون أسماء بعض، وما يجمعكم البحث العشوائي (إذا الثنين مسجّلين دخول)، وما يكدر يدزلك طلب. تكدر تلغي الحظر من شاشة أصدقائي.'
        : 'احظره هم — ينشال من أصدقائك وما يكدر يدزلك طلب. تكدر تلغي الحظر من شاشة أصدقائي.'}</span>
    </label>
    ${r.error ? `<div style="color:var(--rose); font-size:13px; margin-bottom:10px;">${escapeAttr(r.error)}</div>` : ''}
    <div class="btn-row" style="justify-content:center; margin-top:6px;">
      <button class="btn btn-gold" id="frep-send" ${r.busy ? 'disabled' : ''}>${r.busy ? '...' : 'أرسل البلاغ'}</button>
      <button class="btn btn-ghost" id="frep-cancel">إلغاء</button>
    </div>
  </div>`);
  const box = modal.querySelector('#frep-reasons');
  FRIEND_REPORT_REASONS.forEach(([key, label])=>{
    const b = el(`<button type="button" class="btn ${r.reason === key ? 'btn-gold' : 'btn-ghost'} btn-sm"
                    style="text-align:right; justify-content:flex-start;">${escapeAttr(label)}</button>`);
    b.addEventListener('click', ()=>{ r.reason = key; r.error = ''; render(); });
    box.appendChild(b);
  });
  modal.querySelector('#frep-note').addEventListener('input', e=>{ r.note = e.target.value.slice(0, FRIEND_NOTE_MAX); });
  modal.querySelector('#frep-block').addEventListener('change', e=>{ r.block = !!e.target.checked; });
  modal.querySelector('#frep-send').addEventListener('click', submitFriendReport);
  modal.querySelector('#frep-cancel').addEventListener('click', closeFriendReport);
  overlay.appendChild(modal);
  return overlay;
}

/* ---------------- الشاشة ---------------- */

function friendFaceHtml(look){
  return `<span class="duel-face">${duelFace(look, 44, null)}</span>`;
}

/* أزرار الإزالة / الحظر / البلاغ — والتأكيد بنفس السطر (بلا confirm) */
function friendActionsEl(p, kind){
  const box = el(`<span class="fr-actions"></span>`);
  if(friends.busy[p.id]){
    box.appendChild(el(`<span class="duel-fr-note">...</span>`));
    return box;
  }
  const c = friends.confirm;
  if(c && c.id === p.id){
    box.appendChild(el(`<span class="fr-confirm">${c.act === 'block'
      ? 'تحظره؟ ينشال من أصدقائك وما يكدر يدزلك طلب'
      : 'تشيله من أصدقائك؟'}</span>`));
    const yes = el(`<button type="button" class="btn btn-danger btn-sm">إي</button>`);
    const no = el(`<button type="button" class="btn btn-ghost btn-sm">لا</button>`);
    yes.addEventListener('click', ()=>{ c.act === 'block' ? friendsBlock(p.id) : friendsRemove(p.id); });
    no.addEventListener('click', ()=>{ friends.confirm = null; render(); });
    box.appendChild(yes); box.appendChild(no);
    return box;
  }
  const btn = (label, fn, cls) => {
    const b = el(`<button type="button" class="btn ${cls || 'btn-ghost'} btn-sm">${label}</button>`);
    b.addEventListener('click', fn);
    box.appendChild(b);
  };
  if(kind === 'incoming'){
    btn('قبول', ()=> friendsRespond(p.req, p.id, true), 'btn-gold');
    btn('رفض', ()=> friendsRespond(p.req, p.id, false));
  } else {
    btn('إزالة', ()=>{ friends.confirm = { id: p.id, act: 'remove' }; render(); });
  }
  btn('حظر', ()=>{ friends.confirm = { id: p.id, act: 'block' }; render(); });
  btn('بلاغ', ()=> openFriendReport(p.id, p.name));
  return box;
}

function friendRowEl(p, kind){
  const stats = kind === 'friend'
    ? `<small class="fr-stats">⚔️ لعب ${duelNum(p.games)} · فاز ${duelNum(p.wins)} · أعلى سكور ${duelNum(p.best)}</small>`
    : `<small class="fr-stats">يريد يضيفك لأصدقائه</small>`;
  const row = el(`<div class="fr-row">
    ${friendFaceHtml(p.look)}
    <span class="fr-main">
      <b class="fr-name">${escapeAttr(p.name)}</b>
      ${duelTitleHtml(p.look)}
      ${stats}
    </span>
  </div>`);
  row.appendChild(friendActionsEl(p, kind));
  return row;
}

function renderFriends(){
  const u = state.user;
  if(!u){
    const w = el(`<div class="panel" style="text-align:center;">
      <div class="section-title" style="justify-content:center;">👥 أصدقائي</div>
      <div class="section-sub">سجّل حسابك حتى تضيف اللاعبين من المبارزة وتشوفهم هنا</div>
      <div class="btn-row" style="justify-content:center; margin-top:8px;">
        <button class="btn btn-gold" id="fr-login">سجّل حسابك</button>
      </div>
    </div>`);
    w.querySelector('#fr-login').addEventListener('click', ()=>{
      state.showAuthModal = true; state.authMode = 'signin'; state.authError = ''; render();
    });
    return w;
  }
  /* البيانات مال حساب ثاني (ما المفروض يصير — احتياط) */
  const d = (friends.data && friends.uid === u.uid) ? friends.data : null;
  const wrap = el(`<div></div>`);

  /* «اسم الأصدقاء»: اللي اختاره (ويّا «غيّر»)، أو «لاعب» لحد ما يختار، أو موقوف */
  const me = d ? d.me : null;
  const nameLine = !me
    ? `اسمك اللي يشوفه أصدقاؤك: <b class="fr-me">...</b>`
    : me.locked
      ? `<span class="fr-locked">اسمك موقوف لأنه خالف الشروط</span>`
      : me.has_name
        ? `اسمك اللي يشوفه أصدقاؤك: <b class="fr-me">${escapeAttr(me.name)}</b>
           <button type="button" class="btn btn-ghost btn-sm fr-name-btn" id="fr-name-edit">✏️ غيّر</button>`
        : `ما اخترت اسم بعد — أصدقاؤك يشوفونك «لاعب»
           <button type="button" class="btn btn-gold btn-sm fr-name-btn" id="fr-name-edit">اختار اسم</button>`;
  /* حالة مراجعة اسمي للغرباء (me.review) — سطر تحت الاسم. «موقوف» مكتوب فوق أصلاً */
  const review = (me && me.has_name && !me.locked) ? me.review : null;
  const reviewLine = !review ? ''
    : review === 'pending'
      ? `<div class="fr-review pending">⏳ اسمك بانتظار المراجعة — لحد ذاك الغرباء بالمبارزة، واللي تدزلهم طلب صداقة، يشوفونك «لاعب».</div>`
    : review === 'approved'
      ? `<div class="fr-review approved">✅ اسمك يبين للاعبين بنهاية المبارزة.</div>`
    : review === 'rejected'
      ? `<div class="fr-review rejected">اسمك ما انقبل يبين للغرباء (ولا للي تدزلهم طلب) — يبين لأصدقائك بس. تكدر تغيّره.</div>`
    : review === 'needs_terms'
      ? `<div class="fr-review needs-terms">اسمك يبين لأصدقائك بس. تريده يبين للاعبين بنهاية المبارزة (بعد مراجعتنا)؟
           <button type="button" class="btn btn-gold btn-sm fr-name-btn" id="fr-terms-accept">وافق على الشروط الجديدة</button></div>`
    : '';
  const head = el(`<div class="panel">
    <div class="section-title">👥 أصدقائي</div>
    <div class="section-sub fr-name-line" style="margin-bottom:8px;">${nameLine}</div>
    ${reviewLine}
    <div class="fr-mystats">⚔️ مبارزاتك: لعبت ${duelNum(u.duelGames || 0)} · فزت ${duelNum(u.duelWins || 0)} · أعلى سكور ${duelNum(u.duelBest || 0)}</div>
    ${friends.msg ? `<div class="fr-msg${friends.msg.err ? ' err' : ''}">${escapeAttr(friends.msg.text)}</div>` : ''}
  </div>`);
  const editName = head.querySelector('#fr-name-edit');
  if(editName) editName.addEventListener('click', ()=>{ friends.msg = null; friendsEnsureName(null, 'friends'); });
  const termsBtn = head.querySelector('#fr-terms-accept');
  if(termsBtn) termsBtn.addEventListener('click', friendsAcceptNewTerms);
  wrap.appendChild(head);

  if(!d){
    /* وصلنا للشاشة بلا بيانات وماكو تحميل شغّال (مثلاً رجوع بعد تبديل الحساب) — نبديه
       بعد الرسم (مو من داخله) ومرة وحدة */
    if(!friends.loading && !friends.error && !friends.kick){
      friends.kick = true;
      setTimeout(()=>{ friends.kick = false; if(state.screen === 'friends' && !friends.loading) friendsLoad(); }, 0);
    }
    const p = el(`<div class="panel" style="text-align:center;">
      <div class="section-sub">${friends.error ? escapeAttr(friends.error) : '...جاري التحميل'}</div>
      ${friends.error ? '<div class="btn-row" style="justify-content:center; margin-top:8px;"><button class="btn btn-gold" id="fr-retry">حاول مرة ثانية</button></div>' : ''}
    </div>`);
    const retry = p.querySelector('#fr-retry');
    if(retry) retry.addEventListener('click', friendsLoad);
    wrap.appendChild(p);
    return wrap;
  }

  if(d.incoming.length){
    const box = el(`<div class="panel">
      <div class="section-title" style="font-size:16px;">طلبات صداقة (${duelNum(d.incoming.length)})</div>
    </div>`);
    d.incoming.forEach(r => box.appendChild(friendRowEl(r, 'incoming')));
    wrap.appendChild(box);
  }

  const list = el(`<div class="panel">
    <div class="section-title" style="font-size:16px;">أصدقائك (${duelNum(d.friends.length)})</div>
    ${d.outgoing ? `<div class="section-sub" style="margin-bottom:8px;">⏳ طلبات دزّيتها وتنتظر الموافقة: ${duelNum(d.outgoing)}</div>` : ''}
  </div>`);
  if(d.friends.length){
    d.friends.forEach(f => list.appendChild(friendRowEl(f, 'friend')));
  } else {
    const empty = el(`<div class="fr-empty">
      <div>ماعندك أصدقاء بعد.</div>
      <div>بنهاية أي مبارزة، اضغط «➕ صداقة» جنب اللاعب اللي تريده (لازم هو هم عنده حساب) — ولمن يقبل يطلع هنا.</div>
      <div class="btn-row" style="justify-content:center; margin-top:12px;">
        <button class="btn btn-gold btn-sm" id="fr-duel">⚔️ العب مبارزة</button>
      </div>
    </div>`);
    empty.querySelector('#fr-duel').addEventListener('click', ()=>{ if(typeof openDuel === 'function') openDuel(); });
    list.appendChild(empty);
  }
  wrap.appendChild(list);

  if(d.blocked.length){
    const box = el(`<div class="panel">
      <div class="section-sub" style="margin-bottom:6px;">المحظورين (${duelNum(d.blocked.length)}) — ما يكدرون يضيفوك ولا يطلعون عندك</div>
    </div>`);
    d.blocked.forEach(b=>{
      const row = el(`<div class="fr-blocked">
        <span>${escapeAttr(b.name)}</span>
        <button type="button" class="btn btn-ghost btn-sm" ${friends.busy[b.id] ? 'disabled' : ''}>${friends.busy[b.id] ? '...' : 'إلغاء الحظر'}</button>
      </div>`);
      row.querySelector('button').addEventListener('click', ()=> friendsUnblock(b.id));
      box.appendChild(row);
    });
    wrap.appendChild(box);
  }

  wrap.appendChild(el(`<div class="section-sub" style="text-align:center;">
    اسمك يطلع لأصدقائك، وبنهاية المبارزة للاعبين المسجّلين بعد ما نوافق عليه — أثناء اللعب ماكو أسماء.</div>`));
  return wrap;
}
