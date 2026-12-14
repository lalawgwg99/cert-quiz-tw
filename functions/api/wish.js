// 許願投票：其他職類考生投票決定先做哪一科，可選填 email 上線通知。
// KV binding: STATS（與 /api/event 共用 cert-quiz-stats，key 前綴 wish: 不互相干擾）
// GET 只回各職類票數，絕不回 email。POST 記一票；同一 email 同一職類只算一票。
// 無 email 時靠前端 localStorage 標記同裝置只投一次（基本防灌票）。

const NAME_MAX = 30;

function cleanName(v) {
  const name = String(v || "").trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > NAME_MAX) return null;
  if (/[:\/\\<>\u0000-\u001f]/.test(name)) return null;
  return name;
}

async function allVotes(env) {
  const votes = {};
  let cursor;
  do {
    const page = await env.STATS.list({ prefix: "wish:vote:", cursor, limit: 1000 });
    for (const k of page.keys) {
      const name = k.name.slice("wish:vote:".length).split(":")[0];
      if (name) votes[name] = (votes[name] || 0) + 1;
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  return votes;
}

export async function onRequestGet({ env }) {
  if (!env.STATS) return json({ ok: false, error: "stats not bound" }, 503);
  return json({ ok: true, votes: await allVotes(env) });
}

export async function onRequestPost({ request, env }) {
  if (!env.STATS) return json({ ok: false, error: "stats not bound" }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ ok: false }, 400); }
  const name = cleanName(body && body.name);
  if (!name) return json({ ok: false, error: "bad name" }, 400);
  const email = String((body && body.email) || "").trim().toLowerCase();
  if (email && (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 120))
    return json({ ok: false, error: "bad email" }, 400);
  const now = new Date().toISOString();
  let duplicate = false;
  if (email) {
    const key = "wish:email:" + name + ":" + email;
    if (await env.STATS.get(key)) duplicate = true;
    else await env.STATS.put(key, now);
  }
  if (!duplicate)
    await env.STATS.put("wish:vote:" + name + ":" + crypto.randomUUID(), now);
  const votes = await allVotes(env);
  return json({ ok: true, duplicate, name, count: votes[name] || 0, votes });
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
