/* ============================ من أنا؟ ============================
 *
 * استُرجع من www/index.html الأصلي (commit 0d9dd57). الملف كان يحتوي
 * بالغلط نسخة ثانية من لعبة مافيا («الحلفاء والشياطين» سابقاً)، فدوال renderWhoami*
 * كانت مفقودة تماماً وrender() يرمي ReferenceError عند فتح اللعبة —
 * فتطلع شاشة فاضية تحت الشريط العلوي.
 */

/* ============================ WHO AM I? (من أنا؟) ============================ */
/* الشخصيات تنحفظ بالجهاز (نفس فكرة كلمات الدخيل والقنبلة بـparty-data.js):
   أول فتحة بالنت تنزّلها، وبعدها اللعبة تشتغل بلا نت. قبل چانت تنجاب من
   السيرفر بكل جولة، فبلا نت «من أنا؟» ما تشتغل أبداً.
   - التحديث يستبدل النسخة كاملة (الشخصية الممسوحة من السيرفر تختفي).
   - شخصيات الباقة («نجوم الكرة») السيرفر ما يرجّعها إلا لمن فاتحها، وحتى لو
     بقت بنسخة الجهاز (الباقة خلصت، طلع من الحساب) ما تنستعمل إلا والباقة
     مفتوحة (packMode) — نفس القفل مال قبل. */
const WHOAMI_CACHE_KEY = 'tajammo.whoamiCharacters.v1';

let whoamiCharacters = [];        // [{ name, pack }]
let whoamiFetching = null;
let whoamiFetchedThisRun = false;

function loadWhoamiCache(){
  try{
    const data = JSON.parse(localStorage.getItem(WHOAMI_CACHE_KEY) || 'null');
    if(data && Array.isArray(data.rows)){
      whoamiCharacters = data.rows
        .filter(r => r && typeof r.name === 'string' && r.name)
        .map(r => ({ name: r.name, pack: r.pack || null }));
    }
  }catch(e){ /* ذاكرة مقفلة أو نسخة تالفة — ننزّل من جديد */ }
}

function saveWhoamiCache(){
  try{
    localStorage.setItem(WHOAMI_CACHE_KEY, JSON.stringify({ rows: whoamiCharacters, at: Date.now() }));
  }catch(e){ /* ما نكدر نخزّن — تشتغل بهذي الجلسة على الأقل */ }
}

/* ينزّل الكل ويستبدل النسخة. يرجّع true لو نجح. ما يرمي أبداً. */
async function fetchWhoamiCharacters(){
  if(!sb) return false;
  if(whoamiFetching) return whoamiFetching;
  whoamiFetching = (async ()=>{
    try{
      const { data, error } = await withTimeout(
        sb.from('whoami_characters').select('name,pack').limit(1000),
        CONTENT_FETCH_TIMEOUT_MS);
      if(error) throw error;
      const rows = (data || [])
        .filter(r => r && r.name)
        .map(r => ({ name: String(r.name), pack: r.pack || null }));
      /* رد فاضي ما يمسح النسخة — ممكن خلل مؤقت بالسيرفر */
      if(!rows.length) return false;
      whoamiCharacters = rows;
      whoamiFetchedThisRun = true;
      saveWhoamiCache();
      return true;
    }catch(e){
      console.warn('تعذّر تحديث شخصيات «من أنا؟»', e);
      return false;
    }finally{
      whoamiFetching = null;
    }
  })();
  return whoamiFetching;
}

/* من main.js وقت الإقلاع — النسخة المحفوظة فوراً، والتحديث بالخلفية */
function prefetchWhoamiCharacters(){
  loadWhoamiCache();
  fetchWhoamiCharacters();
}

/* الشخصيات اللي تنفع هسه (حسب الباقة)، أو null إذا ما تكفي n لاعب */
function pickWhoamiNames(n){
  /* «الباقة بس» هو الافتراضي لمن تكون مفتوحة؛ إذا ما تكفي للاعبين نستخدم الكل */
  const p = packForGame('whoami');
  const mode = packMode('whoami');
  let rows = whoamiCharacters.filter(r => !r.pack || (p && r.pack === p.id && mode));
  if(mode === 'pack'){
    const only = rows.filter(r => r.pack === p.id);
    if(only.length >= n) rows = only;
  }
  const names = rows.map(r => r.name).sort(()=> Math.random() - 0.5);
  return names.length >= n ? names.slice(0, n) : null;
}

async function fetchRandomCharacters(n){
  if(!whoamiCharacters.length) loadWhoamiCache();
  const p = packForGame('whoami');
  const packMissing = !!(p && packMode('whoami') && !whoamiCharacters.some(r => r.pack === p.id));
  if(!pickWhoamiNames(n) || packMissing){
    /* أول مرة (ماكو نسخة)، أو الباقة مفتوحة وشخصياتها مو بالنسخة — ننتظر
       السيرفر (إله مهلة). بلا نت نكمل بالموجود إذا يكفي */
    await fetchWhoamiCharacters();
  } else if(!whoamiFetchedThisRun){
    fetchWhoamiCharacters();         // تحديث بالخلفية — الجولة ما تنتظره
  }
  const names = pickWhoamiNames(n);
  if(!names) throw new Error('not enough characters');
  return names;
}

function renderWhoamiSetup(){
  const wrap = el(`<div></div>`);

  const intro = el(`<div class="panel">
    <div class="section-title">من أنا؟</div>
    <div class="section-sub">كل لاعب تنحط له شخصية بالسر — يشوفها كل الحاضرين إلا هو، ويحاول يخمنها بأسئلة نعم/لا. الشخصيات تنزل من الإنترنت أول مرة، وبعدها تنحفظ بجهازك وتنلعب بلا نت.</div>
  </div>`);
  wrap.appendChild(intro);
  wrap.appendChild(renderPackPicker('whoami'));   // باقة «نجوم الكرة» من متجر الكوينز

  const countPanel = el(`<div class="panel">
    <div class="section-title" style="font-size:16px;">عدد اللاعبين</div>
    <div style="display:flex; align-items:center; gap:16px; margin-top:10px;">
      <button class="btn btn-ghost btn-sm" id="count-minus">−</button>
      <span class="display" style="font-size:26px; min-width:30px; text-align:center;">${state.whoamiPlayerCount}</span>
      <button class="btn btn-ghost btn-sm" id="count-plus">+</button>
    </div>
  </div>`);
  countPanel.querySelector('#count-minus').addEventListener('click', ()=>{
    if(state.whoamiPlayerCount > 3){ state.whoamiPlayerCount--; render(); }
  });
  countPanel.querySelector('#count-plus').addEventListener('click', ()=>{
    if(state.whoamiPlayerCount < 10){ state.whoamiPlayerCount++; render(); }
  });
  wrap.appendChild(countPanel);

  const namesPanel = el(`<div class="panel">
    <div class="section-title" style="font-size:16px;">أسماء اللاعبين (اختياري)</div>
    <div class="section-sub">لو تركتها فاضية، بنسميهم "اللاعب ١"، "اللاعب ٢"...</div>
    <div id="names-list" style="display:grid; gap:10px;"></div>
  </div>`);
  const namesList = namesPanel.querySelector('#names-list');
  for(let i=0;i<state.whoamiPlayerCount;i++){
    const row = el(`<input type="text" placeholder="اللاعب ${i+1}" value="${escapeAttr(state.whoamiPlayerNames[i]||'')}"/>`);
    row.addEventListener('input', e=>{ state.whoamiPlayerNames[i] = e.target.value; });
    namesList.appendChild(row);
  }
  wrap.appendChild(namesPanel);

  const timerPanel = el(`<div class="panel">
    <div class="section-title" style="font-size:16px;">المؤقت</div>
    <div class="toggle-row">
      <span>تفعيل مؤقت لكل دور</span>
      <div class="switch ${state.whoamiTimerEnabled?'on':''}" id="wa-timer-switch"><div class="knob"></div></div>
    </div>
    <div class="field" style="margin-top:16px; ${state.whoamiTimerEnabled?'':'display:none;'}" id="wa-timer-field">
      <label>مدة كل دور (بالثواني)</label>
      <input type="number" id="wa-timer-seconds" min="10" max="180" value="${state.whoamiTimerSeconds}"/>
    </div>
  </div>`);
  timerPanel.querySelector('#wa-timer-switch').addEventListener('click', ()=>{
    state.whoamiTimerEnabled = !state.whoamiTimerEnabled;
    render();
  });
  const waSec = timerPanel.querySelector('#wa-timer-seconds');
  if(waSec) waSec.addEventListener('input', e=>{
    state.whoamiTimerSeconds = Math.max(5, parseInt(e.target.value||'30',10));
  });
  wrap.appendChild(timerPanel);

  if(state.whoamiError){
    wrap.appendChild(el(`<div class="section-sub" style="color:var(--rose);">${escapeAttr(state.whoamiError)}</div>`));
  }

  const actions = el(`<div class="btn-row">
    <button class="btn btn-gold" id="wa-start" ${state.whoamiLoading?'disabled':''}>${state.whoamiLoading?'...جاري الجلب':'ابدأ التوزيع'}</button>
    <button class="btn btn-ghost" id="wa-back">رجوع</button>
  </div>`);
  actions.querySelector('#wa-back').addEventListener('click', ()=> goto('hub'));
  actions.querySelector('#wa-start').addEventListener('click', async ()=>{
    resetAdGates();
    state.whoamiLoading = true; state.whoamiError=''; render();
    try{
      const names = await fetchRandomCharacters(state.whoamiPlayerCount);
      state.whoamiPlayers = names.map((character, i)=>({
        name: state.whoamiPlayerNames[i]?.trim() || `اللاعب ${i+1}`,
        character,
        guessed: false
      }));
      state.whoamiRevealIndex = 0;
      state.whoamiRevealShown = false;
      state.whoamiTurn = 0;
      state.whoamiFinishOrder = [];
      state.whoamiLoading = false;
      goto('whoami-reveal');
    } catch(e){
      state.whoamiLoading = false;
      /* يوصل هنا بس إذا ماكو نسخة بالجهاز (أول مرة) والسيرفر ما رد */
      state.whoamiError = navigator.onLine === false
        ? 'ماكو اتصال بالإنترنت. الشخصيات تنزل من النت أول مرة بس، وبعدها تنحفظ بجهازك وتنلعب بلا نت.'
        : 'تعذّر جلب الشخصيات — أول مرة تحتاج إنترنت (بعدها تنلعب بلا نت). تأكد من الاتصال وجرّب مرة ثانية.';
      render();
    }
  });
  wrap.appendChild(actions);

  return wrap;
}

function renderWhoamiReveal(){
  const wrap = el(`<div></div>`);
  const idx = state.whoamiRevealIndex;
  const player = state.whoamiPlayers[idx];

  if(!player){
    const done = el(`<div class="panel" style="text-align:center;">
      <div class="section-title">كل الشخصيات اتوزعت ✓</div>
      <div class="section-sub">جاهزين نبدأ اللعب</div>
      <div class="btn-row" style="justify-content:center;">
        <button class="btn btn-gold" id="wa-play-start">ابدأ اللعبة</button>
      </div>
    </div>`);
    /* لحظة هدوء: كلهم شافوا ورقتهم والموبايل نازل — إعلان هنا ما يقطع دور.
       ينطلب أول ما تطلع هالشاشة (مو بضغطة «ابدأ اللعبة»: چان يتحمّل واللاعب
       الأول بدا دوره)؛ إذا ضغطوا قبل ما يتحمّل ما يطلع (adWouldInterrupt) */
    showBreakAd('start');
    done.querySelector('#wa-play-start').addEventListener('click', ()=>{
      goto('whoami-play');
    });
    wrap.appendChild(done);
    return wrap;
  }

  const panel = el(`<div class="panel" style="text-align:center;">
    <div class="section-title">🙈 ${escapeAttr(player.name)} يبعد نظره عن الشاشة</div>
    <div class="section-sub">باقي كل اللاعبين ينطرون ويشوفون — بس مو هو</div>
    ${state.whoamiRevealShown ? `
      <div class="q-points" style="font-size:26px; padding:16px 26px;">${escapeAttr(player.character)}</div>
      <div class="btn-row" style="justify-content:center;">
        <button class="btn btn-gold" id="wa-next">التالي</button>
      </div>
    ` : `
      <div class="btn-row" style="justify-content:center;">
        <button class="btn btn-gold" id="wa-reveal">إظهار الشخصية (لو ${escapeAttr(player.name)} مو ناظر)</button>
      </div>
    `}
  </div>`);

  const revealBtn = panel.querySelector('#wa-reveal');
  if(revealBtn) revealBtn.addEventListener('click', ()=>{ state.whoamiRevealShown = true; render(); });
  const nextBtn = panel.querySelector('#wa-next');
  if(nextBtn) nextBtn.addEventListener('click', ()=>{
    state.whoamiRevealIndex++;
    state.whoamiRevealShown = false;
    render();
  });

  wrap.appendChild(panel);
  return wrap;
}

function activeWhoamiPlayers(){
  return state.whoamiPlayers.filter(p=>!p.guessed);
}

function renderWhoamiPlay(){
  const wrap = el(`<div></div>`);

  const remaining = activeWhoamiPlayers();
  if(remaining.length === 0){
    if(typeof streakBump === 'function') streakBump();   // 🔥 اللعبة خلصت (js/rewards.js)
    goto('whoami-end');
    return wrap;
  }

  if(state.whoamiTurn >= state.whoamiPlayers.length) state.whoamiTurn = 0;
  while(state.whoamiPlayers[state.whoamiTurn].guessed){
    state.whoamiTurn = (state.whoamiTurn + 1) % state.whoamiPlayers.length;
  }
  const player = state.whoamiPlayers[state.whoamiTurn];

  const scoreStrip = el(`<div class="section-sub" style="margin-bottom:14px;">فازوا: ${state.whoamiFinishOrder.map(n=>escapeAttr(n)).join('، ') || '—'}</div>`);
  wrap.appendChild(scoreStrip);

  const panel = el(`<div class="panel" style="text-align:center;">
    <div class="section-title">دور: ${escapeAttr(player.name)}</div>
    <div class="section-sub">يسأل سؤال نعم/لا بصوته، والباقي يردون بصوتهم</div>
    ${state.whoamiTimerEnabled ? `<div class="timer" id="wa-timer-display">${state.whoamiTimerLeft}</div>` : ''}
    <div class="award-row">
      <button class="btn btn-gold btn-sm" id="wa-yes">نعم (استمر)</button>
      <button class="btn btn-sm" style="background:var(--rose); color:#fff;" id="wa-no">لا (الدور التالي)</button>
    </div>
    <div class="btn-row" style="justify-content:center;">
      <button class="btn btn-gold" id="wa-correct">خمّنت صح ✅</button>
    </div>
  </div>`);

  panel.querySelector('#wa-yes').addEventListener('click', ()=>{
    if(state.whoamiTimerEnabled) startWhoamiTimer();
    render();
  });
  panel.querySelector('#wa-no').addEventListener('click', ()=>{
    stopWhoamiTimer();
    state.whoamiTurn = (state.whoamiTurn + 1) % state.whoamiPlayers.length;
    render();
  });
  panel.querySelector('#wa-correct').addEventListener('click', ()=>{
    stopWhoamiTimer();
    player.guessed = true;
    state.whoamiFinishOrder.push(player.name);
    const stillLeft = activeWhoamiPlayers();
    if(stillLeft.length === 0){
      if(typeof streakBump === 'function') streakBump();   // 🔥 اللعبة خلصت (js/rewards.js)
      goto('whoami-end');
    } else {
      state.whoamiTurn = (state.whoamiTurn + 1) % state.whoamiPlayers.length;
      render();
    }
  });

  wrap.appendChild(panel);
  return wrap;
}

function startWhoamiTimer(){
  stopWhoamiTimer();
  state.whoamiTimerLeft = state.whoamiTimerSeconds;
  state.whoamiTimerHandle = setInterval(()=>{
    state.whoamiTimerLeft -= 1;
    const disp = document.getElementById('wa-timer-display');
    if(disp){
      disp.textContent = state.whoamiTimerLeft;
      disp.classList.toggle('warn', state.whoamiTimerLeft <= 5);
    }
    if(state.whoamiTimerLeft <= 0){ stopWhoamiTimer(); }
  }, 1000);
}
function stopWhoamiTimer(){
  if(state.whoamiTimerHandle){ clearInterval(state.whoamiTimerHandle); state.whoamiTimerHandle = null; }
}

function renderWhoamiEnd(){
  showBreakAd('end');
  if(state.user && !state.statsRecordedForThisGame){
    state.statsRecordedForThisGame = true;
    recordGameResult(0);
  }

  const wrap = el(`<div class="end-wrap">
    <div class="trophy">🎉</div>
    <h2>انتهت اللعبة</h2>
    <p>ترتيب من خمّن شخصيته أول:</p>
    <div class="panel" style="max-width:400px; margin:0 auto 30px; text-align:right;">
      ${state.whoamiFinishOrder.map((n,i)=>`<div style="padding:8px 0; ${i? 'border-top:1px solid var(--line);':''}">${i+1}. ${escapeAttr(n)}</div>`).join('') || '<div>ما فيه نتائج</div>'}
    </div>
    <div class="btn-row" style="justify-content:center;">
      <button class="btn btn-gold" id="wa-new-round">جولة جديدة — شخصيات جديدة</button>
      <button class="btn btn-ghost" id="wa-new-hub">رجوع للرئيسية</button>
    </div>
  </div>`);

  wrap.querySelector('#wa-new-round').addEventListener('click', ()=>{
    state.statsRecordedForThisGame = false;
    goto('whoami-setup');
  });
  wrap.querySelector('#wa-new-hub').addEventListener('click', ()=>{
    state.statsRecordedForThisGame = false;
    goto('hub');
  });

  return wrap;
}
