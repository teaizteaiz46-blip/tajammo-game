/* ============================ مبارزة (أونلاين، لحد ١٠ لاعبين) ============================
 *
 * كل لاعب بموبايله. صاحب الغرفة يختار نوع الأسئلة وعدد اللاعبين (٢–١٠)،
 * ويطلعله كود من ٤ أرقام يدزه لأصدقائه. اللعبة تبدي لحالها لمن تتعبى
 * الغرفة، أو صاحب الغرفة يبديها بنفسه إذا دخل لاعب واحد على الأقل.
 * الكل ياخذون نفس ٧ أسئلة، كل سؤال بـ٣ خيارات ووقته يختاره صاحب الغرفة
 * (٥ أو ١٠ أو ١٥ أو ٢٠ ثانية). الجواب الصح ياخذ ١٠٠ نقطة + لحد ٥٠ للسرعة
 * (حسب الوقت اللي بقى من وقت السؤال).
 *
 * الاتصال: Supabase Realtime (broadcast + presence) بالمفتاح العام نفسه.
 * ماكو جدول ولا شي ينحفظ بقاعدة البيانات — الرسائل تمر بين الأجهزة بس.
 * وماكو أسماء (قرار صاحب التطبيق — الاسم يحتاج فلترة وتبليغ وحظر، Apple 1.2):
 * كل لاعب يطلع بشكله من متجر الكوينز، واللي ما لابس شي ياخذ وجه حسب
 * رقمه، ويشوف نفسه «أنت» والباقين «لاعب ٢»، «لاعب ٣»...
 *
 * منو يدير اللعبة: صاحب الغرفة (host). هو اللي يقرر منو داخل (أول اللي
 * دخلوا لحد العدد)، ويختار الأسئلة من بنكه ويدز **أرقامها بس** — كل جهاز
 * يقرا النص من بنكه هو، فما أحد يكدر يدز نص من عنده (حتى لو عرف الكود).
 * ويطلق كل سؤال، ويجمع الأجوبة، ويحسب المجموع ويعلنه بالكشف — فكل
 * الأجهزة تشوف نفس الترتيب. كل لاعب يحسب نقاط جوابه بجهازه ويدزها (ممكن
 * يغش، بس هاي لعبة ونسة ويّا أصدقاء، مو مسابقة بجوائز). صاحب الغرفة
 * يحدّها بـ٠–١٥٠.
 *
 * الانقطاع: الموبايل يقطع الاتصال لمن يطلع للواتساب أو يتبدّل النت. فاللي
 * يختفي ما نعدّه «طلع» إلا بعد مهلة، واللي يرجع يكمل. واللي يطلع بقصد
 * (رجوع، طلعة) يدز «bye» فالباقين يعرفون فوراً.
 *
 * الوقت: كل جهاز يحسب وقت السؤال (اللي اختاره صاحب الغرفة: ٥/١٠/١٥/٢٠) بساعته (Date.now). التأخير بين
 * الأجهزة أجزاء من الثانية، فما يفرق.
 */

const DUEL_Q_COUNT = 7;
/* وقت كل سؤال: صاحب الغرفة يختار واحد من هذني، والضيف ياخذه من رسالة
   البداية (أي رقم غيرهن = الافتراضي) */
const DUEL_TIME_CHOICES = [5, 10, 15, 20];
const DUEL_DEFAULT_SECONDS = 20;
const DUEL_GRACE_MS = 1500;        // نطي أجوبة اللاعبين فرصة توصل بعد ما يخلص وقت صاحب الغرفة
const DUEL_REVEAL_MS = 2600;       // شكد يبقى الكشف قبل السؤال الجاي
const DUEL_COUNTDOWN = 3;
const DUEL_JOIN_TIMEOUT_MS = 6000; // إذا ما لكينا صاحب الغرفة خلال هالوقت = الكود غلط
const DUEL_MIN_PLAYERS = 2;
const DUEL_MAX_PLAYERS = 10;
/* لاعب اختفى بنص اللعبة (مكالمة، طلع ثواني من التطبيق، تبدّل النت):
   ننتظره هالكثر قبل ما ينعلّم «طلع» */
const DUEL_DROP_GRACE_MS = 5000;
/* صاحب الغرفة اختفى: بنص اللعبة ننتظره شوية، وبالانتظار قبل البداية
   ننتظر هواية — هو اللي يطلع للواتساب يدز الكود لأصدقائه */
const DUEL_HOST_GRACE_MS = 8000;
const DUEL_HOST_AWAY_LOBBY_MS = 3 * 60 * 1000;
/* الضيف: إذا صاحب الغرفة سكت أكثر من سؤال كامل + كشف (فاتتنا رسالة
   النهاية مثلاً) ننهيها له بدل ما يبقى ينتظر للأبد */
function duelSilenceMs(){ return duelQMs() + DUEL_GRACE_MS + DUEL_REVEAL_MS + 5000; }
/* مفتاح اللاعب بالـpresence: «guest-xxxx». أي شي غيره ينهمل — حتى
   ما يصير مفتاح مثل __proto__ بقوائمنا */
const DUEL_KEY_RE = /^[a-z]{1,8}-[a-z0-9]{1,24}$/;
/* مستويات الأسئلة السبعة بالترتيب — تصعد شوية شوية */
const DUEL_TIERS = [100, 100, 200, 200, 200, 400, 400];
/* «عام» = خليط من هذني الأقسام. الرياضة والمسلسلات والأنمي والألعاب برّا
   الخليط لأن أسئلتها تحتاج متابع (مثلاً مدربين الكلاسيكو)، فتصير المبارزة
   ظلم لبعض اللاعبين. تبقى كل وحدة منها خيار بروحها. */
const DUEL_GENERAL_SECTIONS = ['ألغاز وتحديات', 'علوم', 'طبيعة وجغرافيا', 'تاريخ وثقافة', 'منوعات', 'عراقي'];
/* أقسام ما تطلع كخيار: أسئلتها أغلبها صوت أو تمثيل */
const DUEL_SKIP_SECTIONS = ['أغاني وموسيقى'];
/* وجه كل رقم للي ما لابس صورة من المتجر — حتى ما يصيرون كلهم 👤 */
const DUEL_SLOT_FACES = ['🙂', '😎', '🤓', '🤠', '😺', '🐼', '🦊', '🐸', '🐵', '🐧'];

const duel = {
  role: null,          // 'host' | 'guest'
  code: '',
  channel: null,
  myKey: '',           // مفتاح الـpresence مال هذا الجهاز
  phase: 'idle',       // idle | connecting | waiting | countdown | question | reveal | end | left
  section: 'general',
  capacity: 4,         // عدد اللاعبين اللي يختاره صاحب الغرفة (معاه)
  seconds: DUEL_DEFAULT_SECONDS,  // وقت السؤال المختار بشاشة البداية (لما أفتح غرفة)
  qSeconds: DUEL_DEFAULT_SECONDS, // وقت السؤال بالغرفة الحالية (من صاحب الغرفة)
  round: 0,            // كل جولة إلها رقم — الرسائل القديمة من جولة سابقة تنهمل
  players: [],         // اللاعبين بالغرفة (صاحب الغرفة يقررهم): [{key, slot, look}]
  gone: {},            // key ← true: طلع بنص اللعبة
  endGone: {},         // نسخة من gone لحظة ما خلصت الجولة — الترتيب النهائي ما يتخربط بعدها
  missingSince: {},    // صاحب الغرفة: key ← وكت ما اختفى (قبل ما ينعلّم «طلع»)
  accepted: false,     // الضيف: صاحب الغرفة قبله؟
  hostSeen: false,     // الضيف: شفنا صاحب الغرفة بالـpresence ولو مرة؟
  hostMissingSince: 0, // الضيف: من وكت شكد صاحب الغرفة مختفي
  qs: [],              // [{id, order, t, o:[3], c, topic}] — أو {id, order, missing} إذا ما بالبنك بعد
  i: 0,
  qStartedAt: 0,
  countdownLeft: 0,
  myPick: null,        // رقم الخيار، أو -1 إذا خلص الوقت
  myPts: 0,
  answers: {},         // عند صاحب الغرفة: {i: {key: {pick, pts}}}
  last: null,          // آخر كشف: {i, picks: {key: {pick, pts}}}
  scores: {},          // key ← المجموع (من صاحب الغرفة)
  busy: false,
  error: '',
  endReason: '',
  joinInput: '',
  used: new Set(),     // أسئلة طلعت بمبارزات هاي الجلسة — حتى ما تتكرر بالجولة الثانية
  ticker: null,
  timers: [],
  trackAt: 0
};

/* اللاعب يطلع للواتساب يدز الكود ويرجع: الموبايل ممكن وقّف الاتصال
   بالخلفية، فلمن يرجع للتطبيق نعلن وجودنا من جديد. */
document.addEventListener('visibilitychange', ()=>{
  if(document.visibilityState !== 'visible' || !duel.channel || !duel.role) return;
  try{ duel.channel.track(duelPresenceMeta(duel.role)); }catch(e){}
});

/* ---------------- شكل اللاعب (صورة + إطار + لقب) ----------------
   اللي ينبعث للباقين أرقام الأشكال بس (من متجر الكوينز: نفس اللي يطلع
   جنب الفريق بترتيب الفرق) — مو الاسم، ولا صورة الحساب الحقيقية.
   وكل جهاز يرسم الشكل من قائمته هو: رقم ما يعرفه = شكل افتراضي، فما أحد
   يكدر يدز نص أو صورة من عنده. */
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

/* الوجه: الشكل المختار، وإلا وجه رقم اللاعب (أو 👤 إذا ماكو رقم) */
function duelFace(look, size, slot){
  const l = duelSafeLook(look);
  if(l.a) return avatarHtml(l.a, l.f, size);
  const emoji = slot ? DUEL_SLOT_FACES[(slot - 1) % DUEL_SLOT_FACES.length] : '👤';
  const gold = l.f ? ' frame-gold' : '';
  return `<span class="avatar${gold}" style="--s:${size}px" aria-hidden="true">${emoji}</span>`;
}

function duelTitleHtml(look){
  const name = titleName(duelSafeLook(look).t);
  return name ? `<small class="user-title">${escapeAttr(name)}</small>` : '';
}

/* أرقام عربية للعرض */
function duelNum(n){
  return String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
}

function duelClampSeconds(n){
  n = parseInt(n, 10);
  return DUEL_TIME_CHOICES.indexOf(n) !== -1 ? n : DUEL_DEFAULT_SECONDS;
}
/* وقت السؤال بالملي ثانية بالغرفة الحالية */
function duelQMs(){ return duelClampSeconds(duel.qSeconds) * 1000; }
/* «٥ ثواني»، «٢٠ ثانية» */
function duelSecsText(n){ return duelNum(n) + (n <= 10 ? ' ثواني' : ' ثانية'); }

function duelClampCapacity(n){
  n = parseInt(n, 10);
  if(!isFinite(n)) n = 4;
  return Math.max(DUEL_MIN_PLAYERS, Math.min(DUEL_MAX_PLAYERS, n));
}

/* ---------------- اللاعبين ---------------- */

function duelPlayer(key){ return duel.players.find(p => p.key === key) || null; }
function duelActivePlayers(){ return duel.players.filter(p => !duel.gone[p.key]); }
function duelLabel(p){ return p.key === duel.myKey ? 'أنت' : 'لاعب ' + duelNum(p.slot); }

/* منو طالع حسب الشاشة: بالنهاية نثبّت القائمة لحظة ما خلصت الجولة، حتى
   اللي يطلع بعدها (أو يرجع) ما يخربط الترتيب النهائي */
function duelOut(){ return duel.phase === 'end' ? duel.endGone : duel.gone; }

/* الترتيب: اللي طلعوا آخر شي، وبعدها الأعلى نقاط، وعند التعادل الرقم الأصغر */
function duelRanking(){
  const out = duelOut();
  return duel.players.slice().sort((a, b) =>
    ((out[a.key] ? 1 : 0) - (out[b.key] ? 1 : 0)) ||
    ((duel.scores[b.key] || 0) - (duel.scores[a.key] || 0)) || (a.slot - b.slot));
}

/* المركز الحقيقي: نفس النقاط = نفس المركز (١، ١، ٣)، واللي طلع ما إله مركز (٠) */
function duelPlace(p){
  const out = duelOut();
  if(!p || out[p.key]) return 0;
  const s = duel.scores[p.key] || 0;
  return 1 + duel.players.filter(q => !out[q.key] && (duel.scores[q.key] || 0) > s).length;
}

/* الرسائل اللي تجي من غيرنا: نقبل بس شكلها المعروف، والأرقام المعقولة */
function duelSafePlayers(list){
  if(!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  list.slice(0, DUEL_MAX_PLAYERS).forEach(p=>{
    if(!p || typeof p.key !== 'string' || !DUEL_KEY_RE.test(p.key) || seen.has(p.key)) return;
    const slot = parseInt(p.slot, 10);
    if(!(slot >= 1 && slot <= DUEL_MAX_PLAYERS)) return;
    seen.add(p.key);
    out.push({ key: p.key, slot, look: duelSafeLook(p.look) });
  });
  return out;
}

function duelSafeScores(obj){
  const out = {};
  if(obj && typeof obj === 'object'){
    duel.players.forEach(p=>{
      const v = Number(obj[p.key]);
      out[p.key] = isFinite(v) ? Math.max(0, Math.min(DUEL_Q_COUNT * 150, Math.round(v))) : 0;
    });
  }
  return out;
}

function duelSafeGone(list){
  const out = {};
  if(Array.isArray(list)) list.forEach(k => { if(typeof k === 'string' && duelPlayer(k)) out[k] = true; });
  return out;
}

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
    /* ترتيب الخيارات: -1 = الجواب الصح، والباقي رقم الخيار الغلط بالبنك */
    const order = shuffled([-1].concat(shuffled(q.decoys.map((_, n) => n)).slice(0, 2)));
    duel.used.add(q.bankId);
    return duelQFromBank(q, order);
  });
}

/* سؤال المبارزة من سطر البنك + ترتيب الخيارات. أي شي ناقص أو غريب = null */
function duelQFromBank(row, order){
  if(!row || row.mediaType || row.image || !Array.isArray(row.decoys) || typeof row.text !== 'string' || !row.text) return null;
  if(!Array.isArray(order) || order.length !== 3 || new Set(order).size !== 3 || order.indexOf(-1) === -1) return null;
  const o = order.map(k => k === -1 ? row.answer : ((Number.isInteger(k) && k >= 0) ? row.decoys[k] : undefined));
  if(o.some(s => typeof s !== 'string' || !s)) return null;
  return { id: row.bankId, order: order.slice(), t: row.text, o, c: order.indexOf(-1), topic: row.topic || '' };
}

/* الضيف: الأسئلة توصل أرقام ({id, order}) ونقراها من بنكنا. السؤال اللي
   مو بالبنك (الكاش أقدم من بنك صاحب الغرفة) يبقى «missing» لحد ما نجيبه */
function duelResolveQs(list){
  const idx = new Map();
  CATEGORY_TOPICS.forEach(t=>{
    const tiers = CATEGORY_DATA[t] || {};
    [100, 200, 400, 600].forEach(p => (tiers[p] || []).forEach(q => idx.set(q.bankId, Object.assign({ topic: t }, q))));
  });
  return (Array.isArray(list) ? list.slice(0, DUEL_Q_COUNT) : []).map(x=>{
    if(!x || !Number.isInteger(x.id)) return null;
    return duelQFromBank(idx.get(x.id), x.order) || { id: x.id, order: Array.isArray(x.order) ? x.order.slice(0, 3) : [], missing: true };
  });
}

/* الأسئلة الناقصة نجيبها من قاعدة البيانات نفسها (مو من اللاعبين) خلال العد التنازلي */
async function duelFetchMissing(round){
  const miss = duel.qs.filter(q => q && q.missing);
  if(!miss.length || typeof SUPABASE_URL === 'undefined') return;
  try{
    const res = await fetch(SUPABASE_URL + '/rest/v1/category_questions?select=id,topic,question,answer,image,media_type,' +
      'category_question_choices(decoys)&id=in.(' + miss.map(q => q.id).join(',') + ')',
      { headers: { 'apikey': SUPABASE_ANON_KEY, 'Authorization': 'Bearer ' + SUPABASE_ANON_KEY } });
    if(!res.ok) return;
    const rows = await res.json();
    if(duel.role !== 'guest' || duel.round !== round || !Array.isArray(rows)) return;
    rows.forEach(r=>{
      const row = { bankId: r.id, topic: r.topic, text: r.question, answer: r.answer, image: r.image,
                    mediaType: r.media_type, decoys: bankRowDecoys(r) };
      duel.qs.forEach((q, n)=>{
        if(q && q.missing && q.id === r.id){ const got = duelQFromBank(row, q.order); if(got) duel.qs[n] = got; }
      });
    });
    if(state.screen === 'duel-play' && duel.phase === 'question') render();
  }catch(e){ /* يبقى «لحظة» ووقته يخلص لحاله */ }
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
    if(k === duel.myKey || !DUEL_KEY_RE.test(k)) return;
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
  /* طالع بقصد: نخبّر الباقين فوراً بدل ما ينتظرون مهلة الانقطاع */
  if(duel.channel && ['waiting', 'countdown', 'question', 'reveal', 'end'].indexOf(duel.phase) !== -1){
    duelSend('bye', { from: duel.myKey });
  }
  duelDropChannel();
  duel.phase = 'idle';
  duel.role = null;
  duel.players = [];
  duel.gone = {};
  duel.endGone = {};
  duel.missingSince = {};
  duel.accepted = false;
  duel.hostSeen = false;
  duel.hostMissingSince = 0;
  duel.busy = false;
}

/* يُنادى من render(): إذا اللاعب طلع من شاشات المبارزة (رجوع، الشعار،
   زر الرجوع بالأندرويد...) نسد الاتصال، فالباقين يعرفون إنه طلع. */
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
    ch.on('broadcast', { event: 'roster' }, m => duelOnRoster(m.payload));
    ch.on('broadcast', { event: 'start' },  m => duelOnStart(m.payload));
    ch.on('broadcast', { event: 'q' },      m => duelOnQuestion(m.payload));
    ch.on('broadcast', { event: 'ans' },    m => duelOnAnswer(m.payload));
    ch.on('broadcast', { event: 'reveal' }, m => duelOnReveal(m.payload));
    ch.on('broadcast', { event: 'end' },    m => duelOnEnd(m.payload));
    ch.on('broadcast', { event: 'full' },   m => duelOnFull(m.payload));
    ch.on('broadcast', { event: 'bye' },    m => duelOnBye(m.payload));
    ch.on('presence',  { event: 'sync' },   () => duelOnPresence());
    let settled = false;
    ch.subscribe(async status=>{
      if(status === 'SUBSCRIBED' && settled && duel.channel === ch){
        /* رجع الاتصال بعد انقطاع: نرجع نعلن وجودنا حتى الباقين يشوفونا */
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
        duelEndForMe('انقطع الاتصال بالإنترنت');
      }
    });
  });
}

/* شاشة الانتظار لكل الطرفين — قبل ما يبدي الاتصال */
function duelEnterWait(role, code){
  leaveDuel();
  duel.role = role;
  duel.code = code;
  duel.phase = 'connecting';
  duel.round = 0;
  duel.scores = {};
  duel.endReason = '';
  duel.qSeconds = DUEL_DEFAULT_SECONDS;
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

/* ---------------- صاحب الغرفة ---------------- */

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
  const capacity = duelClampCapacity(duel.capacity);
  /* ننتقل لشاشة الانتظار قبل الاتصال: أي رسم للشاشة الرئيسية مال المبارزة
     يسد الاتصال (duelCleanupIfLeft)، فلازم نكون برّاها من هسه */
  duelEnterWait('host', '');
  duel.capacity = capacity;
  duel.qSeconds = duelClampSeconds(duel.seconds);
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
    /* أي أحد موجود بالكود = محجوز (حتى ضيف باقي من غرفة قديمة) — نبدّل */
    if(!duelOthers().length) break;
  }
  duel.players = [{ key: duel.myKey, slot: 1, look: duelMyLook() }];
  duel.phase = 'waiting';
  render();
  duelOnPresence();
}

function duelHostBroadcastRoster(){
  duelSend('roster', { players: duel.players, capacity: duel.capacity, seconds: duel.qSeconds, gone: Object.keys(duel.gone) });
}

function duelNextSlot(){
  for(let s = 1; s <= DUEL_MAX_PLAYERS; s++) if(!duel.players.some(p => p.slot === s)) return s;
  return DUEL_MAX_PLAYERS;
}

function duelHostOnPresence(others){
  /* لسه نفحص الكود، أو اللعبة خلصت: ما نقرر شي — وإلا لو الكود صادف غرفة
     شغّالة ندز «full» لضيوفها ونطلّعهم من لعبتهم */
  if(duel.phase === 'connecting' || duel.phase === 'idle' || duel.phase === 'left') return;
  const present = new Map(others.map(o => [o.key, o]));
  const guests = others.filter(o => o.role === 'guest').sort((a, b) => a.at - b.at);

  if(duel.phase === 'waiting'){
    const before = JSON.stringify(duel.players);
    /* اللي طلعوا من الغرفة قبل البداية ينشالون، وشكل الباقين يتحدّث */
    duel.players = duel.players
      .filter(p => p.key === duel.myKey || present.has(p.key))
      .map(p => p.key === duel.myKey ? Object.assign({}, p, { look: duelMyLook() })
                                     : Object.assign({}, p, { look: present.get(p.key).look }));
    guests.forEach(g=>{
      if(duelPlayer(g.key)) return;
      if(duel.players.length < duel.capacity){
        duel.players.push({ key: g.key, slot: duelNextSlot(), look: g.look });
      } else {
        duelSend('full', { to: g.key, reason: 'full' });
      }
    });
    if(JSON.stringify(duel.players) !== before){
      duelHostBroadcastRoster();
      render();
    }
    if(duel.players.length >= duel.capacity) duelStartRound();
    return;
  }

  /* اللعبة بدت: اللي يدخل هسه ما ينقبل */
  guests.filter(g => !duelPlayer(g.key)).forEach(g => duelSend('full', { to: g.key, reason: 'started' }));
  /* اللي يختفي ننتظره مهلة قبل ما ينعلّم «طلع»، واللي يرجع يكمل */
  let changed = false, resendEnd = false;
  const now = Date.now();
  duel.players.forEach(p=>{
    if(p.key === duel.myKey) return;
    if(present.has(p.key)){
      delete duel.missingSince[p.key];
      if(duel.gone[p.key]){
        delete duel.gone[p.key];
        changed = true;
        if(duel.phase === 'end') resendEnd = true;   // فاتته النهاية — ندزها مرة ثانية
      }
      return;
    }
    if(duel.gone[p.key]) return;
    if(!duel.missingSince[p.key]){
      duel.missingSince[p.key] = now;
      /* نرجع نفحص بعد المهلة (مو duelLater: ذاك ينمسح ويّا كل سؤال) */
      setTimeout(duelOnPresence, DUEL_DROP_GRACE_MS + 50);
      return;
    }
    if(now - duel.missingSince[p.key] >= DUEL_DROP_GRACE_MS){ duel.gone[p.key] = true; changed = true; }
  });
  if(resendEnd) duelSend('end', { scores: duel.scores, gone: Object.keys(duel.endGone) });
  if(changed) duelHostAfterChange();
}

/* بعد ما أحد طلع أو رجع (صاحب الغرفة) */
function duelHostAfterChange(){
  duelHostBroadcastRoster();
  if(duelActivePlayers().length < DUEL_MIN_PLAYERS && duel.phase !== 'end' && duel.phase !== 'left'){
    duelEndForMe('كل اللاعبين طلعوا — الفوز إلك 🏆');
    /* نسد الاتصال: اللي يرجع بعدين يعرف إن اللعبة انتهت بدل ما يبقى ينتظر */
    duelDropChannel();
    return;
  }
  /* يمكن اللي طلع جان آخر واحد ما جاوب — نشوف إذا نكشف هسه */
  if(duel.phase === 'question') duelHostTryReveal(duel.i, false);
  render();
}

/* واحد طلع بقصد (رجوع، طلعة) */
function duelOnBye(p){
  if(!p || typeof p.from !== 'string') return;
  const pl = duelPlayer(p.from);
  if(!pl) return;
  if(duel.role === 'host'){
    /* قبل البداية الـpresence يشيله لحاله */
    if(duel.phase === 'waiting' || duel.phase === 'connecting' || duel.phase === 'left' || duel.gone[p.from]) return;
    delete duel.missingSince[p.from];
    duel.gone[p.from] = true;
    duelHostAfterChange();
  } else if(duel.role === 'guest' && pl.slot === 1){
    duelGuestHostGone('صاحب الغرفة طلع — انتهت المبارزة');
  }
}

/* صاحب الغرفة يبدي قبل ما تتعبى الغرفة */
function duelHostStartNow(){
  if(duel.role !== 'host' || duel.phase !== 'waiting') return;
  if(duel.players.length < DUEL_MIN_PLAYERS) return;
  duelStartRound();
}

/* ---------------- الضيف ---------------- */

async function duelJoin(){
  const code = (duel.joinInput || '').replace(/[^0-9٠-٩]/g, '')
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  if(code.length !== 4){ duel.error = 'الكود ٤ أرقام'; render(); return; }
  if(!sb){ duel.error = 'المبارزة تحتاج إنترنت'; render(); return; }
  duel.error = '';
  /* الأسئلة توصل أرقام وكل جهاز يقراها من بنكه — فلازم بنكنا جاهز قبل الدخول */
  duel.busy = true; render();
  try{
    await ensureCategoryDatabase();
  }catch(e){
    duel.busy = false;
    duel.error = 'تعذّر تحميل الأسئلة — تأكد من الإنترنت';
    render(); return;
  }
  duel.busy = false;
  if(state.screen !== 'duel-home') return;       // طلع من الشاشة وهو ينتظر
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
    if(duel.role === 'guest' && duel.phase === 'connecting' && !duelOthers().some(o => o.role === 'host')){
      duelFail('ما لكينا غرفة بهذا الكود — تأكد منه، أو خلّي صاحبك يفتح غرفة جديدة');
    }
  });
}

function duelGuestOnPresence(others){
  if(others.some(o => o.role === 'host')){
    duel.hostSeen = true;
    if(duel.hostMissingSince){ duel.hostMissingSince = 0; if(duel.phase === 'waiting') render(); }
    return;
  }
  /* ممكن رسالة صاحب الغرفة (قائمة اللاعبين) توصل قبل إشارة وجوده — فما
     نكول «طلع» إلا إذا جان شفناه قبل وهسه اختفى */
  if(!duel.hostSeen || duel.phase === 'connecting' || duel.phase === 'left') return;
  /* اختفى بس ما كال «bye»: يمكن طلع للواتساب أو انقطع النت — ننتظره */
  const wait = duel.phase === 'waiting' ? DUEL_HOST_AWAY_LOBBY_MS : DUEL_HOST_GRACE_MS;
  if(!duel.hostMissingSince){
    duel.hostMissingSince = Date.now();
    setTimeout(duelOnPresence, wait + 50);
    if(duel.phase === 'waiting') render();
    return;
  }
  if(Date.now() - duel.hostMissingSince >= wait) duelGuestHostGone('انقطع الاتصال بصاحب الغرفة — انتهت المبارزة');
}

/* الضيف: صاحب الغرفة راح. قبل البداية نرجع للبداية، وبنص اللعبة تنتهي،
   ونسد الاتصال حتى ما نبقى «موجودين» بغرفة خلصت */
function duelGuestHostGone(reason){
  if(duel.role !== 'guest') return;
  if(duel.phase === 'waiting' || duel.phase === 'connecting'){ duelFail('صاحب الغرفة سدّ الغرفة'); return; }
  duelEndForMe(reason);
  duelDropChannel();
}

/* الضيف: إذا صاحب الغرفة سكت هواية ننهيها (كل رسالة منه تصفّر العداد) */
function duelGuestWatchdog(){
  if(duel.role !== 'guest') return;
  duelLater(duelSilenceMs(), ()=> duelGuestHostGone('انقطع الاتصال بصاحب الغرفة — انتهت المبارزة'));
}

function duelOnRoster(p){
  if(duel.role !== 'guest' || !p) return;
  const players = duelSafePlayers(p.players);
  if(!players.length) return;
  duel.players = players;
  duel.capacity = duelClampCapacity(p.capacity);
  duel.qSeconds = duelClampSeconds(p.seconds);
  duel.gone = duelSafeGone(p.gone);
  /* قبل البداية: مقبولين إذا أسمائنا بالقائمة — ولو انشلنا (انقطعنا لحظة) نرجع ننتظر */
  if(duel.phase === 'connecting' || duel.phase === 'waiting'){
    duel.accepted = !!duelPlayer(duel.myKey);
    if(duel.accepted && duel.phase === 'connecting') duel.phase = 'waiting';
  }
  if(duel.phase !== 'question') render();
}

/* صاحب الغرفة يدز «full» بس للي مو بقائمته — فحتى لو جان مقبول قبل
   وانقطع، هسه مو منهم */
function duelOnFull(p){
  if(duel.role !== 'guest' || !p || p.to !== duel.myKey) return;
  duelFail(p.reason === 'started'
    ? 'اللعبة بهاي الغرفة بدت — خلّي صاحبك يفتح غرفة جديدة'
    : 'الغرفة مليانة — ما بقى مكان');
}

function duelOnPresence(){
  if(!duel.channel) return;
  const others = duelOthers();
  if(duel.role === 'host') duelHostOnPresence(others);
  else duelGuestOnPresence(others);
}

/* اللعبة خلصت لهذا الجهاز (صاحب الغرفة طلع، أو بقى لحاله، أو انقطع النت) */
function duelEndForMe(reason){
  if(duel.phase === 'idle' || duel.phase === 'left') return;
  duelClearTimers();
  if(duel.phase === 'end'){
    duel.endReason = reason;
    render(); return;
  }
  duel.phase = 'left';
  duel.endReason = reason;
  if(state.screen !== 'duel-play' && state.screen !== 'duel-end') duelScreen('duel-play');
  else render();
}

/* ---------------- مجرى الجولة ---------------- */

function duelStartRound(){
  if(duel.role !== 'host') return;
  /* الجولة الثانية بنفس اللي بقوا */
  duel.players = duelActivePlayers();
  duel.gone = {};
  duel.missingSince = {};
  duel.round++;
  duel.qs = duelBuildQuestions(duel.section);
  duel.answers = {};
  duel.scores = {};
  duel.players.forEach(p => { duel.scores[p.key] = 0; });
  /* الأسئلة تروح أرقام بس — كل ضيف يقرا النص من بنكه */
  duelSend('start', { qs: duel.qs.map(q => ({ id: q.id, order: q.order })), section: duel.section,
                      players: duel.players, capacity: duel.capacity, seconds: duel.qSeconds });
  duelBeginCountdown();
  duelLater(DUEL_COUNTDOWN * 1000, ()=> duelHostAsk(0));
}

function duelBeginCountdown(){
  duelClearTimers();
  duel.i = 0;
  duel.last = null;
  duel.endReason = '';
  duel.phase = 'countdown';
  duel.countdownLeft = DUEL_COUNTDOWN;
  partyAudio();
  if(state.screen !== 'duel-play') duelScreen('duel-play'); else render();
  duel.ticker = setInterval(()=>{
    duel.countdownLeft--;
    if(duel.countdownLeft <= 0){ clearInterval(duel.ticker); duel.ticker = null; }
    const n = document.getElementById('duel-count');
    if(n) n.textContent = duel.countdownLeft > 0 ? duelNum(duel.countdownLeft) : 'يلا!';
    if(duel.countdownLeft > 0) playTick(660);
  }, 1000);
}

function duelOnStart(p){
  if(duel.role !== 'guest' || !p) return;
  const players = duelSafePlayers(p.players);
  if(!players.some(x => x.key === duel.myKey)){
    /* مو منّا: الغرفة بدت بلانا (حتى لو جنا مقبولين وانقطعنا لحظة) */
    duelFail('اللعبة بهاي الغرفة بدت — خلّي صاحبك يفتح غرفة جديدة');
    return;
  }
  if(!Number.isInteger(p.round)) return;
  duel.accepted = true;
  duel.round = p.round;
  duel.players = players;
  duel.capacity = duelClampCapacity(p.capacity);
  duel.qSeconds = duelClampSeconds(p.seconds);
  duel.gone = {};
  duel.scores = {};
  players.forEach(x => { duel.scores[x.key] = 0; });
  duel.qs = duelResolveQs(p.qs);
  duel.section = typeof p.section === 'string' ? p.section : 'general';
  duelBeginCountdown();
  duelGuestWatchdog();
  duelFetchMissing(duel.round);
}

function duelHostAsk(i){
  if(duel.role !== 'host' || duel.phase === 'left') return;
  duelSend('q', { i });
  duelShowQuestion(i);
  /* اللي ما جاوب خلال الوقت + فرصة قصيرة، نكشف بلا جوابه */
  duelLater(duelQMs() + DUEL_GRACE_MS, ()=> duelHostTryReveal(i, true));
}

function duelOnQuestion(p){
  if(duel.role !== 'guest' || !p || duel.phase === 'left') return;
  /* سؤال من جولة أحدث = فاتتنا بدايتها (انقطعنا لحظتها) — ما عندنا أسئلتها */
  if(Number.isInteger(p.round) && p.round > duel.round){
    duelFail('اللعبة بهاي الغرفة بدت — خلّي صاحبك يفتح غرفة جديدة');
    return;
  }
  if(p.round !== duel.round || !Number.isInteger(p.i) || p.i < 0 || p.i >= duel.qs.length) return;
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
  duelLater(duelQMs(), ()=>{ if(duel.phase === 'question' && duel.myPick === null) duelPick(-1); });
  duelGuestWatchdog();
}

function duelTick(){
  const left = Math.max(0, duelQMs() - (Date.now() - duel.qStartedAt));
  const bar = document.getElementById('duel-timebar');
  const secs = document.getElementById('duel-secs');
  if(bar) bar.style.width = (left * 100 / duelQMs()) + '%';
  if(secs) secs.textContent = duelNum(Math.ceil(left / 1000));
  if(left <= 0 && duel.ticker){ clearInterval(duel.ticker); duel.ticker = null; }
}

function duelPick(idx){
  if(duel.phase !== 'question' || duel.myPick !== null) return;
  const q = duel.qs[duel.i];
  /* سؤال ما وصلنا نصّه: ما نكدر نختار، بس لمن يخلص الوقت نكول «ما لحقت» */
  if(!q || (q.missing && idx !== -1)) return;
  const left = Math.max(0, duelQMs() - (Date.now() - duel.qStartedAt));
  duel.myPick = idx;
  duel.myPts = (idx === q.c) ? 100 + Math.round(50 * left / duelQMs()) : 0;
  if(idx >= 0) playTick(idx === q.c ? 990 : 330);
  render();
  if(duel.role === 'host'){
    duelHostRecord(duel.i, duel.myKey, idx, duel.myPts);
  } else {
    duelSend('ans', { i: duel.i, from: duel.myKey, pick: idx, pts: duel.myPts });
  }
}

function duelHostRecord(i, key, pick, pts){
  if(!Number.isInteger(i) || i < 0 || i >= duel.qs.length) return;
  if(!duelPlayer(key) || duel.gone[key]) return;
  if(!Object.prototype.hasOwnProperty.call(duel.answers, i)) duel.answers[i] = {};
  if(Object.prototype.hasOwnProperty.call(duel.answers[i], key)) return;
  const p = parseInt(pick, 10);
  duel.answers[i][key] = {
    pick: (p >= 0 && p <= 2) ? p : -1,
    pts: Math.max(0, Math.min(150, (pts | 0)))
  };
  duelHostTryReveal(i, false);
  if(duel.phase === 'question' && duel.i === i){
    const n = document.getElementById('duel-answered');
    if(n) n.textContent = duelAnsweredText();
  }
}

function duelOnAnswer(p){
  if(duel.role !== 'host' || !p || p.round !== duel.round || typeof p.from !== 'string') return;
  /* بس جواب السؤال المطروح هسه — وهيج «i» دايماً رقم (مو '__proto__' مثلاً) */
  if(p.i !== duel.i || duel.phase !== 'question') return;
  duelHostRecord(p.i, p.from, p.pick, p.pts);
}

function duelHostTryReveal(i, timedOut){
  if(duel.role !== 'host' || duel.i !== i || duel.phase !== 'question') return;
  const a = duel.answers[i] || {};
  const active = duelActivePlayers();
  if(!timedOut && !active.every(p => a[p.key])) return;
  const picks = {};
  active.forEach(p => { picks[p.key] = a[p.key] || { pick: -1, pts: 0 }; });
  active.forEach(p => { duel.scores[p.key] = (duel.scores[p.key] || 0) + picks[p.key].pts; });
  const payload = { i, picks, scores: duel.scores, gone: Object.keys(duel.gone) };
  duelSend('reveal', payload);
  duelShowReveal(payload);
  duelLater(DUEL_REVEAL_MS, ()=>{
    if(duel.phase === 'left') return;
    if(i + 1 < duel.qs.length) duelHostAsk(i + 1);
    else {
      duelSend('end', { scores: duel.scores, gone: Object.keys(duel.gone) });
      duelShowEnd();
    }
  });
}

function duelOnReveal(p){
  if(duel.role !== 'guest' || !p || p.round !== duel.round || duel.phase === 'left') return;
  if(!Number.isInteger(p.i) || p.i < 0 || p.i >= duel.qs.length) return;
  duel.scores = duelSafeScores(p.scores);
  duel.gone = duelSafeGone(p.gone);
  duelShowReveal(p);
}

function duelShowReveal(p){
  duelClearTimers();
  /* فاتنا السؤال (انقطعنا لحظة): نروح للسؤال المكشوف، واختيارنا القديم مال سؤال ثاني */
  if(p.i !== duel.i){
    duel.i = p.i;
    duel.myPick = null;
    duel.myPts = 0;
  }
  const picks = {};
  const src = (p && p.picks && typeof p.picks === 'object') ? p.picks : {};
  duel.players.forEach(pl=>{
    const a = src[pl.key];
    if(!a) return;
    const k = parseInt(a.pick, 10);
    picks[pl.key] = { pick: (k >= 0 && k <= 2) ? k : -1, pts: Math.max(0, Math.min(150, a.pts | 0)) };
  });
  duel.last = { i: p.i, picks };
  duel.phase = 'reveal';
  if(state.screen !== 'duel-play') duelScreen('duel-play'); else render();
  duelGuestWatchdog();
}

function duelOnEnd(p){
  if(duel.role !== 'guest' || !p || p.round !== duel.round || duel.phase === 'left') return;
  duel.scores = duelSafeScores(p.scores);
  duel.gone = duelSafeGone(p.gone);
  /* انعادت لواحد رجع بعد انقطاع — احنا شايفينها أصلاً، بس نحدّث */
  if(duel.phase === 'end'){ duel.endGone = Object.assign({}, duel.gone); render(); return; }
  duelShowEnd();
}

function duelShowEnd(){
  duelClearTimers();
  duel.phase = 'end';
  duel.endGone = Object.assign({}, duel.gone);
  duelScreen('duel-end');
  if(duelPlace(duelPlayer(duel.myKey)) === 1) playTick(1180);
}

/* ============================ الشاشات ============================ */

function renderDuelHome(){
  const ready = bankIsReady();
  const sections = ready ? (CATEGORY_SECTIONS.list || []).filter(s => DUEL_SKIP_SECTIONS.indexOf(s.name) === -1) : [];
  const chips = [{ key: 'general', label: '🎲 عام' }]
    .concat(sections.map(s => ({ key: s.name, label: (s.emoji ? s.emoji + ' ' : '') + s.name })));
  if(chips.every(c => c.key !== duel.section)) duel.section = 'general';
  duel.capacity = duelClampCapacity(duel.capacity);
  duel.seconds = duelClampSeconds(duel.seconds);

  const wrap = el(`<div>
    <div class="panel">
      <div class="section-title">⚔️ مبارزة</div>
      <div class="section-sub">انت وأصدقائك (لحد ${duelNum(DUEL_MAX_PLAYERS)})، كل واحد بموبايله. نفس ${duelNum(DUEL_Q_COUNT)} أسئلة بـ٣ خيارات، ووقت كل سؤال (من ${duelNum(DUEL_TIME_CHOICES[0])} لـ${duelSecsText(DUEL_TIME_CHOICES[DUEL_TIME_CHOICES.length - 1])}) يختاره صاحب الغرفة.
        الجواب الصح ياخذ نقاط، والأسرع ياخذ زيادة. تحتاج إنترنت.</div>
    </div>

    <div class="panel">
      <div class="section-title" style="font-size:16px;">افتح غرفة</div>
      <div class="section-sub" style="margin-bottom:6px;">اختار نوع الأسئلة وعدد اللاعبين ووقت كل سؤال، وراح يطلعلك كود تدزه لأصدقائك</div>
      <div class="setup-chips" id="duel-sections">${chips.map(c =>
        `<button type="button" class="setup-chip ${duel.section === c.key ? 'on' : ''}" data-key="${escapeAttr(c.key)}">${escapeAttr(c.label)}</button>`
      ).join('')}</div>
      <div class="duel-cap">
        <span>عدد اللاعبين (وياك)</span>
        <div class="duel-cap-ctrl">
          <button type="button" class="btn btn-ghost btn-sm" id="duel-cap-minus" aria-label="أقل" ${duel.capacity <= DUEL_MIN_PLAYERS ? 'disabled' : ''}>−</button>
          <b class="display" id="duel-cap-n">${duelNum(duel.capacity)}</b>
          <button type="button" class="btn btn-ghost btn-sm" id="duel-cap-plus" aria-label="أكثر" ${duel.capacity >= DUEL_MAX_PLAYERS ? 'disabled' : ''}>+</button>
        </div>
      </div>
      <div class="duel-time">
        <span>⏱️ وقت كل سؤال (<b id="duel-time-n">${duelSecsText(duel.seconds)}</b>)</span>
        <div class="setup-chips" id="duel-times" role="radiogroup" aria-label="وقت كل سؤال">${DUEL_TIME_CHOICES.map(n =>
          `<button type="button" class="setup-chip ${duel.seconds === n ? 'on' : ''}" data-s="${n}" role="radio" aria-checked="${duel.seconds === n}">${duelSecsText(n)}</button>`
        ).join('')}</div>
      </div>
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
  wrap.querySelector('#duel-cap-minus').addEventListener('click', ()=>{ duel.capacity = duelClampCapacity(duel.capacity - 1); render(); });
  wrap.querySelector('#duel-cap-plus').addEventListener('click', ()=>{ duel.capacity = duelClampCapacity(duel.capacity + 1); render(); });
  wrap.querySelectorAll('#duel-times .setup-chip').forEach(b => b.addEventListener('click', ()=>{
    duel.seconds = duelClampSeconds(b.getAttribute('data-s')); render();
  }));
  wrap.querySelector('#duel-host').addEventListener('click', ()=>{ partyAudio(); duelHost(); });
  const input = wrap.querySelector('#duel-code-in');
  input.addEventListener('input', e => { duel.joinInput = e.target.value; });
  input.addEventListener('keydown', e => { if(e.key === 'Enter'){ partyAudio(); duelJoin(); } });
  wrap.querySelector('#duel-join').addEventListener('click', ()=>{ partyAudio(); duelJoin(); });
  return wrap;
}

/* مقاعد الغرفة: اللي دخلوا بأشكالهم، والفاضية «؟» لحد العدد */
function duelLobbyHtml(){
  const seats = [];
  duel.players.slice().sort((a, b) => a.slot - b.slot).forEach(p=>{
    seats.push(`<div class="duel-seat${p.key === duel.myKey ? ' me' : ''}">
      ${duelFace(p.look, 48, p.slot)}
      <span class="duel-name">${duelLabel(p)}</span>
      ${p.slot === 1 ? '<small class="duel-hosttag">صاحب الغرفة</small>' : duelTitleHtml(p.look)}
    </div>`);
  });
  for(let n = duel.players.length; n < duel.capacity; n++){
    seats.push(`<div class="duel-seat empty"><span class="avatar" style="--s:48px" aria-hidden="true">؟</span><span class="duel-name">ننتظر</span></div>`);
  }
  return `<div class="duel-lobby">${seats.join('')}</div>
    <div class="section-sub">${duelNum(duel.players.length)} من ${duelNum(duel.capacity)} لاعبين · ⏱️ ${duelSecsText(duelClampSeconds(duel.qSeconds))} لكل سؤال</div>`;
}

function renderDuelWait(){
  if(duel.role === 'guest'){
    const w = el(`<div class="panel" style="text-align:center;">
      <div class="section-title" style="justify-content:center;">${duel.accepted ? 'دخلت الغرفة ✓' : '...جاري الدخول للغرفة'}</div>
      <div class="duel-code" dir="ltr">${escapeAttr(duel.code)}</div>
      ${duel.accepted ? duelLobbyHtml() : ''}
      <div class="section-sub">${!duel.accepted ? 'لحظة...'
        : duel.hostMissingSince ? 'صاحب الغرفة طلع من التطبيق شوية — ننتظره يرجع <span class="duel-dots"></span>'
        : 'ننتظر صاحب الغرفة يبدي <span class="duel-dots"></span>'}</div>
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
  const canStart = duel.players.length >= DUEL_MIN_PLAYERS;
  const wrap = el(`<div class="panel" style="text-align:center;">
    <div class="section-title" style="justify-content:center;">دزّ الكود لأصدقائك</div>
    <div class="duel-code" dir="ltr">${escapeAttr(duel.code)}</div>
    ${duelLobbyHtml()}
    <div class="section-sub">${canStart ? 'تكدر تبدي هسه، أو تنتظر تتعبى الغرفة' : 'ننتظر أصدقائك يدخلون الكود <span class="duel-dots"></span>'}</div>
    <div class="btn-row" style="justify-content:center; margin-top:8px;">
      <button class="btn btn-gold" id="duel-start" ${canStart ? '' : 'disabled'}>ابدأ هسه</button>
      <button class="btn btn-ghost" id="duel-copy">انسخ الكود</button>
      <a class="btn btn-ghost" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(share)}">شارك بالواتساب</a>
      <button class="btn btn-ghost" id="duel-cancel">إلغاء</button>
    </div>
  </div>`);
  wrap.querySelector('#duel-start').addEventListener('click', duelHostStartNow);
  wrap.querySelector('#duel-copy').addEventListener('click', e => copyTextToClipboard(duel.code, e.currentTarget));
  wrap.querySelector('#duel-cancel').addEventListener('click', duelHome);
  return wrap;
}

/* شريط الترتيب فوق السؤال: كل لاعب بوجهه ونقاطه، الأعلى أول */
function duelRankStrip(){
  const out = duelOut();
  return `<div class="duel-rank" role="list">${duelRanking().map(p => { const pl = duelPlace(p); return `
    <div class="duel-chip${p.key === duel.myKey ? ' me' : ''}${out[p.key] ? ' gone' : ''}" role="listitem">
      <span class="duel-chip-pos">${pl ? duelNum(pl) : '–'}</span>
      ${duelFace(p.look, 30, p.slot)}
      <span class="duel-chip-txt"><span class="duel-name">${duelLabel(p)}${out[p.key] ? ' · طلع' : ''}</span>
        <b class="display">${duelNum(duel.scores[p.key] || 0)}</b></span>
    </div>`; }).join('')}</div>`;
}

/* صاحب الغرفة: كم واحد من الموجودين جاوب على السؤال الحالي */
function duelAnsweredText(){
  const a = duel.answers[duel.i] || {};
  const act = duelActivePlayers();
  return 'جاوبوا ' + duelNum(act.filter(p => a[p.key]).length) + ' من ' + duelNum(act.length);
}

/* الترتيب النهائي: ميداليات حسب المركز (المتعادلين نفس الميدالية) وتاج
   للأول؛ اللي طلع آخر القائمة بلا مركز */
function duelRankListHtml(){
  const medals = ['🥇', '🥈', '🥉'];
  const out = duelOut();
  return `<div class="duel-ranklist">${duelRanking().map(p => { const pl = duelPlace(p); return `
    <div class="duel-rankrow${p.key === duel.myKey ? ' me' : ''}${out[p.key] ? ' gone' : ''}">
      <span class="duel-rankpos">${pl ? (medals[pl - 1] || duelNum(pl)) : '–'}</span>
      <span class="duel-face">${duelFace(p.look, 40, p.slot)}${pl === 1 ? '<i class="duel-crown" aria-hidden="true">👑</i>' : ''}</span>
      <span class="duel-rankname"><span>${duelLabel(p)}${out[p.key] ? ' · طلع' : ''}</span>${duelTitleHtml(p.look)}</span>
      <b class="display">${duelNum(duel.scores[p.key] || 0)}</b>
    </div>`; }).join('')}</div>`;
}

function renderDuelPlay(){
  if(duel.phase === 'left'){
    const wrap = el(`<div class="panel" style="text-align:center;">
      <div class="section-title" style="justify-content:center;">${escapeAttr(duel.endReason || 'انتهت المبارزة')}</div>
      ${duel.players.length ? duelRankListHtml() : ''}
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
    return el(`<div>
      ${duelRankStrip()}
      <div class="panel" style="text-align:center;">
        <div class="section-sub">${duelNum(DUEL_Q_COUNT)} أسئلة · ${duelSecsText(duelClampSeconds(duel.qSeconds))} لكل سؤال · ${duelNum(duel.players.length)} لاعبين</div>
        <div class="duel-count display" id="duel-count">${duel.countdownLeft > 0 ? duelNum(duel.countdownLeft) : 'يلا!'}</div>
        <div class="section-sub">جهّز نفسك...</div>
      </div>
    </div>`);
  }

  const q = duel.qs[duel.i];
  if(!q || q.missing) return el(`<div>${duelRankStrip()}<div class="panel"><div class="section-sub">...لحظة</div></div></div>`);
  const revealing = duel.phase === 'reveal' && duel.last && duel.last.i === duel.i;
  const picks = revealing ? duel.last.picks : {};
  const myPick = revealing ? (picks[duel.myKey] ? picks[duel.myKey].pick : duel.myPick) : duel.myPick;

  const optsHtml = q.o.map((txt, k)=>{
    let cls = 'duel-opt';
    if(revealing){
      if(k === q.c) cls += ' correct';
      else if(k === myPick) cls += ' wrong';
    } else if(k === myPick){
      cls += ' picked';
    }
    /* بالكشف: وجوه اللي اختاروا هذا الخيار */
    const who = revealing
      ? duel.players.filter(p => picks[p.key] && picks[p.key].pick === k)
          .map(p => `<span class="duel-picker${p.key === duel.myKey ? ' me' : ''}" title="${duelLabel(p)}">${duelFace(p.look, 22, p.slot)}</span>`).join('')
      : '';
    return `<button type="button" class="${cls}" data-k="${k}" ${myPick !== null || revealing ? 'disabled' : ''}>
      <span>${escapeAttr(txt)}</span>${who ? `<span class="duel-pickers">${who}</span>` : ''}</button>`;
  }).join('');

  let status = '';
  if(revealing){
    const m = picks[duel.myKey] || { pick: -1, pts: 0 };
    const correct = duel.players.filter(p => picks[p.key] && picks[p.key].pts > 0).length;
    const mine = m.pick === -1 ? 'ما لحقت ⏱️' : m.pts > 0 ? `صح ✓ +${duelNum(m.pts)}` : 'غلط ✗';
    status = `<div class="duel-status">${mine} · جاوبوا صح ${duelNum(correct)} من ${duelNum(Object.keys(picks).length)}</div>`;
  } else if(myPick !== null){
    status = `<div class="duel-status">${myPick === -1 ? 'خلص الوقت ⏱️' : 'تم ✓'} — ننتظر الباقين...
      ${duel.role === 'host' ? `<br><small id="duel-answered">${duelAnsweredText()}</small>` : ''}</div>`;
  }

  const wrap = el(`<div>
    ${duelRankStrip()}
    <div class="panel duel-q">
      <div class="duel-meta">
        <span>سؤال ${duelNum(duel.i + 1)} من ${duelNum(duel.qs.length)}</span>
        <span class="duel-topic">${escapeAttr(q.topic || '')}</span>
        <span class="display" id="duel-secs">${revealing ? '' : duelNum(Math.ceil(Math.max(0, duelQMs() - (Date.now() - duel.qStartedAt)) / 1000))}</span>
      </div>
      <div class="duel-timetrack"><div class="duel-timebar" id="duel-timebar" style="width:${revealing ? 0 : Math.max(0, 100 - (Date.now() - duel.qStartedAt) * 100 / duelQMs())}%"></div></div>
      <div class="duel-text">${escapeAttr(q.t)}</div>
      <div class="duel-opts">${optsHtml}</div>
      ${status}
    </div>
  </div>`);
  wrap.querySelectorAll('.duel-opt').forEach(b => b.addEventListener('click', ()=> duelPick(parseInt(b.getAttribute('data-k'), 10))));
  return wrap;
}

function renderDuelEnd(){
  const myPlace = duelPlace(duelPlayer(duel.myKey));
  const tiedTop = duel.players.filter(p => duelPlace(p) === 1).length > 1;
  const title = !myPlace ? 'انتهت المبارزة'
    : myPlace === 1 ? (tiedTop ? 'تعادل على المركز الأول! 🤝' : 'فزت! 🏆')
    : `طلعت بالمركز ${duelNum(myPlace)} 😅`;
  const canAgain = duel.role === 'host' && duelActivePlayers().length >= DUEL_MIN_PLAYERS;
  const againHtml = duel.role === 'host'
    ? `<button class="btn btn-gold" id="duel-again" ${canAgain ? '' : 'disabled'}>${canAgain ? 'جولة ثانية' : 'ما بقى لاعبين'}</button>`
    : `<div class="section-sub" style="width:100%;">${duel.endReason ? escapeAttr(duel.endReason) : 'صاحب الغرفة يكدر يبدي جولة ثانية <span class="duel-dots"></span>'}</div>`;
  const wrap = el(`<div class="panel" style="text-align:center;">
    <div class="section-title" style="justify-content:center; font-size:24px;">${title}</div>
    ${duelRankListHtml()}
    <div class="btn-row" style="justify-content:center;">
      ${againHtml}
      <button class="btn btn-ghost" id="duel-quit">طلعة</button>
    </div>
  </div>`);
  const again = wrap.querySelector('#duel-again');
  if(again) again.addEventListener('click', ()=>{ if(canAgain) duelStartRound(); });
  wrap.querySelector('#duel-quit').addEventListener('click', duelHome);
  return wrap;
}
