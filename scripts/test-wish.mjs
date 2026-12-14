// /api/wish 單元測試：mock KV，不碰正式站票數。跑法：node scripts/test-wish.mjs
import { onRequestGet, onRequestPost } from "../functions/api/wish.js";

const store = new Map();
const env = { STATS: {
  async get(k) { return store.get(k) ?? null; },
  async put(k, v) { store.set(k, v); },
  async list({ prefix }) {
    return { keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })),
             list_complete: true };
  },
}};
const post = body => onRequestPost({ request: { json: async () => body }, env }).then(r => r.json());
const get = () => onRequestGet({ env }).then(r => r.json());
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); ok ? pass++ : fail++;
  if (!ok) process.exitCode = 1;
};

let r = await get();
check("GET empty votes", r.ok && Object.keys(r.votes).length === 0, JSON.stringify(r));

r = await post({ name: "電器修護" });
check("POST vote no email counts 1", r.ok && r.count === 1 && !r.duplicate, JSON.stringify(r));

r = await post({ name: "電器修護", email: "A@Example.com" });
check("POST vote with email counts 2", r.ok && r.count === 2 && !r.duplicate, JSON.stringify(r));

r = await post({ name: "電器修護", email: "a@example.com" });
check("same email same exam duplicate, no recount", r.ok && r.duplicate && r.count === 2, JSON.stringify(r));

r = await post({ name: "美容", email: "a@example.com" });
check("same email other exam counts", r.ok && !r.duplicate && r.count === 1, JSON.stringify(r));

r = await post({ name: "配電線路裝修" });
check("custom name vote", r.ok && r.count === 1, JSON.stringify(r));

r = await get();
check("GET votes grouped", r.votes["電器修護"] === 2 && r.votes["美容"] === 1
  && r.votes["配電線路裝修"] === 1, JSON.stringify(r.votes));
check("GET never leaks email", !JSON.stringify(r).includes("@"), JSON.stringify(r));

for (const bad of [{ name: "x" }, { name: "a".repeat(31) }, { name: "壞:名字" },
                   { name: "美容", email: "not-an-email" }, {}]) {
  const res = await onRequestPost({ request: { json: async () => bad }, env });
  check("reject " + JSON.stringify(bad).slice(0, 40), res.status === 400, "status=" + res.status);
}
r = await get();
check("rejected posts did not count", r.votes["美容"] === 1, JSON.stringify(r.votes));

console.log(`TOTAL ${pass} PASS / ${fail} FAIL`);
