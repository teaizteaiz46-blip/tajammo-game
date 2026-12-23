// فحص «بوت تجمّع 🤖» (tajammo-duel-bot) — يشتغل بـ node عادي (v22.18+، يقرا .mts بلا أدوات):
//   node docs/duel-bot-design/test/bot.test.mjs        (أو: npm run test:bot)
// (أ) brain.js: كم يغلط (٢–٣ من ٧ بالمعدل)، وين، يخفف لمن اللاعب قدّام، الأوقات، النقاط (سقف ١٤٠٠)
// (ب) proto.js ضد «صاحب غرفة» وهمي يقلّد js/game-duel.js (ساعة وهمية — ألعاب كاملة بأجزاء من الثانية):
//     الدخول، الوجود، الأجوبة، الكشف، النهاية، «جولة ثانية» مرة وحدة، الطلعات، الرسائل الخربانة
// (ج) index.ts بـDeno وfetch وsupabase-js مزيّفين: المدخلات، take/done، القناة، الـlogs بلا أسرار
// (د) الملفات: bot-test.sql محدّث، bot-rollback.sql يشيل كلشي bot.sql يسويه، config.toml

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.join(HERE, "..");
const FN_DIR = path.join(DIR, "tajammo-duel-bot");

// نسخة مؤقتة بـ{"type":"module"} حتى node يقراها ESM بلا تحذير. index.ts ← index.mts ويستورد
// supabase-js مزيّف (نفس اسم الدالة createClient)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tajammo-bot-"));
fs.writeFileSync(path.join(tmp, "package.json"), '{"type":"module"}');
for (const f of ["brain.js", "proto.js"]) fs.copyFileSync(path.join(FN_DIR, f), path.join(tmp, f));
const indexSrc = fs.readFileSync(path.join(FN_DIR, "index.ts"), "utf8");
const IMPORT_LINE = 'import { createClient } from "npm:@supabase/supabase-js@2.120.1";';
if (!indexSrc.includes(IMPORT_LINE)) throw new Error("index.ts: سطر استيراد supabase-js تغيّر — حدّث الفحص");
fs.writeFileSync(path.join(tmp, "index.mts"), indexSrc.replace(IMPORT_LINE, 'import { createClient } from "./fake-supabase.mjs";'));
fs.writeFileSync(path.join(tmp, "fake-supabase.mjs"),
  "export function createClient(...a){ return globalThis.__fakeCreateClient(...a); }\n");

const B = await import(pathToFileURL(path.join(tmp, "brain.js")).href);
const P = await import(pathToFileURL(path.join(tmp, "proto.js")).href);

let pass = 0, fail = 0;
const failures = [];
async function step(name, fn) {
  try {
    await fn();
    pass++;
    console.log("  ✓ " + name);
  } catch (e) {
    fail++;
    failures.push(name);
    console.log("  ✗ " + name + "\n      " + (e && e.stack ? e.stack.split("\n").slice(0, 4).join("\n      ") : e));
  }
}
function ok(c, msg) { if (!c) throw new Error(msg || "assert"); }
function eq(a, b, msg) { if (a !== b) throw new Error((msg || "eq") + ": " + JSON.stringify(a) + " ≠ " + JSON.stringify(b)); }

// عشوائي ثابت (mulberry32) — نفس النتائج كل مرة
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
const median = (xs) => { const s = xs.slice().sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

// ═══════════════════════════════ (أ) brain.js ═══════════════════════════════
console.log("brain.js");

await step("كم يغلط بالجولة: ١–٤، المعدل ٢٫٣٥ (٢–٣ من ٧)", () => {
  const r = seeded(1), xs = [];
  for (let n = 0; n < 100000; n++) xs.push(B.rollWrongCount(r));
  ok(xs.every((x) => x >= 1 && x <= 4), "برّا ١–٤");
  const m = mean(xs);
  ok(m > 2.3 && m < 2.4, "المعدل " + m);
  const share = (k) => xs.filter((x) => x === k).length / xs.length;
  ok(Math.abs(share(1) - 0.15) < 0.01 && Math.abs(share(2) - 0.45) < 0.01 &&
     Math.abs(share(3) - 0.30) < 0.01 && Math.abs(share(4) - 0.10) < 0.01, "التوزيع");
});

await step("وين يغلط: بالضبط k أسئلة، والأصعب (٤٠٠) أكثر من السهل (١٠٠)", () => {
  const r = seeded(2), per = new Array(7).fill(0);
  let total = 0;
  for (let n = 0; n < 50000; n++) {
    const w = B.planRound(r);
    eq(w.length, 7);
    const k = w.filter(Boolean).length;
    ok(k >= 1 && k <= 4, "k = " + k);
    total += k;
    w.forEach((x, i) => { if (x) per[i]++; });
  }
  ok(per[5] > per[2] * 1.2 && per[2] > per[0] * 1.3, "الأوزان: " + per.join(","));
  ok(Math.abs(total / 50000 - 2.35) < 0.03, "المعدل " + total / 50000);
  const few = B.planRound(r, 3);
  eq(few.length, 3);
  ok(few.filter(Boolean).length <= 3, "جولة بـ٣ أسئلة");
});

await step("اللاعب قدّام ← يغلط أقل (وأقل بعد إذا الفرق كبير)؛ ولا مرة يزيد غلط", () => {
  const sim = (lead, seed) => {
    const r = seeded(seed), xs = [];
    for (let n = 0; n < 30000; n++) {
      const w = B.planRound(r), before = w.slice();
      for (let i = 1; i < 7; i++) B.maybeForgive(w, i, lead, r);
      w.forEach((x, i) => { if (x && !before[i]) throw new Error("زاد غلط"); });
      xs.push(w.filter(Boolean).length);
    }
    return mean(xs);
  };
  const even = sim(0, 3), ahead = sim(100, 3), far = sim(300, 3), behind = sim(-200, 3);
  ok(Math.abs(even - 2.35) < 0.05, "متعادلين " + even);
  ok(Math.abs(behind - 2.35) < 0.05, "البوت قدّام ما يتغيّر " + behind);
  ok(ahead < 1.6 && ahead > 1.0, "اللاعب قدّام " + ahead);
  ok(far < ahead && far > 0.6, "قدّام بهواية " + far);
  const w = [false, true, true];
  ok(!B.maybeForgive(w, 0, 500, () => 0) && !w[0], "سؤال مو مخطط غلط");
  ok(!B.maybeForgive(w, 5, 500, () => 0) && !B.maybeForgive(w, -1, 500, () => 0) && !B.maybeForgive(null, 1, 500, () => 0), "حدود");
  ok(!B.maybeForgive(w, 1, NaN, () => 0) && w[1], "lead مو رقم");
});

await step("الأوقات: دايماً بين ١٫٥ ثانية وقبل النهاية بـ٠٫٧ ث (أو ٨٪)، الصح أسرع، أحياناً سريع", () => {
  for (const secs of [5, 10, 15, 20]) {
    const q = secs * 1000, r = seeded(secs);
    const [lo, hi] = B.delayBounds(q);
    eq(hi, q - Math.max(700, Math.round(0.08 * q)), "hi " + secs);
    eq(lo, Math.min(1500, hi), "lo " + secs);
    const right = [], wrong = [];
    for (let n = 0; n < 20000; n++) { right.push(B.answerDelayMs(q, true, r)); wrong.push(B.answerDelayMs(q, false, r)); }
    for (const x of right.concat(wrong)) ok(Number.isInteger(x) && x >= lo && x <= hi && x < q, secs + " ث: " + x);
    const mr = median(right) / q, mw = median(wrong) / q;
    ok(mr > 0.28 && mr < 0.38, secs + " ث: وسيط الصح " + mr);
    ok(mw > mr + 0.05, secs + " ث: الغلط أبطأ " + mw);
    // مو كلها نفس الرقم — يتغيّر مثل إنسان
    ok(new Set(right.slice(0, 200)).size > 100, "ما يتغيّر");
  }
});

await step("النقاط: نفس حساب التطبيق (duelPtsFor)، الصح ١٠٠–٢٠٠، الغلط ٠، الجولة ≤ ١٤٠٠", () => {
  eq(B.points(true, 0, 20000, 100), 200);
  eq(B.points(true, 20000, 20000, 100), 100);
  eq(B.points(true, 10000, 20000, 100), 150);
  eq(B.points(true, 5000, 20000, 50), 100 + Math.round(50 * 15000 / 20000));
  eq(B.points(false, 0, 20000, 100), 0);
  eq(B.points(true, -5, 10000, 100), 200, "ms سالب");
  eq(B.points(true, 99999, 10000, 100), 100, "ms فوق الوقت");
  eq(B.points(true, 0, 10000, 999), 150, "زيادة غريبة = ٥٠");
  eq(B.ROUND_MAX, 1400);
  const r = seeded(9);
  for (let n = 0; n < 5000; n++) {
    let sum = 0;
    for (let i = 0; i < 7; i++) {
      const q = 5000, right = r() < 0.7, ms = B.answerDelayMs(q, right, r), pts = B.points(right, ms, q, 100);
      ok(pts === 0 || (pts >= 100 && pts <= 200), "pts " + pts);
      sum += pts;
    }
    ok(sum <= 1400, "مجموع " + sum);
  }
});

await step("الجواب الصح من order، والاختيار", () => {
  eq(B.correctIndex([3, -1, 7]), 1);
  eq(B.correctIndex([-1, 0, 1]), 0);
  for (const bad of [null, "x", [1, 2], [1, 2, 3], [-1, -1, 2], [-1, 2, 2], [-1, "1", 2], [-1, 1.5, 2], [-1, 1, 5000], {}])
    eq(B.correctIndex(bad), -1, JSON.stringify(bad));
  const r = seeded(4);
  for (let n = 0; n < 1000; n++) {
    const c = n % 3;
    eq(B.pickFor(c, true, r), c);
    const w = B.pickFor(c, false, r);
    ok(w !== c && w >= 0 && w <= 2, "غلط " + w);
    const any = B.pickFor(-1, true, r);
    ok(any >= 0 && any <= 2, "بلا c " + any);
  }
  eq(B.safeBonus(100), 100); eq(B.safeBonus(50), 50); eq(B.safeBonus("100"), 50); eq(B.safeBonus(undefined), 50);
});

await step("brain.js وproto.js صافيين: بلا شبكة ولا Deno ولا ساعة", () => {
  for (const f of ["brain.js", "proto.js"]) {
    const src = fs.readFileSync(path.join(FN_DIR, f), "utf8");
    ok(!/\bDeno\.|\bfetch\(|\brequire\(|\bprocess\.|\bDate\.now|\bMath\.random|\bsetTimeout|\bsetInterval/.test(src), f + " يستخدم شي من برّا");
  }
});

// ═══════════════════════════════ (ب) proto.js ضد صاحب غرفة وهمي ═══════════════════════════════
console.log("proto.js");

function makeClock() {
  let t = 0, seq = 0;
  const q = [];
  return {
    now: () => t,
    set: (fn, ms) => { const id = ++seq; q.push({ id, at: t + Math.max(0, ms | 0), fn }); return id; },
    clear: (id) => { const i = q.findIndex((x) => x.id === id); if (i >= 0) q.splice(i, 1); },
    run(until) {
      for (;;) {
        q.sort((a, b) => a.at - b.at || a.id - b.id);
        const x = q[0];
        if (!x || x.at > until) break;
        q.shift();
        t = x.at;
        x.fn();
      }
      t = Math.max(t, until);
    },
    get t() { return t; },
  };
}

const KEY_RE = /^[a-z]{1,8}-[a-z0-9]{1,24}$/;
const LAT = 60;              // تأخير الشبكة بكل اتجاه

/*
 * صاحب غرفة وهمي — نفس منطق js/game-duel.js (duelHostOnPresence، duelStartRound، duelHostAsk، duelHostRecord،
 * duelHostTryReveal، duelRematchCheck/duelAgain، duelOnBye) للحالة اللي تخص البوت: غرفة عشوائية، ٢ لاعبين.
 * play(i) ← {ms, right} (اللاعب يجاوب) أو null (ما يجاوب). onEnd(room) ← يقرر يضغط «جولة ثانية» أو لا.
 */
function makeRoom(o = {}) {
  const clock = makeClock();
  const rand = seeded(o.seed ?? 7);
  const secs = o.secs ?? 10;
  const qMs = secs * 1000;
  const presence = {};
  const log = { botSent: [], hostSent: [], tracks: [], answers: [], late: [], done: null, ends: [], reveals: [] };
  const host = {
    key: "host-a1b2c3", phase: "waiting", round: 0, players: [{ key: "host-a1b2c3", slot: 1, look: {}, acct: false }],
    scores: {}, answers: {}, i: -1, qs: [],
    bonus: 50, rdy: 0, gone: {}, n: 0, ad: false, timers: [], present: o.hostPresent !== false,
  };
  let bot = null;

  const hostTrack = () => {
    if (!host.present) return;
    host.n++;
    const meta = { role: "host", at: 1, look: { rx: 1 }, n: host.n, adw: 1, sb: 100, rdy: host.rdy };
    if (host.ad) meta.ad = 1;
    presence[host.key] = [meta];
    clock.set(() => bot && bot.onPresence(), LAT);
  };
  const hostSend = (event, payload) => {
    const msg = Object.assign({ round: host.round }, payload);
    log.hostSent.push({ event, payload: msg, t: clock.t });
    if (o.dropHostMsgs && o.dropHostMsgs(event, msg, clock.t)) return;
    const copy = JSON.parse(JSON.stringify(msg));
    clock.set(() => bot && bot.onBroadcast(event, copy), LAT);
  };
  const later = (ms, fn) => { host.timers.push(clock.set(fn, ms)); };
  const clearHost = () => { host.timers.forEach((id) => clock.clear(id)); host.timers = []; };
  const guests = () => Object.keys(presence).filter((k) => k !== host.key && presence[k][0] && presence[k][0].role === "guest");
  const botMeta = () => { const g = guests()[0]; return g ? presence[g][0] : null; };

  function hostOnPresence() {
    if (!host.present || host.phase === "left") return;
    if (host.phase === "waiting") {
      for (const g of guests()) {
        if (!host.players.some((p) => p.key === g)) {
          if (host.players.length < 2) host.players.push({ key: g, slot: host.players.length + 1, look: {}, acct: false });
          else hostSend("full", { to: g, reason: "full" });
        }
      }
      hostSend("roster", { players: host.players, capacity: 2, seconds: secs, gone: [] });
      if (host.players.length >= 2) startRound();
      return;
    }
    if (host.phase === "end") checkVotes();
  }
  function startRound() {
    clearHost();
    host.round++;
    host.phase = "countdown";
    host.answers = {};
    host.scores = {};
    host.players.forEach((p) => { host.scores[p.key] = 0; });
    host.rdy = 0;
    const bm = botMeta();
    host.bonus = bm && bm.sb === 100 ? 100 : 50;
    host.qs = [];
    for (let i = 0; i < 7; i++) {
      const order = [-1, 10 + i, 20 + i];
      for (let k = 2; k > 0; k--) { const j = Math.floor(rand() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }
      host.qs.push({ id: 1000 + i, order, c: order.indexOf(-1) });
    }
    hostSend("start", { qs: host.qs.map((q) => ({ id: q.id, order: q.order })), section: "general", players: host.players,
                        capacity: 2, seconds: secs, gid: "g" + host.round + "abcdefghijklmnop", bonus: host.bonus });
    hostTrack();
    later(3000, () => ask(0));
  }
  function ask(i) {
    if (host.phase === "left") return;
    clearHost();
    host.phase = "question";
    host.i = i;
    host.askedAt = clock.t;
    hostSend("q", { i });
    const a = o.play ? o.play(i, host) : { ms: 3000, right: true };
    if (a) later(a.ms, () => record(i, host.key, a.right ? host.qs[i].c : (host.qs[i].c + 1) % 3,
                                     a.right ? 100 + Math.round(host.bonus * (qMs - a.ms) / qMs) : 0, a.ms));
    later(qMs + 1500, () => tryReveal(i, true));
  }
  function record(i, key, pick, pts, ms) {
    if (i !== host.i || host.phase !== "question") return;
    if (!host.players.some((p) => p.key === key) || host.gone[key]) return;
    host.answers[i] = host.answers[i] || {};
    if (host.answers[i][key]) return;
    const p = parseInt(pick, 10);
    const a = { pick: p >= 0 && p <= 2 ? p : -1, pts: Math.max(0, Math.min(100 + host.bonus, pts | 0)) };
    if (a.pick >= 0 && typeof ms === "number") a.ms = Math.round(Math.max(0, Math.min(qMs, ms)));
    host.answers[i][key] = a;
    tryReveal(i, false);
  }
  function tryReveal(i, timedOut) {
    if (host.i !== i || host.phase !== "question") return;
    const a = host.answers[i] || {};
    const active = host.players.filter((p) => !host.gone[p.key]);
    if (!timedOut && !active.every((p) => a[p.key])) return;
    const picks = {};
    active.forEach((p) => { picks[p.key] = a[p.key] || { pick: -1, pts: 0 }; });
    active.forEach((p) => { host.scores[p.key] += picks[p.key].pts; });
    host.phase = "reveal";
    log.reveals.push({ round: host.round, i, picks: JSON.parse(JSON.stringify(picks)), c: host.qs[i].c });
    hostSend("reveal", { i, picks, scores: host.scores, gone: Object.keys(host.gone) });
    later(2600, () => {
      if (i + 1 < host.qs.length) ask(i + 1);
      else {
        host.phase = "end";
        log.ends.push({ round: host.round, scores: Object.assign({}, host.scores) });
        hostSend("end", { scores: host.scores, gone: Object.keys(host.gone) });
        if (o.onEnd) o.onEnd(api);
      }
    });
  }
  function checkVotes() {
    if (host.phase !== "end" || host.rdy !== host.round) return;
    const bm = botMeta();
    if (!bm || host.gone[guests()[0]]) return;
    const rdy = Number.isInteger(bm.rdy) && bm.rdy >= 0 ? bm.rdy : -1;
    if (rdy === -1 || rdy === host.round) {
      host.players = host.players.filter((p) => !host.gone[p.key]);
      if (host.players.length >= 2) startRound();
    }
  }
  function onBotMsg(event, payload) {
    log.botSent.push({ event, payload, t: clock.t });
    if (!host.present) return;
    if (event === "ans") {
      if (payload.round !== host.round || payload.i !== host.i || host.phase !== "question") { log.late.push(payload); return; }
      log.answers.push({ round: host.round, i: payload.i, sinceAsk: clock.t - host.askedAt, payload });
      record(payload.i, payload.from, payload.pick, payload.pts, payload.ms);
    } else if (event === "bye") {
      if (host.phase === "waiting") return;
      host.gone[payload.from] = true;
      if (host.phase !== "end") { host.phase = "left"; clearHost(); }   // «كل اللاعبين طلعوا — الفوز إلك»
    }
  }

  const api = {
    clock, log, host, presence, secs,
    get bot() { return bot; },
    vote(delay = 0) { clock.set(() => { host.rdy = host.round; hostTrack(); checkVotes(); }, delay); },
    setAd(on) { host.ad = on; hostTrack(); },
    leave(withBye) {
      if (withBye) hostSend("bye", { from: host.key });
      host.present = false; delete presence[host.key]; clearHost(); host.phase = "left";
      clock.set(() => bot && bot.onPresence(), LAT);
    },
    hostSend, hostTrack,
  };

  bot = P.createBot({
    channel: {
      send: (event, payload) => {
        const copy = JSON.parse(JSON.stringify(payload));
        clock.set(() => onBotMsg(event, copy), LAT);
        return Promise.resolve("ok");
      },
      track: (meta) => {
        log.tracks.push(JSON.parse(JSON.stringify(meta)));
        presence[bot.key] = [JSON.parse(JSON.stringify(meta))];
        clock.set(() => { hostOnPresence(); bot.onPresence(); }, LAT);
        return Promise.resolve("ok");
      },
      untrack: () => { delete presence[bot.key]; clock.set(() => hostOnPresence(), LAT); return Promise.resolve("ok"); },
      presence: () => JSON.parse(JSON.stringify(presence)),
    },
    secs, rematchMax: o.rematchMax ?? 1, rand: seeded((o.seed ?? 7) * 31 + 1),
    now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    hardStopMs: o.hardStopMs,
    onDone: (r) => { if (log.done) throw new Error("onDone مرتين"); log.done = Object.assign({ t: clock.t }, r); },
  });
  // صاحب الغرفة موجود بالقناة قبل البوت (هو انطابق أول)
  hostTrack();
  clock.set(() => bot.start(), o.joinAfter ?? 300);
  return api;
}

const botRight = (room, round) => room.log.reveals.filter((r) => r.round === round && r.picks[room.bot.key] && r.picks[room.bot.key].pick === r.c).length;

await step("لعبة كاملة: يدخل ضيف بوجود نظيف، يجاوب ٧ مرات بالوقت، ويطلع بعد ١٥ ثانية من النهاية", () => {
  const room = makeRoom({ secs: 10 });
  room.clock.run(400000);
  const { log, bot } = room;
  ok(KEY_RE.test(bot.key) && bot.key.startsWith("guest-"), "المفتاح " + bot.key);
  const m = log.tracks[0];
  eq(Object.keys(m).sort().join(","), "at,look,n,rdy,role,sb", "مفاتيح الوجود");
  eq(m.role, "guest"); eq(m.sb, 100); eq(m.rdy, 0); eq(JSON.stringify(m.look), "{}");
  ok(log.tracks.every((x) => !("acct" in x) && !("sh" in x) && !("adw" in x) && !(x.look && "rx" in x.look)), "acct/sh/adw/rx");
  eq(log.answers.length, 7, "أجوبة");
  log.answers.forEach((a, i) => {
    eq(a.i, i);
    eq(Object.keys(a.payload).sort().join(","), "from,i,ms,pick,pts,round", "مفاتيح ans");
    eq(a.payload.from, bot.key);
    ok(a.payload.ms >= 1500 && a.payload.ms <= 10000 - 800, "ms " + a.payload.ms);
    ok(a.sinceAsk < 10000 + 1500, "وصل بعد الفرصة " + a.sinceAsk);
    ok([0, 1, 2].includes(a.payload.pick), "pick");
    const c = room.host.qs[i].c;
    eq(a.payload.pts, a.payload.pick === c ? 100 + Math.round(100 * (10000 - a.payload.ms) / 10000) : 0, "pts " + i);
  });
  eq(log.late.length, 0, "أجوبة متأخرة");
  eq(log.ends.length, 1);
  const bye = log.botSent.filter((x) => x.event === "bye");
  eq(bye.length, 1, "bye");
  eq(JSON.stringify(bye[0].payload), JSON.stringify({ round: 1, from: bot.key }));
  ok(log.done && log.done.outcome === "played" && log.done.rounds === 1, JSON.stringify(log.done));
  const endT = room.log.hostSent.find((x) => x.event === "end").t;
  ok(log.done.t - endT >= 15000 && log.done.t - endT < 15500, "طلع بعد " + (log.done.t - endT));
  eq(log.done.right, botRight(room, 1), "right");
  const s = log.ends[0].scores, d = s[room.host.key] - s[bot.key];
  eq(log.done.winner, d > 0 ? "player" : d < 0 ? "bot" : "tie", "winner");
  ok(log.botSent.every((x) => x.event === "ans" || x.event === "bye"), "رسائل غير ans/bye");
  ok(!("bye" in room.host.gone) && !room.presence[bot.key], "بقى بالوجود بعد ما طلع");
});

await step("«🔁 جولة ثانية»: يصوّت بعد ١–٣ ثواني من ضغطة اللاعب، يلعب، والمرة الثانية يطلع (rematch_max = ١)", () => {
  const room = makeRoom({ secs: 5, onEnd: (r) => r.vote(4000) });
  room.clock.run(400000);
  const { log } = room;
  eq(log.ends.length, 2, "جولات");
  eq(log.answers.length, 14);
  const votes = log.tracks.filter((x) => x.rdy > 0);
  eq(votes.length, 1, "صوّت مرة وحدة");
  eq(votes[0].rdy, 1);
  const end1 = log.hostSent.filter((x) => x.event === "end")[0].t;
  const start2 = log.hostSent.filter((x) => x.event === "start")[1].t;
  ok(start2 - end1 >= 4000 + 1000 && start2 - end1 <= 4000 + 3000 + 4 * LAT, "التصويت بعد " + (start2 - end1 - 4000));
  const end2 = log.hostSent.filter((x) => x.event === "end")[1].t;
  ok(log.done.outcome === "played" && log.done.rounds === 2, JSON.stringify(log.done));
  ok(log.done.t - end2 >= 4000 + 1500 && log.done.t - end2 < 4000 + 1500 + 4 * LAT, "bye بعد ضغطته الثانية " + (log.done.t - end2));
  eq(log.tracks.filter((x) => x.rdy === 0).length >= 2, true, "rdy يرجع ٠ ويّا الجولة الجديدة");
});

await step("rematch_max = ٠: اللاعب يضغط ← البوت يطلع بعد ١٫٥ ثانية بلا ما يصوّت", () => {
  const room = makeRoom({ secs: 5, rematchMax: 0, onEnd: (r) => r.vote(2000) });
  room.clock.run(400000);
  eq(room.log.ends.length, 1);
  eq(room.log.tracks.filter((x) => x.rdy > 0).length, 0);
  const end = room.log.hostSent.find((x) => x.event === "end").t;
  ok(room.log.done.t - end >= 3500 && room.log.done.t - end < 3500 + 4 * LAT, "بعد " + (room.log.done.t - end));
});

await step("ما بقى وقت لجولة ثانية (قريب من سقف ٣٨٠ ثانية) ← يطلع بدل ما يصوّت", () => {
  const room = makeRoom({ secs: 20, hardStopMs: 200000, onEnd: (r) => r.vote(1000), play: () => ({ ms: 19000, right: true }) });
  room.clock.run(400000);
  eq(room.log.ends.length, 1);
  eq(room.log.tracks.filter((x) => x.rdy > 0).length, 0, "صوّت");
  eq(room.log.done.outcome, "played");
});

await step("إعلان بين اللعبات عند اللاعب: البوت ينتظره، وبعده يصوّت", () => {
  const room = makeRoom({ secs: 5, onEnd: (r) => { r.setAd(true); r.clock.set(() => { r.setAd(false); r.vote(2000); }, 30000); } });
  room.clock.run(400000);
  eq(room.log.ends.length, 2, "ما لحك الجولة الثانية: " + JSON.stringify(room.log.done));
  ok(room.log.tracks.some((x) => x.rdy === 1), "ما صوّت");
});

await step("بلا إعلان: إذا اللاعب ما ضغط خلال ١٥ ثانية يطلع؛ ضغط بعدها = ولا شي", () => {
  const room = makeRoom({ secs: 5, onEnd: (r) => r.vote(20000) });
  room.clock.run(400000);
  eq(room.log.ends.length, 1);
  eq(room.log.tracks.filter((x) => x.rdy > 0).length, 0);
});

await step("صاحب الغرفة ما إجه ← no_host بعد ١٥ ثانية، وبلا أي رسالة", () => {
  const room = makeRoom({ hostPresent: false });
  room.clock.run(60000);
  ok(room.log.done && room.log.done.outcome === "no_host" && room.log.done.rounds === 0, JSON.stringify(room.log.done));
  ok(room.log.done.t >= 15300 && room.log.done.t < 15300 + 2 * LAT, "وقت " + room.log.done.t);
  eq(room.log.botSent.length, 0, "دز شي");
  eq(room.log.done.right, null); eq(room.log.done.winner, null);
});

await step("اللاعب اختفى بنص اللعبة (بلا bye) ← left بعد ٨ ثواني", () => {
  const room = makeRoom({ secs: 10 });
  room.clock.run(3300 + 3000 + 12000);   // بنص السؤال الثاني تقريباً
  ok(!room.log.done, "طلع قبل");
  const t = room.clock.t;
  room.leave(false);
  room.clock.run(t + 60000);
  ok(room.log.done && room.log.done.outcome === "left" && room.log.done.rounds === 0, JSON.stringify(room.log.done));
  ok(room.log.done.t - t >= 8000 && room.log.done.t - t < 8000 + 3 * LAT, "بعد " + (room.log.done.t - t));
  eq(room.log.botSent.filter((x) => x.event === "bye").length, 0, "bye لغرفة فاضية");
});

await step("اللاعب طلع بـbye ← left على طول؛ وبعد جولة ← played", () => {
  const room = makeRoom({ secs: 10 });
  room.clock.run(8000);
  const t = room.clock.t;
  room.leave(true);
  room.clock.run(t + 2000);
  ok(room.log.done && room.log.done.outcome === "left" && room.log.done.t - t <= 2 * LAT, JSON.stringify(room.log.done));
  const r2 = makeRoom({ secs: 5, onEnd: (r) => r.clock.set(() => r.leave(true), 3000) });
  r2.clock.run(400000);
  ok(r2.log.done.outcome === "played" && r2.log.done.rounds === 1, JSON.stringify(r2.log.done));
});

await step("صاحب الغرفة سكت (موجود بس ولا رسالة) ← البوت يطلع بعد صمت السؤال", () => {
  let cut = Infinity;
  const room = makeRoom({ secs: 5, dropHostMsgs: (ev, m, t) => t >= cut });
  room.clock.run(3300 + 3000 + 2000);
  cut = room.clock.t;
  room.clock.run(cut + 60000);
  ok(room.log.done && room.log.done.outcome === "left", JSON.stringify(room.log.done));
  const silent = P.silenceMs(5);
  ok(room.log.done.t - cut <= silent + 3 * LAT && room.log.done.t - cut >= silent - 3000, "بعد " + (room.log.done.t - cut));
});

await step("السقف (hardStop) بنص اللعبة ← bye ويطلع", () => {
  const room = makeRoom({ secs: 20, hardStopMs: 30000, play: () => null });
  room.clock.run(100000);
  ok(room.log.done && room.log.done.outcome === "left" && Math.abs(room.log.done.t - 30000) < 10, JSON.stringify(room.log.done));
  eq(room.log.botSent.filter((x) => x.event === "bye").length, 1);
});

await step("«full» إلنا ← يطلع؛ «full» لغيرنا ← ولا شي؛ بدت بلانا ← يطلع", () => {
  const room = makeRoom({ hostPresent: false });
  room.clock.run(500);
  room.host.present = true; room.hostTrack();
  room.hostSend("full", { to: "guest-other1", reason: "full" });
  room.clock.run(1000);
  ok(!room.log.done, "طلع على full لغيره");
  room.hostSend("full", { to: room.bot.key, reason: "started" });
  room.clock.run(2000);
  ok(room.log.done && room.log.done.outcome === "left", JSON.stringify(room.log.done));
  const r2 = makeRoom({ hostPresent: false });
  r2.clock.run(500);
  r2.hostSend("start", { qs: [{ id: 1, order: [-1, 1, 2] }], players: [{ key: "host-a1b2c3", slot: 1 }, { key: "guest-zzz", slot: 2 }], seconds: 10, bonus: 100 });
  r2.clock.run(1000);
  ok(r2.log.done && r2.log.done.outcome === "left", "بدت بلانا: " + JSON.stringify(r2.log.done));
});

await step("رسائل خربانة أو مزيّفة تنهمل — ولا جواب زايد ولا خطأ", () => {
  const room = makeRoom({ secs: 10, play: () => ({ ms: 9000, right: true }) });
  room.clock.run(3300 + 3000 + 500);   // أول سؤال انطرح
  const junk = [
    ["q", null], ["q", "x"], ["q", { round: 1 }], ["q", { round: 1, i: "0" }], ["q", { round: 1, i: 9 }], ["q", { round: 1, i: -1 }],
    ["q", { round: 2, i: 1 }], ["q", { round: "1", i: 1 }], ["q", { round: 1, i: 0 }], ["q", { round: 1, i: 1.5 }],
    ["reveal", { round: 1, i: "__proto__", picks: {}, scores: {} }], ["reveal", null], ["reveal", { round: 1, i: 6, picks: "x", scores: [] }],
    ["start", { round: 5 }], ["start", { round: 5, players: "x", qs: [] }], ["end", { round: 9, scores: {} }],
    ["bye", { from: "guest-x" }], ["bye", "x"], ["full", { to: 5 }], ["roster", { round: 1, players: [{ key: "BAD KEY", slot: 1 }] }],
    ["ans", { round: 1, i: 0, from: "host-a1b2c3", pick: 0, pts: 200 }], ["rx", { r: 1 }], ["fr", {}], ["__proto__", {}],
  ];
  for (const [ev, p] of junk) room.bot.onBroadcast(ev, p);
  room.bot.onPresence();
  room.clock.run(400000);
  eq(room.log.answers.length, 7, "أجوبة");
  eq(room.log.late.length, 0, "متأخرة");
  const per = {};
  room.log.botSent.filter((x) => x.event === "ans").forEach((x) => { per[x.payload.i] = (per[x.payload.i] || 0) + 1; });
  ok(Object.values(per).every((n) => n === 1), "جاوب مرتين: " + JSON.stringify(per));
  eq(room.log.done.outcome, "played");
});

await step("وجود مزيّف: ضيف ثاني أو «host» بمفتاح ثاني ما يغيّر صاحب الغرفة", () => {
  const room = makeRoom({ secs: 5, onEnd: (r) => {
    // واحد غريب يعلن نفسه host ويصوّت — البوت لازم يتجاهله
    r.presence["host-evil99"] = [{ role: "host", rdy: 1, n: 99 }];
    r.clock.set(() => r.bot.onPresence(), 100);
  } });
  room.clock.run(400000);
  eq(room.log.ends.length, 1, "بدت جولة ثانية");
  eq(room.log.tracks.filter((x) => x.rdy > 0).length, 0, "صوّت لغريب");
});

await step("إحصائية ٣٠٠ لعبة: يغلط ~٢ من ٧ ضد لاعب متوسط، أقل ضد لاعب قوي، ومجموعه ≤ ١٤٠٠", () => {
  const run = (pRight, seed0) => {
    const wrongs = [], totals = [];
    for (let n = 0; n < 300; n++) {
      const r = seeded(1000 + seed0 + n);
      const room = makeRoom({ secs: 10, seed: seed0 + n, play: () => ({ ms: 1500 + Math.floor(r() * 6000), right: r() < pRight }) });
      room.clock.run(400000);
      const right = botRight(room, 1);
      wrongs.push(7 - right);
      totals.push(room.log.ends[0].scores[room.bot.key]);
      ok(room.log.done.right === right, "right");
    }
    return { w: mean(wrongs), max: Math.max(...totals) };
  };
  const avg = run(0.6, 0), strong = run(0.95, 5000);
  ok(avg.w > 1.6 && avg.w < 2.6, "متوسط: يغلط " + avg.w);
  ok(strong.w < avg.w, "قوي " + strong.w + " ≥ " + avg.w);
  ok(avg.max <= 1400 && strong.max <= 1400, "سقف " + avg.max + " " + strong.max);
});

await step("اللاعب ما يجاوب ولا سؤال: البوت بعده يجاوب كلها (ما يفوّت أبداً)", () => {
  const room = makeRoom({ secs: 5, play: () => null });
  room.clock.run(400000);
  eq(room.log.answers.length, 7);
  ok(room.log.reveals.every((r) => r.picks[room.bot.key].pick >= 0), "فوّت");
});

// ═══════════════════════════════ (ج) index.ts ═══════════════════════════════
console.log("index.ts");

const ENV = {
  SUPABASE_URL: "https://proj.supabase.co",
  SUPABASE_SECRET_KEYS: JSON.stringify({ default: "sb_secret_TESTONLY" }),
  SUPABASE_ANON_KEY: "anon-TESTONLY",
};
let handler = null;
const pending = [];
globalThis.Deno = { env: { get: (k) => ENV[k] }, serve: (h) => { handler = h; } };
globalThis.EdgeRuntime = { waitUntil: (p) => pending.push(p) };

const calls = [];
let takeReply = null, takeStatus = 200, doneReply = { status: "ok" };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  const body = init.body ? JSON.parse(init.body) : null;
  calls.push({ url: u, headers: init.headers, body });
  if (u === ENV.SUPABASE_URL + "/rest/v1/rpc/tajammo_bot_take") {
    if (takeStatus !== 200) return new Response("x", { status: takeStatus });
    return new Response(takeReply === null ? "null" : JSON.stringify(takeReply), { status: 200 });
  }
  if (u === ENV.SUPABASE_URL + "/rest/v1/rpc/tajammo_bot_done") return new Response(JSON.stringify(doneReply), { status: 200 });
  return new Response("", { status: 404 });
};

// supabase-js مزيّف: نسجّل شنو انطلب، والقناة يتحكم بيها الفحص
let clientCalls = [];
let channelScript = null;
globalThis.__fakeCreateClient = (url, key, opts) => {
  const c = { url, key, opts, channels: [], disconnected: false, removed: [] };
  clientCalls.push(c);
  c.channel = (name, cfg) => {
    const handlers = { broadcast: {}, presence: {} };
    const ch = {
      name, cfg, sent: [], tracked: [], untracked: 0, presenceStateValue: {},
      on: (type, f, fn) => { (handlers[type][f.event] = handlers[type][f.event] || []).push(fn); return ch; },
      subscribe: (cb) => { ch.cb = cb; setTimeout(() => channelScript && channelScript(ch), 5); return ch; },
      send: (m) => { ch.sent.push(JSON.parse(JSON.stringify(m))); return Promise.resolve("ok"); },
      track: (m) => { ch.tracked.push(m); return Promise.resolve("ok"); },
      untrack: () => { ch.untracked++; return Promise.resolve("ok"); },
      presenceState: () => ch.presenceStateValue,
      emit: (event, payload) => (handlers.broadcast[event] || []).forEach((f) => f({ event, payload })),
      sync: () => (handlers.presence.sync || []).forEach((f) => f()),
      handlers,
    };
    c.channels.push(ch);
    return ch;
  };
  c.removeChannel = (ch) => { c.removed.push(ch); return Promise.resolve("ok"); };
  c.realtime = { disconnect: () => { c.disconnected = true; } };
  return c;
};

const logs = [];
const realLog = console.log;
console.log = (...a) => { logs.push(a.join(" ")); };
await import(pathToFileURL(path.join(tmp, "index.mts")).href);
console.log = realLog;
ok(typeof handler === "function", "Deno.serve ما انندهت");

const TOKEN = "0123456789abcdef0123456789abcdef";
const ROOM = "fedcba9876543210fedcba9876543210";
const post = (body, headers = {}) => handler(new Request("https://fn/tajammo-duel-bot", {
  method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, headers),
  body: typeof body === "string" ? body : JSON.stringify(body),
}));
async function settle() {
  console.log = (...a) => { logs.push(a.join(" ")); };
  try { while (pending.length) await pending.shift(); } finally { console.log = realLog; }
}

await step("المدخلات: GET 405، كبير 413، خربان 400، مفاتيح زايدة 400، رمز غلط 400", async () => {
  eq((await handler(new Request("https://fn/x", { method: "GET" }))).status, 405);
  eq((await post("x".repeat(300))).status, 413);
  eq((await post("{bad")).status, 400);
  eq((await post([1, 2])).status, 400);
  eq((await post({ id: 1, token: TOKEN, x: 1 })).status, 400);
  eq((await post({ id: "1", token: TOKEN })).status, 400);
  eq((await post({ id: 0, token: TOKEN })).status, 400);
  eq((await post({ id: 1.5, token: TOKEN })).status, 400);
  eq((await post({ id: 1, token: TOKEN.toUpperCase() })).status, 400);
  eq((await post({ id: 1, token: TOKEN + "0" })).status, 400);
  eq(calls.length, 0, "نادى القاعدة بمدخل غلط");
});

await step("take يرجع null ← 204 وولا قناة؛ القاعدة واكعة ← 502", async () => {
  takeReply = null;
  eq((await post({ id: 5, token: TOKEN })).status, 204);
  eq(calls.length, 1);
  eq(JSON.stringify(calls[0].body), JSON.stringify({ p_id: 5, p_token: TOKEN }));
  eq(calls[0].headers.apikey, "sb_secret_TESTONLY");
  ok(!calls[0].headers.Authorization, "مفتاح sb_secret بـBearer");
  eq(clientCalls.length, 0);
  takeStatus = 500;
  eq((await post({ id: 5, token: TOKEN })).status, 502);
  takeStatus = 200;
  takeReply = { room: "nothex", secs: 10, ver: 1, rematch_max: 1 };
  eq((await post({ id: 5, token: TOKEN })).status, 204, "غرفة خربانة");
  takeReply = { room: ROOM, secs: 7, ver: 1, rematch_max: 1 };
  eq((await post({ id: 5, token: TOKEN })).status, 204, "وقت غلط");
  eq(clientCalls.length, 0);
  calls.length = 0;
});

await step("نسخة بروتوكول غير ١ ← done «error» بلا قناة", async () => {
  takeReply = { room: ROOM, secs: 10, ver: 2, rematch_max: 1 };
  eq((await post({ id: 6, token: TOKEN })).status, 202);
  await settle();
  eq(clientCalls.length, 0, "فتح قناة");
  const done = calls.find((c) => c.url.endsWith("/tajammo_bot_done"));
  eq(JSON.stringify(done.body), JSON.stringify({ p_id: 6, p_token: TOKEN, p_outcome: "error", p_rounds: 0, p_right: null, p_winner: null }));
  calls.length = 0;
});

await step("القناة ما انفتحت (CHANNEL_ERROR) ← done «error»، وتنسد", async () => {
  takeReply = { room: ROOM, secs: 10, ver: 1, rematch_max: 1 };
  channelScript = (ch) => ch.cb("CHANNEL_ERROR");
  eq((await post({ id: 7, token: TOKEN })).status, 202);
  await settle();
  const c = clientCalls.at(-1);
  eq(c.key, "anon-TESTONLY", "القناة بمفتاح anon (مثل اللاعب)");
  eq(c.url, ENV.SUPABASE_URL);
  const ch = c.channels[0];
  eq(ch.name, "tajammo-duel-r-" + ROOM);
  eq(JSON.stringify(ch.cfg.config.broadcast), JSON.stringify({ self: false }));
  ok(KEY_RE.test(ch.cfg.config.presence.key) && ch.cfg.config.presence.key.startsWith("guest-"), "المفتاح");
  eq(ch.tracked.length, 0, "أعلن وجود بلا قناة");
  ok(c.removed.includes(ch) && c.disconnected, "ما انسدت");
  const done = calls.find((x) => x.url.endsWith("/tajammo_bot_done"));
  eq(done.body.p_outcome, "error");
  eq(done.body.p_id, 7);
  calls.length = 0;
});

await step("القناة انفتحت: يعلن وجوده؛ «full» إله ← done «left»؛ كل الأحداث مربوطة", async () => {
  takeReply = { room: ROOM, secs: 5, ver: 1, rematch_max: 1 };
  channelScript = (ch) => {
    ch.cb("SUBSCRIBED");
    setTimeout(() => ch.emit("full", { round: 0, to: ch.cfg.config.presence.key, reason: "full" }), 20);
  };
  eq((await post({ id: 8, token: TOKEN })).status, 202);
  await settle();
  const ch = clientCalls.at(-1).channels[0];
  eq(ch.tracked.length, 1);
  eq(ch.tracked[0].role, "guest");
  for (const ev of ["roster", "start", "q", "reveal", "end", "full", "bye"]) ok(ch.handlers.broadcast[ev], "ما مربوط: " + ev);
  ok(ch.handlers.presence.sync, "presence sync");
  eq(ch.untracked, 1, "ما سوى untrack");
  const done = calls.find((x) => x.url.endsWith("/tajammo_bot_done"));
  eq(done.body.p_outcome, "left");
  eq(done.body.p_rounds, 0);
  ok(clientCalls.at(-1).opts.auth.persistSession === false, "persistSession");
  calls.length = 0;
});

await step("الـlogs: النتيجة والأعداد بس — بلا رمز ولا غرفة ولا مفتاح", () => {
  ok(logs.length >= 3, "ماكو logs");
  for (const l of logs) {
    ok(!l.includes(TOKEN) && !l.includes(ROOM) && !l.includes("TESTONLY") && !l.includes("guest-"), "سر بالـlog: " + l);
    const o = JSON.parse(l);
    eq(Object.keys(o).sort().join(","), "outcome,rounds,s,secs");
  }
});
globalThis.fetch = realFetch;

// ═══════════════════════════════ (د) الملفات ═══════════════════════════════
console.log("الملفات");

await step("bot-test.sql محدّث من bot.sql (build-test.js --check)", () => {
  execFileSync(process.execPath, [path.join(DIR, "build-test.js"), "--check"], { stdio: "pipe" });
});

await step("bot-rollback.sql يشيل كل شي bot.sql يسويه، ويرجّع الدالتين الحيتين", () => {
  const mig = fs.readFileSync(path.join(DIR, "bot.sql"), "utf8");
  const rb = fs.readFileSync(path.join(DIR, "bot-rollback.sql"), "utf8");
  const made = new Set();
  for (const m of mig.matchAll(/create (?:or replace )?function public\.(\w+)/g)) made.add("fn:" + m[1]);
  for (const m of mig.matchAll(/create table if not exists public\.(\w+)/g)) made.add("table:" + m[1]);
  for (const m of mig.matchAll(/create constraint trigger (\w+)/g)) made.add("trigger:" + m[1]);
  for (const m of mig.matchAll(/add column if not exists (\w+)/g)) made.add("col:" + m[1]);
  ok(made.size >= 12, "قليلة: " + [...made].join(","));
  for (const x of made) {
    const [kind, name] = x.split(":");
    if (kind === "fn" && (name === "tajammo_duel_match" || name === "tajammo_duel_unmatch")) {
      // نفس pg_get_functiondef الحية حرف بحرف (md5 من 2026-12-23 — نفس الفحص بأول bot-test.sql)
      const live = { tajammo_duel_match: "07011886e178e5f91c39804dfbd6ff43", tajammo_duel_unmatch: "3427fc8c0560ba597294f24da5fb3fbd" }[name];
      const s = rb.replace(/\r\n/g, "\n");
      const a = s.indexOf("CREATE OR REPLACE FUNCTION public." + name + "(");
      ok(a >= 0, "ما يرجّع " + name);
      const e = s.indexOf("$function$", s.indexOf("AS $function$", a) + 13);
      const md5 = crypto.createHash("md5").update(s.slice(a, e + 10) + "\n").digest("hex");
      eq(md5, live, "نص " + name + " بالـrollback مو نفس الحي");
      continue;
    }
    const re = { fn: "drop function if exists public\\." + name + "\\(", table: "drop table if exists public\\." + name + "\\b",
                 trigger: "drop trigger if exists " + name + "\\b", col: "drop column if exists " + name + "\\b" }[kind];
    ok(new RegExp(re).test(rb), "الـrollback ما يشيل " + x);
  }
  ok(/drop function if exists public\.tajammo_duel_match\(text, integer, integer, boolean, boolean\)/.test(rb), "ما يشيل الـ٥ معاملات");
  ok(/delete from public\.tajammo_name_banned_terms[\s\S]*'بوت'/.test(rb), "ما يرجّع «بوت»");
  ok(/^begin;/m.test(rb) && /^commit;/m.test(rb), "begin/commit");
});

await step("bot.sql: الطلب لنفس اسم الدالة، والمهلة، وماكو أسرار", () => {
  const mig = fs.readFileSync(path.join(DIR, "bot.sql"), "utf8");
  ok(mig.includes("https://pajxormplmloivyankji.supabase.co/functions/v1/tajammo-duel-bot"), "الرابط");
  ok(!/eyJ[A-Za-z0-9_-]{10,}|sb_secret_|service_role_key|@gmail|@/.test(mig.replace(/-- .*$/gm, "")), "سر أو إيميل بالكود");
});

await step("config.toml: verify_jwt = false للدالة", () => {
  const t = fs.readFileSync(path.join(FN_DIR, "config.toml"), "utf8");
  ok(/\[functions\.tajammo-duel-bot\]\s*\nverify_jwt\s*=\s*false/.test(t), t);
});

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass} نجح، ${fail} فشل`);
if (fail) {
  console.log("فشل: " + failures.join(" | "));
  process.exit(1);
}
