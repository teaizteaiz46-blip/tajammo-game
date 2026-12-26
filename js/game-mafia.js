/* ============================ مافيا 🕵️ (أونلاين بكود، كل واحد بموبايله) ============================
 * الكيم ماستر يفتح غرفة ويحدد كم مافيا وشرطي وممرض وقناص، والباقين يدخلون بكود ٥ أرقام.
 * من تبدي اللعبة هو لاعب عادي: التطبيق (السيرفر) يوزع الأدوار ويدير الليل والنهار والتصويت.
 *  - كلشي بالسيرفر (docs/mafia-design/mafia.sql): الجهاز ما يوصله أبداً دور غيره، إلا اللي طلع
 *    من اللعبة، أو جماعته إذا هو مافيا. نسأل عن الحالة كل ثانيتين (ماكو قناة ولا بيانات تطلع للكل).
 *  - بالليل الكل يختار اسم (حتى المواطن: «بمنو تشك؟») — حتى محد يعرف الأدوار من منو دا يضغط.
 *  - الاسم يكتبه اللاعب ويشوفه اللي بالغرفة بس: فلتر بالسيرفر، الكيم ماستر يكدر يشيل لاعب، وأكو 🚩 بلاغ.
 *  - الإعلانات: عند الدخول، وبعد ما تخلص اللعبة (رجوع للغرفة أو طلعة). أبداً بنص اللعب.
 *  - طور «موبايل واحد» باقي بـ game-secrethitler.js (شاشات shd-*).
 */
const MAFIA_POLL_MS = 2000;
const MAFIA_V = 2;   // ٢ = نعرف القناص والزعيم والتسكيت. أكو جهاز أقدم (3.9): القناص يمنع البداية، والزعيم والتسكيت ما يشتغلون
const MAFIA_KEY = { room: 'tajammo.mafiaRoom.v1', name: 'tajammo.mafiaName.v1' };
const MAFIA_ROLES = {
  mafia:   { n: 'مافيا',  i: '🕵️', c: 'rose', d: 'بالليل تتفقون على واحد يطلع. وبالنهار لا تخلي أحد يشك بيك.' },
  police:  { n: 'شرطي',   i: '👮', c: 'gold', d: 'كل ليلة تكشف لاعب واحد وتعرف هو مافيا لو لا. النتيجة تطلعلك الصبح بزر «👁️ ذكّرني بدوري».' },
  nurse:   { n: 'ممرض',   i: '💉', c: 'sage', d: 'كل ليلة تحمي واحد من المافيا — تكدر تحمي نفسك، بس مو نفس الشخص ليلتين ورا بعض.' },
  sniper:  { n: 'قناص',   i: '🎯', c: 'gold', d: 'عندك طلقة وحدة. بأي ليلة تكدر تصوّب على واحد، أو تأجّلها لشوكت ما تريد. إذا طلع مافيا: يطلع من اللعبة وترجعلك طلقة ثانية. وإذا مو مافيا: أنت تطلع. أنت ويّا المواطنين.' },
  citizen: { n: 'مواطن',  i: '🙂', c: 'sage', d: 'ما عندك قدرة خاصة. ناقش وصوّت حتى تلگون المافيا.' }
};
/* شغل المافيا إذا بيها زعيم وتسكيت (الدور نفسه يبقى «مافيا» للشرطي والقناص والفوز) */
const MAFIA_JOBS = {
  boss: { n: 'زعيم المافيا', i: '🎩', d: 'القرار إلك: أنت تختار منو يطلع كل ليلة، بالاتفاق ويّا جماعتك — اقتراحاتهم تطلع يم الأسماء. وبالنهار لا تخلي أحد يشك بيك.' },
  mute: { n: 'مافيا التسكيت', i: '🤐', d: 'كل ليلة تسكّت واحد: ما يحچي بنقاش باچر، بس يصوّت. تكدر تسكّت نفسك أو صاحبك حتى تبعد الشك. وتقترح على الزعيم منو يطلع.' },
  both: { n: 'مافيا', i: '🕵️', d: 'كل ليلة تختار منو يطلع، ومنو يسكت بنقاش باچر (يصوّت بس ما يحچي) — وتكدر تسكّت نفسك حتى تبعد الشك.' }
};
function mafiaMyJob(s){ return s.me.boss ? (s.me.muter ? 'both' : 'boss') : s.me.muter ? 'mute' : null; }
function mafiaMyRole(s){ return Object.assign({}, MAFIA_ROLES[s.me.role], MAFIA_JOBS[mafiaMyJob(s)]); }
const MAFIA_MSG = {
  muted: 'المافيا سكّتتك بهالنقاش 🤐 — تكدر تصوّت بعدين',
  busy: 'اللعبة موقفة شوية — جرّب بعدين',
  bad_input: 'تأكد من الكود — ٥ أرقام',
  rate_limited: 'هواية غرف انفتحت هسه — جرّب بعد شوية',
  not_found: 'ما لكينا هاي الغرفة — تأكد من الكود',
  started: 'اللعبة بدت بهاي الغرفة — انتظرهم يخلصون الجولة',
  full: 'الغرفة امتلت (١٥ لاعب)',
  name_taken: 'أكو واحد بنفس الاسم بالغرفة — غيّره شوية',
  name_length: 'الاسم لازم من حرفين لـ٢٠ حرف',
  name_chars: 'الاسم يقبل حروف وأرقام بس، بلا رموز',
  name_contact: 'الاسم ما يصير بيه رقم تلفون أو حساب أو رابط',
  name_offensive: 'هذا الاسم ما ينقبل — اختار غيره',
  not_host: 'بس الكيم ماستر يكدر يسوي هاي',
  few_players: 'لازم ٤ لاعبين على الأقل',
  old_app: 'أكو لاعب تطبيقه قديم وما يعرف القناص — خلّوه يحدّث التطبيق ويدخل من جديد، أو العبوا بلا قناص',
  bad_roles: 'الأدوار أكثر من اللازم على هالعدد — قلّلها',
  too_fast: 'على كيفك — ثانية بين جملة وجملة',
  bad_pick: 'ما تكدر تختار هذا — اختار غيره',
  network: 'تعذّر الاتصال — تأكد من الإنترنت'
};
/* جمل النقاش الجاهزة — للي يلعبون وهم بعيدين. نرسل الرقم بس (الترتيب ما يتغيّر: نسخ قديمة تقراه).
   ١..١٩ عن لاعب ({n} = اسمه)، ٢٠..٣٩ عامة. بلا كتابة حرة، فماكو شي يحتاج مراقبة */
const MAFIA_SAY = {
  1: 'أشك بـ {n}', 2: 'أثق بـ {n}', 3: 'كلام {n} مو مقنع', 4: '{n} ليش هالسكوت؟', 5: 'أتفق ويّا {n}',
  6: 'صوّتوا على {n}', 7: 'كشفت {n}: مافيا 🕵️', 8: 'كشفت {n}: مو مافيا ✅', 9: 'القناص، صوّب على {n} 🎯',
  20: 'مو آني! 😤', 21: 'آني مواطن 🙂', 22: 'آني الشرطي 👮', 23: 'آني الممرض 💉', 24: 'شنو الدليل؟',
  25: 'ما عندي فكرة 🤷', 26: 'لا تستعجلون', 27: 'خلونا نصوّت 🗳️', 28: '😂😂', 29: 'آني القناص 🎯'
};
const mafia = { s: null, code: '', token: '', name: '', join: '', err: '', busy: false, showRole: false,
                sel: null, sel2: null, sayTo: null, reported: {}, poll: null, tick: null, endAt: 0, asking: false, seq: 0, offline: false,
                key: '', streakGame: 0 };

/* ---------------- أدوات ---------------- */
function mafiaNum(n){ return String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]); }
function mafiaLoad(k){ try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } }
function mafiaStore(k, v){ try{ v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
function mafiaToken(){
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
}
function mafiaMsg(st){ return MAFIA_MSG[st] || MAFIA_MSG.busy; }
/* «توزيع متوازن»: ٤-٦ لاعبين ١ مافيا، ٧-٩ ٢، ١٠-١٢ ٣، ١٣-١٥ ٤ (وشرطي ثاني) */
function mafiaBalanced(n){ return { mafia: Math.max(1, Math.ceil(n / 3) - 1), police: n >= 13 ? 2 : 1, nurse: 1 }; }
function mafiaMaxMafia(n){ return Math.max(1, Math.ceil(n / 2) - 1); }
function mafiaName(id){ const p = mafia.s && mafia.s.players.find(x => x.id === id); return p ? p.name : ''; }
function mafiaPlaying(){ return !!(mafia.s && ['lobby', 'end'].indexOf(mafia.s.phase) === -1); }
/* البانر والإعلان البيني: بشاشة الغرفة يطلعون بس بالانتظار وبالنهاية (js/admob.js) */
function mafiaNoAds(){ return state.screen === 'mafia-room' && (!mafia.s || mafiaPlaying()); }

async function mafiaRpc(name, params){
  try{
    const r = await tajammoRpc('tajammo_mafia_' + name, params);
    return r && typeof r === 'object' && r.status ? r : { status: 'busy' };
  }catch(e){ return { status: (e && (e.code === 'NETWORK' || e.code === 'OFFLINE')) ? 'network' : 'busy' }; }
}

/* ---------------- الإعلان ---------------- */
/* نفس مهلة المبارزة و«متفاهمين؟» (مرة كل ٣ دقايق). ما يمنع ولا يأخر الدخول إذا ماكو إعلان */
async function mafiaAd(stillWanted){
  if(!(typeof isNativeApp === 'function' && isNativeApp()) || typeof showInterstitialAndWait !== 'function') return;
  if(typeof matchAdCooling === 'function' && matchAdCooling()) return;
  duelEntryAdAt = Date.now();
  try{ await showInterstitialAndWait({ loadWaitMs: 1500, capMs: 45000, stillWanted: () => !mafiaNoAds() && stillWanted() }); }catch(e){}
}

/* ---------------- الدخول والطلعة ---------------- */
function openMafia(){
  mafia.err = '';
  if(!mafia.name) mafia.name = mafiaLoad(MAFIA_KEY.name) || '';
  if(typeof matchPreloadAd === 'function') matchPreloadAd();
  goto('mafia-home');
}
async function mafiaEnter(kind){
  if(mafia.busy) return;
  const name = mafia.name.trim();
  const code = matchNormCode(mafia.join);
  mafia.err = name.length < 2 ? 'اكتب اسمك أول' : (kind === 'join' && !/^[1-9][0-9]{4}$/.test(code)) ? mafiaMsg('bad_input') : '';
  if(mafia.err){ render(); return; }
  mafiaStore(MAFIA_KEY.name, name);
  mafia.busy = true; render();
  /* الإعلان قبل الدخول — وإلا يغطي الغرفة والباقين ينتظرونه */
  await mafiaAd(() => state.screen === 'mafia-home');
  if(state.screen !== 'mafia-home'){ mafia.busy = false; return; }
  const saved = mafiaLoad(MAFIA_KEY.room);
  const token = kind === 'join' && saved && saved.code === code ? saved.token : mafiaToken();
  const r = kind === 'join' ? await mafiaRpc('join', { p_code: code, p_name: name, p_token: token, p_v: MAFIA_V })
                            : await mafiaRpc('create', { p_name: name, p_token: token, p_v: MAFIA_V });
  mafia.busy = false;
  if(r.status !== 'ok'){ mafia.err = mafiaMsg(r.status); if(state.screen === 'mafia-home') render(); return; }
  if(state.screen !== 'mafia-home'){ mafiaRpc('leave', { p_code: r.code, p_token: token }); return; }
  mafiaOpenRoom(r, token);
}
async function mafiaResume(){
  const saved = mafiaLoad(MAFIA_KEY.room);
  if(!saved || mafia.busy) return;
  mafia.busy = true; render();
  const r = await mafiaRpc('state', { p_code: saved.code, p_token: saved.token });
  mafia.busy = false;
  if(state.screen !== 'mafia-home') return;
  if(r.status !== 'ok'){
    if(r.status === 'not_found') mafiaStore(MAFIA_KEY.room, null);
    mafia.err = r.status === 'not_found' ? 'الغرفة انسدت' : mafiaMsg(r.status);
    render(); return;
  }
  mafiaOpenRoom(r, saved.token);
}
function mafiaOpenRoom(r, token){
  mafia.code = r.code; mafia.token = token; mafia.s = null; mafia.sel = null; mafia.sel2 = null; mafia.showRole = false;
  mafia.err = ''; mafia.offline = false; mafia.reported = {}; mafia.seq++;
  mafia.streakGame = r.phase === 'end' ? r.game : 0;
  mafiaStore(MAFIA_KEY.room, { code: r.code, token, at: Date.now() });
  mafiaTake(r);
  goto('mafia-room');
  mafiaPollStart();
}
/* انشال من الغرفة، أو الغرفة انمسحت */
function mafiaDrop(msg){
  mafiaPollStop();
  mafiaStore(MAFIA_KEY.room, null);
  mafia.s = null; mafia.code = ''; mafia.token = ''; mafia.err = msg || '';
  if(state.screen === 'mafia-room'){ state.history = ['hub']; state.screen = 'mafia-home'; render(); }
}
/* goto/goBack يسألون هنا قبل ما يطلعون (state-and-helpers.js) */
function mafiaLeaveGuard(next){
  if(state.screen !== 'mafia-room' || next === 'mafia-room' || !mafia.s) return true;
  if(mafiaPlaying() && mafia.s.me.alive && !confirm('تطلع من اللعبة؟ دورك ينكشف وما تكدر ترجع لهاي الجولة')) return false;
  const ended = mafia.s.phase === 'end';
  mafiaRpc('leave', { p_code: mafia.code, p_token: mafia.token });
  mafiaPollStop();
  mafiaStore(MAFIA_KEY.room, null);
  mafia.s = null; mafia.code = ''; mafia.token = '';
  if(ended) setTimeout(() => mafiaAd(() => ['hub', 'mafia-home'].indexOf(state.screen) !== -1), 0);
  return true;
}

/* ---------------- التحديث من السيرفر ---------------- */
function mafiaPollStart(){
  mafiaPollStop();
  mafia.poll = setInterval(mafiaRefresh, MAFIA_POLL_MS);
  mafia.tick = setInterval(mafiaClock, 500);
}
function mafiaPollStop(){
  clearInterval(mafia.poll); clearInterval(mafia.tick);
  mafia.poll = mafia.tick = null; mafia.seq++; mafia.asking = false;
}
async function mafiaRefresh(){
  if(state.screen !== 'mafia-room'){ mafiaPollStop(); return; }
  if(mafia.asking || mafia.busy) return;
  const seq = mafia.seq;
  mafia.asking = true;
  const r = await mafiaRpc('state', { p_code: mafia.code, p_token: mafia.token });
  if(seq !== mafia.seq) return;               // صار شي ثاني خلال السؤال (ضغطة، طلعة) — هذا الجواب قديم
  mafia.asking = false;
  mafiaApply(r);
}
function mafiaApply(r){
  if(r.status === 'not_found'){ mafiaDrop('طلعت من الغرفة أو الغرفة انسدت'); return; }
  if(r.status !== 'ok'){
    if(!mafia.offline){ mafia.offline = true; if(state.screen === 'mafia-room') render(); }
    return;
  }
  const was = mafia.s;
  const wasOffline = mafia.offline;
  mafia.offline = false;
  const changed = mafiaTake(r);
  if((changed || wasOffline) && state.screen === 'mafia-room'){
    render();
    if(!was || was.rev !== r.rev) window.scrollTo({ top: 0 });
  }
  /* الكيم ماستر رجّعهم للغرفة بعد ما خلصت: فاصل طبيعي */
  if(was && was.phase === 'end' && r.phase === 'lobby') mafiaAd(() => state.screen === 'mafia-room');
}
/* ترجع true إذا أكو شي يبين تغيّر (غير الوقت) — حتى ما نرسم الشاشة كل ثانيتين على الفاضي */
function mafiaTake(r){
  const prev = mafia.s;
  if(!prev || prev.rev !== r.rev){ mafia.sel = null; mafia.sel2 = null; mafia.sayTo = null; mafia.showRole = false; mafia.err = ''; }
  mafia.s = r;
  mafia.endAt = r.left_ms === null ? 0 : Date.now() + r.left_ms;
  if(r.phase === 'end' && mafia.streakGame !== r.game){
    mafia.streakGame = r.game;
    if(typeof streakBump === 'function') streakBump();
  }
  if(r.phase === 'end' && typeof matchPreloadAd === 'function') matchPreloadAd();
  const key = JSON.stringify(Object.assign({}, r, { left_ms: null }));
  const changed = key !== mafia.key;
  mafia.key = key;
  return changed;
}
function mafiaClockText(){
  const s = Math.max(0, Math.ceil((mafia.endAt - Date.now()) / 1000));
  return mafiaNum(Math.floor(s / 60)) + ':' + mafiaNum(String(s % 60).padStart(2, '0'));
}
function mafiaClock(){
  const n = document.getElementById('mf-clock');
  if(!n || !mafia.endAt) return;
  n.textContent = mafiaClockText();
  n.classList.toggle('low', mafia.endAt - Date.now() < 11000);
}
/* أي زر: طلب واحد بالمرة، والجواب هو الحالة الجديدة */
async function mafiaDo(name, params){
  if(mafia.busy || !mafia.s) return;
  mafia.busy = true; mafia.err = ''; mafia.seq++; mafia.asking = false;
  const seq = mafia.seq;
  render();
  const r = await mafiaRpc(name, Object.assign({ p_code: mafia.code, p_token: mafia.token }, params));
  mafia.busy = false;
  if(seq !== mafia.seq) return;
  if(r.status !== 'ok' && r.status !== 'not_found'){ mafia.err = mafiaMsg(r.status); if(state.screen === 'mafia-room') render(); return; }
  mafiaApply(r);
  if(state.screen === 'mafia-room') render();
}
function mafiaHostDo(what, args){ return mafiaDo('host', { p_do: what, p_args: args || {} }); }
function mafiaAct(pick, mute){ return mafiaDo('act', Object.assign({ p_rev: mafia.s.rev, p_pick: pick }, mute === undefined ? {} : { p_mute: mute })); }

/* ============================ الشاشات ============================ */
function renderMafiaHome(){
  const saved = mafiaLoad(MAFIA_KEY.room);
  const fresh = saved && saved.code && Date.now() - (saved.at || 0) < 3 * 60 * 60 * 1000;
  const dis = mafia.busy ? 'disabled' : '';
  const w = el(`<div>
    <div class="panel mf-center">
      <div class="mf-big" aria-hidden="true">🕵️</div>
      <div class="section-title mf-mid">مافيا</div>
      <div class="section-sub">بيناتكم مافيا متخفية. كل واحد دوره بموبايله — اكشفوهم قبل ما يطلّعونكم واحد واحد.</div>
      ${fresh ? `<div class="btn-row mf-mid"><button class="btn btn-gold" id="mf-resume" ${dis}>ارجع للغرفة ${mafiaNum(saved.code)}</button></div>` : ''}
      <label class="mf-label" for="mf-name">اسمك باللعبة</label>
      <input type="text" id="mf-name" maxlength="20" autocomplete="off" placeholder="مثلاً: علي" value="${escapeHtml(mafia.name)}">
      ${mafia.err ? `<div class="mf-err" role="alert">${escapeHtml(mafia.err)}</div>` : ''}
      <button class="btn btn-gold mf-wide" id="mf-create" ${dis}>${mafia.busy ? '...لحظة' : 'افتح غرفة (أنت الكيم ماستر)'}</button>
      <div class="mf-or">أو ادخل بكود صديقك</div>
      <div class="mf-join">
        <input type="text" id="mf-code" inputmode="numeric" maxlength="8" autocomplete="off" aria-label="كود الغرفة" placeholder="الكود" value="${escapeHtml(mafia.join)}">
        <button class="btn btn-gold" id="mf-join" ${dis}>ادخل</button>
      </div>
      <div class="mf-note">اسمك يشوفه اللي بالغرفة بس. باللعب أونلاين توافق على <a href="https://teaizteaiz46-blip.github.io/tajammo-game/terms.html" target="_blank" rel="noopener">الشروط</a>.</div>
    </div>
    <button class="panel mf-local" id="mf-local"><b>📱 ماكو نت؟ العبوها بموبايل واحد</b><span>الموبايل يفتر بينكم ويوزع الأدوار، والتصويت بيناتكم</span></button>
    <div class="panel">
      <div class="section-title" style="font-size:16px;">شلون تنلعب</div>
      <div class="mf-how">${Object.keys(MAFIA_ROLES).map(k => `<div><b>${MAFIA_ROLES[k].i} ${MAFIA_ROLES[k].n}</b> ${MAFIA_ROLES[k].d}</div>`).join('')}
        <div><b>🎩 زعيم و🤐 تسكيت</b> إذا المافيا اثنين أو أكثر: الزعيم يقرر منو يطلع، ومافيا التسكيت كل ليلة يسكّت واحد بنقاش اليوم الجاي (يصوّت بس ما يحچي). وإذا مافيا وحدة، الكيم ماستر يختار بيها تسكيت لو لا.</div>
        <div><b>🏁 الفوز</b> المواطنين يفوزون إذا طلعت كل المافيا، والمافيا تفوز إذا صار عددها بگد الباقين.</div></div>
    </div>
  </div>`);
  w.querySelector('#mf-name').addEventListener('input', e => { mafia.name = e.target.value; });
  w.querySelector('#mf-code').addEventListener('input', e => { mafia.join = e.target.value; });
  w.querySelector('#mf-code').addEventListener('keydown', e => { if(e.key === 'Enter') mafiaEnter('join'); });
  w.querySelector('#mf-create').addEventListener('click', () => mafiaEnter('create'));
  w.querySelector('#mf-join').addEventListener('click', () => mafiaEnter('join'));
  w.querySelector('#mf-local').addEventListener('click', () => { if(!mafia.busy) goto('shd-setup'); });
  const rs = w.querySelector('#mf-resume');
  if(rs) rs.addEventListener('click', mafiaResume);
  return w;
}

function mafiaHead(icon, title, sub){
  const s = mafia.s;
  return `<div class="mf-head"><span>${s.round ? 'الليلة ' + mafiaNum(s.round) : 'الغرفة ' + mafiaNum(s.code)}</span>
      ${mafia.endAt ? `<span id="mf-clock" class="mf-clock">${mafiaClockText()}</span>` : ''}</div>
    <div class="mf-big" aria-hidden="true">${icon}</div>
    <div class="section-title mf-mid">${title}</div>
    ${sub ? `<div class="section-sub">${sub}</div>` : ''}`;
}
function mafiaRoleTag(role){ const r = MAFIA_ROLES[role]; return r ? `<span class="mf-tag ${r.c}">${r.i} ${r.n}</span>` : ''; }

/* قائمة أسماء ينضغط عليها. ok(p) = ينعرض ويتفعّل؟ */
function mafiaPicker(ok, chosen, mute){
  const s = mafia.s, key = mute ? 'mmute' : 'mpick';
  return `<div class="mf-grid">${s.players.filter(p => p.alive).map(p => {
    const can = ok(p) && !mafia.busy;
    const mates = s.players.filter(x => x[key] === p.id && x.id !== s.me.id).map(x => escapeHtml(x.name) + (!mute && x.job === 'boss' ? ' 🎩' : ''));
    const muting = !mute && s.players.some(x => x.mmute === p.id && x.id !== s.me.id);
    return `<button class="mf-pick ${chosen === p.id ? 'on' : ''}" data-${mute ? 'mute' : 'pick'}="${p.id}" aria-pressed="${chosen === p.id}" ${can ? '' : 'disabled'}>
      <span>${escapeHtml(p.name)}${p.id === s.me.id ? ' (أنت)' : ''}</span>${p.role === 'mafia' && s.me.role === 'mafia' ? '<small>وياك 🕵️</small>' : ''}
      ${mates.length ? `<small>اختاره: ${mates.join('، ')}</small>` : ''}${muting ? '<small>راح يتسكّت 🤐</small>' : ''}</button>`;
  }).join('')}</div>`;
}

function renderMafiaRoom(){
  const s = mafia.s;
  if(!s) return el(`<div class="panel mf-center"><div class="section-sub">...لحظة</div></div>`);
  const w = el('<div class="mf-room"></div>');
  if(mafia.offline) w.appendChild(el('<div class="mf-err" role="status">النت مقطوع — نحاول نرجعك للغرفة...</div>'));
  if(mafia.err) w.appendChild(el(`<div class="mf-err" role="alert">${escapeHtml(mafia.err)}</div>`));
  const body = { lobby: mafiaLobby, role: mafiaRole, night: mafiaNight, dawn: mafiaResult, day: mafiaDay,
                 vote: mafiaVote, verdict: mafiaResult, end: mafiaEnd }[s.phase];
  w.appendChild(body(s));
  if(mafiaPlaying()){
    if(s.phase === 'day' || s.phase === 'vote') w.appendChild(mafiaTalk(s));
    if(s.phase !== 'role') w.appendChild(mafiaMine(s));
    w.appendChild(mafiaRoster(s));
    if(s.me.host) w.appendChild(mafiaNextBtn(s));
  }
  if(s.phase === 'lobby' || s.phase === 'end'){
    const out = el('<div class="btn-row mf-mid"><button class="btn btn-ghost" id="mf-leave">اطلع من الغرفة</button></div>');
    out.firstElementChild.addEventListener('click', () => { if(mafiaLeaveGuard('mafia-home')){ state.history = ['hub']; state.screen = 'mafia-home'; render(); } });
    w.appendChild(out);
  }
  w.querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', () => { mafia.sel = Number(b.dataset.pick); render(); }));
  w.querySelectorAll('[data-mute]').forEach(b => b.addEventListener('click', () => { mafia.sel2 = Number(b.dataset.mute); render(); }));
  w.querySelectorAll('[data-report]').forEach(b => b.addEventListener('click', () => mafiaReport(Number(b.dataset.report))));
  return w;
}

function mafiaLobby(s){
  const n = s.players.length, host = s.me.host;
  const sn = s.sniper_n || 0;
  const old = sn ? s.players.filter(p => p.old) : [];
  const oldAny = s.players.some(p => p.old);
  const maxM = mafiaMaxMafia(n);
  const bal = mafiaBalanced(n);
  const isBal = s.mafia_n === bal.mafia && s.police_n === bal.police && s.nurse_n === bal.nurse;
  const need = n < 4 ? 'لازم ٤ لاعبين على الأقل'
    : (s.mafia_n > maxM || s.mafia_n + s.police_n + s.nurse_n + sn > n) ? 'الأدوار أكثر من اللازم على هالعدد — قلّلها'
    : old.length ? 'تطبيق ' + old.map(p => escapeHtml(p.name)).join('، ') + ' قديم وما يعرف القناص — حدّثوه وادخلوا من جديد، أو العبوا بلا قناص' : '';
  const row = (k, label, v, lo, hi) => `<div class="mf-step"><span>${label}</span>${host
    ? `<span class="mf-step-c"><button class="btn btn-ghost btn-sm" data-k="${k}" data-v="${v - 1}" aria-label="نقّص ${label}" ${v <= lo || mafia.busy ? 'disabled' : ''}>−</button><b>${mafiaNum(v)}</b><button class="btn btn-ghost btn-sm" data-k="${k}" data-v="${v + 1}" aria-label="زوّد ${label}" ${v >= hi || mafia.busy ? 'disabled' : ''}>+</button></span>`
    : `<b>${mafiaNum(v)}</b>`}</div>`;
  const shareText = 'تعالوا نلعب «مافيا» 🕵️ على تجمّع — كود الغرفة: ' + s.code;
  const w = el(`<div>
    <div class="panel mf-center">
      <div class="section-sub">كود الغرفة</div>
      <div class="mf-code">${mafiaNum(s.code)}</div>
      <a class="btn btn-ghost btn-sm" href="${matchWaHref(shareText)}" target="_blank" rel="noopener">دز الكود بالواتساب</a>
    </div>
    <div class="panel">
      <div class="section-title" style="font-size:16px;">اللاعبين (${mafiaNum(n)})</div>
      <div class="mf-list">${s.players.map(p => `<div class="mf-row ${p.id === s.me.id ? 'me' : ''}"><span>${escapeHtml(p.name)}${p.id === s.me.id ? ' (أنت)' : ''}${p.host ? ' <small>👑 كيم ماستر</small>' : ''}</span>
        <span>${p.id !== s.me.id ? mafiaFlag(p) : ''}${host && p.id !== s.me.id ? `<button class="btn btn-ghost btn-sm" data-kick="${p.id}">شيله</button>` : ''}</span></div>`).join('')}</div>
    </div>
    <div class="panel">
      <div class="section-title" style="font-size:16px;">الأدوار</div>
      ${row('mafia', '🕵️ مافيا', s.mafia_n, 1, Math.max(maxM, 1))}
      ${s.mafia_n >= 2
        ? `<div class="mf-note mf-jobs">${oldAny ? 'أكو تطبيق قديم بالغرفة، فتنلعب بلا زعيم ولا تسكيت' : 'واحد منهم زعيم 🎩 وواحد مافيا التسكيت 🤐'}</div>`
        : `<div class="mf-step"><span>🤐 المافيا يسكّت هم</span>${host ? `<button class="btn btn-sm ${s.mute_on ? 'btn-gold' : 'btn-ghost'}" id="mf-muteon" aria-pressed="${!!s.mute_on}" ${mafia.busy ? 'disabled' : ''}>${s.mute_on ? 'إي ✓' : 'لا'}</button>` : `<b>${s.mute_on ? 'إي' : 'لا'}</b>`}</div>
           ${s.mute_on && oldAny ? '<div class="mf-note mf-jobs">أكو تطبيق قديم بالغرفة، فالتسكيت ما راح يشتغل</div>' : ''}`}
      ${row('police', '👮 شرطي', s.police_n, 0, 3)}
      ${row('nurse', '💉 ممرض', s.nurse_n, 0, 3)}
      ${row('sniper', '🎯 قناص', sn, 0, 1)}
      <div class="mf-step"><span>🙂 مواطن</span><b>${mafiaNum(Math.max(0, n - s.mafia_n - s.police_n - s.nurse_n - sn))}</b></div>
      ${host && n >= 4 ? `<button class="btn btn-ghost btn-sm mf-wide" id="mf-balance" ${isBal || mafia.busy ? 'disabled' : ''}>${isBal ? '⚖️ التوزيع متوازن ✓' : `⚖️ توزيع متوازن لـ${mafiaNum(n)} لاعبين`}</button>` : ''}
      <div class="mf-step"><span>⏱️ وقت النقاش</span>${host ? `<span class="mf-times">${[60, 120, 180, 300].map(d => `<button class="btn btn-sm ${s.day_secs === d ? 'btn-gold' : 'btn-ghost'}" data-k="day" data-v="${d}" aria-pressed="${s.day_secs === d}" aria-label="${mafiaNum(d / 60)} دقايق">${mafiaNum(d / 60)}</button>`).join('')} د</span>` : `<b>${mafiaNum(s.day_secs / 60)} د</b>`}</div>
    </div>
    <div class="mf-center">${host
      ? `${need ? `<div class="mf-hint">${need}</div>` : ''}<button class="btn btn-gold mf-wide" id="mf-start" ${need || mafia.busy ? 'disabled' : ''}>ابدأ اللعبة</button>
         <div class="mf-note">من تبدي تصير لاعب مثلهم — دورك يطلعلك بالسر والتطبيق يدير اللعبة.</div>`
      : `<div class="mf-hint">ننتظر ${escapeHtml((s.players.find(p => p.host) || {}).name || 'الكيم ماستر')} يبدي اللعبة...</div>`}</div>
  </div>`);
  w.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => {
    const a = { mafia: s.mafia_n, police: s.police_n, nurse: s.nurse_n, sniper: sn, mute: !!s.mute_on, day: s.day_secs };
    a[b.dataset.k] = Number(b.dataset.v);
    mafiaHostDo('settings', a);
  }));
  w.querySelectorAll('[data-kick]').forEach(b => b.addEventListener('click', () => {
    if(confirm('تشيل ' + mafiaName(Number(b.dataset.kick)) + ' من الغرفة؟')) mafiaHostDo('kick', { id: b.dataset.kick });
  }));
  const mu = w.querySelector('#mf-muteon');
  if(mu) mu.addEventListener('click', () => mafiaHostDo('settings', { mafia: s.mafia_n, police: s.police_n, nurse: s.nurse_n, sniper: sn, mute: !s.mute_on, day: s.day_secs }));
  const bl = w.querySelector('#mf-balance');
  if(bl) bl.addEventListener('click', () => mafiaHostDo('settings', Object.assign({ day: s.day_secs, sniper: sn, mute: !!s.mute_on }, bal)));
  const st = w.querySelector('#mf-start');
  if(st) st.addEventListener('click', () => mafiaHostDo('start'));
  return w;
}

function mafiaRole(s){
  const r = mafiaMyRole(s);
  const mates = s.players.filter(p => p.role === 'mafia' && p.id !== s.me.id).map(p => escapeHtml(p.name) + (MAFIA_JOBS[p.job] ? ` (${MAFIA_JOBS[p.job].i} ${MAFIA_JOBS[p.job].n})` : ''));
  const w = el(`<div class="panel mf-center">${mafiaHead(mafia.showRole ? r.i : '🤫', mafia.showRole ? 'أنت ' + r.n : 'دورك جاهز',
      mafia.showRole ? r.d : 'تأكد محد يشوف شاشتك')}
    ${mafia.showRole && s.me.role === 'mafia' ? `<div class="mf-mates">${mates.length ? 'جماعتك: <b>' + mates.join('، ') + '</b>' : 'أنت المافيا الوحيد'}</div>` : ''}
    ${s.me.acted ? `<div class="mf-hint">ننتظر الباقين يشوفون أدوارهم (${mafiaNum(s.done)}/${mafiaNum(s.alive)})</div>`
      : mafia.showRole ? `<button class="btn btn-gold mf-wide" id="mf-ok" ${mafia.busy ? 'disabled' : ''}>عرفت دوري</button>`
      : `<button class="btn btn-gold mf-wide" id="mf-show">شوف دورك</button>`}
  </div>`);
  const a = w.querySelector('#mf-show'), b = w.querySelector('#mf-ok');
  if(a) a.addEventListener('click', () => { mafia.showRole = true; render(); });
  /* نخفي الدور أول ما يضغط — الموبايل يبقى بإيده والناس حوله */
  if(b) b.addEventListener('click', () => { mafia.showRole = false; mafiaAct(null); });
  return w;
}

function mafiaWatching(icon, title){
  return el(`<div class="panel mf-center">${mafiaHead(icon, title, 'أنت طلعت من اللعبة — تفرّج وانت ساكت 🤐')}</div>`);
}
function mafiaNight(s){
  if(!s.me.alive) return mafiaWatching('🌙', 'صار الليل');
  if(s.me.muter) return mafiaMuteNight(s);
  /* نفس الشكل ونفس عدد الضغطات للكل: محد يعرف من برّا منو عنده دور */
  const ask = { mafia: s.me.boss ? 'أنت الزعيم 🎩 — منو يطلع هالليلة؟' : s.players.some(p => p.job) ? 'منو تقترح على الزعيم يطلع؟' : 'منو تطلّعون هالليلة؟', police: 'منو تكشف؟', nurse: 'منو تحمي؟', sniper: 'على منو تصوّب؟ إذا طلع مو مافيا، أنت تطلع.', citizen: 'بمنو تشك؟' }[s.me.role];
  const ok = p => s.me.role === 'mafia' ? p.role !== 'mafia' : s.me.role === 'nurse' ? p.id !== s.me.last_save : p.id !== s.me.id;
  return mafiaPickPanel(s, '🌙', 'صار الليل', ask, ok, 'أكّد', s.me.role === 'sniper' ? 'أجّل طلقتي 🎯' : '');
}
/* مافيا التسكيت: منو يسكت (أو ولا واحد)، ومنو يطلع — قراره إذا وحده، واقتراح إذا أكو زعيم غيره */
function mafiaMuteNight(s){
  const done = s.me.acted;
  const kill = mafia.sel !== null ? mafia.sel : s.me.pick;
  const mute = mafia.sel2 !== null ? mafia.sel2 : done ? (s.me.pick2 === null ? 0 : s.me.pick2) : null;
  const saved = done && kill === s.me.pick && mute === (s.me.pick2 === null ? 0 : s.me.pick2);
  const w = el(`<div class="panel mf-center">${mafiaHead('🌙', 'صار الليل', '')}
    <div class="mf-ask">🤐 منو تسكّت بنقاش باچر؟</div>
    ${mafiaPicker(() => true, mute, true)}
    <button class="mf-pick mf-skip ${mute === 0 ? 'on' : ''}" data-mute="0" aria-pressed="${mute === 0}" ${mafia.busy ? 'disabled' : ''}><span>ولا واحد</span></button>
    <div class="mf-ask">${s.me.boss ? '🕵️ منو يطلع هالليلة؟' : '🎩 منو تقترح على الزعيم يطلع؟ (إذا تريد)'}</div>
    ${mafiaPicker(p => p.role !== 'mafia', kill)}
    <button class="btn btn-gold mf-wide" id="mf-send" ${mute === null || (s.me.boss && !kill) || saved || mafia.busy ? 'disabled' : ''}>${saved ? 'انحسب ✓' : 'أكّد'}</button>
    <div class="mf-hint">${mafiaNum(s.done)} من ${mafiaNum(s.alive)} خلصوا${saved ? ' — تكدر تغيّر لحد ما الكل يخلص' : ''}</div>
  </div>`);
  w.querySelector('#mf-send').addEventListener('click', () => { mafia.sel = mafia.sel2 = null; mafiaAct(kill || null, mute || null); });
  return w;
}
function mafiaVote(s){
  if(!s.me.alive) return mafiaWatching('🗳️', 'التصويت');
  return mafiaPickPanel(s, '🗳️', 'التصويت', 'منو تتوقع مافيا؟ الأكثر أصوات يطلع، والتعادل ما يطلّع أحد.', p => p.id !== s.me.id, 'صوّت', 'ولا واحد');
}
function mafiaPickPanel(s, icon, title, ask, ok, btn, skip){
  const chosen = mafia.sel !== null ? mafia.sel : (s.me.acted ? (s.me.pick === null ? 0 : s.me.pick) : null);
  const saved = s.me.acted && (mafia.sel === null || mafia.sel === (s.me.pick === null ? 0 : s.me.pick));
  const w = el(`<div class="panel mf-center">${mafiaHead(icon, title, ask)}
    ${mafiaPicker(ok, chosen)}
    ${skip ? `<button class="mf-pick mf-skip ${chosen === 0 ? 'on' : ''}" data-pick="0" aria-pressed="${chosen === 0}" ${mafia.busy ? 'disabled' : ''}><span>${skip}</span></button>` : ''}
    <button class="btn btn-gold mf-wide" id="mf-send" ${chosen === null || saved || mafia.busy ? 'disabled' : ''}>${saved ? 'انحسب ✓' : btn}</button>
    <div class="mf-hint">${mafiaNum(s.done)} من ${mafiaNum(s.alive)} خلصوا${saved ? ' — تكدر تغيّر لحد ما الكل يخلص' : ''}</div>
  </div>`);
  w.querySelector('#mf-send').addEventListener('click', () => { const p = mafia.sel; mafia.sel = null; mafiaAct(p ? p : null); });
  return w;
}

function mafiaResultText(s){
  const r = s.result || {};
  const who = r.out ? escapeHtml(mafiaName(r.out)) : '';
  if(r.kind === 'vote') return r.out
    ? { i: '🗳️', t: `${who} طلع بالتصويت`, d: 'چان ' + mafiaRoleTag(r.role) }
    : { i: '🤷', t: 'محد طلع', d: r.tie ? 'الأصوات تعادلت' : 'ما اتفقتوا على واحد' };
  /* طلقة القناص: السيرفر يكول منو طلع بس — مو على منو صوّب إذا أخطأ (هذا يكشف إنه بريء) */
  const h = r.shot, sh = h ? escapeHtml(mafiaName(h.out)) : '';
  const shot = !h ? '' : h.hit ? `القناص صاد ${sh} — چان ${mafiaRoleTag('mafia')}` : `القناص أخطأ وطلع: ${sh} ${mafiaRoleTag('sniper')}`;
  const line = t => shot ? t + `<div class="mf-shot">${shot}</div>` : t;
  if(!r.out && h) return { i: '🎯', t: h.hit ? `القناص صاد ${sh}` : `القناص أخطأ وطلع`,
    d: (h.hit ? 'چان ' + mafiaRoleTag('mafia') : `چان ${sh} ${mafiaRoleTag('sniper')}`) + (r.saved ? '<div class="mf-shot">والممرض حمى الشخص الصح 💉</div>' : '') };
  return r.out ? { i: '☀️', t: `المافيا طلّعت ${who}`, d: line('چان ' + mafiaRoleTag(r.role)) }
    : { i: '☀️', t: 'محد طلع هالليلة', d: r.saved ? 'الممرض حمى الشخص الصح 💉' : 'المافيا ما اختارت أحد' };
}
/* نتيجة الليلة بسطر واحد (النقاش والنهاية) */
function mafiaNightLine(s){
  const h = s.result && s.result.shot, t = mafiaResultText(s).t;
  return h && s.result.out ? t + (h.hit ? ' — والقناص صاد ' + escapeHtml(mafiaName(h.out)) : ' — والقناص أخطأ وطلع') : t;
}
function mafiaVotesHtml(s){
  const v = s.result && s.result.kind === 'vote' && s.result.votes;
  if(!v || !v.length) return '';
  const by = {};
  v.forEach(x => { const k = x.to || 0; (by[k] = by[k] || []).push(mafiaName(x.by)); });
  return `<div class="mf-list mf-votes">${Object.keys(by).sort((a, b) => by[b].length - by[a].length).map(k =>
    `<div class="mf-row"><span><b>${k === '0' ? 'ولا واحد' : escapeHtml(mafiaName(Number(k)))}</b> <small>${by[k].map(escapeHtml).join('، ')}</small></span><b>${mafiaNum(by[k].length)}</b></div>`).join('')}</div>`;
}
/* منو ساكت بنقاش هاليوم — الكل يشوفه، حتى محد ينتظره يحچي */
function mafiaMutedHtml(s){
  const p = s.players.find(x => x.muted && x.alive);
  if(!p) return '';
  return `<div class="mf-muted">🤐 ${p.id === s.me.id ? 'المافيا سكّتتك: لا تحچي ولا تأشر بهالنقاش — بس تكدر تصوّت' : `<b>${escapeHtml(p.name)}</b> مسكّت بهالنقاش — ما يحچي، بس يصوّت`}</div>`;
}
function mafiaResult(s){
  const t = mafiaResultText(s);
  return el(`<div class="panel mf-center">${mafiaHead(t.i, t.t, t.d)}${s.phase === 'dawn' ? mafiaMutedHtml(s) : ''}${mafiaVotesHtml(s)}
    ${s.result && (s.result.out === s.me.id || (s.result.shot && s.result.shot.out === s.me.id)) ? '<div class="mf-hint">أنت طلعت — تكدر تتفرج، بس لا تحچي 🤐</div>' : ''}</div>`);
}
function mafiaDay(s){
  const t = mafiaResultText(s);
  return el(`<div class="panel mf-center">${mafiaHead('💬', 'وقت النقاش', s.me.muted ? 'اسمعهم وشوف منو تصوّت عليه.' : s.me.alive ? 'احچوا بيناتكم: منو تتوقعون المافيا؟ بعدها التصويت.' : 'أنت طلعت من اللعبة — تفرّج وانت ساكت 🤐')}
    ${mafiaMutedHtml(s)}
    <div class="mf-hint">آخر ليلة: ${mafiaNightLine(s)}</div></div>`);
}
function mafiaSayText(x){
  const t = MAFIA_SAY[x.k];
  return t ? escapeHtml(t).split('{n}').join('<b>' + escapeHtml(x.to ? mafiaName(x.to) : '') + '</b>') : '';
}
/* شنو انحچى (الأحدث فوگ) */
function mafiaFeed(s){
  const says = (s.says || []).filter(x => MAFIA_SAY[x.k]).slice().reverse();
  return says.length ? `<div class="mf-feed" aria-live="polite">${says.map(x =>
    `<div class="mf-say ${x.by === s.me.id ? 'me' : ''}"><small>${escapeHtml(mafiaName(x.by))}</small><span>${mafiaSayText(x)}</span></div>`).join('')}</div>` : '';
}
function mafiaTalk(s){
  const feed = mafiaFeed(s);
  if(s.phase !== 'day' || !s.me.alive || s.me.muted) return feed ? el(`<div class="panel"><div class="section-title" style="font-size:15px;">النقاش</div>${feed}</div>`) : el('<div hidden></div>');
  const to = s.players.find(p => p.id === mafia.sayTo && p.alive);
  const btn = k => `<button class="mf-phrase" data-say="${k}" ${mafia.busy ? 'disabled' : ''}>${mafiaSayText({ k, to: to && k < 20 ? to.id : null })}</button>`;
  const keys = Object.keys(MAFIA_SAY).map(Number).filter(k => (k !== 9 && k !== 29) || s.sniper_n);
  const w = el(`<div class="panel"><div class="section-title" style="font-size:15px;">بعيدين؟ احچوا من هنا</div>
    ${feed || '<div class="mf-hint">اضغط جملة وتطلع للكل</div>'}
    <div class="mf-phrases">${keys.filter(k => k >= 20).map(btn).join('')}</div>
    <div class="mf-hint">أو احچي عن لاعب:</div>
    <div class="mf-phrases">${s.players.filter(p => p.alive && p.id !== s.me.id).map(p =>
      `<button class="mf-phrase name ${to && to.id === p.id ? 'on' : ''}" data-to="${p.id}" aria-pressed="${!!(to && to.id === p.id)}">${escapeHtml(p.name)}</button>`).join('')}</div>
    ${to ? `<div class="mf-phrases mf-about">${keys.filter(k => k < 20).map(btn).join('')}</div>` : ''}</div>`);
  w.querySelectorAll('[data-to]').forEach(b => b.addEventListener('click', () => {
    const id = Number(b.dataset.to); mafia.sayTo = mafia.sayTo === id ? null : id; render();
  }));
  w.querySelectorAll('[data-say]').forEach(b => b.addEventListener('click', () => {
    const k = Number(b.dataset.say);
    mafiaDo('say', { p_k: k, p_to: k < 20 ? mafia.sayTo : null });
  }));
  return w;
}

/* دوري: مخفي، ويبين بضغطة — وينخفي وحده بكل مرحلة */
function mafiaMine(s){
  const r = mafiaMyRole(s);
  const notes = s.me.notes || [];
  const w = el(`<div class="panel mf-mine"><button class="btn btn-ghost btn-sm" id="mf-mine" aria-expanded="${mafia.showRole}">${mafia.showRole ? '🙈 اخفي دوري' : '👁️ ذكّرني بدوري'}</button>
    ${mafia.showRole ? `<div><b>${r.i} ${r.n}</b><div class="mf-hint">${r.d}</div>
      ${notes.map(n => `<div>الليلة ${mafiaNum(n.round)}: ${s.me.role === 'sniper' ? 'صوّبت على ' : ''}<b>${escapeHtml(n.name)}</b> ${n.mafia ? '🕵️ مافيا' : '✅ مو مافيا'}</div>`).join('')}</div>` : ''}</div>`);
  w.querySelector('#mf-mine').addEventListener('click', () => { mafia.showRole = !mafia.showRole; render(); });
  return w;
}
function mafiaFlag(p){
  return `<button class="mf-flag" data-report="${p.id}" aria-label="بلّغ عن اسم ${escapeHtml(p.name)}" ${mafia.reported[p.id] ? 'disabled' : ''}>${mafia.reported[p.id] ? 'انبلّغ ✓' : '🚩'}</button>`;
}
async function mafiaReport(id){
  if(mafia.reported[id] || !confirm('تبلّغ عن اسم «' + mafiaName(id) + '»؟')) return;
  mafia.reported[id] = true; render();
  const r = await mafiaRpc('report', { p_code: mafia.code, p_token: mafia.token, p_player: id });
  if(r.status !== 'ok'){ delete mafia.reported[id]; mafia.err = mafiaMsg(r.status); if(state.screen === 'mafia-room') render(); }
}
function mafiaRoster(s){
  const out = s.players.filter(p => !p.alive);
  if(!out.length) return el('<div hidden></div>');
  return el(`<div class="panel"><div class="section-title" style="font-size:15px;">طلعوا من اللعبة</div>
    <div class="mf-list">${out.map(p => `<div class="mf-row"><span>${escapeHtml(p.name)}</span>${mafiaRoleTag(p.role)}</div>`).join('')}</div></div>`);
}
function mafiaNextBtn(s){
  const w = el(`<div class="mf-center"><button class="btn btn-ghost btn-sm" id="mf-next" ${mafia.busy ? 'disabled' : ''}>${s.phase === 'day' ? '🗳️ ابدأ التصويت هسه' : '⏭️ المرحلة الجاية'}</button></div>`);
  w.querySelector('#mf-next').addEventListener('click', () => {
    if(['role', 'night', 'vote'].indexOf(s.phase) !== -1 && !confirm('بعد أكو ناس ما خلصوا. ننتقل بدونهم؟')) return;
    mafiaHostDo('next', { rev: s.rev });
  });
  return w;
}

function mafiaEnd(s){
  const mine = (s.winner === 'mafia') === (s.me.role === 'mafia');
  const w = el(`<div><div class="panel mf-center">
      <div class="mf-big" aria-hidden="true">${s.winner === 'mafia' ? '🕵️' : '🎉'}</div>
      <div class="section-title mf-mid">${s.winner === 'mafia' ? 'فازت المافيا' : 'فاز المواطنين'}</div>
      <div class="section-sub">${mine ? 'مبروك، فريقك فاز!' : 'خسرتوا هالمرة'} ${s.result && (s.result.out || s.result.shot) ? '— ' + mafiaNightLine(s) : ''}</div>
      ${s.me.host ? `<button class="btn btn-gold mf-wide" id="mf-again" ${mafia.busy ? 'disabled' : ''}>جولة جديدة</button>` : '<div class="mf-hint">ننتظر الكيم ماستر يبدي جولة جديدة...</div>'}
    </div>
    <div class="panel"><div class="section-title" style="font-size:16px;">الأدوار</div>
      <div class="mf-list">${s.players.map(p => `<div class="mf-row ${p.id === s.me.id ? 'me' : ''}"><span>${escapeHtml(p.name)}${p.id === s.me.id ? ' (أنت)' : ''}</span><span>${p.job === 'boss' || p.job === 'mute' ? `<span class="mf-tag rose">${MAFIA_JOBS[p.job].i} ${MAFIA_JOBS[p.job].n}</span>` : mafiaRoleTag(p.role)}${p.id !== s.me.id ? mafiaFlag(p) : ''}</span></div>`).join('')}</div>
      ${mafiaVotesHtml(s)}</div></div>`);
  const a = w.querySelector('#mf-again');
  if(a) a.addEventListener('click', () => mafiaHostDo('again'));
  return w;
}

/* رجع للتطبيق من الخلفية: نسأل فوراً بدل ما ينتظر */
document.addEventListener('visibilitychange', () => {
  if(document.visibilityState === 'visible' && state.screen === 'mafia-room' && mafia.s) mafiaRefresh();
});
