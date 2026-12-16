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
  window.addEventListener('online', ()=>{
    if(profileRetrySession && !state.user) applyAuthSession(profileRetrySession);
  });
}

render();
initAdMob();
/* بنك الأسئلة ينزل بالخلفية من هسه، بينما اللاعب على الشاشة الرئيسية،
   حتى لمن يضغط «لعبة الفئات» ما ينتظر ولا ثانية. */
prefetchCategoryDatabase();
/* كلمات «من الدخيل؟» و«القنبلة»: تنقرأ من نسخة الجهاز فوراً، ويتحدث
   المخزون بالخلفية من Supabase — الاستبدال كامل، فالمحذوف يختفي. */
prefetchPartyItems();
/* شخصيات «من أنا؟»: نفس الشي — نسخة بالجهاز حتى تنلعب بلا نت */
prefetchWhoamiCharacters();
if(window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App){ window.Capacitor.Plugins.App.addListener('backButton', ()=>{ if(state.history && state.history.length){ goBack(); } else if(state.screen !== 'hub'){ goto('hub'); } else { window.Capacitor.Plugins.App.exitApp(); } }); }
document.addEventListener('click', function(e){ if(e.target.closest('#back-arrow')){ stopTimer(); stopSpyTimer(); stopBombTicker(); goBack(); } });
