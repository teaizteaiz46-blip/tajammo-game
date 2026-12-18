/* ============================ CATEGORY QUESTION BANK (Supabase) ============================ */
let CATEGORY_TOPICS = [];
let CATEGORY_DATA = {};
/* أقسام شاشة الاختيار: list = [{name, emoji, sort_order}] مرتّبة،
   byTopic = {اسم الفئة: اسم القسم}. الفئة بلا قسم تطلع تحت «منوعات». */
let CATEGORY_SECTIONS = { list: [], byTopic: {} };

/* Supabase يحدد سقف الصفوف لكل طلب (غالباً ١٠٠٠)، فـ limit=2000 كان يقطع
   البنك بصمت وتضيع مواضيع كاملة. نجيبه على صفحات لحد ما يخلص. */
const CATEGORY_PAGE_SIZE = 1000;

/* id ضروري لترتيب الفرق — بيه نعرف أي سؤال انجاوب صح.
   category_question_choices(decoys): الخيارات الغلط المكتوبة يدوياً لكل
   سؤال (مساعدة «خيارات»). تنزل ويّا السؤال بنفس الطلب، فتنحفظ بالكاش
   وتشتغل بلا إنترنت. السؤال اللي ما إله خيارات يرجع null. */
const BANK_SELECT =
  'select=id,topic,points,question,answer,image,media_type,media_credit,clip_start,clip_seconds,' +
  'category_question_choices(decoys)&order=id.asc';

/* البنك ينحفظ بالجهاز بعد أول تحميل، فالمرات الجاية تفتح فوراً بلا انتظار.
   المفتاح مشتق من BANK_SELECT نفسه: أي عمود ينضاف أو ينشال يغيّر المفتاح،
   فالكاش القديم (اللي ما بيه العمود الجديد) ينهمل لحاله — بلا ما أحد يتذكر
   يرفع رقم يدوياً. والكاشات القديمة تنمسح بـ writeBankCache حتى ما تاكل
   مساحة الجهاز (البنك بحدود ٢ ميغا). */
/* «|sections1»: الكاش صار بيه أقسام الفئات هم — نسخة قديمة بلاها تنهمل */
const BANK_CACHE_SHAPE = BANK_SELECT + '|sections1';
function bankCacheKey(){
  let h = 5381;
  for(let i = 0; i < BANK_CACHE_SHAPE.length; i++) h = ((h << 5) + h + BANK_CACHE_SHAPE.charCodeAt(i)) | 0;
  return 'tajammo.bank.' + (h >>> 0).toString(36);
}
const BANK_CACHE_KEY = bankCacheKey();
const BANK_CACHE_TTL = 24 * 60 * 60 * 1000;   // بعد يوم نجدّده بالخلفية

/* طلب صفحة وحدة. Prefer: count=exact يخلي السيرفر يرجّع العدد الكلي
   بترويسة Content-Range (مثال: 0-999/3091)، وبيها نعرف كم صفحة باقية
   ونجيبهن كلهن بالتوازي بدل وحدة ورا وحدة. */
async function fetchBankRange(from, to){
  const res = await fetch(
    SUPABASE_URL + '/rest/v1/category_questions?' + BANK_SELECT,
    { headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': 'Bearer ' + SUPABASE_ANON_KEY,
        'Range-Unit': 'items',
        'Range': from + '-' + to,
        'Prefer': 'count=exact'
    } }
  );
  if(!res.ok && res.status !== 206) throw new Error('فشل تحميل الأسئلة (HTTP ' + res.status + ')');
  const page = await res.json();
  const cr = res.headers.get('content-range') || '';
  const total = parseInt(cr.split('/')[1], 10);
  return { rows: Array.isArray(page) ? page : [], total: isFinite(total) ? total : null };
}

function groupBankRows(rows){
  const grouped = {};
  rows.forEach(row=>{
    if(!grouped[row.topic]) grouped[row.topic] = { 100:[], 200:[], 400:[], 600:[] };
    const tier = grouped[row.topic][row.points] ? row.points : 200;
    grouped[row.topic][tier].push({ bankId:row.id, text:row.question, answer:row.answer, image:row.image, mediaType:row.media_type, credit:row.media_credit, clipStart:row.clip_start, clipSeconds:row.clip_seconds, decoys:bankRowDecoys(row) });
  });
  return grouped;
}

/* PostgREST يرجّع العلاقة واحد-لواحد كـ object، بس نحتاط لو رجعت array */
function bankRowDecoys(row){
  const c = row.category_question_choices;
  const d = Array.isArray(c) ? (c[0] && c[0].decoys) : (c && c.decoys);
  return Array.isArray(d) && d.length >= 2 ? d.slice() : null;
}

/* أنواع الأسئلة اللي تعرف هاي النسخة تعرضها. أي نوع ثاني بالبنك (مثلاً
   صورة أو فيديو ينضاف من لوحة الإدارة قبل ما ينزل دعمه) ما يطلع باللعبة —
   وإلا اللاعب يشوف «منو هذا اللاعب؟» بلا صورة. النسخ القديمة تتجاهل
   الأنواع الجديدة لحالها، فالبنك يكدر يسبق التطبيق بأمان.
   لمن ينضاف دعم نوع جديد، ينضاف اسمه هنا. */
const KNOWN_MEDIA_TYPES = ['song', 'flag', 'acting', 'photo'];

function isPlayableBankRow(row){
  return !row.media_type || KNOWN_MEDIA_TYPES.indexOf(row.media_type) >= 0;
}

/* الأقسام جدولين صغار (بحدود مية سطر). تنجاب ويّا البنك بالتوازي، ولو
   فشلت ما نوقف اللعبة — الشاشة تعرض الفئات بلا تقسيم. */
async function fetchBankSections(){
  const get = async path => {
    const res = await fetch(SUPABASE_URL + '/rest/v1/' + path, { headers: {
      'apikey': SUPABASE_ANON_KEY, 'Authorization': 'Bearer ' + SUPABASE_ANON_KEY
    } });
    if(!res.ok) throw new Error('HTTP ' + res.status);
    const d = await res.json();
    return Array.isArray(d) ? d : [];
  };
  const [list, map] = await Promise.all([
    get('category_sections?select=name,emoji,sort_order&order=sort_order.asc'),
    get('category_topic_sections?select=topic,section')
  ]);
  const byTopic = {};
  map.forEach(r => { if(r && r.topic && r.section) byTopic[r.topic] = r.section; });
  return { list: list.filter(s => s && s.name), byTopic: byTopic };
}

async function fetchWholeBank(){
  const sectionsJob = fetchBankSections().catch(e=>{
    console.warn('تعذّر تحميل أقسام الفئات:', e);
    return { list: [], byTopic: {} };
  });
  const first = await fetchBankRange(0, CATEGORY_PAGE_SIZE - 1);
  let rows = first.rows;

  if(first.total && first.total > CATEGORY_PAGE_SIZE){
    const jobs = [];
    for(let from = CATEGORY_PAGE_SIZE; from < first.total; from += CATEGORY_PAGE_SIZE){
      jobs.push(fetchBankRange(from, from + CATEGORY_PAGE_SIZE - 1));
    }
    (await Promise.all(jobs)).forEach(p=>{ rows = rows.concat(p.rows); });
  } else if(first.total === null && first.rows.length === CATEGORY_PAGE_SIZE){
    /* السيرفر ما رجّع العدد الكلي — نرجع للطريقة القديمة المتسلسلة */
    for(let from = CATEGORY_PAGE_SIZE; ; from += CATEGORY_PAGE_SIZE){
      const p = await fetchBankRange(from, from + CATEGORY_PAGE_SIZE - 1);
      if(!p.rows.length) break;
      rows = rows.concat(p.rows);
      if(p.rows.length < CATEGORY_PAGE_SIZE) break;
      if(from > 100000) break; // صمام أمان ضد حلقة لا نهائية
    }
  }

  const grouped = groupBankRows(rows.filter(isPlayableBankRow));
  const topics = Object.keys(grouped);
  if(!topics.length) throw new Error('بنك الأسئلة رجع فارغ');
  return { grouped: grouped, topics: topics, total: first.total || rows.length, sections: await sectionsJob };
}

function readBankCache(){
  try{
    const raw = localStorage.getItem(BANK_CACHE_KEY);
    if(!raw) return null;
    const c = JSON.parse(raw);
    if(!c || !c.data || !Array.isArray(c.topics) || !c.topics.length) return null;
    return c;
  }catch(e){ return null; }
}

/* نسخ البنك القديمة (مفاتيح BANK_SELECT سابقة) — كل وحدة بحدود ٢ ميغا،
   وذاكرة المتصفح بحدود ٥. لو بقت، الكاش الجديد ما يلكى مكان وينحفظ. */
function dropOldBankCaches(){
  try{
    const old = [];
    for(let i = 0; i < localStorage.length; i++){
      const k = localStorage.key(i);
      if(k && k.indexOf('tajammo.bank.') === 0 && k !== BANK_CACHE_KEY) old.push(k);
    }
    old.forEach(k => localStorage.removeItem(k));
  }catch(e){ /* ذاكرة ممنوعة — ماكو شي نمسحه */ }
}

function writeBankCache(bank){
  dropOldBankCaches();
  try{
    localStorage.setItem(BANK_CACHE_KEY, JSON.stringify({
      at: Date.now(), total: bank.total, topics: bank.topics, data: bank.grouped,
      sections: bank.sections || null
    }));
  }catch(e){ /* ذاكرة الجهاز ممتلئة — نكمل بدون كاش، مو مشكلة حرجة */ }
}

function applyBank(grouped, topics, sections){
  CATEGORY_DATA = grouped;
  CATEGORY_TOPICS = topics;
  if(sections && Array.isArray(sections.list)) CATEGORY_SECTIONS = sections;
}

let bankLoadPromise = null;
let bankRefreshing = false;

function refreshBankInBackground(){
  if(bankRefreshing) return;
  bankRefreshing = true;
  fetchWholeBank()
    .then(bank=>{ applyBank(bank.grouped, bank.topics, bank.sections); writeBankCache(bank); })
    .catch(e=> console.warn('تعذّر تحديث بنك الأسئلة بالخلفية:', e))
    .then(()=>{ bankRefreshing = false; });
}

async function loadCategoryDatabase(){
  if(CATEGORY_TOPICS.length) return;

  const cached = readBankCache();
  if(cached){
    applyBank(cached.data, cached.topics, cached.sections);
    if(Date.now() - (cached.at || 0) > BANK_CACHE_TTL) refreshBankInBackground();
    return;
  }

  const bank = await fetchWholeBank();
  applyBank(bank.grouped, bank.topics, bank.sections);
  writeBankCache(bank);
}

/* نقطة الدخول الوحيدة: لو التحميل شغّال أصلاً (تحميل مسبق مثلاً)،
   كل النداءات تنتظر نفس الوعد بدل ما يصير تحميل مكرر. */
function ensureCategoryDatabase(){
  if(CATEGORY_TOPICS.length) return Promise.resolve();
  if(!bankLoadPromise){
    bankLoadPromise = loadCategoryDatabase().catch(e=>{ bankLoadPromise = null; throw e; });
  }
  return bankLoadPromise;
}

function bankIsReady(){ return CATEGORY_TOPICS.length > 0; }

/* يُنادى أول ما يفتح التطبيق: البنك ينزل بالخلفية بينما اللاعب
   يتفرج على الشاشة الرئيسية، فلمن يضغط اللعبة يكون جاهز. */
function prefetchCategoryDatabase(){
  ensureCategoryDatabase()
    .catch(e=> console.warn('تعذّر التحميل المسبق لبنك الأسئلة:', e));
}

function shuffled(arr){
  const a = arr.slice();
  for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}
/* دورة الأسئلة (قرار صاحب التطبيق 2026-10-20): كل جهاز يلف على أسئلة
   كل فئة وكل مستوى نقاط لحاله. السؤال اللي طلع ما يرجع يطلع لحد ما تطلع
   كل أسئلة نفس الفئة ونفس المستوى (٢٠ سؤال بالـ٢٠٠ وسؤالين بكل كيم ←
   ١٠ كيمات بلا تكرار)، وبعدها الدورة تبدي من جديد. بلا وقت انتهاء.
   - السحب عشوائي ١٠٠٪ بكل مرة، وما اكو ترتيب ثابت: كل جهاز إله دورته،
     فأول كيم بجهازين يطلع بيه أسئلة مختلفة. كل ما تطلع أسئلة، الباقية
     تصير فرصتها أكبر (١/٢٠ ← ١/١٨ ← …). بداية الدورة الجديدة عشوائية
     هم، فممكن آخر سؤال بالدورة القديمة يطلع أول الجديدة — مقبول.
   - «طلع» = انفتح على الشاشة (markQuestionSeen)، مو بس انسحب للوح:
     سؤال بقى باللوح وما أحد فتحه (اللعبة انقطعت) يرجع للسحب.
   - لمن يبقى من الدورة أقل من المطلوب (مثلاً سؤال وحد والكيم يريد اثنين)،
     نكمّل بسؤال من اللي طلعت («مكمّل»). المكمّل ينحسب أول الدورة الجاية،
     وإلا يرجع «جديد» ويتكرر بسرعة.
   - تنحفظ بالجهاز بس: { "فئة|نقاط": { s: [اللي طلعت بالدورة الحالية],
     n: [المكمّلات — محسوبة على الدورة الجاية] } }. */
const SEEN_CYCLES_KEY = 'tajammo.seenCycles.v1';
const OLD_USED_QUESTIONS_KEY = 'tajammo.usedQuestions.v1';   // النظام القديم (١٢ ساعة) — ينمسح
let seenCycles = null;

/* المفتاح رقم السؤال بالبنك: تصليح نص السؤال ما يرجّعه «جديد». السؤال
   اللي ما إله رقم (نسخ قديمة من الكاش) ينعرف من نصه. */
function questionKey(topicName, pts, q){
  if(q.bankId !== undefined && q.bankId !== null) return '#' + q.bankId;
  const s = topicName + '|' + pts + '|' + (q.text || '') + '|' + (q.answer || '') + '|' + (q.image || '');
  let h = 5381;
  for(let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + s.length.toString(36);
}

function cycleId(topicName, pts){ return topicName + '|' + pts; }

const strList = v => Array.isArray(v) ? v.filter(x => typeof x === 'string') : [];

function loadSeenCycles(){
  if(seenCycles) return seenCycles;
  seenCycles = {};
  try{
    const raw = JSON.parse(localStorage.getItem(SEEN_CYCLES_KEY) || '{}');
    if(raw && typeof raw === 'object'){
      Object.keys(raw).forEach(k=>{
        const v = raw[k];
        if(Array.isArray(v)) seenCycles[k] = { s: strList(v), n: [] };
        else if(v && typeof v === 'object') seenCycles[k] = { s: strList(v.s), n: strList(v.n) };
      });
    }
    localStorage.removeItem(OLD_USED_QUESTIONS_KEY);
  }catch(e){ /* ذاكرة تالفة أو ممنوعة — نبدي من الصفر */ }
  return seenCycles;
}

/* البنك راح يكبر (١٠٠ سؤال وأكثر بكل فئة)، ونسخته بالجهاز تكبر وياه.
   لو الذاكرة امتلأت، الدورة أهم من الكاش: الكاش ينجاب من النت مرة ثانية،
   بس الدورة لو ما انحفظت تضيع لمن ينسد التطبيق. فنمسح الكاش ونعيد. */
function saveSeenCycles(){
  const raw = JSON.stringify(seenCycles || {});
  try{ localStorage.setItem(SEEN_CYCLES_KEY, raw); return; }
  catch(e){ /* الذاكرة ممتلئة — نفضّي مكان تحت */ }
  try{
    const caches = [];
    for(let i = 0; i < localStorage.length; i++){
      const k = localStorage.key(i);
      if(k && k.indexOf('tajammo.bank.') === 0) caches.push(k);
    }
    caches.forEach(k => localStorage.removeItem(k));
    localStorage.setItem(SEEN_CYCLES_KEY, raw);
  }catch(e){ /* ذاكرة ممنوعة — نكمل بالذاكرة المؤقتة بس */ }
}

/* اسم الفئة تغيّر من لوحة الإدارة ← الدورة القديمة تنتقل للاسم الجديد
   (نعرفها من أرقام أسئلتها: أغلبها بالفئة الجديدة، والاسم القديم ما
   موجود بالبنك). بلاها كل الأجهزة تبدي الفئة من الصفر. */
function adoptRenamedCycle(all, id, pts, keys){
  const suffix = '|' + pts;
  const mine = keys.filter(k => k.charAt(0) === '#');
  if(!mine.length) return null;
  const oldId = Object.keys(all).find(k=>{
    if(k === id || k.slice(-suffix.length) !== suffix) return false;
    if(CATEGORY_DATA[k.slice(0, -suffix.length)]) return false;   // الفئة القديمة بعدها موجودة
    const theirs = all[k].s.concat(all[k].n);
    const shared = theirs.filter(x => mine.indexOf(x) >= 0).length;
    return theirs.length > 0 && shared * 2 > theirs.length;
  });
  if(!oldId) return null;
  all[id] = all[oldId];
  delete all[oldId];
  return all[id];
}

/* السؤال انفتح على الشاشة ← ينحسب «طلع» بدورة فئته ومستواه.
   carry = السؤال انسحب «مكمّل» (طالع أصلاً بهالدورة) ← ينحسب على الجاية.
   ينادى بكل رسمة للنافذة، فلازم ما يحسب نفس الظهور مرتين. */
function markQuestionSeen(topicName, pts, key, carry){
  if(!topicName || !key) return;
  const all = loadSeenCycles();
  const id = cycleId(topicName, pts);
  const c = all[id] || (all[id] = { s: [], n: [] });
  if(c.s.indexOf(key) < 0) c.s.push(key);
  else if(carry && c.n.indexOf(key) < 0) c.n.push(key);
  else return;
  saveSeenCycles();
}

/* يسحب n أسئلة من مستوى وحد. حالة الدورة تنحسب على المستوى كله (tier)؛
   opts.allow يحدد منو يصلح هالمرة (مثلاً بلا صور)، وopts.exclude مفاتيح
   أسئلة ما تنسحب (اللي باللوح هسه) — حتى البديل ما يطلع نفس سؤال باللوح.
   opts.cycleAllow: لعبة ما تعرض أبداً غير قسم من المستوى (المبارزة: بلا صور ولا
   أصوات) — الدورة عندها تخلص لمن هذا القسم كله يطلع، وإلا ما تخلص أبداً (الصورة
   ما تطلع بيها) وتبقى تكمّل بنفس المكمّلات. اللي برّا القسم يبقى «طالع» أو «ما
   طالع» مثل ما هو، حتى الفئات (اللي تعرضه) ما ترجع تطلّعه قبل وكته.
   كل سؤال يرجع وياه seenKey، وseenCarry إذا انسحب «مكمّل». */
function pickFromTier(tier, topicName, pts, n, opts){
  tier = tier || [];
  opts = opts || {};
  const all = loadSeenCycles();
  const id = cycleId(topicName, pts);
  const keys = tier.map(q=> questionKey(topicName, pts, q));
  const inTier = k => keys.indexOf(k) >= 0;

  const c = all[id] || adoptRenamedCycle(all, id, pts, keys) || { s: [], n: [] };
  /* أسئلة انحذفت من البنك تطلع من الدورة، والسؤال الجديد يدخل «ما طالع» */
  let seen = c.s.filter(inTier), next = c.n.filter(inTier);
  /* كل أسئلة المستوى (أو قسم cycleAllow) طلعت ← الدورة خلصت. الجديدة تبدي
     بالمكمّلات (طلعت بآخر الدورة القديمة)؛ ولو المكمّلات هي كل المستوى، تبدي
     فاضية. اللي برّا القسم (keep) يبقى مثل ما چان */
  const cyc = opts.cycleAllow ? keys.filter((k, i) => opts.cycleAllow(tier[i])) : keys;
  if(cyc.length && cyc.every(k => seen.indexOf(k) >= 0)){
    const keep = seen.filter(k => cyc.indexOf(k) < 0);
    seen = keep.concat(next.filter(k => keep.indexOf(k) < 0)); next = [];
    if(cyc.every(k => seen.indexOf(k) >= 0)) seen = keep;
  }
  if(all[id] !== c || seen.length !== c.s.length || next.length !== c.n.length){
    all[id] = { s: seen, n: next };
    saveSeenCycles();
  }

  const exclude = opts.exclude || [];
  const usable = tier.map((_,i)=>i).filter(i =>
    exclude.indexOf(keys[i]) < 0 && (!opts.allow || opts.allow(tier[i])));
  const fresh = shuffled(usable.filter(i => seen.indexOf(keys[i]) < 0)).slice(0, n);
  /* الباقي من الدورة أقل من المطلوب (أو محجوز باللوح) — نكمّل من اللي
     طلعت: الأقدم ظهوراً أول (seen مرتّبة بوقت الظهور)، واللي انحسبت على
     الدورة الجاية بالآخر — حتى التكرار يكون أبعد ما يمكن */
  const rest = usable.filter(i => fresh.indexOf(i) < 0);
  const age = i => next.indexOf(keys[i]) >= 0 ? keys.length + next.indexOf(keys[i]) : seen.indexOf(keys[i]);
  const fillers = shuffled(rest).sort((x, y) => age(x) - age(y)).slice(0, n - fresh.length);
  return fresh.map(i=> Object.assign({}, tier[i], { seenKey: keys[i] }))
    .concat(fillers.map(i=> Object.assign({}, tier[i], { seenKey: keys[i], seenCarry: true })));
}
/* أسئلة الأغاني تشغّل مقطع ٣٠ ثانية من متجر آبل (iTunes Search API)
   على أندرويد والآيفون — قرار صاحب التطبيق (2026-10-15)، وهو عارف
   المخاطرة: شروط آبل للمقاطع تمنع استخدامها «كقيمة ترفيهية مستقلة» عن
   الترويج للبيع. لو آبل رفضت أو صار اعتراض:
   SONG_CLIPS_ENABLED = false يطفّي المقاطع على كل المنصات بضربة وحدة،
   وسؤال الأغنية يتحوّل لنص «منو يغني «…»؟» (songQuestionToText). */
const SONG_CLIPS_ENABLED = true;

function songClipsAllowed(){
  return SONG_CLIPS_ENABLED;
}

function songQuestionToText(q){
  if(q.mediaType !== 'song') return q;
  const dash = String(q.answer || '').lastIndexOf(' - ');
  if(dash < 0) return q;                       // صيغة غير متوقعة — نتركه
  const title  = q.answer.slice(0, dash).trim();
  const artist = q.answer.slice(dash + 3).trim();
  if(!title || !artist) return q;
  return Object.assign({}, q, {
    text: 'منو يغني «' + title + '»؟',
    answer: artist,
    mediaType: null,                            // يلغي مشغّل المقطع
    image: null,
    /* الخيارات بالجدول «أغنية - مطرب» ولأغاني نفس المطرب غالباً، فبعد ما
       صار الجواب اسم المطرب تطلع الثلاثة نفس الاسم — ما تنفع */
    decoys: null
  });
}

function pickQuestionsForBankTopic(topicName){
  const bank = CATEGORY_DATA[topicName] || {};
  const counts = { 100:2, 200:2, 400:1, 600:1 };
  const noSongClips = !songClipsAllowed();
  const result = [];
  [100,200,400,600].forEach(pts=>{
    const picked = pickFromTier(bank[pts], topicName, pts, counts[pts]);
    picked.forEach(raw=>{
      const q = noSongClips ? songQuestionToText(raw) : raw;
      result.push({ id:nextId(), bankId:q.bankId, seenKey:raw.seenKey, seenCarry:!!raw.seenCarry, text:q.text, answer:q.answer, points:pts, image:q.image, mediaType:q.mediaType, credit:q.credit, clipStart:q.clipStart, clipSeconds:q.clipSeconds, decoys:q.decoys || null });
    });
  });
  return result;
}

/* ============================ SUPABASE (حسابات + إحصائيات) ============================ */
const SUPABASE_URL = "https://pajxormplmloivyankji.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBhanhvcm1wbG1sb2l2eWFua2ppIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjA0ODQ3OTksImV4cCI6MjA3NjA2MDc5OX0.eEPB_Gt5HywU9oGNXLpSNc4IA7CTTL7CX-EMKDE3yec";

let sb = null;
try{
  if(typeof supabase !== 'undefined'){
    sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
}catch(e){ console.warn('تعذّر تهيئة Supabase (لا يوجد اتصال بالإنترنت على الأغلب)', e); }

async function signUpWithEmail(email, password){
  if(!sb) throw new Error('لا يوجد اتصال بالإنترنت');
  const { error } = await sb.auth.signUp({ email, password });
  if(error) throw error;
}

async function signInWithEmail(email, password){
  if(!sb) throw new Error('لا يوجد اتصال بالإنترنت');
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if(error) throw error;
}

function signOutUser(){
  if(!sb) return;
  sb.auth.signOut();
}

/* حذف الحساب من داخل التطبيق — متطلب إلزامي بـ App Store (5.1.1(v)).
   الدالة بالسيرفر تمسح الملف الشخصي والفئات والأسئلة وسجل الكوينات
   وصف المصادقة نفسه. عملية نهائية ما ترجع. */
async function deleteMyAccount(){
  if(!sb) throw new Error('لا يوجد اتصال بالإنترنت');
  const { error } = await sb.rpc('delete_my_account');
  if(error) throw error;
  try{ await sb.auth.signOut(); }catch(e){ /* الحساب انمسح أصلاً */ }
  state.user = null;
}

async function loadOrCreateProfile(authUser){
  let { data } = await sb.from('tajammo_profiles').select('*').eq('id', authUser.id).single();
  if(!data){
    const fresh = {
      id: authUser.id,
      name: authUser.user_metadata?.full_name || authUser.user_metadata?.name || (authUser.email ? authUser.email.split('@')[0] : 'لاعب'),
      email: authUser.email || '',
      avatar_url: '',
      games_played: 0,
      total_points: 0
    };
    const { data: inserted, error: insertErr } = await sb.from('tajammo_profiles').insert(fresh).select().single();
    if(insertErr){
      console.warn('تعذّر إنشاء الملف الشخصي', insertErr);
      return { uid: authUser.id, name: fresh.name, photo: '', gamesPlayed: 0, totalPoints: 0, coins: 0, termsAcceptedAt: null, termsVersion: null };
    }
    data = inserted;
  }
  return {
    uid: authUser.id,
    name: data.name,
    photo: data.avatar_url,
    gamesPlayed: data.games_played,
    totalPoints: data.total_points,
    coins: data.coins || 0,
    avatar: data.equipped_avatar || null,     // من متجر الكوينز — شكل جاهز مو صورة
    frame: data.equipped_frame || null,
    theme: data.equipped_theme || null,
    title: data.equipped_title || null,
    fx: data.equipped_fx || null,
    termsAcceptedAt: data.terms_accepted_at || null,
    /* نسخة الشروط اللي وافق عليها ('1.0' / '1.1'...) — «اسم الأصدقاء» يحتاج آخر
       نسخة (needsTermsUpdate بـcustom-topics.js) */
    termsVersion: typeof data.terms_accepted_version === 'string' ? data.terms_accepted_version : null,
    // المبارزة: تنحسب بالسيرفر بس (tajammo_record_duel)
    duelGames: data.duel_games || 0,
    duelWins: data.duel_wins || 0,
    duelBest: data.duel_best || 0
  };
}

/* الإحصائيات والكوينات تنحسب بالسيرفر مو هنا.
   عمود coins ممنوع تعديله من المتصفح — لو كان مسموح، أي لاعب يفتح
   أدوات المطور ويحط لنفسه رصيد بلا حدود. الدالة تحدد كم يستحق،
   وتفرض سقف للّعبة الوحدة وسقف لليوم. */
async function recordGameResult(totalPoints){
  if(!sb || !state.user) return null;
  try{
    const { data, error } = await sb.rpc('award_game_coins', { p_total_points: totalPoints });
    if(error) throw error;
    state.user.gamesPlayed = (state.user.gamesPlayed||0) + 1;
    state.user.totalPoints = (state.user.totalPoints||0) + totalPoints;
    if(data && typeof data.coins === 'number') state.user.coins = data.coins;
    return data;                      // { earned, coins, reason }
  } catch(e){
    console.warn('تعذّر حفظ الإحصائيات', e);
    return null;
  }
}

/* ============================ دوال المبارزة والأصدقاء ============================
   غلاف رفيع لـ sb.rpc: يرجّع البيانات، أو يرمي خطأ بيه code — رمز قصير من
   السيرفر (SIGNIN_REQUIRED، TOO_SOON...)، أو OFFLINE إذا ماكو اتصال، أو
   NETWORK لأي شي ثاني. كل شاشة تترجم الرمز لرسالة تناسبها. */
const TAJAMMO_RPC_CODES = ['SIGNIN_REQUIRED', 'BAD_INPUT', 'BAD_PROOF', 'TOO_SOON', 'SLOT_TAKEN', 'NOT_IN_GAME',
                           'NOT_READY', 'UNAVAILABLE', 'TOO_MANY', 'NOT_FOUND',
                           /* «اسم الأصدقاء» (tajammo_set_friend_name، والطلب/القبول بلا اسم) */
                           'NAME_REQUIRED', 'NAME_LENGTH', 'NAME_CHARS', 'NAME_CONTACT', 'NAME_OFFENSIVE', 'NAME_LOCKED',
                           /* السيرفر ما عنده موافقتي على الشروط (tajammo_set_friend_name) */
                           'TERMS_REQUIRED'];

function tajammoRpcCode(err){
  const m = String((err && (err.message || err.details || err.hint)) || err || '').toUpperCase();
  return TAJAMMO_RPC_CODES.find(c => m.indexOf(c) !== -1) || 'NETWORK';
}

async function tajammoRpc(name, params){
  if(!sb){ const e = new Error('OFFLINE'); e.code = 'OFFLINE'; throw e; }
  let res;
  try{ res = await sb.rpc(name, params || {}); }
  catch(e){ const err = new Error(String(e && e.message || e)); err.code = tajammoRpcCode(e); throw err; }
  if(res && res.error){
    const err = new Error(String(res.error.message || 'RPC_ERROR'));
    err.code = tajammoRpcCode(res.error);
    throw err;
  }
  return res ? res.data : null;
}

/* ============================ ترتيب الفرق العام ============================ */
/* الفريق يتعرّف بـ«يوزر» فريد بالتطبيق كله (مثل sqour_basra)، والاسم يبقى
   حر ويتكرر. التسجيل اختياري ويصير بنهاية اللعبة.

   النقاط تنحسب بالسيرفر مو هنا: كل سؤال إله وزن = صعوبته الحقيقية
   (كم فريق جاوبه صح من كل اللي شافوه)، فسؤال قليل من يعرفه ينطي أكثر.
   لو انحسبت هنا، أي واحد يفتح أدوات المطور ويكتب لنفسه أي رقم. */
const TEAM_HANDLE_RE = /^[a-z0-9_ء-ي]{3,20}$/;

function normalizeTeamHandle(s){
  return String(s || '').trim().toLowerCase().replace(/^@+/, '');
}

function teamHandleError(handle){
  const h = normalizeTeamHandle(handle);
  if(!h) return 'اكتب يوزر الفريق';
  if(h.length < 3)  return 'اليوزر قصير — ٣ حروف على الأقل';
  if(h.length > 20) return 'اليوزر طويل — ٢٠ حرف كحد أعلى';
  if(!TEAM_HANDLE_RE.test(h)) return 'اليوزر يقبل حروف وأرقام و«_» بس، بلا مسافات';
  return '';
}

/* نتيجة اللعبة: لكل فريق يوزره وقائمة أسئلته.
   p_game_uid يمنع الحساب المكرر لو انرسلت نفس اللعبة مرتين. */
async function submitTeamResults(gameUid, teams){
  if(!sb) throw new Error('لا يوجد اتصال بالإنترنت');
  if(!state.user) throw new Error('لازم تسجل دخول حتى تدخل الترتيب');
  const { data, error } = await sb.rpc('submit_team_results', {
    p_game_uid: gameUid,
    p_teams: teams
  });
  if(error) throw error;
  return data;                         // { teams:[{handle,name,score,rank,gained,...}] }
}

async function fetchTeamLeaderboard(period, limit, handles){
  if(!sb) throw new Error('لا يوجد اتصال بالإنترنت');
  const { data, error } = await sb.rpc('team_leaderboard', {
    p_period: period === 'week' ? 'week' : 'all',
    p_limit: limit || 50,
    p_handles: handles && handles.length ? handles : null
  });
  if(error) throw error;
  return Array.isArray(data) ? data : [];
}

function translateTeamError(msg){
  const m = String(msg || '').toUpperCase();
  if(m.includes('AUTH_REQUIRED')) return 'لازم تسجل دخول حتى تدخل الترتيب.';
  if(m.includes('DAILY_LIMIT'))   return 'وصلت سقف الألعاب المسجّلة اليوم. جرب باچر.';
  if(m.includes('BANNED_TERM'))   return 'اسم الفريق أو اليوزر بيه كلمة غير مسموحة. غيّره وجرب مرة ثانية.';
  if(m.includes('BAD_TEAMS'))     return 'بيانات الفرق غير صالحة.';
  return 'تعذّر تسجيل النتيجة — تأكد من الإنترنت وجرب مرة ثانية.';
}
