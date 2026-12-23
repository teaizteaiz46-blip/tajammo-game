// بوت تجمّع 🤖 — يلعب «ضيف» بغرفة لاعب عشوائي، بنفس بروتوكول js/game-duel.js بالضبط (النسخة ١).
// اللاعب دايماً صاحب الغرفة (السيرفر يعطيه role = 'host')، والبوت يدخل ضيف ويعلن وجوده، وصاحب الغرفة
// يبدي أول ما الغرفة تتعبى (٢). بعدها: start ← q ← (ans منّا) ← reveal ... ← end.
//
// هذا الملف منطق صافي — القناة والساعة والعشوائي يجون من برّا (index.ts يربطها بـsupabase-js وDeno؛
// الفحص يربطها بنسخ وهمية). ما يعرف شي عن اللاعب غير مفتاحه بالغرفة ونقاطه — وما يحفظ شي.
//
// ⚠️ اللي يقرره البوت عن نفسه للتطبيق:
//   - الوجود: {role:'guest', at, look:{}, n, sb:100, rdy} — **بلا acct** (ما يطلع زر صداقة)، **بلا sh**
//     (ماكو حفظ سكور)، **بلا look.rx** (زر ردود الفعل ما يطلع — ما نتفاعل ويّا برنامج)، **بلا adw**
//     (صاحب الغرفة ما ينتظر إعلان منّا).
//   - الاسم والوجه بالتطبيق «بوت تجمّع 🤖» — من opp: 'bot' بجواب السيرفر، مو من هنا (أي أحد يكدر يدز
//     على القناة، فالتطبيق ما يثق بالقناة بهاي).
//   - ولا رسالة غير اللي بالبروتوكول: ans، bye. ولا ردود فعل، ولا fr.

import { Q_COUNT, ROUND_MAX, answerDelayMs, correctIndex, maybeForgive, pickFor, planRound, points, safeBonus } from "./brain.js";

export const KEY_RE = /^[a-z]{1,8}-[a-z0-9]{1,24}$/;
export const TIME_CHOICES = Object.freeze([5, 10, 15, 20]);
// نفس أرقام js/game-duel.js
export const GRACE_MS = 1500;            // DUEL_GRACE_MS
export const REVEAL_MAX_MS = 4100;       // DUEL_REVEAL_MAX_MS
export const COUNTDOWN_MS = 3000;        // DUEL_COUNTDOWN
export const HOST_GRACE_MS = 8000;       // DUEL_HOST_GRACE_MS — صاحب الغرفة اختفى هالكثر = طلع
// مال البوت
export const NO_HOST_MS = 15000;         // ما شفنا صاحب الغرفة (أو ما بدت) خلال هالكثر من الدخول = نطلع
export const END_WAIT_MS = 15000;        // بالنهاية: إذا اللاعب ما ضغط «🔁 جولة ثانية» خلال هالكثر نطلع...
export const AD_WAIT_MS = 50000;         // ...بس إذا دا يشوف إعلان بين اللعبات (ad بوجوده) ننتظره لحد سقف الإعلان + ٥ ثواني
export const BYE_AFTER_MS = 1500;        // ضغط «جولة ثانية» وخلصت جولاتنا: نطلع بعد هالكثر
export const VOTE_MS = Object.freeze([1000, 3000]);   // نصوّت «جولة ثانية» بعد ١–٣ ثواني من ضغطته
export const HARD_STOP_MS = 380000;      // سقف اللعبة كلها (الدالة عمرها ٤٠٠ ثانية)
export const SLACK_MS = 8000;            // احتياط للجولة الجاية (نت، تأخير)

export function validSeconds(n) { return TIME_CHOICES.includes(n) ? n : 0; }

// أسوأ جولة بهذا الوقت: العد + ٧ × (السؤال + الفرصة + أطول كشف)
export function worstRoundMs(secs) {
  return COUNTDOWN_MS + Q_COUNT * (secs * 1000 + GRACE_MS + REVEAL_MAX_MS) + SLACK_MS;
}

// صمت صاحب الغرفة أكثر من هذا بنص اللعبة = انقطع (نفس duelSilenceMs)
export function silenceMs(secs) { return secs * 1000 + GRACE_MS + REVEAL_MAX_MS + 5000; }

function randomKey(rand) {
  const abc = "abcdefghijklmnopqrstuvwxyz0123456789";
  let s = "";
  for (let i = 0; i < 12; i++) s += abc[Math.floor(rand() * abc.length) % abc.length];
  return "guest-" + s;
}

function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }

/*
 * opts:
 *   channel: { send(event, payload) → Promise, track(meta) → Promise, untrack() → Promise, presence() → {key: metas[]} }
 *   secs: وقت السؤال من السيرفر (5/10/15/20)
 *   rematchMax: كم «جولة ثانية» نقبل (من tajammo_bot_settings)
 *   rand, now, setTimer(fn, ms) → id, clearTimer(id)
 *   onDone({outcome, rounds, right, winner}) — مرة وحدة بس
 *   hardStopMs (اختياري — للفحص)
 */
export function createBot(opts) {
  const { channel, rand, now, setTimer, clearTimer, onDone } = opts;
  const rematchMax = Number.isInteger(opts.rematchMax) ? Math.max(0, Math.min(3, opts.rematchMax)) : 0;
  const hardStop = Number.isFinite(opts.hardStopMs) ? opts.hardStopMs : HARD_STOP_MS;
  const t0 = now();
  const me = randomKey(rand);

  const s = {
    phase: "joining",       // joining | waiting | playing | end | done
    secs: validSeconds(opts.secs) || 20,
    round: 0,               // رقم الجولة من صاحب الغرفة
    rounds: 0,              // كم جولة خلصت (end)
    hostKey: "",
    hostSeen: false,
    hostMissingAt: 0,
    c: [],                  // مكان الجواب الصح لكل سؤال
    wrong: [],              // خطة الغلط
    answered: new Set(),    // أسئلة هاي الجولة اللي جاوبناها (أو مجدولة)
    cur: -1,                // آخر سؤال انطرح (q) بهاي الجولة
    revealed: new Set(),
    right: 0,               // صح بهاي الجولة (من الكشف)
    lastRight: null,
    winner: null,
    bonus: 50,
    scores: {},
    rdy: 0,
    voted: 0,               // آخر جولة صوّتنا بيها
    rematches: 0,
    hostInAd: false,
    n: 0,
    leaving: false,
  };
  const timers = { main: null, watch: null, host: null, end: null, vote: null, hard: null, ans: new Map() };

  function later(name, ms, fn) {
    if (timers[name]) clearTimer(timers[name]);
    timers[name] = setTimer(() => { timers[name] = null; fn(); }, Math.max(0, ms));
  }
  function cancel(name) {
    if (timers[name]) { clearTimer(timers[name]); timers[name] = null; }
  }
  function cancelAnswers() {
    for (const id of timers.ans.values()) clearTimer(id);
    timers.ans.clear();
  }
  function cancelAll() {
    for (const k of ["main", "watch", "host", "end", "vote", "hard"]) cancel(k);
    cancelAnswers();
  }

  function send(event, payload) {
    if (s.phase === "done") return;
    try {
      Promise.resolve(channel.send(event, Object.assign({ round: s.round }, payload))).catch(() => {});
    } catch { /* القناة انسدت — ما يهم */ }
  }
  function track() {
    s.n++;
    const meta = { role: "guest", at: t0, look: {}, n: s.n, sb: 100, rdy: s.rdy };
    try { Promise.resolve(channel.track(meta)).catch(() => {}); } catch { /* */ }
  }

  function outcomeNow(fallback) { return s.rounds > 0 ? "played" : fallback; }

  // نطلع: bye (إذا صاحب الغرفة بعده موجود يعرف إننا طلعنا بقصد)، ونسد كلشي، وonDone مرة وحدة
  function finish(outcome, sayBye = true) {
    if (s.phase === "done") return;
    if (sayBye) send("bye", { from: me });
    cancelAll();
    s.phase = "done";
    try { Promise.resolve(channel.untrack()).catch(() => {}); } catch { /* */ }
    try {
      onDone({ outcome, rounds: Math.min(4, s.rounds), right: s.lastRight, winner: s.winner });
    } catch { /* */ }
  }

  // صاحب الغرفة سكت هواية بنص اللعبة (كل رسالة منه تصفّر)
  function watch() {
    if (s.phase !== "playing") { cancel("watch"); return; }
    later("watch", silenceMs(s.secs), () => finish(outcomeNow("left"), false));
  }

  function fromHost(p) { return isObj(p) && Number.isInteger(p.round); }

  // ── roster: قائمة اللاعبين (قبل البداية وبعد ما أحد يطلع) ──
  function onRoster(p) {
    if (!fromHost(p) || !Array.isArray(p.players)) return;
    const players = p.players.filter((x) => isObj(x) && typeof x.key === "string" && KEY_RE.test(x.key));
    const host = players.find((x) => parseInt(x.slot, 10) === 1);
    if (host && !s.hostKey) s.hostKey = host.key;
    const secs = validSeconds(p.seconds);
    if (secs && s.phase !== "playing") s.secs = secs;
    if (s.phase === "joining" && players.some((x) => x.key === me)) {
      s.phase = "waiting";
      s.hostSeen = s.hostSeen || !!host;
    }
  }

  // ── start: جولة جديدة ──
  function onStart(p) {
    if (!fromHost(p) || !Array.isArray(p.players) || !Array.isArray(p.qs)) return;
    if (s.phase === "done") return;
    const players = p.players.filter((x) => isObj(x) && typeof x.key === "string" && KEY_RE.test(x.key));
    if (!players.some((x) => x.key === me)) { finish(outcomeNow("left")); return; }   // بدت بلانا
    const host = players.find((x) => parseInt(x.slot, 10) === 1);
    if (host) s.hostKey = host.key;
    const qs = p.qs.slice(0, Q_COUNT);
    if (!qs.length) return;
    cancel("end"); cancel("vote"); cancel("main");
    cancelAnswers();
    s.round = p.round;
    s.secs = validSeconds(p.seconds) || s.secs;
    s.bonus = safeBonus(p.bonus);
    s.c = qs.map((q) => correctIndex(isObj(q) ? q.order : null));
    s.wrong = planRound(rand, qs.length);
    s.answered = new Set();
    s.cur = -1;
    s.revealed = new Set();
    s.right = 0;
    s.scores = {};
    s.rdy = 0;
    s.phase = "playing";
    s.hostSeen = true;
    track();                // rdy يرجع ٠ (الصوت إله الجولة اللي فاتت بس)
    watch();
  }

  // ── q: سؤال ──
  function onQuestion(p) {
    if (!fromHost(p) || s.phase === "done") return;
    if (p.round > s.round && s.phase !== "playing") { finish(outcomeNow("left")); return; }   // فاتتنا البداية
    if (s.phase !== "playing" || p.round !== s.round) return;
    const i = p.i;
    if (!Number.isInteger(i) || i < 0 || i >= s.c.length || s.answered.has(i)) return;
    s.answered.add(i);
    s.cur = Math.max(s.cur, i);
    watch();
    const qMs = s.secs * 1000;
    const right = !s.wrong[i];
    const ms = answerDelayMs(qMs, right, rand);
    const round = s.round;
    const id = setTimer(() => {
      timers.ans.delete(i);
      if (s.phase !== "playing" || s.round !== round || s.revealed.has(i)) return;
      const c = s.c[i];
      const pick = pickFor(c, right, rand);       // c معروف = الاختيار يطابق الخطة بالضبط
      const pts = points(c >= 0 && pick === c, ms, qMs, s.bonus);
      send("ans", { i, from: me, pick, pts, ms });
    }, ms);
    timers.ans.set(i, id);
  }

  // ── reveal: الكشف ──
  function onReveal(p) {
    if (!fromHost(p) || s.phase !== "playing" || p.round !== s.round) return;
    const i = p.i;
    // بس سؤال انطرح (كشف لسؤال جاي = مزوّر — وإلا يمنع جوابنا عليه)
    if (!Number.isInteger(i) || i < 0 || i > s.cur || i >= s.c.length || s.revealed.has(i)) return;
    s.revealed.add(i);
    const pending = timers.ans.get(i);
    if (pending) { clearTimer(pending); timers.ans.delete(i); }
    const picks = isObj(p.picks) ? p.picks : {};
    const mine = isObj(picks[me]) ? parseInt(picks[me].pick, 10) : -1;
    if (s.c[i] >= 0 && mine === s.c[i]) s.right++;
    readScores(p.scores);
    // اللاعب متقدم؟ نخفف (بس السؤال الجاي — ولا مرة نزيد غلط فوق الخطة)
    maybeForgive(s.wrong, i + 1, lead(), rand);
    watch();
  }

  function readScores(obj) {
    if (!isObj(obj)) return;
    for (const k of [me, s.hostKey]) {
      if (!k) continue;
      const v = Number(obj[k]);
      if (Number.isFinite(v)) s.scores[k] = Math.max(0, Math.min(ROUND_MAX, Math.round(v)));
    }
  }
  function lead() { return (s.scores[s.hostKey] || 0) - (s.scores[me] || 0); }

  // ── end: الجولة خلصت ──
  function onEnd(p) {
    if (!fromHost(p) || p.round !== s.round || s.phase !== "playing") return;
    readScores(p.scores);
    s.phase = "end";
    s.rounds++;
    s.lastRight = Math.min(Q_COUNT, s.right);
    const d = lead();
    s.winner = d > 0 ? "player" : d < 0 ? "bot" : "tie";
    cancel("watch");
    cancelAnswers();
    // اللاعب ما ضغط «🔁 جولة ثانية» خلال ١٥ ثانية = نطلع (أطول إذا طلعله إعلان — checkVote)
    s.hostInAd = false;
    later("end", END_WAIT_MS, () => finish("played"));
    checkVote();
  }

  // بالنهاية: صاحب الغرفة صوّت (rdy = رقم الجولة) ← نصوّت بعده (إذا بقت إلنا جولات ووقت)، وإلا نطلع
  function checkVote() {
    if (s.phase !== "end" || timers.vote || s.voted === s.round) return;
    const host = hostMeta();
    if (!host) return;
    // يشوف إعلان: البطاقة مقفولة عنده (ما يكدر يضغط) — ننتظره، وبعد ما يخلص ١٥ ثانية من جديد
    if (host.ad !== s.hostInAd) {
      s.hostInAd = host.ad;
      later("end", host.ad ? AD_WAIT_MS : END_WAIT_MS, () => finish("played"));
    }
    if (host.rdy !== s.round) return;
    const left = hardStop - (now() - t0);
    if (s.rematches >= rematchMax || left < worstRoundMs(s.secs)) {
      later("vote", BYE_AFTER_MS, () => finish("played"));
      return;
    }
    const wait = VOTE_MS[0] + Math.floor(rand() * (VOTE_MS[1] - VOTE_MS[0]));
    later("vote", wait, () => {
      if (s.phase !== "end") return;
      s.voted = s.round;
      s.rematches++;
      s.rdy = s.round;
      track();
      // صاحب الغرفة يبدي هسه (duelRematchCheck). إذا ما بدت خلال مهلة النهاية نطلع
      later("end", END_WAIT_MS, () => finish("played"));
    });
  }

  // ── الوجود ──
  function hostMeta() {
    let st;
    try { st = channel.presence(); } catch { return null; }
    if (!isObj(st)) return null;
    let best = null;
    for (const k of Object.keys(st)) {
      if (k === me || !KEY_RE.test(k)) continue;
      const metas = Array.isArray(st[k]) ? st[k] : [];
      const m = metas.reduce((b, x) => (isObj(x) && (Number(x.n) || 0) > (Number(b && b.n) || 0)) ? x : b,
                             isObj(metas[0]) ? metas[0] : null);
      if (!m || m.role !== "host") continue;
      if (s.hostKey && k !== s.hostKey) continue;
      best = { key: k, rdy: Number.isInteger(m.rdy) && m.rdy >= 0 ? m.rdy : -1, ad: m.ad === 1 };
      break;
    }
    return best;
  }

  function onPresence() {
    if (s.phase === "done") return;
    const host = hostMeta();
    if (host) {
      if (!s.hostKey) s.hostKey = host.key;
      s.hostSeen = true;
      s.hostMissingAt = 0;
      cancel("host");
      checkVote();
      return;
    }
    if (!s.hostSeen) return;                 // بعده ما شفناه — مهلة «ما إجه» (NO_HOST_MS) هي اللي تقرر
    if (!s.hostMissingAt) {
      s.hostMissingAt = now();
      later("host", HOST_GRACE_MS, () => finish(outcomeNow("left"), false));
    }
  }

  function onBye(p) {
    if (!isObj(p) || typeof p.from !== "string" || !s.hostKey || p.from !== s.hostKey) return;
    finish(outcomeNow("left"), false);
  }

  function onFull(p) {
    if (!isObj(p) || p.to !== me) return;
    finish(outcomeNow("left"), false);
  }

  return {
    key: me,
    state: s,
    // القناة انفتحت: نعلن وجودنا. وإذا ما بدت اللعبة خلال ١٥ ثانية (صاحب الغرفة ما إجه) نطلع
    start() {
      if (s.phase !== "joining") return;
      track();
      later("main", NO_HOST_MS, () => { if (s.phase === "joining" || s.phase === "waiting") finish(s.hostSeen ? "left" : "no_host", s.hostSeen); });
      later("hard", hardStop - (now() - t0), () => finish(outcomeNow("left")));   // من بداية الدالة
    },
    // القناة ما انفتحت / انسدت
    fail(outcome = "error") { finish(outcomeNow(outcome), false); },
    // رجع الاتصال بعد انقطاع: نعلن وجودنا من جديد (نفس rdy)
    retrack() { if (s.phase !== "done" && s.n > 0) track(); },
    onBroadcast(event, payload) {
      if (s.phase === "done") return;
      try {
        switch (event) {
          case "roster": onRoster(payload); break;
          case "start": onStart(payload); break;
          case "q": onQuestion(payload); break;
          case "reveal": onReveal(payload); break;
          case "end": onEnd(payload); break;
          case "full": onFull(payload); break;
          case "bye": onBye(payload); break;
          default: break;          // ans (من غيرنا)، fr، rx — ما تخصنا
        }
      } catch {
        finish(outcomeNow("error"));
      }
    },
    onPresence() {
      try { onPresence(); } catch { finish(outcomeNow("error")); }
    },
    get done() { return s.phase === "done"; },
  };
}
