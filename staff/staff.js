/* ============================ فريق تجمّع — صفحة الدوام ============================
 *
 * صفحة خاصة بفريق التطبيق (staff/ — مو جزء من التطبيق ولا من www/). عضو الفريق
 * يسجّل بإيميله وكلمة سره، يبدي «دوام»، والصفحة تسأل السيرفر كل ثانيتين
 * (tajammo_staff_poll). إذا أكو لاعب يدوّر على «لاعب عشوائي» من ٥ ثواني أو أكثر
 * وما لكى أحد، السيرفر يطابقه ويّا عضو الفريق (تلقائي، أو يدوي بزر)، واللاعب
 * يشوف «لكينالك لاعب!» عادي — نفس الغرفة العشوائية بالضبط.
 *
 * القواعد (قرارات صاحب التطبيق 2026-12-16، ومكتوبة بـ support/terms/privacy):
 *   - عضو الفريق إنسان حقيقي يلعب بصدق، بلا أي صلاحية إضافية.
 *   - يلعب كضيف بلا حساب (staff/pre.js يلزم عميل اللعبة بلا جلسة): ما ينحفظله
 *     سكور، وماكو زر صداقة وياه. نتيجة اللاعب نفسه تنحفظ عادي إذا مسجّل.
 *   - الصفحة أبداً ما تنادي tajammo_duel_match — ما تدوّر بالطابور العام أبداً.
 *
 * شلون تشتغل ويّا اللعبة: نحمّل نفس ملفات js/ (بلا main.js)، وبعدين هذا الملف
 * يبدّل كم دالة عامة (function declarations — تنبدّل بالاسم):
 *   render (نلف عليها)، renderScreen، duelHome، duelFail، duelRandomLost،
 *   duelSearchStart، duelSearchOpen، duelSearchPoll، duelRandom، duelPick (نلف)،
 *   duelShowQuestion (نلف). التطبيق نفسه ما يتغيّر ولا حرف.
 *   ومن 3.6 «🔁 جولة ثانية» تصويت — وعضو الفريق يصوّت بنفسه مثل أي لاعب (يضغط الزر
 *   ببطاقة النهاية). الصفحة ما تصوّت عنه: اللاعب يشوف «اللاعب الثاني يريد جولة ثانية»
 *   بس إذا عضو الفريق ضغطها فعلاً («لعب بصدق»، القسم ٧). واللاعب (صاحب الغرفة دايماً)
 *   يكدر يبدي بلاه بـ«ابدأ هسه».
 *
 * كل طلب للسيرفر إله مهلة (STAFF_RPC_MS)، وكل جواب يوصل بعد ما الحالة تبدّلت
 * (أنهى الدوام، طلع، مدّد...) ينهمل (STAFF.gen) — حتى ولا طلب عالق يوكّف الصفحة،
 * ولا جواب قديم يرجّع حالة قديمة.
 *
 * الخطوة ٢: إشعارات Web Push (قسم «الإشعارات» تحت + staff/sw.js). الصفحة المخفية ما تسأل، فالسيرفر
 * (trigger على الطابور ← دالة tajammo-staff-notify) يدز إشعار لعضو الفريق اللي بالدوام وصفحته مو
 * قدامه. يضغطه ← الصفحة تنفتح بـ?go=1 (أو الـservice worker يدزلها {go:1}) وتطلب لاعب ٢٠ ثانية حتى
 * باليدوي. الإشعار نفسه ما بيه ولا شي عن اللاعب (وقت السؤال وكم واحد ينتظر بس).
 */

const STAFF_POLL_MS = 2000;          // كل شكد نسأل السيرفر (وطلب واحد بالمرة)
const STAFF_RPC_MS = 8000;           // طلب ما رجع خلال هالكثر = فشل (نعيد بالـbackoff) — ولا طلب يعلك للأبد
const STAFF_HEART_MS = 20000;        // باللعبة: نخبّر السيرفر «بعدني ألعب» (playing_until = +٦٠ ثانية)
const STAFF_END_MS = 60000;          // بطاقة النهاية: إذا اللاعب ما بدا جولة ثانية نرجع للانتظار
const STAFF_LEFT_MS = 2500;          // اللاعب طلع أو الغرفة انسدت: نخليه يقرا السبب وبعدين نرجع
const STAFF_BACKOFF_MAX_MS = 15000;  // أخطاء النت: نبطّي لحد هالكثر
const STAFF_QUIT_ARM_MS = 3000;      // «طلعة» بنص اللعبة: الضغطة الثانية خلال هالكثر بس
const STAFF_CATCH_MS = 20000;        // فتح من الإشعار: نطلب لاعب لحد هالكثر (حتى باليدوي)
const STAFF_GO_MAX_MS = 120000;      // ?go=1 أقدم من هيچ (بقى بشاشة الدخول هواية) = ما ناخذ أحد وحدنا
const STAFF_PUSH_ME_MS = 60000;      // رجع للصفحة: نقرا حالة الإشعارات من السيرفر مرة كل دقيقة أقصى شي
/* دالة الإشعارات (Supabase Edge، verify_jwt مطفّي): الصفحة تناديها بس بـ{"op":"init"} — حتى تسوي
   مفتاح VAPID إذا بعده ما موجود. المفتاح السري ما يطلع من السيرفر أبداً */
const STAFF_NOTIFY_URL = (typeof SUPABASE_URL === 'string' ? SUPABASE_URL : 'https://pajxormplmloivyankji.supabase.co') +
  '/functions/v1/tajammo-staff-notify';
const STAFF_DUTY_CHOICES = [[60, 'ساعة'], [120, 'ساعتين'], [240, '٤ ساعات'], [720, '١٢ ساعة']];
const STAFF_AUTO_KEY = 'tajammo.staff.auto';
const STAFF_PUSH_WANT_KEY = 'tajammo.staff.push';   // '1' = هذا الجهاز چان مفعّل الإشعارات (ينشال بـ«شيل» وبالخروج)
const STAFF_TITLE = 'فريق تجمّع';
const STAFF_ROOM_SCREENS = ['duel-wait', 'duel-play', 'duel-end'];
/* قواعد الفريق (القسم ٧ بسجل الامتثال) — تنعرض بشاشة الدخول وتحت اللوحة */
const STAFF_RULES = 'العب طبيعي وبصدق. لا تحاول تعرف منو اللاعب، ولا تضيفه ولا تراسله، ولا تكتب تقييمات للتطبيق. ' +
  'ولا تدوّر «لاعب عشوائي» من تطبيق المتجر بموبايلك — إلا إذا وضع تجربة الإعلانات شغّال (٧ ضغطات على الشعار).';

/* أرقام تنبدّل من الاختبار (window.__staffPollMs ...) — مثل __duelPollMs باللعبة */
function staffMs(key, def){
  const v = window[key];
  return (typeof v === 'number' && v > 0) ? v : def;
}

const STAFF = {
  phase: 'boot',       // boot | signin | checking | off | standby | game
  gen: 0,              // يزيد بكل تبديل حالة — الجواب اللي طلع طلبه قبلها ينهمل
  auth: null,          // عميل الفريق (حسابه الحقيقي) — لدوال tajammo_staff_* بس
  label: '',
  dutyUntil: 0,        // ms — نهاية الدوام (من السيرفر)
  claimsOn: false,     // المطابقة مفتوحة من الإدارة؟ (tajammo_staff_settings)
  grace: 5,            // ثواني نخليها للاعبين الحقيقيين قبل ما ناخذ أحد
  auto: false,         // ⚡ تلقائي / ✋ يدوي — يبقى بهذا الجهاز
  ticket: '',          // تذكرة الانتظار (٣٢ hex) — جديدة بعد كل لعبة
  doneRoom: '',        // غرفة خلصناها — نخبّر السيرفر بأول سؤال بعدها
  room: '',
  secs: 0,
  inflight: false,
  timer: null,
  fails: 0,
  busy: false,         // «ابدأ/مدّد/أنهي» بالطريق (أو الأسئلة تتحمّل) — الأزرار مقفولة
  dup: false,          // جهاز ثاني لنفس الحساب شغّال
  pollWarn: false,     // الرسالة الحالية من حالة سؤال (in_game/duplicate) — تنشال بأول idle
  note: '', noteKind: '',
  board: null,         // آخر جواب idle (المنتظرين، الفريق، اليوم)
  lastWaiting: 0,      // كم واحد چان ينتظر — التنبيه لمن يصير من ٠ لأكثر
  claimNext: false,    // ضغط «⚔️ خذ أقدم لاعب» — السؤال الجاي يطلب
  heart: null,
  endRound: -1, endTimer: null, endFast: false, leftTimer: null,
  answered: {},        // gid:رقم السؤال ← جاوب (مو «خلص الوقت»)
  guarded: {},         // gid ← فحصنا «ما جاوبت»
  backQueued: false,
  quitArmed: null,     // «طلعة» انضغطت مرة — ننتظر التأكيد
  authLost: false,     // الجلسة راحت وهو بلعبة — شاشة الدخول بعد ما يرجع
  wake: null,
  audio: null,
  audioMissed: 0,      // تنبيهات ما طلع صوتها (الصوت مقفول) — للتشخيص
  flash: null,
  alarms: [],          // سجل التنبيهات (للاختبار والتشخيص)
  polls: 0,
  goAt: 0,             // انفتحت من إشعار (?go=1 أو رسالة الـservice worker) — ننتظر نوصل للانتظار
  catchUntil: 0,       // لحد هالوقت كل سؤال يطلب لاعب (p_claim) حتى باليدوي
  catchNote: false,    // الرسالة الحالية «فتحت من الإشعار»
  push: {              // إشعارات هذا الجهاز (قسم «الإشعارات» تحت)
    srv: null,         // tajammo_staff_me().push — null = السيرفر بعده بلا إشعارات، فالبطاقة ما تبين
    env: '',           // ok | ios-install | ios-old | unsupported
    reg: null,         // تسجيل الـservice worker (sw.js)
    perm: 'default',
    sub: null,         // اشتراك هذا الجهاز
    saved: null,       // null ما نعرف (فتحة جديدة) | true انحفظ بالسيرفر | false فشل الحفظ
    savedEp: '',
    ready: false,      // خلص الفحص الأول (المفتاح والاشتراك)
    prepping: false,
    prepGen: 0,        // يزيد بكل فحص جديد أو خروج — الفحص القديم يوكف
    busy: false,
    initTried: false,
    meAt: 0,
    note: '', noteKind: ''
  }
};
try{ STAFF.auto = localStorage.getItem(STAFF_AUTO_KEY) === '1'; }catch(e){}

function staffOnDuty(){ return STAFF.dutyUntil > Date.now(); }
function staffNum(n){ return duelNum(n); }
function staffEsc(s){ return escapeAttr(String(s == null ? '' : s)); }

/* «ثانية وحدة»، «ثانيتين»، «٣ ثواني»، «١٥ ثانية» */
function staffSecs(n){
  n = Math.max(0, Math.floor(Number(n) || 0));
  if(n === 1) return 'ثانية وحدة';
  if(n === 2) return 'ثانيتين';
  return staffNum(n) + (n >= 3 && n <= 10 ? ' ثواني' : ' ثانية');
}

function staffClock(ms){
  const d = new Date(ms);
  let h = d.getHours();
  const m = d.getMinutes();
  const pm = h >= 12;
  h = h % 12 || 12;
  return staffNum(h) + ':' + staffNum(String(m).padStart(2, '0')) + (pm ? ' م' : ' ص');
}

/* وعد ما يرجع خلال ms = خطأ TIMEOUT (ونلغي الطلب إذا نكدر) */
function staffWithin(p, ms, onTimeout){
  return new Promise((resolve, reject) => {
    let done = false;
    const t = setTimeout(() => {
      if(done) return;
      done = true;
      try{ if(onTimeout) onTimeout(); }catch(e){}
      reject(new Error('TIMEOUT'));
    }, ms);
    Promise.resolve(p).then(
      v => { if(done) return; done = true; clearTimeout(t); resolve(v); },
      e => { if(done) return; done = true; clearTimeout(t); reject(e); });
  });
}

/* الجلسة راحت (طلع من جهاز ثاني، انتهت، تبدّلت كلمة السر...): الطلب يروح بلا حساب
   (anon) والسيرفر يرفض دوال الفريق — هذا مو «النت» */
function staffIsAuthError(err, status){
  const code = String((err && err.code) || '');
  const msg = String((err && err.message) || '');
  return status === 401 || code === '42501' || /^PGRST30\d$/.test(code) || /jwt/i.test(msg) ||
         /permission denied for function tajammo_staff/i.test(msg);
}

async function staffRpc(name, params){
  if(!STAFF.auth) throw new Error('OFFLINE');
  let q = STAFF.auth.rpc(name, params || {});
  let ctrl = null;
  if(q && typeof q.abortSignal === 'function' && typeof AbortController === 'function'){
    ctrl = new AbortController();
    q = q.abortSignal(ctrl.signal);
  }
  const res = await staffWithin(q, staffMs('__staffRpcMs', STAFF_RPC_MS), () => { if(ctrl) ctrl.abort(); });
  if(res && res.error){
    const e = new Error(String(res.error.message || 'RPC_ERROR'));
    if(staffIsAuthError(res.error, res.status)) e.staffAuth = true;
    throw e;
  }
  return res ? res.data : null;
}

function staffSay(text, kind){
  STAFF.note = text || '';
  STAFF.noteKind = kind || '';
  const n = document.getElementById('staff-note');
  if(n){ n.className = 'staff-note' + (STAFF.noteKind ? ' ' + STAFF.noteKind : ''); n.textContent = STAFF.note; }
}

/* ============================ التنبيه: صوت + اهتزاز + عنوان يرمش ============================ */

/* الصوت شغّال هسه؟ (مو «انفتح مرة» — آيفون يسدّه لمن تطلع من الصفحة أو يقفل الموبايل
   أو تجي مكالمة، ويحتاج ضغطة جديدة) */
function staffAudioReady(){ return !!(STAFF.audio && STAFF.audio.state === 'running'); }

/* المتصفح ما يطلّع صوت إلا بعد ضغطة من المستخدم — فنفتحه بكل ضغطة لمن يكون مسدود
   (شوف مستمع الضغطات تحت). يرجّع وعد الفتح (أو null) */
function staffUnlockAudio(){
  try{
    if(!STAFF.audio){
      const AC = window.AudioContext || window.webkitAudioContext;
      if(!AC) return null;
      /* آيفون: حتى يطلع الصوت والموبايل على الصامت — قبل ما نسوي الصوت */
      try{ if(navigator.audioSession) navigator.audioSession.type = 'playback'; }catch(e){}
      STAFF.audio = new AC();
      try{ STAFF.audio.addEventListener('statechange', ()=> staffDraw()); }catch(e){}
    }
    if(STAFF.audio.state !== 'running' && STAFF.audio.state !== 'closed'){
      const p = STAFF.audio.resume();
      if(p && typeof p.then === 'function'){ p.then(()=> staffDraw(), ()=>{}); return p; }
    }
  }catch(e){}
  return null;
}

function staffBeep(times){
  const ctx = STAFF.audio;
  if(!ctx || ctx.state !== 'running'){
    /* الصوت مسدود: نحاول نفتحه (يمكن ينفتح بلا ضغطة)، ونبيّن زر «🔈 شغّل الصوت» */
    STAFF.audioMissed++;
    if(ctx && ctx.state !== 'closed'){ try{ const p = ctx.resume(); if(p && p.catch) p.catch(()=>{}); }catch(e){} }
    staffDraw();
    return;
  }
  try{
    let t = ctx.currentTime + 0.02;
    for(let i = 0; i < times; i++){
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'square';
      o.frequency.value = i % 2 ? 660 : 990;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + 0.25);
      t += 0.32;
    }
  }catch(e){}
}

function staffFlashTitle(text){
  clearInterval(STAFF.flash);
  let n = 0;
  document.title = text;
  STAFF.flash = setInterval(()=>{
    n++;
    document.title = n % 2 ? STAFF_TITLE : text;
    if(n >= 16){ clearInterval(STAFF.flash); STAFF.flash = null; document.title = STAFF_TITLE; }
  }, 600);
}

/* kind: wait (أحد صار ينتظر) | match (دخلناك بلعبة) | noanswer (ما جاوبت) | conn (الغرفة ما انفتحت عندك) */
const STAFF_ALARM_TITLES = { match: '⚔️ دخلناك ويّا لاعب!', noanswer: '⚠️ ما جاوبت', conn: '⚠️ تعذّر الاتصال', wait: '🔔 لاعب يدوّر!' };
function staffAlarm(kind){
  STAFF.alarms.push(kind);
  staffBeep(kind === 'match' ? 6 : 4);
  try{ if(navigator.vibrate) navigator.vibrate([250, 120, 250, 120, 250]); }catch(e){}
  staffFlashTitle(STAFF_ALARM_TITLES[kind] || STAFF_ALARM_TITLES.wait);
  /* الصفحة المخفية ما تسأل، فـ«wait» ما يرن وهي مخفية — هذاك يجي من السيرفر كإشعار (قسم «الإشعارات») */
}

/* ============================ الشاشة تبقى شاعلة (Wake Lock) ============================ */

async function staffWake(){
  if(!staffOnDuty() || document.visibilityState !== 'visible') return;
  if(STAFF.wake || !('wakeLock' in navigator)){ staffDraw(); return; }
  try{
    const lock = await navigator.wakeLock.request('screen');
    STAFF.wake = lock;
    lock.addEventListener('release', ()=>{ if(STAFF.wake === lock){ STAFF.wake = null; staffDraw(); } });
  }catch(e){ STAFF.wake = null; }
  staffDraw();                         // «🔆 الشاشة تبقى شاعلة» أو التحذير
}
function staffSleep(){
  const l = STAFF.wake;
  STAFF.wake = null;
  if(l){ try{ l.release(); }catch(e){} }
}

/* ============================ السؤال كل ثانيتين ============================ */

/* بس إذا: بالدوام، ننتظر (مو باللعبة)، والصفحة قدامه. مخفية = ما نسأل —
   السيرفر يعتبره راح بعد ٦ ثواني */
function staffCanPoll(){
  return STAFF.phase === 'standby' && staffOnDuty() && document.visibilityState === 'visible' && !!STAFF.auth;
}

function staffSchedule(ms){
  clearTimeout(STAFF.timer);
  STAFF.timer = null;
  /* الدوام خلص لحاله (السيرفر رجّع duty_until فاضي، أو ساعة الجهاز عبرته) */
  if(STAFF.phase === 'standby' && STAFF.auth && !staffOnDuty()){ staffDutyEnded(); return; }
  if(!staffCanPoll()) return;
  STAFF.timer = setTimeout(staffPoll, Math.max(0, ms));
}

async function staffPoll(){
  STAFF.timer = null;
  if(STAFF.inflight) return;
  if(STAFF.phase === 'standby' && !staffOnDuty()){ staffDutyEnded(); return; }
  if(!staffCanPoll()) return;
  if(!STAFF.ticket) STAFF.ticket = duelNewTicket();
  const params = {
    p_ticket: STAFF.ticket,
    p_ver: DUEL_PROTO_VER,
    p_auto: !!STAFF.auto,
    /* فتح من الإشعار (STAFF.catchUntil): نطلب حتى باليدوي — p_auto يبقى مثل ما هو */
    p_claim: !!(STAFF.auto || STAFF.claimNext || STAFF.catchUntil > Date.now()),
    p_done_room: STAFF.doneRoom || null
  };
  STAFF.claimNext = false;
  const gen = STAFF.gen;
  STAFF.inflight = true;
  STAFF.polls++;
  let data = null, err = null;
  try{ data = await staffRpc('tajammo_staff_poll', params); }
  catch(e){ err = e; }
  STAFF.inflight = false;
  if(gen !== STAFF.gen){
    /* الحالة تبدّلت والطلب بالطريق: الجواب قديم — نهمله (إلا «مو من الفريق»)، ونسأل
       من جديد إذا بعدنا ننتظر (السؤال الأول بالحالة الجديدة انمنع لأن هذا چان بالطريق) */
    if(data && data.status === 'not_staff' && (STAFF.phase === 'standby' || STAFF.phase === 'off')){ staffNotStaff(); return; }
    /* إلا المطابقة: السيرفر خلاص حط اللاعب بغرفتنا — إذا بعدنا ننتظر (مثلاً مدّد وهو بالطريق) ندخل،
       حتى اللاعب ما يبقى ينتظر ضيف ما يجي */
    if(data && data.status === 'matched' && STAFF.phase === 'standby'){ staffOnPoll(data); return; }
    staffSchedule(0);
    return;
  }
  if(err && err.staffAuth){ staffAuthLost(); return; }
  if(err || !data || typeof data !== 'object'){
    STAFF.fails++;
    staffSay('تعذّر الاتصال — نعيد المحاولة', 'warn');
    STAFF.pollWarn = false;
    staffDraw();
    staffSchedule(Math.min(STAFF_BACKOFF_MAX_MS, staffMs('__staffPollMs', STAFF_POLL_MS) * Math.pow(2, STAFF.fails)));
    return;
  }
  if(STAFF.fails){ STAFF.fails = 0; staffSay('', ''); }
  staffOnPoll(data);
}

/* رسالة من حالة سؤال — تنشال بأول «idle» */
function staffPollNote(text){
  STAFF.pollWarn = true;
  staffSay(text, 'warn');
}

function staffOnPoll(d){
  switch(d.status){
    case 'not_staff':
      staffNotStaff();
      return;
    case 'matched': {
      /* بس إذا بعدنا ننتظر (مو أنهى الدوام أو طلع والطلب بالطريق) */
      if(STAFF.phase !== 'standby') return;
      const m = duelMatchOf(d);
      if(!m || m.role !== 'guest'){ STAFF.ticket = duelNewTicket(); break; }
      STAFF.doneRoom = '';
      STAFF.dup = false;
      staffStartGame(m.room, m.secs);
      return;
    }
    case 'in_game':
      /* نفس الجهاز بعد تحديث الصفحة بنص لعبة، أو جهاز ثاني — السيرفر يعتبره بلعبة لحد دقيقة */
      staffPollNote('حسابك بلعبة (هنا قبل التحديث أو بجهاز ثاني) — ننتظر دقيقة');
      break;
    case 'duplicate':
      /* الجهاز الثاني يسأل هسه: هذا يبقى يتفرّج بس، وإذا ذاك سكّر هذا يكمل وحده */
      STAFF.dup = true;
      staffPollNote('شغّال على جهاز ثاني — هذا الجهاز ينتظر');
      break;
    case 'expired':
      STAFF.ticket = duelNewTicket();
      break;
    case 'bad_input':
      STAFF.ticket = duelNewTicket();
      break;
    case 'idle':
      STAFF.doneRoom = '';
      STAFF.dup = false;
      if(STAFF.pollWarn){ STAFF.pollWarn = false; staffSay('', ''); }
      /* فتح من الإشعار وخلصت الـ٢٠ ثانية بلا لاعب: سبقنا أحد، أو اللاعب لكى خصم أو طلع */
      if(STAFF.catchUntil && Date.now() >= STAFF.catchUntil){
        STAFF.catchUntil = 0;
        if(STAFF.catchNote){ STAFF.catchNote = false; staffSay('ماكو لاعب جاهز هسه — يمكن لكى خصم أو طلع 👍', 'info'); }
      }
      staffApplyBoard(d);
      break;
    default:
      break;
  }
  staffDraw();
  staffSchedule(staffMs('__staffPollMs', STAFF_POLL_MS));
}

function staffApplyBoard(d){
  STAFF.board = d;
  STAFF.claimsOn = !!d.claims_enabled;
  if(Number.isInteger(d.grace_secs)) STAFF.grace = d.grace_secs;
  if('duty_until' in d) STAFF.dutyUntil = d.duty_until ? Date.parse(d.duty_until) || 0 : 0;
  const n = Array.isArray(d.waiting) ? d.waiting.length : 0;
  /* المطابقة مسدودة من الإدارة = ما يكدر يسوي شي، فما نرن */
  if(n > 0 && STAFF.lastWaiting === 0 && STAFF.phase === 'standby' && STAFF.claimsOn) staffAlarm('wait');
  STAFF.lastWaiting = n;
}

/* طلب وحيد بلا مطابقة — حتى نعرض اللوحة وهو خارج الدوام */
async function staffPeek(){
  if(!STAFF.auth || STAFF.inflight || STAFF.phase !== 'off') return;
  if(!STAFF.ticket) STAFF.ticket = duelNewTicket();
  const gen = STAFF.gen;
  STAFF.inflight = true;
  let d = null, err = null;
  try{
    d = await staffRpc('tajammo_staff_poll', { p_ticket: STAFF.ticket, p_ver: DUEL_PROTO_VER,
      p_auto: !!STAFF.auto, p_claim: false, p_done_room: STAFF.doneRoom || null });
  }catch(e){ err = e; }
  STAFF.inflight = false;
  if(gen === STAFF.gen){
    if(err && err.staffAuth){ staffAuthLost(); return; }
    if(d && d.status === 'not_staff'){ staffNotStaff(); return; }
    if(d && d.status === 'idle'){ STAFF.doneRoom = ''; STAFF.board = d; STAFF.claimsOn = !!d.claims_enabled;
      if(Number.isInteger(d.grace_secs)) STAFF.grace = d.grace_secs; }
    if(d && d.status === 'duplicate') STAFF.dup = true;
    staffDraw();
  }
  /* بدا الدوام وهذا الطلب بالطريق: سؤاله الأول انمنع — نبديه هسه */
  if(STAFF.phase === 'standby') staffSchedule(0);
}

/* ============================ اللعبة ============================ */

function staffStartGame(room, secs){
  clearTimeout(STAFF.timer); STAFF.timer = null;
  STAFF.gen++;
  STAFF.phase = 'game';
  STAFF.room = room;
  STAFF.secs = secs;
  STAFF.endRound = -1; STAFF.endFast = false;
  STAFF.answered = {}; STAFF.guarded = {};
  STAFF.backQueued = false;
  STAFF.catchUntil = 0; STAFF.catchNote = false; STAFF.goAt = 0;
  staffDisarmQuit();
  staffSay('', '');
  STAFF.pollWarn = false;
  staffAlarm('match');
  staffHeartbeat();
  clearInterval(STAFF.heart);
  STAFF.heart = setInterval(staffHeartbeat, staffMs('__staffHeartMs', STAFF_HEART_MS));
  staffWake();
  staffDraw();
  /* نفس دخول اللاعب العشوائي كضيف: مهلة ١٢ ثانية، الوجود، والرجعة من الخلفية */
  duelRandomJoin(room, null, secs);
}

function staffHeartbeat(){
  if(STAFF.phase !== 'game' || !STAFF.room) return;
  staffRpc('tajammo_staff_playing', { p_room: STAFF.room }).catch(()=>{});
}

/* رجعة للانتظار: بعد ما تخلص اللعبة، أو اللاعب طلع/ما وصل، أو الغرفة فشلت.
   تذكرة جديدة، ونخبّر السيرفر بالسؤال الجاي إن الغرفة القديمة خلصت */
function staffBack(reason){
  if(STAFF.phase !== 'game') return;
  STAFF.gen++;
  clearInterval(STAFF.heart); STAFF.heart = null;
  clearTimeout(STAFF.endTimer); STAFF.endTimer = null;
  clearTimeout(STAFF.leftTimer); STAFF.leftTimer = null;
  staffDisarmQuit();
  STAFF.doneRoom = STAFF.room;
  STAFF.room = '';
  STAFF.ticket = duelNewTicket();
  STAFF.lastWaiting = 0;              // إذا أكو أحد ينتظر هسه، نرن من جديد
  STAFF.phase = staffOnDuty() ? 'standby' : 'off';
  if(STAFF.phase === 'off') staffSleep();
  staffSay(reason || '', reason ? 'info' : '');
  leaveDuel();                        // إذا بعدنا بالغرفة: «bye» عادي مثل أي لاعب يطلع
  state.history = [];
  state.screen = 'hub';
  render();
  if(STAFF.authLost){ staffAuthLost(); return; }   // الجلسة راحت وهو يلعب
  if(STAFF.phase === 'standby') staffSchedule(0);
  else staffPeek();
}

/* ما جاوب على السؤال الأول ولا الثاني: يمكن مو قدام الموبايل. نطلع طبيعي،
   نطفّي التلقائي (حتى ما ياخذ لاعب ثاني ويتركه)، ونرن */
function staffNoAnswer(){
  const wasAuto = STAFF.auto;
  staffSetAuto(false);
  staffAlarm('noanswer');
  staffBack('ما جاوبت — رجعناك للانتظار' + (wasAuto ? ' وطفّينا التلقائي' : ''));
}

function staffSetAuto(on){
  STAFF.auto = !!on;
  try{ localStorage.setItem(STAFF_AUTO_KEY, on ? '1' : '0'); }catch(e){}
}

/* بعد كل رسم للعبة: نعرف وين صار عضو الفريق */
function staffSync(){
  document.body.classList.toggle('staff-game', STAFF.phase === 'game');
  if(STAFF.phase !== 'game'){ staffDraw(); return; }
  const inRoom = STAFF_ROOM_SCREENS.indexOf(state.screen) !== -1 && duel.phase !== 'idle';
  if(!inRoom){
    /* طلع من الغرفة بأي طريق (زر، رجوع...) — نرجع للانتظار بعد ما يخلص هذا الرسم */
    if(!STAFF.backQueued){
      STAFF.backQueued = true;
      setTimeout(()=>{ STAFF.backQueued = false; staffBack(''); }, 0);
    }
    return;
  }
  if(duel.phase === 'left' && !STAFF.leftTimer){
    STAFF.leftTimer = setTimeout(()=>{
      STAFF.leftTimer = null;
      if(STAFF.phase === 'game' && duel.phase === 'left') staffBack(duel.endReason || 'انتهت المبارزة');
    }, staffMs('__staffLeftMs', STAFF_LEFT_MS));
  }
  if(duel.phase === 'end'){
    const fast = !!duel.endReason;     // اللاعب طلع بالنهاية — ما ننتظر جولة ثانية
    if(STAFF.endRound !== duel.round || (fast && !STAFF.endFast)){
      STAFF.endRound = duel.round;
      STAFF.endFast = fast;
      const r = duel.round;
      clearTimeout(STAFF.endTimer);
      STAFF.endTimer = setTimeout(()=>{
        STAFF.endTimer = null;
        if(STAFF.phase === 'game' && duel.phase === 'end' && duel.round === r)
          staffBack(fast ? (duel.endReason || 'اللاعب طلع') : 'خلصت المبارزة — رجعنا للانتظار');
      }, fast ? staffMs('__staffLeftMs', STAFF_LEFT_MS) : staffMs('__staffEndMs', STAFF_END_MS));
    }
  } else if(STAFF.endRound !== -1 && duel.phase !== 'end'){
    /* اللاعب بدا جولة ثانية بنفس الغرفة — نكمل وياه */
    clearTimeout(STAFF.endTimer); STAFF.endTimer = null;
    STAFF.endRound = -1; STAFF.endFast = false;
  }
}

/* ============================ تبديلات دوال اللعبة ============================ */

const staffOrig = {
  render: render,
  renderScreen: renderScreen,
  duelPick: duelPick,
  duelShowQuestion: duelShowQuestion
};

render = function(){
  staffOrig.render.apply(this, arguments);
  staffSync();
};

/* بصفحة الفريق ماكو رئيسية ولا شاشة مبارزة ولا بحث — بس غرفة اللعب.
   غير هيچ اللوحة (#staff) هي اللي تبين، و#app مخفي */
renderScreen = function(){
  if(STAFF_ROOM_SCREENS.indexOf(state.screen) !== -1) return staffOrig.renderScreen.apply(this, arguments);
  return el('<div class="staff-hold"></div>');
};

/* البحث العام والرجوع للبداية: أبداً. كلها ترجعنا للانتظار */
duelRandomLost = function(self){
  if(self){
    /* اتصالي أنا بالغرفة ما انفتح (نت، Realtime): اللاعب ينتظر ١٢ ثانية ويرجع يدوّر —
       ولو ناخذه مرة ثانية ونفشل، يطلعله «ما لكينا أحد». فنطفّي التلقائي ونرن */
    const wasAuto = STAFF.auto;
    staffSetAuto(false);
    staffAlarm('conn');
    staffBack('تعذّر الاتصال بالغرفة — رجعنا للانتظار' + (wasAuto ? ' وطفّينا التلقائي' : ''));
    return;
  }
  staffBack('اللاعب طلع قبل ما يدخل — رجعنا للانتظار');
};
duelSearchStart = function(){ if(STAFF.phase === 'game') staffBack(''); };
duelSearchOpen = function(){ if(STAFF.phase === 'game') staffBack(''); return null; };
duelSearchPoll = function(){};
duelRandom = function(){};
duelHome = function(){
  if(STAFF.phase === 'game'){ staffBack(''); return; }
  leaveDuel();
  state.history = [];
  state.screen = 'hub';
  render();
};
duelFail = function(msg){
  if(STAFF.phase === 'game'){ staffBack(msg || 'الغرفة ما زبطت — رجعنا للانتظار'); return; }
  leaveDuel();
};

/* ردود الفعل: الفريق يشوفها ويسكّت بس — ما يدز أبداً (قواعد الفريق: ما يتواصل ويّا
   اللاعب). كل طرق الإرسال بـgame-duel.js تمر من duelRxCanSend، والقائمة بلا إيموجي ولا
   جمل (staff.css) — يبقى «🔇 سكّت» ومفتاح «ردود الفعل» بس */
duelRxCanSend = function(){ return false; };

/* «ما جاوبت»: نسجّل كل جواب حقيقي (مو «خلص الوقت»)... */
duelPick = function(idx){
  const before = duel.myPick, i = duel.i, gid = duel.gid, wasQ = duel.phase === 'question';
  const r = staffOrig.duelPick.apply(this, arguments);
  if(STAFF.phase === 'game' && wasQ && before === null && typeof duel.myPick === 'number' && duel.myPick >= 0)
    STAFF.answered[gid + ':' + i] = true;
  return r;
};
/* ...وقبل السؤال الثالث نفحص: ولا جواب على الأول والثاني = نطلع */
duelShowQuestion = function(i){
  if(STAFF.phase === 'game' && i >= 2 && duel.gid && !STAFF.guarded[duel.gid]){
    STAFF.guarded[duel.gid] = true;
    if(!STAFF.answered[duel.gid + ':0'] && !STAFF.answered[duel.gid + ':1']){ staffNoAnswer(); return; }
  }
  return staffOrig.duelShowQuestion.apply(this, arguments);
};

/* ============================ الدخول والدوام ============================ */

/* رسالة Supabase بالإنكليزي ← جملة يفتهمها أي واحد */
function staffLoginError(err){
  const m = String((err && err.message) || '');
  if(/invalid login credentials/i.test(m)) return 'الإيميل أو كلمة السر غلط';
  if(/email not confirmed/i.test(m)) return 'الإيميل بعده ما متأكّد';
  if(m === 'TIMEOUT' || /fetch|network/i.test(m)) return 'تعذّر الدخول — تأكد من الإنترنت';
  return 'تعذّر الدخول — حاول مرة ثانية';
}

async function staffLogin(){
  const em = (document.getElementById('staff-em') || {}).value || '';
  const pwEl = document.getElementById('staff-pw');
  const pw = pwEl ? pwEl.value : '';
  if(!em.trim() || !pw){ staffSay('اكتب الإيميل وكلمة السر', 'err'); return; }
  if(!STAFF.auth){ staffSay('تعذّر الاتصال — تأكد من الإنترنت', 'err'); return; }
  staffSay('جاري الدخول…', 'info');
  let r;
  try{ r = await staffWithin(STAFF.auth.auth.signInWithPassword({ email: em.trim(), password: pw }), 2 * staffMs('__staffRpcMs', STAFF_RPC_MS)); }
  catch(e){ r = { error: e }; }
  if(pwEl) pwEl.value = '';             // كلمة السر ما تبقى بالصفحة
  if(!r || r.error){
    staffSay(staffLoginError(r && r.error), 'err');
    return;
  }
  await staffEnter();
}

async function staffEnter(){
  STAFF.gen++;
  STAFF.phase = 'checking';
  staffSay('', '');
  staffDraw();
  let d;
  try{ d = await staffRpc('tajammo_staff_me', {}); }
  catch(e){
    if(e && e.staffAuth){ staffAuthLost(); return; }
    STAFF.phase = 'signin';
    staffSay('تعذّر التحقق — تأكد من الإنترنت', 'err');
    staffDraw();
    return;
  }
  if(!d || d.status !== 'ok'){ await staffNotStaff(); return; }
  STAFF.label = d.label || '';
  STAFF.dutyUntil = d.duty_until ? Date.parse(d.duty_until) || 0 : 0;
  STAFF.claimsOn = !!d.claims_enabled;
  if(Number.isInteger(d.grace_secs)) STAFF.grace = d.grace_secs;
  STAFF.ticket = duelNewTicket();
  STAFF.push.srv = staffPushSrv(d.push);
  STAFF.push.meAt = Date.now();
  staffPushPrep();                       // بالخلفية: المفتاح والاشتراك (وحفظه من جديد)
  if(staffOnDuty()){
    if(!(await staffBankReady())){ STAFF.phase = 'off'; staffDraw(); staffGoApply(); return; }
    STAFF.gen++;
    STAFF.phase = 'standby';
    staffSay('', '');
    staffWake();
    staffGoApply();                      // انفتحت من إشعار: أول سؤال يطلب لاعب
    staffDraw();
    staffSchedule(0);
  } else {
    STAFF.phase = 'off';
    staffGoApply();
    staffDraw();
    staffPeek();
  }
}

/* الأسئلة: اللاعب (صاحب الغرفة) يدز أرقام الأسئلة، وإحنا نجيب نصّها من بنكنا */
async function staffBankReady(){
  staffSay('جاري تحميل الأسئلة…', 'info');
  try{ await ensureCategoryDatabase(); staffSay('', ''); return true; }
  catch(e){ staffSay('تعذّر تحميل الأسئلة — تأكد من الإنترنت', 'err'); return false; }
}

/* بس صفحة الفريق بهذا المتصفح (scope: 'local') — مو كل أجهزة الحساب (تطبيق المتجر،
   جهاز الفريق الثاني). الافتراضي بـ supabase-js چان «global» */
async function staffSignOut(){
  try{ if(STAFF.auth) await STAFF.auth.auth.signOut({ scope: 'local' }); }catch(e){}
}

async function staffNotStaff(){
  clearTimeout(STAFF.timer); STAFF.timer = null;
  STAFF.gen++;
  staffSleep();
  STAFF.phase = 'signin';
  STAFF.label = '';
  STAFF.dutyUntil = 0;
  STAFF.board = null;
  STAFF.pollWarn = false;
  staffPushReset();
  staffSay('هذا الحساب مو من الفريق', 'err');
  await staffSignOut();
  staffDraw();
}

/* الجلسة انتهت أو انشالت: نرجع لشاشة الدخول (بلا signOut — هي أصلاً راحت) */
function staffAuthLost(){
  /* بنص لعبة: ما نترك اللاعب — نكمل وياه ونطلع لشاشة الدخول بعد ما نرجع (staffBack) */
  if(STAFF.phase === 'game'){ STAFF.authLost = true; return; }
  STAFF.authLost = false;
  clearTimeout(STAFF.timer); STAFF.timer = null;
  STAFF.gen++;
  staffSleep();
  STAFF.phase = 'signin';
  STAFF.label = ''; STAFF.dutyUntil = 0; STAFF.board = null;
  STAFF.fails = 0; STAFF.pollWarn = false;
  staffPushReset();
  staffSay('انتهت الجلسة — ادخل مرة ثانية', 'err');
  staffDraw();
}

async function staffSetDuty(minutes){
  staffUnlockAudio();                    // هاي ضغطة — نفتح الصوت هسه
  if(STAFF.busy) return;
  STAFF.busy = true;
  staffDraw();                           // الأزرار تنقفل — ما يضغط مرتين
  try{
    if(minutes > 0){
      const ok = await staffBankReady();
      staffDraw();
      if(!ok) return;
    }
    let d;
    try{ d = await staffRpc('tajammo_staff_set_duty', { p_minutes: minutes }); }
    catch(e){
      if(e && e.staffAuth){ staffAuthLost(); return; }
      staffSay('تعذّر — تأكد من الإنترنت وحاول مرة ثانية', 'err'); staffDraw(); return;
    }
    if(!d || d.status === 'not_staff'){ staffNotStaff(); return; }
    if(d.status !== 'ok'){ staffSay('تعذّر — حاول مرة ثانية', 'err'); staffDraw(); return; }
    if(STAFF.phase !== 'standby' && STAFF.phase !== 'off' && STAFF.phase !== 'game') return;   // طلع وهو بالطريق
    STAFF.gen++;                         // أي سؤال طلع قبل هذا الجواب = قديم
    STAFF.dutyUntil = d.duty_until ? Date.parse(d.duty_until) || 0 : 0;
    if(minutes > 0){
      if(STAFF.phase !== 'game'){
        STAFF.phase = 'standby';
        if(!STAFF.ticket) STAFF.ticket = duelNewTicket();
        STAFF.lastWaiting = 0;
      }
      staffWake();
      staffSay('بالدوام — خلّي الصفحة مفتوحة قدامك', 'ok');
      staffDraw();
      staffGoApply();                    // انفتحت من إشعار والأسئلة ما چانت محمّلة: هسه ناخذ اللاعب
      staffSchedule(0);
    } else {
      if(STAFF.phase === 'standby') STAFF.phase = 'off';
      clearTimeout(STAFF.timer); STAFF.timer = null;
      STAFF.catchUntil = 0; STAFF.catchNote = false;
      staffSleep();
      staffSay('انتهى الدوام — شكراً 🙏', 'info');
      staffDraw();
    }
  } finally {
    STAFF.busy = false;
    staffDraw();
  }
}

function staffDutyEnded(){
  STAFF.gen++;
  STAFF.phase = 'off';
  clearTimeout(STAFF.timer); STAFF.timer = null;
  STAFF.catchUntil = 0; STAFF.catchNote = false;
  staffSleep();
  STAFF.pollWarn = false;
  staffSay('خلص وقت الدوام', 'info');
  staffDraw();
}

async function staffLogout(){
  const wasOn = staffOnDuty();
  clearTimeout(STAFF.timer); STAFF.timer = null;
  STAFF.gen++;
  staffSleep();
  STAFF.phase = 'signin';                // قبل signOut: حتى «SIGNED_OUT» ما يحسبها جلسة انتهت
  STAFF.label = ''; STAFF.dutyUntil = 0; STAFF.board = null; STAFF.pollWarn = false;
  let sub = STAFF.push.sub;
  const reg = STAFF.push.reg;
  staffPushReset();
  staffPushWant(false);                  // اللي يدخل بعده على هذا الجهاز ما نشتركله بصمت
  staffSay('', '');
  staffDraw();
  if(wasOn){ try{ await staffRpc('tajammo_staff_set_duty', { p_minutes: 0 }); }catch(e){} }
  /* التجهيز بعده ما خلص (طلع بسرعة بعد ما دخل): نسأل المتصفح عن الاشتراك بنفسنا */
  if(!sub){
    try{
      const r = reg || (staffSwP ? await staffSwP : null);
      if(r && r.pushManager) sub = await staffWithin(r.pushManager.getSubscription(), staffMs('__staffRpcMs', STAFF_RPC_MS));
    }catch(e){ sub = null; }
  }
  /* خروج من هذا الجهاز = ما يوصله إشعار بعد (يمكن الجهاز ينطى لغيره) — قبل signOut لأن الحذف يحتاج جلسته */
  if(sub) await staffPushDrop(sub);
  await staffSignOut();
}

function staffTake(){
  staffUnlockAudio();
  if(STAFF.phase !== 'standby') return;
  STAFF.claimNext = true;
  if(!STAFF.inflight) staffSchedule(0);
}

/* «طلعة» بشريط وضع الفريق: ضغطة وحدة ما تطلّع (اللاعب يخسر لعبته) — لازم تأكيد */
function staffDisarmQuit(){
  clearTimeout(STAFF.quitArmed); STAFF.quitArmed = null;
  const q = document.getElementById('staff-quit');
  if(q){ q.textContent = 'طلعة'; q.classList.remove('armed'); }
}
function staffQuit(){
  if(STAFF.phase !== 'game') return;
  const q = document.getElementById('staff-quit');
  if(STAFF.quitArmed){ staffDisarmQuit(); staffBack('طلعت من اللعبة'); return; }
  if(q){ q.textContent = 'متأكد؟ اضغط مرة ثانية'; q.classList.add('armed'); }
  STAFF.quitArmed = setTimeout(staffDisarmQuit, staffMs('__staffQuitMs', STAFF_QUIT_ARM_MS));
}

/* ============================ فتح من الإشعار (?go=1) ============================ */

/* الإشعار انضغط: ?go=1 بالرابط (صفحة جديدة) أو {go:1} من sw.js (الصفحة مفتوحة أصلاً) */
function staffGo(){
  STAFF.goAt = Date.now();
  staffGoApply();
}

/* بالانتظار: نطلب لاعب هسه ولحد ٢٠ ثانية (حتى باليدوي — هو ضغط الإشعار، يعني يريد يلعب).
   بعده يدخل/يتحقق: نخليها لحد ما يوصل الانتظار (staffEnter ينادينا) */
function staffGoApply(){
  if(!STAFF.goAt) return;
  if(Date.now() - STAFF.goAt > staffMs('__staffGoMaxMs', STAFF_GO_MAX_MS)){ STAFF.goAt = 0; return; }
  if(STAFF.phase === 'game'){ STAFF.goAt = 0; return; }        // بلعبة أصلاً
  /* بالدوام بس الأسئلة ما تحمّلت (staffEnter رجّعه لـoff): الغلط مكتوب، والطلب يبقى لحد ما يضغط
     الدوام مرة ثانية (staffSetDuty ينادينا) — مو «إنت خارج الدوام» */
  if(STAFF.phase === 'off' && staffOnDuty()) return;
  if(STAFF.phase === 'off'){
    STAFF.goAt = 0;
    staffSay('إنت خارج الدوام — ابدأ الدوام حتى تاخذ اللاعبين', 'info');
    staffDraw();
    return;
  }
  if(STAFF.phase !== 'standby') return;
  STAFF.goAt = 0;
  STAFF.catchUntil = Date.now() + staffMs('__staffCatchMs', STAFF_CATCH_MS);
  STAFF.catchNote = true;
  STAFF.pollWarn = false;
  staffSay('⚔️ فتحت من الإشعار — ناخذ أول لاعب جاهز', 'info');
  staffDraw();
  if(!STAFF.inflight) staffSchedule(0);  // واحد بالطريق: الجاي يطلب (catchUntil)
}

/* ?go=1 ينقرا مرة وحدة وينشال من الرابط — حتى التحديث أو «إضافة للشاشة» ما يعيده */
function staffReadGo(){
  try{
    const u = new URL(location.href);
    if(u.searchParams.get('go') !== '1') return;
    STAFF.goAt = Date.now();
    u.searchParams.delete('go');
    history.replaceState(history.state, '', u.pathname + u.search + u.hash);
  }catch(e){}
}

/* ============================ الإشعارات (Web Push) ============================
 *
 * عضو الفريق يفعّلها لكل جهاز: الصفحة تسجّل sw.js، تشترك بـpushManager بمفتاح VAPID العام
 * (من tajammo_staff_me().push.vapid_public)، وتحفظ الاشتراك بـtajammo_staff_push_save.
 * الاشتراك = عنوان خدمة إشعارات المتصفح (كوكل/آبل/موزيلا/مايكروسوفت) + مفتاحين للتشفير — لجهاز
 * عضو الفريق نفسه، مو للاعبين. كل فتحة: نحفظه من جديد (السيرفر يشيله إذا خدمة الإشعارات رجّعت ٤٠٤/٤١٠).
 *
 * الآيفون: الإشعارات بس من «الشاشة الرئيسية» (iOS 16.4+)، وsubscribe لازم بنفس الضغطة — فالمفتاح
 * نجيبه وقت اللوحة تنفتح، والضغطة ما تستنى ولا طلب نت قبل subscribe.
 */

function staffIsIOS(){
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1);
}
function staffStandalone(){
  try{
    if(navigator.standalone === true) return true;
    return !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  }catch(e){ return false; }
}
/* ok | ios-install (آيفون بسفاري — لازم الشاشة الرئيسية) | ios-old (iOS أقدم من 16.4) | unsupported
   (وstaffPushPrep يحط sw-failed: يدعمها بس sw.js ما انسجّل — نعيد لمن يرجع للصفحة) */
function staffPushEnv(){
  const ok = !!navigator.serviceWorker && typeof window.PushManager !== 'undefined' && typeof window.Notification !== 'undefined';
  if(ok) return 'ok';
  if(staffIsIOS()) return staffStandalone() ? 'ios-old' : 'ios-install';
  return 'unsupported';
}
function staffPerm(){
  try{ return typeof Notification !== 'undefined' ? String(Notification.permission || 'default') : 'default'; }catch(e){ return 'default'; }
}

/* وصف قصير للجهاز (مو الـUA كامل): «Android · Chrome» — حتى عضو الفريق يعرف أجهزته، بلا بصمة */
function staffDeviceLabel(){
  const ua = navigator.userAgent || '';
  const os = /iPhone/.test(ua) ? 'iPhone'
    : (/iPad/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1)) ? 'iPad'
    : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Linux|CrOS/.test(ua) ? 'Linux' : 'other';
  /* الآيفون من الشاشة الرئيسية: الـUA بلا «Safari/» — بس هو نفسه سفاري (WebKit) */
  const br = /EdgA?\/|EdgiOS/.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung'
    : /Firefox\/|FxiOS/.test(ua) ? 'Firefox' : /CriOS|Chrome\//.test(ua) ? 'Chrome'
    : (/Safari\//.test(ua) || (staffIsIOS() && staffStandalone())) ? 'Safari' : 'other';
  return os + ' · ' + br + (staffStandalone() ? ' · app' : '');
}

/* base64url ← بايتات (مفتاح VAPID العام: ٦٥ بايت، أوله 0x04) */
function staffB64u(s){
  try{
    s = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
    while(s.length % 4) s += '=';
    const bin = atob(s);
    const a = new Uint8Array(bin.length);
    for(let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return a;
  }catch(e){ return null; }
}
function staffPushKey(){
  const s = STAFF.push.srv;
  const k = s && s.vapid_public ? staffB64u(s.vapid_public) : null;
  return (k && k.length === 65 && k[0] === 4) ? k : null;
}
/* الاشتراك معمول بنفس مفتاح السيرفر؟ (إذا المتصفح ما يرجّع المفتاح، نعتبره نفسه) */
function staffSameKey(sub, key){
  try{
    const b = sub && sub.options && sub.options.applicationServerKey;
    if(!b || !key) return true;
    const a = new Uint8Array(b);
    if(a.length !== key.length) return false;
    for(let i = 0; i < a.length; i++) if(a[i] !== key[i]) return false;
    return true;
  }catch(e){ return true; }
}

/* push من tajammo_staff_me — بالشكل المتفق عليه، وأي شي ناقص ياخذ قيمة آمنة */
function staffPushSrv(p){
  if(!p || typeof p !== 'object') return null;
  return {
    vapid_public: typeof p.vapid_public === 'string' && p.vapid_public ? p.vapid_public : null,
    devices: Number.isInteger(p.devices) ? p.devices : 0,
    muted_until: p.muted_until || null,
    notify_enabled: !!p.notify_enabled,
    sent_today: Number.isInteger(p.sent_today) ? p.sent_today : 0
  };
}
function staffPushMutedUntil(){
  const s = STAFF.push.srv;
  const t = s && s.muted_until ? Date.parse(s.muted_until) || 0 : 0;
  return t > Date.now() ? t : 0;
}

function staffPushSay(text, kind){
  STAFF.push.note = text || '';
  STAFF.push.noteKind = kind || '';
}

/* هذا الجهاز چان مفعّل؟ (حتى لو المتصفح شال الاشتراك أو مفتاح السيرفر تبدّل، نرجّعه بصمت) */
function staffPushWanted(){
  try{ return localStorage.getItem(STAFF_PUSH_WANT_KEY) === '1'; }catch(e){ return false; }
}
function staffPushWant(on){
  try{
    if(on) localStorage.setItem(STAFF_PUSH_WANT_KEY, '1');
    else localStorage.removeItem(STAFF_PUSH_WANT_KEY);
  }catch(e){}
}

/* طلع من الحساب أو انشال من الفريق: ننسى حالة السيرفر (الاشتراك نفسه يبقى بالمتصفح) */
function staffPushReset(){
  const P = STAFF.push;
  P.prepGen++; P.prepping = false;
  P.srv = null; P.ready = false; P.busy = false; P.saved = null; P.savedEp = '';
  P.note = ''; P.noteKind = ''; P.meAt = 0;
  STAFF.catchUntil = 0; STAFF.catchNote = false;
}

/* ضغط الإشعار والصفحة مفتوحة: sw.js يدزلنا {go:1} — نسمع من أول ما تنفتح الصفحة */
function staffSwListen(){
  try{
    const sw = navigator.serviceWorker;
    if(sw && typeof sw.addEventListener === 'function')
      sw.addEventListener('message', e => { if(e && e.data && e.data.go) staffGo(); });
  }catch(e){}
}

/* الـservice worker — ينسجّل بس لمن السيرفر بيه إشعارات وهذا المتصفح يدعمها، مرة وحدة بكل فتحة،
   بنفس مجلد الصفحة (scope './' = /tajammo-game/staff/). وننتظر ready (worker شغّال) — subscribe
   يرفض بلاه أول مرة. إذا فشل (نت؟) ننساه، فالمرة الجاية (رجع للصفحة) نعيد */
let staffSwP = null;
function staffSwRegister(){
  if(staffSwP) return staffSwP;
  const sw = navigator.serviceWorker;
  if(!sw || typeof sw.register !== 'function') return Promise.resolve(null);
  const p = staffSwP = Promise.resolve()
    .then(() => sw.register('sw.js', { scope: './' }))
    .then(r => r ? staffWithin(Promise.resolve(sw.ready), staffMs('__staffRpcMs', STAFF_RPC_MS)).then(x => x || r) : null)
    .then(r => r || null, () => null)
    .then(r => {
      if(r) STAFF.push.reg = r;
      else if(staffSwP === p) staffSwP = null;
      return r;
    });
  return p;
}

/* نقرا push من السيرفر من جديد (بعد init، أو لمن يرجع للصفحة) */
async function staffPushMe(){
  let d = null;
  try{ d = await staffRpc('tajammo_staff_me', {}); }
  catch(e){ if(e && e.staffAuth) staffAuthLost(); return; }
  if(d && d.status === 'not_staff'){ staffNotStaff(); return; }
  if(d && d.status === 'ok'){ STAFF.push.srv = staffPushSrv(d.push); STAFF.push.meAt = Date.now(); }
}

/* السيرفر بعده بلا مفتاح VAPID: نطلب من الدالة تسوّيه ({"op":"init"} — بلا أي شي ثاني) ونقرا من جديد */
async function staffPushInit(){
  try{
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    await staffWithin(fetch(STAFF_NOTIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ op: 'init' }),
      signal: ctrl ? ctrl.signal : undefined
    }), staffMs('__staffRpcMs', STAFF_RPC_MS), () => { if(ctrl) ctrl.abort(); });
  }catch(e){}
  await staffPushMe();
}

function staffSignedIn(){ return STAFF.phase === 'off' || STAFF.phase === 'standby' || STAFF.phase === 'game' || STAFF.phase === 'checking'; }

/* أول ما يدخل: نسجّل sw.js، نتأكد من المفتاح، ونحفظ اشتراك هذا الجهاز من جديد إذا موجود */
async function staffPushPrep(){
  const P = STAFF.push;
  const g = ++P.prepGen;
  const live = () => g === P.prepGen && staffSignedIn();
  P.prepping = true;
  try{
    P.env = staffPushEnv();
    P.perm = staffPerm();
    if(!P.srv || P.env !== 'ok') return;
    const reg = await staffSwRegister();
    if(!live()) return;
    if(!reg){ P.env = 'sw-failed'; return; }       // يدعمها بس التسجيل فشل — نعيد لمن يرجع للصفحة
    if(!reg.pushManager){ P.env = 'unsupported'; return; }
    if(!staffPushKey() && !P.initTried){ P.initTried = true; await staffPushInit(); }
    if(!live() || !P.srv) return;
    await staffPushSync(reg, live, true);
  } finally {
    if(g === P.prepGen){
      P.prepping = false;
      if(staffSignedIn()){ P.ready = true; staffDraw(); }
    }
  }
}

/* اشتراك المتصفح ← السيرفر (كل فتحة، وكل ما يرجع للصفحة):
   - مفتاح السيرفر تبدّل: الاشتراك القديم ما يوصله شي — نشيله؛
   - المتصفح شاله لحاله، أو شلناه هسه، والإذن موجود وهذا الجهاز چان مفعّل: نشترك من جديد بصمت؛
     إذا ما صار (الآيفون أحياناً يريد ضغطة)، الزر يرجع ويّا سطر يقول ليش؛
   - وإلا: نحفظه من جديد (force = كل فتحة؛ ولمن يرجع للصفحة بس إذا الـendpoint تغيّر) */
async function staffPushSync(reg, live, force){
  const P = STAFF.push;
  let sub = null;
  try{ sub = await reg.pushManager.getSubscription(); }catch(e){ return; }
  if(!live()) return;
  P.sub = sub;
  P.perm = staffPerm();
  const key = staffPushKey();
  let lost = '';
  if(sub && key && !staffSameKey(sub, key)){
    await staffPushDrop(sub);
    if(!live()) return;
    sub = null; lost = 'key';
  } else if(!sub && staffPushWanted()){
    lost = 'gone';
  }
  if(lost && key && P.perm === 'granted' && staffPushWanted()){
    try{ sub = await staffWithin(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }), staffMs('__staffRpcMs', STAFF_RPC_MS)); }
    catch(e){ sub = null; }
    if(!live()){
      if(sub && !staffSignedIn()){ try{ await sub.unsubscribe(); }catch(e){} }   // طلع وهو بالطريق
      return;
    }
    if(sub){
      P.sub = sub;
      if(await staffPushSave(sub, false)) staffPushSay('', '');   // رجعت — أي سطر «فعّلها مرة ثانية» قديم
      return;
    }
  }
  if(lost === 'key') staffPushSay('مفتاح الإشعارات تبدّل — فعّلها مرة ثانية', 'warn');
  else if(lost === 'gone' && P.perm !== 'denied') staffPushSay('الإشعارات انشالت من هذا الجهاز — فعّلها مرة ثانية', 'warn');
  else if(sub && P.perm === 'granted' && (force || sub.endpoint !== P.savedEp)) await staffPushSave(sub, false);
}

/* رجع للصفحة: يمكن غيّر الإذن من الإعدادات، أو المتصفح بدّل الاشتراك، أو مفتاح السيرفر تبدّل */
async function staffPushWake(){
  const P = STAFF.push;
  if(!P.ready || !P.srv || P.busy || P.prepping) return;
  if(STAFF.phase !== 'off' && STAFF.phase !== 'standby') return;
  /* sw.js ما انسجّل المرة الماضية (نت؟): نعيد التجهيز كله */
  if(P.env === 'sw-failed'){ await staffPushPrep(); return; }
  if(P.env !== 'ok' || !P.reg) return;
  const g = P.prepGen;
  const live = () => g === P.prepGen && staffSignedIn() && !P.busy;
  if(Date.now() - P.meAt > staffMs('__staffPushMeMs', STAFF_PUSH_ME_MS)) await staffPushMe();   // مفتاح جديد؟
  if(!P.srv || !live()) return;
  await staffPushSync(P.reg, live);
  staffDraw();
}

/* tajammo_staff_push_save — loud: ضغطة «فعّل» (نكتب النتيجة)، وإلا بصمت (كل فتحة) */
async function staffPushSave(sub, loud){
  const P = STAFF.push;
  const j = (sub && typeof sub.toJSON === 'function') ? (sub.toJSON() || {}) : {};
  const keys = j.keys || {};
  const params = { p_endpoint: String(j.endpoint || (sub && sub.endpoint) || ''), p_p256dh: String(keys.p256dh || ''),
                   p_auth: String(keys.auth || ''), p_ua: staffDeviceLabel() };
  let d;
  try{ d = await staffRpc('tajammo_staff_push_save', params); }
  catch(e){
    if(e && e.staffAuth){ staffAuthLost(); return false; }
    if(loud){ P.saved = false; staffPushSay('تعذّر حفظ الإشعارات — تأكد من الإنترنت وحاول مرة ثانية', 'err'); }
    return false;
  }
  if(d && d.status === 'not_staff'){ staffNotStaff(); return false; }
  if(d && d.status === 'ok'){
    P.saved = true; P.savedEp = params.p_endpoint;
    staffPushWant(true);
    if(P.srv && Number.isInteger(d.devices)) P.srv.devices = d.devices;
    if(loud) staffPushSay('✓ تمام — هذا الجهاز يوصله إشعار لمن أحد يدوّر وإنت بالدوام', 'ok');
    return true;
  }
  if(d && d.status === 'bad_input'){
    /* المتصفح انطى اشتراك السيرفر ما يقبله (خدمة إشعارات مو معروفة) — نشيله حتى الحالة تبقى صادقة */
    try{ await sub.unsubscribe(); }catch(e){}
    P.sub = null; P.saved = null; P.savedEp = '';
    staffPushWant(false);
    staffPushSay('هذا المتصفح ما ينفع للإشعارات — جرّب كروم (أندرويد) أو سفاري من الشاشة الرئيسية (آيفون)', 'err');
    return false;
  }
  if(loud){ P.saved = false; staffPushSay('تعذّر حفظ الإشعارات — حاول مرة ثانية', 'err'); }
  return false;
}

/* شيل اشتراك هذا الجهاز: من المتصفح ومن السيرفر (لو السيرفر ما وصله، الاشتراك الميت يرجّع ٤١٠ وينشال) */
async function staffPushDrop(sub){
  const P = STAFF.push;
  const ep = sub && sub.endpoint;
  try{ if(sub) await sub.unsubscribe(); }catch(e){}
  if(P.sub === sub){ P.sub = null; P.saved = null; P.savedEp = ''; }
  if(!ep) return;
  try{
    const d = await staffRpc('tajammo_staff_push_delete', { p_endpoint: ep });
    if(d && d.status === 'ok' && P.srv && P.srv.devices > 0) P.srv.devices--;
  }catch(e){}
}

/* «🔔 فعّل الإشعارات على هذا الجهاز» — الإذن وsubscribe بنفس الضغطة (آيفون يرفض غير هيچ)،
   وبلا أي طلب نت قبلهن: المفتاح جبناه من قبل (staffPushPrep) */
function staffPushEnable(){
  const P = STAFF.push;
  if(P.busy) return;
  const reg = P.reg, key = staffPushKey();
  if(!reg || !reg.pushManager || !key){ staffPushSay('الإشعارات بعدها ما جاهزة — جرّب بعد شوية', 'warn'); staffDraw(); return; }
  const opts = { userVisibleOnly: true, applicationServerKey: key };
  let first;
  try{
    if(staffPerm() === 'granted'){
      first = reg.pushManager.subscribe(opts);
    } else {
      /* requestPermission يرجّع وعد (iOS 16.4+ وكل اللي يدعم Web Push) — قبلها ماكو إشعارات أصلاً */
      first = Promise.resolve(Notification.requestPermission()).then(p => {
        P.perm = String(p || staffPerm());
        return P.perm === 'granted' ? reg.pushManager.subscribe(opts) : null;
      });
    }
  }catch(e){ first = Promise.reject(e); }
  P.busy = true;
  staffPushSay('', '');
  staffDraw();
  Promise.resolve(first).then(async sub => {
    P.perm = staffPerm();
    if(!sub){
      if(P.perm !== 'denied') staffPushSay('ما سمحت بالإشعارات — اضغط مرة ثانية واختار «سماح»', 'warn');
      return;
    }
    P.sub = sub;
    await staffPushSave(sub, true);
  }, () => {
    P.perm = staffPerm();
    if(P.perm !== 'denied') staffPushSay('تعذّر تفعيل الإشعارات — حاول مرة ثانية', 'err');
  }).then(() => { P.busy = false; staffDraw(); });
}

/* «جرّب إشعار» — لأجهزتي بس، مرة كل ٢٠ ثانية، يشتغل حتى لو الإشعارات أو المطابقة مطفّية */
const STAFF_PUSH_TEST_TEXT = {
  ok: ['✓ انرسل — الإشعار يوصلك خلال ثواني', 'ok'],
  rate_limited: ['استنى شوية — تجربة وحدة كل ٢٠ ثانية', 'warn'],
  no_device: ['ماكو جهاز محفوظ — فعّل الإشعارات على هذا الجهاز أول', 'warn'],
  not_ready: ['الإشعارات بعدها ما جاهزة بالسيرفر — جرّب بعد دقيقة', 'warn']
};
async function staffPushTest(){
  const P = STAFF.push;
  if(P.busy) return;
  P.busy = true;
  staffPushSay('', '');
  staffDraw();
  try{
    let d;
    try{ d = await staffRpc('tajammo_staff_push_test', {}); }
    catch(e){
      if(e && e.staffAuth){ staffAuthLost(); return; }
      staffPushSay('تعذّر — تأكد من الإنترنت وحاول مرة ثانية', 'err');
      return;
    }
    if(d && d.status === 'not_staff'){ staffNotStaff(); return; }
    const t = (d && STAFF_PUSH_TEST_TEXT[d.status]) || ['تعذّر — حاول مرة ثانية', 'err'];
    staffPushSay(t[0], t[1]);
  } finally {
    P.busy = false;
    staffDraw();
  }
}

/* «🔕 سكّت ساعة» (60) / «🔔 رجّع الإشعارات» (0) — لكل أجهزتي */
async function staffPushMute(minutes){
  const P = STAFF.push;
  if(P.busy) return;
  P.busy = true;
  staffPushSay('', '');
  staffDraw();
  try{
    let d;
    try{ d = await staffRpc('tajammo_staff_push_mute', { p_minutes: minutes }); }
    catch(e){
      if(e && e.staffAuth){ staffAuthLost(); return; }
      staffPushSay('تعذّر — تأكد من الإنترنت وحاول مرة ثانية', 'err');
      return;
    }
    if(d && d.status === 'not_staff'){ staffNotStaff(); return; }
    if(!d || d.status !== 'ok'){ staffPushSay('تعذّر — حاول مرة ثانية', 'err'); return; }
    if(P.srv) P.srv.muted_until = d.muted_until || null;
    const until = staffPushMutedUntil();
    staffPushSay(until ? '🔕 سكّتناها لحد ' + staffClock(until) : '🔔 رجعت الإشعارات', until ? 'info' : 'ok');
  } finally {
    P.busy = false;
    staffDraw();
  }
}

/* «شيل الإشعارات من هذا الجهاز» */
async function staffPushRemove(){
  const P = STAFF.push;
  if(P.busy || !P.sub) return;
  P.busy = true;
  staffPushSay('', '');
  staffDraw();
  try{
    staffPushWant(false);                // شالها بإيده: ما نرجّعها بصمت
    await staffPushDrop(P.sub);
    staffPushSay('انشالت الإشعارات من هذا الجهاز', 'info');
  } finally {
    P.busy = false;
    staffDraw();
  }
}

/* الإذن مرفوض: المتصفح ما يرجّع يسأل — لازم من الإعدادات */
function staffPushDeniedHelp(){
  if(staffIsIOS()) return 'رجّعها من: الإعدادات ← الإشعارات ← فريق تجمّع ← اسمح بالإشعارات، وبعدين سكّر الصفحة وافتحها من جديد.';
  if(/Android/.test(navigator.userAgent || '')) return 'رجّعها من: اضغط 🔒 (أو ⓘ) جنب الرابط ← الأذونات ← الإشعارات ← سماح، وحدّث الصفحة. ' +
    'وإذا فاتحها من أيقونة الشاشة: اضغط مطوّل على الأيقونة ← معلومات التطبيق ← الإشعارات.';
  return 'رجّعها من إعدادات المتصفح: اضغط 🔒 جنب الرابط ← الإشعارات ← سماح، وحدّث الصفحة.';
}

/* بطاقة «الإشعارات» باللوحة — فاضية إذا السيرفر بعده بلا إشعارات */
function staffPushHtml(){
  const P = STAFF.push;
  const s = P.srv;
  if(!s) return '';
  const dis = P.busy ? 'disabled' : '';
  const muted = staffPushMutedUntil();
  const on = !!P.sub && P.saved !== false;
  let state = '', body = '';
  if(P.env === 'ios-install'){
    state = '📲 بالآيفون الإشعارات تشتغل بس من الشاشة الرئيسية';
    body = '<div class="staff-push-guide">افتح الرابط بسفاري ← مشاركة ← إضافة إلى الشاشة الرئيسية ← افتح «فريق تجمّع» من الشاشة وسجّل دخول هناك</div>' +
      '<div class="section-sub">نسخة الشاشة الرئيسية منفصلة عن سفاري — فتحتاج تدخل بيها مرة ثانية.</div>';
  } else if(P.env === 'ios-old'){
    state = 'الإشعارات تحتاج iOS ١٦٫٤ أو أحدث — حدّث الآيفون';
  } else if(P.env === 'unsupported'){
    state = 'هذا المتصفح ما يدعم الإشعارات — استخدم كروم (أندرويد) أو سفاري من الشاشة الرئيسية (آيفون)';
  } else if(P.env === 'sw-failed'){
    state = 'تعذّر تجهيز الإشعارات على هذا الجهاز — تأكد من الإنترنت وحدّث الصفحة';
  } else if(!P.ready){
    state = 'لحظة <span class="duel-dots"></span>';
  } else if(P.perm === 'denied'){
    state = '🚫 الإشعارات مرفوضة على هذا الجهاز';
    body = `<div class="staff-push-guide">${staffEsc(staffPushDeniedHelp())}</div>`;
  } else if(on){
    state = '✓ الإشعارات مفعّلة على هذا الجهاز' + (s.devices > 1 ? ' · أجهزتك: ' + staffNum(s.devices) : '');
    body = `<div class="staff-chips">
        <button class="btn btn-ghost btn-sm" id="staff-push-test" ${dis}>جرّب إشعار</button>
        <button class="btn btn-ghost btn-sm" id="staff-push-drop" ${dis}>شيل الإشعارات من هذا الجهاز</button>
      </div>`;
  } else {
    const key = staffPushKey();
    state = '🔕 الإشعارات مو مفعّلة على هذا الجهاز';
    body = `<div class="btn-row"><button class="btn btn-gold" id="staff-push-on" ${key ? dis : 'disabled'}>🔔 فعّل الإشعارات على هذا الجهاز</button></div>` +
      (key ? '' : '<div class="section-sub">الإشعارات بعدها ما جاهزة بالسيرفر — جرّب بعد شوية</div>');
  }
  /* التسكيت لكل أجهزتي — يبين إذا عندي جهاز واحد على الأقل، أو مسكّتة هسه */
  const mute = P.ready && (on || s.devices > 0 || muted)
    ? `<div class="staff-push-mute">${muted ? '🔕 مسكّتة لحد ' + staffClock(muted) : ''}
        <button class="btn btn-ghost btn-sm" id="${muted ? 'staff-push-unmute' : 'staff-push-mute'}" ${dis}>${muted ? '🔔 رجّع الإشعارات' : '🔕 سكّت ساعة'}</button></div>`
    : '';
  return `<div class="panel staff-card" id="staff-push">
      <div class="section-title">🔔 الإشعارات</div>
      <div class="staff-push-state">${state}</div>
      ${body}
      ${mute}
      ${s.notify_enabled ? '' : '<div class="staff-warn">الإشعارات بعدها مطفّية من الإدارة — «جرّب إشعار» يشتغل عادي</div>'}
      <div class="staff-note${P.noteKind ? ' ' + P.noteKind : ''}" id="staff-push-note">${staffEsc(P.note)}</div>
      <div class="staff-tip">الإشعار يوصلك بس وإنت بالدوام (🟢) والصفحة مسكّرة أو مخفية — إذا الصفحة قدامك، هي اللي تنبّهك.
        لمن تضغطه، الصفحة تنفتح وتاخذ أول لاعب جاهز (حتى باليدوي).</div>
    </div>`;
}

/* ============================ اللوحة ============================ */

function staffTeamText(team){
  const st = { playing: [], ready_auto: [], ready: [], on_call: [] };
  (team || []).forEach(t => { if(st[t.state]) st[t.state].push(t.me ? 'أنت' : t.label); });
  const part = (title, list) => list.length ? `<span class="staff-team-part"><b>${title}:</b> ${list.map(staffEsc).join('، ')}</span>` : '';
  const html = part('⚡ جاهزين تلقائي', st.ready_auto) + part('✋ جاهزين', st.ready) +
               part('🎮 يلعب هسه', st.playing) + part('💤 مناوبين (الصفحة مو قدامهم)', st.on_call);
  return html || '<span class="muted">محد من الفريق بالدوام هسه</span>';
}

function staffWaitingHtml(b){
  const list = (b && Array.isArray(b.waiting)) ? b.waiting : [];
  if(!list.length) return '<div class="staff-empty">ماكو أحد يدوّر هسه 😴</div>';
  return '<ul class="staff-wait">' + list.map(w => {
    const ready = w.wait_s >= STAFF.grace;
    const since = w.wait_s >= 1 ? 'صارله ' + staffSecs(w.wait_s) : 'توّه بدا';
    return `<li class="${ready ? 'ready' : ''}">⏱️ ${duelSecsText(duelClampSeconds(w.secs))} لكل سؤال · ${since}
      ${w.wide ? '<span class="staff-badge">وسّع</span>' : ''}</li>`;
  }).join('') + '</ul>';
}

function staffDraw(){
  const root = document.getElementById('staff');
  if(!root) return;
  document.body.classList.toggle('staff-game', STAFF.phase === 'game');
  const banner = document.getElementById('staff-banner');
  if(banner) banner.hidden = STAFF.phase !== 'game';
  if(STAFF.phase === 'game') return;

  if(STAFF.phase === 'boot' || STAFF.phase === 'checking'){
    root.__staffHtml = '';
    root.innerHTML = `<div class="panel staff-card" style="text-align:center;"><div class="section-sub">لحظة <span class="duel-dots"></span></div></div>`;
    return;
  }

  if(STAFF.phase === 'signin'){
    /* ما نعيد رسم النموذج وهو يكتب — بس الرسالة */
    if(document.getElementById('staff-signin')){ staffSay(STAFF.note, STAFF.noteKind); return; }
    root.__staffHtml = '';
    root.innerHTML = `<div class="panel staff-card" id="staff-signin">
      <div class="section-title">👔 دخول الفريق</div>
      <div class="section-sub">هاي الصفحة لفريق تجمّع بس.</div>
      <label for="staff-em">الإيميل</label>
      <input type="email" id="staff-em" autocomplete="username" dir="ltr">
      <label for="staff-pw">كلمة السر</label>
      <input type="password" id="staff-pw" autocomplete="current-password" dir="ltr">
      <div class="btn-row"><button class="btn btn-gold" id="staff-login">ادخل</button></div>
      <div class="staff-note" id="staff-note"></div>
      <div class="staff-tip">بالآيفون: افتح الرابط بسفاري ← مشاركة ← «إضافة إلى الشاشة الرئيسية»، وافتح «فريق تجمّع» من الشاشة، وخلّي القفل التلقائي (الإعدادات ← الشاشة والسطوع ← Auto-Lock) على «أبداً» وقت الدوام.
        بالأندرويد: كروم ← ⋮ ← «إضافة إلى الشاشة الرئيسية»، وافتحه من الأيقونة.</div>
      <div class="staff-rules">${staffEsc(STAFF_RULES)}</div>
    </div>`;
    root.querySelector('#staff-login').addEventListener('click', staffLogin);
    root.querySelector('#staff-pw').addEventListener('keydown', e => { if(e.key === 'Enter') staffLogin(); });
    staffSay(STAFF.note, STAFF.noteKind);
    return;
  }

  /* off | standby */
  const on = staffOnDuty();
  const b = STAFF.board;
  const list = (b && Array.isArray(b.waiting)) ? b.waiting : [];
  const oldest = list.length ? Math.max.apply(null, list.map(w => w.wait_s || 0)) : 0;
  const canTake = on && STAFF.phase === 'standby' && STAFF.claimsOn && list.some(w => w.wait_s >= STAFF.grace);
  const takeWhy = !STAFF.claimsOn ? 'المطابقة مسدودة هسه من الإدارة'
    : !list.length ? 'ماكو أحد ينتظر'
    : !canTake ? `انتظر ${staffSecs(Math.max(1, STAFF.grace - oldest))} — نخلي فرصة للاعب حقيقي` : '';
  const today = b && b.today ? b.today : null;
  const dis = STAFF.busy ? 'disabled' : '';

  const html = `
    <div class="staff-head">
      <div class="staff-hello">أهلاً ${staffEsc(STAFF.label)} 👔</div>
      <button class="btn btn-ghost btn-sm" id="staff-logout">خروج</button>
    </div>
    <div class="panel staff-card">
      <div class="staff-duty">${on
        ? `🟢 مناوب لحد ${staffClock(STAFF.dutyUntil)}`
        : '⚪ خارج الدوام'}</div>
      <div class="staff-chips">${STAFF_DUTY_CHOICES.map(c =>
        `<button class="btn btn-ghost btn-sm" data-duty="${c[0]}" ${dis}>${on ? 'مدّد ' : '🟢 ابدأ '}${c[1]}</button>`).join('')}</div>
      ${on ? `<div class="btn-row"><button class="btn btn-ghost btn-sm" id="staff-off" ${dis}>⚪ أنهي الدوام</button></div>` : ''}
      ${on && !staffAudioReady() ? `<div class="staff-warn">🔇 صوت التنبيه مطفّي — اضغط «🔈 شغّل الصوت»</div>
        <div class="btn-row"><button class="btn btn-gold btn-sm" id="staff-sound">🔈 شغّل الصوت</button></div>` : ''}
      ${on ? (STAFF.wake
        ? '<div class="section-sub staff-screen">🔆 الشاشة تبقى شاعلة</div>'
        : '<div class="staff-warn staff-screen">⚠️ الشاشة ممكن تنطفي — خلّي القفل التلقائي (Auto-Lock) على «أبداً» وقت الدوام</div>') : ''}
    </div>
    <div class="panel staff-card">
      <div class="staff-mode" role="group">
        <button class="${STAFF.auto ? 'on' : ''}" data-mode="auto">⚡ تلقائي</button>
        <button class="${STAFF.auto ? '' : 'on'}" data-mode="manual">✋ يدوي</button>
      </div>
      <div class="section-sub">${STAFF.auto
        ? 'أول ما يدوّر أحد ويصيرله ' + staffSecs(STAFF.grace) + '، ندخلك وياه وحدنا — بس إذا إنت قدام الموبايل.'
        : 'إنت تختار: اضغط الزر لمن يكون أكو أحد ينتظر.'}</div>
      ${STAFF.auto ? '' : `<div class="btn-row"><button class="btn btn-gold" id="staff-take" ${canTake ? '' : 'disabled'}>⚔️ خذ أقدم لاعب</button></div>
        ${takeWhy ? `<div class="section-sub staff-why">${staffEsc(takeWhy)}</div>` : ''}`}
      ${b && !STAFF.claimsOn ? '<div class="staff-warn">المطابقة مسدودة هسه (من الإدارة) — تكدر تشوف بس</div>' : ''}
    </div>
    <div class="panel staff-card">
      <div class="section-title">ينتظرون هسه</div>
      ${on || b ? staffWaitingHtml(b) : '<div class="staff-empty">ابدأ الدوام حتى تشوفهم</div>'}
      ${b && b.other_ver ? `<div class="section-sub">+${staffNum(b.other_ver)} بنسخة ثانية من التطبيق</div>` : ''}
    </div>
    <div class="panel staff-card">
      <div class="section-title">الفريق</div>
      <div class="staff-team">${b ? staffTeamText(b.team) : '<span class="muted">…</span>'}</div>
    </div>
    <div class="panel staff-card">
      <div class="section-title">اليوم</div>
      <div class="staff-today">${today
        ? `${staffNum(today.searches || 0)} بحث · ${STAFF.push.srv ? 'نبّهناكم ' + staffNum(STAFF.push.srv.sent_today) + ' · ' : ''}لعبنا ويّا ${staffNum(today.served || 0)}`
        : '…'}</div>
    </div>
    ${staffPushHtml()}
    <div class="staff-note" id="staff-note"></div>
    <div class="staff-rules">${staffEsc(STAFF_RULES)}</div>`;
  /* نفس اللوحة = ما نعيد رسمها (حتى الضغطة ما تضيع إذا وصل جواب بنصها) */
  if(root.__staffHtml === html){ staffSay(STAFF.note, STAFF.noteKind); return; }
  root.__staffHtml = html;
  root.innerHTML = html;

  root.querySelector('#staff-logout').addEventListener('click', staffLogout);
  root.querySelectorAll('[data-duty]').forEach(x => x.addEventListener('click', ()=> staffSetDuty(parseInt(x.getAttribute('data-duty'), 10))));
  const off = root.querySelector('#staff-off');
  if(off) off.addEventListener('click', ()=> staffSetDuty(0));
  const snd = root.querySelector('#staff-sound');
  if(snd) snd.addEventListener('click', ()=>{
    Promise.resolve(staffUnlockAudio()).then(()=>{ staffBeep(2); staffDraw(); }, ()=> staffDraw());
  });
  root.querySelectorAll('[data-mode]').forEach(x => x.addEventListener('click', ()=>{
    staffUnlockAudio();
    staffSetAuto(x.getAttribute('data-mode') === 'auto');
    staffDraw();
  }));
  const take = root.querySelector('#staff-take');
  if(take) take.addEventListener('click', staffTake);
  /* بطاقة الإشعارات */
  const pOn = root.querySelector('#staff-push-on');
  if(pOn) pOn.addEventListener('click', staffPushEnable);
  const pTest = root.querySelector('#staff-push-test');
  if(pTest) pTest.addEventListener('click', staffPushTest);
  const pMute = root.querySelector('#staff-push-mute');
  if(pMute) pMute.addEventListener('click', ()=> staffPushMute(60));
  const pUnmute = root.querySelector('#staff-push-unmute');
  if(pUnmute) pUnmute.addEventListener('click', ()=> staffPushMute(0));
  const pDrop = root.querySelector('#staff-push-drop');
  if(pDrop) pDrop.addEventListener('click', staffPushRemove);
  staffSay(STAFF.note, STAFF.noteKind);
}

/* ============================ البداية ============================ */

document.addEventListener('visibilitychange', ()=>{
  if(document.visibilityState === 'visible'){
    staffWake();
    /* آيفون يسد الصوت بالخلفية: نحاول نرجّعه، وإذا ما رجع الزر «🔈 شغّل الصوت» يبين */
    if(STAFF.audio && !staffAudioReady() && STAFF.audio.state !== 'closed'){
      try{ const p = STAFF.audio.resume(); if(p && p.then) p.then(()=> staffDraw(), ()=>{}); }catch(e){}
    }
    staffDraw();
    if(STAFF.phase === 'standby') staffSchedule(0);
    staffPushWake();                     // يمكن غيّر إذن الإشعارات من الإعدادات وهو برّه
  } else {
    clearTimeout(STAFF.timer);
    STAFF.timer = null;
  }
});

/* أي ضغطة بالصفحة وهو مسدود = نفتح الصوت (آيفون يحتاج ضغطة جديدة بعد كل سدّة) */
['pointerdown', 'touchend', 'keydown', 'click'].forEach(ev =>
  document.addEventListener(ev, ()=>{ if(!staffAudioReady()) staffUnlockAudio(); }, true));

/* زر «طلعة» بشريط وضع الفريق — مثل اللاعب لمن يطلع بنص اللعبة، بس بتأكيد */
(function(){
  const quit = document.getElementById('staff-quit');
  if(quit) quit.addEventListener('click', staffQuit);
})();

async function staffBoot(){
  staffReadGo();                         // انفتحت من إشعار؟ (?go=1 — وينشال من الرابط)
  staffSwListen();
  state.screen = 'hub';
  state.history = [];
  render();
  STAFF.auth = (typeof window.staffAuthClient === 'function') ? window.staffAuthClient() : null;
  if(!STAFF.auth){
    STAFF.phase = 'signin';
    staffSay('تعذّر تحميل الصفحة — تأكد من الإنترنت', 'err');
    staffDraw();
    return;
  }
  /* الجلسة انشالت من مكان ثاني (أو ما تجدّدت): نرجع لشاشة الدخول على طول */
  try{
    if(STAFF.auth.auth && typeof STAFF.auth.auth.onAuthStateChange === 'function')
      STAFF.auth.auth.onAuthStateChange(ev => {
        if(ev === 'SIGNED_OUT' && (STAFF.phase === 'standby' || STAFF.phase === 'off')) staffAuthLost();
      });
  }catch(e){}
  let session = null;
  try{
    if(typeof STAFF.auth.auth.getSession === 'function'){
      const r = await staffWithin(STAFF.auth.auth.getSession(), staffMs('__staffRpcMs', STAFF_RPC_MS));
      session = r && r.data && r.data.session;
    }
  }catch(e){ session = null; }
  if(session){ await staffEnter(); return; }
  STAFF.phase = 'signin';
  staffDraw();
}

staffBoot();
