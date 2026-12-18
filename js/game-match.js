/* ============================ «متفاهمين؟» 🤝 (أونلاين بكود) ============================
 * صاحب التحدي يجاوب عن نفسه ٧ أسئلة (كل سؤال ٤ خيارات جاهزة — ماكو كتابة أبداً)،
 * ويطلعله كود من ٦ أرقام يدزه بالواتساب. أي واحد عنده الكود يحزر اختياراته بوقته،
 * سؤال سؤال، ويشوف ✅/❌ بعد كل جواب، وبالنهاية نسبة التفاهم.
 *  - مو بنفس الوكت: كل شي دوال سيرفر (tajammo_match_*) — ماكو قناة ولا انتظار أحد.
 *  - ماكو بوت ولا لاعب مزيّف: التحدي الوحيد اللي مو من لاعب هو «تحدي تجريبي من فريق
 *    تجمّع» ومكتوب عليه هيچ (للتعريف أول مرة ولمراجع آبل).
 *  - ماكو أسماء ولا كتابة: وجه من ١٢ إيموجي ثابتة (رقمها بس ينحفظ)، والنسبة، والوقت.
 *  - الاتفاق ويّا السيرفر كله بـ«Claude outputs/match/contract.md» — أي status ما نعرفه = busy.
 *  - الإعلانات (بالتطبيق بس): بيني لمن يبدي (يضغط «سوّي تحدي» أو «ابدي» على تحدي صديقه —
 *    مثل إعلان دخول المبارزة؛ التحدي التجريبي بلاه)، ولمن يطلع من شاشة الكود أو شاشة النتيجة،
 *    وبنفس مهلة الـ٣ دقايق مال المبارزة (duelEntryAdAt). أبداً بنص الجواب أو الحزورة.
 */

/* لا تبدّل ترتيبها ولا تشيل منها: السيرفر يحفظ الرقم (٠–١١) */
const MATCH_FACES = ['😀','😎','🤓','🥳','😇','🤠','🧐','😴','🤩','😏','🤗','🙂'];
/* نفس الرقم اللي بإعدادات السيرفر (demo_code) وبملاحظات App Review */
const MATCH_DEMO_CODE = '777777';
const MATCH_WEB = 'https://teaizteaiz46-blip.github.io/tajammo-game/';
const MATCH_CODE_RE = /^[1-9][0-9]{5}$/;
const MATCH_HEX_RE = /^[0-9a-f]{64}$/;
const MATCH_N = 7;                        // أسئلة كل تحدي
const MATCH_TOPIC = 'متفاهمين';           // اسم دورته بـ tajammo.seenCycles.v1 (المستوى 0)
const MATCH_SWAPS = 2;                    // «بدّل السؤال» لكل تحدي
const MATCH_REVEAL_MS = 1200;             // ✅/❌ يبقى هالكثر وبعدها السؤال الجاي
const MATCH_DAY = 24 * 60 * 60 * 1000;
const MATCH_PROMPTS_TTL = MATCH_DAY;      // الكاش أقدم من هذا = نجدّده
const MATCH_PROMPTS_SOFT = 60 * 60 * 1000; // فتحنا «سوّي تحدي» والكاش أقدم من ساعة = نجدّده بالخلفية
const MATCH_MINE_CAP = 60;
const MATCH_PLAYED_CAP = 30;
const MATCH_COUNTS_MAX = 20;
const MATCH_KEY = {
  mine: 'tajammo.matchMine.v1',
  played: 'tajammo.matchPlayed.v1',
  prompts: 'tajammo.matchPrompts.v1',
  avatar: 'tajammo.matchAvatar.v1',
  demo: 'tajammo.matchDemoDone.v1'
};
/* شاشات ما يطلع بيها إعلان أبداً (دا يجاوب أو دا يحزر) */
const MATCH_NO_AD_SCREENS = ['match-make', 'match-guess'];
const MATCH_AD_LOAD_WAIT_MS = 1500;
const MATCH_AD_CAP_MS = 45000;

const MATCH_MSG = {
  busy: 'متفاهمين؟ موقفة شوية — جرّب بعدين',
  bad_input: 'صار خطأ — حدّث التطبيق',
  rate_limited: 'سوّيت هواية تحديات — جرّب بعد شوية',
  not_found: 'ما لكينا تحدي بهذا الكود — تأكد من الأرقام',
  expired: 'التحدي انتهى ⌛',
  closed: 'صاحب التحدي سكّره 🔒',
  full: 'التحدي امتلى — اطلب منه يسوي واحد جديد',
  not_allowed: 'بس صاحب التحدي يكدر يسكّره',
  network: 'تعذّر الاتصال — تأكد من الإنترنت وجرّب مرة ثانية'
};
const MATCH_KNOWN = ['ok', 'busy', 'bad_input', 'stale_prompts', 'rate_limited', 'not_found', 'expired',
                     'closed', 'full', 'out_of_order', 'not_allowed', 'network'];

/* حالة اللعبة بالذاكرة (اللي ينحفظ بالجهاز بـ MATCH_KEY بس) */
const match = {
  busy: false,          // طلب شغّال (بداية، سكّر، اقلبها) — ضغطتين = طلب واحد
  opening: '',          // الكود اللي دا ينفتح هسه (الفتح إله علامته — ما يوكف ورا «سكّر» أو غيره)
  error: '',
  draft: null,          // «سوّي تحدي»: {items, picks, idx, swaps, stage, avatar, reply, error, busy}
  made: null,           // آخر تحدي انسوّى: {code, expires_at, reply}
  joinInput: '',
  ch: null,             // رد tajammo_match_open للكود المفتوح
  mySecret: '',         // رمزي إذا هذا التحدي رد على تحدي سوّيته آني (reply_hint)
  face: null,           // الوجه المختار قبل «ابدي»
  g: null,              // الحزورة الشغّالة: {code, idx, sending, tapped, reveal, error, stop, token}
  resultCode: '',
  board: null,          // {code, loading, rows, count, closed, is_creator, pair_pct, error}
  counts: {},           // كود ← {count, closed, expired, found} من tajammo_match_counts
  homeError: '',
  demoGone: false       // التجريبي رجع not_found — نخفي العرض
};

/* ---------------- أدوات صغيرة ---------------- */

function matchNum(n){ return String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]); }
/* «482913» ← «٤٨٢ ٩١٣» للعرض بس (النسخ والمشاركة بالأرقام اللاتينية) */
function matchCodeShow(code){ return matchNum(String(code).slice(0, 3)) + ' ' + matchNum(String(code).slice(3)); }
/* أرقام عربية وفارسية ← لاتينية، وكلشي غير الأرقام ينشال (نفس فكرة duelJoin) */
function matchNormCode(raw){
  return String(raw == null ? '' : raw)
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[^0-9]/g, '');
}
function matchHex(bytes){ return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''); }
function matchIsInt(v, lo, hi){ return Number.isInteger(v) && v >= lo && v <= hi; }
function matchFace(i, size){
  const f = MATCH_FACES[matchIsInt(i, 0, 11) ? i : 11];
  return `<span class="avatar match-av" style="--s:${size}px" aria-hidden="true">${f}</span>`;
}
function matchRevealMs(){
  const v = window.__matchRevealMs;           // الاختبارات تقصّرها؛ بالتطبيق ما تنحط
  return (typeof v === 'number' && isFinite(v) && v >= 0) ? v : MATCH_REVEAL_MS;
}
function matchStatus(res){
  const s = res && typeof res === 'object' ? res.status : '';
  return MATCH_KNOWN.indexOf(s) !== -1 ? s : 'busy';
}
function matchMsg(st){ return MATCH_MSG[st] || MATCH_MSG.busy; }
function matchLabel(score){
  if(score >= 7) return 'نفس الروح 🤝';
  if(score >= 5) return 'متفاهمين صدك';
  if(score >= 3) return 'نص ونص';
  if(score >= 1) return 'تحتاجون كعدة جاي';
  return 'تعارفوا من جديد 😅';
}
function matchDays(n){ return n === 1 ? 'يوم' : n === 2 ? 'يومين' : matchNum(n) + ' أيام'; }
/* «قبل ساعة» — وقت السيرفر نسبةً لهسه */
function matchAgo(iso){
  const t = Date.parse(iso);
  if(!isFinite(t)) return '';
  const min = Math.max(0, Math.floor((Date.now() - t) / 60000));
  if(min < 1) return 'هسه';
  if(min < 60) return 'قبل ' + (min === 1 ? 'دقيقة' : min === 2 ? 'دقيقتين' : matchNum(min) + ' دقايق');
  const h = Math.floor(min / 60);
  if(h < 24) return 'قبل ' + (h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : matchNum(h) + ' ساعات');
  return 'قبل ' + matchDays(Math.floor(h / 24));
}
function matchExpiresText(iso){
  const t = Date.parse(iso);
  if(!isFinite(t)) return '';
  const left = t - Date.now();
  if(left <= 0) return 'انتهى ⌛';
  if(left < MATCH_DAY) return 'ينتهي خلال ساعات';
  return 'ينتهي بعد ' + matchDays(Math.ceil(left / MATCH_DAY));
}
function matchShareText(code){
  return 'حزّر شنو اخترت بـ«متفاهمين؟» 🤝 الكود: ' + code + ' · افتحه بتجمّع (حدّث التطبيق) أو هنا: ' + MATCH_WEB + '?m=' + code;
}
function matchWaHref(text){ return 'https://wa.me/?text=' + encodeURIComponent(text); }

/* ---------------- الذاكرة بالجهاز ---------------- */

function matchLoad(key, def){
  try{
    const raw = localStorage.getItem(key);
    if(raw === null) return def;
    const v = JSON.parse(raw);
    return (v === null || v === undefined) ? def : v;
  }catch(e){ return def; }
}
function matchStore(key, v){
  try{ localStorage.setItem(key, JSON.stringify(v)); }catch(e){ /* الذاكرة ممتلئة — يبقى لهالجلسة بس */ }
}

/* تحدياتي: كل اللي سوّيته، الأحدث أول. نخليهن لحد ٧ أيام بعد ما ينتهن (حتى نعرف
   رد «اقلبها» المتأخر من reply_hint)، وبعدها ينشالن. سقف ٦٠ */
function matchMineAll(){
  const list = matchLoad(MATCH_KEY.mine, []);
  if(!Array.isArray(list)) return [];
  const now = Date.now();
  return list.filter(e => e && typeof e === 'object' && MATCH_CODE_RE.test(e.code) &&
      MATCH_HEX_RE.test(e.secret || '') && MATCH_HEX_RE.test(e.hash || ''))
    .filter(e => { const t = Date.parse(e.expires_at); return !isFinite(t) || now < t + 7 * MATCH_DAY; })
    .slice(0, MATCH_MINE_CAP);
}
function matchMineSave(list){ matchStore(MATCH_KEY.mine, list.slice(0, MATCH_MINE_CAP)); }
/* الحيّات بس (ما انتهن)، كل كود مرة (الأحدث) */
function matchMineLive(){
  const now = Date.now(), seen = {};
  return matchMineAll().filter(e => {
    const t = Date.parse(e.expires_at);
    if(!isFinite(t) || t <= now || seen[e.code]) return false;
    seen[e.code] = true;
    return true;
  });
}
/* هذا التحدي المفتوح مالي آني؟ (نفس الكود ونفس وقت الانتهاء — الكود ممكن يرجع
   لتحدي غيري بعد ما ينتهي مالي) */
function matchMineFor(ch){
  if(!ch || !ch.expires_at) return null;
  const t = Date.parse(ch.expires_at);
  return matchMineLive().find(e => e.code === ch.code && Date.parse(e.expires_at) === t) || null;
}
/* reply_hint = أول ١٦ حرف من بصمة صاحب التحدي الأصلي — إذا مالي، رمزي يروح ويّا آخر جواب */
function matchSecretForHint(hint){
  if(typeof hint !== 'string' || !/^[0-9a-f]{16}$/.test(hint)) return '';
  const e = matchMineAll().find(x => x.hash.slice(0, 16) === hint);
  return e ? e.secret : '';
}

/* اللي دا أحزرهن: سجل لكل كود. ينشال بعد يوم من ما ينتهي التحدي (التجريبي: سجله
   الأخير بس — نفس المفتاح). سقف ٣٠ */
function matchRecOk(r){
  return !!(r && typeof r === 'object' && typeof r.attempt === 'string' && r.attempt &&
    Array.isArray(r.order) && r.order.length === MATCH_N &&
    r.order.every(o => Array.isArray(o) && o.length === 4 && [0,1,2,3].every(k => o.indexOf(k) !== -1)) &&
    Array.isArray(r.answers));
}
function matchPlayedAll(){
  const o = matchLoad(MATCH_KEY.played, {});
  return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
}
function matchPlayedSave(all){
  const now = Date.now();
  const keys = Object.keys(all).filter(k => {
    const r = all[k];
    if(!MATCH_CODE_RE.test(k) || !matchRecOk(r)) return false;
    const t = Date.parse(r.expires_at);
    return !isFinite(t) || now < t + MATCH_DAY;
  }).sort((a, b) => (all[b].started_at || 0) - (all[a].started_at || 0)).slice(0, MATCH_PLAYED_CAP);
  const out = {};
  keys.forEach(k => { out[k] = all[k]; });
  matchStore(MATCH_KEY.played, out);
}
function matchRec(code){
  const r = matchPlayedAll()[code];
  return matchRecOk(r) ? r : null;
}
function matchPutRec(code, rec){
  const all = matchPlayedAll();
  all[code] = rec;
  matchPlayedSave(all);
}
/* سجل حزورة قديمة لتحدي ثاني بنفس الكود (الكود رجع لتحدي جديد بعد ما انتهى)؟ */
function matchRecFor(ch){
  const r = ch && matchRec(ch.code);
  if(!r) return null;
  if((r.expires_at || null) !== (ch.expires_at || null) &&
     Date.parse(r.expires_at) !== Date.parse(ch.expires_at)) return null;
  return r;
}

/* حزورة ما تنكمل بعد (التحدي تسكّر، انتهى، أو انمسح): نعلّمها حتى تطلع من «ما كمّلتهن».
   الخالصة تبقى مثل ما هي (نتيجتها ولوحتها) */
function matchMarkDead(code, rec){
  if(!rec || rec.done || rec.dead) return;
  rec.dead = true;
  matchPutRec(code, rec);
}
/* سجل نكمّل عليه: الخالص، أو اللي ما خلص وبعده حي (الميت = كأنه ماكو — التجريبي ينعاد من جديد) */
function matchRecLive(ch){
  const r = matchRecFor(ch);
  return r && (r.done || !r.dead) ? r : null;
}

function matchDefaultAvatar(){
  const v = matchLoad(MATCH_KEY.avatar, null);
  return matchIsInt(v, 0, 11) ? v : Math.floor(Math.random() * MATCH_FACES.length);
}
function matchDemoDone(){ return matchLoad(MATCH_KEY.demo, 0) === 1; }

/* ---------------- الأسئلة (كاش بالجهاز) ---------------- */

function matchPromptOk(p){
  return !!(p && Number.isInteger(p.id) && typeof p.text === 'string' && p.text &&
    Array.isArray(p.opts) && p.opts.length === 4 && p.opts.every(o => typeof o === 'string' && o));
}
function matchPromptsCache(){
  const c = matchLoad(MATCH_KEY.prompts, null);
  if(!c || typeof c !== 'object' || typeof c.at !== 'number' || !Array.isArray(c.prompts)) return null;
  return { at: c.at, prompts: c.prompts.filter(matchPromptOk) };
}
let matchPromptsLoading = null;
/* ترجع {status:'ok', prompts} أو {status:'busy'|'network'...} — طلب واحد بالمرة */
function matchFetchPrompts(){
  if(matchPromptsLoading) return matchPromptsLoading;
  const run = (async ()=>{
    let res;
    try{ res = await tajammoRpc('tajammo_match_prompts_get', {}); }
    catch(e){ return { status: 'network' }; }
    const st = matchStatus(res);
    if(st !== 'ok' || !Array.isArray(res.prompts)) return { status: st === 'ok' ? 'busy' : st };
    const prompts = res.prompts.filter(matchPromptOk)
      .map(p => ({ id: p.id, grp: p.grp, text: p.text, opts: p.opts.slice() }));
    matchStore(MATCH_KEY.prompts, { at: Date.now(), prompts });
    return { status: 'ok', prompts };
  })();
  matchPromptsLoading = run;
  run.then(()=>{ if(matchPromptsLoading === run) matchPromptsLoading = null; });
  return run;
}
/* كاش أقدم من يوم: نجدّده بالخلفية (بلا انتظار) */
function matchRefreshPromptsIfOld(maxAge){
  const c = matchPromptsCache();
  if(!c || Date.now() - c.at > maxAge) matchFetchPrompts();
}
/* شكل pickFromTier: bankId 'm12' ← المفتاح '#m12' (ما يتصادم ويّا أرقام بنك الأسئلة) */
function matchTier(prompts){
  return (prompts || []).map(p => ({ bankId: 'm' + p.id, id: p.id, text: p.text, opts: p.opts }));
}
/* seenCarry: السؤال انسحب «مكمّل» (طالع أصلاً بهالدورة) — ينحسب على الدورة الجاية بعد الإنشاء */
function matchItem(q){ return { id: q.id, text: q.text, opts: q.opts.slice(), seenKey: q.seenKey || ('#m' + q.id), seenCarry: !!q.seenCarry }; }

/* ---------------- التنقل ---------------- */

function matchReplace(screen){
  state.screen = screen;
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function openMatch(){
  match.error = '';
  match.homeError = '';
  goto('match-home');
}
/* الرجوع لشاشة البداية من نص أي شي (التاريخ يصير: الرئيسية ← متفاهمين) */
function matchHome(){
  match.error = '';
  match.homeError = '';
  state.history = ['hub'];
  matchReplace('match-home');
}
/* كل ما ندخل match-home من أي طريق (البطاقة، «رجوع»، زر الرجوع، رابط ?m=) — ينادى من matchOnRender */
function matchAfterHome(){
  matchRefreshCounts();
  matchRefreshPromptsIfOld(MATCH_PROMPTS_TTL);
}

/* «تطلع؟ أجوبتك تروح» — goto/goBack يسألون هنا قبل ما يطلعون من شاشة. false = نبقى */
function matchLeaveGuard(next){
  if(state.screen !== 'match-make' || next === 'match-make') return true;
  const d = match.draft;
  if(!d || d.busy || !Array.isArray(d.picks) || !d.picks.some(p => p !== null)){
    if(d && !d.busy) match.draft = null;
    return true;
  }
  if(!confirm('تطلع؟ أجوبتك تروح')) return false;
  match.draft = null;
  return true;
}

/* ---------------- الإعلان (بالتطبيق بس) ----------------
   لمن يبدي (قبل «سوّي تحدي» وقبل ما يبدي يحزر — مثل إعلان دخول المبارزة)، ولمن يطلع من
   شاشة الكود (match-made) أو النتيجة (match-result) — فواصل طبيعية.
   نفس مهلة المبارزة: إعلان وحد كل ٣ دقايق للاثنين (duelEntryAdAt) — فاللي شاف إعلان
   البداية ما يشوف إعلان الطلعة إلا إذا قعد أكثر من ٣ دقايق. */
let matchLastScreen = '';
function matchAdCooling(){
  const cd = (typeof DUEL_AD_COOLDOWN_MS === 'number') ? DUEL_AD_COOLDOWN_MS : 3 * 60 * 1000;
  return typeof duelEntryAdAt === 'number' && duelEntryAdAt && Date.now() - duelEntryAdAt < cd;
}
function matchPreloadAd(){
  if(!(typeof isNativeApp === 'function' && isNativeApp())) return;
  try{ if(typeof preloadInterstitialAd === 'function') preloadInterstitialAd(); }catch(e){}
}
/* stillWanted: بعدنا نريد الإعلان لحظة ما يجهز؟ (الافتراضي: مو بشاشة جواب أو حزورة) */
async function matchBreakAd(stillWanted){
  if(typeof showInterstitialAndWait !== 'function') return;
  if(!(typeof isNativeApp === 'function' && isNativeApp())) return;
  if(matchAdCooling()) return;
  if(typeof duelEntryAdAt === 'number') duelEntryAdAt = Date.now();   // المحاولة تنحسب، طلع لو ما طلع
  const noPlay = () => MATCH_NO_AD_SCREENS.indexOf(state.screen) === -1;
  try{
    await showInterstitialAndWait({ loadWaitMs: MATCH_AD_LOAD_WAIT_MS, capMs: MATCH_AD_CAP_MS,
      /* بدا يجاوب أو يحزر وهو ينتظر الإعلان يتحمّل: ما نطلّعه */
      stillWanted: typeof stillWanted === 'function' ? () => noPlay() && stillWanted() : noPlay });
  }catch(e){ /* احتياط — نكمل */ }
}
/* إعلان البداية: قبل «سوّي تحدي» (من شاشة البداية) وقبل ما يبدي يحزر تحدي صديقه.
   الزر يتقفل وهو ينتظر (match.busy)، وإذا طلع من الشاشة وهو ينتظر ما نكمل.
   ترجع false إذا طلع من الشاشة (ما نكمل الخطوة)، وtrue غير هيچ — طلع الإعلان لو ما طلع */
async function matchEntryAd(screen, stillWanted){
  if(matchAdCooling() || !(typeof isNativeApp === 'function' && isNativeApp())) return true;
  const want = () => state.screen === screen && (typeof stillWanted !== 'function' || stillWanted());
  match.busy = true;
  if(state.screen === screen) render();
  await matchBreakAd(want);
  match.busy = false;
  const ok = want();
  /* طلع لشاشة ثانية وهو ينتظر: هاي انرسمت وأزرارها مقفولة («...لحظة») — نعيد رسمها */
  if(!ok) matchRedrawBusy();
  return ok;
}
/* الشاشات اللي أزرارها تتقفل بـmatch.busy (مو شاشات الجواب والحزورة — ما نعيد رسمها بنص اللعب) */
function matchRedrawBusy(){
  if(['match-home', 'match-join', 'match-result'].indexOf(state.screen) !== -1) render();
}
/* «سوّي تحدي عن نفسك» من شاشة البداية */
async function matchNewFromHome(){
  if(match.busy) return;
  if(!(await matchEntryAd('match-home'))) return;
  openMatchMake(null);
}
/* ينادى ببداية كل render: إذا طلعنا من الكود أو النتيجة لشاشة ما بيها لعب = إعلان */
function matchOnRender(){
  const prev = matchLastScreen, cur = state.screen;
  matchLastScreen = cur;
  if(prev === cur) return;
  /* دخلنا البداية: نحدّث «N حزروا» والأسئلة (ولا واحد يرسم هسه — يرسمون لمن يرجع الرد) */
  if(cur === 'match-home') matchAfterHome();
  if((prev === 'match-made' || prev === 'match-result') && MATCH_NO_AD_SCREENS.indexOf(cur) === -1) matchBreakAd();
  /* نحمّله مسبقاً: البداية والكود (إعلان البداية) والكود والنتيجة (إعلان الطلعة) */
  if(cur === 'match-home' || cur === 'match-join' || cur === 'match-made' || cur === 'match-result') matchPreloadAd();
}

/* ---------------- الرابط ?m=CODE (الويب) ----------------
   بالموقع بس: الكود ينفتح بشاشة «عندي كود» ويتحمّل، وبعدها نشيل m من الرابط.
   كود غلط = ولا شي (بصمت) */
function matchBootLink(){
  if(typeof isNativeApp === 'function' && isNativeApp()) return;
  let m = null;
  try{ m = new URLSearchParams(window.location.search).get('m'); }catch(e){ return; }
  if(m === null) return;
  const code = matchNormCode(m);
  if(!MATCH_CODE_RE.test(code)) return;
  try{
    const u = new URL(window.location.href);
    u.searchParams.delete('m');
    history.replaceState(history.state, '', u.pathname + u.search + u.hash);
  }catch(e){}
  matchOpenCode(code, ['hub', 'match-home']);
}

/* يفتح شاشة «عندي كود» ويّا الكود ويحمّله. history: تاريخ الرجوع (إذا انطى) */
function matchOpenCode(code, history){
  match.error = '';
  match.ch = null;
  match.joinInput = code;
  if(history){ state.history = history.slice(); matchReplace('match-join'); }
  else if(state.screen !== 'match-join') goto('match-join');
  else render();
  matchOpen(code);
}

/* ============================ سوّي تحدي ============================ */

function matchNewDraft(prompts, reply){
  const items = pickFromTier(matchTier(prompts), MATCH_TOPIC, 0, MATCH_N).map(matchItem);
  return { items, picks: items.map(() => null), idx: 0, swaps: 0, swapped: [], stage: 'answer',
           avatar: matchDefaultAvatar(), reply: reply || null, error: '', busy: false };
}

/* reply: {code, attempt} لـ«اقلبها» (وإلا null) */
async function openMatchMake(reply){
  match.error = '';
  const cache = matchPromptsCache();
  if(cache && cache.prompts.length >= MATCH_N){
    match.draft = matchNewDraft(cache.prompts, reply);
    goto('match-make');
    if(Date.now() - cache.at > MATCH_PROMPTS_SOFT) matchFetchPrompts();   // بالخلفية — عندنا كاش
    return;
  }
  /* ماكو كاش: ننتظر الأسئلة */
  const d = { loading: true, reply: reply || null };
  match.draft = d;
  goto('match-make');
  const r = await matchFetchPrompts();
  if(match.draft !== d) return;                       // طلع أو بدا من جديد
  if(r.status === 'ok' && r.prompts.length >= MATCH_N) match.draft = matchNewDraft(r.prompts, d.reply);
  else match.draft = { failed: r.status === 'network' ? 'تحتاج نت حتى تسوي تحدي'
                              : r.status === 'ok' ? 'ماكو أسئلة كافية هسه — جرّب بعدين' : matchMsg(r.status),
                      reply: d.reply };   // «جرّب مرة ثانية» يقرا الربط من هنا — بلاه «اقلبها» تصير تحدي عادي
  if(state.screen === 'match-make') render();
}

function matchAnswer(i){
  const d = match.draft;
  if(!d || d.stage !== 'answer' || d.busy || !matchIsInt(i, 0, 3)) return;
  d.picks[d.idx] = i;
  d.error = '';
  const next = d.picks.indexOf(null);
  if(next === -1) d.stage = 'face';
  else d.idx = next;
  render();
}

function matchSwap(){
  const d = match.draft;
  if(!d || d.stage !== 'answer' || d.busy || d.swaps >= MATCH_SWAPS) return;
  const cache = matchPromptsCache();
  const exclude = d.items.map(it => it.seenKey).concat(d.swapped);
  const got = pickFromTier(matchTier(cache ? cache.prompts : []), MATCH_TOPIC, 0, 1, { exclude });
  if(!got.length){ d.error = 'ماكو سؤال ثاني هسه'; render(); return; }
  d.swapped.push(d.items[d.idx].seenKey);
  d.items[d.idx] = matchItem(got[0]);
  d.picks[d.idx] = null;
  d.swaps++;
  d.error = '';
  render();
}

function matchPickFace(i){
  if(!matchIsInt(i, 0, 11)) return;
  matchStore(MATCH_KEY.avatar, i);
  if(state.screen === 'match-make' && match.draft && match.draft.stage === 'face') match.draft.avatar = i;
  else match.face = i;
  render();
}

/* الرمز السري للتحدي وبصمته (sha256 لنص الـhex نفسه) — السيرفر ياخذ البصمة بس */
async function matchMakeSecret(){
  try{
    const c = window.crypto;
    if(!c || typeof c.getRandomValues !== 'function' || !c.subtle || typeof c.subtle.digest !== 'function') return null;
    const bytes = new Uint8Array(32);
    c.getRandomValues(bytes);
    const secret = matchHex(bytes);
    const buf = await c.subtle.digest('SHA-256', new TextEncoder().encode(secret));
    const hash = matchHex(new Uint8Array(buf));
    return (MATCH_HEX_RE.test(secret) && MATCH_HEX_RE.test(hash)) ? { secret, hash } : null;
  }catch(e){ return null; }
}

async function matchCreate(){
  const d = match.draft;
  if(!d || d.stage !== 'face' || d.busy || d.picks.indexOf(null) !== -1) return;
  d.busy = true; d.error = '';
  render();
  const proof = await matchMakeSecret();
  if(!proof){ d.busy = false; d.error = 'جهازك ما يدعم هالشي'; render(); return; }
  const params = { p_prompt_ids: d.items.map(it => it.id), p_picks: d.picks.slice(),
                   p_avatar: d.avatar, p_secret_hash: proof.hash };
  if(d.reply && MATCH_CODE_RE.test(d.reply.code) && d.reply.attempt){
    params.p_reply_code = d.reply.code;
    params.p_reply_attempt = d.reply.attempt;
  }
  /* مو idempotent: ماكو إعادة تلقائية — الضغطة الثانية بإيده */
  let res;
  try{ res = await tajammoRpc('tajammo_match_create', params); }
  catch(e){ res = { status: 'network' }; }
  let st = matchStatus(res);
  if(st === 'ok' && !MATCH_CODE_RE.test(String(res.code || ''))) st = 'busy';
  if(st === 'ok'){
    /* ينحفظ قبل ما نرسم الكود — حتى لو طلع هسه يلكاه بـ«تحدياتي» */
    const entry = { code: res.code, secret: proof.secret, hash: proof.hash, created_at: Date.now(),
                    expires_at: res.expires_at || null, reply_to: params.p_reply_code || null, closed: false };
    matchMineSave([entry].concat(matchMineAll()));
    d.items.forEach(it => markQuestionSeen(MATCH_TOPIC, 0, it.seenKey, it.seenCarry));
    if(typeof streakBump === 'function') streakBump();    // 🔥 سوّى تحدي = لعب اليوم (js/rewards.js)
    match.made = { code: res.code, expires_at: res.expires_at || null, reply: res.reply === true };
    if(match.draft === d) match.draft = null;
    if(state.screen === 'match-make') matchReplace('match-made');
    return;
  }
  d.busy = false;
  if(st === 'stale_prompts'){ await matchFixStale(d); return; }
  d.error = st === 'network' ? 'تعذّر الاتصال — جرّب مرة ثانية' : matchMsg(st);
  if(state.screen === 'match-make') render();
}

/* سؤال (أو أكثر) انطفى بالسيرفر: نجيب الأسئلة من جديد، ونبدّل بس اللي راحت —
   الأجوبة الثانية تبقى */
async function matchFixStale(d){
  d.busy = true; render();
  const r = await matchFetchPrompts();
  d.busy = false;
  if(match.draft !== d) return;
  if(r.status !== 'ok'){ d.error = r.status === 'network' ? 'تعذّر الاتصال — جرّب مرة ثانية' : matchMsg(r.status); render(); return; }
  const ids = r.prompts.map(p => p.id);
  const tier = matchTier(r.prompts);
  let first = -1;
  d.items.forEach((it, k) => {
    if(ids.indexOf(it.id) !== -1) return;
    const got = pickFromTier(tier, MATCH_TOPIC, 0, 1, { exclude: d.items.map(x => x.seenKey).concat(d.swapped) });
    if(got.length) d.items[k] = matchItem(got[0]);
    d.picks[k] = null;
    if(first < 0) first = k;
  });
  if(first < 0){ d.error = MATCH_MSG.busy; render(); return; }
  d.stage = 'answer';
  d.idx = first;
  d.error = 'كم سؤال تغيّر — جاوب عليهن من جديد';
  render();
}

/* ============================ عندي كود ============================ */

/* كل فتح ياخذ رقم؛ الرد ينرسم بس إذا بعده آخر فتح (كود ثاني انفتح بعده = هذا ينترك) */
let matchOpenTok = 0;
async function matchOpen(raw){
  const code = matchNormCode(raw);
  if(match.opening && match.opening === code) return;   // ضغطتين على نفس الكود = طلب واحد
  const tok = ++matchOpenTok;
  match.ch = null;
  if(!MATCH_CODE_RE.test(code)){ match.opening = ''; match.error = 'الكود ٦ أرقام'; render(); return; }
  match.joinInput = code;
  match.error = '';
  match.opening = code;
  render();
  let res;
  try{ res = await tajammoRpc('tajammo_match_open', { p_code: code }); }
  catch(e){ res = { status: 'network' }; }
  if(tok !== matchOpenTok) return;
  match.opening = '';
  let st = matchStatus(res);
  if(st === 'ok' && !matchChOk(res, code)) st = 'busy';
  if(st === 'ok'){
    match.ch = {
      code, prompts: res.prompts.map(p => ({ id: p.id, text: p.text, opts: p.opts.slice() })),
      avatar: res.avatar, count: matchIsInt(res.count, 0, 1e9) ? res.count : 0, closed: res.closed === true,
      expires_at: res.expires_at || null, is_demo: res.is_demo === true,
      reply_hint: typeof res.reply_hint === 'string' ? res.reply_hint : null
    };
    match.mySecret = matchSecretForHint(match.ch.reply_hint);
    match.face = matchDefaultAvatar();
    if(match.ch.is_demo) matchStore(MATCH_KEY.demo, 1);
    /* مسكّر: الحزورة اللي ما كمّلت عليه ما تنكمل — تطلع من «ما كمّلتهن» */
    if(match.ch.closed) matchMarkDead(code, matchRecFor(match.ch));
  } else {
    if(code === MATCH_DEMO_CODE && st === 'not_found') match.demoGone = true;
    /* الكود ما بعد موجود أو انتهى: أي حزورة عليه بالجهاز ما تنكمل */
    if(st === 'not_found' || st === 'expired') matchMarkDead(code, matchRec(code));
    match.error = matchMsg(st);
  }
  if(state.screen === 'match-join') render();
}
function matchChOk(res, code){
  return res.code === code && Array.isArray(res.prompts) && res.prompts.length === MATCH_N &&
    res.prompts.every(p => p && typeof p.text === 'string' && Array.isArray(p.opts) && p.opts.length === 4) &&
    matchIsInt(res.avatar, 0, 11);
}

async function matchStart(){
  const ch = match.ch;
  if(!ch || match.busy || ch.closed) return;
  const old = matchRecLive(ch);
  if(old && !old.done){ matchEnterGuess(); return; }     // عنده محاولة ما خلصت: نكمّلها، بلا start ثاني
  if(old && old.done && !ch.is_demo) return;              // خلّصه — التجريبي بس ينعاد
  /* إعلان البداية (مو للتجريبي): قبل ما تنحسب المحاولة بالسيرفر — إذا طلع من الشاشة ما نبدي */
  if(!ch.is_demo){
    match.error = '';
    const stay = await matchEntryAd('match-join', () => match.ch === ch);
    if(!stay || match.ch !== ch){ matchRedrawBusy(); return; }
  }
  const av = matchIsInt(match.face, 0, 11) ? match.face : matchDefaultAvatar();
  matchStore(MATCH_KEY.avatar, av);
  match.busy = true; match.error = '';
  render();
  let res = { status: 'network' };
  /* مرة إعادة وحدة إذا النت قطع (محاولة زايدة بالسيرفر ما تضر) */
  for(let k = 0; k < 2; k++){
    try{ res = await tajammoRpc('tajammo_match_start', { p_code: ch.code, p_avatar: av }); break; }
    catch(e){ res = { status: 'network' }; }
  }
  match.busy = false;
  const st = matchStatus(res);
  if(st === 'ok' && typeof res.attempt === 'string' && res.attempt){
    /* ينحفظ حتى لو انفتح كود ثاني بالنص — المحاولة انحسبت بالسيرفر، ويلكاها بـ«ما كمّلتهن» */
    matchPutRec(ch.code, { attempt: res.attempt, avatar: av, started_at: Date.now(), expires_at: ch.expires_at,
      order: Array.from({ length: MATCH_N }, () => shuffled([0, 1, 2, 3])),
      answers: [], done: false, score: null, pct: null, pair_pct: null, their_pct: null });
    if(match.ch === ch && state.screen === 'match-join') matchEnterGuess();
    else if(state.screen === 'match-join') render();
    return;
  }
  if(match.ch !== ch){ if(state.screen === 'match-join') render(); return; }
  if(st === 'closed') ch.closed = true;
  match.error = matchMsg(st);
  if(state.screen === 'match-join') render();
}

function matchEnterGuess(){
  const ch = match.ch, rec = ch && matchRecFor(ch);
  if(!rec) return;
  /* ٧ أجوبة بلا done (انقطع قبل ما يوصل الأخير): نعيد الأخير — السيرفر يرجّع نفس النتيجة */
  if(rec.answers.length >= MATCH_N){ rec.answers = rec.answers.slice(0, MATCH_N - 1); matchPutRec(ch.code, rec); }
  match.g = { code: ch.code, idx: rec.answers.length, sending: false, tapped: null, reveal: null, error: '', stop: false, token: null };
  goto('match-guess');
}

async function matchGuess(canon){
  const g = match.g, ch = match.ch;
  if(!g || !ch || g.sending || g.reveal || g.stop || !matchIsInt(canon, 0, 3)) return;
  const rec = matchRecFor(ch);
  if(!rec) return;
  g.sending = true; g.tapped = canon; g.error = '';
  render();
  const params = { p_attempt: rec.attempt, p_idx: g.idx, p_pick: canon };
  if(g.idx === MATCH_N - 1 && match.mySecret) params.p_my_secret = match.mySecret;
  let res;
  try{ res = await tajammoRpc('tajammo_match_guess', params); }
  catch(e){ res = { status: 'network' }; }
  if(match.g !== g) return;
  g.sending = false;
  const st = matchStatus(res);
  if(st === 'ok' && res.idx === g.idx && matchIsInt(res.pick, 0, 3) && matchIsInt(res.creator_pick, 0, 3)){
    const r = matchRecFor(ch) || rec;
    /* نرسم من رد السيرفر (pick) مو من الضغطة — بيناتهم فرق بس إذا نسخة قبلها انحفظت */
    r.answers = r.answers.slice(0, g.idx);
    r.answers[g.idx] = { pick: res.pick, creator_pick: res.creator_pick, correct: res.pick === res.creator_pick };
    if(res.done === true){
      const score = matchIsInt(res.score, 0, MATCH_N) ? res.score : r.answers.filter(a => a.correct).length;
      r.done = true;
      r.score = score;
      if(typeof streakBump === 'function') streakBump();  // 🔥 خلّص الحزر = لعب اليوم
      r.pct = matchIsInt(res.pct, 0, 100) ? res.pct : Math.round(score / MATCH_N * 100);
      r.pair_pct = matchIsInt(res.pair_pct, 0, 100) ? res.pair_pct : null;
      r.their_pct = matchIsInt(res.their_pct, 0, 100) ? res.their_pct : null;
    }
    matchPutRec(ch.code, r);
    g.reveal = { pick: res.pick, creator_pick: res.creator_pick, correct: res.pick === res.creator_pick };
    g.tapped = null;
    render();
    const tok = g.token = {};
    const done = res.done === true;
    /* نمشي سؤال سؤال حسب اللي بالجهاز: إذا السيرفر سابقنا (جواب انحفظ وما وصلنا ردّه)،
       السؤال الجاي يرجّع جوابه المحفوظ — فالسجل يبقى بلا فراغات */
    const next = Math.min(MATCH_N - 1, r.answers.length);
    setTimeout(()=>{
      if(match.g !== g || g.token !== tok) return;
      g.reveal = null;
      if(done){
        match.g = null;
        match.resultCode = ch.code;
        if(state.screen === 'match-guess') matchReplace('match-result');
        return;
      }
      g.idx = next;
      if(state.screen === 'match-guess') render();
    }, matchRevealMs());
    return;
  }
  g.tapped = null;
  if(st === 'out_of_order' && matchIsInt(res.next, 0, MATCH_N - 1)){
    /* الجهاز والسيرفر ما متفقين وين وصلنا: نكمل من وين يكول السيرفر */
    const r = matchRecFor(ch) || rec;
    r.answers = r.answers.slice(0, res.next);
    matchPutRec(ch.code, r);
    g.idx = r.answers.length;
    render();
    return;
  }
  if(st === 'network'){ g.error = 'تعذّر الاتصال — اضغط على جوابك مرة ثانية'; render(); return; }
  /* انتهى، تسكّر، أو ما موجود: ماكو جواب جديد ينقبل — والسجل يطلع من «ما كمّلتهن» */
  if(st === 'closed' || st === 'expired' || st === 'not_found') matchMarkDead(ch.code, matchRecFor(ch));
  g.stop = true;
  g.error = matchMsg(st);
  render();
}

/* ============================ اللوحة وتحدياتي ============================ */

async function matchOpenBoard(code, opts){
  opts = opts || {};
  const b = { code, loading: true, rows: [], count: 0, closed: false, is_creator: false, pair_pct: null, error: '', opts };
  match.board = b;
  if(state.screen !== 'match-board') goto('match-board'); else render();
  const params = { p_code: code };
  if(opts.attempt) params.p_attempt = opts.attempt;
  if(opts.secret) params.p_secret = opts.secret;
  let res;
  try{ res = await tajammoRpc('tajammo_match_board', params); }
  catch(e){ res = { status: 'network' }; }
  if(match.board !== b) return;
  b.loading = false;
  const st = matchStatus(res);
  if(st === 'ok' && Array.isArray(res.rows)){
    b.rows = res.rows.filter(r => r && matchIsInt(r.avatar, 0, 11) && matchIsInt(r.pct, 0, 100));
    b.count = matchIsInt(res.count, 0, 1e9) ? res.count : b.rows.length;
    b.closed = res.closed === true;
    b.is_creator = res.is_creator === true;
    b.pair_pct = matchIsInt(res.pair_pct, 0, 100) ? res.pair_pct : null;
  } else {
    b.error = st === 'not_allowed' ? 'اللوحة تنفتح بس لمن يخلّص التحدي، أو لصاحبه' : matchMsg(st);
  }
  if(state.screen === 'match-board') render();
}

/* «تحدياتي»: counts لكوداتي الحيّة ويّا رموزها (السيرفر يجاوب بس صاحب الكود)، ٢٠ بالطلب،
   دفعة ورا دفعة (تحدياتي لحد ٦٠). دفعة فشلت = نوكف (والباقي بالدخلة الجاية لـmatch-home) */
let matchCountsBusy = false;
async function matchRefreshCounts(){
  if(matchCountsBusy) return;
  const live = matchMineLive();
  if(!live.length) return;
  matchCountsBusy = true;
  let got = false;
  try{
    for(let k = 0; k < live.length; k += MATCH_COUNTS_MAX){
      const part = live.slice(k, k + MATCH_COUNTS_MAX);
      let res = null;
      try{ res = await tajammoRpc('tajammo_match_counts', { p_codes: part.map(e => e.code), p_secrets: part.map(e => e.secret) }); }
      catch(e){ res = null; }
      if(!res || res.status !== 'ok' || !Array.isArray(res.items)) break;
      res.items.forEach(it => {
        if(!it || !MATCH_CODE_RE.test(String(it.code))) return;
        match.counts[it.code] = { count: matchIsInt(it.count, 0, 1e9) ? it.count : 0, closed: it.closed === true,
                                  expired: it.expired === true, found: it.found !== false };
        /* السيرفر يكول مسكّر: نعلّمه بالجهاز هم */
        if(it.closed === true) matchMarkClosed(it.code);
      });
      got = true;
    }
  } finally { matchCountsBusy = false; }
  if(got && state.screen === 'match-home') render();
}
function matchMarkClosed(code){
  const now = Date.now();
  const list = matchMineAll();
  let changed = false;
  list.forEach(e => {
    if(e.code === code && Date.parse(e.expires_at) > now && !e.closed){ e.closed = true; changed = true; }
  });
  if(changed) matchMineSave(list);
}

async function matchClose(code){
  const e = matchMineLive().find(x => x.code === code);
  if(!e || match.busy) return;
  if(!confirm('تسكّره؟ محد بعد يكدر يحزره')) return;
  match.busy = true; match.homeError = '';
  render();
  let res;
  try{ res = await tajammoRpc('tajammo_match_close', { p_code: code, p_secret: e.secret }); }
  catch(err){ res = { status: 'network' }; }
  match.busy = false;
  const st = matchStatus(res);
  if(st === 'ok'){
    matchMarkClosed(code);
    if(match.counts[code]) match.counts[code].closed = true;
  } else match.homeError = matchMsg(st);
  /* match-join هم: إذا فتح كود وهو ينتظر، «ابدي» كان مطفّي (busy) — يرجع ينضغط */
  if(state.screen === 'match-home' || state.screen === 'match-join') render();
}

/* «🔁 اقلبها»: إعلان الطلعة من النتيجة أول (إذا دوره)، وبعدها تحدي جديد مربوط بهذا */
async function matchFlip(){
  if(match.busy) return;
  const code = match.resultCode, rec = matchRec(code), ch = match.ch;
  const reply = (rec && rec.done && ch && ch.code === code && !ch.is_demo) ? { code, attempt: rec.attempt } : null;
  match.busy = true; render();
  await matchBreakAd();
  match.busy = false;
  if(state.screen !== 'match-result'){ matchRedrawBusy(); return; }
  openMatchMake(reply);
}

/* ============================ الشاشات ============================ */

function renderMatchHome(){
  const mine = matchMineLive();
  const played = matchPlayedAll();
  const now = Date.now();
  const resume = Object.keys(played).filter(k => {
    const r = played[k];
    if(!MATCH_CODE_RE.test(k) || !matchRecOk(r) || r.done || r.dead) return false;
    const t = Date.parse(r.expires_at);
    return !isFinite(t) || t > now;
  });
  const showDemo = !matchDemoDone() && !match.demoGone;
  const wrap = el(`<div>
    <div class="panel">
      <div class="section-title">🤝 متفاهمين؟</div>
      <div class="section-sub">جاوب عن نفسك ${matchNum(MATCH_N)} أسئلة، دزّ الكود لأهلك أو ربعك، وشوف منو يعرفك صدك.
        كل واحد يحزر بوقته — ما تحتاجون تكونون أونلاين سوا. تحتاج إنترنت.</div>
      <div class="match-home-btns">
        <button class="btn btn-gold" id="match-new" ${match.busy ? 'disabled' : ''}>${match.busy ? '...لحظة' : 'سوّي تحدي عن نفسك'}</button>
        <button class="btn btn-ghost" id="match-have">عندي كود</button>
      </div>
    </div>
    ${showDemo ? `<div class="panel match-demo">
      <div class="match-demo-tag">🧪 تحدي تجريبي من فريق تجمّع</div>
      <div class="section-sub">أول مرة؟ جرّب تحزر اختيارات فريق تجمّع حتى تعرف شلون تنلعب</div>
      <button class="btn btn-gold" id="match-demo">جرّب: تحدي تجريبي من فريق تجمّع</button>
    </div>` : ''}
    ${resume.length ? `<div class="panel">
      <div class="section-title" style="font-size:16px;">ما كمّلتهن</div>
      <div class="match-list">${resume.map(k => `<div class="match-item">
        <span class="match-item-code" dir="ltr">${matchCodeShow(k)}</span>
        <span class="match-item-meta">وصلت للسؤال ${matchNum(Math.min(MATCH_N, played[k].answers.length + 1))}/${matchNum(MATCH_N)}</span>
        <button class="btn btn-gold btn-sm match-cont" data-code="${k}">كمّل</button>
      </div>`).join('')}</div>
    </div>` : ''}
    <div class="panel">
      <div class="section-title" style="font-size:16px;">تحدياتي</div>
      ${mine.length ? `<div class="match-list">${mine.map(e => {
        const c = match.counts[e.code];
        const closed = e.closed || (c && c.closed);
        const gone = c && (c.expired || !c.found);
        const count = c ? (c.count ? `${matchNum(c.count)} حزروا` : 'بعد محد حزره') : '';
        return `<div class="match-item match-mine" data-code="${e.code}">
          <span class="match-item-code" dir="ltr">${matchCodeShow(e.code)}</span>
          <span class="match-item-meta">${count ? `<b class="match-count">${count}</b> · ` : ''}${gone ? 'انتهى ⌛' : closed ? '🔒 مسكّر' : matchExpiresText(e.expires_at)}</span>
          <span class="match-item-btns">
            ${gone ? '' : `<button class="btn btn-ghost btn-sm match-mine-board" data-code="${e.code}">اللوحة</button>`}
            ${gone || closed ? '' : `<a class="btn btn-ghost btn-sm match-mine-share" target="_blank" rel="noopener" href="${matchWaHref(matchShareText(e.code))}">شارك</a>
            <button class="btn btn-ghost btn-sm match-mine-close" data-code="${e.code}" ${match.busy ? 'disabled' : ''}>سكّر التحدي</button>`}
          </span>
        </div>`;
      }).join('')}</div>` : `<div class="section-sub" style="margin:0;">بعد ما سوّيت تحدي — سوّي واحد ودزّه لربعك</div>`}
    </div>
    ${match.homeError ? `<div class="section-sub duel-error">${escapeAttr(match.homeError)}</div>` : ''}
  </div>`);
  wrap.querySelector('#match-new').addEventListener('click', () => matchNewFromHome());
  wrap.querySelector('#match-have').addEventListener('click', () => { match.error = ''; match.ch = null; goto('match-join'); });
  const demo = wrap.querySelector('#match-demo');
  if(demo) demo.addEventListener('click', () => { matchStore(MATCH_KEY.demo, 1); matchOpenCode(MATCH_DEMO_CODE); });
  wrap.querySelectorAll('.match-cont').forEach(b => b.addEventListener('click', () => matchOpenCode(b.getAttribute('data-code'))));
  wrap.querySelectorAll('.match-mine-board').forEach(b => b.addEventListener('click', () => {
    const code = b.getAttribute('data-code');
    const e = matchMineLive().find(x => x.code === code);
    if(e) matchOpenBoard(code, { secret: e.secret });
  }));
  wrap.querySelectorAll('.match-mine-close').forEach(b => b.addEventListener('click', () => matchClose(b.getAttribute('data-code'))));
  return wrap;
}

function renderMatchMake(){
  const d = match.draft;
  if(!d){
    const w = el(`<div class="panel" style="text-align:center;">
      <div class="section-sub">ماكو تحدي دا ينسوّى</div>
      <div class="btn-row" style="justify-content:center;"><button class="btn btn-gold" id="match-back-home">رجوع</button></div>
    </div>`);
    w.querySelector('#match-back-home').addEventListener('click', matchHome);
    return w;
  }
  if(d.loading || d.failed){
    const w = el(`<div class="panel" style="text-align:center;">
      <div class="section-title" style="justify-content:center;">${d.loading ? 'نجهّز الأسئلة <span class="duel-dots"></span>' : escapeAttr(d.failed)}</div>
      ${d.failed ? `<div class="btn-row" style="justify-content:center;">
        <button class="btn btn-gold" id="match-retry">جرّب مرة ثانية</button>
        <button class="btn btn-ghost" id="match-back-home">رجوع</button></div>` : ''}
    </div>`);
    const retry = w.querySelector('#match-retry');
    /* نرجع خطوة بالتاريخ ونفتحها من جديد — حتى «رجوع» يبقى يوصل لنفس المكان */
    if(retry) retry.addEventListener('click', () => { const reply = d.reply || null; match.draft = null; state.screen = state.history.pop() || 'match-home'; openMatchMake(reply); });
    const back = w.querySelector('#match-back-home');
    if(back) back.addEventListener('click', matchHome);
    return w;
  }
  const replyNote = d.reply ? `<div class="match-reply-note">🔁 دا تقلبها على صاحب التحدي — من يحزرها تطلعلكم «تفاهمكم سوا»</div>` : '';
  if(d.stage === 'face'){
    const w = el(`<div class="panel match-make" style="text-align:center;">
      <div class="section-title" style="justify-content:center;">اختار وجهك</div>
      <div class="section-sub">هذا اللي يطلع لربعك من يحزرون — ماكو أسماء</div>
      ${matchFacesHtml(d.avatar)}
      ${replyNote}
      <div class="btn-row" style="justify-content:center; margin-top:14px;">
        <button class="btn btn-gold" id="match-create" ${d.busy ? 'disabled' : ''}>${d.busy ? '...لحظة' : 'سوّي التحدي'}</button>
        <button class="btn btn-ghost" id="match-edit" ${d.busy ? 'disabled' : ''}>غيّر آخر جواب</button>
      </div>
      ${d.error ? `<div class="section-sub duel-error" style="margin:10px 0 0;">${escapeAttr(d.error)}</div>` : ''}
    </div>`);
    matchBindFaces(w);
    w.querySelector('#match-create').addEventListener('click', matchCreate);
    w.querySelector('#match-edit').addEventListener('click', () => {
      if(d.busy) return;
      d.stage = 'answer'; d.idx = MATCH_N - 1; d.picks[d.idx] = null; d.error = ''; render();
    });
    return w;
  }
  const it = d.items[d.idx];
  const answered = d.picks.filter(p => p !== null).length;
  const left = MATCH_SWAPS - d.swaps;
  const w = el(`<div class="panel match-make">
    <div class="match-head">
      <span class="match-step">جاوب عن نفسك — <b>${matchNum(d.idx + 1)}/${matchNum(MATCH_N)}</b></span>
      <span class="match-dots" aria-hidden="true">${d.picks.map((p, k) => `<i class="${p !== null ? 'on' : ''}${k === d.idx ? ' cur' : ''}"></i>`).join('')}</span>
    </div>
    ${replyNote}
    <div class="match-q">${escapeAttr(it.text)}</div>
    <div class="duel-opts match-opts">${it.opts.map((o, i) =>
      `<button type="button" class="duel-opt match-opt" data-c="${i}" ${d.busy ? 'disabled' : ''}>${escapeAttr(o)}</button>`).join('')}</div>
    <div class="match-make-foot">
      <button class="btn btn-ghost btn-sm" id="match-swap" ${left <= 0 || d.busy ? 'disabled' : ''}>🔄 بدّل السؤال (باقي ${matchNum(Math.max(0, left))})</button>
      <span class="match-hint">${answered ? `جاوبت ${matchNum(answered)}` : 'اختار الجواب اللي يشبهك'}</span>
    </div>
    ${d.error ? `<div class="section-sub duel-error" style="margin:10px 0 0;">${escapeAttr(d.error)}</div>` : ''}
  </div>`);
  w.querySelectorAll('.match-opt').forEach(b => b.addEventListener('click', () => matchAnswer(+b.getAttribute('data-c'))));
  w.querySelector('#match-swap').addEventListener('click', matchSwap);
  return w;
}

function matchFacesHtml(sel){
  return `<div class="match-faces" role="radiogroup" aria-label="اختار وجهك">${MATCH_FACES.map((f, i) =>
    `<button type="button" class="match-face ${i === sel ? 'on' : ''}" data-f="${i}" role="radio" aria-checked="${i === sel}">${f}</button>`
  ).join('')}</div>`;
}
function matchBindFaces(w){
  w.querySelectorAll('.match-face').forEach(b => b.addEventListener('click', () => matchPickFace(+b.getAttribute('data-f'))));
}

function renderMatchMade(){
  const m = match.made;
  if(!m){
    const w = el(`<div class="panel" style="text-align:center;"><div class="btn-row" style="justify-content:center;">
      <button class="btn btn-gold" id="match-made-done">رجوع</button></div></div>`);
    w.querySelector('#match-made-done').addEventListener('click', matchHome);
    return w;
  }
  const w = el(`<div class="panel match-made" style="text-align:center;">
    <div class="section-title" style="justify-content:center;">تحديك جاهز 🎉</div>
    <div class="section-sub">دزّ الكود لأهلك أو ربعك — كل واحد يحزر شنو اخترت بوقته</div>
    <div class="match-code" dir="ltr" id="match-code">${matchCodeShow(m.code)}</div>
    <div class="match-expire">⌛ ينتهي بعد ٧ أيام</div>
    ${m.reply ? `<div class="match-reply-note">🔁 قلبتها عليه — من يحزره تطلعلكم «تفاهمكم سوا»</div>` : ''}
    <div class="btn-row" style="justify-content:center; margin-top:10px;">
      <button class="btn btn-gold" id="match-copy">انسخ</button>
      <a class="btn btn-ghost" id="match-wa" target="_blank" rel="noopener" href="${matchWaHref(matchShareText(m.code))}">شارك بالواتساب</a>
      <button class="btn btn-ghost" id="match-made-done">تمام</button>
    </div>
    <div class="section-sub" style="margin:12px 0 0;">تلكاه بـ«تحدياتي» وتشوف منو حزره</div>
  </div>`);
  w.querySelector('#match-copy').addEventListener('click', e => copyTextToClipboard(m.code, e.currentTarget));
  w.querySelector('#match-made-done').addEventListener('click', matchHome);
  return w;
}

function renderMatchJoin(){
  const ch = match.ch;
  const wrap = el(`<div>
    <div class="panel">
      <div class="section-title" style="font-size:16px;">عندي كود</div>
      <div class="section-sub" style="margin-bottom:4px;">اكتب الكود اللي وصلك (${matchNum(6)} أرقام)</div>
      <div class="duel-join">
        <input type="text" id="match-code-in" inputmode="numeric" maxlength="12" dir="ltr" placeholder="٤٨٢٩١٣" value="${escapeAttr(match.joinInput)}"/>
        <button class="btn btn-gold" id="match-open" ${match.opening ? 'disabled' : ''}>${match.opening && !ch ? '...' : 'افتح'}</button>
      </div>
      ${!ch && !match.demoGone ? `<button type="button" class="match-link" id="match-try-demo">ما عندك كود؟ جرّب التحدي التجريبي</button>` : ''}
    </div>
    ${match.error ? `<div class="section-sub duel-error" id="match-err">${escapeAttr(match.error)}</div>` : ''}
  </div>`);
  const input = wrap.querySelector('#match-code-in');
  input.addEventListener('input', e => { match.joinInput = e.target.value; });
  input.addEventListener('keydown', e => { if(e.key === 'Enter') matchOpen(match.joinInput); });
  wrap.querySelector('#match-open').addEventListener('click', () => matchOpen(match.joinInput));
  const demo = wrap.querySelector('#match-try-demo');
  if(demo) demo.addEventListener('click', () => { matchStore(MATCH_KEY.demo, 1); matchOpenCode(MATCH_DEMO_CODE); });
  if(ch) wrap.insertBefore(matchPreview(ch), wrap.querySelector('#match-err'));
  return wrap;
}

/* بطاقة التحدي بعد ما ينفتح: الوجه، كم واحد حزره، وشنو يكدر يسوي */
function matchPreview(ch){
  const rec = matchRecLive(ch);
  const mine = matchMineFor(ch);
  let body;
  if(mine){
    body = `<div class="section-sub">هذا تحديك أنت 😄 — دزّه لربعك وشوف منو يحزره</div>
      <div class="btn-row" style="justify-content:center;"><button class="btn btn-gold" id="match-board-btn">اللوحة</button></div>`;
  } else if(rec && rec.done){
    body = `<div class="match-prev-done">حزّرته قبل: <b>${matchNum(rec.pct)}٪</b> · ${escapeAttr(matchLabel(rec.score))}</div>
      <div class="btn-row" style="justify-content:center;">
        <button class="btn btn-gold" id="match-see-result">شوف نتيجتك</button>
        <button class="btn btn-ghost" id="match-board-btn">اللوحة</button>
        ${ch.is_demo && !ch.closed ? `<button class="btn btn-ghost" id="match-again">العبه مرة ثانية</button>` : ''}
      </div>`;
  } else if(ch.closed){
    body = `<div class="match-closed">صاحب التحدي سكّره 🔒</div>`;
  } else if(rec){
    body = `<div class="btn-row" style="justify-content:center;">
      <button class="btn btn-gold" id="match-resume">كمّل من السؤال ${matchNum(Math.min(MATCH_N, rec.answers.length + 1))}</button></div>`;
  } else {
    body = `<div class="section-sub" style="margin:4px 0 6px;">اختار وجهك</div>
      ${matchFacesHtml(match.face)}
      <div class="btn-row" style="justify-content:center; margin-top:12px;">
        <button class="btn btn-gold" id="match-start" ${match.busy ? 'disabled' : ''}>${match.busy ? '...لحظة' : 'ابدي'}</button></div>`;
  }
  const w = el(`<div class="panel match-preview" style="text-align:center;">
    ${ch.is_demo ? `<div class="match-demo-tag">🧪 تحدي تجريبي من فريق تجمّع</div>` : ''}
    <div class="match-prev-face">${matchFace(ch.avatar, 72)}</div>
    <div class="section-title" style="justify-content:center;">حزّر شنو اختار صاحب التحدي</div>
    <div class="match-prev-meta"><span dir="ltr">${matchCodeShow(ch.code)}</span> · ${ch.count ? `${matchNum(ch.count)} حزروا` : 'بعد محد خلّصه'}${ch.expires_at ? ' · ' + matchExpiresText(ch.expires_at) : ''}</div>
    ${match.mySecret ? `<div class="match-reply-note">هذا رد على تحديك 🔁 — كمّله وتطلعلكم «تفاهمكم سوا»</div>` : ''}
    ${body}
  </div>`);
  matchBindFaces(w);
  const on = (id, fn) => { const b = w.querySelector('#' + id); if(b) b.addEventListener('click', fn); };
  on('match-start', matchStart);
  on('match-resume', matchEnterGuess);
  on('match-see-result', () => { match.resultCode = ch.code; goto('match-result'); });
  on('match-board-btn', () => matchOpenBoard(ch.code, { attempt: rec && rec.done ? rec.attempt : null, secret: mine ? mine.secret : null }));
  on('match-again', () => {
    const all = matchPlayedAll(); delete all[ch.code]; matchPlayedSave(all);
    render();
  });
  return w;
}

function renderMatchGuess(){
  const g = match.g, ch = match.ch;
  const rec = g && ch && ch.code === g.code ? matchRecFor(ch) : null;
  if(!rec){
    const w = el(`<div class="panel" style="text-align:center;"><div class="section-sub">ماكو حزورة شغّالة</div>
      <div class="btn-row" style="justify-content:center;"><button class="btn btn-gold" id="match-back-home">رجوع</button></div></div>`);
    w.querySelector('#match-back-home').addEventListener('click', matchHome);
    return w;
  }
  const idx = Math.min(g.idx, MATCH_N - 1);
  const p = ch.prompts[idx];
  const order = rec.order[idx];
  const rv = g.reveal;
  const optClass = c => {
    if(rv){
      if(c === rv.creator_pick) return 'correct';
      if(c === rv.pick) return 'wrong';
      return '';
    }
    return g.sending && c === g.tapped ? 'picked' : '';
  };
  const marks = Array.from({ length: MATCH_N }, (_, k) => {
    const a = rec.answers[k];
    return `<i class="${a ? (a.correct ? 'ok' : 'bad') : ''}${k === idx ? ' cur' : ''}"></i>`;
  }).join('');
  const w = el(`<div class="panel match-guess">
    <div class="match-head">
      <span class="match-who">${matchFace(ch.avatar, 40)}<span>حزّر شنو اختار صاحب التحدي</span></span>
      <span class="match-step"><b>${matchNum(idx + 1)}/${matchNum(MATCH_N)}</b></span>
    </div>
    <div class="match-dots" aria-hidden="true">${marks}</div>
    <div class="match-q">${escapeAttr(p.text)}</div>
    <div class="duel-opts match-opts">${order.map(c =>
      `<button type="button" class="duel-opt match-opt ${optClass(c)}" data-c="${c}" ${g.sending || rv || g.stop ? 'disabled' : ''}>${escapeAttr(p.opts[c])}${rv && c === rv.creator_pick ? ' <span class="match-tick">✓</span>' : ''}</button>`
    ).join('')}</div>
    ${rv ? `<div class="match-reveal ${rv.correct ? 'ok' : 'bad'}" id="match-reveal">${rv.correct ? '✅ نفس اختياره!' : '❌ لا — اختياره المعلّم بالأخضر'}</div>`
         : g.sending ? `<div class="duel-status">ننتظر الجواب <span class="duel-dots"></span></div>` : ''}
    ${g.error ? `<div class="section-sub duel-error" style="margin:10px 0 0;" id="match-g-err">${escapeAttr(g.error)}</div>` : ''}
    ${g.stop ? `<div class="btn-row" style="justify-content:center;"><button class="btn btn-gold" id="match-back-home">رجوع</button></div>` : ''}
  </div>`);
  w.querySelectorAll('.match-opt').forEach(b => b.addEventListener('click', () => matchGuess(+b.getAttribute('data-c'))));
  const back = w.querySelector('#match-back-home');
  if(back) back.addEventListener('click', matchHome);
  return w;
}

function renderMatchResult(){
  const code = match.resultCode, rec = matchRec(code);
  if(!rec || !rec.done){
    const w = el(`<div class="panel" style="text-align:center;"><div class="btn-row" style="justify-content:center;">
      <button class="btn btn-gold" id="match-back-home">رجوع</button></div></div>`);
    w.querySelector('#match-back-home').addEventListener('click', matchHome);
    return w;
  }
  const ch = match.ch && match.ch.code === code ? match.ch : null;
  const demo = !!(ch && ch.is_demo) || code === MATCH_DEMO_CODE;
  const label = matchLabel(rec.score);
  const shareText = demo
    ? 'جرّبت «متفاهمين؟» 🤝 بتجمّع — سوّي تحدي عن نفسك وخلّي ربعك يحزرون: ' + MATCH_WEB
    : 'حزّرت تحديك بـ«متفاهمين؟» 🤝 وطلعت متفاهم ويّاك ' + matchNum(rec.pct) + '٪ — «' + label + '» · هسه دورك، حزّر تحديي من أسويه!';
  const w = el(`<div class="panel match-result" style="text-align:center;">
    ${ch ? `<div class="match-prev-face">${matchFace(ch.avatar, 56)}</div>` : ''}
    <div class="match-pct" id="match-pct">${matchNum(rec.pct)}٪</div>
    <div class="match-label" id="match-label">${escapeAttr(label)}</div>
    <div class="section-sub">حزرت ${matchNum(rec.score)} من ${matchNum(MATCH_N)}</div>
    ${rec.pair_pct !== null && rec.pair_pct !== undefined ? `<div class="match-pair" id="match-pair">🤝 تفاهمكم سوا: <b>${matchNum(rec.pair_pct)}٪</b>
      ${rec.their_pct !== null && rec.their_pct !== undefined ? `<small>(هو حزرك ${matchNum(rec.their_pct)}٪ وإنت حزرته ${matchNum(rec.pct)}٪)</small>` : ''}</div>` : ''}
    <div class="btn-row" style="justify-content:center; margin-top:10px;">
      <button class="btn btn-gold" id="match-flip" ${match.busy ? 'disabled' : ''}>${match.busy ? '...لحظة' : demo ? '🔁 سوّي تحدي عن نفسك' : '🔁 اقلبها عليه'}</button>
      <a class="btn btn-ghost" id="match-share-res" target="_blank" rel="noopener" href="${matchWaHref(shareText)}">شارك نتيجتك</a>
      <button class="btn btn-ghost" id="match-board-btn">اللوحة</button>
      <button class="btn btn-ghost" id="match-res-home">رجوع</button>
    </div>
  </div>`);
  w.querySelector('#match-flip').addEventListener('click', matchFlip);
  w.querySelector('#match-board-btn').addEventListener('click', () => matchOpenBoard(code, { attempt: rec.attempt }));
  w.querySelector('#match-res-home').addEventListener('click', matchHome);
  return w;
}

function renderMatchBoard(){
  const b = match.board;
  if(!b){
    const w = el(`<div class="panel" style="text-align:center;"><div class="btn-row" style="justify-content:center;">
      <button class="btn btn-gold" id="match-back-home">رجوع</button></div></div>`);
    w.querySelector('#match-back-home').addEventListener('click', matchHome);
    return w;
  }
  const w = el(`<div class="panel match-board">
    <div class="section-title">لوحة التحدي <span dir="ltr" class="match-board-code">${matchCodeShow(b.code)}</span></div>
    ${b.loading ? `<div class="section-sub">نجيب اللوحة <span class="duel-dots"></span></div>`
      : b.error ? `<div class="section-sub duel-error" id="match-board-err">${escapeAttr(b.error)}</div>`
      : `<div class="section-sub">${b.count ? `${matchNum(b.count)} خلّصوه` : 'بعد محد خلّصه — دزّ الكود لربعك'}${b.closed ? ' · 🔒 مسكّر' : ''} · بلا أسماء: بس الوجه والنسبة</div>
        ${b.pair_pct !== null ? `<div class="match-pair" id="match-pair">🤝 تفاهمكم سوا: <b>${matchNum(b.pair_pct)}٪</b></div>` : ''}
        <div class="match-rows">${b.rows.map(r => `<div class="match-row ${r.me ? 'me' : ''}">
          ${matchFace(r.avatar, 34)}
          <b class="match-row-pct">${matchNum(r.pct)}٪</b>
          <span class="match-row-tag">${r.me ? 'إنت' : ''}${r.pair ? '🔁 صاحب التحدي الأصلي' : ''}</span>
          <span class="match-row-time">${escapeAttr(matchAgo(r.finished_at))}</span>
        </div>`).join('')}</div>`}
    <div class="btn-row" style="justify-content:center; margin-top:10px;">
      ${b.loading ? '' : `<button class="btn btn-ghost" id="match-board-again">حدّث</button>`}
      <button class="btn btn-ghost" id="match-board-back">رجوع</button>
    </div>
  </div>`);
  const again = w.querySelector('#match-board-again');
  if(again) again.addEventListener('click', () => matchOpenBoard(b.code, b.opts));
  w.querySelector('#match-board-back').addEventListener('click', () => { if(state.history.length) goBack(); else matchHome(); });
  return w;
}
