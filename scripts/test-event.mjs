// 後端事件單元測試：假 KV，不碰正式統計。
// 驗證漏斗五事件計數、by_exam 分科、completed_tests/interest 口徑不變、GET 不回 email。
import { onRequestPost, onRequestGet } from "../functions/api/event.js";

const store = new Map();
const env = { STATS: {
  async get(k) { return store.get(k) ?? null; },
  async put(k, v) { store.set(k, v); },
  async list({ prefix }) {
    const keys = [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name }));
    return { keys, list_complete: true };
  },
}};
const post = body => onRequestPost({ request: { json: async () => body }, env });
let fail = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); if (!ok) fail++; };

for (const type of ["practice_start", "try_start", "try_done", "diagnosis_done", "interest_view", "mock_start"]) {
  const r = await post({ type, exam: "00700" });
  check(`post ${type}`, r.status === 200);
}
await post({ type: "practice_start", exam: "118002" });
await post({ type: "practice_done", exam: "00700" });
await post({ type: "mock_done", exam: "00700" });
await post({ type: "interest", email: "Test@Example.com" });
await post({ type: "interest", email: "test@example.com" }); // 重複不重計
check("unknown type rejected", (await post({ type: "bogus", exam: "00700" })).status === 400);

const res = await onRequestGet({ env });
const data = await res.json();
const c = data.counts;
check("funnel counts", ["practice_start", "try_start", "try_done", "diagnosis_done", "interest_view", "mock_start"]
  .every(t => c[t] >= 1) && c.practice_start === 2, JSON.stringify(c));
check("completed_tests unchanged口徑", c.completed_tests === 2 && c.practice_done === 1 && c.mock_done === 1);
check("interest dedup", c.interest === 1);
check("by_exam funnel", data.by_exam["00700"].try_done === 1 && data.by_exam["118002"].practice_start === 1
  && data.by_exam["00700"].mock_start === 1, JSON.stringify(data.by_exam["00700"]));
check("GET no email", !JSON.stringify(data).includes("example.com"));
console.log(fail ? `${fail} FAIL` : "ALL PASS");
process.exitCode = fail ? 1 : 0;
