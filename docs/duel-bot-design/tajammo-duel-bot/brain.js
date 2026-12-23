// «عقل» بوت تجمّع 🤖 — منطق صافي (بلا شبكة ولا ساعة): يقرر وين يغلط، شكد يتأخر، وشكد ياخذ نقاط.
// يلعب مثل شخص متوسط (قرار صاحب التطبيق ١١، 2026-12-23): يغلط ٢–٣ من ٧ بالمعدل، أكثر بالأسئلة الأصعب،
// وأقل لمن اللاعب متقدم. ووقته يتغيّر مثل إنسان — بس ولا مرة يفوّت سؤال.
// كل دالة تاخذ rand (دالة ترجّع رقم من ٠ لأقل من ١) — حتى الفحص يكدر يثبّتها.
// ⚠️ البوت يعرف الجواب الصح دائماً (من order برسالة البداية: -1 = الصح) — الغلط قصدي، ومكتوب بالشروط.

export const Q_COUNT = 7;
// كم يغلط بالجولة: ١ (١٥٪)، ٢ (٤٥٪)، ٣ (٣٠٪)، ٤ (١٠٪) ← المعدل ٢٫٣٥ من ٧
export const WRONG_DIST = Object.freeze([[1, 0.15], [2, 0.45], [3, 0.30], [4, 0.10]]);
// وين يغلط: أوزان حسب مستوى السؤال بالمبارزة [100,100,200,200,200,400,400] — الأصعب أكثر
export const TIER_WEIGHTS = Object.freeze([0.6, 0.6, 1, 1, 1, 1.5, 1.5]);
// اللاعب متقدم والسؤال الجاي مخطط غلط ← يتصلّح بهالاحتمال (وأكثر إذا الفرق كبير)
export const FORGIVE_P = 0.5;
export const FORGIVE_BIG_P = 0.75;
export const FORGIVE_BIG_LEAD = 150;
// الوقت: الوسيط نسبة من وقت السؤال (الصح أسرع — اللي يغلط يتردد أكثر)، توزيع لوغاريتمي
export const MEDIAN_RIGHT = 0.33;
export const MEDIAN_WRONG = 0.45;
export const SIGMA = 0.35;
export const QUICK_P = 0.08;               // جواب سريع أحياناً...
export const QUICK_RANGE = Object.freeze([0.12, 0.22]);   // ...بهالنسبة من الوقت
export const MIN_MS = 1500;                // أقل شي (يلحك «يقرا» السؤال)
export const EDGE_MS = 700;                // دائماً قبل النهاية بهالكثر على الأقل...
export const EDGE_FRAC = 0.08;             // ...أو هالنسبة من الوقت (الأكبر)
export const BONUS = 100;                  // نقاط السرعة بهاي النسخة (والقديمة ٥٠)
export const BONUS_OLD = 50;
export const PTS_MAX = 100 + BONUS;
export const ROUND_MAX = Q_COUNT * PTS_MAX;  // ١٤٠٠ — نفس سقف tajammo_record_duel

function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }

// كم يغلط بهاي الجولة (ينسحب مرة وحدة بأول الجولة)
export function rollWrongCount(rand) {
  let r = rand(), acc = 0;
  for (const [n, p] of WRONG_DIST) {
    acc += p;
    if (r < acc) return n;
  }
  return WRONG_DIST[WRONG_DIST.length - 1][0];
}

// وين يغلط: k أسئلة بلا تكرار، كل واحد باحتمال حسب وزنه. يرجّع [true/false × ٧] (true = مخطط غلط)
export function planRound(rand, n = Q_COUNT) {
  const k = Math.min(rollWrongCount(rand), n);
  const wrong = new Array(n).fill(false);
  const pool = [];
  for (let i = 0; i < n; i++) pool.push(i);
  for (let picked = 0; picked < k; picked++) {
    const total = pool.reduce((s, i) => s + (TIER_WEIGHTS[i] ?? 1), 0);
    let r = rand() * total, at = pool.length - 1;
    for (let j = 0; j < pool.length; j++) {
      r -= TIER_WEIGHTS[pool[j]] ?? 1;
      if (r < 0) { at = j; break; }
    }
    wrong[pool[at]] = true;
    pool.splice(at, 1);
  }
  return wrong;
}

// بعد كل كشف: إذا اللاعب قدّام (lead = نقاطه − نقاط البوت > ٠) والسؤال الجاي مخطط غلط، يتصلّح باحتمال.
// ما يزيد غلط أبداً فوق الخطة. يغيّر wrong بمكانه ويرجّع true إذا تصلّح
export function maybeForgive(wrong, next, lead, rand) {
  if (!Array.isArray(wrong) || !Number.isInteger(next) || next < 0 || next >= wrong.length) return false;
  if (!wrong[next] || !(lead > 0)) return false;
  const p = lead > FORGIVE_BIG_LEAD ? FORGIVE_BIG_P : FORGIVE_P;
  if (rand() < p) { wrong[next] = false; return true; }
  return false;
}

// رقم عادي (Box–Muller) من rand
function normal(rand) {
  let u = 0;
  while (u <= 1e-12) u = rand();
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// أقل وأكثر وقت مسموح بهذا السؤال
export function delayBounds(qMs) {
  const hi = qMs - Math.max(EDGE_MS, Math.round(EDGE_FRAC * qMs));
  const lo = Math.min(MIN_MS, hi);
  return [lo, hi];
}

// بعد شكد يجاوب (ملي ثانية من لمن وصله السؤال)
export function answerDelayMs(qMs, right, rand) {
  const [lo, hi] = delayBounds(qMs);
  let ms;
  if (rand() < QUICK_P) {
    ms = qMs * (QUICK_RANGE[0] + rand() * (QUICK_RANGE[1] - QUICK_RANGE[0]));
  } else {
    const median = qMs * (right ? MEDIAN_RIGHT : MEDIAN_WRONG);
    ms = median * Math.exp(SIGMA * normal(rand));
  }
  return Math.round(clamp(ms, lo, hi));
}

// مكان الجواب الصح من order ([a, b, c] بيها -1 مرة وحدة بالضبط، والباقي أرقام صحيحة ≥ ٠ مختلفة) — وإلا -1
export function correctIndex(order) {
  if (!Array.isArray(order) || order.length !== 3) return -1;
  if (new Set(order).size !== 3) return -1;
  if (!order.every((k) => k === -1 || (Number.isInteger(k) && k >= 0 && k < 1000))) return -1;
  return order.indexOf(-1);
}

// الاختيار: الصح، أو واحد من الغلطين عشوائياً. c = -1 (ما نعرف) ← أي واحد
export function pickFor(c, right, rand) {
  if (!(c >= 0 && c <= 2)) return Math.floor(rand() * 3) % 3;
  if (right) return c;
  const wrong = [0, 1, 2].filter((k) => k !== c);
  return wrong[Math.floor(rand() * 2) % 2];
}

// زيادة السرعة من رسالة البداية: ٥٠ أو ١٠٠ بالضبط، وغيرها = ٥٠ (نفس duelSafeBonus بالتطبيق)
export function safeBonus(v) { return (v === BONUS || v === BONUS_OLD) ? v : BONUS_OLD; }

// نفس حساب التطبيق بالضبط (duelPtsFor): الصح ١٠٠ + round(bonus × (الوقت − ms) / الوقت)، الغلط ٠
export function points(right, ms, qMs, bonus) {
  if (!right) return 0;
  const q = qMs, t = clamp(ms, 0, q);
  return 100 + Math.round(safeBonus(bonus) * (q - t) / q);
}
