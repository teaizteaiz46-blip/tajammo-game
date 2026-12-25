/* ملف اللاعب ما وصل (بلا نت — supabase-js صار ويّا التطبيق، فالجلسة المحفوظة
   ترجع حتى بلا نت). نخليه «مو مسجّل» هسه، ونعيد لمن يرجع النت. */
let profileRetrySession = null;

async function applyAuthSession(session){
  if(session && session.user){
    try{
      state.user = await loadOrCreateProfile(session.user);
      profileRetrySession = null;
    }catch(e){
      console.warn('تعذّر تحميل ملف اللاعب (النت؟) — نعيد لمن يرجع:', e);
      /* نفس الحساب ومحمّل من قبل: المكتبة تدز SIGNED_IN بكل رجعة من الخلفية، والنت
         ممكن يتعثّر لحظتها. نخلي الملف اللي عندنا مثل ما هو — ما نطلّعه «ضيف» بنص
         غرفة، ولا نمسح الأسماء والباقات والأصدقاء، ولا نخسر سكور المبارزة */
      if(state.user && state.user.uid === session.user.id) return;
      state.user = null;
      profileRetrySession = session;
    }
  } else {
    profileRetrySession = null;
    state.user = null;
    clearUserScopedState();
  }
  render();
  onUserChanged();            // الثيم والباقات المفتوحة من متجر الكوينز
  /* المبارزة: سكور ينتظر تسجيل الدخول ينحفظ هسه. الأصدقاء: عدد الطلبات
     والقائمة مال الحساب الجديد (أو تنمسح إذا طلع) */
  if(typeof duelOnAuthChanged === 'function') duelOnAuthChanged();
  if(typeof friendsOnAuthChanged === 'function') friendsOnAuthChanged();
}

if(sb){
  sb.auth.onAuthStateChange(async (event, session)=>{ await applyAuthSession(session); });
  const retryProfile = ()=>{
    if(profileRetrySession && !state.user) applyAuthSession(profileRetrySession);
  };
  window.addEventListener('online', retryProfile);
  /* «متصل بالواي فاي بس ماكو نت» ما يطلّع online أبداً — نعيد هم لمن يرجع للتطبيق */
  document.addEventListener('visibilitychange', ()=>{
    if(document.visibilityState === 'visible') retryProfile();
  });
}

/* ============================ إجبار التحديث ============================
 * صاحب التطبيق يكدر يعلّم من لوحة الإدارة (admin.html ← «إجبار التحديث») إن أي
 * نسخة أقدم من رقم معيّن، بمنصة معيّنة، لازم تتحدّث (جدول tajammo_app_gate،
 * ونقراه بدالة tajammo_app_gate_get — قراءة بس، وما يطلع من الجهاز ولا شي:
 * رقم نسختنا يبقى هنا، والمقارنة هنا). إذا مفعّل ونسختنا أقدم: شاشة «لازم تحدّث
 * التطبيق» فوق كلشي، ما تنسد، وزرها يفتح صفحة التطبيق بالمتجر.
 *  - بالتطبيق المثبّت بس (Capacitor native) — الويب ما يسأل أبداً.
 *  - أي فشل (ماكو نت، الدالة بعدها مو موجودة، تأخر أكثر من ٦ ثواني، رد غريب،
 *    رقم نسخة غريب) = ولا شي. ما نحبس أحد بالغلط؛ أقصى شي ما يطلع التنبيه هالمرة.
 *  - نعيد نسأل لمن يرجع للتطبيق (appStateChange) — بس مرة كل ١٠ دقايق من آخر فحص
 *    وصلنا جوابه (الفاشل ما ينحسب، فبعده أول رجوع يعيد يسأل). وإذا
 *    صاحب التطبيق طفّاه، الشاشة تنشال بأول فحص بعدها.
 *  - ما تطلع بنص لعبة شغّالة (مبارزة، لوح الفئات، دور...) — تنتظر لحد ما يطلع منها.
 *  - زر الرجوع بالأندرويد ما يكشف اللعبة تحتها: يطلع من التطبيق.
 *  - النسخ 3.3/3.4 ما بيها هذا الفحص، فما تنجبر — بس النسخة اللي بيها هذا وطالع.
 * هذا الملف ما تحمّله صفحة الفريق (staff/)، فالفحص هنا بس.
 * قاعدة صاحب التطبيق (docs/store-compliance.md §٧): ما يتفعّل لمنصة قبل ما تكون
 * النسخة الجديدة منشورة بمتجرها، وأقل نسخة ≤ المنشورة — وإلا ينحبسون بلا تحديث.
 */
const APP_GATE_TIMEOUT_MS = 6000;
const APP_GATE_RECHECK_MS = 10 * 60 * 1000;
const APP_GATE_WAIT_POLL_MS = 1500;    // ننتظر يطلع من اللعبة: نفحص الشاشة كل هالكثر
const APP_GATE_FALLBACK_MS = 1500;     // رابط المتجر ما فتح شي (بقينا بالتطبيق): نجرّب رابط الويب
const APP_STORE_LINKS = {
  android: { name: 'Google Play', app: 'market://details?id=com.azax.tajammo',
             web: 'https://play.google.com/store/apps/details?id=com.azax.tajammo' },
  ios:     { name: 'App Store', app: 'itms-apps://apps.apple.com/app/id6811716622',
             web: 'https://apps.apple.com/app/id6811716622' }
};
/* شاشات لعبة شغّالة — الحجب ينتظر لحد ما يطلع منها (النهاية والتجهيز عادي) */
const APP_GATE_BUSY_SCREENS = ['duel-search', 'duel-wait', 'duel-play', 'duel-end', 'board',
  'whoami-reveal', 'whoami-play', 'shd-roles', 'shd-reveal', 'shd-winner',
  'spy-reveal', 'spy-play', 'spy-vote', 'bomb-play', 'bomb-out',
  'match-make', 'match-guess', 'mafia-room'];
/* checkedAt: آخر فحص · blocked: المنصة المحجوبة ('' = لا) · hiddenAt: آخر مرة طلعنا من التطبيق */
const appGate = { checkedAt: 0, busy: false, blocked: '', waitTimer: null, hiddenAt: 0 };

function appGateNative(){
  try{ const C = window.Capacitor; return !!(C && typeof C.isNativePlatform === 'function' && C.isNativePlatform()); }
  catch(e){ return false; }
}
function appGatePlatform(){
  try{ const p = window.Capacitor.getPlatform(); return (p === 'android' || p === 'ios') ? p : ''; }
  catch(e){ return ''; }
}
/* الاختبارات تقصّر المهلة (window.__appGateTimeoutMs)؛ بالتطبيق ما تنحط أبداً */
function appGateTimeoutMs(){
  const v = window.__appGateTimeoutMs;
  return (typeof v === 'number' && isFinite(v) && v > 0) ? v : APP_GATE_TIMEOUT_MS;
}

/* «3.4» ← [3, 4]. أي شكل غيره (حروف، فراغ، أكثر من ٤ أقسام) = null */
function appVersionParts(v){
  if(typeof v !== 'string' || !/^\s*\d{1,6}(\.\d{1,6}){0,3}\s*$/.test(v)) return null;
  return v.trim().split('.').map(Number);
}
/* مقارنة رقمية لكل قسم: «3.10» أحدث من «3.9»، و«3.4» = «3.4.0».
   ترجع -1 / 0 / 1، أو null إذا وحدة منهن مو رقم نسخة */
function appVersionCmp(a, b){
  const x = appVersionParts(a), y = appVersionParts(b);
  if(!x || !y) return null;
  for(let i = 0; i < Math.max(x.length, y.length); i++){
    const d = (x[i] || 0) - (y[i] || 0);
    if(d) return d < 0 ? -1 : 1;
  }
  return 0;
}

/* force: نسأل حتى لو سألنا قبل شوية (أول فتحة للتطبيق) */
async function appGateCheck(force){
  if(!appGateNative() || appGate.busy) return;
  const platform = appGatePlatform();
  const App = window.Capacitor.Plugins && window.Capacitor.Plugins.App;
  if(!platform || !App || typeof App.getInfo !== 'function') return;
  if(typeof sb === 'undefined' || !sb || typeof sb.rpc !== 'function') return;
  if(!force && appGate.checkedAt && Date.now() - appGate.checkedAt < APP_GATE_RECHECK_MS) return;
  appGate.busy = true;
  let timer = null;
  try{
    const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('TIMEOUT')), appGateTimeoutMs()); });
    const [info, res] = await Promise.race([Promise.all([App.getInfo(), sb.rpc('tajammo_app_gate_get')]), late]);
    if(!res || res.error || !res.data || typeof res.data !== 'object') return;
    /* زر إطفاء ردود الفعل بالمبارزة (rx — false = مطفّية للكل؛ ماكو = شغّالة). نفس الطلب،
       وما ينرسل وياه شي من الجهاز — شوف «ردود الفعل» بـgame-duel.js */
    /* بـtry: أي خطأ بالرسم ما يوقّف فحص التحديث تحته */
    try{ if(typeof duelRxSetRemote === 'function') duelRxSetRemote(res.data.rx); }catch(e){}
    const g = res.data[platform];
    if(!g || typeof g !== 'object') return;
    /* الـ١٠ دقايق تنحسب بس من فحص وصلنا جوابه: فحص فشل (بلا نت، مهلة، رد غريب)
       ما يأجّل اللي بعده — الرجوع الجاي للتطبيق يعيد يسأل (بلا شي يبين إذا فشل) */
    appGate.checkedAt = Date.now();
    if(g.force === true && appVersionCmp(info && info.version, g.min) === -1) appGateBlock(platform);
    else appGateUnblock();
  }catch(e){ /* ماكو نت، تأخر، أو الدالة مو موجودة: ولا شي */ }
  finally{
    if(timer) clearTimeout(timer);
    appGate.busy = false;
  }
}

function appGateShown(){ return !!document.getElementById('app-gate'); }
function appGateBusyScreen(){ return typeof state !== 'undefined' && APP_GATE_BUSY_SCREENS.indexOf(state.screen) !== -1; }

function appGateBlock(platform){
  appGate.blocked = platform;
  appGateShowWhenFree();
}

/* بنص لعبة: ننتظر يطلع منها (نفحص كل ثانية ونص)، وبعدها تطلع الشاشة */
function appGateShowWhenFree(){
  if(!appGate.blocked) return;
  if(appGateBusyScreen()){
    if(!appGate.waitTimer) appGate.waitTimer = setInterval(()=>{
      if(appGateBusyScreen()) return;
      clearInterval(appGate.waitTimer); appGate.waitTimer = null;
      appGateShowWhenFree();
    }, APP_GATE_WAIT_POLL_MS);
    return;
  }
  appGateRender();
}

function appGateUnblock(){
  appGate.blocked = '';
  if(appGate.waitTimer){ clearInterval(appGate.waitTimer); appGate.waitTimer = null; }
  const n = document.getElementById('app-gate');
  if(n) n.remove();
  const app = document.getElementById('app');
  if(app){ app.inert = false; app.removeAttribute('aria-hidden'); }
  if(typeof syncBanner === 'function') syncBanner();      // البانر يرجع (js/admob.js)
}

/* الشاشة برّا #app (render ما يمسحها)، واللعبة تحتها مقفولة (inert) */
function appGateRender(){
  const links = APP_STORE_LINKS[appGate.blocked];
  if(!links || appGateShown()) return;
  const n = document.createElement('div');
  n.id = 'app-gate';
  n.className = 'app-gate';
  n.setAttribute('role', 'alertdialog');
  n.setAttribute('aria-modal', 'true');
  n.setAttribute('aria-labelledby', 'app-gate-title');
  /* الزر رابط عادي (target=_blank) — نفس اللي تفتح بيه روابط التطبيق الخارجية
     (الواتساب، الشروط): Capacitor يفتحه برّا، بمتجر الجهاز */
  n.innerHTML = `<div class="app-gate-card">
      <div class="app-gate-icon" aria-hidden="true">⬆️</div>
      <div class="app-gate-title" id="app-gate-title">لازم تحدّث التطبيق</div>
      <div class="app-gate-sub">نسختك قديمة وما تشتغل بعد — حدّث «تجمّع» من ${links.name} حتى تكمل تلعب.</div>
      <a class="btn btn-gold app-gate-btn" id="app-gate-go" href="${links.app}" target="_blank" rel="noopener">حدّث هسه</a>
    </div>`;
  n.querySelector('#app-gate-go').addEventListener('click', ()=>{
    /* market:// أو itms-apps:// ما فتح شي (ماكو متجر بالجهاز): بعد لحظة، إذا بعدنا
       بالتطبيق (ولا pause ولا appStateChange ولا الصفحة اختفت)، نفتح صفحة المتجر
       بالويب. لو فتح المتجر متأخر وفتحنا الاثنين — نفس الصفحة */
    const t0 = Date.now();
    setTimeout(()=>{
      if(appGate.hiddenAt >= t0 || document.visibilityState === 'hidden') return;
      appGateOpenWeb(links.web);
    }, APP_GATE_FALLBACK_MS);
  });
  document.body.appendChild(n);
  const app = document.getElementById('app');
  if(app){ app.inert = true; app.setAttribute('aria-hidden', 'true'); }
  /* ماكو إعلان على شاشة التحديث — شاشة تنبيه بلا محتوى (شروط AdMob) */
  if(typeof syncBanner === 'function') syncBanner();
}

/* رابط المتجر بالويب: تنقّل عادي — Capacitor يشوف إنه برّا التطبيق فيفتحه
   بالمتصفح أو بالمتجر (روابط المتجرين تنفتح بتطبيق المتجر إذا موجود) */
function appGateOpenWeb(url){
  try{ window.location.href = url; }catch(e){}
}

render();
/* رابط «متفاهمين؟» بالموقع (?m=482913): يفتح الكود على طول — بالتطبيق ولا شي (js/game-match.js) */
if(typeof matchBootLink === 'function') matchBootLink();
initAdMob();
/* بنك الأسئلة ينزل بالخلفية من هسه، بينما اللاعب على الشاشة الرئيسية،
   حتى لمن يضغط «لعبة الفئات» ما ينتظر ولا ثانية. */
prefetchCategoryDatabase();
/* كلمات «من الدخيل؟» و«القنبلة»: تنقرأ من نسخة الجهاز فوراً، ويتحدث
   المخزون بالخلفية من Supabase — الاستبدال كامل، فالمحذوف يختفي. */
prefetchPartyItems();
/* شخصيات «من أنا؟»: نفس الشي — نسخة بالجهاز حتى تنلعب بلا نت */
prefetchWhoamiCharacters();
/* زر الرجوع بالأندرويد. شاشة «لازم تحدّث» مفتوحة: نطلع من التطبيق — ما نرجع للعبة تحتها */
if(window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App){ window.Capacitor.Plugins.App.addListener('backButton', ()=>{ if(appGateShown()){ window.Capacitor.Plugins.App.exitApp(); return; } /* قائمة ردود الفعل مفتوحة: «رجوع» يسدها بس، ما يطلّعه من الغرفة */ if(typeof duelRxIsOpen === 'function' && duelRxIsOpen()){ duelRxClose(); return; } if(state.history && state.history.length){ goBack(); } else if(state.screen !== 'hub'){ goto('hub'); } else { window.Capacitor.Plugins.App.exitApp(); } }); }
document.addEventListener('click', function(e){ if(e.target.closest('#back-arrow')){ stopTimer(); stopSpyTimer(); stopBombTicker(); goBack(); } });

/* إجبار التحديث (شوف فوق): أول فتحة، وكل ما يرجع للتطبيق (مرة كل ١٠ دقايق) */
document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState === 'hidden') appGate.hiddenAt = Date.now(); });
if(appGateNative()){
  try{
    const App = window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if(App && typeof App.addListener === 'function'){
      App.addListener('appStateChange', s=>{
        if(s && s.isActive) appGateCheck(false);
        else appGate.hiddenAt = Date.now();
      });
      /* بالأندرويد appStateChange (isActive:false) يجي بس من onStop — والمتجر البطيء
         ممكن يفتح بعد ١٫٥ ثانية، فنفتح رابط الويب فوكاه. pause يجي أبكر (onPause، لحظة
         ما يبدي المتجر يفتح) فرابط الويب الاحتياطي ما ينفتح على الفاضي */
      App.addListener('pause', ()=>{ appGate.hiddenAt = Date.now(); });
    }
  }catch(e){ /* بلا فحص عند الرجوع — فحص أول فتحة يبقى */ }
  appGateCheck(true);
}
