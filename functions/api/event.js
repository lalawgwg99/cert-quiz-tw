// 30天驗證統計：只收事件計數與付費意願 email，不收其他個資。
// KV binding: STATS
// 事件可帶 exam 職類欄位（00100/00700/07602/07601/01000/11800/07700/10000/01300/01600）；GET counts 既有欄位相容不變，另附 by_exam。
// 新增職類時必須同步把代號加進 EXAMS，漏了該科事件會被記成 unknown（見 README 新增職類檢查清單）。
const TYPES = ["practice_done", "mock_done", "interest",
  "practice_start", "try_start", "try_done", "diagnosis_done", "interest_view", "mock_start"];
const EXAMS = ["00100", "00700", "07602", "07601", "01000", "11800", "07700", "10000", "01300", "01600", "02000", "14500", "15100", "17800", "14900", "02800", "06100", "18100", "118002", "12000", "007002", "06700", "100002", "06000"];

export async function onRequestPost({ request, env }) {
  if (!env.STATS) return json({ ok: false, error: "stats not bound" }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ ok: false }, 400); }
  const type = body && body.type;
  if (!TYPES.includes(type)) return json({ ok: false }, 400);
  const exam = EXAMS.includes(body.exam) ? body.exam : "unknown";
  const now = new Date().toISOString();
  if (type === "interest") {
    const email = String(body.email || "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 120) return json({ ok: false }, 400);
    const existing = await env.STATS.get("interest:" + email);
    if (!existing) await env.STATS.put("interest:" + email, now);
    return json({ ok: true, duplicate: !!existing });
  }
  await env.STATS.put(`event:${type}:${exam}:${crypto.randomUUID()}`, now);
  return json({ ok: true });
}

async function countPrefix(env, prefix) {
  let n = 0, cursor;
  do {
    const page = await env.STATS.list({ prefix, cursor, limit: 1000 });
    n += page.keys.length;
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  return n;
}

export async function onRequestGet({ env }) {
  if (!env.STATS) return json({ ok: false, error: "stats not bound" }, 503);
  const counts = {};
  for (const t of TYPES) {
    const prefix = t === "interest" ? "interest:" : `event:${t}:`;
    counts[t] = await countPrefix(env, prefix);
  }
  counts.completed_tests = counts.practice_done + counts.mock_done;
  const by_exam = {};
  for (const ex of EXAMS) {
    by_exam[ex] = {};
    for (const t of TYPES) {
      if (t === "interest") continue; // interest 不分科、GET 不回 email
      by_exam[ex][t] = await countPrefix(env, `event:${t}:${ex}:`);
    }
  }
  return json({ ok: true, counts, by_exam });
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
