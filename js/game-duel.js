/* ============================ مبارزة (١ ضد ١ أونلاين) ============================
 *
 * لاعبين، كل واحد بموبايله. واحد يفتح غرفة ويطلعله كود من ٤ أرقام،
 * والثاني يدخل الكود. الاثنين ياخذون نفس ٧ أسئلة، لكل سؤال ١٠ ثواني
 * و٣ خيارات. الجواب الصح ياخذ ١٠٠ نقطة + لحد ٥٠ للسرعة.
 *
 * الاتصال: Supabase Realtime (broadcast + presence) بالمفتاح العام نفسه.
 * ماكو جدول ولا شي ينحفظ بقاعدة البيانات — الرسائل تمر بين الجهازين بس.
 * وماكو أسماء: كل جهاز يشوف «أنت» و«صاحبك»، فما اكو محتوى يكتبه
 * المستخدم ويشوفه غيره (Apple 1.2 ما تنطبق بهذي المرحلة).
 *
 * منو يدير اللعبة: صاحب الغرفة (host). هو يختار الأسئلة من بنكه ويدزها
 * كاملة (نص + خيارات)، فالضيف ما يحتاج البنك أصلاً. هو يطلق كل سؤال،
 * ويجمع الجوابين، ويعلن الكشف. الضيف يحسب نقاطه بجهازه ويدزها —
 * يعني ممكن يغش، بس هاي لعبة ونسة ويّا صديق، مو مسابقة بجوائز.
 *
 * الوقت: كل جهاز يحسب العشر ثواني بساعته (Date.now)، مو بساعة الثاني.
 * التأخير بين الجهازين أجزاء من الثانية، فما يفرق.
 */

const DUEL_Q_COUNT = 7;
const DUEL_Q_SECONDS = 10;
const DUEL_GRACE_MS = 1500;        // نطي جواب الضيف فرصة يوصل بعد ما يخلص وقت صاحب الغرفة
const DUEL_REVEAL_MS = 2600;       // شكد يبقى الكشف قبل السؤال الجاي
const DUEL_COUNTDOWN = 3;
const DUEL_JOIN_TIMEOUT_MS = 6000; // إذا ما لكينا صاحب الغرفة خلال هالوقت = الكود غلط
/* مستويات الأسئلة السبعة بالترتيب — تصعد شوية شوية */
const DUEL_TIERS = [100, 100, 200, 200, 200, 400, 400];
/* «عام» = خليط من هذني الأقسام. الرياضة والمسلسلات والأنمي والألعاب برّا
   الخليط لأن أسئلتها تحتاج متابع (مثلاً مدربين الكلاسيكو)، فتصير المبارزة
   ظلم لواحد من الاثنين. تبقى كل وحدة منها خيار بروحها. */
const DUEL_GENERAL_SECTIONS = ['ألغاز وتحديات', 'علوم', 'طبيعة وجغرافيا', 'تاريخ وثقافة', 'منوعات', 'عراقي'];
/* أقسام ما تطلع كخيار: أسئلتها أغلبها صوت أو تمثيل */
const DUEL_SKIP_SECTIONS = ['أغاني وموسيقى'];

const duel = {
  role: null,          // 'host' | 'guest'
  code: '',
  channel: null,
  myKey: '',           // مفتاح الـpresence مال هذا الجهاز
  peerKey: '',         // مفتاح الخصم (صاحب الغرفة يقبل أول ضيف بس)
  phase: 'idle',       // idle | connecting | waiting | countdown | question | reveal | end | left
  section: 'general',
  round: 0,            // كل جولة إلها رقم — الرسائل القديمة من جولة سابقة تنهمل
  qs: [],              // [{t, o:[3], c, topic}]
  i: 0,
  qStartedAt: 0,
  countdownLeft: 0,
  myPick: null,        // رقم الخيار، أو -1 إذا خلص الوقت
  myPts: 0,
  answers: {},         // عند صاحب الغرفة: {i: {host:{pick,pts}, guest:{pick,pts}}}
  last: null,          // آخر كشف: {i, me:{pick,pts}, peer:{pick,pts}}
  scores: { me: 0, peer: 0 },
  wantAgain: { me: false, peer: false },
  busy: false,
  error: '',
  joinInput: '',
  used: new Set(),     // أسئلة طلعت بمبارزات هاي الجلسة — حتى ما تتكرر بالجولة الثانية
  ticker: null,
  timers: [],
  trackAt: 0
};

/* صاحب الغرفة يطلع للواتساب يدز الكود ويرجع: الموبايل ممكن وقّف الاتصال
   بالخلفية، فلمن يرجع للتطبيق نعلن وجودنا من جديد. */
document.addEventListener('visibilitychange', ()=>{
  if(document.visibilityState !== 'visible' || !duel.channel || !duel.role) return;
  try{ duel.channel.track(duelPresenceMeta(duel.role)); }catch(e){}
});

/* ---------------- شكل اللاعب (صورة + إطار + لقب) ----------------
   اللي ينبعث للخصم أرقام الأشكال بس (من متجر الكوينز: نفس اللي يطلع
   جنب الفريق بترتيب الفرق) — مو الاسم، ولا صورة الحساب الحقيقية.
   وكل جهاز يرسم الشكل من قائمته هو: رقم ما يعرفه = شكل افتراضي، فالخصم
   ما يكدر يدز نص أو صورة من عنده. */
function duelSafeLook(look){
  const l = (look && typeof look === 'object') ? look : {};
  return {
    a: (typeof l.a === 'string' && avatarById(l.a)) ? l.a : null,
    f: l.f === FRAME_GOLD.id ? FRAME_GOLD.id : null,
    t: (typeof l.t === 'string' && titleName(l.t)) ? l.t : null
  };
}

function duelMyLook(){
  const u = state.user;
  return u ? duelSafeLook({ a: u.avatar, f: u.frame, t: u.title }) : duelSafeLook(null);
}

function duelPresenceMeta(role){
  return { role, at: duel.trackAt, look: duelMyLook() };
}

/* الوجه: الشكل المختار، أو 👤 للي مو مسجّل أو ما لابس شي */
function duelFace(look, size){
  const l = duelSafeLook(look);
  return avatarHtml(l.a, l.f, size, { forcePlaceholder: true });
}

function duelTitleHtml(look){
  const name = titleName(duelSafeLook(look).t);
  return name ? `<small class="user-title">${escapeAttr(name)}</small>` : '';
}

function duelPeerRole(){ return duel.role === 'host' ? 'guest' : 'host'; }

function duelClearTimers(){
  if(duel.ticker){ clearInterval(duel.ticker); duel.ticker = null; }
  duel.timers.forEach(t => clearTimeout(t));
  duel.timers = [];
}
function duelLater(ms, fn){ duel.timers.push(setTimeout(fn, ms)); }

/* تغيير شاشة داخل المبارزة بلا ما تنضاف للتاريخ — زر الرجوع من أي
   شاشة بالمبارزة يرجعك لشاشة البداية، مو لسؤال قديم. */
function duelScreen(s){ state.screen = s; render(); }

function openDuel(){
  duel.error = '';
  goto('duel-home');
  // البنك نحتاجه بس لصاحب الغرفة، بس ننزّله من هسه حتى يكون جاهز
  ensureCategoryDatabase().then(()=>{ if(state.screen === 'duel-home') render(); }).catch(()=>{});
}

/* ---------------- اختيار الأسئلة (صاحب الغرفة) ---------------- */

function duelSectionOf(topic){
  return (CATEGORY_SECTIONS.byTopic && CATEGORY_SECTIONS.byTopic[topic]) || 'منوعات';
}

/* السؤال يصلح للمبارزة إذا نصّي (بلا صورة ولا صوت) وعنده خيارات غلط مكتوبة */
function duelUsable(q){
  return q && !q.mediaType && !q.image && Array.isArray(q.decoys) && q.decoys.length >= 2
    && q.text && q.answer && !duel.used.has(q.bankId);
}

function duelTopicsFor(section){
  return CATEGORY_TOPICS.filter(t=>{
    const s = duelSectionOf(t);
    if(DUEL_SKIP_SECTIONS.indexOf(s) !== -1) return false;
    return section === 'general' ? DUEL_GENERAL_SECTIONS.indexOf(s) !== -1 : s === section;
  });
}

function duelBuildQuestions(section){
  const topics = shuffled(duelTopicsFor(section));
  const picked = [];
  const usedTopics = new Set();
  DUEL_TIERS.forEach((tier, n)=>{
    /* نحاول كل سؤال من فئة جديدة؛ إذا خلصت الفئات نسمح بالتكرار.
       وإذا المستوى فاضي بالفئة، ناخذ من أي مستوى بيها. */
    const attempts = [
      t => !usedTopics.has(t) && tier,
      t => !usedTopics.has(t) && 'any',
      t => tier,
      t => 'any'
    ];
    for(const rule of attempts){
      let found = null;
      for(const topic of topics){
        const mode = rule(topic);
        if(!mode) continue;
        const tiers = CATEGORY_DATA[topic] || {};
        const pool = mode === 'any'
          ? [].concat(tiers[100]||[], tiers[200]||[], tiers[400]||[], tiers[600]||[])
          : (tiers[mode] || []);
        const ok = shuffled(pool.filter(q => duelUsable(q) && !picked.some(p => p.bankId === q.bankId)));
        if(ok.length){ found = { q: ok[0], topic }; break; }
      }
      if(found){
        usedTopics.add(found.topic);
        picked.push(Object.assign({ topic: found.topic }, found.q));
        break;
      }
    }
  });
  return picked.map(q=>{
    const opts = shuffled([q.answer].concat(shuffled(q.decoys).slice(0, 2)));
    duel.used.add(q.bankId);
    return { t: q.text, o: opts, c: opts.indexOf(q.answer), topic: q.topic };
  });
}

/* ---------------- الاتصال ---------------- */

function duelRandomKey(){
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function duelSend(event, payload){
  if(!duel.channel) return;
  duel.channel.send({ type: 'broadcast', event, payload: Object.assign({ round: duel.round }, payload || {}) })
    .catch(e => console.warn('مبارزة: فشل الإرسال', event, e));
}

function duelOthers(){
  if(!duel.channel) return [];
  const st = duel.channel.presenceState();
  const out = [];
  Object.keys(st).forEach(k=>{
    if(k === duel.myKey) return;
    const meta = (st[k] && st[k][0]) || {};
    out.push({ key: k, role: meta.role, at: meta.at || 0, look: duelSafeLook(meta.look) });
  });
  return out;
}

function duelDropChannel(){
  if(duel.channel){
    const ch = duel.channel;
    duel.channel = null;
    try{ ch.untrack(); }catch(e){}
    try{ sb.removeChannel(ch); }catch(e){}
  }
}

function leaveDuel(){
  duelClearTimers();
  duelDropChannel();
  duel.phase = 'idle';
  duel.role = null;
  duel.peerKey = '';
  duel.peerLook = null;
  duel.busy = false;
}

/* يُنادى من render(): إذا اللاعب طلع من شاشات المبارزة (رجوع، الشعار،
   زر الرجوع بالأندرويد...) نسد الاتصال، فالثاني يعرف إنه طلع. */
function duelCleanupIfLeft(){
  if(!duel.channel) return;
  if(['duel-wait', 'duel-play', 'duel-end'].indexOf(state.screen) === -1) leaveDuel();
}

function duelSubscribe(code, role){
  return new Promise((resolve, reject)=>{
    duel.myKey = role + '-' + duelRandomKey();
    const ch = sb.channel('tajammo-duel-' + code, {
      config: { broadcast: { self: false }, presence: { key: duel.myKey } }
    });
    duel.channel = ch;
    ch.on('broadcast', { event: 'start' },  m => duelOnStart(m.payload));
    ch.on('broadcast', { event: 'q' },      m => duelOnQuestion(m.payload));
    ch.on('broadcast', { event: 'ans' },    m => duelOnAnswer(m.payload));
    ch.on('broadcast', { event: 'reveal' }, m => duelOnReveal(m.payload));
    ch.on('broadcast', { event: 'end' },    m => duelOnEnd(m.payload));
    ch.on('broadcast', { event: 'again' },  m => duelOnAgain(m.payload));
    ch.on('broadcast', { event: 'full' },   m => duelOnFull(m.payload));
    ch.on('presence',  { event: 'sync' },   () => duelOnPresence());
    let settled = false;
    ch.subscribe(async status=>{
      if(status === 'SUBSCRIBED' && settled && duel.channel === ch){
        /* رجع الاتصال بعد انقطاع: نرجع نعلن وجودنا حتى الثاني يشوفنا */
        try{ await ch.track(duelPresenceMeta(role)); }catch(e){}
      } else if(status === 'SUBSCRIBED' && !settled){
        settled = true;
        duel.trackAt = Date.now();
        try{ await ch.track(duelPresenceMeta(role)); }catch(e){}
        resolve();
      } else if((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') && !settled){
        settled = true;
        reject(new Error(status));
      } else if(status === 'CLOSED' && settled && duel.channel === ch){
        /* CHANNEL_ERROR وTIMED_OUT المكتبة تعيد الاتصال بعدهن لحالها؛
           CLOSED يعني انسدت نهائياً */
        duelPeerGone('انقطع الاتصال بالإنترنت');
      }
    });
  });
}

async function duelHost(){
  if(!sb){ duel.error = 'المبارزة تحتاج إنترنت'; render(); return; }
  duel.busy = true; duel.error = ''; render();
  try{
    await ensureCategoryDatabase();
  }catch(e){
    duel.busy = false;
    duel.error = 'تعذّر تحميل الأسئلة — تأكد من الإنترنت';
    render(); return;
  }
  if(duelBuildQuestionsDryRun(duel.section) < DUEL_Q_COUNT){
    duel.busy = false;
    duel.error = 'ما بيه أسئلة كافية بهذا القسم — اختار قسم ثاني';
    render(); return;
  }
  duel.busy = false;
  /* ننتقل لشاشة الانتظار قبل الاتصال: أي رسم للشاشة الرئيسية مال المبارزة
     يسد الاتصال (duelCleanupIfLeft)، فلازم نكون برّاها من هسه */
  duelEnterWait('host', '');
  /* كود عشوائي؛ إذا صادف غرفة مفتوحة بنفس الكود نبدّله ونعيد */
  for(let attempt = 0; attempt < 3; attempt++){
    duelDropChannel();
    duel.code = String(1000 + Math.floor(Math.random() * 9000));
    try{
      await duelSubscribe(duel.code, 'host');
    }catch(e){
      duelFail('تعذّر الاتصال — تأكد من الإنترنت وجرّب مرة ثانية');
      return;
    }
    await new Promise(r => setTimeout(r, 700));     // نطي الـpresence وقت توصل
    if(state.screen !== 'duel-wait' || duel.role !== 'host') return;   // اللاعب لغى
    if(!duelOthers().some(o => o.role === 'host')) break;
  }
  duel.phase = 'waiting';
  render();
  duelOnPresence();
}

/* شاشة الانتظار لكل الطرفين — قبل ما يبدي الاتصال */
function duelEnterWait(role, code){
  leaveDuel();
  duel.role = role;
  duel.code = code;
  duel.phase = 'connecting';
  duel.round = 0;
  duel.peerKey = '';
  duel.peerGone = false;
  duel.wantAgain = { me: false, peer: false };
  if(state.history[state.history.length - 1] !== 'duel-home') state.history.push('duel-home');
  duelScreen('duel-wait');
}

function duelFail(msg){
  leaveDuel();
  duel.error = msg;
  duelHome();
}

/* رجوع لشاشة بداية المبارزة بلا ما تتكرر بالتاريخ */
function duelHome(){
  leaveDuel();
  if(state.history[state.history.length - 1] === 'duel-home') state.history.pop();
  duelScreen('duel-home');
}

/* عدد الأسئلة الصالحة بالقسم — حتى ما نفتح غرفة بقسم فاضي */
function duelBuildQuestionsDryRun(section){
  let n = 0;
  duelTopicsFor(section).forEach(t=>{
    const tiers = CATEGORY_DATA[t] || {};
    [100, 200, 400, 600].forEach(p => (tiers[p] || []).forEach(q => { if(duelUsable(q)) n++; }));
  });
  return n;
}

async function duelJoin(){
  const code = (duel.joinInput || '').replace(/[^0-9٠-٩]/g, '')
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  if(code.length !== 4){ duel.error = 'الكود ٤ أرقام'; render(); return; }
  if(!sb){ duel.error = 'المبارزة تحتاج إنترنت'; render(); return; }
  duel.error = '';
  duelEnterWait('guest', code);
  try{
    await duelSubscribe(code, 'guest');
  }catch(e){
    duelFail('تعذّر الاتصال — تأكد من الإنترنت وجرّب مرة ثانية');
    return;
  }
  if(duel.role !== 'guest') return;              // لغى قبل ما يكمل
  duelOnPresence();
  duelLater(DUEL_JOIN_TIMEOUT_MS, ()=>{
    if(duel.role === 'guest' && duel.phase === 'connecting' && !duel.peerKey){
      duelFail('ما لكينا غرفة بهذا الكود — تأكد منه، أو خلّي صاحبك يفتح غرفة جديدة');
    }
  });
}

function duelOnPresence(){
  if(!duel.channel) return;
  const others = duelOthers();
  if(duel.role === 'host'){
    const guests = others.filter(o => o.role === 'guest').sort((a, b) => a.at - b.at);
    if(duel.peerKey && !others.some(o => o.key === duel.peerKey)){
      duelPeerGone();
      return;
    }
    if(!duel.peerKey && guests.length && duel.phase === 'waiting'){
      duel.peerKey = guests[0].key;
      duelStartRound();
    }
    /* ضيف ثالث دخل نفس الكود: نكله الغرفة مليانة */
    if(duel.peerKey) guests.filter(g => g.key !== duel.peerKey).forEach(g => duelSend('full', { to: g.key }));
  } else {
    const host = others.find(o => o.role === 'host');
    if(host && !duel.peerKey){ duel.peerKey = host.key; duelNotePeerLook(others); render(); return; }
    else if(!host && duel.peerKey){ duelPeerGone(); return; }
  }
  duelNotePeerLook(others);
}

/* شكل الخصم من الـpresence — يتحدّث إذا بدّله وهو بالغرفة */
function duelNotePeerLook(others){
  const peer = duel.peerKey && others.find(o => o.key === duel.peerKey);
  if(!peer) return;
  const before = JSON.stringify(duel.peerLook || null);
  duel.peerLook = peer.look;
  if(before !== JSON.stringify(peer.look) && duel.phase !== 'question') render();
}

function duelPeerGone(reason){
  if(duel.phase === 'idle') return;
  duelClearTimers();
  if(duel.role === 'host' && duel.phase === 'waiting'){ duel.peerKey = ''; render(); return; }
  if(duel.phase === 'end'){
    duel.peerGone = true;
    render(); return;
  }
  if(duel.phase === 'left') return;
  const midGame = ['countdown', 'question', 'reveal'].indexOf(duel.phase) !== -1;
  duel.phase = 'left';
  duel.leftReason = reason || (midGame ? 'صاحبك طلع من المبارزة — الفوز إلك 🏆' : 'صاحبك طلع من الغرفة');
  if(state.screen !== 'duel-play' && state.screen !== 'duel-end') duelScreen('duel-play');
  else render();
}

/* ---------------- مجرى الجولة ---------------- */

function duelStartRound(){
  duel.round++;
  duel.qs = duelBuildQuestions(duel.section);
  duel.answers = {};
  duelSend('start', { qs: duel.qs, section: duel.section });
  duelBeginCountdown();
  duelLater(DUEL_COUNTDOWN * 1000, ()=> duelHostAsk(0));
}

function duelResetRoundState(){
  duel.i = 0;
  duel.scores = { me: 0, peer: 0 };
  duel.wantAgain = { me: false, peer: false };
  duel.last = null;
  duel.peerGone = false;
}

function duelBeginCountdown(){
  duelClearTimers();
  duelResetRoundState();
  duel.phase = 'countdown';
  duel.countdownLeft = DUEL_COUNTDOWN;
  partyAudio();
  if(state.screen !== 'duel-play') duelScreen('duel-play'); else render();
  duel.ticker = setInterval(()=>{
    duel.countdownLeft--;
    if(duel.countdownLeft <= 0){ clearInterval(duel.ticker); duel.ticker = null; }
    const n = document.getElementById('duel-count');
    if(n) n.textContent = duel.countdownLeft > 0 ? duel.countdownLeft : 'يلا!';
    if(duel.countdownLeft > 0) playTick(660);
  }, 1000);
}

function duelOnStart(p){
  if(duel.role !== 'guest' || !p) return;
  duel.round = p.round;
  duel.qs = p.qs || [];
  duel.section = p.section || 'general';
  duelBeginCountdown();
}

function duelHostAsk(i){
  if(duel.role !== 'host' || duel.phase === 'left') return;
  duelSend('q', { i });
  duelShowQuestion(i);
  /* إذا الضيف ما جاوب خلال الوقت + فرصة قصيرة، نكشف بلا جوابه */
  duelLater(DUEL_Q_SECONDS * 1000 + DUEL_GRACE_MS, ()=> duelHostTryReveal(i, true));
}

function duelOnQuestion(p){
  if(duel.role !== 'guest' || !p || p.round !== duel.round) return;
  duelShowQuestion(p.i);
}

function duelShowQuestion(i){
  duelClearTimers();
  duel.i = i;
  duel.phase = 'question';
  duel.myPick = null;
  duel.myPts = 0;
  duel.qStartedAt = Date.now();
  if(state.screen !== 'duel-play') duelScreen('duel-play'); else render();
  duel.ticker = setInterval(duelTick, 100);
  duelLater(DUEL_Q_SECONDS * 1000, ()=>{ if(duel.phase === 'question' && duel.myPick === null) duelPick(-1); });
}

function duelTick(){
  const left = Math.max(0, DUEL_Q_SECONDS * 1000 - (Date.now() - duel.qStartedAt));
  const bar = document.getElementById('duel-timebar');
  const secs = document.getElementById('duel-secs');
  if(bar) bar.style.width = (left / (DUEL_Q_SECONDS * 10)) + '%';
  if(secs) secs.textContent = Math.ceil(left / 1000);
  if(left <= 0 && duel.ticker){ clearInterval(duel.ticker); duel.ticker = null; }
}

function duelPick(idx){
  if(duel.phase !== 'question' || duel.myPick !== null) return;
  const q = duel.qs[duel.i];
  if(!q) return;
  const left = Math.max(0, DUEL_Q_SECONDS * 1000 - (Date.now() - duel.qStartedAt));
  duel.myPick = idx;
  duel.myPts = (idx === q.c) ? 100 + Math.round(50 * left / (DUEL_Q_SECONDS * 1000)) : 0;
  if(idx >= 0) playTick(idx === q.c ? 990 : 330);
  render();
  if(duel.role === 'host'){
    duelHostRecord(duel.i, 'host', idx, duel.myPts);
  } else {
    duelSend('ans', { i: duel.i, pick: idx, pts: duel.myPts });
  }
}

function duelHostRecord(i, who, pick, pts){
  if(!duel.answers[i]) duel.answers[i] = {};
  if(duel.answers[i][who]) return;
  duel.answers[i][who] = { pick, pts: Math.max(0, Math.min(150, pts | 0)) };
  duelHostTryReveal(i, false);
}

function duelOnAnswer(p){
  if(duel.role !== 'host' || !p || p.round !== duel.round) return;
  duelHostRecord(p.i, 'guest', p.pick, p.pts);
}

function duelHostTryReveal(i, timedOut){
  if(duel.role !== 'host' || duel.i !== i || duel.phase !== 'question') return;
  const a = duel.answers[i] || {};
  if(!timedOut && !(a.host && a.guest)) return;
  const host = a.host || { pick: -1, pts: 0 };
  const guest = a.guest || { pick: -1, pts: 0 };
  const payload = { i, host, guest };
  duelSend('reveal', payload);
  duelShowReveal(payload);
  duelLater(DUEL_REVEAL_MS, ()=>{
    if(duel.phase === 'left') return;
    if(i + 1 < duel.qs.length) duelHostAsk(i + 1);
    else {
      duelSend('end', {});
      duelShowEnd();
    }
  });
}

function duelOnReveal(p){
  if(duel.role !== 'guest' || !p || p.round !== duel.round) return;
  duelShowReveal(p);
}

function duelShowReveal(p){
  duelClearTimers();
  const me = p[duel.role] || { pick: -1, pts: 0 };
  const peer = p[duelPeerRole()] || { pick: -1, pts: 0 };
  /* اللي بجهازي هو المرجع لنقاطي، والكشف هو المرجع لنقاط الخصم */
  duel.scores.me += me.pts;
  duel.scores.peer += peer.pts;
  duel.last = { i: p.i, me, peer };
  duel.phase = 'reveal';
  if(state.screen !== 'duel-play') duelScreen('duel-play'); else render();
}

function duelOnEnd(p){
  if(duel.role !== 'guest' || !p || p.round !== duel.round) return;
  duelShowEnd();
}

function duelShowEnd(){
  duelClearTimers();
  duel.phase = 'end';
  duel.wantAgain = { me: false, peer: false };
  duelScreen('duel-end');
  if(duel.scores.me > duel.scores.peer) playTick(1180);
}

function duelAskAgain(){
  if(duel.phase !== 'end' || duel.peerGone) return;
  duel.wantAgain.me = true;
  duelSend('again', {});
  render();
  duelMaybeRestart();
}

function duelOnAgain(p){
  if(!p || p.round !== duel.round || duel.phase !== 'end') return;
  duel.wantAgain.peer = true;
  render();
  duelMaybeRestart();
}

function duelMaybeRestart(){
  if(duel.role === 'host' && duel.wantAgain.me && duel.wantAgain.peer){
    duelStartRound();
  }
}

function duelOnFull(p){
  if(!p || p.to !== duel.myKey) return;
  duelFail('هاي الغرفة بيها لاعبين اثنين أصلاً');
}

/* ============================ الشاشات ============================ */

function renderDuelHome(){
  const ready = bankIsReady();
  const sections = ready ? (CATEGORY_SECTIONS.list || []).filter(s => DUEL_SKIP_SECTIONS.indexOf(s.name) === -1) : [];
  const chips = [{ key: 'general', label: '🎲 عام' }]
    .concat(sections.map(s => ({ key: s.name, label: (s.emoji ? s.emoji + ' ' : '') + s.name })));
  if(chips.every(c => c.key !== duel.section)) duel.section = 'general';

  const wrap = el(`<div>
    <div class="panel">
      <div class="section-title">⚔️ مبارزة</div>
      <div class="section-sub">انت وصاحبك، كل واحد بموبايله. نفس ٧ أسئلة، لكل سؤال ١٠ ثواني و٣ خيارات.
        الجواب الصح ياخذ نقاط، والأسرع ياخذ زيادة. تحتاج إنترنت.</div>
    </div>

    <div class="panel">
      <div class="section-title" style="font-size:16px;">افتح غرفة</div>
      <div class="section-sub" style="margin-bottom:6px;">اختار نوع الأسئلة، وراح يطلعلك كود تدزه لصاحبك</div>
      <div class="setup-chips" id="duel-sections">${chips.map(c =>
        `<button type="button" class="setup-chip ${duel.section === c.key ? 'on' : ''}" data-key="${escapeAttr(c.key)}">${escapeAttr(c.label)}</button>`
      ).join('')}</div>
      <div class="btn-row" style="margin-top:12px;">
        <button class="btn btn-gold" id="duel-host" ${duel.busy ? 'disabled' : ''}>${duel.busy ? '...جاري تحميل الأسئلة' : 'افتح غرفة'}</button>
      </div>
    </div>

    <div class="panel">
      <div class="section-title" style="font-size:16px;">عندك كود؟</div>
      <div class="duel-join">
        <input type="text" id="duel-code-in" inputmode="numeric" maxlength="4" dir="ltr" placeholder="١٢٣٤" value="${escapeAttr(duel.joinInput)}"/>
        <button class="btn btn-gold" id="duel-join" ${duel.busy ? 'disabled' : ''}>ادخل</button>
      </div>
    </div>
    ${duel.error ? `<div class="section-sub duel-error">${escapeAttr(duel.error)}</div>` : ''}
  </div>`);

  wrap.querySelectorAll('#duel-sections .setup-chip').forEach(b => b.addEventListener('click', ()=>{
    duel.section = b.getAttribute('data-key'); duel.error = ''; render();
  }));
  wrap.querySelector('#duel-host').addEventListener('click', ()=>{ partyAudio(); duelHost(); });
  const input = wrap.querySelector('#duel-code-in');
  input.addEventListener('input', e => { duel.joinInput = e.target.value; });
  input.addEventListener('keydown', e => { if(e.key === 'Enter'){ partyAudio(); duelJoin(); } });
  wrap.querySelector('#duel-join').addEventListener('click', ()=>{ partyAudio(); duelJoin(); });
  return wrap;
}

function renderDuelWait(){
  if(duel.role === 'guest'){
    const w = el(`<div class="panel" style="text-align:center;">
      <div class="section-title" style="justify-content:center;">${duel.peerKey ? 'دخلت الغرفة ✓' : '...جاري الدخول للغرفة'}</div>
      ${duelVersus()}
      <div class="duel-code" dir="ltr">${escapeAttr(duel.code)}</div>
      <div class="section-sub">${duel.peerKey ? 'صاحبك راح يبدي هسه...' : 'لحظة...'}</div>
      <div class="btn-row" style="justify-content:center;"><button class="btn btn-ghost" id="duel-cancel">إلغاء</button></div>
    </div>`);
    w.querySelector('#duel-cancel').addEventListener('click', duelHome);
    return w;
  }
  if(duel.phase === 'connecting' || !duel.code){
    const w = el(`<div class="panel" style="text-align:center;">
      <div class="section-title" style="justify-content:center;">...جاري فتح الغرفة</div>
      <div class="btn-row" style="justify-content:center;"><button class="btn btn-ghost" id="duel-cancel">إلغاء</button></div>
    </div>`);
    w.querySelector('#duel-cancel').addEventListener('click', duelHome);
    return w;
  }
  const share = 'تعال نتبارز بتجمّع ⚔️ افتح «مبارزة» واكتب الكود: ' + duel.code;
  const wrap = el(`<div class="panel" style="text-align:center;">
    <div class="section-title" style="justify-content:center;">دزّ الكود لصاحبك</div>
    ${duelVersus()}
    <div class="duel-code" dir="ltr">${escapeAttr(duel.code)}</div>
    <div class="section-sub">${duel.peerKey ? 'صاحبك دخل! نبدي...' : 'ننتظر صاحبك يدخل الكود <span class="duel-dots"></span>'}</div>
    <div class="btn-row" style="justify-content:center; margin-top:8px;">
      <button class="btn btn-gold" id="duel-copy">انسخ الكود</button>
      <a class="btn btn-ghost" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(share)}">شارك بالواتساب</a>
      <button class="btn btn-ghost" id="duel-cancel">إلغاء</button>
    </div>
  </div>`);
  wrap.querySelector('#duel-copy').addEventListener('click', e => copyTextToClipboard(duel.code, e.currentTarget));
  wrap.querySelector('#duel-cancel').addEventListener('click', duelHome);
  return wrap;
}

/* شريط النقاط: لكل لاعب وجهه ولقبه ونقاطه. الفايز ينحطله تاج بالنهاية */
function duelScoreBar(opts){
  const crown = (opts && opts.crown) || '';
  const side = (who, label, look, score) => `<div class="duel-side ${who}">
      <span class="duel-face">${duelFace(look, 44)}${crown === who ? '<i class="duel-crown" aria-hidden="true">👑</i>' : ''}</span>
      <span class="duel-name">${label}</span>
      ${duelTitleHtml(look)}
      <b class="display">${score}</b>
    </div>`;
  return `<div class="duel-scores">
    ${side('me', 'أنت', duelMyLook(), duel.scores.me)}
    <div class="duel-vs display">⚔️</div>
    ${side('peer', 'صاحبك', duel.peerLook, duel.scores.peer)}
  </div>`;
}

/* بشاشة الانتظار: وجهك مقابل وجه صاحبك (أو «؟» لحد ما يدخل) */
function duelVersus(){
  const peer = duel.peerKey
    ? `<div class="duel-vs-side"><span class="duel-face">${duelFace(duel.peerLook, 60)}</span><span class="duel-name">صاحبك</span>${duelTitleHtml(duel.peerLook)}</div>`
    : `<div class="duel-vs-side waiting"><span class="avatar" style="--s:60px" aria-hidden="true">؟</span><span class="duel-name">صاحبك</span></div>`;
  return `<div class="duel-versus">
    <div class="duel-vs-side"><span class="duel-face">${duelFace(duelMyLook(), 60)}</span><span class="duel-name">أنت</span>${duelTitleHtml(duelMyLook())}</div>
    <div class="duel-vs display">⚔️</div>
    ${peer}
  </div>`;
}

function renderDuelPlay(){
  if(duel.phase === 'left'){
    const wrap = el(`<div class="panel" style="text-align:center;">
      <div class="section-title" style="justify-content:center;">${escapeAttr(duel.leftReason || 'انتهت المبارزة')}</div>
      ${duelScoreBar()}
      <div class="btn-row" style="justify-content:center;">
        <button class="btn btn-gold" id="duel-new">مبارزة جديدة</button>
        <button class="btn btn-ghost" id="duel-hub">الرئيسية</button>
      </div>
    </div>`);
    wrap.querySelector('#duel-new').addEventListener('click', duelHome);
    wrap.querySelector('#duel-hub').addEventListener('click', ()=>{ leaveDuel(); state.history = []; duelScreen('hub'); });
    return wrap;
  }

  if(duel.phase === 'countdown'){
    return el(`<div class="panel" style="text-align:center;">
      <div class="section-sub">${DUEL_Q_COUNT} أسئلة · ${DUEL_Q_SECONDS} ثواني لكل سؤال</div>
      <div class="duel-count display" id="duel-count">${duel.countdownLeft > 0 ? duel.countdownLeft : 'يلا!'}</div>
      <div class="section-sub">جهّز نفسك...</div>
    </div>`);
  }

  const q = duel.qs[duel.i];
  if(!q) return el(`<div class="panel"><div class="section-sub">...لحظة</div></div>`);
  const revealing = duel.phase === 'reveal' && duel.last && duel.last.i === duel.i;
  const myPick = revealing ? duel.last.me.pick : duel.myPick;
  const peerPick = revealing ? duel.last.peer.pick : null;

  const optsHtml = q.o.map((txt, k)=>{
    let cls = 'duel-opt';
    if(revealing){
      if(k === q.c) cls += ' correct';
      else if(k === myPick) cls += ' wrong';
    } else if(k === myPick){
      cls += ' picked';
    }
    const tags = revealing
      ? `${k === myPick ? '<span class="duel-tag me">أنت</span>' : ''}${k === peerPick ? '<span class="duel-tag peer">صاحبك</span>' : ''}`
      : '';
    return `<button type="button" class="${cls}" data-k="${k}" ${myPick !== null || revealing ? 'disabled' : ''}>
      <span>${escapeAttr(txt)}</span>${tags}</button>`;
  }).join('');

  let status = '';
  if(revealing){
    const m = duel.last.me, p = duel.last.peer;
    const line = (who, a) => a.pick === -1 ? `${who}: ما لحق ⏱️`
      : a.pts > 0 ? `${who}: صح ✓ +${a.pts}` : `${who}: غلط ✗`;
    status = `<div class="duel-status">${line('أنت', m)} · ${line('صاحبك', p)}</div>`;
  } else if(myPick !== null){
    status = `<div class="duel-status">${myPick === -1 ? 'خلص الوقت ⏱️' : 'تم ✓'} — ننتظر صاحبك...</div>`;
  }

  const wrap = el(`<div>
    ${duelScoreBar()}
    <div class="panel duel-q">
      <div class="duel-meta">
        <span>سؤال ${duel.i + 1} من ${duel.qs.length}</span>
        <span class="duel-topic">${escapeAttr(q.topic || '')}</span>
        <span class="display" id="duel-secs">${revealing ? '' : Math.ceil(Math.max(0, DUEL_Q_SECONDS * 1000 - (Date.now() - duel.qStartedAt)) / 1000)}</span>
      </div>
      <div class="duel-timetrack"><div class="duel-timebar" id="duel-timebar" style="width:${revealing ? 0 : Math.max(0, 100 - (Date.now() - duel.qStartedAt) / (DUEL_Q_SECONDS * 10))}%"></div></div>
      <div class="duel-text">${escapeAttr(q.t)}</div>
      <div class="duel-opts">${optsHtml}</div>
      ${status}
    </div>
  </div>`);
  wrap.querySelectorAll('.duel-opt').forEach(b => b.addEventListener('click', ()=> duelPick(parseInt(b.getAttribute('data-k'), 10))));
  return wrap;
}

function renderDuelEnd(){
  const me = duel.scores.me, peer = duel.scores.peer;
  const title = me > peer ? 'فزت! 🏆' : me < peer ? 'صاحبك فاز هالمرة 😅' : 'تعادل! 🤝';
  const againLabel = duel.peerGone ? 'صاحبك طلع'
    : duel.wantAgain.me ? (duel.wantAgain.peer ? '...نبدي' : '...ننتظر صاحبك')
    : duel.wantAgain.peer ? 'صاحبك يريد جولة ثانية — يلا!' : 'جولة ثانية';
  const wrap = el(`<div class="panel" style="text-align:center;">
    <div class="section-title" style="justify-content:center; font-size:24px;">${title}</div>
    ${duelScoreBar({ crown: me > peer ? 'me' : me < peer ? 'peer' : '' })}
    <div class="btn-row" style="justify-content:center;">
      <button class="btn btn-gold" id="duel-again" ${duel.wantAgain.me || duel.peerGone ? 'disabled' : ''}>${againLabel}</button>
      <button class="btn btn-ghost" id="duel-quit">طلعة</button>
    </div>
  </div>`);
  wrap.querySelector('#duel-again').addEventListener('click', duelAskAgain);
  wrap.querySelector('#duel-quit').addEventListener('click', duelHome);
  return wrap;
}
