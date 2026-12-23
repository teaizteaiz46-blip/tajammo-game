/* ============================ EDITOR (choose topics) ============================ */

/* مدخل واحد للعبة الفئات — يستعمله زر اللعبة بالشاشة الرئيسية وزر «حاول مرة ثانية».
   لو البنك جاهز (تحميل مسبق أو كاش) يفتح المحرر فوراً بلا شاشة انتظار. */
async function openCategoryGame(){
  state.categoryDataError = '';
  if(!bankIsReady()){
    goto('cat-loading');
    try{
      await ensureCategoryDatabase();
    }catch(e){
      console.error('loadCategoryDatabase failed:', e);
      /* قبل چان يطلع نص الخطأ الخام («Failed to fetch» بالإنكليزي) */
      state.categoryDataError = contentErrorText(e, 'الأسئلة');
      render();
      return;
    }
  }
  state.categoryDataLoaded = true;
  /* الحوض يحمل بس الفئات الخاصة والفئات المختارة. فئات البنك تنضاف لمن
     تنختار بشاشة التجهيز — ما نسحب أسئلة كل الفئات مقدماً */
  state.pool = state.pool.filter(t => t.bankKey === null || t.taken);
  goto('setup');
}

function renderCatLoading(){
  const wrap = el(`<div></div>`);
  if(state.categoryDataError){
    const panel = el(`<div class="panel" style="text-align:center;">
      <div class="section-title">${escapeAttr(state.categoryDataError)}</div>
      <div class="btn-row" style="justify-content:center;">
        <button class="btn btn-gold" id="retry-load">حاول مرة ثانية</button>
        <button class="btn btn-ghost" id="back-hub-load">رجوع</button>
      </div>
    </div>`);
    panel.querySelector('#retry-load').addEventListener('click', ()=>{
      state.categoryDataError = '';
      render();
      openCategoryGame();
    });
    panel.querySelector('#back-hub-load').addEventListener('click', ()=> goto('hub'));
    wrap.appendChild(panel);
  } else {
    wrap.appendChild(el(`<div class="panel" style="text-align:center;">
      <div class="section-title">...جاري تحميل بنك الأسئلة</div>
      <div class="section-sub">أول مرة بس يحتاج إنترنت — بعدها ينحفظ بجهازك ويشتغل بلا نت</div>
    </div>`));
  }
  return wrap;
}

/* الشاشات الثلاث القديمة (اختر المواضيع، الفرق والإعدادات، اختيار الفئات)
   صارت شاشة وحدة: renderCategorySetup بـ js/category-setup.js */

/* ============================ BOARD ============================ */
/* خانة واحدة باللوح — مشتركة بين الشكلين */
function makeBoardCell(t, q, showPoints){
  if(!q) return el(`<div></div>`);
  const used = q.usedBy !== undefined;
  const winner = used && q.usedBy !== null ? ' win' + q.usedBy : '';
  const face = used
    ? (q.usedBy === null ? '—' : q.points)
    : (showPoints ? q.points : '<i class="dot"></i>');
  const cell = el(`<div class="cell ${used?'used':''}${winner}">${face}</div>`);
  if(!used){
    cell.addEventListener('click', ()=>{
      state.activeCell = { topicId:t.id, qId:q.id };
      state.helpHints = {0:null, 1:null};
      render();
      if(state.timerEnabled && q.text.trim()) startTimer();
    });
  }
  return cell;
}

/* يجمّع النقاط المتكررة: [100,100,200,200,400,600] → [{v:100,span:2},…]
   حتى الشريط الأوسط يكتب كل قيمة مرة وحدة بدل ما تتكرر بكل صف */
function pointTiers(questions){
  const tiers = [];
  questions.forEach(q=>{
    const last = tiers[tiers.length-1];
    if(last && last.v === q.points) last.span++;
    else tiers.push({ v:q.points, span:1 });
  });
  return tiers;
}

function renderBoard(){
  const wrap = el(`<div></div>`);

  const topics = state.selectedTopicIds.map(id => state.pool.find(t=>t.id===id));
  const maxQ = Math.max(...topics.map(t=>t.questions.length));

  /* مواضيع كل فريق. اللعبة توزّع ٣ لكل فريق — إذا لأي سبب الطلعة
     مختلفة، نرجع للشكل القديم بدل ما ينكسر اللوح. */
  const own0 = topics.filter(t => t.takenBy === 0);
  const own1 = topics.filter(t => t.takenBy === 1);
  const split = own0.length === own1.length && own0.length > 0
             && own0.length + own1.length === topics.length;

  if(!split){
    wrap.appendChild(renderScoreboard());
    const board = el(`<div class="board" style="--cols:${topics.length}"></div>`);
    topics.forEach(t=> board.appendChild(el(`<div class="topic-head">${escapeAttr(t.name)}</div>`)));
    for(let r=0; r<maxQ; r++){
      topics.forEach(t=> board.appendChild(makeBoardCell(t, t.questions[r], true)));
    }
    wrap.appendChild(board);
    return finishBoard(wrap, topics);
  }

  /* شريط «منو ضد منو» — يحل محل لوحة النتيجة بهذي الشاشة */
  wrap.appendChild(el(`<div class="team-band">
    <div class="band t0">
      <span class="who">${own0.length} مواضيع</span>
      <span class="nm">${escapeAttr(state.teams[0].name)}</span>
      <span class="pts">${state.teams[0].score}</span>
    </div>
    <div class="vs">ضد</div>
    <div class="band t1">
      <span class="who">${own1.length} مواضيع</span>
      <span class="nm">${escapeAttr(state.teams[1].name)}</span>
      <span class="pts">${state.teams[1].score}</span>
    </div>
  </div>`));

  const half = own0.length;
  const board = el(`<div class="board split" style="--half:${half}"></div>`);

  /* بالعربي أول عنصر يروح لليمين — فالفريق الأول يمين والثاني يسار */
  own0.forEach(t=> board.appendChild(el(`<div class="topic-head t0">${escapeAttr(t.name)}</div>`)));
  board.appendChild(el(`<div class="rail head">نقاط</div>`));
  own1.forEach(t=> board.appendChild(el(`<div class="topic-head t1">${escapeAttr(t.name)}</div>`)));

  const tiers = pointTiers(topics[0].questions);
  let ti = 0, rowsLeft = tiers.length ? tiers[0].span : 0;

  for(let r=0; r<maxQ; r++){
    own0.forEach(t=> board.appendChild(makeBoardCell(t, t.questions[r], false)));

    if(tiers[ti] && rowsLeft === tiers[ti].span){
      const rail = el(`<div class="rail">${tiers[ti].v}</div>`);
      rail.style.gridRow = 'span ' + tiers[ti].span;
      board.appendChild(rail);
    }

    own1.forEach(t=> board.appendChild(makeBoardCell(t, t.questions[r], false)));

    rowsLeft--;
    if(rowsLeft === 0 && ti < tiers.length - 1){ ti++; rowsLeft = tiers[ti].span; }
  }

  wrap.appendChild(board);
  return finishBoard(wrap, topics);
}

function finishBoard(wrap, topics){

  const allUsed = topics.every(t => t.questions.every(q => q.usedBy !== undefined));
  if(allUsed){
    const finishBtn = el(`<div class="btn-row"><button class="btn btn-gold" id="finish">إنهاء اللعبة وعرض النتيجة</button></div>`);
    /* 🔥 اللعبة خلصت (js/rewards.js) — هنا مو برسم النتيجة: الرجوع لها ما ينحسب */
    finishBtn.querySelector('#finish').addEventListener('click', ()=>{ if(typeof streakBump === 'function') streakBump(); goto('end'); });
    wrap.appendChild(finishBtn);
  }

  return wrap;
}

function renderScoreboard(){
  return el(`<div class="scoreboard">
    <div class="score-card t0"><span class="name">${escapeAttr(state.teams[0].name)}</span><span class="pts">${state.teams[0].score}</span></div>
    <div class="score-card t1"><span class="name">${escapeAttr(state.teams[1].name)}</span><span class="pts">${state.teams[1].score}</span></div>
  </div>`);
}

/* ============================ QUESTION OVERLAY ============================ */

/* ─────────────────────────────────────────────────────────────────────
   مساعدة «الخيارات»

   الخيارات الغلط مكتوبة يدوياً لكل سؤال بجدول category_question_choices
   (من لوحة الإدارة)، وتنزل ويّا البنك بـ q.decoys. الجواب الصح ينخلط
   عشوائياً ويّا الخيارين.

   قبل چانت الخيارات تتولّد تلقائياً من أجوبة أسئلة ثانية بنفس الفئة،
   وأحياناً تفضح الجواب أو تطلع غريبة — فانشالت.

   السؤال اللي ما إله خيارات بالجدول ما يطلعله الزر أصلاً — ما نحرق
   مساعدة على لا شي، وما نرجع للتوليد التلقائي.
   ───────────────────────────────────────────────────────────────────── */

/* «Shape of You - Ed Sheeran» ← «Shape of You». سؤال الأغنية يسأل عن
   اسمها، والخيارات بالجدول بنفس صيغة الجواب (اسم - مطرب). */
function songTitleOnly(s){
  const i = s.lastIndexOf(' - ');
  return i > 0 ? s.slice(0, i).trim() : s;
}

/* الجزء الي تنحسب منه مساعدتي «أول حرف» و«عدد الأحرف».
   هوايه أجوبة مكتوبة بالعربي ويا ترجمتها: «ليونيل ميسي (Lionel Messi)»
   أو «Kattegat (كاتيغات)» أو «PTSD — اضطراب ما بعد الصدمة» — لو نحسب
   الكل يطلع العدد ضعف. فإذا الجواب بي عربي، ناخذ القطع العربية بس؛
   وإذا كله إنكليزي يبقى مثل ما هو. كلمة إنكليزية بنص جملة عربية
   («فيتامين D») تبقى، لأنها جزء من الجواب مو ترجمة إله. */
const AR_LETTER = /[؀-ۿ]/;
function hintAnswerPart(q){
  let s = String(q.answer || '').trim();
  if(q.mediaType === 'song') s = songTitleOnly(s);
  if(!AR_LETTER.test(s) || !/[A-Za-z]/.test(s)) return s;
  const inside = [];
  const outside = s.replace(/\(([^()]*)\)/g, (m, x) => { inside.push(x); return '|'; });
  const pieces = outside.split(/\||\s[-–—]\s/).concat(inside);
  const arabic = pieces.filter(p => AR_LETTER.test(p));
  return arabic.length ? arabic.join(' ') : s;
}
/* الحروف والأرقام بس — المسافات والنقاط والأقواس والتشكيل والتطويل ما تنحسب.
   مديات صريحة بدل \p{L} لأن WebView القديم بالأندرويد ما يفهمها. */
const HINT_CHAR = /[A-Za-z0-9À-ɏء-غف-ي٠-٩ٱ-ۓ۰-۹]/g;
function hintChars(q){
  return hintAnswerPart(q).match(HINT_CHAR) || [];
}

function questionChoices(q){
  if(!q || !Array.isArray(q.decoys) || q.decoys.length < 2) return null;
  let opts = [q.answer].concat(q.decoys).map(s => String(s || '').trim());
  if(q.mediaType === 'song') opts = opts.map(songTitleOnly);

  /* حزام أمان للصيغة: إذا بعض الخيارات بيها «(…)» وبعضها لا، الخيار
     المختلف يفضح نفسه — فنشيل الأقواس من الكل. البيانات الحالية متطابقة،
     بس أي خيار ينكتب بعدين بصيغة مختلفة ما يخرّب السؤال. */
  const hasParen = s => /\([^()]*\)/.test(s);
  if(opts.some(hasParen) && !opts.every(hasParen)){
    opts = opts.map(s => s.replace(/\s*\([^()]*\)/g, '').trim());
  }

  if(opts.some(o => !o)) return null;
  /* خيارين يطلعن نفس الشي (بعد التطبيع) = مساعدة ناقصة — ما نعرضها */
  if(new Set(opts.map(normalizeArabic)).size !== opts.length) return null;
  return shuffled(opts);
}

function questionHasChoices(q){
  return !!questionChoices(q);
}

/* المساعدات المتاحة بالترتيب. swap وchoices تنفع بمواضيع البنك بس
   (الفئات الخاصة ماكو إلها بديل ولا خيارات مكتوبة). */
const HELP_TYPES = [
  { key:'letter',  label:'أول حرف',      bankOnly:false },
  { key:'blanks',  label:'عدد الأحرف',   bankOnly:false },
  { key:'choices', label:'خيارات',       bankOnly:true  },
  { key:'swap',    label:'تبديل السؤال', bankOnly:true  }
];

/* مساعدة تنفع لهذا السؤال بالذات؟ «خيارات» تحتاج خيارات مكتوبة بالجدول */
function helpFitsQuestion(h, topic, q){
  if(h.bankOnly && !topic.bankKey) return false;
  if(h.key === 'choices') return questionHasChoices(q);
  return true;
}

function helpIsOn(key){
  if(!HELP_TYPES.some(h => h.key === key)) return false;   // مو من المساعدات الحالية
  return !state.helpsEnabled || state.helpsEnabled[key] !== false;
}

/* كل مساعدة مرة وحدة لكل فريق باللعبة كلها (مو بكل سؤال) */
function helpUsed(team, key){
  return !!(team && team.usedHelps && team.usedHelps[key]);
}

function markHelpUsed(team, key){
  if(!team.usedHelps) team.usedHelps = {};
  team.usedHelps[key] = true;
}

function resetTeamHelps(){
  state.teams.forEach(t => { t.usedHelps = {}; });
}

function renderHelpSection(topic, q){
  const ti = topic.takenBy;
  if(ti !== 0 && ti !== 1) return '';

  const available = HELP_TYPES.filter(h => helpIsOn(h.key) && helpFitsQuestion(h, topic, q));
  // كل المساعدات مطفّاة من الإعدادات — ما نعرض صندوق فاضي
  if(!available.length) return '';

  const team = state.teams[ti];
  const left = available.filter(h => !helpUsed(team, h.key)).length;
  return `<div class="help-wrap">
    <div class="help-title">مساعدات ${escapeAttr(team.name)} — متبقي ${left} <small style="opacity:.75;">(كل وحدة مرة باللعبة)</small></div>
    <div class="help-btns" style="justify-content:center;">
      ${available.map(h => {
        const used = helpUsed(team, h.key);
        return `<button class="btn btn-ghost btn-sm help-btn" data-team="${ti}" data-type="${h.key}"
                  ${used ? 'disabled title="استخدمتوها باللعبة"' : ''}>${used ? '✓ ' : ''}${h.label}</button>`;
      }).join('')}
    </div>
    ${state.helpHints[ti] ? helpHintHtml(state.helpHints[ti]) : ''}
  </div>`;
}

/* الخيارات بسطر واحد يتلخبط ترتيبها لمن تخلط عربي وإنكليزي بين قوسين
   («كريستيانو رونالدو (Cristiano Ronaldo) / …») — فكل خيار بمربع لحاله */
const CHOICES_PREFIX = 'الخيارات: ';
const CHOICES_SEP = '  /  ';
function helpHintHtml(hint){
  if(!hint.startsWith(CHOICES_PREFIX)) return `<div class="help-result">${escapeAttr(hint)}</div>`;
  const opts = hint.slice(CHOICES_PREFIX.length).split(CHOICES_SEP);
  /* «زلاتان إبراهيموفيتش (Zlatan Ibrahimović)» ← العربي فوق والإنكليزي تحته،
     حتى لو انكسر السطر ما تنفصل الأقواس */
  const choiceHtml = o => {
    const m = o.match(/^(.*[^\s])\s*\(([^()]+)\)$/);
    return m
      ? `<span class="help-choice"><span dir="auto">${escapeAttr(m[1])}</span><small dir="auto">${escapeAttr(m[2])}</small></span>`
      : `<span class="help-choice" dir="auto">${escapeAttr(o)}</span>`;
  };
  return `<div class="help-result help-choices">${opts.map(choiceHtml).join('')}</div>`;
}

/* مفاتيح أسئلة نفس الفئة ونفس النقاط اللي باللوح هسه، واللي طلعت بهاللعبة
   وانبدلت («بدّل» أو صورة ما تحمّلت). البديل ما ينسحب منها، وإلا نفس
   السؤال يطلع مرتين بنفس اللعبة. */
function boardSeenKeys(topic, pts){
  return (topic.questions || []).filter(x => x.points === pts && x.seenKey).map(x => x.seenKey)
    .concat(topic.shownKeys || []);
}

/* السؤال صار على الشاشة ← طلع بدورة الأسئلة، وينحفظ إنه طلع بهاللعبة.
   «إعادة نفس الأسئلة» تبقي نفس الفئة، فتنحسب نفس اللعبة. */
function noteQuestionShown(topic, q){
  if(!topic.bankKey || !q.seenKey) return;
  markQuestionSeen(topic.bankKey, q.points, q.seenKey, q.seenCarry);
  if(!topic.shownKeys) topic.shownKeys = [];
  if(topic.shownKeys.indexOf(q.seenKey) < 0) topic.shownKeys.push(q.seenKey);
}

/* صورة السؤال ما تحمّلت مرتين ← سؤال بلا صورة من نفس الفئة والمستوى.
   مو مساعدة، فما تنحسب على الفريق. يرجّع false إذا ماكو بديل. */
function replaceBrokenPhotoQuestion(topic, q){
  if(!topic || !topic.bankKey) return false;
  const tier = (CATEGORY_DATA[topic.bankKey] || {})[q.points] || [];
  let fresh = pickFromTier(tier, topic.bankKey, q.points, 1, {
    allow: x => x.mediaType !== 'photo', exclude: boardSeenKeys(topic, q.points)
  })[0];
  if(fresh && !songClipsAllowed()) fresh = songQuestionToText(fresh);
  if(!fresh) return false;
  Object.assign(q, {
    bankId: fresh.bankId, seenKey: fresh.seenKey, seenCarry: !!fresh.seenCarry, text: fresh.text, answer: fresh.answer, image: fresh.image,
    mediaType: fresh.mediaType, credit: fresh.credit, clipStart: fresh.clipStart,
    clipSeconds: fresh.clipSeconds, decoys: fresh.decoys || null, photoSwapped: true
  });
  return true;
}

function wireHelpButtons(modal, topic, q){
  modal.querySelectorAll('.help-btn').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const ti = parseInt(btn.dataset.team,10);
      const type = btn.dataset.type;
      const team = state.teams[ti];

      if(!helpIsOn(type)) return;          // مطفّاة من الإعدادات، أو مو من المساعدات الحالية
      if(helpUsed(team, type)) return;     // استخدمها الفريق قبل باللعبة

      if(type==='swap'){
        if(topic.bankKey){
          let fresh = pickFromTier((CATEGORY_DATA[topic.bankKey]||{})[q.points]||[], topic.bankKey, q.points, 1,
                                   { exclude: boardSeenKeys(topic, q.points) })[0];
          /* البديل يمر بنفس تحويل الأغاني — وإلا سؤال أغنية ينبدل ويشغّل مقطع */
          if(fresh && !songClipsAllowed()) fresh = songQuestionToText(fresh);
          /* bankId لازم يتبدل وياه، وإلا النتيجة تنحسب على السؤال القديم.
             وseenKey وياه: البديل ينحسب «طلع» لمن ينرسم، والقديم انحسب قبل */
          if(fresh){ q.bankId = fresh.bankId; q.seenKey = fresh.seenKey; q.seenCarry = !!fresh.seenCarry;
                     q.text = fresh.text; q.answer = fresh.answer;
                     q.image = fresh.image; q.mediaType = fresh.mediaType; q.credit = fresh.credit;
                     /* بديل أغنية يشغّل مقطعه هو، مو توقيت مقطع السؤال القديم */
                     q.clipStart = fresh.clipStart; q.clipSeconds = fresh.clipSeconds; q.photoSwapped = false; }
          /* وخياراته وياه — وإلا «خيارات» تعرض خيارات السؤال القديم */
          if(fresh) q.decoys = fresh.decoys || null;
          /* ماكو سؤال بديل بنفس المستوى — ما نحرق المساعدة على لا شي */
          if(!fresh) return;
        } else {
          return;
        }
        markHelpUsed(team, type);
        state.helpHints = {0:null, 1:null};
        render();
        return;
      }

      let hint = '';
      if(type==='letter'){
        hint = 'أول حرف: ' + (hintChars(q)[0] || '؟');
      } else if(type==='blanks'){
        hint = 'عدد الأحرف: ' + hintChars(q).length;
      } else if(type==='choices'){
        /* الخلط يصير هنا، وقت الضغط — فكل مرة يطلع ترتيب جديد */
        const opts = questionChoices(q);
        if(opts) hint = CHOICES_PREFIX + opts.join(CHOICES_SEP);
      }
      if(hint){
        markHelpUsed(team, type);
        state.helpHints[ti] = hint;
        render();
      }
    });
  });
}

/* تطبيع عربي: يوحّد الألف والهمزة والتاء المربوطة ويشيل التشكيل،
   حتى مطابقة اسم المطرب ما تفشل بسبب اختلاف الرسم */
function normalizeArabic(s){
  return (s || '')
    .toLowerCase()
    .replace(/[ً-ْٰـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

function artistLooksRight(expected, got){
  const e = normalizeArabic(expected), g = normalizeArabic(got);
  if(!e || !g) return false;
  if(g.indexOf(e) !== -1 || e.indexOf(g) !== -1) return true;
  const tokens = e.split(' ').filter(t => t.length >= 3 && t !== 'عبد');
  if(!tokens.length) return false;
  return tokens.filter(t => g.indexOf(t) !== -1).length / tokens.length >= 0.5;
}

/* شكد ننتظر بحث متجر آبل قبل ما نطلع «حاول مرة ثانية» */
let SONG_SEARCH_TIMEOUT_MS = 15000;

function wireSongPlayer(modal, q){
  if(q.mediaType !== 'song' || !q.image) return;
  const container = modal.querySelector('#song-player');
  if(!container) return;

  /* حزام أمان: لو المقاطع مطفّية بـ SONG_CLIPS_ENABLED ما ننادي متجر آبل إطلاقاً. المفروض أسئلة الأغاني تنحوّل لنص قبل ما
     توصل هنا (songQuestionToText)، بس لو وصلت لأي سبب نوقف هنا. */
  if(!songClipsAllowed()){
    container.innerHTML = '<div class="section-sub">اسألوا الفريق: منو يغني هذي الأغنية؟</div>';
    return;
  }

  // المطرب المتوقع يجي من الجواب بصيغة "اسم الأغنية - المطرب"
  const dash = (q.answer || '').lastIndexOf(' - ');
  const expectedArtist = dash > -1 ? q.answer.slice(dash + 3) : '';

  /* النت بالعراق ممكن يعلّك: بلا حد زمني يبقى «جاري التحميل» للأبد.
     فنوقف بعد SONG_SEARCH_TIMEOUT_MS ونطلع زر «حاول مرة ثانية». */
  const showRetry = msg => {
    container.innerHTML = `<div class="section-sub">${msg}</div>
      <button class="btn btn-ghost btn-sm" id="song-retry" style="margin-top:8px;">↻ حاول مرة ثانية</button>`;
    container.querySelector('#song-retry').addEventListener('click', ()=> wireSongPlayer(modal, q));
  };
  /* بلا نت المقطع ما ينزل أبداً — «النت بطيء» چانت تغشّ اللاعب. نكوله ماكو
     اتصال، ونعطيه السؤال كنص (اسم الأغنية) حتى الفريق يكدر يجاوب بلا مقطع */
  const showOffline = ()=>{
    const asText = songQuestionToText(q);
    const hint = asText !== q && asText.text ? ' اسألوا الفريق بدالها: ' + escapeAttr(asText.text) : '';
    showRetry('ماكو اتصال بالإنترنت — مقاطع الأغاني تحتاج نت.' + hint);
  };
  if(typeof navigator !== 'undefined' && navigator.onLine === false){ showOffline(); return; }
  container.innerHTML = '<div class="section-sub">...جاري تحميل المقطع</div>';

  // limit=5 مو 1: أول نتيجة مو دائماً الصح، وتشغيل أغنية غلط أسوأ من
  // عدم تشغيل أي شي لأن اللاعب يحسب الجواب غلط
  Promise.race([
    /* fetch نفسه فشل = ما وصلنا لآبل أصلاً (ماكو اتصال) — نعلّمه حتى ما ينخلط ويّا المهلة */
    fetch('https://itunes.apple.com/search?term=' + encodeURIComponent(q.image) + '&entity=song&limit=5')
      .catch(()=>{ throw new Error('offline'); }),
    new Promise((_, no) => setTimeout(()=> no(new Error('timeout')), SONG_SEARCH_TIMEOUT_MS))
  ])
    .then(r=>r.json())
    .then(data=>{
      const withPreview = (data.results || []).filter(r => r.previewUrl);
      const track = (expectedArtist && withPreview.find(r => artistLooksRight(expectedArtist, r.artistName)))
                 || withPreview[0];
      if(!track){
        // ما نترك اللاعب معلّق: نحوّله لسؤال نصي يقدر يلعبه
        container.innerHTML = '<div class="section-sub">ماكو مقطع متاح — اسأل الفريق: منو يغني هذي الأغنية؟</div>';
        return;
      }
      // الوقت اللي يسمعه اللاعب، محدد لكل أغنية من قاعدة البيانات
      const start = Math.max(0, Number(q.clipStart) || 0);
      const secs  = Math.min(30, Math.max(3, Number(q.clipSeconds) || 10));
      const arNum = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);

      container.innerHTML = `
        <audio id="song-audio" src="${escapeAttr(track.previewUrl)}" preload="auto"></audio>
        <button class="btn btn-gold btn-sm" id="song-play">▶ شغّل المقطع (${arNum(secs)} ثواني)</button>
        <button class="btn btn-ghost btn-sm" id="song-again" style="margin-inline-start:8px;">↻ عيدها</button>
        <div class="section-sub" id="song-note" style="margin-top:6px;"></div>
        <div style="margin-top:8px;"><a href="${escapeAttr(track.trackViewUrl||'#')}" target="_blank" rel="noopener" style="color:var(--muted); font-size:12px;">استمع كامل على Apple Music ↗</a></div>
      `;
      const audio = container.querySelector('#song-audio');
      const playBtn = container.querySelector('#song-play');
      const note = container.querySelector('#song-note');
      const playLabel = playBtn.textContent;
      // «جاري التحميل» على الزر: بالنت البطيء اللاعب يحسب الزر عاطل ويضل يضغط
      const setLoading = on => { playBtn.textContent = on ? '⏳ جاري التحميل…' : playLabel; };

      /* الإيقاف حسب مكان الصوت مو حسب ساعة: لو النت علّك بنص المقطع، الساعة
         تكمل تعد والصوت واكف — فاللاعب يسمع أقل من الثواني المحددة. هيچ
         يسمع الثواني كاملة مهما تأخر التحميل. */
      let clipEnd = null, pendingSeek = false;
      const seekToStart = ()=>{
        // لو المقطع أقصر من نقطة البداية، نرجع للصفر بدل ما ما يشتغل شي
        const from = (audio.duration && start >= audio.duration) ? 0 : start;
        try{ audio.currentTime = from; }catch(e){ /* ما تحمّل بعد */ }
        clipEnd = from + secs;
      };
      audio.addEventListener('timeupdate', ()=>{
        if(clipEnd !== null && audio.currentTime >= clipEnd){ clipEnd = null; audio.pause(); }
      });
      audio.addEventListener('waiting', ()=> setLoading(true));
      audio.addEventListener('playing', ()=> { setLoading(false); note.textContent = ''; });
      audio.addEventListener('pause', ()=> setLoading(false));
      audio.addEventListener('error', ()=>{
        setLoading(false);
        note.textContent = navigator.onLine === false
          ? 'ما تحمّل الصوت — ماكو اتصال بالإنترنت. لمن يرجع النت اضغط «شغّل» مرة ثانية'
          : 'ما تحمّل الصوت — النت بطيء، اضغط «شغّل» مرة ثانية';
      });

      /* الآيفون ما يحمّل الصوت مسبقاً (يتجاهل preload)، فلو نحدد البداية قبل
         ما توصل معلومات المقطع تنهمل ويبدي من الصفر. فنحددها لمن توصل. */
      const playClip = ()=>{
        note.textContent = '';
        if(audio.error) audio.load();          // فشل قبل؟ نبدي التحميل من جديد
        if(audio.readyState >= 1) seekToStart();
        else if(!pendingSeek){
          pendingSeek = true;
          audio.addEventListener('loadedmetadata', ()=>{ pendingSeek = false; seekToStart(); }, { once:true });
        }
        if(audio.paused){
          setLoading(audio.readyState < 3);
          audio.play().catch(()=> setLoading(false));
        }
      };

      playBtn.addEventListener('click', playClip);
      container.querySelector('#song-again').addEventListener('click', playClip);
    })
    /* ما وصلنا لآبل = ماكو اتصال، مو «بطيء». المهلة وباقي الأخطاء مثل قبل */
    .catch(e=>{
      if(e && e.message === 'offline') showOffline();
      else showRetry('النت بطيء — ما تحمّل المقطع');
    });
}

function renderQuestionOverlay(){
  const { topicId, qId } = state.activeCell;
  const topic = state.pool.find(t=>t.id===topicId);
  const q = topic.questions.find(q=>q.id===qId);
  const revealed = !!q.revealed;
  const needsContent = !q.text.trim();

  const overlay = el(`<div class="overlay q-overlay"></div>`);

  if(needsContent){
    const modal = el(`<div class="q-modal">
      <button class="q-close" id="q-close-live" title="رجوع للوح" aria-label="رجوع للوح">✕</button>
      <div class="q-topic">${escapeAttr(topic.name)}</div>
      <div class="q-points">سؤال بـ ${q.points} نقطة</div>
      <div class="field" style="text-align:right;">
        <label>اكتب السؤال الآن</label>
        <input type="text" id="live-text" placeholder="نص السؤال"/>
      </div>
      <div class="field" style="text-align:right;">
        <label>الإجابة الصحيحة (تظهر بعدين)</label>
        <input type="text" id="live-answer" placeholder="الإجابة"/>
      </div>
      <div class="btn-row" style="justify-content:center;">
        <button class="btn btn-gold" id="live-submit">اطرح السؤال</button>
      </div>
    </div>`);
    const submit = ()=>{
      const t = modal.querySelector('#live-text').value.trim();
      const a = modal.querySelector('#live-answer').value.trim();
      if(!t) { modal.querySelector('#live-text').focus(); return; }
      q.text = t;
      q.answer = a || '—';
      render();
      if(state.timerEnabled) startTimer();
    };
    modal.querySelector('#live-submit').addEventListener('click', submit);
    modal.querySelector('#q-close-live').addEventListener('click', ()=>{
      stopTimer();
      state.activeCell = null;
      render();
    });
    overlay.appendChild(modal);
    return overlay;
  }

  /* السؤال صار على الشاشة ← طلع بدورة الأسئلة، ما يرجع لحد ما تطلع
     باقي أسئلة الفئة بنفس المستوى. (البديل بعد «بدّل» ينحسب هنا هم) */
  noteQuestionShown(topic, q);

  const modal = el(`<div class="q-modal">
    <button class="q-close" id="q-close" title="رجوع للوح" aria-label="رجوع للوح">✕</button>
    <div class="q-topic">${escapeAttr(topic.name)}${
      topic.sharedCode
        ? ` <button class="q-report" title="بلّغ عن محتوى مسيء" aria-label="بلّغ عن محتوى مسيء">⚑</button>`
        : ''
    }</div>
    <div class="q-points">${q.points} نقطة</div>
    ${q.photoSwapped ? `<div class="q-swapped-note">📷 الصورة ما تحمّلت، فبدّلنا السؤال بسؤال ثاني</div>` : ''}
    ${q.mediaType === 'flag' && q.image ? `<img src="https://flagcdn.com/w320/${q.image}.png" style="width:180px; max-width:70%; border-radius:8px; margin-bottom:14px; box-shadow:0 4px 14px rgba(0,0,0,0.4);" alt=""/>` : ''}
    ${q.mediaType === 'photo' && q.image ? `
      <div class="q-photo"><img src="${escapeAttr(q.image)}" alt="" loading="eager" decoding="async"></div>
      ${q.credit ? `<div class="q-credit">\u{1F4F7} ${escapeAttr(q.credit)}</div>` : ''}
    ` : ''}
    ${q.mediaType === 'song' && q.image ? `<div class="song-player" id="song-player"><div class="section-sub">...جاري تحميل المقطع</div></div>` : ''}
            <div class="q-text">${q.mediaType==='acting' ? '🎭 مثّل الكلمة أمام فريقك بدون كلام!' : escapeAttr(q.text)}</div>
    ${state.timerEnabled ? `<div class="timer" id="timer-display">${state.timerLeft}</div>` : ''}
            ${!revealed && q.mediaType!=='acting' ? renderHelpSection(topic, q) : ''}
    ${revealed ? `
      <div class="answer-box">
                  <div class="label">${q.mediaType==='acting' ? 'الكلمة' : 'الإجابة'}</div>
        <div class="val">${escapeAttr(q.answer)}</div>
      </div>
      <div class="award-row">
        <button class="btn btn-gold btn-sm" id="award-0">نقطة لـ ${escapeAttr(state.teams[0].name)}</button>
        <button class="btn btn-sm" style="background:var(--rose); color:#fff;" id="award-1">نقطة لـ ${escapeAttr(state.teams[1].name)}</button>
        <button class="btn btn-ghost btn-sm" id="award-none">بدون إجابة صحيحة</button>
      </div>
      <div class="btn-row" style="justify-content:center; margin-top:14px;">
        <button class="btn btn-ghost btn-sm" id="hide-answer">🙈 إخفاء الإجابة</button>
      </div>
    ` : `
      <div class="btn-row" style="justify-content:center;">
                  <button class="btn btn-gold" id="reveal">${q.mediaType==='acting' ? '🎭 إظهار الكلمة' : 'إظهار الإجابة'}</button>
      </div>
    `}
    ${topic.bankKey && q.bankId ? `<button class="q-feedback" id="q-feedback" type="button">✏️ لاحظت غلط؟</button>` : ''}
  </div>`);

  /* أسئلة البنك بس — الفئات الخاصة عدها ⚑ بلّغ، وأصحابها هم اللي يصلحونها */
  const fbBtn = modal.querySelector('#q-feedback');
  if(fbBtn) fbBtn.addEventListener('click', ()=> openQuestionFeedback(topic, q));

  /* الصورة تنزل من الإنترنت وقت اللعب. لو ما وصلت (نت مقطوع، أو الرابط
     انكسر من المصدر)، نشيل مكانها ونشيل سطر النسبة وياها — السؤال يبقى
     نصياً مقروءاً بدل أيقونة صورة مكسورة بنص الجولة. */
  const qImg = modal.querySelector('.q-photo img');
  if(qImg){
    /* محاولة ثانية أول (النت يتقطع لحظة)، وإذا فشلت نبدّل السؤال بسؤال بلا
       صورة بنفس المستوى — «منو هذا اللاعب؟» بلا صورة ما ينلعب. بلاغات
       «المقطع أو الصورة ما تشتغل» من الآيفون هي اللي نبّهتنا. */
    let retried = false;
    const src = q.image;              // ثابت — q ممكن يتبدّل قبل ما توصل المحاولة الثانية
    qImg.addEventListener('error', ()=>{
      if(!retried && src){
        retried = true;
        setTimeout(()=>{
          if(q.image === src && qImg.isConnected) qImg.src = src + (src.indexOf('?') === -1 ? '?' : '&') + 'retry=1';
        }, 1200);
        return;
      }
      if(replaceBrokenPhotoQuestion(topic, q)){
        state.helpHints = {0:null, 1:null};
        render();
        return;
      }
      const box = modal.querySelector('.q-photo');
      const cr  = modal.querySelector('.q-credit');
      if(box) box.remove();
      if(cr) cr.remove();
    });
  }

  const repBtn = modal.querySelector('.q-report');
  if(repBtn) repBtn.addEventListener('click', ()=>{
    stopTimer();
    openReportModal(topic);
  });

  wireSongPlayer(modal, q);

  /* رجوع للوح بلا ما ينحرق السؤال — لو ضغط خلية غلط، أو انفتحت
     الإجابة قبل الوقت. السؤال يبقى متاح لأن ما انلمس q.usedBy. */
  modal.querySelector('#q-close').addEventListener('click', ()=>{
    stopTimer();
    q.revealed = false;                    // يرجع مخفي لو فتحه مرة ثانية
    state.helpHints = {0:null, 1:null};    // التلميحات تخص هذا السؤال بس
    state.activeCell = null;
    render();
  });

  if(!revealed){
    modal.querySelector('#reveal').addEventListener('click', ()=>{
      q.revealed = true;
      stopTimer();
      render();
    });
    wireHelpButtons(modal, topic, q);
  } else {
    modal.querySelector('#award-0').addEventListener('click', ()=> awardPoints(0, topic, q));
    modal.querySelector('#award-1').addEventListener('click', ()=> awardPoints(1, topic, q));
    modal.querySelector('#award-none').addEventListener('click', ()=> awardPoints(null, topic, q));
    /* يخفي الإجابة ويرجّع زر «إظهار الإجابة» — لو انكشفت والفريق
       لسه يفكر، أو الكل ما شافها وتريد تعيدها */
    modal.querySelector('#hide-answer').addEventListener('click', ()=>{
      q.revealed = false;
      render();
    });
  }

  overlay.appendChild(modal);
  return overlay;
}

/* ============================ ACCOUNT OVERLAY ============================
   شاشة الحساب: خروج، حذف الحساب (متطلب App Store 5.1.1(v))، وإدارة
   الناشرين المحظورين (متطلب 1.2). */
function openAccountModal(){
  state.showAccountModal = true;
  state.accountDeleteStep = false;
  state.accountDeleteTyped = '';
  state.accountError = '';
  render();
}

function closeAccountModal(){
  state.showAccountModal = false;
  state.accountDeleteStep = false;
  state.accountDeleteTyped = '';
  state.accountError = '';
  render();
}

async function confirmDeleteAccount(){
  if(state.accountDeleteTyped.trim() !== 'حذف'){
    state.accountError = 'اكتب كلمة «حذف» بالضبط حتى نتأكد.';
    render();
    return;
  }
  state.accountBusy = true;
  state.accountError = '';
  render();
  try{
    await deleteMyAccount();
    state.accountBusy = false;
    state.showAccountModal = false;
    state.accountDeleteStep = false;
    state.accountDeleteTyped = '';
    state.myCustomTopics = [];
    // فئاته المنشورة انمسحت من السيرفر، فنشيلها من الحوض هم
    state.pool = state.pool.filter(t => !(t.bankKey === null && t.sharedCode));
    state.screen = 'hub';
    state.history = [];
    render();
  }catch(e){
    state.accountBusy = false;
    state.accountError = translateCustomError(e);
    render();
  }
}

function renderAccountOverlay(){
  const overlay = el(`<div class="overlay"></div>`);
  const u = state.user || {};
  const blocked = loadBlockedAuthors();

  if(state.accountDeleteStep){
    const modal = el(`<div class="q-modal" style="max-width:430px; text-align:right;">
      <div class="section-title" style="color:var(--rose);">حذف الحساب نهائياً</div>
      <p style="color:var(--muted); font-size:14px; line-height:1.8; margin:0 0 14px;">
        راح ينمسح حسابك وكل شي يخصه: اسمك، كويناتك، إحصائياتك،
        والفئات الي نشرتها (وأكوادها ما تشتغل بعدها).
        <b style="color:var(--ivory);">ما تكدر ترجعه.</b>
      </p>
      <div class="field">
        <label style="font-size:13px; color:var(--muted);">اكتب كلمة «حذف» للتأكيد</label>
        <input type="text" id="acc-del-type" value="${escapeAttr(state.accountDeleteTyped || '')}" placeholder="حذف"/>
      </div>
      ${state.accountError ? `<div style="color:var(--rose); font-size:13px; margin-bottom:10px;">${escapeAttr(state.accountError)}</div>` : ''}
      <div class="btn-row" style="justify-content:center; margin-top:6px;">
        <button class="btn btn-danger" id="acc-del-go">${state.accountBusy ? '...' : 'احذف حسابي'}</button>
        <button class="btn btn-ghost" id="acc-del-back">تراجع</button>
      </div>
    </div>`);
    const input = modal.querySelector('#acc-del-type');
    input.addEventListener('input', e=>{ state.accountDeleteTyped = e.target.value; });
    modal.querySelector('#acc-del-go').disabled = state.accountBusy;
    modal.querySelector('#acc-del-go').addEventListener('click', confirmDeleteAccount);
    modal.querySelector('#acc-del-back').addEventListener('click', ()=>{
      state.accountDeleteStep = false; state.accountError = ''; render();
    });
    overlay.appendChild(modal);
    return overlay;
  }

  const modal = el(`<div class="q-modal" style="max-width:430px; text-align:right;">
    <div class="section-title">حسابك</div>
    <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
      ${myAvatarHtml(44, true)}
      <div>
        <div style="font-weight:700;">${escapeAttr(u.name || 'لاعب')}</div>
        ${u.title ? `<div class="user-title">${titleName(u.title)}</div>` : ''}
        <div style="font-size:12.5px; color:var(--muted);">
          ${u.gamesPlayed || 0} لعبة · 🪙 ${u.coins || 0} كوين
        </div>
      </div>
    </div>
    <button class="btn btn-ghost" id="acc-shop" style="width:100%; margin-bottom:14px;">🪙 متجر الكوينز — صورة بروفايل وإطار ذهبي</button>
    <button class="btn btn-ghost" id="acc-friends" style="width:100%; margin-bottom:14px;">👥 أصدقائي${
      (typeof friendsBadgeCount === 'function' && friendsBadgeCount()) ? ` (${friendsBadgeCount()} طلب جديد)` : ''}</button>
    <div id="acc-blocked"></div>
    ${state.accountError ? `<div style="color:var(--rose); font-size:13px; margin-bottom:10px;">${escapeAttr(state.accountError)}</div>` : ''}
    <div class="btn-row" style="justify-content:center; margin-top:6px; flex-wrap:wrap;">
      <button class="btn btn-gold" id="acc-close">رجوع</button>
      <button class="btn btn-ghost" id="acc-signout">تسجيل الخروج</button>
      <button class="btn btn-ghost" id="acc-delete" style="color:var(--rose); border-color:var(--rose-dim);">حذف الحساب</button>
    </div>
  </div>`);

  const bBox = modal.querySelector('#acc-blocked');
  if(blocked.length){
    bBox.appendChild(el(`<div class="section-sub" style="margin-bottom:6px;">
      مستخدمين محظورين (${blocked.length}) — فئاتهم وفرقهم ما توصلك</div>`));
    blocked.forEach(a=>{
      const row = el(`<div style="display:flex; align-items:center; justify-content:space-between; gap:10px;
                        padding:7px 2px; border-top:1px solid var(--line);">
        <span style="font-size:13.5px;">${escapeAttr(a.name || 'ناشر')}</span>
        <button class="btn btn-ghost btn-sm">ألغِ الحظر</button>
      </div>`);
      row.querySelector('button').addEventListener('click', ()=>{ unblockAuthor(a.key); render(); });
      bBox.appendChild(row);
    });
    bBox.appendChild(el(`<div style="height:12px;"></div>`));
  }

  modal.querySelector('#acc-close').addEventListener('click', closeAccountModal);
  modal.querySelector('#acc-shop').addEventListener('click', openShop);
  modal.querySelector('#acc-friends').addEventListener('click', ()=>{ closeAccountModal(); openFriends(); });
  modal.querySelector('#acc-signout').addEventListener('click', ()=>{
    closeAccountModal();
    signOutUser();
  });
  modal.querySelector('#acc-delete').addEventListener('click', ()=>{
    state.accountDeleteStep = true;
    state.accountDeleteTyped = '';
    state.accountError = '';
    render();
  });

  overlay.appendChild(modal);
  return overlay;
}

/* ============================ AUTH OVERLAY ============================ */
/* اللي يكتبه بالنافذة ينحفظ بـstate.authDraft أول بأول: أي رسم جديد للشاشة
   (مثلاً المبارزة تتحدّث تحتها) يبني النافذة من جديد ويرجّع نفس القيم بدل
   ما تنمسح. والقيم (حتى الرمز السري) تنمسح أول ما تنسد النافذة. */
function authDraft(){
  if(!state.authDraft || typeof state.authDraft !== 'object') state.authDraft = { email: '', password: '', password2: '' };
  return state.authDraft;
}

/* سد نافذة الدخول من أي مكان (إلغاء، دخل، المبارزة بدت جولة ثانية...) */
function closeAuthModal(){
  state.showAuthModal = false;
  state.authError = '';
  state.authFromDuel = false;     // انفتحت من بطاقة نهاية المبارزة (js/game-duel.js)
  state.authDraft = null;
}

function renderAuthOverlay(){
  const overlay = el(`<div class="overlay"></div>`);
  const isSignup = state.authMode === 'signup';
  const draft = authDraft();

  const modal = el(`<div class="q-modal" style="max-width:400px; text-align:right;">
    <div style="display:flex; gap:10px; justify-content:center; margin-bottom:22px;">
      <button class="btn ${!isSignup?'btn-gold':'btn-ghost'} btn-sm" id="tab-signin">دخول</button>
      <button class="btn ${isSignup?'btn-gold':'btn-ghost'} btn-sm" id="tab-signup">حساب جديد</button>
    </div>
    <div class="field">
      <label>الإيميل</label>
      <input type="text" id="auth-email" placeholder="example@email.com" dir="ltr" style="text-align:left;"/>
    </div>
    <div class="field">
      <label>الرمز السري</label>
      <input type="password" id="auth-password" placeholder="••••••••" dir="ltr" style="text-align:left;"/>
    </div>
    ${isSignup ? `<div class="field">
      <label>تأكيد الرمز السري</label>
      <input type="password" id="auth-password2" placeholder="••••••••" dir="ltr" style="text-align:left;"/>
    </div>` : ''}
    ${state.authError ? `<div style="color:var(--rose); font-size:13px; margin-bottom:14px;">${escapeAttr(state.authError)}</div>` : ''}
    <div class="btn-row" style="justify-content:center;">
      <button class="btn btn-gold" id="auth-submit" ${state.authBusy?'disabled':''}>${state.authBusy ? '...' : (isSignup ? 'إنشاء الحساب' : 'دخول')}</button>
      <button class="btn btn-ghost" id="auth-close">إلغاء</button>
    </div>
  </div>`);

  /* القيم تنحط بالـvalue مو بالـHTML (الرمز السري ما ينكتب بصفة بالصفحة) */
  [['#auth-email', 'email'], ['#auth-password', 'password'], ['#auth-password2', 'password2']].forEach(([sel, k])=>{
    const inp = modal.querySelector(sel);
    if(!inp) return;
    inp.value = typeof draft[k] === 'string' ? draft[k] : '';
    inp.addEventListener('input', e=>{ authDraft()[k] = e.target.value; });
  });

  modal.querySelector('#tab-signin').addEventListener('click', ()=>{ state.authMode='signin'; state.authError=''; render(); });
  modal.querySelector('#tab-signup').addEventListener('click', ()=>{ state.authMode='signup'; state.authError=''; render(); });
  modal.querySelector('#auth-close').addEventListener('click', ()=>{ closeAuthModal(); render(); });

  modal.querySelector('#auth-submit').addEventListener('click', async ()=>{
    const email = modal.querySelector('#auth-email').value.trim();
    const password = modal.querySelector('#auth-password').value;
    if(!email || !password){ state.authError = 'عبّي الإيميل والرمز السري.'; render(); return; }
    if(isSignup){
      const password2 = modal.querySelector('#auth-password2').value;
      if(password !== password2){ state.authError = 'الرمز السري وتأكيده غير متطابقين.'; render(); return; }
      if(password.length < 6){ state.authError = 'الرمز السري لازم يكون ٦ أحرف على الأقل.'; render(); return; }
    }
    state.authBusy = true; state.authError=''; render();
    try{
      if(isSignup){
        await signUpWithEmail(email, password);
        state.authBusy = false;
        state.authError = 'تم إنشاء الحساب. إذا يطلب تأكيد الإيميل، تحقق من صندوق بريدك، وإلا رجعلك تسجل دخولك مباشرة.';
        state.authMode = 'signin';
        render();
      } else {
        await signInWithEmail(email, password);
        state.authBusy = false;
        closeAuthModal();
        render();
      }
    } catch(e){
      state.authBusy = false;
      state.authError = translateAuthError(e.message);
      render();
    }
  });

  return overlay.appendChild(modal), overlay;
}


function translateAuthError(msg){
  if(!msg) return 'صار خطأ غير متوقع.';
  const m = msg.toLowerCase();
  if(m.includes('invalid login credentials')) return 'الإيميل أو الرمز السري غلط.';
  if(m.includes('user already registered')) return 'هذا الإيميل مسجّل مسبقاً، جرب تسجل دخول.';
  if(m.includes('email not confirmed')) return 'لازم تأكد إيميلك أول (تحقق من صندوق بريدك).';
  if(m.includes('password should be at least')) return 'الرمز السري قصير، لازم ٦ أحرف على الأقل.';
  return msg;
}

/* نتيجة السؤال لترتيب الفرق. السؤال ينحسب على صاحب الموضوع
   (كل فريق يملك ٣ مواضيع باللوح)، وإذا خطفه الفريق الثاني ينحسب
   للاثنين: خسارة لصاحبه وربح للخاطف. أسئلة الفئات المخصصة ما
   تنحسب — ماكو إلها bankId لأنها مو مشتركة بين كل الفرق. */
function recordTeamAnswer(teamIdx, topic, q){
  if(!q || !q.bankId) return;
  const owner = (topic && (topic.takenBy === 0 || topic.takenBy === 1)) ? topic.takenBy : null;
  if(owner !== null){
    state.gameAnswers.push({ team: owner, q: q.bankId, ok: teamIdx === owner });
  }
  if(teamIdx !== null && teamIdx !== owner){
    state.gameAnswers.push({ team: teamIdx, q: q.bankId, ok: true });
  }
}

function awardPoints(teamIdx, topic, q){
  if(teamIdx !== null){
    state.teams[teamIdx].score += q.points;
  }
  recordTeamAnswer(teamIdx, topic, q);
  q.usedBy = teamIdx;
  state.activeCell = null;
  stopTimer();

  // نص اللوح: ٦ مواضيع × ٦ أسئلة = ٣٦. الإعلان يطلع بالفاصل الطبيعي
  // بين السؤال والسؤال، مو وسط دور ماشي.
  const total = (state.pool||[]).filter(t=>t.taken).length * 6;
  if(total && usedQuestionCount() === Math.floor(total/2)) showBreakAd('mid');

  render();
}

/* ---------- timer ---------- */
function startTimer(){
  stopTimer();
  state.timerLeft = state.timerSeconds;
  state.timerHandle = setInterval(()=>{
    state.timerLeft -= 1;
    const disp = document.getElementById('timer-display');
    if(disp){
      disp.textContent = state.timerLeft;
      disp.classList.toggle('warn', state.timerLeft <= 5);
    }
    if(state.timerLeft <= 0){
      stopTimer();
    }
  }, 1000);
}
function stopTimer(){
  if(state.timerHandle){ clearInterval(state.timerHandle); state.timerHandle = null; }
}

/* ============================ END ============================ */
/* سطر الكوينات بشاشة النتيجة — يطلع بس للمسجّلين */
function renderRewardLine(){
  if(!state.user) {
    return `<div class="reward-line muted">سجّل دخول حتى تجمع كوينات من كل لعبة وتنشر مواضيعك.</div>`;
  }
  const r = state.lastReward;
  if(!r) return `<div class="reward-line muted">...جاري حساب الكوينات</div>`;
  if(r.earned > 0){
    return `<div class="reward-line"><b>+${r.earned} 🪙</b> — رصيدك ${r.coins} كوين</div>`;
  }
  if(r.reason === 'DAILY_CAP'){
    return `<div class="reward-line muted">وصلت سقف كوينات اليوم — رصيدك ${r.coins} 🪙</div>`;
  }
  return `<div class="reward-line muted">رصيدك ${r.coins} 🪙</div>`;
}

function renderEnd(){
  const [a,b] = state.teams;
  let headline, sub;
  if(a.score === b.score){
    headline = 'تعادل!';
    sub = `${a.name} و${b.name} تعادلوا بـ ${a.score} نقطة`;
  } else {
    const winner = a.score > b.score ? a : b;
    headline = `${winner.name} فاز 🏆`;
    sub = `بفارق ${Math.abs(a.score-b.score)} نقطة`;
  }

  showBreakAd('end');

  if(state.user && !state.statsRecordedForThisGame){
    state.statsRecordedForThisGame = true;
    state.lastReward = null;
    state.lastRewardDoubled = false;
    state.rewardMsg = '';
    recordGameResult(a.score + b.score).then(res=>{
      if(res){ state.lastReward = res; render(); }
    });
  }

  const wrap = el(`<div class="end-wrap">
    <div class="trophy">🏆</div>
    <h2>${headline}</h2>
    <p>${sub}</p>
    <div class="final-scores">
      <div class="score-card t0"><span class="name">${escapeAttr(a.name)}</span><span class="pts">${a.score}</span></div>
      <div class="score-card t1"><span class="name">${escapeAttr(b.name)}</span><span class="pts">${b.score}</span></div>
    </div>
    ${renderRewardLine()}
    <div id="double-slot"></div>
    <div id="board-card-slot"></div>
    <div class="btn-row" style="justify-content:center;">
      <button class="btn btn-gold" id="new-round">جولة جديدة — أسئلة جديدة</button>
      <button class="btn btn-ghost" id="replay">إعادة نفس الأسئلة</button>
      <button class="btn btn-ghost" id="new-hub">رجوع للرئيسية</button>
    </div>
  </div>`);

  /* بطاقة تسجيل النتيجة بترتيب الفرق — اختيارية، وتختفي لو اللعبة
     كانت فئات خاصة بالكامل (ماكو أسئلة بنك تنقارن بين الفرق) */
  const boardCard = renderTeamBoardCard();
  if(boardCard) wrap.querySelector('#board-card-slot').appendChild(boardCard);

  /* «ضاعفها بإعلان» — اختياري، ويطلع بس لمن اللعبة ربّحت كوينات */
  const doubleOffer = renderDoubleOffer();
  if(doubleOffer) wrap.querySelector('#double-slot').appendChild(doubleOffer);

  function resetRoundState(){
    state.pool.forEach(t=>{ t.taken=false; t.takenBy=null; });
    state.selectedTopicIds = [];
    state.turn = 0;
    state.teams[0].score = 0;
    state.teams[1].score = 0;
    resetTeamHelps();                // كل مساعدة ترجع متاحة مرة وحدة للعبة الجديدة
    state.statsRecordedForThisGame = false;
    startTeamScoreRun();
    resetAdGates();
  }

  /* جولة جديدة: الفئات تنختار من جديد، وأسئلة البنك تنسحب لمن تبدي */
  wrap.querySelector('#new-round').addEventListener('click', ()=>{
    state.pool = state.pool.filter(t => t.bankKey === null);
    state.pool.forEach(t=>{
      t.questions.forEach(q=>{ q.text=''; q.answer=''; delete q.usedBy; delete q.revealed; });
    });
    resetRoundState();
    state.setupActiveTeam = 0;
    goto('setup');
  });

  /* نفس الأسئلة: نفس الفئات تبقى مختارة، وبس «ابدأ اللعبة» */
  wrap.querySelector('#replay').addEventListener('click', ()=>{
    const keep = state.selectedTopicIds
      .map(id => state.pool.find(t => t.id === id)).filter(Boolean)
      .map(t => ({ t: t, team: t.takenBy }));          // resetRoundState يمسح takenBy
    state.pool.forEach(t=>{
      (t.questions || []).forEach(q=>{ delete q.usedBy; delete q.revealed; });
    });
    resetRoundState();
    keep.forEach(k => { k.t.taken = true; k.t.takenBy = k.team; state.selectedTopicIds.push(k.t.id); });
    goto('setup');
  });

  wrap.querySelector('#new-hub').addEventListener('click', ()=>{ showInterstitialAd(); goto('hub'); });

  return wrap;
}
