// tajammo-duel-bot — «بوت تجمّع 🤖»: يلعب مبارزة لاعب عشوائي ويّا اللاعب اللي ما لكينا إله أحد.
// ⚠️ verify_jwt = false وقت الرفع (config.toml جنبه، أو --no-verify-jwt، أو verify_jwt: false بالـMCP).
// الافتراضي true، وبيه البوابة ترد 401 لـpg_net وكل الألعاب تضيع (والقاطع بالقاعدة يوقّف البوت بعد ٣).
//
// ينادي هذي الدالة واحد بس: trigger tajammo_duel_queue_bot بالقاعدة (pg_net) — POST {"id": <رقم>, "token": "<٣٢ hex>"}.
//   ١. «ناخذ» التشغيل بـtajammo_bot_take (مرة وحدة، وبس خلال ٢٠ ثانية من الطلب) ← {room, secs, ver, rematch_max}.
//      المزوّر/المكرر/القديم = 204 وولا شي. اللي يعرف الرابط ما يكدر يسوي شي بلا رقم ورمز من القاعدة.
//   ٢. نرد 202 على طول، واللعبة كلها بـEdgeRuntime.waitUntil: ندخل القناة 'tajammo-duel-r-' + room (نفس
//      قناة التطبيق — مفتاح anon، مثل أي لاعب) ونلعب بـproto.js، لحد ٣٨٠ ثانية بالأكثر.
//   ٣. بالنهاية tajammo_bot_done (سطر بالسجل بلا أي شي عن اللاعب) ونسد القناة.
//
// ⚠️ ما نطبع رقم الغرفة ولا الرمز ولا مفتاح: الـlogs بيها النتيجة والأعداد بس.
// ⚠️ ولا شي من اللعبة ينحفظ هنا — لا مفتاح اللاعب، لا اختياراته. البوت ما يقرا غير رسائل الغرفة نفسها.

import { createClient } from "npm:@supabase/supabase-js@2.120.1";
import { createBot } from "./proto.js";

const edgeRuntime = (globalThis as unknown as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime;

const SUPABASE_URL = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "");
const MAX_BODY = 256;          // {"id":…,"token":"…"} — أي شي أكبر = 413
const RPC_TIMEOUT_MS = 5000;
const SUBSCRIBE_TIMEOUT_MS = 8000;
const PROTO_VER = 1;           // DUEL_PROTO_VER بالتطبيق — البوت يحچي هاي بس
const TOKEN_RE = /^[0-9a-f]{32}$/;
const ROOM_RE = /^[0-9a-f]{32}$/;
const EVENTS = ["roster", "start", "q", "ans", "reveal", "end", "full", "bye", "fr", "rx"];

// مفتاح السيرفر (service role) — للـrpc بس. الجديد (sb_secret_…) بـapikey بس؛ وإلا القديم (JWT) بالاثنين
function dbHeaders(): Record<string, string> {
  let secret = "";
  try {
    const m = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    if (m && typeof m.default === "string") secret = m.default;
  } catch { /* مو JSON */ }
  if (secret) return { apikey: secret, "Content-Type": "application/json" };
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  return { apikey: legacy, Authorization: `Bearer ${legacy}`, "Content-Type": "application/json" };
}

// مفتاح anon (نفس التطبيق) — للقناة بس. البوت بالغرفة لاعب عادي، ما عنده صلاحية أكثر من اللاعب
function anonKey(): string {
  try {
    const m = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
    if (m && typeof m.default === "string") return m.default;
  } catch { /* مو JSON */ }
  return Deno.env.get("SUPABASE_ANON_KEY") ?? "";
}

async function rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: dbHeaders(),
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
  });
  if (!r.ok) {
    await r.body?.cancel();
    throw new Error(`rpc ${name} ${r.status}`); // اسم الدالة والحالة بس
  }
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

function reply(status: number): Response {
  return new Response(null, { status, headers: { "Cache-Control": "no-store" } });
}

async function readLimited(req: Request): Promise<string | null> {
  if (!req.body) return "";
  const reader = req.body.getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    n += value.length;
    if (n > MAX_BODY) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const all = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { all.set(p, o); o += p.length; }
  return new TextDecoder("utf-8", { fatal: true }).decode(all);
}

function onlyKeys(o: Record<string, unknown>, keys: string[]): boolean {
  const k = Object.keys(o);
  return k.length === keys.length && keys.every((x) => Object.prototype.hasOwnProperty.call(o, x));
}

type Job = { room: string; secs: number; ver: number; rematchMax: number };
type Result = { outcome: "played" | "no_host" | "left" | "error"; rounds: number; right: number | null; winner: string | null };

function asJob(d: unknown): Job | null {
  if (!d || typeof d !== "object" || Array.isArray(d)) return null;
  const o = d as Record<string, unknown>;
  if (typeof o.room !== "string" || !ROOM_RE.test(o.room)) return null;
  if (![5, 10, 15, 20].includes(o.secs as number)) return null;
  if (!Number.isInteger(o.ver)) return null;
  return {
    room: o.room,
    secs: o.secs as number,
    ver: o.ver as number,
    rematchMax: Number.isInteger(o.rematch_max) ? Math.max(0, Math.min(3, o.rematch_max as number)) : 0,
  };
}

// ─────────────────────────── اللعبة (بالخلفية) ───────────────────────────
export async function play(job: Job, deps: { createClient: typeof createClient } = { createClient }): Promise<Result> {
  if (job.ver !== PROTO_VER) return { outcome: "error", rounds: 0, right: null, winner: null };
  const sb = deps.createClient(SUPABASE_URL, anonKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  // deno-lint-ignore no-explicit-any
  let ch: any = null;
  let finished: (r: Result) => void = () => {};
  const result = new Promise<Result>((res) => { finished = res; });

  const bot = createBot({
    channel: {
      send: (event: string, payload: unknown) => ch ? ch.send({ type: "broadcast", event, payload }) : Promise.resolve(),
      track: (meta: unknown) => ch ? ch.track(meta) : Promise.resolve(),
      untrack: () => ch ? ch.untrack() : Promise.resolve(),
      presence: () => ch ? ch.presenceState() : {},
    },
    secs: job.secs,
    rematchMax: job.rematchMax,
    rand: Math.random,
    now: Date.now,
    setTimer: (fn: () => void, ms: number) => setTimeout(fn, ms),
    clearTimer: (id: number) => clearTimeout(id),
    onDone: (r: Result) => finished(r),
  });

  ch = sb.channel("tajammo-duel-r-" + job.room, {
    config: { broadcast: { self: false }, presence: { key: bot.key } },
  });
  for (const ev of EVENTS) ch.on("broadcast", { event: ev }, (m: { payload?: unknown }) => bot.onBroadcast(ev, m?.payload));
  ch.on("presence", { event: "sync" }, () => bot.onPresence());

  let subscribed = false;
  const subTimer = setTimeout(() => { if (!subscribed) bot.fail("error"); }, SUBSCRIBE_TIMEOUT_MS);
  ch.subscribe((status: string) => {
    if (status === "SUBSCRIBED" && !subscribed) {
      subscribed = true;
      clearTimeout(subTimer);
      bot.start();
    } else if (status === "SUBSCRIBED" && subscribed) {
      // رجع الاتصال بعد انقطاع — نعلن وجودنا من جديد (proto يعرف الحالة)
      bot.retrack();
    } else if ((status === "CHANNEL_ERROR" || status === "TIMED_OUT") && !subscribed) {
      clearTimeout(subTimer);
      bot.fail("error");
    } else if (status === "CLOSED") {
      clearTimeout(subTimer);
      bot.fail("left");
    }
  });

  const r = await result;
  clearTimeout(subTimer);
  // bye يلحك يطلع قبل ما نسد (proto دزّه قبل onDone)
  await new Promise((res) => setTimeout(res, 300));
  try { await sb.removeChannel(ch); } catch { /* */ }
  try { sb.realtime.disconnect(); } catch { /* */ }
  return r;
}

async function run(id: number, token: string, job: Job): Promise<void> {
  const t0 = Date.now();
  let r: Result = { outcome: "error", rounds: 0, right: null, winner: null };
  try {
    r = await play(job);
  } catch {
    r = { outcome: "error", rounds: 0, right: null, winner: null };
  }
  try {
    await rpc("tajammo_bot_done", {
      p_id: id, p_token: token, p_outcome: r.outcome, p_rounds: r.rounds, p_right: r.right, p_winner: r.winner,
    });
  } catch { /* السطر ما انكتب — التنظيف بالقاعدة يكتبه «error» بعد ١٠ دقايق */ }
  console.log(JSON.stringify({ outcome: r.outcome, rounds: r.rounds, secs: job.secs, s: Math.round((Date.now() - t0) / 1000) }));
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return reply(405);
  const len = Number(req.headers.get("content-length") ?? "0");
  if (!Number.isFinite(len) || len > MAX_BODY) return reply(413);
  let raw: string | null;
  try {
    raw = await readLimited(req);
  } catch {
    return reply(400);
  }
  if (raw === null) return reply(413);
  let b: unknown;
  try {
    b = JSON.parse(raw);
  } catch {
    return reply(400);
  }
  if (!b || typeof b !== "object" || Array.isArray(b)) return reply(400);
  const o = b as Record<string, unknown>;
  if (!onlyKeys(o, ["id", "token"]) || !Number.isSafeInteger(o.id) || (o.id as number) <= 0 ||
      typeof o.token !== "string" || !TOKEN_RE.test(o.token)) {
    return reply(400);
  }
  const id = o.id as number, token = o.token as string;

  let job: Job | null = null;
  try {
    job = asJob(await rpc("tajammo_bot_take", { p_id: id, p_token: token }));
  } catch {
    return reply(502);
  }
  if (!job) return reply(204);          // مزوّر، مكرر، أو قديم — ولا شي

  const p = run(id, token, job);
  if (edgeRuntime) edgeRuntime.waitUntil(p);
  else await p;                          // برّا Supabase (فحص محلي) — ننتظر
  return reply(202);
});
