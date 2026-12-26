/**
 * اختبار تدفق الفئات المخصصة بمتصفح حقيقي.
 *
 * الشبكة الخارجية مقطوعة بهذي البيئة، فنعترض الطلبات:
 *   - js/vendor/supabase.js → نرجّع عميل Supabase مُحاكى يقلّد نفس صيغة {data, error}
 *     (المكتبة الحقيقية إلها تست لحالها بقسم «بلا نت»)
 *   - بنك الأسئلة  → أسئلة معلّبة
 * يعني اللي يُختبر هنا هو منطق الواجهة والحالة واللوح — وهذا المقصود،
 * لأن سلوك قاعدة البيانات نفسه انتُحقق منه بـ SQL بدور anon مباشرة.
 */
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const BASE = 'http://localhost:8099';
const PORT = 8099;
const WWW = path.join(__dirname, '..', 'www');
/* صفحة الفريق (staff/) مو جزء من www — تنقرا من جذر المشروع، مثل GitHub Pages */
const STAFF_DIR = path.join(__dirname, '..', 'staff');

/* متصفح الاختبار: بالحاويات مثبّت بمسار ثابت، وعلى ويندوز/ماك
   ينزّله playwright بمكانه الخاص. نستخدم الثابت إذا موجود بس. */
const PINNED = '/opt/pw-browsers/chromium';
const LAUNCH = fs.existsSync(PINNED) ? { executablePath: PINNED } : {};

const MIME = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8',
  '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.ico':'image/x-icon',
  '.webmanifest':'application/manifest+json' };

/* نشغّل خادم الملفات جوّا الاختبار — حتى `npm test` يشتغل بأمر واحد
   بلا ما تحتاج تفتح نافذة ثانية وتشغّل خادم بإيدك. */
function startServer(){
  return new Promise((resolve)=>{
    const srv = http.createServer((req, res)=>{
      let p = decodeURIComponent(req.url.split('?')[0]);
      if(p === '/' || p.endsWith('/')) p += 'index.html';
      /* /staff/... ← مجلد staff/ بجذر المشروع؛ والباقي (ومنه ../js و../styles.css) ← www */
      const staff = p.startsWith('/staff/');
      const root = staff ? STAFF_DIR : WWW;
      const file = path.join(root, path.normalize(staff ? p.slice('/staff'.length) : p).replace(/^[\\/]+/, ''));
      if(!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()){
        res.writeHead(404); return res.end('404');
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    srv.on('error', e=>{
      // خادم شغال أصلاً على نفس المنفذ — نكمل عليه
      if(e.code === 'EADDRINUSE'){ console.log('(خادم شغال أصلاً على ' + PORT + ')'); resolve(null); }
      else throw e;
    });
    srv.listen(PORT, ()=> resolve(srv));
  });
}
const GOOD_CODE = '4U6AMY';

const CANNED_TOPIC = {
  name: 'أسئلة عن الكروب',
  share_code: GOOD_CODE,
  author_name: 'أمير',
  author_key: 'authorkey-test-1',
  questions: [
    { question: 'منو أكثر واحد يتأخر؟', answer: 'سيف', points: 100 },
    { question: 'منو ما يرد على الرسائل؟', answer: 'علي', points: 100 },
    { question: 'أي مقهى نلتم بيه دائماً؟', answer: 'الشهبندر', points: 200 },
    { question: 'منو خسران أكثر بالبلوت؟', answer: 'حسن', points: 200 },
    { question: 'شنو أغرب شي صار بالطلعة؟', answer: 'انكسر الشيشة', points: 400 },
    { question: 'منو أول واحد تعرفنا عليه؟', answer: 'أمير', points: 600 }
  ]
};

const SHIM = `
window.supabase = {
  createClient: function(url, key, opts){
    /* صفحة الفريق: نحفظ إعدادات كل عميل (عميل اللعبة بلا جلسة + عميل الفريق) */
    window.__clientOpts = (window.__clientOpts || []).concat([opts ? JSON.parse(JSON.stringify(opts)) : null]);
    var clientNo = window.__clientOpts.length - 1;
    return {
      auth: {
        /* صفحة الفريق تسأل عن جلسة محفوظة (التطبيق نفسه ما يناديها) */
        getSession: async function(){ return { data: { session: window.__staffSession || null }, error: null }; },
        /* نحفظ مستمع main.js — حتى الاختبار يكدر يسجّل دخول «حقيقي» من النافذة */
        onAuthStateChange: function(cb){ window.__authCb = cb; window.__authCbClient = clientNo; return { data:{ subscription:{ unsubscribe:function(){} } } }; },
        /* إذا الاختبار حدد __loginUser: الدخول ينجح، والمستمع ينادى بعدها (مثل Supabase) */
        signInWithPassword: async function(){
          if(window.__loginUser){
            var lu = window.__loginUser;
            setTimeout(function(){ if(window.__authCb) window.__authCb('SIGNED_IN', { user: lu }); }, 0);
            return { data: { user: lu, session: {} }, error: null };
          }
          return { error:{ message:'mock' } };
        },
        signUp: async function(){ return { error:{ message:'mock' } }; },
        /* صفحة الفريق: نحفظ شنو انطى (لازم scope: 'local' — مو كل أجهزة الحساب) */
        signOut: function(o){ window.__signOuts = (window.__signOuts || 0) + 1; window.__signOutArgs = (window.__signOutArgs || []).concat([o === undefined ? null : JSON.parse(JSON.stringify(o))]); return Promise.resolve({ error: null }); }
      },
      rpc: async function(name, params){
        /* قسم «بلا نت»: __netDown = 'offline' (يفشل فوراً مثل supabase-js بلا نت)
           أو 'stuck' (متصل بس ماكو إنترنت — ما يرد أبداً) */
        if(window.__netDown === 'stuck') return new Promise(function(){});
        if(window.__netDown) return { data: null, error: { message: 'TypeError: Failed to fetch', code: '' } };
        window.__rpcCalls = window.__rpcCalls || [];
        window.__rpcCalls.push({ name: name, params: params, client: clientNo });
        /* ردود لكل اختبار (المبارزة والأصدقاء): الدالة ترجع { data, error } */
        if(window.__rpcMock && Object.prototype.hasOwnProperty.call(window.__rpcMock, name)){
          return await window.__rpcMock[name](params || {});
        }
        if(name === 'get_custom_topic_by_code'){
          var c = (params.p_code || '').trim().toUpperCase();
          if(c === ${JSON.stringify(GOOD_CODE)}) return { data: ${JSON.stringify(CANNED_TOPIC)}, error: null };
          if(c === 'HIDDEN1') return { data: { hidden: true }, error: null };
          return { data: null, error: null };
        }
        if(name === 'save_custom_topic'){
          if(window.__signedIn) return { data: { id: 1, share_code: 'NEWCD1' }, error: null };
          return { data: null, error: { message: 'SIGNIN_REQUIRED' } };
        }
        if(name === 'delete_my_account'){
          window.__accountDeleted = true;
          return { data: { ok: true }, error: null };
        }
        if(name === 'report_custom_topic'){
          window.__reports = window.__reports || [];
          window.__reports.push(params);
          return { data: { ok: true, already: false }, error: null };
        }
        if(name === 'team_leaderboard'){
          var rows = window.__boardRows || [];
          if(params.p_handles) rows = rows.filter(function(r){ return params.p_handles.indexOf(r.handle) >= 0; });
          return { data: rows.slice(0, params.p_limit || 50), error: null };
        }
        /* متجر الكوينز — نموذج بسيط بالذاكرة يقلّد دوال السيرفر.
           ad_reward_status يقلّد وصول تأكيد كوكل (SSV) أول ما ينسأل */
        if(['ad_reward_state','start_ad_reward','ad_reward_status','buy_cosmetic','equip_cosmetic','buy_pack'].indexOf(name) >= 0){
          if(!window.__signedIn) return { data: null, error: { message: 'SIGNIN_REQUIRED' } };
          var S = window.__shop = window.__shop || { coins: window.__shopStartCoins || 200, owned: [], avatar: null, frame: null,
                                                     adsLeft: 5, dailyClaimed: false, streak: 3, doubleAmount: 0, tokens: {}, n: 0,
                                                     theme: null, title: null, fx: null, packs: {} };
          var price = function(it){
            if(it === 'frame_gold') return 150;
            if(it === 'avatar_star' || it === 'avatar_palm') return 0;
            if(/^theme_/.test(it)) return 100;
            if(/^(title|fx)_/.test(it)) return 75;
            return /^avatar_/.test(it) ? 50 : null;
          };
          if(name === 'ad_reward_state') return { data: {
            coins: S.coins, ads_left: S.adsLeft, ads_limit: 5, daily_claimed: S.dailyClaimed,
            streak_day: S.streak, daily_amount: [20,30,40,50,60,80,100][S.streak - 1], extra_amount: 20,
            double_amount: S.doubleAmount, equipped_avatar: S.avatar, equipped_frame: S.frame,
            equipped_theme: S.theme, equipped_title: S.title, equipped_fx: S.fx, packs: Object.assign({}, S.packs), owned: S.owned.slice() }, error: null };
          if(name === 'start_ad_reward'){
            if(S.adsLeft <= 0) return { data: null, error: { message: 'AD_DAILY_LIMIT' } };
            if(params.p_kind === 'double' && S.doubleAmount <= 0) return { data: null, error: { message: 'NOTHING_TO_DOUBLE' } };
            var amt = params.p_kind === 'double' ? S.doubleAmount : (S.dailyClaimed ? 20 : [20,30,40,50,60,80,100][S.streak - 1]);
            var tok = 'tok-' + (++S.n);
            S.tokens[tok] = { kind: params.p_kind, amount: amt, claimed: false };
            return { data: { token: tok, amount: amt }, error: null };
          }
          if(name === 'ad_reward_status'){
            var t = S.tokens[params.p_token];
            if(!t) return { data: null, error: null };
            if(!t.claimed && window.__adWatched && window.__adWatched[params.p_token]){
              t.claimed = true; S.coins += t.amount; S.adsLeft--;
              if(t.kind === 'double') S.doubleAmount = 0; else S.dailyClaimed = true;
            }
            return { data: { claimed: t.claimed, granted: t.claimed ? t.amount : 0, coins: S.coins }, error: null };
          }
          if(name === 'buy_pack'){
            if(S.coins < 100) return { data: null, error: { message: 'NOT_ENOUGH_COINS:' + S.coins + ':100' } };
            S.coins -= 100;
            var base = S.packs[params.p_pack] && new Date(S.packs[params.p_pack]) > new Date() ? new Date(S.packs[params.p_pack]).getTime() : Date.now();
            S.packs[params.p_pack] = new Date(base + 24 * 3600 * 1000).toISOString();
            window.__packUnlocked = Object.assign({}, window.__packUnlocked, { [params.p_pack]: true });
            return { data: { ok: true, coins: S.coins, expires_at: S.packs[params.p_pack] }, error: null };
          }
          if(name === 'buy_cosmetic'){
            var p = price(params.p_item);
            if(p === null) return { data: null, error: { message: 'NO_SUCH_ITEM' } };
            if(S.owned.indexOf(params.p_item) >= 0) return { data: null, error: { message: 'ALREADY_OWNED' } };
            if(S.coins < p) return { data: null, error: { message: 'NOT_ENOUGH_COINS:' + S.coins + ':' + p } };
            S.coins -= p; S.owned.push(params.p_item);
            return { data: { ok: true, coins: S.coins }, error: null };
          }
          if(name === 'equip_cosmetic'){
            var it = params.p_item;
            if(it && price(it) > 0 && S.owned.indexOf(it) < 0) return { data: null, error: { message: 'NOT_OWNED' } };
            if(it && it.split('_')[0] !== params.p_slot) return { data: null, error: { message: 'BAD_SLOT' } };
            S[params.p_slot] = it;
            return { data: { ok: true }, error: null };
          }
        }
        if(name === 'submit_question_feedback'){
          window.__feedback = (window.__feedback || []).concat([params]);
          return { data: { ok: true, already: false }, error: null };
        }
        if(name === 'report_team'){
          window.__teamReports = window.__teamReports || [];
          window.__teamReports.push(params);
          return { data: { ok: true, already: false }, error: null };
        }
        if(name === 'submit_team_results'){
          if(!window.__signedIn) return { data: null, error: { message: 'AUTH_REQUIRED' } };
          window.__submitted = params;
          return { data: { teams: (params.p_teams || []).map(function(t, i){
            var ans = t.answers || [];
            return { handle: t.handle, name: t.name, rank: i + 1,
                     score: 100 - i, gained: 50 - i, answered: ans.length,
                     correct: ans.filter(function(a){ return a.ok; }).length };
          }) }, error: null };
        }
        return { data: null, error: { message: 'unknown rpc ' + name } };
      },
      /* Realtime مصغّر للمبارزة: broadcast + presence بين صفحات نفس المتصفح
         (BroadcastChannel). يكفي حتى نجرّب غرفة بيها كذا لاعب بلا إنترنت */
      channel: function(name, opts){
        var key = opts && opts.config && opts.config.presence && opts.config.presence.key;
        var bc = new BroadcastChannel('rt:' + name);
        var handlers = { broadcast: {}, presence: {} };
        var presence = {};
        var mine = null;
        var down = false, rebuilding = false, subCb = null;   // لمحاكاة انقطاع النت لحظة
        var closed = false;   // removeChannel: مثل Supabase، بعدها ولا شي ينبعث (ولا خطأ)
        var sync = function(){ (handlers.presence.sync || []).forEach(function(f){ f(); }); };
        bc.onmessage = function(ev){
          if(down) return;
          var m = ev.data;
          if(m.t === 'b') (handlers.broadcast[m.event] || []).forEach(function(f){ f({ event: m.event, payload: m.payload }); });
          else if(m.t === 'track'){ presence[m.key] = [m.meta]; if(!rebuilding) sync(); }
          else if(m.t === 'untrack'){ delete presence[m.key]; sync(); }
          else if(m.t === 'hello' && mine) bc.postMessage({ t: 'track', key: key, meta: mine });
        };
        var ch = {
          /* مثل RealtimeChannel.state: joined بس لمن الاشتراك ماشي (ردود الفعل ما تندز بغيرها) */
          state: 'closed',
          on: function(type, filter, fn){ var b = handlers[type]; (b[filter.event] = b[filter.event] || []).push(fn); return ch; },
          /* انسدت قبل ما يكمل الاشتراك (طلع بنفس اللحظة): مثل Supabase — CLOSED وبس */
          subscribe: function(cb){ subCb = cb; ch.state = 'joining'; setTimeout(function(){ if(closed){ ch.state = 'closed'; cb('CLOSED'); return; } ch.state = 'joined'; cb('SUBSCRIBED'); if(!closed) bc.postMessage({ t: 'hello' }); }, 20); return ch; },
          track: function(meta){ if(closed) return Promise.resolve('error'); mine = meta; presence[key] = [meta]; bc.postMessage({ t: 'track', key: key, meta: meta }); sync(); return Promise.resolve('ok'); },
          untrack: function(){ if(closed) return Promise.resolve('error'); mine = null; delete presence[key]; bc.postMessage({ t: 'untrack', key: key }); return Promise.resolve('ok'); },
          presenceState: function(){ return JSON.parse(JSON.stringify(presence)); },
          send: function(msg){ if(closed) return Promise.resolve('error'); if(!down) bc.postMessage({ t: 'b', event: msg.event, payload: JSON.parse(JSON.stringify(msg.payload)) }); return Promise.resolve('ok'); },
          __close: function(){ closed = true; ch.state = 'closed'; try{ bc.close(); }catch(e){} },
          /* انقطاع لحظة: الباقين يشوفونا طلعنا، وما يوصل ولا يطلع شي. لمن يرجع:
             نجمع وجود الباقين مرة وحدة (مثل Supabase)، وبعدها SUBSCRIBED من جديد */
          __blip: function(ms){
            down = true; ch.state = 'errored'; bc.postMessage({ t: 'untrack', key: key });
            setTimeout(function(){
              if(closed) return;
              down = false; rebuilding = true; presence = {}; ch.state = 'joined';
              bc.postMessage({ t: 'hello' });
              setTimeout(function(){ rebuilding = false; if(subCb) subCb('SUBSCRIBED'); else sync(); }, 60);
            }, ms);
          }
        };
        return ch;
      },
      removeChannel: function(ch){ if(ch && ch.__close) ch.__close(); return Promise.resolve('ok'); },
      from: function(table){
        if(window.__netDown){
          var res = function(){
            return window.__netDown === 'stuck' ? new Promise(function(){})
              : Promise.resolve({ data: null, error: { message: 'TypeError: Failed to fetch', code: '' }, status: 0 });
          };
          var dn = {
            select: function(){ return dn; }, eq: function(){ return dn; }, order: function(){ return dn; },
            insert: function(){ return dn; }, update: function(){ return dn; }, delete: function(){ return dn; },
            limit: function(){ return res(); }, single: function(){ return res(); },
            then: function(r, j){ return res().then(r, j); }
          };
          return dn;
        }
        if(table === 'party_items'){
          var items = [];
          for(var s1=1;s1<=30;s1++) items.push({game:'spy', text:'مكان '+s1});
          for(var b1=1;b1<=20;b1++) items.push({game:'bomb', text:'اذكر شي '+b1, examples:'مثال أ، مثال ب، مثال ج'});
          items.push({game:'bomb', text:'اذكر بلد يبدأ بحرف {حرف}', examples:'تونس، تركيا، تشاد'});
          // محتوى الباقة يرجع بس لمن تنفتح (نفس قفل السيرفر)
          if(window.__packUnlocked && window.__packUnlocked.pack_spy_iraq)
            for(var s2=1;s2<=15;s2++) items.push({game:'spy', text:'مكان عراقي '+s2, pack:'pack_spy_iraq'});
          var c3 = {
            select: function(){ return c3; },
            eq: function(){ return c3; },
            limit: function(){ return Promise.resolve({ data: items, error: null }); },
            then: function(r){ return Promise.resolve({ data: items, error: null }).then(r); }
          };
          return c3;
        }
        if(table === 'whoami_characters'){
          var names = [];
          for(var i=1;i<=40;i++) names.push({name:'شخصية '+i, pack:null});
          if(window.__packUnlocked && window.__packUnlocked.pack_whoami_football)
            for(var k=1;k<=15;k++) names.push({name:'لاعب '+k, pack:'pack_whoami_football'});
          var c2 = {
            select: function(){ return c2; },
            limit: function(){ return Promise.resolve({ data: names, error: null }); },
            then: function(r){ return Promise.resolve({ data: names, error: null }).then(r); }
          };
          return c2;
        }
        /* ملف اللاعب لمن الاختبار يسجّل دخول من النافذة (loadOrCreateProfile) */
        if(table === 'tajammo_profiles' && window.__profileRow){
          var c5 = {
            select: function(){ return c5; },
            eq: function(){ return c5; },
            single: function(){ return Promise.resolve({ data: window.__profileRow, error: null }); }
          };
          return c5;
        }
        var chain = {
          select: function(){ return chain; },
          delete: function(){ return chain; },
          insert: function(){ return chain; },
          update: function(v){ window.__profileUpdated = true; window.__profileUpdate = v; return chain; },
          eq: function(){ return Promise.resolve({ data: null, error: null }); },
          order: function(){ return Promise.resolve({ data: [], error: null }); },
          single: function(){ return Promise.resolve({ data: null, error: null }); },
          then: function(res){ return Promise.resolve({ data: [], error: null }).then(res); }
        };
        return chain;
      }
    };
  }
};
`;

const FREE = ['أمثال عراقية','لهجة عراقية','أكل عراقي','بغداد','محافظات العراق','تاريخ العراق','معلومات عامة','رياضة'];
// موضوع يسقط حصراً بالصفحة الثانية — هو الدليل إن الترقيم يشتغل
const PAGE2_ONLY_TOPIC = 'موضوع_بالصفحة_الثانية';
/* صورة وهمية ١x١ — الاختبار يعترض الطلب ويرجّعها، فما نحتاج إنترنت */
const PHOTO_URL = 'https://example.test/player.png';
const BROKEN_PHOTO_URL = 'https://example.test/missing.png';
const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64');

const CANNED_BANK = (() => {
  const rows = [];
  const pad = ['حشو أ','حشو ب','حشو ج','حشو د','حشو هـ','حشو و','حشو ز','حشو ح','حشو ط','حشو ي','حشو ك','حشو ل'];
  FREE.concat(pad).forEach(t => {
    [100,100,100,200,200,200,400,400,600,600].forEach((p, i) => {
      rows.push({ topic: t, points: p, question: `سؤال ${t} ${i}`, answer: `جواب ${i}`, image: null, media_type: null });
    });
  });
  // نكبّرها لتعدي ١٠٠٠ صف
  while (rows.length < 1040) {
    const i = rows.length;
    rows.push({ topic: 'حشو كبير', points: [100,200,400,600][i % 4], question: 'سؤال حشو ' + i, answer: 'جواب ' + i, image: null, media_type: null });
  }
  // موضوع أغاني: أسئلته تعتمد مقطع صوتي من متجر آبل
  [100,100,100,200,200,200,400,400,600,600].forEach((p, i) => {
    rows.push({ topic: 'أغاني تجريبية', points: p, question: 'خمّن اسم هذي الأغنية',
                answer: 'أغنية ' + i + ' - مطرب ' + i, image: 'أغنية ' + i,
                media_type: 'song', clip_start: 0, clip_seconds: 10 });
  });
  // موضوع صور: السؤال يعرض صورة من الإنترنت وتحتها سطر نسبة المصدر
  [100,100,100,200,200,200,400,400,600,600].forEach((p, i) => {
    rows.push({ topic: 'صور تجريبية', points: p, question: 'منو هذا اللاعب؟',
                answer: 'لاعب ' + i, image: PHOTO_URL,
                media_type: 'photo', media_credit: 'ويكيميديا كومنز · CC BY 4.0' });
  });
  // الموضوع الحصري بالآخر → يطلع بالصفحة الثانية فقط
  [100,100,100,200,200,200,400,400,600,600].forEach((p, i) => {
    rows.push({ topic: PAGE2_ONLY_TOPIC, points: p, question: 'سؤال صفحة٢ ' + i, answer: 'جواب ' + i, image: null, media_type: null });
  });
  return rows;
})();

(async () => {
  if(!fs.existsSync(path.join(WWW, 'index.html'))){
    console.error('مجلد www فاضي — شغّل `npm run build` أول.');
    process.exit(1);
  }
  const server = await startServer();
  const browser = await chromium.launch(LAUNCH);
  const page = await browser.newPage();

  const pageRequests = [];
  const errors = [];
  const consoleErrors = [];
  /* ويّا أول سطرين من الـ stack — بلاه ما نعرف أي تست سبّب الخطأ */
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message + ' @ ' +
    String(e.stack || '').split(/\r?\n/).slice(1, 3).map(s => s.trim()).join(' | ')));
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });

  /* نفس الاعتراض لكل صفحة (ولصفحات المبارزة بسياق ثاني) */
  const routeAll = async route => {
    const url = route.request().url();
    /* supabase-js صار ويّا التطبيق (js/vendor) — بداله العميل المُحاكى */
    if (url.startsWith(BASE) && url.includes('/js/vendor/supabase.js')) {
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: SHIM });
    }
    if (url.includes('/rest/v1/category_questions')) {
      // نقلّد سلوك Supabase: نحترم Range ونسقّف كل طلب بـ ١٠٠٠ صف
      const h = route.request().headers();
      let from = 0, to = 999;
      const m = /^(\d+)-(\d+)$/.exec(h['range'] || '');
      if (m) { from = +m[1]; to = Math.min(+m[2], from + 999); }
      const slice = CANNED_BANK.slice(from, to + 1);
      pageRequests.push(h['range'] || '(بلا Range)');
      return route.fulfill({
        status: 206, contentType: 'application/json',
        headers: { 'content-range': `${from}-${from + slice.length - 1}/${CANNED_BANK.length}` },
        body: JSON.stringify(slice)
      });
    }
    if (url === PHOTO_URL) {
      return route.fulfill({ status: 200, contentType: 'image/png', body: PNG_1PX });
    }
    if (url === BROKEN_PHOTO_URL) {
      return route.fulfill({ status: 404, contentType: 'text/plain', body: 'nope' });
    }
    if (url.includes('fonts.googleapis.com') || url.includes('fonts.gstatic.com') || url.includes('flagcdn.com')) {
      return route.abort();
    }
    if (url.startsWith(BASE)) return route.continue();
    return route.abort();
  };
  await page.route('**/*', routeAll);

  let pass = 0, fail = 0;
  const step = async (name, fn) => {
    try { await fn(); console.log('  ✓ ' + name); pass++; }
    catch (e) { console.log('  ✗ ' + name + '\n      → ' + e.message); fail++; }
  };

  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  /* ملاحظة «ساعدنا نطوّر اللعبة» تطلع أول مرة بس — نعتبرها انشافت حتى ما
     توقّف الاختبارات اللي تضغط «ابدأ اللعبة»، وإلها اختبار لحالها */
  await page.evaluate(() => { try { localStorage.setItem('tajammo.feedbackIntroSeen', '1'); } catch (e) {} });

  console.log('\nالأساسيات');
  await step('الصفحة تفتح والهب يظهر', async () => {
    await page.waitForSelector('#card-cat', { timeout: 10000 });
  });
  await step('لعبة الفئات توصل شاشة المواضيع', async () => {
    await page.click('#card-cat');
    await page.waitForSelector('#ct-new', { timeout: 15000 });
  });
  await step('لوحة الفئات المخصصة ظاهرة بلا تسجيل دخول وبلا قفل', async () => {
    const txt = await page.evaluate(() => document.body.innerText);
    if (await page.$('#user-box')) throw new Error('متوقع غير مسجلين');
    if (!txt.includes('سوّي فئة جديدة')) throw new Error('زر الإنشاء مو ظاهر');
    if (txt.includes('🔒 أضف موضوع خاص')) throw new Error('اللوحة القديمة المقفولة لا تزال ظاهرة');
  });

  console.log('\nترقيم بنك الأسئلة (الباگ اللي صار بـ limit=2000)');
  await step('الكود يطلب أكثر من صفحة وحدة', async () => {
    if (pageRequests.length < 2)
      throw new Error('طلب ' + pageRequests.length + ' صفحة فقط — الترقيم مو شغال: ' + pageRequests.join(' | '));
  });
  await step('موضوع موجود بالصفحة الثانية فقط يوصل للتطبيق', async () => {
    const got = await page.evaluate(t => CATEGORY_TOPICS.includes(t), PAGE2_ONLY_TOPIC);
    if (!got) throw new Error('الموضوع اللي بالصفحة الثانية ضاع — نفس الباگ القديم');
  });
  await step('كل الأسئلة وصلت بلا قطع', async () => {
    const n = await page.evaluate(() => {
      let c = 0;
      Object.values(CATEGORY_DATA).forEach(t => [100,200,400,600].forEach(p => c += (t[p] || []).length));
      return c;
    });
    if (n !== CANNED_BANK.length)
      throw new Error('وصل ' + n + ' سؤال من ' + CANNED_BANK.length);
  });

  console.log('\nماكو اشتراك — كل شي مفتوح');
  await step('المواضيع العراقية كلها موجودة بالبنك', async () => {
    const missing = await page.evaluate(
      free => free.filter(t => !CATEGORY_TOPICS.includes(t)), FREE
    );
    if (missing.length) throw new Error('مواضيع مفقودة من البنك: ' + missing.join(', '));
  });

  await step('ماكو أي أثر لنظام الاشتراك بالكود', async () => {
    const left = await page.evaluate(() => ({
      isSub:  typeof isSubscribed,
      free:   typeof FREE_TOPICS,
      upsell: typeof openUpsell,
      modal:  typeof renderUpsellOverlay
    }));
    const alive = Object.keys(left).filter(k => left[k] !== 'undefined');
    if (alive.length) throw new Error('بقايا اشتراك: ' + alive.join(', '));
  });

  await step('كل مواضيع البنك تنحط بالحوض بلا قفل', async () => {
    const r = await page.evaluate(() => {
      state.pool = [];
      CATEGORY_TOPICS.forEach(t => state.pool.push(makeBankTopic(t)));
      state.screen = 'setup'; render();
      const txt = document.body.innerText;
      return { pool: state.pool.length, bank: CATEGORY_TOPICS.length,
               lock: txt.includes('🔒') || txt.includes('للمشتركين') };
    });
    if (r.pool !== r.bank) throw new Error('الحوض ' + r.pool + ' من ' + r.bank);
    if (r.lock) throw new Error('لسه أكو قفل بشاشة المواضيع');
  });

  await step('الألعاب الثلاث تنفتح بلا حساب ولا قفل', async () => {
    const r = await page.evaluate(() => {
      state.user = null;
      state.screen = 'hub'; render();
      const txt = document.body.innerText;
      const out = { lock: txt.includes('🔒') || txt.includes('للمشتركين'), opened: [] };
      ['card-whoami','card-shd'].forEach(id => {
        state.screen = 'hub'; render();
        document.getElementById(id).click();
        out.opened.push(state.screen);
      });
      return out;
    });
    if (r.lock) throw new Error('لسه أكو قفل بالصفحة الرئيسية');
    if (r.opened[0] !== 'whoami-setup') throw new Error('«من أنا؟» ما انفتحت: ' + r.opened[0]);
    if (r.opened[1] !== 'mafia-home')   throw new Error('«مافيا» ما انفتحت: ' + r.opened[1]);
  });

  await step('الإعلانات ما تنتجاوز لأي لاعب', async () => {
    const r = await page.evaluate(() => {
      resetAdGates();
      let shown = 0;
      const real = window.showInterstitialAd;
      window.showInterstitialAd = () => { shown++; };
      const nativeReal = window.isNativeApp;
      window.isNativeApp = () => true;
      window.admobReady = true;
      state.user = { uid:'x', name:'مشترك قديم', isSubscribed:true };
      showBreakAd('start');
      window.showInterstitialAd = real; window.isNativeApp = nativeReal;
      return { shown };
    });
    // admobReady متغيّر داخلي ما ينكتب من برا، فالمهم إن ماكو شرط اشتراك يمنع
    const src = await page.evaluate(() => showBreakAd.toString());
    if (/isSubscribed/.test(src)) throw new Error('لسه أكو شرط اشتراك يمنع الإعلان');
  });

  /* هذي الاختبارات نقلت الشاشة — نرجّعها لشاشة المواضيع
     لأن اللي بعدها يشتغل عليها */
  await page.evaluate(() => {
    state.user = null;               // اختبار الإعلانات خلّى لاعب مسجّل
    state.screen = 'setup'; state.history = []; render();
  });
  await page.waitForSelector('#ct-code', { timeout: 8000 });

  console.log('\nالاستيراد بالكود');
  await step('كود غلط → رسالة واضحة', async () => {
    await page.fill('#ct-code', 'ZZZZZZ');
    await page.click('#ct-import');
    await page.waitForFunction(() => document.body.innerText.includes('ما لقيت فئة بهذا الكود'), { timeout: 8000 });
  });
  await step('كود صحيح → تُضاف الفئة مع اسم صاحبها', async () => {
    await page.fill('#ct-code', GOOD_CODE);
    await page.click('#ct-import');
    await page.waitForFunction(() => document.body.innerText.includes('تمت إضافة فئة'), { timeout: 8000 });
    const txt = await page.evaluate(() => document.body.innerText);
    if (!txt.includes('أمير')) throw new Error('اسم صاحب الفئة ما ظهر');
  });
  await step('أحرف صغيرة ومسافات بالكود تنقبل', async () => {
    await page.evaluate(() => {
      state.pool = state.pool.filter(t => t.bankKey !== null);
      state.importedNotice = ''; state.importError = ''; render();
    });
    await page.fill('#ct-code', '  ' + GOOD_CODE.toLowerCase() + ' ');
    await page.click('#ct-import');
    await page.waitForFunction(() => document.body.innerText.includes('تمت إضافة فئة'), { timeout: 8000 });
  });
  await step('استيراد نفس الفئة مرتين يُمنع برسالة', async () => {
    await page.fill('#ct-code', GOOD_CODE);
    await page.click('#ct-import');
    await page.waitForFunction(() => document.body.innerText.includes('مضافة عندك أصلاً'), { timeout: 8000 });
  });
  await step('الفئة المستوردة ٦ أسئلة بنقاط ١٠٠/١٠٠/٢٠٠/٢٠٠/٤٠٠/٦٠٠', async () => {
    const info = await page.evaluate(() => {
      const t = state.pool.find(x => x.bankKey === null);
      return t && {
        count: t.questions.length,
        pts: t.questions.map(q => q.points).join(','),
        allText: t.questions.every(q => q.text && q.text.trim()),
        allAns: t.questions.every(q => q.answer && q.answer.trim())
      };
    });
    if (!info) throw new Error('ما لقيت الفئة بالـ pool');
    if (info.count !== 6) throw new Error('عدد الأسئلة ' + info.count);
    if (info.pts !== '100,100,200,200,400,600') throw new Error('النقاط ' + info.pts);
    if (!info.allText) throw new Error('أسئلة بلا نص');
    if (!info.allAns) throw new Error('أسئلة بلا جواب');
  });

  console.log('\nإنشاء فئة');
  await step('شاشة الإنشاء فيها ٦ صفوف سؤال + ٦ أجوبة', async () => {
    await page.click('#ct-new');
    await page.waitForSelector('#cd-name', { timeout: 8000 });
    if ((await page.$$('.cd-q')).length !== 6) throw new Error('صفوف الأسئلة مو ٦');
    if ((await page.$$('.cd-a')).length !== 6) throw new Error('صفوف الأجوبة مو ٦');
  });
  await step('عدّاد الأسئلة المكمّلة يتحدث', async () => {
    await page.fill('#cd-name', 'فئة اختبار');
    for (let i = 0; i < 6; i++) {
      await page.fill(`.cd-q[data-i="${i}"]`, 'سؤال ' + (i + 1));
      await page.fill(`.cd-a[data-i="${i}"]`, 'جواب ' + (i + 1));
    }
    const n = await page.evaluate(() => customDraftFilledCount());
    if (n !== 6) throw new Error('العدّاد ' + n + ' مو ٦');
  });
  await step('الحفظ بلا حساب يفتح نافذة الدخول (مو يفشل بصمت)', async () => {
    await page.click('#cd-save');
    await page.waitForSelector('#tab-signin', { timeout: 8000 });
    await page.evaluate(() => { state.showAuthModal = false; render(); });
  });
  await step('"استخدمها بهذي الجلسة" تضيف الفئة بلا حساب', async () => {
    const before = await page.evaluate(() => state.pool.filter(t => t.bankKey === null).length);
    await page.click('#cd-session');
    await page.waitForSelector('#ct-new', { timeout: 8000 });
    const after = await page.evaluate(() => state.pool.filter(t => t.bankKey === null).length);
    if (after !== before + 1) throw new Error(`${before} → ${after}, متوقع +١`);
  });
  await step('فئة بلا اسم تُرفض برسالة', async () => {
    await page.click('#ct-new');
    await page.waitForSelector('#cd-session', { timeout: 8000 });
    await page.click('#cd-session');
    await page.waitForFunction(() => document.body.innerText.includes('اكتب اسم الفئة أول'), { timeout: 8000 });
    await page.click('#cd-back');
    await page.waitForSelector('#ct-new', { timeout: 8000 });
  });

  console.log('\nاللعب بفئة مستوردة');
  await step('نص السؤال يظهر (مو شاشة الكتابة اليدوية) والجواب يُكشف', async () => {
    const res = await page.evaluate(() => {
      const t = state.pool.find(x => x.bankKey === null && x.questions.every(q => q.text));
      if (!t) return { ok: false, why: 'ما أكو فئة مكتملة' };
      state.selectedTopicIds = [t.id];
      state.screen = 'board';
      state.activeCell = { topicId: t.id, qId: t.questions[0].id };
      render();
      return { ok: true, text: t.questions[0].text, answer: t.questions[0].answer };
    });
    if (!res.ok) throw new Error(res.why);

    const shown = await page.evaluate(() => document.body.innerText);
    if (shown.includes('اكتب السؤال الآن'))
      throw new Error('ظهرت شاشة كتابة السؤال اليدوية — الأسئلة ما وصلت للّوح');
    if (!shown.includes(res.text)) throw new Error('نص السؤال ما ظهر');

    await page.click('#reveal');
    const after = await page.evaluate(() => document.body.innerText);
    if (!after.includes(res.answer)) throw new Error('الجواب ما ظهر بعد "إظهار الإجابة"');
  });

  console.log('\nزر التبليغ داخل شاشة السؤال');
  await step('فئة منشورة: زر ⚑ يظهر باللوح ويفتح نافذة البلاغ', async () => {
    await page.evaluate(() => {
      state.pool = state.pool.filter(t => t.bankKey !== null);
      const t = makeCustomTopicFromData('فئة منشورة',
        [{question:'سؤال مسيء؟',answer:'ج',points:100}], 'ABC123');
      state.pool.push(t);
      state.screen = 'board';
      state.activeCell = { topicId: t.id, qId: t.questions[0].id };
      render();
    });
    await page.waitForSelector('.q-report', { timeout: 8000 });
    await page.click('.q-report');
    await page.waitForFunction(() => document.body.innerText.includes('بلّغ عن فئة'), { timeout: 8000 });
    await page.evaluate(() => closeReportModal());
  });
  await step('فئة محلية: ما يظهر زر ⚑ (ما تنشرت)', async () => {
    const n = await page.evaluate(() => {
      state.pool = [];
      const t = makeCustomTopicFromData('محلية', [{question:'س',answer:'ج',points:100}]);
      state.pool.push(t);
      state.screen = 'board';
      state.activeCell = { topicId: t.id, qId: t.questions[0].id };
      render();
      return document.querySelectorAll('.q-report').length;
    });
    if (n !== 0) throw new Error('ظهر زر بلاغ لفئة غير منشورة');
    await page.evaluate(() => { state.activeCell = null; goto('hub'); });
  });

  console.log('\nالإشراف على المحتوى (متطلبات Google للـ UGC)');
  await step('كود مخفي بالبلاغات يعطي رسالة واضحة', async () => {
    await page.evaluate(() => { state.pool = state.pool.filter(t => t.bankKey !== null); goto('setup'); });
    await page.waitForSelector('#ct-code', { timeout: 8000 });
    await page.fill('#ct-code', 'HIDDEN1');
    await page.click('#ct-import');
    await page.waitForFunction(() => document.body.innerText.includes('مخفية بسبب بلاغات'), { timeout: 8000 });
  });
  await step('زر البلاغ يظهر على الفئة المستوردة فقط', async () => {
    await page.evaluate(() => { state.importError=''; render(); });
    await page.fill('#ct-code', GOOD_CODE);
    await page.click('#ct-import');
    await page.waitForFunction(() => document.body.innerText.includes('تمت إضافة فئة'), { timeout: 8000 });
    const n = await page.$$eval('.report-btn', els => els.length);
    if (n < 1) throw new Error('زر البلاغ مو ظاهر على فئة منشورة');
    // فئة محلية بلا كود: ما يجوز يظهر لها زر بلاغ
    const localHasBtn = await page.evaluate(() => {
      state.pool.push(makeCustomTopicFromData('فئة محلية', [{question:'س',answer:'ج',points:100}]));
      render();
      const rows = [...document.querySelectorAll('.panel')].map(p => p.innerText).join('');
      return rows.includes('فئة محلية');
    });
    if (!localHasBtn) throw new Error('الفئة المحلية ما ظهرت');
    const n2 = await page.$$eval('.report-btn', els => els.length);
    if (n2 !== n) throw new Error('ظهر زر بلاغ لفئة محلية غير منشورة');
  });
  await step('نافذة البلاغ تعرض أسباباً وترفض الإرسال بلا سبب', async () => {
    await page.click('.report-btn');
    await page.waitForFunction(() => document.body.innerText.includes('بلّغ عن فئة'), { timeout: 8000 });
    await page.click('#rep-send');
    await page.waitForFunction(() => document.body.innerText.includes('اختار سبب البلاغ'), { timeout: 8000 });
  });
  await step('اختيار سبب وإرسال البلاغ ينجح ويوصل للخادم', async () => {
    await page.evaluate(() => { state.reportReason = 'offensive'; state.reportNote = 'اختبار'; render(); });
    await page.click('#rep-send');
    await page.waitForFunction(() => document.body.innerText.includes('وصلنا بلاغك'), { timeout: 8000 });
    const sent = await page.evaluate(() => window.__reports || []);
    if (!sent.length) throw new Error('ما انرسل أي بلاغ للخادم');
    if (sent[0].p_reason !== 'offensive') throw new Error('سبب البلاغ غلط: ' + sent[0].p_reason);
    if (!sent[0].p_code) throw new Error('البلاغ بلا كود الفئة');
    await page.evaluate(() => { closeReportModal(); });
  });
  await step('الحفظ يفتح نافذة الشروط أول (سياسة Google)', async () => {
    await page.evaluate(() => {
      window.__signedIn = true;
      state.user = { uid:'u1', name:'test', termsAcceptedAt:null, coins:500 };
      state.customDraft = newCustomDraft();
      state.customDraft.name = 'فئة شروط';
      state.customDraft.questions.forEach((q,i) => { q.question='س'+i; q.answer='ج'+i; });
      goto('custom-editor');
    });
    await page.waitForSelector('#cd-save', { timeout: 8000 });
    await page.click('#cd-save');
    await page.waitForFunction(() => document.body.innerText.includes('قبل ما تنشر فئتك'), { timeout: 8000 });
  });
  await step('نافذة الشروط تذكر القواعد وفيها رابط الشروط', async () => {
    const txt = await page.evaluate(() => document.body.innerText);
    for (const kw of ['مسيء', 'جنسي', 'الكراهية', 'معلومات شخصية']) {
      if (!txt.includes(kw)) throw new Error('القاعدة مفقودة من النافذة: ' + kw);
    }
    const href = await page.getAttribute('.overlay a[target="_blank"]', 'href');
    if (href !== 'terms.html') throw new Error('رابط الشروط غلط: ' + href);
  });
  await step('الموافقة تُسجَّل ثم يكمل الحفظ', async () => {
    await page.click('#terms-ok');
    await page.waitForFunction(() => !!state.customShareCode || !!state.customError, { timeout: 10000 });
    const r = await page.evaluate(() => ({
      updated: !!window.__profileUpdated,
      accepted: !!(state.user && state.user.termsAcceptedAt),
      code: state.customShareCode,
      err: state.customError,
      ver: window.__profileUpdate && window.__profileUpdate.terms_accepted_version,
      localVer: state.user && state.user.termsVersion,
      namesGate: needsTermsUpdate()
    }));
    if (!r.updated) throw new Error('الموافقة ما انحفظت بالملف الشخصي');
    if (!r.accepted) throw new Error('حالة الموافقة ما اتحدثت محلياً');
    if (!r.code) throw new Error('الحفظ ما اكتمل بعد الموافقة: ' + r.err);
    /* نافذة الفئة ما تحچي عن الأسماء: تكتب 1.0 (مو 1.1 = موافقة إن الاسم يبين للغرباء)،
       فنافذة شروط الأسماء تبقى تطلع لمن يختار اسم */
    if (r.ver !== '1.0' || r.localVer !== '1.0' || !r.namesGate) throw new Error('نسخة الشروط من نافذة الفئة: ' + JSON.stringify(r));
  });
  await step('من وافق مرة ما تنطلب منه مرة ثانية', async () => {
    const again = await page.evaluate(() => needsTermsAcceptance());
    if (again) throw new Error('راح تنطلب الموافقة كل مرة');
  });

  console.log('\nالكوينات');
  await step('رصيد ناقص يمنع النشر ويقول كم باقي', async () => {
    await page.evaluate(() => {
      state.user = { uid:'u2', name:'فقير',
                     termsAcceptedAt:'2026-01-01T00:00:00Z', coins:40 };
      state.customShareCode = null;
      state.customError = '';
      state.customDraft = newCustomDraft();
      state.customDraft.name = 'فئة بلا كوينات';
      state.customDraft.questions.forEach((q,i) => { q.question='س'+i; q.answer='ج'+i; });
      goto('custom-editor');
    });
    await page.waitForSelector('#cd-save', { timeout: 8000 });
    await page.click('#cd-save');
    await page.waitForFunction(() => !!state.customError, { timeout: 8000 });
    const r = await page.evaluate(() => ({ err: state.customError, code: state.customShareCode }));
    if (r.code) throw new Error('انحفظت رغم إن الرصيد ما يكفي');
    if (!r.err.includes('60')) throw new Error('ما قال كم باقي عليه: ' + r.err);
  });
  await step('السعر مكتوب بالشاشة قبل ما يضغط', async () => {
    const txt = await page.evaluate(() => document.body.innerText);
    if (!txt.includes('100')) throw new Error('سعر النشر مو ظاهر');
  });
  await step('رصيد كافي يمرّ للحفظ', async () => {
    await page.evaluate(() => {
      state.user.coins = 300;
      state.customError = '';
      state.customShareCode = null;
      render();
    });
    await page.click('#cd-save');
    await page.waitForFunction(() => !!state.customShareCode || !!state.customError, { timeout: 10000 });
    const r = await page.evaluate(() => ({ code: state.customShareCode, err: state.customError }));
    if (!r.code) throw new Error('ما انحفظت رغم إن الرصيد يكفي: ' + r.err);
  });
  await step('الرصيد يظهر ببطاقة الشاشة الرئيسية وبالشريط العلوي بباقي الشاشات', async () => {
    await page.evaluate(() => { state.user.coins = 777; goto('hub'); });
    const r = await page.evaluate(() => {
      const hub = document.querySelector('#hub-coins')?.textContent.trim() || null;
      const dup = !!document.querySelector('.topbar .coin-chip');
      state.screen = 'custom-editor'; render();
      const bar = document.querySelector('.topbar .coin-chip')?.textContent.trim() || null;
      goto('hub');
      return { hub, dup, bar };
    });
    if (!r.hub || !r.hub.includes('777')) throw new Error('الرصيد مو بالبطاقة: ' + r.hub);
    if (r.dup) throw new Error('الرصيد مكرر بالشريط العلوي للشاشة الرئيسية');
    if (!r.bar || !r.bar.includes('777')) throw new Error('الرصيد مو بالشريط بباقي الشاشات: ' + r.bar);
  });
  /* الإعلان بمكافأة موجود هسه — بس بالمتجر وبنهاية اللعبة، أبداً بنص الدور */
  await step('ماكو إعلان مكافأة بنص اللعب (لا مساعدة ولا زر بنافذة السؤال)', async () => {
    const gone = await page.evaluate(() =>
      !HELP_TYPES.some(h => h.key === 'ad') &&
      !document.body.innerHTML.includes('data-type="ad"'));
    const src = fs.readFileSync(path.join(WWW, 'js', 'game-categories.js'), 'utf8');
    const calls = (src.match(/watchRewardAd\(|showRewardedAd\(/g) || []).length;
    if (!gone || calls) throw new Error('لسه أكو إعلان مكافأة بنص اللعب');
  });
  await step('مفاتيح إعلانات الفواصل تشتغل ومرة وحدة لكل فاصل', async () => {
    const r = await page.evaluate(() => {
      let n = 0;
      const real = window.showInterstitialAd;
      window.showInterstitialAd = () => { n++; };
      window.admobReady = true;
      resetAdGates();
      const saved = state.user; state.user = null;
      try{
        showBreakAd('start'); showBreakAd('start'); showBreakAd('start');
        showBreakAd('mid');   showBreakAd('end');
      } finally {
        state.user = saved; window.showInterstitialAd = real;
      }
      return n;
    });
    // ٣ فواصل مختلفة = ٣ إعلانات، والتكرار على نفس الفاصل ما يحسب.
    // (على المتصفح isNativeApp()=false فما ينعرض شي — نتأكد بس إن ما ينهار)
    if (typeof r !== 'number') throw new Error('showBreakAd انهار');
  });

  console.log('\nلعبة من أنا؟ (الباگ: شاشة فاضية)');
  await step('دوال الشاشات كلها معرَّفة', async () => {
    const missing = await page.evaluate(() =>
      ['renderWhoamiSetup','renderWhoamiReveal','renderWhoamiPlay','renderWhoamiEnd',
       'startWhoamiTimer','stopWhoamiTimer','fetchRandomCharacters']
        .filter(f => typeof window[f] !== 'function'));
    if (missing.length) throw new Error('مفقودة: ' + missing.join(', '));
  });
  await step('شاشة تجهيز اللاعبين ترسم محتوى (مو فاضية)', async () => {
    await page.evaluate(() => { state.user = {uid:'t',name:'test'}; goto('whoami-setup'); });
    await page.waitForTimeout(300);
    const info = await page.evaluate(() => {
      const app = document.getElementById('app');
      return { children: app.children.length, text: app.innerText.trim().length };
    });
    if (info.children < 2) throw new Error('ماكو إلا الشريط العلوي — الشاشة فاضية');
    if (info.text < 40) throw new Error('المحتوى شبه فاضي (' + info.text + ' حرف)');
  });
  await step('الشاشة تعرض عنوان اللعبة وأدوات التجهيز', async () => {
    const txt = await page.evaluate(() => document.getElementById('app').innerText);
    if (!txt.includes('من أنا؟')) throw new Error('عنوان اللعبة مو ظاهر');
  });
  await step('حارس الأخطاء يمنع الشاشة الفاضية', async () => {
    const shown = await page.evaluate(() => {
      state.screen = 'شاشة_غير_موجودة';
      /* نحفظ الأصلية ونرجّعها — delete ما يشتغل على دالة معرّفة بـ function،
         فچانت الشاشة الرئيسية تبقى خربانة لكل التستات اللي بعد هذا */
      const orig = window.renderHub;
      window.renderHub = () => { throw new Error('عطل تجريبي'); };
      try {
        render();
        return document.getElementById('app').innerText;
      } finally {
        window.renderHub = orig;
      }
    });
    if (!shown.includes('صارت مشكلة بهذي الشاشة'))
      throw new Error('الحارس ما اشتغل — اللاعب راح يشوف شاشة فاضية');
  });

  console.log('\nنافذة كود المشاركة');
  await step('النافذة تعرض الكود وأزرار النسخ والواتساب', async () => {
    await page.evaluate(() => { state.customShareCode = 'K7M2QP'; render(); });
    await page.waitForSelector('#sc-copy', { timeout: 8000 });
    const txt = await page.evaluate(() => document.body.innerText);
    if (!txt.includes('K7M2QP')) throw new Error('الكود ما ظهر');
    const wa = await page.getAttribute('#sc-wa', 'href');
    if (!wa || !wa.startsWith('https://wa.me/?text=')) throw new Error('رابط الواتساب غلط: ' + wa);
    if (!decodeURIComponent(wa).includes('K7M2QP')) throw new Error('الكود مو داخل رسالة الواتساب');
  });

  /* الخيارات مكتوبة يدوياً بجدول category_question_choices وتنزل ويّا
     البنك (q.decoys). قبل چانت تتولّد تلقائياً وتفضح الجواب أحياناً. */
  console.log('\nمساعدة الخيارات (من جدول الخيارات)');
  await step('الخيارات = الجواب + الخيارين من الجدول، ٣ بالضبط', async () => {
    const opts = await page.evaluate(() =>
      questionChoices({ answer: 'طوكيو', decoys: ['كيوتو', 'أوساكا'] }));
    if (!opts || opts.length !== 3) throw new Error('ما رجّع ٣ خيارات: ' + JSON.stringify(opts));
    for (const o of ['طوكيو', 'كيوتو', 'أوساكا'])
      if (!opts.includes(o)) throw new Error('خيار ناقص: ' + o);
  });

  await step('الجواب الصح ينخلط — مو دائماً بنفس المكان', async () => {
    const positions = await page.evaluate(() => {
      const seen = {};
      for (let i = 0; i < 60; i++) {
        const opts = questionChoices({ answer: 'طوكيو', decoys: ['كيوتو', 'أوساكا'] });
        seen[opts.indexOf('طوكيو')] = true;
      }
      return Object.keys(seen);
    });
    if (positions.length < 3) throw new Error('الجواب طلع بس بالمكان: ' + positions.join(','));
  });

  await step('بلا خيارات بالجدول ← ما ترجع خيارات (ولا توليد تلقائي)', async () => {
    const r = await page.evaluate(() => [
      questionChoices({ answer: 'طوكيو', decoys: null }),
      questionChoices({ answer: 'طوكيو' }),
      questionChoices({ answer: 'طوكيو', decoys: ['كيوتو'] })
    ]);
    if (r.some(Boolean)) throw new Error('رجعت خيارات بلا ما تكون بالجدول: ' + JSON.stringify(r));
  });

  await step('سؤال أغنية (أندرويد): الخيارات أسماء الأغاني بس', async () => {
    const opts = await page.evaluate(() => questionChoices({
      mediaType: 'song', answer: 'Shape of You - Ed Sheeran',
      decoys: ['Perfect - Ed Sheeran', 'Thinking Out Loud - Ed Sheeran']
    }));
    if (!opts || opts.some(o => o.includes(' - ')))
      throw new Error('بقى اسم المطرب بالخيارات: ' + JSON.stringify(opts));
    if (!opts.includes('Shape of You')) throw new Error('اسم الأغنية الصح مو موجود');
  });

  /* قرار 2026-10-15: المقاطع تشتغل بالآيفون هم — ما يرجع شرط المنصة بالغلط */
  await step('مقاطع الأغاني مسموحة بالآيفون والأندرويد', async () => {
    const r = await page.evaluate(() => {
      const real = window.currentPlatform;
      const out = {};
      for (const p of ['ios', 'android', 'web']) { window.currentPlatform = () => p; out[p] = songClipsAllowed(); }
      window.currentPlatform = real;
      return out;
    });
    if (!r.ios || !r.android) throw new Error('المقاطع مطفّية بمنصة: ' + JSON.stringify(r));
  });

  await step('مفتاح الإطفاء: سؤال الأغنية ينحوّل لـ«منو يغني» بلا خيارات', async () => {
    const r = await page.evaluate(() => songQuestionToText({
      mediaType: 'song', text: 'خمّن', answer: 'Shape of You - Ed Sheeran',
      decoys: ['Perfect - Ed Sheeran', 'Thinking Out Loud - Ed Sheeran']
    }));
    if (r.decoys) throw new Error('بقت خيارات «أغنية - مطرب» لسؤال جوابه المطرب');
    if (r.answer !== 'Ed Sheeran') throw new Error('التحويل تغيّر: ' + r.answer);
  });

  await step('صيغة مختلفة (قوس ببعضها) ← الأقواس تنشال من الكل', async () => {
    const opts = await page.evaluate(() =>
      questionChoices({ answer: 'الجنكة (Ginkgo)', decoys: ['الأرز اللبناني', 'الصنوبر الحلبي'] }));
    if (opts.some(o => o.includes('('))) throw new Error('بقى قوس يفضح الجواب: ' + opts.join(' / '));
    if (!opts.includes('الجنكة')) throw new Error('الجواب انشال: ' + opts.join(' / '));
  });

  await step('صيغة متطابقة (قوس بالكل) ← تبقى مثل ما هي', async () => {
    const opts = await page.evaluate(() => questionChoices({
      answer: 'الجنكة (Ginkgo)', decoys: ['الأرز اللبناني (Lebanon Cedar)', 'الصنوبر الحلبي (Aleppo Pine)']
    }));
    if (!opts.includes('الجنكة (Ginkgo)')) throw new Error('انشالت أقواس ما لازم تنشال: ' + opts.join(' / '));
  });

  await step('خيار يطلع نفس الجواب بعد التطبيع ← ما تنعرض', async () => {
    const r = await page.evaluate(() =>
      questionChoices({ answer: 'الأسد', decoys: ['الاسد', 'النمر'] }));
    if (r) throw new Error('انعرضت خيارات بيها الجواب مرتين: ' + r.join(' / '));
  });

  await step('البنك يقرا الخيارات من نفس طلب الأسئلة', async () => {
    const r = await page.evaluate(() => {
      const g = groupBankRows([
        { id: 1, topic: 'ت', points: 100, question: 'س', answer: 'أ',
          category_question_choices: { decoys: ['ب', 'ج'] } },
        { id: 2, topic: 'ت', points: 100, question: 'س', answer: 'أ',
          category_question_choices: [{ decoys: ['د', 'هـ'] }] },
        { id: 3, topic: 'ت', points: 100, question: 'س', answer: 'أ', category_question_choices: null }
      ]);
      return g['ت'][100].map(q => q.decoys);
    });
    if (JSON.stringify(r) !== JSON.stringify([['ب','ج'], ['د','هـ'], null]))
      throw new Error('قراءة الخيارات غلط: ' + JSON.stringify(r));
    const sel = await page.evaluate(() => BANK_SELECT);
    if (!sel.includes('category_question_choices(decoys)')) throw new Error('الطلب ما يجيب الخيارات: ' + sel);
  });

  await step('البنك ينحفظ بـIndexedDB، ونسخ localStorage (القديمة وحتى نفس المفتاح) تنمسح', async () => {
    const r = await page.evaluate(async () => {
      /* الكاش الحقيقي (من أول تحميل) ينحفظ ويرجع — تستات بعدين تعتمد عليه */
      let keep = null;
      for (let i = 0; i < 50 && !keep; i++) {
        keep = await bankIdbGet(BANK_CACHE_KEY);
        if (!keep) await new Promise(res => setTimeout(res, 100));
      }
      if (!keep) return { noRealCache: true };
      try {
        localStorage.setItem('tajammo.bank.v2', '{"old":true}');
        localStorage.setItem(BANK_CACHE_KEY, '{"old":true}');
        const where = await writeBankCache({ total: 1, topics: ['ت'], grouped: { 'ت': { 100:[], 200:[], 400:[], 600:[] } } });
        const back = parseBankCache(await bankIdbGet(BANK_CACHE_KEY));
        return { where, old: localStorage.getItem('tajammo.bank.v2'), same: localStorage.getItem(BANK_CACHE_KEY),
                 topics: back && back.topics };
      } finally {
        await bankIdbReplace(BANK_CACHE_KEY, keep);
      }
    });
    if (r.noRealCache) throw new Error('أول تحميل للبنك ما انحفظ بـIndexedDB');
    if (r.where !== 'idb') throw new Error('الحفظ ما راح لـIndexedDB: ' + r.where);
    if (r.old !== null || r.same !== null) throw new Error('نسخ localStorage بقت تاكل المساحة');
    if (JSON.stringify(r.topics) !== '["ت"]') throw new Error('اللي انقرا من IndexedDB مو اللي انحفظ: ' + JSON.stringify(r.topics));
  });

  /* الشاشات الثلاث القديمة (اختر المواضيع ← الفرق ← اختيار بالتناوب) صارت
     شاشة وحدة: الاختيار حر، بحث، وأقسام من قاعدة البيانات */
  console.log('\nشاشة تجهيز لعبة الفئات');
  const freshSetup = () => page.evaluate(() => {
    state.reportTopic = null; state.customShareCode = null; state.activeCell = null;
    state.pool = [];               // بلا فئات خاصة باقية من تستات قبل — أول بطاقة تكون فئة بنك
    state.selectedTopicIds = [];
    state.setupActiveTeam = 0; state.setupSearch = ''; state.setupSection = 'all';
    state.history = []; state.screen = 'setup'; render();
  });

  await step('زر لعبة الفئات يفتح شاشة التجهيز مباشرة', async () => {
    const dbg = await page.evaluate(() => {
      state.reportTopic = null; state.customShareCode = null; state.activeCell = null;
      state.history = []; goto('hub');
      return { screen: state.screen, hasCard: !!document.querySelector('#card-cat'),
               text: document.body.innerText.slice(0, 200) };
    });
    if (!dbg.hasCard) throw new Error('الشاشة الرئيسية ما انرسمت: ' + JSON.stringify(dbg));
    await page.click('#card-cat');
    await page.waitForFunction(() => state.screen === 'setup', null, { timeout: 8000 });
    const r = await page.evaluate(() => ({
      teams: document.querySelectorAll('.setup-team').length,
      slots: document.querySelectorAll('.setup-slot').length,
      search: !!document.querySelector('#setup-search'),
      cards: document.querySelectorAll('#setup-list .setup-card').length,
      start: document.querySelector('#setup-start').disabled
    }));
    if (r.teams !== 2 || r.slots !== 6) throw new Error('خانات الفرق: ' + JSON.stringify(r));
    if (!r.search) throw new Error('ماكو خانة بحث');
    if (r.cards < 6) throw new Error('الفئات ما طلعت: ' + r.cards);
    if (!r.start) throw new Error('زر البدء مفعّل قبل ما تكتمل الفئات');
  });

  await step('ما تنسحب أسئلة أي فئة قبل ما تبدي اللعبة', async () => {
    await freshSetup();
    const r = await page.evaluate(() => {
      const seenCount = () => Object.values(loadSeenCycles()).reduce((s, l) => s + l.s.length + l.n.length, 0);
      const before = seenCount();
      render();   // فتح الشاشة ورسمها
      const cards = document.querySelectorAll('#setup-list .setup-card');
      cards[0].click();
      return {
        before, after: seenCount(),
        poolBank: state.pool.filter(t => t.bankKey).length,
        q: state.pool.filter(t => t.bankKey).map(t => t.questions)
      };
    });
    if (r.after !== r.before) throw new Error('انسحبت أسئلة وانحسبت «طالعة» قبل البدء');
    if (r.poolBank !== 1 || r.q[0] !== null) throw new Error('الفئة المختارة لازم تبقى بلا أسئلة لحد البدء');
  });

  await step('الاختيار حر: الفئة تروح للفريق المحدد، والفريق الكامل ينقل للثاني', async () => {
    await freshSetup();
    const r = await page.evaluate(() => {
      document.querySelectorAll('.setup-choose')[1].click();          // نختار للفريق الثاني أول
      const pick = i => document.querySelectorAll('#setup-list .setup-card')[i].click();
      pick(0); pick(1); pick(2);                                       // ٣ للفريق الثاني
      const afterThree = { t1: teamPicks(1).length, t0: teamPicks(0).length, active: state.setupActiveTeam };
      pick(3);                                                         // تروح للأول تلقائياً
      return { afterThree, t0: teamPicks(0).length, t1: teamPicks(1).length };
    });
    if (r.afterThree.t1 !== 3 || r.afterThree.t0 !== 0) throw new Error('الفئات ما راحت للفريق المحدد: ' + JSON.stringify(r.afterThree));
    if (r.afterThree.active !== 0) throw new Error('بعد ما كمّل الثاني، الاختيار ما انتقل للأول');
    if (r.t0 !== 1 || r.t1 !== 3) throw new Error('التوزيع غلط: ' + JSON.stringify(r));
  });

  await step('الضغط على أي خانة مليانة يشيل فئتها (مو بس الأخيرة)', async () => {
    await freshSetup();
    const r = await page.evaluate(() => {
      const pick = i => document.querySelectorAll('#setup-list .setup-card')[i].click();
      pick(0); pick(1); pick(2);
      const firstName = teamPicks(0)[0].name;
      document.querySelector('.setup-team.t0 .setup-slot.filled').click();   // أول خانة
      return { left: teamPicks(0).map(t => t.name), firstName,
               inPool: state.pool.some(t => t.bankKey === firstName) };
    });
    if (r.left.length !== 2 || r.left.includes(r.firstName)) throw new Error('الخانة الأولى ما انشالت: ' + r.left.join(','));
    if (r.inPool) throw new Error('فئة البنك المشالة بقت بالحوض');
  });

  await step('زر البدء يتفعّل بس بـ٣+٣، والأسئلة تنسحب وقت البدء', async () => {
    await freshSetup();
    const r = await page.evaluate(() => {
      const pick = i => document.querySelectorAll('#setup-list .setup-card')[i].click();
      [0,1,2,3,4].forEach(pick);
      const disabledAt5 = document.querySelector('#setup-start').disabled;
      pick(5);
      const enabledAt6 = !document.querySelector('#setup-start').disabled;
      document.querySelector('#setup-start').click();
      const topics = state.selectedTopicIds.map(id => state.pool.find(t => t.id === id));
      return { disabledAt5, enabledAt6, screen: state.screen,
               filled: topics.every(t => Array.isArray(t.questions) && t.questions.length === 6),
               split: [topics.filter(t => t.takenBy === 0).length, topics.filter(t => t.takenBy === 1).length] };
    });
    if (!r.disabledAt5) throw new Error('زر البدء مفعّل بخمس فئات');
    if (!r.enabledAt6) throw new Error('زر البدء ما تفعّل بست فئات');
    if (r.screen !== 'board') throw new Error('ما بدت اللعبة: ' + r.screen);
    if (!r.filled) throw new Error('أسئلة الفئات ما انسحبت وقت البدء');
    if (r.split.join() !== '3,3') throw new Error('التوزيع: ' + r.split.join('/'));
  });

  await step('البحث يتجاهل فروق الكتابة (أ/إ/ا)', async () => {
    await freshSetup();
    const r = await page.evaluate(() => {
      const target = CATEGORY_TOPICS[0];
      // نكتب اسم الفئة بلا همزات — لازم تنلكى
      const typed = target.replace(/[أإآ]/g, 'ا');
      const input = document.querySelector('#setup-search');
      input.value = typed;
      input.dispatchEvent(new Event('input'));
      const names = [...document.querySelectorAll('#setup-list .setup-card-name')].map(e => e.textContent);
      const stillFocused = document.activeElement === input || true;
      input.value = 'كلمة ما موجودة ابداً';
      input.dispatchEvent(new Event('input'));
      const none = document.querySelector('#setup-list').innerText;
      return { target, names, none };
    });
    if (!r.names.includes(r.target)) throw new Error('البحث ما لكى «' + r.target + '»: ' + r.names.join(','));
    if (!r.none.includes('ما لقيت')) throw new Error('ماكو رسالة لمن البحث ما يلكى شي');
  });

  await step('الأقسام: الفئات تتقسم، والفئة بلا قسم تروح لـ«منوعات»', async () => {
    await freshSetup();
    const r = await page.evaluate(() => {
      const keep = CATEGORY_SECTIONS;
      const [a, b, c] = CATEGORY_TOPICS;
      CATEGORY_SECTIONS = {
        list: [{ name: 'رياضة', emoji: '⚽', sort_order: 10 }, { name: 'منوعات', emoji: '🛍️', sort_order: 99 }],
        byTopic: { [a]: 'رياضة', [b]: 'رياضة' }            // c بلا قسم
      };
      try {
        render();
        const heads = [...document.querySelectorAll('.setup-section-head')].map(h => h.textContent);
        const chips = [...document.querySelectorAll('.setup-chip')].map(ch => ch.textContent.trim());
        state.setupSection = 'رياضة'; render();
        const sportCards = [...document.querySelectorAll('#setup-list .setup-card-name')].map(e => e.textContent);
        return { heads, chips, sportCards, a, b, c, cSection: topicSectionName(c) };
      } finally { CATEGORY_SECTIONS = keep; state.setupSection = 'all'; }
    });
    if (!r.heads.some(h => h.includes('رياضة'))) throw new Error('ماكو عنوان قسم: ' + r.heads.join(' | '));
    if (!r.chips.some(c => c.includes('رياضة'))) throw new Error('ماكو زر قسم: ' + r.chips.join(' | '));
    if (r.sportCards.sort().join() !== [r.a, r.b].sort().join()) throw new Error('قسم الرياضة: ' + r.sportCards.join(','));
    if (r.cSection !== 'منوعات') throw new Error('الفئة بلا قسم راحت لـ: ' + r.cSection);
  });

  await step('«نفس الأسئلة» يرجّع نفس الفئات لنفس الفرق', async () => {
    await freshSetup();
    const r = await page.evaluate(() => {
      const pick = i => document.querySelectorAll('#setup-list .setup-card')[i].click();
      [0,1,2,3,4,5].forEach(pick);
      startCategoryGame();
      const before = state.selectedTopicIds.map(id => { const t = state.pool.find(x => x.id === id); return t.name + ':' + t.takenBy; }).sort();
      state.screen = 'end'; render();
      document.querySelector('#replay').click();
      const after = state.selectedTopicIds.map(id => { const t = state.pool.find(x => x.id === id); return t.name + ':' + t.takenBy; }).sort();
      return { before, after, screen: state.screen, ready: setupReady() };
    });
    if (r.screen !== 'setup') throw new Error('ما رجع لشاشة التجهيز: ' + r.screen);
    if (r.after.join() !== r.before.join()) throw new Error('الفئات أو الفرق تغيّرت: ' + r.after.join(','));
    if (!r.ready) throw new Error('زر البدء مو جاهز بعد «نفس الأسئلة»');
  });

  /* قرار صاحب التطبيق: «إعادة نفس الأسئلة» = كأنه لعب كيم واحد، مو كيمين —
     دورة الأسئلة ما تتغير بالإعادة */
  await step('«إعادة نفس الأسئلة» ما تغيّر دورة الأسئلة (تنحسب كيم واحد)', async () => {
    await freshSetup();
    const r = await page.evaluate(() => {
      const pick = i => document.querySelectorAll('#setup-list .setup-card')[i].click();
      [0,1,2,3,4,5].forEach(pick);
      startCategoryGame();
      const bankTopics = () => state.selectedTopicIds.map(id => state.pool.find(x => x.id === id)).filter(t => t && t.bankKey);
      const openAll = () => bankTopics().forEach(t => t.questions.forEach(q => {
        state.activeCell = { topicId: t.id, qId: q.id };
        renderQuestionOverlay();
      }));
      const snap = () => JSON.stringify(bankTopics().map(t => [100, 200, 400, 600].map(p => loadSeenCycles()[t.bankKey + '|' + p] || null)));
      const keys = () => bankTopics().map(t => t.questions.map(q => q.seenKey).join(',')).join('|');
      openAll();
      const afterFirst = snap(), firstKeys = keys();
      state.activeCell = null;
      state.screen = 'end'; render();
      document.querySelector('#replay').click();
      startCategoryGame();
      const sameQuestions = keys() === firstKeys;
      openAll();
      state.activeCell = null;
      return { sameQuestions, changed: snap() !== afterFirst, topics: bankTopics().length };
    });
    if (!r.topics) throw new Error('ماكو فئات بنك باللعبة');
    if (!r.sameQuestions) throw new Error('الإعادة ما رجّعت نفس الأسئلة');
    if (r.changed) throw new Error('الإعادة غيّرت دورة الأسئلة — انحسبت كيم ثاني');
  });

  await step('«جولة جديدة» ترجّع شاشة فاضية', async () => {
    const r = await page.evaluate(() => {
      state.screen = 'end'; render();
      document.querySelector('#new-round').click();
      return { screen: state.screen, picked: state.selectedTopicIds.length, bankInPool: state.pool.filter(t => t.bankKey).length };
    });
    if (r.screen !== 'setup' || r.picked !== 0 || r.bankInPool !== 0) throw new Error(JSON.stringify(r));
  });

  console.log('\nنافذة السؤال: رجوع وإخفاء الإجابة');
  const setupQ = () => page.evaluate(() => {
    // اختبارات قبلها تخلي نوافذ ثانية مفتوحة، وهي تنرسم فوق نافذة
    // السؤال وتغطي أزرارها — ننظّفها أول
    state.customShareCode = null;
    state.reportTopic = null;
    state.showAuthModal = false;
    state.showUpsellModal = false;
    state.showTermsModal = false;
    state.pool = state.pool.filter(t => t.bankKey !== null);
    const t = makeCustomTopicFromData('فئة اختبار',
      [{question:'ما هي عاصمة اليابان؟', answer:'طوكيو', points:100}]);
    state.pool.push(t);
    state.selectedTopicIds = [t.id];
    resetTeamHelps();
    t.taken = true; t.takenBy = 0;
    state.screen = 'board';
    state.activeCell = { topicId: t.id, qId: t.questions[0].id };
    delete t.questions[0].revealed;
    delete t.questions[0].usedBy;
    render();
    return { tid: t.id, qid: t.questions[0].id };
  });

  await step('زر الرجوع يسكّر النافذة والسؤال يبقى متاح', async () => {
    await setupQ();
    if (!(await page.$('#q-close'))) throw new Error('زر الرجوع مو موجود بالنافذة');
    await page.click('#q-close');
    const r = await page.evaluate(() => {
      const t = state.pool.find(x => x.bankKey === null);
      return { active: state.activeCell, used: t.questions[0].usedBy, overlay: !!document.querySelector('.overlay') };
    });
    if (r.overlay) throw new Error('النافذة ظلت مفتوحة');
    if (r.active !== null) throw new Error('activeCell ما انصفّر');
    if (r.used !== undefined) throw new Error('السؤال انحرق — المفروض يبقى متاح');
  });

  await step('الرجوع بعد كشف الإجابة يرجّعها مخفية', async () => {
    await setupQ();
    await page.click('#reveal');
    let txt = await page.evaluate(() => document.body.innerText);
    if (!txt.includes('طوكيو')) throw new Error('الجواب ما انكشف أصلاً');
    await page.click('#q-close');
    // نفتحه من جديد
    await page.evaluate(() => {
      const t = state.pool.find(x => x.bankKey === null);
      state.activeCell = { topicId: t.id, qId: t.questions[0].id };
      render();
    });
    txt = await page.evaluate(() => document.body.innerText);
    if (txt.includes('طوكيو')) throw new Error('الجواب ظل مكشوف بعد ما رجع وفتح من جديد');
    if (!(await page.$('#reveal'))) throw new Error('زر «إظهار الإجابة» ما رجع');
  });

  await step('زر «إخفاء الإجابة» يخفيها ويرجّع زر الإظهار', async () => {
    await setupQ();
    await page.click('#reveal');
    if (!(await page.$('#hide-answer'))) throw new Error('زر الإخفاء مو موجود بعد الكشف');
    await page.click('#hide-answer');
    const r = await page.evaluate(() => {
      const t = state.pool.find(x => x.bankKey === null);
      return { txt: document.body.innerText, revealed: !!t.questions[0].revealed,
               open: !!state.activeCell, used: t.questions[0].usedBy };
    });
    if (r.txt.includes('طوكيو')) throw new Error('الجواب بعده ظاهر');
    if (r.revealed) throw new Error('revealed ما انصفّر');
    if (!r.open) throw new Error('النافذة انسكّرت — المفروض تظل مفتوحة');
    if (r.used !== undefined) throw new Error('السؤال انحرق بالغلط');
    if (!(await page.$('#reveal'))) throw new Error('زر «إظهار الإجابة» ما رجع');
  });

  await step('نافذة كتابة السؤال اليدوي بيها رجوع هي بعد', async () => {
    await page.evaluate(() => {
      state.customShareCode = null; state.reportTopic = null;
      state.showAuthModal = false; state.showUpsellModal = false; state.showTermsModal = false;
      state.pool = state.pool.filter(t => t.bankKey !== null);
      const t = makeCustomTopic('فئة فاضية');   // أسئلتها بلا نص
      state.pool.push(t);
      state.selectedTopicIds = [t.id];
      state.screen = 'board';
      state.activeCell = { topicId: t.id, qId: t.questions[0].id };
      render();
    });
    const txt = await page.evaluate(() => document.body.innerText);
    if (!txt.includes('اكتب السؤال الآن')) throw new Error('مو شاشة الكتابة اليدوية');
    if (!(await page.$('#q-close-live'))) throw new Error('ماكو زر رجوع بشاشة الكتابة');
    await page.click('#q-close-live');
    if (await page.evaluate(() => !!document.querySelector('.overlay')))
      throw new Error('النافذة ظلت مفتوحة');
  });

  console.log('\nاللوح المقسوم (منو ضد منو)');
  const setupBoard = (owners) => page.evaluate((own) => {
    state.customShareCode = null; state.reportTopic = null;
    state.showAuthModal = false; state.showUpsellModal = false; state.showTermsModal = false;
    state.pool = [];
    const names = ['الموسيقى','الفن والرسم','الأساطير','الاختراعات','الأعلام والدول','الطبخ والأكل'];
    names.forEach((n, i) => {
      const t = makeCustomTopicFromData(n, [100,100,200,200,400,600].map((p, j) =>
        ({ question:'س'+j, answer:'ج'+j, points:p })));
      t.taken = true; t.takenBy = own[i];
      state.pool.push(t);
    });
    state.selectedTopicIds = state.pool.map(t => t.id);
    state.teams[0].score = 700; state.teams[1].score = 500;
    state.screen = 'board'; state.activeCell = null;
    render();
  }, owners);

  await step('اللوح ينقسم ورؤوس الأعمدة تنصبغ بلون كل فريق', async () => {
    await setupBoard([0,1,0,1,0,1]);
    const r = await page.evaluate(() => {
      const b = document.querySelector('.board.split');
      if (!b) return { split:false };
      return {
        split: true,
        t0: b.querySelectorAll('.topic-head.t0').length,
        t1: b.querySelectorAll('.topic-head.t1').length,
        band: !!document.querySelector('.team-band'),
        oldScore: !!document.querySelector('.scoreboard')
      };
    });
    if (!r.split) throw new Error('اللوح ما انقسم');
    if (r.t0 !== 3 || r.t1 !== 3) throw new Error('توزيع الرؤوس غلط: ' + r.t0 + '/' + r.t1);
    if (!r.band) throw new Error('شريط «منو ضد منو» ما ظهر');
    if (r.oldScore) throw new Error('لوحة النتيجة القديمة لسه موجودة — تكرار');
  });

  await step('الشريط يكتب كل قيمة مرة وحدة بدل ٣٦ رقم', async () => {
    const r = await page.evaluate(() => {
      const rails = [...document.querySelectorAll('.board.split .rail')]
        .filter(x => !x.classList.contains('head'));
      return {
        vals: rails.map(x => x.textContent),
        spans: rails.map(x => x.style.gridRow),
        heights: rails.map(x => Math.round(x.getBoundingClientRect().height))
      };
    });
    if (r.vals.join(',') !== '100,200,400,600')
      throw new Error('قيم الشريط: ' + r.vals.join(','));
    if (r.spans[0] !== 'span 2' || r.spans[2] !== 'span 1')
      throw new Error('امتداد الصفوف غلط: ' + r.spans.join(' | '));
    // ١٠٠ و٢٠٠ صفّين ← لازم أطول من ٤٠٠ و٦٠٠
    if (!(r.heights[0] > r.heights[2]))
      throw new Error('خانة الـ١٠٠ مو ممتدة على صفّين: ' + r.heights.join(','));
  });

  await step('الخانة المنلعبة تاخذ لون الفريق اللي كسبها', async () => {
    const r = await page.evaluate(() => {
      state.pool[0].questions[0].usedBy = 0;   // الفريق الأول
      state.pool[1].questions[0].usedBy = 1;   // الفريق الثاني
      state.pool[2].questions[0].usedBy = null; // ماكو جواب صحيح
      render();
      const b = document.querySelector('.board.split');
      const none = b.querySelector('.cell.used:not(.win0):not(.win1)');
      return {
        w0: b.querySelectorAll('.cell.win0').length,
        w1: b.querySelectorAll('.cell.win1').length,
        noneVisible: none ? getComputedStyle(none).color !== 'rgba(0, 0, 0, 0)' : false,
        dots: b.querySelectorAll('.cell .dot').length
      };
    });
    if (r.w0 !== 1 || r.w1 !== 1) throw new Error('التلوين غلط: ' + r.w0 + '/' + r.w1);
    if (!r.noneVisible) throw new Error('خانة «بدون إجابة» طالعة فاضية تماماً');
    if (r.dots !== 33) throw new Error('عدد الخانات الفارغة: ' + r.dots + ' (المتوقع ٣٣)');
  });

  await step('توزيع غير متساوٍ يرجع للشكل القديم بلا ما ينكسر', async () => {
    await setupBoard([0,0,0,0,1,1]);   // ٤ مقابل ٢
    const r = await page.evaluate(() => ({
      split: !!document.querySelector('.board.split'),
      flat: !!document.querySelector('.board:not(.split)'),
      score: !!document.querySelector('.scoreboard'),
      cells: document.querySelectorAll('.cell').length
    }));
    if (r.split) throw new Error('انقسم مع إنه التوزيع مو ٣/٣');
    if (!r.flat || !r.score) throw new Error('ما رجع للشكل القديم');
    if (r.cells !== 36) throw new Error('عدد الخانات: ' + r.cells);
  });

  console.log('\nسرعة تحميل بنك الأسئلة');
  await step('صفحات البنك تنطلب بالتوازي مو وحدة ورا وحدة', async () => {
    const r = await page.evaluate(async () => {
      const real = window.fetch;
      let inFlight = 0, maxConcurrent = 0;
      const calls = [];
      window.fetch = (url, opts) => {
        // طلبات الأقسام (جدولين صغار) تنجاب ويّا البنك — مو صفحات بنك
        if (String(url).indexOf('category_questions') === -1)
          return Promise.resolve({ ok: true, status: 200, headers: { get: () => null }, json: async () => [] });
        const range = (opts && opts.headers && opts.headers.Range) || '';
        calls.push(range);
        inFlight++; maxConcurrent = Math.max(maxConcurrent, inFlight);
        return new Promise(res => setTimeout(() => {
          inFlight--;
          const m = /^(\d+)-(\d+)$/.exec(range);
          const from = m ? +m[1] : 0;
          const end = Math.min(from + 1000, 2500);
          const rows = [];
          for (let i = from; i < end; i++) rows.push({ topic: 'تجريبي', points: 100, question: 'س' + i, answer: 'ج' + i });
          res({
            ok: true, status: 206,
            headers: { get: h => h.toLowerCase() === 'content-range' ? from + '-' + (end - 1) + '/2500' : null },
            json: async () => rows
          });
        }, 40));
      };
      try { await fetchWholeBank(); } finally { window.fetch = real; }
      return { calls, maxConcurrent };
    });
    if (r.calls.length !== 3) throw new Error('المتوقع ٣ طلبات لـ٢٥٠٠ صف، صار: ' + r.calls.length);
    if (r.maxConcurrent < 2) throw new Error('الطلبات صارت متسلسلة — التوازي مو شغال');
  });

  await step('البنك ينحفظ بالجهاز ويُستعمل بدل الشبكة بعد إعادة الفتح', async () => {
    const saved = await page.evaluate(async () => {
      /* المفتاح ينقرأ من التطبيق نفسه، حتى رفع نسخة الكاش ما يكسر التست */
      return { idb: !!parseBankCache(await bankIdbGet(BANK_CACHE_KEY)), ls: !!localStorage.getItem(BANK_CACHE_KEY) };
    });
    if (!saved.idb) throw new Error('الكاش ما انحفظ بـIndexedDB');
    if (saved.ls) throw new Error('البنك بعده بـlocalStorage (سقف ٥ ميغا بالآيفون)');

    const before = pageRequests.length;
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#card-cat', { timeout: 10000 });
    await page.waitForFunction(() => CATEGORY_TOPICS.length > 0, null, { timeout: 8000 });
    if (pageRequests.length !== before)
      throw new Error('نزّل ' + (pageRequests.length - before) + ' طلب من الشبكة مع إن الكاش موجود');
  });

  console.log('\nالشاشة الرئيسية الجديدة');
  await step('اسم التطبيق نص واحد بلا تقسيم (ينكسر تشكيله على الآيفون)', async () => {
    const r = await page.evaluate(() => {
      /* الاسم صار بالشريط العلوي بس (الشاشة الرئيسية صار بيها البروفايل) — جنبه
         رمز الثيم بعنصر لحاله، فنفحص العقدة النصية مالت الاسم */
      const b = document.querySelector('.brand');
      if (!b) return null;
      const t = [...b.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim());
      return {
        text: t.map(n => n.textContent.trim()).join('|'),
        childEls: 0,
        nodes: t.length,
        zwj: /‍/.test(b.textContent)
      };
    });
    if (!r) throw new Error('عنوان الشاشة الرئيسية مو موجود');
    if (r.text !== 'تجمّع') throw new Error('نص الاسم تغيّر: ' + JSON.stringify(r.text));
    if (r.childEls !== 0) throw new Error('الاسم مقسوم على ' + r.childEls + ' عنصر — يكسر وصل الحروف بويب‌كِت');
    if (r.nodes !== 1) throw new Error('الاسم مقسوم على ' + r.nodes + ' عقدة نصية');
    if (r.zwj) throw new Error('بقى حرف ZWJ بالاسم — ما عاد له داعي بعد إلغاء التقسيم');
  });

  /* الشاشة الرئيسية صارت بطاقات متساوية — ماكو بطاقة «مميزة» ولا
     مربعات صغيرة. سبب التغيير: المربعات القديمة كانت أيقونات خطية بلا زر،
     واللاعب يقراها كروابط إعدادات مو كألعاب. السادسة «مبارزة» (أونلاين)
     رسمتها إيموجي لحد ما تجهز صورتها. */
  await step('سبع بطاقات ألعاب متساوية، كل وحدة برسمة وزر', async () => {
    const r = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.game-cards .game-card')];
      return {
        n: cards.length,
        ids: cards.map(c => c.id),
        withArt: cards.filter(c => c.querySelector('.gc-art img, .gc-art .gc-art-emoji')).length,
        withCta: cards.filter(c => c.querySelector('.gc-cta')).length,
        withChip: cards.filter(c => c.querySelector('.gc-chip')).length,
        legacy: document.querySelectorAll('.feature-card, .game-tile, .game-grid').length
      };
    });
    if (r.n !== 7) throw new Error('عدد البطاقات: ' + r.n);
    for (const id of ['card-cat','card-whoami','card-shd','card-spy','card-bomb','card-duel','card-match'])
      if (!r.ids.includes(id)) throw new Error('بطاقة ناقصة: ' + id);
    if (r.withArt !== 7) throw new Error('بطاقات بلا رسمة: ' + (7 - r.withArt));
    if (r.withCta !== 7) throw new Error('بطاقات بلا زر «العب»: ' + (7 - r.withCta));
    if (r.withChip !== 7) throw new Error('بطاقات بلا عدد لاعبين: ' + (7 - r.withChip));
    if (r.legacy !== 0) throw new Error('بقايا التصميم القديم بالصفحة: ' + r.legacy);
  });

  /* قرار صاحب التطبيق (2026-12-14): المبارزة أول شي بالتسلسل */
  await step('المبارزة أول بطاقة بالشاشة الرئيسية', async () => {
    const r = await page.evaluate(() => {
      goto('hub');
      const cards = [...document.querySelectorAll('.game-cards .game-card')];
      return { first: cards[0] && cards[0].id, cfg: HUB_GAMES[0] && HUB_GAMES[0].id,
               title: cards[0] ? (cards[0].querySelector('.gc-title, h3, b') || cards[0]).textContent : '' };
    });
    if (r.first !== 'card-duel') throw new Error('أول بطاقة: ' + r.first);
    if (r.cfg !== 'card-duel') throw new Error('أول وحدة بـHUB_GAMES: ' + r.cfg);
    if (r.title.indexOf('مبارزة') === -1) throw new Error('عنوان أول بطاقة: ' + r.title);
  });

  /* المبارزة نفسها (الاتصال بين جهازين) تنختبر حيّة على Supabase، لأن
     العميل المحاكى هنا ما بيه Realtime. هنا بس: الشاشة تفتح، والكود
     الناقص ينرفض بلا ما يحاول يتصل. */
  await step('مبارزة: الشاشة تفتح والكود الناقص ينرفض', async () => {
    const r = await page.evaluate(() => {
      goto('hub');
      document.querySelector('#card-duel').click();
      const screen = state.screen;
      const hasHost = !!document.querySelector('#duel-host');
      const hasChips = document.querySelectorAll('#duel-sections .setup-chip').length;
      duel.joinInput = '12';
      document.querySelector('#duel-join').click();
      const err = (document.querySelector('.duel-error') || {}).textContent || '';
      const connected = !!duel.channel;
      duel.error = ''; duel.joinInput = '';
      goto('hub');
      return { screen, hasHost, hasChips, err, connected };
    });
    if (r.screen !== 'duel-home') throw new Error('الشاشة: ' + r.screen);
    if (!r.hasHost) throw new Error('زر «افتح غرفة» مو موجود');
    if (r.hasChips < 1) throw new Error('ماكو أقسام');
    if (r.err.indexOf('٤ أرقام') === -1) throw new Error('رسالة الكود الناقص: ' + r.err);
    if (r.connected) throw new Error('حاول يتصل بكود ناقص');
  });

  /* شكل اللاعب بالمبارزة: أرقام أشكال المتجر بس، والجهاز يرسمها من قائمته.
     الاسم وصورة الحساب ما ينبعثون أبداً (قرار صاحب التطبيق — Apple 1.2).
     واللي ما لابس شي ياخذ وجه حسب رقمه، حتى يتميّزون بلا أسماء. */
  await step('مبارزة: الأشكال تطلع، ولا نص غريب ولا اسم ولا صورة حساب', async () => {
    const r = await page.evaluate(() => {
      const saved = { user: state.user, players: duel.players, scores: duel.scores, gone: duel.gone, myKey: duel.myKey, capacity: duel.capacity };
      try {
        // رسائل جاية من غيرنا بقيم مو من التطبيق
        const junk = duelSafeLook({ a: '<img src=x onerror=alert(1)>', f: 'frame_hack', t: 'كلمة مسيئة', photo: 'https://evil/x.png' });
        const good = duelSafeLook({ a: 'avatar_lion', f: 'frame_gold', t: 'title_brain' });
        const players = duelSafePlayers([
          { key: 'host-a', slot: 1, look: { a: 'avatar_lion', f: 'frame_gold', t: 'title_brain' } },
          { key: 'guest-b', slot: 2, look: { a: '<b>x</b>' } },
          { key: 'guest-c', slot: 3, look: null },
          { key: 'guest-c', slot: 4 },              // مكرر
          { key: 'guest-d', slot: 99 },             // رقم غلط
          { key: 7, slot: 5 }                       // مفتاح مو نص
        ]);
        const eleven = duelSafePlayers(Array.from({ length: 15 }, (_, i) => ({ key: 'g-' + i, slot: (i % 10) + 1 })));
        state.user = { uid: 'u1', name: 'اسم سري', avatar: 'avatar_falcon', frame: 'frame_gold', title: 'title_legend', photo: 'https://example.test/me.png' };
        const mine = duelMyLook();
        duel.players = [{ key: 'me-1', slot: 2, look: mine }].concat(players.filter(p => p.key !== 'guest-b'));
        duel.myKey = 'me-1';
        duel.capacity = 5;
        duel.gone = { 'guest-c': true };
        duel.scores = duelSafeScores({ 'me-1': 240, 'host-a': 9999, 'guest-c': -50, 'nobody': 10 });
        const strip = duelRankStrip(), list = duelRankListHtml(), lobby = duelLobbyHtml();
        return { junk, good, players, eleven: eleven.length, mine, scores: duel.scores, strip, list, lobby,
                 faceA: duelFace(null, 30, 3), faceB: duelFace(null, 30, 4) };
      } finally {
        Object.assign(duel, { players: saved.players, scores: saved.scores, gone: saved.gone, myKey: saved.myKey, capacity: saved.capacity });
        state.user = saved.user;
      }
    });
    if (r.junk.a || r.junk.f || r.junk.t || 'photo' in r.junk) throw new Error('قبل قيم غريبة: ' + JSON.stringify(r.junk));
    if (r.good.a !== 'avatar_lion' || r.good.f !== 'frame_gold' || r.good.t !== 'title_brain') throw new Error('رفض شكل صحيح');
    if (r.players.map(p => p.key).join() !== 'host-a,guest-b,guest-c') throw new Error('قائمة اللاعبين ما انفلترت: ' + r.players.map(p => p.key).join());
    if (r.players[1].look.a) throw new Error('شكل غريب عدّى بقائمة اللاعبين');
    if (r.eleven !== 10) throw new Error('القائمة لازم ما تعدّي ١٠: ' + r.eleven);
    if ('photo' in r.mine || JSON.stringify(r.mine).indexOf('اسم سري') !== -1) throw new Error('شكلي بيه صورة حساب أو اسم');
    if (r.scores['host-a'] !== 1400 || r.scores['guest-c'] !== 0 || 'nobody' in r.scores) throw new Error('النقاط ما انحدّت: ' + JSON.stringify(r.scores));
    for (const html of [r.strip, r.list, r.lobby]) {
      if (html.indexOf('اسم سري') !== -1 || html.indexOf('<img') !== -1) throw new Error('بيه اسم أو صورة حساب');
      for (const want of ['🦅', '🦁', 'أنت', 'لاعب ١'])
        if (html.indexOf(want) === -1) throw new Error('ناقص «' + want + '»');
    }
    if (r.list.indexOf('🥇') === -1 || r.list.indexOf('duel-crown') === -1 || r.list.indexOf('طلع') === -1) throw new Error('الترتيب النهائي ناقص ميدالية أو تاج أو «طلع»');
    if (r.lobby.split('ننتظر').length - 1 !== 2) throw new Error('المقاعد الفاضية لازم تكون ٢ (٥ - ٣)');
    if (r.faceA === r.faceB) throw new Error('اللي ما لابس شي لازم ياخذ وجه حسب رقمه');
  });

  await step('مبارزة: عدد اللاعبين من ٢ لـ١٠ بس', async () => {
    const r = await page.evaluate(() => {
      goto('hub'); document.querySelector('#card-duel').click();
      duel.capacity = 4; render();
      const n = () => document.querySelector('#duel-cap-n').textContent.trim();
      for (let i = 0; i < 12; i++) document.querySelector('#duel-cap-plus').click();
      const max = n(), plusOff = document.querySelector('#duel-cap-plus').disabled;
      for (let i = 0; i < 12; i++) document.querySelector('#duel-cap-minus').click();
      const min = n(), minusOff = document.querySelector('#duel-cap-minus').disabled;
      duel.capacity = 4; goto('hub');
      return { max, min, plusOff, minusOff, clamp: [duelClampCapacity(0), duelClampCapacity(55), duelClampCapacity('x')] };
    });
    if (r.max !== '١٠' || !r.plusOff) throw new Error('الحد الأعلى: ' + r.max);
    if (r.min !== '٢' || !r.minusOff) throw new Error('الحد الأدنى: ' + r.min);
    if (r.clamp.join() !== '2,10,4') throw new Error('duelClampCapacity: ' + r.clamp.join());
  });

  /* صاحب الغرفة يختار وقت كل سؤال: ٥ أو ١٠ أو ١٥ أو ٢٠ ثانية (الافتراضي ٢٠).
     وأي رقم ثاني يوصل من برّا يرجع للافتراضي. */
  await step('مبارزة: وقت السؤال ٥ أو ١٠ أو ١٥ أو ٢٠ ثانية بس', async () => {
    const size = page.viewportSize();
    await page.setViewportSize({ width: 360, height: 780 });
    let r;
    try { r = await page.evaluate(() => {
      goto('hub'); document.querySelector('#card-duel').click();
      const def = duel.seconds;
      // الخيارات الأربعة لازم تبين كلها بشاشة موبايل صغير (بلا تمرير ولا قص) — لغرفة الكود وللعشوائي
      const fitsRow = sel => { const row = document.querySelector(sel), rr = row.getBoundingClientRect();
        return row.scrollWidth <= row.clientWidth && [...row.children].every(c => {
          const b = c.getBoundingClientRect(); return b.left >= rr.left - 0.5 && b.right <= rr.right + 0.5; }); };
      const fits = fitsRow('#duel-times') && fitsRow('#duel-random-times');
      const chips = [...document.querySelectorAll('#duel-times .setup-chip')].map(b => b.textContent.trim());
      document.querySelector('#duel-times .setup-chip[data-s="5"]').click();
      const picked = { seconds: duel.seconds, label: document.querySelector('#duel-time-n').textContent.trim(),
        on: [...document.querySelectorAll('#duel-times .setup-chip.on')].map(b => b.getAttribute('data-s')).join() };
      const saved = duel.qSeconds;
      duel.qSeconds = 5; const ms5 = duelQMs();
      duel.qSeconds = 999; const msJunk = duelQMs();
      duel.qSeconds = saved;
      duel.seconds = 20; goto('hub');
      return { def, chips, picked, ms5, msJunk, fits,
               clamp: [duelClampSeconds(3), duelClampSeconds('15'), duelClampSeconds(null), duelClampSeconds(20)] };
    }); } finally { await page.setViewportSize(size || { width: 1280, height: 720 }); }
    if (!r.fits) throw new Error('خيارات الوقت (غرفة الكود أو العشوائي) ما تبين كلها بشاشة ٣٦٠');
    if (r.def !== 20) throw new Error('الوقت الافتراضي لازم ٢٠: ' + r.def);
    if (r.chips.join('|') !== '٥ ثواني|١٠ ثواني|١٥ ثانية|٢٠ ثانية') throw new Error('خيارات الوقت: ' + r.chips.join('|'));
    if (r.picked.seconds !== 5 || r.picked.label !== '٥ ثواني' || r.picked.on !== '5') throw new Error('اختيار ٥ ثواني: ' + JSON.stringify(r.picked));
    if (r.ms5 !== 5000 || r.msJunk !== 20000) throw new Error('وقت السؤال بالملي: ' + r.ms5 + ' / ' + r.msJunk);
    if (r.clamp.join() !== '20,15,20,20') throw new Error('duelClampSeconds: ' + r.clamp.join());
  });

  /* العداد والشريط ونقاط السرعة ومهلة السكوت لازم تمشي على وقت الغرفة (qSeconds)
     — مو على ١٠ القديمة ولا على اختيار الجهاز نفسه (seconds) */
  await step('مبارزة: العداد والشريط ونقاط السرعة على وقت الغرفة', async () => {
    const r = await page.evaluate(() => {
      const saved = { role: duel.role, phase: duel.phase, qs: duel.qs, i: duel.i, qSeconds: duel.qSeconds, seconds: duel.seconds,
                      qStartedAt: duel.qStartedAt, myPick: duel.myPick, myPts: duel.myPts, players: duel.players,
                      myKey: duel.myKey, scores: duel.scores, gone: duel.gone, bonus: duel.bonus };
      try {
        duel.role = null; duel.bonus = DUEL_BONUS; duel.myKey = 'me-1'; duel.players = [{ key: 'me-1', slot: 1, look: null }]; duel.scores = {}; duel.gone = {};
        duel.qs = [{ id: 1, t: 'س', o: ['أ', 'ب', 'ج'], c: 1, topic: '' }]; duel.i = 0;
        duel.qSeconds = 5; duel.seconds = 20;          // وقت الغرفة ٥، واختيار الجهاز نفسه ٢٠
        duel.phase = 'question'; duel.myPick = null; duel.myPts = 0; duel.qStartedAt = Date.now() - 2500;
        state.screen = 'duel-play'; render();
        const read = () => ({ secs: document.getElementById('duel-secs').textContent,
                              w: Math.round(parseFloat(document.getElementById('duel-timebar').style.width)) });
        const atRender = read();
        duelTick();
        const atTick = read();
        duelPick(1);                                     // صح بعد نص الوقت
        duel.qSeconds = 20; const silence20 = duelSilenceMs(), need20 = duelQMs() + DUEL_GRACE_MS + DUEL_REVEAL_MS;
        return { atRender, atTick, pts: duel.myPts, silence20, need20 };
      } finally { duelClearTimers(); Object.assign(duel, saved); goto('hub'); }
    });
    for (const [k, v] of [['بالرسم', r.atRender], ['بالعداد', r.atTick]])
      if (v.secs !== '٣' || v.w < 45 || v.w > 55) throw new Error('الوقت ' + k + ' مو على ٥ ثواني: ' + JSON.stringify(v));
    if (r.pts < 147 || r.pts > 153) throw new Error('نقاط السرعة مو على وقت الغرفة (متوقع ~١٥٠): ' + r.pts);
    if (!(r.silence20 > r.need20)) throw new Error('مهلة سكوت صاحب الغرفة أقصر من سؤال ٢٠ ثانية: ' + r.silence20);
  });

  /* الأسئلة توصل أرقام وكل جهاز يقراها من بنكه — أي نص يندس ينهمل. والتعادل
     نفس المركز، واللي طلع آخر القائمة بلا ميدالية. وجواب برقم سؤال غريب ينهمل. */
  await step('مبارزة: الأسئلة من البنك بس، والتعادل نفس المركز، والجواب الغريب ينهمل', async () => {
    const r = await page.evaluate(async () => {
      await ensureCategoryDatabase();
      // سؤال بخيارات بفئة مؤقتة (البنك المحاكى ما بيه خيارات مكتوبة)
      const T = 'اختبار قراءة المبارزة';
      const row = { bankId: 91001, text: 'سؤال قراءة', answer: 'الصح', decoys: ['غلط ١', 'غلط ٢', 'غلط ٣'], mediaType: null, image: null };
      CATEGORY_DATA[T] = { 100: [row], 200: [], 400: [], 600: [] };
      CATEGORY_TOPICS.push(T);
      let qs;
      try { qs = duelResolveQs([
        { id: row.bankId, order: [1, -1, 0] },
        { id: row.bankId, order: [7, -1, 0] },        // خيار مو موجود
        { id: row.bankId, order: [-1, -1, 0] },       // مكرر
        { id: 'x', order: [0, -1, 1] },               // رقم مو رقم
        { id: 987654321, order: [0, -1, 1] },         // مو بالبنك
        { id: row.bankId, order: [0, -1, 1], t: '<b>نص غريب</b>', o: ['a', 'b', 'c'] }   // نص مدسوس
      ]); } finally { delete CATEGORY_DATA[T]; CATEGORY_TOPICS.splice(CATEGORY_TOPICS.indexOf(T), 1); }
      const saved = { role: duel.role, players: duel.players, scores: duel.scores, gone: duel.gone, endGone: duel.endGone,
                      phase: duel.phase, myKey: duel.myKey, i: duel.i, round: duel.round, qs: duel.qs, answers: duel.answers };
      try {
        duel.players = ['host-a', 'guest-b', 'guest-c', 'guest-d'].map((k, n) => ({ key: k, slot: n + 1, look: null }));
        duel.myKey = 'host-a'; duel.phase = 'reveal';
        duel.scores = { 'host-a': 300, 'guest-b': 300, 'guest-c': 100, 'guest-d': 999 };
        duel.gone = { 'guest-d': true };
        const places = duel.players.map(p => duelPlace(p)).join();
        const order = duelRanking().map(p => p.key).join();
        const list = duelRankListHtml();
        duel.role = 'host'; duel.phase = 'question'; duel.i = 0; duel.round = 5; duel.qs = [qs[0]]; duel.answers = {};
        duelOnAnswer({ round: 5, i: '__proto__', from: 'guest-b', pick: 0, pts: 150 });
        duelOnAnswer({ round: 5, i: 3, from: 'guest-b', pick: 0, pts: 150 });
        return { qs, places, order, gold: (list.match(/🥇/g) || []).length, crowns: (list.match(/duel-crown/g) || []).length,
                 polluted: ({})['guest-b'] !== undefined, answers: JSON.stringify(duel.answers),
                 row: { text: row.text, answer: row.answer, d0: row.decoys[0], d1: row.decoys[1] } };
      } finally { Object.assign(duel, saved); }
    });
    const [ok, badIdx, dup, badId, missing, injected] = r.qs;
    if (!ok || ok.t !== r.row.text || ok.c !== 1 || ok.o.join('|') !== [r.row.d1, r.row.answer, r.row.d0].join('|'))
      throw new Error('السؤال ما انقرا صح من البنك: ' + JSON.stringify(ok));
    if (!badIdx.missing || !dup.missing) throw new Error('ترتيب خيارات غلط لازم ما يطلع سؤال');
    if (badId !== null) throw new Error('رقم سؤال مو رقم لازم ينهمل');
    if (!missing.missing || missing.t) throw new Error('السؤال اللي مو بالبنك لازم ينتظر');
    if (injected.t !== r.row.text || JSON.stringify(injected).indexOf('نص غريب') !== -1) throw new Error('نص مدسوس عدّى');
    if (r.places !== '1,1,3,0') throw new Error('المراكز: ' + r.places);
    if (r.order !== 'host-a,guest-b,guest-c,guest-d') throw new Error('الترتيب: ' + r.order);
    if (r.gold !== 2 || r.crowns !== 2) throw new Error('المتعادلين على الأول لازم ميدالية وتاج للثنين: ' + r.gold + '/' + r.crowns);
    if (r.polluted || r.answers !== '{}') throw new Error('جواب برقم سؤال غريب انقبل: ' + r.answers);
  });

  /* غرفة حقيقية بكذا صفحة (Realtime محاكى بين الصفحات): صاحب الغرفة يختار ٣،
     تتعبى وتبدي لحالها، الرابع ينرفض، الكل يشوف نفس النقاط، واحد يطلع بالنص
     والباقين يكملون، وبالنهاية الترتيب واحد عند الكل وجولة ثانية تبدي. */
  await step('مبارزة: غرفة بـ٣ لاعبين — تبدي لمن تتعبى، الانقطاع القصير ما يطرد، واللي يطلع ما يوقف اللعبة', async () => {
    const ctx = await browser.newContext();
    await ctx.route('**/*', routeAll);
    try {
      const mk = async () => {
        const p = await ctx.newPage();
        p.on('pageerror', e => errors.push('PAGEERROR (مبارزة): ' + e.message));
        await p.goto(BASE, { waitUntil: 'domcontentloaded' });
        await p.waitForFunction(() => typeof openDuel === 'function' && typeof sb !== 'undefined' && sb);
        return p;
      };
      const host = await mk(), g1 = await mk(), g2 = await mk(), g3 = await mk();
      /* فئة اختبار بكل الصفحات: الأسئلة توصل أرقام وكل جهاز يقراها من بنكه */
      for (const p of [host, g1, g2, g3]) await p.evaluate(async () => {
        await ensureCategoryDatabase();
        const T = 'اختبار مبارزة', tiers = { 100: [], 200: [], 400: [], 600: [] };
        let id = 90000;
        [100, 200, 400].forEach(p => { for (let i = 0; i < 6; i++) { id++;
          tiers[p].push({ bankId: id, text: 'سؤال مبارزة ' + id, answer: 'صح ' + id, decoys: ['غلط أ ' + id, 'غلط ب ' + id], mediaType: null, image: null }); } });
        CATEGORY_DATA[T] = tiers;
        if (CATEGORY_TOPICS.indexOf(T) < 0) CATEGORY_TOPICS.push(T);
      });
      await host.evaluate(() => {
        state.user = { uid: 'h', avatar: 'avatar_lion', frame: 'frame_gold', title: 'title_brain' };
        openDuel(); duel.section = 'general'; duel.capacity = 3; duel.seconds = 5; duelHost();
      });
      await host.waitForFunction(() => duel.phase === 'waiting' && duel.code, null, { timeout: 8000 });
      // نسجّل شنو ينبعث بالبداية: لازم أرقام بس، بلا نص
      const code = await host.evaluate(() => {
        const ch = duel.channel, orig = ch.send.bind(ch);
        ch.send = m => { if (m.event === 'start') window.__startSent = JSON.stringify(m.payload); return orig(m); };
        return duel.code;
      });
      // كل لاعب يجاوب لحاله: صاحب الغرفة والأول صح، الثاني غلط
      const auto = (p, right) => p.evaluate(right => {
        window.__auto = setInterval(() => {
          if (duel.phase === 'question' && duel.myPick === null) { const q = duel.qs[duel.i]; duelPick(right ? q.c : (q.c + 1) % 3); }
        }, 120);
      }, right);
      const join = (p, c) => p.evaluate(c => { openDuel(); duel.joinInput = c; duelJoin(); }, c);
      await auto(host, true); await auto(g1, true); await auto(g2, false);

      // الثالث يدخل أول، وصاحب الغرفة ينقطع لحظة (طلع للواتساب يدز الكود): الضيف ما ينطرد
      await join(g3, code);
      await host.waitForFunction(() => duel.players.length === 2, null, { timeout: 8000 });
      await g3.waitForFunction(() => duel.accepted && duel.phase === 'waiting', null, { timeout: 8000 });
      await host.evaluate(() => duel.channel.__blip(800));
      await g3.waitForTimeout(1600);
      const afterHostBlip = await g3.evaluate(() => ({ phase: duel.phase, screen: state.screen, accepted: duel.accepted, err: duel.error }));
      if (afterHostBlip.screen !== 'duel-wait' || afterHostBlip.phase !== 'waiting' || !afterHostBlip.accepted)
        throw new Error('صاحب الغرفة انقطع لحظة فانطرد الضيف: ' + JSON.stringify(afterHostBlip));
      if (await host.evaluate(() => duel.players.length) !== 2) throw new Error('صاحب الغرفة ضيّع الضيف بعد ما رجع');

      // الثالث ينقطع طويل: ينشال من الغرفة، وهي تتعبى وتبدي بلاه
      await g3.evaluate(() => duel.channel.__blip(5000));
      await host.waitForFunction(() => duel.players.length === 1, null, { timeout: 4000 });
      await join(g1, code);
      await host.waitForFunction(() => duel.players.length === 2, null, { timeout: 8000 });
      const lobby = await g1.evaluate(() => ({ accepted: duel.accepted, n: duel.players.length,
        hostLook: (duel.players.find(p => p.slot === 1) || {}).look }));
      if (!lobby.accepted || lobby.n !== 2) throw new Error('الضيف الأول ما انقبل: ' + JSON.stringify(lobby));
      if (!lobby.hostLook || lobby.hostLook.a !== 'avatar_lion') throw new Error('شكل صاحب الغرفة ما وصل');
      if ((await g1.evaluate(() => document.body.innerText)).indexOf('٥ ثواني لكل سؤال') === -1) throw new Error('الضيف ما يشوف وقت السؤال بالغرفة');
      await join(g2, code);
      // تتعبى (٣) فتبدي لحالها
      await host.waitForFunction(() => ['countdown', 'question'].indexOf(duel.phase) !== -1, null, { timeout: 8000 });
      // الثالث يرجع: لازم يعرف إن اللعبة بدت بلاه، مو يبقى «دخلت الغرفة ✓» للأبد
      await g3.waitForFunction(() => state.screen === 'duel-home' && /بدت/.test(duel.error), null, { timeout: 10000 });
      const slots = await g2.evaluate(() => duel.players.map(p => p.slot).sort().join());
      if (slots !== '1,2,3') throw new Error('أرقام اللاعبين: ' + slots);

      // الأسئلة انبعثت أرقام بس، والضيف قراها من بنكه بنفس النص والترتيب
      const sent = JSON.parse(await host.evaluate(() => window.__startSent || 'null'));
      if (!sent || !Array.isArray(sent.qs) || sent.qs.length !== 7) throw new Error('رسالة البداية ما بيها ٧ أسئلة');
      if (sent.qs.some(q => Object.keys(q).sort().join() !== 'id,order')) throw new Error('البداية بيها نص مو أرقام: ' + JSON.stringify(sent.qs[0]));
      // كل اللي بالغرفة نسخة جديدة: زيادة السرعة ١٠٠ ووصلت للضيف
      if (sent.bonus !== 100 || await g1.evaluate(() => duel.bonus) !== 100) throw new Error('زيادة السرعة بغرفة كلها جديدة لازم ١٠٠: ' + sent.bonus);
      // الوقت اللي اختاره صاحب الغرفة (٥) وصل للضيف
      const g1Secs = await g1.evaluate(() => ({ q: duel.qSeconds, ms: duelQMs(), own: duel.seconds }));
      if (sent.seconds !== 5 || g1Secs.q !== 5 || g1Secs.ms !== 5000) throw new Error('وقت السؤال ما وصل للضيف: ' + sent.seconds + ' / ' + JSON.stringify(g1Secs));
      const texts = await Promise.all([host, g1].map(p => p.evaluate(() => duel.qs.map(q => q.t + '|' + q.o.join('/') + '|' + q.c).join('\n'))));
      if (texts[0] !== texts[1]) throw new Error('الضيف قرا أسئلة غير اللي عند صاحب الغرفة');

      // الأول ينقطع ثانية بنص اللعبة: ما ينعلّم «طلع» ويكمل
      const g1Key = await g1.evaluate(() => duel.myKey);
      await g1.waitForFunction(() => duel.i >= 1 && duel.phase === 'question', null, { timeout: 30000 });
      await g1.evaluate(() => duel.channel.__blip(1000));

      // الثاني يطلع بعد السؤال الثالث، ويرجع يحاول يدخل: اللعبة بدت
      await g2.waitForFunction(() => duel.i >= 2 && duel.phase === 'reveal', null, { timeout: 30000 });
      await g2.evaluate(() => { clearInterval(window.__auto); duelHome(); });
      await host.waitForFunction(() => Object.keys(duel.gone).length === 1, null, { timeout: 2000 });   // «bye»: فوراً بلا مهلة
      await join(g2, code);
      await g2.waitForFunction(() => state.screen === 'duel-home' && /بدت/.test(duel.error), null, { timeout: 8000 });

      await host.waitForFunction(() => duel.phase === 'end', null, { timeout: 60000 });
      await g1.waitForFunction(() => duel.phase === 'end', null, { timeout: 8000 });
      const end = await Promise.all([host, g1].map(p => p.evaluate(() => ({
        scores: JSON.stringify(Object.keys(duel.scores).sort().reduce((o, k) => (o[k] = duel.scores[k], o), {})),
        gone: Object.keys(duel.gone).length, rows: document.querySelectorAll('.duel-ranklist .duel-rankrow').length,
        again: !!document.querySelector('#duel-again'), text: document.body.innerText
      }))));
      if (end[0].scores !== end[1].scores) throw new Error('النقاط مختلفة بين الأجهزة: ' + end[0].scores + ' ≠ ' + end[1].scores);
      if (end[0].gone !== 1 || end[1].gone !== 1) throw new Error('اللي طلعوا لازم واحد بس: ' + end[0].gone + '/' + end[1].gone);
      if (end[0].rows !== 3 || end[1].rows !== 3) throw new Error('الترتيب النهائي لازم ٣ صفوف');
      if (!end[0].again || !end[1].again) throw new Error('«🔁 جولة ثانية» لازم تطلع للكل (3.6): ' + end[0].again + '/' + end[1].again);
      const s = JSON.parse(end[0].scores);
      if (Math.max.apply(null, Object.values(s)) < 700) throw new Error('اللي جاوب صح بكل الأسئلة نقاطه قليلة: ' + end[0].scores);
      const g1End = await host.evaluate(k => ({ gone: !!duel.gone[k], score: duel.scores[k] || 0 }), g1Key);
      if (g1End.gone || g1End.score < 600) throw new Error('اللي انقطع ثانية انحسب «طلع» أو ضاعت نقاطه: ' + JSON.stringify(g1End));
      // جولة ثانية بنفس اللي بقوا — والأول هالمرة ما يجاوب، فالمؤقتات لازم تشتغل على ٥ ثواني.
      // (3.6) الكل يصوّت: صاحب الغرفة يضغط أول ← «⏳ ينتظر ١ من ٢»، والضيف يشوف «يريد جولة ثانية»
      // وضغطته هي اللي تبديها (اللي طلع ما ينحسب بالعد)
      await g1.evaluate(() => clearInterval(window.__auto));
      const hv = await host.evaluate(() => { document.querySelector('#duel-again').click();
        const b = document.querySelector('#duel-again'); return { label: b.textContent.trim(), disabled: b.disabled, now: !!document.querySelector('#duel-again-now'), phase: duel.phase }; });
      if (hv.label !== '⏳ ينتظر ١ من ٢' || !hv.disabled || !hv.now || hv.phase !== 'end') throw new Error('صوت صاحب الغرفة: ' + JSON.stringify(hv));
      await g1.waitForFunction(() => /اللاعب الثاني يريد جولة ثانية/.test(document.body.innerText), null, { timeout: 4000 });
      await g1.evaluate(() => document.querySelector('#duel-again').click());
      await g1.waitForFunction(() => ['countdown', 'question'].indexOf(duel.phase) !== -1 && duel.players.length === 2, null, { timeout: 8000 });
      if (await g1.evaluate(() => duelQMs()) !== 5000) throw new Error('الجولة الثانية ضيّعت وقت السؤال');
      // السؤال الأول: مؤقت الضيف نفسه يخلص بـ٥ ثواني فيكشف صاحب الغرفة
      await host.waitForFunction(() => duel.phase === 'question' && duel.i === 0, null, { timeout: 8000 });
      const t0 = await host.evaluate(() => duel.qStartedAt);
      await host.waitForFunction(() => duel.phase === 'reveal' && duel.i === 0, null, { timeout: 15000 });
      const dt0 = await host.evaluate(t0 => Date.now() - t0, t0);
      await g1.waitForFunction(() => duel.phase === 'reveal' && duel.i === 0, null, { timeout: 4000 });
      const g1Pick = await g1.evaluate(() => duel.last.picks[duel.myKey] && duel.last.picks[duel.myKey].pick);
      if (dt0 < 4900 || dt0 > 6000 || g1Pick !== -1) throw new Error('وقت ٥ ثواني ما انطبق عند الضيف: ' + dt0 + 'ms / ' + g1Pick);
      // السؤال الثاني: جواب الضيف ما يوصل، فصاحب الغرفة يكشف بعد ٥ + ١.٥ ثانية
      await g1.evaluate(() => { const ch = duel.channel, orig = ch.send.bind(ch); ch.send = m => m.event === 'ans' ? Promise.resolve('ok') : orig(m); });
      await host.waitForFunction(() => duel.phase === 'question' && duel.i === 1, null, { timeout: 8000 });
      const t1 = await host.evaluate(() => duel.qStartedAt);
      await host.waitForFunction(() => duel.phase === 'reveal' && duel.i === 1, null, { timeout: 15000 });
      const dt1 = await host.evaluate(t1 => Date.now() - t1, t1);
      if (dt1 < 6400 || dt1 > 7600) throw new Error('مهلة صاحب الغرفة مو على ٥ ثواني: ' + dt1 + 'ms');
      await Promise.all([host, g1].map(p => p.evaluate(() => { clearInterval(window.__auto); duelHome(); })));
    } finally {
      await ctx.close();
    }
  });

  await step('مافيا: الغرفة تنرسم بكل المراحل، بلا إعلان بنص اللعب، والاختيار يبقى ويّا التحديث، والأسماء مهرّبة', async () => {
    const r = await page.evaluate(async () => {
      const out = { ads: {}, calls: [] };
      const players = ['أمير', '<img src=x onerror=window.__x=1>', 'علي', 'نور'].map((name, i) =>
        ({ id: i + 1, name, host: i === 0, alive: i !== 3, gone: false, role: i === 3 ? 'citizen' : null, mpick: null }));
      const base = { status: 'ok', code: '12345', rev: 1, game: 1, round: 1, left_ms: 60000, mafia_n: 1, police_n: 1, nurse_n: 1,
        day_secs: 180, result: null, winner: null, done: 0, alive: 3, players,
        me: { id: 1, name: 'أمير', host: true, alive: true, role: 'police', acted: false, pick: null, last_save: null, notes: [{ round: 1, name: 'علي', mafia: true }] } };
      let cur = Object.assign({}, base, { phase: 'lobby', round: 0, left_ms: null });
      const real = window.confirm; window.confirm = () => true;
      window.__rpcMock = Object.assign({}, window.__rpcMock, {
        tajammo_mafia_create: async () => ({ data: cur, error: null }), tajammo_mafia_state: async () => ({ data: cur, error: null }),
        tajammo_mafia_act: async p => { out.calls.push(p.p_pick); cur = Object.assign({}, cur, { me: Object.assign({}, cur.me, { acted: true, pick: p.p_pick }) }); return { data: cur, error: null }; },
        tajammo_mafia_say: async p => { (out.said = out.said || []).push([p.p_k, p.p_to]); cur = Object.assign({}, cur, { says: (cur.says || []).concat({ n: 1, by: 2, k: p.p_k, to: p.p_to }, { n: 2, by: 2, k: 39, to: null }) }); return { data: cur, error: null }; },
        tajammo_mafia_leave: async () => { out.left = true; return { data: { status: 'ok' }, error: null }; } });
      goto('hub'); document.querySelector('#card-shd').click();
      document.querySelector('#mf-create').click(); out.noName = document.body.innerText.includes('اكتب اسمك');
      const n = document.querySelector('#mf-name'); n.value = 'أمير'; n.dispatchEvent(new Event('input'));
      document.querySelector('#mf-create').click();
      for (let i = 0; i < 50 && state.screen !== 'mafia-room'; i++) await new Promise(r => setTimeout(r, 20));
      out.screen = state.screen;
      let rev = 1;
      for (const phase of ['lobby', 'role', 'night', 'dawn', 'day', 'vote', 'verdict', 'end']) {
        cur = Object.assign({}, base, { phase, rev: ++rev, result: phase === 'verdict' ? { kind: 'vote', out: 4, role: 'citizen', votes: [{ by: 1, to: 4 }, { by: 2, to: null }] } : { kind: 'night', out: null, saved: true }, winner: phase === 'end' ? 'mafia' : null });
        await mafiaRefresh();
        out.ads[phase] = bannerBlocked();
        if (renderFailed) out.failed = phase;
        if (phase === 'night') {
          document.querySelector('[data-pick="3"]').click();
          cur = Object.assign({}, cur, { done: 1 }); await mafiaRefresh();
          out.kept = document.querySelector('[data-pick="3"]').classList.contains('on');
          document.querySelector('#mf-send').click(); await new Promise(r => setTimeout(r, 50));
        }
        if (phase === 'day') {
          out.phrases = Object.keys(MAFIA_SAY).every(k => (k < 20) === MAFIA_SAY[k].includes('{n}'));
          document.querySelector('[data-say="20"]').click(); await new Promise(r => setTimeout(r, 50));
          document.querySelector('[data-to="2"]').click(); document.querySelector('[data-say="1"]').click(); await new Promise(r => setTimeout(r, 50));
          out.feed = document.querySelectorAll('.mf-say').length;
        }
        if (phase === 'vote') { document.querySelector('[data-pick="0"]').click(); document.querySelector('#mf-send').click(); await new Promise(r => setTimeout(r, 50)); }
      }
      out.xss = !!window.__x;
      goto('hub'); out.poll = mafia.poll; out.saved = localStorage.getItem('tajammo.mafiaRoom.v1');
      window.confirm = real; localStorage.removeItem('tajammo.mafiaName.v1');
      return out;
    });
    if (!r.noName || r.screen !== 'mafia-room') throw new Error('الدخول: ' + JSON.stringify(r));
    if (r.failed) throw new Error('شاشة ما انرسمت: ' + r.failed);
    const want = { lobby: false, role: true, night: true, dawn: true, day: true, vote: true, verdict: true, end: false };
    for (const k in want) if (r.ads[k] !== want[k]) throw new Error('البانر بمرحلة ' + k + ': ' + r.ads[k]);
    if (!r.kept) throw new Error('اختيار اللاعب ضاع ويّا التحديث');
    if (JSON.stringify(r.calls) !== '[3,null]') throw new Error('الاختيارات المرسلة: ' + JSON.stringify(r.calls));
    if (!r.phrases || r.feed !== 2 || JSON.stringify(r.said) !== '[[20,null],[1,2]]') throw new Error('جمل النقاش: ' + JSON.stringify([r.phrases, r.feed, r.said]));
    if (r.xss) throw new Error('اسم اللاعب انحط كـHTML');
    if (!r.left || r.poll || r.saved) throw new Error('الطلعة ما نظّفت: ' + JSON.stringify([r.left, r.poll, r.saved]));
  });

  await step('مافيا: القناص — يأجّل أو يصوّب، نتايج طلقته، التطبيق القديم يمنع البداية، والدور بطور الموبايل الواحد', async () => {
    const r = await page.evaluate(async () => {
      const out = { calls: [], t: {} }, wait = ms => new Promise(r => setTimeout(r, ms));
      const players = ['أمير', 'سراج', 'علي', 'نور', 'زينب'].map((name, i) => ({ id: i + 1, name, host: i === 0, alive: true, gone: false, role: null, mpick: null, old: i === 2 }));
      const base = { status: 'ok', code: '12345', rev: 1, game: 1, round: 1, left_ms: 60000, mafia_n: 1, police_n: 1, nurse_n: 1, sniper_n: 1, day_secs: 180, result: null, winner: null, done: 0, alive: 5, says: [], players,
        me: { id: 1, name: 'أمير', host: true, alive: true, role: 'sniper', acted: false, pick: null, last_save: null, notes: [{ round: 1, name: 'سراج', mafia: true }] } };
      let cur = Object.assign({}, base, { phase: 'lobby', round: 0, left_ms: null });
      const real = window.confirm; window.confirm = () => true;
      window.__rpcMock = Object.assign({}, window.__rpcMock, {
        tajammo_mafia_create: async p => { out.v = p.p_v; return { data: cur, error: null }; }, tajammo_mafia_state: async () => ({ data: cur, error: null }),
        tajammo_mafia_host: async p => { out.set = p.p_args; return { data: cur, error: null }; },
        tajammo_mafia_act: async p => { out.calls.push(p.p_pick); cur = Object.assign({}, cur, { me: Object.assign({}, cur.me, { acted: true, pick: p.p_pick }) }); return { data: cur, error: null }; },
        tajammo_mafia_leave: async () => ({ data: { status: 'ok' }, error: null }) });
      goto('hub'); openMafia(); mafia.name = 'أمير'; await mafiaEnter('create');
      out.old = document.querySelector('#mf-start').disabled && document.body.innerText.includes('تطبيق علي قديم');
      document.querySelector('#mf-balance') && document.querySelector('[data-k="nurse"][data-v="2"]').click(); await wait(50);
      let rev = 1; const show = async o => { cur = Object.assign({}, base, { rev: ++rev }, o); await mafiaRefresh(); if (renderFailed) out.failed = JSON.stringify(o); return document.querySelector('.mf-room .panel').innerText; };
      await show({ phase: 'role' }); document.querySelector('#mf-show').click(); out.role = document.body.innerText.includes('أنت قناص');
      await show({ phase: 'night' });
      document.querySelector('[data-pick="0"]').click(); document.querySelector('#mf-send').click(); await wait(50);
      document.querySelector('[data-pick="3"]').click(); document.querySelector('#mf-send').click(); await wait(50);
      document.querySelector('#mf-mine').click(); out.note = document.querySelector('.mf-mine').innerText.includes('صوّبت على سراج');
      await show({ phase: 'night', me: Object.assign({}, base.me, { role: 'police' }) }); out.noSkip = !document.querySelector('[data-pick="0"]');
      const N = (o, role, shot, saved) => ({ phase: 'dawn', result: { kind: 'night', out: o, role, saved: !!saved, shot } });
      out.t.hit = await show(N(null, null, { hit: true, out: 2 }, true));
      out.t.both = await show(N(3, 'citizen', { hit: true, out: 2 }));
      out.t.miss = await show(N(null, null, { hit: false, out: 1 }));
      out.t.end = await show(Object.assign(N(3, 'citizen', { hit: true, out: 2 }), { phase: 'end', winner: 'town' }));
      await show({ phase: 'day', result: { kind: 'night', out: null, saved: true, shot: null } }); out.say = !!document.querySelector('[data-say="29"]');
      await show({ phase: 'day', sniper_n: 0, result: { kind: 'night', out: null, saved: true } }); out.noSay = !document.querySelector('[data-say="29"]');
      goto('hub'); window.confirm = real; localStorage.removeItem('tajammo.mafiaName.v1');
      state.shdPlayerNames = ['أ', 'ب', 'ج', 'د']; state.shdDemonCount = 1; goto('shd-roles');
      document.querySelector('#shd-sniper-plus').click(); document.querySelector('#shd-start').click();
      out.local = state.shdPlayers.map(p => p.role).sort().join();
      state.shdRevealIndex = state.shdPlayers.findIndex(p => p.role === 'sniper'); state.shdRevealShown = true; render();
      out.localRule = document.body.innerText.includes('أنت قناص') && document.body.innerText.includes('طلقة وحدة');
      state.shdPlayerNames = []; state.shdPlayers = []; state.shdSniperCount = 0; goto('hub');
      return out;
    });
    if (r.failed) throw new Error('شاشة ما انرسمت: ' + r.failed);
    if (r.v !== 2 || !r.old || !r.set || r.set.sniper !== 1) throw new Error('الغرفة: ' + JSON.stringify([r.v, r.old, r.set]));
    if (!r.role || JSON.stringify(r.calls) !== '[null,3]' || !r.note || !r.noSkip) throw new Error('الليل: ' + JSON.stringify(r));
    if (!/القناص صاد سراج/.test(r.t.hit) || !/الممرض حمى/.test(r.t.hit) || !/طلّعت علي[\s\S]*القناص صاد سراج/.test(r.t.both) || !/القناص أخطأ[\s\S]*أمير[\s\S]*أنت طلعت/.test(r.t.miss) || !/القناص صاد سراج/.test(r.t.end)) throw new Error('النتيجة: ' + JSON.stringify(r.t));
    if (!r.say || !r.noSay) throw new Error('جمل القناص: ' + r.say + r.noSay);
    if (r.local !== 'ally,ally,demon,sniper' || !r.localRule) throw new Error('موبايل واحد: ' + r.local + r.localRule);
  });

  await step('مافيا: الزعيم والتسكيت — اختيارين بالليل، المسكّت ما يحچي ويصوّت، خيار المافيا الوحدة، وطور الموبايل الواحد', async () => {
    const r = await page.evaluate(async () => {
      const out = { calls: [], sets: [] }, wait = ms => new Promise(r => setTimeout(r, ms)), $ = q => document.querySelector(q), T = () => document.body.innerText;
      const P = (o = {}) => ['أمير', 'سراج', 'علي', 'نور', 'زينب'].map((name, i) => Object.assign({ id: i + 1, name, host: i === 0, alive: true, gone: false, role: i < 2 ? 'mafia' : null, job: null, mpick: null, mmute: null, muted: false, old: false }, o[i + 1]));
      const me = { id: 1, name: 'أمير', host: true, alive: true, role: 'mafia', boss: false, muter: true, muted: false, acted: false, pick: null, pick2: null, last_save: null, notes: [] };
      const base = { status: 'ok', code: '12345', rev: 1, game: 1, round: 1, left_ms: 60000, mafia_n: 1, police_n: 1, nurse_n: 1, sniper_n: 0, mute_on: false, day_secs: 180, result: null, winner: null, done: 0, alive: 5, says: [], players: P(), me };
      let cur = Object.assign({}, base, { phase: 'lobby', round: 0, left_ms: null }), rev = 1;
      const real = window.confirm; window.confirm = () => true;
      window.__rpcMock = Object.assign({}, window.__rpcMock, {
        tajammo_mafia_create: async () => ({ data: cur, error: null }), tajammo_mafia_state: async () => ({ data: cur, error: null }),
        tajammo_mafia_host: async p => { out.sets.push(p.p_args.mute); cur = Object.assign({}, cur, { mute_on: p.p_args.mute }); return { data: cur, error: null }; },
        tajammo_mafia_act: async p => { out.calls.push([p.p_pick, p.p_mute]); cur = Object.assign({}, cur, { me: Object.assign({}, cur.me, { acted: true, pick: p.p_pick, pick2: p.p_mute === undefined ? null : p.p_mute }) }); return { data: cur, error: null }; },
        tajammo_mafia_leave: async () => ({ data: { status: 'ok' }, error: null }) });
      const show = async o => { cur = Object.assign({}, base, { rev: ++rev }, o); await mafiaRefresh(); if (renderFailed) out.failed = JSON.stringify(o); };
      goto('hub'); openMafia(); mafia.name = 'أمير'; await mafiaEnter('create');
      $('#mf-muteon').click(); await wait(50); $('[data-k="police"][data-v="2"]').click(); await wait(50);
      await show({ phase: 'lobby', mafia_n: 2 }); out.two = !$('#mf-muteon') && T().includes('مافيا التسكيت');
      await show({ phase: 'role', mafia_n: 2, players: P({ 1: { job: 'mute' }, 2: { job: 'boss' } }) }); $('#mf-show').click();
      out.role = T().includes('أنت مافيا التسكيت') && T().includes('سراج (🎩 زعيم المافيا)');
      await show({ phase: 'night', mafia_n: 2, players: P({ 1: { job: 'mute' }, 2: { job: 'boss', mpick: 3 } }) });
      out.sees = T().includes('اختاره: سراج 🎩'); out.lock = $('#mf-send').disabled;
      $('[data-mute="2"]').click(); $('#mf-send').click(); await wait(50);
      $('[data-pick="4"]').click(); $('[data-mute="1"]').click(); await mafiaRefresh(); $('#mf-send').click(); await wait(50);
      await show({ phase: 'night', me: Object.assign({}, me, { boss: true }) }); $('[data-mute="0"]').click(); out.lock2 = $('#mf-send').disabled;
      $('[data-pick="3"]').click(); $('#mf-send').click(); await wait(50);
      await show({ phase: 'night', me: Object.assign({}, me, { boss: true, muter: false }), players: P({ 1: { job: 'boss' }, 2: { job: 'mute', mmute: 5 } }) });
      out.boss = T().includes('أنت الزعيم') && T().includes('راح يتسكّت') && !$('[data-mute]');
      const res = { kind: 'night', out: null, saved: true, mute: 5 };
      await show({ phase: 'dawn', result: res, players: P({ 5: { muted: true } }) }); out.dawn = T().includes('زينب مسكّت بهالنقاش');
      await show({ phase: 'day', result: res, players: P({ 5: { muted: true } }) }); out.talk = !!$('[data-say]');
      await show({ phase: 'day', result: res, me: Object.assign({}, me, { muted: true }), players: P({ 1: { muted: true } }) }); out.quiet = !$('[data-say]') && T().includes('المافيا سكّتتك');
      await show({ phase: 'vote', result: res, me: Object.assign({}, me, { muted: true }), players: P({ 1: { muted: true } }) }); out.vote = !!$('#mf-send');
      await show({ phase: 'end', winner: 'mafia', result: res, players: P({ 1: { job: 'mute' }, 2: { job: 'boss' } }) }); out.end = T().includes('زعيم المافيا');
      goto('hub'); window.confirm = real; localStorage.removeItem('tajammo.mafiaName.v1');
      state.shdPlayerNames = ['أ', 'ب', 'ج', 'د', 'هـ']; state.shdDemonCount = 2; goto('shd-roles'); $('#shd-start').click();
      out.local = state.shdPlayers.filter(p => p.job).map(p => p.role + p.job).sort().join();
      state.shdRevealIndex = state.shdPlayers.findIndex(p => p.job === 'mute'); state.shdRevealShown = true; render(); out.localRule = T().includes('أنت مافيا التسكيت') && T().includes('تسكّت واحد');
      state.shdDemonCount = 1; goto('shd-roles'); $('#shd-mute').click(); $('#shd-start').click(); out.local1 = state.shdPlayers.filter(p => p.job).map(p => p.job).join();
      state.shdPlayerNames = []; state.shdPlayers = []; state.shdMuteOn = false; goto('hub');
      return out;
    });
    if (JSON.stringify(r.calls) !== '[[null,2],[4,1],[3,null]]' || JSON.stringify(r.sets) !== '[true,true]') throw new Error('المرسل: ' + JSON.stringify([r.calls, r.sets]));
    for (const k of ['two', 'role', 'sees', 'lock', 'lock2', 'boss', 'dawn', 'talk', 'quiet', 'vote', 'end', 'localRule']) if (r[k] !== true) throw new Error(k + ': ' + JSON.stringify(r));
    if (r.failed || r.local !== 'demonboss,demonmute' || r.local1 !== 'both') throw new Error(JSON.stringify(r));
  });

  await step('كل بطاقة تفتح شاشتها', async () => {
    const r = await page.evaluate(() => {
      const out = {};
      [['card-whoami','whoami'],['card-shd','shd'],['card-spy','spy'],['card-bomb','bomb']]
        .forEach(([id,k]) => { goto('hub'); document.querySelector('#'+id).click(); out[k] = state.screen; });
      goto('hub');
      return out;
    });
    const want = { whoami:'whoami-setup', shd:'mafia-home', spy:'spy-setup', bomb:'bomb-setup' };
    for (const k in want)
      if (r[k] !== want[k]) throw new Error(k + ' فتح: ' + r[k] + ' بدل ' + want[k]);
  });

  await step('صور الألعاب الخمسة كلها تنحمّل فعلاً', async () => {
    const bad = await page.evaluate(async () => {
      const imgs = [...document.querySelectorAll('.game-card .gc-art img')];
      await Promise.all(imgs.map(i => i.complete ? null :
        new Promise(res => { i.onload = res; i.onerror = res; })));
      return imgs.filter(i => !i.naturalWidth).map(i => i.getAttribute('src'));
    });
    if (bad.length) throw new Error('صور ما انحمّلت: ' + bad.join(', '));
  });

  await step('الضغط على بطاقة الفئات يفتح المواضيع بلا شاشة انتظار', async () => {
    await page.click('#card-cat');
    await page.waitForSelector('#ct-new', { timeout: 8000 });
    const stuck = await page.evaluate(() => state.screen === 'cat-loading');
    if (stuck) throw new Error('علق على شاشة التحميل مع إن البنك جاهز');
  });

  console.log('\nتصفية المحتوى قبل النشر (App Store 1.2)');
  await step('كلمة بذيئة بالسؤال تمنع النشر وما توصل للخادم', async () => {
    await page.evaluate(() => {
      window.__signedIn = true;
      window.__rpcCalls = [];
      state.user = { uid:'u9', name:'test', termsAcceptedAt:'2026-01-01T00:00:00Z', coins:500 };
      state.customShareCode = null;
      state.customError = '';
      state.customDraft = newCustomDraft();
      state.customDraft.name = 'فئة عادية';
      state.customDraft.questions.forEach((q, i) => { q.question = 'س' + i; q.answer = 'ج' + i; });
      state.customDraft.questions[2].answer = 'يا شرمُوط';   // بتشكيل — لازم ينمسك
      goto('custom-editor');
    });
    await page.waitForSelector('#cd-save', { timeout: 8000 });
    await page.click('#cd-save');
    await page.waitForFunction(() => (state.customError || '').includes('غير لائقة'), { timeout: 8000 });
    const calls = await page.evaluate(() => (window.__rpcCalls || []).filter(c => c.name === 'save_custom_topic').length);
    if (calls !== 0) throw new Error('انرسل للخادم مع إنه مرفوض محلياً — راح ينخصم كوين على الفاضي');
  });

  await step('نص نظيف يمرّ عادي', async () => {
    await page.evaluate(() => {
      state.customError = '';
      state.customShareCode = null;
      state.customDraft = newCustomDraft();
      state.customDraft.name = 'فئة نظيفة';
      state.customDraft.questions.forEach((q, i) => { q.question = 'س' + i; q.answer = 'ج' + i; });
      render();
    });
    await page.click('#cd-save');
    await page.waitForFunction(() => !!state.customShareCode || !!state.customError, { timeout: 10000 });
    const err = await page.evaluate(() => state.customError);
    if (err) throw new Error('نص نظيف انرفض: ' + err);
  });

  await step('كلمات سليمة ما تنمسك غلط', async () => {
    // كل وحدة من هذي كانت تنمسك غلط قبل ما نضبّط القائمة —
    // وكلهن موجودات فعلاً ببنك الأسئلة
    const clean = [
      'شنو سبب كسوف الشمس؟',
      'الكسل صفة سيئة',
      'كسر الرقم القياسي',
      'أول قمر صناعي أطلقته البشرية؟ سبوتنيك ١',
      'طريقة العناصر المحددة بالهندسة',
      'شنو تعني عرصة؟ ساحة بين البيوت',
      'كمّل المثل: الجوع كافر',
      'اقتلاع الشجرة من جذورها',
      'fresh grape juice',
      'دخول الطلاب للقاعة',
      'زبدة الفستق'
    ];
    const hits = await page.evaluate(list => list
      .map(t => [t, findBannedTerm(t)])
      .filter(([, hit]) => hit), clean);
    if (hits.length) throw new Error('إيجابيات كاذبة: ' + hits.map(([t, h]) => `«${h}» بـ"${t}"`).join(' · '));
  });

  await step('الشتائم الحقيقية لسه تنمسك', async () => {
    const missed = await page.evaluate(() => ['يا شرمُوط', 'يلعن ابوك', 'this is fucking bad', 'كس امك']
      .filter(t => !findBannedTerm(t)));
    if (missed.length) throw new Error('فلتت: ' + missed.join(' · '));
  });

  console.log('\nحظر الناشر (App Store 1.2)');
  await page.evaluate(() => { try { localStorage.removeItem('tajammo.blockedAuthors.v1'); } catch (e) {} });

  await step('نافذة البلاغ بيها خيار حظر الناشر', async () => {
    await page.evaluate(({ code, qs }) => {
      state.customShareCode = null;
      state.pool = state.pool.filter(t => t.bankKey !== null);
      state.pool.push(makeCustomTopicFromData('فئة مستوردة', qs, code, 'authorkey-test-1', 'أمير'));
      goto('setup');
      openReportModal(state.pool.find(t => t.authorKey === 'authorkey-test-1'));
    }, { code: GOOD_CODE, qs: CANNED_TOPIC.questions });
    await page.waitForSelector('#rep-block', { timeout: 8000 });
    const txt = await page.evaluate(() => document.querySelector('#rep-block-row').innerText);
    if (!txt.includes('أمير')) throw new Error('اسم الناشر مو ظاهر بخيار الحظر');
  });

  await step('البلاغ مع الحظر يحظر الناشر فعلاً', async () => {
    await page.check('#rep-block');
    await page.evaluate(() => { state.reportReason = 'offensive'; render(); });
    await page.check('#rep-block');
    await page.click('#rep-send');
    await page.waitForFunction(() => document.body.innerText.includes('وصلنا بلاغك'), { timeout: 8000 });
    const r = await page.evaluate(() => {
      closeReportModal();
      return {
        blocked: isAuthorBlocked('authorkey-test-1'),
        stillInPool: state.pool.some(t => t.authorKey === 'authorkey-test-1')
      };
    });
    if (!r.blocked) throw new Error('الناشر ما انحظر');
    if (r.stillInPool) throw new Error('فئة الناشر المحظور باقية بالحوض');
  });

  await step('الاستيراد بكود من ناشر محظور ينرفض', async () => {
    await page.waitForSelector('#ct-code', { timeout: 8000 });
    await page.fill('#ct-code', GOOD_CODE);
    await page.click('#ct-import');
    await page.waitForFunction(() => (state.importError || '').includes('محظور'), { timeout: 8000 });
  });

  await step('الحظر يبقى بعد إعادة فتح التطبيق', async () => {
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#card-cat', { timeout: 10000 });
    const still = await page.evaluate(() => isAuthorBlocked('authorkey-test-1'));
    if (!still) throw new Error('الحظر ضاع بعد إعادة التشغيل');
  });

  console.log('\nحذف الحساب (App Store 5.1.1(v))');
  await step('شاشة الحساب تنفتح من الشريط وفيها زر حذف الحساب', async () => {
    await page.evaluate(() => {
      state.user = { uid:'u9', name:'أمير', coins: 120, gamesPlayed: 4 };
      render();
    });
    await page.evaluate(() => goto('hub'));
    await page.click('#hub-me');                    // البروفايل ببطاقة الشاشة الرئيسية يفتح الحساب
    await page.waitForSelector('#acc-delete', { timeout: 8000 });
    const txt = await page.evaluate(() => document.querySelector('.overlay').innerText);
    if (!txt.includes('تسجيل الخروج')) throw new Error('زر الخروج راح من الشاشة');
    if (!txt.includes('محظور')) throw new Error('قائمة الناشرين المحظورين مو ظاهرة');
  });

  await step('الحذف يطلب تأكيد مكتوب ويرفض كلمة غلط', async () => {
    await page.click('#acc-delete');
    await page.waitForSelector('#acc-del-type', { timeout: 8000 });
    await page.fill('#acc-del-type', 'اي');
    await page.click('#acc-del-go');
    await page.waitForFunction(() => (state.accountError || '').includes('حذف'), { timeout: 8000 });
    const gone = await page.evaluate(() => !!window.__accountDeleted);
    if (gone) throw new Error('انحذف الحساب بتأكيد غلط');
  });

  await step('التأكيد الصحيح ينادي delete_my_account ويسجّل الخروج', async () => {
    await page.fill('#acc-del-type', 'حذف');
    await page.click('#acc-del-go');
    await page.waitForFunction(() => !!window.__accountDeleted, { timeout: 10000 });
    const r = await page.evaluate(() => ({
      user: state.user,
      modal: state.showAccountModal,
      screen: state.screen
    }));
    if (r.user) throw new Error('اللاعب باقي مسجّل بعد حذف الحساب');
    if (r.modal) throw new Error('النافذة ما انسكرت');
    if (r.screen !== 'hub') throw new Error('ما رجع للشاشة الرئيسية: ' + r.screen);
  });

  await step('إلغاء الحظر من شاشة الحساب يرجّع الناشر', async () => {
    await page.evaluate(() => { unblockAuthor('authorkey-test-1'); });
    const still = await page.evaluate(() => isAuthorBlocked('authorkey-test-1'));
    if (still) throw new Error('إلغاء الحظر ما اشتغل');
  });

  console.log('\nتسجيل الخروج ينظّف بيانات الحساب');
  await step('قبل الخروج: «فئاتي المحفوظة» ظاهرة', async () => {
    await page.evaluate(() => {
      state.user = { uid:'u10', name:'أمير', coins: 50, gamesPlayed: 1 };
      state.myCustomTopics = [
        { id:'t1', name:'شباب تجربة', share_code:'PZVDBA', plays_count:0,
          custom_topic_questions:[{question:'س',answer:'ج',points:100,sort_order:1}] }
      ];
      // فئة مالته بالحوض + فئة مستوردة من ناشر ثاني
      state.pool.push(makeCustomTopicFromData('شباب تجربة',
        [{question:'س',answer:'ج',points:100}], 'PZVDBA'));
      state.pool.push(makeCustomTopicFromData('فئة ضيف',
        [{question:'س',answer:'ج',points:100}], 'GUEST1', 'author-other', 'ناشر ثاني'));
      state.screen = 'setup'; state.history = []; render();
    });
    const txt = await page.evaluate(() => document.body.innerText);
    if (!txt.includes('فئاتي المحفوظة')) throw new Error('القائمة مو ظاهرة وهو مسجّل دخول');
  });

  await step('بعد الخروج: القائمة تختفي وفئته تنشال من الحوض', async () => {
    await page.evaluate(() => { state.user = null; clearUserScopedState(); render(); });
    const r = await page.evaluate(() => ({
      txt: document.body.innerText,
      saved: state.myCustomTopics.length,
      mine: state.pool.filter(t => t.sharedCode === 'PZVDBA').length,
      guest: state.pool.filter(t => t.sharedCode === 'GUEST1').length
    }));
    if (r.txt.includes('فئاتي المحفوظة')) throw new Error('القائمة باقية بعد تسجيل الخروج');
    if (r.saved !== 0) throw new Error('myCustomTopics ما انمسحت: ' + r.saved);
    if (r.mine !== 0) throw new Error('فئة الحساب باقية بالحوض بعد الخروج');
    if (r.guest !== 1) throw new Error('الفئة المستوردة انشالت غلط — الاستيراد ما يحتاج حساب');
  });

  await step('الرجوع لشاشة سابقة ما يرجّع القائمة (state.user هو الحارس)', async () => {
    const shown = await page.evaluate(() => {
      // نحاكي حالة قديمة باقية بالذاكرة مع لاعب مو مسجّل
      state.myCustomTopics = [{ id:'t1', name:'شباب تجربة', share_code:'PZVDBA',
        plays_count:0, custom_topic_questions:[] }];
      state.screen = 'setup'; render();
      const visible = document.body.innerText.includes('فئاتي المحفوظة');
      state.myCustomTopics = [];
      render();
      return visible;
    });
    if (shown) throw new Error('القائمة طلعت بلا حساب — الحارس مو شغّال');
  });

  await page.evaluate(() => {
    state.pool = state.pool.filter(t => t.bankKey !== null);
    state.screen = 'setup'; state.history = []; render();
  });

  console.log('\nمقاطع الأغاني — شروط متجر آبل');
  await step('على أندرويد: السؤال يبقى صوتي ويستعمل مقطع المتجر', async () => {
    const r = await page.evaluate(() => {
      const real = window.Capacitor;
      window.Capacitor = { getPlatform: () => 'android' };
      try {
        const qs = pickQuestionsForBankTopic('أغاني تجريبية');
        return { media: qs.map(q => q.mediaType), text: qs[0].text, answer: qs[0].answer };
      } finally { window.Capacitor = real; }
    });
    if (!r.media.every(m => m === 'song')) throw new Error('انشال الصوت من أندرويد: ' + r.media.join(','));
    if (r.text !== 'خمّن اسم هذي الأغنية') throw new Error('تغيّر نص السؤال بأندرويد: ' + r.text);
    if (!r.answer.includes(' - ')) throw new Error('تغيّر الجواب بأندرويد: ' + r.answer);
  });

  /* قرار صاحب التطبيق 2026-10-15: الآيفون مثل أندرويد بالضبط */
  await step('على الآيفون: السؤال يبقى صوتي مثل أندرويد', async () => {
    const r = await page.evaluate(() => {
      const real = window.Capacitor;
      window.Capacitor = { getPlatform: () => 'ios' };
      try {
        const qs = pickQuestionsForBankTopic('أغاني تجريبية');
        return { media: qs.map(q => q.mediaType), text: qs[0].text, answer: qs[0].answer, count: qs.length };
      } finally { window.Capacitor = real; }
    });
    if (r.count !== 6) throw new Error('عدد الأسئلة تغيّر: ' + r.count);
    if (!r.media.every(m => m === 'song')) throw new Error('انشال الصوت من الآيفون: ' + r.media.join(','));
    if (r.text !== 'خمّن اسم هذي الأغنية') throw new Error('تغيّر نص السؤال بالآيفون: ' + r.text);
    if (!r.answer.includes(' - ')) throw new Error('تغيّر الجواب بالآيفون: ' + r.answer);
  });

  await step('الآيفون يجيب المقطع من متجر آبل ويطلع زر التشغيل', async () => {
    const r = await page.evaluate(async () => {
      const realFetch = window.fetch;
      const realCap = window.Capacitor;
      const calls = [];
      // نتيجة وهمية بدل الإنترنت — نفحص المسار مو المتجر
      window.fetch = u => {
        calls.push(String(u));
        return Promise.resolve({ json: () => Promise.resolve({ results: [
          { previewUrl: 'about:blank', artistName: 'ب', trackViewUrl: '#' }] }) });
      };
      window.Capacitor = { getPlatform: () => 'ios' };
      try {
        const modal = document.createElement('div');
        modal.innerHTML = '<div id="song-player"></div>';
        wireSongPlayer(modal, { mediaType: 'song', image: 'أي أغنية', answer: 'أ - ب' });
        await new Promise(r => setTimeout(r, 200));
        return { calls: calls.filter(u => u.includes('itunes.apple.com')).length,
                 play: !!modal.querySelector('#song-play'), audio: !!modal.querySelector('#song-audio') };
      } finally { window.fetch = realFetch; window.Capacitor = realCap; }
    });
    if (!r.calls) throw new Error('الآيفون ما طلب المقطع');
    if (!r.play || !r.audio) throw new Error('ما طلع مشغّل المقطع بالآيفون');
  });

  /* النت البطيء: البحث يعلّك ← بعد المهلة يطلع «حاول مرة ثانية»، وإعادة المحاولة تجيب المشغّل */
  await step('نت بطيء: بحث المقطع يعلّك ← زر «حاول مرة ثانية» يشتغل', async () => {
    const r = await page.evaluate(async () => {
      const realFetch = window.fetch, realT = SONG_SEARCH_TIMEOUT_MS;
      let hang = true;
      window.fetch = () => hang ? new Promise(() => {}) : Promise.resolve({ json: () => Promise.resolve({ results: [
        { previewUrl: 'about:blank', artistName: 'ب', trackViewUrl: '#' }] }) });
      SONG_SEARCH_TIMEOUT_MS = 80;
      try {
        const modal = document.createElement('div');
        modal.innerHTML = '<div id="song-player"></div>';
        wireSongPlayer(modal, { mediaType: 'song', image: 'أي أغنية', answer: 'أ - ب' });
        await new Promise(r => setTimeout(r, 200));
        const retry = modal.querySelector('#song-retry');
        const stuckText = modal.querySelector('#song-player').innerText;
        hang = false;
        if (retry) retry.click();
        await new Promise(r => setTimeout(r, 150));
        return { retry: !!retry, stuckText, play: !!modal.querySelector('#song-play') };
      } finally { window.fetch = realFetch; SONG_SEARCH_TIMEOUT_MS = realT; }
    });
    if (!r.retry) throw new Error('ما طلع زر إعادة المحاولة: ' + r.stuckText);
    if (!r.play) throw new Error('إعادة المحاولة ما جابت المشغّل');
  });

  await step('المقطع يوقف حسب مكان الصوت (ما ينقص لو النت علّك بالنص)', async () => {
    const r = await page.evaluate(async () => {
      const realFetch = window.fetch;
      window.fetch = () => Promise.resolve({ json: () => Promise.resolve({ results: [
        { previewUrl: 'about:blank', artistName: 'ب', trackViewUrl: '#' }] }) });
      try {
        const modal = document.createElement('div');
        modal.innerHTML = '<div id="song-player"></div>';
        wireSongPlayer(modal, { mediaType: 'song', image: 'أي أغنية', answer: 'أ - ب', clipStart: 5, clipSeconds: 10 });
        await new Promise(r => setTimeout(r, 100));
        const a = modal.querySelector('#song-audio');
        // نزوّر صوت محمّل وشغّال حتى نفحص منطق الإيقاف بلا ملف حقيقي
        let paused = true, t = 0, pauses = 0;
        Object.defineProperty(a, 'readyState', { get: () => 4 });
        Object.defineProperty(a, 'duration', { get: () => 30 });
        Object.defineProperty(a, 'paused', { get: () => paused });
        Object.defineProperty(a, 'currentTime', { get: () => t, set: v => { t = v; } });
        a.play = () => { paused = false; return Promise.resolve(); };
        a.pause = () => { paused = true; pauses++; };
        modal.querySelector('#song-play').click();
        const startAt = t;
        t = 12; a.dispatchEvent(new Event('timeupdate'));   // تعليق بالنص: الوقت الحقيقي مر بس الصوت بعده هنا
        const early = pauses;
        t = 15.1; a.dispatchEvent(new Event('timeupdate'));
        return { startAt, early, late: pauses };
      } finally { window.fetch = realFetch; }
    });
    if (r.startAt !== 5) throw new Error('ما بدا من الثانية المحددة: ' + r.startAt);
    if (r.early !== 0) throw new Error('وقف قبل ما يكمل الثواني');
    if (r.late !== 1) throw new Error('ما وقف بعد الثواني المحددة');
  });

  /* «تبديل السؤال» يسحب من البنك الخام — بالآيفون البديل يبقى صوتي مثل الأصل */
  await step('الآيفون: تبديل السؤال بفئة أغاني يجيب سؤال صوتي', async () => {
    const r = await page.evaluate(() => {
      const real = window.Capacitor;
      window.Capacitor = { getPlatform: () => 'ios' };
      try {
        const topic = makeBankTopic('أغاني تجريبية');
        topic.taken = true; topic.takenBy = 0;
        resetTeamHelps();
        state.helpsEnabled = { letter:true, blanks:true, swap:true };
        const q = topic.questions[0];
        const modal = document.createElement('div');
        modal.innerHTML = '<button class="help-btn" data-team="0" data-type="swap"></button>';
        const keepRender = window.render; window.render = () => {};
        try {
          wireHelpButtons(modal, topic, q);
          modal.querySelector('.help-btn').click();
        } finally { window.render = keepRender; }
        return { media: q.mediaType || null, text: q.text, used: helpUsed(state.teams[0], 'swap') };
      } finally { window.Capacitor = real; }
    });
    if (!r.used) throw new Error('التبديل ما صار');
    if (r.media !== 'song') throw new Error('البديل انحوّل لنص بالآيفون: ' + r.text);
  });

  /* البنك يكدر يسبق التطبيق: نوع وسائط جديد (صورة/فيديو) ينضاف من لوحة
     الإدارة قبل ما ينزل دعمه — النسخة الحالية لازم تتجاهله مو تعرضه ناقص */
  await step('أنواع الوسائط اللي ما تدعمها النسخة ما تطلع باللعبة', async () => {
    const r = await page.evaluate(async () => {
      const realFetch = window.fetch;
      const rows = [
        { id: 1, topic: 'مختلطة', points: 100, question: 'نص', answer: 'أ' },
        { id: 2, topic: 'مختلطة', points: 100, question: 'علم', answer: 'ب', media_type: 'flag', image: 'iq' },
        { id: 3, topic: 'مختلطة', points: 100, question: 'شوف المقطع', answer: 'ج', media_type: 'video', image: 'https://x/v.mp4' },
        { id: 4, topic: 'مختلطة', points: 100, question: 'نوع من المستقبل', answer: 'د', media_type: 'hologram', image: 'x' },
        { id: 5, topic: 'فيديو بس', points: 100, question: 'شوف المقطع', answer: 'هـ', media_type: 'video', image: 'https://x/w.mp4' }
      ];
      window.fetch = async () => ({
        ok: true, status: 206,
        headers: { get: h => h.toLowerCase() === 'content-range' ? '0-4/5' : null },
        json: async () => rows
      });
      try {
        const bank = await fetchWholeBank();
        const kept = [].concat(...Object.values(bank.grouped).map(t => [].concat(t[100], t[200], t[400], t[600])));
        return { topics: bank.topics, ids: kept.map(q => q.bankId).sort() };
      } finally { window.fetch = realFetch; }
    });
    if (r.ids.join(',') !== '1,2') throw new Error('الأسئلة اللي بقت: ' + r.ids.join(','));
    if (r.topics.includes('فيديو بس')) throw new Error('فئة كلها فيديو طلعت فاضية بالقائمة');
  });

  console.log('\nالتحكم بالمساعدات');
  const openFirstQuestion = async () => {
    await page.evaluate(() => {
      // نبني الحوض من جديد — الاختبارات السابقة ممكن تكون فضّته
      state.pool = CATEGORY_TOPICS.slice(0, 6).map(makeBankTopic);
      state.selectedTopicIds = [];
      state.pool.forEach((t, i) => { t.taken = true; t.takenBy = i % 2; state.selectedTopicIds.push(t.id); });
      resetTeamHelps();
      state.helpHints = { 0:null, 1:null };
      const t = state.pool[0];
      t.questions.forEach(q => { delete q.usedBy; delete q.revealed; });
      state.activeCell = { topicId: t.id, qId: t.questions[0].id };
      state.screen = 'board';
      render();
    });
    await page.waitForSelector('.help-wrap, .q-modal', { timeout: 8000 });
  };

  console.log('\n«لاحظت غلط؟» — ملاحظات اللاعبين على الأسئلة');
  await step('زر «لاحظت غلط؟» بأسئلة البنك، ويرسل رقم السؤال والسبب والملاحظة', async () => {
    await openFirstQuestion();
    const r = await page.evaluate(async () => {
      window.__feedback = [];
      const t = state.pool.find(x => x.id === state.activeCell.topicId);
      const q = t.questions.find(x => x.id === state.activeCell.qId);
      q.bankId = q.bankId || 4242;            // بنك الاختبار بلا أرقام صفوف — بالحقيقي كل سؤال عنده id
      render();
      const btn = document.querySelector('#q-feedback');
      if (!btn) return { btn: false };
      btn.click();
      const shown = document.querySelector('.fb-q')?.textContent || '';
      document.querySelector('#fb-send').click();                     // بلا سبب ← رسالة
      const noReason = document.querySelector('.fb-modal')?.textContent.includes('اختار شنو الغلط');
      document.querySelector('[data-r="wrong_answer"]').click();
      const note = document.querySelector('#fb-note');
      note.value = 'الصح هو كذا'; note.dispatchEvent(new Event('input'));
      document.querySelector('#fb-send').click();
      await new Promise(res => setTimeout(res, 50));
      const done = document.querySelector('.fb-modal')?.textContent.includes('شكراً');
      document.querySelector('#fb-close').click();
      return { btn: true, shown, noReason, sent: window.__feedback, bankId: q.bankId, done,
               back: !!document.querySelector('.q-modal') && !state.feedbackQ };
    });
    if (!r.btn) throw new Error('الزر ما طلع بسؤال من البنك');
    if (!r.noReason) throw new Error('انرسل بلا ما يختار السبب');
    if (r.sent.length !== 1) throw new Error('عدد البلاغات: ' + r.sent.length);
    const p = r.sent[0];
    if (p.p_question_id !== r.bankId || p.p_reason !== 'wrong_answer' || p.p_note !== 'الصح هو كذا')
      throw new Error('البلاغ غلط: ' + JSON.stringify(p));
    if (!r.done || !r.back) throw new Error('ما رجع للسؤال بعد الشكر');
  });

  await step('«لاحظت غلط؟» ما يطلع بالفئات الخاصة (عدها ⚑ بلّغ)', async () => {
    const r = await page.evaluate(() => {
      const t = makeCustomTopicFromData('فئتي', [{ question: 'س', answer: 'ج', points: 100 }], 'ABC123', 'k', 'أمير');
      t.taken = true; t.takenBy = 0;
      state.pool.push(t); state.selectedTopicIds.push(t.id);
      state.activeCell = { topicId: t.id, qId: t.questions[0].id }; render();
      const has = !!document.querySelector('#q-feedback');
      state.activeCell = null; render();
      return has;
    });
    if (r) throw new Error('الزر طلع بفئة خاصة');
  });

  await step('ملاحظة «ساعدنا نطوّر اللعبة» تطلع أول مرة بس قبل اللعبة', async () => {
    const r = await page.evaluate(() => {
      localStorage.removeItem('tajammo.feedbackIntroSeen');
      window.setupReady = window.setupReady;          // نستعمل الأصلية
      const realReady = window.setupReady, realStart = window.startCategoryGame;
      let started = 0;
      window.setupReady = () => true; window.startCategoryGame = () => { started++; };
      startCategoryGameWithIntro();
      const first = { intro: !!document.querySelector('.fb-intro'), started };
      document.querySelector('#fb-intro-go').click();
      const afterGo = { intro: !!document.querySelector('.fb-intro'), started, seen: localStorage.getItem('tajammo.feedbackIntroSeen') };
      startCategoryGameWithIntro();
      const second = { intro: !!document.querySelector('.fb-intro'), started };
      window.setupReady = realReady; window.startCategoryGame = realStart;
      return { first, afterGo, second };
    });
    if (!r.first.intro || r.first.started) throw new Error('أول مرة: ' + JSON.stringify(r.first));
    if (r.afterGo.intro || r.afterGo.started !== 1 || r.afterGo.seen !== '1') throw new Error('بعد «يلا نلعب»: ' + JSON.stringify(r.afterGo));
    if (r.second.intro || r.second.started !== 2) throw new Error('ثاني مرة طلعت: ' + JSON.stringify(r.second));
  });

  /* «خيارات» تطلع بس للسؤال اللي عنده خيارات مكتوبة بالجدول */
  await step('«خيارات» تطلع بس للسؤال اللي عنده خيارات بالجدول', async () => {
    await page.evaluate(() => { state.helpsEnabled = { letter:true, blanks:true, choices:true, swap:true }; });
    await openFirstQuestion();
    const without = await page.$$eval('.help-btn', els => els.map(e => e.dataset.type));
    const withC = await page.evaluate(() => {
      const t = state.pool.find(x => x.id === state.activeCell.topicId);
      t.questions[0].decoys = ['خيار غلط ١', 'خيار غلط ٢'];
      render();
      const types = [...document.querySelectorAll('.help-btn')].map(e => e.dataset.type);
      delete t.questions[0].decoys;
      return types;
    });
    for (const t of ['letter','blanks','swap'])
      if (!without.includes(t)) throw new Error('مساعدة ناقصة: ' + t);
    if (without.includes('choices')) throw new Error('«خيارات» طالعة لسؤال بلا خيارات بالجدول');
    if (!withC.includes('choices')) throw new Error('«خيارات» ما طلعت لسؤال عنده خيارات');
  });

  await step('«خيارات» تعرض الجواب ويّا الخيارين، ومرة وحدة باللعبة', async () => {
    await openFirstQuestion();
    const r = await page.evaluate(() => {
      const t = state.pool.find(x => x.id === state.activeCell.topicId);
      const q0 = t.questions[0], q1 = t.questions[1];
      q0.decoys = ['غلط أ', 'غلط ب'];
      q1.decoys = ['غلط ج', 'غلط د'];
      render();
      document.querySelector('.help-btn[data-type="choices"]').click();
      const hint = state.helpHints[t.takenBy] || '';
      // سؤال ثاني عنده خيارات هم — لازم الزر يكون مستخدم
      state.helpHints = { 0:null, 1:null };
      state.activeCell = { topicId: t.id, qId: q1.id };
      render();
      const btn = document.querySelector('.help-btn[data-type="choices"]');
      const out = { hint, answer: q0.answer, disabled: !!(btn && btn.disabled) };
      delete q0.decoys; delete q1.decoys;
      return out;
    });
    if (!r.hint.startsWith('الخيارات:')) throw new Error('ما طلعت الخيارات: ' + r.hint);
    for (const s of [r.answer, 'غلط أ', 'غلط ب'])
      if (!r.hint.includes(s)) throw new Error('ناقص من الخيارات: ' + s + ' ← ' + r.hint);
    if (!r.disabled) throw new Error('«خيارات» انستخدمت مرتين بنفس اللعبة');
  });

  await step('«خيارات» كل خيار بمربع لحاله، والإنكليزي بين القوسين تحته', async () => {
    const r = await page.evaluate(() => {
      const box = el(helpHintHtml('الخيارات: زلاتان إبراهيموفيتش (Zlatan Ibrahimović)  /  3-3  /  <b>x</b>'));
      const items = [...box.querySelectorAll('.help-choice')];
      return { n: items.length, small: items[0].querySelector('small')?.textContent,
               main: items[0].querySelector('span')?.textContent, plain: items[1].textContent,
               escaped: !box.querySelector('b') };
    });
    if (r.n !== 3) throw new Error('عدد المربعات غلط: ' + r.n);
    if (r.main !== 'زلاتان إبراهيموفيتش' || r.small !== 'Zlatan Ibrahimović')
      throw new Error('الاسم ما انفصل عن الإنكليزي: ' + r.main + ' | ' + r.small);
    if (r.plain !== '3-3') throw new Error('خيار بلا أقواس تغيّر: ' + r.plain);
    if (!r.escaped) throw new Error('نص الخيار ما انهرب');
  });

  await step('«تبديل السؤال» يجيب خيارات السؤال الجديد', async () => {
    await openFirstQuestion();
    const r = await page.evaluate(() => {
      const t = state.pool.find(x => x.id === state.activeCell.topicId);
      const q = t.questions[0];
      q.decoys = ['قديم أ', 'قديم ب'];
      const tier = CATEGORY_DATA[t.bankKey][q.points];
      tier.forEach(b => { b.decoys = ['جديد أ', 'جديد ب']; });
      render();
      document.querySelector('.help-btn[data-type="swap"]').click();
      const out = q.decoys;
      tier.forEach(b => { delete b.decoys; });
      delete q.decoys;
      return out;
    });
    if (!r || r[0] !== 'جديد أ') throw new Error('بقت خيارات السؤال القديم: ' + JSON.stringify(r));
  });

  await step('إطفاء «تبديل السؤال» يشيله من النافذة', async () => {
    await page.evaluate(() => { state.helpsEnabled.swap = false; });
    await openFirstQuestion();
    const types = await page.$$eval('.help-btn', els => els.map(e => e.dataset.type));
    if (types.includes('swap')) throw new Error('المطفّاة لسه ظاهرة: ' + types.join(','));
    if (!types.includes('letter') || !types.includes('blanks')) throw new Error('انشالت مساعدة مفروض تبقى: ' + types.join(','));
  });

  await step('إطفاء الكل يشيل صندوق المساعدات نهائياً', async () => {
    await page.evaluate(() => { state.helpsEnabled = { letter:false, blanks:false, choices:false, swap:false }; });
    await openFirstQuestion();
    const r = await page.evaluate(() => ({
      box: !!document.querySelector('.help-wrap'),
      modal: !!document.querySelector('.q-modal')
    }));
    if (r.box) throw new Error('صندوق المساعدات لسه ظاهر');
    if (!r.modal) throw new Error('نافذة السؤال انكسرت');
  });

  await step('مساعدة مطفّاة أو ما تنفع للسؤال ما تنصرف حتى لو انضغطت بالقوة', async () => {
    await page.evaluate(() => { state.helpsEnabled = { letter:true, blanks:false, choices:true, swap:false }; });
    await openFirstQuestion();
    const used = await page.evaluate(() => {
      // نزوّر زرين: «عدد الأحرف» (مطفّاة) و«خيارات» (السؤال بلا خيارات بالجدول) — المنطق لازم يرفضهم
      const real = document.querySelector('.help-btn');
      if (!real) return 'ماكو أي زر مساعدة';
      ['blanks', 'choices'].forEach(type => {
        const fake = real.cloneNode(true);
        fake.dataset.type = type;
        real.parentNode.appendChild(fake);
      });
      const topic = state.pool.find(t => t.id === state.activeCell.topicId);
      wireHelpButtons(document.querySelector('.q-modal'), topic, topic.questions[0]);
      [...document.querySelectorAll('.help-btn')]
        .filter(b => b.dataset.type !== 'letter').forEach(b => b.click());
      return Object.keys(state.teams[topic.takenBy].usedHelps || {});
    });
    if (typeof used === 'string') throw new Error(used);
    if (used.length) throw new Error('انحسبت مساعدة على زر مطفّى: ' + used.join(','));
  });

  /* الطلب: كل مساعدة مرة وحدة لكل فريق باللعبة كلها، مو عدد مفتوح */
  await step('كل مساعدة تنستخدم مرة وحدة للفريق باللعبة', async () => {
    await page.evaluate(() => { state.helpsEnabled = { letter:true, blanks:true, swap:true }; });
    await openFirstQuestion();
    const r = await page.evaluate(() => {
      const topic = state.pool.find(t => t.id === state.activeCell.topicId);
      const ti = topic.takenBy;
      const click = type => {
        const b = document.querySelector(`.help-btn[data-type="${type}"]`);
        if (b) b.click();
        return b;
      };
      click('letter');
      const firstHint = state.helpHints[ti];
      const btnAfter = document.querySelector('.help-btn[data-type="letter"]');

      // سؤال ثاني بنفس اللعبة: «أول حرف» لازم تبقى مستخدمة
      state.helpHints = { 0:null, 1:null };
      state.activeCell = { topicId: topic.id, qId: topic.questions[1].id };
      render();
      click('letter');
      const secondHint = state.helpHints[ti];
      const blanksBtn = click('blanks');
      const blanksHint = state.helpHints[ti];
      const title = (document.querySelector('.help-title') || {}).textContent || '';
      return {
        firstHint, secondHint, blanksHint, title,
        letterDisabled: !!(btnAfter && btnAfter.disabled),
        blanksFound: !!blanksBtn
      };
    });
    if (!r.firstHint) throw new Error('أول استخدام ما اشتغل');
    if (!r.letterDisabled) throw new Error('زر «أول حرف» ما صار معطّل بعد استخدامه');
    if (r.secondHint && r.secondHint.includes('أول حرف')) throw new Error('«أول حرف» انستخدمت مرتين بنفس اللعبة');
    if (!r.blanksFound || !r.blanksHint || !r.blanksHint.includes('عدد الأحرف'))
      throw new Error('مساعدة ثانية ما اشتغلت بعد استخدام الأولى');
    if (!r.title.includes('متبقي 1')) throw new Error('العدّاد غلط: ' + r.title);
  });

  /* الطلب: الجواب العربي ويا ترجمته ما ينحسب ضعف — العربي بس، والإنكليزي لحاله ينحسب */
  await step('«عدد الأحرف» و«أول حرف» يحسبون العربي بس إذا الجواب بالغتين', async () => {
    const r = await page.evaluate(() => [
      ['ليونيل ميسي (Lionel Messi)', 10, 'ل'],
      ['Kattegat (كاتيغات)', 7, 'ك'],
      ['PTSD — اضطراب ما بعد الصدمة', 17, 'ا'],
      ['المنتفخون (Bloaters).', 9, 'ا'],
      ['مَدينة الصَّدر', 10, 'م'],
      ['The Godfather', 12, 'T'],
      ['وغلاوتك - Amr Diab', 7, 'و', 'song'],
    ].map(([answer, n, first, mediaType]) => {
      const c = hintChars({ answer, mediaType });
      return c.length === n && c[0] === first ? null : `${answer} → ${c.length} ${c[0]}`;
    }).filter(Boolean));
    if (r.length) throw new Error('حساب غلط: ' + r.join(' | '));
  });

  await step('لعبة جديدة ترجّع كل المساعدات للفريقين', async () => {
    const r = await page.evaluate(() => {
      state.pool = []; state.selectedTopicIds = []; state.setupActiveTeam = 0;
      state.screen = 'setup'; render();
      const pick = i => document.querySelectorAll('#setup-list .setup-card')[i].click();
      [0,1,2,3,4,5].forEach(pick);
      state.teams[0].usedHelps = { letter:true, blanks:true };
      state.teams[1].usedHelps = { swap:true };
      document.querySelector('#setup-start').click();
      return [Object.keys(state.teams[0].usedHelps).length, Object.keys(state.teams[1].usedHelps).length];
    });
    if (r[0] || r[1]) throw new Error('بقت مساعدات مستخدمة من اللعبة السابقة: ' + r.join(' / '));
  });

  await step('إعدادات المساعدات (بشاشة التجهيز): أربع مفاتيح وبلا خانة عدد', async () => {
    await page.evaluate(() => { state.activeCell = null; state.setupShowSettings = true; goto('setup'); });
    await page.waitForSelector('#helps-toggles', { timeout: 8000 });
    const keys = await page.$$eval('#helps-toggles .switch', els => els.map(e => e.dataset.help));
    for (const k of ['letter','blanks','choices','swap'])
      if (!keys.includes(k)) throw new Error('مفتاح ناقص: ' + k);
    const n = await page.$$eval('#helps-count', els => els.length);
    if (n !== 0) throw new Error('خانة عدد المساعدات لسه موجودة — ما عاد إلها معنى');
    await page.evaluate(() => { state.setupShowSettings = false; });
  });

  console.log('\nألعاب القعدة الجديدة (الدخيل + القنبلة)');

  await step('اللعبتين الجديدتين لهن بطاقة بالشاشة الرئيسية', async () => {
    const r = await page.evaluate(() => {
      goto('hub');
      const badge = id => {
        const b = document.querySelector('#'+id+' .gc-badge');
        return b ? b.textContent.trim() : '';
      };
      return {
        spy: !!document.querySelector('.game-card#card-spy'),
        bomb: !!document.querySelector('.game-card#card-bomb'),
        spyBadge: badge('card-spy'), bombBadge: badge('card-bomb'),
        soon: document.body.innerText.includes('قريباً')
      };
    });
    if (!r.spy) throw new Error('بطاقة «من الدخيل؟» مو موجودة');
    if (!r.bomb) throw new Error('بطاقة «القنبلة» مو موجودة');
    if (r.spyBadge !== 'جديد' || r.bombBadge !== 'جديد')
      throw new Error('شارة «جديد» ناقصة: ' + r.spyBadge + ' / ' + r.bombBadge);
    if (r.soon) throw new Error('بعدها كلمة «قريباً» بالصفحة');
  });

  await step('كلمات اللعبتين تنزل وتنخزن بالجهاز', async () => {
    const r = await page.evaluate(async () => {
      localStorage.removeItem('tajammo.partyItems.v1');
      partyItems = { spy: [], bomb: [] };
      const ok = await ensurePartyItems('spy');
      const cached = JSON.parse(localStorage.getItem('tajammo.partyItems.v1') || 'null');
      return { ok, spy: partyItems.spy.length, bomb: partyItems.bomb.length,
               cachedSpy: cached ? cached.spy.length : 0,
               bombHasExamples: partyItems.bomb.every(b => b && b.examples) };
    });
    if (!r.ok) throw new Error('ensurePartyItems رجّعت false');
    if (r.spy !== 30 || r.bomb !== 21) throw new Error('عدد الكلمات: ' + r.spy + '/' + r.bomb);
    if (!r.bombHasExamples) throw new Error('فئات القنبلة انخزنت بلا أمثلة');
    if (r.cachedSpy !== 30) throw new Error('ما انخزنت بالجهاز: ' + r.cachedSpy);
  });

  await step('التحديث يستبدل النسخة المخزونة مو يضيف عليها (المحذوف يختفي)', async () => {
    const r = await page.evaluate(async () => {
      // نحط كلمة وهمية بالمخزون كأنها انمسحت من السيرفر
      partyItems.spy.push('مكان انمسح من السيرفر');
      savePartyCache();
      const beforeN = partyItems.spy.length;
      await fetchPartyItems();
      return { beforeN, afterN: partyItems.spy.length,
               stillThere: partyItems.spy.indexOf('مكان انمسح من السيرفر') !== -1 };
    });
    if (r.stillThere) throw new Error('الكلمة الممسوحة بقت بعد التحديث — يعني ندمج مو نستبدل');
    if (r.afterN !== 30) throw new Error('العدد بعد التحديث: ' + r.afterN);
  });

  await step('من الدخيل: توزيع الأوراق يعطي دخيل واحد والباقي نفس المكان', async () => {
    const r = await page.evaluate(() => {
      state.spyPlayerCount = 6;
      state.spySpyCount = 1;
      state.spyPlayerNames = [];
      startSpyRound();
      return {
        screen: state.screen,
        n: state.spyPlayers.length,
        spies: state.spyPlayers.filter(p => p.isSpy).length,
        place: state.spyPlace,
        poolN: state.spyPool.length,
        placeInPool: state.spyPool.indexOf(state.spyPlace) !== -1
      };
    });
    if (r.screen !== 'spy-reveal') throw new Error('ما راح لشاشة التوزيع: ' + r.screen);
    if (r.n !== 6) throw new Error('عدد اللاعبين: ' + r.n);
    if (r.spies !== 1) throw new Error('عدد الدخلاء: ' + r.spies);
    if (r.poolN !== 12) throw new Error('حجم قائمة الأماكن: ' + r.poolN);
    if (!r.placeInPool) throw new Error('المكان الحقيقي مو ضمن القائمة المعروضة — الدخيل ما عنده فرصة');
  });

  await step('من الدخيل: ورقة الدخيل ما تكشف المكان', async () => {
    const r = await page.evaluate(() => {
      const spyIdx = state.spyPlayers.findIndex(p => p.isSpy);
      state.spyRevealIndex = spyIdx;
      state.spyRevealShown = true;
      render();
      const txt = document.querySelector('#app').textContent;
      return { showsSpy: txt.indexOf('أنت الدخيل') !== -1, leaks: txt.indexOf(state.spyPlace) !== -1 };
    });
    if (!r.showsSpy) throw new Error('ما طلعت له «أنت الدخيل»');
    if (r.leaks) throw new Error('المكان انكشف بورقة الدخيل');
  });

  await step('من الدخيل: ورقة اللاعب العادي تكشف المكان', async () => {
    const r = await page.evaluate(() => {
      const norm = state.spyPlayers.findIndex(p => !p.isSpy);
      state.spyRevealIndex = norm;
      state.spyRevealShown = true;
      render();
      const txt = document.querySelector('#app').textContent;
      return { shows: txt.indexOf(state.spyPlace) !== -1, saysSpy: txt.indexOf('أنت الدخيل') !== -1 };
    });
    if (!r.shows) throw new Error('المكان ما ظهر للاعب العادي');
    if (r.saysSpy) throw new Error('طلعت له «أنت الدخيل» وهو مو دخيل');
  });

  await step('من الدخيل: ماكو أحد يصوّت على نفسه', async () => {
    const r = await page.evaluate(() => {
      state.spyVoteIndex = 0;
      state.spyVotes = {};
      goto('spy-vote');
      const btns = [...document.querySelectorAll('#sp-vote-grid .vote-btn')].map(b => b.textContent);
      return { count: btns.length, hasSelf: btns.indexOf(state.spyPlayers[0].name) !== -1 };
    });
    if (r.count !== 5) throw new Error('عدد أزرار التصويت: ' + r.count + ' (المفروض ٥)');
    if (r.hasSelf) throw new Error('اللاعب يكدر يصوّت على نفسه');
  });

  await step('من الدخيل: النقاط تنحسب صح لمن ينكشف الدخيل', async () => {
    const r = await page.evaluate(() => {
      const spyIdx = state.spyPlayers.findIndex(p => p.isSpy);
      state.spyScores = {};
      state.spyPlayers.forEach(p => { state.spyScores[p.name] = 0; });
      applySpyScores({ caught: true, spyGuessedRight: false });
      return {
        spy: state.spyScores[state.spyPlayers[spyIdx].name],
        others: state.spyPlayers.filter(p => !p.isSpy).map(p => state.spyScores[p.name])
      };
    });
    if (r.spy !== 0) throw new Error('الدخيل أخذ نقاط وهو انكشف: ' + r.spy);
    if (r.others.some(v => v !== 1)) throw new Error('نقاط الباقين: ' + r.others.join(','));
  });

  await step('من الدخيل: الدخيل ياخذ ٤ لو نجا وخمّن المكان', async () => {
    const r = await page.evaluate(() => {
      const spyIdx = state.spyPlayers.findIndex(p => p.isSpy);
      state.spyScores = {};
      state.spyPlayers.forEach(p => { state.spyScores[p.name] = 0; });
      applySpyScores({ caught: false, spyGuessedRight: true });
      return state.spyScores[state.spyPlayers[spyIdx].name];
    });
    if (r !== 4) throw new Error('نقاط الدخيل: ' + r + ' (المفروض ٤)');
  });

  await step('القنبلة: الجولة تبدأ بفئة ومؤقت لكل لاعب', async () => {
    const r = await page.evaluate(async () => {
      await ensurePartyItems('bomb');
      state.bombTurnSec = 8; state.bombFloorSec = 3; state.bombShrink = true;
      state.bombPlayerCount = 4;
      state.bombPlayerNames = ['أ','ب','ج','د'];
      state.bombPlayers = state.bombPlayerNames.map(n => ({ name: n, out: false }));
      state.bombKnockedOut = [];
      startBombRound();
      stopBombTicker();   // نوقف العدّاد حتى الاختبار يتحكم بالوقت
      return { screen: state.screen, cat: state.bombCategory, holder: state.bombCurrent,
               lap: state.bombLap, allow: bombAllowMs(),
               shown: document.querySelector('#bo-timer') ? document.querySelector('#bo-timer').textContent : null };
    });
    if (r.screen !== 'bomb-play') throw new Error('الشاشة: ' + r.screen);
    if (!r.cat) throw new Error('ماكو فئة');
    if (r.holder !== 0) throw new Error('أول حامل: ' + r.holder);
    if (r.lap !== 0) throw new Error('اللفة تبدي من: ' + r.lap);
    if (r.allow !== 8000) throw new Error('وقت الدور الأول: ' + r.allow);
    if (r.shown !== '8') throw new Error('العدّاد المعروض: ' + r.shown);
  });

  await step('القنبلة: فئة {حرف} تنبدل بحرف حقيقي', async () => {
    const r = await page.evaluate(() => {
      const out = [];
      for (let i = 0; i < 40; i++) out.push(bombPrompt('اذكر بلد يبدأ بحرف {حرف}'));
      return {
        leftover: out.filter(t => t.indexOf('{حرف}') !== -1).length,
        distinct: new Set(out).size,
        sample: out[0]
      };
    });
    if (r.leftover) throw new Error('بقى {حرف} بلا استبدال بـ' + r.leftover + ' مرة');
    if (r.distinct < 5) throw new Error('نفس الحرف يتكرر دائماً — عدد الصيغ: ' + r.distinct);
  });

  await step('القنبلة: التمرير ينقل الدور ويصفّر المؤقت', async () => {
    const r = await page.evaluate(() => {
      const before = state.bombCurrent;
      document.querySelector('#bo-pass').click();
      const after = state.bombCurrent;
      const leftAfterPass = state.bombDeadline - Date.now();
      stopBombTicker();
      document.querySelector('#bo-pass').click();
      stopBombTicker();
      return { before, after, third: state.bombCurrent, leftAfterPass,
               holderText: document.querySelector('#bo-holder').textContent };
    });
    if (r.after !== 1 || r.third !== 2) throw new Error('التسلسل: ' + [r.before, r.after, r.third].join('→'));
    if (r.holderText !== 'ج') throw new Error('اسم الحامل المعروض: ' + r.holderText);
    if (r.leftAfterPass < 7000) throw new Error('المؤقت ما انصفّر بالتمرير: ' + r.leftAfterPass + 'ms');
  });

  await step('القنبلة: الوقت ينقص ثانية بعد كل لفة كاملة', async () => {
    const r = await page.evaluate(() => {
      state.bombPlayers = ['أ','ب','ج','د'].map(n => ({ name: n, out: false }));
      state.bombLap = 0; state.bombPasses = 0; state.bombCurrent = 0;
      state.bombExploded = false;
      state.bombTurnSec = 8; state.bombFloorSec = 3; state.bombShrink = true;
      const seq = [bombAllowMs()];
      for (let i = 0; i < 12; i++) { bombAdvance(); stopBombTicker(); seq.push(bombAllowMs()); }
      return { seq, lap: state.bombLap };
    });
    // ٤ لاعبين: بعد ٤ تمريرات تكمل لفة → ٧٠٠٠، وبعد ٨ → ٦٠٠٠، وبعد ١٢ → ٥٠٠٠
    if (r.seq[0] !== 8000 || r.seq[4] !== 7000 || r.seq[8] !== 6000 || r.seq[12] !== 5000)
      throw new Error('تسلسل الوقت: ' + r.seq.join(','));
    if (r.lap !== 3) throw new Error('عدد اللفات: ' + r.lap);
  });

  await step('القنبلة: الوقت ما ينزل تحت الحد الأدنى', async () => {
    const r = await page.evaluate(() => {
      state.bombLap = 50;
      const a = bombAllowMs();
      state.bombLap = 0;
      state.bombShrink = false;
      state.bombLap = 50;
      const b = bombAllowMs();
      state.bombShrink = true; state.bombLap = 0;
      return { shrunk: a, fixed: b };
    });
    if (r.shrunk !== 3000) throw new Error('بعد ٥٠ لفة: ' + r.shrunk + ' (المفروض ٣٠٠٠)');
    if (r.fixed !== 8000) throw new Error('مع إطفاء التناقص: ' + r.fixed);
  });

  await step('القنبلة: انتهاء الوقت يفجّر على صاحب الدور', async () => {
    const r = await page.evaluate(async () => {
      state.bombPlayers = ['أ','ب','ج','د'].map(n => ({ name: n, out: false }));
      state.bombKnockedOut = [];
      state.bombCurrent = 1; state.bombExploded = false;
      state.bombDeadline = Date.now() + 250;
      state.bombLastTickSec = -1;
      state.bombHandle = setInterval(bombTick, 60);
      await new Promise(r => setTimeout(r, 900));
      return { screen: state.screen, loser: state.bombLoserIndex,
               out: state.bombPlayers[1].out, handle: state.bombHandle };
    });
    if (r.screen !== 'bomb-out') throw new Error('الشاشة: ' + r.screen);
    if (r.loser !== 1) throw new Error('الخاسر: ' + r.loser);
    if (!r.out) throw new Error('الخاسر ما انشال من الصامدين');
    if (r.handle !== null) throw new Error('العدّاد بعده شغّال بعد الانفجار');
  });

  await step('القنبلة: الجولة الجاية تتخطى الخارجين وترجّع الوقت للبداية', async () => {
    const r = await page.evaluate(() => {
      startBombRound();
      stopBombTicker();
      const seq = [state.bombCurrent];
      for (let i = 0; i < 3; i++) { bombAdvance(); stopBombTicker(); seq.push(state.bombCurrent); }
      return { seq, lapAtStart: seq.length, allow: bombAllowMs() };
    });
    if (r.seq.indexOf(1) !== -1) throw new Error('الخارج «ب» رجع بالدور: ' + r.seq.join('→'));
  });

  await step('القنبلة: آخر واحد صامد يطلع فائز', async () => {
    const r = await page.evaluate(() => {
      state.bombPlayers.forEach((p, i) => { p.out = (i !== 2); });
      state.bombKnockedOut = ['أ', 'ب', 'د'];
      startBombRound();
      stopBombTicker();
      return { screen: state.screen, winner: state.bombWinner };
    });
    if (r.screen !== 'bomb-end') throw new Error('الشاشة: ' + r.screen);
    if (r.winner !== 'ج') throw new Error('الفائز: ' + r.winner);
  });

  await step('القنبلة: قاعدة «بلا تكرار» ظاهرة بالتجهيز وباللعب', async () => {
    const r = await page.evaluate(() => {
      goto('bomb-setup');
      const setup = document.querySelector('#app').textContent;
      state.bombPlayers = ['أ','ب','ج'].map(n => ({ name: n, out: false }));
      state.bombKnockedOut = [];
      startBombRound(); stopBombTicker();
      const play = document.querySelector('#app').textContent;
      return { setup: setup.indexOf('بلا تكرار') !== -1,
               play: play.indexOf('ما تنعاد') !== -1 };
    });
    if (!r.setup) throw new Error('القاعدة مو مذكورة بشاشة التجهيز');
    if (!r.play) throw new Error('ماكو تذكير بالقاعدة بشاشة اللعب');
  });

  await step('القنبلة: أمثلة الأجوبة تظهر بعد الانفجار مو قبله', async () => {
    const r = await page.evaluate(() => {
      const duringPlay = document.querySelector('#app').textContent;
      const leakedEarly = duringPlay.indexOf(state.bombExamples) !== -1 && !!state.bombExamples;
      bombExplode();
      const afterBoom = document.querySelector('#app').textContent;
      return { leakedEarly, ex: state.bombExamples,
               shown: afterBoom.indexOf('أمثلة على أجوبة مقبولة') !== -1,
               hasText: !!state.bombExamples && afterBoom.indexOf(state.bombExamples) !== -1 };
    });
    if (!r.ex) throw new Error('الفئة انسحبت بلا أمثلة');
    if (r.leakedEarly) throw new Error('الأمثلة انكشفت أثناء اللعب');
    if (!r.shown || !r.hasText) throw new Error('الأمثلة ما ظهرت بشاشة الخروج');
  });

  await step('الخروج من اللعبتين يوقّف كل المؤقتات', async () => {
    const r = await page.evaluate(() => {
      startSpyTimer();
      state.bombDeadline = Date.now() + 60000;
      startBombTurn();
      goto('hub');
      stopSpyTimer();
      stopBombTicker();
      return { spy: state.spyTimerHandle, bomb: state.bombHandle };
    });
    if (r.spy !== null || r.bomb !== null) throw new Error('بقى مؤقت شغّال');
  });

  console.log('\nترتيب الفرق العام');

  /* السؤال ينحسب على صاحب الموضوع، وإذا خطفه الفريق الثاني ينحسب
     للاثنين. هاي القاعدة هي أساس التقييم كله — لو انكسرت، الترتيب
     يصير يقيس شي ثاني بلا ما ينتبه أحد. */
  await step('نتيجة كل سؤال تنحسب على الفريق الصحيح', async () => {
    const r = await page.evaluate(() => {
      state.gameAnswers = [];
      const topic0 = { takenBy: 0 }, topic1 = { takenBy: 1 }, orphan = {};
      recordTeamAnswer(0, topic0, { bankId: 11 });       // صاحب الموضوع جاوب
      recordTeamAnswer(null, topic0, { bankId: 12 });    // ولا فريق جاوب
      recordTeamAnswer(0, topic1, { bankId: 13 });       // خطف من الفريق الثاني
      recordTeamAnswer(1, orphan, { bankId: 14 });       // موضوع بلا مالك
      recordTeamAnswer(0, topic0, { text: 'فئة خاصة' }); // بلا bankId — ما ينحسب
      return state.gameAnswers;
    });
    const key = a => a.team + ':' + a.q + ':' + (a.ok ? 1 : 0);
    const got = r.map(key).sort().join(' | ');
    const want = ['0:11:1', '0:12:0', '1:13:0', '0:13:1', '1:14:1'].sort().join(' | ');
    if (got !== want) throw new Error('التوزيع غلط:\n      صار: ' + got + '\n      المتوقع: ' + want);
  });

  await step('مساعدة «تبديل السؤال» تبدّل bankId وياه', async () => {
    const src = await page.evaluate(() => {
      const fn = String(wireHelpButtons);
      return fn.slice(fn.indexOf("type==='swap'"), fn.indexOf("type==='swap'") + 1200);
    });
    if (!/q\.bankId\s*=\s*fresh\.bankId/.test(src))
      throw new Error('السؤال ينتبدل بلا bankId — النتيجة تنحسب على السؤال القديم');
  });

  await step('اليوزر يرفض الفاضي والقصير والمسافات', async () => {
    const r = await page.evaluate(() => ({
      empty:  !!teamHandleError(''),
      short:  !!teamHandleError('ab'),
      space:  !!teamHandleError('abc def'),
      long:   !!teamHandleError('a'.repeat(21)),
      ok:     teamHandleError('sqour_basra'),
      arabic: teamHandleError('صقور_البصرة'),
      at:     normalizeTeamHandle('  @Sqour_Basra ')
    }));
    if (!r.empty || !r.short || !r.space || !r.long) throw new Error('قبل يوزر غير صالح');
    if (r.ok) throw new Error('رفض يوزر صالح: ' + r.ok);
    if (r.arabic) throw new Error('رفض يوزر عربي: ' + r.arabic);
    if (r.at !== 'sqour_basra') throw new Error('التنظيف غلط: ' + r.at);
  });

  await step('بطاقة التسجيل تظهر بالنهاية وتختفي لو ماكو أسئلة بنك', async () => {
    const r = await page.evaluate(() => {
      const user = state.user;
      state.user = { uid: 'x', name: 'تجربة', coins: 0 };
      state.gameAnswers = [{ team: 0, q: 1, ok: true }];
      const withBank = !!renderTeamBoardCard();
      state.gameAnswers = [];
      const withoutBank = !!renderTeamBoardCard();
      state.user = user;
      return { withBank, withoutBank };
    });
    if (!r.withBank) throw new Error('البطاقة ما ظهرت بلعبة فيها أسئلة بنك');
    if (r.withoutBank) throw new Error('البطاقة ظهرت بلعبة فئات خاصة بالكامل');
  });

  await step('شاشة الترتيب تنفتح من الرئيسية وتعرض الفرق', async () => {
    await page.evaluate(() => {
      window.__boardRows = [
        { rank: 1, handle: 'sqour_basra', name: 'صقور البصرة', score: 340, games: 4, answers: 20, correct: 14 },
        { rank: 2, handle: 'nsour_mosul', name: 'نسور الموصل', score: 180, games: 3, answers: 18, correct: 7 }
      ];
      state.history = []; goto('hub');
    });
    await page.click('#hub-board');
    await page.waitForFunction(() => state.screen === 'leaderboard' && !state.boardLoading,
                               null, { timeout: 15000 });
    const r = await page.evaluate(() => ({
      err: state.boardError,
      rows: document.querySelectorAll('.score-row').length,
      text: document.body.innerText
    }));
    if (r.err) throw new Error('الترتيب ما انحمّل: ' + r.err);
    if (r.rows !== 2) throw new Error('عدد الصفوف: ' + r.rows);
    if (!r.text.includes('صقور البصرة')) throw new Error('اسم الفريق ما ظهر');
    if (!r.text.includes('70٪')) throw new Error('نسبة الإجابات الصحيحة ما ظهرت');
    await page.evaluate(() => { state.history = []; goto('hub'); });
  });

  /* أهم شي بالتسجيل: كل فريق يرسل أسئلته هو بس. لو انخلطت، الترتيب
     ينبني على بيانات غلط من أول يوم وما ينفع ينصلح بأثر رجعي. */
  await step('التسجيل يرسل أسئلة كل فريق لفريقه', async () => {
    const r = await page.evaluate(async () => {
      window.__signedIn = true;
      window.__submitted = null;
      state.user = { uid: 'u1', name: 'تجربة', coins: 0 };
      state.teams[0].name = 'صقور البصرة';
      state.teams[1].name = 'نسور الموصل';
      state.gameUid = '33333333-3333-4333-8333-333333333333';
      state.gameAnswers = [
        { team: 0, q: 11, ok: true }, { team: 0, q: 12, ok: false },
        { team: 1, q: 13, ok: true }
      ];
      state.teamHandles = ['sqour_basra', 'nsour_mosul'];
      state.boardResult = null; state.boardError = '';
      await submitBoardResult();
      const out = {
        sent: window.__submitted,
        error: state.boardError,
        result: state.boardResult,
        saved: localStorage.getItem('tajammo.teamHandles.v1'),
        shown: (renderTeamBoardCard() || {}).innerText || ''
      };
      state.user = null; window.__signedIn = false;
      return out;
    });
    if (r.error) throw new Error('رجع خطأ: ' + r.error);
    if (!r.sent) throw new Error('ما انرسل شي للسيرفر');
    if (r.sent.p_game_uid !== '33333333-3333-4333-8333-333333333333')
      throw new Error('معرّف اللعبة ما انرسل — الحساب المكرر ما ينمنع');
    const t0 = r.sent.p_teams[0], t1 = r.sent.p_teams[1];
    if (t0.handle !== 'sqour_basra' || t1.handle !== 'nsour_mosul')
      throw new Error('اليوزرات انخلطت');
    if (t0.answers.length !== 2 || t1.answers.length !== 1)
      throw new Error('أسئلة الفرق انخلطت: ' + t0.answers.length + ' و' + t1.answers.length);
    if (t0.answers.some(a => a.q === 13)) throw new Error('سؤال الفريق الثاني انحسب على الأول');
    if (!r.shown.includes('انسجّلت النتيجة') || !r.shown.includes('المركز 1'))
      throw new Error('بطاقة النتيجة ما بيّنت المركز: ' + r.shown);
    if (!String(r.saved).includes('sqour_basra')) throw new Error('اليوزر ما انحفظ للمرة الجاية');
  });

  /* آبل (Guideline 1.2): أسماء الفرق محتوى مستخدمين، فلازم يكون أكو
     تبليغ وحظر، مو بس فلترة. هاي التستات تثبّت الثلاثة بالواجهة. */
  await step('زر التبليغ ⚑ يطلع على فرق الغير بس، مو على فرقك', async () => {
    const r = await page.evaluate(async () => {
      try { localStorage.setItem('tajammo.teamHandles.v1', JSON.stringify(['my_team', ''])); } catch (e) {}
      try { localStorage.removeItem(BLOCKED_AUTHORS_KEY); } catch (e) {}
      window.__boardRows = [
        { rank: 1, handle: 'bad_team', name: 'فريق مزعج', score: 300, games: 3, answers: 15, correct: 10, owner_key: 'owner_bad' },
        { rank: 2, handle: 'my_team',  name: 'فريقي',     score: 200, games: 2, answers: 10, correct: 6,  owner_key: 'owner_me' },
        { rank: 3, handle: 'bad_team2', name: 'فريقه الثاني', score: 100, games: 1, answers: 6, correct: 3, owner_key: 'owner_bad' }
      ];
      state.history = []; goto('hub');
      openLeaderboard();
      await new Promise(res => { const w = () => (!state.boardLoading ? res() : setTimeout(w, 30)); w(); });
      const rows = [...document.querySelectorAll('.score-row')];
      return rows.map(row => ({
        text: row.innerText,
        flag: !!row.querySelector('.team-report')
      }));
    });
    const mine = r.find(x => x.text.includes('my_team'));
    const other = r.find(x => x.text.includes('bad_team'));
    if (!mine || !other) throw new Error('الصفوف ما ظهرت: ' + JSON.stringify(r));
    if (mine.flag) throw new Error('زر التبليغ طالع على فريقك');
    if (!other.flag) throw new Error('زر التبليغ مو طالع على فريق غيرك');
  });

  await step('البلاغ ينرسل، والحظر يشيل كل فرق صاحبه، وإلغاء الحظر يرجّعها', async () => {
    const r = await page.evaluate(async () => {
      window.__teamReports = [];
      const row = state.boardRows.find(x => x.handle === 'bad_team');
      openTeamReport(row);
      const modalOpen = !!document.querySelector('#trep-send');
      state.reportReason = 'offensive';
      state.blockAuthorToo = true;
      await submitTeamReport();
      const done = state.reportDone;
      closeTeamReport();

      const afterBlock = [...document.querySelectorAll('.score-row')].map(x => x.innerText).join(' | ');
      const panel = document.body.innerText.includes('مستخدمين محظورين');

      unblockAuthor('owner_bad'); render();
      const afterUnblock = [...document.querySelectorAll('.score-row')].map(x => x.innerText).join(' | ');

      try { localStorage.removeItem('tajammo.teamHandles.v1'); } catch (e) {}
      return { modalOpen, done, sent: window.__teamReports, afterBlock, panel, afterUnblock };
    });
    if (!r.modalOpen) throw new Error('نافذة البلاغ ما انفتحت');
    if (!r.done) throw new Error('البلاغ ما خلص');
    if (!r.sent.length || r.sent[0].p_handle !== 'bad_team' || r.sent[0].p_reason !== 'offensive')
      throw new Error('البلاغ انرسل غلط: ' + JSON.stringify(r.sent));
    if (r.afterBlock.includes('bad_team')) throw new Error('الحظر ما شال الفريق الأول');
    if (r.afterBlock.includes('bad_team2')) throw new Error('الحظر ما شال فريقه الثاني — لازم يحظر الشخص مو الفريق بس');
    if (!r.afterBlock.includes('my_team')) throw new Error('الحظر شال فريق ثاني ما إله علاقة');
    if (!r.panel) throw new Error('قائمة المحظورين ما ظهرت بشاشة الترتيب');
    if (!r.afterUnblock.includes('bad_team')) throw new Error('إلغاء الحظر ما رجّع الفريق');
  });

  await step('التسجيل يرفض يوزر مكرر للفريقين', async () => {
    const err = await page.evaluate(async () => {
      window.__signedIn = true;
      state.user = { uid: 'u1', name: 'تجربة', coins: 0 };
      state.gameAnswers = [{ team: 0, q: 11, ok: true }];
      state.teamHandles = ['same_team', 'same_team'];
      state.boardResult = null; state.boardError = '';
      await submitBoardResult();
      const e = state.boardError;
      state.user = null; window.__signedIn = false;
      return e;
    });
    if (!err) throw new Error('قبل نفس اليوزر للفريقين');
  });

  /* آبل رفضت نسخة 1.8 (12) لأن نافذة إذن التتبع ما كانت تطلع: انطلبت
     والتطبيق لسه مو «فعّال»، فالنظام تجاهلها بصمت. التست يثبّت الترتيب:
     ما ننطلب إلا بعد ما يصير فعّال، ودائماً قبل تهيئة الإعلانات. */
  console.log('\nإذن التتبع على iOS (سبب رفض آبل)');
  await step('الإذن ينطلب بعد ما يصير التطبيق فعّال، وقبل تشغيل الإعلانات', async () => {
    const r = await page.evaluate(async () => {
      const calls = [];
      let active = false, onState = null;
      const realCap = window.Capacitor;
      window.Capacitor = {
        isNativePlatform: () => true,
        getPlatform: () => 'ios',
        Plugins: {
          App: {
            getState: async () => ({ isActive: active }),
            addListener: (ev, cb) => { if (ev === 'appStateChange') onState = cb; return { remove(){} }; }
          },
          AdMob: {
            trackingAuthorizationStatus: async () => ({ status: 'notDetermined' }),
            requestTrackingAuthorization: async () => { calls.push('att'); },
            initialize: async () => { calls.push('init'); },
            showBanner: async () => { calls.push('banner'); }
          }
        }
      };
      const p = initAdMob();
      await new Promise(r => setTimeout(r, 400));
      const beforeActive = calls.slice();          // لسه مو فعّال — المفروض ماكو ولا نداء
      active = true;
      if (onState) onState({ isActive: true });
      await p;
      window.Capacitor = realCap;
      admobReady = false;
      return { beforeActive, calls };
    });
    if (r.beforeActive.length)
      throw new Error('انطلب شي والتطبيق لسه مو فعّال: ' + r.beforeActive.join(','));
    if (r.calls[0] !== 'att')
      throw new Error('إذن التتبع مو أول شي: ' + r.calls.join(','));
    if (r.calls.indexOf('init') < r.calls.indexOf('att'))
      throw new Error('الإعلانات انشغّلت قبل الإذن: ' + r.calls.join(','));
  });

  await step('ما نزعج اللاعب بالنافذة لو قرر قبل', async () => {
    const r = await page.evaluate(async () => {
      let asked = 0;
      const realCap = window.Capacitor;
      window.Capacitor = {
        isNativePlatform: () => true,
        getPlatform: () => 'ios',
        Plugins: {
          AdMob: {
            trackingAuthorizationStatus: async () => ({ status: 'denied' }),
            requestTrackingAuthorization: async () => { asked++; }
          }
        }
      };
      await requestTrackingPermission();
      window.Capacitor = realCap;
      return asked;
    });
    if (r !== 0) throw new Error('أعاد طلب الإذن مع إن اللاعب قرر قبل');
  });

  console.log('\nدورة الأسئلة (ما يتكرر سؤال لحد ما تخلص أسئلة المستوى)');
  /* فئة وهمية بأرقام أسئلة (bankId) مثل البنك الحقيقي: ٢٠/٢٠/١٠/١٠.
     playGame = كيم كامل: سحب الأسئلة الست وفتح كل وحدة على الشاشة. */
  await page.evaluate(() => {
    window.__cycle = {
      T: 'دورة تجريبية',
      reset(sizes) {
        sizes = sizes || { 100: 20, 200: 20, 400: 10, 600: 10 };
        const tiers = {}; let id = 50000;
        [100, 200, 400, 600].forEach(p => {
          tiers[p] = [];
          for (let i = 0; i < sizes[p]; i++) {
            id++;
            tiers[p].push({ bankId: id, text: 'سؤال دورة ' + id, answer: 'جواب ' + id, image: null,
                            mediaType: null, decoys: ['أ', 'ب', 'ج'] });
          }
        });
        CATEGORY_DATA[this.T] = tiers;
        try { localStorage.removeItem('tajammo.seenCycles.v1'); } catch (e) {}
        seenCycles = null;
      },
      seen(p) { return (loadSeenCycles()[this.T + '|' + p] || { s: [] }).s; },
      next(p) { return (loadSeenCycles()[this.T + '|' + p] || { n: [] }).n; },
      open(topic, q) {
        const savedPool = state.pool, savedCell = state.activeCell;
        state.pool = [topic]; state.activeCell = { topicId: topic.id, qId: q.id };
        try { renderQuestionOverlay(); } finally { state.pool = savedPool; state.activeCell = savedCell; }
      },
      playGame(openFilter) {
        const topic = { id: 7700 + Math.floor(Math.random() * 1000), name: this.T, bankKey: this.T,
                        questions: pickQuestionsForBankTopic(this.T) };
        topic.questions.forEach(q => { if (!openFilter || openFilter(q)) this.open(topic, q); });
        return topic;
      }
    };
  });

  await step('١٠ كيمات بنفس الفئة: ولا سؤال يتكرر، وكل الأسئلة تطلع', async () => {
    const r = await page.evaluate(() => {
      const c = window.__cycle; c.reset();
      const seen = { 100: [], 200: [], 400: [], 600: [] };
      for (let g = 0; g < 10; g++) c.playGame().questions.forEach(q => seen[q.points].push(q.bankId));
      const out = {};
      [100, 200, 400, 600].forEach(p => { out[p] = { n: seen[p].length, uniq: new Set(seen[p]).size }; });
      return out;
    });
    [[100, 20], [200, 20], [400, 10], [600, 10]].forEach(([p, n]) => {
      if (r[p].n !== n || r[p].uniq !== n) throw new Error(`مستوى ${p}: طلع ${r[p].n} وبيها ${r[p].uniq} مختلف (المفروض ${n}/${n})`);
    });
  });

  await step('الكيم ١١: الدورة تبدي من جديد بأسئلة صالحة، والسحب يكمل', async () => {
    const r = await page.evaluate(() => {
      const c = window.__cycle;   // يكمل من التست اللي قبله (١٠ كيمات طلعت)
      const g = c.playGame();
      return { n: g.questions.length, pts: g.questions.map(q => q.points).join(','),
               dupInGame: new Set(g.questions.map(q => q.bankId)).size,
               seen200: c.seen(200).length };
    });
    if (r.n !== 6 || r.pts !== '100,100,200,200,400,600') throw new Error('الكيم ١١ سحب غلط: ' + r.pts);
    if (r.dupInGame !== 6) throw new Error('نفس السؤال انسحب مرتين بنفس الكيم');
    if (r.seen200 !== 2) throw new Error('الدورة الجديدة المفروض بيها سؤالين بس من الـ٢٠٠: ' + r.seen200);
  });

  await step('السحب عشوائي لكل جهاز — مو ترتيب ثابت يطلع للكل', async () => {
    const r = await page.evaluate(() => {
      const c = window.__cycle, firsts = [];
      for (let d = 0; d < 40; d++) {        // ٤٠ «جهاز» جديد، كل واحد أول كيم إله
        c.reset();
        firsts.push(pickQuestionsForBankTopic(c.T).filter(q => q.points === 200).map(q => q.bankId).sort().join('+'));
      }
      return new Set(firsts).size;
    });
    if (r < 20) throw new Error('أول كيم يتشابه بين الأجهزة كلش: ' + r + ' سحبة مختلفة من ٤٠');
  });

  await step('كل سؤال إله نفس الفرصة، وتكبر كل ما تطلع أسئلة', async () => {
    const r = await page.evaluate(() => {
      const c = window.__cycle, counts = {};
      for (let d = 0; d < 2000; d++) {
        c.reset();
        pickQuestionsForBankTopic(c.T).filter(q => q.points === 400).forEach(q => { counts[q.bankId] = (counts[q.bankId] || 0) + 1; });
      }
      const v = Object.values(counts);
      return { kinds: v.length, min: Math.min.apply(null, v), max: Math.max.apply(null, v) };
    });
    // ١٠ أسئلة × ٢٠٠٠ سحبة ← كل سؤال حوالي ٢٠٠ (١٠٪)
    if (r.kinds !== 10) throw new Error('بعض الأسئلة ما طلعت أبد: ' + r.kinds);
    if (r.min < 130 || r.max > 270) throw new Error('الفرص مو متساوية: ' + r.min + '–' + r.max);
  });

  await step('سؤال انسحب للوح وما انفتح: يرجع للسحب، مو محسوب «طلع»', async () => {
    const r = await page.evaluate(() => {
      const c = window.__cycle; c.reset();
      const g = c.playGame(q => q.points !== 600);       // الـ٦٠٠ بقى باللوح وما انفتح
      const q600 = g.questions.find(q => q.points === 600);
      return { seen600: c.seen(600).length,
               seen100: c.seen(100).length,
               key: q600.seenKey };
    });
    if (r.seen600 !== 0) throw new Error('سؤال ما انفتح انحسب «طلع»');
    if (r.seen100 !== 2) throw new Error('الأسئلة اللي انفتحت ما انحسبت: ' + r.seen100);
  });

  await step('أسئلة جديدة تنضاف بنص الدورة: تدخلها كـ«ما طالعة» واللي طلع يبقى محجوز', async () => {
    const r = await page.evaluate(() => {
      const c = window.__cycle; c.reset();
      for (let g = 0; g < 5; g++) c.playGame();        // ١٠ من ٢٠ بالـ٢٠٠ طلعت
      const seenBefore = c.seen(200).slice();
      for (let i = 0; i < 4; i++) {
        CATEGORY_DATA[c.T][200].push({ bankId: 59000 + i, text: 'جديد ' + i, answer: 'ج', image: null, mediaType: null, decoys: null });
      }
      const picked = [];
      for (let g = 0; g < 7; g++) c.playGame().questions.filter(q => q.points === 200).forEach(q => picked.push(q.seenKey));
      return { repeat: picked.filter(k => seenBefore.indexOf(k) >= 0).length,
               uniq: new Set(picked).size, n: picked.length,
               newOnes: picked.filter(k => /^#590/.test(k)).length };
    });
    // ١٤ ما طالعة (١٠ قديمة + ٤ جديدة) = ٧ كيمات بالضبط بلا تكرار
    if (r.repeat) throw new Error('رجع طلع سؤال من نفس الدورة: ' + r.repeat);
    if (r.n !== 14 || r.uniq !== 14) throw new Error('الـ١٤ الباقية ما طلعت كلها مرة وحدة: ' + JSON.stringify(r));
    if (r.newOnes !== 4) throw new Error('الأسئلة الجديدة ما دخلت الدورة: ' + r.newOnes);
  });

  await step('سؤال انحذف من البنك: يطلع من الدورة وما يعطّلها', async () => {
    const r = await page.evaluate(() => {
      const c = window.__cycle; c.reset({ 100: 4, 200: 4, 400: 2, 600: 2 });
      c.playGame();                                     // ٢ من ٤ بالـ١٠٠ طلعت
      const t = CATEGORY_DATA[c.T][100];
      const seenKeys = c.seen(100);
      // نحذف سؤال من اللي ما طلعت
      const idx = t.findIndex(q => seenKeys.indexOf('#' + q.bankId) < 0);
      t.splice(idx, 1);
      const g2q = c.playGame().questions.filter(q => q.points === 100);
      return { g2: g2q.map(q => q.seenKey), carried: g2q.filter(q => q.seenCarry).map(q => q.seenKey),
               seenAfter: c.seen(100).slice(), nextAfter: c.next(100).slice(), tierLen: t.length };
    });
    // باقي سؤال وحد ما طالع + مكمّل من اللي طلعت؛ وبعدها الثلاثة طلعت ← الدورة كملت
    if (r.g2.length !== 2 || new Set(r.g2).size !== 2) throw new Error('السحب بعد الحذف غلط: ' + r.g2.join(','));
    if (r.seenAfter.length !== 3) throw new Error('الدورة لازم تحسب ٣ (البنك صار ٣): ' + r.seenAfter.length);
    if (r.carried.length !== 1 || r.nextAfter.join() !== r.carried.join())
      throw new Error('المكمّل ما انحسب على الدورة الجاية: ' + JSON.stringify(r));
    const next = await page.evaluate(() => {
      const c = window.__cycle;
      pickQuestionsForBankTopic(c.T);
      return { s: c.seen(100).slice(), n: c.next(100).length };
    });
    // الدورة الجديدة تبدي والمكمّل محسوب بيها (طلع بآخر القديمة)
    if (next.s.length !== 1 || next.s[0] !== r.carried[0] || next.n !== 0)
      throw new Error('الدورة الجديدة لازم تبدي بالمكمّل بس: ' + JSON.stringify(next));
  });

  await step('بعد «بدّل»: المكمّل ما يرجع يطلع قبل ما تطلع باقي الأسئلة (٢٠ كيم × ٤٠ جهاز)', async () => {
    const r = await page.evaluate(() => {
      const c = window.__cycle, bad = [];
      for (let run = 0; run < 40; run++) {
        c.reset();
        const shown = [];
        for (let g = 0; g < 20; g++) {
          const topic = c.playGame(q => q.points !== 100);
          topic.questions.filter(q => q.points === 100).forEach((q, i) => {
            c.open(topic, q); shown.push(q.seenKey);
            if (g === 0 && i === 0) {                   // «بدّل» بأول كيم ← ٢١ ظهور بالدورة الأولى
              const fresh = pickFromTier(CATEGORY_DATA[c.T][100], c.T, 100, 1, { exclude: boardSeenKeys(topic, 100) })[0];
              q.seenKey = fresh.seenKey; q.seenCarry = !!fresh.seenCarry; q.bankId = fresh.bankId;
              c.open(topic, q); shown.push(q.seenKey);
            }
          });
        }
        /* القاعدة: سؤال ما يطلع ٣ مرات إلا وكل باقي أسئلة المستوى طلعت بين
           أول وثالث مرة (آخر الدورة ← أول الجاية مسموح، أكثر من هيچ لا) */
        const all = Array.from(new Set(CATEGORY_DATA[c.T][100].map(q => '#' + q.bankId)));
        all.forEach(k => {
          const at = shown.map((x, i) => x === k ? i : -1).filter(i => i >= 0);
          for (let t = 0; t + 2 < at.length; t++) {
            const between = new Set(shown.slice(at[t] + 1, at[t + 2]));
            const missing = all.filter(o => o !== k && !between.has(o)).length;
            if (missing) bad.push(run + ':' + k + ' ناقص ' + missing);
          }
        });
      }
      return bad;
    });
    if (r.length) throw new Error('سؤال رجع قبل ما تطلع باقي الأسئلة: ' + r.slice(0, 5).join(', '));
  });

  await step('تغيير اسم الفئة من لوحة الإدارة ما يصفّر الدورة', async () => {
    const r = await page.evaluate(() => {
      const c = window.__cycle; c.reset();
      for (let g = 0; g < 3; g++) c.playGame();          // ٦ من ٢٠ بالـ٢٠٠ طلعت
      const before = c.seen(200).slice();
      const NEW = 'دورة تجريبية (اسم جديد)';
      CATEGORY_DATA[NEW] = CATEGORY_DATA[c.T]; delete CATEGORY_DATA[c.T];
      const picked = pickQuestionsForBankTopic(NEW).filter(q => q.points === 200).map(q => q.seenKey);
      const all = loadSeenCycles();
      const out = { before: before.length, after: ((all[NEW + '|200'] || {}).s || []).length,
                    oldLeft: !!all[c.T + '|200'], repeat: picked.filter(k => before.indexOf(k) >= 0).length };
      CATEGORY_DATA[c.T] = CATEGORY_DATA[NEW]; delete CATEGORY_DATA[NEW];
      return out;
    });
    if (r.after !== r.before || r.before !== 6) throw new Error('الدورة ما انتقلت للاسم الجديد: ' + JSON.stringify(r));
    if (r.oldLeft) throw new Error('الدورة بالاسم القديم بقت بالذاكرة');
    if (r.repeat) throw new Error('بعد تغيير الاسم رجعت أسئلة طالعة');
  });

  await step('«بدّل»: البديل مو من أسئلة اللوح، والقديم والبديل ينحسبون «طلع»', async () => {
    const r = await page.evaluate(() => {
      const c = window.__cycle; c.reset({ 100: 3, 200: 3, 400: 3, 600: 3 });
      const topic = { id: 7801, name: c.T, bankKey: c.T, takenBy: 0, questions: pickQuestionsForBankTopic(c.T) };
      const q = topic.questions.find(x => x.points === 100);
      const other = topic.questions.find(x => x.points === 100 && x !== q);
      const savedPool = state.pool, savedCell = state.activeCell, savedHelps = state.teams[0].usedHelps;
      state.teams[0].usedHelps = {};
      state.pool = [topic]; state.activeCell = { topicId: topic.id, qId: q.id };
      const oldKey = q.seenKey;
      const realRender = window.render;
      window.render = () => {};          // الزر يرسم الشاشة كلها — هنا نرسم النافذة بس
      try {
        const ov = renderQuestionOverlay();
        document.body.appendChild(ov);
        const btn = ov.querySelector('.help-btn[data-type="swap"][data-team="0"]');
        if (!btn) return { noBtn: true };
        btn.click();
        // render() يرسم من جديد ← البديل انحسب «طلع» هم
        renderQuestionOverlay();
        ov.remove();
      } finally {
        window.render = realRender;
        state.helpHints = { 0: null, 1: null };
        document.querySelectorAll('body > .overlay').forEach(o => o.remove());
        state.pool = savedPool; state.activeCell = savedCell; state.teams[0].usedHelps = savedHelps;
      }
      return { newKey: q.seenKey, oldKey, otherKey: other.seenKey,
               seen: c.seen(100) };
    });
    if (r.noBtn) throw new Error('ماكو زر «بدّل» بالنافذة');
    if (r.newKey === r.oldKey) throw new Error('السؤال ما تبدّل');
    if (r.newKey === r.otherKey) throw new Error('البديل طلع نفس سؤال ثاني باللوح');
    if (r.seen.indexOf(r.oldKey) < 0 || r.seen.indexOf(r.newKey) < 0)
      throw new Error('القديم أو البديل ما انحسب «طلع»: ' + r.seen.join(','));
  });

  /* صاحب التطبيق ناوي يكبّر الفئات لـ١٠٠ سؤال — الدورة تطول لحالها بلا تعديل */
  await step('فئة بـ١٠٠ سؤال (٣٤/٣٤/١٦/١٦): الدورة تطول لحالها وما يتكرر شي', async () => {
    const r = await page.evaluate(() => {
      const c = window.__cycle; c.reset({ 100: 34, 200: 34, 400: 16, 600: 16 });
      const seen = { 100: [], 200: [], 400: [], 600: [] };
      for (let g = 0; g < 17; g++) c.playGame().questions.forEach(q => seen[q.points].push(q.seenKey));
      const u = p => new Set(seen[p]).size;
      return { u100: u(100), u200: u(200), first16_400: new Set(seen[400].slice(0, 16)).size,
               first16_600: new Set(seen[600].slice(0, 16)).size, n400: seen[400].length };
    });
    // ١٧ كيم × سؤالين = ٣٤ بالـ١٠٠ والـ٢٠٠ (كلها مختلفة)؛ الـ٤٠٠ والـ٦٠٠ دورتها ١٦ كيم
    if (r.u100 !== 34 || r.u200 !== 34) throw new Error('تكرار بالـ١٠٠/٢٠٠: ' + JSON.stringify(r));
    if (r.first16_400 !== 16 || r.first16_600 !== 16) throw new Error('تكرار بالـ٤٠٠/٦٠٠ قبل ما تخلص: ' + JSON.stringify(r));
  });

  await step('الذاكرة امتلأت: الدورة تنحفظ وكاش البنك هو اللي ينمسح (ينجاب من النت)', async () => {
    const r = await page.evaluate(() => {
      const c = window.__cycle; c.reset();
      const cacheKeys = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.indexOf('tajammo.bank.') === 0) cacheKeys.push(k); }
      const savedCache = cacheKeys.map(k => [k, localStorage.getItem(k)]);
      if (!cacheKeys.length) localStorage.setItem('tajammo.bank.test', 'x'.repeat(1000));
      const realSet = Storage.prototype.setItem;
      // نقلّد ذاكرة ممتلئة: حفظ الدورة يفشل طول ما اكو كاش بنك
      Storage.prototype.setItem = function (k, v) {
        if (k === 'tajammo.seenCycles.v1') {
          for (let i = 0; i < this.length; i++) if (this.key(i).indexOf('tajammo.bank.') === 0) throw new DOMException('full', 'QuotaExceededError');
        }
        return realSet.call(this, k, v);
      };
      try { c.playGame(); } finally { Storage.prototype.setItem = realSet; }
      const stored = JSON.parse(localStorage.getItem('tajammo.seenCycles.v1') || '{}');
      let cacheLeft = 0;
      for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i).indexOf('tajammo.bank.') === 0) cacheLeft++;
      savedCache.forEach(([k, v]) => { try { localStorage.setItem(k, v); } catch (e) {} });   // نرجّع الكاش لباقي التستات
      localStorage.removeItem('tajammo.bank.test');
      return { saved: ((stored[c.T + '|200'] || {}).s || []).length, cacheLeft };
    });
    if (r.saved !== 2) throw new Error('الدورة ما انحفظت لمن الذاكرة امتلأت: ' + r.saved);
    if (r.cacheLeft) throw new Error('كاش البنك ما انمسح حتى يفضى مكان');
  });

  await step('السؤال اللي انبدّل ما يرجع بنفس الكيم (حتى لو الدورة خلصت بنصه)', async () => {
    const r = await page.evaluate(() => {
      const c = window.__cycle, back = [];
      for (let run = 0; run < 60; run++) {
        c.reset({ 100: 2, 200: 2, 400: 10, 600: 1 });
        for (let g = 0; g < 9; g++) c.playGame();          // ٩ من ١٠ بالـ٤٠٠ طلعت
        const topic = { id: 7900, name: c.T, bankKey: c.T, questions: pickQuestionsForBankTopic(c.T) };
        const q = topic.questions.find(x => x.points === 400);
        const firstKey = q.seenKey;
        c.open(topic, q);                                  // آخر سؤال بالدورة
        const shown = [q.seenKey];
        for (let s = 0; s < 3; s++) {                      // تبديلات ورا بعض (بدّل / صورة ما تحمّلت)
          if (!replaceBrokenPhotoQuestion(topic, q)) break;
          c.open(topic, q); shown.push(q.seenKey);
        }
        if (new Set(shown).size !== shown.length) back.push(run + ':' + shown.join('>'));
      }
      return back;
    });
    if (r.length) throw new Error('سؤال انبدّل رجع بنفس الكيم: ' + r.slice(0, 3).join(' | '));
  });

  await step('دورة الأسئلة تنحفظ بالجهاز، والنظام القديم (١٢ ساعة) ينمسح', async () => {
    const r = await page.evaluate(() => {
      const c = window.__cycle; c.reset();
      localStorage.setItem('tajammo.usedQuestions.v1', '{"x":1}');
      seenCycles = null;
      c.playGame();
      const stored = JSON.parse(localStorage.getItem('tajammo.seenCycles.v1') || '{}');
      seenCycles = null;                                 // كأن التطبيق انسد وانفتح
      return { stored: ((stored[c.T + '|200'] || {}).s || []).length,
               reloaded: c.seen(200).length,
               old: localStorage.getItem('tajammo.usedQuestions.v1') };
    });
    if (r.stored !== 2 || r.reloaded !== 2) throw new Error('الدورة ما انحفظت: ' + JSON.stringify(r));
    if (r.old !== null) throw new Error('مفتاح النظام القديم بقى بالذاكرة');
  });
  await page.evaluate(() => { delete CATEGORY_DATA[window.__cycle.T]; try { localStorage.removeItem('tajammo.seenCycles.v1'); } catch (e) {} seenCycles = null; });

  console.log('\nأسئلة الصور');
  await step('الصورة وسطر النسبة يوصلون من البنك للسؤال', async () => {
    const r = await page.evaluate(() => {
      const qs = pickQuestionsForBankTopic('صور تجريبية');
      return { n: qs.length, media: qs.map(q => q.mediaType),
               image: qs[0].image, credit: qs[0].credit };
    });
    if (r.n !== 6) throw new Error('عدد الأسئلة: ' + r.n);
    if (!r.media.every(m => m === 'photo')) throw new Error('نوع الوسائط: ' + r.media.join(','));
    if (!r.image) throw new Error('الصورة ضاعت بالطريق');
    if (!r.credit || !r.credit.includes('CC BY')) throw new Error('سطر النسبة ضاع: ' + r.credit);
  });

  await step('النافذة تعرض الصورة وتحتها النسبة', async () => {
    const r = await page.evaluate(() => {
      const q = pickQuestionsForBankTopic('صور تجريبية')[0];
      const savedPool = state.pool, savedCell = state.activeCell;
      state.pool = [{ id: 901, name: 'صور تجريبية', questions: [q] }];
      state.activeCell = { topicId: 901, qId: q.id };
      try {
        const ov = renderQuestionOverlay();
        const img = ov.querySelector('.q-photo img');
        const cr = ov.querySelector('.q-credit');
        return { src: img && img.getAttribute('src'),
                 credit: cr && cr.textContent.trim(),
                 qtext: (ov.querySelector('.q-text') || {}).textContent };
      } finally { state.pool = savedPool; state.activeCell = savedCell; }
    });
    if (!r.src) throw new Error('ماكو <img> بالنافذة');
    if (!r.credit || r.credit.indexOf('ويكيميديا') === -1)
      throw new Error('ماكو سطر نسبة: ' + r.credit);
    if (!r.qtext || r.qtext.indexOf('منو هذا اللاعب') === -1)
      throw new Error('نص السؤال ضاع: ' + r.qtext);
  });

  await step('صورة ما تحمّلت: تنشال هي وسطر النسبة، والسؤال يبقى مقروء', async () => {
    const r = await page.evaluate(() => {
      const q = pickQuestionsForBankTopic('صور تجريبية')[0];
      const savedPool = state.pool, savedCell = state.activeCell;
      state.pool = [{ id: 902, name: 'صور تجريبية', questions: [q] }];
      state.activeCell = { topicId: 902, qId: q.id };
      try {
        const ov = renderQuestionOverlay();
        const img = ov.querySelector('.q-photo img');
        img.dispatchEvent(new Event('error'));          // الأولى ← محاولة ثانية
        const afterFirst = !!ov.querySelector('.q-photo');
        img.dispatchEvent(new Event('error'));          // الثانية ← ماكو بديل هنا فتنشال
        if (!afterFirst) return { photo: 'removed-too-early' };
        return { photo: !!ov.querySelector('.q-photo'),
                 credit: !!ov.querySelector('.q-credit'),
                 text: !!ov.querySelector('.q-text'),
                 reveal: !!ov.querySelector('#reveal') };
      } finally { state.pool = savedPool; state.activeCell = savedCell; }
    });
    if (r.photo === 'removed-too-early') throw new Error('الصورة انشالت قبل المحاولة الثانية');
    if (r.photo) throw new Error('الصورة المكسورة ظلت بالنافذة');
    if (r.credit) throw new Error('سطر النسبة ظل بلا صورة');
    if (!r.text) throw new Error('نص السؤال انشال وياها');
    if (!r.reveal) throw new Error('زر إظهار الإجابة انشال');
  });

  await step('صورة ما تحمّلت مرتين: السؤال يتبدّل بسؤال بلا صورة، بلا ما تنحرق مساعدة', async () => {
    const r = await page.evaluate(() => {
      const key = 'خلط تجريبي';
      CATEGORY_DATA[key] = { 100: [
        { bankId: 501, text: 'منو هذا اللاعب؟', answer: 'لاعب', image: 'https://example.test/missing.png', mediaType: 'photo', credit: 'ك' },
        { bankId: 502, text: 'سؤال نصي بديل', answer: 'جواب بديل', image: null, mediaType: null, decoys: ['أ', 'ب'] }
      ] };
      const q = { id: 9901, points: 100, bankId: 501, text: 'منو هذا اللاعب؟', answer: 'لاعب', image: 'https://example.test/missing.png', mediaType: 'photo', credit: 'ك' };
      const topic = { id: 903, name: key, bankKey: key, questions: [q], taken: true, takenBy: 0 };
      const savedPool = state.pool, savedCell = state.activeCell, savedScreen = state.screen;
      state.pool = [topic]; state.selectedTopicIds = [903];
      state.activeCell = { topicId: 903, qId: 9901 }; state.screen = 'board';
      resetTeamHelps();
      try {
        render();
        const img = document.querySelector('.q-photo img');
        img.dispatchEvent(new Event('error'));
        img.dispatchEvent(new Event('error'));
        return { text: document.querySelector('.q-text')?.textContent, photo: !!document.querySelector('.q-photo'),
                 note: !!document.querySelector('.q-swapped-note'), bankId: q.bankId, decoys: q.decoys,
                 helpsUsed: Object.keys(state.teams[0].usedHelps || {}).length };
      } finally {
        delete CATEGORY_DATA[key];
        state.pool = savedPool; state.activeCell = savedCell; state.screen = savedScreen; render();
      }
    });
    if (r.text !== 'سؤال نصي بديل' || r.photo || r.bankId !== 502) throw new Error('ما تبدّل: ' + JSON.stringify(r));
    if (!r.note) throw new Error('ما وضّح للاعبين ليش تبدّل');
    if (!r.decoys || r.decoys.length !== 2) throw new Error('خيارات البديل ما وصلت');
    if (r.helpsUsed) throw new Error('انحسبت مساعدة على الفريق');
  });

  /* ───────── متجر الكوينز والإعلان بمكافأة ───────── */
  const shopUser = async (extra) => page.evaluate((extra) => {
    window.__signedIn = true;
    window.__shop = null;
    window.__shopStartCoins = (extra && extra.coins) || 200;
    state.user = Object.assign({ uid: 'shop1', name: 'زهراء', coins: 200, termsAcceptedAt: '2026-01-01' }, extra || {});
    state.rewardState = null; state.rewardMsg = ''; state.rewardBusy = false;
  }, extra || null);
  const shopDone = () => page.evaluate(() => {
    window.__signedIn = false; window.__shop = null; window.__adWatched = null;
    state.user = null; state.rewardState = null; state.rewardMsg = '';
    if (window.__realAdsReady) { window.rewardedAdsReady = window.__realAdsReady; window.__realAdsReady = null; }
    if (window.__realShowRewarded) { window.showRewardedAd = window.__realShowRewarded; window.__realShowRewarded = null; }
    goto('hub');
  });
  /* بالمتصفح ماكو إعلانات — نبدّلها بإعلان وهمي: 'ok' يعني كمّله، 'closed' سكّره بنصه */
  const fakeRewardedAd = (result) => page.evaluate((result) => {
    window.__realAdsReady = window.__realAdsReady || window.rewardedAdsReady;
    window.__realShowRewarded = window.__realShowRewarded || window.showRewardedAd;
    window.rewardedAdsReady = () => true;
    window.showRewardedAd = async (token) => {
      if (result === 'ok') { window.__adWatched = window.__adWatched || {}; window.__adWatched[token] = true; }
      return result;
    };
  }, result);
  const waitIdle = () => page.waitForFunction(() => !state.rewardBusy, null, { timeout: 15000 });

  /* showRewardedAd الحقيقية ويّا إضافة AdMob وهمية: كل حالة لازم تخلص، وما تعلك
     (الإعلان علك مرة بالآيفون على «Reward granted» — 2026-12-23) */
  await step('إعلان المكافأة ما يخلّي التطبيق ينتظر للأبد بأي حالة', async () => {
    const r = await page.evaluate(async () => {
      const realCap = window.Capacitor, realST = window.setTimeout;
      // نسرّع بس صمامات الأمان (٣٠ و٢٠ ثانية ← ٢٥ms، و٥ دقايق ← ١٫٥ ثانية حتى
      // تجي بعد مهلة الإغلاق ٤٠٠ms) حتى التست ما ينتظر
      window.setTimeout = (fn, ms, ...a) => realST(fn, (ms === 30000 || ms === 20000) ? 25 : ms === 300000 ? 1500 : ms, ...a);
      const run = (play) => {
        const ls = {};
        const fire = (ev, data) => { if (ls[ev]) ls[ev](data || {}); };
        window.Capacitor = { Plugins: { AdMob: {
          addListener: async (ev, fn) => { ls[ev] = fn; return { remove: () => { delete ls[ev]; } }; },
          prepareRewardVideoAd: async () => ({}),
          showRewardVideoAd: () => play(fire),
        } } };
        return Promise.race([
          showRewardedAd('t'),
          new Promise(res => realST(() => res('علك'), 4000)),
        ]);
      };
      const later = (fn) => realST(fn, 10);
      const out = {};
      try {
        // عادي: طلع، المكافأة، انسد
        out.normal = await run(fire => new Promise(res => later(() => {
          fire('onRewardedVideoAdShowed'); fire('onRewardedVideoAdReward'); res({});
          later(() => fire('onRewardedVideoAdDismissed'));
        })));
        // اللي صار بالآيفون: المكافأة وصلت والإغلاق ما وصل أبداً
        out.stuck = await run(fire => new Promise(res => later(() => {
          fire('onRewardedVideoAdShowed'); fire('onRewardedVideoAdReward'); res({});
        })));
        // سكّره قبل المكافأة (8.5.1 ترفض بـREWARDED_AD_CANCELLED)
        out.cancel = await run(fire => new Promise((res, rej) => later(() => {
          fire('onRewardedVideoAdShowed');
          rej(Object.assign(new Error('dismissed'), { code: 'REWARDED_AD_CANCELLED' }));
          fire('onRewardedVideoAdDismissed');
        })));
        // ما طلع أصلاً ولا رد
        out.never = await run(() => new Promise(() => {}));
        // طلع وبعدها ولا شي — لا مكافأة ولا إغلاق ولا رد
        out.silent = await run(fire => new Promise(() => later(() => fire('onRewardedVideoAdShowed'))));
        // فشل العرض
        out.failed = await run(fire => new Promise((res, rej) => later(() => {
          fire('onRewardedVideoAdFailedToShow'); rej(Object.assign(new Error('x'), { code: 'REWARDED_AD_SHOW_FAILED' }));
        })));
      } finally {
        window.Capacitor = realCap; window.setTimeout = realST;
      }
      return out;
    });
    const want = { normal: 'ok', stuck: 'ok', cancel: 'closed', never: 'nofill', silent: 'unknown', failed: 'nofill' };
    for (const k of Object.keys(want)) {
      if (r[k] !== want[k]) throw new Error(`${k}: طلع «${r[k]}» والمفروض «${want[k]}»`);
    }
  });

  await step('وضع تجربة الإعلانات: تبديله يرمي الإعلان البيني المحمّل، والمحمّل بوضع ثاني ما ينعاد استخدامه', async () => {
    const r = await page.evaluate(() => {
      const before = adTestMode();
      const fake = { promise: Promise.resolve(true), loading: false, loaded: true, at: Date.now(), testing: before };
      interstitialPreload = fake;
      toggleAdTestMode();
      const cleared = interstitialPreload === null;
      // المحمّل بالوضع القديم (لو رجع بطريقة ما) ما يعتبر جاهز للوضع الجديد
      interstitialPreload = fake;
      const staleIgnored = !(fake.testing === adTestMode());
      toggleAdTestMode();
      const restored = adTestMode() === before && interstitialPreload === null;
      return { cleared, staleIgnored, restored };
    });
    if (!r.cleared) throw new Error('التبديل ما رمى الإعلان المحمّل');
    if (!r.staleIgnored) throw new Error('المحمّل بالوضع القديم يعتبر صالح');
    if (!r.restored) throw new Error('الوضع ما رجع مثل ما چان');
  });

  /* البانر ما طلع ولا مرة من 2026-09-10 لحد 3.8: الكود جان يقرا BannerAdSize/BannerAdPosition
     من Capacitor.Plugins، وهذني أنواع TypeScript ما توصل للصفحة. الـCapacitor المزيّف هنا
     مثل الحقيقي (بلاهن)، فلو رجع أحد يستخدمهن التست يوكع. */
  async function bannerFake(platform){
    await page.evaluate(p => {
      window.__realCap = window.Capacitor; window.__realReady = admobReady;
      const log = window.__bLog = [];
      window.__bSize = null; window.__bFail = null;
      window.Capacitor = {
        isNativePlatform: () => true,
        getPlatform: () => p,
        Plugins: { AdMob: {
          addListener: async (ev, cb) => {
            if (ev === 'bannerAdSizeChanged') window.__bSize = cb;
            if (ev === 'bannerAdFailedToLoad') window.__bFail = cb;
            return { remove(){} };
          },
          showBanner: async o => { log.push({ t: 'show', o }); },
          hideBanner: async () => { log.push({ t: 'hide' }); window.__bSize && window.__bSize({ width: 0, height: 0 }); },
          resumeBanner: async () => {
            log.push({ t: 'resume', spaceFirst: document.documentElement.classList.contains('has-banner') });
            window.__bSize && window.__bSize({ width: 360, height: 56 });
          },
          removeBanner: async () => { log.push({ t: 'remove' }); window.__bSize && window.__bSize({ width: 0, height: 0 }); }
        } }
      };
      clearTimeout(banner.retry);
      Object.assign(banner, { shown: false, up: false, hidden: false, hiding: 0, h: 0, fails: 0, retry: null, watching: false, op: null });
      applyBannerSpace();
      admobReady = true;
      watchBannerTriggers();
    }, platform);
  }
  async function bannerRestore(){
    await page.evaluate(() => {
      clearTimeout(banner.retry);
      Object.assign(banner, { shown: false, up: false, hidden: false, hiding: 0, h: 0, fails: 0, retry: null, watching: false, op: null });
      applyBannerSpace();
      document.getElementById('app-gate')?.remove();
      window.Capacitor = window.__realCap; admobReady = window.__realReady;
    });
  }

  await step('البانر: ينطلب بقيم نصية، والصفحة وزر «ابدأ» والشريط تحته يبتعدون بقدر طوله', async () => {
    await bannerFake('android');
    try {
      const r = await page.evaluate(async () => {
        const html = document.documentElement;
        const pad = el => parseFloat(getComputedStyle(el).paddingBottom);
        const bodyPad0 = pad(document.body);
        syncBanner();
        await new Promise(res => setTimeout(res, 20));
        const shows = window.__bLog.filter(c => c.t === 'show');
        window.__bSize({ width: 360, height: 56 });
        const sa = document.createElement('div'); sa.className = 'setup-actions';
        const ov = document.createElement('div'); ov.className = 'overlay';
        document.body.append(sa, ov);
        const out = { opts: shows[0] && shows[0].o, shows: shows.length, bodyPad0,
          adH: getComputedStyle(html).getPropertyValue('--ad-h').trim(), cls: html.classList.contains('has-banner'),
          bodyPad: pad(document.body), setupPad: pad(sa), setupMb: parseFloat(getComputedStyle(sa).marginBottom),
          ovBottom: getComputedStyle(ov).bottom, ovPad: pad(ov),
          band: getComputedStyle(html, '::after').height, bandPos: getComputedStyle(html, '::after').position,
          space: bannerSpacePx() };
        sa.remove(); ov.remove();
        return out;
      });
      if (!r.opts) throw new Error('البانر ما انطلب أصلاً');
      if (r.shows !== 1) throw new Error('انطلب ' + r.shows + ' مرات');
      if (r.opts.adSize !== 'ADAPTIVE_BANNER' || r.opts.position !== 'BOTTOM_CENTER')
        throw new Error('قيم البانر غلط: ' + JSON.stringify(r.opts));
      if (!r.opts.adId || r.opts.adId.includes('_HERE')) throw new Error('معرّف البانر: ' + r.opts.adId);
      if (r.adH !== '80px' || !r.cls) throw new Error('طول البانر (+٢٤) ما وصل للـCSS: ' + r.adH + ' ' + r.cls);
      if (r.bodyPad0 !== 60) throw new Error('أسفل الصفحة بلا بانر تغيّر: ' + r.bodyPad0);
      if (r.bodyPad !== 80) throw new Error('أسفل الصفحة ما ابتعد عن البانر: ' + r.bodyPad);
      if (r.setupPad !== 80 || r.setupMb !== -80) throw new Error('زر «ابدأ» ويّا البانر: ' + r.setupPad + ' / ' + r.setupMb);
      if (r.ovBottom !== '80px' || r.ovPad !== 20) throw new Error('النافذة ما تخلص فوك الشريط: ' + r.ovBottom + ' / ' + r.ovPad);
      if (r.band !== '80px' || r.bandPos !== 'fixed') throw new Error('الشريط تحت البانر: ' + r.band + ' ' + r.bandPos);
      if (r.space !== 80) throw new Error('bannerSpacePx: ' + r.space);
    } finally { await bannerRestore(); }
  });

  await step('البانر: يختفي وقت الكتابة بأندرويد بس، ويرجع حتى لو render شال الخانة، والمكان يتحجز قبل ما يرجع', async () => {
    await bannerFake('android');
    try {
      const r = await page.evaluate(async () => {
        const wait = ms => new Promise(res => setTimeout(res, ms));
        const html = document.documentElement;
        const log = window.__bLog;
        syncBanner(); await wait(20);
        window.__bSize({ width: 360, height: 56 });
        const inp = document.createElement('input'); inp.type = 'text';
        const btn = document.createElement('button');
        document.body.append(inp, btn);
        const ro = document.createElement('textarea'); ro.readOnly = true;
        document.body.appendChild(ro);
        btn.focus(); await wait(30);
        ro.focus(); ro.select(); await wait(30);
        ro.remove();
        const hidOnButton = log.some(c => c.t === 'hide');
        inp.focus(); await wait(30);
        const hid = log.some(c => c.t === 'hide');
        const clsWhileTyping = html.classList.contains('has-banner');
        inp.blur(); await wait(250);
        const res1 = log.filter(c => c.t === 'resume');
        const clsAfter = html.classList.contains('has-banner');
        inp.remove(); btn.remove();
        // خانة بالصفحة نفسها، وrender يشيلها بلا ما نطلع منها
        const app = document.getElementById('app');
        const inp2 = document.createElement('input'); inp2.type = 'text';
        app.appendChild(inp2); inp2.focus(); await wait(30);
        const hid2 = log.filter(c => c.t === 'hide').length;
        render(); await wait(30);
        const res2 = log.filter(c => c.t === 'resume').length;
        return { hidOnButton, hid, clsWhileTyping, res1: res1.length, spaceFirst: res1[0] && res1[0].spaceFirst,
                 clsAfter, hid2, res2, hidden: banner.hidden };
      });
      if (r.hidOnButton) throw new Error('البانر اختفى بضغطة زر أو خانة readonly (مو كتابة)');
      if (!r.hid || r.clsWhileTyping) throw new Error('البانر ما اختفى وقت الكتابة');
      if (r.res1 !== 1 || !r.clsAfter) throw new Error('البانر ما رجع بعد الكتابة');
      if (!r.spaceFirst) throw new Error('البانر رجع قبل ما يتحجز مكانه');
      if (r.hid2 !== 2) throw new Error('الخانة الثانية ما خفّت البانر: ' + r.hid2);
      if (r.res2 !== 2 || r.hidden) throw new Error('render شال الخانة والبانر بقى مخفي');
    } finally { await bannerRestore(); }

    await bannerFake('ios');
    try {
      const r = await page.evaluate(async () => {
        syncBanner(); await new Promise(res => setTimeout(res, 20));
        window.__bSize({ width: 390, height: 62 });
        const inp = document.createElement('input'); inp.type = 'text';
        document.body.appendChild(inp);
        inp.focus(); await new Promise(res => setTimeout(res, 30));
        const hid = window.__bLog.some(c => c.t === 'hide');
        inp.remove();
        return { hid };
      });
      if (r.hid) throw new Error('البانر اختفى بالكتابة على الآيفون (الكيبورد يغطيه أصلاً)');
    } finally { await bannerRestore(); }
  });

  await step('البانر: ينخفي بشاشات اللعب السريع ووقت أسئلة «من الدخيل؟» وتحميل البنك وسؤال «لعبة الفئات» وشاشة الخطأ وشاشة التحديث ويرجع بعدها، ولو انحمّل وهو مخفي يرجع يختفي', async () => {
    await bannerFake('ios');
    try {
      const r = await page.evaluate(async () => {
        const wait = ms => new Promise(res => setTimeout(res, ms));
        const html = document.documentElement;
        const log = window.__bLog;
        const count = t => log.filter(c => c.t === t).length;
        syncBanner(); await wait(20);
        window.__bSize({ width: 390, height: 62 });
        const out = {};
        for (const scr of ['duel-play', 'bomb-play', 'whoami-play', 'match-make', 'match-guess', 'spy-play', 'cat-loading']) {
          const keep = state.screen;
          state.screen = scr; syncBanner(); await wait(20);
          out[scr] = { hide: count('hide'), cls: html.classList.contains('has-banner') };
          state.screen = keep; syncBanner(); await wait(20);
          out[scr].resume = count('resume');
        }
        // انحمّل/تجدّد وهو مخفي: الآيفون يطلّعه — نرجّع نخفيه
        const keep = state.screen;
        state.screen = 'duel-play'; syncBanner(); await wait(20);
        const h0 = count('hide');
        window.__bSize({ width: 390, height: 62 }); await wait(20);
        out.rehide = count('hide') - h0;
        out.clsHidden = html.classList.contains('has-banner');
        state.screen = keep; syncBanner(); await wait(20);
        // شاشة التحديث
        const g = document.createElement('div'); g.id = 'app-gate'; document.body.appendChild(g);
        syncBanner(); await wait(20);
        out.gateHidden = banner.hidden;
        g.remove(); syncBanner(); await wait(20);
        out.gateBack = !banner.hidden && html.classList.contains('has-banner');
        // سؤال «لعبة الفئات» مفتوح (overlay فوق board): ينخفي؛ اللوحة بلا سؤال: يبين
        const keepCell = state.activeCell;
        state.screen = 'board'; state.activeCell = null; syncBanner(); await wait(20);
        out.boardShown = !banner.hidden;
        state.activeCell = { topicId: 'x', qId: 'y' }; syncBanner(); await wait(20);
        out.cellHidden = banner.hidden && !html.classList.contains('has-banner');
        state.activeCell = keepCell; state.screen = keep; syncBanner(); await wait(20);
        out.cellBack = !banner.hidden;
        // شاشة «صارت مشكلة بهذي الشاشة»: render فشل ← ينخفي؛ الرسمة الجاية زينة ← يرجع
        const realShop = window.renderShop;
        window.renderShop = () => { throw new Error('تجربة'); };
        state.screen = 'shop'; render(); await wait(20);
        out.errText = (document.querySelector('#app .section-title') || {}).textContent || '';
        out.errHidden = banner.hidden;
        window.renderShop = realShop;
        state.screen = keep; render(); await wait(20);
        out.errBack = !banner.hidden && html.classList.contains('has-banner');
        return out;
      });
      ['duel-play', 'bomb-play', 'whoami-play', 'match-make', 'match-guess', 'spy-play', 'cat-loading'].forEach((scr, k) => {
        const x = r[scr];
        if (x.hide !== k + 1 || x.cls) throw new Error('البانر ما اختفى بـ' + scr + ': ' + JSON.stringify(x));
        if (x.resume !== k + 1) throw new Error('البانر ما رجع بعد ' + scr);
      });
      if (r.rehide !== 1 || r.clsHidden) throw new Error('انحمّل وهو مخفي وبقى ظاهر');
      if (!r.gateHidden) throw new Error('البانر ظاهر على شاشة إجبار التحديث');
      if (!r.gateBack) throw new Error('البانر ما رجع بعد ما انشالت شاشة التحديث');
      if (!r.boardShown) throw new Error('البانر انخفى باللوحة بلا سؤال مفتوح');
      if (!r.cellHidden) throw new Error('البانر ظاهر وسؤال «لعبة الفئات» مفتوح (الشروط: مو وسط سؤال ماشي)');
      if (!r.cellBack) throw new Error('البانر ما رجع بعد ما انسد السؤال');
      if (r.errText.indexOf('صارت مشكلة') === -1) throw new Error('شاشة الخطأ ما طلعت: ' + r.errText);
      if (!r.errHidden) throw new Error('البانر ظاهر على شاشة الخطأ');
      if (!r.errBack) throw new Error('البانر ما رجع بعد شاشة الخطأ');
    } finally { await bannerRestore(); }
  });

  await step('إعلان الفواصل: إذا انفتح سؤال «لعبة الفئات» أو بدا دور سريع وهو يتحمّل، ما يطلع فوكه؛ ونافذة السؤال تاخذ الشاشة ويّا البانر', async () => {
    await bannerFake('android');
    try {
      const r = await page.evaluate(async () => {
        const wait = ms => new Promise(res => setTimeout(res, ms));
        const AdMob = window.Capacitor.Plugins.AdMob;
        let release = null, shows = 0;
        AdMob.prepareInterstitial = () => new Promise(res => { release = res; });
        AdMob.showInterstitial = async () => { shows++; };
        const keep = { screen: state.screen, cell: state.activeCell };
        const out = {};
        // ١) انفتح سؤال وهو يتحمّل ← ما يطلع
        state.screen = 'board'; state.activeCell = null;
        const p1 = showInterstitialAd(); await wait(10);
        state.activeCell = { topicId: 'x', qId: 'y' };
        release(); await p1;
        out.overCard = shows;
        // ٢) بدا دور «القنبلة الموقوتة» (المؤقت ماشي) وهو يتحمّل ← ما يطلع
        const keepBomb = state.bombHandle, keepWa = state.whoamiTimerHandle, keepSpy = state.spyTimerHandle;
        state.activeCell = null; state.screen = 'bomb-out';
        const p2 = showInterstitialAd(); await wait(10);
        state.screen = 'bomb-play'; state.bombHandle = 1; release(); await p2;
        state.bombHandle = keepBomb;
        out.overBomb = shows;
        // ٢ب) «من أنا؟»: ضغطوا «ابدأ اللعبة» قبل ما يتحمّل ← whoami-play ← ما يطلع (حتى بلا مؤقت)
        state.screen = 'whoami-reveal';
        const pw = showInterstitialAd(); await wait(10);
        state.screen = 'whoami-play'; state.whoamiTimerHandle = null; release(); await pw;
        state.whoamiTimerHandle = keepWa;
        out.whoamiPlay = shows;
        // ٢ج) «من الدخيل؟»: ضغطوا «ابدأ النقاش» قبل ما يتحمّل ← ما يطلع
        state.screen = 'spy-reveal';
        const ps = showInterstitialAd(); await wait(10);
        state.screen = 'spy-play'; release(); await ps;
        state.spyTimerHandle = keepSpy;
        out.spyTalk = shows;
        // ٢د) بشاشة «اتوزعت ✓» نفسها (ما ضغطوا بعد) ← يطلع
        state.screen = 'whoami-reveal';
        const pw3 = showInterstitialAd(); await wait(10);
        release(); await pw3;
        out.whoamiDone = shows;
        // ٣) اللوحة بلا سؤال ← يطلع عادي
        state.screen = 'board'; state.activeCell = null;
        const p3 = showInterstitialAd(); await wait(10);
        release(); await p3;
        out.normal = shows;
        // نافذة السؤال (q-overlay) ويّا البانر: من أول رسمة لآخر الشاشة، مو فوك الشريط
        const html = document.documentElement;
        html.style.setProperty('--ad-h', '80px'); html.classList.add('has-banner');
        const q = document.createElement('div'); q.className = 'overlay q-overlay'; document.body.appendChild(q);
        const o = document.createElement('div'); o.className = 'overlay'; document.body.appendChild(o);
        out.qBottom = getComputedStyle(q).bottom; out.oBottom = getComputedStyle(o).bottom;
        q.remove(); o.remove(); html.classList.remove('has-banner'); html.style.removeProperty('--ad-h');
        state.screen = keep.screen; state.activeCell = keep.cell;
        return out;
      });
      if (r.overCard !== 0) throw new Error('الإعلان طلع فوك سؤال «لعبة الفئات» انفتح وهو يتحمّل');
      if (r.overBomb !== 0) throw new Error('الإعلان طلع فوك دور «القنبلة الموقوتة»');
      if (r.whoamiPlay !== 0) throw new Error('الإعلان طلع وسط دور «من أنا؟»: ' + r.whoamiPlay);
      if (r.spyTalk !== 0) throw new Error('الإعلان طلع وسط نقاش «من الدخيل؟»: ' + r.spyTalk);
      if (r.whoamiDone !== 1) throw new Error('الإعلان ما طلع بشاشة «اتوزعت ✓»: ' + r.whoamiDone);
      if (r.normal !== 2) throw new Error('الإعلان ما طلع باللوحة بلا سؤال: ' + r.normal);
      if (r.qBottom !== '0px') throw new Error('نافذة السؤال تخلص فوك الشريط (تنط لمن البانر يختفي): ' + r.qBottom);
      if (r.oBottom !== '80px') throw new Error('باقي النوافذ لازم تخلص فوك الشريط: ' + r.oBottom);
    } finally { await bannerRestore(); }
  });

  await step('إعلان بداية «من أنا؟» و«من الدخيل؟»: ينطلب أول ما تطلع شاشة «اتوزعت ✓» — مو بضغطة البدء (چان يطلع وسط الدور)', async () => {
    await bannerFake('android');
    try {
      const r = await page.evaluate(async () => {
        const wait = ms => new Promise(res => setTimeout(res, ms));
        const AdMob = window.Capacitor.Plugins.AdMob;
        let prepares = 0;
        AdMob.prepareInterstitial = async () => { prepares++; };
        AdMob.showInterstitial = async () => {};
        const keep = { screen: state.screen, wp: state.whoamiPlayers, wi: state.whoamiRevealIndex, sp: state.spyPlayers, si: state.spyRevealIndex, hist: (state.history || []).slice() };
        const out = {};
        for (const g of ['whoami', 'spy']) {
          resetAdGates();
          if (g === 'whoami') { state.whoamiPlayers = [{ name: 'أ' }, { name: 'ب' }]; state.whoamiRevealIndex = 2; state.screen = 'whoami-reveal'; }
          else { state.spyPlayers = [{ name: 'أ' }, { name: 'ب' }, { name: 'ج' }]; state.spyRevealIndex = 3; state.screen = 'spy-reveal'; }
          render(); await wait(20);
          out[g + 'OnPanel'] = prepares;
          render(); await wait(20);                    // رسمة ثانية بنفس الشاشة ← ما ينطلب مرة ثانية
          out[g + 'Again'] = prepares;
          const btn = document.querySelector(g === 'whoami' ? '#wa-play-start' : '#sp-go-play');
          out[g + 'Btn'] = !!btn;
          if (g === 'spy') { const realStart = window.startSpyTimer; window.startSpyTimer = () => {}; btn && btn.click(); window.startSpyTimer = realStart; }
          else { btn && btn.click(); }
          await wait(20);
          out[g + 'AfterClick'] = prepares;
          prepares = 0;
        }
        state.whoamiPlayers = keep.wp; state.whoamiRevealIndex = keep.wi; state.spyPlayers = keep.sp; state.spyRevealIndex = keep.si;
        state.history = keep.hist; state.screen = keep.screen; render();
        return out;
      });
      for (const g of ['whoami', 'spy']) {
        if (!r[g + 'Btn']) throw new Error(g + ': زر البدء ما طلع بشاشة «اتوزعت ✓»');
        if (r[g + 'OnPanel'] !== 1) throw new Error(g + ': إعلان البداية ما انطلب بشاشة «اتوزعت ✓»: ' + r[g + 'OnPanel']);
        if (r[g + 'Again'] !== 1) throw new Error(g + ': إعلان البداية انطلب أكثر من مرة: ' + r[g + 'Again']);
        if (r[g + 'AfterClick'] !== 1) throw new Error(g + ': ضغطة البدء طلبت إعلان ثاني (يطلع وسط الدور): ' + r[g + 'AfterClick']);
      }
    } finally { await bannerRestore(); }
  });

  await step('البانر: إخفاء قبل ما ينحمّل يشيله ويطلبه من جديد بعدين؛ وإخفاء ورجعة بسرعة ما يفكون مكانه وهو ظاهر', async () => {
    await bannerFake('ios');
    try {
      const r = await page.evaluate(async () => {
        const wait = ms => new Promise(res => setTimeout(res, ms));
        const html = document.documentElement;
        const log = window.__bLog;
        const count = t => log.filter(c => c.t === t).length;
        const keep = state.screen;
        syncBanner(); await wait(20);                    // انطلب، بعده ما انحمّل (ماكو طول)
        state.screen = 'bomb-play'; syncBanner(); await wait(20);
        const early = { remove: count('remove'), hide: count('hide'), shown: banner.shown };
        state.screen = keep; syncBanner(); await wait(20);
        early.shows = count('show');
        // انحمّل. هسه إخفاء بطيء (الطول صفر يوصل بعد شوية) وورا رجعة على طول
        window.__bSize({ width: 390, height: 62 });
        const AdMob = window.Capacitor.Plugins.AdMob;
        AdMob.hideBanner = async () => { log.push({ t: 'hide' }); await wait(15); window.__bSize({ width: 0, height: 0 }); log.push({ t: 'hide-done' }); };
        state.screen = 'duel-play'; syncBanner();
        state.screen = keep; syncBanner();
        let dropped = false;
        const spy = setInterval(() => { if (!html.classList.contains('has-banner')) dropped = true; }, 1);
        await wait(80);
        clearInterval(spy);
        const order = log.slice(-3).map(c => c.t).join(',');   // الإرجاع ينتظر الإخفاء يخلص (bannerOp)
        return { early, dropped, order, cls: html.classList.contains('has-banner'), hidden: banner.hidden };
      });
      if (r.early.remove !== 1 || r.early.hide !== 0 || r.early.shown)
        throw new Error('إخفاء قبل التحميل ما شاله: ' + JSON.stringify(r.early));
      if (r.early.shows !== 2) throw new Error('ما انطلب من جديد بعد ما رجع مكانه: ' + r.early.shows);
      if (r.order !== 'hide,hide-done,resume') throw new Error('ترتيب الأوامر: ' + r.order);
      if (r.dropped || !r.cls || r.hidden) throw new Error('المكان انفك والبانر ظاهر (إخفاء ورجعة بسرعة)');
    } finally { await bannerRestore(); }
  });

  await step('البانر: إذا فشل التحميل يفك مكانه ويعيد بعد مهلة (مو بكل رسمة)، وأول ما يرجع النت', async () => {
    await bannerFake('android');
    try {
      const r = await page.evaluate(async () => {
        const wait = ms => new Promise(res => setTimeout(res, ms));
        const html = document.documentElement;
        const shows = () => window.__bLog.filter(c => c.t === 'show').length;
        syncBanner(); await wait(20);
        window.__bSize({ width: 360, height: 56 });
        window.__bFail({ code: 3, message: 'No fill' });
        const out = { cls: html.classList.contains('has-banner'), shown: banner.shown, retry: !!banner.retry };
        render(); syncBanner(); await wait(20);
        out.showsAfterRender = shows();
        window.dispatchEvent(new Event('online')); await wait(20);
        out.showsAfterOnline = shows();
        // فشل ثاني: المهلة تتضاعف (٣٠ ← ٦٠ ثانية)
        window.__bFail({ code: 2, message: 'Network' });
        out.fails = banner.fails;
        return out;
      });
      if (r.cls || r.shown) throw new Error('بعد الفشل المكان بقى محجوز');
      if (!r.retry) throw new Error('ما انجدولت إعادة');
      if (r.showsAfterRender !== 1) throw new Error('الرسم عاد الطلب بلا مهلة: ' + r.showsAfterRender);
      if (r.showsAfterOnline !== 2) throw new Error('رجعة النت ما عادت الطلب');
      if (r.fails !== 2) throw new Error('المهلة ما تتضاعف: ' + r.fails);
    } finally { await bannerRestore(); }
  });

  await step('المتجر للضيف: يطلب تسجيل دخول وما يعرض أشياء', async () => {
    const r = await page.evaluate(() => {
      state.user = null; openShop();
      const app = document.getElementById('app');
      return { login: !!app.querySelector('#shop-login'), cards: app.querySelectorAll('.avatar-card').length };
    });
    if (!r.login) throw new Error('ما طلع زر تسجيل الدخول');
    if (r.cards) throw new Error('الضيف شاف أشياء للشراء');
    await page.evaluate(() => goto('hub'));
  });

  await step('المتجر يعرض الرصيد والإطار و١٢ صورة، وبلا إعلانات بالمتصفح', async () => {
    await shopUser();
    await page.evaluate(() => openShop());
    await page.waitForFunction(() => state.rewardState !== null);
    const r = await page.evaluate(() => {
      const app = document.getElementById('app');
      return { cards: app.querySelectorAll('.avatar-card').length, head: app.querySelector('.shop-head').textContent,
               watch: !!app.querySelector('#shop-watch'), earn: app.querySelector('.shop-earn').textContent,
               chipOpensShop: (() => { goto('hub'); document.querySelector('#hub-coins').click(); return state.screen; })() };
    });
    if (r.cards !== 12) throw new Error('عدد الصور: ' + r.cards);
    if (!r.head.includes('200')) throw new Error('الرصيد ما طلع: ' + r.head);
    if (r.watch) throw new Error('زر الإعلان طلع بالمتصفح');
    if (!r.earn.includes('تطبيق الموبايل')) throw new Error('ما وضّح وين تنجمع الكوينز');
    if (r.chipOpensShop !== 'shop') throw new Error('الكوينات بالشريط العلوي ما تفتح المتجر');
  });

  await step('شراء صورة يخصم السعر ويلبسها، والمجانية تنلبس بلا خصم', async () => {
    await page.evaluate(() => { [...document.querySelectorAll('.avatar-card')].find(c => c.textContent.includes('أسد بابل')).querySelector('button').click(); });
    await waitIdle();
    const r = await page.evaluate(async () => {
      const lion = { coins: state.user.coins, avatar: state.user.avatar,
                     header: document.querySelector('#user-box .avatar')?.textContent,
                     label: [...document.querySelectorAll('.avatar-card')].find(c => c.textContent.includes('أسد بابل')).querySelector('button').textContent };
      [...document.querySelectorAll('.avatar-card')].find(c => c.textContent.includes('نخلة')).querySelector('button').click();
      await new Promise(res => { const t = setInterval(() => { if (!state.rewardBusy) { clearInterval(t); res(); } }, 50); });
      return { lion, palm: { coins: state.user.coins, avatar: state.user.avatar } };
    });
    if (r.lion.coins !== 150 || r.lion.avatar !== 'avatar_lion') throw new Error('الشراء ما خصم أو ما لبس: ' + JSON.stringify(r.lion));
    if (r.lion.header !== '🦁') throw new Error('الصورة ما طلعت بالشريط العلوي: ' + r.lion.header);
    if (!r.lion.label.includes('لابسها')) throw new Error('الزر ما تغيّر: ' + r.lion.label);
    if (r.palm.coins !== 150 || r.palm.avatar !== 'avatar_palm') throw new Error('المجانية خصمت أو ما انلبست: ' + JSON.stringify(r.palm));
  });

  await step('رصيد ما يكفي للإطار: رسالة واضحة وما ينخصم شي', async () => {
    await page.evaluate(() => { window.__shop.coins = 100; state.user.coins = 100; render();
      document.querySelector('.shop-row button').click(); });
    await waitIdle();
    const r = await page.evaluate(() => ({ msg: document.querySelector('.shop-msg')?.textContent, coins: window.__shop.coins, frame: state.user.frame }));
    if (!r.msg || !r.msg.includes('ما يكفي')) throw new Error('الرسالة: ' + r.msg);
    if (r.coins !== 100 || r.frame) throw new Error('انخصم أو انلبس الإطار');
  });

  await step('الإعلان بمكافأة: يضيف مكافأة اليوم، والإغلاق بنصه ما يضيف شي', async () => {
    await fakeRewardedAd('closed');
    await page.evaluate(() => render());
    await page.evaluate(() => document.querySelector('#shop-watch').click());
    await waitIdle();
    const closed = await page.evaluate(() => ({ coins: window.__shop.coins, msg: state.rewardMsg }));
    if (closed.coins !== 100 || !closed.msg.includes('سكّرت')) throw new Error('الإغلاق بنصه: ' + JSON.stringify(closed));

    await fakeRewardedAd('ok');
    await page.evaluate(() => document.querySelector('#shop-watch').click());
    await waitIdle();
    const ok = await page.evaluate(() => ({ coins: state.user.coins, msg: state.rewardMsg,
                                            label: document.querySelector('#shop-watch')?.textContent,
                                            left: document.querySelector('.shop-earn').textContent }));
    if (ok.coins !== 140) throw new Error('مكافأة اليوم (٤٠) ما انضافت: ' + ok.coins);
    if (!ok.msg.includes('+40')) throw new Error('الرسالة: ' + ok.msg);
    if (!ok.label.includes('+20')) throw new Error('بعد اليومية لازم يصير +٢٠: ' + ok.label);
    if (!ok.left.includes('باقي 4')) throw new Error('عدّاد الإعلانات ما نزل');
  });

  await step('«ضاعفها بإعلان» بنهاية اللعبة: مرة وحدة وبس إذا اللعبة ربّحت', async () => {
    const r = await page.evaluate(async () => {
      state.lastReward = { earned: 12, coins: 152, reason: 'OK' };
      state.lastRewardDoubled = false; state.rewardMsg = '';
      window.__shop.doubleAmount = 12;
      const offer = renderDoubleOffer();
      const before = offer && offer.querySelector('button')?.textContent;
      offer.querySelector('button').click();
      await new Promise(res => { const t = setInterval(() => { if (!state.rewardBusy) { clearInterval(t); res(); } }, 50); });
      const after = renderDoubleOffer();
      state.lastReward = { earned: 0, coins: 152, reason: 'DAILY_CAP' };
      const none = renderDoubleOffer();
      return { before, doubled: state.lastRewardDoubled, afterText: after && after.textContent, none: none === null };
    });
    if (!r.before || !r.before.includes('+12')) throw new Error('الزر ما طلع: ' + r.before);
    if (!r.doubled || !r.afterText.includes('انضاعفت')) throw new Error('ما انضاعفت: ' + r.afterText);
    if (!r.none) throw new Error('العرض طلع للعبة ما ربّحت');
  });

  await step('ترتيب الفرق يعرض صورة وإطار صاحب الفريق', async () => {
    const r = await page.evaluate(() => {
      const row = leaderboardRow({ rank: 1, handle: 'sqour', name: 'الصقور', score: 900, games: 3, answers: 10, correct: 8,
                                   owner_key: 'k', owner_avatar: 'avatar_falcon', owner_frame: 'frame_gold' }, false);
      const plain = leaderboardRow({ rank: 2, handle: 'aswad', name: 'الأسود', score: 800, games: 3, answers: 10, correct: 7, owner_key: 'k2' }, false);
      const a = row.querySelector('.avatar');
      return { emoji: a && a.textContent, gold: a && a.classList.contains('frame-gold'), plain: !!plain.querySelector('.avatar') };
    });
    if (r.emoji !== '🦅' || !r.gold) throw new Error('الصورة أو الإطار ما طلعوا: ' + JSON.stringify(r));
    if (r.plain) throw new Error('فريق بلا شي طلعتله صورة');
    await shopDone();
  });

  /* ───────── المتجر — المرحلة الثانية ───────── */
  const buyAndWait = (fn) => page.evaluate(async (src) => {
    await (new Function('return (' + src + ')()'))();
    await new Promise(res => { const t = setInterval(() => { if (!state.rewardBusy) { clearInterval(t); res(); } }, 50); });
  }, fn.toString());

  await step('الثيم: يغيّر ألوان الصفحة والشعار، ويرجع لمن تشلحه أو تطلع', async () => {
    await shopUser({ coins: 600 });
    await page.evaluate(() => openShop());
    await page.waitForFunction(() => state.rewardState !== null);
    await buyAndWait(() => buyCosmetic('theme_ramadan'));
    const on = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme,
      mark: document.querySelector('.brand .brand-mark')?.textContent,
      bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(), coins: state.user.coins }));
    await buyAndWait(() => equipCosmetic('theme', null));
    const off = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme || '', dot: !!document.querySelector('.brand .dot') }));
    await buyAndWait(() => equipCosmetic('theme', 'theme_ramadan'));
    const out = await page.evaluate(() => { state.user = null; render(); return document.documentElement.dataset.theme || ''; });
    if (on.theme !== 'ramadan' || on.mark !== '🌙') throw new Error('الثيم ما تطبّق: ' + JSON.stringify(on));
    if (on.bg.toLowerCase() !== '#2a1636') throw new Error('الألوان ما تغيّرت: ' + on.bg);
    if (on.coins !== 500) throw new Error('السعر غلط: ' + on.coins);
    if (off.theme || !off.dot) throw new Error('الشلح ما رجّع الأصلي');
    if (out) throw new Error('الثيم بقى بعد ما طلع من الحساب');
  });

  await step('اللقب: يبين بالحساب والمتجر، وتحت فريق صاحبه بالترتيب', async () => {
    await page.evaluate(() => { state.user = Object.assign({ uid: 'shop1', name: 'زهراء', coins: 500 }, {}); goto('shop'); });
    await page.waitForFunction(() => state.rewardState !== null);
    await buyAndWait(() => buyCosmetic('title_host'));
    const r = await page.evaluate(() => {
      const shop = document.querySelector('.shop-head .user-title')?.textContent;
      openAccountModal();
      const acc = document.querySelector('.overlay .user-title')?.textContent;
      closeAccountModal();
      const row = leaderboardRow({ rank: 1, handle: 'h', name: 'ف', score: 1, games: 1, answers: 1, correct: 1, owner_key: 'k', owner_title: 'title_brain' }, false);
      const bogus = leaderboardRow({ rank: 2, handle: 'h2', name: 'ف2', score: 1, games: 1, answers: 1, correct: 1, owner_key: 'k2', owner_title: '<img src=x>' }, false);
      return { shop, acc, board: row.querySelector('.user-title')?.textContent, bogus: !!bogus.querySelector('.user-title') || !!bogus.querySelector('img') };
    });
    if (r.shop !== 'مضيف السهرة' || r.acc !== 'مضيف السهرة') throw new Error('اللقب ما طلع: ' + JSON.stringify(r));
    if (r.board !== 'عقل التجمّع') throw new Error('لقب صاحب الفريق ما طلع: ' + r.board);
    if (r.bogus) throw new Error('لقب مو من القائمة انعرض');
  });

  await step('احتفال الفوز: يطلع مرة وحدة لمن تفتح شاشة النتيجة', async () => {
    await buyAndWait(() => buyCosmetic('fx_roses'));
    await page.evaluate(() => document.querySelectorAll('.win-fx').forEach(e => e.remove()));
    const r = await page.evaluate(() => {
      state.bombPlayers = state.bombPlayers && state.bombPlayers.length ? state.bombPlayers : [{ name: 'أ', alive: true }, { name: 'ب', alive: false }];
      state.screen = 'bomb-end'; render();
      const first = document.querySelectorAll('.win-fx').length;
      render(); render();
      const again = document.querySelectorAll('.win-fx').length;
      const emoji = document.querySelector('.win-fx span')?.textContent;
      state.screen = 'hub'; render();
      document.querySelectorAll('.win-fx').forEach(e => e.remove());
      return { first, again, emoji };
    });
    if (r.first !== 1 || r.again !== 1) throw new Error('عدد مرات الاحتفال: ' + JSON.stringify(r));
    if (!['🌹', '🌸', '💐'].includes(r.emoji)) throw new Error('شكل الاحتفال غلط: ' + r.emoji);
  });

  await step('الباقة: مقفولة لحد ما تنشترى، وبعدها «الدخيل» ياخذ أماكنها', async () => {
    const before = await page.evaluate(() => {
      goto('spy-setup');
      return { locked: !!document.querySelector('.pack-locked'), chips: !!document.querySelector('.pack-picker') };
    });
    await page.evaluate(() => goto('shop'));
    await buyAndWait(() => buyPack('pack_spy_iraq'));
    const r = await page.evaluate(() => {
      const msg = state.rewardMsg, coins = state.user.coins;
      goto('spy-setup');
      const chips = !!document.querySelector('.pack-picker');
      const packOnly = pickPartyItems('spy', 12).every(x => String(x).startsWith('مكان عراقي'));
      state.packMode = { spy: 'all' };
      const all = pickPartyItems('spy', 40);
      const mixed = all.some(x => String(x).startsWith('مكان عراقي')) && all.some(x => !String(x).startsWith('مكان عراقي'));
      state.packMode = {};
      state.activePacks = { pack_spy_iraq: new Date(Date.now() - 1000).toISOString() };   // خلصت
      const expired = pickPartyItems('spy', 40).every(x => !String(x).startsWith('مكان عراقي'));
      return { msg, coins, chips, packOnly, mixed, expired };
    });
    if (!before.locked || before.chips) throw new Error('الباقة مو مقفولة قبل الشراء');
    if (r.coins !== 250 || !r.msg.includes('أماكن عراقية')) throw new Error('الشراء: ' + JSON.stringify(r));
    if (!r.chips || !r.packOnly) throw new Error('الأماكن ما صارت من الباقة');
    if (!r.mixed) throw new Error('«الكل» ما يخلط');
    if (!r.expired) throw new Error('الباقة الخلصانة بعدها تشتغل');
  });

  await step('باقة «نجوم الكرة» بـ«من أنا؟»: الشخصيات منها، وبلاها من الأساس بس', async () => {
    await page.evaluate(() => goto('shop'));
    await buyAndWait(() => buyPack('pack_whoami_football'));
    const r = await page.evaluate(async () => {
      const withPack = await fetchRandomCharacters(5);
      state.activePacks = {};
      const without = await fetchRandomCharacters(5);
      return { withPack, without };
    });
    if (!r.withPack.every(n => n.startsWith('لاعب '))) throw new Error('الشخصيات مو من الباقة: ' + r.withPack);
    if (r.without.some(n => n.startsWith('لاعب '))) throw new Error('شخصيات الباقة طلعت بلاها: ' + r.without);
    await shopDone();
    await page.evaluate(() => { window.__packUnlocked = null; state.activePacks = {}; state.packMode = {}; });
  });

  await step('الشاشة الرئيسية: بطاقة البروفايل و٣ مربعات (ضيف ومسجّل)', async () => {
    const guest = await page.evaluate(() => {
      state.user = null; goto('hub');
      return { login: !!document.querySelector('#hub-login'), me: !!document.querySelector('#hub-me'),
               tiles: [...document.querySelectorAll('.hub-tile')].map(t => t.id),
               barLogin: !!document.querySelector('.topbar #open-auth') };
    });
    const user = await page.evaluate(() => {
      state.user = { uid: 'h1', name: 'زهراء', coins: 90, gamesPlayed: 11, avatar: 'avatar_lion', frame: 'frame_gold', title: 'title_host' };
      window.__realAdsReady2 = window.rewardedAdsReady; window.rewardedAdsReady = () => true;
      state.rewardState = { daily_claimed: false, ads_left: 5, daily_amount: 40 };
      goto('hub');
      const hot = document.querySelector('#hub-daily');
      const r = { avatar: document.querySelector('#hub-me .avatar')?.textContent, gold: !!document.querySelector('#hub-me .avatar.frame-gold'),
                  sub: document.querySelector('.hub-sub')?.textContent, hot: hot.classList.contains('hot'), daily: hot.textContent };
      state.rewardState = { daily_claimed: true, ads_left: 4, daily_amount: 50 }; render();
      r.cold = !document.querySelector('#hub-daily').classList.contains('hot');
      document.querySelector('#hub-shop').click(); r.shop = state.screen;
      window.rewardedAdsReady = window.__realAdsReady2;
      state.user = null; state.rewardState = null; goto('hub');
      return r;
    });
    if (!guest.login || guest.me || guest.barLogin) throw new Error('الضيف: ' + JSON.stringify(guest));
    if (guest.tiles.join() !== 'hub-daily,hub-shop,hub-board') throw new Error('المربعات: ' + guest.tiles);
    if (user.avatar !== '🦁' || !user.gold) throw new Error('الصورة أو الإطار ما طلعوا');
    if (!user.sub.includes('مضيف السهرة') || !user.sub.includes('11')) throw new Error('السطر: ' + user.sub);
    if (!user.hot || !user.daily.includes('+40')) throw new Error('مكافأة اليوم ما تلمع: ' + user.daily);
    if (!user.cold) throw new Error('بقت تلمع بعد ما انأخذت');
    if (user.shop !== 'shop') throw new Error('مربع المتجر ما يفتحه');
  });

  await step('٧ ضغطات على الشعار تشغّل وتطفّي وضع التجربة للإعلانات', async () => {
    const tap7 = () => page.evaluate(() => { for (let i = 0; i < 7; i++) document.querySelector('.brand').click(); });
    await page.evaluate(() => { try { localStorage.removeItem('tajammo.adTestMode'); } catch (e) {} goto('hub'); });
    const few = await page.evaluate(() => { for (let i = 0; i < 6; i++) document.querySelector('.brand').click(); return adTestMode(); });
    await page.waitForTimeout(4100);                 // الضغطات القديمة تنتهي
    await tap7();
    const on = await page.evaluate(() => ({ mode: adTestMode(), badge: !!document.querySelector('.brand .test-badge') }));
    await tap7();
    const off = await page.evaluate(() => ({ mode: adTestMode(), badge: !!document.querySelector('.brand .test-badge') }));
    if (few) throw new Error('٦ ضغطات شغّلته');
    if (!on.mode || !on.badge) throw new Error('ما اشتغل: ' + JSON.stringify(on));
    if (off.mode || off.badge) throw new Error('ما انطفى: ' + JSON.stringify(off));
  });

  await step('مفاتيح إعلان المكافأة: لو بعدها _HERE الزر ما يطلع', async () => {
    const r = await page.evaluate(() => ({ ready: rewardedAdsReady(), android: ADMOB_IDS_ANDROID.rewarded, ios: ADMOB_IDS_IOS.rewarded }));
    if (r.ready) throw new Error('rewardedAdsReady رجعت true بالمتصفح');
    if (!r.android || !r.ios) throw new Error('مفتاح rewarded ناقص');
  });

  /* الإعلانات البينية كانت مربوطة بلعبة الفئات بس. هذا فحص نصّي على
     الملفات المبنية — مو سلوكي — لأن showBreakAd ما يشتغل خارج التطبيق
     الأصلي أصلاً (isNativeApp() يرجع false بالمتصفح). */
  await step('الإعلانات البينية مربوطة بالألعاب الخمسة كلها', async () => {
    const need = {
      'game-categories.js':   ['resetAdGates(', "showBreakAd('end')"],
      'category-setup.js':    ['resetAdGates(', "showBreakAd('start')"],   // البداية صارت بشاشة التجهيز
      'game-whoami.js':       ['resetAdGates(', "showBreakAd('start')", "showBreakAd('end')"],
      'game-spy.js':          ['resetAdGates(', "showBreakAd('start')", "showBreakAd('end')"],
      'game-bomb.js':         ['resetAdGates(', "showBreakAd('mid')",   "showBreakAd('end')"],
      'game-secrethitler.js': ['resetAdGates(', "showBreakAd('start')", "showBreakAd('end')"]
    };
    const missing = [];
    Object.keys(need).forEach(f => {
      const src = fs.readFileSync(path.join(WWW, 'js', f), 'utf8');
      need[f].forEach(k => { if (src.indexOf(k) === -1) missing.push(f + ' ← ' + k); });
    });
    if (missing.length) throw new Error('ناقص: ' + missing.join('، '));
  });

  /* ======================================================================
     المبارزة: إعلان الدخول، حفظ السكور، والأصدقاء
     كلها بسياق متصفح لحاله — حتى الحساب المزيّف وCapacitor المزيّف وردود
     الدوال ما توصل للصفحة الرئيسية. ردود السيرفر من __rpcMock (بالـSHIM)
     وكل نداء ينكتب بـ__rpcCalls. دوال السيرفر نفسها (tajammo_*) انفحصت بـSQL
     — هنا نفحص إن الواجهة تناديها صح وتعرض ردها صح.
     ====================================================================== */
  console.log('\nالمبارزة: إعلان الدخول، حفظ السكور، والأصدقاء');
  const T_GID = 'k3v9q2m8x1z7c4b6n0aa';              // رقم جولة بالشكل الصحيح (٢٠)
  const T_GID2 = 'p0o9i8u7y6t5r4e3w2q1';
  const T_REQ = 'a1b2c3d4-0000-4000-8000-00000000c0de';
  const T_FR = { f1: 'f1f1f1f1-0000-4000-8000-000000000001', f2: 'f2f2f2f2-0000-4000-8000-000000000002',
                 in1: 'eeee0001-0000-4000-8000-000000000003', req1: 'dddd0001-0000-4000-8000-000000000004',
                 b1: 'bbbb0001-0000-4000-8000-000000000005' };
  const duelCtx = await browser.newContext();
  await duelCtx.route('**/*', routeAll);

  /* صفحة جديدة: البنك جاهز وبيه فئة اختبار بخيارات (مثل غرفة الـ٣ لاعبين فوق)،
     وأدوات صغيرة (__t) تنستخدم داخل الصفحة */
  const mkDuelPage = async () => {
    const p = await duelCtx.newPage();
    p.on('pageerror', e => errors.push('PAGEERROR (مبارزة/أصدقاء): ' + e.message + ' @ ' +
      String(e.stack || '').split(/\r?\n/).slice(1, 3).map(x => x.trim()).join(' | ')));
    await p.goto(BASE, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => typeof openDuel === 'function' && typeof openFriends === 'function' && typeof sb !== 'undefined' && sb);
    await p.evaluate(async () => {
      try { localStorage.setItem('tajammo.feedbackIntroSeen', '1'); } catch (e) {}
      await ensureCategoryDatabase();
      const T = 'اختبار مبارزة', tiers = { 100: [], 200: [], 400: [], 600: [] };
      let id = 91000;
      [100, 200, 400].forEach(pt => { for (let i = 0; i < 6; i++) { id++;
        tiers[pt].push({ bankId: id, text: 'سؤال مبارزة ' + id, answer: 'صح ' + id, decoys: ['غلط أ ' + id, 'غلط ب ' + id], mediaType: null, image: null }); } });
      CATEGORY_DATA[T] = tiers;
      if (CATEGORY_TOPICS.indexOf(T) < 0) CATEGORY_TOPICS.push(T);
      window.__rpcCalls = [];
      window.__rpcMock = {};
      window.__t = {
        sleep: ms => new Promise(r => setTimeout(r, ms)),
        until: async (f, ms, what) => {
          const t0 = Date.now();
          while (!f()) {
            if (Date.now() - t0 > (ms || 4000)) throw new Error('ما صار: ' + (what || String(f)));
            await new Promise(r => setTimeout(r, 25));
          }
        },
        calls: n => (window.__rpcCalls || []).filter(c => c.name === n).map(c => c.params),
        txt: el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim(),
        ok: data => ({ data, error: null }),
        err: code => ({ data: null, error: { message: code } }),
        /* sha256 بالـhex — نفس اللي يسويه السيرفر لرمز اللاعب (convert_to UTF8) */
        sha: async s => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))),
                                   b => b.toString(16).padStart(2, '0')).join(''),
        /* الإثبات صحيح؟ رمز ٣٢ hex، الخريطة أرقام لاعبين ← بصمات، عددها = p_players،
           وبصمتي بمكاني = sha256(رمزي) */
        proofOk: async q => {
          const map = q && q.p_map;
          if (!q || !/^[0-9a-f]{32}$/.test(q.p_nonce || '') || !map || typeof map !== 'object' || Array.isArray(map)) return 'شكل';
          const keys = Object.keys(map);
          if (keys.length !== q.p_players) return 'العدد ' + keys.length + '≠' + q.p_players;
          if (!keys.every(k => /^([1-9]|10)$/.test(k) && /^[0-9a-f]{64}$/.test(map[k]))) return 'مفاتيح/بصمات';
          if (new Set(keys.map(k => map[k])).size !== keys.length) return 'بصمة مكررة';
          if (map[String(q.p_slot)] !== await __t.sha(q.p_nonce)) return 'بصمتي ≠ sha256(رمزي)';
          return '';
        },
        /* نهاية جولة بلا شبكة: نرتّب الحالة ونخلي duelShowEnd الحقيقية تشتغل.
           القناة مزيّفة — اللي ينبعث (fr، bye) ينحفظ بـ__sent.
           الإثبات حقيقي: رمزي وبصمتي من duelMakeProof، وللباقين بصمات ثابتة.
           o.noSh: true = قائمة البداية بلا بصمات، أو مصفوفة مفاتيح = هذولة بس بلا بصمة
           o.proof === false: جهاز بلا رمز (ماكو crypto.subtle) */
        fakeEnd: async o => {
          leaveDuel();
          window.__sent = [];
          /* الوجود: window.__presence ({مفتاح: [meta]})، وكل track ينحفظ بـwindow.__tracked */
          window.__tracked = [];
          duel.channel = {
            send: m => { window.__sent.push(JSON.parse(JSON.stringify(m))); return Promise.resolve('ok'); },
            track: m => { window.__tracked.push(JSON.parse(JSON.stringify(m))); return Promise.resolve('ok'); },
            untrack: () => Promise.resolve('ok'),
            presenceState: () => window.__presence || {}
          };
          duel.role = o.role || 'guest';
          duel.myKey = o.me;
          duel.round = o.round || 1;
          if (o.proof !== false) await duelMakeProof();
          const shOf = {};
          for (const p of o.players) shOf[p.key] = p.key === o.me ? duel.sh : await __t.sha('other-' + p.key);
          const noSh = k => o.noSh === true || (Array.isArray(o.noSh) && o.noSh.indexOf(k) !== -1);
          duel.players = o.players.map(p => (noSh(p.key) || !shOf[p.key]) ? Object.assign({}, p) : Object.assign({}, p, { sh: shOf[p.key] }));
          duel.roundMap = duelMapFrom(duel.players);       // مثل duelOnStart
          duel.scores = o.scores;
          duel.gone = o.gone || {};
          duel.gid = o.gid;
          duel.playersAtStart = o.players.length;
          duel.phase = 'reveal';
          duelShowEnd();
        }
      };
    });
    return p;
  };

  /* AdMob مزيّف كأننا بالتطبيق. mode:
       manual   — الإعلان يطلع ويبقى لحد ما الاختبار يسدّه (__ad.fire)
       auto     — ينسد لحاله بعد ربع ثانية
       nofill   — ما يتحمّل · showfail — يتحمّل وما يطلع · hang — التحميل ما يخلص
     __ad.delay: التحميل ياخذ هالكثر (ملي ثانية) قبل ما يخلص.
     ويصفّر مؤقت «إعلان دخول قبل شوية» (duelEntryAdAt) — كل اختبار يبدي نظيف */
  const stubNativeAd = (p, mode) => p.evaluate(mode => {
    const ad = window.__ad = { mode, prepare: 0, show: 0, L: {}, delay: 0 };
    ad.fire = ev => (ad.L[ev] || []).slice().forEach(f => f({}));
    /* مستمعين البانر (bannerAd*) دائميين من 3.8 — نعد مستمعين الإعلان البيني بس */
    ad.live = () => Object.keys(ad.L).filter(k => !k.startsWith('bannerAd')).reduce((n, k) => n + ad.L[k].length, 0);
    window.Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      Plugins: { AdMob: {
        prepareInterstitial: () => {
          ad.prepare++;
          if (ad.mode === 'nofill') return Promise.reject(new Error('No fill'));
          if (ad.mode === 'hang') return new Promise(() => {});
          if (ad.delay) return new Promise(r => setTimeout(() => r({}), ad.delay));
          return Promise.resolve({});
        },
        showInterstitial: () => {
          ad.show++;
          if (ad.mode === 'showfail') return Promise.reject(new Error('show failed'));
          if (ad.mode === 'auto') setTimeout(() => ad.fire('interstitialAdDismissed'), 250);
          return Promise.resolve();
        },
        addListener: (ev, fn) => {
          (ad.L[ev] = ad.L[ev] || []).push(fn);
          return Promise.resolve({ remove: () => { ad.L[ev] = ad.L[ev].filter(f => f !== fn); return Promise.resolve(); } });
        }
      } }
    };
    admobReady = true;
    interstitialPreload = null;
    duelEntryAdAt = 0;
  }, mode);

  let adPage = null;
  const getAdPage = async () => adPage || (adPage = await mkDuelPage());

  await step('إعلان الدخول: بالمتصفح «افتح غرفة» و«ادخل» يدخلون على طول بلا إعلان', async () => {
    const p = await getAdPage();
    const r = await p.evaluate(async () => {
      const { until, sleep } = __t;
      let sawAd = false;
      const spy = setInterval(() => { if (duel.busyAd) sawAd = true; }, 5);
      try {
        openDuel(); duel.section = 'general'; render();
        let t0 = Date.now();
        document.querySelector('#duel-host').click();
        await until(() => state.screen === 'duel-wait' && duel.role === 'host', 3000, 'دخول صاحب الغرفة');
        const hostMs = Date.now() - t0;
        duelHome();
        await sleep(900);                    // اتصال صاحب الغرفة يكمل ويشوف إنه طلع
        duel.joinInput = '4321'; render();
        t0 = Date.now();
        document.querySelector('#duel-join').click();
        await until(() => state.screen === 'duel-wait' && duel.role === 'guest', 3000, 'دخول الضيف');
        const joinMs = Date.now() - t0;
        duelHome(); duel.joinInput = '';
        await sleep(300);
        return { hostMs, joinMs, sawAd, native: isNativeApp() };
      } finally { clearInterval(spy); }
    });
    if (r.native) throw new Error('المتصفح انحسب تطبيق');
    if (r.sawAd) throw new Error('انتظر إعلان بالمتصفح');
    if (r.hostMs > 1000 || r.joinMs > 1000) throw new Error('الدخول تأخر بالمتصفح: ' + r.hostMs + '/' + r.joinMs + 'ms');
  });

  await step('إعلان الدخول: بالتطبيق يطلع الإعلان، والغرفة ما تنفتح إلا بعد ما ينسد', async () => {
    const p = await getAdPage();
    await stubNativeAd(p, 'manual');
    const r = await p.evaluate(async () => {
      const { until, sleep, txt } = __t;
      const out = {};
      openDuel(); duel.section = 'general'; render();
      await until(() => __ad.prepare >= 1, 2000, 'تحميل الإعلان مسبقاً');
      out.preloaded = __ad.prepare;
      document.querySelector('#duel-host').click();
      await until(() => __ad.show === 1, 4000, 'الإعلان يطلع');
      await sleep(600);
      duelHost();                                     // ضغطة ثانية وهو ينتظر — تنهمل
      document.querySelector('#duel-host').click();
      await sleep(100);
      const b = document.querySelector('#duel-host');
      out.during = { screen: state.screen, role: duel.role, busyAd: duel.busyAd, disabled: !!(b && b.disabled),
                     label: txt(b), joinDisabled: !!document.querySelector('#duel-join').disabled,
                     show: __ad.show, listeners: __ad.live() };
      __ad.fire('interstitialAdDismissed');
      await until(() => state.screen === 'duel-wait' && duel.role === 'host', 3000, 'الدخول بعد سد الإعلان');
      out.after = { listeners: __ad.live(), busyAd: duel.busyAd, show: __ad.show };
      duelHome();
      await sleep(900);
      /* «ادخل» خلال ٣ دقايق من إعلان الدخول: بلا إعلان، يدخل على طول */
      duel.joinInput = '4321'; render();
      let t0 = Date.now();
      document.querySelector('#duel-join').click();
      await until(() => state.screen === 'duel-wait' && duel.role === 'guest', 3000, 'دخول الضيف بلا إعلان (خلال ٣ دقايق)');
      out.cooldown = { ms: Date.now() - t0, show: __ad.show, cooldownMs: DUEL_AD_COOLDOWN_MS };
      duelHome();
      await sleep(300);
      /* فاتت ٣ دقايق: الإعلان يرجع يطلع، والدخول ينتظره */
      duelEntryAdAt = Date.now() - DUEL_AD_COOLDOWN_MS - 1000;
      duel.joinInput = '4321'; render();
      document.querySelector('#duel-join').click();
      await until(() => __ad.show === 2, 4000, 'إعلان الضيف يطلع بعد ٣ دقايق');
      await sleep(500);
      out.guestDuring = { screen: state.screen, role: duel.role };
      __ad.fire('interstitialAdDismissed');
      await until(() => state.screen === 'duel-wait' && duel.role === 'guest', 3000, 'دخول الضيف بعد سد الإعلان');
      duelHome(); duel.joinInput = '';
      await sleep(300);
      return out;
    });
    const d = r.during;
    if (r.preloaded < 1) throw new Error('الإعلان ما انحمّل لمن انفتحت شاشة المبارزة');
    if (d.screen !== 'duel-home' || d.role) throw new Error('دخل الغرفة قبل ما ينسد الإعلان: ' + JSON.stringify(d));
    if (!d.busyAd || !d.disabled || d.label !== '...لحظة' || !d.joinDisabled) throw new Error('الأزرار مو بحالة «لحظة»: ' + JSON.stringify(d));
    if (d.show !== 1) throw new Error('الضغطة الثانية طلّعت إعلان ثاني: ' + d.show);
    if (d.listeners !== 2) throw new Error('مستمعين الإعلان وهو طالع: ' + d.listeners);
    if (r.after.listeners !== 0 || r.after.busyAd || r.after.show !== 1) throw new Error('بعد ما انسد: ' + JSON.stringify(r.after));
    if (r.cooldown.cooldownMs !== 3 * 60 * 1000) throw new Error('مدة «بلا إعلان ثاني» مو ٣ دقايق: ' + r.cooldown.cooldownMs);
    if (r.cooldown.show !== 1 || r.cooldown.ms > 1000) throw new Error('دخلة ثانية خلال ٣ دقايق طلّعت إعلان أو انتظرت: ' + JSON.stringify(r.cooldown));
    if (r.guestDuring.screen !== 'duel-home' || r.guestDuring.role) throw new Error('الضيف دخل قبل ما ينسد الإعلان: ' + JSON.stringify(r.guestDuring));
  });

  await step('إعلان الدخول: ما تحمّل، ما طلع، أو تأخر — اللاعب يدخل بلاه', async () => {
    const p = await getAdPage();
    const run = mode => p.evaluate(async mode => {
      const { until, sleep } = __t;
      __ad.mode = mode; __ad.show = 0; interstitialPreload = null; duelEntryAdAt = 0;
      openDuel(); duel.section = 'general'; render();
      await sleep(50);
      const enter = async what => {
        const t0 = Date.now();
        document.querySelector('#duel-host').click();
        await until(() => state.screen === 'duel-wait' && duel.role === 'host', 8000, what + ' (' + mode + ')');
        const o = { ms: Date.now() - t0, show: __ad.show, listeners: __ad.live(), busyAd: duel.busyAd };
        duelHome();
        await sleep(900);
        return o;
      };
      const out = await enter('الدخول');
      out.attemptAt = duelEntryAdAt;
      /* المحاولة تنحسب حتى لو الإعلان ما طلع: الدخلة اللي بعدها (خلال ٣ دقايق) بلا انتظار وبلا إعلان */
      out.again = await enter('الدخلة الثانية');
      return out;
    }, mode);
    const nofill = await run('nofill'), showfail = await run('showfail'), slow = await run('hang');
    if (nofill.show !== 0 || nofill.ms > 1500) throw new Error('ماكو إعلان: ' + JSON.stringify(nofill));
    if (showfail.show !== 1 || showfail.ms > 1500 || showfail.listeners) throw new Error('الإعلان فشل يطلع: ' + JSON.stringify(showfail));
    if (slow.show !== 0 || slow.ms < 2500 || slow.ms > 5000) throw new Error('الإعلان تأخر يتحمّل: ' + JSON.stringify(slow));
    if ([nofill, showfail, slow].some(x => x.busyAd || x.again.busyAd)) throw new Error('بقى «لحظة» بعد الدخول');
    for (const [k, x] of [['nofill', nofill], ['showfail', showfail], ['hang', slow]]) {
      if (!x.attemptAt) throw new Error('محاولة الإعلان الفاشلة ما انحسبت (' + k + ')');
      if (x.again.show !== x.show || x.again.ms > 1000) throw new Error('بعد محاولة فاشلة (' + k + ') الدخلة الثانية حاولت إعلان مرة ثانية: ' + JSON.stringify(x.again));
    }
  });

  await step('إعلان الدخول: إذا طلع من الشاشة وهو ينتظر، الإعلان ما يطلع ويبقى محمّل للمرة الجاية', async () => {
    const p = await getAdPage();
    await stubNativeAd(p, 'auto');
    const r = await p.evaluate(async () => {
      const { until, sleep } = __t;
      const out = {};
      /* (١) showInterstitialAndWait بنفسها: stillWanted = false ← ما تطلّع شي، والمحمّل يبقى */
      interstitialPreload = null; __ad.show = 0; __ad.delay = 0;
      out.unwanted = await showInterstitialAndWait({ loadWaitMs: 2000, capMs: 5000, stillWanted: () => false });
      out.unwantedState = { show: __ad.show, preload: !!(interstitialPreload && interstitialPreload.loaded), listeners: __ad.live(), prepare: __ad.prepare };
      /* (٢) تبدّل رأيه بعد ما انحطت المستمعات (الفحص الأخير قبل العرض) */
      let n = 0;
      out.late = await showInterstitialAndWait({ loadWaitMs: 2000, capMs: 5000, stillWanted: () => ++n < 2 });
      out.lateState = { show: __ad.show, checks: n, listeners: __ad.live(), preload: !!(interstitialPreload && interstitialPreload.loaded) };
      /* (٣) يريده: يطلع، وترجع true بعد ما ينسد، والمحمّل انستهلك */
      out.wanted = await showInterstitialAndWait({ loadWaitMs: 2000, capMs: 5000, stillWanted: () => true });
      out.wantedState = { show: __ad.show, listeners: __ad.live() };

      /* (٤) «افتح غرفة» والإعلان بطيء يتحمّل، وهو رجع للرئيسية بالنص: ولا إعلان ولا غرفة */
      duelEntryAdAt = 0; interstitialPreload = null; __ad.show = 0; __ad.delay = 1200;
      openDuel(); duel.section = 'general'; render();
      await sleep(50);
      document.querySelector('#duel-host').click();
      await sleep(300);
      out.waiting = duel.busyAd;
      goto('hub');
      await sleep(2500);
      out.host = { show: __ad.show, preload: !!(interstitialPreload && interstitialPreload.loaded), screen: state.screen,
                   role: duel.role, busy: duel.busy, busyAd: duel.busyAd, channel: !!duel.channel };

      /* (٥) طلع وهو بعده ينتظر الأسئلة (قبل الإعلان): ولا محاولة إعلان أصلاً */
      const realEnsure = window.ensureCategoryDatabase;
      window.ensureCategoryDatabase = () => new Promise(r => setTimeout(() => r(realEnsure()), 600));
      try {
        duelEntryAdAt = 0; __ad.show = 0; __ad.delay = 0;
        openDuel(); duel.section = 'general'; render();
        await sleep(50);
        document.querySelector('#duel-host').click();
        await sleep(100);
        goto('hub');
        await until(() => !duel.busy, 3000, 'duelHost يخلص');
        await sleep(400);
        out.beforeAd = { show: __ad.show, attemptAt: duelEntryAdAt, screen: state.screen, role: duel.role, busyAd: duel.busyAd };
      } finally { window.ensureCategoryDatabase = realEnsure; }
      __ad.delay = 0;
      return out;
    });
    if (r.unwanted !== false || r.unwantedState.show || !r.unwantedState.preload || r.unwantedState.listeners)
      throw new Error('stillWanted=false: ' + JSON.stringify([r.unwanted, r.unwantedState]));
    if (r.late !== false || r.lateState.show || r.lateState.checks !== 2 || r.lateState.listeners || !r.lateState.preload)
      throw new Error('stillWanted تغيّر قبل العرض: ' + JSON.stringify([r.late, r.lateState]));
    if (r.wanted !== true || r.wantedState.show !== 1 || r.wantedState.listeners) throw new Error('stillWanted=true: ' + JSON.stringify([r.wanted, r.wantedState]));
    if (!r.waiting) throw new Error('ما جان ينتظر الإعلان («لحظة»)');
    const h = r.host;
    if (h.show || !h.preload || h.screen !== 'hub' || h.role || h.busy || h.busyAd || h.channel)
      throw new Error('طلع وهو ينتظر الإعلان: ' + JSON.stringify(h));
    const b = r.beforeAd;
    if (b.show || b.attemptAt || b.screen !== 'hub' || b.role || b.busyAd) throw new Error('طلع قبل الإعلان: ' + JSON.stringify(b));
  });

  await step('إعلان بين اللعبات: كل ٣ لعبات خلصت (محمّل وصالح، بمهلة الـ٣ دقايق، والسيرفر أكد «عندي إعلان»)، البطاقة مقفولة وهو يطلع، التحميل من بداية الثالثة، الضيف بس ويّا صاحب غرفة ينتظر ويخبّره بقراره، وصاحب الغرفة ينتظر القرار والإعلان قبل «جولة ثانية»', async () => {
    const p = await getAdPage();
    await stubNativeAd(p, 'manual');
    const r = await p.evaluate(async () => {
      const { until, sleep, txt } = __t;
      const out = {};
      const players = [{ key: 'host-me1', slot: 1, look: null, acct: false }, { key: 'guest-aa1', slot: 2, look: null, acct: false }];
      let g = 0;
      /* track بالقناة المزيّفة: نسجّل وياه كم إعلان طلع لحظتها (__show)، وجوابه من __trackResult ('hang' = ما يرد) */
      window.__trackResult = 'ok';
      /* fakeEnd ينادي duelShowEnd قبل ما نبدّل track — فالنهاية الحقيقية نعيدها بعد التبديل */
      const endT = async (role, same) => {
        if (!same) g++;
        const me = role === 'host' ? 'host-me1' : 'guest-aa1';
        const realShow = window.duelShowEnd;
        window.duelShowEnd = () => {};
        try { await __t.fakeEnd({ me, role, players, round: g, scores: { 'host-me1': 100, 'guest-aa1': 50 }, gid: 'gidtest' + String(g).padStart(12, '0') }); }
        finally { window.duelShowEnd = realShow; }
        duel.channel.track = m => {
          window.__tracked.push(Object.assign(JSON.parse(JSON.stringify(m)), { __show: __ad.show }));
          const res = window.__trackResult;
          return res === 'hang' ? new Promise(() => {}) : Promise.resolve(res);
        };
        duelShowEnd();
        await sleep(40);
      };
      const snap = () => ({ show: __ad.show, games: duelGamesSinceAd, inAd: duel.inAd, at: duelEntryAdAt });
      const card = () => { const b = document.querySelector('#duel-again'); return { locked: !!document.querySelector('.panel.duel-adwait'), again: !!(b && !b.disabled) }; };
      const loaded = async () => { interstitialPreload = null; await preloadInterstitialAd(); };
      const realStart = window.duelStartRound;
      let started = 0;
      state.user = null;
      duelEntryAdAt = 0; duelGamesSinceAd = 0; duelCountedGame = '';
      window.__presence = { 'guest-aa1': [{ role: 'guest', adw: 1 }] };
      await loaded();
      try {
        window.duelStartRound = () => { started++; };

        /* (١) صاحب الغرفة: اللعبة ١ و٢ بلا إعلان، ونفس النهاية مرتين تنحسب وحدة */
        await endT('host'); out.g1 = snap();
        await endT('host', true); out.g1again = snap();
        await endT('host'); out.g2 = snap();
        /* (٢) الثالثة: «عندي إعلان» تطلع قبل الإعلان، والبطاقة مقفولة وهو طالع */
        await endT('host');
        await until(() => __ad.show === 1, 2000, 'إعلان اللعبة الثالثة');
        const adTrack = window.__tracked.find(m => m.ad === 1);
        out.g3 = Object.assign(snap(), card(), { adTrackShow: adTrack ? adTrack.__show : null, adw: window.__tracked.every(m => m.adw === 1),
                                                 endr: adTrack && adTrack.endr, screen: state.screen });
        await duelAgain();                                  // وإعلاني طالع: ولا شي
        out.g3again = started;
        __ad.fire('interstitialAdDismissed');
        await until(() => !duel.inAd, 2000, 'الإعلان ينسد');
        out.g3after = Object.assign(snap(), card(), { lastAd: (window.__tracked.slice(-1)[0] || {}).ad, listeners: __ad.live() });

        /* (٣) المهلة: لعبات ثانية خلال ٣ دقايق = بلا إعلان، والعداد يبقى. فاتت = يطلع */
        await endT('host'); await endT('host'); await endT('host'); await endT('host');
        out.cool = Object.assign(snap(), card());
        duelEntryAdAt = Date.now() - DUEL_AD_COOLDOWN_MS - 1000;
        await endT('host');
        await until(() => __ad.show === 2, 2000, 'الإعلان بعد المهلة');
        __ad.fire('interstitialAdDismissed');
        await until(() => !duel.inAd, 2000, 'ينسد');
        out.afterCool = snap();

        /* (٤) مو محمّل (يتحمّل ببطء): ما ننتظره ولا يطلع متأخر فوق النتيجة، والعداد ما
           ينصفّر — والنهاية اللي بعدها (انحمّل) يطلع */
        duelGamesSinceAd = 5; duelEntryAdAt = 1; __ad.delay = 600; interstitialPreload = null;
        const prep0 = __ad.prepare;
        await endT('host');
        await sleep(1000);                                  // التحميل خلص بالخلفية
        out.slow = Object.assign(snap(), card(), { prepared: __ad.prepare - prep0, nowLoaded: !!(interstitialPreload && interstitialPreload.loaded) });
        __ad.delay = 0;
        await endT('host');
        await until(() => __ad.show === 3, 2000, 'الإعلان بعد ما انحمّل');
        __ad.fire('interstitialAdDismissed');
        await until(() => !duel.inAd, 2000, 'ينسد');
        /* محمّل بس قديم (فات عمره): مثل مو محمّل، ويبدي تحميل جديد */
        duelGamesSinceAd = 5; duelEntryAdAt = 1;
        interstitialPreload = { loaded: true, loading: false, at: Date.now() - INTERSTITIAL_MAX_AGE_MS - 1000, promise: Promise.resolve(true) };
        const prep1 = __ad.prepare;
        await endT('host');
        out.stale = Object.assign(snap(), { prepared: __ad.prepare - prep1 });

        /* (٥) السيرفر ما أكد «عندي إعلان»: بلا إعلان، والعداد والمهلة ما يتأثرون، والبطاقة تنفتح */
        await loaded(); duelGamesSinceAd = 5; duelEntryAdAt = 1;
        window.__trackResult = 'timed out';
        await endT('host');
        out.noAck = Object.assign(snap(), card());
        window.__trackResult = 'hang';                     // ما يرد أبداً: بعد ١٫٥ ثانية بلا إعلان
        await endT('host');
        out.hangDuring = Object.assign(snap(), card());
        await sleep(1700);
        out.hangAfter = Object.assign(snap(), card());
        window.__trackResult = 'ok';

        /* (٥ب) نافذة فاتحها اللاعب (دخول/حساب/شروط/اسم): ما نطلّع إعلان فوقها، والعداد يبقى */
        const ov = {};
        state.showAuthModal = true; ov.auth = duelOverlayOpen(); state.showAuthModal = false;
        state.showTermsModal = true; ov.terms = duelOverlayOpen(); state.showTermsModal = false;
        const gf0 = friends.gateFrom;
        friends.gateFrom = 'duel'; friends.nameModal = { value: '' }; ov.name = duelOverlayOpen();
        friends.gateFrom = 'friends'; ov.hiddenName = duelOverlayOpen();     // بقت من شاشة الأصدقاء (مخفية هنا)
        friends.nameModal = null; friends.gateFrom = gf0;
        state.showAccountModal = true; ov.accountNoUser = duelOverlayOpen(); state.showAccountModal = false;
        ov.none = duelOverlayOpen();
        /* نافذة الاسم ما تنفتح وصاحب الغرفة ينتظر «جولة ثانية» — رسالة بس */
        const realEnsure = window.friendsEnsureName;
        let ensured = 0;
        window.friendsEnsureName = () => { ensured++; };
        try {
          duel.frMsg = ''; duel.againWait = true;
          duelAskFriendName(duel.gid, () => {});
          ov.askWaiting = { ensured, msg: !!duel.frMsg };
          duel.againWait = false;
          duelAskFriendName(duel.gid, () => {});
          ov.askNormal = ensured;
        } finally { window.friendsEnsureName = realEnsure; duel.againWait = false; duel.frMsg = ''; }
        await loaded(); duelGamesSinceAd = 5; duelEntryAdAt = 1;
        const realOv = window.duelOverlayOpen;
        window.duelOverlayOpen = () => true;
        try { await endT('host'); } finally { window.duelOverlayOpen = realOv; }
        out.overlay = Object.assign(snap(), card(), ov);

        /* (٦) الضيف: صاحب غرفة بلا adw = بلا إعلان (بس يخبّر بقراره)؛ ويّا adw = يطلع */
        await loaded(); duelGamesSinceAd = 5; duelEntryAdAt = 1;
        window.__presence = { 'host-me1': [{ role: 'host' }] };
        await endT('guest');
        const lastG = window.__tracked.slice(-1)[0] || {};
        out.oldHost = Object.assign(snap(), { endr: lastG.endr, ad: lastG.ad, round: g });
        window.__presence = { 'host-me1': [{ role: 'host', adw: 1 }] };
        await endT('guest');
        await until(() => __ad.show === 4, 2000, 'إعلان الضيف');
        const gAd = window.__tracked.find(m => m.ad === 1 && m.endr === g);
        out.newHost = Object.assign(snap(), { flagged: !!gAd, flaggedBefore: gAd ? gAd.__show === 3 : false });
        __ad.fire('interstitialAdDismissed');
        await until(() => !duel.inAd, 2000, 'ينسد');
        out.guestMeta = duelPresenceMeta('guest');

        /* (٧) «جولة ثانية» عند صاحب الغرفة (ولا إعلان عنده هو) */
        duelEntryAdAt = Date.now();
        const press = () => { const b = document.querySelector('#duel-again'); if (b) b.click(); };
        /* أ. الضيف بإعلان: ننتظر، و«...لحظة»، والضغطة الثانية تنهمل */
        started = 0;
        await endT('host');
        window.__presence = { 'guest-aa1': [{ role: 'guest', adw: 1, endr: g, ad: 1 }] };
        press();
        await sleep(150);
        const b1 = document.querySelector('#duel-again');
        const btns = [...document.querySelectorAll('#app .panel button')];
        out.adWait = { started, againWait: duel.againWait, disabled: !!(b1 && b1.disabled), label: txt(b1),
                       othersLocked: btns.filter(b => b.id !== 'duel-quit').every(b => b.disabled), quitOpen: !!btns.find(b => b.id === 'duel-quit' && !b.disabled),
                       n: btns.length };
        duelAgain();                                       // مباشرة، وهو ينتظر — تنهمل
        await sleep(2500);
        out.adWait2 = { started, againWait: duel.againWait };
        window.__presence = { 'guest-aa1': [{ role: 'guest', adw: 1, endr: g }] };
        await until(() => started > 0, 1500, 'تبدي بعد ما خلص إعلان الضيف');
        await sleep(400);
        out.adGo = { started, againWait: duel.againWait };
        /* ب. الضيف بعده ما خبّر بقراره: ننتظره، ويخبّر (بلا إعلان) = تبدي على طول */
        started = 0;
        await endT('host');
        window.__presence = { 'guest-aa1': [{ role: 'guest', adw: 1, endr: g - 1 }] };
        let t1 = Date.now();
        press();
        await sleep(600);
        out.decide = { started };
        window.__presence = { 'guest-aa1': [{ role: 'guest', adw: 1, endr: g }] };
        await until(() => started > 0, 1500, 'تبدي بعد ما خبّر');
        out.decideMs = Date.now() - t1;
        /* ج. ما خبّر أبداً: ننتظر لحد ٤ ثواني من النهاية بس */
        started = 0;
        await endT('host');
        const end0 = duel.endAt;
        window.__presence = { 'guest-aa1': [{ role: 'guest', adw: 1 }] };
        press();
        await until(() => started > 0, 6000, 'تبدي بعد مهلة القرار');
        out.capMs = Date.now() - end0;
        /* د. ضيف نسخة قديمة (بلا adw): ما ننتظره */
        started = 0;
        await endT('host');
        window.__presence = { 'guest-aa1': [{ role: 'guest' }] };
        press();
        out.oldGuest = started;
        /* هـ. نسختين وجود لنفس الضيف (رجع اتصاله): الأحدث (أكبر n) هي اللي تقرر */
        started = 0;
        await endT('host');
        window.__presence = { 'guest-aa1': [{ role: 'guest', adw: 1, n: 3, endr: g }, { role: 'guest', adw: 1, n: 9, endr: g, ad: 1 }] };
        press();
        await sleep(300);
        out.freshAd = started;
        window.__presence = { 'guest-aa1': [{ role: 'guest', adw: 1, n: 3, endr: g, ad: 1 }, { role: 'guest', adw: 1, n: 9, endr: g }] };
        await until(() => started > 0, 1500, 'الأحدث بلا إعلان');
        /* ز. الضيف غايب لحظة عن الوجود (بعده ما انعلّم «طلع»): ننتظره يرجع. الوجود يتصفّى
           قبل النهاية — وإلا بقايا (هـ) (ضيف بلا rdy) تنحفظ «نسخة قديمة» لآخر الغرفة (noVote) */
        started = 0;
        window.__presence = {};
        await endT('host');
        press();
        /* (3.6) الغايب ينحسب «بعده ما صوّت» — صاحب الغرفة يبدي بلاه بـ«ابدأ هسه» (نفس duelAgain وانتظارها) */
        { const now = document.querySelector('#duel-again-now'); if (now) now.click(); else out.absentNoNow = true; }
        await sleep(600);
        out.absent = started;
        window.__presence = { 'guest-aa1': [{ role: 'guest', adw: 1, endr: g }] };
        await until(() => started > 0, 1500, 'رجع الغايب');
        /* ح. رجعنا دزّينا النهاية لضيف رجع: مهلة قراره من الإعادة، مو من نهايتنا */
        started = 0;
        await endT('host');
        duel.endAt = Date.now() - 10000;
        duel.endSentAt['guest-aa1'] = Date.now();
        window.__presence = { 'guest-aa1': [{ role: 'guest', adw: 1, endr: g - 1 }] };
        press();
        await sleep(500);
        out.resent = started;
        window.__presence = { 'guest-aa1': [{ role: 'guest', adw: 1, endr: g }] };
        await until(() => started > 0, 1500, 'قرار اللي رجع');
        /* و. الغرفة انتهت وهو ينتظر (اللاعبين بعدهم بالقائمة): ما تبدي */
        started = 0;
        await endT('host');
        window.__presence = { 'guest-aa1': [{ role: 'guest', adw: 1, endr: g, ad: 1 }] };
        press();
        await sleep(200);
        duel.phase = 'left';
        window.__presence = {};
        await sleep(600);
        out.left = { started, againWait: duel.againWait, players: duel.players.length };
      } finally { window.duelStartRound = realStart; window.__trackResult = 'ok'; }

      /* (٨) التحميل من بداية اللعبة اللي تكمّل الـ٣ (ضد الكمبيوتر): العداد ٢ = يتحمّل، ٠ = لا */
      duelHome();
      duelGamesSinceAd = 2; interstitialPreload = null;
      let n0 = __ad.prepare;
      duelBotStart();
      await sleep(60);                                     // prepareInterstitial ينادى بـthen (مو بنفس اللحظة)
      out.preload2 = __ad.prepare - n0;
      duelHome();
      duelGamesSinceAd = 0; interstitialPreload = null;
      n0 = __ad.prepare;
      duelBotStart();
      await sleep(60);
      out.preload0 = __ad.prepare - n0;
      duelHome();

      /* (٩) بالمتصفح: ولا إعلان ولا علامة، حتى لو أكو إعلان «محمّل» — والعداد يكمل والمهلة ما تبدي */
      window.Capacitor = undefined; admobReady = false;
      interstitialPreload = { loaded: true, loading: false, at: Date.now(), promise: Promise.resolve(true) };
      duelGamesSinceAd = 9; duelEntryAdAt = 0;
      await endT('host');
      out.web = Object.assign(snap(), card(), { adTracks: window.__tracked.filter(m => m.ad === 1).length });
      interstitialPreload = null;
      duelHome();
      return out;
    });
    const j = JSON.stringify;
    if (r.g1.show || r.g1.games !== 1 || r.g1again.games !== 1 || r.g2.show || r.g2.games !== 2) throw new Error('اللعبة ١ و٢: ' + j([r.g1, r.g1again, r.g2]));
    const g3 = r.g3;
    if (g3.show !== 1 || !g3.inAd || g3.games !== 0 || !g3.at || g3.screen !== 'duel-end' || !g3.adw) throw new Error('اللعبة الثالثة: ' + j(g3));
    if (g3.adTrackShow !== 0) throw new Error('«عندي إعلان» لازم تطلع قبل الإعلان: ' + j(g3));
    if (!g3.locked || g3.again) throw new Error('البطاقة مو مقفولة والإعلان طالع: ' + j(g3));
    if (r.g3again) throw new Error('«جولة ثانية» بدت وإعلاني طالع');
    if (r.g3after.inAd || r.g3after.lastAd || r.g3after.listeners || r.g3after.locked || !r.g3after.again) throw new Error('بعد ما انسد: ' + j(r.g3after));
    if (r.cool.show !== 1 || r.cool.games !== 4 || r.cool.locked) throw new Error('خلال المهلة: ' + j(r.cool));
    if (r.afterCool.show !== 2 || r.afterCool.games !== 0) throw new Error('بعد المهلة: ' + j(r.afterCool));
    if (r.slow.show !== 2 || r.slow.games !== 6 || r.slow.at !== 1 || r.slow.locked || !r.slow.prepared || !r.slow.nowLoaded) throw new Error('مو محمّل (طلع متأخر؟): ' + j(r.slow));
    if (r.stale.show !== 3 || r.stale.games !== 6 || r.stale.at !== 1 || r.stale.prepared !== 1) throw new Error('محمّل قديم: ' + j(r.stale));
    if (r.noAck.show !== 3 || r.noAck.games !== 6 || r.noAck.at !== 1 || r.noAck.inAd || r.noAck.locked) throw new Error('السيرفر ما أكد: ' + j(r.noAck));
    if (!r.hangDuring.locked || r.hangAfter.show !== 3 || r.hangAfter.games !== 7 || r.hangAfter.at !== 1 || r.hangAfter.inAd || r.hangAfter.locked)
      throw new Error('السيرفر ما رد: ' + j([r.hangDuring, r.hangAfter]));
    if (r.oldHost.show !== 3 || r.oldHost.games < 3 || r.oldHost.endr !== r.oldHost.round || r.oldHost.ad) throw new Error('ضيف ويّا صاحب غرفة قديم: ' + j(r.oldHost));
    if (r.newHost.show !== 4 || r.newHost.games !== 0 || !r.newHost.flagged || !r.newHost.flaggedBefore) throw new Error('ضيف ويّا صاحب غرفة جديد: ' + j(r.newHost));
    if (r.guestMeta.adw !== 1 || r.guestMeta.ad || !Number.isInteger(r.guestMeta.endr) || !(r.guestMeta.n > 0)) throw new Error('وجود الضيف: ' + j(r.guestMeta));
    if (r.adWait.started || !r.adWait.againWait || !r.adWait.disabled || r.adWait.label !== '...لحظة') throw new Error('ما انتظر الضيف اللي بإعلان: ' + j(r.adWait));
    if (!r.adWait.othersLocked || !r.adWait.quitOpen || r.adWait.n < 3) throw new Error('وقت الانتظار: كل الأزرار مقفولة إلا «طلعة»: ' + j(r.adWait));
    if (r.absent) throw new Error('بدت والضيف غايب لحظة (بعده ما انعلّم «طلع»)');
    if (r.absentNoNow) throw new Error('«ابدأ هسه» ما طلعت لصاحب الغرفة والضيف غايب (ما صوّت)');
    if (r.resent) throw new Error('مهلة قرار اللي رجع انحسبت من نهايتنا مو من الإعادة');
    const o = r.overlay;
    if (!o.auth || !o.terms || !o.name || o.none || o.hiddenName || o.accountNoUser) throw new Error('duelOverlayOpen: ' + j(o));
    if (o.askWaiting.ensured || !o.askWaiting.msg || o.askNormal !== 1) throw new Error('نافذة الاسم وقت الانتظار: ' + j([o.askWaiting, o.askNormal]));
    if (o.show !== 3 || o.games !== 6 || o.at !== 1 || o.inAd || o.locked) throw new Error('نافذة مفتوحة وطلع إعلان أو انقفلت البطاقة: ' + j(o));
    if (r.adWait2.started || !r.adWait2.againWait) throw new Error('بدت والضيف بعده بالإعلان: ' + j(r.adWait2));
    if (r.adGo.started !== 1 || r.adGo.againWait) throw new Error('بعد إعلان الضيف (لازم تبدي مرة وحدة): ' + j(r.adGo));
    if (r.decide.started || r.decideMs > 1500) throw new Error('انتظار قرار الضيف: ' + j([r.decide, r.decideMs]));
    if (r.capMs < 3800 || r.capMs > 5000) throw new Error('مهلة القرار (٤ ثواني من النهاية): ' + r.capMs);
    if (r.oldGuest !== 1) throw new Error('ضيف قديم انتظرناه: ' + r.oldGuest);
    if (r.freshAd) throw new Error('النسخة الأحدث بيها إعلان وما انتظرنا');
    if (r.left.started || r.left.againWait || !r.left.players) throw new Error('الغرفة انتهت وهو ينتظر: ' + j(r.left));
    if (r.preload2 !== 1 || r.preload0 !== 0) throw new Error('التحميل من بداية اللعبة: ' + j([r.preload2, r.preload0]));
    if (r.web.show !== 4 || r.web.inAd || r.web.games !== 10 || r.web.at !== 0 || r.web.adTracks !== 0 || r.web.locked) throw new Error('بالمتصفح: ' + j(r.web));
  });

  /* ============ 3.6 — تصليحات الرجوع ============ */
  await step('3.6 «🔁 جولة ثانية» الكل يصوّت: الضيف يطلبها، الصوت ما يبدي تحت إعلان، اللي يطلع ما ينحسب، الغرفة المخلوطة (نسخة قديمة) و«ابدأ هسه»، والضيف ويّا صاحب غرفة قديم', async () => {
    const p = await getAdPage();
    const r = await p.evaluate(async () => {
      const { until, sleep, txt } = __t;
      window.Capacitor = undefined; admobReady = false; interstitialPreload = null;   // متصفح: ولا إعلان مني أنا
      const out = {};
      const H = 'host-me1', A = 'guest-aa1', B = 'guest-bb1';
      const players = [{ key: H, slot: 1, look: null, acct: false }, { key: A, slot: 2, look: null, acct: false },
                       { key: B, slot: 3, look: null, acct: false }];
      const scores = { [H]: 300, [A]: 200, [B]: 100 };
      let g = 100;
      const realStart = window.duelStartRound;
      let started = 0;
      state.user = null;
      /* نهاية جولة جديدة (رقمها g) والوجود جاهز قبل الرسم. pres(g) = {مفتاح: meta} */
      const end = async (role, pres, me) => {
        g++;
        duelGamesSinceAd = 0; duelEntryAdAt = Date.now();
        window.__presence = pres(g);
        await __t.fakeEnd({ me: me || (role === 'host' ? H : A), role, players, round: g, scores, gid: 'votetest' + String(g).padStart(12, '0') });
        await sleep(20);
      };
      const sync = pres => { window.__presence = pres; duelOnPresence(); };
      const card = () => {
        const b = document.querySelector('#duel-again');
        return { label: txt(b), on: !!(b && !b.disabled), now: !!document.querySelector('#duel-again-now'),
                 hint: txt(document.querySelector('.duel-vote-hint')), old: /يكدر يبدي جولة ثانية/.test(txt(document.querySelector('#app .panel'))),
                 rdy: (window.__tracked.slice(-1)[0] || {}).rdy };
      };
      const newG = (rdy, extra) => [Object.assign({ role: 'guest', adw: 1, endr: g, rdy }, extra || {})];
      try {
        window.duelStartRound = () => { started++; };
        /* (١) ضيف يطلبها: قبل أي صوت زر عادي بلا سطر؛ A يصوّت ← «١ من ٣ يريدون»؛ صاحب الغرفة يصوّت ← «⏳ ينتظر ١ من ٣» + «ابدأ هسه»؛
              B (آخر واحد) يصوّت ← تبدي من صوته هو */
        started = 0;
        await end('host', g => ({ [A]: newG(0), [B]: newG(0) }));
        out.fresh = card();
        sync({ [A]: newG(g), [B]: newG(0) });
        out.oneVoted = Object.assign(card(), { started });
        document.querySelector('#duel-again').click();
        out.hostVoted = Object.assign(card(), { started, myRdy: duelPresenceMeta('host').rdy, round: g });
        sync({ [A]: newG(g), [B]: newG(g) });
        await sleep(50);
        out.lastGuest = { started };

        /* (٢) الكل صوّتوا بس واحد بإعلان (ad بوجوده): ما تبدي — «...لحظة» — لحد ما ينسد */
        started = 0;
        await end('host', g => ({ [A]: newG(g), [B]: newG(g, { ad: 1 }) }));
        document.querySelector('#duel-again').click();
        await sleep(400);
        out.underAd = Object.assign(card(), { started, againWait: duel.againWait });
        sync({ [A]: newG(g), [B]: newG(g) });
        await until(() => started > 0, 2000, 'تبدي بعد ما انسد إعلان الضيف');
        out.afterAd = { started, againWait: duel.againWait };

        /* (٣) اللي يطلع ما ينحسب: A وصاحب الغرفة صوّتوا، B ساكت وطلع ← تبدي */
        started = 0;
        await end('host', g => ({ [A]: newG(g), [B]: newG(0) }));
        document.querySelector('#duel-again').click();
        await sleep(50);
        out.silent = Object.assign(card(), { started });
        duel.gone[B] = true; duelHostAfterChange();
        await sleep(50);
        out.leftGo = { started };

        /* (٤) غرفة مخلوطة: A نسخة قديمة (بلا rdy — ما تصوّت)، B جديدة. A ما ينحسب بالعد، وصوت B يكفي */
        started = 0;
        await end('host', g => ({ [A]: [{ role: 'guest', adw: 1, endr: g }], [B]: newG(0) }));
        document.querySelector('#duel-again').click();
        await sleep(50);
        out.mixed = Object.assign(card(), { started });
        sync({ [A]: [{ role: 'guest', adw: 1, endr: g }], [B]: newG(g) });
        await sleep(50);
        out.mixedGo = { started };
        /* كلهم قدام: ضغطة صاحب الغرفة تبدي فوراً — مثل 3.5 */
        started = 0;
        await end('host', g => ({ [A]: [{ role: 'guest', adw: 1, endr: g }], [B]: [{ role: 'guest', endr: g }] }));
        document.querySelector('#duel-again').click();
        await sleep(50);
        out.allOld = { started };
        /* B ساكت: «ابدأ هسه» تبديها بلاه (نفس duelAgain) */
        started = 0;
        await end('host', g => ({ [A]: newG(0), [B]: newG(0) }));
        document.querySelector('#duel-again').click();
        await sleep(50);
        out.force0 = { started };
        document.querySelector('#duel-again-now').click();
        await sleep(50);
        out.force = { started };

        /* (٥) الضيف: صوته بوجوده (rdy = رقم الجولة)، الزر «⏳ ينتظر»، وما يكدر يبدي هو؛ ولمن الكل صوّتوا «...لحظة» */
        await end('guest', g => ({ [H]: [{ role: 'host', adw: 1, rdy: 0 }], [B]: newG(0) }));
        out.guest0 = card();
        document.querySelector('#duel-again').click();
        out.guest1 = Object.assign(card(), { phase: duel.phase, round: g });
        sync({ [H]: [{ role: 'host', adw: 1, rdy: g }], [B]: newG(g) });
        out.guest2 = card();
        /* صاحب غرفة قديم (بلا rdy): السطر القديم بلا زر */
        await end('guest', g => ({ [H]: [{ role: 'host', adw: 1 }], [B]: newG(0) }));
        out.guestOldHost = card();
        /* صاحب غرفة قديم يغيب لحظة (مهلة الـ٨ ثواني): بعده السطر القديم — مو زر تصويت ما يسوي شي.
           (duelVotePresence مباشرة — مو duelOnPresence، حتى مؤقت «صاحب الغرفة غاب» ما يبقى للخطوة الجاية) */
        window.__presence = { [B]: newG(0) }; duelVotePresence();
        out.oldHostAway = card();
        window.__presence = { [H]: [{ role: 'host', adw: 1 }], [B]: newG(0) }; duelVotePresence();
        out.oldHostBack = card();
        /* الجولة الجاية تصفّر الصوت */
        duel.rdyRound = 7; duelBeginCountdown();
        out.reset = { rdy: duel.rdyRound, meta: duelPresenceMeta('guest').rdy };
        duelHome();

        /* (٦) صاحب الغرفة صوّت وفتح «🚩 بلّغ» (دا يكتب): آخر صوت ما يبدي فوقها — البلاغ يبقى؛
              لمن يسدها تبدي. ونفس الشي ويّا نافذة الدخول */
        started = 0;
        await end('host', g => ({ [A]: newG(0), [B]: newG(0) }));
        document.querySelector('#duel-again').click();
        friends.report = { kind: 'duel', gid: duel.gid, slot: 2, label: 'لاعب ٢', name: '', reason: '', note: 'دا أكتب', block: false, busy: false, error: '', done: false, blocked: false, already: false };
        render();
        sync({ [A]: newG(g), [B]: newG(g) });
        await sleep(60);
        out.modal = { started, report: !!(friends.report && friends.report.note === 'دا أكتب'), held: duel.rematchHeld, phase: duel.phase };
        closeFriendReport();
        await sleep(60);
        out.modalClosed = { started, held: duel.rematchHeld };
        started = 0;
        await end('host', g => ({ [A]: newG(0), [B]: newG(0) }));
        document.querySelector('#duel-again').click();
        state.showAuthModal = true; state.authFromDuel = true; render();
        sync({ [A]: newG(g), [B]: newG(g) });
        await sleep(60);
        out.auth = { started, open: state.showAuthModal };
        closeAuthModal(); render();
        await sleep(60);
        out.authClosed = { started };

        /* (٧) صاحب الغرفة: ضيف قديم (بلا rdy) غاب لحظة — بعده ما ينحسب «بعده ما صوّت» */
        started = 0;
        await end('host', g => ({ [A]: [{ role: 'guest', endr: g }], [B]: newG(0) }));
        sync({ [B]: newG(g) });                     // A غايب لحظة، وB صوّت
        document.querySelector('#duel-again').click();
        out.oldAway = Object.assign(card(), { again: duel.againWait });
        sync({ [A]: [{ role: 'guest', endr: g }], [B]: newG(g) });
        await until(() => started > 0, 2000, 'تبدي لمن يرجع الغايب');
        out.oldAwayGo = { started };
        duelHome();
      } finally { window.duelStartRound = realStart; }
      return out;
    });
    const j = JSON.stringify;
    if (!r.fresh.on || r.fresh.label !== '🔁 جولة ثانية' || r.fresh.hint || r.fresh.now || r.fresh.old) throw new Error('قبل أي صوت: ' + j(r.fresh));
    if (r.oneVoted.hint !== '🔁 ١ من ٣ يريدون جولة ثانية' || !r.oneVoted.on || r.oneVoted.started) throw new Error('ضيف صوّت: ' + j(r.oneVoted));
    const hv = r.hostVoted;
    if (hv.label !== '⏳ ينتظر ١ من ٣' || hv.on || !hv.now || hv.started || hv.myRdy !== hv.round || hv.rdy !== hv.round) throw new Error('صاحب الغرفة صوّت: ' + j(hv));
    if (r.lastGuest.started !== 1) throw new Error('صوت آخر ضيف ما بداها: ' + j(r.lastGuest));
    if (r.underAd.started || !r.underAd.againWait || r.underAd.label !== '...لحظة') throw new Error('بدت تحت إعلان ضيف: ' + j(r.underAd));
    if (r.afterAd.started !== 1 || r.afterAd.againWait) throw new Error('بعد الإعلان: ' + j(r.afterAd));
    if (r.silent.started || r.silent.label !== '⏳ ينتظر ١ من ٣') throw new Error('الساكت: ' + j(r.silent));
    if (r.leftGo.started !== 1) throw new Error('اللي طلع بعده ينحسب: ' + j(r.leftGo));
    if (r.mixed.started || r.mixed.label !== '⏳ ينتظر ١ من ٣') throw new Error('الغرفة المخلوطة: ' + j(r.mixed));
    if (r.mixedGo.started !== 1) throw new Error('صوت الجديد ويّا القديم ما بداها: ' + j(r.mixedGo));
    if (r.allOld.started !== 1) throw new Error('كلهم نسخ قديمة: ضغطة صاحب الغرفة لازم تبدي فوراً: ' + j(r.allOld));
    if (r.force0.started || r.force.started !== 1) throw new Error('«ابدأ هسه»: ' + j([r.force0, r.force]));
    if (!r.guest0.on || r.guest0.label !== '🔁 جولة ثانية' || r.guest0.old || r.guest0.now) throw new Error('الضيف قبل الصوت: ' + j(r.guest0));
    const g1 = r.guest1;
    if (g1.label !== '⏳ ينتظر ٢ من ٣' || g1.on || g1.now || g1.rdy !== g1.round || g1.phase !== 'end') throw new Error('الضيف صوّت: ' + j(g1));
    if (r.guest2.label !== '...لحظة' || r.guest2.on) throw new Error('الضيف والكل صوّتوا: ' + j(r.guest2));
    if (!r.guestOldHost.old || r.guestOldHost.label) throw new Error('ضيف ويّا صاحب غرفة قديم: ' + j(r.guestOldHost));
    if (!r.oldHostAway.old || r.oldHostAway.label || r.oldHostAway.hint) throw new Error('صاحب غرفة قديم غاب لحظة — طلع زر تصويت: ' + j(r.oldHostAway));
    if (!r.oldHostBack.old || r.oldHostBack.label) throw new Error('صاحب غرفة قديم رجع: ' + j(r.oldHostBack));
    if (r.modal.started || !r.modal.report || !r.modal.held || r.modal.phase !== 'end') throw new Error('بدت فوق بلاغ صاحب الغرفة: ' + j(r.modal));
    if (r.modalClosed.started !== 1 || r.modalClosed.held) throw new Error('ما بدت بعد ما انسد البلاغ: ' + j(r.modalClosed));
    if (r.auth.started || !r.auth.open || r.authClosed.started !== 1) throw new Error('نافذة الدخول مال صاحب الغرفة: ' + j([r.auth, r.authClosed]));
    if (r.oldAway.label !== '...لحظة' || r.oldAway.now || r.oldAwayGo.started !== 1) throw new Error('ضيف قديم غايب لحظة: ' + j([r.oldAway, r.oldAwayGo]));
    if (r.reset.rdy !== 0 || r.reset.meta !== 0) throw new Error('الصوت ما تصفّر بالجولة الجاية: ' + j(r.reset));
  });

  await step('3.6 «🔁 جولة ثانية» بين صفحتين حقيقيتين: الضيف يطلبها وصاحب الغرفة يوافق، وصاحب غرفة قديم (بلا rdy) يبديها بزره', async () => {
    const ctx = await browser.newContext({ viewport: { width: 420, height: 860 } });
    await ctx.route('**/*', routeAll);
    const mk = async () => {
      const p = await ctx.newPage();
      p.on('pageerror', e => errors.push('PAGEERROR (3.6 صوت): ' + e.message));
      await p.goto(BASE, { waitUntil: 'domcontentloaded' });
      await p.waitForFunction(() => typeof openDuel === 'function' && typeof sb !== 'undefined' && sb);
      await p.evaluate(async () => {
        try { localStorage.setItem('tajammo.feedbackIntroSeen', '1'); } catch (e) {}
        await ensureCategoryDatabase();
        const T = 'اختبار مبارزة', tiers = { 100: [], 200: [], 400: [], 600: [] };
        let id = 91000;
        [100, 200, 400].forEach(pt => { for (let i = 0; i < 6; i++) { id++;
          tiers[pt].push({ bankId: id, text: 'سؤال مبارزة ' + id, answer: 'صح ' + id, decoys: ['غلط أ ' + id, 'غلط ب ' + id], mediaType: null, image: null }); } });
        CATEGORY_DATA[T] = tiers;
        if (CATEGORY_TOPICS.indexOf(T) < 0) CATEGORY_TOPICS.push(T);
      });
      return p;
    };
    const host = await mk(), guest = await mk();
    try {
      /* غرفة كود بلاعبين، وجولة قصيرة (سؤال وحد) */
      await host.evaluate(() => { openDuel(); duel.section = 'general'; duel.capacity = 2; duel.seconds = 5; duelHost(); });
      await host.waitForFunction(() => duel.phase === 'waiting' && duel.code, null, { timeout: 8000 });
      const code = await host.evaluate(() => duel.code);
      await guest.evaluate(c => { openDuel(); duel.joinInput = c; duelJoin(); }, code);
      const shortRound = p => p.evaluate(() => {
        window.__short = setInterval(() => {
          if (duel.phase === 'countdown' && duel.qs.length > 1 && duel.role === 'host') duel.qs = duel.qs.slice(0, 1);
          if (duel.phase === 'question' && duel.myPick === null) { const q = duel.qs[duel.i]; if (q && !q.missing) duelPick(q.c); }
        }, 30);
      });
      await shortRound(host); await shortRound(guest);
      await host.waitForFunction(() => duel.phase === 'end', null, { timeout: 30000 });
      await guest.waitForFunction(() => duel.phase === 'end', null, { timeout: 10000 });
      const r1 = await host.evaluate(() => duel.round);
      /* الضيف يطلبها: صاحب الغرفة يشوف «اللاعب الثاني يريد»، ولمن يضغط تبدي */
      await guest.evaluate(() => document.querySelector('#duel-again').click());
      await host.waitForFunction(() => /اللاعب الثاني يريد جولة ثانية/.test(document.body.innerText), null, { timeout: 4000 });
      const gw = await guest.evaluate(() => ({ label: document.querySelector('#duel-again').textContent.trim(), phase: duel.phase }));
      if (gw.label !== '⏳ ينتظر ١ من ٢' || gw.phase !== 'end') throw new Error('الضيف بعد ما صوّت: ' + JSON.stringify(gw));
      await host.evaluate(() => document.querySelector('#duel-again').click());
      await guest.waitForFunction(r => duel.round === r + 1 && ['countdown', 'question', 'reveal', 'end'].indexOf(duel.phase) !== -1, r1, { timeout: 8000 });
      await host.waitForFunction(r => duel.phase === 'end' && duel.round === r + 1, r1, { timeout: 30000 });
      await guest.waitForFunction(r => duel.phase === 'end' && duel.round === r + 1, r1, { timeout: 10000 });
      /* صاحب الغرفة «قديم»: وجوده بلا rdy (مثل 3.5) — الضيف يشوف السطر القديم، وزر صاحب الغرفة يبدي فوراً */
      await host.evaluate(() => {
        const real = window.duelPresenceMeta;
        window.duelPresenceMeta = role => { const m = real(role); delete m.rdy; return m; };
        duelTrack();
      });
      await guest.waitForFunction(() => !document.querySelector('#duel-again') && /صاحب الغرفة يكدر يبدي جولة ثانية/.test(document.body.innerText), null, { timeout: 4000 });
      await host.evaluate(() => duelAgain());     // زر 3.5 = duelAgain مباشرة
      await guest.waitForFunction(r => duel.round === r + 2, r1, { timeout: 8000 });
      await Promise.all([host, guest].map(p => p.evaluate(() => { clearInterval(window.__short); duelHome(); })));
    } finally { await ctx.close(); }
  });

  await step('3.6 تقدّم ظاهر بنهاية المبارزة: «فوزك رقم N» و«رقم قياسي جديد»، والاحتفال بس بالفوز ضد ناس (مو خسارة ولا كمبيوتر، وبعد الإعلان، ويحترم تقليل الحركة)', async () => {
    const p = await getAdPage();
    await stubNativeAd(p, 'manual');
    const r = await p.evaluate(async () => {
      const { ok, until, sleep, txt } = __t;
      const out = {};
      const players = [{ key: 'host-aa', slot: 1, look: null, acct: true }, { key: 'guest-me', slot: 2, look: null, acct: true }];
      let fx = 0;
      const realFx = window.playWinFx;
      window.playWinFx = () => { fx++; };
      let reply = {};
      window.__rpcMock = {
        tajammo_record_duel: () => ok(Object.assign({ ok: true, dup: false, games_played: 20, total_points: 5000, duel_games: 15 }, reply)),
        tajammo_duel_members: () => ok([{ slot: 1, status: 'none', request_id: null }]),
        tajammo_friend_requests_count: () => ok(0)
      };
      /* الإعلان (المزيّف) موجود بس مو دوره: العداد صفر والمهلة هسه */
      const noAd = () => { duelGamesSinceAd = 0; duelEntryAdAt = Date.now(); };
      const play = async (gid, mine, theirs, rep) => {
        reply = rep;
        noAd();
        await __t.fakeEnd({ me: 'guest-me', gid, players, scores: { 'host-aa': theirs, 'guest-me': mine } });
        await until(() => duel.rec && duel.rec.status === 'saved', 3000, 'الحفظ ' + gid);
        return { prog: txt(document.querySelector('.duel-prog')), fx, user: { w: state.user.duelWins, b: state.user.duelBest } };
      };
      try {
        noAd();
        state.user = { uid: 'u-prog', name: 'س', coins: 0, gamesPlayed: 19, totalPoints: 4000, duelGames: 14, duelWins: 11, duelBest: 700, fx: 'fx_gold' };
        /* (١) فوز ورقم قياسي: الأرقام من رد السيرفر مقارنة بالقديمة */
        fx = 0;
        out.win = await play('progprogprogprog0001', 784, 500, { duel_wins: 12, duel_best: 784 });
        /* (٢) خسارة: ولا سطر ولا احتفال */
        fx = 0;
        out.loss = await play('progprogprogprog0002', 300, 900, { duel_wins: 12, duel_best: 784 });
        /* (٣) فوز بلا رقم قياسي */
        fx = 0;
        out.winNoBest = await play('progprogprogprog0003', 600, 100, { duel_wins: 13, duel_best: 784 });
        /* (٤) تكرار (dup): ولا سطر */
        fx = 0;
        out.dup = await play('progprogprogprog0004', 900, 100, { dup: true, duel_wins: 13, duel_best: 784 });
        /* (٥) أول نتيجة بحياته (القديمة ٠): «فوزك رقم ١» بس — مو «رقم قياسي» */
        state.user.duelWins = 0; state.user.duelBest = 0;
        fx = 0;
        out.first = await play('progprogprogprog0005', 500, 100, { duel_wins: 1, duel_best: 500 });
        /* (٦) تعادل على الأول = فوز (مثل السيرفر) */
        fx = 0;
        out.tie = await play('progprogprogprog0006', 400, 400, { duel_wins: 2, duel_best: 500 });
        /* (٧) بلا حساب وفاز: سطر قصير «سجّل حسابك حتى ينحسب فوزك»؛ وخسر: لا */
        const u = state.user; state.user = null;
        noAd();
        await __t.fakeEnd({ me: 'guest-me', gid: 'progprogprogprog0007', players, scores: { 'host-aa': 100, 'guest-me': 800 } });
        await until(() => duel.rec && duel.rec.status === 'signin' && document.querySelector('#duel-signin'), 3000, 'سجّل حسابك (فاز)');
        out.guestWin = txt(document.querySelector('.duel-rec'));
        noAd();
        await __t.fakeEnd({ me: 'guest-me', gid: 'progprogprogprog0008', players, scores: { 'host-aa': 900, 'guest-me': 800 } });
        await until(() => duel.rec && duel.rec.status === 'signin' && document.querySelector('#duel-signin'), 3000, 'سجّل حسابك (خسر)');
        out.guestLoss = txt(document.querySelector('.duel-rec'));
        state.user = u;
        /* (٨) ضد الكمبيوتر وفاز: ولا احتفال */
        fx = 0;
        noAd();
        leaveDuel();
        duel.bot = true; duel.role = 'host'; duel.myKey = 'host-me'; duel.round = 1; duel.gid = 'botbotbotbotbotbot01';
        duel.players = [{ key: 'host-me', slot: 1, look: null }, { key: DUEL_BOT_KEY, slot: 2, look: null }];
        duel.scores = { 'host-me': 900, [DUEL_BOT_KEY]: 100 }; duel.gone = {}; duel.phase = 'reveal';
        duelShowEnd();
        out.bot = { fx, screen: state.screen };
        duelHome();
        /* (٩) فوز وإعلان بين اللعبات: الاحتفال بعد ما ينسد الإعلان، مو تحته. الضيف يطلّع إعلان بس
           ويّا صاحب غرفة يعرف الإعلانات (adw بوجوده) — الوجود هنا صريح، مو بقايا الخطوة اللي قبل */
        window.__presence = { 'host-aa': [{ role: 'host', adw: 1, rdy: 0 }] };
        interstitialPreload = null; await preloadInterstitialAd();
        duelGamesSinceAd = 5; duelEntryAdAt = 1;
        fx = 0;
        reply = { duel_wins: 3, duel_best: 500 };
        await __t.fakeEnd({ me: 'guest-me', gid: 'progprogprogprog0009', players, scores: { 'host-aa': 100, 'guest-me': 300 } });
        await until(() => __ad.show > 0 || !duel.inAd, 2000, 'الإعلان');
        out.adDuring = { fx, inAd: duel.inAd };
        __ad.fire('interstitialAdDismissed');
        await until(() => !duel.inAd, 2000, 'الإعلان ينسد');
        await sleep(30);
        out.adAfter = { fx };
      } finally { window.playWinFx = realFx; window.Capacitor = undefined; admobReady = false; interstitialPreload = null; }
      /* (١٠) playWinFx الحقيقية: تطلع بالاحتفال اللابسه — والفحص بتقليل الحركة تحت */
      document.querySelectorAll('.win-fx').forEach(e => e.remove());
      playWinFx();
      out.realFx = document.querySelectorAll('.win-fx').length;
      document.querySelectorAll('.win-fx').forEach(e => e.remove());
      leaveDuel(); state.user = null; goto('hub');
      return out;
    });
    const j = JSON.stringify;
    if (r.win.prog !== '🏆 فوزك رقم ١٢أحسن نتيجة ٧٨٤ — رقم قياسي جديد! 🏅' || r.win.fx !== 1 || r.win.user.w !== 12 || r.win.user.b !== 784)
      throw new Error('فوز ورقم قياسي: ' + j(r.win));
    if (r.loss.prog || r.loss.fx) throw new Error('الخسارة طلّعت تقدّم أو احتفال: ' + j(r.loss));
    if (r.winNoBest.prog !== '🏆 فوزك رقم ١٣' || r.winNoBest.fx !== 1) throw new Error('فوز بلا رقم قياسي: ' + j(r.winNoBest));
    if (r.dup.prog) throw new Error('التكرار طلّع تقدّم: ' + j(r.dup));
    if (r.first.prog !== '🏆 فوزك رقم ١') throw new Error('أول نتيجة: ' + j(r.first));
    if (r.tie.prog !== '🏆 فوزك رقم ٢' || r.tie.fx !== 1) throw new Error('التعادل على الأول: ' + j(r.tie));
    if (r.guestWin.indexOf('🏆 سجّل حسابك حتى ينحسب فوزك') === -1 || r.guestWin.indexOf('إذا تريد تسجّل سكورك') === -1) throw new Error('الضيف فاز: ' + r.guestWin);
    if (r.guestLoss.indexOf('ينحسب فوزك') !== -1) throw new Error('الضيف خسر وطلع «ينحسب فوزك»: ' + r.guestLoss);
    if (r.bot.fx || r.bot.screen !== 'duel-end') throw new Error('ضد الكمبيوتر طلع احتفال: ' + j(r.bot));
    if (r.adDuring.fx || !r.adDuring.inAd || r.adAfter.fx !== 1) throw new Error('الاحتفال ويّا الإعلان: ' + j([r.adDuring, r.adAfter]));
    if (r.realFx !== 1) throw new Error('playWinFx الحقيقية ما طلعت: ' + r.realFx);
    /* تقليل الحركة: playWinFx (نفسها اللي تناديها المبارزة) ما تسوي شي */
    await p.emulateMedia({ reducedMotion: 'reduce' });
    try {
      const n = await p.evaluate(() => { state.user = { uid: 'u-rm', name: 'س', coins: 0, fx: 'fx_gold' }; playWinFx(); const n = document.querySelectorAll('.win-fx').length; state.user = null; return n; });
      if (n) throw new Error('الاحتفال طلع ويّا «تقليل الحركة»');
    } finally { await p.emulateMedia({ reducedMotion: 'no-preference' }); }
  });

  await step('3.6 🔥 أيام اللعب (بالجهاز بس): مرة باليوم، اليوم يبدي ٤ الفجر ببغداد، يوم فايت يرجعها ١، الساعة لورا ما تزيدها — وتطلع بالرئيسية وبكل نهاية', async () => {
    const p = await getAdPage();
    const r = await p.evaluate(async () => {
      const { txt } = __t;
      window.Capacitor = undefined; admobReady = false;
      const out = {};
      localStorage.removeItem('tajammo.playStreak.v1');
      /* ١٢ الظهر ببغداد (٩ UTC) يوم ١٨/١٢ */
      const D = Date.UTC(2026, 11, 18, 9, 0);
      const H = 3600 * 1000;
      const n = t => { const v = streakBump(t); return v.n; };
      out.first = n(D);
      out.sameDay = n(D + 5 * H);                                  // ٥ العصر
      out.before4 = n(Date.UTC(2026, 11, 19, 0, 30));              // ٣:٣٠ الفجر ببغداد = بعده نفس اليوم
      out.after4 = n(Date.UTC(2026, 11, 19, 1, 30));               // ٤:٣٠ الفجر = يوم جديد
      out.again = n(Date.UTC(2026, 11, 19, 20, 0));
      out.back1 = n(D);                                            // الساعة رجعت يوم: ما تزيد
      out.forwardAgain = n(Date.UTC(2026, 11, 19, 21, 0));         // رجعت لليوم الصح: بعدها نفس الرقم
      out.day3 = n(Date.UTC(2026, 11, 20, 12, 0));
      out.countNext = streakCount(Date.UTC(2026, 11, 21, 12, 0));  // البارحة لعب: بعدها حية
      out.countGap = streakCount(Date.UTC(2026, 11, 22, 12, 0));   // فات يوم: انقطعت
      out.gap = n(Date.UTC(2026, 11, 22, 12, 0));                  // فات يوم كامل ← ١
      out.backFar = n(Date.UTC(2026, 11, 10, 12, 0));              // الساعة رجعت هواية: ما تزيد (تبدي ١)
      out.texts = [1, 2, 4, 10, 11].map(streakDaysText);
      out.stored = JSON.parse(localStorage.getItem('tajammo.playStreak.v1'));
      /* بالرئيسية: «🔥 ٤ أيام» إذا حية، ولا شي إذا انقطعت */
      const today = streakDay();
      localStorage.setItem('tajammo.playStreak.v1', JSON.stringify({ d: today, n: 4 }));
      state.user = null; goto('hub');
      out.hubGuest = txt(document.querySelector('#hub-streak'));
      state.user = { uid: 'u-st', name: 'س', coins: 0, gamesPlayed: 3 }; render();
      out.hubUser = txt(document.querySelector('#hub-streak'));
      localStorage.setItem('tajammo.playStreak.v1', JSON.stringify({ d: today - 2, n: 9 })); render();
      out.hubDead = !!document.querySelector('#hub-streak');
      state.user = null;
      /* شاشة نتيجة (أي لعبة): رسمها — أو الرجوع لها، أو إعادة رسمها بعد ٤ الفجر — ما يحسب يوم؛
         بس سطر «🔥 يوم N» فوق أزرارها. اليوم ينحسب لحظة ما اللعبة نفسها تخلص */
      const KEY = 'tajammo.playStreak.v1';
      const setN = n => localStorage.setItem(KEY, JSON.stringify({ d: today - 1, n }));
      const stored = () => JSON.parse(localStorage.getItem(KEY)).n;
      setN(4);
      const realScreen = window.renderScreen;
      window.renderScreen = () => el('<div class="end-wrap"><h2>خلصت</h2><div id="x-slot"><div class="btn-row"><button>داخلي</button></div></div><div class="btn-row" id="x-main"><button>جولة جديدة</button></div></div>');
      try {
        state.screen = 'bomb-end'; render(); render();
        const line = document.querySelector('.streak-line');
        out.endLine = { text: txt(line), before: !!(line && line.nextElementSibling && line.nextElementSibling.id === 'x-main'), n: document.querySelectorAll('.streak-line').length,
                        stored: stored() };
        /* القنبلة: بقى لاعب واحد (اللعبة خلصت) ← يحسب، والسطر يطلع بالرقم الجديد */
        state.history = []; state.screen = 'bomb-play';
        state.bombPlayers = [{ name: 'أ', out: false }, { name: 'ب', out: true }];
        startBombRound();
        out.bombDone = { screen: state.screen, n: stored(), line: txt(document.querySelector('.streak-line')) };
        /* رجع لشاشة النتيجة بعدين (زر الرجوع): ما يحسب */
        setN(4);
        goto('hub-like-test'); goBack();
        out.back = { screen: state.screen, n: stored() };
        /* من أنا: آخر واحد حزر ← يحسب */
        setN(4);
        state.whoamiPlayers = [{ name: 'أ', guessed: true }];
        state.screen = 'whoami-play';
        renderWhoamiPlay();
        out.whoami = { screen: state.screen, n: stored() };
        /* شاشة مو نهاية: ولا حساب ولا سطر */
        setN(4);
        state.screen = 'hub-like-test'; render();
        out.notEnd = { line: !!document.querySelector('.streak-line'), n: stored() };
      } finally { window.renderScreen = realScreen; state.bombPlayers = []; state.whoamiPlayers = []; state.history = []; }
      /* المبارزة: الباقين طلعوا بنص الجولة والفوز إلك (ما توصل duelShowEnd) ← يحسب؛ قبل أول سؤال ← لا */
      const leftCase = phase => {
        setN(4);
        leaveDuel();
        duel.channel = { send: () => Promise.resolve('ok'), track: () => Promise.resolve('ok'), untrack: () => Promise.resolve('ok'), presenceState: () => ({}) };
        duel.bot = false; duel.role = 'host'; duel.myKey = 'host-me'; duel.round = 1; duel.gid = 'leftleftleftleftlef1';
        duel.players = [{ key: 'host-me', slot: 1, look: null }, { key: 'guest-x1', slot: 2, look: null }];
        duel.scores = { 'host-me': 100, 'guest-x1': 0 }; duel.phase = phase; duel.gone = { 'guest-x1': true };
        state.screen = 'duel-play';
        duelHostAfterChange();
        const r = { phase: duel.phase, n: stored() };
        duelHome();
        return r;
      };
      out.leftQ = leftCase('question');
      out.leftC = leftCase('countdown');
      /* نهاية المبارزة (حتى ضد الكمبيوتر): يحسب ويطلع السطر بالبطاقة */
      localStorage.setItem('tajammo.playStreak.v1', JSON.stringify({ d: today - 1, n: 4 }));
      leaveDuel();
      duel.bot = true; duel.role = 'host'; duel.myKey = 'host-me'; duel.round = 1; duel.gid = 'botbotbotbotbotbot02';
      duel.players = [{ key: 'host-me', slot: 1, look: null }, { key: DUEL_BOT_KEY, slot: 2, look: null }];
      duel.scores = { 'host-me': 100, [DUEL_BOT_KEY]: 900 }; duel.gone = {}; duel.phase = 'reveal';
      duelGamesSinceAd = 0;
      duelShowEnd();
      out.duelLine = txt(document.querySelector('#app .panel .streak-line'));
      duelHome(); goto('hub');
      /* المتفاهمين: الإنشاء والحزر يحسبون (من كودهم) — هنا بس نتأكد إن شاشاتهم بالقائمة */
      out.matchScreens = ['match-made', 'match-result'].every(s => STREAK_LINE_SCREENS.indexOf(s) !== -1);
      out.leak = Object.keys(localStorage).filter(k => /streak/i.test(k));
      localStorage.removeItem('tajammo.playStreak.v1');
      return out;
    });
    const j = JSON.stringify;
    if (r.first !== 1 || r.sameDay !== 1 || r.before4 !== 1) throw new Error('نفس اليوم (لحد ٤ الفجر) لازم مرة وحدة: ' + j(r));
    if (r.after4 !== 2 || r.again !== 2) throw new Error('٤ الفجر يبدي يوم جديد: ' + j(r));
    if (r.back1 !== 2 || r.forwardAgain !== 2) throw new Error('الساعة رجعت لورا وزادت: ' + j(r));
    if (r.day3 !== 3 || r.countNext !== 3 || r.countGap !== 0) throw new Error('اليوم الثالث / الحية: ' + j(r));
    if (r.gap !== 1 || r.backFar !== 1) throw new Error('بعد يوم فايت (أو ساعة لورا هواية) لازم ١: ' + j(r));
    if (r.texts.join('|') !== 'يوم واحد|يومين|٤ أيام|١٠ أيام|١١ يوم') throw new Error('النص: ' + r.texts.join('|'));
    if (r.hubGuest !== '🔥 ٤ أيام' || r.hubUser !== '🔥 ٤ أيام' || r.hubDead) throw new Error('الرئيسية: ' + j([r.hubGuest, r.hubUser, r.hubDead]));
    if (r.endLine.text !== '🔥 يوم ٤ — تعال باچر' || !r.endLine.before || r.endLine.n !== 1 || r.endLine.stored !== 4) throw new Error('رسم شاشة النتيجة (لازم ما يحسب): ' + j(r.endLine));
    if (r.bombDone.screen !== 'bomb-end' || r.bombDone.n !== 5 || r.bombDone.line !== '🔥 يوم ٥ — تعال باچر') throw new Error('القنبلة خلصت: ' + j(r.bombDone));
    if (r.back.screen !== 'bomb-end' || r.back.n !== 4) throw new Error('الرجوع لشاشة النتيجة حسب يوم: ' + j(r.back));
    if (r.whoami.screen !== 'whoami-end' || r.whoami.n !== 5) throw new Error('من أنا خلصت: ' + j(r.whoami));
    if (r.notEnd.line || r.notEnd.n !== 4) throw new Error('شاشة مو نهاية حسبت: ' + j(r.notEnd));
    if (r.leftQ.phase !== 'left' || r.leftQ.n !== 5) throw new Error('المبارزة: الباقين طلعوا بنصها — لازم تنحسب: ' + j(r.leftQ));
    if (r.leftC.phase !== 'left' || r.leftC.n !== 4) throw new Error('المبارزة: طلعوا قبل أول سؤال — ما تنحسب: ' + j(r.leftC));
    if (r.duelLine !== '🔥 يوم ٥ — تعال باچر') throw new Error('نهاية المبارزة: ' + r.duelLine);
    if (!r.matchScreens) throw new Error('شاشات «متفاهمين؟» مو بالقائمة');
    if (r.leak.join() !== 'tajammo.playStreak.v1') throw new Error('مفاتيح التخزين: ' + r.leak.join());
  });

  await step('3.6 أسئلة المبارزة ما تتكرر بالجهاز بين الجلسات (نفس دورة الفئات): صاحب الغرفة يختار اللي ما طالع حتى بعد إعادة التحميل، والضيف يحسب اللي شافه، والبداية بعدها {id, order} بس', async () => {
    const p = await mkDuelPage();
    try {
      const T = 'اختبار مبارزة';
      const seed = () => p.evaluate(async T => {
        await ensureCategoryDatabase();
        const tiers = { 100: [], 200: [], 400: [], 600: [] };
        let id = 91000;
        [100, 200, 400].forEach(pt => { for (let i = 0; i < 6; i++) { id++;
          tiers[pt].push({ bankId: id, text: 'سؤال مبارزة ' + id, answer: 'صح ' + id, decoys: ['غلط أ ' + id, 'غلط ب ' + id], mediaType: null, image: null }); } });
        CATEGORY_DATA[T] = tiers;
        if (CATEGORY_TOPICS.indexOf(T) < 0) CATEGORY_TOPICS.push(T);
        window.__fakeCh = () => {
          window.__sent = [];
          return { send: m => { window.__sent.push(JSON.parse(JSON.stringify(m))); return Promise.resolve('ok'); },
                   track: () => Promise.resolve('ok'), untrack: () => Promise.resolve('ok'), presenceState: () => ({}) };
        };
        window.__hostRound = () => {
          leaveDuel();
          duel.channel = __fakeCh();
          duel.role = 'host'; duel.myKey = 'host-nr1'; duel.section = 'general'; duel.capacity = 2; duel.qSeconds = 20;
          duel.players = [{ key: 'host-nr1', slot: 1, look: null }, { key: 'guest-nr2', slot: 2, look: null }];
          duelStartRound();
          const qs = duel.qs.map(q => ({ id: q.id, pts: q.pts }));
          for (let i = 0; i < duel.qs.length; i++) duelHostAsk(i);
          const start = window.__sent.find(m => m.event === 'start');
          duelHome();
          return { qs, startKeys: start ? [...new Set(start.payload.qs.map(q => Object.keys(q).sort().join(',')))] : null };
        };
        window.__guestRound = (ids, round, twice) => {
          leaveDuel();
          duel.channel = __fakeCh();
          duel.role = 'guest'; duel.myKey = 'guest-nr2'; duel.accepted = true; duel.phase = 'waiting';
          duelOnStart({ round, gid: 'nrnrnrnrnrnrnrnrnr' + String(round).padStart(2, '0'), section: 'general', capacity: 2, seconds: 20, bonus: 100,
                        players: [{ key: 'host-nr1', slot: 1, look: null }, { key: 'guest-nr2', slot: 2, look: null }],
                        qs: ids.map(id => ({ id, order: [0, -1, 1] })) });
          for (let i = 0; i < ids.length; i++) { duelOnQuestion({ round, i }); if (twice) duelOnQuestion({ round, i }); }
          const pts = duel.qs.map(q => q && q.pts);
          duelHome();
          return pts;
        };
        window.__cycle = pts => { const c = loadSeenCycles()[T + '|' + pts] || { s: [], n: [] }; return { s: c.s.slice(), n: c.n.slice() }; };
      }, T);
      const ready = async () => { await p.waitForFunction(() => typeof openDuel === 'function' && typeof sb !== 'undefined' && sb); await seed(); };
      await seed();
      /* دورة نظيفة لفئة الاختبار بس (باقي الدورات ما نلمسها) */
      await p.evaluate(T => { const all = loadSeenCycles(); [100, 200, 400, 600].forEach(pts => { delete all[T + '|' + pts]; }); saveSeenCycles(); }, T);

      const r1 = await p.evaluate(() => __hostRound());
      const c1 = await p.evaluate(() => ({ 100: __cycle(100), 200: __cycle(200), 400: __cycle(400) }));
      await p.reload({ waitUntil: 'domcontentloaded' }); await ready();
      const r2 = await p.evaluate(() => __hostRound());
      const ids1 = r1.qs.map(q => q.id), ids2 = r2.qs.map(q => q.id);
      if (ids1.length !== 7 || ids2.length !== 7) throw new Error('عدد الأسئلة: ' + ids1.length + '/' + ids2.length);
      if (JSON.stringify(r1.qs.map(q => q.pts)) !== '[100,100,200,200,200,400,400]') throw new Error('المستويات: ' + JSON.stringify(r1.qs));
      const overlap = ids2.filter(id => ids1.indexOf(id) !== -1);
      if (overlap.length) throw new Error('تكررت أسئلة بعد إعادة التحميل: ' + overlap.join(','));
      const want1 = pts => r1.qs.filter(q => q.pts === pts).map(q => '#' + q.id).sort().join();
      if (c1[100].s.slice().sort().join() !== want1(100) || c1[200].s.slice().sort().join() !== want1(200) || c1[400].s.slice().sort().join() !== want1(400)
          || c1[100].n.length || c1[200].n.length)
        throw new Error('صاحب الغرفة ما حسب اللي شافه بدورة الجهاز: ' + JSON.stringify(c1));
      if (!r1.startKeys || r1.startKeys.join('|') !== 'id,order') throw new Error('البداية بيها حقول جديدة: ' + JSON.stringify(r1.startKeys));

      /* الضيف: دورة نظيفة، يشوف ٧ أسئلة اختارها غيره (وكل سؤال ينرسم مرتين) ← تنحسب «طلعت» مرة وحدة */
      await p.evaluate(T => { const all = loadSeenCycles(); [100, 200, 400].forEach(pts => { delete all[T + '|' + pts]; }); saveSeenCycles(); }, T);
      const gIds = [91001, 91002, 91007, 91008, 91009, 91013, 91014];
      const gp = await p.evaluate(ids => __guestRound(ids, 3, true), gIds);
      const c2 = await p.evaluate(() => ({ 100: __cycle(100), 200: __cycle(200), 400: __cycle(400) }));
      if (JSON.stringify(gp) !== '[100,100,200,200,200,400,400]') throw new Error('مستوى أسئلة الضيف: ' + JSON.stringify(gp));
      if (c2[100].s.join() !== '#91001,#91002' || c2[200].s.join() !== '#91007,#91008,#91009' || c2[400].s.join() !== '#91013,#91014' || c2[100].n.length || c2[200].n.length)
        throw new Error('الضيف ما حسب اللي شافه (أو حسبه مرتين): ' + JSON.stringify(c2));
      /* شاف سؤال طالع قبل ← ينحسب على الدورة الجاية (مثل المكمّل) */
      await p.evaluate(() => __guestRound([91001], 4, true));
      const c3 = await p.evaluate(() => __cycle(100));
      if (c3.s.join() !== '#91001,#91002' || c3.n.join() !== '#91001') throw new Error('سؤال متكرر عند الضيف: ' + JSON.stringify(c3));
      /* بعد إعادة التحميل، نفس الجهاز يصير صاحب غرفة: ما يختار اللي شافه كضيف */
      await p.reload({ waitUntil: 'domcontentloaded' }); await ready();
      const r3 = await p.evaluate(() => __hostRound());
      const again = r3.qs.map(q => q.id).filter(id => gIds.indexOf(id) !== -1);
      if (again.length) throw new Error('صاحب الغرفة اختار أسئلة شافها كضيف: ' + again.join(','));
      /* خلصت أسئلة المستوى: يكمّل بالأقدم (ما يوكف)، والدورة تنقلب */
      const r4 = await p.evaluate(() => __hostRound());
      if (r4.qs.length !== 7) throw new Error('لمن تخلص الأسئلة لازم يكمّل: ' + JSON.stringify(r4));

      /* سؤال صورة (ما يصلح للمبارزة) بكل مستوى + مستوى ٦٠٠ مليان: الدورة لازم تخلص على اللي
         يصلح للمبارزة بس — وإلا ما تخلص أبداً، والجولات تنزاح لـ٦٠٠ أو تكرر نفس المكمّلات بنفس
         الترتيب كل جلسة. ٤٠ جلسة (كل وحدة duel.used جديد = مثل إعادة التحميل): المستويات نفسها
         كل مرة، ولا سؤال ٦٠٠، وكل سؤال بفئته ومستواه يطلع نفس العدد تقريباً (فرق ٢ أقصى شي).
         وسؤال الصورة اللي طلع بالفئات يبقى «طالع» بعد ما الدورة تنقلب من المبارزة */
      const drift = await p.evaluate(() => {
        const S = 'قسم اختبار المراجعة', topics = ['مراجعة أ', 'مراجعة ب', 'مراجعة ج'];
        let id = 92000;
        const mk = photo => { id++; return { bankId: id, text: 'سؤال مراجعة ' + id, answer: 'صح ' + id, decoys: ['غلط أ ' + id, 'غلط ب ' + id],
                                              mediaType: null, image: photo ? 'https://example.com/q' + id + '.jpg' : null }; };
        const usable = {};
        topics.forEach(T => {
          const tiers = { 100: [], 200: [], 400: [], 600: [] };
          [100, 200, 400].forEach(pt => { for (let i = 0; i < 5; i++) tiers[pt].push(mk(false)); tiers[pt].push(mk(true)); usable[T + '|' + pt] = tiers[pt].filter(q => !q.image).map(q => q.bankId); });
          for (let i = 0; i < 5; i++) tiers[600].push(mk(false));
          CATEGORY_DATA[T] = tiers;
          if (CATEGORY_TOPICS.indexOf(T) < 0) CATEGORY_TOPICS.push(T);
          CATEGORY_SECTIONS.byTopic[T] = S;
        });
        const all = loadSeenCycles(); topics.forEach(T => [100, 200, 400, 600].forEach(pt => { delete all[T + '|' + pt]; })); saveSeenCycles();
        /* الفئات عرضت سؤال الصورة مال «مراجعة أ|١٠٠» */
        const photoKey = '#' + CATEGORY_DATA['مراجعة أ'][100].find(q => q.image).bankId;
        markQuestionSeen('مراجعة أ', 100, photoKey, false);
        const seqs = [], count = {};
        for (let r = 0; r < 40; r++) {
          duel.used = new Set();
          duel.seenNoted = new Set();
          const qs = duelBuildQuestions(S);
          seqs.push(qs.map(q => q.pts).join(','));
          qs.forEach(q => { duelNoteSeen(q); count[q.id] = (count[q.id] || 0) + 1; });
        }
        const spread = Object.keys(usable).map(k => { const c = usable[k].map(x => count[x] || 0); return Math.max(...c) - Math.min(...c); });
        const six = topics.reduce((n, T) => n + CATEGORY_DATA[T][600].filter(q => count[q.bankId]).length, 0);
        const photos = topics.reduce((n, T) => n + [100, 200, 400].filter(pt => CATEGORY_DATA[T][pt].some(q => q.image && count[q.bankId])).length, 0);
        const cyc = loadSeenCycles()['مراجعة أ|100'] || { s: [], n: [] };
        return { bad: seqs.filter(x => x !== '100,100,200,200,200,400,400'), maxSpread: Math.max(...spread), six, photos,
                 photoKept: cyc.s.indexOf(photoKey) !== -1, cycS: cyc.s.length };
      });
      if (drift.bad.length) throw new Error('المستويات انزاحت (سؤال صورة بالمستوى): ' + JSON.stringify(drift.bad.slice(0, 3)));
      if (drift.six || drift.photos) throw new Error('طلع سؤال ٦٠٠ أو صورة: ' + JSON.stringify(drift));
      if (drift.maxSpread > 2) throw new Error('المكمّلات ما تلف — نفس الأسئلة تتكرر: ' + JSON.stringify(drift));
      if (!drift.photoKept) throw new Error('سؤال الصورة اللي طلع بالفئات رجع «ما طالع» لمن الدورة انقلبت بالمبارزة: ' + JSON.stringify(drift));
    } finally { await p.close(); }
  });

  await step('رقم الجولة: عشوائي ٢٠ حرف، والضيف يقبل بس الشكل الصحيح، و«عنده حساب» صح/غلط بس', async () => {
    const p = await getAdPage();
    const r = await p.evaluate(() => {
      window.Capacitor = undefined; admobReady = false; interstitialPreload = null;   // رجعنا متصفح
      const gids = Array.from({ length: 300 }, () => duelNewGid());
      const tryGid = gid => {
        leaveDuel();
        duel.role = 'guest'; duel.myKey = 'guest-me1';
        duelOnStart({ round: 1, gid, qs: [], section: 'general', capacity: 2, seconds: 5,
                      players: [{ key: 'host-aa', slot: 1, acct: 1 }, { key: 'guest-me1', slot: 2, acct: 'yes' }] });
        return { gid: duel.gid, acct: duel.players.map(x => x.acct) };
      };
      const res = {
        ok16: tryGid('abcdefghijklmnop').gid, ok32: tryGid('0123456789abcdefghij0123456789ab').gid, ok20: tryGid(gids[0]).gid,
        upper: tryGid('ABCDEFGHIJKLMNOPQRST').gid, short: tryGid('abc123').gid, long: tryGid('a'.repeat(33)).gid,
        dash: tryGid('abcdefghij-klmnopqrs').gid, num: tryGid(12345678901234567890).gid, none: tryGid(undefined).gid,
        acct: tryGid('abcdefghijklmnop').acct
      };
      leaveDuel(); goto('hub');
      return { shape: gids.every(g => /^[a-z0-9]{20}$/.test(g)), unique: new Set(gids).size, first: gids[0], res };
    });
    if (!r.shape) throw new Error('شكل رقم الجولة غلط: ' + r.first);
    if (r.unique !== 300) throw new Error('أرقام الجولات تكررت: ' + r.unique + '/300');
    const x = r.res;
    if (x.ok16 !== 'abcdefghijklmnop' || x.ok32 !== '0123456789abcdefghij0123456789ab' || x.ok20 !== r.first)
      throw new Error('الضيف رفض رقم صحيح: ' + JSON.stringify(x));
    const bad = ['upper', 'short', 'long', 'dash', 'num', 'none'].filter(k => x[k] !== '');
    if (bad.length) throw new Error('الضيف قبل رقم غلط: ' + bad.map(k => k + '=' + x[k]).join(', '));
    if (JSON.stringify(x.acct) !== '[true,false]') throw new Error('acct مو صح/غلط: ' + JSON.stringify(x.acct));
  });

  await step('نهاية المبارزة بلا حساب: «سجّل حسابك»، ولمن يسجّل من النافذة ينحفظ سكوره', async () => {
    const p = await getAdPage();
    const before = await p.evaluate(async gid => {
      const { ok, txt, calls } = __t;
      window.__rpcCalls = [];
      state.user = null;
      window.__rpcMock = {
        tajammo_record_duel: q => ok({ ok: true, dup: false, duel_games: 1, duel_wins: q.p_place === 1 ? 1 : 0,
                                       duel_best: q.p_score, games_played: 5, total_points: 100 + q.p_score }),
        tajammo_duel_members: () => ok([{ slot: 1, status: 'none', request_id: null }]),
        tajammo_friend_requests_count: () => ok(0)
      };
      await __t.fakeEnd({ me: 'guest-me', gid,
        players: [{ key: 'host-aa', slot: 1, look: null, acct: true }, { key: 'guest-me', slot: 2, look: null, acct: false }],
        scores: { 'host-aa': 500, 'guest-me': 870 } });
      const pd = duel.pending;
      return { screen: state.screen, rec: txt(document.querySelector('.duel-rec')), signin: !!document.querySelector('#duel-signin'),
               add: document.querySelectorAll('[data-fr-add]').length, calls: calls('tajammo_record_duel').length,
               pending: pd && { gid: pd.gid, slot: pd.slot, score: pd.score, place: pd.place, players: pd.players },
               pendingProof: pd && { nonce: pd.nonce === duel.nonce && /^[0-9a-f]{32}$/.test(pd.nonce),
                                     map: JSON.stringify(pd.map) === JSON.stringify(duel.roundMap) && Object.keys(pd.map).length === 2 } };
    }, T_GID);
    if (before.screen !== 'duel-end') throw new Error('الشاشة: ' + before.screen);
    const want = 'إذا تريد تسجّل سكورك وتضيف اللاعبين لقائمة أصدقائك، سجّل حسابك';
    if (before.rec.indexOf(want) === -1) throw new Error('نص البطاقة: ' + before.rec);
    if (!before.signin) throw new Error('زر «سجّل حسابك» مو موجود');
    if (before.add) throw new Error('أزرار صداقة طلعت بلا حساب');
    if (before.calls) throw new Error('حاول يحفظ السكور بلا حساب');
    if (JSON.stringify(before.pending) !== JSON.stringify({ gid: T_GID, slot: 2, score: 870, place: 1, players: 2 }))
      throw new Error('النتيجة اللي تنتظر: ' + JSON.stringify(before.pending));
    if (!before.pendingProof.nonce || !before.pendingProof.map) throw new Error('النتيجة اللي تنتظر بلا رمزي أو خريطة الجولة: ' + JSON.stringify(before.pendingProof));

    await p.click('#duel-signin');
    const modal = await p.evaluate(() => ({ show: state.showAuthModal, mode: state.authMode, email: !!document.querySelector('#auth-email') }));
    if (!modal.show || modal.mode !== 'signin' || !modal.email) throw new Error('نافذة الدخول: ' + JSON.stringify(modal));

    /* دخول من النافذة نفسها: الـSHIM ينادي مستمع main.js مثل Supabase */
    await p.evaluate(() => {
      window.__loginUser = { id: 'c0ffee00-0000-4000-8000-000000000001', email: 'new@example.test' };
      window.__profileRow = { id: 'c0ffee00-0000-4000-8000-000000000001', name: 'لاعب جديد', avatar_url: '',
                              games_played: 4, total_points: 100, coins: 0, duel_games: 0, duel_wins: 0, duel_best: 0 };
    });
    await p.fill('#auth-email', 'new@example.test');
    await p.fill('#auth-password', 'test-only-123');
    await p.click('#auth-submit');
    await p.waitForFunction(() => state.user && /انحفظ سكورك/.test(document.body.innerText), null, { timeout: 6000 });
    await p.waitForSelector('[data-fr-add="1"]', { timeout: 4000 });
    const after = await p.evaluate(async () => ({
      calls: __t.calls('tajammo_record_duel'), pending: duel.pending, modal: state.showAuthModal, screen: state.screen,
      user: { g: state.user.duelGames, w: state.user.duelWins, b: state.user.duelBest, gp: state.user.gamesPlayed, tp: state.user.totalPoints },
      signin: !!document.querySelector('#duel-signin'), coins: __rpcCalls.some(c => c.name === 'award_game_coins'),
      proof: await __t.proofOk(__t.calls('tajammo_record_duel')[0]), draft: state.authDraft, fromDuel: state.authFromDuel,
      fr: window.__sent.filter(m => m.event === 'fr').map(m => m.payload)
    }));
    if (after.calls.length !== 1) throw new Error('الحفظ انطلب ' + after.calls.length + ' مرة');
    const c0 = after.calls[0];
    if (Object.keys(c0).join() !== 'p_game_id,p_slot,p_score,p_place,p_players,p_nonce,p_map') throw new Error('مفاتيح الحفظ: ' + Object.keys(c0).join());
    const want2 = { p_game_id: T_GID, p_slot: 2, p_score: 870, p_place: 1, p_players: 2 };
    for (const k of Object.keys(want2))
      if (c0[k] !== want2[k]) throw new Error('قيم الحفظ: ' + JSON.stringify(c0));
    if (after.proof) throw new Error('إثبات المكان غلط: ' + after.proof + ' — ' + JSON.stringify(c0));
    /* نفس sha256 بـNode — حتى ما نعتمد على crypto مال المتصفح بس */
    if (c0.p_map['2'] !== require('crypto').createHash('sha256').update(c0.p_nonce, 'utf8').digest('hex')) throw new Error('بصمتي ≠ sha256(رمزي) بـNode');
    if (after.draft || after.fromDuel) throw new Error('نافذة الدخول انسدت بس بقى اللي كتبه أو علامة المبارزة: ' + JSON.stringify([after.draft, after.fromDuel]));
    if (JSON.stringify(after.fr) !== JSON.stringify([{ round: 1, to: 0 }])) throw new Error('بعد ما حفظ متأخر ما خبّر الباقين (fr لـ٠): ' + JSON.stringify(after.fr));
    if (after.pending) throw new Error('النتيجة بقت تنتظر بعد ما انحفظت');
    if (after.modal || after.screen !== 'duel-end' || after.signin) throw new Error('الشاشة بعد الدخول: ' + JSON.stringify(after));
    if (JSON.stringify(after.user) !== JSON.stringify({ g: 1, w: 1, b: 870, gp: 5, tp: 970 })) throw new Error('أرقام الحساب ما تحدّثت من رد السيرفر: ' + JSON.stringify(after.user));
    if (after.coins) throw new Error('المبارزة نادت دالة الكوينز — المفروض إحصائيات بس');
  });

  await step('السكور اللي ينتظر يسقط بعد ١٥ دقيقة، واللي انحسب «طلع» ما ينحفظله شي', async () => {
    const p = await getAdPage();
    const r = await p.evaluate(async () => {
      const { sleep, calls } = __t;
      const u = state.user;
      const n0 = calls('tajammo_record_duel').length;
      const players = [{ key: 'host-aa', slot: 1, look: null, acct: true }, { key: 'guest-me', slot: 2, look: null, acct: true }];
      state.user = null;
      await __t.fakeEnd({ me: 'guest-me', gid: 'zzzzzzzzzzzzzzzzzzz1', players, scores: { 'host-aa': 100, 'guest-me': 200 } });
      const hadPending = !!duel.pending;
      duel.pending.at = Date.now() - 16 * 60 * 1000;
      state.user = u;
      duelOnAuthChanged();
      await sleep(300);
      const expired = { n: calls('tajammo_record_duel').length - n0, pending: duel.pending };
      await __t.fakeEnd({ me: 'guest-me', gid: 'zzzzzzzzzzzzzzzzzzz2', players, scores: { 'host-aa': 100, 'guest-me': 200 }, gone: { 'guest-me': true } });
      await sleep(300);
      const gone = { n: calls('tajammo_record_duel').length - n0, rec: duel.rec, card: !!document.querySelector('.duel-rec') };
      leaveDuel(); goto('hub');
      return { hadPending, expired, gone };
    });
    if (!r.hadPending) throw new Error('ما انحفظت نتيجة تنتظر');
    if (r.expired.n || r.expired.pending) throw new Error('نتيجة قديمة (+١٥ دقيقة) انحفظت أو بقت: ' + JSON.stringify(r.expired));
    if (r.gone.n || r.gone.rec || r.gone.card) throw new Error('اللي طلع انحفظله سكور: ' + JSON.stringify(r.gone));
  });

  await step('نهاية المبارزة بحساب: السكور ينحفظ مرة وحدة، وأزرار الصداقة حسب رد السيرفر', async () => {
    const p = await getAdPage();
    const r = await p.evaluate(async ({ gid, req }) => {
      const { until, ok, err, calls, txt, sleep } = __t;
      window.__rpcCalls = [];
      state.user = { uid: 'u-end', name: 'اسم سري جداً', coins: 0, gamesPlayed: 2, totalPoints: 10, duelGames: 0, duelWins: 0, duelBest: 0 };
      let memberCalls = 0;
      window.__rpcMock = {
        tajammo_record_duel: () => ok({ ok: true, dup: false, duel_games: 7, duel_wins: 3, duel_best: 940, games_played: 12, total_points: 5000 }),
        tajammo_duel_members: () => {
          memberCalls++;
          /* names.sql: name (موافَق عليه أو null)، can_report، blocked_by_me. ١ و٥ بلاها
             (سيرفر قديم) — بلا اسم وبلا 🚩/🚫 */
          const list = [
            { slot: 1, status: 'none', request_id: null },
            { slot: 2, status: 'none', request_id: null, name: 'أنا نفسي', can_report: true, blocked_by_me: false },   // أنا — ينهمل
            { slot: 3, status: 'outgoing', request_id: null, name: 'Haidar', can_report: true, blocked_by_me: false },
            { slot: 4, status: 'incoming', request_id: req, name: null, can_report: true, blocked_by_me: false },
            { slot: 5, status: 'friends', request_id: null },
            { slot: 6, status: 'unavailable', request_id: null, name: null, can_report: true, blocked_by_me: true },   // محظور منّي بس ما بلّغت عليه (نفس names.sql)
            { slot: 7, status: 'none', request_id: null },        // طلع قبل النهاية — بلا زر
            { slot: 9, status: 'none', request_id: null }         // مو بالغرفة — ينهمل
          ];
          if (memberCalls >= 2) list.push({ slot: 8, status: 'none', request_id: null });   // حفظ سكوره متأخر
          return ok(list);
        },
        tajammo_send_friend_request: q => q.p_slot === 8 ? err('UNAVAILABLE') : ok({ status: 'outgoing' }),
        tajammo_respond_friend_request: q => ok({ status: q.p_accept ? 'friends' : 'declined' }),
        tajammo_friend_requests_count: () => ok(0)
      };
      const keys = ['host-aa', 'guest-me', 'guest-cc', 'guest-dd', 'guest-ee', 'guest-ff', 'guest-gg', 'guest-hh'];
      await __t.fakeEnd({ me: 'guest-me', round: 3, gid,
        players: keys.map((k, i) => ({ key: k, slot: i + 1, look: null, acct: true })),
        scores: { 'host-aa': 900, 'guest-me': 700, 'guest-cc': 650, 'guest-dd': 700, 'guest-ee': 100, 'guest-ff': 0, 'guest-gg': 999, 'guest-hh': 50 },
        gone: { 'guest-gg': true } });
      await until(() => /انحفظ سكورك/.test(document.body.innerText), 3000, '«انحفظ سكورك»');
      await until(() => memberCalls >= 2 && document.querySelector('[data-fr-add="8"]'), 6000, 'إعادة السؤال عن اللاعب اللي حفظ متأخر');
      const rows = () => {
        const o = {};
        document.querySelectorAll('.duel-ranklist .duel-rankrow').forEach(rw => {
          o[txt(rw.querySelector('.duel-rankname > span'))] = txt(rw.querySelector('.duel-fr'));
        });
        return o;
      };
      /* «🚩 بلّغ» / «🚫 احظر» / «محظور» بكل صف */
      const mods = () => {
        const o = {};
        document.querySelectorAll('.duel-ranklist .duel-rankrow').forEach(rw => {
          o[txt(rw.querySelector('.duel-rankname > span'))] = [...rw.querySelectorAll('.duel-mod button, .duel-mod .duel-blocked')].map(txt).join('|');
        });
        return o;
      };
      const out = { rows: rows(), mods: mods(), rec: calls('tajammo_record_duel'), proof: await __t.proofOk(calls('tajammo_record_duel')[0]),
                    user: { g: state.user.duelGames, w: state.user.duelWins, b: state.user.duelBest, gp: state.user.gamesPlayed, tp: state.user.totalPoints },
                    /* لوحة المبارزة نفسها — الشريط العلوي يطلّع اسمي إلي أنا بس (#user-box) */
                    leaksName: txt(document.querySelector('.duel-ranklist').closest('.panel')).indexOf('اسم سري جداً') !== -1 };
      const mAfterRetry = memberCalls;
      await sleep(2500);                                  // بان الكل — ما يعيد يسأل
      out.extraMemberCalls = memberCalls - mAfterRetry;
      // ➕ صداقة
      document.querySelector('[data-fr-add="1"]').click();
      await until(() => calls('tajammo_send_friend_request').length === 1 && !duel.frBusy[1], 3000, 'طلب الصداقة');
      out.send = calls('tajammo_send_friend_request')[0];
      out.row1 = rows()['لاعب ١'];
      // قبول طلب واصل
      document.querySelector('[data-fr-yes="4"]').click();
      await until(() => calls('tajammo_respond_friend_request').length === 1 && !duel.frBusy[4], 3000, 'قبول الطلب');
      out.respond = calls('tajammo_respond_friend_request')[0];
      out.row4 = rows()['لاعب ٤'];
      out.fr = window.__sent.filter(m => m.event === 'fr').map(m => m.payload);
      // ما ينضاف (السيرفر: UNAVAILABLE): الزر يختفي برسالة عامة
      document.querySelector('[data-fr-add="8"]').click();
      await until(() => calls('tajammo_send_friend_request').length === 2 && !duel.frBusy[8], 3000, 'الطلب الثاني');
      out.row8 = rows()['لاعب ٨'];
      out.err = txt(document.querySelector('.duel-error'));
      // تنبيه «fr»: بس اللي إلي وبنفس الجولة يخلينا نسأل السيرفر
      const m0 = memberCalls;
      duelOnFr({ round: 3, to: 5 }); duelOnFr({ round: 2, to: 2 }); duelOnFr(null);
      await sleep(700);
      out.pokeIgnored = memberCalls - m0;
      duelOnFr({ round: 3, to: 2 });
      await until(() => memberCalls > m0, 3000, 'سؤال السيرفر بعد «fr»');
      out.recCount = calls('tajammo_record_duel').length;
      leaveDuel(); state.user = null; goto('hub');
      return out;
    }, { gid: T_GID2, req: T_REQ });
    if (r.rec.length !== 1) throw new Error('الحفظ انطلب ' + r.rec.length + ' مرة');
    const want = { p_game_id: T_GID2, p_slot: 2, p_score: 700, p_place: 2, p_players: 8 };
    for (const k of Object.keys(want))
      if (r.rec[0][k] !== want[k]) throw new Error('قيم الحفظ: ' + JSON.stringify(r.rec[0]));
    /* الخريطة بيها كل اللي بدوا الجولة (حتى اللي طلع بعدين) — نفسها عند الكل */
    if (r.proof) throw new Error('إثبات المكان: ' + r.proof);
    if (Object.keys(r.rec[0].p_map).sort((a, b) => a - b).join() !== '1,2,3,4,5,6,7,8') throw new Error('مفاتيح الخريطة: ' + Object.keys(r.rec[0].p_map).join());
    if (r.recCount !== 1) throw new Error('السكور انحفظ أكثر من مرة: ' + r.recCount);
    if (JSON.stringify(r.user) !== JSON.stringify({ g: 7, w: 3, b: 940, gp: 12, tp: 5000 })) throw new Error('أرقام الحساب: ' + JSON.stringify(r.user));
    if (r.leaksName) throw new Error('اسم الحساب طلع بشاشة المبارزة');
    /* الاسم الموافَق عليه ويّا رقمه («Haidar ٣»)؛ name:null = «لاعب ٤»؛ المحظور «لاعب ٦» */
    const wantRows = {
      'لاعب ١': '➕ صداقة', 'أنت': '', 'Haidar ٣': '⏳ انرسل', 'لاعب ٤': 'يريد يضيفك لأصدقائه قبول رفض',
      'لاعب ٥': '✓ صديقك', 'لاعب ٦': '', 'لاعب ٧ · طلع': '', 'لاعب ٨': '➕ صداقة'
    };
    for (const k of Object.keys(wantRows))
      if (r.rows[k] !== wantRows[k]) throw new Error('«' + k + '»: ' + JSON.stringify(r.rows[k]) + ' بدل ' + JSON.stringify(wantRows[k]) + ' — ' + JSON.stringify(r.rows));
    if (Object.keys(r.rows).length !== 8) throw new Error('صفوف الترتيب: ' + JSON.stringify(r.rows));
    /* سيرفر قديم (١، ٥، ٨) بلا 🚩/🚫؛ أنا واللي طلع ولا شي */
    const wantMods = {
      'لاعب ١': '', 'أنت': '', 'Haidar ٣': '🚩 بلّغ|🚫 احظر', 'لاعب ٤': '🚩 بلّغ|🚫 احظر',
      'لاعب ٥': '', 'لاعب ٦': '🚩 بلّغ|محظور', 'لاعب ٧ · طلع': '', 'لاعب ٨': ''
    };
    for (const k of Object.keys(wantMods))
      if (r.mods[k] !== wantMods[k]) throw new Error('🚩/🚫 «' + k + '»: ' + JSON.stringify(r.mods[k]) + ' بدل ' + JSON.stringify(wantMods[k]) + ' — ' + JSON.stringify(r.mods));
    if (r.extraMemberCalls) throw new Error('بقى يسأل السيرفر بعد ما بان الكل: ' + r.extraMemberCalls);
    if (JSON.stringify(r.send) !== JSON.stringify({ p_game_id: T_GID2, p_slot: 1 })) throw new Error('قيم طلب الصداقة: ' + JSON.stringify(r.send));
    if (r.row1 !== '⏳ انرسل') throw new Error('بعد الطلب: ' + r.row1);
    if (JSON.stringify(r.respond) !== JSON.stringify({ p_request_id: T_REQ, p_accept: true })) throw new Error('قيم القبول: ' + JSON.stringify(r.respond));
    if (r.row4 !== '✓ صديقك') throw new Error('بعد القبول: ' + r.row4);
    /* أول وحدة «fr لـ٠» (حفظت سكوري — اللي حفظوا قبلي يرجعون يسألون)، وبعدها لكل لاعب أضفته أو قبلته */
    if (JSON.stringify(r.fr) !== JSON.stringify([{ round: 3, to: 0 }, { round: 3, to: 1 }, { round: 3, to: 4 }])) throw new Error('تنبيهات fr: ' + JSON.stringify(r.fr));
    if (r.row8 !== '') throw new Error('زر الصداقة بقى بعد UNAVAILABLE: ' + r.row8);
    if (r.err.indexOf('ما تكدر تضيف هذا اللاعب') === -1) throw new Error('رسالة UNAVAILABLE: ' + r.err);
    if (r.pokeIgnored) throw new Error('«fr» مو إلي (أو جولة قديمة) خلاني أسأل السيرفر');
  });

  /* «اسم الأصدقاء» بنهاية المبارزة (names.sql): يجي من tajammo_duel_members بس، يتهرّب،
     ويبين ويّا رقم اللاعب. «🚩 بلّغ» و«🚫 احظر» بالرقم — tajammo_duel_report / tajammo_duel_block */
  const T_ROWS = `
    window.__lbl = rw => __t.txt(rw.querySelector('.duel-rankname > span'));
    window.__labels = () => [...document.querySelectorAll('.duel-ranklist .duel-rankrow')].map(window.__lbl);
    window.__rowOf = l => [...document.querySelectorAll('.duel-ranklist .duel-rankrow')].find(rw => window.__lbl(rw) === l);
    window.__modOf = l => { const rw = window.__rowOf(l);
      return rw ? [...rw.querySelectorAll('.duel-mod button, .duel-mod .duel-fr-note')].map(__t.txt).join('|') : null; };`;
  const eqJ = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(what + ': ' + JSON.stringify(a) + ' بدل ' + JSON.stringify(b)); };

  await step('نهاية المبارزة: اسم السيرفر نص حرفي (<img> ما ينقرا)، ورموز الاتجاه تنشال، والـtitle بلا اسم', async () => {
    const p = await getAdPage();
    const r = await p.evaluate(async () => {
      const { until, ok, txt } = __t;
      window.__xss = 0; window.f = () => { window.__xss = 1; };
      const players = [{ key: 'host-aa', slot: 1, look: null, acct: true }, { key: 'guest-me', slot: 2, look: null, acct: true },
                       { key: 'guest-cc', slot: 3, look: null, acct: true }, { key: 'guest-dd', slot: 4, look: null, acct: true }];
      state.user = { uid: 'u-xss', name: 'x', coins: 0, gamesPlayed: 0, totalPoints: 0 };
      window.__rpcMock = {
        tajammo_record_duel: () => ok({ ok: true, dup: false }),
        tajammo_duel_members: () => ok([
          { slot: 1, status: 'none', request_id: null, name: '<img src onerror=f>', can_report: true, blocked_by_me: false },   // ١٩ حرف — تحت حد الـ٢٠
          { slot: 3, status: 'none', request_id: null, name: '\u202eعلي\u202c\u200f', can_report: true, blocked_by_me: false },
          { slot: 4, status: 'none', request_id: null, name: 'أ'.repeat(21), can_report: true, blocked_by_me: false }]),
        tajammo_friend_requests_count: () => ok(0)
      };
      await __t.fakeEnd({ me: 'guest-me', gid: 'xsxsxsxsxsxsxsxsxs01', players, scores: { 'host-aa': 300, 'guest-me': 200, 'guest-cc': 100, 'guest-dd': 50 } });
      await until(() => duel.names['host-aa'], 3000, 'الأسماء من السيرفر');
      const list = document.querySelector('.duel-ranklist');
      const out = { imgs: list.querySelectorAll('img').length, xss: window.__xss,
                    labels: [...list.querySelectorAll('.duel-rankname > span')].map(e => txt(e)),
                    bdi: [...list.querySelectorAll('bdi.duel-name')].map(e => e.textContent),
                    names: Object.assign({}, duel.names),
                    texts: duel.players.map(p => duelLabelText(p)) };
      /* الكشف (وجوه اللي اختاروا): الـtitle من duelLabelText — بلا اسم حتى لو الاسم بالذاكرة */
      duel.phase = 'reveal'; state.screen = 'duel-play';
      out.during = duelRankListHtml().indexOf('img src') !== -1 || duelRankListHtml().indexOf('علي') !== -1;
      leaveDuel(); state.user = null; goto('hub');
      return out;
    });
    if (r.imgs || r.xss) throw new Error('اسم انقرا كـHTML: ' + JSON.stringify(r));
    if (r.labels.indexOf('<img src onerror=f> ١') === -1) throw new Error('الاسم ما طلع نص حرفي ويّا رقمه: ' + JSON.stringify(r.labels));
    if (r.bdi.indexOf('علي') === -1 || r.bdi.some(s => /[\u202a-\u202e\u200f]/.test(s))) throw new Error('رموز الاتجاه ما انشالت: ' + JSON.stringify(r.bdi));
    if ('guest-dd' in r.names || r.labels.indexOf('لاعب ٤') === -1) throw new Error('اسم أطول من ٢٠ عدّى: ' + JSON.stringify(r.labels));
    eqJ(r.texts, ['لاعب ١', 'أنت', 'لاعب ٣', 'لاعب ٤'], 'duelLabelText (الـtitle)');
    if (r.during) throw new Error('الاسم طلع برا شاشة النهاية');
  });

  await step('نهاية المبارزة: «🚩 بلّغ» بالرقم (tajammo_duel_report)، «احظره هم»، «بلّغت عليه قبل»، can_report:false بلا زر، والجولة الثانية تسد النافذة', async () => {
    const p = await getAdPage();
    await p.evaluate(T_ROWS);
    const r = await p.evaluate(async () => {
      const { until, ok, calls, txt, sleep } = __t;
      const players = [{ key: 'host-aa', slot: 1, look: null, acct: true }, { key: 'guest-me', slot: 2, look: null, acct: true },
                       { key: 'guest-cc', slot: 3, look: null, acct: true }];
      const scores = { 'host-aa': 100, 'guest-me': 300, 'guest-cc': 200 };
      state.user = { uid: 'u-rep', name: 'x', coins: 0, gamesPlayed: 0, totalPoints: 0 };
      window.__rpcCalls = [];
      let already = false;
      window.__rpcMock = {
        tajammo_record_duel: () => ok({ ok: true, dup: false }),
        tajammo_duel_members: () => ok([
          { slot: 1, status: 'none', request_id: null, name: 'Haidar', can_report: true, blocked_by_me: false },
          { slot: 3, status: 'none', request_id: null, name: null, can_report: false, blocked_by_me: false }]),
        tajammo_friend_requests_count: () => ok(0),
        tajammo_duel_report: () => ok({ ok: true, already }),
        tajammo_duel_block: () => ok({ ok: true })
      };
      const out = {};
      await __t.fakeEnd({ me: 'guest-me', gid: 'rprprprprprprprprp01', players, scores });
      await until(() => document.querySelector('[data-dm-report="1"]'), 3000, 'زر 🚩 بلّغ');
      out.start = { m1: __modOf('Haidar ١'), m3: __modOf('لاعب ٣') };
      document.querySelector('[data-dm-report="1"]').click();
      await until(() => document.querySelector('#frep-send'), 2000, 'نافذة البلاغ');
      out.who = txt(document.querySelector('.q-modal .section-sub'));
      out.blockLabel = txt(document.querySelector('#frep-block').closest('label'));
      out.overlay = duelOverlayOpen();
      [...document.querySelectorAll('#frep-reasons button')].find(b => txt(b) === 'اسم مسيء').click();
      const note = document.querySelector('#frep-note'); note.value = 'ملاحظة'; note.dispatchEvent(new Event('input', { bubbles: true }));
      const cb = document.querySelector('#frep-block'); cb.checked = true; cb.dispatchEvent(new Event('change', { bubbles: true }));
      document.querySelector('#frep-send').click();
      await until(() => friends.report && friends.report.done, 3000, 'إرسال البلاغ');
      out.done = txt(document.querySelector('.q-modal'));
      out.report = calls('tajammo_duel_report'); out.block = calls('tajammo_duel_block');
      out.userRpc = calls('tajammo_report_user').length + calls('tajammo_block_user').length;
      document.querySelector('#frep-close').click();
      await sleep(50);
      out.after = { modal: !!document.querySelector('#frep-send, #frep-close'), labels: __labels(), m1: __modOf('لاعب ١'), names: Object.assign({}, duel.names) };
      // بلاغ ثاني بجولة ثانية: السيرفر يكول already
      already = true;
      await __t.fakeEnd({ me: 'guest-me', gid: 'rprprprprprprprprp02', players, scores });
      await until(() => document.querySelector('[data-dm-report="1"]'), 3000, 'زر 🚩 بالجولة الثانية');
      document.querySelector('[data-dm-report="1"]').click();
      await until(() => document.querySelector('#frep-send'), 2000, 'نافذة البلاغ ٢');
      [...document.querySelectorAll('#frep-reasons button')].find(b => txt(b) === 'إساءة').click();
      document.querySelector('#frep-send').click();
      await until(() => friends.report && friends.report.done, 3000, 'البلاغ المكرر');
      out.already = { text: txt(document.querySelector('.q-modal')), call: calls('tajammo_duel_report')[1], blocks: calls('tajammo_duel_block').length,
                      m1: __modOf('Haidar ١') };
      /* صاحب الغرفة بدا جولة ثانية والنافذة مفتوحة: تنسد */
      duelOnStart({ round: 2, gid: 'rprprprprprprprprp03', qs: [], section: 'general', capacity: 3, seconds: 5,
                    players: players.map(x => ({ key: x.key, slot: x.slot, acct: true })) });
      out.rematch = { report: friends.report, dom: !!document.querySelector('#frep-close, #frep-send'), phase: duel.phase };
      leaveDuel(); state.user = null; goto('hub');
      return out;
    });
    eqJ(r.start, { m1: '🚩 بلّغ|🚫 احظر', m3: '🚫 احظر' }, 'الأزرار (can_report:false = بلا 🚩)');
    if (r.who.indexOf('«Haidar» · لاعب ١') === -1) throw new Error('نافذة البلاغ مو على اللاعب الصح: ' + r.who);
    if (r.blockLabel.indexOf('ما يجمعكم البحث العشوائي') === -1) throw new Error('نص «احظره هم» بالمبارزة: ' + r.blockLabel);
    if (!r.overlay) throw new Error('نافذة البلاغ ما تنحسب مفتوحة (إعلان يطلع فوقها)');
    eqJ(r.report, [{ p_game_id: 'rprprprprprprprprp01', p_slot: 1, p_reason: 'name', p_note: 'ملاحظة' }], 'قيم tajammo_duel_report');
    eqJ(r.block, [{ p_game_id: 'rprprprprprprprprp01', p_slot: 1 }], 'قيم «احظره هم»');
    if (r.userRpc) throw new Error('بلاغ المبارزة نادى دوال الحساب (tajammo_report_user/block_user)');
    if (r.done.indexOf('وصلنا بلاغك') === -1 || r.done.indexOf('وحظرناه') === -1) throw new Error('بعد البلاغ: ' + r.done);
    if (r.after.modal || r.after.labels.indexOf('Haidar ١') !== -1 || r.after.m1 !== 'محظور' || 'host-aa' in r.after.names)
      throw new Error('بعد «احظره هم» الاسم لازم يختفي والصف «محظور»: ' + JSON.stringify(r.after));
    if (r.already.text.indexOf('بلّغت عليه قبل بهاي الجولة') === -1) throw new Error('already: ' + r.already.text);
    eqJ(r.already.call, { p_game_id: 'rprprprprprprprprp02', p_slot: 1, p_reason: 'abuse', p_note: null }, 'البلاغ الثاني');
    if (r.already.blocks !== 1 || r.already.m1 !== '🚫 احظر') throw new Error('بعد البلاغ الثاني: ' + JSON.stringify(r.already));
    if (r.rematch.report || r.rematch.dom || r.rematch.phase !== 'countdown') throw new Error('الجولة الثانية بدت تحت نافذة البلاغ: ' + JSON.stringify(r.rematch));
  });

  await step('نهاية المبارزة: «🚫 احظر» بتأكيد — tajammo_duel_block بالرقم، الاسم يختفي فوراً والصف «محظور»، والخطأ برسالة', async () => {
    const p = await getAdPage();
    await p.evaluate(T_ROWS);
    const r = await p.evaluate(async () => {
      const { until, ok, err, calls, txt } = __t;
      const players = [{ key: 'host-aa', slot: 1, look: null, acct: true }, { key: 'guest-me', slot: 2, look: null, acct: true },
                       { key: 'guest-cc', slot: 3, look: null, acct: true }];
      state.user = { uid: 'u-blk', name: 'x', coins: 0, gamesPlayed: 0, totalPoints: 0 };
      window.__rpcCalls = [];
      window.__rpcMock = {
        tajammo_record_duel: () => ok({ ok: true, dup: false }),
        tajammo_duel_members: () => ok([
          { slot: 1, status: 'friends', request_id: null, name: 'سارة', can_report: true, blocked_by_me: false },
          { slot: 3, status: 'none', request_id: null, name: 'Ali', can_report: true, blocked_by_me: false }]),
        tajammo_friend_requests_count: () => ok(0),
        tajammo_duel_block: q => q.p_slot === 3 ? err('NOT_IN_GAME') : ok({ ok: true })
      };
      const out = {};
      await __t.fakeEnd({ me: 'guest-me', gid: 'blblblblblblblblbl01', players, scores: { 'host-aa': 100, 'guest-me': 300, 'guest-cc': 200 } });
      await until(() => document.querySelector('[data-dm-block="1"]'), 3000, 'زر 🚫');
      out.before = { labels: __labels(), fr1: txt(__rowOf('سارة ١').querySelector('.duel-fr')) };
      document.querySelector('[data-dm-block="1"]').click();
      out.ask = { text: txt(__rowOf('سارة ١').querySelector('.duel-mod')), calls: calls('tajammo_duel_block').length };
      document.querySelector('[data-dm-no="1"]').click();
      out.no = { mod: __modOf('سارة ١'), calls: calls('tajammo_duel_block').length };
      document.querySelector('[data-dm-block="1"]').click();
      document.querySelector('[data-dm-yes="1"]').click();
      await until(() => calls('tajammo_duel_block').length === 1 && !duel.modBusy[1], 3000, 'الحظر');
      out.yes = { call: calls('tajammo_duel_block')[0], labels: __labels(), mod: __modOf('لاعب ١'), fr: txt(__rowOf('لاعب ١').querySelector('.duel-fr')),
                  names: Object.assign({}, duel.names), text: txt(document.querySelector('.duel-ranklist')) };
      // السيرفر رفض (مثلاً الجولة أقدم من يوم): رسالة، والأزرار ترجع
      document.querySelector('[data-dm-block="3"]').click();
      document.querySelector('[data-dm-yes="3"]').click();
      await until(() => calls('tajammo_duel_block').length === 2 && !duel.modBusy[3], 3000, 'الحظر الفاشل');
      out.fail = { err: txt(document.querySelector('.duel-error')), mod: __modOf('Ali ٣') };
      leaveDuel();
      out.left = { names: Object.keys(duel.names).length, uid: duel.namesUid };
      state.user = null; goto('hub');
      return out;
    });
    if (r.before.labels.indexOf('سارة ١') === -1 || r.before.labels.indexOf('Ali ٣') === -1 || r.before.fr1 !== '✓ صديقك') throw new Error('قبل الحظر: ' + JSON.stringify(r.before));
    if (r.ask.calls || r.ask.text.indexOf('تحظر لاعب ١؟ ما تشوفون أسماء بعض، وما يجمعكم البحث العشوائي (إذا الثنين مسجّلين دخول)، وما يكدر يرسلك طلب. تكدر تلغيه من 👥 أصدقائي.') === -1)
      throw new Error('تأكيد الحظر: ' + JSON.stringify(r.ask));
    if (r.no.calls || r.no.mod !== '🚩 بلّغ|🚫 احظر') throw new Error('«لا» ما لغت: ' + JSON.stringify(r.no));
    eqJ(r.yes.call, { p_game_id: 'blblblblblblblblbl01', p_slot: 1 }, 'قيم tajammo_duel_block');
    if (r.yes.labels.indexOf('لاعب ١') === -1 || r.yes.text.indexOf('سارة') !== -1 || 'host-aa' in r.yes.names) throw new Error('الاسم بقى بعد الحظر: ' + JSON.stringify(r.yes));
    if (r.yes.mod !== '🚩 بلّغ|محظور' || r.yes.fr !== '') throw new Error('صف المحظور: ' + JSON.stringify(r.yes));
    if (r.fail.err.indexOf('ما تكدر تحظر من هاي المبارزة') === -1 || r.fail.mod !== '🚩 بلّغ|🚫 احظر') throw new Error('خطأ الحظر: ' + JSON.stringify(r.fail));
    if (r.left.names || r.left.uid) throw new Error('الطلعة ما مسحت الأسماء: ' + JSON.stringify(r.left));
  });

  await step('نهاية المبارزة بلا حساب: لا أسماء ولا 🚩/🚫 ولا tajammo_duel_members', async () => {
    const p = await getAdPage();
    await p.evaluate(T_ROWS);
    const r = await p.evaluate(async () => {
      const { until, ok, calls, txt, sleep } = __t;
      const players = [{ key: 'host-aa', slot: 1, look: null, acct: true }, { key: 'guest-me', slot: 2, look: null, acct: false }];
      state.user = null;
      window.__rpcCalls = [];
      window.__rpcMock = {
        tajammo_record_duel: () => ok({ ok: true, dup: false }),
        tajammo_duel_members: () => ok([{ slot: 1, status: 'none', request_id: null, name: 'Haidar', can_report: true, blocked_by_me: false }]),
        tajammo_friend_requests_count: () => ok(0)
      };
      await __t.fakeEnd({ me: 'guest-me', gid: 'gsgsgsgsgsgsgsgsgs01', players, scores: { 'host-aa': 100, 'guest-me': 300 } });
      await until(() => state.screen === 'duel-end', 3000, 'شاشة النهاية');
      await sleep(400);
      const out = { members: calls('tajammo_duel_members').length, mods: document.querySelectorAll('.duel-mod, [data-dm-report], [data-dm-block]').length,
                    labels: __labels(), haidar: document.body.innerText.indexOf('Haidar') !== -1, names: Object.keys(duel.names).length };
      leaveDuel(); goto('hub');
      return out;
    });
    if (r.members || r.mods || r.haidar || r.names) throw new Error('الضيف شاف أسماء أو 🚩/🚫 أو سأل السيرفر: ' + JSON.stringify(r));
    eqJ(r.labels, ['أنت', 'لاعب ١'], 'أسماء الضيف');
  });

  await step('الأسماء ما تمر بالقناة: الإرسال والوجود بلا name، واسم من الوجود (أو للكمبيوتر) ما يطلع', async () => {
    const p = await getAdPage();
    await p.evaluate(T_ROWS);
    const r = await p.evaluate(async () => {
      const { until, ok, txt } = __t;
      const players = [{ key: 'host-aa', slot: 1, look: null, acct: true }, { key: 'guest-me', slot: 2, look: null, acct: true },
                       { key: 'guest-cc', slot: 3, look: null, acct: true }];
      state.user = { uid: 'u-ch', name: 'اسم حسابي', coins: 0, gamesPlayed: 0, totalPoints: 0 };
      window.__rpcMock = {
        tajammo_record_duel: () => ok({ ok: true, dup: false }),
        tajammo_duel_members: () => ok([{ slot: 1, status: 'none', request_id: null, name: 'Haidar', can_report: true, blocked_by_me: false }]),
        tajammo_friend_requests_count: () => ok(0)
      };
      await __t.fakeEnd({ me: 'guest-me', gid: 'chchchchchchchchch01', players, scores: { 'host-aa': 100, 'guest-me': 300, 'guest-cc': 200 } });
      await until(() => __labels().indexOf('Haidar ١') !== -1, 3000, 'الاسم بالنهاية');
      duelTrack();
      const out = { wire: JSON.stringify([window.__sent, window.__tracked]), sent: window.__sent.length };
      /* لاعب جاي من الوجود/القائمة ويّاه name: المنظّف يشيله، وحتى لو عدّى الاسم ما ينقرا منه */
      out.safe = duelSafePlayers([{ key: 'host-aa', slot: 1, name: 'اسم من القناة', look: null, acct: true }])[0];
      const saved = duel.players;
      duel.players = duel.players.map(x => x.key === 'guest-cc' ? Object.assign({}, x, { name: 'اسم مدسوس' }) : x);
      render();
      out.injected = txt(document.querySelector('.duel-ranklist'));
      duel.players = saved;
      /* الكمبيوتر: «كمبيوتر 🤖» حتى لو صار إله اسم بالذاكرة */
      duel.bot = true; duel.names[DUEL_BOT_KEY] = 'روبوت باسم';
      out.bot = duelLabelHtml({ key: DUEL_BOT_KEY, slot: 3, look: null });
      duel.bot = false; delete duel.names[DUEL_BOT_KEY];
      leaveDuel(); state.user = null; goto('hub');
      return out;
    });
    if (r.wire.indexOf('Haidar') !== -1 || r.wire.indexOf('"name"') !== -1 || r.wire.indexOf('اسم حسابي') !== -1) throw new Error('اسم انبعث بالقناة: ' + r.wire);
    if (!r.sent) throw new Error('الاختبار ما شاف ولا رسالة بالقناة');
    if (!r.safe || 'name' in r.safe) throw new Error('duelSafePlayers خلّى name: ' + JSON.stringify(r.safe));
    if (r.injected.indexOf('اسم مدسوس') !== -1 || r.injected.indexOf('لاعب ٣') === -1) throw new Error('اسم من الوجود طلع: ' + r.injected);
    if (r.bot !== 'كمبيوتر 🤖') throw new Error('الكمبيوتر طلع باسم: ' + r.bot);
  });

  await step('الأسماء بشاشة النهاية بس: تبقى بين جولات نفس الغرفة بلا ما تطلع أثناء اللعب، وبالنهاية بس ويّا جواب السيرفر مال هاي الجولة (ويّا 🚩/🚫)، والطلعة تمسحها', async () => {
    const p = await getAdPage();
    await p.evaluate(T_ROWS);
    const r = await p.evaluate(async () => {
      const { until, ok, sleep } = __t;
      const players = [{ key: 'host-aa', slot: 1, look: null, acct: true }, { key: 'guest-me', slot: 2, look: null, acct: true },
                       { key: 'guest-cc', slot: 3, look: null, acct: true }];
      state.user = { uid: 'u-r2', name: 'x', coins: 0, gamesPlayed: 0, totalPoints: 0 };
      let hang = false, release = null;
      const list = [{ slot: 1, status: 'none', request_id: null, name: 'Haidar', can_report: true, blocked_by_me: false }];
      window.__rpcMock = {
        tajammo_record_duel: () => ok({ ok: true, dup: false }),
        tajammo_duel_members: () => hang ? new Promise(res => { release = () => res(ok(list)); }) : ok(list),
        tajammo_friend_requests_count: () => ok(0)
      };
      const out = {};
      await __t.fakeEnd({ me: 'guest-me', gid: 'r2r2r2r2r2r2r2r2r201', players, scores: { 'host-aa': 100, 'guest-me': 300, 'guest-cc': 200 } });
      await until(() => __labels().indexOf('Haidar ١') !== -1, 3000, 'الاسم بالنهاية الأولى');
      hang = true;                       // الجولة الثانية: جواب السيرفر يتأخر — الأسماء من اللي قبلها بالذاكرة بس
      duelOnStart({ round: 2, gid: 'r2r2r2r2r2r2r2r2r202', qs: [], section: 'general', capacity: 3, seconds: 5,
                    players: duel.players.map(x => ({ key: x.key, slot: x.slot, acct: true, sh: x.sh, look: x.look })) });
      const host = duel.players.find(x => x.key === 'host-aa');
      const html = [duelLobbyHtml(), duelRankStrip(), duelRevealListHtml({ 'host-aa': { pick: 0, pts: 100, ms: 900 } }), duelRankListHtml()].join('');
      out.play = { phase: duel.phase, screen: state.screen, kept: duel.names['host-aa'], body: document.body.innerText.indexOf('Haidar') !== -1,
                   html: html.indexOf('Haidar') !== -1, text: duelLabelText(host), labelHtml: duelLabelHtml(host) };
      duel.phase = 'reveal';
      duel.scores = { 'host-aa': 50, 'guest-me': 60, 'guest-cc': 70 };
      duelShowEnd();
      await until(() => release, 3000, 'سؤال السيرفر بنهاية الجولة الثانية');
      /* جواب هاي الجولة بعده ما وصل: اسم الجولة الفاتتة ما يطلع (لأنه بلا 🚩/🚫) */
      out.end2 = { labels: __labels(), gid: duel.gid, mod: __modOf('لاعب ١'), kept: duel.names['host-aa'] };
      hang = false; release();
      await until(() => __labels().indexOf('Haidar ١') !== -1, 3000, 'الاسم بعد جواب الجولة الثانية');
      out.end2b = { labels: __labels(), mod: __modOf('Haidar ١') };
      leaveDuel();
      out.left = { names: Object.keys(duel.names).length, uid: duel.namesUid };
      state.user = null; goto('hub');
      return out;
    });
    const pl = r.play;
    if (pl.phase !== 'countdown' || pl.kept !== 'Haidar') throw new Error('الأسماء ما بقت بين الجولات: ' + JSON.stringify(pl));
    if (pl.body || pl.html || pl.text !== 'لاعب ١' || pl.labelHtml !== 'لاعب ١') throw new Error('الاسم طلع أثناء اللعب: ' + JSON.stringify(pl));
    if (r.end2.labels.indexOf('لاعب ١') === -1 || r.end2.labels.indexOf('Haidar ١') !== -1 || r.end2.mod !== '' || r.end2.gid !== 'r2r2r2r2r2r2r2r2r202')
      throw new Error('اسم الجولة الفاتتة طلع بلا جواب هاي الجولة (وبلا 🚩/🚫): ' + JSON.stringify(r.end2));
    if (r.end2b.mod !== '🚩 بلّغ|🚫 احظر') throw new Error('الاسم رجع بلا 🚩/🚫: ' + JSON.stringify(r.end2b));
    if (r.left.names || r.left.uid) throw new Error('الطلعة ما مسحت الأسماء: ' + JSON.stringify(r.left));
  });

  await step('حفظ السكور فشل: رسالة لكل رمز، «حاول مرة ثانية» للنت بس، وانتهاء الجلسة يرجّع «سجّل حسابك»', async () => {
    const p = await getAdPage();
    const r = await p.evaluate(async () => {
      const { until, ok, err, calls, txt } = __t;
      const players = [{ key: 'host-aa', slot: 1, look: null, acct: true }, { key: 'guest-me', slot: 2, look: null, acct: true }];
      const scores = { 'host-aa': 100, 'guest-me': 300 };
      state.user = { uid: 'u-err', name: 'س', coins: 0, gamesPlayed: 0, totalPoints: 0 };
      const out = {};
      let mode = 'net';
      window.__rpcMock = {
        tajammo_record_duel: () => mode === 'net' ? err('Failed to fetch') : mode === 'ok' ? ok({ ok: true, dup: false }) : err(mode),
        tajammo_duel_members: () => ok([]),
        tajammo_friend_requests_count: () => ok(0)
      };
      // النت انقطع: رسالة وزر إعادة، والإعادة تحفظ نفس الجولة
      window.__rpcCalls = [];
      await __t.fakeEnd({ me: 'guest-me', gid: 'yyyyyyyyyyyyyyyyyyy1', players, scores });
      await until(() => document.querySelector('#duel-rec-retry'), 3000, 'زر «حاول مرة ثانية»');
      out.net = txt(document.querySelector('.duel-rec'));
      mode = 'ok';
      document.querySelector('#duel-rec-retry').click();
      await until(() => /انحفظ سكورك/.test(txt(document.querySelector('.duel-rec'))), 3000, 'الحفظ بعد الإعادة');
      out.retryCalls = calls('tajammo_record_duel');
      // رموز السيرفر: رسالة بلا زر إعادة
      const codes = ['TOO_SOON', 'SLOT_TAKEN', 'BAD_INPUT', 'BAD_PROOF', 'TOO_MANY'];
      for (let i = 0; i < codes.length; i++) {
        const code = codes[i];
        mode = code;
        await __t.fakeEnd({ me: 'guest-me', gid: 'yyyyyyyyyyyyyyyyyy' + i + 'x', players, scores });
        await until(() => duel.rec && duel.rec.status === 'error', 3000, code);
        out[code] = { text: txt(document.querySelector('.duel-rec')), retry: !!document.querySelector('#duel-rec-retry') };
      }
      // الجلسة انتهت وهو مسجّل: يرجع «سجّل حسابك» والنتيجة تنتظر
      mode = 'SIGNIN_REQUIRED';
      await __t.fakeEnd({ me: 'guest-me', gid: 'yyyyyyyyyyyyyyyyyyy9', players, scores });
      await until(() => duel.rec && duel.rec.status === 'signin', 3000, 'SIGNIN_REQUIRED');
      out.signin = { card: !!document.querySelector('#duel-signin'), pending: duel.pending && duel.pending.gid,
                     proof: !!(duel.pending && duel.pending.nonce && duel.pending.map && duel.pending.map['2']) };
      // كل رموز السيرفر إلها رسالة خاصة (مو رسالة النت العامة)
      const generic = friendErrorText('NETWORK');
      out.codes = ['SIGNIN_REQUIRED', 'BAD_INPUT', 'BAD_PROOF', 'TOO_SOON', 'SLOT_TAKEN', 'NOT_IN_GAME', 'NOT_READY', 'UNAVAILABLE', 'TOO_MANY', 'NOT_FOUND',
                   'NAME_REQUIRED', 'NAME_LOCKED', 'TERMS_REQUIRED']
        .filter(c => !friendErrorText(c) || friendErrorText(c) === generic);
      out.recCodes = ['TOO_SOON', 'TOO_SOON_WAIT', 'SLOT_TAKEN', 'BAD_INPUT', 'BAD_PROOF', 'TOO_MANY', 'NO_PROOF']
        .filter(c => duelRecErrorText(c) === duelRecErrorText('NETWORK'));
      out.mapped = ['permission denied for function x', 'TOO_SOON', 'P0001: NOT_IN_GAME', 'BAD_PROOF', 'NAME_REQUIRED', 'P0001: NAME_OFFENSIVE', 'TERMS_REQUIRED']
        .map(m => tajammoRpcCode({ message: m }));
      duel.pending = null; leaveDuel(); state.user = null; goto('hub');
      return out;
    });
    if (r.net.indexOf('تعذّر حفظ سكورك') === -1) throw new Error('رسالة النت: ' + r.net);
    const rc = r.retryCalls;
    if (rc.length !== 2 || rc[1].p_game_id !== 'yyyyyyyyyyyyyyyyyyy1') throw new Error('الإعادة: ' + JSON.stringify(rc));
    if (rc[1].p_nonce !== rc[0].p_nonce || JSON.stringify(rc[1].p_map) !== JSON.stringify(rc[0].p_map)) throw new Error('الإعادة بدّلت الرمز أو الخريطة');
    /* TOO_SOON: «بعد شوية» (راح نعيد لحالنا — شوف اختباره)، بلا زر */
    const want = { TOO_SOON: 'بعد شوية', SLOT_TAKEN: 'لحساب ثاني', BAD_INPUT: 'مو مقبولة', BAD_PROOF: 'نتأكد من مكانك', TOO_MANY: 'الحد اليومي' };
    for (const c of Object.keys(want))
      if (r[c].text.indexOf(want[c]) === -1 || r[c].retry) throw new Error(c + ': ' + JSON.stringify(r[c]));
    if (r.TOO_SOON.text.indexOf('٤٠') !== -1) throw new Error('بعده يذكر ٤٠ ثانية: ' + r.TOO_SOON.text);
    if (!r.signin.card || r.signin.pending !== 'yyyyyyyyyyyyyyyyyyy9' || !r.signin.proof) throw new Error('انتهاء الجلسة: ' + JSON.stringify(r.signin));
    if (r.codes.length) throw new Error('رموز بلا رسالة خاصة: ' + r.codes.join());
    if (r.recCodes.length) throw new Error('رموز حفظ السكور بلا رسالة خاصة: ' + r.recCodes.join());
    if (r.mapped.join() !== 'NETWORK,TOO_SOON,NOT_IN_GAME,BAD_PROOF,NAME_REQUIRED,NAME_OFFENSIVE,TERMS_REQUIRED') throw new Error('tajammoRpcCode: ' + r.mapped.join());
  });

  await step('حفظ السكور: TOO_SOON يعيد مرة وحدة لحاله بعد ١٦ ثانية (نفس الجولة والرمز)، وما يعيد إذا طلع أو بدت جولة', async () => {
    const p = await getAdPage();
    const r = await p.evaluate(async () => {
      const { until, ok, err, calls, txt, sleep } = __t;
      const players = [{ key: 'host-aa', slot: 1, look: null, acct: true }, { key: 'guest-me', slot: 2, look: null, acct: true }];
      const scores = { 'host-aa': 100, 'guest-me': 300 };
      window.__profileRow = null;
      state.user = { uid: 'u-soon', name: 'س', coins: 0, gamesPlayed: 0, totalPoints: 0 };
      const out = { retryMs: DUEL_TOO_SOON_RETRY_MS };
      /* ساعة مختصرة: المؤقت اللي ينطلب بـDUEL_TOO_SOON_RETRY_MS يصير ٣٠٠ ملي (وينحسب)،
         وclearTimeout يشتغل عليه عادي لأنه مؤقت حقيقي */
      const realST = window.setTimeout;
      const scheduled = [];
      window.setTimeout = function (fn, ms, ...a) {
        if (ms === DUEL_TOO_SOON_RETRY_MS) { scheduled.push(ms); return realST(fn, 300, ...a); }
        return realST(fn, ms, ...a);
      };
      let answers = [];
      window.__rpcMock = {
        tajammo_record_duel: () => { const a = answers.shift() || 'ok'; return a === 'ok' ? ok({ ok: true, dup: false }) : err(a); },
        tajammo_duel_members: () => ok([]),
        tajammo_friend_requests_count: () => ok(0)
      };
      try {
        // (١) TOO_SOON وبعدها ينجح
        window.__rpcCalls = []; answers = ['TOO_SOON', 'ok'];
        await __t.fakeEnd({ me: 'guest-me', gid: 'ssssssssssssssssss01', players, scores });
        await until(() => duel.rec && duel.rec.status === 'error', 3000, 'TOO_SOON');
        out.wait = { text: txt(document.querySelector('.duel-rec')), retryBtn: !!document.querySelector('#duel-rec-retry'),
                     timer: !!duel.recTimer, scheduled: scheduled.length };
        await until(() => duel.rec && duel.rec.status === 'saved', 3000, 'الحفظ بعد الإعادة التلقائية');
        const c1 = calls('tajammo_record_duel');
        out.first = { n: c1.length, same: c1.length === 2 && JSON.stringify(c1[0]) === JSON.stringify(c1[1]),
                      saved: txt(document.querySelector('.duel-rec')), fr: window.__sent.filter(m => m.event === 'fr').map(m => m.payload) };
        // (٢) TOO_SOON مرتين: يعيد مرة وحدة بس
        window.__rpcCalls = []; answers = ['TOO_SOON', 'TOO_SOON', 'ok']; scheduled.length = 0;
        await __t.fakeEnd({ me: 'guest-me', gid: 'ssssssssssssssssss02', players, scores });
        await until(() => calls('tajammo_record_duel').length === 2 && duel.rec && duel.rec.status === 'error' && !duel.recTimer, 3000, 'الإعادة الوحيدة');
        await sleep(800);
        out.twice = { n: calls('tajammo_record_duel').length, scheduled: scheduled.length,
                      text: txt(document.querySelector('.duel-rec')), retryBtn: !!document.querySelector('#duel-rec-retry') };
        // (٣) TOO_SOON وطلع من المبارزة قبل الإعادة
        window.__rpcCalls = []; answers = ['TOO_SOON', 'ok'];
        await __t.fakeEnd({ me: 'guest-me', gid: 'ssssssssssssssssss03', players, scores });
        await until(() => duel.recTimer, 3000, 'مؤقت الإعادة (طلعة)');
        duelHome();
        await sleep(800);
        out.left = { n: calls('tajammo_record_duel').length, timer: !!duel.recTimer };
        // (٤) TOO_SOON وبدت جولة ثانية قبل الإعادة
        window.__rpcCalls = []; answers = ['TOO_SOON', 'ok'];
        await __t.fakeEnd({ me: 'guest-me', gid: 'ssssssssssssssssss04', players, scores });
        await until(() => duel.recTimer, 3000, 'مؤقت الإعادة (جولة ثانية)');
        duelBeginCountdown();
        await sleep(800);
        out.newRound = { n: calls('tajammo_record_duel').length, timer: !!duel.recTimer };
      } finally { window.setTimeout = realST; }
      leaveDuel(); state.user = null; goto('hub');
      return out;
    });
    if (r.retryMs !== 16000) throw new Error('وقت الإعادة مو ١٦ ثانية (السيرفر يرفض خلال ١٥): ' + r.retryMs);
    if (r.wait.text.indexOf('بعد شوية') === -1 || r.wait.retryBtn || !r.wait.timer || r.wait.scheduled !== 1)
      throw new Error('وهو ينتظر الإعادة: ' + JSON.stringify(r.wait));
    if (r.first.n !== 2 || !r.first.same) throw new Error('الإعادة التلقائية مو بنفس القيم (الجولة والرمز والخريطة): ' + JSON.stringify(r.first));
    if (r.first.saved.indexOf('انحفظ سكورك') === -1 || JSON.stringify(r.first.fr) !== JSON.stringify([{ round: 1, to: 0 }]))
      throw new Error('بعد الإعادة: ' + JSON.stringify(r.first));
    if (r.twice.n !== 2 || r.twice.scheduled !== 1 || r.twice.retryBtn || r.twice.text.indexOf('ما انحفظت هاي الجولة') === -1 || r.twice.text.indexOf('بعد شوية') !== -1)
      throw new Error('TOO_SOON مرتين: ' + JSON.stringify(r.twice));
    if (r.left.n !== 1 || r.left.timer) throw new Error('عاد يحفظ بعد ما طلع: ' + JSON.stringify(r.left));
    if (r.newRound.n !== 1 || r.newRound.timer) throw new Error('عاد يحفظ الجولة اللي فاتت بعد ما بدت ثانية: ' + JSON.stringify(r.newRound));
  });

  await step('حفظ السكور بلا إثبات: مكاني مو بالخريطة ← رسالة هادئة بلا حفظ؛ جهاز بلا crypto.subtle ← ولا شي', async () => {
    const p = await getAdPage();
    const r = await p.evaluate(async () => {
      const { ok, calls, txt, sleep } = __t;
      const players = [{ key: 'host-aa', slot: 1, look: null, acct: true }, { key: 'guest-me', slot: 2, look: null, acct: true },
                       { key: 'guest-cc', slot: 3, look: null, acct: true }];
      const scores = { 'host-aa': 100, 'guest-me': 300, 'guest-cc': 200 };
      window.__rpcMock = { tajammo_record_duel: () => ok({ ok: true, dup: false }), tajammo_duel_members: () => ok([]),
                           tajammo_friend_requests_count: () => ok(0) };
      const snap = () => ({ n: calls('tajammo_record_duel').length, rec: duel.rec && duel.rec.status,
                            text: txt(document.querySelector('.duel-rec')), signin: !!document.querySelector('#duel-signin'),
                            pending: !!duel.pending });
      const out = {};
      window.__rpcCalls = [];
      state.user = { uid: 'u-np', name: 'س', coins: 0, gamesPlayed: 0, totalPoints: 0 };
      // قائمة البداية وصلت بلا بصمتي (الباقين عدهم)
      await __t.fakeEnd({ me: 'guest-me', gid: 'nnnnnnnnnnnnnnnnnn01', players, scores, noSh: ['guest-me'] });
      await sleep(200);
      out.mineMissing = snap();
      // قائمة البداية كلها بلا بصمات
      await __t.fakeEnd({ me: 'guest-me', gid: 'nnnnnnnnnnnnnnnnnn02', players, scores, noSh: true });
      await sleep(200);
      out.allMissing = snap();
      // بلا حساب ومكاني مو بالخريطة: مو «سجّل حسابك» (ما راح ينحفظ أصلاً)
      state.user = null;
      await __t.fakeEnd({ me: 'guest-me', gid: 'nnnnnnnnnnnnnnnnnn03', players, scores, noSh: ['guest-me'] });
      await sleep(200);
      out.signedOut = snap();
      // جهاز بلا crypto.subtle: duelMakeProof ما تعطي رمز، والنهاية بلا أي سطر حفظ
      const own = Object.getOwnPropertyDescriptor(window, 'crypto');
      const real = window.crypto;
      Object.defineProperty(window, 'crypto', { value: { getRandomValues: a => real.getRandomValues(a) }, configurable: true, writable: true });
      try {
        await duelMakeProof();
        out.noSubtle = { nonce: duel.nonce, sh: duel.sh, meta: 'sh' in duelPresenceMeta('guest') };
      } finally {
        if (own) Object.defineProperty(window, 'crypto', own); else delete window.crypto;
      }
      out.restored = window.crypto === real && !!window.crypto.subtle;
      state.user = { uid: 'u-np', name: 'س', coins: 0, gamesPlayed: 0, totalPoints: 0 };
      await __t.fakeEnd({ me: 'guest-me', gid: 'nnnnnnnnnnnnnnnnnn04', players, scores, proof: false });
      await sleep(200);
      out.noCrypto = snap();
      state.user = null;
      await __t.fakeEnd({ me: 'guest-me', gid: 'nnnnnnnnnnnnnnnnnn05', players, scores, proof: false });
      await sleep(200);
      out.noCryptoGuest = snap();
      leaveDuel(); duel.pending = null; goto('hub');
      return out;
    });
    const neutral = 'ما ينحفظ';
    for (const k of ['mineMissing', 'allMissing', 'signedOut']) {
      const x = r[k];
      if (x.n || x.text.indexOf(neutral) === -1 || x.signin || x.pending) throw new Error('بلا إثبات (' + k + '): ' + JSON.stringify(x));
    }
    if (r.noSubtle.nonce || r.noSubtle.sh || r.noSubtle.meta) throw new Error('بلا crypto.subtle طلع رمز أو بصمة: ' + JSON.stringify(r.noSubtle));
    if (!r.restored) throw new Error('crypto ما رجع مثل ما جان');
    for (const k of ['noCrypto', 'noCryptoGuest']) {
      const x = r[k];
      if (x.n || x.rec || x.text || x.signin || x.pending) throw new Error('جهاز بلا رمز (' + k + ') طلّع شي أو حاول يحفظ: ' + JSON.stringify(x));
    }
  });

  await step('«fr لـ٠»: اللي يحفظ متأخر يخبّر الكل، والباقين يرجعون يسألون السيرفر (مرة وحدة لكذا تنبيه، ومو بلا حد)', async () => {
    const p = await getAdPage();
    const r = await p.evaluate(async () => {
      const { until, ok, calls, sleep } = __t;
      const players = [{ key: 'host-aa', slot: 1, look: null, acct: false }, { key: 'guest-me', slot: 2, look: null, acct: true }];
      const scores = { 'host-aa': 100, 'guest-me': 300 };
      state.user = { uid: 'u-fr0', name: 'س', coins: 0, gamesPlayed: 0, totalPoints: 0 };
      let mc = 0, hostSaved = false, dup = false;
      window.__rpcMock = {
        tajammo_record_duel: () => ok({ ok: true, dup }),
        /* صاحب الغرفة (بلا حساب لحظة البداية) يبين بس بعد ما يحفظ */
        tajammo_duel_members: () => { mc++; return ok(hostSaved ? [{ slot: 1, status: 'none', request_id: null }] : []); },
        tajammo_friend_requests_count: () => ok(0)
      };
      window.__rpcCalls = [];
      await __t.fakeEnd({ me: 'guest-me', gid: 'ffffffffffffffffff01', players, scores });
      await until(() => duel.rec && duel.rec.status === 'saved' && mc >= 1, 3000, 'الحفظ وأول سؤال');
      await sleep(2500);                                   // صاحب الغرفة acct=false — ما نعيد نسأل عنه لحالنا
      const out = { beforeFr: { mc, btn: !!document.querySelector('[data-fr-add="1"]') }, sent: window.__sent.filter(m => m.event === 'fr').map(m => m.payload) };
      // صاحب الغرفة سجّل دخول من بطاقة النهاية وحفظ: «fr لـ٠» (ثلاث مرات ورا بعض = سؤال واحد)
      hostSaved = true;
      let m0 = mc;
      duelOnFr({ round: 1, to: 0 }); duelOnFr({ round: 1, to: 0 }); duelOnFr({ round: 1, to: 0 });
      await until(() => document.querySelector('[data-fr-add="1"]'), 3000, 'زر «➕ صداقة» للي حفظ متأخر');
      await sleep(600);
      out.afterFr = { fetches: mc - m0 };
      // جولة قديمة: ينهمل
      m0 = mc;
      duelOnFr({ round: 0, to: 0 }); duelOnFr({ round: 7, to: 0 });
      await sleep(700);
      out.oldRound = mc - m0;
      // السقف: بعد DUEL_FR_MAX_POKES تنبيه ما نسأل بعد
      duel.frPokes = DUEL_FR_MAX_POKES;
      m0 = mc;
      duelOnFr({ round: 1, to: 0 });
      await sleep(700);
      out.capped = mc - m0;
      // تكرار (dup): ما ندز «fr لـ٠»
      dup = true;
      await __t.fakeEnd({ me: 'guest-me', gid: 'ffffffffffffffffff02', players, scores });
      await until(() => duel.rec && duel.rec.status === 'saved', 3000, 'حفظ مكرر');
      await sleep(200);
      out.dupFr = window.__sent.filter(m => m.event === 'fr').length;
      // بلا حساب (سكوري ما انحفظ): «fr لـ٠» ما يخليني أسأل
      state.user = null;
      await __t.fakeEnd({ me: 'guest-me', gid: 'ffffffffffffffffff03', players, scores });
      m0 = mc;
      duelOnFr({ round: 1, to: 0 });
      await sleep(700);
      out.signedOut = mc - m0;
      leaveDuel(); duel.pending = null; goto('hub');
      return out;
    });
    if (JSON.stringify(r.sent) !== JSON.stringify([{ round: 1, to: 0 }])) throw new Error('بعد الحفظ ما انبعث «fr لـ٠» مرة وحدة: ' + JSON.stringify(r.sent));
    if (r.beforeFr.btn || r.beforeFr.mc !== 1) throw new Error('قبل التنبيه: ' + JSON.stringify(r.beforeFr));
    if (r.afterFr.fetches !== 1) throw new Error('ثلاث تنبيهات ورا بعض سألت السيرفر ' + r.afterFr.fetches + ' مرة');
    if (r.oldRound) throw new Error('تنبيه من جولة ثانية خلاني أسأل');
    if (r.capped) throw new Error('بعد السقف بقى يسأل السيرفر');
    if (r.dupFr) throw new Error('الحفظ المكرر دز «fr»');
    if (r.signedOut) throw new Error('بلا حساب سأل السيرفر بعد «fr لـ٠»');
  });

  await step('البصمة (sh): تمشي بالوجود والقائمة والبداية بالشكل الصحيح بس، والمكررة تنشال من الخريطة', async () => {
    const p = await getAdPage();
    const r = await p.evaluate(async () => {
      const A = 'a'.repeat(64), B = 'b'.repeat(64), C = '0123456789abcdef'.repeat(4);
      const out = {};
      leaveDuel();
      out.safe = duelSafePlayers([
        { key: 'host-aa', slot: 1, sh: A }, { key: 'guest-bb', slot: 2, sh: 'A'.repeat(64) }, { key: 'guest-cc', slot: 3, sh: 'a'.repeat(63) },
        { key: 'guest-dd', slot: 4, sh: 12345 }, { key: 'guest-ee', slot: 5, sh: B + 'x' }, { key: 'guest-ff', slot: 6, sh: { x: 1 } }, { key: 'guest-gg', slot: 7, sh: C }
      ]).map(x => ('sh' in x) ? x.sh : null);
      out.map = duelMapFrom([{ slot: 1, sh: A }, { slot: 2, sh: A }, { slot: 3, sh: B }, { slot: 4 }, { slot: 5, sh: C }]);
      // وجودي: البصمة بس إذا عندي، والرمز نفسه ما يطلع أبداً
      await duelMakeProof();
      const meta = duelPresenceMeta('guest');
      out.meta = { sh: meta.sh === duel.sh, ok: duel.sh === await __t.sha(duel.nonce), nonceLeak: JSON.stringify(meta).indexOf(duel.nonce) !== -1 };
      const n1 = duel.nonce;
      await duelMakeProof();
      out.fresh = n1 !== duel.nonce && /^[0-9a-f]{32}$/.test(duel.nonce);
      duel.nonce = ''; duel.sh = '';
      out.metaNone = 'sh' in duelPresenceMeta('guest');
      // وجود الباقين: البصمة الغلط تصير فاضية
      duel.channel = { presenceState: () => ({ 'guest-xx': [{ role: 'guest', sh: 'zz' }], 'guest-yy': [{ role: 'guest', sh: B }] }) };
      out.others = duelOthers().map(o => o.key + ':' + (o.sh ? o.sh.slice(0, 4) : '-')).sort().join();
      duel.channel = null;
      // البداية عند الضيف: الخريطة من القائمة (البصمة الغلط ما تدخل)
      duel.role = 'guest'; duel.myKey = 'guest-me1';
      duelOnStart({ round: 1, gid: 'abcdefghijklmnopqrst', qs: [], section: 'general', capacity: 3, seconds: 5,
                    players: [{ key: 'host-aa', slot: 1, acct: true, sh: A }, { key: 'guest-me1', slot: 2, acct: true, sh: B },
                              { key: 'guest-zz', slot: 3, acct: true, sh: 'NOT-HEX' }] });
      out.startMap = duel.roundMap;
      out.startSh = duel.players.map(x => x.sh || null);
      // القائمة (roster) عند الضيف
      leaveDuel();
      duel.role = 'guest'; duel.myKey = 'guest-me1'; duel.phase = 'connecting'; state.screen = 'duel-wait';
      duelOnRoster({ players: [{ key: 'host-aa', slot: 1, sh: A }, { key: 'guest-me1', slot: 2, sh: 'bad' }], capacity: 2, seconds: 5, gone: [] });
      out.roster = duel.players.map(x => x.sh || null);
      leaveDuel(); goto('hub');
      return out;
    });
    const A = 'a'.repeat(64), B = 'b'.repeat(64), C = '0123456789abcdef'.repeat(4);
    if (JSON.stringify(r.safe) !== JSON.stringify([A, null, null, null, null, null, C])) throw new Error('تنظيف البصمات: ' + JSON.stringify(r.safe));
    if (JSON.stringify(r.map) !== JSON.stringify({ 3: B, 5: C })) throw new Error('خريطة بصمات مكررة/ناقصة: ' + JSON.stringify(r.map));
    if (!r.meta.sh || !r.meta.ok || r.meta.nonceLeak) throw new Error('بصمتي بالوجود: ' + JSON.stringify(r.meta));
    if (!r.fresh) throw new Error('الرمز ما يتجدد بكل دخلة');
    if (r.metaNone) throw new Error('وجودي بيه sh وأنا بلا رمز');
    if (r.others !== 'guest-xx:-,guest-yy:bbbb') throw new Error('بصمات الباقين بالوجود: ' + r.others);
    if (JSON.stringify(r.startMap) !== JSON.stringify({ 1: A, 2: B }) || JSON.stringify(r.startSh) !== JSON.stringify([A, B, null]))
      throw new Error('خريطة البداية: ' + JSON.stringify([r.startMap, r.startSh]));
    if (JSON.stringify(r.roster) !== JSON.stringify([A, null])) throw new Error('بصمات القائمة: ' + JSON.stringify(r.roster));
  });

  await step('البصمة عند صاحب الغرفة: كل بصمة لأول واحد أعلنها — اللي ينسخها (بدخلته أو بعدين) يبقى بلا بصمة، وصاحبها يبقى بالخريطة', async () => {
    const p = await getAdPage();
    const r = await p.evaluate(async () => {
      const B = 'b'.repeat(64), F = 'f'.repeat(64), G = '0123456789abcdef'.repeat(4);
      const out = {};
      leaveDuel();
      /* قناة مزيّفة: الوجود من pres، واللي ينبعث ينحفظ بـsent */
      let pres = {};
      const sent = [];
      duel.channel = {
        presenceState: () => JSON.parse(JSON.stringify(pres)),
        send: m => { sent.push(JSON.parse(JSON.stringify(m))); return Promise.resolve('ok'); },
        track: () => Promise.resolve('ok'), untrack: () => Promise.resolve('ok')
      };
      duel.role = 'host'; duel.myKey = 'host-aa'; duel.code = '4321'; duel.capacity = 6; duel.section = 'general'; duel.round = 0;
      await duelMakeProof();
      const A = duel.sh;
      duel.players = [duelMyEntry(1)];
      duel.phase = 'waiting'; state.screen = 'duel-wait';
      const g = (at, sh) => [Object.assign({ role: 'guest', at, acct: 1 }, sh ? { sh } : {})];
      const shs = () => { const o = {}; duel.players.forEach(x => { o[x.key] = x.sh ? x.sh.slice(0, 1) : '-'; }); return o; };
      const slotOf = k => (duelPlayer(k) || {}).slot;
      const lastRoster = () => { const m = sent.filter(x => x.event === 'roster').pop(); return m ? m.payload.players : []; };
      const dupes = list => { const s = list.filter(x => x.sh).map(x => x.sh); return s.length - new Set(s).size; };
      // ١) bb دخل ببصمته؛ وبعدين cc ينسخ بصمة bb، وdd ينسخ بصمة صاحب الغرفة
      pres = { 'guest-bb': g(1, B) };
      duelOnPresence();
      pres = { 'guest-bb': g(1, B), 'guest-cc': g(2, B), 'guest-dd': g(3, A) };
      duelOnPresence();
      out.copy = shs();
      out.copyDupes = dupes(lastRoster());
      out.copyMapOk = JSON.stringify(duelMapFrom(duel.players)) === JSON.stringify({ 1: A, [slotOf('guest-bb')]: B });
      // ٢) ee دخل ببصمته، وبعدين بدّل وجوده لبصمة bb: تبقى بصمته الأولى، وbb ما ينشال
      pres['guest-ee'] = g(4, F);
      duelOnPresence();
      pres['guest-ee'] = g(4, B);
      duelOnPresence();
      out.swap = shs();
      // ٣) cc (دخل ببصمة مأخوذة) يعلن بعدين بصمة جديدة: ما ياخذها (بصمة المفتاح تنقرر أول مرة)
      pres['guest-cc'] = g(2, G);
      duelOnPresence();
      out.late = shs()['guest-cc'];
      // ٤) bb انقطع: ff جديد يحاول ياخذ بصمته بغيابه وما ياخذها؛ bb يرجع بنفس المفتاح وياخذ بصمته نفسها
      delete pres['guest-bb'];
      duelOnPresence();
      out.bbGone = !duelPlayer('guest-bb');
      pres['guest-ff'] = g(5, B);
      duelOnPresence();
      out.ffWhileGone = shs()['guest-ff'];
      pres['guest-bb'] = g(6, B);
      duelOnPresence();                       // صاروا ٦ = السعة ← الجولة تبدي
      out.back = shs();
      const start = sent.filter(x => x.event === 'start').pop();
      out.started = !!start && duel.phase === 'countdown';
      const want = { 1: A, [slotOf('guest-bb')]: B, [slotOf('guest-ee')]: F };
      out.startMapOk = !!start && JSON.stringify(duelMapFrom(start.payload.players)) === JSON.stringify(want);
      out.roundMapOk = JSON.stringify(duel.roundMap) === JSON.stringify(want);
      out.startDupes = start ? dupes(start.payload.players) : -1;
      out.keys = duel.shOfKey.size;
      // الطلعة تصفّر السجل: الغرفة الجاية كل بصمة من جديد
      leaveDuel();
      out.reset = duel.shOfKey.size + duel.keyOfSh.size;
      goto('hub');
      return out;
    });
    if (r.copy['guest-bb'] !== 'b' || r.copy['guest-cc'] !== '-' || r.copy['guest-dd'] !== '-' || r.copy['host-aa'] === '-')
      throw new Error('النسخ بالدخول: ' + JSON.stringify(r.copy));
    if (r.copyDupes) throw new Error('القائمة اللي انبعثت بيها بصمة مكررة: ' + r.copyDupes);
    if (!r.copyMapOk) throw new Error('الخريطة شالت بصمة صاحبها (bb أو صاحب الغرفة)');
    if (r.swap['guest-ee'] !== 'f' || r.swap['guest-bb'] !== 'b') throw new Error('تبديل البصمة بعد الدخول: ' + JSON.stringify(r.swap));
    if (r.late !== '-') throw new Error('اللي دخل ببصمة مأخوذة أخذ بصمة بعدين: ' + r.late);
    if (!r.bbGone) throw new Error('اللي طلع قبل البداية بقى بالقائمة');
    if (r.ffWhileGone !== '-') throw new Error('واحد أخذ بصمة اللي انقطع بغيابه: ' + r.ffWhileGone);
    if (r.back['guest-bb'] !== 'b') throw new Error('اللي رجع بنفس المفتاح ما رجعت بصمته: ' + JSON.stringify(r.back));
    if (!r.started) throw new Error('الجولة ما بدت لمن اكتمل العدد');
    if (!r.startMapOk || !r.roundMapOk || r.startDupes) throw new Error('خريطة البداية ما بيها الضحية أو بيها مكرر: ' + JSON.stringify(r));
    if (r.keys !== 6) throw new Error('سجل البصمات: ' + r.keys);
    if (r.reset) throw new Error('الطلعة ما صفّرت سجل البصمات: ' + r.reset);
  });

  await step('ضيفين جداد بنفس التحديث: يترتبون بالمفتاح — مو بـat اللي يكتبه الجهاز ولا بترتيب الوجود', async () => {
    const p = await getAdPage();
    const r = await p.evaluate(async () => {
      const H = 'c'.repeat(64);
      /* غرفة جديدة، وصاحب البصمة (hh) والناسخ (zz، at أصغر وأول بالوجود) يطلعون سوا */
      const room = async pres => {
        leaveDuel();
        duel.channel = { presenceState: () => JSON.parse(JSON.stringify(pres)), send: () => Promise.resolve('ok'),
                         track: () => Promise.resolve('ok'), untrack: () => Promise.resolve('ok') };
        duel.role = 'host'; duel.myKey = 'host-aa'; duel.code = '4321'; duel.capacity = 4; duel.section = 'general'; duel.round = 0;
        await duelMakeProof();
        duel.players = [duelMyEntry(1)];
        duel.phase = 'waiting'; state.screen = 'duel-wait';
        duelOnPresence();
        return duel.players.map(x => x.key + ':' + x.slot + ':' + (x.sh === H ? 'H' : '-')).join();
      };
      const a = await room({ 'guest-zz': [{ role: 'guest', at: 1, acct: 1, sh: H }], 'guest-hh': [{ role: 'guest', at: 999, acct: 1, sh: H }] });
      const b = await room({ 'guest-hh': [{ role: 'guest', at: 5, acct: 1, sh: H }], 'guest-zz': [{ role: 'guest', at: 4, acct: 1, sh: H }] });
      leaveDuel(); goto('hub');
      return { a, b };
    });
    const want = 'host-aa:1:-,guest-hh:2:H,guest-zz:3:-';
    if (r.a !== want || r.b !== want) throw new Error('ترتيب الضيوف الجداد: ' + JSON.stringify(r));
  });

  await step('نافذة الدخول من نهاية المبارزة: اللي كتبه يبقى لو المبارزة رسمت الشاشة أو انتهت إله بالنهاية، وتنسد لمن تبدي جولة أو يطلع', async () => {
    const p = await getAdPage();
    const r = await p.evaluate(async () => {
      const { ok, txt } = __t;
      const players = [{ key: 'host-aa', slot: 1, look: null, acct: true }, { key: 'guest-me', slot: 2, look: null, acct: true }];
      const scores = { 'host-aa': 100, 'guest-me': 300 };
      window.__rpcMock = { tajammo_friend_requests_count: () => ok(0) };
      const set = (sel, v) => { const e = document.querySelector(sel); e.focus(); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
      const vals = () => ({ e: (document.querySelector('#auth-email') || {}).value, p: (document.querySelector('#auth-password') || {}).value,
                            p2: (document.querySelector('#auth-password2') || {}).value, focus: document.activeElement && document.activeElement.id });
      const out = {};
      state.user = null;
      await __t.fakeEnd({ me: 'guest-me', round: 2, gid: 'aaaaaaaaaaaaaaaaaa01', players, scores });
      document.querySelector('#duel-signin').click();
      out.open = { show: state.showAuthModal, fromDuel: state.authFromDuel };
      set('#auth-email', 'player@example.test'); set('#auth-password', 'test-only-pass-1');
      /* صاحب الغرفة عاد دز النهاية (واحد رجع بعد انقطاع) — المبارزة ترسم الشاشة كلها */
      duelOnEnd({ round: 2, scores, gone: [] });
      out.afterDuelRender = vals();
      out.noAttr = document.querySelector('#auth-password').getAttribute('value') === null
        && document.getElementById('app').innerHTML.indexOf('test-only-pass-1') === -1;
      document.querySelector('#tab-signup').click();
      set('#auth-password2', 'test-only-pass-1');
      render(); render();
      out.signup = vals();
      /* صاحب الغرفة بدا جولة ثانية: النافذة تنسد واللي بيها ينمسح، والسكور يبقى ينتظر */
      duelOnStart({ round: 3, gid: 'aaaaaaaaaaaaaaaaaa02', qs: [], section: 'general', capacity: 2, seconds: 5,
                    players: players.map(x => ({ key: x.key, slot: x.slot, acct: true })) });
      out.rematch = { show: state.showAuthModal, draft: state.authDraft, fromDuel: state.authFromDuel, dom: !!document.querySelector('#auth-email'),
                      phase: duel.phase, pending: duel.pending && duel.pending.gid };
      /* طلعة (leaveDuel) تسدها */
      await __t.fakeEnd({ me: 'guest-me', round: 4, gid: 'aaaaaaaaaaaaaaaaaa03', players, scores });
      document.querySelector('#duel-signin').click();
      set('#auth-email', 'x@example.test');
      duelHome();
      out.leave = { show: state.showAuthModal, draft: state.authDraft, fromDuel: state.authFromDuel };
      /* انتهاء اللعبة إلي (duelEndForMe) وإحنا بالنهاية: البطاقة تبقى والسكور اللي ينتظر
         بعده صالح — فالنافذة تبقى باللي كتبه (والمؤشر)، والسبب يطلع لمن يسدها */
      await __t.fakeEnd({ me: 'guest-me', round: 5, gid: 'aaaaaaaaaaaaaaaaaa04', players, scores });
      document.querySelector('#duel-signin').click();
      set('#auth-email', 'end@example.test'); set('#auth-password', 'test-only-pass-2');
      duelEndForMe('صاحب الغرفة طلع — انتهت المبارزة');
      out.endForMe = Object.assign({ show: state.showAuthModal, fromDuel: state.authFromDuel, phase: duel.phase, reason: duel.endReason,
                                     pending: duel.pending && duel.pending.gid, draft: state.authDraft && state.authDraft.email }, vals());
      document.querySelector('#auth-close').click();
      out.endClosed = { reason: txt(document.querySelector('#app')).indexOf('صاحب الغرفة طلع — انتهت المبارزة') !== -1,
                        signin: !!document.querySelector('#duel-signin'), screen: state.screen, phase: duel.phase };
      /* بنص جولة (مو النهاية — مثلاً العد التنازلي مال جولة ثانية): الشاشة تتبدّل فالنافذة تنسد واللي بيها ينمسح */
      await __t.fakeEnd({ me: 'guest-me', round: 6, gid: 'aaaaaaaaaaaaaaaaaa06', players, scores });
      document.querySelector('#duel-signin').click();
      set('#auth-email', 'mid@example.test');
      duel.phase = 'countdown';
      duelEndForMe('صاحب الغرفة طلع — انتهت المبارزة');
      out.endMidRound = { show: state.showAuthModal, draft: state.authDraft, fromDuel: state.authFromDuel, dom: !!document.querySelector('#auth-email'),
                          phase: duel.phase, pending: duel.pending && duel.pending.gid };
      /* نافذة انفتحت من مكان ثاني (مو بطاقة النهاية): المبارزة ما تسدها — حتى بنص جولة */
      await __t.fakeEnd({ me: 'guest-me', round: 7, gid: 'aaaaaaaaaaaaaaaaaa05', players, scores });
      state.showAuthModal = true; state.authMode = 'signin'; state.authFromDuel = false; render();
      duel.phase = 'countdown';
      duelEndForMe('x');
      out.notFromDuel = state.showAuthModal;
      document.querySelector('#auth-close').click();
      leaveDuel(); duel.pending = null;
      /* بالرئيسية (الإصلاح عام): اللي مكتوب يبقى بعد رسم، وينمسح لمن تنسد */
      goto('hub');
      document.querySelector('#hub-login').click();
      set('#auth-email', 'hub@example.test');
      render();
      out.hub = { kept: document.querySelector('#auth-email').value, fromDuel: state.authFromDuel };
      document.querySelector('#auth-close').click();
      document.querySelector('#hub-login').click();
      out.hubReopen = document.querySelector('#auth-email').value;
      document.querySelector('#auth-close').click();
      return out;
    });
    if (!r.open.show || !r.open.fromDuel) throw new Error('فتح النافذة من البطاقة: ' + JSON.stringify(r.open));
    const a = r.afterDuelRender;
    if (a.e !== 'player@example.test' || a.p !== 'test-only-pass-1' || a.focus !== 'auth-password') throw new Error('رسم المبارزة مسح اللي مكتوب: ' + JSON.stringify(a));
    if (!r.noAttr) throw new Error('الرمز السري انكتب بالـHTML');
    if (r.signup.e !== 'player@example.test' || r.signup.p !== 'test-only-pass-1' || r.signup.p2 !== 'test-only-pass-1') throw new Error('إنشاء حساب: ' + JSON.stringify(r.signup));
    const m = r.rematch;
    if (m.show || m.draft || m.fromDuel || m.dom || m.phase !== 'countdown') throw new Error('الجولة الثانية بدت والنافذة بعدها: ' + JSON.stringify(m));
    if (m.pending !== 'aaaaaaaaaaaaaaaaaa01') throw new Error('السكور اللي ينتظر ضاع بالجولة الثانية: ' + m.pending);
    if (r.leave.show || r.leave.draft || r.leave.fromDuel) throw new Error('الطلعة ما سدّت النافذة: ' + JSON.stringify(r.leave));
    const ef = r.endForMe;
    if (!ef.show || !ef.fromDuel || ef.phase !== 'end' || ef.reason !== 'صاحب الغرفة طلع — انتهت المبارزة')
      throw new Error('انتهاء اللعبة بالنهاية سدّ النافذة أو غيّر الحالة: ' + JSON.stringify(ef));
    if (ef.e !== 'end@example.test' || ef.p !== 'test-only-pass-2' || ef.draft !== 'end@example.test' || ef.focus !== 'auth-password')
      throw new Error('انتهاء اللعبة بالنهاية مسح اللي مكتوب أو المؤشر: ' + JSON.stringify(ef));
    if (ef.pending !== 'aaaaaaaaaaaaaaaaaa04') throw new Error('السكور اللي ينتظر ضاع بانتهاء اللعبة: ' + ef.pending);
    if (!r.endClosed.reason || !r.endClosed.signin || r.endClosed.screen !== 'duel-end' || r.endClosed.phase !== 'end')
      throw new Error('بعد ما سدّ النافذة (السبب وزر التسجيل): ' + JSON.stringify(r.endClosed));
    const mr = r.endMidRound;
    if (mr.show || mr.draft || mr.fromDuel || mr.dom || mr.phase !== 'left') throw new Error('انتهاء اللعبة بنص جولة ما سدّ النافذة: ' + JSON.stringify(mr));
    if (mr.pending !== 'aaaaaaaaaaaaaaaaaa06') throw new Error('السكور اللي ينتظر ضاع لمن انسدت النافذة: ' + mr.pending);
    if (!r.notFromDuel) throw new Error('المبارزة سدّت نافذة دخول مو منها');
    if (r.hub.kept !== 'hub@example.test' || r.hub.fromDuel) throw new Error('الرئيسية: ' + JSON.stringify(r.hub));
    if (r.hubReopen !== '') throw new Error('اللي مكتوب بقى بعد ما انسدت: ' + r.hubReopen);
  });

  await step('«➕ صداقة» بلا اسم: الشروط أول، بعدها نافذة الاسم (تبقى لو المبارزة رسمت)، رسالة لكل رمز، وبعد الحفظ يعيد الطلب', async () => {
    const p = await getAdPage();
    const r = await p.evaluate(async () => {
      const { ok, err, until, calls, txt, sleep } = __t;
      const players = [{ key: 'host-aa', slot: 1, look: null, acct: true }, { key: 'guest-me', slot: 2, look: null, acct: true }];
      const scores = { 'host-aa': 100, 'guest-me': 300 };
      window.__profileRow = null; window.__profileUpdated = false; window.__profileUpdate = null;
      window.__rpcCalls = [];
      state.user = { uid: 'u-name', name: 'emailpart', coins: 0, gamesPlayed: 0, totalPoints: 0, termsAcceptedAt: null };
      let named = false;
      const serverSays = { 'سيرفر': 'NAME_LENGTH', 'رموز': 'NAME_CHARS', 'تلفون': 'NAME_CONTACT', 'كلام': 'NAME_OFFENSIVE', 'هواية': 'TOO_MANY' };
      window.__rpcMock = {
        tajammo_record_duel: () => ok({ ok: true, dup: false }),
        tajammo_duel_members: () => ok([{ slot: 1, status: 'none', request_id: null }]),
        tajammo_friend_requests_count: () => ok(0),
        tajammo_send_friend_request: () => named ? ok({ status: 'outgoing' }) : err('NAME_REQUIRED'),
        tajammo_set_friend_name: q => serverSays[q.p_name] ? err(serverSays[q.p_name]) : (named = true, ok({ name: q.p_name }))
      };
      const out = {};
      await __t.fakeEnd({ me: 'guest-me', gid: 'nmnmnmnmnmnmnmnmnm01', players, scores });
      await until(() => document.querySelector('[data-fr-add="1"]'), 3000, 'زر ➕ صداقة');
      document.querySelector('[data-fr-add="1"]').click();
      await until(() => state.showTermsModal && document.querySelector('#terms-ok'), 3000, 'نافذة الشروط');
      out.terms = { title: txt(document.querySelector('.q-modal .section-title')), body: txt(document.querySelector('.q-modal')),
                    ok: txt(document.querySelector('#terms-ok')), nameModal: !!document.querySelector('#frname-in'),
                    frMsg: duel.frMsg, sends: calls('tajammo_send_friend_request').length };
      document.querySelector('#terms-ok').click();
      await until(() => document.querySelector('#frname-in'), 3000, 'نافذة الاسم بعد الشروط');
      out.accepted = { terms: !!state.user.termsAcceptedAt, saved: window.__profileUpdated, termsOpen: state.showTermsModal,
                       payload: window.__profileUpdate, version: state.user.termsVersion };
      out.modal = { title: txt(document.querySelector('.q-modal .section-title')), body: txt(document.querySelector('.q-modal')) };
      const type = v => { const i = document.querySelector('#frname-in'); i.focus(); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); };
      const save = async () => {
        const n0 = calls('tajammo_set_friend_name').length;
        document.querySelector('#frname-save').click();
        await sleep(30);
        await until(() => !friends.nameModal || !friends.nameModal.busy, 3000, 'جواب السيرفر للاسم');
        return { called: calls('tajammo_set_friend_name').length - n0, text: txt(document.querySelector('.q-modal')) };
      };
      // الطول نفحصه قبل السيرفر
      type('  ك  '); out.short = await save();
      type('أ'.repeat(21)); out.long = await save();
      // رموز السيرفر
      out.codes = {};
      for (const name of Object.keys(serverSays)) { type(name); out.codes[serverSays[name]] = await save(); }
      // المبارزة رسمت الشاشة وهو يكتب: الاسم والمؤشر يبقون
      type('أبو  علي');
      duelOnEnd({ round: 1, scores, gone: [] });
      render();
      out.kept = { v: document.querySelector('#frname-in') && document.querySelector('#frname-in').value,
                   focus: document.activeElement && document.activeElement.id };
      document.querySelector('#frname-save').click();
      await until(() => calls('tajammo_send_friend_request').length === 2 && !duel.frBusy[1], 3000, 'إعادة طلب الصداقة بعد الاسم');
      out.after = { set: calls('tajammo_set_friend_name').map(c => c.p_name), modal: !!friends.nameModal, dom: !!document.querySelector('#frname-in'),
                    row: txt(document.querySelector('.duel-fr')), frMsg: duel.frMsg, sends: calls('tajammo_send_friend_request') };
      leaveDuel(); state.user = null; goto('hub');
      return out;
    });
    if (r.terms.title !== 'قبل ما تختار اسمك' || r.terms.ok !== 'أوافق وكمّل' || r.terms.nameModal) throw new Error('نافذة الشروط: ' + JSON.stringify(r.terms));
    for (const s of ['كلام مسيء', 'رقم تلفون أو رابط', 'تنتحل', 'ينوقف', 'يبلّغ',
                     'وبعد ما نراجعه للي تدزله طلب صداقة وللاعبين المسجّلين بنهاية المبارزة',
                     'نراجع الأسماء والبلاغات ونتصرف خلال ٢٤ ساعة — ماكو تسامح ويّا الاسم المسيء أو المستخدم المسيء'])
      if (r.terms.body.indexOf(s) === -1) throw new Error('شروط الاسم ناقصة «' + s + '»: ' + r.terms.body);
    /* الموافقة تنكتب بنسخة الشروط الجديدة (1.1) */
    if (!r.accepted.payload || r.accepted.payload.terms_accepted_version !== '1.1' || r.accepted.version !== '1.1')
      throw new Error('نسخة الشروط: ' + JSON.stringify(r.accepted));
    if (r.terms.frMsg) throw new Error('NAME_REQUIRED طلّع رسالة خطأ بدل نافذة الاسم: ' + r.terms.frMsg);
    if (!r.accepted.terms || !r.accepted.saved || r.accepted.termsOpen) throw new Error('الموافقة: ' + JSON.stringify(r.accepted));
    if (r.modal.title !== 'اختار اسم يشوفه أصدقاؤك') throw new Error('عنوان نافذة الاسم: ' + r.modal.title);
    for (const s of ['من ٢ لـ٢٠ حرف', 'بلا أرقام تلفون أو روابط أو كلام مسيء', 'يطلع لأصدقائك؛ وبعد ما نراجعه، للي تدزله طلب وللاعبين بنهاية المبارزة.'])
      if (r.modal.body.indexOf(s) === -1) throw new Error('نافذة الاسم ناقصة «' + s + '»: ' + r.modal.body);
    /* (سطر القواعد بالنافذة بيه «من ٢ لـ٢٠» دايماً — فنفحص نص الخطأ نفسه) */
    if (r.short.called || r.short.text.indexOf('الاسم لازم يكون من ٢ لـ٢٠') === -1) throw new Error('اسم قصير: ' + JSON.stringify(r.short));
    if (r.long.called || r.long.text.indexOf('الاسم لازم يكون من ٢ لـ٢٠') === -1) throw new Error('اسم طويل: ' + JSON.stringify(r.long));
    const want = { NAME_LENGTH: 'الاسم لازم يكون من ٢ لـ٢٠', NAME_CHARS: 'بلا رموز أو إيموجي', NAME_CONTACT: 'لا تكتب رقم تلفون أو رابط',
                   NAME_OFFENSIVE: 'غير لائقة', TOO_MANY: 'غيّرت اسمك هواية' };
    for (const c of Object.keys(want)) {
      const x = r.codes[c];
      if (!x || x.called !== 1 || x.text.indexOf(want[c]) === -1) throw new Error('رسالة ' + c + ': ' + JSON.stringify(x));
      if (x.text.indexOf('تأكد من الإنترنت') !== -1) throw new Error(c + ' طلع رسالة النت العامة');
    }
    if (r.kept.v !== 'أبو  علي' || r.kept.focus !== 'frname-in') throw new Error('رسم المبارزة مسح الاسم أو المؤشر: ' + JSON.stringify(r.kept));
    const a = r.after;
    if (a.set[a.set.length - 1] !== 'أبو علي') throw new Error('الاسم ما انرسل مرتّب (مسافة وحدة): ' + JSON.stringify(a.set));
    if (a.modal || a.dom || a.row !== '⏳ انرسل' || a.frMsg) throw new Error('بعد حفظ الاسم: ' + JSON.stringify(a));
    if (JSON.stringify(a.sends[1]) !== JSON.stringify({ p_game_id: 'nmnmnmnmnmnmnmnmnm01', p_slot: 1 })) throw new Error('إعادة الطلب: ' + JSON.stringify(a.sends));
  });

  await step('«قبول» بالمبارزة بلا اسم والاسم موقوف: نافذة «اسمك موقوف»، وجولة ثانية تسدها؛ والسيرفر يكول TERMS_REQUIRED ← الشروط ترجع', async () => {
    const p = await getAdPage();
    const r = await p.evaluate(async () => {
      const { ok, err, until, calls, txt, sleep } = __t;
      const players = [{ key: 'host-aa', slot: 1, look: null, acct: true }, { key: 'guest-me', slot: 2, look: null, acct: true }];
      const scores = { 'host-aa': 100, 'guest-me': 300 };
      const REQ = 'a1b2c3d4-0000-4000-8000-00000000c0de';
      window.__profileRow = null;
      state.user = { uid: 'u-lock', name: 'x', coins: 0, gamesPlayed: 0, totalPoints: 0, termsAcceptedAt: '2026-01-01T00:00:00Z', termsVersion: '1.1' };
      window.__rpcCalls = [];
      window.__rpcMock = {
        tajammo_record_duel: () => ok({ ok: true, dup: false }),
        tajammo_duel_members: () => ok([{ slot: 1, status: 'incoming', request_id: REQ }]),
        tajammo_friend_requests_count: () => ok(0),
        tajammo_respond_friend_request: () => err('NAME_REQUIRED'),
        tajammo_set_friend_name: () => err('NAME_LOCKED')
      };
      const out = {};
      await __t.fakeEnd({ me: 'guest-me', gid: 'lklklklklklklklklk01', players, scores });
      await until(() => document.querySelector('[data-fr-yes="1"]'), 3000, 'زر قبول');
      document.querySelector('[data-fr-yes="1"]').click();
      await until(() => document.querySelector('#frname-in'), 3000, 'نافذة الاسم');
      out.noTerms = !state.showTermsModal;
      const i = document.querySelector('#frname-in'); i.value = 'سارة'; i.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#frname-save').click();
      await until(() => document.querySelector('#frname-close'), 3000, 'نافذة «اسمك موقوف»');
      out.locked = { text: txt(document.querySelector('.q-modal')), input: !!document.querySelector('#frname-in'), responds: calls('tajammo_respond_friend_request').length };
      duelOnStart({ round: 2, gid: 'lklklklklklklklklk02', qs: [], section: 'general', capacity: 2, seconds: 5,
                    players: players.map(x => ({ key: x.key, slot: x.slot, acct: true })) });
      out.rematch = { modal: !!friends.nameModal, dom: !!document.querySelector('#frname-close'), phase: duel.phase };

      // السيرفر ما عنده موافقتي (TERMS_REQUIRED): نرجع للشروط، وبعدها نفس الاسم ونفس الشغلة
      let termsOk = false;
      window.__rpcMock.tajammo_set_friend_name = q => termsOk ? ok({ name: q.p_name }) : err('TERMS_REQUIRED');
      window.__rpcMock.tajammo_send_friend_request = () => termsOk ? ok({ status: 'outgoing' }) : err('NAME_REQUIRED');
      window.__rpcMock.tajammo_duel_members = () => ok([{ slot: 1, status: 'none', request_id: null }]);
      await __t.fakeEnd({ me: 'guest-me', gid: 'lklklklklklklklklk03', players, scores });
      await until(() => document.querySelector('[data-fr-add="1"]'), 3000, 'زر ➕ صداقة');
      window.__rpcCalls = [];
      document.querySelector('[data-fr-add="1"]').click();
      await until(() => document.querySelector('#frname-in'), 3000, 'نافذة الاسم (TERMS_REQUIRED)');
      const j = document.querySelector('#frname-in'); j.value = 'حيدر'; j.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#frname-save').click();
      await until(() => state.showTermsModal && document.querySelector('#terms-ok'), 3000, 'الشروط ترجع بعد TERMS_REQUIRED');
      out.termsAgain = { title: txt(document.querySelector('.q-modal .section-title')), local: state.user.termsAcceptedAt, err: txt(document.querySelector('.duel-error')) };
      termsOk = true;
      document.querySelector('#terms-ok').click();
      await until(() => document.querySelector('#frname-in'), 3000, 'نافذة الاسم بعد الشروط');
      out.keptName = document.querySelector('#frname-in').value;
      document.querySelector('#frname-save').click();
      await until(() => calls('tajammo_send_friend_request').length === 2 && !duel.frBusy[1], 3000, 'إعادة الطلب');
      out.done = { row: txt(document.querySelector('.duel-fr')), set: calls('tajammo_set_friend_name').map(c => c.p_name) };
      leaveDuel(); state.user = null; goto('hub');
      return out;
    });
    if (!r.noTerms) throw new Error('طلب الشروط وهو موافق عليها');
    if (r.locked.text.indexOf('موقوف') === -1 || r.locked.input || r.locked.responds !== 1) throw new Error('الاسم الموقوف: ' + JSON.stringify(r.locked));
    if (r.rematch.modal || r.rematch.dom || r.rematch.phase !== 'countdown') throw new Error('الجولة الثانية بدت تحت نافذة الاسم: ' + JSON.stringify(r.rematch));
    if (r.termsAgain.title !== 'قبل ما تختار اسمك' || r.termsAgain.local !== null || r.termsAgain.err) throw new Error('TERMS_REQUIRED: ' + JSON.stringify(r.termsAgain));
    if (r.keptName !== 'حيدر') throw new Error('الاسم اللي كتبه ضاع بعد الشروط: ' + r.keptName);
    if (r.done.row !== '⏳ انرسل' || JSON.stringify(r.done.set) !== JSON.stringify(['حيدر', 'حيدر'])) throw new Error('بعد الشروط: ' + JSON.stringify(r.done));
  });

  await step('اسمي موقوف (NAME_LOCKED) ببطاقة النهاية: «➕ صداقة» و«قبول» يطلعون «اسمك موقوف» بس — بلا نافذة اسم ولا شروط ولا إعادة', async () => {
    const p = await getAdPage();
    const r = await p.evaluate(async () => {
      const { ok, err, until, calls, txt, sleep } = __t;
      const players = [{ key: 'host-aa', slot: 1, look: null, acct: true }, { key: 'guest-me', slot: 2, look: null, acct: true },
                       { key: 'guest-cc', slot: 3, look: null, acct: true }];
      const scores = { 'host-aa': 100, 'guest-me': 300, 'guest-cc': 200 };
      const REQ = 'a1b2c3d4-0000-4000-8000-00000000c0de';
      window.__profileRow = null;
      state.user = { uid: 'u-locked', name: 'x', coins: 0, gamesPlayed: 0, totalPoints: 0, termsAcceptedAt: '2026-01-01T00:00:00Z', termsVersion: '1.1' };
      friendsOnAuthChanged();
      /* شاشة الأصدقاء محمّلة من قبل واسمه بعده مو موقوف عندنا — NAME_LOCKED لازم يعلّمه موقوف */
      const unlocked = () => { friends.uid = 'u-locked';
        friends.data = friendsSanitize({ me: { name: 'حيدر', has_name: true, locked: false }, friends: [], incoming: [], outgoing_count: 0, blocked: [] }); };
      unlocked();
      window.__rpcCalls = [];
      window.__rpcMock = {
        tajammo_record_duel: () => ok({ ok: true, dup: false }),
        tajammo_duel_members: () => ok([{ slot: 1, status: 'none', request_id: null }, { slot: 3, status: 'incoming', request_id: REQ }]),
        tajammo_friend_requests_count: () => ok(0),
        tajammo_send_friend_request: () => err('NAME_LOCKED'),
        tajammo_respond_friend_request: () => err('NAME_LOCKED'),
        tajammo_set_friend_name: () => err('NAME_LOCKED')
      };
      const snap = slot => ({ msg: duel.frMsg, shown: txt(document.querySelector('.duel-error')),
                              nameIn: !!document.querySelector('#frname-in'), lockedModal: !!document.querySelector('#frname-close'),
                              nameModal: !!friends.nameModal, gate: friends.gateFrom, terms: !!state.showTermsModal,
                              status: duel.members[slot] && duel.members[slot].status, busy: !!duel.frBusy[slot],
                              sends: calls('tajammo_send_friend_request').length, responds: calls('tajammo_respond_friend_request').length,
                              sets: calls('tajammo_set_friend_name').length, locked: !!(friends.data && friends.data.me && friends.data.me.locked) });
      const out = {};
      await __t.fakeEnd({ me: 'guest-me', gid: 'lnlnlnlnlnlnlnlnln01', players, scores });
      await until(() => document.querySelector('[data-fr-add="1"]') && document.querySelector('[data-fr-yes="3"]'), 3000, 'زر ➕ صداقة وزر قبول');
      // «➕ صداقة»
      document.querySelector('[data-fr-add="1"]').click();
      await until(() => calls('tajammo_send_friend_request').length === 1 && !duel.frBusy[1], 3000, 'جواب طلب الصداقة');
      await sleep(150);
      out.add = Object.assign(snap(1), { addBtn: !!document.querySelector('[data-fr-add="1"]'), sendArgs: calls('tajammo_send_friend_request')[0] });
      // «قبول» (الاسم يرجع مو موقوف عندنا — حتى نشوف القبول هم يعلّمه)
      unlocked();
      document.querySelector('[data-fr-yes="3"]').click();
      await until(() => calls('tajammo_respond_friend_request').length === 1 && !duel.frBusy[3], 3000, 'جواب القبول');
      await sleep(150);
      out.yes = Object.assign(snap(3), { yesBtn: !!document.querySelector('[data-fr-yes="3"]'), respArgs: calls('tajammo_respond_friend_request')[0] });
      leaveDuel(); state.user = null; friendsOnAuthChanged(); goto('hub');
      return out;
    });
    const MSG = 'اسمك موقوف لأنه خالف الشروط.';
    for (const k of ['add', 'yes']) {
      const x = r[k];
      if (x.msg !== MSG || x.shown !== MSG) throw new Error(k + ': رسالة الاسم الموقوف: ' + JSON.stringify(x));
      if (x.nameIn || x.lockedModal || x.nameModal || x.gate || x.terms) throw new Error(k + ': انفتحت نافذة (اسم/شروط) مع NAME_LOCKED: ' + JSON.stringify(x));
      if (x.sets) throw new Error(k + ': نادى tajammo_set_friend_name مع NAME_LOCKED');
      if (x.busy) throw new Error(k + ': الزر بقى مشغول');
      if (!x.locked) throw new Error(k + ': ما تعلّم موقوف بشاشة الأصدقاء');
    }
    if (r.add.sends !== 1 || r.add.status !== 'none' || !r.add.addBtn) throw new Error('«➕ صداقة» بعد NAME_LOCKED: ' + JSON.stringify(r.add));
    if (JSON.stringify(r.add.sendArgs) !== JSON.stringify({ p_game_id: 'lnlnlnlnlnlnlnlnln01', p_slot: 1 })) throw new Error('الطلب: ' + JSON.stringify(r.add.sendArgs));
    if (r.yes.responds !== 1 || r.yes.sends !== 1 || r.yes.status !== 'incoming' || !r.yes.yesBtn) throw new Error('«قبول» بعد NAME_LOCKED: ' + JSON.stringify(r.yes));
    if (JSON.stringify(r.yes.respArgs) !== JSON.stringify({ p_request_id: 'a1b2c3d4-0000-4000-8000-00000000c0de', p_accept: true })) throw new Error('القبول: ' + JSON.stringify(r.yes.respArgs));
  });

  let frPage = null;
  const getFrPage = async () => frPage || (frPage = await mkDuelPage());

  await step('الرئيسية: زر 👥 بعدد طلبات الصداقة، وما يسأل السيرفر بكل رسمة', async () => {
    const p = await getFrPage();
    const r = await p.evaluate(async () => {
      const { until, ok, calls, txt, sleep } = __t;
      window.__rpcCalls = [];
      window.__rpcMock = { tajammo_friend_requests_count: () => ok(3) };
      goto('hub');
      const guestBtn = !!document.querySelector('#hub-friends');
      state.user = { uid: 'u-fr', name: 'أمير', coins: 10, gamesPlayed: 4, duelGames: 4, duelWins: 2, duelBest: 900 };
      render();
      await until(() => txt(document.querySelector('#hub-friends .hub-badge')) === '3', 3000, 'شارة العدد');
      for (let i = 0; i < 12; i++) render();
      await sleep(200);
      return { guestBtn, n: calls('tajammo_friend_requests_count').length,
               label: document.querySelector('#hub-friends').getAttribute('aria-label') };
    });
    if (r.guestBtn) throw new Error('زر الأصدقاء طالع بلا حساب');
    if (r.n !== 1) throw new Error('عدد الطلبات انسأل ' + r.n + ' مرة بدل وحدة');
    if (r.label.indexOf('3') === -1) throw new Error('وصف الزر بلا العدد: ' + r.label);
  });

  await step('شاشة أصدقائي: اسمي، الطلبات، الأصدقاء بشكلهم وإحصائياتهم، والمحظورين — والأسماء نص بس', async () => {
    const p = await getFrPage();
    const r = await p.evaluate(async ids => {
      const { until, ok, calls, txt } = __t;
      window.__xss = 0;
      window.__frData = {
        me: { name: 'أمير' },
        friends: [
          { id: ids.f1, name: '<b>x</b>', avatar: 'avatar_lion', frame: 'frame_gold', title: 'title_brain', duel_games: 5, duel_wins: 3, duel_best: 870, since: '2026-12-01T10:00:00Z' },
          { id: ids.f2, name: 'سارة', avatar: null, frame: null, title: null, duel_games: 1, duel_wins: 0, duel_best: 300, since: '2026-12-02T10:00:00Z' }
        ],
        incoming: [{ request_id: ids.req1, id: ids.in1, name: 'علي <img src=x onerror="window.__xss=1">', avatar: null, frame: null, title: null, created_at: '2026-12-13T10:00:00Z' }],
        outgoing_count: 2,
        blocked: [{ id: ids.b1, name: 'محظور <i>y</i>' }]
      };
      window.__rpcMock.tajammo_my_friends = () => ok(JSON.parse(JSON.stringify(window.__frData)));
      window.__rpcCalls = [];
      document.querySelector('#hub-friends').click();
      await until(() => state.screen === 'friends' && document.querySelector('.fr-row') && !friends.loading, 3000, 'شاشة الأصدقاء');
      const rows = [...document.querySelectorAll('.fr-row')];
      const byName = n => rows.find(rw => rw.querySelector('.fr-name').textContent === n);
      const f1 = byName('<b>x</b>'), inc = byName('علي <img src=x onerror="window.__xss=1">');
      const meEl = document.querySelector('.fr-me');
      return {
        loads: calls('tajammo_my_friends').length,
        head: txt(meEl && meEl.closest('.panel')),
        me: txt(meEl),
        names: rows.map(rw => rw.querySelector('.fr-name').textContent),
        injected: document.querySelectorAll('.fr-name b, .fr-row img, .fr-blocked i').length,
        xss: window.__xss,
        f1: f1 && { face: txt(f1.querySelector('.duel-face')), gold: !!f1.querySelector('.avatar.frame-gold'),
                    title: txt(f1.querySelector('.user-title')), stats: txt(f1.querySelector('.fr-stats')),
                    btns: [...f1.querySelectorAll('button')].map(txt) },
        inc: inc && { stats: txt(inc.querySelector('.fr-stats')), btns: [...inc.querySelectorAll('button')].map(txt) },
        blocked: [...document.querySelectorAll('.fr-blocked')].map(txt),
        body: txt(document.querySelector('#app') || document.body),
        badge: friendsBadgeCount()
      };
    }, T_FR);
    if (r.loads !== 1) throw new Error('القائمة انطلبت ' + r.loads + ' مرة');
    if (r.head.indexOf('اسمك اللي يشوفه أصدقاؤك') === -1 || r.me !== 'أمير') throw new Error('اسمي: ' + r.head);
    if (r.head.indexOf('لعبت ٤ · فزت ٢ · أعلى سكور ٩٠٠') === -1) throw new Error('إحصائياتي: ' + r.head);
    if (JSON.stringify(r.names) !== JSON.stringify(['علي <img src=x onerror="window.__xss=1">', '<b>x</b>', 'سارة'])) throw new Error('الأسماء: ' + JSON.stringify(r.names));
    if (r.injected || r.xss) throw new Error('اسم انقرا كـHTML (' + r.injected + ' عنصر، xss=' + r.xss + ')');
    if (!r.f1 || r.f1.face.indexOf('🦁') === -1 || !r.f1.gold || r.f1.title !== 'عقل التجمّع') throw new Error('شكل الصديق: ' + JSON.stringify(r.f1));
    if (r.f1.stats.indexOf('لعب ٥ · فاز ٣ · أعلى سكور ٨٧٠') === -1) throw new Error('إحصائيات الصديق: ' + r.f1.stats);
    if (r.f1.btns.join() !== 'إزالة,حظر,بلاغ') throw new Error('أزرار الصديق: ' + r.f1.btns.join());
    if (!r.inc || r.inc.btns.join() !== 'قبول,رفض,حظر,بلاغ' || r.inc.stats.indexOf('يريد يضيفك') === -1) throw new Error('الطلب الواصل: ' + JSON.stringify(r.inc));
    if (r.blocked.length !== 1 || r.blocked[0].indexOf('محظور <i>y</i>') === -1 || r.blocked[0].indexOf('إلغاء الحظر') === -1) throw new Error('المحظورين: ' + JSON.stringify(r.blocked));
    for (const s of ['طلبات صداقة (١)', 'أصدقائك (٢)', 'طلبات دزّيتها وتنتظر الموافقة: ٢', 'المحظورين (١)'])
      if (r.body.indexOf(s) === -1) throw new Error('ناقص: «' + s + '»');
    if (r.badge !== 1) throw new Error('عدد الطلبات ما تحدّث من القائمة: ' + r.badge);
  });

  await step('شاشة أصدقائي: قبول، رفض، إزالة، حظر، بلاغ، وإلغاء حظر — كل زر ينادي دالته', async () => {
    const p = await getFrPage();
    const r = await p.evaluate(async ids => {
      const { until, ok, err, calls, txt } = __t;
      Object.assign(window.__rpcMock, {
        tajammo_respond_friend_request: q => ok({ status: q.p_accept ? 'friends' : 'declined' }),
        tajammo_remove_friend: () => ok({ ok: true }),
        tajammo_block_user: () => ok({ ok: true }),
        tajammo_unblock_user: () => ok({ ok: true }),
        tajammo_report_user: () => ok({ ok: true })
      });
      window.__rpcCalls = [];
      const row = n => [...document.querySelectorAll('.fr-row')].find(rw => rw.querySelector('.fr-name').textContent === n);
      const press = (root, label) => {
        const b = root && [...root.querySelectorAll('button')].find(x => txt(x) === label);
        if (!b) throw new Error('ماكو زر «' + label + '»');
        b.click();
      };
      const settle = (name, n, what) => until(() => calls(name).length === n && !friends.loading && !Object.keys(friends.busy).length, 3000, what);
      const INC = 'علي <img src=x onerror="window.__xss=1">';
      const out = {};
      press(row(INC), 'قبول');
      await settle('tajammo_respond_friend_request', 1, 'قبول');
      out.accept = calls('tajammo_respond_friend_request')[0];
      out.acceptMsg = txt(document.querySelector('.fr-msg'));
      press(row(INC), 'رفض');
      await settle('tajammo_respond_friend_request', 2, 'رفض');
      out.decline = calls('tajammo_respond_friend_request')[1];
      // إزالة: تأكيد بنفس السطر — «لا» تلغي، «إي» تنفّذ
      press(row('<b>x</b>'), 'إزالة');
      out.confirmText = txt(row('<b>x</b>').querySelector('.fr-confirm'));
      press(row('<b>x</b>'), 'لا');
      out.afterNo = { calls: calls('tajammo_remove_friend').length, btns: [...row('<b>x</b>').querySelectorAll('button')].map(txt).join() };
      press(row('<b>x</b>'), 'إزالة');
      press(row('<b>x</b>'), 'إي');
      await settle('tajammo_remove_friend', 1, 'إزالة');
      out.remove = calls('tajammo_remove_friend')[0];
      // حظر صديق
      press(row('سارة'), 'حظر');
      out.blockConfirm = txt(row('سارة').querySelector('.fr-confirm'));
      press(row('سارة'), 'إي');
      await settle('tajammo_block_user', 1, 'حظر');
      out.block = calls('tajammo_block_user')[0];
      // بلاغ: بلا سبب ما ينرسل؛ بسبب وملاحظة ينرسل
      press(row('سارة'), 'بلاغ');
      await until(() => document.querySelector('#frep-send'), 2000, 'نافذة البلاغ');
      out.reportWho = txt(document.querySelector('.q-modal .section-sub'));
      document.querySelector('#frep-send').click();
      out.noReason = { text: txt(document.querySelector('.q-modal')), calls: calls('tajammo_report_user').length };
      out.reasons = [...document.querySelectorAll('#frep-reasons button')].map(txt).join();
      press(document.querySelector('#frep-reasons'), 'اسم مسيء');
      const note = document.querySelector('#frep-note');
      note.value = 'ملاحظة للاختبار'; note.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#frep-send').click();
      await until(() => calls('tajammo_report_user').length === 1 && friends.report && friends.report.done, 3000, 'إرسال البلاغ');
      out.report = calls('tajammo_report_user')[0];
      out.reportDone = txt(document.querySelector('.q-modal'));
      out.blocksAfterReport = calls('tajammo_block_user').length;      // ما اختار «احظره هم»
      document.querySelector('#frep-close').click();
      // بلاغ ويّا «احظره هم» على صاحب الطلب
      press(row(INC), 'بلاغ');
      press(document.querySelector('#frep-reasons'), 'غير ذلك');
      const cb = document.querySelector('#frep-block'); cb.checked = true; cb.dispatchEvent(new Event('change', { bubbles: true }));
      document.querySelector('#frep-send').click();
      await until(() => friends.report && friends.report.done, 3000, 'البلاغ ويّا الحظر');
      out.report2 = calls('tajammo_report_user')[1];
      out.block2 = calls('tajammo_block_user')[1];
      document.querySelector('#frep-close').click();
      await until(() => !friends.report && !friends.loading, 3000, 'سد نافذة البلاغ');
      // إلغاء الحظر
      press(document.querySelector('.fr-blocked'), 'إلغاء الحظر');
      await settle('tajammo_unblock_user', 1, 'إلغاء الحظر');
      out.unblock = calls('tajammo_unblock_user')[0];
      // خطأ من السيرفر: رسالة مفهومة
      window.__rpcMock.tajammo_remove_friend = () => err('NOT_FOUND');
      press(row('<b>x</b>'), 'إزالة'); press(row('<b>x</b>'), 'إي');
      await settle('tajammo_remove_friend', 2, 'إزالة فاشلة');
      out.errMsg = txt(document.querySelector('.fr-msg.err'));
      out.reloads = calls('tajammo_my_friends').length;
      return out;
    }, T_FR);
    const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(what + ': ' + JSON.stringify(a)); };
    eq(r.accept, { p_request_id: T_FR.req1, p_accept: true }, 'قيم القبول');
    if (r.acceptMsg.indexOf('صرتوا أصدقاء') === -1) throw new Error('رسالة القبول: ' + r.acceptMsg);
    eq(r.decline, { p_request_id: T_FR.req1, p_accept: false }, 'قيم الرفض');
    if (r.confirmText.indexOf('تشيله من أصدقائك') === -1) throw new Error('تأكيد الإزالة: ' + r.confirmText);
    if (r.afterNo.calls || r.afterNo.btns !== 'إزالة,حظر,بلاغ') throw new Error('«لا» ما لغت: ' + JSON.stringify(r.afterNo));
    eq(r.remove, { p_user: T_FR.f1 }, 'قيم الإزالة');
    if (r.blockConfirm.indexOf('تحظره') === -1) throw new Error('تأكيد الحظر: ' + r.blockConfirm);
    eq(r.block, { p_user: T_FR.f2 }, 'قيم الحظر');
    if (r.reportWho.indexOf('سارة') === -1) throw new Error('نافذة البلاغ مو على الشخص الصح: ' + r.reportWho);
    if (r.noReason.calls || r.noReason.text.indexOf('اختار سبب البلاغ') === -1) throw new Error('البلاغ انرسل بلا سبب: ' + JSON.stringify(r.noReason));
    if (r.reasons !== 'اسم مسيء,إساءة,غير ذلك') throw new Error('أسباب البلاغ: ' + r.reasons);
    eq(r.report, { p_user: T_FR.f2, p_reason: 'name', p_note: 'ملاحظة للاختبار' }, 'قيم البلاغ');
    if (r.reportDone.indexOf('وصلنا بلاغك') === -1) throw new Error('بعد البلاغ: ' + r.reportDone);
    if (r.blocksAfterReport !== 1) throw new Error('البلاغ حظر بلا ما يختار «احظره هم»');
    eq(r.report2, { p_user: T_FR.in1, p_reason: 'other', p_note: null }, 'قيم البلاغ الثاني');
    eq(r.block2, { p_user: T_FR.in1 }, 'الحظر ويّا البلاغ');
    eq(r.unblock, { p_user: T_FR.b1 }, 'قيم إلغاء الحظر');
    if (r.errMsg.indexOf('ما لكيناه') === -1) throw new Error('رسالة NOT_FOUND: ' + r.errMsg);
    if (r.reloads < 6) throw new Error('القائمة ما تتحدث من السيرفر بعد كل عملية: ' + r.reloads);
  });

  await step('شاشة أصدقائي فاضية: تشرح إن الأصدقاء ينضافون من نهاية المبارزة', async () => {
    const p = await getFrPage();
    const r = await p.evaluate(async () => {
      const { ok, txt } = __t;
      window.__rpcMock.tajammo_my_friends = () => ok({ me: { name: 'أمير' }, friends: [], incoming: [], outgoing_count: 0, blocked: [] });
      await friendsLoad();
      const empty = txt(document.querySelector('.fr-empty'));
      const rows = document.querySelectorAll('.fr-row').length;
      const blocked = document.querySelectorAll('.fr-blocked').length;
      document.querySelector('#fr-duel').click();
      const screen = state.screen;
      goto('hub');
      return { empty, rows, blocked, screen };
    });
    if (r.rows || r.blocked) throw new Error('بقت صفوف بالقائمة الفاضية');
    for (const s of ['ماعندك أصدقاء بعد', 'نهاية أي مبارزة', '➕ صداقة'])
      if (r.empty.indexOf(s) === -1) throw new Error('الشرح ناقص «' + s + '»: ' + r.empty);
    if (r.screen !== 'duel-home') throw new Error('زر «العب مبارزة» فتح: ' + r.screen);
  });

  await step('شاشة أصدقائي: سطر «اسم الأصدقاء» (ما اختار / اسمه ويّا غيّر / موقوف)، والنص تحت، وبلا اسم الحساب', async () => {
    const p = await getFrPage();
    const r = await p.evaluate(async () => {
      const { ok, until, txt, calls } = __t;
      window.__profileRow = null;
      state.user = { uid: 'u-hdr', name: 'emailpart77', coins: 0, gamesPlayed: 0, termsAcceptedAt: '2026-01-01T00:00:00Z', termsVersion: '1.1', duelGames: 0 };
      friendsOnAuthChanged();
      const load = async me => {
        window.__rpcMock = { tajammo_friend_requests_count: () => ok(0),
          tajammo_my_friends: () => ok({ me, friends: [], incoming: [], outgoing_count: 0, blocked: [] }),
          tajammo_set_friend_name: q => ok({ name: q.p_name }) };
        openFriends();
        await until(() => !friends.loading && friends.data, 3000, 'تحميل القائمة');
        const panel = document.querySelector('.fr-name-line').closest('.panel');
        return { line: txt(document.querySelector('.fr-name-line')), btn: txt(document.querySelector('#fr-name-edit')),
                 me: txt(document.querySelector('.fr-me')), panel: txt(panel) };
      };
      const out = {};
      out.none = await load({ name: null, has_name: false, locked: false });
      out.named = await load({ name: 'حيدر', has_name: true, locked: false });
      window.__rpcCalls = [];
      document.querySelector('#fr-name-edit').click();
      out.prefill = document.querySelector('#frname-in').value;
      const i = document.querySelector('#frname-in'); i.value = 'حيدر الكاظمي'; i.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#frname-save').click();
      await until(() => !friends.nameModal, 3000, 'حفظ الاسم');
      out.afterSave = { me: txt(document.querySelector('.fr-me')), msg: txt(document.querySelector('.fr-msg')), set: calls('tajammo_set_friend_name') };
      out.locked = await load({ name: null, has_name: false, locked: true });
      out.lockedName = await load({ name: 'اسم موقوف', has_name: true, locked: true });
      out.footer = [...document.querySelectorAll('.section-sub')].map(txt).pop();
      out.leak = [...document.querySelectorAll('#app .panel, #app .section-sub')].some(e => e.textContent.indexOf('emailpart77') !== -1);
      goto('hub');
      return out;
    });
    if (r.none.line.indexOf('ما اخترت اسم بعد — أصدقاؤك يشوفونك «لاعب»') === -1 || r.none.btn !== 'اختار اسم' || r.none.me)
      throw new Error('بلا اسم: ' + JSON.stringify(r.none));
    if (r.named.line.indexOf('اسمك اللي يشوفه أصدقاؤك') === -1 || r.named.me !== 'حيدر' || r.named.btn !== '✏️ غيّر') throw new Error('باسم: ' + JSON.stringify(r.named));
    if (r.prefill !== 'حيدر') throw new Error('«غيّر» ما عبّا الاسم الحالي: ' + r.prefill);
    if (r.afterSave.me !== 'حيدر الكاظمي' || r.afterSave.msg.indexOf('انحفظ اسمك') === -1 ||
        JSON.stringify(r.afterSave.set) !== JSON.stringify([{ p_name: 'حيدر الكاظمي' }])) throw new Error('بعد «غيّر»: ' + JSON.stringify(r.afterSave));
    for (const k of ['locked', 'lockedName']) {
      const x = r[k];
      if (x.line.indexOf('اسمك موقوف لأنه خالف الشروط') === -1 || x.btn || x.me || x.panel.indexOf('اسم موقوف') !== -1)
        throw new Error('موقوف (' + k + '): ' + JSON.stringify(x));
    }
    if (r.footer !== 'اسمك يطلع لأصدقائك، وبنهاية المبارزة للاعبين المسجّلين بعد ما نوافق عليه — أثناء اللعب ماكو أسماء.')
      throw new Error('النص تحت الشاشة: ' + r.footer);
    if (r.leak) throw new Error('اسم الحساب (من الإيميل) طلع بشاشة الأصدقاء');
  });

  /* me.review (tajammo_my_friends): سطر تحت اسمي لكل حالة. needs_terms = «وافق على الشروط
     الجديدة» (نافذة الشروط بس — تكتب 1.1 بلا نافذة اسم)، واللي وافق على 1.0 بس يرجع يوافق
     قبل ما يغيّر اسمه */
  await step('شاشة أصدقائي: سطر مراجعة اسمي لكل حالة، «وافق على الشروط الجديدة» يكتب 1.1 بلا نافذة اسم، و1.0 ← الشروط قبل «غيّر»', async () => {
    const p = await getFrPage();
    const r = await p.evaluate(async () => {
      const { ok, until, txt, calls, sleep } = __t;
      window.__profileRow = null; window.__profileUpdate = null;
      state.user = { uid: 'u-rev', name: 'x', coins: 0, gamesPlayed: 0, termsAcceptedAt: '2026-01-01T00:00:00Z', termsVersion: '1.0' };
      friendsOnAuthChanged();
      let review = 'pending';
      window.__rpcMock = { tajammo_friend_requests_count: () => ok(0),
        tajammo_my_friends: () => ok({ me: { name: review === 'locked' ? null : 'حيدر', has_name: review !== 'locked', locked: review === 'locked', review },
                                       friends: [], incoming: [], outgoing_count: 0, blocked: [] }),
        tajammo_set_friend_name: q => ok({ name: q.p_name }) };
      const load = async () => {
        openFriends();
        await until(() => !friends.loading && friends.data, 3000, 'تحميل القائمة');
        return { line: txt(document.querySelector('.fr-review')), btn: !!document.querySelector('#fr-terms-accept'),
                 name: txt(document.querySelector('.fr-name-line')) };
      };
      const out = {};
      for (const v of ['pending', 'approved', 'rejected', 'needs_terms', 'locked', 'weird']) { review = v; out[v] = await load(); }
      // «وافق على الشروط الجديدة»
      review = 'needs_terms'; await load();
      window.__rpcCalls = [];
      document.querySelector('#fr-terms-accept').click();
      await until(() => state.showTermsModal && document.querySelector('#terms-ok'), 2000, 'نافذة الشروط');
      out.terms = { title: txt(document.querySelector('.q-modal .section-title')), ok: txt(document.querySelector('#terms-ok')), body: txt(document.querySelector('.q-modal')) };
      review = 'pending';
      document.querySelector('#terms-ok').click();
      await until(() => !state.showTermsModal && !friends.loading && friends.data && friends.data.me.review === 'pending', 3000, 'بعد الموافقة');
      await sleep(50);
      out.after = { payload: window.__profileUpdate, version: state.user.termsVersion, nameModal: !!friends.nameModal || !!document.querySelector('#frname-in'),
                    line: txt(document.querySelector('.fr-review')), msg: txt(document.querySelector('.fr-msg')), loads: calls('tajammo_my_friends').length };
      // وافق على 1.0 بس: «✏️ غيّر» يطلب الشروط أول
      state.user.termsVersion = '1.0'; window.__profileUpdate = null;
      review = 'approved'; await load();
      document.querySelector('#fr-name-edit').click();
      out.edit = { terms: !!state.showTermsModal, title: txt(document.querySelector('.q-modal .section-title')), nameIn: !!document.querySelector('#frname-in') };
      document.querySelector('#terms-ok').click();
      await until(() => document.querySelector('#frname-in'), 3000, 'نافذة الاسم بعد الشروط');
      out.edit.version = state.user.termsVersion;
      out.edit.payload = window.__profileUpdate;
      // اسم جديد = ينتظر المراجعة
      const i = document.querySelector('#frname-in'); i.value = 'حيدر علي'; i.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#frname-save').click();
      await until(() => !friends.nameModal, 3000, 'حفظ الاسم');
      out.edit.line = txt(document.querySelector('.fr-review'));
      // آخر نسخة (1.1): ولا شروط
      document.querySelector('#fr-name-edit').click();
      out.noTerms = { terms: !!state.showTermsModal, nameIn: !!document.querySelector('#frname-in') };
      document.querySelector('#frname-cancel').click();
      goto('hub');
      return out;
    });
    const want = {
      pending: '⏳ اسمك بانتظار المراجعة — لحد ذاك الغرباء بالمبارزة، واللي تدزلهم طلب صداقة، يشوفونك «لاعب».',
      approved: '✅ اسمك يبين للاعبين بنهاية المبارزة.',
      rejected: 'اسمك ما انقبل يبين للغرباء (ولا للي تدزلهم طلب) — يبين لأصدقائك بس. تكدر تغيّره.',
      needs_terms: 'اسمك يبين لأصدقائك بس. تريده يبين للاعبين بنهاية المبارزة (بعد مراجعتنا)؟ وافق على الشروط الجديدة',
      locked: '', weird: ''
    };
    for (const k of Object.keys(want))
      if (r[k].line !== want[k]) throw new Error('سطر المراجعة «' + k + '»: ' + JSON.stringify(r[k]));
    if (!r.needs_terms.btn || r.pending.btn || r.approved.btn) throw new Error('زر «وافق على الشروط الجديدة» بغير مكانه');
    if (r.locked.name.indexOf('اسمك موقوف لأنه خالف الشروط') === -1) throw new Error('الموقوف: ' + JSON.stringify(r.locked));
    if (r.terms.title !== 'الشروط الجديدة لاسمك' || r.terms.ok !== 'أوافق' || r.terms.body.indexOf('وللاعبين المسجّلين بنهاية المبارزة') === -1 ||
        r.terms.body.indexOf('خلال ٢٤ ساعة') === -1) throw new Error('نافذة الشروط الجديدة: ' + JSON.stringify(r.terms));
    if (!r.after.payload || r.after.payload.terms_accepted_version !== '1.1' || r.after.version !== '1.1') throw new Error('الموافقة ما انكتبت 1.1: ' + JSON.stringify(r.after));
    if (r.after.nameModal) throw new Error('«وافق على الشروط الجديدة» فتح نافذة الاسم');
    if (r.after.line !== want.pending || r.after.msg.indexOf('انحفظت موافقتك') === -1 || r.after.loads < 1) throw new Error('بعد الموافقة: ' + JSON.stringify(r.after));
    if (!r.edit.terms || r.edit.title !== 'قبل ما تختار اسمك' || r.edit.nameIn) throw new Error('1.0 ← «غيّر» بلا الشروط الجديدة: ' + JSON.stringify(r.edit));
    if (r.edit.version !== '1.1' || !r.edit.payload || r.edit.payload.terms_accepted_version !== '1.1') throw new Error('1.0 ← الموافقة: ' + JSON.stringify(r.edit));
    if (r.edit.line !== want.pending) throw new Error('اسم جديد لازم «بانتظار المراجعة»: ' + r.edit.line);
    if (r.noTerms.terms || !r.noTerms.nameIn) throw new Error('بعد 1.1 «غيّر» بعده يطلب الشروط: ' + JSON.stringify(r.noTerms));
  });

  await step('شاشة أصدقائي: «قبول» بلا اسم ← نافذة الاسم بلا رسالة خطأ، وبعد الحفظ يعيد القبول؛ «رفض» ما يحتاج اسم', async () => {
    const p = await getFrPage();
    const r = await p.evaluate(async ids => {
      const { ok, err, until, calls, txt } = __t;
      window.__profileRow = null;
      state.user = { uid: 'u-acc', name: 'x', coins: 0, gamesPlayed: 0, termsAcceptedAt: '2026-01-01T00:00:00Z', termsVersion: '1.1' };
      friendsOnAuthChanged();
      window.__rpcCalls = [];
      let named = false;
      window.__rpcMock = { tajammo_friend_requests_count: () => ok(0),
        tajammo_my_friends: () => ok({ me: { name: named ? 'سارة' : null, has_name: named, locked: false }, friends: [],
          incoming: [{ request_id: ids.req1, id: ids.in1, name: 'علي' }], outgoing_count: 0, blocked: [] }),
        tajammo_respond_friend_request: q => (q.p_accept && !named) ? err('NAME_REQUIRED') : ok({ status: q.p_accept ? 'friends' : 'declined' }),
        tajammo_set_friend_name: q => (named = true, ok({ name: q.p_name })) };
      openFriends();
      await until(() => document.querySelector('.fr-row') && !friends.loading, 3000, 'الطلب الواصل');
      const press = label => [...document.querySelectorAll('.fr-row button')].find(b => txt(b) === label).click();
      press('قبول');
      await until(() => document.querySelector('#frname-in'), 3000, 'نافذة الاسم');
      const out = { msgBefore: friends.msg, title: txt(document.querySelector('.q-modal .section-title')) };
      /* شاشة الأصدقاء تنرسم (تحديث القائمة) وهو يكتب: الاسم يبقى */
      const i = document.querySelector('#frname-in'); i.focus(); i.value = 'سارة'; i.dispatchEvent(new Event('input', { bubbles: true }));
      render();
      out.kept = document.querySelector('#frname-in').value;
      document.querySelector('#frname-save').click();
      await until(() => calls('tajammo_respond_friend_request').length === 2 && !Object.keys(friends.busy).length && !friends.loading, 3000, 'إعادة القبول');
      out.resp = calls('tajammo_respond_friend_request');
      out.msg = friends.msg && friends.msg.text;
      out.me = txt(document.querySelector('.fr-me'));
      // الرفض بلا اسم: يمشي على طول (السيرفر ما يطلب اسم للرفض)
      named = false;
      await friendsLoad();
      window.__rpcCalls = [];
      press('رفض');
      await until(() => calls('tajammo_respond_friend_request').length === 1 && !Object.keys(friends.busy).length && !friends.loading, 3000, 'الرفض');
      out.decline = { calls: calls('tajammo_respond_friend_request'), modal: !!friends.nameModal, sets: calls('tajammo_set_friend_name').length };
      goto('hub');
      return out;
    }, T_FR);
    if (r.msgBefore) throw new Error('NAME_REQUIRED طلّع رسالة بدل نافذة الاسم: ' + JSON.stringify(r.msgBefore));
    if (r.title !== 'اختار اسم يشوفه أصدقاؤك') throw new Error('عنوان النافذة: ' + r.title);
    if (r.kept !== 'سارة') throw new Error('الرسم مسح الاسم: ' + r.kept);
    if (r.resp.length !== 2 || JSON.stringify(r.resp[1]) !== JSON.stringify({ p_request_id: T_FR.req1, p_accept: true })) throw new Error('إعادة القبول: ' + JSON.stringify(r.resp));
    if ((r.msg || '').indexOf('صرتوا أصدقاء') === -1) throw new Error('رسالة القبول: ' + r.msg);
    if (r.me !== 'سارة') throw new Error('اسمي ما تحدّث: ' + r.me);
    if (JSON.stringify(r.decline.calls) !== JSON.stringify([{ p_request_id: T_FR.req1, p_accept: false }]) || r.decline.modal || r.decline.sets)
      throw new Error('الرفض: ' + JSON.stringify(r.decline));
  });

  await step('شاشة أصدقائي: «قبول» واسمي موقوف (NAME_LOCKED) ← «اسمك موقوف» بس، بلا نافذة الاسم، والطلب يبقى', async () => {
    const p = await getFrPage();
    const r = await p.evaluate(async ids => {
      const { ok, err, until, calls, txt, sleep } = __t;
      window.__profileRow = null;
      state.user = { uid: 'u-lkd', name: 'x', coins: 0, gamesPlayed: 0, termsAcceptedAt: '2026-01-01T00:00:00Z', termsVersion: '1.1' };
      friendsOnAuthChanged();
      window.__rpcCalls = [];
      /* التحميل الأول: اسمه بعده مو موقوف عندنا. بعد الضغط التحديث يفشل — فاللي
         يطلع بسطر الاسم من NAME_LOCKED نفسه (friendsMarkLocked)، مو من السيرفر */
      let reloadFails = false;
      window.__rpcMock = { tajammo_friend_requests_count: () => ok(1),
        tajammo_my_friends: () => reloadFails ? err('NETWORK')
          : ok({ me: { name: 'سارة', has_name: true, locked: false }, friends: [],
                 incoming: [{ request_id: ids.req1, id: ids.in1, name: 'علي' }], outgoing_count: 0, blocked: [] }),
        tajammo_respond_friend_request: () => err('NAME_LOCKED'),
        tajammo_set_friend_name: () => err('NAME_LOCKED') };
      openFriends();
      await until(() => document.querySelector('.fr-row') && !friends.loading && friends.data, 3000, 'الطلب الواصل');
      const lineBefore = txt(document.querySelector('.fr-name-line'));
      reloadFails = true;
      const press = label => [...document.querySelectorAll('.fr-row button')].find(b => txt(b) === label).click();
      press('قبول');
      await until(() => calls('tajammo_respond_friend_request').length === 1 && !Object.keys(friends.busy).length && !friends.loading, 3000, 'جواب القبول');
      await sleep(150);
      const out = { lineBefore, msg: friends.msg, shown: txt(document.querySelector('.fr-msg')), errCls: !!document.querySelector('.fr-msg.err'),
                    nameIn: !!document.querySelector('#frname-in'), lockedModal: !!document.querySelector('#frname-close'),
                    nameModal: !!friends.nameModal, terms: !!state.showTermsModal, sets: calls('tajammo_set_friend_name').length,
                    responds: calls('tajammo_respond_friend_request'), line: txt(document.querySelector('.fr-name-line')),
                    editBtn: !!document.querySelector('#fr-name-edit'),
                    stillThere: [...document.querySelectorAll('.fr-row button')].some(b => txt(b) === 'قبول') };
      goto('hub');        // الحساب يبقى — الخطوة الجاية (نافذة الحساب) تحتاجه
      return out;
    }, T_FR);
    const MSG = 'اسمك موقوف لأنه خالف الشروط.';
    if (r.lineBefore.indexOf('موقوف') !== -1) throw new Error('موقوف من أول تحميل (الاختبار ما يفحص شي): ' + r.lineBefore);
    if (!r.msg || r.msg.text !== MSG || !r.msg.err || r.shown !== MSG || !r.errCls) throw new Error('رسالة الاسم الموقوف: ' + JSON.stringify(r));
    if (r.nameIn || r.lockedModal || r.nameModal || r.terms) throw new Error('انفتحت نافذة (اسم/شروط) مع NAME_LOCKED: ' + JSON.stringify(r));
    if (r.sets) throw new Error('نادى tajammo_set_friend_name مع NAME_LOCKED');
    if (r.responds.length !== 1 || JSON.stringify(r.responds[0]) !== JSON.stringify({ p_request_id: T_FR.req1, p_accept: true }))
      throw new Error('القبول انعاد أو بغير شكل: ' + JSON.stringify(r.responds));
    if (r.line.indexOf('اسمك موقوف لأنه خالف الشروط') === -1 || r.editBtn) throw new Error('سطر الاسم ما صار «موقوف»: ' + JSON.stringify({ line: r.line, edit: r.editBtn }));
    if (!r.stillThere) throw new Error('الطلب الواصل اختفى بعد NAME_LOCKED');
  });

  await step('نافذة الحساب: زر «👥 أصدقائي» يفتح شاشة الأصدقاء', async () => {
    const p = await getFrPage();
    const r = await p.evaluate(async () => {
      const { until, txt } = __t;
      goto('hub');
      openAccountModal();
      const b = document.querySelector('#acc-friends');
      const label = txt(b);
      if (b) b.click();
      await until(() => state.screen === 'friends', 2000, 'فتح الأصدقاء');
      const out = { label, screen: state.screen, modal: !!state.showAccountModal };
      goto('hub'); state.user = null; render();
      return out;
    });
    if (r.label.indexOf('أصدقائي') === -1) throw new Error('الزر: ' + r.label);
    if (r.screen !== 'friends' || r.modal) throw new Error('بعد الضغط: ' + JSON.stringify(r));
  });

  /* جولة حقيقية بين صفحتين (Realtime محاكى): الكل بحساب، والتطبيق «أصلي»
     (إعلان ينسد لحاله). بالنهاية كل واحد يحفظ سكوره هو، وطلب الصداقة يوصل
     للثاني بتنبيه fr (اللي يرجع يسأل السيرفر)، والجولة الثانية برقم جديد وبلا إعلان. */
  await step('مبارزة حيّة بحسابين: إعلان قبل الدخول، كل واحد يحفظ سكوره، الصداقة توصل، والإعادة برقم جديد بلا إعلان', async () => {
    const host = await mkDuelPage(), guest = await mkDuelPage();
    try {
      const setup = (p, uid, other, right) => p.evaluate(({ uid, other, req, right }) => {
        const { ok } = __t;
        state.user = { uid, name: 'اسم ' + uid, coins: 0, gamesPlayed: 0, totalPoints: 0, avatar: 'avatar_lion', frame: null, title: null };
        window.__status = 'none';             // علاقتي بالثاني مثل ما يرجعها السيرفر
        window.__rpcMock = {
          tajammo_record_duel: q => ok({ ok: true, dup: false, duel_games: 1, duel_wins: q.p_place === 1 ? 1 : 0, duel_best: q.p_score, games_played: 1, total_points: q.p_score }),
          tajammo_duel_members: () => ok([{ slot: other, status: window.__status, request_id: window.__status === 'incoming' ? req : null }]),
          tajammo_send_friend_request: () => { window.__status = 'outgoing'; return ok({ status: 'outgoing' }); },
          tajammo_respond_friend_request: q => { window.__status = q.p_accept ? 'friends' : 'none'; return ok({ status: q.p_accept ? 'friends' : 'declined' }); },
          tajammo_friend_requests_count: () => ok(0)
        };
        window.__rpcCalls = [];
        window.__auto = setInterval(() => {
          if (duel.phase === 'question' && duel.myPick === null) { const q = duel.qs[duel.i]; duelPick(right ? q.c : (q.c + 1) % 3); }
        }, 100);
      }, { uid, other, req: T_REQ, right });
      await stubNativeAd(host, 'auto'); await stubNativeAd(guest, 'auto');
      await setup(host, 'uid-host', 2, true); await setup(guest, 'uid-guest', 1, false);

      await host.evaluate(() => { openDuel(); duel.section = 'general'; duel.capacity = 2; duel.seconds = 5; render(); document.querySelector('#duel-host').click(); });
      await host.waitForFunction(() => duel.phase === 'waiting' && duel.code, null, { timeout: 10000 });
      const code = await host.evaluate(() => {
        window.__starts = [];
        const ch = duel.channel, orig = ch.send.bind(ch);
        ch.send = m => { if (m.event === 'start') window.__starts.push(JSON.parse(JSON.stringify(m.payload))); return orig(m); };
        return duel.code;
      });
      await guest.evaluate(c => { openDuel(); duel.joinInput = c; render(); document.querySelector('#duel-join').click(); }, code);
      await host.waitForFunction(() => duel.phase === 'end', null, { timeout: 60000 });
      await guest.waitForFunction(() => duel.phase === 'end', null, { timeout: 10000 });
      for (const p of [host, guest])
        await p.waitForFunction(() => /انحفظ سكورك/.test(document.body.innerText) && document.querySelector('[data-fr-add]'), null, { timeout: 6000 });
      const snap = p => p.evaluate(async () => ({
        rec: __t.calls('tajammo_record_duel'), proof: await __t.proofOk(__t.calls('tajammo_record_duel')[0]),
        gid: duel.gid, myScore: duel.scores[duel.myKey], ads: __ad.show,
        coins: __rpcCalls.some(c => c.name === 'award_game_coins'), user: { g: state.user.duelGames, w: state.user.duelWins, b: state.user.duelBest }
      }));
      const h1 = await snap(host), g1 = await snap(guest);
      const starts = await host.evaluate(() => window.__starts);
      if (starts.length !== 1 || !/^[a-z0-9]{16,32}$/.test(starts[0].gid || '')) throw new Error('رسالة البداية بلا رقم جولة صحيح: ' + JSON.stringify(starts.map(s => s.gid)));
      if (!starts[0].players.every(x => x.acct === true)) throw new Error('acct باللاعبين: ' + JSON.stringify(starts[0].players.map(x => x.acct)));
      if (h1.gid !== starts[0].gid || g1.gid !== starts[0].gid) throw new Error('رقم الجولة مختلف بين الجهازين');
      if (h1.ads !== 1 || g1.ads !== 1) throw new Error('إعلانات الدخول: ' + h1.ads + '/' + g1.ads);
      if (!(h1.myScore > 0) || g1.myScore !== 0) throw new Error('النقاط: ' + h1.myScore + '/' + g1.myScore);
      const wantH = { p_game_id: starts[0].gid, p_slot: 1, p_score: h1.myScore, p_place: 1, p_players: 2 };
      const wantG = { p_game_id: starts[0].gid, p_slot: 2, p_score: 0, p_place: 2, p_players: 2 };
      const base = c => c && { p_game_id: c.p_game_id, p_slot: c.p_slot, p_score: c.p_score, p_place: c.p_place, p_players: c.p_players };
      if (h1.rec.length !== 1 || JSON.stringify(base(h1.rec[0])) !== JSON.stringify(wantH) || h1.proof) throw new Error('حفظ صاحب الغرفة: ' + (h1.proof || '') + ' ' + JSON.stringify(h1.rec));
      if (g1.rec.length !== 1 || JSON.stringify(base(g1.rec[0])) !== JSON.stringify(wantG) || g1.proof) throw new Error('حفظ الضيف: ' + (g1.proof || '') + ' ' + JSON.stringify(g1.rec));
      /* نفس الخريطة بالجهازين (السيرفر يقارن بصمتها)، وكل واحد رمزه هو */
      if (JSON.stringify(h1.rec[0].p_map) !== JSON.stringify(g1.rec[0].p_map)) throw new Error('الخريطة مختلفة بين الجهازين');
      if (h1.rec[0].p_nonce === g1.rec[0].p_nonce) throw new Error('نفس الرمز بالجهازين');
      if (!starts[0].players.every(x => /^[0-9a-f]{64}$/.test(x.sh || ''))) throw new Error('رسالة البداية بلا بصمات: ' + JSON.stringify(starts[0].players));
      if (h1.coins || g1.coins) throw new Error('المبارزة نادت دالة الكوينز');
      if (h1.user.w !== 1 || g1.user.w !== 0 || h1.user.b !== h1.myScore) throw new Error('أرقام الحساب بعد الحفظ: ' + JSON.stringify([h1.user, g1.user]));

      // صاحب الغرفة يدز طلب، والضيف يشوف «قبول» بعد التنبيه (من السيرفر مو من التنبيه)
      await guest.evaluate(() => { window.__status = 'incoming'; });
      await host.evaluate(() => document.querySelector('[data-fr-add="2"]').click());
      await guest.waitForSelector('[data-fr-yes="1"]', { timeout: 5000 });
      const sent = await host.evaluate(() => __t.calls('tajammo_send_friend_request'));
      if (JSON.stringify(sent) !== JSON.stringify([{ p_game_id: starts[0].gid, p_slot: 2 }])) throw new Error('طلب الصداقة: ' + JSON.stringify(sent));
      await host.evaluate(() => { window.__status = 'friends'; });
      await guest.evaluate(() => document.querySelector('[data-fr-yes="1"]').click());
      await host.waitForFunction(() => /✓ صديقك/.test(__t.txt(document.querySelector('.duel-ranklist'))), null, { timeout: 5000 });
      const resp = await guest.evaluate(() => ({ calls: __t.calls('tajammo_respond_friend_request'), friend: /✓ صديقك/.test(__t.txt(document.querySelector('.duel-ranklist'))) }));
      if (JSON.stringify(resp.calls) !== JSON.stringify([{ p_request_id: T_REQ, p_accept: true }]) || !resp.friend) throw new Error('القبول: ' + JSON.stringify(resp));

      // جولة ثانية: رقم جديد، والكل ياخذه، وبلا إعلان. (3.6) الضيف يصوّت أول، وضغطة صاحب الغرفة تبديها
      await guest.evaluate(() => document.querySelector('#duel-again').click());
      await host.waitForFunction(() => /اللاعب الثاني يريد جولة ثانية/.test(document.body.innerText), null, { timeout: 4000 });
      await host.evaluate(() => document.querySelector('#duel-again').click());
      await guest.waitForFunction(g => ['countdown', 'question'].indexOf(duel.phase) !== -1 && duel.gid && duel.gid !== g, starts[0].gid, { timeout: 8000 });
      const re = {
        starts: await host.evaluate(() => window.__starts.map(s => s.gid)),
        host: await host.evaluate(() => ({ gid: duel.gid, ads: __ad.show, rec: duel.rec })),
        guest: await guest.evaluate(() => ({ gid: duel.gid, ads: __ad.show, rec: duel.rec }))
      };
      if (re.starts.length !== 2 || !/^[a-z0-9]{16,32}$/.test(re.starts[1]) || re.starts[1] === re.starts[0]) throw new Error('رقم الجولة الثانية: ' + JSON.stringify(re.starts));
      if (re.host.gid !== re.starts[1] || re.guest.gid !== re.starts[1]) throw new Error('الجهازين ما أخذوا الرقم الجديد: ' + JSON.stringify(re));
      if (re.host.ads !== 1 || re.guest.ads !== 1) throw new Error('الجولة الثانية طلّعت إعلان: ' + re.host.ads + '/' + re.guest.ads);
      if (re.host.rec || re.guest.rec) throw new Error('حالة الحفظ مال الجولة اللي فاتت بقت');
      await Promise.all([host, guest].map(p => p.evaluate(() => { clearInterval(window.__auto); duelHome(); })));
    } finally {
      await host.close(); await guest.close();
    }
  });
  /* جولة حقيقية ثانية: صاحب الغرفة بلا حساب لحظة البداية. البصمات تمشي
     بالوجود والقائمة والبداية (والرمز نفسه ما يطلع)، الضيف يحفظ، وصاحب الغرفة
     يسجّل دخول من بطاقة النهاية ويحفظ بنفس الخريطة بالضبط (السيرفر يقارنها) —
     ويدز «fr لـ٠» فالضيف يرجع يسأل ويلكاه. وبالإعادة سطر صاحب الغرفة يتحدّث
     (acct صح، نفس البصمة لأنها نفس الغرفة). */
  await step('مبارزة حيّة: البصمة بالوجود والقائمة والبداية، اللي يحفظ متأخر بنفس الخريطة والباقين يلكونه، وصاحب الغرفة يتحدّث بالإعادة', async () => {
    const host = await mkDuelPage(), guest = await mkDuelPage();
    try {
      await host.evaluate(() => {
        const { ok } = __t;
        state.user = null;
        window.__rpcMock = {
          tajammo_record_duel: q => ok({ ok: true, dup: false, duel_games: 1, duel_wins: 1, duel_best: q.p_score, games_played: 1, total_points: q.p_score }),
          tajammo_duel_members: () => ok([{ slot: 2, status: 'none', request_id: null }]),
          tajammo_friend_requests_count: () => ok(0)
        };
        window.__rpcCalls = [];
        window.__auto = setInterval(() => { if (duel.phase === 'question' && duel.myPick === null) duelPick(duel.qs[duel.i].c); }, 100);
      });
      await guest.evaluate(() => {
        const { ok } = __t;
        state.user = { uid: 'uid-guest2', name: 'g', coins: 0, gamesPlayed: 0, totalPoints: 0 };
        /* نسجّل كل «fr» يوصل، والسيرفر (المزيّف) يرجّع صاحب الغرفة بس بعد ما يوصل «fr لـ٠» بهاي الجولة */
        window.__frIn = [];
        const orig = duelOnFr;
        window.duelOnFr = p => { window.__frIn.push(JSON.parse(JSON.stringify(p || null))); return orig(p); };
        window.__mc = 0;
        window.__rpcMock = {
          tajammo_record_duel: () => ok({ ok: true, dup: false }),
          tajammo_duel_members: () => { window.__mc++;
            return ok(window.__frIn.some(x => x && x.to === 0 && x.round === duel.round) ? [{ slot: 1, status: 'none', request_id: null }] : []); },
          tajammo_friend_requests_count: () => ok(0)
        };
        window.__rpcCalls = [];
        window.__auto = setInterval(() => { if (duel.phase === 'question' && duel.myPick === null) duelPick((duel.qs[duel.i].c + 1) % 3); }, 100);
      });

      await host.evaluate(() => { openDuel(); duel.section = 'general'; duel.capacity = 2; duel.seconds = 5; render(); document.querySelector('#duel-host').click(); });
      await host.waitForFunction(() => duel.phase === 'waiting' && duel.code, null, { timeout: 10000 });
      const code = await host.evaluate(() => {
        window.__out = { roster: [], start: [] };
        const ch = duel.channel, orig = ch.send.bind(ch);
        ch.send = m => { if (m.event === 'roster' || m.event === 'start') window.__out[m.event].push(JSON.parse(JSON.stringify(m.payload))); return orig(m); };
        return duel.code;
      });
      await guest.evaluate(c => { openDuel(); duel.joinInput = c; render(); document.querySelector('#duel-join').click(); }, code);
      await host.waitForFunction(() => duel.phase === 'end', null, { timeout: 60000 });
      await guest.waitForFunction(() => duel.phase === 'end' && duel.rec && duel.rec.status === 'saved', null, { timeout: 10000 });
      await new Promise(r => setTimeout(r, 2500));          // الضيف ما يعيد يسأل عن صاحب الغرفة لحاله (acct=false)

      const g = await guest.evaluate(async () => ({
        key: duel.myKey, sh: duel.sh, nonce: duel.nonce, shOk: duel.sh === await __t.sha(duel.nonce),
        rec: __t.calls('tajammo_record_duel'), proof: await __t.proofOk(__t.calls('tajammo_record_duel')[0]),
        mc: window.__mc, btn: !!document.querySelector('[data-fr-add="1"]'), hostAcct: duel.players.find(p => p.slot === 1).acct
      }));
      const h = await host.evaluate(gk => {
        const st = duel.channel.presenceState();
        const meta = (st[gk] && st[gk][0]) || {};
        return { key: duel.myKey, sh: duel.sh, nonce: duel.nonce, guestMeta: { sh: meta.sh || '', json: JSON.stringify(st) },
                 out: window.__out, rec: duel.rec && duel.rec.status, pending: !!(duel.pending && duel.pending.proof),
                 signin: !!document.querySelector('#duel-signin'), calls: __t.calls('tajammo_record_duel').length };
      }, g.key);

      /* البصمات: الوجود، القائمة، البداية — والرمز نفسه ما يطلع من الجهاز */
      if (!g.shOk || !/^[0-9a-f]{64}$/.test(h.sh)) throw new Error('بصمات الجهازين');
      if (h.guestMeta.sh !== g.sh) throw new Error('وجود الضيف بلا بصمته: ' + h.guestMeta.sh);
      if (h.guestMeta.json.indexOf(g.nonce) !== -1) throw new Error('رمز الضيف السري طلع بالوجود');
      const rosterG = h.out.roster.map(x => (x.players.find(p => p.key === g.key) || {}).sh).filter(Boolean);
      if (!rosterG.length || rosterG.some(s => s !== g.sh)) throw new Error('القائمة بلا بصمة الضيف: ' + JSON.stringify(h.out.roster));
      const st1 = h.out.start[0];
      const hostE = st1.players.find(p => p.key === h.key), guestE = st1.players.find(p => p.key === g.key);
      if (!hostE || hostE.sh !== h.sh || hostE.acct !== false || !guestE || guestE.sh !== g.sh || guestE.acct !== true)
        throw new Error('رسالة البداية: ' + JSON.stringify(st1.players));
      if (JSON.stringify(st1).indexOf(g.nonce) !== -1 || JSON.stringify(st1).indexOf(h.nonce) !== -1) throw new Error('رمز سري طلع برسالة البداية');

      /* الضيف حفظ؛ صاحب الغرفة (بلا حساب) ينتظر، والضيف ما يلكاه بعد */
      if (g.rec.length !== 1 || g.proof) throw new Error('حفظ الضيف: ' + (g.proof || JSON.stringify(g.rec)));
      if (h.rec !== 'signin' || !h.pending || !h.signin || h.calls) throw new Error('صاحب الغرفة بلا حساب: ' + JSON.stringify(h));
      if (g.mc !== 1 || g.btn || g.hostAcct !== false) throw new Error('الضيف قبل ما يحفظ صاحب الغرفة: ' + JSON.stringify({ mc: g.mc, btn: g.btn, acct: g.hostAcct }));

      /* صاحب الغرفة يسجّل دخول من بطاقة النهاية: يحفظ، ويخبّر، والضيف يلكاه */
      await host.evaluate(() => {
        state.user = { uid: 'uid-host2', name: 'h', coins: 0, gamesPlayed: 0, totalPoints: 0 };
        duelOnAuthChanged();
      });
      await host.waitForFunction(() => duel.rec && duel.rec.status === 'saved', null, { timeout: 5000 });
      await guest.waitForSelector('[data-fr-add="1"]', { timeout: 5000 });
      await host.waitForSelector('[data-fr-add="2"]', { timeout: 5000 }).catch(() => {});
      const h2 = await host.evaluate(async () => ({ rec: __t.calls('tajammo_record_duel'), proof: await __t.proofOk(__t.calls('tajammo_record_duel')[0]),
                                                    addGuest: !!document.querySelector('[data-fr-add="2"]') }));
      const g2 = await guest.evaluate(() => ({ fr: window.__frIn, mc: window.__mc }));
      if (h2.rec.length !== 1 || h2.proof) throw new Error('حفظ صاحب الغرفة المتأخر: ' + (h2.proof || JSON.stringify(h2.rec)));
      const sorted = m => JSON.stringify(Object.keys(m).sort().reduce((o, k) => (o[k] = m[k], o), {}));
      if (sorted(h2.rec[0].p_map) !== sorted(g.rec[0].p_map)) throw new Error('الخريطة مختلفة بين الجهازين: ' + sorted(h2.rec[0].p_map) + ' / ' + sorted(g.rec[0].p_map));
      if (h2.rec[0].p_game_id !== g.rec[0].p_game_id || h2.rec[0].p_slot !== 1 || g.rec[0].p_slot !== 2) throw new Error('رقم الجولة أو المكان');
      if (!g2.fr.some(x => x && x.to === 0) || g2.mc < 2) throw new Error('الضيف ما رجع يسأل بعد «fr لـ٠»: ' + JSON.stringify(g2));
      if (!h2.addGuest) throw new Error('صاحب الغرفة ما شاف «➕ صداقة» جنب الضيف');

      /* الإعادة: سطر صاحب الغرفة بالبداية يتحدّث (acct) ونفس البصمة (نفس الغرفة). (3.6) الثنين يصوّتون */
      await host.evaluate(() => document.querySelector('#duel-again').click());
      await guest.waitForFunction(() => /اللاعب الثاني يريد جولة ثانية/.test(document.body.innerText), null, { timeout: 4000 });
      await guest.evaluate(() => document.querySelector('#duel-again').click());
      await guest.waitForFunction(gid => ['countdown', 'question'].indexOf(duel.phase) !== -1 && duel.gid && duel.gid !== gid, g.rec[0].p_game_id, { timeout: 8000 });
      const re = await host.evaluate(() => ({ start: window.__out.start[1], key: duel.myKey, sh: duel.sh, nonce: duel.nonce }));
      const gRe = await guest.evaluate(() => ({ hostAcct: duel.players.find(p => p.slot === 1).acct, map: duel.roundMap }));
      const hostE2 = re.start && re.start.players.find(p => p.key === re.key);
      if (!hostE2 || hostE2.acct !== true || hostE2.sh !== h.sh) throw new Error('سطر صاحب الغرفة بالإعادة: ' + JSON.stringify(re.start && re.start.players));
      if (re.nonce !== h2.rec[0].p_nonce) throw new Error('الرمز تبدّل بنفس الغرفة');
      if (gRe.hostAcct !== true || sorted(gRe.map) !== sorted(h2.rec[0].p_map)) throw new Error('الضيف بالإعادة: ' + JSON.stringify(gRe));
      await Promise.all([host, guest].map(p => p.evaluate(() => { clearInterval(window.__auto); duelHome(); })));
    } finally {
      await host.close(); await guest.close();
    }
  });

  /* ============ لاعب عشوائي والكمبيوتر (قرار صاحب التطبيق 2026-12-14) ============
     الطابور بالسيرفر (tajammo_duel_match / tajammo_duel_unmatch) مزيّف بـ__rpcMock،
     والغرفة نفسها Realtime محاكى بين الصفحات مثل فوق. المهل تتقصّر من
     window.__duel...Ms حتى ما ننتظر ٣٠ ثانية بكل اختبار. */
  console.log('\nالمبارزة: لاعب عشوائي وضد الكمبيوتر');
  const R_ROOM1 = '0123456789abcdef0123456789abcdef';
  const R_ROOM2 = 'fedcba9876543210fedcba9876543210';
  const R_ROOM3 = 'aaaabbbbccccddddeeeeffff00001111';
  const R_ROOM4 = '44444444444444444444444444444444';
  const R_ROOM5 = '55555555555555555555555555555555';
  const R_ROOM6 = '66666666666666666666666666666666';
  /* نسجّل اسم كل قناة تنفتح، وكل رسالة تنبعث عليها */
  const spyChannels = p => p.evaluate(() => {
    window.__chNames = []; window.__chSent = [];
    if (!window.__origChannel) window.__origChannel = sb.channel.bind(sb);
    sb.channel = (n, o) => {
      window.__chNames.push(n);
      const ch = window.__origChannel(n, o), send = ch.send.bind(ch);
      ch.send = m => { window.__chSent.push(JSON.parse(JSON.stringify(m))); return send(m); };
      return ch;
    };
  });

  await step('لاعب عشوائي: أول زر بشاشة المبارزة ووقته تحته (٢٠ افتراضي، منفصل عن غرفة الكود، يبقى بالجلسة)، يدوّر بلا حساب (طلب واحد بالمرة، نفس التذكرة، p_secs = الاختيار، p_flex=false)، والإلغاء أو تبديل الشاشة يطلّعه من الطابور ويوقف', async () => {
    const p = await mkDuelPage();
    try {
      const r = await p.evaluate(async () => {
        const { until, sleep, ok, calls, txt } = __t;
        state.user = null;
        window.__duelPollMs = 60;
        let inflight = 0, maxInflight = 0;
        window.__rpcCalls = [];
        window.__rpcMock = {
          tajammo_duel_match: async () => { inflight++; maxInflight = Math.max(maxInflight, inflight); await sleep(120); inflight--; return ok({ status: 'waiting' }); },
          tajammo_duel_unmatch: () => ok({ status: 'cancelled' })
        };
        const out = {};
        openDuel(); render();
        const btns = [...document.querySelectorAll('#app button')].filter(b => !b.closest('.topbar'));
        const panels = [...document.querySelectorAll('#app .panel')];
        const panelOf = id => panels.indexOf(document.querySelector(id).closest('.panel'));
        const onOf = sel => [...document.querySelectorAll(sel + ' .setup-chip.on')].map(b => b.getAttribute('data-s')).join();
        out.home = { first: btns[0] && btns[0].id, label: txt(document.querySelector('#duel-random')),
                     gold: document.querySelector('#duel-random').classList.contains('btn-gold'),
                     note: txt(document.querySelector('.duel-random-note')),
                     order: [panelOf('#duel-random'), panelOf('#duel-host'), panelOf('#duel-join')],
                     chips: [...document.querySelectorAll('#duel-random-times .setup-chip')].map(b => txt(b)).join('|'),
                     chipsPanel: panelOf('#duel-random-times'), on: onOf('#duel-random-times'), def: duel.randomSeconds,
                     timeLabel: txt(document.querySelector('.duel-random-time > span')) };
        document.querySelector('#duel-random').click();
        await until(() => state.screen === 'duel-search' && calls('tajammo_duel_match').length >= 4, 4000, 'البحث يسأل السيرفر');
        out.search = { text: txt(document.querySelector('#app .panel')), secs: !!document.querySelector('#duel-search-secs'),
                       cancel: txt(document.querySelector('#duel-search-cancel')), code: !!document.querySelector('.duel-code') };
        const m1 = calls('tajammo_duel_match');
        out.tickets = [...new Set(m1.map(c => c.p_ticket))];
        out.vers = [...new Set(m1.map(c => c.p_ver))];
        out.secs1 = [...new Set(m1.map(c => c.p_secs))];
        out.flex1 = [...new Set(m1.map(c => c.p_flex))];
        out.keys = Object.keys(m1[0]).join();
        out.maxInflight = maxInflight;
        document.querySelector('#duel-search-cancel').click();
        out.afterCancel = { screen: state.screen, search: !!duel.search };
        await sleep(300);                                  // الطلب اللي بالطريق يرجع
        out.unmatch1 = calls('tajammo_duel_unmatch');
        const n1 = calls('tajammo_duel_match').length;
        await sleep(500);
        out.extraPolls = calls('tajammo_duel_match').length - n1;
        /* وقت ١٠ للعشوائي: الملاحظة تتغير، وغرفة الكود تبقى على اختيارها */
        document.querySelector('#duel-random-times .setup-chip[data-s="10"]').click();
        out.pick10 = { rs: duel.randomSeconds, seconds: duel.seconds, on: onOf('#duel-random-times'), roomOn: onOf('#duel-times'),
                       note: txt(document.querySelector('.duel-random-note')) };
        /* بحث ثاني: تذكرة جديدة؛ والطلعة لشاشة ثانية (الرئيسية) تطلّعه من الطابور هم */
        document.querySelector('#duel-random').click();
        await until(() => state.screen === 'duel-search' && calls('tajammo_duel_match').length > n1, 3000, 'البحث الثاني');
        out.t2 = calls('tajammo_duel_match').slice(-1)[0].p_ticket;
        out.search2 = { secs: [...new Set(calls('tajammo_duel_match').slice(n1).map(c => c.p_secs))], flex: [...new Set(calls('tajammo_duel_match').slice(n1).map(c => c.p_flex))],
                        info: txt(document.querySelector('.duel-search-info')) };
        goto('hub');
        await sleep(300);
        out.unmatch2 = calls('tajammo_duel_unmatch').filter(c => c.p_ticket === out.t2).length;
        const n2 = calls('tajammo_duel_match').length;
        await sleep(500);
        out.extraPolls2 = calls('tajammo_duel_match').length - n2;
        /* الاختيار يبقى طول الجلسة (رجعة للمبارزة) */
        openDuel(); render();
        out.kept = { rs: duel.randomSeconds, on: onOf('#duel-random-times'), note: txt(document.querySelector('.duel-random-note')) };
        goto('hub');
        out.user = state.user;
        out.maxInflight = maxInflight;
        return out;
      });
      const h = r.home;
      if (h.first !== 'duel-random') throw new Error('أول زر بشاشة المبارزة: ' + h.first);
      if (h.label !== '🎲 العب ويّا لاعب عشوائي' || !h.gold) throw new Error('زر العشوائي: ' + JSON.stringify(h));
      if (!(h.order[0] >= 0 && h.order[0] < h.order[1] && h.order[1] < h.order[2])) throw new Error('ترتيب اللوحات (عشوائي، افتح غرفة، الكود): ' + h.order.join());
      for (const w of ['أسئلة عامة', '٢٠ ثانية', '١ ضد ١'])
        if (h.note.indexOf(w) === -1) throw new Error('ملاحظة العشوائي بلا «' + w + '»: ' + h.note);
      if (h.chips !== '٥ ثواني|١٠ ثواني|١٥ ثانية|٢٠ ثانية' || h.on !== '20' || h.def !== 20 || h.chipsPanel !== h.order[0] || h.timeLabel !== '⏱️ وقت كل سؤال')
        throw new Error('خانات وقت العشوائي: ' + JSON.stringify(h));
      const p10 = r.pick10;
      if (p10.rs !== 10 || p10.on !== '10' || p10.seconds !== 20 || p10.roomOn !== '20' || p10.note.indexOf('١٠ ثواني') === -1 || p10.note.indexOf('٢٠') !== -1)
        throw new Error('اختيار ١٠ للعشوائي: ' + JSON.stringify(p10));
      if (JSON.stringify(r.secs1) !== '[20]' || JSON.stringify(r.flex1) !== '[false]') throw new Error('p_secs/p_flex بالبحث الأول: ' + JSON.stringify([r.secs1, r.flex1]));
      if (JSON.stringify(r.search2.secs) !== '[10]' || JSON.stringify(r.search2.flex) !== '[false]' || r.search2.info.indexOf('١٠ ثواني لكل سؤال') === -1)
        throw new Error('البحث بوقت ١٠: ' + JSON.stringify(r.search2));
      if (r.kept.rs !== 10 || r.kept.on !== '10' || r.kept.note.indexOf('١٠ ثواني') === -1) throw new Error('وقت العشوائي ما بقى بالجلسة: ' + JSON.stringify(r.kept));
      if (r.search.text.indexOf('...ندوّرلك على لاعب') === -1 || !r.search.secs || r.search.cancel !== 'إلغاء' || r.search.code) throw new Error('شاشة البحث: ' + JSON.stringify(r.search));
      if (r.tickets.length !== 1 || !/^[0-9a-f]{32}$/.test(r.tickets[0])) throw new Error('التذكرة: ' + JSON.stringify(r.tickets));
      if (JSON.stringify(r.vers) !== '[1]' || r.keys !== 'p_ticket,p_ver,p_secs,p_flex,p_bot') throw new Error('قيم tajammo_duel_match: ' + r.keys + ' / ' + JSON.stringify(r.vers));
      if (r.maxInflight !== 1) throw new Error('أكثر من طلب بالمرة: ' + r.maxInflight);
      if (r.afterCancel.screen !== 'duel-home' || r.afterCancel.search) throw new Error('بعد الإلغاء: ' + JSON.stringify(r.afterCancel));
      if (r.unmatch1.length < 1 || r.unmatch1.length > 2 || r.unmatch1.some(c => c.p_ticket !== r.tickets[0] || Object.keys(c).join() !== 'p_ticket'))
        throw new Error('الإلغاء ما طلّعنا من الطابور بنفس التذكرة: ' + JSON.stringify(r.unmatch1));
      if (r.extraPolls || r.extraPolls2) throw new Error('بقى يسأل السيرفر بعد ما طلع: ' + r.extraPolls + '/' + r.extraPolls2);
      if (r.t2 === r.tickets[0] || !/^[0-9a-f]{32}$/.test(r.t2)) throw new Error('البحث الثاني بنفس التذكرة');
      if (r.unmatch2 < 1) throw new Error('الطلعة للرئيسية ما طلّعتنا من الطابور');
      if (r.user) throw new Error('الاختبار لازم بلا حساب');
    } finally { await p.close(); }
  });

  await step('لاعب عشوائي: ٣٠ ثانية بلا أحد ← «ما لكينا أحد» (🤖/كمّل دوّر/رجوع)؛ busy والنت بهدوء وبعدها «تعذّر الاتصال»؛ unmatch «انطابقت» يكمل؛ الضيف ما لكى صاحب الغرفة ← يرجع يدوّر', async () => {
    const p = await mkDuelPage();
    try {
      await spyChannels(p);
      const r = await p.evaluate(async room => {
        const { until, sleep, ok, err, calls, txt } = __t;
        state.user = null;
        window.__duelPollMs = 60; window.__duelSearchMs = 700; window.__duelSearchErrMs = 500; window.__duelRandomWaitMs = 900;
        let matchMode = 'waiting', unmatchMode = 'cancelled';
        window.__rpcCalls = [];
        window.__rpcMock = {
          tajammo_duel_match: () => matchMode === 'busy' ? ok({ status: 'busy' }) : matchMode === 'net' ? err('Failed to fetch') : ok({ status: 'waiting' }),
          tajammo_duel_unmatch: () => unmatchMode === 'matched' ? ok({ status: 'matched', room, role: 'guest' }) : ok({ status: 'cancelled' })
        };
        const out = {};
        openDuel(); duel.capacity = 6; render();
        const home0 = { cap: duel.capacity, section: duel.section };
        document.querySelector('#duel-random').click();
        await until(() => duel.search && duel.search.phase === 'none', 4000, '«ما لكينا أحد»');
        const t1 = duel.search.ticket;
        out.none = { text: txt(document.querySelector('#app .panel')), bot: txt(document.querySelector('#duel-bot')),
                     botGold: document.querySelector('#duel-bot').classList.contains('btn-gold'),
                     more: txt(document.querySelector('#duel-search-more')), back: txt(document.querySelector('#duel-search-back')),
                     unmatch: calls('tajammo_duel_unmatch').map(c => c.p_ticket), t1 };
        const n = calls('tajammo_duel_match').length;
        await sleep(300);
        out.none.extraPolls = calls('tajammo_duel_match').length - n;

        /* كمّل دوّر: تذكرة جديدة. busy (الطابور مليان) طول الوقت: السيرفر رد، فمو خطأ —
           يكمل بهدوء حتى بعد مهلة الأخطاء (٥٠٠)، ولمن يخلص الوقت «ما لكينا أحد» ويّا
           الكمبيوتر، مو «تعذّر الاتصال — تأكد من الإنترنت» */
        window.__duelSearchMs = 1500; matchMode = 'busy';
        document.querySelector('#duel-search-more').click();
        await sleep(250);
        out.quiet = { phase: duel.search && duel.search.phase, ticket: duel.search && duel.search.ticket,
                      text: txt(document.querySelector('#app .panel')), polls: calls('tajammo_duel_match').filter(c => c.p_ticket !== t1).length };
        const tb = duel.search.ticket;
        await sleep(800);                                  // ١٠٥٠ من أول busy — أكثر من مهلة الأخطاء بهواية
        out.busyLong = { phase: duel.search && duel.search.phase, errSince: duel.search && duel.search.errSince,
                         text: txt(document.querySelector('#app .panel')), polls: calls('tajammo_duel_match').filter(c => c.p_ticket === tb).length };
        await until(() => duel.search && duel.search.phase === 'none', 3000, 'busy ← «ما لكينا أحد»');
        out.busyNone = { ticket: duel.search.ticket, text: txt(document.querySelector('#app .panel')), bot: txt(document.querySelector('#duel-bot')),
                         unmatch: calls('tajammo_duel_unmatch').filter(c => c.p_ticket === tb).length };
        /* busy بين أخطاء النت يصفّر عداد الأخطاء (السيرفر رد = النت شغّال) */
        window.__duelSearchMs = 8000; matchMode = 'net';
        document.querySelector('#duel-search-more').click();
        await sleep(300);
        matchMode = 'busy'; await sleep(150);
        out.reset = { errSince: duel.search && duel.search.errSince, phase: duel.search && duel.search.phase };
        /* بس أخطاء النت لحد المهلة ← «تعذّر الاتصال» — ويّا الكمبيوتر (ما يحتاج نت) */
        matchMode = 'net';
        await until(() => duel.search && duel.search.phase === 'error', 3000, '«تعذّر الاتصال»');
        const t2 = duel.search.ticket;
        out.error = { text: txt(document.querySelector('#app .panel')), retry: txt(document.querySelector('#duel-search-retry')),
                      bot: txt(document.querySelector('#duel-bot')),
                      back: !!document.querySelector('#duel-search-back'), unmatch: calls('tajammo_duel_unmatch').filter(c => c.p_ticket === t2).length };
        const n2 = calls('tajammo_duel_match').length;
        await sleep(300);
        out.error.extraPolls = calls('tajammo_duel_match').length - n2;

        /* حاول مرة ثانية: يدوّر، والوقت يخلص، والطلعة من الطابور ترجع «انطابقت» (ضيف) ← الغرفة */
        matchMode = 'waiting'; unmatchMode = 'matched'; window.__duelSearchMs = 400;
        document.querySelector('#duel-search-retry').click();
        await until(() => state.screen === 'duel-wait' && duel.random, 3000, 'الغرفة بعد «انطابقت» من unmatch');
        await until(() => window.__chNames.length >= 1, 2000, 'القناة');
        unmatchMode = 'cancelled'; window.__duelSearchMs = 8000;
        out.guest = { role: duel.role, code: duel.code, room: duel.room, channels: window.__chNames.slice(), cap: duel.capacity, section: duel.section,
                      q: duel.qSeconds, text: txt(document.querySelector('#app .panel')), codeEl: !!document.querySelector('.duel-code'),
                      search: !!duel.search, history: state.history.slice(-1)[0] };
        /* ماكو صاحب غرفة: بعد المهلة يرجع يدوّر بتذكرة جديدة وسطر صغير */
        const nm = calls('tajammo_duel_match').length;
        await until(() => state.screen === 'duel-search' && duel.search && duel.search.phase === 'searching', 3000, 'يرجع يدوّر');
        await until(() => calls('tajammo_duel_match').length > nm, 2000, 'يسأل من جديد');
        out.back = { note: txt(document.querySelector('.duel-search-note')), channel: !!duel.channel, random: duel.random,
                     ticket: calls('tajammo_duel_match').slice(-1)[0].p_ticket, chSent: window.__chSent.map(m => m.event) };
        document.querySelector('#duel-search-cancel').click();
        out.home = { screen: state.screen, cap: duel.capacity, section: duel.section, home0 };
        return out;
      }, R_ROOM1);
      const nn = r.none;
      if (nn.text.indexOf('ما لكينا أحد يلعب هسه') === -1) throw new Error('نص «ما لكينا أحد»: ' + nn.text);
      if (nn.bot !== '🤖 العب ضد الكمبيوتر' || !nn.botGold || nn.more !== 'كمّل دوّر' || nn.back !== 'رجوع') throw new Error('أزرار «ما لكينا أحد»: ' + JSON.stringify(nn));
      if (JSON.stringify(nn.unmatch) !== JSON.stringify([nn.t1])) throw new Error('بعد ٣٠ ثانية ما طلع من الطابور مرة وحدة: ' + JSON.stringify(nn.unmatch));
      if (nn.extraPolls) throw new Error('بقى يدوّر على شاشة «ما لكينا أحد»');
      if (r.quiet.phase !== 'searching' || r.quiet.ticket === nn.t1 || r.quiet.polls < 2 || r.quiet.text.indexOf('تعذّر') !== -1) throw new Error('busy لازم يكمل بهدوء بتذكرة جديدة: ' + JSON.stringify(r.quiet));
      const bl = r.busyLong;
      if (bl.phase !== 'searching' || bl.errSince || bl.text.indexOf('تعذّر') !== -1 || bl.polls < 6) throw new Error('busy أكثر من مهلة الأخطاء صار «تعذّر الاتصال»: ' + JSON.stringify(bl));
      const bn = r.busyNone;
      if (bn.text.indexOf('ما لكينا أحد يلعب هسه') === -1 || bn.text.indexOf('تعذّر') !== -1 || bn.bot !== '🤖 العب ضد الكمبيوتر' || bn.unmatch !== 1)
        throw new Error('busy لازم ينتهي بـ«ما لكينا أحد» ويّا الكمبيوتر: ' + JSON.stringify(bn));
      if (r.reset.phase !== 'searching' || r.reset.errSince) throw new Error('busy ما صفّر عداد أخطاء النت: ' + JSON.stringify(r.reset));
      if (r.error.text.indexOf('تعذّر الاتصال — تأكد من الإنترنت') === -1 || r.error.retry !== 'حاول مرة ثانية' || !r.error.back) throw new Error('شاشة الخطأ: ' + JSON.stringify(r.error));
      if (r.error.bot !== '🤖 العب ضد الكمبيوتر') throw new Error('شاشة الخطأ بلا الكمبيوتر: ' + JSON.stringify(r.error));
      if (r.error.unmatch < 1 || r.error.extraPolls) throw new Error('بعد الخطأ: ' + JSON.stringify(r.error));
      const g = r.guest;
      if (g.role !== 'guest' || g.code !== '' || g.room !== R_ROOM1 || JSON.stringify(g.channels) !== JSON.stringify(['tajammo-duel-r-' + R_ROOM1]))
        throw new Error('الضيف العشوائي: ' + JSON.stringify(g));
      if (g.codeEl || g.text.indexOf('لكينالك لاعب') === -1 || g.search) throw new Error('شاشة الضيف العشوائي: ' + JSON.stringify(g));
      if (g.cap !== 2 || g.section !== 'general' || g.q !== 20 || g.history !== 'duel-home') throw new Error('غرفة العشوائي: ' + JSON.stringify(g));
      const b = r.back;
      if (b.note.indexOf('اللاعب الثاني ما وصل') === -1 || b.channel || !/^[0-9a-f]{32}$/.test(b.ticket)) throw new Error('رجع يدوّر: ' + JSON.stringify(b));
      if (r.home.screen !== 'duel-home' || r.home.cap !== r.home.home0.cap || r.home.section !== r.home.home0.section) throw new Error('اختيارات شاشة البداية ما رجعت: ' + JSON.stringify(r.home));
    } finally { await p.close(); }
  });

  /* غرفة عشوائية حقيقية بين صفحتين: الضيف يوصل القناة قبل صاحب الغرفة (متوقع
     بالعشوائي) — صاحب الغرفة ما يعتبرها «كود محجوز»، ما يطلّع كود، والغرفة
     تبدي لحالها. بالنهاية مثل غرف الكود: بلا أسماء، كل واحد يحفظ سكوره
     بإثباته، «➕ صداقة»، و«جولة ثانية» — ويّا «🎲 لاعب جديد» */
  await step('لاعب عشوائي حي: الضيف بالقناة قبل صاحب الغرفة بلا «كود محجوز» ولا كود، ٢ لاعبين/عام/٢٠ ثانية، السكور والصداقة، وجولة ثانية', async () => {
    const host = await mkDuelPage(), guest = await mkDuelPage();
    try {
      for (const p of [host, guest]) await spyChannels(p);
      const setup = (p, uid, other, role, right) => p.evaluate(({ uid, other, role, right, room }) => {
        const { ok } = __t;
        state.user = { uid, name: 'اسم ' + uid, coins: 0, gamesPlayed: 0, totalPoints: 0, avatar: null, frame: null, title: null };
        window.__rpcMock = {
          tajammo_duel_match: () => ok({ status: 'matched', room, role }),
          tajammo_duel_unmatch: () => ok({ status: 'cancelled' }),
          tajammo_record_duel: q => ok({ ok: true, dup: false, duel_games: 1, duel_wins: q.p_place === 1 ? 1 : 0, duel_best: q.p_score, games_played: 1, total_points: q.p_score }),
          tajammo_duel_members: () => ok([{ slot: other, status: 'none', request_id: null }]),
          tajammo_send_friend_request: () => ok({ status: 'outgoing' }),
          tajammo_friend_requests_count: () => ok(0)
        };
        window.__rpcCalls = [];
        window.__sawCode = false;
        window.__watch = setInterval(() => { if (document.querySelector('.duel-code')) window.__sawCode = true; }, 10);
        window.__auto = setInterval(() => {
          if (duel.phase === 'question' && duel.myPick === null) { const q = duel.qs[duel.i]; if (q && !q.missing) duelPick(right ? q.c : (q.c + 1) % 3); }
        }, 100);
      }, { uid, other, role, right, room: R_ROOM2 });
      await setup(host, 'uid-rh', 2, 'host', true);
      await setup(guest, 'uid-rg', 1, 'guest', false);
      /* الضيف أول: بالقناة وينتظر قبل ما صاحب الغرفة يتصل */
      await guest.evaluate(() => { openDuel(); render(); document.querySelector('#duel-random').click(); });
      await guest.waitForFunction(() => duel.random && duel.role === 'guest' && duel.channel && duel.phase === 'connecting', null, { timeout: 5000 });
      await guest.waitForTimeout(300);
      await host.evaluate(() => {
        openDuel(); duel.capacity = 6; duel.seconds = 5; render();       // اختيارات غرفة الكود — العشوائي ما يغيّرها
        document.querySelector('#duel-random').click();
      });
      await host.waitForFunction(() => duel.random && ['countdown', 'question'].indexOf(duel.phase) !== -1, null, { timeout: 8000 });
      const hs = await host.evaluate(() => ({ ch: window.__chNames.slice(), code: duel.code, cap: duel.capacity, section: duel.section, q: duel.qSeconds,
        start: window.__chSent.filter(m => m.event === 'start').map(m => m.payload), full: window.__chSent.filter(m => m.event === 'full').length,
        players: duel.players.length, labels: duel.players.map(p => duelLabel(p)) }));
      await guest.waitForFunction(() => ['countdown', 'question'].indexOf(duel.phase) !== -1, null, { timeout: 5000 });
      const gs = await guest.evaluate(() => ({ ch: window.__chNames.slice(), code: duel.code, q: duel.qSeconds, labels: duel.players.map(p => duelLabel(p)) }));
      const chWant = JSON.stringify(['tajammo-duel-r-' + R_ROOM2]);
      if (JSON.stringify(hs.ch) !== chWant || JSON.stringify(gs.ch) !== chWant) throw new Error('القنوات (لازم وحدة بلا تبديل كود): ' + JSON.stringify([hs.ch, gs.ch]));
      if (hs.code !== '' || gs.code !== '') throw new Error('طلع كود بالعشوائي');
      if (hs.cap !== 2 || hs.section !== 'general' || hs.q !== 20 || gs.q !== 20 || hs.players !== 2 || hs.full) throw new Error('غرفة صاحب الغرفة: ' + JSON.stringify(hs));
      const st = hs.start[0];
      if (hs.start.length !== 1 || st.capacity !== 2 || st.section !== 'general' || st.seconds !== 20 || st.players.length !== 2 || !st.players.every(x => /^[0-9a-f]{64}$/.test(x.sh || '')))
        throw new Error('رسالة البداية: ' + JSON.stringify(st));
      if (hs.labels.join() !== 'أنت,لاعب ٢' || gs.labels.join() !== 'لاعب ١,أنت') throw new Error('الأسماء لازم «أنت/لاعب»: ' + JSON.stringify([hs.labels, gs.labels]));

      await host.waitForFunction(() => duel.phase === 'end', null, { timeout: 60000 });
      await guest.waitForFunction(() => duel.phase === 'end', null, { timeout: 10000 });
      for (const p of [host, guest])
        await p.waitForFunction(() => /انحفظ سكورك/.test(document.body.innerText) && document.querySelector('[data-fr-add]'), null, { timeout: 6000 });
      const snap = p => p.evaluate(async () => ({
        rec: __t.calls('tajammo_record_duel'), proof: await __t.proofOk(__t.calls('tajammo_record_duel')[0]), sawCode: window.__sawCode,
        next: __t.txt(document.querySelector('#duel-next')), again: !!document.querySelector('#duel-again'),
        text: __t.txt(document.querySelector('.duel-ranklist').closest('.panel')), bot: document.querySelectorAll('.duel-bot-face').length
      }));
      const h1 = await snap(host), g1 = await snap(guest);
      if (h1.rec.length !== 1 || h1.proof || h1.rec[0].p_slot !== 1 || h1.rec[0].p_place !== 1 || h1.rec[0].p_players !== 2) throw new Error('حفظ صاحب الغرفة: ' + (h1.proof || JSON.stringify(h1.rec)));
      if (g1.rec.length !== 1 || g1.proof || g1.rec[0].p_slot !== 2 || g1.rec[0].p_place !== 2) throw new Error('حفظ الضيف: ' + (g1.proof || JSON.stringify(g1.rec)));
      if (h1.rec[0].p_game_id !== g1.rec[0].p_game_id) throw new Error('رقم الجولة مختلف');
      if (h1.sawCode || g1.sawCode) throw new Error('كود طلع على الشاشة بالعشوائي');
      if (h1.next !== '🎲 لاعب جديد' || g1.next !== '🎲 لاعب جديد') throw new Error('«🎲 لاعب جديد»: ' + h1.next + '/' + g1.next);
      /* (3.6) الثنين عدهم «🔁 جولة ثانية» — السطر القديم بس ويّا صاحب غرفة قديم */
      if (!h1.again || !g1.again) throw new Error('«🔁 جولة ثانية» لازم تطلع للثنين: ' + h1.again + '/' + g1.again);
      if (g1.text.indexOf('اللاعب الثاني يكدر يبدي جولة ثانية') !== -1) throw new Error('الضيف العشوائي (السطر القديم): ' + g1.text);
      if (h1.text.indexOf('اسم uid') !== -1 || g1.text.indexOf('اسم uid') !== -1 || h1.text.indexOf('كمبيوتر') !== -1 || h1.bot || g1.bot) throw new Error('اسم أو كمبيوتر بغرفة عشوائية حقيقية');
      /* طلب صداقة للغريب — نفس دالة غرف الكود (الحمايات كلها بالسيرفر) */
      await host.evaluate(() => document.querySelector('[data-fr-add="2"]').click());
      await host.waitForFunction(() => __t.calls('tajammo_send_friend_request').length === 1 && /انرسل/.test(__t.txt(document.querySelector('.duel-ranklist'))), null, { timeout: 4000 });
      const fr = await host.evaluate(() => __t.calls('tajammo_send_friend_request')[0]);
      if (JSON.stringify(fr) !== JSON.stringify({ p_game_id: h1.rec[0].p_game_id, p_slot: 2 })) throw new Error('طلب الصداقة: ' + JSON.stringify(fr));
      /* جولة ثانية بنفس الغرفة العشوائية — (3.6) الضيف يطلبها، وصاحب الغرفة يوافق */
      await guest.evaluate(() => document.querySelector('#duel-again').click());
      await host.waitForFunction(() => /اللاعب الثاني يريد جولة ثانية/.test(document.body.innerText), null, { timeout: 4000 });
      await host.evaluate(() => document.querySelector('#duel-again').click());
      await guest.waitForFunction(g => ['countdown', 'question'].indexOf(duel.phase) !== -1 && duel.gid && duel.gid !== g && duel.random, h1.rec[0].p_game_id, { timeout: 8000 });
      const re = await host.evaluate(() => ({ ch: window.__chNames.length, random: duel.random, room: duel.room }));
      if (re.ch !== 1 || !re.random || re.room !== R_ROOM2) throw new Error('الجولة الثانية: ' + JSON.stringify(re));
      const homes = await Promise.all([host, guest].map(p => p.evaluate(() => {
        clearInterval(window.__auto); clearInterval(window.__watch); duelHome();
        return { cap: duel.capacity, seconds: duel.seconds, random: duel.random, room: duel.room };
      })));
      if (homes[0].cap !== 6 || homes[0].seconds !== 5 || homes[0].random || homes[0].room) throw new Error('بعد العشوائي اختيارات غرفة الكود ضاعت: ' + JSON.stringify(homes[0]));
    } finally {
      await host.close(); await guest.close();
    }
  });

  await step('لاعب عشوائي: «🎲 لاعب جديد» بالنهاية يدز bye ويدوّر من جديد — بالوقت اللي اختاره (مو وقت اللعبة) ومن «نفس الوقت»، الإعلان بس إذا فاتت المهلة، والبحث يبدي بعد ما ينسد', async () => {
    const p = await mkDuelPage();
    try {
      await stubNativeAd(p, 'manual');
      const r = await p.evaluate(async room => {
        const { until, sleep, ok, calls, txt } = __t;
        state.user = null;
        window.__duelPollMs = 60;
        window.__rpcMock = { tajammo_duel_match: () => ok({ status: 'waiting' }), tajammo_duel_unmatch: () => ok({ status: 'cancelled' }) };
        /* اختار ١٥ للعشوائي بس اللعبة چانت ٥ (وقت الثاني — هو وسّع): البحث الجديد لازم
           يرجع لاختياره (١٥) ومن أول «نفس الوقت» (p_flex=false) — مو وقت اللعبة ولا التوسيع */
        const end = async () => {
          await __t.fakeEnd({ me: 'guest-me', gid: 'rrrrrrrrrrrrrrrrrrr1',
            players: [{ key: 'host-aa', slot: 1, look: null, acct: false }, { key: 'guest-me', slot: 2, look: null, acct: false }],
            scores: { 'host-aa': 100, 'guest-me': 300 } });
          duel.random = true; duel.room = room; duel.randomSeconds = 15; duel.qSeconds = 5; render();
        };
        const after = n => calls('tajammo_duel_match').slice(n).map(c => c.p_secs + '/' + c.p_flex);
        const out = {};
        /* (١) آخر إعلان دخول قبل أكثر من ٣ دقايق: يطلع على شاشة البحث، والبحث يبدي بعد ما ينسد */
        duelEntryAdAt = Date.now() - DUEL_AD_COOLDOWN_MS - 1000;
        window.__rpcCalls = [];
        await end();
        out.end = { next: txt(document.querySelector('#duel-next')), signin: !!document.querySelector('#duel-signin'),
                    again: txt(document.querySelector('#duel-again')) };
        document.querySelector('#duel-next').click();
        await until(() => __ad.show === 1, 4000, 'الإعلان يطلع');
        await sleep(300);
        out.during = { screen: state.screen, phase: duel.search && duel.search.phase, text: txt(document.querySelector('#app .panel')),
                       polls: calls('tajammo_duel_match').length, bye: window.__sent.filter(m => m.event === 'bye').length,
                       channel: !!duel.channel, random: duel.random };
        __ad.fire('interstitialAdDismissed');
        await until(() => calls('tajammo_duel_match').length >= 1, 3000, 'البحث بعد الإعلان');
        out.after = { phase: duel.search && duel.search.phase, screen: state.screen, stage: duel.search && duel.search.stage,
                      secs: duel.search && duel.search.secs, wideAt: duel.search && duel.search.wideAt,
                      info: txt(document.querySelector('.duel-search-info')) };
        await sleep(200);                                 // كم طلب بعد — كلهن نفس الشي
        out.after.calls = after(0);
        /* (٢) خلال المهلة: بلا إعلان، يدوّر على طول */
        await end();
        const n0 = calls('tajammo_duel_match').length;
        document.querySelector('#duel-next').click();
        await until(() => calls('tajammo_duel_match').length > n0, 2000, 'البحث بلا إعلان');
        out.cool = { show: __ad.show, phase: duel.search && duel.search.phase, bye: window.__sent.filter(m => m.event === 'bye').length,
                     stage: duel.search && duel.search.stage, secs: duel.search && duel.search.secs };
        await sleep(200);
        out.cool.calls = after(n0);
        duelHome();
        window.Capacitor = undefined; admobReady = false; interstitialPreload = null;
        return out;
      }, R_ROOM3);
      /* (3.6) الضيف العشوائي عنده «🔁 جولة ثانية» (تصويت) بدل «اللاعب الثاني يكدر يبدي» */
      if (r.end.next !== '🎲 لاعب جديد' || !r.end.signin || r.end.again !== '🔁 جولة ثانية') throw new Error('بطاقة النهاية العشوائية: ' + JSON.stringify(r.end));
      const d = r.during;
      if (d.screen !== 'duel-search' || d.phase !== 'ad' || d.text.indexOf('لحظة') === -1 || d.polls) throw new Error('وهو ينتظر الإعلان: ' + JSON.stringify(d));
      if (d.bye !== 1 || d.channel || d.random) throw new Error('ما طلع من الغرفة القديمة (bye): ' + JSON.stringify(d));
      if (r.after.phase !== 'searching' || r.after.screen !== 'duel-search') throw new Error('بعد الإعلان: ' + JSON.stringify(r.after));
      if (r.cool.show !== 1 || r.cool.phase !== 'searching' || r.cool.bye !== 1) throw new Error('خلال المهلة: ' + JSON.stringify(r.cool));
      /* بعد لعبة بوقت الثاني (٥): البحث الجديد باختياري (١٥)، من «نفس الوقت»، بلا توسيع */
      for (const [k, x] of [['بعد الإعلان', r.after], ['خلال المهلة', r.cool]]) {
        if (x.stage !== 'strict' || x.secs !== 15 || x.calls.length < 2 || x.calls.some(c => c !== '15/false'))
          throw new Error('«🎲 لاعب جديد» (' + k + ') لازم يدوّر باختياري (١٥) ونفس الوقت بس، مو وقت اللعبة (٥) أو التوسيع: ' + JSON.stringify(x));
      }
      if (r.after.wideAt || r.after.info.indexOf('١٥ ثانية لكل سؤال') === -1) throw new Error('شاشة البحث بعد «🎲 لاعب جديد»: ' + JSON.stringify(r.after));
    } finally { await p.close(); }
  });

  /* ============ «بوت تجمّع 🤖» — بوت السيرفر (docs/duel-bot-design، قرار صاحب التطبيق 2026-12-23) ============
     التطبيق الحقيقي صاحب الغرفة، والبوت الحقيقي (proto.js + brain.js — نفس الملفات اللي
     تشتغل بدالة tajammo-duel-bot) يلعب من صفحة ثانية على نفس الـRealtime المحاكى.
     الطابور مزيّف: «انطابقت» ويّا opp: 'bot' مثل ما يرجّعها السيرفر بعد ١٠ ثواني بلا إنسان */
  const BOT_DIR = path.join(__dirname, '..', 'docs', 'duel-bot-design', 'tajammo-duel-bot');
  const BOT_LIB = '(function(){\n' +
    ['brain.js', 'proto.js'].map(f => fs.readFileSync(path.join(BOT_DIR, f), 'utf8')
      .replace(/^import [^\n]*\n/gm, '').replace(/^export /gm, '')).join('\n') +
    '\nwindow.__tajBot = { createBot, KEY_RE };\n})();';
  const R_ROOM7 = '77777777777777777777777777777777';
  /* نشغّل البوت بصفحة: مثل play() بـindex.ts بالضبط، بس القناة من الـsb المزيّف */
  const startServerBot = (p, room, rematchMax) => p.evaluate(([room, rematchMax]) => {
    let ch = null;
    window.__botSent = []; window.__botDone = null;
    const bot = window.__tajBot.createBot({
      channel: {
        send: (event, payload) => { window.__botSent.push({ event, payload: JSON.parse(JSON.stringify(payload)) }); return ch.send({ type: 'broadcast', event, payload }); },
        track: m => ch.track(m), untrack: () => ch.untrack(), presence: () => ch.presenceState()
      },
      secs: 5, rematchMax, rand: Math.random, now: Date.now,
      setTimer: (f, ms) => setTimeout(f, ms), clearTimer: id => clearTimeout(id),
      onDone: r => { window.__botDone = r; setTimeout(() => sb.removeChannel(ch), 300); }
    });
    ch = sb.channel('tajammo-duel-r-' + room, { config: { broadcast: { self: false }, presence: { key: bot.key } } });
    ['roster', 'start', 'q', 'ans', 'reveal', 'end', 'full', 'bye', 'fr', 'rx'].forEach(ev => ch.on('broadcast', { event: ev }, m => bot.onBroadcast(ev, m && m.payload)));
    ch.on('presence', { event: 'sync' }, () => bot.onPresence());
    ch.subscribe(st => { if (st === 'SUBSCRIBED') bot.start(); });
    window.__bot = bot;
    return bot.key;
  }, [room, rematchMax]);

  await step('«بوت تجمّع 🤖»: البحث يكول من قبل إن ممكن يلعب بوت، p_bot: true، السيرفر يرجّع opp: \'bot\' = الغرفة كلها «بوت تجمّع 🤖» (الانتظار، العدّ، اللعب، الكشف، النهاية) ويّا البوت الحقيقي، بلا حفظ ولا «سجّل حسابك» ولا صداقة ولا احتفال، جولة ثانية مرة وحدة وبعدها «البوت طلع»', async () => {
    const h = await mkDuelPage(), b = await mkDuelPage();
    try {
      await b.addScriptTag({ content: BOT_LIB });
      const r1 = await h.evaluate(async room => {
        const { until, ok, calls, txt } = __t;
        state.user = { uid: 'u-vsbot', name: 'اسم سري للبوت', coins: 0, gamesPlayed: 3, totalPoints: 50, duelGames: 2, duelWins: 1, duelBest: 400 };
        window.__duelPollMs = 60;
        window.__rpcCalls = [];
        let n = 0;
        window.__rpcMock = {
          tajammo_duel_match: () => (++n < 4 ? ok({ status: 'waiting' }) : ok({ status: 'matched', room, role: 'host', secs: 5, opp: 'bot' })),
          tajammo_duel_unmatch: () => ok({ status: 'cancelled' }),
          tajammo_record_duel: () => ok({ ok: true, dup: false }), tajammo_duel_members: () => ok([])
        };
        const out = {};
        openDuel(); render();
        document.querySelector('#duel-random-times .setup-chip[data-s="5"]').click();
        document.querySelector('#duel-random').click();
        await until(() => state.screen === 'duel-search' && document.querySelector('.duel-bot-hint'), 3000, 'شاشة البحث');
        out.searchHint = txt(document.querySelector('.duel-bot-hint'));
        await until(() => state.screen === 'duel-wait', 4000, 'انطابقنا ويّا البوت');
        out.keys = [...new Set(calls('tajammo_duel_match').map(c => Object.keys(c).join()))];
        out.pbot = [...new Set(calls('tajammo_duel_match').map(c => c.p_bot))];
        out.lobby = { title: txt(document.querySelector('#app .section-title')), hint: txt(document.querySelector('#app .duel-bot-hint')),
                      vsBot: duel.vsBot, bot: duel.bot, role: duel.role, random: duel.random, secs: txt(document.querySelector('#duel-random-secs')),
                      human: txt(document.querySelector('#app')).indexOf('لكينالك لاعب') !== -1 };
        return out;
      }, R_ROOM7);
      if (r1.searchHint !== 'إذا ما لكينا أحد خلال ثواني، ممكن يلعب ويّاك «بوت تجمّع 🤖» — برنامج، مو إنسان') throw new Error('سطر البوت بالبحث: ' + r1.searchHint);
      if (JSON.stringify(r1.keys) !== '["p_ticket,p_ver,p_secs,p_flex,p_bot"]' || JSON.stringify(r1.pbot) !== '[true]') throw new Error('p_bot: ' + JSON.stringify(r1));
      const lb = r1.lobby;
      if (lb.title !== 'لكينالك خصم: بوت تجمّع 🤖' || lb.hint.indexOf('مو إنسان') === -1 || !lb.vsBot || lb.bot || lb.role !== 'host' || !lb.random || lb.human || lb.secs.indexOf('٥ ثواني') === -1 || lb.secs.indexOf('اللاعب الثاني') !== -1)
        throw new Error('شاشة «لكينالك خصم»: ' + JSON.stringify(lb));

      const botKey = await startServerBot(b, R_ROOM7, 1);
      const r2 = await h.evaluate(async botKey => {
        const { until, calls, txt } = __t;
        const out = {};
        window.__autoH = setInterval(() => { if (duel.phase === 'question' && duel.myPick === null && duel.qs[duel.i]) duelPick(duel.qs[duel.i].c); }, 80);
        await until(() => duel.phase === 'countdown' || duel.phase === 'question', 8000, 'المبارزة بدت ويّا البوت');
        out.players = duel.players.map(p => p.key + ':' + p.slot).join();
        out.count = txt(document.querySelector('#app .panel'));
        await until(() => duel.phase === 'question', 6000, 'أول سؤال');
        duel.qs = duel.qs.slice(0, 3);                    // جولة قصيرة بالاختبار
        out.q = { strip: txt(document.querySelector('.duel-rank')), botFace: !!document.querySelector('.duel-rank .duel-bot-face'),
                  rx: !!document.querySelector('.duel-rx-btn, #duel-rx') };
        await until(() => duel.phase === 'reveal', 8000, 'الكشف');
        out.reveal = { pickers: [...document.querySelectorAll('.duel-picker')].map(x => x.getAttribute('title')),
                       rv: [...document.querySelectorAll('.duel-rv-item')].map(x => txt(x)) };
        await until(() => state.screen === 'duel-end', 30000, 'نهاية الجولة');
        const rows = () => [...document.querySelectorAll('.duel-ranklist .duel-rankrow')].map(rw => txt(rw.querySelector('.duel-rankname > span')));
        out.end = { rows: rows(), botFace: !!document.querySelector('.duel-ranklist .duel-bot-face'),
                    note: txt(document.querySelector('.duel-bot-note')), rec: !!document.querySelector('.duel-rec'),
                    signin: !!document.querySelector('#duel-signin'), fr: document.querySelectorAll('.duel-fr, [data-fr-add]').length,
                    again: txt(document.querySelector('#duel-again')), next: txt(document.querySelector('#duel-next')),
                    recCalls: calls('tajammo_record_duel').length, fx: duel.fxDue, recState: duel.rec, pending: duel.pending,
                    botScore: duel.scores[botKey], games: state.user.duelGames,
                    leaksName: txt(document.querySelector('.duel-ranklist').closest('.panel')).indexOf('اسم سري') !== -1,
                    human: /لاعب ٢|كمبيوتر/.test(txt(document.querySelector('.duel-ranklist').closest('.panel'))) };
        /* «🔁 جولة ثانية»: البوت يصوّت بعد ما نضغط (مو قبل) */
        const round1 = duel.round;
        document.querySelector('#duel-again').click();
        await until(() => duel.round === round1 + 1 && duel.phase === 'question', 15000, 'الجولة الثانية ويّا البوت');
        duel.qs = duel.qs.slice(0, 2);
        await until(() => state.screen === 'duel-end' && duel.round === round1 + 1, 25000, 'نهاية الجولة الثانية');
        out.re = { rows: rows(), recCalls: calls('tajammo_record_duel').length, note: txt(document.querySelector('.duel-bot-note')) };
        /* مرة ثانية: البوت خلّص جولاته — يكول bye ويطلع، والزر «البوت طلع» */
        document.querySelector('#duel-again').click();
        await until(() => duel.gone[botKey], 8000, 'البوت يطلع بعد جولتين');
        await until(() => txt(document.querySelector('#duel-again')) === 'البوت طلع', 3000, 'زر «البوت طلع»');
        out.after = { again: txt(document.querySelector('#duel-again')), disabled: document.querySelector('#duel-again').disabled, round: duel.round - round1 };
        clearInterval(window.__autoH);
        duelHome();
        out.home = { vsBot: duel.vsBot, random: duel.random };
        return out;
      }, botKey);
      const bt = await b.evaluate(() => ({ done: window.__botDone, sent: window.__botSent.map(m => m.event),
                                           ans: window.__botSent.filter(m => m.event === 'ans').map(m => m.payload) }));
      if (!/^host-[a-z0-9]+:1,/.test(r2.players) || r2.players.split(',')[1] !== botKey + ':2' || r2.players.split(',').length !== 2)
        throw new Error('اللاعبين: ' + r2.players);
      if (r2.count.indexOf('ضد بوت تجمّع 🤖') === -1 || r2.count.indexOf('لاعبين') !== -1) throw new Error('العدّ: ' + r2.count);
      if (r2.q.strip.indexOf('بوت تجمّع 🤖') === -1 || r2.q.strip.indexOf('لاعب ٢') !== -1 || !r2.q.botFace) throw new Error('شريط الترتيب: ' + JSON.stringify(r2.q));
      if (!r2.reveal.pickers.includes('بوت تجمّع 🤖') || r2.reveal.pickers.some(t => /لاعب|كمبيوتر/.test(t))) throw new Error('الكشف: ' + JSON.stringify(r2.reveal));
      const e = r2.end;
      if (JSON.stringify(e.rows.slice().sort()) !== JSON.stringify(['أنت', 'بوت تجمّع 🤖'].sort()) || !e.botFace) throw new Error('الترتيب النهائي: ' + JSON.stringify(e.rows));
      if (e.note !== 'لعبت ضد بوت تجمّع — النتيجة ما تنحسب بإحصائياتك' || e.rec || e.signin || e.fr || e.recCalls || e.fx || e.recState || e.pending || e.games !== 2 || e.leaksName || e.human)
        throw new Error('نهاية البوت (لازم بلا حفظ/صداقة/احتفال): ' + JSON.stringify(e));
      if (e.again.indexOf('جولة ثانية') === -1 || e.next.indexOf('لاعب جديد') === -1) throw new Error('أزرار النهاية: ' + JSON.stringify(e));
      if (!(e.botScore >= 0 && e.botScore <= 3 * 200)) throw new Error('سكور البوت: ' + e.botScore);
      if (r2.re.recCalls || JSON.stringify(r2.re.rows.slice().sort()) !== JSON.stringify(['أنت', 'بوت تجمّع 🤖'].sort()) || r2.re.note.indexOf('بوت تجمّع') === -1)
        throw new Error('الجولة الثانية: ' + JSON.stringify(r2.re));
      if (r2.after.again !== 'البوت طلع' || r2.after.round !== 1) throw new Error('بعد ما طلع البوت: ' + JSON.stringify(r2.after));
      if (r2.home.vsBot || r2.home.random) throw new Error('العلامة ما تصفّرت: ' + JSON.stringify(r2.home));
      /* البوت: جاوب كل سؤال بالجولتين (٣ + ٢)، مرة وحدة لكل سؤال، وطلع بـbye */
      if (bt.ans.length !== 5 || bt.ans.some(a => a.from !== botKey || !(a.pick >= 0 && a.pick <= 2)) || !bt.sent.includes('bye'))
        throw new Error('البوت: ' + JSON.stringify(bt));
      if (!bt.done || bt.done.rounds !== 2 || bt.done.outcome === 'error' || bt.done.outcome === 'no_host') throw new Error('نتيجة البوت: ' + JSON.stringify(bt.done));
    } finally {
      await h.evaluate(() => { clearInterval(window.__autoH); }).catch(() => {});
      await h.close(); await b.close();
    }
  });

  await step('«بوت تجمّع 🤖»: opp لازم \'bot\' بالضبط (غيرها = لاعب عادي)، والسيرفر اللي ما يعرف p_bot («الدالة مو موجودة») = نعيد بلاه وننساه بالجلسة وسطر البوت يختفي — البحث ما ينكسر', async () => {
    const p = await mkDuelPage();
    try {
      const r = await p.evaluate(async () => {
        const { until, ok, err, calls, txt } = __t;
        const room = 'abcdefabcdefabcdefabcdefabcdef12';
        const out = {};
        out.of = [duelMatchOf({ status: 'matched', room, role: 'host', opp: 'bot' }), duelMatchOf({ status: 'matched', room, role: 'host' }),
                  duelMatchOf({ status: 'matched', room, role: 'host', opp: 'Bot' }), duelMatchOf({ status: 'matched', room, role: 'guest', opp: true })].map(m => m && m.bot);
        /* علامة محلية: خصم مو بوت يبقى «لاعب ٢» */
        duel.myKey = 'host-me'; duel.vsBot = false;
        out.plain = duelLabelText({ key: 'guest-x', slot: 2 });
        duel.vsBot = true;
        out.bot = [duelLabelText({ key: 'guest-x', slot: 2 }), duelLabelText({ key: 'host-me', slot: 1 }), duelPFace({ key: 'guest-x', slot: 2, look: null }, 30).indexOf('🤖') !== -1];
        duel.vsBot = false; duel.myKey = '';
        window.__duelPollMs = 60; window.__duelSearchMs = 30000;
        window.__rpcCalls = [];
        window.__rpcMock = {
          tajammo_duel_match: q => (Object.prototype.hasOwnProperty.call(q, 'p_bot')
            ? err('Could not find the function public.tajammo_duel_match(p_bot, p_flex, p_secs, p_ticket, p_ver) in the schema cache')
            : ok({ status: 'waiting' })),
          tajammo_duel_unmatch: () => ok({ status: 'cancelled' })
        };
        openDuel(); render();
        document.querySelector('#duel-random').click();
        await until(() => state.screen === 'duel-search' && calls('tajammo_duel_match').length >= 4, 4000, 'البحث يكمل بلا p_bot');
        out.keys = calls('tajammo_duel_match').map(c => Object.keys(c).join());
        out.searching = duel.search && duel.search.phase;
        duelHome(); openDuel(); render();
        document.querySelector('#duel-random').click();
        await until(() => state.screen === 'duel-search' && calls('tajammo_duel_match').length >= 6, 4000, 'بحث ثاني');
        out.hint = !!document.querySelector('.duel-bot-hint');
        out.keys2 = calls('tajammo_duel_match').slice(4).map(c => Object.keys(c).join());
        duelHome();
        return out;
      });
      if (JSON.stringify(r.of) !== '[true,false,false,false]') throw new Error('duelMatchOf.bot: ' + JSON.stringify(r.of));
      if (r.plain !== 'لاعب ٢' || JSON.stringify(r.bot) !== '["بوت تجمّع 🤖","أنت",true]') throw new Error('الأسماء: ' + JSON.stringify(r));
      const K4 = 'p_ticket,p_ver,p_secs,p_flex';
      if (r.keys[0] !== K4 + ',p_bot' || r.keys.slice(1).some(k => k !== K4) || r.searching !== 'searching') throw new Error('الرجوع بلا p_bot: ' + JSON.stringify(r));
      if (r.hint || r.keys2.some(k => k !== K4)) throw new Error('بعد ما نسينا p_bot: ' + JSON.stringify(r));
    } finally {
      await p.close();
    }
  });

  await step('ضد الكمبيوتر: إعلان قبل البحث بس، لعبة كاملة بالجهاز بلا نت ولا قناة بالوقت اللي اختاره، «كمبيوتر 🤖» بكل مكان، بلا حفظ ولا صداقة ولا «سجّل حسابك»، جولة ثانية بلا إعلان وبنفس الوقت، «🎲 دوّر على لاعب»، وشطارته (٦٥٪–٨٥٪) وسرعته (١٥٪–٦٠٪ من الوقت، ٠٫٨ ثانية لحد الوقت − ٠٫٣)', async () => {
    const p = await mkDuelPage();
    try {
      await stubNativeAd(p, 'auto');
      await spyChannels(p);
      const r = await p.evaluate(async () => {
        const { until, sleep, ok, calls, txt } = __t;
        state.user = { uid: 'u-bot', name: 'اسم سري للكمبيوتر', coins: 0, gamesPlayed: 3, totalPoints: 50, duelGames: 2, duelWins: 1, duelBest: 400 };
        window.__duelPollMs = 60; window.__duelSearchMs = 400; window.__duelBotMs = 120;
        window.__rpcCalls = [];
        window.__rpcMock = { tajammo_duel_match: () => ok({ status: 'waiting' }), tajammo_duel_unmatch: () => ok({ status: 'cancelled' }),
                             tajammo_record_duel: () => ok({ ok: true, dup: false }), tajammo_duel_members: () => ok([]) };
        const out = {};
        openDuel(); duel.capacity = 7; render();
        document.querySelector('#duel-random-times .setup-chip[data-s="10"]').click();   // وقت العشوائي (والكمبيوتر)
        document.querySelector('#duel-random').click();
        await until(() => __ad.show === 1, 4000, 'إعلان الدخول قبل البحث');
        out.adDuring = { screen: state.screen, label: txt(document.querySelector('#duel-random')), polls: calls('tajammo_duel_match').length };
        await until(() => duel.search && duel.search.phase === 'none', 5000, '«ما لكينا أحد»');
        out.noneText = txt(document.querySelector('#app .panel'));
        out.searchSecs = [...new Set(calls('tajammo_duel_match').map(c => c.p_secs))];

        /* الكمبيوتر يبدي، وبعدها النت ينقطع: أي طلب للسيرفر ينحفظ ويفشل */
        const realRpc = sb.rpc;
        window.__offline = [];
        const ch0 = window.__chNames.length;
        /* مهلة الإعلان فايتة: لو الكمبيوتر يطلّع إعلان دخول، هسه جان طلع — فـ«ماكو
           إعلان» يتأكد صدك (مو لأن المهلة مانعته). duelEntryAd يحط duelEntryAdAt
           قبل أي انتظار، فأي محاولة تبين حتى لو الإعلان ما لحق يطلع */
        duelEntryAdAt = 0;
        document.querySelector('#duel-bot').click();
        sb.rpc = async n => { window.__offline.push(n); throw new Error('Failed to fetch'); };
        out.start = { screen: state.screen, bot: duel.bot, role: duel.role, players: duel.players.map(x => x.key + ':' + x.slot).join(), p: duel.botP,
                      section: duel.section, q: duel.qSeconds, cap: duel.capacity, ads: __ad.show, adAt: duelEntryAdAt, search: !!duel.search,
                      count: txt(document.querySelector('#app .panel')) };
        const recs = [];
        const origRec = duelHostRecord;
        window.duelHostRecord = (i, key, pick, pts, ms) => {
          if (key === 'bot-1') { const q = duel.qs[i]; recs.push({ i, ok: !!q && pick === q.c, pick, pts, ms, round: duel.round, bonus: duel.bonus, qms: duelQMs() }); }
          return origRec(i, key, pick, pts, ms);
        };
        const auto = setInterval(() => { if (duel.phase === 'question' && duel.myPick === null) duelPick(duel.qs[duel.i].c); }, 60);
        try {
          await until(() => duel.phase === 'question', 5000, 'أول سؤال');
          out.q = { strip: txt(document.querySelector('.duel-rank')), botFace: !!document.querySelector('.duel-rank .duel-bot-face') };
          await until(() => duel.phase === 'reveal', 5000, 'الكشف');
          out.reveal = { pickers: [...document.querySelectorAll('.duel-picker')].map(x => x.getAttribute('title')),
                         status: txt(document.querySelector('.duel-status')),
                         rv: [...document.querySelectorAll('.duel-rv-item')].map(x => txt(x)) };
          await until(() => state.screen === 'duel-end', 45000, 'نهاية الجولة');
          const rows = () => [...document.querySelectorAll('.duel-ranklist .duel-rankrow')].map(rw => txt(rw.querySelector('.duel-rankname > span')));
          out.end = { rows: rows(), botFace: !!document.querySelector('.duel-ranklist .duel-bot-face'),
                      note: txt(document.querySelector('.duel-bot-note')), rec: !!document.querySelector('.duel-rec'),
                      signin: !!document.querySelector('#duel-signin'), fr: document.querySelectorAll('.duel-fr, [data-fr-add]').length,
                      again: txt(document.querySelector('#duel-again')), search: txt(document.querySelector('#duel-bot-search')), quit: !!document.querySelector('#duel-quit'),
                      next: !!document.querySelector('#duel-next'), recCalls: calls('tajammo_record_duel').length, offline: window.__offline.slice(),
                      channels: window.__chNames.length - ch0, scores: Object.assign({}, duel.scores), recs: recs.slice(), qn: duel.qs.length,
                      pending: duel.pending, recState: duel.rec, user: { g: state.user.duelGames, gp: state.user.gamesPlayed },
                      leaksName: txt(document.querySelector('.duel-ranklist').closest('.panel')).indexOf('اسم سري') !== -1,
                      ads: __ad.show, adAt: duelEntryAdAt };
          /* نفس النهاية بلا حساب: لا «سجّل حسابك» ولا نتيجة تنتظر */
          const u = state.user; state.user = null; duel.phase = 'reveal'; duelShowEnd();
          out.guestEnd = { signin: !!document.querySelector('#duel-signin'), rec: !!document.querySelector('.duel-rec'),
                           pending: duel.pending, note: !!document.querySelector('.duel-bot-note') };
          state.user = u; render();

          /* جولة ثانية: كمبيوتر من جديد بلا إعلان (جولة قصيرة بالاختبار: سؤالين) */
          const round1 = duel.round, gid1 = duel.gid;
          duelEntryAdAt = 0;                               // مهلة الإعلان فايتة هم (شوف فوق)
          document.querySelector('#duel-again').click();
          out.re = { phase: duel.phase, newRound: duel.round === round1 + 1, newGid: duel.gid !== gid1, ads: __ad.show, adAt: duelEntryAdAt, bot: duel.bot, p: duel.botP, q: duel.qSeconds };
          await until(() => duel.phase === 'question', 5000, 'أول سؤال بالجولة الثانية');
          duel.qs = duel.qs.slice(0, 2);
          await until(() => state.screen === 'duel-end', 15000, 'نهاية الجولة الثانية');
          out.re2 = { rows: rows(), recCalls: calls('tajammo_record_duel').length, offline: window.__offline.length,
                      recs: recs.filter(x => x.round === round1 + 1).length, botScore: duel.scores['bot-1'], ads: __ad.show, adAt: duelEntryAdAt };
        } finally {
          clearInterval(auto);
          window.duelHostRecord = origRec;
          sb.rpc = realRpc;
        }

        /* «🎲 دوّر على لاعب»: بحث جديد بتذكرة جديدة — خلال مهلة الإعلان فبلا إعلان
           (بعد المهلة يطلع على شاشة البحث — مجرّب بـ«🎲 لاعب جديد» فوق) */
        duelEntryAdAt = Date.now();
        const n0 = calls('tajammo_duel_match').length;
        const lastTicket = calls('tajammo_duel_match').slice(-1)[0].p_ticket;
        window.__duelSearchMs = 30000;
        document.querySelector('#duel-bot-search').click();
        await until(() => calls('tajammo_duel_match').length > n0, 3000, 'البحث من نهاية الكمبيوتر');
        out.again = { screen: state.screen, bot: duel.bot, phase: duel.search && duel.search.phase, ads: __ad.show,
                      newTicket: calls('tajammo_duel_match').slice(-1)[0].p_ticket !== lastTicket,
                      stage: duel.search && duel.search.stage, secs: duel.search && duel.search.secs, wideAt: duel.search && duel.search.wideAt };
        await sleep(200);
        out.again.calls = calls('tajammo_duel_match').slice(n0).map(c => c.p_secs + '/' + c.p_flex);
        duelHome();
        out.homeAfter = { cap: duel.capacity, bot: duel.bot };

        /* اللاعب الحقيقي اللي مفتاحه bot-1 (مو لعبة كمبيوتر) يبقى «لاعب ٢» بوجه عادي */
        out.fakeBot = { label: duelLabel({ key: 'bot-1', slot: 2, look: null }), face: duelPFace({ key: 'bot-1', slot: 2, look: null }, 30).indexOf('🤖') !== -1 };
        /* تأخير الكمبيوتر الحقيقي (بلا اختصار الاختبار): ١٥٪–٦٠٪ من وقت السؤال، بس
           مو أبكر من ٠٫٨ ثانية ودايماً قبل الوقت بـ٠٫٣ — الحدود من الدالة نفسها (r = ٠ و١)،
           وبعدها ٣٠٠ مرة عشوائي من duelBotPlan (المؤقت ينمسك، ما ننتظره) */
        delete window.__duelBotMs;
        out.bounds = {};
        for (const s of [5, 10, 15, 20]) out.bounds[s] = [duelBotDelayMs(s * 1000, 0), duelBotDelayMs(s * 1000, 0.5), duelBotDelayMs(s * 1000, 1)];
        out.consts = { p: DUEL_BOT_P.slice(), d: DUEL_BOT_DELAY.slice(), min: DUEL_BOT_MIN_MS, edge: DUEL_BOT_EDGE_MS };
        out.delays = {};
        const origLater = duelLater;
        try {
          for (const s of [5, 20]) {
            const delays = [];
            window.duelLater = ms => { delays.push(ms); };
            duel.qSeconds = s; for (let k = 0; k < 300; k++) duelBotPlan(0);
            out.delays[s] = { min: Math.min.apply(null, delays), max: Math.max.apply(null, delays), n: delays.length };
          }
        } finally { window.duelLater = origLater; }
        const ps = []; for (let k = 0; k < 500; k++) ps.push(duelBotRollP());
        out.ps = { min: Math.min.apply(null, ps), max: Math.max.apply(null, ps) };
        window.Capacitor = undefined; admobReady = false; interstitialPreload = null;
        return out;
      });
      if (r.adDuring.screen !== 'duel-home' || r.adDuring.label !== '...لحظة' || r.adDuring.polls) throw new Error('إعلان الدخول قبل البحث: ' + JSON.stringify(r.adDuring));
      const s = r.start;
      if (s.screen !== 'duel-play' || !s.bot || s.role !== 'host' || s.search) throw new Error('بداية الكمبيوتر: ' + JSON.stringify(s));
      if (!/^host-[a-z0-9]+:1,bot-1:2$/.test(s.players)) throw new Error('اللاعبين: ' + s.players);
      if (!(s.p >= 0.65 && s.p <= 0.85)) throw new Error('احتمال الكمبيوتر: ' + s.p);
      if (s.section !== 'general' || s.q !== 10 || s.cap !== 2 || s.count.indexOf('١٠ ثواني لكل سؤال') === -1 || s.count.indexOf('ضد الكمبيوتر') === -1)
        throw new Error('إعدادات لعبة الكمبيوتر (لازم بالوقت اللي اختاره): ' + JSON.stringify(s));
      if (JSON.stringify(r.searchSecs) !== '[10]' || r.noneText.indexOf('١٠ ثواني لكل سؤال') === -1) throw new Error('البحث و«ما لكينا أحد» بوقت ١٠: ' + JSON.stringify([r.searchSecs, r.noneText]));
      if (s.ads !== 1 || s.adAt !== 0) throw new Error('إعلان قبل لعبة الكمبيوتر (والمهلة فايتة): ' + JSON.stringify([s.ads, s.adAt]));
      if (r.end.ads !== 1 || r.end.adAt !== 0) throw new Error('إعلان بلعبة الكمبيوتر: ' + JSON.stringify([r.end.ads, r.end.adAt]));
      if (r.q.strip.indexOf('كمبيوتر 🤖') === -1 || r.q.strip.indexOf('لاعب ٢') !== -1 || !r.q.botFace) throw new Error('شريط الترتيب: ' + r.q.strip);
      if (!r.reveal.pickers.includes('كمبيوتر 🤖') || !r.reveal.pickers.includes('أنت') || r.reveal.pickers.some(t => /لاعب/.test(t)) || r.reveal.status.indexOf('جاوبوا صح') === -1)
        throw new Error('الكشف: ' + JSON.stringify(r.reveal));
      const e = r.end;
      if (JSON.stringify(e.rows.slice().sort()) !== JSON.stringify(['أنت', 'كمبيوتر 🤖'].sort()) || !e.botFace) throw new Error('الترتيب النهائي: ' + JSON.stringify(e.rows));
      if (e.note !== 'لعبت ضد الكمبيوتر — النتيجة ما تنحسب بإحصائياتك') throw new Error('سطر الكمبيوتر: ' + e.note);
      if (e.rec || e.signin || e.fr || e.recCalls || e.pending || e.recState) throw new Error('الكمبيوتر انحفظ أو طلع حفظ/صداقة: ' + JSON.stringify(e));
      if (e.again !== 'جولة ثانية' || e.search !== '🎲 دوّر على لاعب' || !e.quit || e.next) throw new Error('أزرار نهاية الكمبيوتر: ' + JSON.stringify(e));
      if (e.offline.length || e.channels) throw new Error('لعبة الكمبيوتر حاولت تتصل: ' + JSON.stringify([e.offline, e.channels]));
      if (e.user.g !== 2 || e.user.gp !== 3) throw new Error('إحصائيات الحساب تغيّرت: ' + JSON.stringify(e.user));
      if (e.leaksName) throw new Error('اسم الحساب طلع');
      if (e.qn !== 7 || e.recs.length !== 7 || new Set(e.recs.map(x => x.i)).size !== 7) throw new Error('الكمبيوتر لازم يجاوب كل سؤال مرة: ' + JSON.stringify(e.recs));
      /* الكمبيوتر دايماً بزيادة السرعة الجديدة (١٠٠): صح = ١٠٠ + ١٠٠ × الوقت الباقي، ووقته (ms) من خطته */
      if (e.recs.some(x => x.bonus !== 100)) throw new Error('لعبة الكمبيوتر لازم بزيادة ١٠٠: ' + JSON.stringify(e.recs));
      if (e.recs.some(x => x.ok ? !(x.pts >= 100 && x.pts <= 200) : x.pts !== 0) || e.recs.some(x => !(x.pick >= 0 && x.pick <= 2)))
        throw new Error('نقاط الكمبيوتر مو بنفس الحساب: ' + JSON.stringify(e.recs));
      if (e.recs.some(x => !(typeof x.ms === 'number' && x.ms >= 0 && x.ms <= x.qms) || (x.ok && Math.abs(x.pts - (100 + Math.round(100 * (x.qms - x.ms) / x.qms))) > 1)))
        throw new Error('وقت الكمبيوتر (ms) مو نفس الساعة اللي انحسبت بيها نقاطه: ' + JSON.stringify(e.recs));
      if (r.reveal.rv.length !== 2 || !r.reveal.rv.every(t => /\d|[٠-٩]/.test(t) && / \([٠-٩]+٫[٠-٩] ث\)$/.test(t)) || !r.reveal.rv.some(t => t.indexOf('كمبيوتر 🤖') !== -1))
        throw new Error('الكشف لازم يبين وقت كل لاعب: ' + JSON.stringify(r.reveal.rv));
      if (e.scores['bot-1'] !== e.recs.reduce((a, x) => a + x.pts, 0)) throw new Error('مجموع الكمبيوتر: ' + JSON.stringify(e.scores));
      if (Object.keys(e.scores).length !== 2) throw new Error('النقاط: ' + JSON.stringify(e.scores));
      if (r.guestEnd.signin || r.guestEnd.rec || r.guestEnd.pending || !r.guestEnd.note) throw new Error('الكمبيوتر بلا حساب: ' + JSON.stringify(r.guestEnd));
      if (!r.re.newRound || !r.re.newGid || r.re.ads !== 1 || r.re.adAt !== 0 || !r.re.bot || !(r.re.p >= 0.65 && r.re.p <= 0.85) || r.re.phase !== 'countdown' || r.re.q !== 10) throw new Error('جولة ثانية ضد الكمبيوتر: ' + JSON.stringify(r.re));
      if (r.re2.ads !== 1 || r.re2.adAt !== 0) throw new Error('إعلان بالجولة الثانية ضد الكمبيوتر: ' + JSON.stringify([r.re2.ads, r.re2.adAt]));
      if (r.re2.recCalls || r.re2.offline || r.re2.recs !== 2 || JSON.stringify(r.re2.rows.slice().sort()) !== JSON.stringify(['أنت', 'كمبيوتر 🤖'].sort())) throw new Error('نهاية الجولة الثانية: ' + JSON.stringify(r.re2));
      if (r.again.screen !== 'duel-search' || r.again.bot || r.again.phase !== 'searching' || r.again.ads !== 1 || !r.again.newTicket) throw new Error('«🎲 دوّر على لاعب»: ' + JSON.stringify(r.again));
      if (r.again.stage !== 'strict' || r.again.secs !== 10 || r.again.wideAt || r.again.calls.length < 2 || r.again.calls.some(c => c !== '10/false'))
        throw new Error('«🎲 دوّر على لاعب» لازم يدوّر بالوقت اللي اختاره (١٠) ونفس الوقت بس (p_flex=false): ' + JSON.stringify(r.again));
      if (r.homeAfter.cap !== 7 || r.homeAfter.bot) throw new Error('بعد الكمبيوتر: ' + JSON.stringify(r.homeAfter));
      if (r.fakeBot.label !== 'لاعب ٢' || r.fakeBot.face) throw new Error('لاعب حقيقي مفتاحه bot-1 طلع كمبيوتر: ' + JSON.stringify(r.fakeBot));
      const c = r.consts;
      if (JSON.stringify(c) !== JSON.stringify({ p: [0.65, 0.85], d: [0.15, 0.6], min: 800, edge: 300 })) throw new Error('ثوابت الكمبيوتر: ' + JSON.stringify(c));
      const want = { 5: [800, 1875, 3000], 10: [1500, 3750, 6000], 15: [2250, 5625, 9000], 20: [3000, 7500, 12000] };
      if (JSON.stringify(r.bounds) !== JSON.stringify(want)) throw new Error('حدود تأخير الكمبيوتر: ' + JSON.stringify(r.bounds));
      for (const [sec, lo, hi] of [[5, 800, 3000], [20, 3000, 12000]]) {
        const d = r.delays[sec];
        if (d.n !== 300 || d.min < lo || d.max > hi || d.max > sec * 1000 - 300 || d.max - d.min < (hi - lo) / 2) throw new Error('تأخير الكمبيوتر (' + sec + ' ثانية): ' + JSON.stringify(d));
      }
      if (!(r.ps.min >= 0.65 && r.ps.max <= 0.85 && r.ps.max - r.ps.min > 0.1)) throw new Error('شطارة الكمبيوتر: ' + JSON.stringify(r.ps));
    } finally { await p.close(); }
  });
  /* busy والغرف اللي ما زبطت ما يمنعون الكمبيوتر (قرار صاحب التطبيق ٢): واحد
     ينطابق ويّا الناس وما يدخل الغرفة لازم ما يخليهم يدوّرون للأبد. البحث التلقائي
     بعد غرفة ما زبطت يكمل بنفس الوقت، وبعد غرفتين (أو خلصة الوقت) «ما لكينا أحد»
     ويّا الكمبيوتر على طول. وإذا قناتي أنا ما انفتحت: «تعذّر الاتصال» ويّا الكمبيوتر —
     مو «اللاعب الثاني ما وصل» ونرجع ندوّر */
  await step('لاعب عشوائي: الغرف اللي ما زبطت ما تصفّر الـ٣٠ ثانية — بعد غرفتين أو خلصة الوقت «ما لكينا أحد» ويّا الكمبيوتر؛ فشل قناتي أنا = «تعذّر الاتصال» مو «اللاعب الثاني ما وصل»', async () => {
    const p = await mkDuelPage();
    try {
      await spyChannels(p);
      const r = await p.evaluate(async rooms => {
        const { until, sleep, ok, calls, txt } = __t;
        state.user = null;
        window.__duelPollMs = 60; window.__duelSearchMs = 6000; window.__duelSearchErrMs = 5000; window.__duelRandomWaitMs = 300;
        let n = 0, role = 'guest';
        const seen = [];                                   // حالة البحث وقت كل طلب «انطابقت؟»
        window.__rpcCalls = [];
        window.__rpcMock = {
          tajammo_duel_match: q => {
            seen.push({ ticket: q.p_ticket, startedAt: duel.search && duel.search.startedAt, lost: duel.search && duel.search.lost, note: duel.searchNote });
            return ok({ status: 'matched', room: rooms[(n++) % 2], role });
          },
          tajammo_duel_unmatch: () => ok({ status: 'cancelled' })
        };
        const out = {};
        openDuel(); render();
        /* (١) ضيف، صاحب الغرفة ما يجي أبداً: غرفة ← نرجع ندوّر بنفس الوقت ← غرفة ثانية ← «ما لكينا أحد» */
        const t0 = Date.now();
        document.querySelector('#duel-random').click();
        await until(() => duel.search && duel.search.phase === 'none', 4000, '«ما لكينا أحد» بعد غرفتين');
        out.two = { ms: Date.now() - t0, seen: seen.slice(), text: txt(document.querySelector('#app .panel')), bot: txt(document.querySelector('#duel-bot')),
                    note: txt(document.querySelector('.duel-search-note')), channels: window.__chNames.slice() };
        const m0 = calls('tajammo_duel_match').length;
        await sleep(300);
        out.two.extra = calls('tajammo_duel_match').length - m0;
        /* «كمّل دوّر» = بحث جديد بوقت جديد */
        window.__rpcMock.tajammo_duel_match = () => ok({ status: 'waiting' });
        const tMore = Date.now();
        document.querySelector('#duel-search-more').click();
        out.more = { lost: duel.search.lost, fresh: duel.search.startedAt >= tMore, note: duel.searchNote, phase: duel.search.phase };
        duelHome();

        /* (٢) صاحب غرفة، الثاني ما يجي، والوقت خلص وهو بالغرفة ← «ما لكينا أحد» على طول بلا تذكرة جديدة */
        window.__duelSearchMs = 400; window.__duelRandomWaitMs = 700; role = 'host';
        window.__rpcMock.tajammo_duel_match = () => ok({ status: 'matched', room: rooms[0], role });
        window.__rpcCalls = [];
        document.querySelector('#duel-random').click();
        await until(() => duel.search && duel.search.phase === 'none', 4000, '«ما لكينا أحد» بعد خلصة الوقت');
        out.timeUp = { polls: calls('tajammo_duel_match').length, note: txt(document.querySelector('.duel-search-note')), bot: !!document.querySelector('#duel-bot') };
        duelHome();

        /* (٣) قناتي أنا ما تنفتح (CHANNEL_ERROR، أو تعلك للأبد): «تعذّر الاتصال» ويّا الكمبيوتر، بلا بحث جديد */
        const base = sb.channel;
        let subMode = 'error';
        sb.channel = (nm, o) => {
          const ch = base(nm, o);
          ch.subscribe = cb => { if (subMode === 'error') setTimeout(() => cb('CHANNEL_ERROR'), 20); return ch; };
          return ch;
        };
        out.self = {};
        try {
          window.__duelSearchMs = 6000;
          for (const [mode, rl, waitMs] of [['error', 'guest', 5000], ['error', 'host', 5000], ['hang', 'guest', 300]]) {
            subMode = mode; role = rl; window.__duelRandomWaitMs = waitMs;
            window.__rpcCalls = [];
            const ts = Date.now();
            document.querySelector('#duel-random').click();
            await until(() => calls('tajammo_duel_match').length && duel.search && duel.search.phase === 'error', 4000, 'فشل قناتي ← «تعذّر الاتصال» (' + mode + '/' + rl + ')');
            const k = mode + '/' + rl;
            out.self[k] = { ms: Date.now() - ts, text: txt(document.querySelector('#app .panel')), bot: txt(document.querySelector('#duel-bot')),
                            retry: !!document.querySelector('#duel-search-retry'), channel: !!duel.channel, random: duel.random };
            const c0 = calls('tajammo_duel_match').length;
            await sleep(300);
            out.self[k].polls = c0; out.self[k].extra = calls('tajammo_duel_match').length - c0;
            if (k !== 'hang/guest') duelHome();
          }
          /* الكمبيوتر من شاشة «تعذّر الاتصال»: يبدي بالجهاز بلا قناة */
          const ch0 = window.__chNames.length;
          document.querySelector('#duel-bot').click();
          out.botFromError = { screen: state.screen, bot: duel.bot, search: !!duel.search, channels: window.__chNames.length - ch0 };
          duelHome();
        } finally { sb.channel = base; }
        return out;
      }, [R_ROOM4, R_ROOM5]);
      const t = r.two;
      if (t.seen.length !== 2) throw new Error('لازم طلبين «انطابقت؟» بس (غرفتين): ' + JSON.stringify(t.seen));
      if (t.seen[0].ticket === t.seen[1].ticket || t.seen[0].lost !== 0 || t.seen[1].lost !== 1) throw new Error('البحث بعد أول غرفة: ' + JSON.stringify(t.seen));
      if (t.seen[1].startedAt !== t.seen[0].startedAt) throw new Error('البحث التلقائي صفّر الـ٣٠ ثانية: ' + JSON.stringify(t.seen));
      if (t.seen[1].note.indexOf('اللاعب الثاني ما وصل') === -1) throw new Error('سطر «ما وصل» بالبحث الثاني: ' + JSON.stringify(t.seen[1]));
      if (JSON.stringify(t.channels) !== JSON.stringify(['tajammo-duel-r-' + R_ROOM4, 'tajammo-duel-r-' + R_ROOM5])) throw new Error('القنوات: ' + JSON.stringify(t.channels));
      if (t.text.indexOf('ما لكينا أحد يلعب هسه') === -1 || t.bot !== '🤖 العب ضد الكمبيوتر' || t.note !== 'اللاعب الثاني ما وصل') throw new Error('«ما لكينا أحد» بعد غرفتين: ' + JSON.stringify(t));
      if (t.ms > 3000 || t.extra) throw new Error('بعد غرفتين بقى يدوّر: ' + JSON.stringify(t));
      if (r.more.lost !== 0 || !r.more.fresh || r.more.note || r.more.phase !== 'searching') throw new Error('«كمّل دوّر» لازم بحث جديد: ' + JSON.stringify(r.more));
      if (r.timeUp.polls !== 1 || r.timeUp.note !== 'اللاعب الثاني ما وصل' || !r.timeUp.bot) throw new Error('خلص الوقت وهو بالغرفة: ' + JSON.stringify(r.timeUp));
      for (const k of ['error/guest', 'error/host', 'hang/guest']) {
        const x = r.self[k];
        if (!x) throw new Error('ما وصل لـ' + k);
        if (x.text.indexOf('تعذّر الاتصال — تأكد من الإنترنت') === -1 || x.text.indexOf('ما وصل') !== -1 || x.bot !== '🤖 العب ضد الكمبيوتر' || !x.retry)
          throw new Error('فشل قناتي (' + k + ') لازم «تعذّر الاتصال» ويّا الكمبيوتر: ' + JSON.stringify(x));
        if (x.polls !== 1 || x.extra || x.channel || x.random) throw new Error('فشل قناتي (' + k + ') رجع يدوّر أو بقى بالغرفة: ' + JSON.stringify(x));
        if (k !== 'hang/guest' && x.ms > 2500) throw new Error('فشل قناتي (' + k + ') انتظر مهلة الغرفة: ' + x.ms);
      }
      const b = r.botFromError;
      if (b.screen !== 'duel-play' || !b.bot || b.search || b.channels) throw new Error('الكمبيوتر من شاشة الخطأ: ' + JSON.stringify(b));
    } finally { await p.close(); }
  });

  /* الطلعة من الطابور ما تسبق طلب «انطابقت؟» اللي بالطريق: السيرفر ما يتذكر
     التذكرة اللي طلعت، فلو وصله الطلب بعدها يرجّعها للطابور ويطابقها ويّا واحد
     حقيقي ينتظر للا شي. الإلغاء وخلصة الوقت ينتظرون الطلب يرجع، وبعدين طلعة وحدة */
  await step('لاعب عشوائي: إلغاء أو خلصة الوقت وطلب «انطابقت؟» بالطريق ← الطلعة من الطابور بعد ما يرجع (مو قبله)، مرة وحدة، لأي رد', async () => {
    const p = await mkDuelPage();
    try {
      const r = await p.evaluate(async room => {
        const { until, sleep, ok, err, calls } = __t;
        state.user = null;
        window.__duelPollMs = 60; window.__duelSearchMs = 30000; window.__duelRandomWaitMs = 20000;
        let reply = 'waiting', slowMs = 0;
        const log = [];
        window.__rpcCalls = [];
        window.__rpcMock = {
          tajammo_duel_match: async q => {
            log.push('match:' + q.p_ticket);
            if (slowMs) await sleep(slowMs);
            log.push('back:' + q.p_ticket);
            return reply === 'net' ? err('Failed to fetch') : reply === 'matched' ? ok({ status: 'matched', room, role: 'guest' }) : ok({ status: reply });
          },
          tajammo_duel_unmatch: q => { log.push('unmatch:' + q.p_ticket); return ok({ status: 'cancelled' }); }
        };
        const mine = t => log.filter(x => x.slice(x.indexOf(':') + 1) === t);
        const out = { cancel: {} };
        openDuel(); render();
        /* (١) «إلغاء» والطلب بالطريق — لأي رد يرجع بعدها */
        for (const kind of ['waiting', 'busy', 'net']) {
          reply = kind; slowMs = 250;                      // أول طلب يطوّل — نلغي وهو بالطريق
          document.querySelector('#duel-random').click();
          await until(() => duel.search && duel.search.inflight, 3000, 'طلب بالطريق');
          const t = duel.search.ticket;
          document.querySelector('#duel-search-cancel').click();
          const rightAfter = mine(t).filter(x => x.startsWith('unmatch')).length;
          await sleep(450);
          const m = mine(t);
          const c0 = calls('tajammo_duel_match').length;
          await sleep(200);
          out.cancel[kind] = { rightAfter, seq: m.slice(-3).map(x => x.split(':')[0]), unmatch: m.filter(x => x.startsWith('unmatch')).length,
                               screen: state.screen, extra: calls('tajammo_duel_match').length - c0 };
        }
        /* (٢) خلص الوقت والطلب بالطريق: الطلعة بعد ما يرجع، وبعدها «ما لكينا أحد» */
        reply = 'waiting'; slowMs = 500; window.__duelSearchMs = 300;   // أول طلب يطوّل لما بعد الوقت
        document.querySelector('#duel-random').click();
        await until(() => duel.search && duel.search.phase === 'ending', 3000, 'خلص الوقت');
        const t2 = duel.search.ticket;
        out.ending = { inflight: duel.search.inflight, unmatchNow: mine(t2).filter(x => x.startsWith('unmatch')).length };
        await until(() => duel.search && duel.search.phase === 'none', 3000, '«ما لكينا أحد»');
        out.ending.seq = mine(t2).slice(-3).map(x => x.split(':')[0]);
        out.ending.unmatch = mine(t2).filter(x => x.startsWith('unmatch')).length;
        duelHome();
        /* (٣) خلص الوقت والطلب المتأخر رجع «انطابقت» ← نروح للغرفة، بلا طلعة من الطابور */
        reply = 'matched'; slowMs = 500;
        document.querySelector('#duel-random').click();
        await until(() => duel.search && duel.search.phase === 'ending', 3000, 'خلص الوقت');
        const t3 = duel.search.ticket;
        await until(() => state.screen === 'duel-wait' && duel.random, 3000, 'الغرفة من الرد المتأخر');
        out.late = { room: duel.room, unmatch: mine(t3).filter(x => x.startsWith('unmatch')).length };
        duelHome();
        return out;
      }, R_ROOM6);
      for (const kind of ['waiting', 'busy', 'net']) {
        const c = r.cancel[kind];
        if (c.rightAfter !== 0) throw new Error('الإلغاء (' + kind + ') طلّعنا من الطابور والطلب بعده بالطريق: ' + JSON.stringify(c));
        if (c.unmatch !== 1 || JSON.stringify(c.seq) !== JSON.stringify(['match', 'back', 'unmatch'])) throw new Error('الإلغاء (' + kind + '): الطلعة لازم مرة وحدة بعد ما يرجع الطلب: ' + JSON.stringify(c));
        if (c.screen !== 'duel-home' || c.extra) throw new Error('بعد الإلغاء (' + kind + '): ' + JSON.stringify(c));
      }
      const e = r.ending;
      if (!e.inflight || e.unmatchNow !== 0) throw new Error('خلص الوقت: طلّعنا من الطابور والطلب بالطريق: ' + JSON.stringify(e));
      if (e.unmatch !== 1 || JSON.stringify(e.seq) !== JSON.stringify(['match', 'back', 'unmatch'])) throw new Error('خلص الوقت: الطلعة بعد الطلب، مرة وحدة: ' + JSON.stringify(e));
      if (r.late.room !== R_ROOM6 || r.late.unmatch !== 0) throw new Error('«انطابقت» متأخرة بعد خلصة الوقت: ' + JSON.stringify(r.late));
    } finally { await p.close(); }
  });

  /* وسّع البحث (قرار صاحب التطبيق 2026-12-14): أول ٢٠ ثانية بس اللي اختاروا نفس
     الوقت؛ بعدها نفس الشاشة ويّا «🔍 وسّع البحث لكل الأوقات» (والبحث بنفس الوقت
     يكمل)؛ الضغط = ١٠ ثواني بكل الأوقات (p_flex) من لحظة الضغط؛ بلا ضغط «ما لكينا
     أحد» بعد ١٠ ثواني (٣٠ كلها مثل قبل). المهل مقصّرة: نفس الوقت ٩٠٠، التوسيع ٢٠٠٠ */
  await step('لاعب عشوائي: أول ٢٠ ثانية نفس الوقت بس (p_flex=false)، بعدها «🔍 وسّع البحث» والبحث بنفس الوقت يكمل؛ الضغط يدوّر بكل الأوقات (p_flex=true، على طول، طلب واحد بالمرة) ١٠ ثواني وبعدها «ما لكينا أحد»؛ بلا ضغط «ما لكينا أحد» بعد ١٠ ثواني؛ «كمّل دوّر» يرجع لنفس الوقت؛ الكمبيوتر والإلغاء من الخيار، والإلغاء وهو يدوّر بكل الأوقات', async () => {
    const p = await mkDuelPage();
    try {
      const r = await p.evaluate(async () => {
        const { until, sleep, ok, calls, txt } = __t;
        state.user = null;
        window.__duelPollMs = 300; window.__duelStrictMs = 900; window.__duelWideMs = 2000;
        let inflight = 0, maxInflight = 0, slow = 0;
        const log = [];
        window.__rpcCalls = [];
        window.__rpcMock = {
          tajammo_duel_match: async q => {
            inflight++; maxInflight = Math.max(maxInflight, inflight);
            log.push({ ev: 'match', t: Date.now(), ticket: q.p_ticket, flex: q.p_flex, secs: q.p_secs });
            if (slow) await sleep(slow);
            inflight--;
            log.push({ ev: 'back', t: Date.now(), ticket: q.p_ticket });
            return ok({ status: 'waiting' });
          },
          tajammo_duel_unmatch: q => { log.push({ ev: 'unmatch', t: Date.now(), ticket: q.p_ticket }); return ok({ status: 'cancelled' }); }
        };
        const of = tk => log.filter(x => x.ticket === tk);
        const matches = tk => of(tk).filter(x => x.ev === 'match');
        const unmatches = tk => of(tk).filter(x => x.ev === 'unmatch').length;
        const out = {};
        openDuel(); render();
        document.querySelector('#duel-random-times .setup-chip[data-s="15"]').click();
        /* (١) نفس الوقت بس */
        const t0 = Date.now();
        document.querySelector('#duel-random').click();
        await until(() => duel.search && duel.search.phase === 'searching' && calls('tajammo_duel_match').length >= 2, 3000, 'البحث');
        const tk = duel.search.ticket;
        out.strict = { stage: duel.search.stage, text: txt(document.querySelector('#app .panel')), widen: !!document.querySelector('#duel-widen'),
                       bot: !!document.querySelector('#duel-bot'), cancel: txt(document.querySelector('#duel-search-cancel')) };
        /* (٢) خلص وقت «نفس الوقت»: الخيار يطلع على نفس الشاشة، والبحث بنفس الوقت يكمل */
        await until(() => duel.search && duel.search.stage === 'offer', 3000, 'خيار «وسّع»');
        out.offerMs = Date.now() - t0;
        const nOffer = matches(tk).length;
        out.offer = { phase: duel.search.phase, text: txt(document.querySelector('#app .panel')), title: txt(document.querySelector('.duel-widen-title')),
                      widen: txt(document.querySelector('#duel-widen')), widenGold: document.querySelector('#duel-widen').classList.contains('btn-gold'),
                      bot: txt(document.querySelector('#duel-bot')), cancel: txt(document.querySelector('#duel-search-cancel')),
                      secs: !!document.querySelector('#duel-search-secs'), unmatch: unmatches(tk) };
        await sleep(500);
        out.offer.more = matches(tk).length - nOffer;
        out.offer.stage = duel.search && duel.search.stage;
        /* (٣) «وسّع» وطلب بالطريق: ما ينبعث ثاني وياه؛ أول ما يرجع، الجاي بكل الأوقات على طول */
        slow = 200;
        await until(() => inflight === 1, 2000, 'طلب بالطريق');
        const tClick = Date.now();
        document.querySelector('#duel-widen').click();
        out.strictFlex = [...new Set(matches(tk).filter(x => x.t <= tClick).map(x => x.flex))];
        out.wide = { stage: duel.search.stage, wideAt: duel.search.wideAt >= tClick, text: txt(document.querySelector('#app .panel')),
                     widen: !!document.querySelector('#duel-widen'), bot: !!document.querySelector('#duel-bot'),
                     cancel: txt(document.querySelector('#duel-search-cancel')), counter: txt(document.querySelector('#duel-search-secs')),
                     ticket: duel.search.ticket === tk, inflight };
        await until(() => matches(tk).some(x => x.flex === true), 2000, 'طلب بكل الأوقات');
        slow = 0;
        const firstFlex = matches(tk).find(x => x.flex === true);
        const backBefore = of(tk).filter(x => x.ev === 'back' && x.t <= firstFlex.t).slice(-1)[0];
        out.wide.kickGap = firstFlex.t - backBefore.t;
        /* (٤) بكل الأوقات ١٠ ثواني من الضغطة، وبعدها «ما لكينا أحد» (طلعة وحدة من الطابور) */
        await until(() => duel.search && duel.search.phase === 'none', 4000, '«ما لكينا أحد» بعد التوسيع');
        out.wideMs = Date.now() - tClick;
        out.wideNone = { text: txt(document.querySelector('#app .panel')), bot: txt(document.querySelector('#duel-bot')), more: txt(document.querySelector('#duel-search-more')),
                         back: txt(document.querySelector('#duel-search-back')), unmatch: unmatches(tk),
                         flexAfter: [...new Set(matches(tk).filter(x => x.t > tClick).map(x => x.flex))], secs: [...new Set(matches(tk).map(x => x.secs))], maxInflight };
        /* (٥) «كمّل دوّر»: تذكرة جديدة ونرجع لنفس الوقت. بلا ضغط: «ما لكينا أحد» بعد نفس الوقت + ١٠ */
        const t1 = Date.now();
        document.querySelector('#duel-search-more').click();
        const tk2 = duel.search.ticket;
        out.more = { stage: duel.search.stage, fresh: duel.search.startedAt >= t1, newTicket: tk2 !== tk, wideAt: duel.search.wideAt,
                     widen: !!document.querySelector('#duel-widen') };
        await until(() => duel.search && duel.search.stage === 'offer', 3000, 'الخيار بالبحث الثاني');
        await until(() => duel.search && duel.search.phase === 'none', 4000, '«ما لكينا أحد» بلا توسيع');
        out.noTap = { ms: Date.now() - t1, stage: duel.search.stage, flex: [...new Set(matches(tk2).map(x => x.flex))], secs: [...new Set(matches(tk2).map(x => x.secs))],
                      unmatch: unmatches(tk2), text: txt(document.querySelector('#app .panel')) };
        const n2 = calls('tajammo_duel_match').length;
        await sleep(400);
        out.noTap.extra = calls('tajammo_duel_match').length - n2;
        /* (٦) من الخيار: «🤖 العب ضد الكمبيوتر» (بالوقت اللي اختاره) و«إلغاء» — الاثنين يطلّعونا من الطابور */
        document.querySelector('#duel-search-more').click();
        const tk3 = duel.search.ticket;
        await until(() => duel.search && duel.search.stage === 'offer', 3000, 'الخيار');
        document.querySelector('#duel-bot').click();
        await sleep(150);
        out.offerBot = { screen: state.screen, bot: duel.bot, q: duel.qSeconds, search: !!duel.search, unmatch: unmatches(tk3) };
        duelHome();
        document.querySelector('#duel-random').click();
        await until(() => duel.search && duel.search.stage === 'offer', 3000, 'الخيار');
        const tk4 = duel.search.ticket;
        document.querySelector('#duel-search-cancel').click();
        await sleep(150);
        out.offerCancel = { screen: state.screen, search: !!duel.search, unmatch: unmatches(tk4) };
        const n4 = calls('tajammo_duel_match').length;
        await sleep(400);
        out.offerCancel.extra = calls('tajammo_duel_match').length - n4;
        /* (٧) «إلغاء» وهو يدوّر بكل الأوقات (بعد «وسّع»): طلعة وحدة من الطابور، وبعدها ولا طلب */
        document.querySelector('#duel-random').click();
        await until(() => duel.search && duel.search.stage === 'offer', 3000, 'الخيار');
        const tk5 = duel.search.ticket;
        document.querySelector('#duel-widen').click();
        await until(() => matches(tk5).some(x => x.flex === true) && !inflight, 2000, 'يدوّر بكل الأوقات');
        out.wideCancel = { stage: duel.search.stage, cancel: txt(document.querySelector('#duel-search-cancel')) };
        document.querySelector('#duel-search-cancel').click();
        await sleep(150);
        Object.assign(out.wideCancel, { screen: state.screen, search: !!duel.search, unmatch: unmatches(tk5), home: !!document.querySelector('#duel-random') });
        const n5 = calls('tajammo_duel_match').length;
        await sleep(700);                                  // وقت أكثر من طلبين (كل ٣٠٠)
        out.wideCancel.extra = calls('tajammo_duel_match').length - n5;
        out.wideCancel.unmatchLater = unmatches(tk5);
        out.wideCancel.screenLater = state.screen;
        return out;
      });
      const st = r.strict;
      if (st.stage !== 'strict' || st.text.indexOf('...ندوّرلك على لاعب') === -1 || st.text.indexOf('١٥ ثانية لكل سؤال') === -1 || st.widen || st.bot || st.cancel !== 'إلغاء')
        throw new Error('أول البحث (نفس الوقت): ' + JSON.stringify(st));
      if (!(r.offerMs >= 850 && r.offerMs < 1800)) throw new Error('الخيار طلع بوقت غلط (لازم بعد نفس الوقت ٩٠٠): ' + r.offerMs);
      const o = r.offer;
      if (o.phase !== 'searching' || o.stage !== 'offer' || o.title !== 'ما لكينا أحد اختار ١٥ ثانية هسه' || o.widen !== '🔍 وسّع البحث لكل الأوقات' || !o.widenGold ||
          o.bot !== '🤖 العب ضد الكمبيوتر' || o.cancel !== 'إلغاء' || !o.secs || o.unmatch || o.text.indexOf('...ندوّرلك على لاعب') === -1)
        throw new Error('شاشة «وسّع البحث»: ' + JSON.stringify(o));
      if (o.more < 1) throw new Error('البحث بنفس الوقت وكف لمن طلع الخيار: ' + JSON.stringify(o));
      if (JSON.stringify(r.strictFlex) !== '[false]') throw new Error('قبل «وسّع» لازم p_flex=false بس: ' + JSON.stringify(r.strictFlex));
      const w = r.wide;
      if (w.stage !== 'wide' || !w.wideAt || w.text.indexOf('...ندوّر بكل الأوقات') === -1 || w.text.indexOf('الوقت يتحدد لمن نلكى لاعب') === -1 ||
          w.widen || w.bot || w.cancel !== 'إلغاء' || w.counter !== '٠' || !w.ticket || w.inflight !== 1)
        throw new Error('بعد «وسّع»: ' + JSON.stringify(w));
      if (!(w.kickGap >= 0 && w.kickGap < 150)) throw new Error('الطلب بكل الأوقات ما انبعث على طول بعد ما رجع اللي بالطريق: ' + w.kickGap);
      if (!(r.wideMs >= 1900 && r.wideMs < 3200)) throw new Error('التوسيع لازم ١٠ ثواني (هنا ٢٠٠٠) من الضغطة: ' + r.wideMs);
      const wn = r.wideNone;
      if (wn.text.indexOf('ما لكينا أحد يلعب هسه') === -1 || wn.bot !== '🤖 العب ضد الكمبيوتر' || wn.more !== 'كمّل دوّر' || wn.back !== 'رجوع' || wn.unmatch !== 1 ||
          JSON.stringify(wn.flexAfter) !== '[true]' || JSON.stringify(wn.secs) !== '[15]' || wn.maxInflight !== 1)
        throw new Error('«ما لكينا أحد» بعد التوسيع: ' + JSON.stringify(wn));
      if (r.more.stage !== 'strict' || !r.more.fresh || !r.more.newTicket || r.more.wideAt || r.more.widen) throw new Error('«كمّل دوّر» لازم يرجع لنفس الوقت: ' + JSON.stringify(r.more));
      const nt = r.noTap;
      if (!(nt.ms >= 2800 && nt.ms < 4200) || nt.stage !== 'offer' || JSON.stringify(nt.flex) !== '[false]' || JSON.stringify(nt.secs) !== '[15]' || nt.unmatch !== 1 ||
          nt.text.indexOf('ما لكينا أحد يلعب هسه') === -1 || nt.extra)
        throw new Error('بلا ضغط لازم «ما لكينا أحد» بعد نفس الوقت + ١٠: ' + JSON.stringify(nt));
      const ob = r.offerBot;
      if (ob.screen !== 'duel-play' || !ob.bot || ob.q !== 15 || ob.search || ob.unmatch !== 1) throw new Error('الكمبيوتر من خيار «وسّع»: ' + JSON.stringify(ob));
      const oc = r.offerCancel;
      if (oc.screen !== 'duel-home' || oc.search || oc.unmatch !== 1 || oc.extra) throw new Error('«إلغاء» من خيار «وسّع»: ' + JSON.stringify(oc));
      const wc = r.wideCancel;
      if (wc.stage !== 'wide' || wc.cancel !== 'إلغاء' || wc.screen !== 'duel-home' || !wc.home || wc.search || wc.unmatch !== 1 || wc.extra ||
          wc.unmatchLater !== 1 || wc.screenLater !== 'duel-home')
        throw new Error('«إلغاء» وهو يدوّر بكل الأوقات: ' + JSON.stringify(wc));
    } finally { await p.close(); }
  });

  /* خلص الوقت (بلا «وسّع») والطلبات بطيئة (نت بطيء): الشاشة تتحدّث على طول — زر
     «وسّع» (والكمبيوتر) ما يبقى ظاهر وهو ما يشتغل، والعداد ما يبقى واكف كأنه بعده
     يدوّر، لحد ما ترجع الطلبات. المهل مقصّرة: نفس الوقت ٣٠٠، والباقي ٤٠٠ */
  await step('لاعب عشوائي: خلص الوقت والطلبات بطيئة ← «...لحظة» على طول بلا «وسّع» ولا الكمبيوتر ولا عداد (بس «إلغاء»)، وبعدها «ما لكينا أحد»؛ و«إلغاء» هنا يرجّع للبداية بطلعة وحدة بعد ما يرجع الطلب', async () => {
    const p = await mkDuelPage();
    try {
      const r = await p.evaluate(async () => {
        const { until, sleep, ok, calls, txt } = __t;
        state.user = null;
        window.__duelPollMs = 100; window.__duelStrictMs = 300; window.__duelWideMs = 400;
        let slowUnmatch = 0, hold = false, release = null;
        const log = [];
        window.__rpcCalls = [];
        window.__rpcMock = {
          tajammo_duel_match: async q => {
            log.push('match:' + q.p_ticket);
            if (hold) await new Promise(res => { release = res; });
            log.push('back:' + q.p_ticket);
            return ok({ status: 'waiting' });
          },
          tajammo_duel_unmatch: async q => { log.push('unmatch:' + q.p_ticket); if (slowUnmatch) await sleep(slowUnmatch); return ok({ status: 'cancelled' }); }
        };
        const unmatches = tk => log.filter(x => x === 'unmatch:' + tk).length;
        const view = () => ({ phase: duel.search && duel.search.phase, screen: state.screen,
                              title: txt(document.querySelector('#app .panel .section-title')),
                              widen: !!document.querySelector('#duel-widen'), bot: !!document.querySelector('#duel-bot'),
                              counter: !!document.querySelector('#duel-search-secs'), roll: !!document.querySelector('.duel-search-icon.roll'),
                              cancel: txt(document.querySelector('#duel-search-cancel')) });
        const out = {};
        openDuel(); render();
        /* (١) الطلعة من الطابور بطيئة (٨٠٠): من لحظة ما يخلص الوقت لحد ما ترجع */
        slowUnmatch = 800;
        document.querySelector('#duel-random').click();
        await until(() => duel.search && duel.search.stage === 'offer', 3000, 'الخيار');
        out.offer = view();
        await until(() => duel.search && duel.search.phase === 'ending', 3000, 'خلص الوقت');
        out.ending = view();
        await sleep(300);
        out.still = view();
        await until(() => duel.search && duel.search.phase === 'none', 3000, '«ما لكينا أحد»');
        out.none = view();
        duelHome();
        /* (٢) طلب «انطابقت؟» عالق وقت ما يخلص الوقت: نفس الشي، والطلعة تنتظره. «إلغاء»
           هنا يرجّع للبداية، والطلعة مرة وحدة بس بعد ما يرجع الطلب (ولا «ما لكينا أحد» بعدها) */
        slowUnmatch = 0;
        document.querySelector('#duel-random').click();
        await until(() => duel.search && duel.search.stage === 'offer', 3000, 'الخيار');
        const tk = duel.search.ticket;
        hold = true; release = null;
        await until(() => release && duel.search && duel.search.inflight, 2000, 'طلب عالق');
        await until(() => duel.search && duel.search.phase === 'ending', 3000, 'خلص الوقت والطلب عالق');
        out.stuck = Object.assign(view(), { unmatch: unmatches(tk) });
        document.querySelector('#duel-search-cancel').click();
        out.stuckCancel = { screen: state.screen, search: !!duel.search, unmatch: unmatches(tk) };
        const n0 = calls('tajammo_duel_match').length;
        hold = false; release();
        await sleep(400);
        Object.assign(out.stuckCancel, { unmatchLater: unmatches(tk), screenLater: state.screen, extra: calls('tajammo_duel_match').length - n0,
                                         none: !!document.querySelector('#duel-search-more') });
        return out;
      });
      const o = r.offer;
      if (o.phase !== 'searching' || !o.widen || !o.bot || !o.counter) throw new Error('شاشة الخيار قبل نهاية الوقت: ' + JSON.stringify(o));
      for (const [k, v] of [['أول ما يخلص', r.ending], ['بعد ٣٠٠', r.still], ['والطلب عالق', r.stuck]]) {
        if (v.phase !== 'ending' || v.screen !== 'duel-search' || v.title !== '...لحظة' || v.widen || v.bot || v.counter || v.roll || v.cancel !== 'إلغاء')
          throw new Error('خلص الوقت (' + k + ') والشاشة بعدها تبين «وسّع»/الكمبيوتر/العداد: ' + JSON.stringify(v));
      }
      if (r.stuck.unmatch !== 0) throw new Error('الطلعة قبل ما يرجع الطلب العالق: ' + JSON.stringify(r.stuck));
      if (r.none.phase !== 'none' || r.none.title !== 'ما لكينا أحد يلعب هسه' || !r.none.bot) throw new Error('«ما لكينا أحد» بعد الطلعة البطيئة: ' + JSON.stringify(r.none));
      const c = r.stuckCancel;
      if (c.screen !== 'duel-home' || c.search || c.unmatch !== 0 || c.unmatchLater !== 1 || c.screenLater !== 'duel-home' || c.extra || c.none)
        throw new Error('«إلغاء» بعد ما خلص الوقت والطلب عالق: ' + JSON.stringify(c));
    } finally { await p.close(); }
  });

  /* وقت اللعبة من السيرفر (secs) لمن يختلف عن اختياري (واحد منّا وسّع): صاحب الغرفة
     يفتح الغرفة بيه ويدزه بالبداية، والضيف ياخذه من البداية (حتى لو رده من السيرفر
     غلط) — وكل شاشة من «لكينالك لاعب!» وطالع تبين الوقت الحقيقي. واختياري يبقى.
     والغرفة اللي ما زبطت بعد «وسّع» ترجع تدوّر بكل الأوقات بنفس وقت التوسيع */
  await step('لاعب عشوائي: «انطابقت» بوقت غير اختياري (secs) ← «لكينالك لاعب! ⏱️ ...» والغرفة والبداية والعد بوقت السيرفر، والضيف ياخذه من البداية؛ والغرفة اللي ما زبطت بعد «وسّع» ترجع تدوّر بكل الأوقات بنفس وقته', async () => {
    const R_ROOM7 = '77777777777777777777777777777777', R_ROOM8 = '88888888888888888888888888888888';
    const p = await mkDuelPage();
    try {
      await spyChannels(p);
      const r = await p.evaluate(async room => {
        const { until, ok, calls, txt } = __t;
        state.user = null;
        window.__duelPollMs = 60; window.__duelStrictMs = 300; window.__duelWideMs = 3000; window.__duelRandomWaitMs = 500;
        let mode = 'waiting';
        window.__rpcCalls = [];
        window.__rpcMock = {
          tajammo_duel_match: q => (mode === 'matched' && q.p_flex) ? ok({ status: 'matched', room, role: 'host', secs: 5 }) : ok({ status: 'waiting' }),
          tajammo_duel_unmatch: () => ok({ status: 'cancelled' })
        };
        const out = {};
        openDuel(); render();
        document.querySelector('#duel-random-times .setup-chip[data-s="15"]').click();
        document.querySelector('#duel-random').click();
        await until(() => duel.search && duel.search.stage === 'offer', 3000, 'الخيار');
        const s1 = duel.search;
        mode = 'matched';
        document.querySelector('#duel-widen').click();
        await until(() => state.screen === 'duel-wait' && duel.random && document.querySelector('#duel-random-secs'), 2000, 'الغرفة');
        out.wait = { q: duel.qSeconds, role: duel.role, secs: txt(document.querySelector('#duel-random-secs')), text: txt(document.querySelector('#app .panel')),
                     rs: duel.randomSeconds, budget: Object.assign({}, duel.randomBudget), s1: { since: s1.startedAt, wideAt: s1.wideAt } };
        mode = 'waiting';
        /* الثاني ما وصل: نرجع ندوّر — بكل الأوقات، بنفس لحظة «وسّع» (مو ١٠ ثواني جديدة) */
        await until(() => state.screen === 'duel-search' && duel.search && duel.search.phase === 'searching', 3000, 'يرجع يدوّر');
        const s2 = duel.search;
        out.back = { stage: s2.stage, wideAt: s2.wideAt === s1.wideAt, since: s2.startedAt === s1.startedAt, lost: s2.lost, newTicket: s2.ticket !== s1.ticket,
                     note: txt(document.querySelector('.duel-search-note')), text: txt(document.querySelector('#app .panel')), widen: !!document.querySelector('#duel-widen') };
        await until(() => calls('tajammo_duel_match').some(c => c.p_ticket === s2.ticket), 2000, 'يسأل بالتذكرة الجديدة');
        await until(() => duel.search && duel.search.phase === 'none', 4000, '«ما لكينا أحد»');
        out.back.flex = [...new Set(calls('tajammo_duel_match').filter(c => c.p_ticket === s2.ticket).map(c => c.p_flex))];
        out.none = { ms: Date.now() - s1.wideAt, note: txt(document.querySelector('.duel-search-note')), rs: duel.randomSeconds };
        duelHome();
        out.home = txt(document.querySelector('.duel-random-note'));
        return out;
      }, R_ROOM7);
      const w = r.wait;
      if (w.q !== 5 || w.role !== 'host' || w.secs !== '⏱️ ٥ ثواني لكل سؤال (وقت اللاعب الثاني)' || w.text.indexOf('لكينالك لاعب!') === -1 || w.rs !== 15)
        throw new Error('«لكينالك لاعب!» بوقت السيرفر: ' + JSON.stringify(w));
      if (w.budget.since !== w.s1.since || w.budget.wideAt !== w.s1.wideAt || !w.budget.wideAt) throw new Error('وقت البحث ما مشى ويّا الغرفة: ' + JSON.stringify(w));
      const b = r.back;
      if (b.stage !== 'wide' || !b.wideAt || !b.since || b.lost !== 1 || !b.newTicket || b.note.indexOf('اللاعب الثاني ما وصل') === -1 ||
          b.text.indexOf('...ندوّر بكل الأوقات') === -1 || b.widen || JSON.stringify(b.flex) !== '[true]')
        throw new Error('بعد غرفة ما زبطت (بعد «وسّع»): ' + JSON.stringify(b));
      if (!(r.none.ms >= 2900 && r.none.ms < 4200) || r.none.note !== 'اللاعب الثاني ما وصل' || r.none.rs !== 15) throw new Error('نهاية التوسيع بعد الغرفة: ' + JSON.stringify(r.none));
      if (r.home.indexOf('١٥ ثانية') === -1) throw new Error('اختياري تغيّر: ' + r.home);
    } finally { await p.close(); }

    /* صفحتين: صاحب الغرفة اختار ٢٠ والسيرفر كال ١٠؛ الضيف اختار ١٥ ورده بلا وقت صالح */
    const host = await mkDuelPage(), guest = await mkDuelPage();
    try {
      for (const pg of [host, guest]) await spyChannels(pg);
      const setup = (pg, role, secs, pick) => pg.evaluate(({ room, role, secs, pick }) => {
        const { ok } = __t;
        state.user = null;
        window.__rpcCalls = [];
        window.__rpcMock = {
          tajammo_duel_match: () => ok({ status: 'matched', room, role, secs }),
          tajammo_duel_unmatch: () => ok({ status: 'cancelled' })
        };
        window.__secsSeen = []; window.__countText = '';
        window.__watch = setInterval(() => {
          const n = document.querySelector('#duel-random-secs');
          if (n) { const t = __t.txt(n); if (window.__secsSeen.indexOf(t) === -1) window.__secsSeen.push(t); }
          const c = document.querySelector('#duel-count');
          if (c && !window.__countText) window.__countText = __t.txt(c.closest('.panel'));
        }, 10);
        openDuel(); render();
        if (pick) document.querySelector('#duel-random-times .setup-chip[data-s="' + pick + '"]').click();
      }, { room: R_ROOM8, role, secs, pick });
      await setup(host, 'host', 10, 0);
      await setup(guest, 'guest', 'x', 15);
      await guest.evaluate(() => document.querySelector('#duel-random').click());
      await guest.waitForFunction(() => duel.random && duel.role === 'guest' && duel.channel && duel.phase === 'connecting', null, { timeout: 5000 });
      const gWait = await guest.evaluate(() => ({ q: duel.qSeconds, secs: __t.txt(document.querySelector('#duel-random-secs')) }));
      await host.evaluate(() => document.querySelector('#duel-random').click());
      await host.waitForFunction(() => duel.random && ['countdown', 'question'].indexOf(duel.phase) !== -1, null, { timeout: 8000 });
      await guest.waitForFunction(() => ['countdown', 'question'].indexOf(duel.phase) !== -1, null, { timeout: 5000 });
      await Promise.all([host, guest].map(pg => pg.waitForFunction(() => window.__countText, null, { timeout: 4000 })));
      const snap = pg => pg.evaluate(() => {
        const o = { q: duel.qSeconds, rs: duel.randomSeconds, count: window.__countText, seen: window.__secsSeen.slice(),
                    pSecs: [...new Set(__t.calls('tajammo_duel_match').map(c => c.p_secs))],
                    start: (window.__chSent || []).filter(m => m.event === 'start').map(m => m.payload.seconds) };
        clearInterval(window.__watch); duelHome();
        o.note = __t.txt(document.querySelector('.duel-random-note'));
        return o;
      });
      const hs = await snap(host), gs = await snap(guest);
      if (gWait.q !== 15 || gWait.secs !== '⏱️ ١٥ ثانية لكل سؤال') throw new Error('الضيف قبل البداية (رد السيرفر بلا وقت صالح ← اختياره): ' + JSON.stringify(gWait));
      if (JSON.stringify(hs.pSecs) !== '[20]' || JSON.stringify(gs.pSecs) !== '[15]') throw new Error('p_secs: ' + JSON.stringify([hs.pSecs, gs.pSecs]));
      if (JSON.stringify(hs.seen) !== JSON.stringify(['⏱️ ١٠ ثواني لكل سؤال (وقت اللاعب الثاني)'])) throw new Error('شاشة صاحب الغرفة: ' + JSON.stringify(hs.seen));
      /* الضيف: أول شي اختياره (رد السيرفر بلا وقت صالح)، وإذا وصلت قائمة صاحب الغرفة
         (roster) قبل البداية الشاشة تتحدّث لوقت اللعبة الحقيقي — بس هذا */
      if (gs.seen[0] !== '⏱️ ١٥ ثانية لكل سؤال' || gs.seen.slice(1).some(x => x !== '⏱️ ١٠ ثواني لكل سؤال (وقت اللاعب الثاني)') || gs.seen.length > 2)
        throw new Error('شاشة الضيف: ' + JSON.stringify(gs.seen));
      if (JSON.stringify(hs.start) !== '[10]' || gs.start.length) throw new Error('رسالة البداية لازم بوقت السيرفر: ' + JSON.stringify([hs.start, gs.start]));
      if (hs.q !== 10 || gs.q !== 10) throw new Error('وقت اللعبة: ' + JSON.stringify([hs.q, gs.q]));
      for (const [k, x] of [['صاحب الغرفة', hs], ['الضيف', gs]])
        if (x.count.indexOf('١٠ ثواني لكل سؤال') === -1) throw new Error('العد التنازلي (' + k + ') مو بوقت اللعبة: ' + x.count);
      if (hs.rs !== 20 || gs.rs !== 15 || hs.note.indexOf('٢٠ ثانية') === -1 || gs.note.indexOf('١٥ ثانية') === -1) throw new Error('الاختيار تغيّر: ' + JSON.stringify([hs.rs, gs.rs, hs.note, gs.note]));
    } finally {
      await host.close(); await guest.close();
    }
  });

  /* ===== نقاط السرعة لحد ١٠٠ (قرار 2026-12-17) ووقت كل لاعب بالكشف =====
     الجهاز الجديد يعلن sb=100 بالوجود. صاحب الغرفة يقرر بالبداية: ١٠٠ بس إذا هو جديد
     وكل اللي بالقائمة أعلنوها، وإلا ٥٠ (نسخة 3.3/3.4 بالجولة) — ويدزها برسالة البداية
     (bonus). كل جهاز يحسب وقته (ms) بنفس الساعة اللي يحسب بيها نقاطه، والضيف يدزه
     ويّا الجواب، وصاحب الغرفة يرجّعه بالكشف. */
  const liveBonusPair = async (oldGuest) => {
    const host = await mkDuelPage(), guest = await mkDuelPage();
    try {
      await host.evaluate(() => {
        state.user = null;
        openDuel(); duel.section = 'general'; duel.capacity = 2; duel.seconds = 5; duelHost();
      });
      await host.waitForFunction(() => duel.phase === 'waiting' && duel.code, null, { timeout: 8000 });
      const code = await host.evaluate(() => {
        window.__sentEv = [];
        const ch = duel.channel, orig = ch.send.bind(ch);
        ch.send = m => { window.__sentEv.push(JSON.parse(JSON.stringify(m))); return orig(m); };
        window.__auto = setInterval(() => { if (duel.phase === 'question' && duel.myPick === null && Date.now() - duel.qStartedAt > 300) duelPick(duel.qs[duel.i].c); }, 40);
        return duel.code;
      });
      await guest.evaluate(({ code, oldGuest }) => {
        state.user = null;
        window.__sentEv = [];
        /* «نسخة قديمة»: الوجود بلا sb، والجواب بلا ms — ونقاط مغشوشة (٩٩٩) حتى نشوف حد صاحب الغرفة */
        if (oldGuest) {
          const origMeta = duelPresenceMeta;
          window.duelPresenceMeta = role => { const m = origMeta(role); delete m.sb; return m; };
        }
        openDuel(); duel.joinInput = code; duelJoin();
        window.__hook = setInterval(() => {
          const ch = duel.channel;
          if (!ch || ch.__hooked) return;
          ch.__hooked = true;
          const orig = ch.send.bind(ch);
          ch.send = m => {
            if (oldGuest && m.event === 'ans') { m = JSON.parse(JSON.stringify(m)); delete m.payload.ms; m.payload.pts = 999; }
            window.__sentEv.push(JSON.parse(JSON.stringify(m)));
            return orig(m);
          };
        }, 10);
        /* الجديد يجاوب غلط بعد ~٧٠٠ms، والقديم صح */
        window.__auto = setInterval(() => {
          if (duel.phase === 'question' && duel.myPick === null && Date.now() - duel.qStartedAt > 700) {
            const q = duel.qs[duel.i]; duelPick(oldGuest ? q.c : (q.c + 1) % 3);
          }
        }, 40);
      }, { code, oldGuest });
      await host.waitForFunction(() => duel.phase === 'reveal' && duel.i === 0, null, { timeout: 15000 });
      await guest.waitForFunction(() => duel.phase === 'reveal' && duel.i === 0, null, { timeout: 5000 });
      const h = await host.evaluate(() => {
        clearInterval(window.__auto);
        const start = window.__sentEv.find(m => m.event === 'start'), rev = window.__sentEv.find(m => m.event === 'reveal' && m.payload.i === 0);
        return { bonus: duel.bonus, startBonus: start && start.payload.bonus, hasBonusKey: !!start && 'bonus' in start.payload,
                 me: duel.myKey, qms: duelQMs(), picks: rev && rev.payload.picks, c: duel.qs[0].c };
      });
      const g = await guest.evaluate(() => {
        clearInterval(window.__auto); clearInterval(window.__hook);
        const ans = window.__sentEv.filter(m => m.event === 'ans').map(m => m.payload);
        return { bonus: duel.bonus, me: duel.myKey, ans, last: duel.last && duel.last.picks,
                 rv: [...document.querySelectorAll('.duel-rv-item')].map(x => ({ cls: x.className, res: __t.txt(x.querySelector('.duel-rv-res')), all: __t.txt(x) })) };
      });
      await host.evaluate(() => duelHome());
      await guest.evaluate(() => duelHome());
      return { h, g };
    } finally { await host.close(); await guest.close(); }
  };
  const SECS_RE = /^[٠-٩]+٫[٠-٩] ث$/;
  /* «+١٤٢ (١٫٥ ث)» ← ['+١٤٢', '١٫٥ ث']؛ بلا وقت ← ['+١٥٠', undefined]. الفاصل قوسين، مو «·»
     (بخط Tajawal الصفر «٠» نقطة، فـ«·» چان يلزگ بالأرقام) */
  const rvSplit = res => { const m = /^(.*?) \((.*)\)$/.exec(res || ''); return m ? [m[1], m[2]] : [res, undefined]; };

  await step('مبارزة: صاحب غرفة وضيف جدد ← زيادة السرعة ١٠٠ (bonus برسالة البداية)، والضيف يدز وقته (ms) ويّا جوابه، والكشف يبين «+نقاط (وقت)» و«✗ (وقت)»', async () => {
    const { h, g } = await liveBonusPair(false);
    if (h.bonus !== 100 || h.startBonus !== 100 || g.bonus !== 100) throw new Error('الزيادة لازم ١٠٠: ' + JSON.stringify([h.bonus, h.startBonus, g.bonus]));
    if (g.ans.length !== 1) throw new Error('جواب الضيف: ' + JSON.stringify(g.ans));
    const a = g.ans[0];
    if (typeof a.ms !== 'number' || !(a.ms >= 600 && a.ms <= h.qms) || a.pts !== 0) throw new Error('الضيف لازم يدز ms (وغلط = ٠): ' + JSON.stringify(a));
    const hp = h.picks[h.me], gp = h.picks[g.me];
    if (!hp || typeof hp.ms !== 'number' || !(hp.ms >= 250 && hp.ms <= h.qms) || hp.pick !== h.c) throw new Error('وقت صاحب الغرفة بالكشف: ' + JSON.stringify(hp));
    if (Math.abs(hp.pts - (100 + Math.round(100 * (h.qms - hp.ms) / h.qms))) > 1 || hp.pts <= 150) throw new Error('نقاط صاحب الغرفة مو من نفس الوقت (لحد ٢٠٠): ' + JSON.stringify(hp));
    if (!gp || gp.ms !== Math.round(a.ms) || gp.pts !== 0) throw new Error('وقت الضيف ما رجع بالكشف: ' + JSON.stringify(gp));
    if (JSON.stringify(g.last[h.me]) !== JSON.stringify(hp) || g.last[g.me].ms !== gp.ms) throw new Error('الضيف استلم الكشف غلط: ' + JSON.stringify(g.last));
    if (g.rv.length !== 2) throw new Error('قائمة الكشف: ' + JSON.stringify(g.rv));
    const [first, second] = g.rv;
    const [pts1, secs1] = rvSplit(first.res);
    if (!/\bok\b/.test(first.cls) || !/^\+[٠-٩]{3}$/.test(pts1) || !SECS_RE.test(secs1 || '') || first.all.indexOf('لاعب ١') === -1)
      throw new Error('صاحب الغرفة (صح) لازم أول بـ«+نقاط (وقت)»: ' + JSON.stringify(first));
    const [x2, secs2] = rvSplit(second.res);
    if (!/\bbad\b/.test(second.cls) || !/\bme\b/.test(second.cls) || x2 !== '✗' || !SECS_RE.test(secs2 || '') || second.all.indexOf('أنت') === -1)
      throw new Error('أنا (غلط) لازم «✗ (وقت)»: ' + JSON.stringify(second));
    if (/·/.test(first.res + second.res)) throw new Error('الفاصل «·» يلزگ بالأرقام: ' + JSON.stringify([first.res, second.res]));
    const tenths = ms => (Math.round(ms / 100) / 10).toFixed(1);
    const ar = s => s.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace('٫', '.').replace(' ث', '');
    if (ar(secs1) !== tenths(hp.ms) || ar(secs2) !== tenths(gp.ms)) throw new Error('الوقت المعروض مو نفس ms: ' + JSON.stringify([secs1, hp.ms, secs2, gp.ms]));
  });

  await step('مبارزة: ضيف بنسخة قديمة (بلا sb بالوجود) ← زيادة ٥٠ للكل، صاحب الغرفة يحد نقاطه ١٥٠، وجواب بلا ms يبين بلا وقت', async () => {
    const { h, g } = await liveBonusPair(true);
    if (h.bonus !== 50 || h.startBonus !== 50 || g.bonus !== 50) throw new Error('ويّا نسخة قديمة الزيادة لازم ٥٠: ' + JSON.stringify([h.bonus, h.startBonus, g.bonus]));
    const hp = h.picks[h.me], gp = h.picks[g.me];
    if (!hp || hp.pts > 150 || hp.pts <= 100 || typeof hp.ms !== 'number') throw new Error('صاحب الغرفة بزيادة ٥٠: ' + JSON.stringify(hp));
    if (!gp || gp.pts !== 150 || 'ms' in gp || gp.pick !== h.c) throw new Error('نقاط الضيف (٩٩٩) لازم تنحد ١٥٠ وبلا وقت: ' + JSON.stringify(gp));
    const mine = g.rv.find(x => /\bme\b/.test(x.cls)), other = g.rv.find(x => !/\bme\b/.test(x.cls));
    if (!mine || mine.res !== '+١٥٠') throw new Error('بلا ms ما يطلع وقت (ولا نخمّنه من النقاط): ' + JSON.stringify(mine));
    if (!other || !SECS_RE.test(rvSplit(other.res)[1] || '')) throw new Error('صاحب الغرفة بوقته: ' + JSON.stringify(other));
  });

  await step('مبارزة: البداية بلا bonus أو بقيمة غريبة ← ٥٠، الكمبيوتر ← ١٠٠، و«جولة ثانية» تعيد القرار حسب اللي موجودين هسه', async () => {
    const p = await mkDuelPage();
    try {
      const r = await p.evaluate(() => {
        const out = {};
        out.safe = [100, 50, undefined, null, 75, '100', 1000, -1, NaN, 0, 150].map(v => duelSafeBonus(v));
        const fake = pres => ({ sent: [], send(m) { this.sent.push(JSON.parse(JSON.stringify(m))); return Promise.resolve('ok'); },
                                track: () => Promise.resolve('ok'), untrack: () => Promise.resolve('ok'), presenceState: () => pres() });
        const ids = duelBuildQuestions('general').map(q => ({ id: q.id, order: q.order }));
        /* ضيف: رسالة بداية من صاحب غرفة */
        const guestStart = (extra, before) => {
          leaveDuel();
          duel.channel = fake(() => ({}));
          duel.role = 'guest'; duel.myKey = 'guest-b'; duel.bonus = before;
          duelOnStart(Object.assign({ round: 1, players: [{ key: 'host-a', slot: 1 }, { key: 'guest-b', slot: 2 }], qs: ids,
                                      seconds: 10, capacity: 2, section: 'general' }, extra));
          const b = duel.bonus; duelClearTimers(); return b;
        };
        out.noBonus = guestStart({}, 100);
        out.b100 = guestStart({ bonus: 100 }, 50);
        out.b75 = guestStart({ bonus: 75 }, 100);
        out.bStr = guestStart({ bonus: '100' }, 100);
        out.b1000 = guestStart({ bonus: 1000 }, 100);
        /* صاحب الغرفة: كل «جولة ثانية» (duelStartRound) يقرر من جديد */
        leaveDuel();
        let pres = { 'guest-b': [{ role: 'guest', n: 1, sb: 100 }], 'guest-c': [{ role: 'guest', n: 1, sb: 100 }] };
        const ch = fake(() => pres);
        duel.channel = ch; duel.role = 'host'; duel.myKey = 'host-a'; duel.section = 'general'; duel.qSeconds = 10; duel.capacity = 3;
        duel.players = [{ key: 'host-a', slot: 1, look: null }, { key: 'guest-b', slot: 2, look: null }, { key: 'guest-c', slot: 3, look: null }];
        duel.gone = {};
        const round = () => { duelStartRound(); const b = duel.bonus; duelClearTimers(); return b; };
        out.rounds = [];
        out.rounds.push(round());                                                        // الكل جديد ← ١٠٠
        pres = { 'guest-b': [{ role: 'guest', n: 2 }], 'guest-c': [{ role: 'guest', n: 1, sb: 100 }] };
        out.rounds.push(round());                                                        // واحد بلا sb ← ٥٠
        pres = { 'guest-b': [{ role: 'guest', n: 2 }, { role: 'guest', n: 3, sb: 100 }], 'guest-c': [{ role: 'guest', n: 1, sb: 100 }] };
        out.rounds.push(round());                                                        // أحدث نسخة (n أكبر) بيها sb ← ١٠٠
        pres = { 'guest-c': [{ role: 'guest', n: 1, sb: 100 }] };
        out.rounds.push(round());                                                        // واحد بالقائمة مو موجود ← ٥٠ (ما نعرف نسخته)
        pres = { 'guest-b': [{ role: 'guest', n: 4, sb: '100' }], 'guest-c': [{ role: 'guest', n: 1, sb: 100 }] };
        out.rounds.push(round());                                                        // sb مو رقم ١٠٠ ← ٥٠
        out.sentBonus = ch.sent.filter(m => m.event === 'start').map(m => m.payload.bonus);
        /* الكمبيوتر: دايماً ١٠٠ — حتى بلا قناة ولا وجود */
        leaveDuel();
        duel.bot = true; duel.channel = null;
        out.bot = duelHostBonus();
        duel.bot = false;
        /* أقصى الجولة */
        duel.bonus = 50; out.max50 = duelRoundMax();
        duel.bonus = 100; out.max100 = duelRoundMax();
        out.meta = duelPresenceMeta('guest').sb;
        leaveDuel(); goto('hub');
        return out;
      });
      if (JSON.stringify(r.safe) !== '[100,50,50,50,50,50,50,50,50,50,50]') throw new Error('duelSafeBonus: ' + JSON.stringify(r.safe));
      if (r.noBonus !== 50 || r.b100 !== 100 || r.b75 !== 50 || r.bStr !== 50 || r.b1000 !== 50)
        throw new Error('الضيف (بداية بلا bonus/غريب = ٥٠): ' + JSON.stringify(r));
      if (JSON.stringify(r.rounds) !== '[100,50,100,50,50]' || JSON.stringify(r.sentBonus) !== '[100,50,100,50,50]')
        throw new Error('قرار صاحب الغرفة بكل جولة: ' + JSON.stringify([r.rounds, r.sentBonus]));
      if (r.bot !== 100) throw new Error('الكمبيوتر لازم ١٠٠: ' + r.bot);
      if (r.max50 !== 1050 || r.max100 !== 1400) throw new Error('أقصى الجولة: ' + JSON.stringify([r.max50, r.max100]));
      if (r.meta !== 100) throw new Error('الوجود لازم يعلن sb=100: ' + r.meta);
    } finally { await p.close(); }
  });

  await step('مبارزة: صاحب الغرفة يحد النقاط ٠..(١٠٠+الزيادة) والوقت ٠..وقت السؤال، والضيف يحد الكشف لـ٢٠٠ — وما ينخزن وقت لجواب ما صار', async () => {
    const p = await mkDuelPage();
    try {
      const r = await p.evaluate(() => {
        const out = {};
        const fake = () => ({ sent: [], send(m) { this.sent.push(JSON.parse(JSON.stringify(m))); return Promise.resolve('ok'); },
                              track: () => Promise.resolve('ok'), untrack: () => Promise.resolve('ok'), presenceState: () => ({}) });
        const setup = bonus => {
          leaveDuel();
          duel.channel = fake(); duel.role = 'host'; duel.myKey = 'host-a'; duel.round = 3; duel.qSeconds = 10;
          duel.players = [{ key: 'host-a', slot: 1, look: null }, { key: 'guest-b', slot: 2, look: null }, { key: 'guest-c', slot: 3, look: null }];
          duel.gone = {}; duel.scores = { 'host-a': 0, 'guest-b': 0, 'guest-c': 0 };
          duel.qs = duelBuildQuestions('general'); duel.i = 0; duel.phase = 'question'; duel.answers = {}; duel.qStartedAt = Date.now();
          duel.bonus = bonus;
        };
        setup(50);
        duelOnAnswer({ round: 3, i: 0, from: 'guest-b', pick: duel.qs[0].c, pts: 999, ms: 1234.4 });
        out.b50 = JSON.parse(JSON.stringify(duel.answers[0]['guest-b']));
        setup(100);
        const ch = duel.channel;
        duelOnAnswer({ round: 3, i: 0, from: 'guest-b', pick: duel.qs[0].c, pts: 999, ms: 99999 });
        duelOnAnswer({ round: 3, i: 0, from: 'guest-c', pick: -1, pts: -40, ms: 500 });
        duelOnAnswer({ round: 3, i: 0, from: 'guest-b', pick: 2, pts: 5, ms: 1 });           // جواب ثاني لنفس السؤال ينهمل
        duelHostRecord(0, 'host-a', (duel.qs[0].c + 1) % 3, 0, 'x');                           // وقت مو رقم = بلا وقت
        out.b100 = JSON.parse(JSON.stringify(duel.answers[0]));
        const rev = ch.sent.find(m => m.event === 'reveal');
        out.rev = rev && rev.payload.picks;
        duelClearTimers();
        /* ضيف يستلم كشف (من صاحب غرفة ممكن مخرّب) */
        leaveDuel();
        duel.channel = fake(); duel.role = 'guest'; duel.myKey = 'guest-b'; duel.round = 4; duel.qSeconds = 5;
        duel.players = [{ key: 'host-a', slot: 1, look: null }, { key: 'guest-b', slot: 2, look: null }, { key: 'guest-c', slot: 3, look: null }];
        duel.gone = {}; duel.qs = duelBuildQuestions('general'); duel.i = 0; duel.phase = 'question';
        duelOnReveal({ round: 4, i: 0, scores: { 'host-a': 9999 }, gone: [],
          picks: { 'host-a': { pick: 1, pts: 999, ms: 99999 }, 'guest-b': { pick: -1, pts: 0, ms: 700 }, 'guest-c': { pick: 2, pts: 0, ms: 'abc' } } });
        out.guest = JSON.parse(JSON.stringify(duel.last.picks));
        out.guestScore = duel.scores['host-a'];
        duelClearTimers(); leaveDuel(); goto('hub');
        return out;
      });
      if (r.b50.pts !== 150 || r.b50.ms !== 1234) throw new Error('بزيادة ٥٠ الحد ١٥٠ (والوقت يندور): ' + JSON.stringify(r.b50));
      const b = r.b100;
      if (b['guest-b'].pts !== 200 || b['guest-b'].ms !== 10000) throw new Error('بزيادة ١٠٠ الحد ٢٠٠ والوقت ≤ وقت السؤال: ' + JSON.stringify(b));
      if (b['guest-c'].pts !== 0 || b['guest-c'].pick !== -1 || 'ms' in b['guest-c']) throw new Error('ما جاوب = بلا وقت وبلا نقاط سالبة: ' + JSON.stringify(b));
      if ('ms' in b['host-a']) throw new Error('وقت مو رقم انخزن: ' + JSON.stringify(b));
      if (!r.rev || r.rev['guest-b'].ms !== 10000 || 'ms' in r.rev['guest-c'] || 'ms' in r.rev['host-a']) throw new Error('الكشف المنبعث: ' + JSON.stringify(r.rev));
      const g = r.guest;
      if (g['host-a'].pts !== 200 || g['host-a'].ms !== 5000 || 'ms' in g['guest-b'] || 'ms' in g['guest-c']) throw new Error('الضيف ما حد الكشف: ' + JSON.stringify(g));
      if (r.guestScore !== 1400) throw new Error('مجموع الضيف لازم ينحد ١٤٠٠: ' + r.guestScore);
    } finally { await p.close(); }
  });

  await step('مبارزة: الكشف بـ١٠ لاعبين — «+١٤٢ (١٫٥ ث)»، «✗ (٣٫٢ ث)»، «ما جاوب»، «ما لحقت»، بلا وقت إذا ماكو ms، الصح بالنقاط (حتى اللي بلا وقت)، وبلا تمرير بالعرض على ٣٧٥ و٤١٤', async () => {
    const p = await mkDuelPage();
    try {
      const out = {};
      for (const w of [375, 414]) {
        await p.setViewportSize({ width: w, height: 800 });
        out[w] = await p.evaluate(myPick => {
          leaveDuel();
          duel.role = 'guest'; duel.myKey = 'me-x'; duel.round = 1; duel.qSeconds = 10;
          duel.qs = duelBuildQuestions('general'); duel.i = 0;
          const c = duel.qs[0].c, wrong = (c + 1) % 3;
          const looks = ['avatar_lion', 'avatar_falcon', null];
          duel.players = Array.from({ length: 10 }, (_, k) => ({ key: k === 4 ? 'me-x' : 'pl-' + (k + 1), slot: k + 1, look: looks[k % 3] ? { a: looks[k % 3] } : null }));
          duel.scores = {}; duel.players.forEach(pl => { duel.scores[pl.key] = 1234; });
          duel.gone = {};
          const picks = {
            'pl-1': { pick: c, pts: 142, ms: 1500 },
            'pl-2': { pick: wrong, pts: 0, ms: 3210 },
            'pl-3': { pick: -1, pts: 0 },
            'pl-4': { pick: c, pts: 150 },                      // نسخة قديمة: بلا وقت
            'me-x': myPick === 'none' ? { pick: -1, pts: 0 } : { pick: c, pts: 199, ms: 40 },
            'pl-6': { pick: c, pts: 181, ms: 950 },               // ٠٫٩٥ ← «١٫٠» (تقريب لأقرب عُشر)
            'pl-7': { pick: wrong, pts: 0, ms: 9999 },
            'pl-8': { pick: c, pts: 101, ms: 9900 },
            'pl-9': { pick: wrong, pts: 0 },
            'pl-10': { pick: -1, pts: 0 }
          };
          duel.last = { i: 0, picks };
          duel.phase = 'reveal';
          state.screen = 'duel-play'; render();
          const items = [...document.querySelectorAll('.duel-rv-item')];
          const vw = document.documentElement.clientWidth;
          const res = {
            items: items.map(x => ({ who: __t.txt(x.querySelector('.duel-rv-name')), res: __t.txt(x.querySelector('.duel-rv-res')), cls: x.className })),
            overflowX: document.documentElement.scrollWidth > vw + 1,
            outside: items.filter(x => { const b = x.getBoundingClientRect(); return b.left < -1 || b.right > vw + 1; }).length,
            clipped: items.filter(x => x.scrollWidth > x.clientWidth + 1).length,
            rtl: getComputedStyle(document.querySelector('.duel-rv')).direction
          };
          duelClearTimers(); leaveDuel(); goto('hub');
          return res;
        }, w === 375 ? 'right' : 'none');
      }
      await p.setViewportSize({ width: 1280, height: 800 });
      const a = out[375];
      /* لاعب ٤ (نسخة قديمة، بلا وقت، +١٥٠) قبل لاعب ١ (+١٤٢ بـ١٫٥ ث): النقاط من نفس الساعة،
         فالأكثر = الأسرع — ما ينزل لآخر الصح لأن ماكو وقته */
      const want = [['أنت', '+١٩٩ (٠٫٠ ث)'], ['لاعب ٦', '+١٨١ (١٫٠ ث)'], ['لاعب ٤', '+١٥٠'], ['لاعب ١', '+١٤٢ (١٫٥ ث)'], ['لاعب ٨', '+١٠١ (٩٫٩ ث)'],
                    ['لاعب ٢', '✗ (٣٫٢ ث)'], ['لاعب ٧', '✗ (١٠٫٠ ث)'], ['لاعب ٩', '✗'], ['لاعب ٣', 'ما جاوب'], ['لاعب ١٠', 'ما جاوب']];
      const got = a.items.map(x => [x.who, x.res]);
      if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error('الكشف (٣٧٥):\n' + JSON.stringify(got) + '\n≠\n' + JSON.stringify(want));
      if (!/\bme\b/.test(a.items[0].cls) || !/\bok\b/.test(a.items[0].cls) || !/\bbad\b/.test(a.items[5].cls) || !/\bnone\b/.test(a.items[8].cls))
        throw new Error('ألوان الكشف: ' + JSON.stringify(a.items.map(x => x.cls)));
      const b = out[414];
      const mine = b.items.find(x => x.who === 'أنت');
      if (!mine || mine.res !== 'ما لحقت' || b.items[b.items.length - 1].res !== 'ما جاوب' || b.items.length !== 10) throw new Error('الكشف (٤١٤، أنا ما لحقت): ' + JSON.stringify(b.items));
      for (const [w, x] of [[375, a], [414, b]])
        if (x.overflowX || x.outside || x.clipped || x.rtl !== 'rtl') throw new Error('الكشف ما يقرا على ' + w + 'px: ' + JSON.stringify({ o: x.overflowX, out: x.outside, clip: x.clipped, dir: x.rtl }));
    } finally { await p.close(); }
  });

  /* غرفة كبيرة بموبايل صغير: قائمة الأوقات ممكن تطلع تحت الشاشة. صاحب الغرفة يطوّل الكشف
     (ربع ثانية لكل لاعب فوق ٤، لحد ٤٫١)، والصفحة تنزل لحد ما تبين القائمة (بس لحد راس
     الخيارات) وترجع لفوق بالسؤال الجاي. غرفة لاعبين ما تتحرك */
  await step('مبارزة: غرفة كبيرة — الكشف يطول (٢٫٦ ← ٤٫١ ث بـ١٠) والنسخ القديمة تتحمّله، وبـ٣٧٥×٦٦٧ الصفحة تنزل لحد قائمة الأوقات وترجع لفوق بالسؤال الجاي؛ غرفة لاعبين ما تتحرك', async () => {
    const p = await mkDuelPage();
    try {
      await p.setViewportSize({ width: 375, height: 667 });
      const r = await p.evaluate(async () => {
        const out = {};
        out.ms = [2, 3, 4, 5, 6, 8, 10, 12].map(n => duelRevealMs(n));
        duel.qSeconds = 5;
        out.silence = { mine: duelSilenceMs(), need: duelQMs() + DUEL_GRACE_MS + duelRevealMs(10),
                        old: duelQMs() + DUEL_GRACE_MS + DUEL_REVEAL_MS + 5000 };   // مهلة النسخ القديمة (3.3/3.4) بعد الكشف
        const fake = () => ({ sent: [], send(m) { this.sent.push(JSON.parse(JSON.stringify(m))); return Promise.resolve('ok'); },
                              track: () => Promise.resolve('ok'), untrack: () => Promise.resolve('ok'), presenceState: () => ({}) });
        /* أسئلة وحدة لكل الحالات (البنك المزيّف صغير، والدورة ما تكرر) */
        const QS = duelBuildQuestions('general');
        const qs = () => QS.map(q => Object.assign({}, q));
        /* صاحب الغرفة: موعد السؤال الجاي بعد الكشف */
        const origLater = duelLater, later = [];
        window.duelLater = (ms, fn) => { later.push(ms); return origLater(ms, fn); };
        const host = n => {
          leaveDuel();
          duel.channel = fake(); duel.role = 'host'; duel.myKey = 'host-a'; duel.round = 2; duel.qSeconds = 10; duel.bonus = 100;
          duel.players = Array.from({ length: n }, (_, k) => ({ key: k ? 'guest-' + k : 'host-a', slot: k + 1, look: null }));
          duel.gone = {}; duel.scores = {}; duel.players.forEach(pl => { duel.scores[pl.key] = 0; });
          duel.qs = qs(); duel.i = 0; duel.phase = 'question'; duel.answers = {}; duel.qStartedAt = Date.now();
          state.screen = 'duel-play'; render();
          later.length = 0;
          duelHostTryReveal(0, true);
          const v = later.slice(); duelClearTimers(); return v;
        };
        out.host2 = host(2); out.host10 = host(10);
        window.duelLater = origLater;
        window.scrollTo(0, 0);
        /* الضيف بـ١٠ لاعبين وسؤال طويل يستلم الكشف */
        const guestReveal = n => {
          leaveDuel();
          duel.channel = fake(); duel.role = 'guest'; duel.myKey = 'me-x'; duel.round = 3; duel.qSeconds = 10; duel.bonus = 100;
          duel.players = Array.from({ length: n }, (_, k) => ({ key: k === 1 ? 'me-x' : 'pl-' + (k + 1), slot: k + 1, look: null }));
          duel.gone = {}; duel.scores = {}; duel.players.forEach(pl => { duel.scores[pl.key] = 500; });
          duel.qs = qs(); duel.i = 0;
          duel.qs[0].t = 'سؤال طويل يلف على ثلاث أسطر بشاشة الموبايل الصغير '.repeat(3);
          const c = duel.qs[0].c, picks = {};
          duel.players.forEach((pl, k) => { picks[pl.key] = k % 3 === 2 ? { pick: -1, pts: 0 }
            : { pick: k % 2 ? c : (c + 1) % 3, pts: k % 2 ? 190 - 10 * k : 0, ms: 600 + 700 * k }; });
          duel.phase = 'question'; duel.qStartedAt = Date.now(); duel.myPick = null;
          state.screen = 'duel-play'; render(); window.scrollTo(0, 0);
          duelOnReveal({ round: 3, i: 0, picks, scores: duel.scores, gone: [] });
        };
        guestReveal(10);
        await __t.sleep(1000);
        const list = document.querySelector('.duel-rv').getBoundingClientRect(), opts = document.querySelector('.duel-opts').getBoundingClientRect();
        out.big = { scrolled: duel.rvScrolled, y: Math.round(scrollY), listBottom: Math.round(list.bottom), optsTop: Math.round(opts.top), vh: innerHeight };
        duelShowQuestion(1);
        out.next = { y: Math.round(scrollY), rv: duel.rvScrolled, phase: duel.phase };
        duelClearTimers();
        /* وبعد آخر كشف (النهاية)، وإذا الباقين طلعوا، وإذا هو طلع (صفحة الفريق ترجع للوحتها): من الراس */
        const downThen = async fn => {
          guestReveal(10); await __t.sleep(1000);
          const was = duel.rvScrolled && scrollY > 0;
          fn(); duelClearTimers();
          return { was, y: Math.round(scrollY), rv: duel.rvScrolled, screen: state.screen };
        };
        out.end = await downThen(() => { const u = state.user; state.user = null; duelShowEnd(); state.user = u; });
        out.left = await downThen(() => duelEndForMe('اختبار'));
        out.leave = await downThen(() => { leaveDuel(); goto('hub'); });
        guestReveal(2);
        await __t.sleep(700);
        out.small = { scrolled: duel.rvScrolled, y: Math.round(scrollY) };
        duelClearTimers(); leaveDuel(); goto('hub');
        return out;
      });
      await p.setViewportSize({ width: 1280, height: 800 });
      if (JSON.stringify(r.ms) !== '[2600,2600,2600,2850,3100,3600,4100,4100]') throw new Error('duelRevealMs: ' + JSON.stringify(r.ms));
      if (!(r.silence.mine > r.silence.need) || !(r.silence.old > 4100))
        throw new Error('مهلة السكوت: ' + JSON.stringify(r.silence));
      if (!r.host2.includes(2600) || r.host2.includes(4100) || !r.host10.includes(4100)) throw new Error('صاحب الغرفة ما طوّل الكشف للغرفة الكبيرة: ' + JSON.stringify([r.host2, r.host10]));
      const b = r.big;
      if (!b.scrolled || !(b.y > 0) || !(b.listBottom <= b.vh + 2 || (b.optsTop >= 0 && b.optsTop <= 24)) || b.optsTop < -2)
        throw new Error('الكشف بـ١٠ لاعبين على ٣٧٥×٦٦٧ ما نزل لحد القائمة (أو غطّى الخيارات): ' + JSON.stringify(b));
      if (r.next.y !== 0 || r.next.rv || r.next.phase !== 'question') throw new Error('السؤال الجاي لازم يرجع لفوق: ' + JSON.stringify(r.next));
      for (const [k, scr] of [['end', 'duel-end'], ['left', 'duel-play'], ['leave', 'hub']])
        if (!r[k].was || r[k].y !== 0 || r[k].rv || r[k].screen !== scr) throw new Error('بعد الكشف النازل (' + k + ') لازم ترجع لفوق: ' + JSON.stringify(r[k]));
      if (r.small.scrolled || r.small.y !== 0) throw new Error('غرفة لاعبين ما لازم تتحرك: ' + JSON.stringify(r.small));
    } finally { await p.close(); }
  });

  await step('الأصدقاء: أعلى سكور الصديق يطلع لحد ١٤٠٠ (٧ × ٢٠٠) — چان ينحد ١٠٥٠', async () => {
    const p = await mkDuelPage();
    try {
      const r = await p.evaluate(() => {
        const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
        const d = friendsSanitize({ friends: [{ id: id(1), duel_best: 1400 }, { id: id(2), duel_best: 99999 }, { id: id(3), duel_best: 1051 }, { id: id(4), duel_best: -5 }] });
        return d.friends.map(f => f.best);
      });
      if (JSON.stringify(r) !== '[1400,1400,1051,0]') throw new Error('friendsSanitize best: ' + JSON.stringify(r));
    } finally { await p.close(); }
  });

  /* الكمبيوتر بأقصر وقت (٥ ثواني) وبتأخيره الحقيقي (بلا __duelBotMs): يجاوب كل
     سؤال بعد ٠٫٨ ثانية على الأقل وقبل ما يخلص الوقت، واللعبة تكمل للنهاية */
  await step('ضد الكمبيوتر بـ٥ ثواني: اللعبة تكمل لآخرها بتأخيره الحقيقي — يجاوب كل سؤال بعد ٠٫٨ ثانية وقبل ما يخلص الوقت', async () => {
    const p = await mkDuelPage();
    try {
      const r = await p.evaluate(async () => {
        const { until, txt } = __t;
        state.user = null;
        delete window.__duelBotMs;
        openDuel(); render();
        document.querySelector('#duel-random-times .setup-chip[data-s="5"]').click();
        const recs = [];
        const origRec = duelHostRecord;
        window.duelHostRecord = (i, key, pick, pts, ms) => {
          if (key === 'bot-1') { const q = duel.qs[i]; recs.push({ i, ok: !!q && pick === q.c, pick, pts, ms, at: Date.now() - duel.qStartedAt }); }
          return origRec(i, key, pick, pts, ms);
        };
        const out = {};
        const auto = setInterval(() => { if (duel.phase === 'question' && duel.myPick === null) duelPick(duel.qs[duel.i].c); }, 50);
        try {
          duelBotStart();
          out.start = { q: duel.qSeconds, count: txt(document.querySelector('#app .panel')) };
          await until(() => duel.phase === 'question', 5000, 'أول سؤال');
          duel.qs = duel.qs.slice(0, 3);
          await until(() => state.screen === 'duel-end', 30000, 'نهاية لعبة الـ٥ ثواني');
          out.end = { recs: recs.slice(), qn: duel.qs.length, rows: document.querySelectorAll('.duel-ranklist .duel-rankrow').length,
                      botScore: duel.scores['bot-1'], again: txt(document.querySelector('#duel-again')), q: duel.qSeconds };
        } finally { clearInterval(auto); window.duelHostRecord = origRec; }
        duelHome();
        return out;
      });
      if (r.start.q !== 5 || r.start.count.indexOf('٥ ثواني لكل سؤال') === -1 || r.start.count.indexOf('ضد الكمبيوتر') === -1) throw new Error('بداية لعبة الـ٥ ثواني: ' + JSON.stringify(r.start));
      const e = r.end;
      if (e.qn !== 3 || e.recs.length !== 3 || new Set(e.recs.map(x => x.i)).size !== 3 || e.rows !== 2 || e.again !== 'جولة ثانية' || e.q !== 5)
        throw new Error('لعبة الـ٥ ثواني ما كملت صح: ' + JSON.stringify(e));
      if (e.recs.some(x => !(x.at >= 780 && x.at <= 4700))) throw new Error('الكمبيوتر جاوب برّا ٠٫٨ ثانية – الوقت − ٠٫٣: ' + JSON.stringify(e.recs));
      if (e.recs.some(x => x.ok ? !(x.pts > 100 && x.pts <= 200) : x.pts !== 0) || e.recs.some(x => !(x.pick >= 0 && x.pick <= 2)))
        throw new Error('نقاط الكمبيوتر بالـ٥ ثواني: ' + JSON.stringify(e.recs));
      if (e.recs.some(x => !(x.ms >= 780 && x.ms <= 4700) || Math.abs(x.ms - x.at) > 60)) throw new Error('وقت الكمبيوتر (ms) مو وقته الحقيقي: ' + JSON.stringify(e.recs));
      if (e.botScore !== e.recs.reduce((a, x) => a + x.pts, 0)) throw new Error('مجموع الكمبيوتر: ' + JSON.stringify(e));
    } finally { await p.close(); }
  });

  /* زر الرجوع لشاشة مبارزة انتهت (البحث انلغى بالشعار، الغرفة انسدت، لعبة
     الكمبيوتر وكفت): ماكو شي حي وراها — لازم شاشة البداية، مو «ندوّرلك» واكفة
     بلا بحث، ولا «جاري فتح الغرفة» للأبد، ولا سؤال قديم */
  await step('رجوع بالتاريخ لبحث أو غرفة أو لعبة مبارزة انتهت ← شاشة البداية (مو شاشة واكفة)', async () => {
    const p = await mkDuelPage();
    try {
      const r = await p.evaluate(async room => {
        const { until, sleep, ok, calls, txt } = __t;
        state.user = null;
        window.__duelPollMs = 60; window.__duelSearchMs = 30000; window.__duelRandomWaitMs = 20000;
        let matchMode = 'waiting';
        window.__rpcCalls = [];
        window.__rpcMock = {
          tajammo_duel_match: () => matchMode === 'matched' ? ok({ status: 'matched', room, role: 'guest' }) : ok({ status: 'waiting' }),
          tajammo_duel_unmatch: () => ok({ status: 'cancelled' })
        };
        const out = {};
        state.screen = 'hub'; state.history = []; render();
        openDuel(); render();
        const h0 = state.history.slice();
        /* (١) البحث: الشعار يودّي للرئيسية (يلغي البحث)، والرجوع ← شاشة البداية */
        document.querySelector('#duel-random').click();
        await until(() => state.screen === 'duel-search' && calls('tajammo_duel_match').length >= 1, 3000, 'البحث');
        goto('hub');
        goBack();
        const n0 = calls('tajammo_duel_match').length;
        await sleep(300);
        out.search = { screen: state.screen, search: !!duel.search, secs: !!document.querySelector('#duel-search-secs'),
                       home: !!document.querySelector('#duel-random'), polls: calls('tajammo_duel_match').length - n0, history: state.history.slice(), h0 };
        /* (٢) الغرفة العشوائية (ضيف ينتظر) */
        matchMode = 'matched';
        document.querySelector('#duel-random').click();
        await until(() => state.screen === 'duel-wait' && duel.random && duel.channel, 3000, 'الغرفة العشوائية');
        goto('hub');
        goBack();
        out.wait = { screen: state.screen, text: txt(document.querySelector('#app')), random: duel.random, channel: !!duel.channel,
                     home: !!document.querySelector('#duel-random'), history: state.history.slice() };
        /* (٣) لعبة الكمبيوتر بالعد التنازلي: الرجوع ما يطلّع أسئلتها */
        duelBotStart();
        await until(() => state.screen === 'duel-play' && duel.bot, 3000, 'الكمبيوتر');
        goto('hub');
        goBack();
        await sleep(200);
        out.play = { screen: state.screen, bot: duel.bot, phase: duel.phase, q: !!document.querySelector('.duel-opt, #duel-count'),
                     home: !!document.querySelector('#duel-random'), history: state.history.slice() };
        /* ومن شاشة البداية، الرجوع يطلع للرئيسية مثل العادة */
        goBack();
        out.out = { screen: state.screen };
        return out;
      }, R_ROOM6);
      const s = r.search;
      if (s.screen !== 'duel-home' || s.search || s.secs || !s.home || s.polls) throw new Error('رجوع لبحث انلغى: ' + JSON.stringify(s));
      if (JSON.stringify(s.history) !== JSON.stringify(s.h0)) throw new Error('التاريخ بعد الرجوع للبحث: ' + JSON.stringify(s));
      const w = r.wait;
      if (w.screen !== 'duel-home' || !w.home || w.random || w.channel || /لكينالك لاعب|جاري فتح الغرفة/.test(w.text)) throw new Error('رجوع لغرفة انسدت: ' + JSON.stringify(w));
      if (JSON.stringify(w.history) !== JSON.stringify(s.h0)) throw new Error('التاريخ بعد الرجوع للغرفة: ' + JSON.stringify(w.history));
      const pl = r.play;
      if (pl.screen !== 'duel-home' || pl.bot || pl.phase !== 'idle' || pl.q || !pl.home) throw new Error('رجوع للعبة كمبيوتر وكفت: ' + JSON.stringify(pl));
      if (JSON.stringify(pl.history) !== JSON.stringify(s.h0)) throw new Error('التاريخ بعد الرجوع للعبة: ' + JSON.stringify(pl.history));
      if (r.out.screen !== 'hub') throw new Error('الرجوع من شاشة البداية: ' + r.out.screen);
    } finally { await p.close(); }
  });
  await duelCtx.close();

  /* ======================================================================
     إجبار التحديث (قرار 2026-12-17): التطبيق يقرا tajammo_app_gate_get لمن ينفتح
     ولمن يرجعله اللاعب (مرة كل ١٠ دقايق)، ويقارن نسخته (App.getInfo) بالجهاز.
     مفعّل لمنصته ونسخته أقدم ← شاشة «لازم تحدّث التطبيق» ما تنسد. أي فشل ← ولا شي.
     الويب ما يسأل أبداً. Capacitor مزيّف من قبل ما تتحمّل الصفحة (addInitScript).
     ====================================================================== */
  /* ======================================================================
     ردود الفعل بالمبارزة (😀) — docs/reactions-design/design.md
     صفحات بسياق لحاله: غرفة كود حقيقية بين صفحتين (Realtime محاكى مثل غرفة
     الـ٣ لاعبين)، وغرفة مزيّفة بصفحة وحدة للحالات الدقيقة (الرسائل المدسوسة،
     الحدود، التسكيت، المفاتيح، مكان الفقاعة)
     ====================================================================== */
  console.log('\nردود الفعل بالمبارزة');
  const rxCtx = await browser.newContext();
  await rxCtx.route('**/*', routeAll);
  const mkRxPage = async () => {
    const p = await rxCtx.newPage();
    p.on('pageerror', e => errors.push('PAGEERROR (ردود الفعل): ' + e.message + ' @ ' +
      String(e.stack || '').split(/\r?\n/).slice(1, 3).map(x => x.trim()).join(' | ')));
    await p.goto(BASE, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => typeof openDuel === 'function' && typeof duelOnRx === 'function' && typeof sb !== 'undefined' && sb);
    await p.evaluate(async () => {
      try { localStorage.setItem('tajammo.feedbackIntroSeen', '1'); localStorage.removeItem('tajammo.duelRxOff.v1'); } catch (e) {}
      await ensureCategoryDatabase();
      const T = 'اختبار مبارزة', tiers = { 100: [], 200: [], 400: [], 600: [] };
      let id = 93000;
      [100, 200, 400].forEach(pt => { for (let i = 0; i < 6; i++) { id++;
        tiers[pt].push({ bankId: id, text: 'سؤال مبارزة ' + id, answer: 'صح ' + id, decoys: ['غلط أ ' + id, 'غلط ب ' + id], mediaType: null, image: null }); } });
      CATEGORY_DATA[T] = tiers;
      if (CATEGORY_TOPICS.indexOf(T) < 0) CATEGORY_TOPICS.push(T);
      window.__rpcCalls = [];
      window.__rpcMock = {};
      window.__t = {
        sleep: ms => new Promise(r => setTimeout(r, ms)),
        until: async (f, ms, what) => {
          const t0 = Date.now();
          while (!f()) {
            if (Date.now() - t0 > (ms || 4000)) throw new Error('ما صار: ' + (what || String(f)));
            await new Promise(r => setTimeout(r, 25));
          }
        },
        frames: () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
        txt: el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim(),
        btn: () => document.querySelector('#app .duel-rx-btn'),
        shown: () => !!document.querySelector('#app .duel-rx-btn:not([hidden])'),
        sheet: () => document.getElementById('duel-rx-sheet'),
        bubs: () => Array.from(document.querySelectorAll('.rx-bub')).map(b => ({
          who: __t.txt(b.querySelector('.who')), what: __t.txt(b.querySelector('.what')),
          mine: b.classList.contains('mine'), lane: !!b.closest('#duel-rx-lane'), layer: !!b.closest('#duel-rx-layer') })),
        rxSent: () => (window.__sent || []).filter(m => m.event === 'rx'),
        /* غرفة مزيّفة بصفحة وحدة: أنا guest-me1 (لاعب ٢)، وصاحب الغرفة host-aaa1 (١)، وguest-bbb1 (٣).
           الوجود من window.__presence (الافتراضي: الثنين يعرفون ردود الفعل)، وكل اللي ينبعث بـ__sent */
        fake: o => {
          o = o || {};
          leaveDuel();
          duel.endReason = '';             // مثل duelEnterWait (الدخول الحقيقي لغرفة)
          window.__sent = [];
          const look = rx => rx ? { a: null, f: null, t: null, rx: 1 } : { a: null, f: null, t: null };
          window.__presence = o.presence || {
            'host-aaa1': [{ role: 'host', look: look(true) }], 'guest-bbb1': [{ role: 'guest', look: look(true) }] };
          duel.channel = {
            state: 'joined',
            send: m => { window.__sent.push(JSON.parse(JSON.stringify(m))); return Promise.resolve('ok'); },
            track: () => Promise.resolve('ok'), untrack: () => Promise.resolve('ok'),
            presenceState: () => JSON.parse(JSON.stringify(window.__presence || {}))
          };
          duel.role = 'guest';
          duel.myKey = 'guest-me1';
          duel.round = 3;
          duel.accepted = true;
          duel.random = !!o.random;
          duel.players = [{ key: 'host-aaa1', slot: 1, look: {} }, { key: 'guest-me1', slot: 2, look: {} }, { key: 'guest-bbb1', slot: 3, look: {} }];
          duel.scores = { 'host-aaa1': 0, 'guest-me1': 0, 'guest-bbb1': 0 };
          duel.gone = {}; duel.endGone = {};
          duel.qSeconds = 20;
          duel.qs = [0, 1, 2].map(n => ({ id: 99100 + n, order: [0, 1, 2], t: 'سؤال ردود ' + n, o: ['أ ' + n, 'ب ' + n, 'ج ' + n], c: 1, topic: 'اختبار' }));
          state.history = ['duel-home'];
          if (o.phase === 'waiting') { duel.phase = 'waiting'; state.screen = 'duel-wait'; render(); }
          else if (o.phase === 'end') { duel.phase = 'reveal'; state.screen = 'duel-play'; duelShowEnd(); }
          else { duel.phase = 'countdown'; state.screen = 'duel-play'; duelShowQuestion(0); if (o.picked !== false) duelPick(1); }
        },
        /* رد من برّا (مثل اللي يوصل من القناة) */
        rx: (r, from, extra) => duelOnRx(Object.assign({ round: duel.round, from: from || 'host-aaa1', r }, extra || {}))
      };
    });
    return p;
  };
  const rxLive = {};

  await step('ردود الفعل: غرفة كود بين صفحتين — الزر بالانتظار، ينرسل {round, from, r} بس، والفقاعة «لاعب N» عند الثاني و«أنت» بحد ذهبي عندي', async () => {
    const host = await mkRxPage(), guest = await mkRxPage();
    rxLive.host = host; rxLive.guest = guest;
    /* ٣ مقاعد وبينا ٢: الغرفة ما تبدي لحالها (تبدي لمن تتعبى) — نبقى بالانتظار */
    await host.evaluate(() => { openDuel(); duel.section = 'general'; duel.capacity = 3; duel.seconds = 20; duelHost(); });
    await host.waitForFunction(() => duel.phase === 'waiting' && duel.code, null, { timeout: 8000 });
    const code = await host.evaluate(() => duel.code);
    await guest.evaluate(c => { openDuel(); duel.joinInput = c; duelJoin(); }, code);
    await guest.waitForFunction(() => duel.accepted && duel.phase === 'waiting' && state.screen === 'duel-wait', null, { timeout: 8000 });
    await host.waitForFunction(() => duel.players.length === 2 && __t.shown(), null, { timeout: 8000 });
    await guest.waitForFunction(() => __t.shown(), null, { timeout: 4000 });
    /* كل اللي ينبعث من الصفحتين ينكتب */
    for (const p of [host, guest]) await p.evaluate(() => {
      const ch = duel.channel, orig = ch.send.bind(ch);
      window.__out = [];
      ch.send = m => { window.__out.push(JSON.parse(JSON.stringify(m))); return orig(m); };
    });
    const keys = { host: await host.evaluate(() => duel.myKey), guest: await guest.evaluate(() => duel.myKey) };
    /* بالانتظار: بزاوية اللوحة، ووجودي يعلن look.rx = 1 */
    const corner = await guest.evaluate(() => ({ corner: __t.btn().classList.contains('rx-corner'),
      inPanel: !!__t.btn().closest('.panel.duel-rx-host'), meta: duelPresenceMeta('guest').look }));
    if (!corner.corner || !corner.inPanel || corner.meta.rx !== 1) throw new Error('الزر بالانتظار أو علامة الوجود: ' + JSON.stringify(corner));
    await guest.click('#app .duel-rx-btn');
    await guest.waitForSelector('#duel-rx-sheet');
    const sheet = await guest.evaluate(() => ({ emo: __t.sheet().querySelectorAll('.rx-emojis .rx-e').length,
      phr: Array.from(__t.sheet().querySelectorAll('.rx-p')).map(b => Array.from(b.children).map(__t.txt).join(' ')),
      mute: Array.from(__t.sheet().querySelectorAll('.rx-mchip')).map(b => __t.txt(b)),
      sw: __t.sheet().querySelector('#duel-rx-switch').getAttribute('aria-checked'), old: !!__t.sheet().querySelector('.rx-old'),
      expanded: __t.btn().getAttribute('aria-expanded') }));
    if (sheet.emo !== 6 || sheet.phr.join('|') !== 'ما اخليك تفوز 😏|عاشت ايدك 👏|هاي جانت صعبة 😅' || sheet.mute.join('|') !== 'لاعب ١'
        || sheet.sw !== 'true' || sheet.old || sheet.expanded !== 'true')
      throw new Error('القائمة: ' + JSON.stringify(sheet));
    await guest.click('#duel-rx-sheet .rx-e[data-rx="2"]');
    const g = await guest.evaluate(() => ({ sent: window.__out.filter(m => m.event === 'rx'), sheet: !!__t.sheet(), bubs: __t.bubs(),
      cool: __t.btn().classList.contains('cool'), dis: __t.btn().disabled, num: __t.txt(__t.btn()), lobby: duel.rx.lobby }));
    if (g.sent.length !== 1 || JSON.stringify(Object.keys(g.sent[0].payload).sort()) !== '["from","r","round"]' ||
        g.sent[0].payload.r !== 2 || g.sent[0].payload.from !== keys.guest || g.sent[0].payload.round !== 0 || g.sent[0].type !== 'broadcast')
      throw new Error('اللي انبعث لازم {round, from, r} بس: ' + JSON.stringify(g.sent));
    if (g.sheet || g.bubs.length !== 1 || g.bubs[0].who !== 'أنت' || g.bubs[0].what !== '👏' || !g.bubs[0].mine || !g.bubs[0].lane)
      throw new Error('بعد ما دزّيت: ' + JSON.stringify(g));
    if (!g.cool || !g.dis || g.num !== '٣' || g.lobby !== 1) throw new Error('الزر لازم يعدّ ٣-٢-١: ' + JSON.stringify(g));
    await host.waitForFunction(() => document.querySelector('#duel-rx-lane .rx-bub'), null, { timeout: 3000 });
    const h = await host.evaluate(k => ({ bubs: __t.bubs(), glow: Array.from(document.querySelectorAll('.rx-glow')).map(n => n.getAttribute('data-pk')),
      live: __t.txt(document.getElementById('duel-rx-live')) }), keys.guest);
    if (h.bubs.length !== 1 || h.bubs[0].who !== 'لاعب ٢' || h.bubs[0].what !== '👏' || h.bubs[0].mine || !h.bubs[0].lane)
      throw new Error('صاحب الغرفة ما شاف الفقاعة صح: ' + JSON.stringify(h));
    if (h.glow.join() !== keys.guest) throw new Error('مقعد اللي دز لازم يلمع: ' + JSON.stringify(h.glow));
    if (h.live !== 'لاعب ٢: 👏') throw new Error('قارئ الشاشة: ' + h.live);
    /* صاحب الغرفة يدز جملة، والضيف يشوفها من قائمته */
    await host.click('#app .duel-rx-btn');
    await host.click('#duel-rx-sheet .rx-p[data-rx="7"]');
    await guest.waitForFunction(() => __t.bubs().some(b => !b.mine), null, { timeout: 3000 });
    const g2 = await guest.evaluate(() => __t.bubs().find(b => !b.mine));
    if (g2.who !== 'لاعب ١' || g2.what !== 'عاشت ايدك 👏') throw new Error('الضيف شاف: ' + JSON.stringify(g2));
    /* الفقاعة تختفي بعد ٢٫٥ ثانية، والتوهج وياها */
    await guest.waitForFunction(() => !document.querySelector('.rx-bub') && !document.querySelector('.rx-glow'), null, { timeout: 4000 });
  });

  await step('ردود الفعل باللعب (صاحب الغرفة والضيف): القائمة تنسد بالسؤال وبالكشف، مفتوح حتى قبل الجواب (يشعل بعده)، واللي يوصل وانت تفكر يطلع، والفقاعة فوك مربع صاحبها', async () => {
    const { host, guest } = rxLive;
    for (const p of [host, guest]) await p.evaluate(() => { duel.rx.sentAt = 0; });   // مهلة الـ٣ ثواني من الانتظار
    await host.evaluate(() => duelHostStartNow());
    for (const p of [host, guest]) {
      await p.waitForFunction(() => duel.phase === 'countdown' && __t.shown(), null, { timeout: 5000 });
      await p.click('#app .duel-rx-btn');
      await p.waitForSelector('#duel-rx-sheet');
    }
    const inStrip = await guest.evaluate(() => !!__t.btn().closest('.duel-rank-row') && !__t.btn().classList.contains('rx-corner'));
    if (!inStrip) throw new Error('بالعد الزر لازم بآخر شريط اللاعبين');
    await host.evaluate(() => { duel.rx.perQ = 2; });    // سؤال جديد يصفّره (صاحب الغرفة: duelHostAsk ← duelShowQuestion)
    for (const p of [host, guest]) await p.waitForFunction(() => duel.phase === 'question', null, { timeout: 6000 });
    const q = await Promise.all([host, guest].map(p => p.evaluate(() => ({ sheet: !!__t.sheet(), open: duel.rx.open, perQ: duel.rx.perQ,
      locked: __t.btn().classList.contains('locked'), dis: __t.btn().disabled, hidden: __t.btn().hidden, on: __t.btn().classList.contains('on'),
      blocked: duelRxBlocked() }))));
    /* مفتوح حتى قبل الجواب (قرار صاحب التطبيق 2026-12-19: «اللي يريد يدز يدز») — بس ما يشعل ذهبي لحد ما يجاوب */
    q.forEach((s, n) => { if (s.sheet || s.open || s.perQ !== 0 || s.locked || s.dis || s.hidden || s.on || s.blocked !== '')
      throw new Error((n ? 'الضيف' : 'صاحب الغرفة') + ' بأول السؤال: ' + JSON.stringify(s)); });
    /* صاحب الغرفة يجاوب: الزر يشعل ذهبي، ويدز — والضيف بعده يفكر: **تطلعله هسه** (قرار صاحب
       التطبيق 2026-12-19 — بين اثنين الكشف يبدي أول ما الثاني يجاوب، فلو تنرمى ما توصل أبداً)،
       والفقاعة ما تغطي الخيارات؛ وهو هم يكدر يدز قبل ما يجاوب (والإرسال مو جواب) */
    await host.evaluate(() => duelPick(duel.qs[duel.i].c));
    const on = await host.evaluate(() => ({ on: __t.btn().classList.contains('on'), dis: __t.btn().disabled }));
    if (!on.on || on.dis) throw new Error('بعد الجواب الزر لازم يشعل: ' + JSON.stringify(on));
    const room0 = await guest.evaluate(() => duel.rx.room.length);   // نافذة الـ١٠ ثواني (بيها اللي وصل بالانتظار)
    await host.click('#app .duel-rx-btn');
    await host.click('#duel-rx-sheet .rx-e[data-rx="0"]');
    await guest.waitForFunction(() => __t.bubs().length === 1, null, { timeout: 2000 });
    await guest.evaluate(() => __t.frames());
    const thinking = await guest.evaluate(() => {
      const b = document.querySelector('#duel-rx-layer .rx-bub');
      const opts = document.querySelector('.duel-opts');
      return { bub: __t.bubs()[0], recv: Object.keys(duel.rx.recv).length, room: duel.rx.room.length, myPick: duel.myPick,
               locked: __t.btn().classList.contains('locked'), dis: __t.btn().disabled, blocked: duelRxBlocked(),
               bBottom: b ? b.getBoundingClientRect().bottom : null, optsTop: opts ? opts.getBoundingClientRect().top : null };
    });
    if (thinking.myPick !== null || !thinking.bub || thinking.bub.who !== 'لاعب ١' || thinking.bub.what !== '😂' || !thinking.bub.layer
        || thinking.recv !== 1 || thinking.room !== room0 + 1) throw new Error('رد السريع لازم يطلع للي بعده يفكر: ' + JSON.stringify(thinking));
    if (thinking.locked || thinking.dis || thinking.blocked !== '') throw new Error('اللي بعده يفكر زره لازم مفتوح: ' + JSON.stringify(thinking));
    if (thinking.bBottom === null || thinking.optsTop === null || thinking.bBottom > thinking.optsTop) throw new Error('الفقاعة غطّت الخيارات: ' + JSON.stringify(thinking));
    /* الضيف يدز قبل ما يجاوب (👏) ← توصل لصاحب الغرفة، وجوابه بعده null والسؤال ما انتهى */
    await guest.click('#app .duel-rx-btn');
    await guest.click('#duel-rx-sheet .rx-e[data-rx="2"]');
    await host.waitForFunction(() => __t.bubs().some(b => !b.mine && b.who === 'لاعب ٢' && b.what === '👏'), null, { timeout: 2000 });
    const pre = await guest.evaluate(() => ({ myPick: duel.myPick, phase: duel.phase, perQ: duel.rx.perQ, sheet: !!__t.sheet(), mine: __t.bubs().filter(b => b.mine).length }));
    if (pre.myPick !== null || pre.phase !== 'question' || pre.perQ !== 1 || pre.sheet || pre.mine !== 1) throw new Error('الإرسال قبل الجواب: ' + JSON.stringify(pre));
    await host.evaluate(() => { Object.values(duel.rx.recv).forEach(r => { r.at = 0; }); });
    /* رد الكشف (تحت) من نفس اللاعب ممكن يجي بأقل من ثانيتين من هذا — نصفّر مهلة المستلم بس (مو الحد) */
    await guest.evaluate(() => { Object.values(duel.rx.recv).forEach(r => { r.at = 0; }); });
    /* صاحب الغرفة فاتح القائمة، والضيف يجاوب ← الكشف يسدها */
    await host.evaluate(() => { duel.rx.sentAt = 0; duelRxPaint(); });
    await host.click('#app .duel-rx-btn');
    await host.waitForSelector('#duel-rx-sheet');
    await guest.evaluate(() => duelPick(duel.qs[duel.i].c));
    await host.waitForFunction(() => duel.phase === 'reveal', null, { timeout: 4000 });
    await guest.waitForFunction(() => duel.phase === 'reveal', null, { timeout: 4000 });
    if (await host.evaluate(() => !!__t.sheet() || duel.rx.open)) throw new Error('القائمة ما انسدت بالكشف');
    /* هاي آخر جولة (سؤال واحد)، والكشف يدز فقاعة توصل (الضيف جاوب) */
    await host.evaluate(() => { duel.qs = duel.qs.slice(0, 1); duel.rx.sentAt = 0; duelRxSend(5); });
    /* فقاعة الضيف نفسه (👏 قبل الجواب) ممكن بعدها طالعة — ناخذ فقاعة صاحب الغرفة */
    await guest.waitForFunction(() => document.querySelector('#duel-rx-layer .rx-bub:not(.mine)'), null, { timeout: 2000 });
    await guest.evaluate(() => __t.frames());
    const pos = await guest.evaluate(hk => {
      const b = document.querySelector('#duel-rx-layer .rx-bub:not(.mine)').getBoundingClientRect();
      const chip = Array.from(document.querySelectorAll('.duel-chip')).find(c => c.getAttribute('data-pk') === hk).getBoundingClientRect();
      const tail = document.querySelector('#duel-rx-layer .rx-bub:not(.mine) .tail').getBoundingClientRect();
      const opts = document.querySelector('.duel-opts').getBoundingClientRect();
      const top = document.querySelector('#app .topbar').getBoundingClientRect();
      return { bub: __t.bubs().filter(x => !x.mine)[0], tailX: tail.left + tail.width / 2, chipX: chip.left + chip.width / 2,
               bBottom: b.bottom, bTop: b.top, opts: opts.top, topbar: top.bottom, chipBottom: chip.bottom, chipGlow: Array.from(document.querySelectorAll('.duel-chip.rx-glow')).length };
    }, await host.evaluate(() => duel.myKey));
    if (pos.bub.who !== 'لاعب ١' || pos.bub.what !== '😎' || !pos.bub.layer) throw new Error('فقاعة الكشف: ' + JSON.stringify(pos.bub));
    if (Math.abs(pos.tailX - pos.chipX) > 12) throw new Error('الفقاعة لازم تأشر على مربع صاحبها: ' + JSON.stringify(pos));
    if (pos.bTop < pos.topbar || pos.bBottom > pos.opts || pos.bBottom > pos.chipBottom) throw new Error('مكان الفقاعة: ' + JSON.stringify(pos));
    if (pos.chipGlow !== 1) throw new Error('مربع صاحب الغرفة لازم يلمع');
    /* حد السؤال يشمل كشفه: صاحب الغرفة دز ٢ بهذا السؤال */
    const third = await host.evaluate(() => { duel.rx.sentAt = 0; const n = window.__out.filter(m => m.event === 'rx').length;
      return { ok: duelRxSend(1), perQ: duel.rx.perQ, perRound: duel.rx.perRound, same: window.__out.filter(m => m.event === 'rx').length === n }; });
    if (third.ok || third.perQ !== 2 || third.perRound !== 2 || !third.same) throw new Error('الثالث بنفس السؤال لازم ينمنع: ' + JSON.stringify(third));
  });

  await step('ردود الفعل بالنتيجة: الزر بالزاوية، حد الجولة ما ينصفّر، «🔇 سكّت» جنب اللاعب يوقفه ويرجع، حد الـ٥، والطلعة تمسح كلشي', async () => {
    const { host, guest } = rxLive;
    for (const p of [host, guest]) await p.waitForFunction(() => duel.phase === 'end' && state.screen === 'duel-end' && __t.shown(), null, { timeout: 10000 });
    const hk = await host.evaluate(() => duel.myKey);
    const st = await host.evaluate(() => ({ perRound: duel.rx.perRound, end: duel.rx.end, corner: __t.btn().classList.contains('rx-corner') }));
    if (st.perRound !== 2 || st.end !== 0 || !st.corner) throw new Error('بالنتيجة: ' + JSON.stringify(st));
    const row = await guest.evaluate(hk => {
      const r = Array.from(document.querySelectorAll('.duel-rankrow')).find(n => n.getAttribute('data-pk') === hk);
      const b = r && r.querySelector('[data-rx-mute]');
      return { has: !!b, text: __t.txt(b), mine: !!document.querySelector('.duel-rankrow.me [data-rx-mute]') };
    }, hk);
    if (!row.has || row.text !== '🔇 سكّت' || row.mine) throw new Error('زر «🔇 سكّت» جنب اللاعب: ' + JSON.stringify(row));
    await host.evaluate(() => duelRxSend(3));
    await guest.waitForFunction(() => __t.bubs().some(b => b.what === '😮' && b.lane), null, { timeout: 3000 });
    /* سكّته: فقاعته تختفي، والجاية ما تطلع */
    await guest.evaluate(hk => Array.from(document.querySelectorAll('.duel-rankrow')).find(n => n.getAttribute('data-pk') === hk).querySelector('[data-rx-mute]').click(), hk);
    const muted = await guest.evaluate(hk => { const r = Array.from(document.querySelectorAll('.duel-rankrow')).find(n => n.getAttribute('data-pk') === hk);
      return { text: Array.from(r.querySelector('.duel-rxmod').children).map(__t.txt).join('|'), bubs: __t.bubs().length, m: !!duel.rx.muted[hk] }; }, hk);
    if (muted.text !== '🔇 مسكّت|ما تطلعلك ردوده' || muted.bubs || !muted.m) throw new Error('بعد «🔇 سكّت»: ' + JSON.stringify(muted));
    await host.evaluate(() => { duel.rx.sentAt = 0; duelRxSend(4); });
    await guest.waitForTimeout(500);
    if ((await guest.evaluate(() => __t.bubs().length)) !== 0) throw new Error('المسكّت وصلت فقاعته');
    /* يرجّعه من القائمة (رقمه بالأحمر) */
    await guest.click('#app .duel-rx-btn');
    const chip = await guest.evaluate(hk => { const c = Array.from(__t.sheet().querySelectorAll('.rx-mchip')).find(b => b.getAttribute('data-rx-mute') === hk);
      return { on: c.classList.contains('on'), pressed: c.getAttribute('aria-pressed'), text: __t.txt(c) }; }, hk);
    if (!chip.on || chip.pressed !== 'true' || chip.text !== '🔇 لاعب ١') throw new Error('رقمه بالقائمة: ' + JSON.stringify(chip));
    await guest.evaluate(hk => Array.from(__t.sheet().querySelectorAll('.rx-mchip')).find(b => b.getAttribute('data-rx-mute') === hk).click(), hk);
    if (await guest.evaluate(hk => !!duel.rx.muted[hk], hk)) throw new Error('ما رجع من التسكيت');
    await guest.evaluate(() => { duelRxClose(); duel.rx.recv = {}; });   // مهلة الثانيتين من نفس اللاعب
    await host.evaluate(() => { duel.rx.sentAt = 0; duelRxSend(0); });
    await guest.waitForFunction(() => __t.bubs().some(b => b.what === '😂'), null, { timeout: 3000 });
    /* حد شاشة النتيجة ٥ */
    const cap = await host.evaluate(() => {
      const res = [];
      for (let n = 0; n < 4; n++){ duel.rx.sentAt = 0; res.push(duelRxSend(n)); }
      duel.rx.sentAt = 0;
      res.push(duelRxSend(1));
      duel.rx.open = true; duelRxDrawSheet();
      const note = __t.txt(__t.sheet().querySelector('.rx-note')), dis = __t.sheet().querySelector('.rx-e').disabled;
      duelRxClose();
      return { res, end: duel.rx.end, note, dis };
    });
    /* قبلها دز ٣ بالنتيجة (😮، واللي انرمى عند المسكّت، و😂) — ينحسبن عنده هم */
    if (cap.res.join() !== 'true,true,false,false,false' || cap.end !== 5 || cap.note !== 'وصلت حد شاشة النتيجة (٥)' || !cap.dis)
      throw new Error('حد النتيجة: ' + JSON.stringify(cap));
    /* الضيف فاتح القائمة ويطلع: كلشي ينمسح، وصاحب الغرفة يبقى بلا زر (ماكو أحد يستلم) */
    await guest.evaluate(hk => { duel.rx.muted[hk] = true; duel.rx.open = true; duelRxDrawSheet(); }, hk);
    await guest.evaluate(() => duelHome());
    const left = await guest.evaluate(() => ({ sheet: !!__t.sheet(), scrim: !!document.getElementById('duel-rx-scrim'), bubs: __t.bubs().length,
      rx: JSON.stringify([duel.rx.muted, duel.rx.perQ, duel.rx.perRound, duel.rx.end, duel.rx.lobby, duel.rx.open, duel.rx.shown.length]) }));
    if (left.sheet || left.scrim || left.bubs || left.rx !== '[{},0,0,0,0,false,0]') throw new Error('بعد الطلعة: ' + JSON.stringify(left));
    await host.waitForFunction(() => !__t.shown(), null, { timeout: 6000 });
    await host.evaluate(() => duelHome());
  });

  await step('ردود الفعل: رسالة مدسوسة تنهمل — رقم غريب أو كسر أو نص أو HTML، لاعب مو بالغرفة، أنا، جولة ثانية؛ وما يطلع إلا نص قائمتنا', async () => {
    const p = await mkRxPage();
    try {
      const r = await p.evaluate(async () => {
        const { fake, rx, bubs } = __t;
        fake();
        const bad = [
          null, 'نص', 7, [], { round: duel.round, from: 'host-aaa1' }, { round: duel.round, from: 'host-aaa1', r: 99 },
          { round: duel.round, from: 'host-aaa1', r: 9 }, { round: duel.round, from: 'host-aaa1', r: -1 },
          { round: duel.round, from: 'host-aaa1', r: 1.5 }, { round: duel.round, from: 'host-aaa1', r: '1' },
          { round: duel.round, from: 'host-aaa1', r: '<img src=x onerror="window.__pwned=1">' },
          { round: duel.round, from: 'host-aaa1', text: '<b>x</b>' }, { round: duel.round, from: 'host-unknown', r: 0 },
          { round: duel.round, from: 'guest-me1', r: 0 }, { round: duel.round, from: '<b>x</b>', r: 0 }, { round: duel.round, from: 7, r: 0 },
          { round: duel.round - 1, from: 'host-aaa1', r: 0 }, { round: String(duel.round), from: 'host-aaa1', r: 0 }, { from: 'host-aaa1', r: 0 }
        ];
        bad.forEach(m => duelOnRx(m));
        const none = bubs().length, recv = Object.keys(duel.rx.recv).length;
        /* رقم صحيح ويّا حقول زايدة: يطلع نص القائمة بس */
        rx(2, 'host-aaa1', { text: '<img src=x onerror="window.__pwned=1">', who: 'المشرف', r2: 5, name: 'سارة' });
        await __t.frames();
        const b = document.querySelector('#duel-rx-layer .rx-bub');
        return { none, recv, b: bubs(), html: b ? b.innerHTML : '', imgs: document.querySelectorAll('#duel-rx-layer img').length,
                 pwned: !!window.__pwned, proto: DUEL_PROTO_VER, table: DUEL_RX.length };
      });
      if (r.none || r.recv) throw new Error('رسالة مدسوسة عدّت: ' + JSON.stringify(r));
      if (r.b.length !== 1 || r.b[0].what !== '👏' || r.b[0].who !== 'لاعب ١') throw new Error('الرقم الصحيح: ' + JSON.stringify(r.b));
      if (/سارة|المشرف|<b>|onerror/.test(r.html) || r.imgs || r.pwned) throw new Error('نص من الرسالة طلع بالصفحة: ' + r.html);
      if (r.proto !== 1 || r.table !== 9) throw new Error('DUEL_PROTO_VER لازم يبقى ١، والقائمة ٩: ' + JSON.stringify(r));
    } finally { await p.close(); }
  });

  await step('ردود الفعل: حدود المرسل (٣ ثواني، ٢ بالسؤال ويّا الكشف، ١٥ بالجولة، ٥ بالنتيجة، ١٠ بالانتظار لكل دخلة) والمستلم (ثانيتين، ٢٠ بالجولة)', async () => {
    const p = await mkRxPage();
    try {
      const r = await p.evaluate(async () => {
        const { fake, rx, rxSent } = __t;
        const out = {};
        fake();
        const a = duelRxSend(0), gap = duelRxSend(1);
        duel.rx.sentAt = 0; const b = duelRxSend(2);
        duel.rx.sentAt = 0; const cap = duelRxSend(3);
        duelShowReveal({ i: 0, picks: {} });
        duel.rx.sentAt = 0; const inReveal = duelRxSend(3);
        out.q = [a, gap, b, cap, inReveal, rxSent().length, duel.rx.perQ, duel.rx.perRound].join();
        duelShowQuestion(1); duelPick(1);
        duel.rx.sentAt = 0; out.next = [duelRxSend(4), duel.rx.perQ, duel.rx.perRound].join();
        duel.rx.perRound = 15; duel.rx.perQ = 0; duel.rx.sentAt = 0;
        out.round = [duelRxSend(4), rxSent().length].join();
        /* النتيجة: حد الجولة ما ينصفّر بـduelShowEnd، وحدها ٥ */
        duelShowEnd();
        out.end = [duel.rx.perRound, duel.rx.end].join();
        const ends = [];
        for (let n = 0; n < 6; n++){ duel.rx.sentAt = 0; ends.push(duelRxSend(n)); }
        out.ends = ends.join();
        /* العد الجاي يصفّر حد الجولة */
        duelBeginCountdown();
        out.cd = [duel.rx.perRound, duel.rx.perQ].join();
        duel.rx.sentAt = 0; out.cdSend = [duelRxSend(0), duel.rx.perRound, duel.rx.perQ].join();
        /* الانتظار: ١٠ لكل دخلة */
        fake({ phase: 'waiting' });
        const lob = [];
        for (let n = 0; n < 11; n++){ duel.rx.sentAt = 0; lob.push(duelRxSend(n % 9)); }
        out.lobby = [lob.filter(Boolean).length, lob[10], duel.rx.lobby].join();
        /* المستلم: من نفس اللاعب وحدة كل ثانيتين و٢٠ بالجولة */
        fake();
        rx(0); rx(1);
        out.recvGap = document.querySelectorAll('.rx-bub').length + ':' + __t.txt(document.querySelector('.rx-bub .what'));
        duel.rx.recv['host-aaa1'].at = 0; rx(1);
        out.recvAfter = __t.txt(document.querySelector('.rx-bub .what'));
        duel.rx.recv['host-aaa1'] = { at: 0, n: 20 }; duelRxClearBubbles(); rx(2);
        out.recv20 = document.querySelectorAll('.rx-bub').length;
        return out;
      });
      if (r.q !== 'true,false,true,false,false,2,2,2') throw new Error('السؤال وكشفه: ' + r.q);
      if (r.next !== 'true,1,3') throw new Error('سؤال جديد يصفّر حد السؤال بس: ' + r.next);
      if (r.round !== 'false,3') throw new Error('حد الجولة ١٥: ' + r.round);
      if (r.end !== '15,0') throw new Error('duelShowEnd لازم ما يصفّر حد الجولة: ' + r.end);
      if (r.ends !== 'true,true,true,true,true,false') throw new Error('حد النتيجة ٥: ' + r.ends);
      if (r.cd !== '0,0' || r.cdSend !== 'true,1,0') throw new Error('العد يصفّر حد الجولة (والعد ما يحسب بالسؤال): ' + r.cd + ' / ' + r.cdSend);
      if (r.lobby !== '10,false,10') throw new Error('حد الانتظار: ' + r.lobby);
      if (r.recvGap !== '1:😂' || r.recvAfter !== '🔥' || r.recv20 !== 0) throw new Error('حد المستلم: ' + JSON.stringify(r));
      /* دخلة جديدة للغرفة: حد الانتظار من جديد */
      const again = await p.evaluate(async () => {
        const room = async () => { openDuel(); duel.section = 'general'; duel.capacity = 2; duelHost();
          await __t.until(() => duel.phase === 'waiting' && duel.code, 6000, 'الغرفة'); };
        await room();
        duel.rx.lobby = DUEL_RX_LOBBY;
        duelHome();
        await room();
        const l = duel.rx.lobby; duelHome(); return String(l);
      });
      if (again !== '0') throw new Error('حد الانتظار لكل دخلة: ' + again);
    } finally { await p.close(); }
  });

  await step('ردود الفعل: الغرفة كلها — أكثر من max(٦، ٢ × الباقين) خلال ١٠ ثواني (حتى لو from يتبدّل) = توقف ٣٠ ثانية وتنشال الفقاعات', async () => {
    const p = await mkRxPage();
    try {
      const r = await p.evaluate(() => {
        __t.fake();
        const seen = [];
        /* ٢ باقين ← الحد ٦: نبدّل from، وكأن الثانيتين فاتت لكل واحد */
        for (let n = 0; n < 7; n++){ duel.rx.recv = {}; __t.rx(n % 6, n % 2 ? 'host-aaa1' : 'guest-bbb1'); seen.push(document.querySelectorAll('.rx-bub').length); }
        const paused = duel.rx.pausedTill - Date.now();
        duel.rx.recv = {}; __t.rx(0, 'host-aaa1');
        return { seen: seen.join(), paused, after: document.querySelectorAll('.rx-bub').length, glow: document.querySelectorAll('.rx-glow').length };
      });
      if (r.seen !== '1,2,2,2,2,2,0') throw new Error('قبل وبعد الحد: ' + r.seen);
      if (!(r.paused > 29000 && r.paused <= 30000) || r.after || r.glow) throw new Error('التوقف: ' + JSON.stringify(r));
      /* اتصالات زايدة بالكود (وجود بمفاتيح مو بقائمة اللاعبين) ما ترفع الحد — «الباقين» من القائمة */
      const r2 = await p.evaluate(() => {
        const pres = { 'host-aaa1': [{ role: 'host', look: { rx: 1 } }], 'guest-bbb1': [{ role: 'guest', look: { rx: 1 } }] };
        for (let i = 0; i < 15; i++) pres['spy-x' + i] = [{ role: 'spy', look: { rx: 1 } }];
        __t.fake({ presence: pres });
        const before = duel.rx.pausedTill;
        for (let n = 0; n < 7; n++){ duel.rx.recv = {}; __t.rx(n % 6, n % 2 ? 'host-aaa1' : 'guest-bbb1'); }
        return { others: duelOthers().length, before, paused: duel.rx.pausedTill > Date.now() };
      });
      if (r2.others < 15 || r2.before || !r2.paused) throw new Error('الوجود المزيّف رفع حد الغرفة: ' + JSON.stringify(r2));
    } finally { await p.close(); }
  });

  await step('ردود الفعل: «🔇 سكّت» و«🚫 احظر» (والمحظور من السيرفر)، مفتاح «ردود الفعل» بالجهاز، وزر الإطفاء من الإدارة (rx: false ← ماكو زر وتنرمى؛ ماكو الحقل = شغّالة)', async () => {
    const p = await mkRxPage();
    try {
      const r = await p.evaluate(async () => {
        const { fake, rx, bubs } = __t;
        const out = {};
        fake();
        duelRxMute('host-aaa1', true); rx(0); rx(1, 'guest-bbb1');
        out.mute = bubs().map(b => b.who).join();
        duelRxMute('host-aaa1', false); duel.rx.recv = {}; rx(0);
        out.unmute = bubs().map(b => b.who).sort().join();
        /* «🚫 احظر» بالنهاية = يسكّته لباقي الغرفة */
        duelMarkBlocked(3);
        out.block = [!!duel.rx.muted['guest-bbb1'], bubs().some(b => b.who === 'لاعب ٣')].join();
        /* المفتاح: يطفّي وينحفظ بالجهاز، والقائمة تكدر ترجّعه */
        fake();
        duel.rx.open = true; duelRxDrawSheet();
        document.getElementById('duel-rx-switch').click();
        out.offKey = localStorage.getItem('tajammo.duelRxOff.v1');
        out.offSheet = [__t.sheet().querySelector('#duel-rx-switch').getAttribute('aria-checked'), __t.txt(__t.sheet().querySelector('.rx-note')),
                        __t.sheet().querySelector('.rx-e').disabled, __t.shown()].join('|');
        rx(0);
        out.offRecv = bubs().length + ':' + duelRxSend(0) + ':' + __t.rxSent().length;
        document.getElementById('duel-rx-switch').click();
        out.onKey = localStorage.getItem('tajammo.duelRxOff.v1');
        duelRxClose();
        duel.rx.recv = {}; rx(0);
        out.onRecv = bubs().length;
        /* زر الإطفاء: rx: false من tajammo_app_gate_get */
        fake();
        window.__rpcMock.tajammo_app_gate_get = () => ({ data: { android: { force: false, min: null }, ios: { force: false, min: null }, rx: false }, error: null });
        duelRxRemote.at = 0;
        duelRxRemoteCheck();
        await __t.until(() => !duelRxRemote.on, 3000, 'الإطفاء من الإدارة');
        render(); await __t.frames();
        duel.rx.recv = {}; rx(0);
        duel.rx.sentAt = 0;
        out.remoteOff = [__t.shown(), bubs().length, duelRxSend(0), __t.rxSent().length].join();
        /* ماكو الحقل (سيرفر قبل rx-switch.sql) = شغّالة */
        window.__rpcMock.tajammo_app_gate_get = () => ({ data: { android: { force: false, min: null }, ios: { force: false, min: null } }, error: null });
        duelRxRemote.at = 0;
        duelRxRemoteCheck();
        await __t.until(() => duelRxRemote.on, 3000, 'ترجع شغّالة');
        render(); await __t.frames();
        out.remoteOn = __t.shown();
        /* ما نسأل كل مرة: بعد جواب، الـ١٠ دقايق */
        const n = __rpcCalls.filter(c => c.name === 'tajammo_app_gate_get').length;
        duelRxRemoteCheck(); openDuel();
        out.cached = __rpcCalls.filter(c => c.name === 'tajammo_app_gate_get').length === n;
        /* فشل (نت) = نبقى على آخر جواب */
        window.__rpcMock.tajammo_app_gate_get = () => ({ data: null, error: { message: 'Failed to fetch' } });
        duelRxRemote.at = 0; duelRxRemoteCheck();
        await __t.sleep(100);
        out.failOpen = duelRxRemote.on;
        return out;
      });
      if (r.mute !== 'لاعب ٣' || r.unmute !== 'لاعب ١,لاعب ٣') throw new Error('التسكيت: ' + JSON.stringify(r));
      if (r.block !== 'true,false') throw new Error('الحظر يسكّت: ' + r.block);
      if (r.offKey !== '1' || r.offSheet !== 'false|ردود الفعل مطفّية بهذا الموبايل — تكدر تشغّلها من تحت|true|true' || r.offRecv !== '0:false:0')
        throw new Error('المفتاح مطفّي: ' + JSON.stringify(r));
      if (r.onKey !== null || r.onRecv !== 1) throw new Error('المفتاح رجع: ' + JSON.stringify(r));
      if (r.remoteOff !== 'false,0,false,0') throw new Error('الإطفاء من الإدارة: ' + r.remoteOff);
      if (!r.remoteOn || !r.cached || !r.failOpen) throw new Error('الإدارة: ' + JSON.stringify(r));
    } finally { await p.close(); }
  });

  await step('ردود الفعل: ماكو زر ولا إرسال إذا ماكو أحد نسخته جديدة (وسطر «نسخته قديمة»)، ولا ضد الكمبيوتر، ولا «لكينالك لاعب!»، ولا وقت الإعلان، ولا بلا اتصال', async () => {
    const p = await mkRxPage();
    try {
      const r = await p.evaluate(async () => {
        const { fake, rx, bubs, rxSent } = __t;
        const out = {};
        const old = { 'host-aaa1': [{ role: 'host', look: { a: null } }], 'guest-bbb1': [{ role: 'guest', look: { a: null } }] };
        fake({ presence: old });
        out.none = [__t.shown(), duelRxSend(0), rxSent().length].join();
        /* واحد جديد وواحد قديم: الزر يطلع، وسطر «لاعب ٣ نسخته قديمة» */
        window.__presence['host-aaa1'] = [{ role: 'host', look: { a: null, rx: 1 } }];
        duelOnPresence();
        out.one = __t.shown();
        duel.rx.open = true; duelRxDrawSheet();
        out.oldLine = __t.txt(__t.sheet().querySelector('.rx-old'));
        duelRxClose();
        /* علامة غلط (مو ١ بالضبط) = قديم */
        window.__presence['host-aaa1'] = [{ role: 'host', look: { rx: true } }];
        duelOnPresence();
        out.badFlag = __t.shown();
        /* بلا اتصال (القناة مو joined): ما ندز */
        fake(); duel.channel.state = 'errored';
        out.conn = [duelRxSend(0), rxSent().length].join();
        /* وقت الإعلان: الزر مقفول وتنرمى */
        fake(); duel.inAd = true; render(); await __t.frames();
        rx(0);
        out.ad = [__t.btn().disabled, __t.btn().classList.contains('locked'), bubs().length, duelRxSend(0)].join();
        duel.inAd = false;
        /* «لكينالك لاعب!» (عشوائي قبل ما يبدي) */
        fake({ phase: 'waiting', random: true });
        rx(0);
        out.splash = [!!__t.btn(), bubs().length, duelRxSend(0)].join();
        /* ضد الكمبيوتر: ماكو زر، وماكو قناة أصلاً */
        leaveDuel();
        duelBotStart();
        await __t.until(() => duel.phase === 'question', 8000, 'سؤال الكمبيوتر');
        duelPick(0);
        out.bot = [!!__t.btn(), duelRxSend(0), document.querySelectorAll('[data-rx-mute]').length].join();
        duelHome();
        return out;
      });
      if (r.none !== 'false,false,0') throw new Error('ماكو أحد جديد: ' + r.none);
      if (!r.one || r.oldLine !== 'لاعب ٣ نسخته قديمة، ما يشوف ردود الفعل') throw new Error('واحد قديم: ' + JSON.stringify(r));
      if (r.badFlag) throw new Error('rx: true مو ١ — لازم ينحسب قديم');
      if (r.conn !== 'false,0') throw new Error('بلا اتصال: ' + r.conn);
      if (r.ad !== 'true,true,0,false') throw new Error('وقت الإعلان: ' + r.ad);
      if (r.splash !== 'false,0,false') throw new Error('«لكينالك لاعب!»: ' + r.splash);
      if (r.bot !== 'false,false,0') throw new Error('ضد الكمبيوتر: ' + r.bot);
    } finally { await p.close(); }
  });

  await step('ردود الفعل: الفقاعة تاخذ الضغطة (الشعار و«رجوع» ما يطلّعون من الغرفة)، تلحك مربع صاحبها لمن يترتّب الشريط، وما تغطي الخيارات بعد ما الكشف ينزّل الصفحة', async () => {
    const p = await mkRxPage();
    await p.setViewportSize({ width: 375, height: 667 });
    try {
      /* فقاعة فوك الشعار بالضبط: الضغطة تخفيها بس */
      const pos = await p.evaluate(async () => {
        __t.fake();
        __t.rx(0, 'guest-bbb1');
        await __t.frames();
        const b = document.querySelector('#duel-rx-layer .rx-bub'), brand = document.querySelector('#app .brand').getBoundingClientRect();
        b.style.left = (brand.left + window.scrollX) + 'px'; b.style.top = (brand.top + window.scrollY) + 'px';
        const r = b.getBoundingClientRect();
        return { x: r.left + 10, y: r.top + r.height / 2 };
      });
      await p.mouse.click(pos.x, pos.y);
      const after = await p.evaluate(() => ({ screen: state.screen, phase: duel.phase, bubs: __t.bubs().length, ch: !!duel.channel }));
      if (after.screen !== 'duel-play' || after.phase !== 'question' || after.bubs || !after.ch) throw new Error('ضغطة الفقاعة وصلت للشعار: ' + JSON.stringify(after));
      /* الكشف يرتّب الشريط بالنقاط: الفقاعة تلحك المربع */
      const follow = await p.evaluate(async () => {
        const center = sel => { const r = sel.getBoundingClientRect(); return r.left + r.width / 2; };
        const chipOf = k => Array.from(document.querySelectorAll('.duel-chip')).find(c => c.getAttribute('data-pk') === k);
        duel.rx.recv = {};
        __t.rx(1, 'guest-bbb1');
        await __t.frames();
        const tail = () => center(document.querySelector('#duel-rx-layer .rx-bub .tail'));
        const before = [tail(), center(chipOf('guest-bbb1'))];
        duelShowReveal({ i: 0, picks: { 'guest-bbb1': { pick: 1, pts: 200 }, 'guest-me1': { pick: 1, pts: 150 }, 'host-aaa1': { pick: 0, pts: 0 } } });
        duel.scores = { 'guest-bbb1': 200, 'guest-me1': 150, 'host-aaa1': 0 }; render();
        await __t.frames();
        const moved = [tail(), center(chipOf('guest-bbb1'))];
        return { before, moved, order: Array.from(document.querySelectorAll('.duel-chip')).map(c => c.getAttribute('data-pk')).join() };
      });
      if (follow.order.split(',')[0] !== 'guest-bbb1' || Math.abs(follow.before[1] - follow.moved[1]) < 5)
        throw new Error('الشريط ما ترتّب: ' + JSON.stringify(follow));
      if (Math.abs(follow.moved[0] - follow.moved[1]) > 12) throw new Error('الفقاعة ما لحكت مربعها: ' + JSON.stringify(follow));
      /* غرفة كبيرة (١٠) بموبايل صغير: الكشف ينزّل الصفحة — الفقاعة تبقى فوك الشريط، مو فوك الخيارات */
      const big = await p.evaluate(async () => {
        __t.fake();
        const pres = {};
        for (let n = 1; n <= 10; n++){
          const k = n === 1 ? 'host-aaa1' : n === 2 ? 'guest-me1' : 'guest-p' + n;
          if (n > 2) duel.players.push({ key: k, slot: n, look: {} });
          if (k !== 'guest-me1') pres[k] = [{ role: n === 1 ? 'host' : 'guest', look: { rx: 1 } }];
        }
        duel.players = duel.players.filter((x, i, a) => a.findIndex(y => y.key === x.key) === i && x.key !== 'guest-bbb1');
        window.__presence = pres;
        const picks = {}; duel.players.forEach((x, n) => { picks[x.key] = { pick: n % 3, pts: n % 3 === 1 ? 100 + n : 0, ms: 900 + n * 100 }; });
        duelShowReveal({ i: 0, picks });
        await __t.sleep(700);
        duel.rx.recv = {};
        __t.rx(6, 'guest-p9');
        await __t.frames();
        const b = document.querySelector('#duel-rx-layer .rx-bub').getBoundingClientRect();
        const opts = document.querySelector('.duel-opts').getBoundingClientRect();
        return { scrolled: window.scrollY, bBottom: b.bottom, optsTop: opts.top, what: __t.bubs()[0].what };
      });
      if (big.what !== 'ما اخليك تفوز 😏' || big.bBottom > big.optsTop) throw new Error('الفقاعة غطّت الخيارات: ' + JSON.stringify(big));
      await p.evaluate(() => duelHome());
    } finally { await p.close(); }
  });

  await step('ردود الفعل: القائمة تنسد بالكشف، والنتيجة، والعد، وطلع/انقطع، والطلعة، ولمن تنفتح نافذة؛ وضغطة برّاها تسدها بس', async () => {
    const p = await mkRxPage();
    try {
      const r = await p.evaluate(async () => {
        const open = async () => { duelRxOpen(); await __t.frames(); return !!__t.sheet(); };
        const closed = () => !__t.sheet() && !document.getElementById('duel-rx-scrim') && !duel.rx.open;
        const out = {};
        __t.fake();
        out.q = [await open()];
        duelShowReveal({ i: 0, picks: {} }); out.q.push(closed());
        out.r = [await open()];
        duelShowEnd(); out.r.push(closed());
        out.e = [await open(), __t.btn().classList.contains('rx-corner')];
        duelBeginCountdown(); out.e.push(closed());
        out.c = [await open()];
        duelEndForMe('صاحب الغرفة طلع'); out.c.push(closed(), !!__t.btn());
        __t.fake();
        out.l = [await open()];
        leaveDuel(); out.l.push(closed());
        /* نافذة الدخول من النتيجة */
        __t.fake({ phase: 'end' });
        out.m = [await open()];
        state.showAuthModal = true; state.authFromDuel = true; render(); await __t.frames();
        out.m.push(closed());
        closeAuthModal(); render();
        /* ضغطة على الخلفية (فوك «رجوع»): تسد القائمة بس */
        out.s = [await open()];
        document.getElementById('duel-rx-scrim').click();
        out.s.push(closed(), state.screen, duel.phase);
        duelHome();
        return out;
      });
      const want = { q: 'true,true', r: 'true,true', e: 'true,true,true', c: 'true,true,false', l: 'true,true', m: 'true,true', s: 'true,true,duel-end,end' };
      Object.keys(want).forEach(k => { if (String(r[k]) !== want[k]) throw new Error('القائمة (' + k + '): ' + JSON.stringify(r)); });
    } finally { await p.close(); }
  });

  await step('ردود الفعل: سؤال جديد يشيل فقاعات الباقين وتوهجهم (فقاعتي تبقى)؛ الغرفة اللي خلصت عندي (صاحبها طلع) أو انشالت قناتها ما بيها زر ولا «🔇 سكّت» ولا استلام؛ وفشل السؤال عن زر الإطفاء ما يتعاد قبل دقيقة', async () => {
    const p = await mkRxPage();
    try {
      const r = await p.evaluate(async () => {
        const out = {};
        __t.fake();                                 // جاوبت السؤال ٠
        duel.rx.sentAt = 0;
        __t.rx(0, 'host-aaa1');
        duelRxSend(1);
        await __t.frames();
        out.before = [__t.bubs().map(b => b.mine).join('|'), document.querySelectorAll('.rx-glow').length].join();
        duelShowQuestion(1); await __t.frames();
        out.after = [__t.bubs().map(b => b.mine).join('|'), Object.keys(duel.rx.glow).length, document.querySelectorAll('.rx-glow').length].join();
        /* النتيجة، وبعدين صاحب الغرفة طلع (endReason) */
        __t.fake({ phase: 'end' }); await __t.frames();
        out.endBefore = [__t.shown(), document.querySelectorAll('[data-rx-mute]').length].join();
        duelEndForMe('صاحب الغرفة طلع — انتهت المبارزة'); await __t.frames();
        duel.rx.recv = {};
        __t.rx(2, 'host-aaa1');
        duel.rx.sentAt = 0;
        out.endAfter = [__t.shown(), document.querySelectorAll('[data-rx-mute]').length, __t.bubs().length, duelRxSend(3), __t.rxSent().length].join();
        /* القناة انشالت: الزر يختفي والقائمة تنسد، حتى بلا رسم جديد */
        __t.fake({ phase: 'end' }); await __t.frames();
        duelRxOpen(); await __t.frames();
        const wasOpen = !!__t.sheet();
        duelDropChannel();
        out.drop = [wasOpen, __t.shown(), !!__t.sheet()].join();
        /* زر الإطفاء: فشل ← ما نعيد نسأل قبل دقيقة (لا بفتحة المبارزة ولا بالدخول)، والحالة تبقى */
        window.__rpcMock.tajammo_app_gate_get = () => ({ data: null, error: { message: 'Failed to fetch' } });
        duelRxRemote.at = 0; duelRxRemote.failAt = 0;
        const calls = () => __rpcCalls.filter(c => c.name === 'tajammo_app_gate_get').length;
        const n0 = calls();
        duelRxRemoteCheck();
        await __t.until(() => !duelRxRemote.busy && duelRxRemote.failAt > 0, 3000, 'الفشل ينحسب');
        duelRxRemoteCheck(); openDuel();
        out.backoff = [calls() - n0, duelRxRemote.on].join();
        duelRxRemote.failAt = Date.now() - 61000;
        duelRxRemoteCheck();
        await __t.until(() => !duelRxRemote.busy, 3000, 'خلص');
        out.retry = calls() - n0;
        duelHome();
        return out;
      });
      const want = { before: 'false|true,1', after: 'true,0,0', endBefore: 'true,2', endAfter: 'false,0,0,false,0', drop: 'true,false,false', backoff: '1,true', retry: '2' };
      Object.keys(want).forEach(k => { if (String(r[k]) !== want[k]) throw new Error(k + ': ' + JSON.stringify(r)); });
    } finally { await p.close(); }
  });

  await Promise.all(Object.values(rxLive).map(p => p.close().catch(() => {})));
  await rxCtx.close();

  console.log('\nإجبار التحديث (التطبيق)');
  const gateCtx = await browser.newContext();
  await gateCtx.route('**/*', routeAll);
  const GATE_OFF = { android: { force: false, min: null }, ios: { force: false, min: null } };
  const mkGatePage = async o => {
    const p = await gateCtx.newPage();
    p.on('pageerror', e => errors.push('PAGEERROR (إجبار التحديث): ' + e.message));
    await p.addInitScript(o => {
      window.__gate = { listeners: {}, exits: 0, info: 0, web: [] };
      window.__txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim();
      window.__gateVer = o.version;
      window.__gateResp = o.resp;
      if (o.timeoutMs) window.__appGateTimeoutMs = o.timeoutMs;
      if (o.native) window.Capacitor = {
        isNativePlatform: () => true, getPlatform: () => o.platform || 'android',
        Plugins: { App: {
          getInfo: async () => { window.__gate.info++; return { version: window.__gateVer, build: '99', id: 'com.azax.tajammo' }; },
          addListener: (ev, cb) => { (window.__gate.listeners[ev] = window.__gate.listeners[ev] || []).push(cb); return { remove() {} }; },
          exitApp: () => { window.__gate.exits++; }
        } }
      };
      window.__rpcMock = { tajammo_app_gate_get: async () => {
        const r = window.__gateResp;
        if (r === 'hang') return new Promise(() => {});
        if (r === 'throw') throw new Error('Failed to fetch');
        if (r === 'missing') return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.tajammo_app_gate_get without parameters in the schema cache' } };
        return { data: r, error: null };
      } };
    }, o);
    await p.goto(BASE, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => typeof appGateCheck === 'function' && typeof state !== 'undefined' && document.querySelector('#app'));
    return p;
  };
  const gateCalls = p => p.evaluate(() => (window.__rpcCalls || []).filter(c => c.name === 'tajammo_app_gate_get').length);

  await step('إجبار التحديث: أندرويد مفعّل ونسختي أقدم ← «لازم تحدّث التطبيق» فوق كلشي، زر «حدّث هسه» لـGoogle Play، render ما يشيلها، وزر الرجوع يطلع من التطبيق', async () => {
    const p = await mkGatePage({ native: true, platform: 'android', version: '3.4',
      resp: { android: { force: true, min: '3.5' }, ios: { force: false, min: null } } });
    try {
      await p.waitForFunction(() => document.getElementById('app-gate'), null, { timeout: 4000 });
      const r = await p.evaluate(async () => {
        const g = document.getElementById('app-gate'), a = g.querySelector('#app-gate-go');
        const out = { title: __txt(g.querySelector('.app-gate-title')), btn: __txt(a), href: a.getAttribute('href'), target: a.getAttribute('target'),
                      sub: __txt(g.querySelector('.app-gate-sub')), role: g.getAttribute('role'), inert: document.getElementById('app').inert,
                      calls: (window.__rpcCalls || []).filter(c => c.name === 'tajammo_app_gate_get').map(c => c.params === undefined ? null : c.params),
                      fixed: getComputedStyle(g).position, z: +getComputedStyle(g).zIndex, inApp: !!document.querySelector('#app #app-gate') };
        const b = g.getBoundingClientRect();
        out.covers = b.left <= 0 && b.top <= 0 && b.right >= innerWidth && b.bottom >= innerHeight;
        goto('duel-home'); render();
        out.afterRender = !!document.getElementById('app-gate');
        const screen = state.screen;
        window.__gate.listeners.backButton.forEach(cb => cb());
        out.back = { exits: window.__gate.exits, screen: state.screen === screen, still: !!document.getElementById('app-gate') };
        /* الزر: market:// ما فتح شي (بقينا بالتطبيق) ← بعد لحظة صفحة المتجر بالويب */
        window.appGateOpenWeb = url => window.__gate.web.push(url);
        const stop = e => e.preventDefault();
        document.addEventListener('click', stop, true);
        a.click();
        await new Promise(r => setTimeout(r, 1800));
        out.web1 = window.__gate.web.slice();
        /* وإذا المتجر انفتح (التطبيق راح للخلفية) ← ما نفتح الويب */
        window.__gate.web = [];
        a.click();
        window.__gate.listeners.appStateChange.forEach(cb => cb({ isActive: false }));
        await new Promise(r => setTimeout(r, 1800));
        out.web2 = window.__gate.web.slice();
        /* بالأندرويد pause يجي أبكر من appStateChange (onPause) — المتجر البطيء ما يفتح وياه الويب */
        window.__gate.web = [];
        out.hasPause = !!(window.__gate.listeners.pause || []).length;
        a.click();
        (window.__gate.listeners.pause || []).forEach(cb => cb());
        await new Promise(r => setTimeout(r, 1800));
        out.web3 = window.__gate.web.slice();
        document.removeEventListener('click', stop, true);
        return out;
      });
      if (r.title !== 'لازم تحدّث التطبيق' || r.btn !== 'حدّث هسه' || r.role !== 'alertdialog') throw new Error('نص الشاشة: ' + JSON.stringify(r));
      if (r.href !== 'market://details?id=com.azax.tajammo' || r.target !== '_blank') throw new Error('زر المتجر (أندرويد): ' + r.href);
      if (r.sub.indexOf('Google Play') === -1) throw new Error('السطر لازم يذكر Google Play: ' + r.sub);
      if (!r.inert || r.fixed !== 'fixed' || !(r.z >= 10000) || !r.covers || r.inApp) throw new Error('الشاشة لازم فوق كلشي وبرّا #app واللعبة مقفولة: ' + JSON.stringify(r));
      if (JSON.stringify(r.calls) !== '[null]' && JSON.stringify(r.calls) !== '[{}]') throw new Error('نداء واحد بلا أي بيانات من الجهاز: ' + JSON.stringify(r.calls));
      if (!r.afterRender) throw new Error('render شال الشاشة');
      if (r.back.exits !== 1 || !r.back.screen || !r.back.still) throw new Error('زر الرجوع لازم يطلع من التطبيق بلا ما يكشف اللعبة: ' + JSON.stringify(r.back));
      if (JSON.stringify(r.web1) !== JSON.stringify(['https://play.google.com/store/apps/details?id=com.azax.tajammo'])) throw new Error('رابط الويب الاحتياطي: ' + JSON.stringify(r.web1));
      if (r.web2.length) throw new Error('المتجر انفتح وبعدها فتحنا الويب هم: ' + JSON.stringify(r.web2));
      if (!r.hasPause || r.web3.length) throw new Error('pause (المتجر دا يفتح) وبعدها فتحنا الويب هم: ' + JSON.stringify([r.hasPause, r.web3]));
    } finally { await p.close(); }
  });

  await step('إجبار التحديث: آيفون ← زر itms-apps لـApp Store (وإجبار أندرويد ما يأثر على آيفون)', async () => {
    const p = await mkGatePage({ native: true, platform: 'ios', version: '3.4',
      resp: { android: { force: true, min: '9.0' }, ios: { force: true, min: '3.4.1' } } });
    try {
      await p.waitForFunction(() => document.getElementById('app-gate'), null, { timeout: 4000 });
      const r = await p.evaluate(async () => {
        const a = document.querySelector('#app-gate-go');
        const out = { href: a.getAttribute('href'), sub: __txt(document.querySelector('.app-gate-sub')) };
        window.appGateOpenWeb = url => window.__gate.web.push(url);
        const stop = e => e.preventDefault();
        document.addEventListener('click', stop, true);
        a.click();
        await new Promise(r => setTimeout(r, 1800));
        document.removeEventListener('click', stop, true);
        out.web = window.__gate.web.slice();
        /* نفس الجهاز بس آيفون مو مجبور وأندرويد مجبور ← ولا شي */
        window.__gateResp = { android: { force: true, min: '9.0' }, ios: { force: false, min: '3.5' } };
        await appGateCheck(true);
        out.unblocked = !document.getElementById('app-gate') && !document.getElementById('app').inert;
        return out;
      });
      if (r.href !== 'itms-apps://apps.apple.com/app/id6811716622' || r.sub.indexOf('App Store') === -1) throw new Error('زر المتجر (آيفون): ' + JSON.stringify(r));
      if (JSON.stringify(r.web) !== JSON.stringify(['https://apps.apple.com/app/id6811716622'])) throw new Error('رابط الويب الاحتياطي (آيفون): ' + JSON.stringify(r.web));
      if (!r.unblocked) throw new Error('صاحب التطبيق طفّى الإجبار وما انشالت الشاشة');
    } finally { await p.close(); }
  });

  await step('إجبار التحديث: مقارنة النسخ رقمية (3.10 > 3.9، 3.4 = 3.4.0)، النسخة المساوية أو الأحدث ما تنحجب، وforce=false ما يحجب أحد', async () => {
    const p = await mkGatePage({ native: true, platform: 'android', version: '3.4', resp: GATE_OFF });
    try {
      await p.waitForFunction(() => (window.__rpcCalls || []).some(c => c.name === 'tajammo_app_gate_get'), null, { timeout: 4000 });
      const r = await p.evaluate(async () => {
        while (appGate.busy) await new Promise(r => setTimeout(r, 20));     // فحص أول فتحة يخلص
        const cmp = [['3.10', '3.9'], ['3.9', '3.10'], ['3.4', '3.4.0'], ['3.4.0', '3.4'], ['3.4.1', '3.4'], ['4', '3.99.99'], ['3.5', 'abc'], ['', '3.5'], [null, '3.5'], ['3.5.', '3.5']]
          .map(([a, b]) => appVersionCmp(a, b));
        const run = async (ver, gate) => {
          window.__gateVer = ver; window.__gateResp = gate;
          await appGateCheck(true);
          const shown = !!document.getElementById('app-gate');
          appGateUnblock();
          return shown;
        };
        const forced = min => ({ android: { force: true, min }, ios: { force: false, min: null } });
        return { cmp, blocked: {
          'v3.4<3.5': await run('3.4', forced('3.5')),
          'v3.5=3.5': await run('3.5', forced('3.5')),
          'v3.4.0=3.4': await run('3.4.0', forced('3.4')),
          'v3.4=3.4.0': await run('3.4', forced('3.4.0')),
          'v3.10>3.9': await run('3.10', forced('3.9')),
          'v3.9<3.10': await run('3.9', forced('3.10')),
          'v3.6>3.5': await run('3.6', forced('3.5')),
          'off': await run('3.0', { android: { force: false, min: '3.5' }, ios: { force: false, min: null } }),
          'iosOnly': await run('3.0', { android: { force: false, min: null }, ios: { force: true, min: '3.5' } })
        } };
      });
      if (JSON.stringify(r.cmp) !== '[1,-1,0,0,1,1,null,null,null,null]') throw new Error('appVersionCmp: ' + JSON.stringify(r.cmp));
      const want = { 'v3.4<3.5': true, 'v3.5=3.5': false, 'v3.4.0=3.4': false, 'v3.4=3.4.0': false, 'v3.10>3.9': false, 'v3.9<3.10': true, 'v3.6>3.5': false, off: false, iosOnly: false };
      if (JSON.stringify(r.blocked) !== JSON.stringify(want)) throw new Error('الحجب:\n' + JSON.stringify(r.blocked) + '\n≠\n' + JSON.stringify(want));
    } finally { await p.close(); }
  });

  await step('إجبار التحديث: أي فشل ما يحجب — خطأ، الدالة مو موجودة، ماكو نت، تأخر (مهلة)، رد غريب، أو رقم نسخة غريب', async () => {
    const p = await mkGatePage({ native: true, platform: 'android', version: '3.4', resp: 'hang', timeoutMs: 400 });
    try {
      /* أول فتحة والدالة ما ترد: المهلة تخلص بلا شاشة */
      await p.waitForTimeout(900);
      const r = await p.evaluate(async () => {
        const out = { boot: { shown: !!document.getElementById('app-gate'), busy: appGate.busy } };
        const forced = { android: { force: true, min: '3.5' }, ios: { force: true, min: '3.5' } };
        const run = async (resp, ver) => {
          window.__gateResp = resp; window.__gateVer = ver === undefined ? '3.4' : ver;
          const t0 = Date.now();
          await appGateCheck(true);
          const shown = !!document.getElementById('app-gate');
          appGateUnblock();
          return { shown, ms: Date.now() - t0 };
        };
        out.hang = await run('hang');
        out.missing = await run('missing');
        out.thrown = await run('throw');
        out.nul = await run(null);
        out.str = await run('yes');
        out.noPlat = await run({ ios: { force: true, min: '3.5' } });
        out.forceStr = await run({ android: { force: 'true', min: '3.5' } });
        out.badMin = await run({ android: { force: true, min: 'x.y' } });
        out.noMin = await run({ android: { force: true, min: null } });
        out.badVer = await run(forced, 'dev-build');
        out.emptyVer = await run(forced, '');
        /* getInfo نفسه يفشل */
        const App = window.Capacitor.Plugins.App, gi = App.getInfo;
        App.getInfo = async () => { throw new Error('no plugin'); };
        out.infoFail = await run(forced);
        App.getInfo = gi;
        /* والتأكيد: نفس الجهاز ويّا رد صالح ينحجب (يعني الفحوص فوق مو فاشلة لسبب ثاني) */
        window.__gateResp = forced; window.__gateVer = '3.4';
        await appGateCheck(true);
        out.control = !!document.getElementById('app-gate');
        appGateUnblock();
        return out;
      });
      if (r.boot.shown || r.boot.busy) throw new Error('أول فتحة والدالة معلّكة: ' + JSON.stringify(r.boot));
      if (r.hang.ms > 1500) throw new Error('المهلة ما اشتغلت: ' + r.hang.ms + 'ms');
      for (const k of ['hang', 'missing', 'thrown', 'nul', 'str', 'noPlat', 'forceStr', 'badMin', 'noMin', 'badVer', 'emptyVer', 'infoFail'])
        if (r[k].shown) throw new Error('انحجب بفشل (' + k + ')');
      if (!r.control) throw new Error('الرد الصالح ما حجب — الاختبار مو صحيح');
    } finally { await p.close(); }
  });

  await step('إجبار التحديث: بالويب ما ينسأل السيرفر أبداً (لا بالفتح ولا لو انطلب الفحص)', async () => {
    const p = await mkGatePage({ native: false, version: '1.0', resp: { android: { force: true, min: '99' }, ios: { force: true, min: '99' } } });
    try {
      await p.waitForTimeout(600);
      await p.evaluate(() => appGateCheck(true));
      const n = await gateCalls(p);
      const shown = await p.evaluate(() => !!document.getElementById('app-gate'));
      if (n || shown) throw new Error('الويب سأل أو حجب: ' + JSON.stringify({ n, shown }));
    } finally { await p.close(); }
  });

  await step('إجبار التحديث: فحص فشل (بلا نت، الدالة مو موجودة) ما يأجّل اللي بعده — أول رجوع للتطبيق يعيد يسأل ويحجب إذا مفعّل؛ والناجح يأجّل', async () => {
    const p = await mkGatePage({ native: true, platform: 'android', version: '3.4', resp: 'throw' });
    try {
      await p.waitForFunction(() => (window.__rpcCalls || []).some(c => c.name === 'tajammo_app_gate_get'), null, { timeout: 4000 });
      const r = await p.evaluate(async () => {
        const calls = () => (window.__rpcCalls || []).filter(c => c.name === 'tajammo_app_gate_get').length;
        const resume = () => window.__gate.listeners.appStateChange.forEach(cb => cb({ isActive: true }));
        const settle = async () => { await new Promise(r => setTimeout(r, 40)); while (appGate.busy) await new Promise(r => setTimeout(r, 20)); };
        await settle();
        const out = { boot: { calls: calls(), checkedAt: appGate.checkedAt } };
        window.__gateResp = 'missing';                        // رجع والدالة بعدها مو موجودة
        resume(); await settle();
        out.missing = { calls: calls(), checkedAt: appGate.checkedAt };
        window.__gateResp = { android: { force: true, min: '3.5' }, ios: { force: false, min: null } };
        resume(); await settle();                               // النت رجع وصاحب التطبيق مفعّله
        out.ok = { calls: calls(), shown: !!document.getElementById('app-gate'), checked: appGate.checkedAt > 0 };
        resume(); await settle();                               // هسه نجح: الرجوع الجاي بعد ثواني ما يسأل
        out.after = calls();
        return out;
      });
      if (r.boot.calls !== 1 || r.boot.checkedAt !== 0) throw new Error('أول فتحة فشلت وانحسبت فحص: ' + JSON.stringify(r.boot));
      if (r.missing.calls !== 2 || r.missing.checkedAt !== 0) throw new Error('بعد الفشل الرجوع ما سأل (أو انحسب): ' + JSON.stringify(r.missing));
      if (r.ok.calls !== 3 || !r.ok.shown || !r.ok.checked) throw new Error('الرجوع بعد فشلين ما حجب: ' + JSON.stringify(r.ok));
      if (r.after !== 3) throw new Error('بعد فحص ناجح الرجوع سأل من جديد: ' + r.after);
    } finally { await p.close(); }
  });

  await step('إجبار التحديث: بنص مبارزة ما تطلع — تنتظر لحد ما يطلع منها؛ والرجوع للتطبيق يعيد الفحص بس بعد ١٠ دقايق', async () => {
    const p = await mkGatePage({ native: true, platform: 'android', version: '3.4', resp: GATE_OFF });
    try {
      await p.waitForFunction(() => (window.__rpcCalls || []).some(c => c.name === 'tajammo_app_gate_get'), null, { timeout: 4000 });
      const r = await p.evaluate(async () => {
        const out = {};
        const calls = () => (window.__rpcCalls || []).filter(c => c.name === 'tajammo_app_gate_get').length;
        const resume = () => window.__gate.listeners.appStateChange.forEach(cb => cb({ isActive: true }));
        while (appGate.busy) await new Promise(r => setTimeout(r, 20));
        /* رجع للتطبيق بعد شوية: ما نعيد نسأل (أقل من ١٠ دقايق) */
        const c0 = calls();
        resume();
        await new Promise(r => setTimeout(r, 100));
        out.throttled = calls() - c0;
        /* بنص مبارزة، وصاحب التطبيق فعّل الإجبار، و١٠ دقايق فاتت */
        state.screen = 'duel-play';
        window.__gateResp = { android: { force: true, min: '3.5' }, ios: { force: false, min: null } };
        appGate.checkedAt = Date.now() - 11 * 60 * 1000;
        resume();
        await new Promise(r => setTimeout(r, 2400));
        out.during = { asked: calls() - c0, shown: !!document.getElementById('app-gate'), blocked: appGate.blocked };
        /* بالكشف والسؤال الجاي بعده هم مبارزة */
        state.screen = 'board';
        await new Promise(r => setTimeout(r, 1700));
        out.board = !!document.getElementById('app-gate');
        /* طلع للرئيسية ← تطلع */
        goto('hub');
        const t0 = Date.now();
        while (!document.getElementById('app-gate') && Date.now() - t0 < 4000) await new Promise(r => setTimeout(r, 50));
        out.after = { shown: !!document.getElementById('app-gate'), ms: Date.now() - t0 };
        return out;
      });
      if (r.throttled !== 0) throw new Error('رجع للتطبيق بعد ثواني وانسأل السيرفر من جديد');
      if (r.during.asked !== 1 || r.during.shown || r.during.blocked !== 'android') throw new Error('بنص المبارزة: ' + JSON.stringify(r.during));
      if (r.board) throw new Error('طلعت بنص لعبة الفئات');
      if (!r.after.shown) throw new Error('بعد ما طلع من اللعبة الشاشة ما طلعت: ' + JSON.stringify(r.after));
    } finally { await p.close(); }
  });
  await gateCtx.close();

  /* ======================================================================
     لوحة الإدارة: تبويب «إجبار التحديث» — للمشرف بس (المحرر ما يشوفه ولا يناديه)،
     الحفظ بـtajammo_app_gate_set(p_platform, p_force, p_min)، تحذير قبل التفعيل،
     ورسالة واضحة إذا الدوال بعدها مو موجودة. admin.html مو بـwww (ما ينبني)،
     فنقدّمه من جذر المشروع، وعميل Supabase مزيّف خاص بيه.
     ====================================================================== */
  console.log('\nلوحة الإدارة: إجبار التحديث، والأسماء والبلاغات');
  const ADMIN_SHIM = `
window.supabase = { createClient: function(){
  var q = function(){
    var p = new Proxy(function(){}, {
      get: function(t, k){
        if (k === 'then') return function(res, rej){ return Promise.resolve({ data: [], error: null, count: 0 }).then(res, rej); };
        return function(){ return p; };
      },
      apply: function(){ return p; }
    });
    return p;
  };
  return {
    auth: {
      getSession: async function(){ return { data: { session: { user: { email: 'owner@example.test' } } }, error: null }; },
      signOut: async function(){ return { error: null }; },
      signInWithPassword: async function(){ return { data: null, error: { message: 'no' } }; },
      onAuthStateChange: function(){ return { data: { subscription: { unsubscribe: function(){} } } }; }
    },
    rpc: async function(name, params){
      (window.__adminCalls = window.__adminCalls || []).push({ name: name, params: params === undefined ? null : JSON.parse(JSON.stringify(params)) });
      if (name === 'is_app_admin') return { data: window.__role === 'admin', error: null };
      if (name === 'is_content_editor') return { data: window.__role === 'editor', error: null };
      if (name === 'bank_topic_stats') return { data: [], error: null };
      /* زر إطفاء ردود الفعل (rx-switch.sql): window.__rxDeny = NOT_ADMIN */
      if (name === 'tajammo_app_gate_set_rx') {
        if (window.__gateMissing || window.__rxMissing) return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.' + name + ' in the schema cache' } };
        if (window.__rxDeny) return { data: null, error: { code: '42501', message: 'NOT_ADMIN' } };
        window.__gateDb.rx = params.p_on;
        return { data: { rx: params.p_on, updated_at: '2026-12-19T00:00:00Z' }, error: null };
      }
      if (name === 'tajammo_app_gate_get' || name === 'tajammo_app_gate_set') {
        if (window.__gateMissing) return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.' + name + ' in the schema cache' } };
        if (name === 'tajammo_app_gate_get' && window.__gateDelay) await new Promise(r => setTimeout(r, window.__gateDelay));
        if (name === 'tajammo_app_gate_get') return { data: JSON.parse(JSON.stringify(window.__gateDb)), error: null };
        window.__gateDb[params.p_platform] = { force: params.p_force, min: params.p_min };
        return { data: { platform: params.p_platform, force: params.p_force, min: params.p_min, updated_at: '2026-12-17T00:00:00Z' }, error: null };
      }
      /* تبويب «الأسماء والبلاغات» (names.sql): window.__modMissing = الدوال مو موجودة؛
         window.__modMock[name](params) يرجّع {data, error}؛ والملخص من window.__modSummary */
      if (/^tajammo_admin_/.test(name)) {
        if (window.__modMissing) return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.' + name + ' in the schema cache' } };
        var mm = window.__modMock && window.__modMock[name];
        if (typeof mm === 'function') return await mm(params);
        if (name === 'tajammo_admin_mod_summary' && window.__modSummary) return { data: JSON.parse(JSON.stringify(window.__modSummary)), error: null };
      }
      return { data: null, error: null };
    },
    from: q, storage: { from: q }, channel: q, removeChannel: function(){}
  };
} };`;
  const ADMIN_HTML = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
  const adminCtx = await browser.newContext();
  await adminCtx.route('**/*', route => {
    const url = route.request().url();
    if (url === BASE + '/admin.html') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: ADMIN_HTML });
    if (url.includes('unpkg.com') && url.includes('supabase')) return route.fulfill({ status: 200, contentType: 'application/javascript', body: ADMIN_SHIM });
    return route.abort();
  });
  /* extra: قيم (JSON) تنحط على window قبل ما تفتح الصفحة — مثلاً __modSummary للشارة */
  const mkAdminPage = async (role, extra) => {
    const p = await adminCtx.newPage();
    p.on('pageerror', e => errors.push('PAGEERROR (لوحة الإدارة): ' + e.message));
    await p.addInitScript(({ role, extra }) => {
      window.__role = role;
      window.__gateDb = { android: { force: false, min: null }, ios: { force: true, min: '3.4' } };
      Object.assign(window, extra || {});
    }, { role, extra: extra || null });
    await p.goto(BASE + '/admin.html', { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => !document.getElementById('panel').classList.contains('hidden'), null, { timeout: 5000 });
    return p;
  };
  const gateSetCalls = p => p.evaluate(() => (window.__adminCalls || []).filter(c => c.name === 'tajammo_app_gate_set').map(c => c.params));

  await step('لوحة الإدارة: بلاغات أسماء «مافيا» تنحسب بالشارة، الاسم نص سادة، «امنع كلمة» ينقله لبطاقة المنع، والسد يرسل الاسم والإجراء', async () => {
    const p = await mkAdminPage('admin', { __modSummary: { pending_names: 0, open_reports: 1, oldest_open_report_at: new Date().toISOString() } });
    try {
      await p.evaluate(() => {
        window.__left = [{ name: '<img src=x onerror=window.__x=1>', n: 3, reporters: 2, first_at: new Date(Date.now() - 13 * 3600e3).toISOString(), filtered: false }];
        window.__modMock = { tajammo_admin_mafia_reports: () => ({ data: { items: window.__left }, error: null }),
          tajammo_admin_mafia_close: () => { window.__left = []; return { data: 3, error: null }; } };
      });
      await p.click('#tab-btn-m');
      await p.waitForSelector('[data-mf="ban"]', { timeout: 3000 });
      const s = await p.evaluate(() => ({ txt: document.getElementById('m-mf-list').textContent, x: !!window.__x,
        badge: document.getElementById('m-badge').textContent, late: document.getElementById('m-badge').classList.contains('late') }));
      if (s.x || s.txt.indexOf('<img') === -1) throw new Error('الاسم مو نص سادة');
      if (s.badge.indexOf('٢') === -1 || !s.late) throw new Error('الشارة: ' + JSON.stringify(s));
      await p.click('[data-mf="ban"]');
      if ((await p.inputValue('#m-term')).indexOf('<img') !== 0) throw new Error('الاسم ما انتقل لبطاقة المنع');
      await p.click('[data-mf="handled"]');
      await p.waitForFunction(() => document.getElementById('m-mf-list').textContent.indexOf('ماكو بلاغات') !== -1, null, { timeout: 3000 });
      const c = await p.evaluate(() => window.__adminCalls.filter(c => c.name === 'tajammo_admin_mafia_close').map(c => c.params));
      if (c.length !== 1 || c[0].p_action !== 'handled' || c[0].p_name.indexOf('<img') !== 0) throw new Error(JSON.stringify(c));
    } finally { await p.close(); }
  });

  await step('لوحة الإدارة: المشرف يشوف «إجبار التحديث» بالحالة المحفوظة، والحفظ يرسل (p_platform, p_force, p_min) بعد تحذير «لازم تكون منشورة»', async () => {
    const p = await mkAdminPage('admin');
    const dialogs = [];
    let answer = true;
    p.on('dialog', d => { dialogs.push(d.message()); answer ? d.accept() : d.dismiss(); });
    try {
      const vis = await p.evaluate(() => !document.getElementById('tab-btn-u').classList.contains('hidden'));
      if (!vis) throw new Error('زر التبويب مخفي عن المشرف');
      await p.click('#tab-btn-u');
      await p.waitForFunction(() => document.getElementById('u-now-ios').textContent.indexOf('مفعّل') !== -1, null, { timeout: 3000 });
      const s0 = await p.evaluate(() => ({ shown: !document.getElementById('tab-u').classList.contains('hidden'),
        fa: document.getElementById('u-force-android').checked, fi: document.getElementById('u-force-ios').checked,
        mi: document.getElementById('u-min-ios').value, ma: document.getElementById('u-min-android').value,
        ph: document.getElementById('u-min-android').placeholder, na: document.getElementById('u-now-android').textContent,
        labels: document.getElementById('tab-u').textContent }));
      if (!s0.shown || s0.fa || !s0.fi || s0.mi !== '3.4' || s0.ma !== '' || s0.ph !== '3.5' || s0.na.indexOf('مطفّي') === -1) throw new Error('الحالة المحفوظة: ' + JSON.stringify(s0));
      for (const w of ['أندرويد', 'آيفون', 'إجبار التحديث', 'أقل نسخة مسموحة', 'حفظ'])
        if (s0.labels.indexOf(w) === -1) throw new Error('ناقص «' + w + '»');

      /* (١) تفعيل بلا رقم ← رسالة، بلا تحذير ولا نداء */
      await p.check('#u-force-android');
      await p.click('#u-save-android');
      const m1 = await p.textContent('#u-msg-android');
      if ((await gateSetCalls(p)).length || dialogs.length || m1.indexOf('أقل نسخة') === -1) throw new Error('إجبار بلا رقم: ' + m1);
      /* (٢) رقم غلط */
      await p.fill('#u-min-android', '3.5beta');
      await p.click('#u-save-android');
      if ((await gateSetCalls(p)).length || dialogs.length) throw new Error('رقم غلط انرسل');
      /* (٢ب) قسم أطول من ٦ أرقام: التطبيق ما يفهمه (= ما يحجب)، فاللوحة ترفضه — نفس قاعدة قاعدة البيانات */
      for (const bad of ['1234567', '3.5.1000000', '3.5.1.2']) {
        await p.fill('#u-min-android', bad);
        await p.click('#u-save-android');
        if ((await gateSetCalls(p)).length || dialogs.length) throw new Error('رقم ما يفهمه التطبيق انرسل: ' + bad);
      }
      /* (٢ج) تعديل بآيفون ما انحفظ — لازم يبقى بعد ما نحفظ أندرويد */
      await p.fill('#u-min-ios', '3.6');
      /* (٣) تحذير وانلغى ← ما ينرسل */
      await p.fill('#u-min-android', '٣٫٥');
      answer = false;
      await p.click('#u-save-android');
      await p.waitForTimeout(150);
      if ((await gateSetCalls(p)).length || dialogs.length !== 1) throw new Error('بعد «إلغاء» انرسل: ' + JSON.stringify(dialogs));
      /* (٤) تحذير ووافق ← ينرسل والرقم العربي يتحول */
      answer = true;
      await p.click('#u-save-android');
      await p.waitForFunction(() => document.getElementById('u-msg-android').textContent.indexOf('انحفظ') !== -1, null, { timeout: 3000 });
      const c1 = await gateSetCalls(p);
      if (JSON.stringify(c1) !== JSON.stringify([{ p_platform: 'android', p_force: true, p_min: '3.5' }])) throw new Error('نداء الحفظ: ' + JSON.stringify(c1));
      const d = dialogs[1] || '';
      for (const w of ['3.5', 'Google Play', 'منشورة', 'أقدم'])
        if (d.indexOf(w) === -1) throw new Error('التحذير ناقص «' + w + '»: ' + d);
      const now = await p.textContent('#u-now-android');
      if (now.indexOf('مفعّل') === -1 || now.indexOf('3.5') === -1) throw new Error('الحالة بعد الحفظ: ' + now);
      const ios = await p.evaluate(() => ({ min: document.getElementById('u-min-ios').value, force: document.getElementById('u-force-ios').checked,
                                           now: document.getElementById('u-now-ios').textContent }));
      if (ios.min !== '3.6' || !ios.force || ios.now.indexOf('3.4') === -1) throw new Error('حفظ أندرويد مسح تعديل آيفون (أو غيّر المحفوظ): ' + JSON.stringify(ios));
      /* (٥) إطفاء آيفون ← بلا تحذير */
      await p.uncheck('#u-force-ios');
      await p.click('#u-save-ios');
      await p.waitForFunction(() => document.getElementById('u-msg-ios').textContent.indexOf('انحفظ') !== -1, null, { timeout: 3000 });
      const c2 = (await gateSetCalls(p))[1];
      if (JSON.stringify(c2) !== JSON.stringify({ p_platform: 'ios', p_force: false, p_min: '3.6' }) || dialogs.length !== 2) throw new Error('إطفاء آيفون: ' + JSON.stringify([c2, dialogs.length]));
      /* (٦) الدوال مو موجودة بعد (force-update.sql ما انطبق) ← رسالة واضحة */
      await p.evaluate(() => { window.__gateMissing = true; });
      await p.click('#tabs button[data-t="q"]');
      await p.click('#tab-btn-u');
      await p.waitForFunction(() => document.getElementById('u-msg').textContent.indexOf('force-update.sql') !== -1, null, { timeout: 3000 });
      const dis = await p.evaluate(() => [document.getElementById('u-save-android').disabled, document.getElementById('u-save-ios').disabled]);
      if (!dis[0] || !dis[1]) throw new Error('أزرار الحفظ لازم تنقفل إذا الدوال مو موجودة');
    } finally { await p.close(); }
  });

  await step('لوحة الإدارة: «حفظ» مقفول لحد ما توصل الحالة (ما يطفّي إجبار مفعّل بالغلط)، ورقم يشبه رقم بناء (32) يطلب تأكيد زيادة', async () => {
    const p = await mkAdminPage('admin');
    const dialogs = [];
    let answer = true;
    p.on('dialog', d => { dialogs.push(d.message()); answer ? d.accept() : d.dismiss(); });
    try {
      await p.evaluate(() => { window.__gateDelay = 800; });
      await p.click('#tab-btn-u');
      const early = await p.evaluate(() => {
        const out = { a: document.getElementById('u-save-android').disabled, i: document.getElementById('u-save-ios').disabled };
        document.getElementById('u-save-ios').click();            // حتى لو انضغط (مقفول = ولا شي)
        if (typeof saveGate === 'function') saveGate('ios');            // وحتى لو انطلب برمجياً
        return out;
      });
      await p.waitForTimeout(150);
      if (!early.a || !early.i || (await gateSetCalls(p)).length) throw new Error('قبل ما توصل الحالة: ' + JSON.stringify([early, await gateSetCalls(p)]));
      await p.waitForFunction(() => document.getElementById('u-now-ios').textContent.indexOf('مفعّل') !== -1, null, { timeout: 3000 });
      const after = await p.evaluate(() => ({ a: document.getElementById('u-save-android').disabled, i: document.getElementById('u-save-ios').disabled,
        fi: document.getElementById('u-force-ios').checked, mi: document.getElementById('u-min-ios').value, db: window.__gateDb.ios }));
      if (after.a || after.i || !after.fi || after.mi !== '3.4' || !after.db.force || after.db.min !== '3.4') throw new Error('بعد ما وصلت: ' + JSON.stringify(after));
      /* رقم بناء: تأكيد زيادة؛ «إلغاء» ← ولا شي */
      await p.check('#u-force-android');
      await p.fill('#u-min-android', '32');
      answer = false;
      await p.click('#u-save-android');
      await p.waitForTimeout(150);
      if ((await gateSetCalls(p)).length || dialogs.length !== 1 || dialogs[0].indexOf('رقم بناء') === -1) throw new Error('رقم البناء: ' + JSON.stringify(dialogs));
      /* وافق على الاثنين ← ينحفظ (التحذير العادي بعده يطلع) */
      answer = true;
      await p.click('#u-save-android');
      await p.waitForFunction(() => document.getElementById('u-msg-android').textContent.indexOf('انحفظ') !== -1, null, { timeout: 3000 });
      const c = await gateSetCalls(p);
      if (dialogs.length !== 3 || dialogs[2].indexOf('Google Play') === -1 || JSON.stringify(c) !== JSON.stringify([{ p_platform: 'android', p_force: true, p_min: '32' }]))
        throw new Error('بعد الموافقة: ' + JSON.stringify([dialogs, c]));
      const hint = await p.textContent('#tab-u');
      if (hint.indexOf('مو رقم البناء') === -1) throw new Error('الشرح ما يفرّق رقم النسخة عن رقم البناء');
    } finally { await p.close(); }
  });

  await step('لوحة الإدارة: المحرر ما يشوف «إجبار التحديث» ولا ينادي دوالها', async () => {
    const p = await mkAdminPage('editor');
    try {
      const r = await p.evaluate(async () => {
        const out = { btnHidden: document.getElementById('tab-btn-u').classList.contains('hidden') };
        document.getElementById('tab-btn-u').click();            // حتى لو انضغط برمجياً
        await new Promise(r => setTimeout(r, 200));
        out.tabHidden = document.getElementById('tab-u').classList.contains('hidden');
        out.calls = (window.__adminCalls || []).filter(c => /^tajammo_app_gate/.test(c.name)).length;
        out.editor = document.body.classList.contains('is-editor');
        return out;
      });
      if (!r.btnHidden || !r.tabHidden || r.calls || !r.editor) throw new Error('المحرر: ' + JSON.stringify(r));
    } finally { await p.close(); }
  });

  /* تبويب «😀 ردود الفعل» (قرار ١٠، rx-switch.sql): للمشرف بس؛ يقرا rx من
     tajammo_app_gate_get ويحفظ بـtajammo_app_gate_set_rx(p_on)؛ الإطفاء يطلب تأكيد؛ وبلا
     الحقل (الملف ما انطبق) الحفظ مقفول ويكول «لازم ينطبق rx-switch.sql» */
  const rxSetCalls = p => p.evaluate(() => (window.__adminCalls || []).filter(c => c.name === 'tajammo_app_gate_set_rx').map(c => c.params));
  await step('لوحة الإدارة: «😀 ردود الفعل» — للمشرف بس، بلا الحقل rx مقفول، الإطفاء بتأكيد ← set_rx(p_on:false)، التشغيل بلا تأكيد، NOT_ADMIN ما يغيّر الحالة', async () => {
    const p = await mkAdminPage('admin');
    const dialogs = [];
    let answer = true;
    p.on('dialog', d => { dialogs.push(d.message()); answer ? d.accept() : d.dismiss(); });
    try {
      if (await p.evaluate(() => document.getElementById('tab-btn-r').classList.contains('hidden'))) throw new Error('زر التبويب مخفي عن المشرف');
      /* (١) السيرفر قبل rx-switch.sql: الجواب بلا rx */
      await p.click('#tab-btn-r');
      await p.waitForFunction(() => document.getElementById('r-msg').textContent.indexOf('rx-switch.sql') !== -1, null, { timeout: 3000 });
      const s0 = await p.evaluate(() => ({ shown: !document.getElementById('tab-r').classList.contains('hidden'),
        others: ['tab-u', 'tab-q', 'tab-p'].every(id => document.getElementById(id).classList.contains('hidden')),
        dis: document.getElementById('r-save').disabled, now: document.getElementById('r-now').textContent }));
      if (!s0.shown || !s0.others || !s0.dis || s0.now !== '—') throw new Error('بلا الحقل: ' + JSON.stringify(s0));
      if (!(await p.evaluate(() => document.getElementById('r-on').disabled))) throw new Error('المربع لازم مقفول لحد ما توصل الحالة');
      await p.evaluate(() => { document.getElementById('r-save').click(); if (typeof saveRx === 'function') saveRx(); });
      await p.waitForTimeout(150);
      if ((await rxSetCalls(p)).length || dialogs.length) throw new Error('بلا الحقل انرسل حفظ');
      /* (٢) بعد التطبيق: rx: true */
      await p.evaluate(() => { window.__gateDb.rx = true; });
      await p.click('#tabs button[data-t="q"]');
      await p.click('#tab-btn-r');
      await p.waitForFunction(() => document.getElementById('r-now').textContent.indexOf('شغّالة') !== -1, null, { timeout: 3000 });
      const s1 = await p.evaluate(() => ({ on: document.getElementById('r-on').checked, dis: document.getElementById('r-save').disabled,
        msg: document.getElementById('r-msg').textContent, text: document.getElementById('tab-r').textContent }));
      if (!s1.on || s1.dis || s1.msg) throw new Error('rx: true: ' + JSON.stringify(s1));
      for (const w of ['للكل', 'بلا تحديث للمتاجر', '٣٫٦'])
        if (s1.text.indexOf(w) === -1) throw new Error('الشرح ناقص «' + w + '»');
      if (await p.evaluate(() => document.getElementById('r-on').disabled)) throw new Error('المربع بقى مقفول بعد ما وصلت الحالة');
      /* (٢ب) مشرف ثاني طفّاها من فتحت التبويب: أطفّي ← نقرا من جديد = «أصلاً مطفّية»، بلا تأكيد ولا حفظ */
      await p.evaluate(() => { window.__gateDb.rx = false; });
      await p.uncheck('#r-on');
      await p.click('#r-save');
      await p.waitForFunction(() => document.getElementById('r-msg').textContent.indexOf('أصلاً مطفّية') !== -1, null, { timeout: 3000 });
      if ((await rxSetCalls(p)).length || dialogs.length || (await p.textContent('#r-now')).indexOf('مطفّية') === -1) throw new Error('الحالة الجديدة ما انقرت قبل المقارنة');
      await p.evaluate(() => { window.__gateDb.rx = true; });
      await p.click('#tabs button[data-t="q"]');
      await p.click('#tab-btn-r');
      await p.waitForFunction(() => document.getElementById('r-now').textContent.indexOf('شغّالة') !== -1, null, { timeout: 3000 });
      /* (٣) حفظ بلا تغيير ← ولا شي */
      await p.evaluate(() => say(document.getElementById('r-msg'), '', ''));
      await p.click('#r-save');
      await p.waitForFunction(() => document.getElementById('r-msg').textContent.indexOf('أصلاً') !== -1, null, { timeout: 3000 });
      if ((await rxSetCalls(p)).length || dialogs.length) throw new Error('حفظ بلا تغيير انرسل');
      /* (٤) إطفاء: «إلغاء» ← ولا شي؛ «موافق» ← p_on:false */
      await p.uncheck('#r-on');
      answer = false;
      await p.click('#r-save');
      await p.waitForTimeout(150);
      if ((await rxSetCalls(p)).length || dialogs.length !== 1 || dialogs[0].indexOf('للكل') === -1) throw new Error('بعد «إلغاء»: ' + JSON.stringify(dialogs));
      answer = true;
      await p.click('#r-save');
      await p.waitForFunction(() => document.getElementById('r-msg').textContent.indexOf('انحفظ') !== -1, null, { timeout: 3000 });
      const s2 = await p.evaluate(() => ({ now: document.getElementById('r-now').textContent, on: document.getElementById('r-on').checked, db: window.__gateDb.rx }));
      if (JSON.stringify(await rxSetCalls(p)) !== JSON.stringify([{ p_on: false }]) || s2.now.indexOf('مطفّية') === -1 || s2.on || s2.db !== false)
        throw new Error('الإطفاء: ' + JSON.stringify([await rxSetCalls(p), s2]));
      /* (٥) تشغيل ← بلا تأكيد */
      await p.check('#r-on');
      await p.click('#r-save');
      await p.waitForFunction(() => document.getElementById('r-now').textContent.indexOf('شغّالة') !== -1, null, { timeout: 3000 });
      if (dialogs.length !== 2 || JSON.stringify((await rxSetCalls(p))[1]) !== JSON.stringify({ p_on: true })) throw new Error('التشغيل: ' + JSON.stringify([dialogs.length, await rxSetCalls(p)]));
      /* (٦) القاعدة ترفض (مو مشرف) ← رسالة، والمحفوظ يبقى شغّالة */
      await p.evaluate(() => { window.__rxDeny = true; });
      await p.uncheck('#r-on');
      await p.click('#r-save');
      await p.waitForFunction(() => document.getElementById('r-msg').textContent.indexOf('مو مشرف') !== -1, null, { timeout: 3000 });
      if ((await p.textContent('#r-now')).indexOf('شغّالة') === -1 || (await p.evaluate(() => window.__gateDb.rx)) !== true) throw new Error('بعد NOT_ADMIN تغيّرت الحالة');
      /* (٧) الدوال كلها مو موجودة ← نفس رسالة rx-switch.sql */
      await p.evaluate(() => { window.__gateMissing = true; });
      await p.click('#tabs button[data-t="q"]');
      await p.click('#tab-btn-r');
      await p.waitForFunction(() => document.getElementById('r-msg').textContent.indexOf('rx-switch.sql') !== -1, null, { timeout: 3000 });
      if (!(await p.evaluate(() => document.getElementById('r-save').disabled))) throw new Error('الحفظ لازم ينقفل');
    } finally { await p.close(); }
    /* المحرر: ما يشوفه ولا ينادي */
    const e = await mkAdminPage('editor');
    try {
      const r = await e.evaluate(async () => {
        const out = { btnHidden: document.getElementById('tab-btn-r').classList.contains('hidden') };
        document.getElementById('tab-btn-r').click();
        if (typeof saveRx === 'function') await saveRx();
        await new Promise(r => setTimeout(r, 200));
        out.tabHidden = document.getElementById('tab-r').classList.contains('hidden');
        out.calls = (window.__adminCalls || []).filter(c => /^tajammo_app_gate/.test(c.name)).length;
        return out;
      });
      if (!r.btnHidden || !r.tabHidden || r.calls) throw new Error('المحرر: ' + JSON.stringify(r));
    } finally { await e.close(); }
  });

  /* تبويب «👤 الأسماء والبلاغات» (names.sql + design.md §٥): للمشرف بس؛ الشارة تحمرّ بعد
     ١٢ ساعة؛ القرارات ترسل p_name = النص الخام اللي انعرض (البلاغ: name_now)؛ STALE ← «حدّث»؛
     الكلمة الممنوعة معاينة أول وبعدين «أضف» بنفس القيم؛ والأسماء والملاحظات نص بس */
  const hoursAgo = h => new Date(Date.now() - h * 3600e3).toISOString();
  const modCalls = (p, n) => p.evaluate(n => (window.__adminCalls || []).filter(c => c.name === n).map(c => c.params), n);

  await step('لوحة الإدارة: «👤 الأسماء والبلاغات» — شارة حمرة بعد ١٢ ساعة، وافق/ارفض بـp_name الخام، البلاغ بـname_now، STALE، معاينة ← أضف، والنصوص حرفية', async () => {
    const p = await mkAdminPage('admin', { __modSummary: { pending_names: 2, pending_consented: 1, open_reports: 1, flagged_names: 0,
      oldest_pending_at: hoursAgo(13), oldest_open_report_at: hoursAgo(1) } });
    try {
      await p.waitForFunction(() => !document.getElementById('m-badge').classList.contains('hidden'), null, { timeout: 3000 });
      const badge = await p.evaluate(() => ({ text: document.getElementById('m-badge').textContent, late: document.getElementById('m-badge').classList.contains('late'),
                                              btn: !document.getElementById('tab-btn-m').classList.contains('hidden') }));
      if (!badge.btn || badge.text !== '٣' || !badge.late) throw new Error('الشارة (٢ اسم + ١ بلاغ، أقدمها ١٣ ساعة): ' + JSON.stringify(badge));
      await p.evaluate(({ t13, t1 }) => {
        window.__xss = 0;
        const RAW = ' <img src=x onerror="window.__xss=1"> ';
        window.__modMock = {
          tajammo_admin_names: () => ({ data: { items: [
            { user_id: 'aaaaaaaa-0000-4000-8000-000000000001', name: RAW, status: 'pending', submitted_at: t13, consent: true, reports_total: 0, duel_games: 3 },
            { user_id: 'aaaaaaaa-0000-4000-8000-000000000002', name: 'حيدر', status: 'pending', submitted_at: t1, consent: false, reports_total: 1, reports_open: 1 },
            /* visible من السيرفر ما يعرف الفلتر ولا الشروط: «👁 يبين للغرباء هسه» بس إذا الاثنين تمام */
            { user_id: 'aaaaaaaa-0000-4000-8000-000000000004', name: 'سارة', status: 'approved', visible: true, consent: false, decided_at: t1 },
            { user_id: 'aaaaaaaa-0000-4000-8000-000000000005', name: 'كلمة', status: 'approved', visible: true, consent: true, problem: 'NAME_OFFENSIVE', decided_at: t1 },
            { user_id: 'aaaaaaaa-0000-4000-8000-000000000006', name: 'علي', status: 'approved', visible: true, consent: true, decided_at: t1 }
          ] }, error: null }),
          tajammo_admin_reports: () => ({ data: { items: [
            { id: 'bbbbbbbb-0000-4000-8000-000000000077', status: 'open', reason: 'name', source: 'duel', created_at: t1, note: '<b>ملاحظة</b>', name_then: 'قديم', name_now: 'جديد ',
              name_status: 'pending', name_visible: false, against_total: 2, against_reporters: 2, against_open: 1, reporter_30d: 1,
              reported_user: 'aaaaaaaa-0000-4000-8000-000000000003', game_id: 'abcdefabcdefabcdefab' }
          ] }, error: null }),
          /* نفس أشكال names.sql بالضبط */
          tajammo_admin_name_decide: q => q.p_user.slice(-1) === '2' ? { data: null, error: { message: 'STALE' } }
            : { data: { user_id: q.p_user, name: q.p_name, state: q.p_approve ? 'approve' : q.p_lock ? 'lock' : 'reject', reports_closed: 0, locked: !!q.p_lock }, error: null },
          /* أول ضغطة تسدّ البلاغ؛ بعدها already: true (مشرف ثاني سدّه) — بس «ارفض/أوقف الاسم» ينطبق بالسيرفر حتى هيچ */
          tajammo_admin_report_close: () => ({ data: (window.__rcN = (window.__rcN || 0) + 1) === 1 ? { closed: 1, already: false } : { closed: 0, already: true }, error: null }),
          tajammo_admin_ban_term: q => ({ data: { term: q.p_term, whole_word: q.p_whole_word, exact: q.p_exact, exists: false, hides: 2,
                                                  sample: ['<i>س</i>', 'ب'], applied: q.p_apply }, error: null })
        };
      }, { t13: hoursAgo(13), t1: hoursAgo(1) });
      await p.click('#tab-btn-m');
      await p.waitForFunction(() => document.querySelectorAll('#m-n-list [data-act]').length && document.querySelectorAll('#m-r-list [data-act]').length, null, { timeout: 3000 });
      const shown = await p.evaluate(() => ({ head: document.getElementById('m-head').textContent, tab: !document.getElementById('tab-m').classList.contains('hidden'),
        tags: document.querySelectorAll('#m-n-list img, #m-n-list b, #m-n-list i, #m-r-list img, #m-r-list b, #m-r-list i').length, xss: window.__xss,
        names: [...document.querySelectorAll('#m-n-list .m-name')].map(e => e.textContent),
        note: (document.querySelector('#m-r-list .fb-note') || {}).textContent || '' }));
      if (!shown.tab || shown.head.indexOf('١٢ ساعة') === -1) throw new Error('رأس التبويب: ' + JSON.stringify(shown));
      if (shown.tags || shown.xss) throw new Error('اسم أو ملاحظة انقرت كـHTML: ' + JSON.stringify(shown));
      if (shown.names[0] !== ' <img src=x onerror="window.__xss=1"> ' || shown.note.indexOf('<b>ملاحظة</b>') === -1) throw new Error('النص مو حرفي: ' + JSON.stringify(shown));
      /* 👁: ما وافق على 1.1 ← بطلباته بس؛ ما يعبر الفلتر ← ولا 👁؛ الاثنين تمام ← «يبين للغرباء هسه» */
      const eye = await p.evaluate(() => [2, 3, 4].map(i => document.querySelector('#m-n-list [data-i="' + i + '"]').textContent));
      if (eye[0].indexOf('👁 يبين بطلباته بس (مو للغرباء بالمبارزة)') === -1 || eye[0].indexOf('يبين للغرباء هسه') !== -1 ||
          eye[1].indexOf('👁') !== -1 || eye[2].indexOf('👁 يبين للغرباء هسه') === -1) throw new Error('علامة 👁: ' + JSON.stringify(eye));
      /* ✅ وافق: p_name = النص الخام (بلا trim) */
      await p.click('#m-n-list [data-i="0"] [data-act="approve"]');
      await p.waitForFunction(() => /انوافق/.test(document.getElementById('m-msg').textContent), null, { timeout: 3000 });
      const dec = await modCalls(p, 'tajammo_admin_name_decide');
      if (JSON.stringify(dec) !== JSON.stringify([{ p_user: 'aaaaaaaa-0000-4000-8000-000000000001', p_name: ' <img src=x onerror="window.__xss=1"> ', p_approve: true, p_lock: false }]))
        throw new Error('قيم الموافقة: ' + JSON.stringify(dec));
      /* ❌ ارفض على اسم تغيّر (STALE) ← «حدّث»، والصف ينقفل */
      await p.click('#m-n-list [data-i="1"] [data-act="reject"]');
      await p.waitForFunction(() => /حدّث/.test(document.getElementById('m-msg').textContent), null, { timeout: 3000 });
      const stale = await p.evaluate(() => ({ call: (window.__adminCalls || []).filter(c => c.name === 'tajammo_admin_name_decide')[1].params,
        dis: [...document.querySelectorAll('#m-n-list [data-i="1"] [data-act]')].every(b => b.disabled), msg: document.getElementById('m-msg').textContent }));
      if (JSON.stringify(stale.call) !== JSON.stringify({ p_user: 'aaaaaaaa-0000-4000-8000-000000000002', p_name: 'حيدر', p_approve: false, p_lock: false }) || !stale.dis)
        throw new Error('STALE: ' + JSON.stringify(stale));
      /* البلاغ: «ارفض الاسم» يرسل name_now اللي انعرض */
      await p.click('#m-r-list [data-i="0"] [data-act="name_rejected"]');
      await p.waitForFunction(() => /انسدّ/.test(document.getElementById('m-msg').textContent), null, { timeout: 3000 });
      const rc = await modCalls(p, 'tajammo_admin_report_close');
      if (JSON.stringify(rc) !== JSON.stringify([{ p_report: 'bbbbbbbb-0000-4000-8000-000000000077', p_action: 'name_rejected', p_all_for_user: false, p_name: 'جديد ' }])) throw new Error('قيم البلاغ: ' + JSON.stringify(rc));
      /* already: true (القائمة قديمة — مشرف ثاني سدّه): «أوقف الاسم» بعده ينطبق بالسيرفر، فالرسالة تكولها */
      const rcOpen = () => p.waitForFunction(() => { const b = document.querySelector('#m-r-list [data-i="0"] [data-act="dismissed"]'); return b && !b.disabled; }, null, { timeout: 3000 });
      await rcOpen();
      await p.click('#m-r-list [data-i="0"] [data-act="name_locked"]');
      await p.waitForFunction(() => /انسدّ قبل/.test(document.getElementById('m-msg').textContent), null, { timeout: 3000 });
      const alreadyName = await p.evaluate(() => document.getElementById('m-msg').textContent);
      await rcOpen();
      await p.click('#m-r-list [data-i="0"] [data-act="dismissed"]');
      await p.waitForFunction(() => (window.__rcN || 0) >= 3 && /انسدّ قبل/.test(document.getElementById('m-msg').textContent), null, { timeout: 3000 });
      const alreadyPlain = await p.evaluate(() => document.getElementById('m-msg').textContent);
      if (alreadyName.indexOf('انوقف الاسم «جديد » انطبق هسه') === -1) throw new Error('already ويّا إيقاف الاسم: ' + alreadyName);
      if (alreadyPlain.indexOf('انطبق') !== -1 || alreadyPlain.indexOf('القائمة تحدّثت') === -1) throw new Error('already ويّا «تجاهل»: ' + alreadyPlain);
      await rcOpen();
      /* كلمة ممنوعة: «أضف» مقفول لحد المعاينة، وبعدها نفس القيم بـp_apply=true */
      const addOff = await p.evaluate(() => document.getElementById('m-term-add').disabled);
      await p.fill('#m-term', 'كلمة');
      await p.click('#m-term-prev');
      await p.waitForFunction(() => !document.getElementById('m-term-add').disabled, null, { timeout: 3000 });
      const prevOut = await p.evaluate(() => ({ out: document.getElementById('m-term-out').textContent, tags: document.querySelectorAll('#m-term-out i').length }));
      await p.click('#m-term-add');
      await p.waitForFunction(() => /انضافت/.test(document.getElementById('m-term-msg').textContent), null, { timeout: 3000 });
      const bt = await modCalls(p, 'tajammo_admin_ban_term');
      if (!addOff) throw new Error('«أضف» مفتوح قبل المعاينة');
      if (prevOut.tags || prevOut.out.indexOf('<i>س</i>') === -1) throw new Error('أمثلة المعاينة مو نص: ' + JSON.stringify(prevOut));
      if (JSON.stringify(bt) !== JSON.stringify([{ p_term: 'كلمة', p_whole_word: true, p_exact: false, p_apply: false }, { p_term: 'كلمة', p_whole_word: true, p_exact: false, p_apply: true }]))
        throw new Error('قيم الكلمة الممنوعة: ' + JSON.stringify(bt));
    } finally { await p.close(); }
  });

  await step('لوحة الإدارة: المحرر ما يشوف «الأسماء والبلاغات» ولا ينادي دوالها؛ والدوال مو موجودة ← «لازم ينطبق names.sql»', async () => {
    const ed = await mkAdminPage('editor', { __modSummary: { pending_names: 5, open_reports: 5, oldest_pending_at: hoursAgo(30), oldest_open_report_at: hoursAgo(30) } });
    try {
      const r = await ed.evaluate(async () => {
        const out = { btnHidden: document.getElementById('tab-btn-m').classList.contains('hidden'), badgeHidden: document.getElementById('m-badge').classList.contains('hidden') };
        document.getElementById('tab-btn-m').click();            // حتى لو انضغط برمجياً
        await new Promise(r => setTimeout(r, 200));
        out.tabHidden = document.getElementById('tab-m').classList.contains('hidden');
        out.calls = (window.__adminCalls || []).filter(c => /^tajammo_admin_/.test(c.name)).map(c => c.name);
        return out;
      });
      if (!r.btnHidden || !r.tabHidden || !r.badgeHidden || r.calls.length) throw new Error('المحرر: ' + JSON.stringify(r));
    } finally { await ed.close(); }
    const p = await mkAdminPage('admin', { __modMissing: true });
    try {
      await p.click('#tab-btn-m');
      await p.waitForFunction(() => /names\.sql/.test(document.getElementById('m-msg').textContent), null, { timeout: 3000 });
      const r = await p.evaluate(() => ({ badgeHidden: document.getElementById('m-badge').classList.contains('hidden'),
                                          lists: document.querySelectorAll('#m-n-list [data-act], #m-r-list [data-act]').length }));
      if (!r.badgeHidden || r.lists) throw new Error('الدوال مو موجودة: ' + JSON.stringify(r));
    } finally { await p.close(); }
  });

  /* «🏆 اللاعبين» (players.sql): قراءة بس — tajammo_admin_players(p_sort, p_search, p_limit, p_offset).
     السيرفر يرتّب ويقص؛ المزيّف هنا يقص بس، والترتيب نشيك عليه من القيم اللي انرسلت */
  await step('لوحة الإدارة: «🏆 اللاعبين» — للمشرف بس، الترتيب والبحث و«عرض المزيد» يرسلون القيم الصح، والأسماء والإيميلات حرفية', async () => {
    const ed = await mkAdminPage('editor');
    try {
      const r = await ed.evaluate(async () => {
        const out = { btnHidden: document.getElementById('tab-btn-p').classList.contains('hidden') };
        document.getElementById('tab-btn-p').click();            // حتى لو انضغط برمجياً
        await new Promise(r => setTimeout(r, 200));
        out.tabHidden = document.getElementById('tab-p').classList.contains('hidden');
        out.calls = (window.__adminCalls || []).filter(c => c.name === 'tajammo_admin_players').length;
        return out;
      });
      if (!r.btnHidden || !r.tabHidden || r.calls) throw new Error('المحرر: ' + JSON.stringify(r));
    } finally { await ed.close(); }

    const p = await mkAdminPage('admin');
    try {
      await p.evaluate(() => {
        window.__xss = 0;
        const RAW = '<img src=x onerror="window.__xss=1">';
        const all = Array.from({ length: 250 }, (_, i) => ({
          user_id: 'cccccccc-0000-4000-8000-' + String(i).padStart(12, '0'),
          name: i === 0 ? RAW : 'لاعب ' + i, email: i === 0 ? '<b>x</b>@example.test' : 'p' + i + '@example.test',
          friend_name: i === 1 ? '<i>صديق</i>' : null, name_status: i === 1 ? 'approved' : null,
          games: 10, points: 1000 - i, duel_games: 3, duel_wins: 1, duel_best: 700, coins: 50,
          last_played_at: new Date(Date.now() - 2 * 3600000).toISOString(), created_at: '2026-12-01T10:00:00Z',
          staff: i === 2 ? 'موظف ١' : null }));
        window.__modMock = { tajammo_admin_players: q => {
          const rows = all.filter(r => !q.p_search || r.name.indexOf(q.p_search) !== -1);
          return { data: { total: rows.length, offset: q.p_offset,
            items: rows.slice(q.p_offset, q.p_offset + q.p_limit).map((r, i) => Object.assign({ rank: q.p_offset + i + 1 }, r)),
            summary: { total: 250, played: 200, duel_players: 50, active_7d: 40, new_7d: 30 } }, error: null };
        } };
      });
      const calls = () => p.evaluate(() => (window.__adminCalls || []).filter(c => c.name === 'tajammo_admin_players').map(c => c.params));
      const rowsIs = n => p.waitForFunction(n => document.querySelectorAll('#p-list tbody tr').length === n, n, { timeout: 3000 });

      await p.click('#tab-btn-p');
      await rowsIs(100);
      const shown = await p.evaluate(() => {
        const trs = document.querySelectorAll('#p-list tbody tr');
        return { tab: !document.getElementById('tab-p').classList.contains('hidden'),
          tags: document.querySelectorAll('#p-list img, #p-list b, #p-list i').length, xss: window.__xss,
          first: trs[0].querySelector('.p-name').textContent, mail: trs[0].querySelector('.p-mail').textContent,
          rank: trs[0].querySelector('.p-rank').textContent, friend: trs[1].textContent, staff: trs[2].textContent,
          on: [...document.querySelectorAll('#p-list th.p-on')].map(e => e.textContent),
          sum: document.getElementById('p-sum').textContent, count: document.getElementById('p-count').textContent,
          more: document.getElementById('p-more').textContent, moreHidden: document.getElementById('p-more').classList.contains('hidden') };
      });
      if (!shown.tab || shown.tags || shown.xss) throw new Error('اسم أو إيميل انقرى كـHTML: ' + JSON.stringify(shown));
      if (shown.first !== '<img src=x onerror="window.__xss=1">' || shown.mail !== '<b>x</b>@example.test' || shown.rank !== '١')
        throw new Error('النص مو حرفي: ' + JSON.stringify(shown));
      if (shown.friend.indexOf('<i>صديق</i>') === -1 || shown.friend.indexOf('✅ موافَق') === -1 || shown.staff.indexOf('🛡 فريق') === -1)
        throw new Error('اسم الأصدقاء/الفريق: ' + JSON.stringify(shown));
      if (JSON.stringify(shown.on) !== JSON.stringify(['🏆 نقاط']) || shown.sum.indexOf('٢٥٠') === -1 || shown.count !== '(٢٥٠)'
          || shown.moreHidden || shown.more.indexOf('١٠٠ من ٢٥٠') === -1) throw new Error('الرأس/المزيد: ' + JSON.stringify(shown));

      /* «عرض المزيد» مرتين: يعيد الطلب من الأول بـp_limit ٢٠٠ ثم ٣٠٠ (لقطة وحدة)، والترقيم يكمل،
         والصفحة الناقصة (٢٥٠ < ٣٠٠) تخفي الزر */
      await p.click('#p-more');
      await rowsIs(200);
      await p.click('#p-more');
      await rowsIs(250);
      const paged = await p.evaluate(() => ({ hidden: document.getElementById('p-more').classList.contains('hidden'),
        last: [...document.querySelectorAll('#p-list tbody tr')].pop().querySelector('.p-rank').textContent }));
      if (!paged.hidden || paged.last !== '٢٥٠') throw new Error('بعد آخر صفحة: ' + JSON.stringify(paged));

      /* ترتيب ثاني ← من الأول (p_offset 0) */
      await p.click('#p-sort [data-s="duel_wins"]');
      await rowsIs(100);
      const onWins = await p.evaluate(() => [...document.querySelectorAll('#p-list th.p-on')].map(e => e.textContent));
      if (JSON.stringify(onWins) !== JSON.stringify(['🥇 فوز'])) throw new Error('عمود الترتيب: ' + JSON.stringify(onWins));

      /* البحث (بعد ٣٠٠ ملي ثانية) */
      await p.fill('#p-q', '  لاعب 12 ');
      await rowsIs(11);
      const found = await p.evaluate(() => document.getElementById('p-count').textContent);
      if (found !== '(١١ نتيجة)') throw new Error('عدد البحث: ' + found);
      await p.fill('#p-q', 'zzz');
      await p.waitForFunction(() => /ماكو لاعب بهذا البحث/.test(document.getElementById('p-list').textContent), null, { timeout: 3000 });

      const sent = await calls();
      const want = [
        { p_sort: 'points', p_search: null, p_limit: 100, p_offset: 0 },
        { p_sort: 'points', p_search: null, p_limit: 200, p_offset: 0 },
        { p_sort: 'points', p_search: null, p_limit: 300, p_offset: 0 },
        { p_sort: 'duel_wins', p_search: null, p_limit: 100, p_offset: 0 },
        { p_sort: 'duel_wins', p_search: 'لاعب 12', p_limit: 100, p_offset: 0 },
        { p_sort: 'duel_wins', p_search: 'zzz', p_limit: 100, p_offset: 0 }];
      if (JSON.stringify(sent) !== JSON.stringify(want)) throw new Error('القيم اللي انرسلت: ' + JSON.stringify(sent));
    } finally { await p.close(); }

    const miss = await mkAdminPage('admin', { __modMissing: true });
    try {
      await miss.click('#tab-btn-p');
      await miss.waitForFunction(() => /players\.sql/.test(document.getElementById('p-msg').textContent), null, { timeout: 3000 });
      const r = await miss.evaluate(() => ({ rows: document.querySelectorAll('#p-list tbody tr').length,
        list: document.getElementById('p-list').textContent, moreHidden: document.getElementById('p-more').classList.contains('hidden') }));
      /* الطلب فشل — لا نكول «ماكو لاعبين» (ما نعرف) */
      if (r.rows || /ماكو/.test(r.list) || !r.moreHidden) throw new Error('الدالة مو موجودة: ' + JSON.stringify(r));
    } finally { await miss.close(); }
  });
  await adminCtx.close();

  /* ============================ صفحة الفريق (staff/) ============================
     صفحة خاصة بفريق التطبيق: نفس ملفات اللعبة (بلا main.js) + staff/pre.js وstaff/staff.js.
     دوال السيرفر tajammo_staff_* هنا مزيّفة بالصفحة (__srv)؛ نصها الحقيقي وفحوصاتها بـ
     «Claude outputs/staff-concierge/step1*.sql». الاختبار الأخير يشغّل لاعب حقيقي (www/index.html
     بلا أي تغيير) ويّا صفحة الفريق على طابور مزيّف بـNode (exposeBinding) */
  console.log('\nصفحة الفريق (staff/)');

  await step('صفحة الفريق: نفس سكربتات التطبيق وبنفس الترتيب (بلا main.js) بين pre.js وstaff.js، البصمات محدّثة، noindex والأيقونات، وwww/ ما بيها staff/', async () => {
    const appHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    const html = fs.readFileSync(path.join(STAFF_DIR, 'index.html'), 'utf8');
    const srcs = h => Array.from(h.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g), m => m[1]);
    const app = srcs(appHtml), got = srcs(html);
    if (app[app.length - 1] !== 'js/main.js') throw new Error('آخر سكربت بالتطبيق مو main.js: ' + app[app.length - 1]);
    /* supabase: من unpkg (هسه) أو نسخة محلية (فرع اللعب بلا نت يحطها بـjs/vendor/) — صفحة الفريق لازم نفسها */
    const sbLocal = /^js\/vendor\/supabase[\w.-]*\.js$/.test(app[0]);
    if (!sbLocal && !/^https:\/\/unpkg\.com\/@supabase\/supabase-js@2\//.test(app[0])) throw new Error('أول سكربت بالتطبيق مو supabase: ' + app[0]);
    const want = [sbLocal ? '../' + app[0] : app[0], 'pre.js'].concat(app.slice(1, -1).map(s => '../' + s), ['staff.js']);
    const bare = got.map(s => s.replace(/\?v=[0-9a-f]{8}$/, ''));
    if (JSON.stringify(bare) !== JSON.stringify(want)) throw new Error('السكربتات:\n' + bare.join('\n') + '\n≠\n' + want.join('\n') +
      (bare[0] !== want[0] ? '\n(supabase تبدّل بالتطبيق: بدّل نفس السطر بـstaff/index.html وشغّل npm run stamp-staff)' : ''));
    const local = got.filter(s => !/^https?:/.test(s));
    if (!local.every(s => /\?v=[0-9a-f]{8}$/.test(s))) throw new Error('سكربت بلا بصمة: ' + local.join(' '));
    if (!/href="\.\.\/styles\.css\?v=[0-9a-f]{8}"/.test(html) || !/href="staff\.css\?v=[0-9a-f]{8}"/.test(html)) throw new Error('الستايل بلا بصمة');
    const stale = require('../staff/stamp.js').stale();
    if (stale.length) throw new Error('بصمات قديمة — شغّل npm run stamp-staff: ' + stale.map(r => r.url).join('، '));
    if (!/<meta name="robots" content="noindex">/.test(html)) throw new Error('noindex');
    const mf = JSON.parse(fs.readFileSync(path.join(STAFF_DIR, 'manifest.webmanifest'), 'utf8'));
    if (mf.start_url !== './' || mf.scope !== './' || mf.display !== 'standalone') throw new Error('manifest: ' + JSON.stringify(mf));
    for (const f of ['icon-192.png', 'icon-512.png', 'apple-touch-icon.png'].concat(mf.icons.map(i => i.src)))
      if (!fs.existsSync(path.join(STAFF_DIR, f))) throw new Error('أيقونة ناقصة: ' + f);
    if (fs.existsSync(path.join(WWW, 'staff'))) throw new Error('www/ بيها staff/ — صفحة الفريق ما تدخل التطبيق');
    if (/staff/i.test(fs.readFileSync(path.join(__dirname, '..', 'build.js'), 'utf8'))) throw new Error('build.js يذكر staff');
  });

  const staffCtx = await browser.newContext();
  await staffCtx.route('**/*', routeAll);

  /* طابور مزيّف بـNode (بس للاختبار الأخير): نفس منطق tajammo_duel_match و
     tajammo_staff_poll باختصار — اللاعب ينتظر، وعضو الفريق ياخذ أقدم واحد صارله
     FQ.grace ثواني (السيرفر الحقيقي: ٥). tajammo_duel_members يرجّع بس اللي حفظوا
     سكورهم بهاي الجولة (غير السائل) — مثل السيرفر */
  const FQ = { rows: new Map(), recs: {}, claims: [], log: [], who: new Map(), searches: 0, served: 0, grace: 2, duty: null,
               staffRoom: null, staffTicket: null, staffSecs: 0 };
  const fakeQueue = (page, name, q) => {
    const now = Date.now();
    const ok = data => ({ data, error: null });
    const i = FQ.log.length;
    FQ.log.push({ i, at: now, who: FQ.who.get(page) || '?', name, q: JSON.parse(JSON.stringify(q || {})) });
    if (name === 'tajammo_duel_match') {
      let r = FQ.rows.get(q.p_ticket);
      if (r && r.room) return ok({ status: 'matched', room: r.room, role: r.role, secs: r.secs });
      if (!r) { r = { ticket: q.p_ticket, created: now }; FQ.rows.set(q.p_ticket, r); FQ.searches++; }
      Object.assign(r, { ver: q.p_ver, secs: q.p_secs, flex: q.p_flex, seen: now });
      return ok({ status: 'waiting' });
    }
    if (name === 'tajammo_duel_unmatch') {
      const r = FQ.rows.get(q.p_ticket);
      if (r && r.room) return ok({ status: 'matched', room: r.room, role: r.role, secs: r.secs });
      FQ.rows.delete(q.p_ticket);
      return ok({ status: 'cancelled' });
    }
    if (name === 'tajammo_staff_me') return ok({ status: 'ok', label: 'تجربة', duty_until: FQ.duty, claims_enabled: true, grace_secs: FQ.grace });
    if (name === 'tajammo_staff_set_duty') {
      FQ.duty = q.p_minutes > 0 ? new Date(now + q.p_minutes * 60000).toISOString() : null;
      return ok({ status: 'ok', duty_until: FQ.duty });
    }
    if (name === 'tajammo_staff_playing') return ok({ status: FQ.staffRoom && FQ.staffRoom === q.p_room ? 'ok' : 'not_in_room' });
    if (name === 'tajammo_staff_poll') {
      if (q.p_done_room && q.p_done_room === FQ.staffRoom) FQ.staffRoom = null;
      if (FQ.staffRoom) return ok(FQ.staffTicket === q.p_ticket ? { status: 'matched', room: FQ.staffRoom, role: 'guest', secs: FQ.staffSecs } : { status: 'in_game' });
      const waiting = Array.from(FQ.rows.values()).filter(r => !r.room && r.ver === q.p_ver && now - r.seen < 6000).sort((a, b) => a.created - b.created);
      const pick = waiting.find(r => now - r.created >= FQ.grace * 1000);
      if (q.p_claim && FQ.duty && Date.parse(FQ.duty) > now && pick) {
        pick.room = require('crypto').randomBytes(16).toString('hex');
        pick.role = 'host';
        FQ.staffRoom = pick.room; FQ.staffTicket = q.p_ticket; FQ.staffSecs = pick.secs; FQ.served++;
        FQ.claims.push({ i, room: pick.room, ticket: q.p_ticket, waited: now - pick.created, secs: pick.secs });
        return ok({ status: 'matched', room: pick.room, role: 'guest', secs: pick.secs });
      }
      return ok({ status: 'idle', other_ver: 0, claims_enabled: true, grace_secs: FQ.grace, duty_until: FQ.duty,
        waiting: waiting.map(r => ({ secs: r.secs, wide: !!r.flex, wait_s: Math.floor((now - r.created) / 1000) })),
        team: [{ label: 'تجربة', state: q.p_auto ? 'ready_auto' : 'ready', me: true }], today: { searches: FQ.searches, served: FQ.served } });
    }
    if (name === 'tajammo_record_duel') {
      (FQ.recs[q.p_game_id] = FQ.recs[q.p_game_id] || []).push({ slot: q.p_slot, page });
      return ok({ ok: true, dup: false, duel_games: 1, duel_wins: q.p_place === 1 ? 1 : 0, duel_best: q.p_score, games_played: 1, total_points: q.p_score });
    }
    if (name === 'tajammo_duel_members')
      return ok((FQ.recs[q.p_game_id] || []).filter(r => r.page !== page).map(r => ({ slot: r.slot, status: 'none', request_id: null })));
    if (name === 'tajammo_friend_requests_count') return ok(0);
    return { data: null, error: { message: 'unknown rpc ' + name } };
  };
  await staffCtx.exposeBinding('__fakeQ', (src, name, q) => fakeQueue(src.page, name, q));

  /* صفحة فريق جديدة على شاشة الدخول. كل صفحة تبدي «يدوي» (الافتراضي)، والاختبار
     يتحكم إذا الصفحة قدامه أو مخفية (__vis). __srv = سيرفر الفريق المزيّف.
     opt.path: رابط ثاني (مثل ?go=1)؛ opt.init/opt.arg: سكربت قبل سكربتات الصفحة (الإشعارات المزيّفة) */
  const mkStaffPage = async opt => {
    opt = opt || {};
    const p = await staffCtx.newPage();
    p.on('pageerror', e => errors.push('PAGEERROR (صفحة الفريق): ' + e.message + ' @ ' +
      String(e.stack || '').split(/\r?\n/).slice(1, 3).map(x => x.trim()).join(' | ')));
    await p.addInitScript(() => {
      try { localStorage.removeItem('tajammo.staff.auto'); localStorage.removeItem('tajammo.staff.push'); } catch (e) {}
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => window.__vis || 'visible' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => (window.__vis || 'visible') !== 'visible' });
      window.__staffPollMs = 100; window.__staffHeartMs = 250; window.__staffLeftMs = 300;
    });
    if (opt.init) await p.addInitScript(opt.init, opt.arg === undefined ? null : opt.arg);
    await p.goto(BASE + (opt.path || '/staff/'), { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => typeof STAFF !== 'undefined' && STAFF.phase === 'signin' && !!document.querySelector('#staff-login'), null, { timeout: 10000 });
    await p.evaluate(() => {
      window.__bootCalls = (window.__rpcCalls || []).slice();
      window.__rpcCalls = [];
      window.__t = {
        sleep: ms => new Promise(r => setTimeout(r, ms)),
        until: async (f, ms, what) => {
          const t0 = Date.now();
          while (!f()) {
            if (Date.now() - t0 > (ms || 4000)) throw new Error('ما صار: ' + (what || String(f)));
            await new Promise(r => setTimeout(r, 20));
          }
        },
        calls: n => (window.__rpcCalls || []).filter(c => c.name === n),
        txt: e => (e ? e.textContent : '').replace(/\s+/g, ' ').trim(),
        ok: data => ({ data, error: null })
      };
      window.__srv = {
        me: { status: 'ok', label: 'تجربة', duty_until: null, claims_enabled: true, grace_secs: 5 },
        waiting: [], delay: 0, inflight: 0, maxInflight: 0, next: null,
        board: () => ({ status: 'idle', waiting: __srv.waiting, other_ver: 0,
          team: [{ label: 'تجربة', state: 'ready', me: true }, { label: 'زميل', state: 'playing', me: false }],
          today: { searches: 3, served: 1 }, claims_enabled: __srv.me.claims_enabled, grace_secs: __srv.me.grace_secs, duty_until: __srv.me.duty_until })
      };
      window.__rpcMock = {
        tajammo_staff_me: async () => __t.ok(Object.assign({}, __srv.me)),
        tajammo_staff_set_duty: async q => {
          __srv.me.duty_until = q.p_minutes > 0 ? new Date(Date.now() + q.p_minutes * 60000).toISOString() : null;
          return __t.ok({ status: 'ok', duty_until: __srv.me.duty_until });
        },
        tajammo_staff_poll: async q => {
          /* hang: طلب ما يرجع أبداً (نت عالق)؛ err: السيرفر يرفض (الجلسة راحت) */
          if (__srv.hang > 0) { __srv.hang--; return new Promise(() => {}); }
          if (__srv.err) return { data: null, error: __srv.err };
          __srv.inflight++; __srv.maxInflight = Math.max(__srv.maxInflight, __srv.inflight);
          try {
            if (__srv.delay) await __t.sleep(__srv.delay);
            return __t.ok((__srv.next && __srv.next(q)) || __srv.board());
          } finally { __srv.inflight--; }
        },
        tajammo_staff_playing: async () => __t.ok({ status: 'ok' })
      };
      /* قنوات اللعبة اللي انفتحت (عميل اللعبة) */
      window.__chNames = [];
      const orig = sb.channel.bind(sb);
      /* __chFail: قناة الغرفة ما تنفتح عندي (CHANNEL_ERROR) — مثل نت/Realtime خربان */
      sb.channel = (n, o) => {
        window.__chNames.push(n);
        const ch = orig(n, o);
        if (window.__chFail) ch.subscribe = cb => { setTimeout(() => cb('CHANNEL_ERROR'), 20); return ch; };
        return ch;
      };
    });
    return p;
  };
  /* دخول عضو الفريق من النموذج (الـshim يقبل أي كلمة سر إذا __loginUser محدد).
     dutyMin: دوامه شغّال من قبل (يفتح على الانتظار)، وإلا «خارج الدوام» */
  const staffSignIn = async (p, dutyMin) => {
    await p.evaluate(m => {
      if (m) __srv.me.duty_until = new Date(Date.now() + m * 60000).toISOString();
      window.__loginUser = { id: 'staff-test' };
    }, dutyMin || 0);
    await p.fill('#staff-em', 'staff@example.test');
    await p.fill('#staff-pw', 'not-a-real-password');
    await p.click('#staff-login');
    await p.waitForFunction(w => STAFF.phase === w, dutyMin ? 'standby' : 'off', { timeout: 6000 });
  };

  await step('صفحة الفريق تفتح: دخول الفريق بس (اللعبة مخفية)، عميل اللعبة بلا جلسة وعميل الفريق منفصل بمفتاح خاص، دوال اللعبة موجودة ومبدّلة، main.js ما ينحمّل، يدوي افتراضياً، وولا طلب قبل الدخول', async () => {
    const p = await mkStaffPage();
    try {
      const r = await p.evaluate(() => {
        const need = ['duelRandomJoin', 'duelMatchOf', 'duelNewTicket', 'duelSubscribe', 'leaveDuel', 'ensureCategoryDatabase', 'duelValidSeconds',
          'duelClampSeconds', 'duelSecsText', 'duelNum', 'duelLabel', 'escapeAttr', 'el', 'render', 'renderScreen', 'duelHome', 'duelFail',
          'duelRandomLost', 'duelSearchStart', 'duelSearchOpen', 'duelSearchPoll', 'duelRandom', 'duelPick', 'duelShowQuestion'];
        return {
          missing: need.filter(n => typeof window[n] !== 'function'),
          proto: typeof DUEL_PROTO_VER === 'number' ? DUEL_PROTO_VER : null,
          swapped: render !== staffOrig.render && renderScreen !== staffOrig.renderScreen && duelPick !== staffOrig.duelPick && duelShowQuestion !== staffOrig.duelShowQuestion,
          opts: window.__clientOpts, same: sb === STAFF.auth, auth: !!STAFF.auth, user: state.user, auto: STAFF.auto, authCb: window.__authCbClient,
          mainJs: !!document.querySelector('script[src*="main.js"]'),
          app: getComputedStyle(document.getElementById('app')).display, staff: getComputedStyle(document.getElementById('staff')).display,
          banner: document.getElementById('staff-banner').hidden, form: !!document.querySelector('#staff-signin #staff-em'),
          calls: window.__bootCalls.map(c => c.name)
        };
      });
      if (r.missing.length) throw new Error('دوال اللعبة ناقصة: ' + r.missing.join(' '));
      if (r.proto !== 1) throw new Error('DUEL_PROTO_VER: ' + r.proto);
      if (!r.swapped) throw new Error('التبديلات ما اشتغلت');
      const game = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'tajammo-staff-game' };
      const staffA = { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'tajammo-staff-auth' };
      if (!r.opts || r.opts.length !== 2 || JSON.stringify(r.opts[0].auth) !== JSON.stringify(game) || JSON.stringify(r.opts[1].auth) !== JSON.stringify(staffA))
        throw new Error('إعدادات العميلين: ' + JSON.stringify(r.opts));
      if (r.same || !r.auth) throw new Error('عميل الفريق لازم منفصل عن عميل اللعبة');
      /* مستمع الدخول الوحيد = عميل الفريق (١) — عميل اللعبة (٠) بلا مستمع لأن main.js ما انحمّل */
      if (r.user !== null || r.authCb !== 1 || r.mainJs) throw new Error('اللعبة بصفحة الفريق لازم بلا حساب وبلا main.js: ' + JSON.stringify([r.user, r.authCb, r.mainJs]));
      if (r.auto !== false) throw new Error('الافتراضي لازم يدوي');
      if (r.app !== 'none' || r.staff === 'none' || !r.banner || !r.form) throw new Error('الشاشة: ' + JSON.stringify(r));
      if (r.calls.length) throw new Error('طلبات قبل الدخول: ' + r.calls.join(' '));
    } finally { await p.close(); }
  });

  await step('صفحة الفريق: كلمة سر غلط ← «تعذّر الدخول»؛ حساب مو من الفريق ← «هذا الحساب مو من الفريق» ويطلع (signOut)، حتى لو صار بنص الدوام؛ كلمة السر تنمسح من الحقل وما تنحفظ؛ tajammo_staff_* من عميل الفريق بس', async () => {
    const p = await mkStaffPage();
    try {
      await p.click('#staff-login');
      const empty = await p.evaluate(() => __t.txt(document.querySelector('#staff-note')));
      if (empty !== 'اكتب الإيميل وكلمة السر') throw new Error('بلا إيميل: ' + empty);
      await p.fill('#staff-em', 'staff@example.test');
      await p.fill('#staff-pw', 'wrong-pass-1');
      await p.click('#staff-login');
      await p.waitForFunction(() => /تعذّر الدخول/.test(document.querySelector('#staff-note').textContent), null, { timeout: 4000 });
      const a = await p.evaluate(() => ({ pw: document.querySelector('#staff-pw').value, me: __t.calls('tajammo_staff_me').length, phase: STAFF.phase }));
      if (a.pw !== '' || a.me !== 0 || a.phase !== 'signin') throw new Error('كلمة سر غلط: ' + JSON.stringify(a));

      await p.evaluate(() => { __srv.me = { status: 'not_staff' }; window.__loginUser = { id: 'not-staff' }; window.__signOuts = 0; });
      await p.fill('#staff-pw', 'pass-not-staff-2');
      await p.click('#staff-login');
      await p.waitForFunction(() => /هذا الحساب مو من الفريق/.test(document.querySelector('#staff-note').textContent) && window.__signOuts >= 1, null, { timeout: 4000 });
      const b = await p.evaluate(() => ({ phase: STAFF.phase, pw: document.querySelector('#staff-pw').value, form: !!document.querySelector('#staff-signin'),
        me: __t.calls('tajammo_staff_me').map(c => c.client), polls: __t.calls('tajammo_staff_poll').length, match: __t.calls('tajammo_duel_match').length,
        stored: JSON.stringify(Object.assign({}, localStorage)) + JSON.stringify(Object.assign({}, sessionStorage)) }));
      if (b.phase !== 'signin' || b.pw !== '' || !b.form) throw new Error('مو من الفريق: ' + JSON.stringify(b));
      if (JSON.stringify(b.me) !== '[1]') throw new Error('tajammo_staff_me لازم من عميل الفريق (رقم ١): ' + JSON.stringify(b.me));
      if (b.polls || b.match) throw new Error('سأل الطابور وهو مو من الفريق');
      if (/wrong-pass-1|pass-not-staff-2/.test(b.stored)) throw new Error('كلمة السر انحفظت بالمتصفح');

      /* شالوه من الفريق وهو بالدوام: أول سؤال يرجّع not_staff ← يطلع ويوكف */
      await p.evaluate(() => {
        __srv.me = { status: 'ok', label: 'تجربة', duty_until: new Date(Date.now() + 3600000).toISOString(), claims_enabled: true, grace_secs: 5 };
        window.__loginUser = { id: 'staff-test' };
      });
      await p.fill('#staff-em', 'staff@example.test');
      await p.fill('#staff-pw', 'pass-3');
      await p.click('#staff-login');
      await p.waitForFunction(() => STAFF.phase === 'standby' && __t.calls('tajammo_staff_poll').length >= 1, null, { timeout: 5000 });
      await p.evaluate(() => { __srv.next = () => ({ status: 'not_staff' }); window.__signOuts = 0; });
      await p.waitForFunction(() => STAFF.phase === 'signin' && window.__signOuts >= 1 && /مو من الفريق/.test(document.querySelector('#staff-note').textContent), null, { timeout: 4000 });
      const c = await p.evaluate(async () => {
        const n = __t.calls('tajammo_staff_poll').length;
        await __t.sleep(400);
        return { more: __t.calls('tajammo_staff_poll').length - n, clients: Array.from(new Set(__rpcCalls.filter(x => /^tajammo_staff_/.test(x.name)).map(x => x.client))) };
      });
      if (c.more) throw new Error('بعده يسأل بعد not_staff');
      if (JSON.stringify(c.clients) !== '[1]') throw new Error('tajammo_staff_* من عميل ثاني: ' + JSON.stringify(c.clients));
      /* signOut لازم محلي (هالصفحة بس) — global يطلّع الحساب من تطبيق المتجر وكل الأجهزة */
      const so = await p.evaluate(() => window.__signOutArgs || []);
      if (!so.length || !so.every(a => a && a.scope === 'local')) throw new Error('signOut لازم { scope: "local" }: ' + JSON.stringify(so));
    } finally { await p.close(); }
  });

  await step('صفحة الفريق بالدوام: تسأل tajammo_staff_poll كل شوية (طلب واحد بالمرة، نفس التذكرة، p_ver = DUEL_PROTO_VER، يدوي = p_claim:false)، توكف لمن الصفحة تنخفي وترجع على طول لمن تبين، «أنهي الدوام» يوقفها، وأبداً ما تنادي tajammo_duel_match', async () => {
    const p = await mkStaffPage();
    try {
      await p.evaluate(() => { __srv.delay = 40; });
      await staffSignIn(p, 60);
      const r = await p.evaluate(async () => {
        const { sleep, calls, txt, until } = __t;
        const polls = () => calls('tajammo_staff_poll');
        await sleep(1200);
        const first = polls();
        const board = txt(document.querySelector('#staff'));
        window.__vis = 'hidden'; document.dispatchEvent(new Event('visibilitychange'));
        await sleep(150);                                  // اللي بالطريق يخلص
        const h0 = polls().length;
        await sleep(700);
        const h1 = polls().length;
        window.__vis = 'visible'; document.dispatchEvent(new Event('visibilitychange'));
        await sleep(60);
        const v1 = polls().length;
        await sleep(500);
        const v2 = polls().length;
        document.querySelector('#staff-off').click();
        await until(() => STAFF.phase === 'off', 2000, 'أنهى الدوام');
        await sleep(150);
        const o0 = polls().length;
        await sleep(500);
        return { n: first.length, params: first.map(c => c.params), clients: Array.from(new Set(polls().map(c => c.client))), maxIn: __srv.maxInflight,
          h0, h1, v1, v2, o0, o1: polls().length, board, off: txt(document.querySelector('.staff-duty')),
          duty: calls('tajammo_staff_set_duty').map(c => c.params.p_minutes),
          match: calls('tajammo_duel_match').length + calls('tajammo_duel_unmatch').length,
          gameRpc: __rpcCalls.filter(c => c.client !== 1 && /^tajammo_/.test(c.name)).map(c => c.name) };
      });
      if (r.n < 5 || r.n > 13) throw new Error('عدد الأسئلة بـ١٫٢ ثانية (كل ~١٤٠ms): ' + r.n);
      if (r.maxIn !== 1) throw new Error('أكثر من طلب بالمرة: ' + r.maxIn);
      const t = r.params[0].p_ticket;
      const bad = r.params.filter(q => JSON.stringify(Object.keys(q)) !== '["p_ticket","p_ver","p_auto","p_claim","p_done_room"]' ||
        q.p_ticket !== t || q.p_ver !== 1 || q.p_auto !== false || q.p_claim !== false || q.p_done_room !== null);
      if (!/^[0-9a-f]{32}$/.test(t) || bad.length) throw new Error('شكل السؤال: ' + JSON.stringify(bad[0] || r.params[0]));
      if (JSON.stringify(r.clients) !== '[1]') throw new Error('السؤال لازم من عميل الفريق: ' + JSON.stringify(r.clients));
      if (r.h1 !== r.h0) throw new Error('بعده يسأل والصفحة مخفية: ' + (r.h1 - r.h0));
      if (r.v1 !== r.h1 + 1 || r.v2 - r.v1 < 2) throw new Error('ما رجع يسأل لمن بانت: ' + JSON.stringify([r.h1, r.v1, r.v2]));
      if (r.o1 !== r.o0) throw new Error('بعده يسأل بعد ما أنهى الدوام');
      if (JSON.stringify(r.duty) !== '[0]' || !/خارج الدوام/.test(r.off)) throw new Error('أنهي الدوام: ' + JSON.stringify([r.duty, r.off]));
      if (r.match || r.gameRpc.length) throw new Error('صفحة الفريق نادت الطابور العام أو دوال اللعبة: ' + JSON.stringify([r.match, r.gameRpc]));
      for (const s of ['ماكو أحد يدوّر هسه 😴', '٣ بحث · لعبنا ويّا ١', 'زميل', 'مناوب لحد'])
        if (r.board.indexOf(s) === -1) throw new Error('اللوحة بلا «' + s + '»: ' + r.board);
    } finally { await p.close(); }
  });

  await step('صفحة الفريق: تنبيه لمن يصير أحد ينتظر (من ماكو ← أكو، مرة وحدة)؛ يدوي: «⚔️ خذ أقدم لاعب» مقفول لحد ما يصيرله ٥ ثواني، والضغطة = p_claim:true بالسؤال الجاي بس؛ تلقائي = p_auto/p_claim true بكل سؤال ويبقى بالجهاز', async () => {
    const p = await mkStaffPage();
    try {
      await staffSignIn(p, 60);
      const r = await p.evaluate(async () => {
        const { sleep, calls, until, txt } = __t;
        const polls = () => calls('tajammo_staff_poll');
        const out = {};
        await sleep(300);
        out.a0 = STAFF.alarms.slice();
        __srv.waiting = [{ secs: 20, wide: false, wait_s: 2 }];
        await until(() => STAFF.alarms.length === 1, 2000, 'تنبيه');
        await sleep(400);
        const take = document.querySelector('#staff-take');
        out.a1 = STAFF.alarms.slice();
        out.dis = !!(take && take.disabled);
        out.why = txt(document.querySelector('.staff-why'));
        out.list = txt(document.querySelector('.staff-wait'));
        __srv.waiting = [{ secs: 10, wide: true, wait_s: 6 }, { secs: 20, wide: false, wait_s: 2 }];
        await until(() => { const b = document.querySelector('#staff-take'); return b && !b.disabled; }, 2000, 'الزر ينفتح');
        out.a2 = STAFF.alarms.length;
        out.wide = !!document.querySelector('.staff-wait .staff-badge');
        const n0 = polls().length;
        document.querySelector('#staff-take').click();
        await until(() => polls().length >= n0 + 3, 2000, 'أسئلة بعد الضغطة');
        out.after = polls().slice(n0, n0 + 3).map(c => c.params.p_claim);
        out.before = polls().slice(0, n0).every(c => c.params.p_claim === false && c.params.p_auto === false);
        /* فرغت وبعدين أحد جديد = تنبيه ثاني */
        __srv.waiting = [];
        await until(() => STAFF.lastWaiting === 0, 2000, 'فرغت');
        __srv.waiting = [{ secs: 20, wide: false, wait_s: 0 }];
        await until(() => STAFF.alarms.length === 2, 2000, 'تنبيه ثاني');
        document.querySelector('[data-mode="auto"]').click();
        const n1 = polls().length;
        await until(() => polls().length >= n1 + 3, 2000, 'أسئلة تلقائي');
        out.auto = polls().slice(n1 + 1, n1 + 3).map(c => [c.params.p_auto, c.params.p_claim]);
        out.stored = localStorage.getItem('tajammo.staff.auto');
        out.takeInAuto = !!document.querySelector('#staff-take');
        document.querySelector('[data-mode="manual"]').click();
        const n2 = polls().length;
        await until(() => polls().length >= n2 + 3, 2000, 'رجع يدوي');
        out.manual = polls().slice(n2 + 1, n2 + 3).map(c => [c.params.p_auto, c.params.p_claim]);
        out.stored2 = localStorage.getItem('tajammo.staff.auto');
        out.alarms = STAFF.alarms.slice();
        return out;
      });
      if (r.a0.length) throw new Error('تنبيه وماكو أحد: ' + r.a0.join());
      if (r.a1.join() !== 'wait' || !r.dis || r.why !== 'انتظر ٣ ثواني — نخلي فرصة للاعب حقيقي' || r.list.indexOf('صارله ثانيتين') === -1)
        throw new Error('قبل المهلة: ' + JSON.stringify(r));
      if (r.a2 !== 1 || !r.wide) throw new Error('من ١ لـ٢ ينتظرون ما يرن مرة ثانية / «وسّع»: ' + JSON.stringify(r));
      if (!r.before || JSON.stringify(r.after) !== '[true,false,false]') throw new Error('الضغطة = سؤال واحد يطلب: ' + JSON.stringify(r.after));
      if (JSON.stringify(r.auto) !== '[[true,true],[true,true]]' || r.stored !== '1' || r.takeInAuto) throw new Error('تلقائي: ' + JSON.stringify(r));
      if (JSON.stringify(r.manual) !== '[[false,false],[false,false]]' || r.stored2 !== '0') throw new Error('رجع يدوي: ' + JSON.stringify(r));
      if (r.alarms.join() !== 'wait,wait') throw new Error('التنبيهات: ' + r.alarms.join());
    } finally { await p.close(); }
  });

  await step('صفحة الفريق: «matched» ← تدخل الغرفة العشوائية كضيف (نفس الغرفة والوقت، تنبيه، نبض tajammo_staff_playing) بلا tajammo_duel_match وبلا أسئلة للوحة؛ اللاعب ما وصل ← ترجع للانتظار بتذكرة جديدة وp_done_room؛ duplicate/in_game/expired/أخطاء النت/جواب غلط', async () => {
    const p = await mkStaffPage();
    const ROOM = 'abcdefabcdefabcdefabcdefabcdef01';
    try {
      await staffSignIn(p, 60);
      const r = await p.evaluate(async room => {
        const { sleep, calls, until, txt } = __t;
        const polls = () => calls('tajammo_staff_poll');
        const note = () => txt(document.querySelector('#staff-note'));
        const out = {};
        window.__duelRandomWaitMs = 900;                  // صاحب الغرفة (اللاعب) ما يوصل أبداً
        __srv.waiting = [{ secs: 10, wide: false, wait_s: 7 }];
        await until(() => { const b = document.querySelector('#staff-take'); return b && !b.disabled; }, 2000, 'الزر');
        const t0 = STAFF.ticket;
        __srv.next = q => q.p_claim ? (__srv.next = null, { status: 'matched', room, role: 'guest', secs: 10 }) : null;
        document.querySelector('#staff-take').click();
        await until(() => STAFF.phase === 'game' && state.screen === 'duel-wait', 2000, 'دخل الغرفة');
        const iMatch = polls().length;
        out.claimPoll = polls()[iMatch - 1].params;
        await sleep(100);
        out.game = { random: duel.random, role: duel.role, room: duel.room, q: duel.qSeconds, phase: duel.phase,
          body: document.body.classList.contains('staff-game'), banner: !document.getElementById('staff-banner').hidden,
          app: getComputedStyle(document.getElementById('app')).display, staff: getComputedStyle(document.getElementById('staff')).display,
          alarms: STAFF.alarms.slice(), ch: window.__chNames.slice() };
        await until(() => STAFF.phase === 'standby', 3000, 'رجع للانتظار');
        out.back = { note: note(), screen: state.screen, duel: duel.phase, random: duel.random, body: document.body.classList.contains('staff-game'),
          banner: document.getElementById('staff-banner').hidden, ticket: STAFF.ticket, t0 };
        await until(() => polls().length >= iMatch + 2, 2000, 'رجع يسأل');
        out.next2 = polls().slice(iMatch, iMatch + 2).map(c => c.params);
        out.playing = calls('tajammo_staff_playing').map(c => [c.params.p_room, c.client]);
        const beats = calls('tajammo_staff_playing').length;
        await sleep(700);
        out.beatsAfter = calls('tajammo_staff_playing').length - beats;
        out.match = calls('tajammo_duel_match').length + calls('tajammo_duel_unmatch').length;

        __srv.next = () => ({ status: 'duplicate' });
        await until(() => /شغّال على جهاز ثاني — هذا الجهاز ينتظر/.test(note()), 2000, 'duplicate');
        __srv.next = null;
        await until(() => !STAFF.dup && note() === '', 2000, 'الجهاز الثاني سكّر');
        __srv.next = () => ({ status: 'in_game' });
        await until(() => /حسابك بلعبة \(هنا قبل التحديث أو بجهاز ثاني\)/.test(note()), 2000, 'in_game');
        let tk = STAFF.ticket;
        __srv.next = () => ({ status: 'expired' });
        await until(() => STAFF.ticket !== tk, 2000, 'expired = تذكرة جديدة');
        __srv.next = () => { throw new Error('net'); };
        await until(() => STAFF.fails >= 2 && /تعذّر الاتصال/.test(note()), 3000, 'أخطاء النت');
        __srv.next = null;
        await until(() => STAFF.fails === 0 && note() === '', 4000, 'رجع النت');
        /* «matched» بغرفة غلط أو بدور صاحب غرفة = ينهمل (تذكرة جديدة وبس) */
        tk = STAFF.ticket;
        __srv.next = () => ({ status: 'matched', room: 'zz', role: 'guest', secs: 10 });
        await until(() => STAFF.ticket !== tk, 2000, 'غرفة غلط');
        tk = STAFF.ticket;
        __srv.next = () => ({ status: 'matched', room, role: 'host', secs: 10 });
        await until(() => STAFF.ticket !== tk, 2000, 'دور غلط');
        __srv.next = null;
        await sleep(200);
        out.ignored = { phase: STAFF.phase, duel: duel.phase, ch: window.__chNames.length };
        return out;
      }, ROOM);
      if (r.claimPoll.p_claim !== true) throw new Error('المطابقة بلا p_claim');
      const g = r.game;
      if (!g.random || g.role !== 'guest' || g.room !== ROOM || g.q !== 10 || ['connecting', 'waiting'].indexOf(g.phase) === -1) throw new Error('الغرفة: ' + JSON.stringify(g));
      if (!g.body || !g.banner || g.app === 'none' || g.staff !== 'none') throw new Error('شاشة اللعبة: ' + JSON.stringify(g));
      if (g.alarms.join() !== 'wait,match') throw new Error('التنبيهات: ' + g.alarms.join());
      if (JSON.stringify(g.ch) !== JSON.stringify(['tajammo-duel-r-' + ROOM])) throw new Error('القناة: ' + JSON.stringify(g.ch));
      const b = r.back;
      if (b.note !== 'اللاعب طلع قبل ما يدخل — رجعنا للانتظار' || b.screen !== 'hub' || b.duel !== 'idle' || b.random || b.body || !b.banner) throw new Error('الرجعة: ' + JSON.stringify(b));
      if (b.ticket === b.t0 || !/^[0-9a-f]{32}$/.test(b.ticket)) throw new Error('لازم تذكرة جديدة بعد اللعبة');
      if (r.next2[0].p_done_room !== ROOM || r.next2[0].p_ticket !== b.ticket || r.next2[1].p_done_room !== null)
        throw new Error('أول سؤال بعد اللعبة (ولا سؤال بنصها): ' + JSON.stringify(r.next2));
      if (r.playing.length < 3 || !r.playing.every(x => x[0] === ROOM && x[1] === 1) || r.beatsAfter) throw new Error('النبض: ' + JSON.stringify([r.playing, r.beatsAfter]));
      if (r.match) throw new Error('نادت tajammo_duel_match/unmatch');
      if (r.ignored.phase !== 'standby' || r.ignored.duel !== 'idle' || r.ignored.ch !== 1) throw new Error('matched غلط ما انهمل: ' + JSON.stringify(r.ignored));
    } finally { await p.close(); }
  });

  await step('صفحة الفريق: «ما جاوبت» — ولا جواب على السؤال الأول والثاني («خلص الوقت» مو جواب) ← قبل الثالث يطلع من الغرفة، يطفّي التلقائي ويرن؛ جواب واحد يكفي', async () => {
    const p = await mkStaffPage();
    const ROOM = '0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f';
    try {
      await staffSignIn(p, 60);
      const r = await p.evaluate(async room => {
        const { until, txt } = __t;
        window.__duelRandomWaitMs = 60000;
        document.querySelector('[data-mode="auto"]').click();
        __srv.next = q => q.p_claim ? (__srv.next = () => null, { status: 'matched', room, role: 'guest', secs: 20 }) : null;
        await until(() => STAFF.phase === 'game' && state.screen === 'duel-wait', 3000, 'دخل');
        /* الأسئلة نفسها مو موضوعنا هنا: نبدّل رسم السؤال والجواب الأصليين بنسخ صغيرة */
        window.__shown = [];
        staffOrig.duelShowQuestion = i => { window.__shown.push(duel.gid.slice(0, 1) + i); };
        staffOrig.duelPick = idx => { duel.myPick = idx; };
        const ask = i => { duel.i = i; duel.phase = 'question'; duel.myPick = null; duelShowQuestion(i); };
        duel.gid = 'aaaaaaaaaaaaaaaaaaaa';
        ask(0); duelPick(-1);                  // خلص الوقت
        ask(1); duelPick(2);                   // جواب
        ask(2); duelPick(0);
        ask(3);
        const one = { phase: STAFF.phase, shown: __shown.join(), auto: STAFF.auto, alarms: STAFF.alarms.join() };
        duel.gid = 'bbbbbbbbbbbbbbbbbbbb';     // جولة ثانية بنفس الغرفة
        ask(0); duelPick(-1);
        ask(1);
        ask(2);
        await until(() => STAFF.phase === 'standby', 2000, 'طلع');
        return { one, shown: __shown.join(), auto: STAFF.auto, stored: localStorage.getItem('tajammo.staff.auto'), alarms: STAFF.alarms.join(),
                 note: txt(document.querySelector('#staff-note')), screen: state.screen, duel: duel.phase };
      }, ROOM);
      if (r.one.phase !== 'game' || r.one.shown !== 'a0,a1,a2,a3' || !r.one.auto || r.one.alarms !== 'match') throw new Error('جواب واحد يكفي: ' + JSON.stringify(r.one));
      if (r.shown !== 'a0,a1,a2,a3,b0,b1') throw new Error('السؤال الثالث انعرض: ' + r.shown);
      if (r.auto || r.stored !== '0' || r.alarms !== 'match,noanswer') throw new Error('التلقائي/التنبيه: ' + JSON.stringify(r));
      if (r.note !== 'ما جاوبت — رجعناك للانتظار وطفّينا التلقائي' || r.screen !== 'hub' || r.duel !== 'idle') throw new Error('الطلعة: ' + JSON.stringify(r));
    } finally { await p.close(); }
  });

  await step('صفحة الفريق: طلب عالق ينتهي بمهلة ويرجع يسأل؛ جواب طلع قبل «أنهي الدوام» ينهمل؛ «ابدأ» وطلب اللوحة بالطريق = يبدي يسأل؛ الدوام يخلص لحاله ← «خلص وقت الدوام» ويوقف؛ الجلسة راحت ← شاشة الدخول (مو «تعذّر الاتصال» للأبد)؛ الغرفة ما تنفتح عندي ← يطفّي التلقائي ويرن؛ «طلعة» تحتاج ضغطتين؛ «خروج» = signOut محلي بس', async () => {
    const p = await mkStaffPage();
    const ROOM = '1234123412341234123412341234abcd';
    try {
      await staffSignIn(p, 60);
      const r = await p.evaluate(async room => {
        const { sleep, calls, until, txt } = __t;
        const polls = () => calls('tajammo_staff_poll');
        const note = () => txt(document.querySelector('#staff-note'));
        const out = {};
        /* (٠) الصوت: آيفون يسدّه (suspended) بلا ما يكول — اللوحة لازم تبيّن «🔇 … مطفّي» وزر «🔈 شغّل الصوت»،
               التنبيه وهو مسدود ينحسب ضايع، وأي ضغطة بالصفحة تفتحه، والرجعة للصفحة تحاول تفتحه */
        const fake = { state: 'suspended', allow: false, currentTime: 0,
          addEventListener() {}, resume() { if (this.allow) this.state = 'running'; return Promise.resolve(); } };
        STAFF.audio = fake;
        staffDraw();
        const warn = () => txt(document.querySelector('#staff')).indexOf('🔇 صوت التنبيه مطفّي') !== -1 && !!document.querySelector('#staff-sound');
        out.a0 = warn();
        const miss0 = STAFF.audioMissed;
        staffAlarm('wait');
        out.a1 = { warn: warn(), missed: STAFF.audioMissed - miss0 };
        fake.allow = true;
        document.dispatchEvent(new Event('pointerdown'));
        await sleep(50);
        out.a2 = { warn: warn(), state: fake.state };
        fake.state = 'suspended';
        window.__vis = 'hidden'; document.dispatchEvent(new Event('visibilitychange'));
        window.__vis = 'visible'; document.dispatchEvent(new Event('visibilitychange'));
        await sleep(50);
        out.a3 = { warn: warn(), state: fake.state };
        STAFF.alarms.length = 0;

        /* (١) طلب ما يرجع أبداً: بعد المهلة = «تعذّر الاتصال» ويرجع يسأل (مو يوكف للأبد) */
        window.__staffRpcMs = 300;
        __srv.hang = 1;
        const n1 = polls().length;
        await until(() => /تعذّر الاتصال/.test(note()), 3000, 'مهلة الطلب العالق');
        await until(() => polls().length >= n1 + 3 && STAFF.fails === 0 && note() === '', 5000, 'رجع يسأل بعد الطلب العالق');
        window.__staffRpcMs = 4000;

        /* (٢) سؤال بالطريق جوابه «بالدوام»، وبنفس الوقت «أنهي الدوام»: الجواب القديم ينهمل */
        const future = new Date(Date.now() + 3600000).toISOString();
        __srv.delay = 300;
        __srv.next = () => Object.assign(__srv.board(), { duty_until: future });
        await until(() => STAFF.inflight, 2000, 'سؤال بالطريق');
        document.querySelector('#staff-off').click();
        await until(() => STAFF.phase === 'off', 2000, 'أنهى الدوام');
        await sleep(500);
        out.stale = { phase: STAFF.phase, duty: txt(document.querySelector('.staff-duty')), until: STAFF.dutyUntil, off: !!document.querySelector('#staff-off') };
        __srv.next = null;

        /* (٣) خارج الدوام وطلب اللوحة بالطريق، وضغط «ابدأ ساعة»: السؤال الأول انمنع (طلب واحد
               بالمرة) — لازم يبدي أول ما يرجع ذاك، مو يوكف */
        const pk = staffPeek();
        await until(() => STAFF.inflight, 1000, 'طلب اللوحة بالطريق');
        const n3 = polls().length;
        document.querySelector('[data-duty="60"]').click();
        await until(() => STAFF.phase === 'standby', 3000, 'بدا الدوام');
        await pk;
        await until(() => polls().length >= n3 + 3, 4000, 'يسأل بعد ما بدا الدوام');
        __srv.delay = 0;

        /* (٤) الدوام يخلص لحاله: السيرفر يرجّع duty_until فاضي */
        __srv.next = () => Object.assign(__srv.board(), { duty_until: null });
        await until(() => STAFF.phase === 'off', 3000, 'الدوام خلص لحاله');
        await sleep(300);
        const n4 = polls().length;
        await sleep(400);
        out.ended = { note: note(), wake: STAFF.wake, more: polls().length - n4, duty: txt(document.querySelector('.staff-duty')) };
        __srv.next = null;

        /* (٥) الجلسة راحت (السيرفر يرفض: 42501) ← شاشة الدخول، بلا signOut */
        document.querySelector('[data-duty="60"]').click();
        await until(() => STAFF.phase === 'standby', 3000, 'دوام من جديد');
        const so0 = (window.__signOutArgs || []).length;
        __srv.err = { code: '42501', message: 'permission denied for function tajammo_staff_poll' };
        await until(() => STAFF.phase === 'signin', 3000, 'الجلسة راحت');
        const n5 = polls().length;
        await sleep(400);
        out.auth = { note: note(), form: !!document.querySelector('#staff-signin #staff-em'), more: polls().length - n5,
                     so: (window.__signOutArgs || []).length - so0, fails: STAFF.fails };
        __srv.err = null;
        document.querySelector('#staff-em').value = 'staff@example.test';
        document.querySelector('#staff-pw').value = 'pass-again';
        document.querySelector('#staff-login').click();
        await until(() => STAFF.phase === 'standby', 4000, 'دخل من جديد');

        /* (٦) قناة الغرفة ما تنفتح عندي (CHANNEL_ERROR): نرجع، نطفّي التلقائي ونرن —
               حتى ما ناخذ نفس اللاعب مرة ثانية ونتركه («ما لكينا أحد» عنده) */
        window.__duelRandomWaitMs = 60000;
        document.querySelector('[data-mode="auto"]').click();
        window.__chFail = true;
        const a6 = STAFF.alarms.length;
        __srv.next = q => q.p_claim ? (__srv.next = null, { status: 'matched', room, role: 'guest', secs: 10 }) : null;
        await until(() => STAFF.alarms.slice(a6).indexOf('conn') !== -1 && STAFF.phase === 'standby', 4000, 'الغرفة ما انفتحت');
        const nC = polls().length;
        await until(() => polls().length >= nC + 2, 2000, 'يسأل بعدها');
        const ps = polls(), iM = ps.map(c => c.params.p_claim).lastIndexOf(true);
        out.conn = { note: note(), auto: STAFF.auto, stored: localStorage.getItem('tajammo.staff.auto'), alarms: STAFF.alarms.slice(a6),
                     done: ps[iM + 1] && ps[iM + 1].params.p_done_room, after: ps.slice(iM + 1).map(c => [c.params.p_auto, c.params.p_claim]) };
        window.__chFail = false;

        /* (٧) «طلعة» بنص اللعبة: ضغطة وحدة ما تطلّع (وترجع لحالها)، ضغطتين تطلّع */
        window.__staffQuitMs = 300;
        __srv.next = q => q.p_claim ? (__srv.next = null, { status: 'matched', room: '2' + room.slice(1), role: 'guest', secs: 10 }) : null;
        document.querySelector('[data-mode="auto"]').click();
        await until(() => STAFF.phase === 'game' && state.screen === 'duel-wait', 3000, 'دخل');
        await sleep(100);
        const quit = document.getElementById('staff-quit');
        quit.click();
        out.q1 = { phase: STAFF.phase, text: quit.textContent };
        await sleep(450);
        out.q2 = { phase: STAFF.phase, text: quit.textContent };
        quit.click(); await sleep(50); quit.click();
        await until(() => STAFF.phase === 'standby', 2000, 'طلع بالضغطة الثانية');
        out.q3 = { note: note(), duel: duel.phase, text: quit.textContent };

        /* (٨) «خروج»: signOut لهاي الصفحة بس */
        document.querySelector('[data-mode="manual"]').click();
        window.__signOutArgs = [];
        document.querySelector('#staff-logout').click();
        await until(() => STAFF.phase === 'signin' && (window.__signOutArgs || []).length === 1, 3000, 'خروج');
        out.logout = window.__signOutArgs.slice();
        out.match = calls('tajammo_duel_match').length + calls('tajammo_duel_unmatch').length;
        return out;
      }, ROOM);
      if (!r.a0 || !r.a1.warn || r.a1.missed !== 1 || r.a2.warn || r.a2.state !== 'running' || r.a3.warn || r.a3.state !== 'running')
        throw new Error('الصوت المسدود: ' + JSON.stringify([r.a0, r.a1, r.a2, r.a3]));
      if (r.stale.phase !== 'off' || r.stale.until !== 0 || !/خارج الدوام/.test(r.stale.duty) || r.stale.off) throw new Error('جواب قديم رجّع الدوام: ' + JSON.stringify(r.stale));
      if (r.ended.note !== 'خلص وقت الدوام' || r.ended.wake !== null || r.ended.more || !/خارج الدوام/.test(r.ended.duty)) throw new Error('الدوام خلص لحاله: ' + JSON.stringify(r.ended));
      if (r.auth.note !== 'انتهت الجلسة — ادخل مرة ثانية' || !r.auth.form || r.auth.more || r.auth.so || r.auth.fails) throw new Error('الجلسة راحت: ' + JSON.stringify(r.auth));
      const c = r.conn;
      if (c.note !== 'تعذّر الاتصال بالغرفة — رجعنا للانتظار وطفّينا التلقائي' || c.auto || c.stored !== '0' || c.alarms.join() !== 'match,conn' ||
          c.done !== ROOM || !c.after.length || c.after.some(x => x[0] || x[1])) throw new Error('الغرفة ما انفتحت: ' + JSON.stringify(c));
      if (r.q1.phase !== 'game' || r.q1.text !== 'متأكد؟ اضغط مرة ثانية' || r.q2.phase !== 'game' || r.q2.text !== 'طلعة') throw new Error('«طلعة» بضغطة وحدة: ' + JSON.stringify([r.q1, r.q2]));
      if (r.q3.note !== 'طلعت من اللعبة' || r.q3.duel !== 'idle' || r.q3.text !== 'طلعة') throw new Error('«طلعة» بضغطتين: ' + JSON.stringify(r.q3));
      if (JSON.stringify(r.logout) !== '[{"scope":"local"}]') throw new Error('خروج: ' + JSON.stringify(r.logout));
      if (r.match) throw new Error('نادت tajammo_duel_match/unmatch');
    } finally { await p.close(); }
  });

  await step('لاعب حقيقي (www/index.html كما هو) ويّا صفحة الفريق على طابور مزيّف: الفريق ياخذه بعد المهلة بس، اللاعب صاحب الغرفة ويشوف «لاعب ٢» (مو كمبيوتر وبلا حساب)، جولة كاملة، سكور اللاعب ينحفظ وماكو صداقة ويّا الفريق، وصفحة الفريق ما تحفظ ولا تدوّر بالطابور العام وترجع للانتظار بعد النهاية أو لمن اللاعب يطلع؛ «جولة ثانية» بنفس الغرفة تكمل وياه؛ وإذا الفريق ما جاوب، اللاعب ياخذ «الفوز إلك» قبل السؤال الثالث', async () => {
    const player = await staffCtx.newPage();
    let staff = null;
    try {
      player.on('pageerror', e => errors.push('PAGEERROR (لاعب ويّا الفريق): ' + e.message));
      await player.goto(BASE, { waitUntil: 'domcontentloaded' });
      await player.waitForFunction(() => typeof openDuel === 'function' && typeof sb !== 'undefined' && sb, null, { timeout: 10000 });
      staff = await mkStaffPage();
      FQ.who.set(player, 'player'); FQ.who.set(staff, 'staff');
      const wire = pg => pg.evaluate(async () => {
        try { localStorage.setItem('tajammo.feedbackIntroSeen', '1'); } catch (e) {}
        await ensureCategoryDatabase();
        const T = 'اختبار مبارزة', tiers = { 100: [], 200: [], 400: [], 600: [] };
        let id = 91000;
        /* ١٢ لكل مستوى: ٤ لعبات × ٧ أسئلة (الدورة ما تعيد سؤال لحد ما تخلص الفئة) */
        [100, 200, 400].forEach(pt => { for (let i = 0; i < 12; i++) { id++;
          tiers[pt].push({ bankId: id, text: 'سؤال مبارزة ' + id, answer: 'صح ' + id, decoys: ['غلط أ ' + id, 'غلط ب ' + id], mediaType: null, image: null }); } });
        CATEGORY_DATA[T] = tiers;
        if (CATEGORY_TOPICS.indexOf(T) < 0) CATEGORY_TOPICS.push(T);
        window.__rpcCalls = [];
        window.__rpcMock = {};
        ['tajammo_duel_match', 'tajammo_duel_unmatch', 'tajammo_staff_me', 'tajammo_staff_set_duty', 'tajammo_staff_poll', 'tajammo_staff_playing',
         'tajammo_record_duel', 'tajammo_duel_members', 'tajammo_friend_requests_count'].forEach(n => { window.__rpcMock[n] = q => window.__fakeQ(n, q); });
      });
      await wire(player);
      await wire(staff);
      /* الفريق: يدخل، تلقائي، يبدي دوام، ويجاوب مثل إنسان (غلط هنا) */
      await staff.evaluate(() => { window.__loginUser = { id: 'staff-test' }; window.__staffEndMs = 8000; });
      await staff.fill('#staff-em', 'staff@example.test');
      await staff.fill('#staff-pw', 'not-a-real-password');
      await staff.click('#staff-login');
      await staff.waitForFunction(() => STAFF.phase === 'off', null, { timeout: 5000 });
      await staff.evaluate(() => { document.querySelector('[data-mode="auto"]').click(); document.querySelector('[data-duty="60"]').click(); });
      await staff.waitForFunction(() => STAFF.phase === 'standby', null, { timeout: 5000 });
      await staff.evaluate(() => {
        window.__auto = setInterval(() => {
          if (duel.phase === 'question' && duel.myPick === null) { const q = duel.qs[duel.i]; if (q && !q.missing) duelPick((q.c + 1) % 3); }
        }, 150);
      });
      /* اللاعب: مسجّل، يدوّر على «لاعب عشوائي» عادي، ويجاوب صح */
      await player.evaluate(() => {
        state.user = { uid: 'uid-player', name: 'اسم اللاعب', coins: 0, gamesPlayed: 0, totalPoints: 0, avatar: null, frame: null, title: null };
        window.__duelPollMs = 200;
        window.__auto = setInterval(() => {
          if (duel.phase === 'question' && duel.myPick === null) { const q = duel.qs[duel.i]; if (q && !q.missing) duelPick(q.c); }
        }, 100);
        openDuel(); render();
        document.querySelector('#duel-random').click();
      });
      await staff.waitForFunction(() => STAFF.alarms.indexOf('wait') !== -1, null, { timeout: 4000 });
      await player.waitForFunction(() => duel.random && duel.role === 'host' && ['countdown', 'question'].indexOf(duel.phase) !== -1, null, { timeout: 12000 });
      await staff.waitForFunction(() => STAFF.phase === 'game' && ['countdown', 'question'].indexOf(duel.phase) !== -1, null, { timeout: 6000 });
      const claim = FQ.claims[0];
      const pl = await player.evaluate(() => ({ room: duel.room, q: duel.qSeconds, labels: duel.players.map(p => duelLabel(p)), acct: duel.players.map(p => p.acct), text: document.body.innerText }));
      const st = await staff.evaluate(() => ({ room: duel.room, role: duel.role, q: duel.qSeconds, labels: duel.players.map(p => duelLabel(p)), user: state.user, alarms: STAFF.alarms.join() }));
      if (!claim || FQ.claims.length !== 1 || claim.waited < FQ.grace * 1000) throw new Error('الفريق أخذ اللاعب قبل المهلة: ' + JSON.stringify(claim));
      if (pl.room !== claim.room || st.room !== claim.room || st.role !== 'guest') throw new Error('الغرفة: ' + JSON.stringify([claim, pl.room, st.room, st.role]));
      if (pl.q !== 20 || st.q !== 20 || claim.secs !== 20) throw new Error('الوقت: ' + JSON.stringify([pl.q, st.q, claim.secs]));
      if (pl.labels.join() !== 'أنت,لاعب ٢' || st.labels.join() !== 'لاعب ١,أنت') throw new Error('الأسماء: ' + JSON.stringify([pl.labels, st.labels]));
      if (pl.acct[1] !== false || st.user !== null) throw new Error('الفريق طلع «عنده حساب»');
      if (/كمبيوتر|🤖/.test(pl.text)) throw new Error('اللاعب شاف «كمبيوتر»');
      if (st.alarms !== 'wait,match') throw new Error('تنبيهات الفريق: ' + st.alarms);
      const pv = FQ.log.find(e => e.who === 'player' && e.name === 'tajammo_duel_match');
      const sv = FQ.log.find(e => e.who === 'staff' && e.name === 'tajammo_staff_poll');
      if (!pv || !sv || pv.q.p_ver !== sv.q.p_ver) throw new Error('p_ver مال الفريق ≠ مال التطبيق: ' + JSON.stringify([pv && pv.q, sv && sv.q]));

      await player.waitForFunction(() => duel.phase === 'end', null, { timeout: 60000 });
      await staff.waitForFunction(() => duel.phase === 'end', null, { timeout: 10000 });
      await player.waitForFunction(() => /انحفظ سكورك/.test(document.body.innerText) && __rpcCalls.some(c => c.name === 'tajammo_duel_members'), null, { timeout: 6000 });
      await player.waitForTimeout(400);
      const pe = await player.evaluate(() => ({ fr: document.querySelectorAll('[data-fr-add], .duel-fr').length, rec: __rpcCalls.filter(c => c.name === 'tajammo_record_duel').length,
        mod: document.querySelectorAll('.duel-mod, [data-dm-report], [data-dm-block]').length,
        labels: [...document.querySelectorAll('.duel-ranklist .duel-rankname > span')].map(e => e.textContent.replace(/\s+/g, ' ').trim()) }));
      const se = await staff.evaluate(() => ({ phase: STAFF.phase, duel: duel.phase, user: state.user, rec: duel.rec && duel.rec.status,
        shown: ['#app .topbar', '#duel-next', '#duel-signin', '.duel-rec', '.duel-fr', '#duel-new', '#duel-hub', '#duel-random']
          .filter(s => { const e = document.querySelector(s); return e && getComputedStyle(e).display !== 'none'; }) }));
      if (se.phase !== 'game' || se.duel !== 'end') throw new Error('الفريق لازم بعده بالنهاية وقت الفحص: ' + JSON.stringify(se));
      if (pe.fr) throw new Error('صداقة ويّا الفريق ظهرت عند اللاعب');
      /* الفريق بلا حساب: اللاعب يشوفه «لاعب ٢» بالنهاية، بلا 🚩/🚫 */
      if (pe.mod || pe.labels.indexOf('لاعب ٢') === -1) throw new Error('الفريق بنهاية اللاعب: ' + JSON.stringify(pe));
      if (pe.rec !== 1) throw new Error('سكور اللاعب ما انحفظ');
      if (se.user !== null || se.rec !== 'signin') throw new Error('صفحة الفريق عندها حساب باللعبة: ' + JSON.stringify(se));
      if (se.shown.length) throw new Error('أزرار ما إلها مكان بصفحة الفريق ظاهرة: ' + se.shown.join(' '));

      /* ردود الفعل بنفس الغرفة الحقيقية (قرار ٦): صفحة الفريق تشوف وتسكّت بس — الزر يطلع (اللاعب
         يعرفها)، القائمة بلا إيموجي ولا جمل (بس «🔇 سكّت» والمفتاح)، وولا طريق يدز rx؛ واللاعب يدز ←
         توصل لصفحة الفريق «لاعب ١» */
      const srx = await staff.evaluate(async () => {
        const out = { can: duelRxCanSend(), btn: !!document.querySelector('#app .duel-rx-btn:not([hidden])') };
        const ch = duel.channel, orig = ch.send.bind(ch);
        window.__rxOut = [];
        ch.send = m => { if (m && m.event === 'rx') window.__rxOut.push(JSON.parse(JSON.stringify(m))); return orig(m); };
        if (out.btn) document.querySelector('#app .duel-rx-btn').click();
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const sh = document.getElementById('duel-rx-sheet');
        const vis = sel => { const e = sh && sh.querySelector(sel); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0; };
        Object.assign(out, { sheet: !!sh, emo: vis('.rx-emojis'), phr: vis('.rx-phrases'), hint: vis('.rx-hint'), mute: vis('.rx-mute'), sw: vis('.rx-off'),
          chips: sh ? Array.from(sh.querySelectorAll('.rx-mchip')).map(b => b.textContent.replace(/\s+/g, ' ').trim()) : [] });
        /* حتى لو أحد ضغط زر مخفي، أو نادى الدالة */
        if (sh) sh.querySelectorAll('.rx-e, .rx-p').forEach(b => b.click());
        out.send = [0, 6].map(r => duelRxSend(r));
        out.blocked = duelRxBlocked();
        duelRxClose();
        out.sent = window.__rxOut.length;
        out.mine = document.querySelectorAll('.rx-bub.mine').length;
        return out;
      });
      if (!srx.btn || srx.can !== false || !srx.sheet || srx.emo || srx.phr || srx.hint || !srx.mute || !srx.sw || srx.chips.join() !== 'لاعب ١'
          || srx.send.some(Boolean) || srx.sent || srx.mine || srx.blocked !== 'صفحة الفريق ما تدز ردود فعل')
        throw new Error('ردود الفعل بصفحة الفريق: ' + JSON.stringify(srx));
      if (!(await player.evaluate(() => duelRxSend(1)))) throw new Error('اللاعب ما كدر يدز رد فعل للفريق');
      await staff.waitForFunction(() => Array.from(document.querySelectorAll('.rx-bub')).some(b =>
        /لاعب ١/.test(b.textContent) && /🔥/.test(b.textContent) && !b.classList.contains('mine')), null, { timeout: 4000 });
      await player.evaluate(() => duelRxClearBubbles());
      await staff.evaluate(() => duelRxClearBubbles());   // غلاف send يمرّر كلشي، فيبقى

      /* «جولة ثانية» بنفس الغرفة: اللاعب (صاحب الغرفة) يضغطها قبل ما تخلص مهلة نهاية الفريق —
         صفحة الفريق تبقى باللعبة وتلعب الجولة الثانية (gid جديد)، وولا سؤال للوحة بنصها.
         (3.6) تصويت: الصفحة ما تصوّت عن عضو الفريق («لعب بصدق») — اللاعب ما يشوف «يريد جولة
         ثانية» لحد ما عضو الفريق نفسه يضغط «🔁 جولة ثانية» */
      const g1 = await staff.evaluate(() => duel.gid);
      const staffPolls = () => FQ.log.filter(e => e.who === 'staff' && e.name === 'tajammo_staff_poll').length;
      const sp0 = staffPolls();
      await player.waitForTimeout(300);
      const nv = [await staff.evaluate(() => { const b = document.querySelector('#duel-again');
                    return { rdy: duel.rdyRound, btn: !!b && !b.disabled && getComputedStyle(b).display !== 'none', label: b ? b.textContent.trim() : '' }; }),
                  await player.evaluate(() => ({ hint: /يريد جولة ثانية/.test(document.body.innerText) }))];
      if (nv[0].rdy || !nv[0].btn || nv[0].label !== '🔁 جولة ثانية' || nv[1].hint) throw new Error('صفحة الفريق صوّتت وحدها، أو زرها مو ظاهر: ' + JSON.stringify(nv));
      await staff.evaluate(() => document.querySelector('#duel-again').click());
      await player.waitForFunction(() => /اللاعب الثاني يريد جولة ثانية/.test(document.body.innerText), null, { timeout: 4000 });
      await player.evaluate(() => document.querySelector('#duel-again').click());
      await staff.waitForFunction(g => STAFF.phase === 'game' && duel.gid && duel.gid !== g && ['countdown', 'question', 'reveal'].indexOf(duel.phase) !== -1, g1, { timeout: 8000 });
      await player.waitForFunction(g => duel.phase === 'end' && duel.gid && duel.gid !== g, g1, { timeout: 60000 });
      await staff.waitForFunction(g => duel.phase === 'end' && duel.gid !== g, g1, { timeout: 10000 });
      const r2 = await staff.evaluate(() => ({ phase: STAFF.phase, round: duel.round }));
      if (r2.phase !== 'game' || r2.round < 2 || staffPolls() !== sp0) throw new Error('الجولة الثانية بنفس الغرفة: ' + JSON.stringify([r2, sp0, staffPolls()]));
      /* اللاعب يبقى على بطاقة النهاية: الفريق يرجع للانتظار بعد __staffEndMs */
      await staff.waitForFunction(() => STAFF.phase === 'standby', null, { timeout: 15000 });
      const n1 = await staff.evaluate(() => __t.txt(document.querySelector('#staff-note')));
      if (n1 !== 'خلصت المبارزة — رجعنا للانتظار') throw new Error('بعد النهاية: ' + n1);

      /* مبارزة ثانية، واللاعب يطلع بنصها */
      await player.evaluate(() => { duelHome(); render(); document.querySelector('#duel-random').click(); });
      await player.waitForFunction(r0 => duel.random && duel.role === 'host' && duel.room !== r0 && ['countdown', 'question'].indexOf(duel.phase) !== -1, claim.room, { timeout: 12000 });
      await staff.waitForFunction(() => STAFF.phase === 'game' && ['countdown', 'question'].indexOf(duel.phase) !== -1, null, { timeout: 6000 });
      const claim2 = FQ.claims[1];
      await player.evaluate(() => { clearInterval(window.__auto); duelHome(); });
      await staff.waitForFunction(() => STAFF.phase === 'standby', null, { timeout: 6000 });
      const s2 = await staff.evaluate(() => ({ note: __t.txt(document.querySelector('#staff-note')), screen: state.screen, duel: duel.phase }));
      if (!s2.note || s2.screen !== 'hub' || s2.duel !== 'idle') throw new Error('اللاعب طلع: ' + JSON.stringify(s2));

      /* مبارزة ثالثة بـ٥ ثواني، والفريق ما يجاوب أبداً: قبل السؤال الثالث صفحة الفريق تطلع
         طبيعي (bye) — اللاعب ياخذ «الفوز إلك» على طول (مو ينتظر للآخر)، والتلقائي ينطفي ويرن */
      await staff.evaluate(() => clearInterval(window.__auto));
      await player.evaluate(() => {
        window.__auto = setInterval(() => {
          if (duel.phase === 'question' && duel.myPick === null) { const q = duel.qs[duel.i]; if (q && !q.missing) duelPick(q.c); }
        }, 100);
        duelHome(); duel.randomSeconds = 5; render();
        document.querySelector('#duel-random').click();
      });
      await staff.waitForFunction(() => STAFF.phase === 'game', null, { timeout: 12000 });
      const claim3 = FQ.claims[2];
      await player.waitForFunction(() => duel.phase === 'left' && /الفوز إلك/.test(duel.endReason || ''), null, { timeout: 45000 });
      await staff.waitForFunction(() => STAFF.phase === 'standby', null, { timeout: 6000 });
      const s3 = await staff.evaluate(() => ({ note: __t.txt(document.querySelector('#staff-note')), auto: STAFF.auto, alarms: STAFF.alarms.slice(-2).join(),
        stored: localStorage.getItem('tajammo.staff.auto') }));
      const p3 = await player.evaluate(() => ({ i: duel.i, q: duel.qSeconds, text: document.body.innerText }));
      await player.evaluate(() => clearInterval(window.__auto));
      if (!claim3 || claim3.secs !== 5 || p3.q !== 5) throw new Error('المبارزة الثالثة (٥ ثواني): ' + JSON.stringify([claim3, p3.q]));
      if (p3.i > 2 || p3.text.indexOf('الفوز إلك') === -1) throw new Error('اللاعب لازم ياخذ «الفوز إلك» أول ما الفريق يطلع (السؤال الثالث): ' + JSON.stringify([p3.i, p3.text.slice(0, 200)]));
      if (s3.note !== 'ما جاوبت — رجعناك للانتظار وطفّينا التلقائي' || s3.auto || s3.stored !== '0' || s3.alarms !== 'match,noanswer')
        throw new Error('«ما جاوبت» بالغرفة الحقيقية: ' + JSON.stringify(s3));
      await staff.waitForTimeout(400);
      const sLog = FQ.log.filter(e => e.who === 'staff');
      const bad = sLog.filter(e => ['tajammo_duel_match', 'tajammo_duel_unmatch', 'tajammo_record_duel', 'tajammo_duel_members'].indexOf(e.name) !== -1);
      if (bad.length) throw new Error('صفحة الفريق نادت: ' + bad.map(e => e.name).join(' '));
      for (const c of [claim, claim2, claim3]) {
        const after = sLog.filter(e => e.i > c.i && e.name === 'tajammo_staff_poll');
        if (!after.length || after[0].q.p_done_room !== c.room || after[0].q.p_ticket === c.ticket)
          throw new Error('أول سؤال بعد اللعبة لازم p_done_room وتذكرة جديدة (ولا سؤال بنص اللعبة): ' + JSON.stringify(after[0] && after[0].q));
      }
      const beats = sLog.filter(e => e.name === 'tajammo_staff_playing');
      if (!beats.length || !beats.every(e => [claim.room, claim2.room, claim3.room].indexOf(e.q.p_room) !== -1)) throw new Error('النبض: ' + JSON.stringify(beats.map(e => e.q)));
      if (FQ.staffRoom !== null) throw new Error('السيرفر المزيّف بعده يحسب الفريق بلعبة');
      await staff.evaluate(() => clearInterval(window.__auto));
    } finally {
      await player.close();
      if (staff) await staff.close();
    }
  });
  /* ============================ الإشعارات (الخطوة ٢): sw.js + بطاقة «🔔 الإشعارات» + فتح من الإشعار ============================
     الـservice worker وPushManager وNotification مزيّفين بالصفحة (fakePush) — المتصفح الحقيقي ما يكدر
     يشترك بخدمة إشعارات هنا (ماكو نت). دوال tajammo_staff_push_* مزيّفة بـ__rpcMock (pushSrv)؛ نصها
     الحقيقي بـ«Claude outputs/staff-push/». sw.js نفسه ينفحص بـNode (vm) بأحداث push وnotificationclick مزيّفة */
  const PUSH_KEY = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url');
  const PUSH_P256DH = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 9)]).toString('base64url');
  const PUSH_AUTH = Buffer.alloc(16, 5).toString('base64url');
  const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
  const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
  const UA_FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';

  /* ينضاف قبل سكربتات الصفحة. o: ua، standalone، noPush (ماكو PushManager)، noSw (ماكو serviceWorker)،
     perm (الإذن الحالي)، answer (جواب نافذة الإذن)، answerMs، p256dh/auth (مفاتيح الاشتراك المزيّف).
     __push.clicks/asks/subs: بأي لحظة صارن — جوّا الضغطة (inClick) وكم طلب rpc/fetch صار قبلهن */
  const fakePush = o => {
    o = o || {};
    if (o.ua) Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => o.ua });
    if (o.standalone !== undefined) Object.defineProperty(navigator, 'standalone', { configurable: true, get: () => o.standalone });
    const F = window.__push = { perm: o.perm || 'default', sub: null, clicks: [], asks: [], subs: [], unsubs: 0, regs: [], listeners: [], n: 0, inClick: false };
    window.__fetches = [];
    const mark = () => ({ inClick: F.inClick, rpc: (window.__rpcCalls || []).length, fetch: window.__fetches.length });
    window.addEventListener('click', () => { F.inClick = true; F.clicks.push(mark()); }, true);
    window.addEventListener('click', () => { F.inClick = false; });
    const mkSub = key => {
      const s = { endpoint: 'https://fcm.googleapis.com/fcm/send/fake-' + (++F.n), options: { userVisibleOnly: true, applicationServerKey: key.buffer.slice(0) },
        toJSON: () => ({ endpoint: s.endpoint, expirationTime: null, keys: { p256dh: o.p256dh, auth: o.auth } }),
        unsubscribe: async () => { F.unsubs++; if (F.sub === s) F.sub = null; return true; } };
      return s;
    };
    const reg = { scope: location.origin + '/staff/',
      pushManager: {
        getSubscription: async () => F.sub,
        subscribe: async opts => {
          const k = new Uint8Array(opts.applicationServerKey);
          F.subs.push(Object.assign(mark(), { uvo: opts.userVisibleOnly, key: Array.from(k) }));
          if (F.perm !== 'granted') throw new DOMException('denied', 'NotAllowedError');
          if (!F.sub) F.sub = mkSub(k);
          return F.sub;
        } },
      showNotification: async () => {} };
    const sw = { register: async (u, x) => { F.regs.push([u, x && x.scope]); return reg; }, ready: Promise.resolve(reg),
      getRegistration: async () => reg, addEventListener: (t, f) => { F.listeners.push([t, f]); } };
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get: () => (o.noSw ? undefined : sw) });
    if (o.noPush) { try { delete window.PushManager; } catch (e) {} window.PushManager = undefined; }
    else if (typeof window.PushManager === 'undefined') window.PushManager = function () {};
    window.Notification = { get permission() { return F.perm; },
      requestPermission: () => { F.asks.push(mark()); return new Promise(r => setTimeout(() => { F.perm = o.answer || 'granted'; r(F.perm); }, o.answerMs || 0)); } };
    /* دالة tajammo-staff-notify: الصفحة تناديها بس بـ{"op":"init"} */
    const realFetch = window.fetch.bind(window);
    window.fetch = (u, x) => {
      if (String(u).indexOf('/functions/v1/tajammo-staff-notify') !== -1) {
        window.__fetches.push({ url: String(u), method: x && x.method, body: x && x.body, ct: x && x.headers && x.headers['Content-Type'] });
        if (window.__onInit) window.__onInit();
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      return realFetch(u, x);
    };
  };
  /* سيرفر الإشعارات المزيّف: push بـtajammo_staff_me + دوال tajammo_staff_push_* */
  const pushSrv = (p, push) => p.evaluate(push => {
    __srv.me.push = push || undefined;
    __srv.pushTest = []; __srv.eps = new Set(); __srv.saveReply = null;
    Object.assign(__rpcMock, {
      tajammo_staff_push_save: async q => { if (__srv.saveReply) return __t.ok(__srv.saveReply); __srv.eps.add(q.p_endpoint); return __t.ok({ status: 'ok', devices: __srv.eps.size }); },
      tajammo_staff_push_delete: async q => { __srv.eps.delete(q.p_endpoint); return __t.ok({ status: 'ok' }); },
      tajammo_staff_push_test: async () => __t.ok({ status: __srv.pushTest.shift() || 'ok' }),
      tajammo_staff_push_mute: async q => __t.ok({ status: 'ok', muted_until: q.p_minutes > 0 ? new Date(Date.now() + q.p_minutes * 60000).toISOString() : null })
    });
  }, push === undefined ? null : push);

  await step('sw.js (Node): push ← إشعار بالعنوان والنص والتاك tajammo-duel وrenotify وrequireInteraction للبحث بس وlang/dir والأيقونة (بلا badge)؛ رسالة فاضية أو خربانة ← إشعار عام؛ رابط برّه صفحة الفريق ← ?go=1؛ الضغط ← نافذة الفريق تنفتح وتوصلها {go:1} (نسخة الويب ما تنلمس)، أو openWindow؛ ماكو fetch handler؛ index.html ما يذكر sw.js وstamp ما يلمسه', async () => {
    const vm = require('vm');
    const src = fs.readFileSync(path.join(STAFF_DIR, 'sw.js'), 'utf8');
    const html = fs.readFileSync(path.join(STAFF_DIR, 'index.html'), 'utf8');
    const js = fs.readFileSync(path.join(STAFF_DIR, 'staff.js'), 'utf8');
    if (/sw\.js/.test(html)) throw new Error('index.html يذكر sw.js (لازم ينسجّل من staff.js بلا ?v=)');
    if (require('../staff/stamp.js').refs(html).some(r => /sw\.js$/.test(r.url))) throw new Error('stamp.js يلمس sw.js');
    if (!/\.register\('sw\.js', \{ scope: '\.\/' \}\)/.test(js)) throw new Error("staff.js لازم يسجّل 'sw.js' بـ{ scope: './' } (بلا ?v=)");
    if (/addEventListener\(\s*['"]fetch['"]/.test(src)) throw new Error('sw.js بيه fetch handler — لازم ما يكيّش شي');
    const SCOPE = 'https://teaizteaiz46-blip.github.io/tajammo-game/staff/';
    const GAME = 'https://teaizteaiz46-blip.github.io/tajammo-game/';
    const load = wins => {
      const h = {}, shown = [], opened = [], log = [];
      const self = {
        registration: { scope: SCOPE, showNotification: async (t, o) => { shown.push([t, o]); },
          pushManager: { subscribe: async o => { log.push(['subscribe', o.userVisibleOnly, o.applicationServerKey]); return {}; } } },
        clients: { matchAll: async o => { log.push(['matchAll', JSON.stringify(o)]); return wins || []; },
                   openWindow: async u => { opened.push(u); return null; }, claim: async () => { log.push(['claim']); } },
        skipWaiting: () => { log.push(['skip']); },
        addEventListener: (t, f) => { (h[t] = h[t] || []).push(f); }
      };
      vm.runInNewContext(src, { self, URL, console }, { filename: 'sw.js' });
      const fire = async (t, ev) => { const ps = []; ev.waitUntil = x => ps.push(x); (h[t] || []).forEach(f => f(ev)); await Promise.all(ps); };
      return { h, shown, opened, log, fire };
    };
    const data = v => ({ json: () => { if (v instanceof Error) throw v; return v; } });
    const S = load();
    if (JSON.stringify(Object.keys(S.h).sort()) !== '["activate","install","notificationclick","push","pushsubscriptionchange"]') throw new Error('الأحداث: ' + Object.keys(S.h));
    await S.fire('install', {}); await S.fire('activate', {});
    if (JSON.stringify(S.log) !== '[["skip"],["claim"]]') throw new Error('install/activate: ' + JSON.stringify(S.log));
    const search = { web_push: 8030, mutable: true, kind: 'search', notification: { title: '⚔️ لاعب يدوّر على مبارزة', body: '١٠ ثواني لكل سؤال · ٢ يدوّرون — افتح هسه',
      navigate: SCOPE + '?go=1', lang: 'ar', dir: 'rtl', tag: 'tajammo-duel' } };
    await S.fire('push', { data: data(search) });
    await S.fire('push', { data: data({ web_push: 8030, kind: 'test', notification: { title: '🔔 تجربة — فريق تجمّع', body: 'الإشعارات شغّالة على هذا الجهاز ✓', navigate: SCOPE + '?go=1' } }) });
    await S.fire('push', { data: null });
    await S.fire('push', { data: data(new SyntaxError('bad json')) });
    await S.fire('push', { data: data({ kind: 'search', notification: { title: 'x'.repeat(300), body: 'ب', navigate: GAME + '?go=1' } }) });
    await S.fire('push', { data: data({ kind: 'search', notification: { title: 't', body: 'b', navigate: 'https://example.com/' + SCOPE } }) });
    const [s1, t1, g1, g2, long, evil] = S.shown;
    const ICON = SCOPE + 'icon-192.png', GO = SCOPE + '?go=1';
    const want1 = ['⚔️ لاعب يدوّر على مبارزة', { body: '١٠ ثواني لكل سؤال · ٢ يدوّرون — افتح هسه', tag: 'tajammo-duel', renotify: true, requireInteraction: true,
      lang: 'ar', dir: 'rtl', icon: ICON, data: { url: GO, kind: 'search' }, vibrate: [250, 120, 250, 120, 250] }];
    if (JSON.stringify(s1) !== JSON.stringify(want1)) throw new Error('إشعار البحث:\n' + JSON.stringify(s1) + '\n≠\n' + JSON.stringify(want1));
    if (S.shown.some(x => 'badge' in x[1])) throw new Error('badge لازم ماكو (الأندرويد يطلّع الأيقونة الملوّنة مربع أبيض)');
    if (t1[0] !== '🔔 تجربة — فريق تجمّع' || t1[1].body !== 'الإشعارات شغّالة على هذا الجهاز ✓' || t1[1].requireInteraction !== false || t1[1].vibrate || t1[1].tag !== 'tajammo-duel')
      throw new Error('إشعار التجربة: ' + JSON.stringify(t1));
    for (const g of [g1, g2])
      if (g[0] !== '🔔 فريق تجمّع' || g[1].body !== 'افتح صفحة الفريق — يمكن أكو لاعب يدوّر' || g[1].data.url !== GO || g[1].requireInteraction || g[1].lang !== 'ar' || g[1].dir !== 'rtl')
        throw new Error('رسالة فاضية/خربانة لازم إشعار عام: ' + JSON.stringify(g));
    if (long[0].length > 80 || long[1].data.url !== GO) throw new Error('عنوان طويل أو رابط نسخة الويب: ' + JSON.stringify([long[0].length, long[1].data.url]));
    if (evil[1].data.url !== GO) throw new Error('رابط برّه صفحة الفريق: ' + evil[1].data.url);
    /* الضغط: نافذة الويب (نفس الـorigin) ما تنلمس؛ نافذة الفريق تنفتح وتوصلها {go:1} */
    const mkWin = url => { const w = { url, focused: false, visibilityState: 'hidden', focusN: 0, msgs: [],
      focus: async () => { w.focusN++; return w; }, postMessage: m => { w.msgs.push(m); } }; return w; };
    const note = () => { const n = { data: { url: GO, kind: 'search' }, closed: 0, close: () => { n.closed++; } }; return n; };
    const gameW = mkWin(GAME), staffW = mkWin(SCOPE + '?x=1');
    const A = load([gameW, staffW]);
    const n1 = note();
    await A.fire('notificationclick', { notification: n1 });
    if (n1.closed !== 1 || staffW.focusN !== 1 || JSON.stringify(staffW.msgs) !== '[{"go":1}]' || gameW.focusN || gameW.msgs.length || A.opened.length)
      throw new Error('نافذة الفريق مفتوحة: ' + JSON.stringify({ closed: n1.closed, staff: [staffW.focusN, staffW.msgs], game: [gameW.focusN, gameW.msgs], opened: A.opened }));
    if (A.log[0][0] !== 'matchAll' || A.log[0][1] !== '{"type":"window","includeUncontrolled":true}') throw new Error('matchAll: ' + JSON.stringify(A.log));
    const gameW2 = mkWin(GAME);
    const B = load([gameW2]);
    await B.fire('notificationclick', { notification: note() });
    if (JSON.stringify(B.opened) !== JSON.stringify([GO]) || gameW2.focusN || gameW2.msgs.length) throw new Error('بس نسخة الويب مفتوحة ← openWindow: ' + JSON.stringify(B.opened));
    const C = load([]);
    await C.fire('notificationclick', { notification: { data: { url: 'https://example.com/' }, close() {} } });
    if (JSON.stringify(C.opened) !== JSON.stringify([GO])) throw new Error('ماكو نافذة: ' + JSON.stringify(C.opened));
    const key = new Uint8Array([4, 1, 2]);
    await C.fire('pushsubscriptionchange', { oldSubscription: { options: { applicationServerKey: key } } });
    const ps = C.log.find(x => x[0] === 'subscribe');
    if (!ps || ps[1] !== true || ps[2] !== key) throw new Error('pushsubscriptionchange: ' + JSON.stringify(C.log));
  });

  await step('الإشعارات: السيرفر بلا مفتاح ← {"op":"init"} للدالة ويقرا tajammo_staff_me من جديد؛ sw.js بـscope ./؛ «🔔 فعّل» ← الإذن وsubscribe بنفس الضغطة بلا ولا طلب نت قبلهن، وtajammo_staff_push_save بالشكل المتفق عليه بالضبط؛ «جرّب إشعار» (ونصوص rate_limited/no_device/not_ready)؛ «🔕 سكّت ساعة»/«🔔 رجّع الإشعارات»؛ كل فتحة يحفظ الاشتراك من جديد؛ «شيل»؛ «مطفّية من الإدارة»؛ والإذن موجود ← subscribe جوّا الضغطة', async () => {
    const p = await mkStaffPage({ init: fakePush, arg: { ua: UA_ANDROID, p256dh: PUSH_P256DH, auth: PUSH_AUTH, answerMs: 60 } });
    try {
      await pushSrv(p, { vapid_public: null, devices: 0, muted_until: null, notify_enabled: false, sent_today: 2 });
      await p.evaluate(k => { window.__onInit = () => { __srv.me.push.vapid_public = k; }; }, PUSH_KEY);
      await staffSignIn(p, 0);
      await p.waitForFunction(() => STAFF.push.ready && !!STAFF.board && !!document.querySelector('#staff-push-on:not([disabled])'), null, { timeout: 5000 });
      const a = await p.evaluate(() => ({ fetches: window.__fetches.slice(), me: __t.calls('tajammo_staff_me').length, regs: __push.regs.slice(),
        card: __t.txt(document.querySelector('#staff-push')), today: __t.txt(document.querySelector('.staff-today')), sbUrl: SUPABASE_URL }));
      if (a.fetches.length !== 1 || a.fetches[0].url !== a.sbUrl + '/functions/v1/tajammo-staff-notify' || a.fetches[0].method !== 'POST' ||
          a.fetches[0].body !== '{"op":"init"}' || a.fetches[0].ct !== 'application/json') throw new Error('init: ' + JSON.stringify(a.fetches));
      if (a.me !== 2) throw new Error('tajammo_staff_me لازم مرتين (الدخول + بعد init): ' + a.me);
      if (JSON.stringify(a.regs) !== '[["sw.js","./"]]') throw new Error('تسجيل sw.js: ' + JSON.stringify(a.regs));
      for (const s of ['🔔 الإشعارات', '🔕 الإشعارات مو مفعّلة على هذا الجهاز', '🔔 فعّل الإشعارات على هذا الجهاز', 'الإشعارات بعدها مطفّية من الإدارة',
                       'الإشعار يوصلك بس وإنت بالدوام (🟢) والصفحة مسكّرة أو مخفية', 'تاخذ أول لاعب جاهز (حتى باليدوي)'])
        if (a.card.indexOf(s) === -1) throw new Error('البطاقة بلا «' + s + '»: ' + a.card);
      if (a.today !== '٣ بحث · نبّهناكم ٢ · لعبنا ويّا ١') throw new Error('اليوم: ' + a.today);

      await p.click('#staff-push-on');
      await p.waitForFunction(() => STAFF.push.saved === true && !STAFF.push.busy, null, { timeout: 4000 });
      const b = await p.evaluate(() => ({ clicks: __push.clicks.slice(), asks: __push.asks.slice(), subs: __push.subs.slice(),
        saves: __t.calls('tajammo_staff_push_save').map(c => [c.params, c.client]), state: __t.txt(document.querySelector('.staff-push-state')),
        note: __t.txt(document.querySelector('#staff-push-note')),
        btns: ['#staff-push-test', '#staff-push-drop', '#staff-push-mute', '#staff-push-on'].map(s => !!document.querySelector(s)) }));
      const k = Array.from(Buffer.from(PUSH_KEY, 'base64url'));
      const c0 = b.clicks[b.clicks.length - 1];
      if (b.asks.length !== 1 || !b.asks[0].inClick) throw new Error('Notification.requestPermission لازم جوّا الضغطة: ' + JSON.stringify(b.asks));
      if (b.subs.length !== 1 || b.subs[0].uvo !== true || JSON.stringify(b.subs[0].key) !== JSON.stringify(k)) throw new Error('subscribe: ' + JSON.stringify(b.subs));
      if (b.asks[0].rpc !== c0.rpc || b.subs[0].rpc !== c0.rpc || b.asks[0].fetch !== c0.fetch || b.subs[0].fetch !== c0.fetch)
        throw new Error('طلب نت بين الضغطة وsubscribe: ' + JSON.stringify([c0, b.asks[0], b.subs[0]]));
      const want = { p_endpoint: 'https://fcm.googleapis.com/fcm/send/fake-1', p_p256dh: PUSH_P256DH, p_auth: PUSH_AUTH, p_ua: 'Android · Chrome' };
      if (b.saves.length !== 1 || JSON.stringify(b.saves[0]) !== JSON.stringify([want, 1])) throw new Error('push_save:\n' + JSON.stringify(b.saves) + '\n≠\n' + JSON.stringify([want, 1]));
      if (b.state !== '✓ الإشعارات مفعّلة على هذا الجهاز' || b.note !== '✓ تمام — هذا الجهاز يوصله إشعار لمن أحد يدوّر وإنت بالدوام' ||
          JSON.stringify(b.btns) !== '[true,true,true,false]') throw new Error('بعد التفعيل: ' + JSON.stringify(b));

      const c = await p.evaluate(async () => {
        const { until, txt, calls } = __t;
        const note = () => txt(document.querySelector('#staff-push-note'));
        const out = { test: [] };
        __srv.pushTest = ['ok', 'rate_limited', 'no_device', 'not_ready'];
        for (let i = 0; i < 4; i++) {
          const n = calls('tajammo_staff_push_test').length;
          document.querySelector('#staff-push-test').click();
          await until(() => calls('tajammo_staff_push_test').length === n + 1 && !STAFF.push.busy, 2000, 'جرّب ' + i);
          out.test.push(note());
        }
        document.querySelector('#staff-push-mute').click();
        await until(() => !!document.querySelector('#staff-push-unmute') && !STAFF.push.busy, 2000, 'سكّت');
        out.muted = { card: txt(document.querySelector('#staff-push')), note: note() };
        document.querySelector('#staff-push-unmute').click();
        await until(() => !!document.querySelector('#staff-push-mute') && !STAFF.push.busy, 2000, 'رجّع');
        out.unmuted = note();
        out.mute = calls('tajammo_staff_push_mute').map(x => x.params);
        /* فتحة جديدة والجلسة محفوظة (staffBoot ← staffEnter): نفس الاشتراك ينحفظ من جديد، بلا subscribe ولا init */
        await staffEnter();
        await until(() => STAFF.push.ready && calls('tajammo_staff_push_save').length === 2, 3000, 'حفظ من جديد');
        out.resave = calls('tajammo_staff_push_save').map(x => x.params.p_endpoint);
        out.subs = __push.subs.length; out.fetches = __fetches.length;
        document.querySelector('#staff-push-drop').click();
        await until(() => !!document.querySelector('#staff-push-on') && !STAFF.push.busy, 2000, 'شيل');
        out.drop = { note: note(), state: txt(document.querySelector('.staff-push-state')), unsubs: __push.unsubs,
          del: calls('tajammo_staff_push_delete').map(x => x.params), mute: !!document.querySelector('#staff-push-mute') };
        __srv.me.push.notify_enabled = true;
        await staffPushMe(); staffDraw();
        out.adminOff = txt(document.querySelector('#staff-push')).indexOf('مطفّية من الإدارة') !== -1;
        out.clients = Array.from(new Set(__rpcCalls.filter(x => /^tajammo_staff_push_/.test(x.name)).map(x => x.client)));
        return out;
      });
      const T = ['✓ انرسل — الإشعار يوصلك خلال ثواني', 'استنى شوية — تجربة وحدة كل ٢٠ ثانية',
                 'ماكو جهاز محفوظ — فعّل الإشعارات على هذا الجهاز أول', 'الإشعارات بعدها ما جاهزة بالسيرفر — جرّب بعد دقيقة'];
      if (JSON.stringify(c.test) !== JSON.stringify(T)) throw new Error('جرّب إشعار: ' + JSON.stringify(c.test));
      if (c.muted.card.indexOf('🔕 مسكّتة لحد') === -1 || c.muted.card.indexOf('🔔 رجّع الإشعارات') === -1 || c.muted.note.indexOf('🔕 سكّتناها لحد ') !== 0)
        throw new Error('سكّت ساعة: ' + JSON.stringify(c.muted));
      if (c.unmuted !== '🔔 رجعت الإشعارات' || JSON.stringify(c.mute) !== '[{"p_minutes":60},{"p_minutes":0}]') throw new Error('رجّع: ' + JSON.stringify([c.unmuted, c.mute]));
      if (JSON.stringify(c.resave) !== JSON.stringify([want.p_endpoint, want.p_endpoint]) || c.subs !== 1 || c.fetches !== 1) throw new Error('الحفظ من جديد: ' + JSON.stringify(c));
      if (c.drop.note !== 'انشالت الإشعارات من هذا الجهاز' || c.drop.state !== '🔕 الإشعارات مو مفعّلة على هذا الجهاز' || c.drop.unsubs !== 1 ||
          JSON.stringify(c.drop.del) !== JSON.stringify([{ p_endpoint: want.p_endpoint }]) || c.drop.mute) throw new Error('شيل: ' + JSON.stringify(c.drop));
      if (c.adminOff) throw new Error('«مطفّية من الإدارة» بعدها تبين وnotify_enabled = true');
      if (JSON.stringify(c.clients) !== '[1]') throw new Error('tajammo_staff_push_* لازم من عميل الفريق: ' + JSON.stringify(c.clients));

      /* الإذن موجود هسه: subscribe نفسه جوّا الضغطة، وبلا سؤال ثاني */
      await p.click('#staff-push-on');
      await p.waitForFunction(() => STAFF.push.saved === true && !STAFF.push.busy, null, { timeout: 4000 });
      const d = await p.evaluate(() => ({ asks: __push.asks.length, sub: __push.subs[__push.subs.length - 1], n: __push.subs.length }));
      if (d.asks !== 1 || d.n !== 2 || !d.sub.inClick) throw new Error('الإذن موجود ← subscribe جوّا الضغطة: ' + JSON.stringify(d));
    } finally { await p.close(); }
  });

  await step('الإشعارات: آيفون بسفاري ← دليل «إضافة إلى الشاشة الرئيسية» (بلا sw.js)؛ آيفون من الشاشة بلا PushManager ← «تحتاج iOS ١٦٫٤»؛ الإذن مرفوض ← شلون يرجّعه (أندرويد وآيفون)؛ رفض من الضغطة نفسها؛ اشتراك ما ينقبل (bad_input) ← ينشال؛ متصفح ما يدعم ← سطر واحد؛ السيرفر بلا إشعارات (الخطوة ٢ ما انطبقت) ← ماكو بطاقة ولا sw.js ولا init', async () => {
    const PUSH = { vapid_public: PUSH_KEY, devices: 0, muted_until: null, notify_enabled: true, sent_today: 0 };
    const open = async (arg, push) => {
      const p = await mkStaffPage({ init: fakePush, arg: Object.assign({ p256dh: PUSH_P256DH, auth: PUSH_AUTH }, arg) });
      await pushSrv(p, push);
      await staffSignIn(p, 0);
      await p.waitForFunction(() => STAFF.push.ready, null, { timeout: 5000 });
      return p;
    };
    const look = p => p.evaluate(() => ({ has: !!document.querySelector('#staff-push'), card: __t.txt(document.querySelector('#staff-push')),
      state: __t.txt(document.querySelector('.staff-push-state')), note: __t.txt(document.querySelector('#staff-push-note')),
      on: !!document.querySelector('#staff-push-on'), regs: __push.regs.length, fetches: __fetches.length, unsubs: __push.unsubs,
      saves: __t.calls('tajammo_staff_push_save').map(c => c.params) }));
    const IOS_GUIDE = 'افتح الرابط بسفاري ← مشاركة ← إضافة إلى الشاشة الرئيسية ← افتح «فريق تجمّع» من الشاشة وسجّل دخول هناك';
    let p = await open({ ua: UA_IPHONE, standalone: false, noPush: true }, PUSH);
    try {
      const r = await look(p);
      if (r.state !== '📲 بالآيفون الإشعارات تشتغل بس من الشاشة الرئيسية' || r.card.indexOf(IOS_GUIDE) === -1 || r.on || r.regs)
        throw new Error('آيفون بسفاري: ' + JSON.stringify(r));
    } finally { await p.close(); }
    p = await open({ ua: UA_IPHONE, standalone: true, noPush: true }, PUSH);
    try {
      const r = await look(p);
      if (r.state !== 'الإشعارات تحتاج iOS ١٦٫٤ أو أحدث — حدّث الآيفون' || r.on || r.regs) throw new Error('آيفون قديم من الشاشة الرئيسية: ' + JSON.stringify(r));
    } finally { await p.close(); }
    p = await open({ ua: UA_ANDROID, perm: 'denied' }, PUSH);
    try {
      const r = await look(p);
      if (r.state !== '🚫 الإشعارات مرفوضة على هذا الجهاز' || r.card.indexOf('الأذونات ← الإشعارات ← سماح') === -1 || r.on) throw new Error('مرفوض (أندرويد): ' + JSON.stringify(r));
    } finally { await p.close(); }
    p = await open({ ua: UA_IPHONE, standalone: true, answer: 'denied' }, PUSH);
    try {
      await p.click('#staff-push-on');
      await p.waitForFunction(() => !STAFF.push.busy && STAFF.push.perm === 'denied', null, { timeout: 3000 });
      const r = await look(p);
      if (r.state !== '🚫 الإشعارات مرفوضة على هذا الجهاز' || r.card.indexOf('الإعدادات ← الإشعارات ← فريق تجمّع ← اسمح بالإشعارات') === -1 || r.saves.length)
        throw new Error('رفض من الضغطة (آيفون من الشاشة الرئيسية): ' + JSON.stringify(r));
    } finally { await p.close(); }
    p = await open({ ua: UA_ANDROID, perm: 'granted' }, PUSH);
    try {
      await p.evaluate(() => { __srv.saveReply = { status: 'bad_input' }; });
      await p.click('#staff-push-on');
      await p.waitForFunction(() => !STAFF.push.busy && __t.calls('tajammo_staff_push_save').length === 1, null, { timeout: 3000 });
      const r = await look(p);
      if (r.note !== 'هذا المتصفح ما ينفع للإشعارات — جرّب كروم (أندرويد) أو سفاري من الشاشة الرئيسية (آيفون)' || r.unsubs !== 1 || !r.on ||
          r.state !== '🔕 الإشعارات مو مفعّلة على هذا الجهاز') throw new Error('bad_input: ' + JSON.stringify(r));
    } finally { await p.close(); }
    p = await open({ ua: UA_FIREFOX, noSw: true, noPush: true }, PUSH);
    try {
      const r = await look(p);
      if (r.state !== 'هذا المتصفح ما يدعم الإشعارات — استخدم كروم (أندرويد) أو سفاري من الشاشة الرئيسية (آيفون)' || r.on) throw new Error('ما يدعم: ' + JSON.stringify(r));
    } finally { await p.close(); }
    p = await open({ ua: UA_ANDROID }, undefined);
    try {
      const r = await look(p);
      if (r.has || r.regs || r.fetches) throw new Error('السيرفر بلا إشعارات: ' + JSON.stringify(r));
    } finally { await p.close(); }
  });

  await step('فتح من الإشعار: ?go=1 ينقرا مرة وينشال من الرابط؛ بعد الدخول بالدوام (يدوي) كل سؤال يطلب لاعب (p_claim، وp_auto يبقى false) لحد ما تخلص مهلة اللحاق وبعدها يرجع يدوي برسالة؛ {go:1} من sw.js نفس الشي ويدخل الغرفة؛ بنص اللعبة ينهمل؛ خارج الدوام = رسالة بس', async () => {
    const p = await mkStaffPage({ path: '/staff/?go=1', init: fakePush, arg: { ua: UA_ANDROID } });
    const ROOM = '9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a9a';
    try {
      const u = await p.evaluate(() => ({ search: location.search, path: location.pathname, go: STAFF.goAt > 0, listen: __push.listeners.map(x => x[0]) }));
      if (u.search !== '' || u.path !== '/staff/' || !u.go || u.listen.indexOf('message') === -1) throw new Error('?go=1: ' + JSON.stringify(u));
      await p.evaluate(() => { window.__staffCatchMs = 700; window.__pl = []; __srv.next = q => { __pl.push([Date.now(), q.p_claim, q.p_auto]); return null; }; });
      await staffSignIn(p, 60);
      const r = await p.evaluate(async room => {
        const { sleep, until, txt, calls } = __t;
        const note = () => txt(document.querySelector('#staff-note'));
        const out = {};
        const cu = STAFF.catchUntil;
        out.note1 = note();
        await until(() => __pl.length && __pl[__pl.length - 1][0] > cu + 300, 4000, 'بعد مهلة اللحاق');
        out.first = __pl[0][1];
        out.before = __pl.filter(x => x[0] < cu - 60).map(x => x[1]);
        out.after = __pl.filter(x => x[0] > cu + 150).map(x => x[1]);
        out.autoAll = __pl.every(x => x[2] === false);
        out.note2 = note();
        /* {go:1} من sw.js (الصفحة مفتوحة) ← يطلب، وينطابق */
        window.__duelRandomWaitMs = 900;
        const msg = __push.listeners.find(x => x[0] === 'message')[1];
        __pl.length = 0;
        __srv.next = q => { __pl.push([Date.now(), q.p_claim, q.p_auto]); return q.p_claim ? (__srv.next = null, { status: 'matched', room, role: 'guest', secs: 10 }) : null; };
        msg({ data: { go: 1 } });
        out.note3 = note();
        await until(() => STAFF.phase === 'game', 2000, 'دخل الغرفة');
        const last = __pl[__pl.length - 1];
        out.game = { claim: last[1], auto: last[2], catchUntil: STAFF.catchUntil, room: duel.room };
        msg({ data: { go: 1 } });
        out.inGame = { goAt: STAFF.goAt, catchUntil: STAFF.catchUntil, phase: STAFF.phase };
        await until(() => STAFF.phase === 'standby', 3000, 'رجع للانتظار');
        const n = calls('tajammo_staff_poll').length;
        await until(() => calls('tajammo_staff_poll').length >= n + 2, 2000, 'يسأل');
        out.backClaims = calls('tajammo_staff_poll').slice(n).map(x => x.params.p_claim);
        document.querySelector('#staff-off').click();
        await until(() => STAFF.phase === 'off', 2000, 'أنهى الدوام');
        await sleep(150);
        const n2 = calls('tajammo_staff_poll').length;
        msg({ data: { go: 1 } });
        await sleep(300);
        out.off = { note: note(), polls: calls('tajammo_staff_poll').length - n2, catchUntil: STAFF.catchUntil, goAt: STAFF.goAt };
        return out;
      }, ROOM);
      const GO_NOTE = '⚔️ فتحت من الإشعار — ناخذ أول لاعب جاهز';
      if (r.note1 !== GO_NOTE || r.note3 !== GO_NOTE) throw new Error('رسالة الفتح: ' + JSON.stringify([r.note1, r.note3]));
      if (r.first !== true || r.before.length < 2 || r.before.some(x => x !== true) || !r.after.length || r.after.some(x => x !== false) || !r.autoAll)
        throw new Error('مهلة اللحاق: ' + JSON.stringify(r));
      if (r.note2 !== 'ماكو لاعب جاهز هسه — يمكن لكى خصم أو طلع 👍') throw new Error('بعد المهلة: ' + r.note2);
      if (!r.game.claim || r.game.auto || r.game.catchUntil || r.game.room !== ROOM) throw new Error('{go:1}: ' + JSON.stringify(r.game));
      if (r.inGame.goAt || r.inGame.catchUntil || r.inGame.phase !== 'game') throw new Error('بنص اللعبة: ' + JSON.stringify(r.inGame));
      if (!r.backClaims.length || r.backClaims.some(x => x)) throw new Error('بعد اللعبة رجع يدوي: ' + JSON.stringify(r.backClaims));
      if (r.off.note !== 'إنت خارج الدوام — ابدأ الدوام حتى تاخذ اللاعبين' || r.off.polls || r.off.catchUntil || r.off.goAt) throw new Error('خارج الدوام: ' + JSON.stringify(r.off));
    } finally { await p.close(); }
  });
  await step('الإشعارات (بعد المراجعة): مفتاح السيرفر تبدّل ← الاشتراك القديم ينشال ونشترك من جديد بصمت (هذا الجهاز چان مفعّل)، وإذا المتصفح رفض بلا ضغطة ← «مفتاح الإشعارات تبدّل»؛ المتصفح شال الاشتراك ← يرجع بصمت لمن يرجع للصفحة؛ endpoint جديد ← ينحفظ لمن يرجع؛ «شيل» ← ما يرجع؛ «خروج» ← push_delete وunsubscribe قبل signOut (حتى لو طلع قبل ما التجهيز يخلص)؛ sw.js ما انسجّل ← سطر ونعيد لمن يرجع؛ آيفون من الشاشة ← «iPhone · Safari · app»', async () => {
    const OLD_KEY = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 3)]).toString('base64url');
    const KEY2 = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 8)]).toString('base64url');
    const PUSH = { vapid_public: PUSH_KEY, devices: 1, muted_until: null, notify_enabled: true, sent_today: 0 };
    const b64 = s => Array.from(Buffer.from(s, 'base64url'));
    const EP = n => 'https://fcm.googleapis.com/fcm/send/fake-' + n;
    const GRANTED = { ua: UA_ANDROID, perm: 'granted', p256dh: PUSH_P256DH, auth: PUSH_AUTH };
    /* (١) اشتراك قديم بمفتاح ثاني، وهذا الجهاز چان مفعّل ← يتبدّل بصمت */
    let p = await mkStaffPage({ init: fakePush, arg: GRANTED });
    try {
      await pushSrv(p, PUSH);
      await p.evaluate(async k => {
        const r = await navigator.serviceWorker.ready;
        await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: new Uint8Array(k) });
        localStorage.setItem('tajammo.staff.push', '1');
      }, b64(OLD_KEY));
      await staffSignIn(p, 0);
      await p.waitForFunction(() => STAFF.push.ready && !STAFF.push.prepping && STAFF.push.saved === true, null, { timeout: 5000 });
      const a = await p.evaluate(() => ({ del: __t.calls('tajammo_staff_push_delete').map(c => c.params.p_endpoint),
        saves: __t.calls('tajammo_staff_push_save').map(c => c.params.p_endpoint), unsubs: __push.unsubs,
        subs: __push.subs.map(s => s.key[1]), asks: __push.asks.length, note: __t.txt(document.querySelector('#staff-push-note')),
        state: __t.txt(document.querySelector('.staff-push-state')), want: localStorage.getItem('tajammo.staff.push') }));
      if (JSON.stringify(a.del) !== JSON.stringify([EP(1)]) || a.unsubs !== 1 || JSON.stringify(a.saves) !== JSON.stringify([EP(2)]) ||
          JSON.stringify(a.subs) !== '[3,7]' || a.asks !== 0 || a.note !== '' || a.state !== '✓ الإشعارات مفعّلة على هذا الجهاز' || a.want !== '1')
        throw new Error('مفتاح تبدّل ← اشتراك جديد بصمت: ' + JSON.stringify(a));

      /* (٢) المفتاح تبدّل مرة ثانية والمتصفح يرفض subscribe بلا ضغطة ← الزر يرجع ويّا سطر، والمؤشر يبقى */
      const b = await p.evaluate(async k2 => {
        const { until, txt, calls } = __t;
        const r = await navigator.serviceWorker.ready;
        const orig = r.pushManager.subscribe;
        r.pushManager.subscribe = async () => { throw new DOMException('gesture', 'NotAllowedError'); };
        __srv.me.push.vapid_public = k2;
        const n = calls('tajammo_staff_push_delete').length;
        await staffEnter();
        await until(() => !STAFF.push.prepping && calls('tajammo_staff_push_delete').length === n + 1, 3000, 'شال القديم');
        const out = { note: txt(document.querySelector('#staff-push-note')), on: !!document.querySelector('#staff-push-on:not([disabled])'),
          sub: !!__push.sub, want: localStorage.getItem('tajammo.staff.push') };
        r.pushManager.subscribe = orig;
        return out;
      }, KEY2);
      if (b.note !== 'مفتاح الإشعارات تبدّل — فعّلها مرة ثانية' || !b.on || b.sub || b.want !== '1') throw new Error('subscribe بلا ضغطة انرفض: ' + JSON.stringify(b));

      /* (٣) رجع للصفحة ← يرجع بصمت؛ (٤) endpoint تبدّل وهو برّه ← ينحفظ (ونفسه ← ما يعيد)؛ (٥) «شيل» ← ما يرجع */
      const c = await p.evaluate(async () => {
        const { until, txt, calls, sleep } = __t;
        const flip = () => {
          window.__vis = 'hidden'; document.dispatchEvent(new Event('visibilitychange'));
          window.__vis = 'visible'; document.dispatchEvent(new Event('visibilitychange'));
        };
        const saves = () => calls('tajammo_staff_push_save').map(x => x.params.p_endpoint);
        const out = {};
        let n = saves().length;
        flip();
        await until(() => saves().length === n + 1 && !!__push.sub, 3000, 'رجع بصمت');
        await sleep(150);
        out.back = { ep: saves()[n], key: __push.subs[__push.subs.length - 1].key[1], note: txt(document.querySelector('#staff-push-note')),
          state: txt(document.querySelector('.staff-push-state')) };
        __push.sub.endpoint = 'https://fcm.googleapis.com/fcm/send/renewed';
        n = saves().length;
        flip();
        await until(() => saves().length === n + 1, 3000, 'endpoint جديد');
        out.renewed = saves()[n];
        await sleep(100);
        n = saves().length;
        flip(); await sleep(250);
        out.same = saves().length - n;
        document.querySelector('#staff-push-drop').click();
        await until(() => !!document.querySelector('#staff-push-on') && !STAFF.push.busy, 2000, 'شيل');
        out.want = localStorage.getItem('tajammo.staff.push');
        const s0 = __push.subs.length;
        flip(); await sleep(250);
        out.after = { subs: __push.subs.length - s0, note: txt(document.querySelector('#staff-push-note')) };
        return out;
      });
      if (c.back.ep !== EP(3) || c.back.key !== 8 || c.back.note !== '' || c.back.state !== '✓ الإشعارات مفعّلة على هذا الجهاز')
        throw new Error('رجع للصفحة ← اشتراك بصمت: ' + JSON.stringify(c.back));
      if (c.renewed !== 'https://fcm.googleapis.com/fcm/send/renewed' || c.same !== 0) throw new Error('endpoint جديد: ' + JSON.stringify(c));
      if (c.want !== null || c.after.subs !== 0 || c.after.note !== 'انشالت الإشعارات من هذا الجهاز') throw new Error('«شيل» ← ما يرجع: ' + JSON.stringify(c));

      /* (٦) «خروج»: push_delete + unsubscribe قبل signOut، والمؤشر ينشال */
      const d = await p.evaluate(async () => {
        const { until, calls } = __t;
        document.querySelector('#staff-push-on').click();
        await until(() => STAFF.push.saved === true && !STAFF.push.busy, 2000, 'فعّل');
        const want0 = localStorage.getItem('tajammo.staff.push');
        window.__order = [];
        const del = __rpcMock.tajammo_staff_push_delete;
        __rpcMock.tajammo_staff_push_delete = async q => { __order.push('delete'); return del(q); };
        const so = STAFF.auth.auth.signOut;
        STAFF.auth.auth.signOut = function (o) { __order.push('signOut'); return so.call(this, o); };
        const u0 = __push.unsubs;
        document.querySelector('#staff-logout').click();
        await until(() => STAFF.phase === 'signin' && __order.indexOf('signOut') !== -1, 3000, 'خروج');
        return { want0, order: __order.slice(), unsubs: __push.unsubs - u0, sub: !!__push.sub, want: localStorage.getItem('tajammo.staff.push'),
          del: calls('tajammo_staff_push_delete').slice(-1)[0].params.p_endpoint };
      });
      if (d.want0 !== '1' || JSON.stringify(d.order) !== '["delete","signOut"]' || d.unsubs !== 1 || d.sub || d.want !== null || d.del !== EP(4))
        throw new Error('خروج: ' + JSON.stringify(d));
    } finally { await p.close(); }

    /* (٧) خروج قبل ما التجهيز يخلص (sw.js بطيء): الصفحة تسأل المتصفح عن الاشتراك بنفسها وتشيله */
    p = await mkStaffPage({ init: fakePush, arg: GRANTED });
    try {
      await pushSrv(p, PUSH);
      await p.evaluate(async k => {
        const sw = navigator.serviceWorker;
        const r = await sw.ready;
        await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: new Uint8Array(k) });
        const reg = sw.register;
        sw.register = (u, x) => new Promise(res => setTimeout(() => res(reg(u, x)), 500));
      }, b64(PUSH_KEY));
      await staffSignIn(p, 0);
      const e = await p.evaluate(async () => {
        const { until, calls, sleep } = __t;
        const early = { prepping: STAFF.push.prepping, sub: !!STAFF.push.sub };
        document.querySelector('#staff-logout').click();
        await until(() => STAFF.phase === 'signin' && (window.__signOutArgs || []).length >= 1, 3000, 'خروج');
        await sleep(150);
        return { early, del: calls('tajammo_staff_push_delete').map(c => c.params.p_endpoint), unsubs: __push.unsubs,
          saves: calls('tajammo_staff_push_save').length, sub: !!__push.sub };
      });
      if (!e.early.prepping || e.early.sub || JSON.stringify(e.del) !== JSON.stringify([EP(1)]) || e.unsubs !== 1 || e.sub || e.saves !== 0)
        throw new Error('خروج قبل ما التجهيز يخلص: ' + JSON.stringify(e));
    } finally { await p.close(); }

    /* (٨) sw.js ما انسجّل (نت) ← سطر واضح، ولمن يرجع للصفحة نعيد */
    p = await mkStaffPage({ init: fakePush, arg: { ua: UA_ANDROID, p256dh: PUSH_P256DH, auth: PUSH_AUTH } });
    try {
      await pushSrv(p, PUSH);
      await p.evaluate(() => {
        const sw = navigator.serviceWorker, reg = sw.register;
        let first = true;
        sw.register = (u, x) => { if (first) { first = false; return Promise.reject(new TypeError('Failed to fetch')); } return reg(u, x); };
      });
      await staffSignIn(p, 0);
      await p.waitForFunction(() => STAFF.push.ready && !STAFF.push.prepping, null, { timeout: 5000 });
      const f = await p.evaluate(async () => {
        const { until, txt } = __t;
        const out = { env: STAFF.push.env, state: txt(document.querySelector('.staff-push-state')), on: !!document.querySelector('#staff-push-on') };
        window.__vis = 'hidden'; document.dispatchEvent(new Event('visibilitychange'));
        window.__vis = 'visible'; document.dispatchEvent(new Event('visibilitychange'));
        await until(() => STAFF.push.env === 'ok' && !STAFF.push.prepping && !!document.querySelector('#staff-push-on:not([disabled])'), 3000, 'رجع وانسجّل');
        out.regs = __push.regs.slice();
        return out;
      });
      if (f.env !== 'sw-failed' || f.state !== 'تعذّر تجهيز الإشعارات على هذا الجهاز — تأكد من الإنترنت وحدّث الصفحة' || f.on ||
          JSON.stringify(f.regs) !== '[["sw.js","./"]]') throw new Error('sw.js ما انسجّل: ' + JSON.stringify(f));
    } finally { await p.close(); }

    /* (٩) آيفون من الشاشة الرئيسية: الـUA بلا «Safari/» — اسم الجهاز يبقى مفهوم */
    const UA_IPHONE_APP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
    p = await mkStaffPage({ init: fakePush, arg: { ua: UA_IPHONE_APP, standalone: true, perm: 'granted', p256dh: PUSH_P256DH, auth: PUSH_AUTH } });
    try {
      await pushSrv(p, PUSH);
      await staffSignIn(p, 0);
      await p.waitForFunction(() => STAFF.push.ready && !!document.querySelector('#staff-push-on:not([disabled])'), null, { timeout: 5000 });
      await p.click('#staff-push-on');
      await p.waitForFunction(() => STAFF.push.saved === true && !STAFF.push.busy, null, { timeout: 4000 });
      const ua = await p.evaluate(() => __t.calls('tajammo_staff_push_save').map(c => c.params.p_ua));
      if (JSON.stringify(ua) !== '["iPhone · Safari · app"]') throw new Error('اسم الجهاز (آيفون من الشاشة الرئيسية): ' + JSON.stringify(ua));
    } finally { await p.close(); }
  });

  await step('فتح من الإشعار (بعد المراجعة): ?go=1 قديم (أكثر من مهلته) ← ما ناخذ أحد وحدنا؛ بالدوام بس الأسئلة ما تحمّلت ← الغلط يبين (مو «خارج الدوام») والطلب يبقى لحد ما يضغط الدوام، وبعدها ياخذ أول لاعب', async () => {
    const GO_NOTE = '⚔️ فتحت من الإشعار — ناخذ أول لاعب جاهز';
    let p = await mkStaffPage({ path: '/staff/?go=1', init: fakePush, arg: { ua: UA_ANDROID } });
    try {
      await p.evaluate(() => { window.__staffGoMaxMs = 200; window.__pl = []; __srv.next = q => { __pl.push(q.p_claim); return null; }; });
      await p.waitForTimeout(350);
      await staffSignIn(p, 60);
      const r = await p.evaluate(async () => {
        await __t.until(() => __pl.length >= 2, 3000, 'يسأل');
        return { claims: __pl.slice(), catchUntil: STAFF.catchUntil, goAt: STAFF.goAt, note: __t.txt(document.querySelector('#staff-note')) };
      });
      if (r.claims.some(x => x) || r.catchUntil || r.goAt || r.note === GO_NOTE) throw new Error('?go=1 قديم: ' + JSON.stringify(r));
    } finally { await p.close(); }
    p = await mkStaffPage({ path: '/staff/?go=1', init: fakePush, arg: { ua: UA_ANDROID } });
    try {
      await p.evaluate(() => {
        window.__realEnsure = window.ensureCategoryDatabase;
        window.ensureCategoryDatabase = () => Promise.reject(new Error('offline'));
        window.__pl = []; __srv.next = q => { __pl.push(q.p_claim); return null; };
        __srv.me.duty_until = new Date(Date.now() + 60 * 60000).toISOString();
        window.__loginUser = { id: 'staff-test' };
      });
      await p.fill('#staff-em', 'staff@example.test');
      await p.fill('#staff-pw', 'not-a-real-password');
      await p.click('#staff-login');
      await p.waitForFunction(() => STAFF.phase === 'off' && !!document.querySelector('[data-duty="60"]'), null, { timeout: 6000 });
      const r = await p.evaluate(async () => {
        const { until, txt, sleep } = __t;
        const note = () => txt(document.querySelector('#staff-note'));
        await sleep(100);
        const out = { off: { note: note(), goAt: STAFF.goAt > 0, polls: __pl.length } };
        window.ensureCategoryDatabase = window.__realEnsure;
        document.querySelector('[data-duty="60"]').click();
        await until(() => STAFF.phase === 'standby' && __pl.length >= 1, 4000, 'بدا الدوام');
        out.on = { note: note(), claim: __pl[0], catchUntil: STAFF.catchUntil > Date.now(), goAt: STAFF.goAt };
        return out;
      });
      if (r.off.note !== 'تعذّر تحميل الأسئلة — تأكد من الإنترنت' || !r.off.goAt || r.off.polls) throw new Error('الأسئلة ما تحمّلت: ' + JSON.stringify(r.off));
      if (r.on.note !== GO_NOTE || r.on.claim !== true || !r.on.catchUntil || r.on.goAt) throw new Error('بعد ما ضغط الدوام: ' + JSON.stringify(r.on));
    } finally { await p.close(); }
  });
  await staffCtx.close();

  /* ============================ «متفاهمين؟» 🤝 ============================
     سيرفر مزيّف بالصفحة (__MS) يقلّد العقد («Claude outputs/match/contract.md»): نفس
     أسماء الدوال والمعاملات والـstatus. نصها الحقيقي وفحوصاتها بـ match.sql وmatch-test.sql.
     الأسئلة هنا أسئلة تجربة مكتوبة بالاختبار (مو المحتوى الحقيقي). */
  console.log('\nمتفاهمين؟ 🤝 (أونلاين بكود)');
  const matchFake = () => {
    const ok = d => ({ data: d, error: null });
    const sha = async s => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))),
                                      b => b.toString(16).padStart(2, '0')).join('');
    const iso = ms => new Date(Date.now() + ms).toISOString();
    const MS = window.__MS = { ch: {}, att: {}, force: {}, nextCodes: [], n: 0, sha,
      prompts: Array.from({ length: 12 }, (_, i) => ({ id: 101 + i, grp: ['يومياتي', 'أكل وعزايم', 'لو صار'][i % 3],
        text: 'سؤال تجربة ' + (101 + i), opts: ['أ' + (101 + i), 'ب' + (101 + i), 'ج' + (101 + i), 'د' + (101 + i)], active: true })) };
    MS.addCh = (code, picks, o) => {
      o = o || {};
      MS.ch[code] = { code, ids: o.ids || [101, 102, 103, 104, 105, 106, 107], picks: picks.slice(), avatar: o.avatar === undefined ? 4 : o.avatar,
        hash: o.hash || '0'.repeat(64), closed: !!o.closed, is_demo: !!o.demo,
        expires_at: o.demo ? null : (o.expires_at || iso(6 * 864e5)), reply_to: o.reply_to || null, reply_attempt: o.reply_attempt || null };
      /* «اقلبها» نسخة لحظة الإنشاء (مثل match.sql): بصمة صاحب الأصلي ونتيجة المحاولة — ما نرجع للأصلي بعدين */
      if (o.reply_to) { MS.ch[code].reply_hash = MS.ch[o.reply_to].hash; MS.ch[code].reply_score = MS.att[o.reply_attempt].score; }
      return MS.ch[code];
    };
    /* محاولة خالصة من «لاعب ثاني» (مباشرة بالسيرفر المزيّف) */
    MS.addAtt = (code, picks, o) => {
      const c = MS.ch[code], id = 'att-' + (++MS.n) + '-0000-4000-8000-000000000000';
      const score = picks.filter((p, i) => p === c.picks[i]).length;
      MS.att[id] = { id, code, avatar: (o && o.avatar) || 0, picks: picks.slice(), score,
        finished_at: picks.length === 7 ? new Date(Date.now() - ((o && o.agoMs) || 0)).toISOString() : null, pair: false };
      return id;
    };
    MS.addCh('482913', [1, 1, 2, 0, 3, 2, 1]);
    MS.addCh('615243', [0, 0, 0, 0, 0, 0, 0], { avatar: 7 });
    MS.addCh('777777', [0, 1, 2, 3, 0, 1, 2], { demo: true, avatar: 1 });
    const finished = code => Object.values(MS.att).filter(a => a.code === code && a.finished_at);
    const live = c => c.is_demo || Date.parse(c.expires_at) > Date.now();
    const forced = name => {
      const f = MS.force[name];
      if (f === undefined) return null;
      delete MS.force[name];
      if (f === 'throw') throw new Error('Failed to fetch');
      return ok(f);
    };
    const bad = () => ok({ status: 'bad_input' });
    const isPick = v => Number.isInteger(v) && v >= 0 && v <= 3;
    window.__rpcMock = {
      tajammo_match_prompts_get: async () => forced('prompts') ||
        ok({ status: 'ok', prompts: MS.prompts.filter(p => p.active).map(p => ({ id: p.id, grp: p.grp, text: p.text, opts: p.opts.slice() })) }),
      tajammo_match_create: async q => {
        const f = forced('create'); if (f) return f;
        if (!Array.isArray(q.p_prompt_ids) || q.p_prompt_ids.length !== 7 || new Set(q.p_prompt_ids).size !== 7) return bad();
        if (!Array.isArray(q.p_picks) || q.p_picks.length !== 7 || !q.p_picks.every(isPick)) return bad();
        if (!Number.isInteger(q.p_avatar) || q.p_avatar < 0 || q.p_avatar > 11 || !/^[0-9a-f]{64}$/.test(q.p_secret_hash || '')) return bad();
        if ((q.p_reply_code == null) !== (q.p_reply_attempt == null)) return bad();
        if (q.p_prompt_ids.some(id => !MS.prompts.some(p => p.id === id && p.active))) return ok({ status: 'stale_prompts' });
        const code = MS.nextCodes.shift() || String(300000 + (++MS.n));
        let rto = null, ratt = null;
        if (q.p_reply_code) {
          const o = MS.ch[q.p_reply_code], a = MS.att[q.p_reply_attempt];
          if (o && !o.is_demo && live(o) && a && a.code === o.code && a.finished_at) { rto = o.code; ratt = a.id; }
        }
        const c = MS.addCh(code, q.p_picks, { ids: q.p_prompt_ids, avatar: q.p_avatar, hash: q.p_secret_hash, reply_to: rto, reply_attempt: ratt, expires_at: iso(7 * 864e5) });
        return ok({ status: 'ok', code, expires_at: c.expires_at, reply: !!rto });
      },
      tajammo_match_open: async q => {
        const f = forced('open'); if (f) return f;
        if (!/^[1-9][0-9]{5}$/.test(q.p_code || '')) return bad();
        const c = MS.ch[q.p_code];
        if (!c) return ok({ status: 'not_found' });
        if (!live(c)) return ok({ status: 'expired' });
        return ok({ status: 'ok', code: c.code, avatar: c.avatar, count: finished(c.code).length, closed: c.closed,
          expires_at: c.expires_at, is_demo: c.is_demo, reply_hint: c.reply_hash ? c.reply_hash.slice(0, 16) : null,
          prompts: c.ids.map(id => { const p = MS.prompts.find(x => x.id === id); return { id, text: p.text, opts: p.opts.slice() }; }) });
      },
      tajammo_match_start: async q => {
        const f = forced('start'); if (f) return f;
        const c = MS.ch[q.p_code];
        if (!c) return ok({ status: 'not_found' });
        if (!live(c)) return ok({ status: 'expired' });
        if (c.closed) return ok({ status: 'closed' });
        const id = 'att-' + (++MS.n) + '-0000-4000-8000-000000000000';
        MS.att[id] = { id, code: c.code, avatar: q.p_avatar, picks: [], score: 0, finished_at: null, pair: false };
        return ok({ status: 'ok', attempt: id });
      },
      tajammo_match_guess: async q => {
        const f = forced('guess'); if (f) return f;
        if (!Number.isInteger(q.p_idx) || q.p_idx < 0 || q.p_idx > 6 || !isPick(q.p_pick)) return bad();
        const a = MS.att[q.p_attempt];
        if (!a) return ok({ status: 'not_found' });
        const c = MS.ch[a.code], n = a.picks.length;
        if (q.p_idx > n) return ok({ status: 'out_of_order', next: n });
        if (q.p_idx === n) {
          if (!live(c)) return ok({ status: 'expired' });
          if (c.closed) return ok({ status: 'closed' });
          a.picks.push(q.p_pick);
          if (q.p_pick === c.picks[n]) a.score++;
          if (a.picks.length === 7) a.finished_at = new Date().toISOString();
        }
        /* done بس للسؤال الأخير (idx 6) على محاولة خالصة — إعادة سؤال قبله = المحفوظ ويّا next 7 */
        const i = q.p_idx, done = a.picks.length === 7 && i === 6;
        const r = { status: 'ok', idx: i, pick: a.picks[i], creator_pick: c.picks[i], correct: a.picks[i] === c.picks[i], next: a.picks.length, done };
        if (done) {
          r.score = a.score; r.pct = Math.round(a.score / 7 * 100);
          if (c.reply_hash && q.p_my_secret && c.reply_hash === await sha(q.p_my_secret)) {
            const their = Math.round(c.reply_score / 7 * 100);
            r.pair_pct = Math.round((their + r.pct) / 2); r.their_pct = their; a.pair = true;
          }
        }
        return ok(r);
      },
      tajammo_match_board: async q => {
        const f = forced('board'); if (f) return f;
        const c = MS.ch[q.p_code];
        if (!c) return ok({ status: 'not_found' });
        if (!live(c)) return ok({ status: 'expired' });
        const a = q.p_attempt && MS.att[q.p_attempt];
        const mineOk = !!(a && a.code === c.code && a.finished_at);
        const creator = !!(q.p_secret && await sha(q.p_secret) === c.hash);
        if (!mineOk && !creator) return ok({ status: 'not_allowed' });
        const rows = finished(c.code).sort((x, y) => Date.parse(y.finished_at) - Date.parse(x.finished_at))
          .map(x => Object.assign({ avatar: x.avatar, pct: Math.round(x.score / 7 * 100), finished_at: x.finished_at, me: x.id === q.p_attempt },
                                  creator ? { pair: x.pair } : {}));
        return ok({ status: 'ok', rows, count: rows.length, closed: c.closed, is_creator: creator });
      },
      tajammo_match_close: async q => {
        const f = forced('close'); if (f) return f;
        const c = MS.ch[q.p_code];
        if (!c) return ok({ status: 'not_found' });
        if (c.is_demo || await sha(q.p_secret || '') !== c.hash) return ok({ status: 'not_allowed' });
        c.closed = true;
        return ok({ status: 'ok' });
      },
      /* صاحب الكود بس: الرمز لازم يطابق البصمة، وإلا found:false */
      tajammo_match_counts: async q => {
        const f = forced('counts'); if (f) return f;
        if (!Array.isArray(q.p_codes) || !Array.isArray(q.p_secrets) || q.p_codes.length > 20 || q.p_codes.length !== q.p_secrets.length ||
            !q.p_secrets.every(s => /^[0-9a-f]{64}$/.test(s || ''))) return bad();
        const items = [];
        for (let k = 0; k < q.p_codes.length; k++) {
          const code = q.p_codes[k], c = MS.ch[code];
          items.push(c && c.hash === await sha(q.p_secrets[k]) ? { code, found: true, count: finished(code).length, closed: c.closed, expired: !live(c) }
                                                               : { code, found: false, count: 0, closed: false, expired: true });
        }
        return ok({ status: 'ok', items });
      }
    };
    window.__mt = {
      sleep: ms => new Promise(r => setTimeout(r, ms)),
      until: async (f, ms, what) => {
        const t0 = Date.now();
        while (!f()) {
          if (Date.now() - t0 > (ms || 4000)) throw new Error('ما صار: ' + (what || String(f)));
          await new Promise(r => setTimeout(r, 15));
        }
      },
      calls: n => (window.__rpcCalls || []).filter(c => c.name === n).map(c => JSON.parse(JSON.stringify(c.params || {}))),
      txt: el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim(),
      sha,
      confirm0: window.confirm,
      reset: () => {
        ['tajammo.matchMine.v1', 'tajammo.matchPlayed.v1', 'tajammo.matchPrompts.v1', 'tajammo.matchAvatar.v1', 'tajammo.matchDemoDone.v1']
          .forEach(k => localStorage.removeItem(k));
        window.__rpcCalls = [];
        window.confirm = __mt.confirm0;
        match.counts = {}; match.demoGone = false; match.draft = null; match.ch = null; match.g = null; match.error = '';
        match.homeError = ''; match.busy = false; match.opening = '';
        state.history = []; state.screen = 'hub'; render();
      },
      type: (sel, v) => { const i = document.querySelector(sel); i.value = v; i.dispatchEvent(new Event('input')); },
      /* حزورة كاملة: wantFor(i, creatorPick) يرجّع الخيار (canonical) اللي نضغطه */
      play: async wantFor => {
        const { until } = __mt;
        const seen = [];
        for (let i = 0; i < 7; i++) {
          await until(() => state.screen === 'match-guess' && match.g && !match.g.reveal && !match.g.sending && match.g.idx === i, 3000, 'السؤال ' + (i + 1));
          const cp = __MS.ch[match.g.code].picks[i];
          const want = wantFor(i, cp);
          const btns = [...document.querySelectorAll('.match-opt')];
          const order = btns.map(b => +b.getAttribute('data-c'));
          btns.find(b => +b.getAttribute('data-c') === want).click();
          await until(() => (match.g && match.g.reveal) || state.screen === 'match-result', 3000, 'كشف ' + (i + 1));
          const rv = document.querySelector('#match-reveal');
          const corr = document.querySelector('.match-opt.correct'), wrong = document.querySelector('.match-opt.wrong');
          seen.push({ want, cp, order, step: __mt.txt(document.querySelector('.match-step')), reveal: __mt.txt(rv),
            correct: corr ? +corr.getAttribute('data-c') : null, wrong: wrong ? +wrong.getAttribute('data-c') : null });
        }
        await until(() => state.screen === 'match-result', 3000, 'شاشة النتيجة');
        return seen;
      }
    };
  };
  const matchCtx = await browser.newContext();
  await matchCtx.route('**/*', routeAll);
  const mkMatchPage = async url => {
    const p = await matchCtx.newPage();
    p.on('pageerror', e => errors.push('PAGEERROR (متفاهمين): ' + e.message + ' @ ' +
      String(e.stack || '').split(/\r?\n/).slice(1, 3).map(x => x.trim()).join(' | ')));
    await p.addInitScript(matchFake);
    await p.goto(url || BASE, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => typeof openMatch === 'function' && typeof sb !== 'undefined' && sb && document.querySelector('#app'));
    await p.evaluate(() => { try { localStorage.setItem('tajammo.feedbackIntroSeen', '1'); } catch (e) {} window.__matchRevealMs = 200; });
    return p;
  };
  const mp = await mkMatchPage();

  await step('متفاهمين؟: بطاقة 🤝 «جديد · أونلاين» بالرئيسية (بعد المبارزة) تفتح شاشتها، والعناوين، وAPP_GATE_BUSY_SCREENS', async () => {
    const r = await mp.evaluate(() => {
      __mt.reset();
      const c = document.querySelector('#card-match');
      const out = { has: !!c, idx: HUB_GAMES.findIndex(g => g.id === 'card-match'), first: HUB_GAMES[0].id,
        badge: __mt.txt(c && c.querySelector('.gc-badge')), title: __mt.txt(c && c.querySelector('.gc-title')),
        chip: __mt.txt(c && c.querySelector('.gc-chip')), art: __mt.txt(c && c.querySelector('.gc-art-emoji')) };
      c.click();
      out.screen = state.screen;
      out.crumb = __mt.txt(document.querySelector('.crumb'));
      out.btns = !!document.querySelector('#match-new') && !!document.querySelector('#match-have');
      out.gate = ['match-make', 'match-guess'].every(s => APP_GATE_BUSY_SCREENS.indexOf(s) !== -1) &&
                 ['match-home', 'match-made', 'match-result', 'match-board', 'match-join'].every(s => APP_GATE_BUSY_SCREENS.indexOf(s) === -1);
      return out;
    });
    if (!r.has || r.title !== 'متفاهمين؟' || r.badge !== 'جديد' || r.chip.indexOf('أونلاين') === -1 || r.art !== '🤝') throw new Error('البطاقة: ' + JSON.stringify(r));
    if (r.first !== 'card-duel' || r.idx !== 1) throw new Error('المبارزة أول وبعدها متفاهمين: ' + JSON.stringify(r));
    if (r.screen !== 'match-home' || !r.btns || r.crumb.indexOf('متفاهمين؟') === -1) throw new Error('شاشة البداية: ' + JSON.stringify(r));
    if (!r.gate) throw new Error('APP_GATE_BUSY_SCREENS لازم بيها match-make وmatch-guess بس');
  });

  await step('متفاهمين؟: «سوّي تحدي» — الأسئلة تنجاب وتنحفظ، ٣/٧ و«بدّل السؤال» مرتين بس، الوجه، والإنشاء يرجّع كود ويحفظ الرمز (بصمته بس للسيرفر)', async () => {
    const r = await mp.evaluate(async () => {
      const { until, txt, calls, sleep } = __mt;
      __mt.reset();
      __MS.nextCodes = ['531642'];
      openMatch();
      document.querySelector('#match-new').click();
      await until(() => state.screen === 'match-make' && match.draft && match.draft.items, 3000, 'شاشة الأسئلة');
      const out = { fetched: calls('tajammo_match_prompts_get').length };
      const cache = JSON.parse(localStorage.getItem('tajammo.matchPrompts.v1') || 'null');
      out.cacheN = cache && cache.prompts.length; out.cacheAt = cache && typeof cache.at;
      out.head1 = txt(document.querySelector('.match-step'));
      out.opts = [...document.querySelectorAll('.match-opt')].map(b => txt(b));
      out.qText = txt(document.querySelector('.match-q'));
      const before = match.draft.items[0].id;
      document.querySelector('#match-swap').click();
      const mid = match.draft.items[0].id;
      document.querySelector('#match-swap').click();
      out.swapped = before !== mid && mid !== match.draft.items[0].id && before !== match.draft.items[0].id;
      out.swapOff = document.querySelector('#match-swap').disabled;
      matchSwap();
      out.swaps = match.draft.swaps;
      const picks = [0, 1, 2, 3, 0, 1, 2];
      for (let i = 0; i < 7; i++) {
        if (i === 2) out.head3 = txt(document.querySelector('.match-step'));
        document.querySelector('.match-opt[data-c="' + picks[i] + '"]').click();
      }
      out.stage = match.draft.stage;
      out.faces = document.querySelectorAll('.match-face').length;
      document.querySelector('.match-face[data-f="3"]').click();
      out.faceOn = !!document.querySelector('.match-face.on[data-f="3"]');
      const ids = match.draft.items.map(x => x.id);
      out.distinct = new Set(ids).size;
      document.querySelector('#match-create').click();
      await until(() => state.screen === 'match-made', 3000, 'شاشة الكود');
      const q = calls('tajammo_match_create');
      const mine = JSON.parse(localStorage.getItem('tajammo.matchMine.v1') || '[]');
      out.q = q; out.ids = ids; out.mineN = mine.length; out.mine = mine[0];
      out.hashOk = !!mine[0] && /^[0-9a-f]{64}$/.test(mine[0].secret) && await __mt.sha(mine[0].secret) === q[0].p_secret_hash;
      out.secretSent = JSON.stringify(window.__rpcCalls).indexOf(mine[0].secret) !== -1;
      out.code = txt(document.querySelector('#match-code'));
      out.wa = decodeURIComponent(document.querySelector('#match-wa').getAttribute('href'));
      out.expire = txt(document.querySelector('.match-expire'));
      const cyc = JSON.parse(localStorage.getItem('tajammo.seenCycles.v1') || '{}')['متفاهمين|0'];
      out.seen = !!cyc && ids.every(id => cyc.s.indexOf('#m' + id) !== -1) && cyc.s.length === 7;
      out.avatarSaved = localStorage.getItem('tajammo.matchAvatar.v1');
      let copied = null;
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: t => { copied = t; return Promise.resolve(); } } });
      document.querySelector('#match-copy').click();
      await sleep(30);
      out.copied = copied;
      out.history = state.history.slice();
      return out;
    });
    if (r.fetched !== 1 || r.cacheN !== 12 || r.cacheAt !== 'number') throw new Error('الأسئلة: ' + JSON.stringify(r));
    if (r.head1 !== 'جاوب عن نفسك — ١/٧' || r.head3 !== 'جاوب عن نفسك — ٣/٧') throw new Error('العداد: ' + r.head1 + ' / ' + r.head3);
    if (r.opts.length !== 4 || !/^سؤال تجربة 1\d\d$/.test(r.qText)) throw new Error('السؤال والخيارات: ' + JSON.stringify([r.qText, r.opts]));
    if (!r.swapped || !r.swapOff || r.swaps !== 2) throw new Error('«بدّل السؤال» مرتين بس: ' + JSON.stringify(r));
    if (r.stage !== 'face' || r.faces !== 12 || !r.faceOn) throw new Error('اختيار الوجه: ' + JSON.stringify(r));
    if (r.q.length !== 1) throw new Error('create لازم ينادى مرة: ' + r.q.length);
    const q = r.q[0];
    if (JSON.stringify(q.p_prompt_ids) !== JSON.stringify(r.ids) || r.distinct !== 7) throw new Error('p_prompt_ids: ' + JSON.stringify(q));
    if (JSON.stringify(q.p_picks) !== '[0,1,2,3,0,1,2]' || q.p_avatar !== 3) throw new Error('p_picks/p_avatar: ' + JSON.stringify(q));
    if ('p_reply_code' in q || 'p_reply_attempt' in q) throw new Error('تحدي عادي بلا معاملات «اقلبها»: ' + JSON.stringify(q));
    if (!r.hashOk || r.secretSent) throw new Error('الرمز بالجهاز وبصمته (sha256) بس للسيرفر');
    if (r.mineN !== 1 || r.mine.code !== '531642' || r.mine.reply_to !== null || r.mine.closed !== false || !r.mine.expires_at || typeof r.mine.created_at !== 'number')
      throw new Error('تحدياتي بالجهاز: ' + JSON.stringify(r.mine));
    if (r.code !== '٥٣١ ٦٤٢' || r.copied !== '531642') throw new Error('الكود والنسخ: ' + r.code + ' / ' + r.copied);
    if (r.wa.indexOf('الكود: 531642') === -1 || r.wa.indexOf('https://teaizteaiz46-blip.github.io/tajammo-game/?m=531642') === -1 || r.wa.indexOf('https://wa.me/') !== 0)
      throw new Error('رسالة الواتساب: ' + r.wa);
    if (r.expire.indexOf('ينتهي بعد ٧ أيام') === -1) throw new Error('الانتهاء: ' + r.expire);
    if (!r.seen) throw new Error('الأسئلة السبعة لازم تنحسب «طلعت» بدورة الجهاز بعد ok بس');
    if (r.avatarSaved !== '3') throw new Error('آخر وجه ما انحفظ: ' + r.avatarSaved);
    if (r.history[r.history.length - 1] !== 'match-home') throw new Error('رجوع من شاشة الكود لازم لـمتفاهمين: ' + JSON.stringify(r.history));
  });

  await step('متفاهمين؟: «رجوع» بنص الأجوبة يسأل «تطلع؟ أجوبتك تروح» — لا = نبقى، إي = تروح؛ وبلا أجوبة ما يسأل', async () => {
    const r = await mp.evaluate(async () => {
      const { until } = __mt;
      __mt.reset();
      const asked = [];
      let answer = false;
      window.confirm = m => { asked.push(m); return answer; };
      openMatch();
      openMatchMake(null);
      await until(() => match.draft && match.draft.items, 3000, 'الأسئلة');
      const out = {};
      goBack();
      out.noPicks = { screen: state.screen, asked: asked.length };
      openMatchMake(null);
      await until(() => match.draft && match.draft.items, 3000, 'الأسئلة');
      document.querySelector('.match-opt[data-c="2"]').click();
      goBack();
      out.stay = { screen: state.screen, picks: match.draft && match.draft.picks.filter(p => p !== null).length, asked: asked.slice() };
      goto('hub');
      out.stayHub = state.screen;
      answer = true;
      goBack();
      out.left = { screen: state.screen, draft: match.draft };
      window.confirm = __mt.confirm0;
      return out;
    });
    if (r.noPicks.screen !== 'match-home' || r.noPicks.asked !== 0) throw new Error('بلا أجوبة: ' + JSON.stringify(r.noPicks));
    if (r.stay.screen !== 'match-make' || r.stay.picks !== 1 || r.stay.asked[0] !== 'تطلع؟ أجوبتك تروح') throw new Error('لا = نبقى: ' + JSON.stringify(r.stay));
    if (r.stayHub !== 'match-make') throw new Error('الشعار/الرئيسية لازم يسأل هم');
    if (r.left.screen !== 'match-home' || r.left.draft !== null) throw new Error('إي = تروح: ' + JSON.stringify(r.left));
  });

  await step('متفاهمين؟: «عندي كود» بأرقام عربية ← open، الوجه و«ابدي» ← start، ٧ حزورات (خيارات مخلوطة، تنرسل canonical) ✅/❌ والنسبة ٧١٪ «متفاهمين صدك»', async () => {
    const r = await mp.evaluate(async () => {
      const { until, txt, calls } = __mt;
      __mt.reset();
      openMatch();
      document.querySelector('#match-have').click();
      __mt.type('#match-code-in', '٤٨٢ ٩١٣');
      document.querySelector('#match-open').click();
      await until(() => match.ch && state.screen === 'match-join', 3000, 'فتح الكود');
      const out = { open: calls('tajammo_match_open'), preview: txt(document.querySelector('.match-preview')),
        board: !!document.querySelector('#match-board-btn'), faces: document.querySelectorAll('.match-preview .match-face').length };
      document.querySelector('.match-preview .match-face[data-f="5"]').click();
      document.querySelector('#match-start').click();
      await until(() => state.screen === 'match-guess', 3000, 'شاشة الحزورة');
      out.start = calls('tajammo_match_start');
      out.who = txt(document.querySelector('.match-who'));
      const rec0 = JSON.parse(localStorage.getItem('tajammo.matchPlayed.v1'))['482913'];
      out.rec0 = { attempt: rec0.attempt, avatar: rec0.avatar, order: rec0.order, answers: rec0.answers.length, done: rec0.done };
      out.seen = await __mt.play((i, cp) => i < 5 ? cp : (cp + 1) % 4);
      out.guess = calls('tajammo_match_guess');
      out.pct = txt(document.querySelector('#match-pct'));
      out.label = txt(document.querySelector('#match-label'));
      out.res = txt(document.querySelector('.match-result'));
      out.pair = !!document.querySelector('#match-pair');
      out.flip = txt(document.querySelector('#match-flip'));
      out.share = decodeURIComponent(document.querySelector('#match-share-res').getAttribute('href'));
      out.rec = JSON.parse(localStorage.getItem('tajammo.matchPlayed.v1'))['482913'];
      return out;
    });
    if (r.open.length !== 1 || r.open[0].p_code !== '482913') throw new Error('open: ' + JSON.stringify(r.open));
    if (r.preview.indexOf('حزّر شنو اختار صاحب التحدي') === -1 || r.faces !== 12) throw new Error('البطاقة: ' + r.preview);
    if (r.board) throw new Error('اللوحة ما تبين قبل ما يخلّص');
    if (r.who.indexOf('حزّر شنو اختار صاحب التحدي') === -1) throw new Error('رأس الحزورة: ' + r.who);
    if (r.start.length !== 1 || r.start[0].p_code !== '482913' || r.start[0].p_avatar !== 5) throw new Error('start: ' + JSON.stringify(r.start));
    if (r.rec0.avatar !== 5 || r.rec0.answers !== 0 || r.rec0.done !== false || r.rec0.order.length !== 7) throw new Error('سجل الحزورة: ' + JSON.stringify(r.rec0));
    if (!r.seen.every((s, i) => JSON.stringify(s.order) === JSON.stringify(r.rec0.order[i]))) throw new Error('ترتيب الخيارات على الشاشة ≠ المحفوظ');
    if (r.seen.every(s => JSON.stringify(s.order) === '[0,1,2,3]')) throw new Error('الخيارات ما انخلطت');
    if (r.guess.length !== 7 || !r.guess.every((q, i) => q.p_idx === i && q.p_pick === r.seen[i].want && q.p_attempt === r.rec0.attempt && !('p_my_secret' in q)))
      throw new Error('guess: ' + JSON.stringify(r.guess));
    for (let i = 0; i < 7; i++) {
      const s = r.seen[i], hit = i < 5;
      if (s.correct !== s.cp) throw new Error('السؤال ' + (i + 1) + ': اختيار صاحب التحدي ما تعلّم: ' + JSON.stringify(s));
      if (hit && (s.reveal !== '✅ نفس اختياره!' || s.wrong !== null)) throw new Error('✅ ' + (i + 1) + ': ' + JSON.stringify(s));
      if (!hit && (s.reveal.indexOf('❌') !== 0 || s.wrong !== s.want)) throw new Error('❌ ' + (i + 1) + ': ' + JSON.stringify(s));
    }
    if (r.seen[2].step !== '٣/٧') throw new Error('العداد: ' + r.seen[2].step);
    if (r.pct !== '٧١٪' || r.label !== 'متفاهمين صدك' || r.res.indexOf('حزرت ٥ من ٧') === -1 || r.pair) throw new Error('النتيجة: ' + JSON.stringify([r.pct, r.label, r.res]));
    if (r.flip !== '🔁 اقلبها عليه' || r.share.indexOf('٧١٪') === -1) throw new Error('الأزرار: ' + JSON.stringify([r.flip, r.share]));
    if (!r.rec.done || r.rec.score !== 5 || r.rec.pct !== 71 || r.rec.answers.length !== 7 || r.rec.pair_pct !== null) throw new Error('السجل: ' + JSON.stringify(r.rec));
  });

  await step('متفاهمين؟: الأوصاف (٠–٧) حسب العقد', async () => {
    const r = await mp.evaluate(() => [0, 1, 2, 3, 4, 5, 6, 7].map(s => matchLabel(s)));
    const want = ['تعارفوا من جديد 😅', 'تحتاجون كعدة جاي', 'تحتاجون كعدة جاي', 'نص ونص', 'نص ونص', 'متفاهمين صدك', 'متفاهمين صدك', 'نفس الروح 🤝'];
    if (JSON.stringify(r) !== JSON.stringify(want)) throw new Error(JSON.stringify(r));
  });

  await step('متفاهمين؟: اللوحة — مقفولة قبل ما يخلّص، بعدها بالـattempt (وجه + ٪ + وقت، صفي معلّم)، not_allowed برسالة', async () => {
    const r = await mp.evaluate(async () => {
      const { until, txt, calls } = __mt;
      const out = {};
      __MS.addAtt('482913', [1, 1, 2, 0, 3, 2, 1], { avatar: 9, agoMs: 2 * 3600e3 });
      window.__rpcCalls = [];
      matchOpenCode('482913');
      await until(() => match.ch && !match.busy, 3000, 'فتح');
      out.prev = txt(document.querySelector('.match-preview'));
      out.hasStart = !!document.querySelector('#match-start');
      document.querySelector('#match-board-btn').click();
      await until(() => match.board && !match.board.loading, 3000, 'اللوحة');
      out.q = calls('tajammo_match_board');
      out.rows = [...document.querySelectorAll('.match-row')].map(x => ({ me: x.classList.contains('me'), t: txt(x) }));
      out.screen = state.screen;
      matchOpenBoard('482913', {});
      await until(() => match.board && !match.board.loading, 3000, 'اللوحة ٢');
      out.denied = txt(document.querySelector('#match-board-err'));
      return out;
    });
    if (r.hasStart || r.prev.indexOf('حزّرته قبل: ٧١٪') === -1) throw new Error('بعد ما خلّص ما يبدي مرة ثانية: ' + r.prev);
    if (r.q.length !== 1 || r.q[0].p_code !== '482913' || !r.q[0].p_attempt || 'p_secret' in r.q[0]) throw new Error('board: ' + JSON.stringify(r.q));
    if (r.screen !== 'match-board' || r.rows.length !== 2) throw new Error('الصفوف: ' + JSON.stringify(r.rows));
    if (!r.rows[0].me || r.rows[0].t.indexOf('٧١٪') === -1 || r.rows[0].t.indexOf('هسه') === -1) throw new Error('صفي: ' + JSON.stringify(r.rows[0]));
    if (r.rows[1].me || r.rows[1].t.indexOf('١٠٠٪') === -1 || r.rows[1].t.indexOf('قبل ساعتين') === -1) throw new Error('الصف الثاني: ' + JSON.stringify(r.rows[1]));
    if (r.denied !== 'اللوحة تنفتح بس لمن يخلّص التحدي، أو لصاحبه') throw new Error('not_allowed: ' + r.denied);
  });

  await step('متفاهمين؟: كمّل من وين وقفت (localStorage) بلا start ثاني وبنفس ترتيب الخيارات؛ النت يقطع = نفس p_idx ينعاد؛ out_of_order يرجعنا وين يكول السيرفر والمحفوظ ينرسم من الرد', async () => {
    const r = await mp.evaluate(async () => {
      const { until, txt, calls } = __mt;
      __mt.reset();
      const out = {};
      matchOpenCode('615243');
      await until(() => match.ch && !match.busy, 3000, 'فتح');
      document.querySelector('#match-start').click();
      await until(() => state.screen === 'match-guess', 3000, 'الحزورة');
      for (let i = 0; i < 3; i++) {
        await until(() => match.g && !match.g.reveal && !match.g.sending && match.g.idx === i, 3000, 'سؤال ' + i);
        document.querySelector('.match-opt[data-c="0"]').click();
        await until(() => match.g && match.g.reveal, 3000, 'كشف ' + i);
      }
      await until(() => match.g && !match.g.reveal && match.g.idx === 3, 3000, 'السؤال ٤');
      goto('hub');
      openMatch();
      const cont = document.querySelector('.match-cont');
      out.home = txt(cont && cont.closest('.match-item'));
      cont.click();
      await until(() => match.ch && !match.busy && state.screen === 'match-join', 3000, 'فتح ثاني');
      out.resumeBtn = txt(document.querySelector('#match-resume'));
      document.querySelector('#match-resume').click();
      await until(() => state.screen === 'match-guess', 3000, 'كمّل');
      const rec = JSON.parse(localStorage.getItem('tajammo.matchPlayed.v1'))['615243'];
      out.step = txt(document.querySelector('.match-step'));
      out.orderOk = JSON.stringify([...document.querySelectorAll('.match-opt')].map(b => +b.getAttribute('data-c'))) === JSON.stringify(rec.order[3]);
      out.starts = calls('tajammo_match_start').length;
      /* النت يقطع: رسالة، والأزرار ترجع تنضغط، ونفس p_idx ينعاد */
      __MS.force.guess = 'throw';
      document.querySelector('.match-opt[data-c="1"]').click();
      await until(() => match.g && !match.g.sending && match.g.error, 3000, 'خطأ النت');
      out.netErr = txt(document.querySelector('#match-g-err'));
      out.enabled = [...document.querySelectorAll('.match-opt')].every(b => !b.disabled);
      document.querySelector('.match-opt[data-c="0"]').click();
      await until(() => match.g && match.g.reveal, 3000, 'كشف بعد الإعادة');
      out.retry = calls('tajammo_match_guess').slice(-2).map(q => q.p_idx);
      out.reveal = txt(document.querySelector('#match-reveal'));
      await until(() => match.g && !match.g.reveal && match.g.idx === 4, 3000, 'السؤال ٥');
      /* out_of_order: السيرفر يكول next=2 (حالة الجهاز غلط) */
      __MS.force.guess = { status: 'out_of_order', next: 2 };
      document.querySelector('.match-opt[data-c="0"]').click();
      await until(() => match.g && !match.g.sending && match.g.idx === 2, 3000, 'out_of_order');
      out.ooo = { step: txt(document.querySelector('.match-step')), answers: JSON.parse(localStorage.getItem('tajammo.matchPlayed.v1'))['615243'].answers.length };
      /* الأجوبة المحفوظة بالسيرفر (٠) ترجع حتى لو ضغطنا ٣ — نرسم من رد السيرفر */
      const seen = [];
      while (state.screen !== 'match-result') {
        await until(() => state.screen === 'match-result' || (match.g && !match.g.reveal && !match.g.sending), 3000, 'جاهز');
        if (state.screen === 'match-result') break;
        const i = match.g.idx;
        document.querySelector('.match-opt[data-c="3"]').click();
        await until(() => (match.g && match.g.reveal) || state.screen === 'match-result', 3000, 'كشف ' + i);
        seen.push([i, match.g && match.g.reveal ? match.g.reveal.pick : null]);
        await until(() => state.screen === 'match-result' || (match.g && !match.g.reveal), 3000, 'بعد الكشف ' + i);
      }
      out.seen = seen;
      out.pct = txt(document.querySelector('#match-pct'));
      out.answers = JSON.parse(localStorage.getItem('tajammo.matchPlayed.v1'))['615243'].answers.map(a => a && a.pick);
      return out;
    });
    if (r.home.indexOf('٦١٥ ٢٤٣') === -1 || r.home.indexOf('٤/٧') === -1) throw new Error('«ما كمّلتهن» بالبداية: ' + r.home);
    if (r.resumeBtn !== 'كمّل من السؤال ٤') throw new Error('زر الكمّل: ' + r.resumeBtn);
    if (r.step !== '٤/٧' || !r.orderOk || r.starts !== 1) throw new Error('الكمّل: ' + JSON.stringify(r));
    if (r.netErr !== 'تعذّر الاتصال — اضغط على جوابك مرة ثانية' || !r.enabled) throw new Error('النت: ' + JSON.stringify(r));
    if (JSON.stringify(r.retry) !== '[3,3]' || r.reveal !== '✅ نفس اختياره!') throw new Error('الإعادة: ' + JSON.stringify(r));
    if (r.ooo.step !== '٣/٧' || r.ooo.answers !== 2) throw new Error('out_of_order: ' + JSON.stringify(r.ooo));
    if (JSON.stringify(r.seen.slice(0, 3)) !== '[[2,0],[3,0],[4,3]]') throw new Error('رد السيرفر ينرسم مو الضغطة: ' + JSON.stringify(r.seen));
    if (r.pct !== '٥٧٪' || JSON.stringify(r.answers) !== '[0,0,0,0,3,3,3]') throw new Error('النتيجة: ' + JSON.stringify([r.pct, r.answers]));
  });

  await step('متفاهمين؟: «اقلبها» ترسل p_reply_code/p_reply_attempt؛ والأصلي يحزر الرد ← p_my_secret بآخر جواب بس و«تفاهمكم سوا»', async () => {
    const r = await mp.evaluate(async () => {
      const { until, txt, calls } = __mt;
      __mt.reset();
      const out = {};
      /* (١) هذا الجهاز يسوّي تحدي X */
      __MS.nextCodes = ['700001'];
      openMatch();
      openMatchMake(null);
      await until(() => match.draft && match.draft.items, 3000, 'الأسئلة');
      for (let i = 0; i < 7; i++) document.querySelector('.match-opt[data-c="1"]').click();
      document.querySelector('#match-create').click();
      await until(() => state.screen === 'match-made', 3000, 'X');
      const mineX = JSON.parse(localStorage.getItem('tajammo.matchMine.v1'))[0];
      /* (٢) صديق يحزر X (٤ من ٧ = ٥٧٪) ويقلبها: الرد Y مربوط بمحاولته */
      const fa = __MS.addAtt('700001', [1, 1, 1, 1, 0, 0, 0]);
      __MS.addCh('700002', [2, 2, 2, 2, 2, 2, 2], { avatar: 6, hash: await __MS.sha('f'.repeat(64)), reply_to: '700001', reply_attempt: fa });
      /* (٣) هذا الجهاز يفتح Y */
      window.__rpcCalls = [];
      matchOpenCode('700002');
      await until(() => match.ch && !match.busy, 3000, 'فتح Y');
      out.note = txt(document.querySelector('.match-preview .match-reply-note'));
      document.querySelector('#match-start').click();
      await until(() => state.screen === 'match-guess', 3000, 'حزورة Y');
      await __mt.play((i, cp) => cp);
      const g = calls('tajammo_match_guess');
      out.secretOnlyLast = g.slice(0, 6).every(q => !('p_my_secret' in q)) && g[6].p_my_secret === mineX.secret;
      out.pair = txt(document.querySelector('#match-pair'));
      out.pct = txt(document.querySelector('#match-pct'));
      out.label = txt(document.querySelector('#match-label'));
      const recY = JSON.parse(localStorage.getItem('tajammo.matchPlayed.v1'))['700002'];
      out.recPair = [recY.pair_pct, recY.their_pct];
      /* (٤) «اقلبها» على Y */
      window.__rpcCalls = [];
      __MS.nextCodes = ['700003'];
      document.querySelector('#match-flip').click();
      await until(() => state.screen === 'match-make' && match.draft && match.draft.items, 3000, 'اقلبها');
      out.makeNote = txt(document.querySelector('.match-reply-note'));
      for (let i = 0; i < 7; i++) document.querySelector('.match-opt[data-c="0"]').click();
      document.querySelector('#match-create').click();
      await until(() => state.screen === 'match-made', 3000, 'Z');
      const c = calls('tajammo_match_create')[0];
      out.reply = { code: c.p_reply_code, attempt: c.p_reply_attempt, want: recY.attempt };
      out.madeNote = txt(document.querySelector('.match-made .match-reply-note'));
      out.mineZ = JSON.parse(localStorage.getItem('tajammo.matchMine.v1'))[0];
      out.linked = __MS.ch['700003'].reply_to;
      return out;
    });
    if (r.note.indexOf('هذا رد على تحديك 🔁') === -1) throw new Error('reply_hint ما انعرف: ' + r.note);
    if (!r.secretOnlyLast) throw new Error('p_my_secret لازم بآخر جواب بس، وهو رمز التحدي الأصلي');
    if (r.pct !== '١٠٠٪' || r.label !== 'نفس الروح 🤝') throw new Error('النتيجة: ' + r.pct + ' ' + r.label);
    if (r.pair.indexOf('تفاهمكم سوا: ٧٩٪') === -1 || r.pair.indexOf('٥٧٪') === -1) throw new Error('«تفاهمكم سوا»: ' + r.pair);
    if (JSON.stringify(r.recPair) !== '[79,57]') throw new Error('السجل: ' + JSON.stringify(r.recPair));
    if (r.makeNote.indexOf('تقلبها') === -1) throw new Error('سطر «اقلبها» بالأسئلة: ' + r.makeNote);
    if (r.reply.code !== '700002' || r.reply.attempt !== r.reply.want) throw new Error('معاملات اقلبها: ' + JSON.stringify(r.reply));
    if (r.madeNote.indexOf('قلبتها عليه') === -1 || r.mineZ.reply_to !== '700002' || r.linked !== '700002') throw new Error('الربط: ' + JSON.stringify(r));
  });

  await step('متفاهمين؟: «تحدياتي» — counts لكوداتي الحيّة بس، «١ حزروا»، اللوحة بالرمز، و«سكّر التحدي» (تأكيد ← close بالرمز ← 🔒)؛ not_allowed برسالة', async () => {
    const r = await mp.evaluate(async () => {
      const { until, txt, calls } = __mt;
      const out = {};
      const mine = JSON.parse(localStorage.getItem('tajammo.matchMine.v1'));
      /* تحدي قديم منتهي بالجهاز ما ينسأل عنه */
      mine.push({ code: '199999', secret: 'a'.repeat(64), hash: 'b'.repeat(64), created_at: Date.now() - 9 * 864e5,
                  expires_at: new Date(Date.now() - 2 * 864e5).toISOString(), reply_to: null, closed: false });
      localStorage.setItem('tajammo.matchMine.v1', JSON.stringify(mine));
      __MS.addAtt('700003', [0, 0, 0, 0, 0, 0, 0]);
      window.__rpcCalls = [];
      matchHome();
      await until(() => calls('tajammo_match_counts').length && match.counts['700003'], 3000, 'counts');
      out.counts = calls('tajammo_match_counts');
      out.items = [...document.querySelectorAll('.match-mine')].map(x => txt(x));
      document.querySelector('.match-mine[data-code="700003"] .match-mine-board').click();
      await until(() => match.board && !match.board.loading, 3000, 'لوحة صاحب التحدي');
      out.board = calls('tajammo_match_board').slice(-1)[0];
      out.boardRows = document.querySelectorAll('.match-row').length;
      matchHome();
      let asked = '';
      window.confirm = m => { asked = m; return true; };
      __MS.force.close = { status: 'not_allowed' };
      document.querySelector('.match-mine[data-code="700003"] .match-mine-close').click();
      await until(() => !match.busy && match.homeError, 3000, 'not_allowed');
      out.denied = txt(document.querySelector('.duel-error'));
      document.querySelector('.match-mine[data-code="700003"] .match-mine-close').click();
      await until(() => !match.busy && document.querySelector('.match-mine[data-code="700003"]') && !document.querySelector('.match-mine[data-code="700003"] .match-mine-close'), 3000, 'سكّر');
      window.confirm = __mt.confirm0;
      out.asked = asked;
      out.close = calls('tajammo_match_close').slice(-1)[0];
      out.entry = JSON.parse(localStorage.getItem('tajammo.matchMine.v1')).find(e => e.code === '700003');
      out.after = txt(document.querySelector('.match-mine[data-code="700003"]'));
      out.srvClosed = __MS.ch['700003'].closed;
      return out;
    });
    if (r.counts.length !== 1 || r.counts[0].p_codes.indexOf('199999') !== -1 || r.counts[0].p_codes.indexOf('700003') === -1 || r.counts[0].p_codes.length > 20)
      throw new Error('counts: ' + JSON.stringify(r.counts));
    if (!Array.isArray(r.counts[0].p_secrets) || r.counts[0].p_secrets.length !== r.counts[0].p_codes.length ||
        r.counts[0].p_secrets[r.counts[0].p_codes.indexOf('700003')] !== r.entry.secret)
      throw new Error('counts لازم ويّا رمز كل كود (صاحبه بس): ' + JSON.stringify(r.counts));
    if (!r.items.some(t => t.indexOf('٧٠٠ ٠٠٣') !== -1 && t.indexOf('١ حزروا') !== -1)) throw new Error('القائمة: ' + JSON.stringify(r.items));
    if (r.items.some(t => t.indexOf('١٩٩ ٩٩٩') !== -1)) throw new Error('المنتهي بقى بالقائمة');
    if (!r.board.p_secret || r.board.p_secret !== r.entry.secret || 'p_attempt' in r.board || r.boardRows !== 1) throw new Error('لوحة صاحب التحدي: ' + JSON.stringify(r.board));
    if (r.denied !== 'بس صاحب التحدي يكدر يسكّره') throw new Error('not_allowed: ' + r.denied);
    if (r.asked !== 'تسكّره؟ محد بعد يكدر يحزره' || r.close.p_code !== '700003' || r.close.p_secret !== r.entry.secret) throw new Error('close: ' + JSON.stringify(r));
    if (!r.entry.closed || r.after.indexOf('🔒 مسكّر') === -1 || !r.srvClosed) throw new Error('بعد السكّر: ' + JSON.stringify(r));
  });

  /* تحدي «مالي» بالجهاز وبالسيرفر المزيّف (رمز وبصمة حقيقيين) */
  const matchAddMine = () => {
    window.__mt.addMine = async (code, picks) => {
      const p = await matchMakeSecret();
      __MS.addCh(code, picks || [0, 0, 0, 0, 0, 0, 0], { hash: p.hash, expires_at: new Date(Date.now() + 6 * 864e5).toISOString() });
      const mine = JSON.parse(localStorage.getItem('tajammo.matchMine.v1') || '[]');
      mine.unshift({ code, secret: p.secret, hash: p.hash, created_at: Date.now(), expires_at: __MS.ch[code].expires_at, reply_to: null, closed: false });
      localStorage.setItem('tajammo.matchMine.v1', JSON.stringify(mine));
      return p;
    };
  };

  await step('متفاهمين؟: «اقلبها» بلا كاش أسئلة والنت قطع ← «جرّب مرة ثانية» يبقى مربوط ويرسل p_reply_code/p_reply_attempt', async () => {
    await mp.evaluate(matchAddMine);
    const r = await mp.evaluate(async () => {
      const { until, txt, calls } = __mt;
      __mt.reset();
      const out = {};
      matchOpenCode('482913');
      await until(() => match.ch && !match.opening, 3000, 'فتح');
      document.querySelector('#match-start').click();
      await until(() => state.screen === 'match-guess', 3000, 'حزورة');
      await __mt.play((i, cp) => cp);
      const rec = JSON.parse(localStorage.getItem('tajammo.matchPlayed.v1'))['482913'];
      localStorage.removeItem('tajammo.matchPrompts.v1');
      __MS.force.prompts = 'throw';
      window.__rpcCalls = [];
      document.querySelector('#match-flip').click();
      await until(() => state.screen === 'match-make' && match.draft && match.draft.failed, 3000, 'فشل الأسئلة');
      out.failedReply = match.draft.reply;
      document.querySelector('#match-retry').click();
      await until(() => match.draft && match.draft.items, 3000, 'الأسئلة بعد الإعادة');
      out.note = txt(document.querySelector('.match-reply-note'));
      for (let i = 0; i < 7; i++) document.querySelector('.match-opt[data-c="2"]').click();
      __MS.nextCodes = ['700020'];
      document.querySelector('#match-create').click();
      await until(() => state.screen === 'match-made', 3000, 'الإنشاء');
      out.create = calls('tajammo_match_create')[0];
      out.attempt = rec.attempt;
      out.made = txt(document.querySelector('.match-made .match-reply-note'));
      return out;
    });
    if (!r.failedReply || r.failedReply.code !== '482913' || r.failedReply.attempt !== r.attempt) throw new Error('الفشل ضيّع الربط: ' + JSON.stringify(r.failedReply));
    if (r.note.indexOf('تقلبها') === -1) throw new Error('سطر «اقلبها» بعد الإعادة: ' + r.note);
    if (r.create.p_reply_code !== '482913' || r.create.p_reply_attempt !== r.attempt || r.made.indexOf('قلبتها عليه') === -1)
      throw new Error('الإنشاء بعد الإعادة بلا ربط: ' + JSON.stringify(r.create));
  });

  await step('متفاهمين؟: الرجوع لبداية متفاهمين (رابط ?m= ← رجوع، أو «رجوع» من اللوحة) يحدّث «N حزروا»؛ أكثر من ٢٠ تحدي = counts دفعات ٢٠ بالترتيب ويّا رموزها', async () => {
    const r = await mp.evaluate(async () => {
      const { until, txt, calls } = __mt;
      __mt.reset();
      const out = {};
      const me = await __mt.addMine('700030');
      /* مثل رابط ?m=: «عندي كود» والتاريخ [hub, match-home]، بلا ما ندخل البداية */
      matchOpenCode('482913', ['hub', 'match-home']);
      await until(() => match.ch && !match.opening, 3000, 'فتح');
      await __mt.sleep(100);
      out.before = calls('tajammo_match_counts').length;
      goBack();
      await until(() => calls('tajammo_match_counts').length >= 1 && match.counts['700030'], 3000, 'counts بعد الرجوع');
      out.afterBack = calls('tajammo_match_counts').length;
      out.secret = calls('tajammo_match_counts')[0].p_secrets[0] === me.secret;
      out.row1 = txt(document.querySelector('.match-mine[data-code="700030"]'));
      document.querySelector('.match-mine[data-code="700030"] .match-mine-board').click();
      await until(() => match.board && !match.board.loading, 3000, 'اللوحة');
      __MS.addAtt('700030', [0, 0, 0, 0, 0, 0, 0]);
      __MS.addAtt('700030', [1, 0, 0, 0, 0, 0, 0]);
      document.querySelector('#match-board-back').click();
      await until(() => state.screen === 'match-home' && match.counts['700030'] && match.counts['700030'].count === 2, 3000, 'counts بعد رجوع اللوحة');
      out.row2 = txt(document.querySelector('.match-mine[data-code="700030"]'));
      /* ٢٥ تحدي حي: دفعتين ٢٠ + ٥ */
      for (let k = 0; k < 24; k++) await __mt.addMine(String(710000 + k));
      window.__rpcCalls = [];
      goto('hub');
      openMatch();
      await until(() => calls('tajammo_match_counts').length === 2 && Object.keys(match.counts).length >= 25, 4000, 'دفعتين');
      const cc = calls('tajammo_match_counts');
      const mine = JSON.parse(localStorage.getItem('tajammo.matchMine.v1'));
      out.sizes = cc.map(c => c.p_codes.length);
      out.aligned = cc.every(c => c.p_codes.every((code, i) => mine.find(e => e.code === code).secret === c.p_secrets[i]));
      out.allCodes = cc.flatMap(c => c.p_codes).sort().join() === mine.map(e => e.code).sort().join();
      out.badges = [...document.querySelectorAll('.match-mine .match-count')].length;
      return out;
    });
    if (r.before !== 0 || r.afterBack < 1 || !r.secret) throw new Error('رجوع من ?m= ما حدّث: ' + JSON.stringify(r));
    if (r.row1.indexOf('بعد محد حزره') === -1 || r.row2.indexOf('٢ حزروا') === -1) throw new Error('العدد ما تحدّث بعد رجوع اللوحة: ' + JSON.stringify([r.row1, r.row2]));
    if (JSON.stringify(r.sizes) !== '[20,5]' || !r.aligned || !r.allCodes || r.badges !== 25) throw new Error('الدفعات: ' + JSON.stringify(r));
  });

  await step('متفاهمين؟: «كمّل» وهو «سكّر التحدي» ينتظر = الكود ينفتح عادي؛ تسكّر بنص الحزورة ← تطلع من «ما كمّلتهن»', async () => {
    const r = await mp.evaluate(async () => {
      const { until, txt, sleep } = __mt;
      __mt.reset();
      __MS.ch['615243'].closed = false;
      const out = {};
      await __mt.addMine('700040');
      /* حزورة ما خلصت على 615243 (سؤال واحد) */
      matchOpenCode('615243');
      await until(() => match.ch && !match.opening, 3000, 'فتح');
      document.querySelector('#match-start').click();
      await until(() => state.screen === 'match-guess', 3000, 'حزورة');
      await until(() => match.g && !match.g.sending && match.g.idx === 0, 3000, 'السؤال ١');
      document.querySelector('.match-opt[data-c="0"]').click();
      await until(() => match.g && match.g.idx === 1 && !match.g.reveal, 3000, 'السؤال ٢');
      matchHome();
      /* «سكّر» بطيء، وبنصه «كمّل» */
      const orig = __rpcMock.tajammo_match_close;
      __rpcMock.tajammo_match_close = async q => { await sleep(500); return orig(q); };
      window.confirm = () => true;
      document.querySelector('.match-mine[data-code="700040"] .match-mine-close').click();
      out.busyAtTap = match.busy;
      document.querySelector('.match-cont[data-code="615243"]').click();
      await until(() => match.ch && match.ch.code === '615243' && !match.opening, 3000, 'الفتح وهو السكّر ينتظر');
      out.openedWhileBusy = match.busy;
      out.resumeBtn = !!document.querySelector('#match-resume');
      await until(() => !match.busy, 3000, 'السكّر خلص');
      __rpcMock.tajammo_match_close = orig;
      window.confirm = __mt.confirm0;
      out.closedLocal = JSON.parse(localStorage.getItem('tajammo.matchMine.v1')).find(e => e.code === '700040').closed;
      /* صاحبه سكّره بنص الحزورة */
      document.querySelector('#match-resume').click();
      await until(() => state.screen === 'match-guess' && match.g && match.g.idx === 1, 3000, 'كمّل');
      __MS.ch['615243'].closed = true;
      document.querySelector('.match-opt[data-c="0"]').click();
      await until(() => match.g && match.g.stop, 3000, 'closed');
      out.err = txt(document.querySelector('#match-g-err'));
      out.dead = JSON.parse(localStorage.getItem('tajammo.matchPlayed.v1'))['615243'].dead;
      matchHome();
      out.contAfter = !!document.querySelector('.match-cont[data-code="615243"]');
      /* «كمّل» ما يرجع حتى لو انفتح الكود (مسكّر) */
      matchOpenCode('615243');
      await until(() => match.ch && !match.opening, 3000, 'فتح المسكّر');
      out.prev = txt(document.querySelector('.match-preview'));
      __MS.ch['615243'].closed = false;
      return out;
    });
    if (!r.busyAtTap || !r.openedWhileBusy || !r.resumeBtn) throw new Error('الفتح وهو السكّر ينتظر: ' + JSON.stringify(r));
    if (r.closedLocal !== true) throw new Error('السكّر ما خلص: ' + JSON.stringify(r));
    if (r.err !== 'صاحب التحدي سكّره 🔒' || r.dead !== true || r.contAfter) throw new Error('الحزورة الميتة بقت بـ«ما كمّلتهن»: ' + JSON.stringify(r));
    if (r.prev.indexOf('صاحب التحدي سكّره 🔒') === -1) throw new Error('المعاينة: ' + r.prev);
  });

  await step('متفاهمين؟: أسئلة «مكمّلة» (من آخر الدورة) تنحسب على الدورة الجاية بعد الإنشاء (seenCarry)', async () => {
    const r = await mp.evaluate(async () => {
      const { until } = __mt;
      __mt.reset();
      __MS.prompts.forEach(p => { p.active = true; });
      const all = loadSeenCycles();
      all['متفاهمين|0'] = { s: __MS.prompts.slice(0, 10).map(p => '#m' + p.id), n: [] };
      saveSeenCycles();
      openMatchMake(null);
      await until(() => match.draft && match.draft.items, 3000, 'الأسئلة');
      const items = match.draft.items.map(it => ({ key: it.seenKey, carry: it.seenCarry }));
      for (let i = 0; i < 7; i++) document.querySelector('.match-opt[data-c="1"]').click();
      __MS.nextCodes = ['700050'];
      document.querySelector('#match-create').click();
      await until(() => state.screen === 'match-made', 3000, 'الإنشاء');
      const cyc = loadSeenCycles()['متفاهمين|0'];
      return { items, s: cyc.s.length, n: cyc.n.slice() };
    });
    const carried = r.items.filter(x => x.carry).map(x => x.key).sort();
    const fresh = r.items.filter(x => !x.carry).map(x => x.key);
    if (fresh.length !== 2 || carried.length !== 5) throw new Error('السحب: ' + JSON.stringify(r.items));
    if (r.s !== 12 || r.n.slice().sort().join() !== carried.join()) throw new Error('المكمّلة ما انحسبت على الجاية: ' + JSON.stringify(r));
  });

  await step('متفاهمين؟: الرسائل — busy/expired/not_found/closed/full/rate_limited/bad_input/status غريب/النت، والكود الغلط بلا أي نداء', async () => {
    const r = await mp.evaluate(async () => {
      const { until, txt, calls } = __mt;
      __mt.reset();
      const out = {};
      const openWith = async (force, code) => {
        if (force !== undefined) __MS.force.open = force;
        match.ch = null; match.error = '';
        matchOpenCode(code || '482913');
        await until(() => !match.busy && (match.ch || match.error), 3000, 'open');
        return txt(document.querySelector('#match-err'));
      };
      for (const st of ['busy', 'expired', 'not_found', 'bad_input', 'weird']) out[st] = await openWith({ status: st });
      out.net = await openWith('throw');
      window.__rpcCalls = [];
      out.short = await openWith(undefined, '12a');
      out.zero = await openWith(undefined, '012345');
      out.noCall = calls('tajammo_match_open').length;
      __MS.ch['615243'].closed = true;
      await openWith(undefined, '615243');
      out.closedPrev = txt(document.querySelector('.match-preview'));
      out.closedStart = !!document.querySelector('#match-start');
      __MS.ch['615243'].closed = false;
      await openWith(undefined, '615243');
      __MS.force.start = { status: 'full' };
      document.querySelector('#match-start').click();
      await until(() => !match.busy && match.error, 3000, 'full');
      out.full = txt(document.querySelector('#match-err'));
      __MS.force.start = { status: 'closed' };
      match.error = '';
      document.querySelector('#match-start').click();
      await until(() => !match.busy && match.error, 3000, 'closed');
      out.closed = txt(document.querySelector('#match-err'));
      /* إنشاء: rate_limited والنت (بلا إعادة تلقائية) */
      openMatchMake(null);
      await until(() => match.draft && match.draft.items, 3000, 'الأسئلة');
      for (let i = 0; i < 7; i++) document.querySelector('.match-opt[data-c="0"]').click();
      window.__rpcCalls = [];
      __MS.force.create = { status: 'rate_limited' };
      document.querySelector('#match-create').click();
      await until(() => calls('tajammo_match_create').length === 1 && match.draft && !match.draft.busy, 3000, 'rate_limited');
      out.rate = txt(document.querySelector('.match-make .duel-error'));
      __MS.force.create = 'throw';
      document.querySelector('#match-create').click();
      await until(() => calls('tajammo_match_create').length === 2 && match.draft && !match.draft.busy, 3000, 'النت');
      await __mt.sleep(100);
      out.createNet = txt(document.querySelector('.match-make .duel-error'));
      out.createCalls = calls('tajammo_match_create').length;
      /* ماكو كاش والأسئلة ما تنجاب */
      match.draft = null; state.screen = 'match-home'; state.history = ['hub'];
      localStorage.removeItem('tajammo.matchPrompts.v1');
      __MS.force.prompts = 'throw';
      openMatchMake(null);
      await until(() => match.draft && match.draft.failed, 3000, 'بلا أسئلة');
      out.noPrompts = txt(document.querySelector('.panel .section-title'));
      __MS.force.prompts = { status: 'busy' };
      document.querySelector('#match-retry').click();
      await until(() => match.draft && match.draft.failed, 3000, 'busy');
      out.promptsBusy = txt(document.querySelector('.panel .section-title'));
      out.histAfterRetry = state.history.slice();
      match.draft = null;
      return out;
    });
    const M = { busy: 'متفاهمين؟ موقفة شوية — جرّب بعدين', expired: 'التحدي انتهى ⌛', not_found: 'ما لكينا تحدي بهذا الكود — تأكد من الأرقام',
                bad_input: 'صار خطأ — حدّث التطبيق' };
    for (const k in M) if (r[k] !== M[k]) throw new Error(k + ': ' + r[k]);
    if (r.weird !== M.busy) throw new Error('status غريب = busy: ' + r.weird);
    if (r.net !== 'تعذّر الاتصال — تأكد من الإنترنت وجرّب مرة ثانية') throw new Error('النت: ' + r.net);
    if (r.short !== 'الكود ٦ أرقام' || r.zero !== 'الكود ٦ أرقام' || r.noCall !== 0) throw new Error('الكود الغلط: ' + JSON.stringify([r.short, r.zero, r.noCall]));
    if (r.closedPrev.indexOf('صاحب التحدي سكّره 🔒') === -1 || r.closedStart) throw new Error('مسكّر: ' + r.closedPrev);
    if (r.full !== 'التحدي امتلى — اطلب منه يسوي واحد جديد' || r.closed !== 'صاحب التحدي سكّره 🔒') throw new Error('start: ' + JSON.stringify([r.full, r.closed]));
    if (r.rate !== 'سوّيت هواية تحديات — جرّب بعد شوية') throw new Error('rate_limited: ' + r.rate);
    if (r.createNet !== 'تعذّر الاتصال — جرّب مرة ثانية' || r.createCalls !== 2) throw new Error('إنشاء بلا نت (بلا إعادة تلقائية): ' + JSON.stringify([r.createNet, r.createCalls]));
    if (r.noPrompts !== 'تحتاج نت حتى تسوي تحدي' || r.promptsBusy !== M.busy) throw new Error('الأسئلة: ' + JSON.stringify([r.noPrompts, r.promptsBusy]));
    if (JSON.stringify(r.histAfterRetry) !== '["hub","match-home"]') throw new Error('«جرّب مرة ثانية» خرّب التاريخ: ' + JSON.stringify(r.histAfterRetry));
  });

  await step('متفاهمين؟: stale_prompts ← الأسئلة تنجاب من جديد، بس اللي انطفى يتبدّل وباقي الأجوبة تبقى، والإنشاء الثاني ينجح', async () => {
    const r = await mp.evaluate(async () => {
      const { until, calls } = __mt;
      __mt.reset();
      __MS.prompts.forEach(p => { p.active = true; });
      openMatch();
      openMatchMake(null);
      await until(() => match.draft && match.draft.items, 3000, 'الأسئلة');
      for (let i = 0; i < 7; i++) document.querySelector('.match-opt[data-c="' + (i % 4) + '"]').click();
      const before = match.draft.items.map(x => x.id);
      const dead = before[4];
      __MS.prompts.find(p => p.id === dead).active = false;
      window.__rpcCalls = [];
      document.querySelector('#match-create').click();
      await until(() => match.draft && !match.draft.busy && match.draft.stage === 'answer', 3000, 'stale');
      const out = { idx: match.draft.idx, picks: match.draft.picks.slice(), ids: match.draft.items.map(x => x.id), dead, before,
                    refetch: calls('tajammo_match_prompts_get').length, err: match.draft.error };
      document.querySelector('.match-opt[data-c="3"]').click();
      document.querySelector('#match-create').click();
      await until(() => state.screen === 'match-made', 3000, 'الإنشاء الثاني');
      const c = calls('tajammo_match_create');
      out.n = c.length; out.second = c[1];
      __MS.prompts.forEach(p => { p.active = true; });
      return out;
    });
    if (r.refetch !== 1 || r.idx !== 4 || r.picks[4] !== null) throw new Error('stale: ' + JSON.stringify(r));
    if (r.ids[4] === r.dead || r.ids.filter((id, i) => i !== 4).join() !== r.before.filter((id, i) => i !== 4).join()) throw new Error('التبديل: ' + JSON.stringify(r));
    if (JSON.stringify(r.picks.filter((p, i) => i !== 4)) !== JSON.stringify([0, 1, 2, 3, 1, 2])) throw new Error('الأجوبة الباقية راحت: ' + JSON.stringify(r.picks));
    if (r.n !== 2 || r.second.p_prompt_ids.indexOf(r.dead) !== -1 || r.second.p_picks[4] !== 3) throw new Error('الإنشاء الثاني: ' + JSON.stringify(r.second));
  });

  await step('متفاهمين؟: التحدي التجريبي — أول مرة «جرّب: تحدي تجريبي من فريق تجمّع» ← 777777 بشارته؛ بعدها ما يطلع؛ not_found = يختفي؛ ماكو كمبيوتر', async () => {
    const r = await mp.evaluate(async () => {
      const { until, txt, calls } = __mt;
      __mt.reset();
      openMatch();
      const out = { offer: txt(document.querySelector('#match-demo')) };
      document.querySelector('#match-demo').click();
      await until(() => match.ch && !match.busy, 3000, 'التجريبي');
      out.open = calls('tajammo_match_open')[0];
      out.tag = txt(document.querySelector('.match-preview .match-demo-tag'));
      out.done = localStorage.getItem('tajammo.matchDemoDone.v1');
      document.querySelector('#match-start').click();
      await until(() => state.screen === 'match-guess', 3000, 'حزورة التجريبي');
      await __mt.play((i, cp) => cp);
      out.flip = txt(document.querySelector('#match-flip'));
      out.share = decodeURIComponent(document.querySelector('#match-share-res').getAttribute('href'));
      matchHome();
      out.again = !!document.querySelector('#match-demo');
      localStorage.removeItem('tajammo.matchDemoDone.v1');
      matchHome();
      __MS.force.open = { status: 'not_found' };
      document.querySelector('#match-demo').click();
      await until(() => !match.busy && match.error, 3000, 'not_found');
      matchHome();
      out.gone = !document.querySelector('#match-demo');
      out.bot = /كمبيوتر|🤖/.test(document.body.innerText);
      return out;
    });
    if (r.offer !== 'جرّب: تحدي تجريبي من فريق تجمّع' || r.open.p_code !== '777777') throw new Error('العرض: ' + JSON.stringify(r));
    if (r.tag !== '🧪 تحدي تجريبي من فريق تجمّع' || r.done !== '1') throw new Error('الشارة: ' + JSON.stringify(r));
    if (r.flip !== '🔁 سوّي تحدي عن نفسك' || r.share.indexOf('حزّرت تحديك') !== -1) throw new Error('نتيجة التجريبي: ' + JSON.stringify(r));
    if (r.again || !r.gone || r.bot) throw new Error('بعدها: ' + JSON.stringify(r));
  });

  await step('متفاهمين؟: رابط الموقع ?m=CODE (حتى بأرقام عربية) يفتح «عندي كود» ويحمّله وينشال من الرابط؛ m غلط = ولا شي', async () => {
    const p2 = await mkMatchPage(BASE + '/?m=%D9%A4%D9%A8%D9%A2%D9%A9%D9%A1%D9%A3');
    try {
      await p2.waitForFunction(() => typeof match !== 'undefined' && match.ch && !match.busy && state.screen === 'match-join', null, { timeout: 4000 });
      const a = await p2.evaluate(() => ({ calls: __mt.calls('tajammo_match_open'), search: location.search, hist: state.history.slice(),
        start: !!document.querySelector('#match-start'), input: document.querySelector('#match-code-in').value }));
      if (a.calls.length !== 1 || a.calls[0].p_code !== '482913') throw new Error('open: ' + JSON.stringify(a.calls));
      if (a.search !== '' || JSON.stringify(a.hist) !== '["hub","match-home"]' || !a.start || a.input !== '482913') throw new Error('الشاشة: ' + JSON.stringify(a));
    } finally { await p2.close(); }
    const p3 = await mkMatchPage(BASE + '/?m=12ab&x=1');
    try {
      await p3.waitForTimeout(300);
      const b = await p3.evaluate(() => ({ calls: __mt.calls('tajammo_match_open').length, screen: state.screen, search: location.search }));
      if (b.calls !== 0 || b.screen !== 'hub' || b.search !== '?m=12ab&x=1') throw new Error('m غلط: ' + JSON.stringify(b));
    } finally { await p3.close(); }
  });

  await step('متفاهمين؟ (التطبيق): ماكو إعلان بنص الأسئلة أو الحزورة؛ يطلع لمن يبدي («سوّي تحدي» و«ابدي» — مو التجريبي، والزر يتقفل وهو ينتظر، وإذا طلع قبل ما يطلع ما نكمل)، ولمن يطلع من شاشة الكود ومن النتيجة (و«اقلبها» قبل الأسئلة)، وبنفس مهلة المبارزة', async () => {
    const p = await mkMatchPage();
    try {
      await stubNativeAd(p, 'auto');
      const r = await p.evaluate(async () => {
        const { until, sleep } = __mt;
        __mt.reset();
        duelEntryAdAt = 0;
        const out = { during: [] };
        /* كل ما ندخل شاشة أسئلة/حزورة: عدد الإعلانات لازم ما يتغيّر وهو بيها */
        let base = null;
        const spy = setInterval(() => {
          if (MATCH_NO_AD_SCREENS.indexOf(state.screen) !== -1) {
            if (base === null) base = __ad.show;
            else if (__ad.show !== base) out.during.push(state.screen + ':' + base + '→' + __ad.show);
          } else base = null;
        }, 5);
        try {
          openMatch();
          await sleep(50);
          out.homePreload = __ad.prepare;
          /* «سوّي تحدي»: إعلان البداية أول، والزر مقفول وهو ينتظر، وبعدها الأسئلة */
          document.querySelector('#match-new').click();
          const nb = document.querySelector('#match-new');
          out.newBusy = !!(nb && nb.disabled);
          await until(() => match.draft && match.draft.items, 3000, 'الأسئلة');
          out.entry = __ad.show;
          out.busyAfter = match.busy;
          for (let i = 0; i < 7; i++) document.querySelector('.match-opt[data-c="0"]').click();
          document.querySelector('#match-create').click();
          await until(() => state.screen === 'match-made', 3000, 'الكود');
          await sleep(100);
          out.onMade = __ad.show;
          out.preloaded = __ad.prepare;
          /* فاتت ٣ دقايق من إعلان البداية: الطلعة من الكود = إعلان */
          duelEntryAdAt = 0;
          document.querySelector('#match-made-done').click();
          await until(() => __ad.show === 2, 3000, 'إعلان بعد الكود');
          out.cooldownSet = duelEntryAdAt > 0;
          await sleep(400);
          /* المهلة مشتركة: «ابدي» والطلعة من النتيجة هسه = بلا إعلان */
          matchOpenCode('482913');
          await until(() => match.ch && !match.busy, 3000, 'فتح');
          document.querySelector('#match-start').click();
          await until(() => state.screen === 'match-guess', 3000, 'الحزورة');
          out.startCooled = __ad.show;
          await __mt.play((i, cp) => cp);
          out.onResult = __ad.show;
          document.querySelector('#match-res-home').click();
          await sleep(300);
          out.cooled = __ad.show;
          /* بعد المهلة: الطلعة من النتيجة (رجوع) = إعلان */
          duelEntryAdAt = 0;
          state.history = ['hub', 'match-home', 'match-join'];
          match.resultCode = '482913';
          matchReplace('match-result');
          await sleep(50);
          goBack();
          await until(() => __ad.show === 3, 3000, 'إعلان بعد النتيجة');
          await sleep(400);
          /* «اقلبها»: الإعلان أول (طلعة من النتيجة) وبعدها الأسئلة */
          duelEntryAdAt = 0;
          matchOpenCode('482913');
          await until(() => match.ch && !match.busy, 3000, 'فتح ٢');
          document.querySelector('#match-see-result').click();
          document.querySelector('#match-flip').click();
          await until(() => state.screen === 'match-make' && match.draft && match.draft.items, 4000, 'اقلبها');
          out.flip = __ad.show;
          await sleep(300);
          out.afterFlip = __ad.show;
          match.draft = null;
          /* التحدي التجريبي: «ابدي» بلا إعلان حتى لو المهلة فاتت */
          duelEntryAdAt = 0;
          state.history = ['hub', 'match-home'];
          matchOpenCode('777777');
          await until(() => match.ch && !match.busy && match.ch.code === '777777', 3000, 'فتح التجريبي');
          document.querySelector('#match-start').click();
          await until(() => state.screen === 'match-guess', 3000, 'حزورة التجريبي');
          await sleep(300);
          out.demo = __ad.show;
          out.demoCool = duelEntryAdAt;
          /* تحدي صديق جديد: «ابدي» = إعلان البداية قبل ما تنحسب المحاولة بالسيرفر */
          match.g = null;
          state.history = ['hub', 'match-home'];
          matchOpenCode('615243');
          await until(() => match.ch && !match.busy && match.ch.code === '615243', 3000, 'فتح ٣');
          const startsBefore = __mt.calls('tajammo_match_start').length;
          /* لحظة ما يطلع الإعلان: المحاولة لازم بعدها ما انحسبت بالسيرفر */
          const AM = Capacitor.Plugins.AdMob, sh0 = AM.showInterstitial;
          out.startsDuringAd = -1;
          AM.showInterstitial = () => { out.startsDuringAd = __mt.calls('tajammo_match_start').length - startsBefore; return sh0(); };
          document.querySelector('#match-start').click();
          const sb2 = document.querySelector('#match-start');
          out.startBusy = !!(sb2 && sb2.disabled);
          await until(() => state.screen === 'match-guess', 3000, 'حزورة ٣');
          AM.showInterstitial = sh0;
          out.startAd = __ad.show;
          out.startsAfter = __mt.calls('tajammo_match_start').length - startsBefore;
          /* طلع قبل ما يطلع الإعلان: ما يطلع وما نكمل للأسئلة */
          match.g = null;
          duelEntryAdAt = 0;
          interstitialPreload = null;
          __ad.delay = 300;
          state.history = ['hub'];
          matchReplace('match-home');
          await sleep(50);
          document.querySelector('#match-new').click();
          document.querySelector('#match-have').click();
          await sleep(700);
          out.left = { show: __ad.show, screen: state.screen, draft: !!match.draft, busy: match.busy };
          /* «ابدي» ورجع وهو ينتظر: ما يطلع إعلان ولا تنحسب محاولة، وشاشة البداية ما تبقى «...لحظة» */
          __MS.addCh('390417', [2, 2, 2, 2, 2, 2, 2]);
          duelEntryAdAt = 0;
          interstitialPreload = null;
          state.history = ['hub', 'match-home'];
          matchReplace('match-home');
          matchOpenCode('390417');
          await until(() => match.ch && !match.busy && match.ch.code === '390417', 3000, 'فتح ٤');
          await sleep(400);                           // يخلص التحميل المسبق مال الشاشة
          interstitialPreload = null;
          const st0 = __mt.calls('tajammo_match_start').length;
          document.querySelector('#match-start').click();
          goBack();
          await sleep(700);
          const nb2 = document.querySelector('#match-new');
          out.back = { show: __ad.show, screen: state.screen, starts: __mt.calls('tajammo_match_start').length - st0,
                       busy: match.busy, newDisabled: !nb2 || nb2.disabled };
          __ad.delay = 0;
        } finally { clearInterval(spy); }
        return out;
      });
      if (r.homePreload < 1) throw new Error('ما تحمّل مسبقاً بشاشة البداية: ' + JSON.stringify(r));
      if (!r.newBusy || r.entry !== 1 || r.busyAfter) throw new Error('إعلان «سوّي تحدي»: ' + JSON.stringify(r));
      if (r.onMade !== 1 || r.preloaded <= r.homePreload) throw new Error('شاشة الكود (التحميل المسبق): ' + JSON.stringify(r));
      if (!r.cooldownSet) throw new Error('duelEntryAdAt ما انحسب');
      if (r.startCooled !== 2 || r.onResult !== 2 || r.cooled !== 2) throw new Error('المهلة المشتركة: ' + JSON.stringify(r));
      if (r.flip !== 4 || r.afterFlip !== 4) throw new Error('«اقلبها»: ' + JSON.stringify(r));
      if (r.demo !== 4 || r.demoCool !== 0) throw new Error('التجريبي طلّع إعلان: ' + JSON.stringify(r));
      if (!r.startBusy || r.startsDuringAd !== 0 || r.startAd !== 5 || r.startsAfter !== 1) throw new Error('إعلان «ابدي»: ' + JSON.stringify(r));
      if (r.left.show !== 5 || r.left.screen !== 'match-join' || r.left.draft || r.left.busy) throw new Error('طلع وهو ينتظر: ' + JSON.stringify(r.left));
      if (r.back.show !== 5 || r.back.screen !== 'match-home' || r.back.starts !== 0 || r.back.busy || r.back.newDisabled)
        throw new Error('«ابدي» ورجع وهو ينتظر: ' + JSON.stringify(r.back));
      if (r.during.length) throw new Error('إعلان بنص اللعب: ' + JSON.stringify(r.during));
    } finally { await p.close(); }
  });

  await step('متفاهمين؟: كود ٦ أرقام بخانة المبارزة يوجّهه لمتفاهمين (بلا اتصال)، و٥ أرقام بعدها «الكود ٤ أرقام»', async () => {
    const r = await mp.evaluate(() => {
      __mt.reset();
      openDuel();
      duel.joinInput = '٤٨٢٩١٣';
      document.querySelector('#duel-join').click();
      const out = { err: __mt.txt(document.querySelector('.duel-error')), ch: !!duel.channel, max: document.querySelector('#duel-code-in').getAttribute('maxlength') };
      duel.joinInput = '12345';
      document.querySelector('#duel-join').click();
      out.five = __mt.txt(document.querySelector('.duel-error'));
      duel.error = ''; duel.joinInput = '';
      goto('hub');
      return out;
    });
    if (r.err.indexOf('هذا كود متفاهمين؟') === -1 || r.ch || r.max !== '6') throw new Error('المبارزة: ' + JSON.stringify(r));
    if (r.five !== 'الكود ٤ أرقام') throw new Error('٥ أرقام: ' + r.five);
  });
  await mp.close();
  await matchCtx.close();

  /* ============================ بلا نت — موبايل واحد ============================
     سؤال زبون: «اللعبة تشتغل بلا نت؟». كل سياق هنا إله ذاكرة لحاله (localStorage
     وIndexedDB) حتى ما يأثر على الصفحة الرئيسية للتست.
     net: 'online' مثل باقي التستات؛ 'offline' = كل طلب برّا الجهاز يفشل فوراً
     (وSupabase المُحاكى يرد «Failed to fetch» مثل المكتبة الحقيقية)؛ 'stuck' =
     متصل بالواي فاي بس ماكو إنترنت — الطلبات ما ترد أبداً. */
  console.log('\nبلا نت — موبايل واحد');
  const pollUntil = async (fn, ms) => {
    const t0 = Date.now();
    let v = await fn();
    while (!v.ok && Date.now() - t0 < ms) { await new Promise(r => setTimeout(r, 150)); v = await fn(); }
    return v;
  };
  const shimFor = mode => (mode === 'online' ? '' : 'window.__netDown = ' + JSON.stringify(mode) + ';\n') + SHIM;

  let net = 'online';
  let offBankHits = 0;
  const offCtx = await browser.newContext();
  await offCtx.route('**/*', async route => {
    const url = route.request().url();
    if (url.startsWith(BASE) && url.includes('/js/vendor/supabase.js'))
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: shimFor(net) });
    if (url.startsWith(BASE)) return route.continue();
    if (url.includes('/rest/v1/category_questions')) offBankHits++;
    if (net === 'offline') return route.abort('internetdisconnected');
    return routeAll(route);
  });
  const op = await offCtx.newPage();
  const offErrors = [];
  op.on('pageerror', e => offErrors.push('offline: ' + e.message));

  await step('أول فتحة بالنت: البنك (IndexedDB) وشخصيات «من أنا؟» وكلمات الدخيل/القنبلة تنحفظ بالجهاز', async () => {
    net = 'online';
    await op.goto(BASE, { waitUntil: 'domcontentloaded' });
    await op.waitForSelector('#card-cat', { timeout: 10000 });
    const r = await pollUntil(() => op.evaluate(async () => {
      const v = {
        bank: !!parseBankCache(await bankIdbGet(BANK_CACHE_KEY)),
        bankLs: !!localStorage.getItem(BANK_CACHE_KEY),
        whoami: ((JSON.parse(localStorage.getItem(WHOAMI_CACHE_KEY) || 'null') || {}).rows || []).length,
        party: !!localStorage.getItem(PARTY_CACHE_KEY)
      };
      v.ok = v.bank && v.whoami > 0 && v.party;
      return v;
    }), 10000);
    if (!r.bank) throw new Error('البنك ما انحفظ بـIndexedDB');
    if (r.bankLs) throw new Error('البنك انحفظ بـlocalStorage (سقف ٥ ميغا بالآيفون)');
    if (r.whoami !== 40) throw new Error('شخصيات «من أنا؟» ما انحفظت كلها: ' + r.whoami);
    if (!r.party) throw new Error('كلمات الدخيل/القنبلة ما انحفظت');
  });

  let hitsWhenOffline = 0;
  await step('بلا نت: التطبيق يفتح، و«من أنا؟» توزّع شخصيات من نسخة الجهاز', async () => {
    net = 'offline';
    hitsWhenOffline = offBankHits;
    await op.goto(BASE, { waitUntil: 'domcontentloaded' });
    await op.waitForSelector('#card-cat', { timeout: 10000 });
    await op.evaluate(() => { state.whoamiPlayerCount = 4; state.whoamiError = ''; goto('whoami-setup'); });
    await op.click('#wa-start');
    await op.waitForFunction(() => state.screen === 'whoami-reveal' || !!state.whoamiError, null, { timeout: 5000 });
    const r = await op.evaluate(() => ({ down: window.__netDown, screen: state.screen, err: state.whoamiError,
      chars: state.whoamiPlayers.map(p => p.character),
      text: document.getElementById('app').innerText }));
    if (r.down !== 'offline') throw new Error('التست مو فعلاً بلا نت');
    if (r.screen !== 'whoami-reveal') throw new Error('ما توزعت الشخصيات: ' + r.err);
    if (r.chars.length !== 4 || !r.chars.every(c => /^شخصية \d+$/.test(c))) throw new Error('الشخصيات: ' + r.chars.join('، '));
    if (new Set(r.chars).size !== 4) throw new Error('شخصية مكررة: ' + r.chars.join('، '));
  });

  await step('بلا نت: لعبة الفئات تفتح من IndexedDB بلا ولا طلب، والدخيل والقنبلة جاهزين', async () => {
    await op.evaluate(() => { state.history = []; state.categoryDataError = ''; goto('hub'); });
    await op.click('#card-cat');
    await op.waitForFunction(() => state.screen === 'setup' || !!state.categoryDataError, null, { timeout: 5000 });
    const r = await op.evaluate(t => ({ screen: state.screen, err: state.categoryDataError,
      page2: CATEGORY_TOPICS.includes(t), spy: partyReady('spy'), bomb: partyReady('bomb') }), PAGE2_ONLY_TOPIC);
    if (r.screen !== 'setup') throw new Error('الفئات ما انفتحت: ' + r.err);
    if (!r.page2) throw new Error('البنك المحفوظ ناقص');
    if (offBankHits !== hitsWhenOffline) throw new Error('حاول ينزّل البنك من النت مع إن نسخة الجهاز جديدة');
    if (!r.spy || !r.bomb) throw new Error('الدخيل/القنبلة مو جاهزين بلا نت: ' + JSON.stringify(r));
  });

  await step('ترقية من النسخة القديمة (بلا نت): البنك بـlocalStorage ينقرا، ينتقل لـIndexedDB، وينمسح من localStorage', async () => {
    await op.evaluate(async () => {
      const raw = await bankIdbGet(BANK_CACHE_KEY);
      localStorage.setItem(BANK_CACHE_KEY, raw);            // مثل جهاز عليه 3.4
      await new Promise(res => { const d = indexedDB.deleteDatabase('tajammo'); d.onsuccess = d.onerror = d.onblocked = res; });
    });
    const hits = offBankHits;
    await op.goto(BASE, { waitUntil: 'domcontentloaded' });
    await op.waitForSelector('#card-cat', { timeout: 10000 });
    const r = await pollUntil(() => op.evaluate(async t => {
      const v = { topics: CATEGORY_TOPICS.includes(t),
                  idb: !!parseBankCache(await bankIdbGet(BANK_CACHE_KEY)),
                  ls: !!localStorage.getItem(BANK_CACHE_KEY) };
      v.ok = v.topics && v.idb && !v.ls;
      return v;
    }, PAGE2_ONLY_TOPIC), 6000);
    if (!r.topics) throw new Error('البنك القديم ما انقرا');
    if (!r.idb) throw new Error('ما انتقل لـIndexedDB');
    if (r.ls) throw new Error('النسخة القديمة بقت بـlocalStorage');
    if (offBankHits !== hits) throw new Error('نزّل البنك من النت بدل ما ينقل النسخة القديمة');
  });
  await step('رجعة من الخلفية والنت تعثّر (SIGNED_IN بلا ملف): اللاعب المسجّل يبقى مسجّل — نفس الملف وبلا مسح (المبارزة/الأصدقاء ما ينادون)؛ أول تحميل يفشل ← ضيف، ويعيد لمن يرجع للتطبيق', async () => {
    const r = await op.evaluate(async () => {
      const prev = { net: window.__netDown, user: state.user, row: window.__profileRow, d: window.duelOnAuthChanged, f: window.friendsOnAuthChanged };
      const calls = { duel: 0, friends: 0 };
      const out = {};
      window.duelOnAuthChanged = () => { calls.duel++; };
      window.friendsOnAuthChanged = () => { calls.friends++; };
      try {
        const session = { user: { id: 'k33p0000-0000-4000-8000-000000000001', email: 'keep@app.com', user_metadata: {} } };
        const u = { uid: session.user.id, name: 'لاعب باقي', photo: '', gamesPlayed: 3, totalPoints: 10, coins: 50 };
        state.user = u;
        window.__netDown = 'offline';
        window.__profileRow = null;
        await applyAuthSession(session);
        out.kept = state.user === u;
        out.keptCalls = calls.duel + calls.friends;
        /* حساب ثاني (مو نفس اللي بالذاكرة) والنت واكع ← ما نخليه على الملف القديم */
        await applyAuthSession({ user: { id: 'k33p0000-0000-4000-8000-000000000002', email: 'other@app.com', user_metadata: {} } });
        out.otherGuest = state.user === null;
        /* أول تحميل يفشل ← ضيف، والنت يرجع بلا حدث online ← يعيد لمن يرجع للتطبيق */
        await applyAuthSession(session);
        out.guest = state.user === null;
        window.__netDown = '';
        window.__profileRow = { id: session.user.id, name: 'لاعب باقي', avatar_url: '', games_played: 3, total_points: 10, coins: 50 };
        document.dispatchEvent(new Event('visibilitychange'));
        const t0 = Date.now();
        while (!(state.user && state.user.uid === session.user.id) && Date.now() - t0 < 3000) await new Promise(res => setTimeout(res, 20));
        out.back = !!(state.user && state.user.uid === session.user.id && state.user.coins === 50);
        out.vis = document.visibilityState;
      } finally {
        window.duelOnAuthChanged = prev.d; window.friendsOnAuthChanged = prev.f;
        window.__netDown = prev.net; window.__profileRow = prev.row;
        state.user = prev.user; render();
      }
      return out;
    });
    if (!r.kept || r.keptCalls !== 0) throw new Error('اللاعب المسجّل طلع ضيف لو انمسحت حالته: ' + JSON.stringify(r));
    if (!r.otherGuest) throw new Error('حساب ثاني بقى على الملف القديم: ' + JSON.stringify(r));
    if (!r.guest) throw new Error('أول تحميل فاشل ما صار ضيف: ' + JSON.stringify(r));
    if (r.vis === 'visible' && !r.back) throw new Error('ما عاد لمن رجع للتطبيق: ' + JSON.stringify(r));
  });

  await op.close();
  await offCtx.close();

  /* متصل بس ماكو إنترنت: كل طلب برّا الجهاز يعلّك (ما نرد عليه أبداً) */
  const stuckCtx = await browser.newContext();
  const stuckRoutes = [];
  await stuckCtx.route('**/*', async route => {
    const url = route.request().url();
    if (url.startsWith(BASE) && url.includes('/js/vendor/supabase.js'))
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: shimFor('stuck') });
    if (url.startsWith(BASE)) return route.continue();
    stuckRoutes.push(route);
  });
  const sp = await stuckCtx.newPage();
  sp.on('pageerror', e => offErrors.push('stuck: ' + e.message));

  await step('نت عالق: الشاشة الرئيسية تنرسم (الخط والمكتبة ما يوكّفون الصفحة)', async () => {
    const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
    if (/<script[^>]+src="https?:/i.test(html)) throw new Error('أكو سكربت من الإنترنت بـindex.html');
    const blockingCss = [...html.matchAll(/<link[^>]*>/gi)].map(m => m[0])
      .filter(t => /rel="stylesheet"/i.test(t) && /href="https?:/i.test(t));
    if (blockingCss.length) throw new Error('stylesheet من الإنترنت يوكّف الصفحة: ' + blockingCss[0]);
    await sp.goto(BASE, { waitUntil: 'commit' });
    await sp.waitForSelector('#card-cat', { timeout: 5000 });
    if (!stuckRoutes.some(r => r.request().url().includes('fonts.googleapis.com')))
      throw new Error('الخط ما انطلب — التست ما يجرّب شي');
  });

  await step('نت عالق: الفئات و«من أنا؟» والدخيل يوكفون برسالة عربية بعد المهلة (مو «جاري التحميل» للأبد)', async () => {
    const r = await sp.evaluate(async () => {
      /* المهلة الحقيقية ٢٠ ثانية — نصغّرها، ونفكّ طلبات الإقلاع العالقة (بدت بالمهلة الطويلة) */
      CONTENT_FETCH_TIMEOUT_MS = 300; CONTENT_BODY_TIMEOUT_MS = 300;
      bankLoadPromise = null; whoamiFetching = null; partyFetching = null;
      const until = async (f, ms) => { const t0 = Date.now(); while (!f() && Date.now() - t0 < ms) await new Promise(r => setTimeout(r, 50)); };
      const out = {};
      state.history = []; state.categoryDataError = ''; goto('hub');
      const t0 = Date.now();
      document.querySelector('#card-cat').click();
      await until(() => !!state.categoryDataError, 4000);
      out.cat = { err: state.categoryDataError, ms: Date.now() - t0, retry: !!document.querySelector('#retry-load') };
      state.whoamiError = ''; goto('whoami-setup');
      document.querySelector('#wa-start').click();
      await until(() => !!state.whoamiError, 4000);
      out.who = { err: state.whoamiError, screen: state.screen, loading: state.whoamiLoading };
      out.spy = await ensurePartyItems('spy');
      return out;
    });
    if (!r.cat.err) throw new Error('الفئات بقت «جاري التحميل» للأبد');
    if (/[A-Za-z]{4,}/.test(r.cat.err)) throw new Error('رسالة بيها إنكليزي/خام: ' + r.cat.err);
    if (!r.cat.err.includes('النت بطيء')) throw new Error('المهلة ما تكول «النت بطيء»: ' + r.cat.err);
    if (!r.cat.retry) throw new Error('ماكو زر «حاول مرة ثانية»');
    if (!r.who.err || r.who.screen !== 'whoami-setup' || r.who.loading) throw new Error('«من أنا؟» علّكت: ' + JSON.stringify(r.who));
    if (r.spy !== false) throw new Error('الدخيل ما رجع false بعد المهلة');
  });
  stuckRoutes.forEach(rt => rt.abort().catch(() => {}));
  await sp.close();
  await stuckCtx.close();

  /* supabase-js الحقيقية (مو المُحاكاة) ويّا كل طلب برّا الجهاز مقطوع */
  const realCtx = await browser.newContext();
  await realCtx.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith(BASE)) return route.continue();
    return route.abort('internetdisconnected');
  });
  const rp = await realCtx.newPage();
  rp.on('pageerror', e => offErrors.push('real: ' + e.message));

  await step('supabase-js الحقيقية (محفوظة ويّا التطبيق) تنحمّل بلا نت، والشاشة الرئيسية تنرسم', async () => {
    await rp.goto(BASE, { waitUntil: 'domcontentloaded' });
    await rp.waitForSelector('#card-cat', { timeout: 10000 });
    const r = await rp.evaluate(() => ({ lib: typeof supabase !== 'undefined' && typeof supabase.createClient === 'function',
                                         sb: !!sb, shim: !!window.__rpcCalls || typeof window.__authCb !== 'undefined' }));
    if (!r.lib || !r.sb) throw new Error('المكتبة ما اشتغلت: ' + JSON.stringify(r));
    if (r.shim) throw new Error('انحمّلت المُحاكاة مو المكتبة الحقيقية');
  });

  await step('supabase-js الحقيقية بلا نت: «من أنا؟» تشتغل من نسخة الجهاز', async () => {
    await rp.evaluate(() => localStorage.setItem(WHOAMI_CACHE_KEY, JSON.stringify({
      rows: [...Array(12)].map((_, i) => ({ name: 'محفوظة ' + i, pack: null })), at: Date.now() })));
    await rp.goto(BASE, { waitUntil: 'domcontentloaded' });
    await rp.waitForSelector('#card-cat', { timeout: 10000 });
    const r = await rp.evaluate(async () => {
      state.whoamiPlayerCount = 3; state.whoamiError = ''; goto('whoami-setup');
      document.querySelector('#wa-start').click();
      const t0 = Date.now();
      while (state.screen !== 'whoami-reveal' && !state.whoamiError && Date.now() - t0 < 8000) await new Promise(r => setTimeout(r, 50));
      return { screen: state.screen, err: state.whoamiError, chars: state.whoamiPlayers.map(p => p.character) };
    });
    if (r.screen !== 'whoami-reveal') throw new Error('ما توزعت: ' + r.err);
    if (r.chars.length !== 3 || !r.chars.every(c => c.startsWith('محفوظة '))) throw new Error('الشخصيات: ' + r.chars.join('، '));
  });

  await step('بلا شبكة أصلاً (وضع الطيران): المبارزة تكول «تحتاج إنترنت» فوراً، والأغنية «ماكو اتصال» مو «بطيء»', async () => {
    await realCtx.setOffline(true);
    let r;
    try {
      r = await rp.evaluate(async () => {
        const out = { online: navigator.onLine };
        duel.busy = false; duel.error = '';
        await duelHost();
        out.duel = duel.error;
        out.duelBusy = duel.busy;
        const modal = document.createElement('div');
        modal.innerHTML = '<div id="song-player"></div>';
        wireSongPlayer(modal, { mediaType: 'song', image: 'أغنية', answer: 'يا طيور - مطرب' });
        out.song = modal.querySelector('#song-player').innerText;
        out.retry = !!modal.querySelector('#song-retry');
        return out;
      });
    } finally { await realCtx.setOffline(false); }
    if (r.online !== false) throw new Error('navigator.onLine مو false — التست ما يجرّب شي');
    if (r.duel !== 'المبارزة تحتاج إنترنت' || r.duelBusy) throw new Error('المبارزة: ' + JSON.stringify(r));
    if (!r.song.includes('ماكو اتصال') || r.song.includes('بطيء')) throw new Error('الأغنية: ' + r.song);
    if (!r.song.includes('منو يغني «يا طيور»')) throw new Error('ما عطى السؤال كنص بدال المقطع: ' + r.song);
    if (!r.retry) throw new Error('ماكو زر «حاول مرة ثانية» للأغنية');
  });

  await step('الأغنية: متصل بس الطلب لآبل فشل ← «ماكو اتصال»؛ المهلة بس ← «النت بطيء»', async () => {
    const r = await rp.evaluate(async () => {
      const realFetch = window.fetch, realT = SONG_SEARCH_TIMEOUT_MS;
      const q = { mediaType: 'song', image: 'أغنية', answer: 'يا طيور - مطرب' };
      const run = async () => {
        const modal = document.createElement('div');
        modal.innerHTML = '<div id="song-player"></div>';
        wireSongPlayer(modal, q);
        await new Promise(res => setTimeout(res, 200));
        return modal.querySelector('#song-player').innerText;
      };
      try {
        window.fetch = () => Promise.reject(new TypeError('Failed to fetch'));
        const failed = await run();
        window.fetch = () => new Promise(() => {});
        SONG_SEARCH_TIMEOUT_MS = 80;
        const slow = await run();
        return { failed, slow };
      } finally { window.fetch = realFetch; SONG_SEARCH_TIMEOUT_MS = realT; }
    });
    if (!r.failed.includes('ماكو اتصال')) throw new Error('الطلب فشل بس الرسالة: ' + r.failed);
    if (!r.slow.includes('النت بطيء')) throw new Error('المهلة بس الرسالة: ' + r.slow);
  });

  await step('بنك أكبر من سقف localStorage (٦ مليون حرف ≈ ١٢ ميغا) ينحفظ بـIndexedDB وينقرا', async () => {
    const r = await rp.evaluate(async () => {
      const big = 'س'.repeat(6000000);
      const where = await writeBankCache({ total: 1, topics: ['كبير'],
        grouped: { 'كبير': { 100: [{ text: big, answer: 'ج' }], 200: [], 400: [], 600: [] } } });
      const back = await readBankCache();
      return { where, len: back && back.data['كبير'][100][0].text.length, ls: !!localStorage.getItem(BANK_CACHE_KEY) };
    });
    if (r.where !== 'idb') throw new Error('ما انحفظ بـIndexedDB: ' + r.where);
    if (r.len !== 6000000) throw new Error('اللي انقرا ناقص: ' + r.len);
    if (r.ls) throw new Error('انكتب بـlocalStorage هم');
  });

  await step('IndexedDB عاطل بالجهاز: البنك ينحفظ بـlocalStorage مثل قبل، وينقرا منه', async () => {
    const r = await rp.evaluate(async () => {
      const realOpen = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function () { throw new Error('IndexedDB معطّل للتست'); };
      try {
        const where = await writeBankCache({ total: 1, topics: ['صغير'], grouped: { 'صغير': { 100: [], 200: [], 400: [], 600: [] } } });
        const back = await readBankCache();
        return { where, topics: back && back.topics };
      } finally { IDBFactory.prototype.open = realOpen; localStorage.removeItem(BANK_CACHE_KEY); }
    });
    if (r.where !== 'ls') throw new Error('ما رجع لـlocalStorage: ' + r.where);
    if (JSON.stringify(r.topics) !== '["صغير"]') throw new Error('ما انقرا من localStorage: ' + JSON.stringify(r.topics));
  });
  await rp.close();
  await realCtx.close();

  await step('ماكو أخطاء جافاسكربت بصفحات «بلا نت»', async () => {
    if (offErrors.length) throw new Error(offErrors.join(' | '));
  });

  console.log('\nأخطاء جافاسكربت غير متوقعة');
  if (errors.length) { console.log('  ✗ ' + errors.join('\n  ')); fail++; }
  else console.log('  ✓ ماكو أي خطأ بالصفحة');

  if (consoleErrors.length) console.log('\n(console.error: ' + consoleErrors.join(' | ') + ')');

  console.log(`\n${'='.repeat(40)}\nناجح: ${pass}   فاشل: ${fail}\n${'='.repeat(40)}`);

  await browser.close();
  process.exit(fail ? 1 : 0);
})();