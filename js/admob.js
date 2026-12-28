/* ============================ ADMOB (إعلانات) ============================ */
/* يشتغل بس داخل التطبيق المُثبّت (Capacitor) — على الموقع بالمتصفح ما يسوي شي. */

/* معرّفات الإعلانات تختلف بين أندرويد وiOS — نفس المعرّف ما يخدم المنصتين.
   بدّل معرّفات iOS من AdMob بعد ما تسوي تطبيق iOS هناك. */
/* rewarded: وحدة «إعلان بمكافأة» — لازم تكون مفعّل بيها التحقق من السيرفر
   (SSV) على رابط دالة admob-ssv، وإلا الكوينز ما توصل. لمن تبقى _HERE
   أزرار الإعلان ما تطلع، والمتجر يشتغل بكوينات اللعب بس. */
const ADMOB_IDS_ANDROID = {
  banner: 'ca-app-pub-4662085630111714/7304234310',
  interstitial: 'ca-app-pub-4662085630111714/4127406637',
  rewarded: 'ca-app-pub-4662085630111714/4116153564'
};
const ADMOB_IDS_IOS = {
  banner: 'ca-app-pub-4662085630111714/7001331037',
  interstitial: 'ca-app-pub-4662085630111714/1563715255',
  rewarded: 'ca-app-pub-4662085630111714/4850650739'
};

function currentPlatform(){
  try{ return (window.Capacitor && window.Capacitor.getPlatform && window.Capacitor.getPlatform()) || 'web'; }
  catch(e){ return 'web'; }
}
function adIds(){
  return currentPlatform() === 'ios' ? ADMOB_IDS_IOS : ADMOB_IDS_ANDROID;
}
/* لو معرّفات iOS لسه ما انبدّلت، نطفّي الإعلانات بدل ما نطلع خطأ بكل فتح */
function adIdsReady(){
  const ids = adIds();
  return !!(ids.banner && ids.interstitial && !ids.banner.includes('_HERE'));
}

let admobReady = false;

/* وضع التجربة — لجهاز صاحب التطبيق: الإعلانات تصير إعلانات تجربة من كوكل
   (isTesting) وما تنحسب، فيجرّب براحته بلا ما يسجّل الجهاز بـAdMob.
   ينفتح وينسد بـ٧ ضغطات على شعار «تجمّع» (render-core.js). */
const AD_TEST_KEY = 'tajammo.adTestMode';
function adTestMode(){
  try{ return localStorage.getItem(AD_TEST_KEY) === '1'; }catch(e){ return false; }
}
function toggleAdTestMode(){
  const on = !adTestMode();
  try{ on ? localStorage.setItem(AD_TEST_KEY, '1') : localStorage.removeItem(AD_TEST_KEY); }catch(e){}
  /* الإعلان البيني المحمّل مسبقاً انحمّل بالوضع القديم — نرميه، حتى ما يطلع
     إعلان حقيقي وصاحب التطبيق يحسبه تجربة ويضغط عليه (نقرة من جهازه = مخالفة) */
  interstitialPreload = null;
  /* البانر الحالي انحمّل بالوضع القديم — نشيله ونطلبه من جديد */
  if(admobReady){
    const AdMob = bannerPlugin();
    if(AdMob) bannerOp(()=> AdMob.removeBanner()).catch(()=>{}).then(()=>{
      clearTimeout(banner.retry);
      Object.assign(banner, { shown: false, up: false, hidden: false, fails: 0, retry: null });
      applyBannerSpace();
      syncBanner();
    });
  }
  return on;
}

function isNativeApp(){
  return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
}

/* ─────────────────────────────────────────────────────────────────────
   إذن التتبع (ATT) على iOS

   نافذة الإذن ما تطلع أبداً إذا انطلبت والتطبيق لسه مو «فعّال»
   (UIApplicationStateActive). النظام يرجّع الحالة الحالية بصمت بلا
   ما يعرض شي، وتبقى notDetermined. وهذا اللي صار برفض آبل بنسخة
   1.8 (12): كان يُنادى أول ما تتحمّل الصفحة، يعني قبل ما يصير
   التطبيق فعّال، فالمراجع ما شاف ولا طلب.

   فهسه ننتظر التطبيق يصير فعّال، وننطي الواجهة لحظة تظهر، وبعدها
   نطلب — وقبل initialize، لأن آبل تشترط الإذن قبل أي جمع بيانات.
   ───────────────────────────────────────────────────────────────────── */
function waitUntilAppActive(){
  return new Promise(resolve=>{
    const App = (window.Capacitor && window.Capacitor.Plugins)
                ? window.Capacitor.Plugins.App : null;
    let settled = false;
    /* نصف ثانية بعد ما يصير فعّال: النافذة تطلع فوق واجهة ظاهرة مو شاشة بيضة */
    const done = ()=>{ if(settled) return; settled = true; setTimeout(resolve, 500); };

    if(!App || !App.getState){ setTimeout(done, 800); return; }

    App.getState().then(s=>{ if(s && s.isActive) done(); }).catch(()=> done());
    try{ App.addListener('appStateChange', s=>{ if(s && s.isActive) done(); }); }
    catch(e){ /* ما يهم — أكو صمام أمان تحت */ }

    setTimeout(done, 5000);              // ما ننتظر للأبد لو ما وصلنا إشعار
  });
}

async function requestTrackingPermission(){
  if(currentPlatform() !== 'ios') return;
  const { AdMob } = window.Capacitor.Plugins;
  if(!AdMob || typeof AdMob.requestTrackingAuthorization !== 'function') return;
  try{
    /* لو اللاعب قرر قبل (وافق أو رفض)، النظام ما يعيد النافذة — ما نزعجه */
    if(typeof AdMob.trackingAuthorizationStatus === 'function'){
      const r = await AdMob.trackingAuthorizationStatus();
      if(r && r.status && r.status !== 'notDetermined') return;
    }
    await AdMob.requestTrackingAuthorization();
  }catch(e){ console.warn('إذن التتبع', e); }
}

/* شبكة أمان: لو المحاولة الأولى ما عرضت شي (الإضافة تنادي ATT بلا ما
   تضمن الخيط الرئيسي، والنظام يتجاهل الطلب بصمت بحالات معيّنة)، نعيد
   المحاولة أول ما يرجع التطبيق فعّال. النظام ما يعرض النافذة إلا مرة
   وحدة بالعمر، فلو انعرضت فعلاً الحالة ما تبقى notDetermined ونوقف. */
function watchTrackingPermission(){
  if(currentPlatform() !== 'ios') return;
  const App = (window.Capacitor && window.Capacitor.Plugins)
              ? window.Capacitor.Plugins.App : null;
  if(!App || !App.addListener) return;
  let tries = 0;
  try{
    App.addListener('appStateChange', s=>{
      if(!s || !s.isActive) return;
      if(tries++ >= 3) return;
      setTimeout(()=> requestTrackingPermission(), 700);
    });
  }catch(e){ /* بلا شبكة أمان — المحاولة الأولى تبقى شغالة */ }
}

async function initAdMob(){
  if(!isNativeApp()) return;
  if(!adIdsReady()){ console.warn('معرّفات الإعلانات لهذي المنصة ما انبدّلت — الإعلانات مطفية'); return; }
  try{
    const { AdMob } = window.Capacitor.Plugins;
    if(!AdMob) return;

    /* النص اللي يطلع بالنافذة موجود بـ Info.plist (NSUserTrackingUsageDescription).
       لو رفض اللاعب، AdMob يعرض إعلانات غير مخصصة — الإعلانات تبقى شغالة. */
    await waitUntilAppActive();
    await requestTrackingPermission();
    watchTrackingPermission();

    /* من الإضافة 8.2: initialize بأندرويد ممكن ترفض إذا واجهة التطبيق بعدها
       ما جاهزة (تنتظر ٥ ثواني) — نعيد مرة وحدة بدل ما تنطفي الإعلانات للجلسة كلها */
    try{ await AdMob.initialize({}); }
    catch(e){
      console.warn('تشغيل الإعلانات فشل، نعيد المحاولة', e);
      await new Promise(r => setTimeout(r, 3000));
      await AdMob.initialize({});
    }
    admobReady = true;
    watchBannerTriggers();
    syncBanner();
  }catch(e){ console.warn('تعذّر تشغيل الإعلانات', e); }
}

/* ─────────────────────────────────────────────────────────────────────
   البانر (أسفل الشاشة)

   القيم نصوص مو BannerAdSize/BannerAdPosition: هذني أنواع TypeScript ما
   توصل للصفحة بلا bundler. من 2026-09-10 لحد 3.8 جانت undefined والنداء
   يوكع بالـcatch — يعني البانر ما طلع ولا مرة.

   البانر طبقة فوك صفحة التطبيق (مو جزء منها)، فنخبّر الـCSS بطوله
   (--ad-h = طوله + ٢٤، وكلاس has-banner على html): شريط ثابت تحته
   (html::after) حتى الصفحة تمر تحت الشريط مو تحت الإعلان، والنوافذ تخلص
   فوك الشريط، وأي زر يبقى ٢٤ بكسل بعيد — شروط AdMob: الإعلان ما يغطي
   محتوى ولا يلاصق زر.

   يختفي بـ:
   - شاشات اللعب السريع والإجابة (NO_BANNER_SCREENS) — ضغط متواصل = ضغط بالغلط،
     ووقت أسئلة «من الدخيل؟» (spy-play)
   - سؤال «لعبة الفئات» مفتوح — الشروط (البند ٦): ماكو إعلان وسط سؤال ماشي
   - شاشة تحميل البنك (cat-loading) وشاشة «صارت مشكلة» (renderFailed) — بلا محتوى
   - شاشة إجبار التحديث (main.js) — شاشة تنبيه بلا محتوى
   - وقت الكتابة بأندرويد بس: هناك يطلع فوك الكيبورد ويغطي الخانة (بالآيفون
     الكيبورد يغطيه هو، والإخفاء هناك چان يعلك: WebKit ما يدز focusout لمن
     render() يشيل الخانة)
   syncBanner() تنادى بعد كل render() وبتغيّر التركيز، وتقرر من الحالة نفسها
   (مو من الأحداث بس) — فما يبقى مخفي بالغلط.

   أوامر الإضافة (عرض/إخفاء/إرجاع/شيل) تمشي وحدة ورا الثانية (bannerOp):
   بالآيفون الإخفاء ياخذ دورتين والإرجاع دورة، فلو تزاحموا يتعكس الترتيب.
   وإذا انطلب إخفاء قبل ما ينحمّل، نشيله ونطلبه من جديد بعدين (بالآيفون
   الإخفاء قبل التحميل ما يسوي شي، فچان يطلع لحظة بشاشة اللعب).

   إذا فشل التحميل (بلا نت، ماكو إعلان، أو تجديد فشل) الإضافة تشيله كله —
   فنعيد بعد ٣٠ ثانية وتتضاعف لحد ٥ دقايق، أو أول ما يرجع النت.
   ───────────────────────────────────────────────────────────────────── */
const BANNER_GAP_PX = 24;                       // فراغ بين البانر وأقرب شي ينضغط
const BANNER_RETRY_MIN_MS = 30 * 1000;
const BANNER_RETRY_MAX_MS = 5 * 60 * 1000;
/* match-make/match-guess: نفس قاعدة MATCH_NO_AD_SCREENS (game-match.js) — ما يطلع بيهن إعلان أبداً.
   spy-play: وقت أسئلة «من الدخيل؟» والمؤقت ماشي.
   cat-loading: شاشة تحميل البنك (أو خطأها) بلا محتوى — سياسة AdMob ما تقبل إعلان بشاشة بس تحميل */
const NO_BANNER_SCREENS = ['duel-play', 'bomb-play', 'whoami-play', 'match-make', 'match-guess', 'spy-play', 'cat-loading'];

/* shown: طلبناه وما انشال · up: انحمّل وطوله h · hidden: احنا مخفينه · hiding: إخفاء بالطريق */
const banner = { shown: false, up: false, hidden: false, hiding: 0, h: 0, fails: 0, retry: null, watching: false, op: null };
let bannerSpace = 0;                            // طول البانر + الفراغ (0 = ماكو بانر ظاهر)

function applyBannerSpace(){
  bannerSpace = (banner.up && !banner.hidden && banner.h > 0) ? Math.ceil(banner.h) + BANNER_GAP_PX : 0;
  try{
    const html = document.documentElement;
    html.style.setProperty('--ad-h', bannerSpace + 'px');
    html.classList.toggle('has-banner', bannerSpace > 0);
  }catch(e){}
}

/* للي يحسب مكان الأشياء بالـJS (مثلاً كشف المبارزة) — كم بكسل ماخذ من أسفل الشاشة:
   الشريط (html::after) = البانر + الفراغ + الحافة السفلية (شريط الهوم بالآيفون) */
function bannerSpacePx(){
  if(!bannerSpace) return 0;
  try{
    const h = parseFloat(getComputedStyle(document.documentElement, '::after').height);
    if(h >= bannerSpace) return h;
  }catch(e){}
  return bannerSpace;
}

function bannerBlocked(){
  /* مقدمة الشركة (js/azaxium-intro.js) بعدها على الشاشة — شاشة بلا محتوى، فماكو بانر.
     هي تنادي syncBanner() لمن تخلص حتى يرجع */
  if(typeof azaxiumIntroShowing === 'function' && azaxiumIntroShowing()) return true;
  if(typeof appGateShown === 'function' && appGateShown()) return true;
  if(typeof state === 'undefined') return false;
  if(NO_BANNER_SCREENS.indexOf(state.screen) !== -1) return true;
  /* «مافيا»: دور أو تصويت ماشي (js/game-mafia.js) */
  if(typeof mafiaNoAds === 'function' && mafiaNoAds()) return true;
  /* سؤال «لعبة الفئات» مفتوح = سؤال ماشي — الشروط (البند ٦) تكول ماكو إعلان وسطه */
  if(state.screen === 'board' && state.activeCell) return true;
  /* شاشة «صارت مشكلة بهذي الشاشة» (render-core.js) — بلا محتوى */
  return typeof renderFailed !== 'undefined' && renderFailed === true;
}

const NOT_TYPING_INPUTS = ['button','submit','reset','checkbox','radio','range','color','file','image','hidden'];
/* خانة يكتب بيها فعلاً (يطلع كيبورد) — مو readonly (مثل خانة النسخ المخفية بـcustom-topics.js) */
function isTypingField(el){
  if(!el || !el.tagName) return false;
  if(el.readOnly || el.disabled) return false;
  if(el.isContentEditable || el.tagName === 'TEXTAREA') return true;
  if(el.tagName !== 'INPUT') return false;
  return !NOT_TYPING_INPUTS.includes(String(el.type || 'text').toLowerCase());
}
function bannerTyping(){
  return currentPlatform() === 'android' && isTypingField(document.activeElement);
}

function bannerRetryLater(){
  clearTimeout(banner.retry);
  const wait = Math.min(BANNER_RETRY_MAX_MS, BANNER_RETRY_MIN_MS * Math.pow(2, banner.fails++));
  banner.retry = setTimeout(()=>{ banner.retry = null; syncBanner(); }, wait);
}

function bannerPlugin(){
  try{ return window.Capacitor.Plugins.AdMob || null; }catch(e){ return null; }
}

/* أوامر الإضافة وحدة ورا الثانية. ترجع وعد الأمر نفسه (بخطئه)، والسلسلة ما توقف على خطأ */
function bannerOp(fn){
  const p = (banner.op || Promise.resolve()).then(fn);
  banner.op = p.catch(()=>{});
  return p;
}
function bannerHideNative(AdMob){
  return bannerOp(async ()=>{
    banner.hiding++;
    try{ await AdMob.hideBanner(); }catch(e){}
    finally{ banner.hiding--; applyBannerSpace(); }     // المكان ينفك بعد ما يختفي فعلاً
  });
}

/* البانر لازم يكون ظاهر هسه لو لا؟ — تنادى بعد كل render() وبتغيّر التركيز */
function syncBanner(){
  if(!admobReady) return;
  const AdMob = bannerPlugin();
  if(!AdMob) return;
  const hide = bannerBlocked() || bannerTyping();
  if(!banner.shown){
    if(!hide && !banner.retry) showBannerAd();
    return;
  }
  if(hide && !banner.hidden){
    if(!banner.up){
      /* بعده ما انحمّل: نشيله، وينطلب من جديد لمن يرجع مكانه */
      banner.shown = false;
      bannerOp(()=> AdMob.removeBanner()).catch(()=>{}).then(()=>{
        /* طول وصل بنفس اللحظة قبل ما ينشال؟ (الآيفون ما يدز صفر بالشيل) */
        if(!banner.shown){ banner.up = false; applyBannerSpace(); }
      });
      return;
    }
    banner.hidden = true;
    bannerHideNative(AdMob);
  } else if(!hide && banner.hidden){
    banner.hidden = false;
    applyBannerSpace();                         // المكان يتحجز قبل ما يرجع
    bannerOp(()=> AdMob.resumeBanner()).catch(()=>{});
  }
}

function onBannerSize(s){
  const h = Number(s && s.height) || 0;
  if(h > 0){
    if(!banner.shown) return;                   // من بانر انشال (طلب قديم وصل متأخر)
    banner.h = h; banner.up = true; banner.fails = 0;
    /* انحمّل أو تجدّد واحنا مخفينه (الآيفون يطلّعه، وأندرويد يدز طوله) — نرجّع نخفيه */
    if(banner.hidden){
      const AdMob = bannerPlugin();
      if(AdMob) bannerHideNative(AdMob);
    }
  } else if(!banner.hidden && !banner.hiding){
    banner.up = false;                          // انشال (مو احنا خفيناه)
  }
  applyBannerSpace();
}

function onBannerFailed(){
  banner.shown = false; banner.up = false; banner.hidden = false;
  applyBannerSpace();
  bannerRetryLater();
}

async function watchBanner(AdMob){
  if(banner.watching) return;
  banner.watching = true;
  try{
    await AdMob.addListener('bannerAdSizeChanged', onBannerSize);
    await AdMob.addListener('bannerAdFailedToLoad', onBannerFailed);
  }catch(e){ banner.watching = false; }
}

async function showBannerAd(){
  if(!admobReady || banner.shown) return;
  const AdMob = bannerPlugin();
  if(!AdMob) return;
  banner.shown = true; banner.hidden = false;
  try{
    await watchBanner(AdMob);
    if(!banner.shown) return;                   // خلال الانتظار دخل شاشة بلا بانر
    await bannerOp(()=> banner.shown && AdMob.showBanner({
      adId: adIds().banner,
      isTesting: adTestMode(),
      adSize: 'ADAPTIVE_BANNER',
      position: 'BOTTOM_CENTER',
      margin: 0
    }));
  }catch(e){
    console.warn('تعذّر عرض إعلان البانر', e);
    banner.shown = false;
    bannerRetryLater();
    return;
  }
  syncBanner();                                 // خلال الطلب دخل شاشة لعب أو بدا يكتب؟
}

let bannerTriggersOn = false;
function watchBannerTriggers(){
  if(bannerTriggersOn) return;
  bannerTriggersOn = true;
  document.addEventListener('focusin', ()=> syncBanner());
  /* ننتظر لحظة: إذا انتقل لخانة ثانية ما نرجّعه ونخفيه من جديد */
  document.addEventListener('focusout', ()=> setTimeout(syncBanner, 150));
  /* رجع النت: البانر اللي فشل يعيد هسه بدل ما ينتظر */
  window.addEventListener('online', ()=>{
    if(banner.shown || !banner.retry) return;
    clearTimeout(banner.retry); banner.retry = null;
    syncBanner();
  });
}

/* الإعلان يتحمّل من النت (ثواني) — إذا بهالوقت انفتح سؤال «لعبة الفئات» أو صاروا
   بشاشة دور (القنبلة، «من أنا؟»، نقاش «من الدخيل؟»)، ما نطلّعه فوكه (الشروط: مو وسط
   سؤال ماشي). إعلانات بداية «من أنا؟» و«من الدخيل؟» تنطلب بشاشة «اتوزعت ✓» قبلها */
const AD_NO_INTERRUPT_SCREENS = ['duel-play', 'bomb-play', 'whoami-play', 'spy-play', 'match-make', 'match-guess'];
function adWouldInterrupt(){
  if(typeof state === 'undefined') return false;
  if(state.screen === 'board' && state.activeCell) return true;
  if(typeof mafiaNoAds === 'function' && mafiaNoAds()) return true;
  return AD_NO_INTERRUPT_SCREENS.indexOf(state.screen) !== -1;
}

async function showInterstitialAd(){
  if(!admobReady) return;
  /* هذا يحمّل إعلان جديد ويعرضه، فالإعلان المحمّل مسبقاً (تحت) ينستهلك وياه */
  interstitialPreload = null;
  try{
    const { AdMob } = window.Capacitor.Plugins;
    await AdMob.prepareInterstitial({ adId: adIds().interstitial, isTesting: adTestMode() });
    if(adWouldInterrupt()) return;
    await AdMob.showInterstitial();
  }catch(e){ console.warn('تعذّر عرض الإعلان البيني', e); }
}

/* ─────────────────────────────────────────────────────────────────────
   إعلان قبل الدخول (المبارزة: «افتح غرفة» / «ادخل»)

   نحمّله مسبقاً لمن تنفتح شاشة المبارزة، فلمن يضغط اللاعب يطلع فوراً.
   showInterstitialAndWait تنتظر لحد ما اللاعب يسد الإعلان، بس **ما ترفض
   أبداً ولا تعلك**: ماكو إعلان، ما لحق يتحمّل، فشل، أو بالمتصفح = تكمل
   على طول. وأكو سقف وقت حتى لو الإضافة ما دزّت إشعار الإغلاق.
   showInterstitial بالإضافة ترجع أول ما يطلع الإعلان (مو لمن ينسد)، فنراقب
   حدث الإغلاق بنفسنا.
   ───────────────────────────────────────────────────────────────────── */
let interstitialPreload = null;                    // { promise, loading, loaded, at, testing }
const INTERSTITIAL_MAX_AGE_MS = 50 * 60 * 1000;    // إعلانات كوكل تنتهي بعد ساعة

function preloadInterstitialAd(){
  if(!isNativeApp() || !admobReady) return null;
  const cur = interstitialPreload;
  /* المحمّل بوضع ثاني (تجربة/حقيقي) ما يصلح — نحمّل من جديد */
  if(cur && cur.testing === adTestMode() && (cur.loading || (cur.loaded && Date.now() - cur.at < INTERSTITIAL_MAX_AGE_MS))) return cur.promise;
  let AdMob = null;
  try{ AdMob = window.Capacitor.Plugins.AdMob; }catch(e){}
  if(!AdMob || typeof AdMob.prepareInterstitial !== 'function') return null;
  const entry = { promise: null, loading: true, loaded: false, at: 0, testing: adTestMode() };
  interstitialPreload = entry;
  entry.promise = Promise.resolve()
    .then(()=> AdMob.prepareInterstitial({ adId: adIds().interstitial, isTesting: adTestMode() }))
    .then(()=> true, e=>{ console.warn('تعذّر تحميل الإعلان البيني', e); return false; })
    .then(ok=>{
      entry.loading = false;
      entry.loaded = ok;
      entry.at = Date.now();
      if(!ok && interstitialPreload === entry) interstitialPreload = null;   // المرة الجاية نحاول من جديد
      return ok;
    });
  return entry.promise;
}

/* opts.loadWaitMs: إذا ما جان محمّل، شكد ننتظره (بعدها نكمل بلاه)
   opts.capMs: أقصى وقت ننتظر بيه الإعلان كله — صمام أمان
   opts.stillWanted: دالة تنفحص لحظة قبل ما يطلع الإعلان (مثلاً اللاعب طلع من
     الشاشة وهو ينتظر التحميل) — إذا رجعت false ما نطلّعه، والمحمّل يبقى للمرة الجاية
   ترجع true إذا الإعلان طلع وانسد، وfalse بأي حالة ثانية */
function showInterstitialAndWait(opts){
  const loadWaitMs = (opts && opts.loadWaitMs) || 3000;
  const capMs = (opts && opts.capMs) || 45000;
  const stillWanted = (opts && typeof opts.stillWanted === 'function') ? opts.stillWanted : null;
  const wanted = ()=>{ try{ return !stillWanted || !!stillWanted(); }catch(e){ return false; } };
  return new Promise(resolve=>{
    if(!isNativeApp() || !admobReady){ resolve(false); return; }
    let done = false;
    const handles = [];
    const drop = h=>{ try{ h && h.remove && h.remove(); }catch(e){} };
    const finish = shown=>{
      if(done) return;
      done = true;
      clearTimeout(cap);
      handles.forEach(drop);
      resolve(shown);
    };
    const cap = setTimeout(()=> finish(false), capMs);
    (async ()=>{
      try{
        const AdMob = window.Capacitor.Plugins.AdMob;
        const loading = preloadInterstitialAd();
        if(!AdMob || !loading){ finish(false); return; }
        const ready = await Promise.race([loading, new Promise(r => setTimeout(()=> r(false), loadWaitMs))]);
        if(done) return;
        if(!ready){ finish(false); return; }   // يكمل يتحمّل بالخلفية للمرة الجاية
        if(!wanted()){ finish(false); return; }   // ما نحتاجه هسه — المحمّل يبقى
        const listen = async (ev, fn)=>{
          try{
            const h = await AdMob.addListener(ev, fn);
            if(done) drop(h); else handles.push(h);
          }catch(e){ /* بلا هذا الحدث — السقف يكفي */ }
        };
        await listen('interstitialAdDismissed', ()=> finish(true));
        await listen('interstitialAdFailedToShow', ()=> finish(false));
        if(done) return;
        /* آخر فحص لحظة قبل العرض (المستمعين ياخذون وقت) */
        if(!wanted()){ finish(false); return; }
        interstitialPreload = null;            // هذا الإعلان راح ينعرض — اللي بعده يتحمّل من جديد
        await AdMob.showInterstitial();
      }catch(e){
        console.warn('تعذّر عرض الإعلان البيني', e);
        finish(false);
      }
    })();
  });
}

/* ─────────────────────────────────────────────────────────────────────
   إعلان بمكافأة — دائماً باختيار اللاعب (شروط AdMob)

   الكوينز ما تنضاف من هنا. التطبيق يمرر «تذكرة» (رقم عشوائي من
   start_ad_reward) لكوكل، وكوكل يرجّعها لدالة admob-ssv بعد ما الإعلان
   يكمل، وهي تضيف الكوينز. فلو أحد عبث بالكود، ما ياخذ شي بلا إعلان.

   الإضافة 8.5.1: showRewardVideoAd ترجع أول ما تنطي المكافأة (والإعلان
   بعده ظاهر)، ولو سكّره قبلها ترفض بـREWARDED_AD_CANCELLED. ونراقب حدث
   الإغلاق بنفسنا هم. النتيجة: 'ok' | 'closed' | 'nofill' | 'unknown'

   صمامات أمان (2026-12-23، الإعلان علك مرة بالآيفون على «Reward granted»):
   ما نسدّ الإعلان نفسه أبداً — زر الإغلاق مال كوكل (شروط AdMob). بس تطبيقنا
   ما يبقى ينتظر للأبد: إذا المكافأة وصلت وما وصلنا إشعار الإغلاق خلال
   REWARD_SETTLE_MS، نكمل كأنه انسد (الكوينز أصلاً تجي من السيرفر)؛ وإذا
   الإعلان ما طلع أصلاً خلال REWARD_SHOW_WAIT_MS نعتبره ماكو إعلان؛ وإذا طلع
   وبعدها ماكو لا مكافأة ولا إغلاق خلال REWARD_SHOWN_CAP_MS نرجّع 'unknown'
   (rewards.js يسأل السيرفر إذا الكوينز انضافت).
   ───────────────────────────────────────────────────────────────────── */
const REWARD_SETTLE_MS = 30 * 1000;
const REWARD_SHOW_WAIT_MS = 20 * 1000;
const REWARD_SHOWN_CAP_MS = 5 * 60 * 1000;   // أطول من أي إعلان مكافأة ويّا شاشته الأخيرة

function rewardedAdsReady(){
  const id = adIds().rewarded;
  return isNativeApp() && admobReady && !!id && !id.includes('_HERE');
}

function showRewardedAd(token){
  return new Promise(async resolve=>{
    const { AdMob } = window.Capacitor.Plugins;
    const handles = [];
    let rewarded = false, shown = false, done = false;
    let settleTimer = null, showTimer = null, shownTimer = null;
    const finish = result=>{
      if(done) return;
      done = true;
      clearTimeout(settleTimer);
      clearTimeout(showTimer);
      clearTimeout(shownTimer);
      handles.forEach(h=>{ try{ h && h.remove && h.remove(); }catch(e){} });
      resolve(result);
    };
    /* المكافأة وصلت — من هنا ما ننتظر أكثر من REWARD_SETTLE_MS */
    const onReward = ()=>{
      if(rewarded || done) return;
      rewarded = true;
      settleTimer = setTimeout(()=> finish('ok'), REWARD_SETTLE_MS);
    };
    /* المكافأة توصل قبل الإغلاق عادةً — نطي لحظة حتى ما نسبقها */
    const onClosed = ()=> setTimeout(()=> finish(rewarded ? 'ok' : 'closed'), 400);
    try{
      handles.push(await AdMob.addListener('onRewardedVideoAdReward', onReward));
      handles.push(await AdMob.addListener('onRewardedVideoAdShowed', ()=>{
        shown = true;
        clearTimeout(showTimer);
        /* طلع — بس إذا بعدها ما يجي شي أبداً، ما ننتظر للأبد */
        if(!shownTimer) shownTimer = setTimeout(()=> finish(rewarded ? 'ok' : 'unknown'), REWARD_SHOWN_CAP_MS);
      }));
      handles.push(await AdMob.addListener('onRewardedVideoAdDismissed', onClosed));
      handles.push(await AdMob.addListener('onRewardedVideoAdFailedToShow', ()=> finish(rewarded ? 'ok' : 'nofill')));
      await AdMob.prepareRewardVideoAd({ adId: adIds().rewarded, isTesting: adTestMode(), ssv: { customData: token } });
      if(done) return;
      showTimer = setTimeout(()=>{ if(!shown && !rewarded) finish('nofill'); }, REWARD_SHOW_WAIT_MS);
      AdMob.showRewardVideoAd().then(onReward).catch(e=>{
        if(e && e.code === 'REWARDED_AD_CANCELLED'){ onClosed(); return; }
        finish(rewarded ? 'ok' : 'nofill');
      });
    }catch(e){
      console.warn('تعذّر تحميل إعلان المكافأة', e);
      finish('nofill');
    }
  });
}

/* ─────────────────────────────────────────────────────────────────────
   إعلانات الفواصل

   الإعلان ما يطلع بنص الدور أبداً. اللعبة جماعية بغرفة وحدة — فيديو
   ٣٠ ثانية والمؤقت ماشي و٨ أشخاص ناطرين يقتل جو الجلسة. فبس بثلاث
   لحظات الناس أصلاً قاعدة تحچي بيهن: البداية، النص، والنهاية.

   كل لحظة مرة وحدة باللعبة — المفاتيح تنصفّر بـresetAdGates() لما
   تبدي جولة جديدة.
   ───────────────────────────────────────────────────────────────────── */
const adShown = { start:false, mid:false, end:false };

function resetAdGates(){
  adShown.start = false;
  adShown.mid = false;
  adShown.end = false;
}

/* slot = 'start' | 'mid' | 'end' */
function showBreakAd(slot){
  if(!isNativeApp() || !admobReady) return;
  if(adShown[slot]) return;
  adShown[slot] = true;
  showInterstitialAd();
}

/* عدد أسئلة اللوح المستهلكة — نستخدمه حتى نعرف وصلنا نص اللعبة لو لا */
function usedQuestionCount(){
  let n = 0;
  (state.pool||[]).forEach(t=>{
    if(!t.taken) return;
    (t.questions||[]).forEach(q=>{ if(q.usedBy !== undefined) n++; });
  });
  return n;
}
