// QA: 需本機 server http://127.0.0.1:8765/ 與 playwright（0050life 安裝）
import { createRequire } from "module";
const require = createRequire(process.env.HOME + "/workspace/0050life/package.json");
const { chromium } = require("playwright");
const base = process.env.QA_BASE || "http://127.0.0.1:8765/";
const browser = await chromium.launch({ executablePath: process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const log = [];
const check = (name, ok, extra="") => { log.push(`${ok?"PASS":"FAIL"} ${name} ${extra}`); if(!ok) process.exitCode=1; };
page.on("dialog", d => d.accept());
page.on("pageerror", e => check("no pageerror", false, String(e)));
const todayStr = await page.evaluate(() => { const d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }).catch(()=>null);
await page.goto(base, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
check("home 00100 total 1,045", (await page.textContent("#total-count")).includes("1,045"));
let overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow", overflow <= 0, `overflow=${overflow}`);

// 切換室內配線
await page.click('[data-exam="00700"]');
check("switch 00700 total 958", (await page.textContent("#total-count")).includes("958"));
check("00700 excluded note 55", (await page.textContent("#excluded-note")).includes("55"));

// 考試日期倒數：設 30 天後
const future = await page.evaluate(() => { const d=new Date(); d.setDate(d.getDate()+30);
  return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); });
await page.fill("#exam-date", future);
await page.click("#exam-date-save");
check("countdown 30", (await page.textContent("#coach")).includes("30") && (await page.textContent("#coach")).includes("距離考試"));

// 每日任務配題：錯題優先（先塞 2 題錯題進 00700）
const wrongIds = await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="00700").slice(0,2);
  const w = {}; qs.forEach(q=>w[q.id]={count:1,streak:0,last:"2026-01-01"});
  localStorage.setItem("eq2_00700_wrong", JSON.stringify(w));
  return qs.map(q=>q.stem);
});
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const firstStem = await page.textContent("#practice-area .stem");
const secondCheck = await page.evaluate(() => document.querySelector("#practice-area .note").textContent);
check("daily task starts, wrong-first pool", wrongIds.includes(firstStem.trim()), firstStem.trim().slice(0,30));
check("daily task quota 32 (958/30)", secondCheck.includes("今日已練 0/32"), secondCheck.trim());

// 答 3 題
for (let i=0;i<3;i++){
  await page.waitForSelector("#practice-area .option");
  await page.click("#practice-area .option >> nth=0");
  await page.waitForSelector("#next-q");
  if(i===0) check("practice feedback", /答對了|答錯了/.test(await page.textContent("#feedback")));
  await page.click("#next-q");
}
const daily007 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_00700_daily")));
check("00700 daily count=3", daily007.count===3, JSON.stringify(daily007));
const daily001 = await page.evaluate(() => localStorage.getItem("eq2_00100_daily"));
check("00100 daily untouched", daily001===null);

// 連續天數：塞昨天+今天
await page.evaluate(() => {
  const fmt=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  const y=new Date(); y.setDate(y.getDate()-1);
  localStorage.setItem("eq2_00700_days", JSON.stringify([fmt(y), fmt(new Date())]));
});
await page.click('[data-view="home"]');
check("streak 2", (await page.textContent("#coach")).includes("連續練習") && (await page.textContent("#coach")).includes("2 天"));

// 弱點統計：塞某章節 stats（seen 10 correct 2）
await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="00700" && q.section_no==="02").slice(0,5);
  const st = {}; qs.forEach(q=>st[q.id]={seen:2,correct:0});
  const cur = JSON.parse(localStorage.getItem("eq2_00700_stats")||"{}");
  localStorage.setItem("eq2_00700_stats", JSON.stringify(Object.assign(cur, st)));
});
await page.reload({ waitUntil: "networkidle" });
const weakText = await page.textContent("#weak-list");
check("weak list shows section+acc", weakText.includes("工具使用") && weakText.includes("正確率"), weakText.trim().slice(0,60));
// 章節練習入口
await page.click("#weak-list [data-section]");
await page.waitForSelector("#practice-area .option");
check("chapter practice", (await page.textContent("#practice-area")).includes("章節練習"));

// 模擬考組成：直接驗資料層 + UI 跑完
const mockComp = await page.evaluate(() => {
  const all = window.QUESTION_BANK.questions;
  return {
    pro007: all.filter(q=>q.exam==="00700").length,
    pro001: all.filter(q=>q.exam==="00100").length,
    common: ["90006","90007","90008","90009"].map(c=>all.filter(q=>q.code===c).length),
  };
});
check("bank composition", mockComp.pro007===562 && mockComp.pro001===649 && mockComp.common.join()==="100,100,99,97", JSON.stringify(mockComp));
await page.click('[data-view="mock"]');
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
for (let i=0;i<80;i++){
  await page.click("#mock-area .option >> nth=0");
  if(i<79) await page.click("#mock-next");
}
await page.click("#mock-submit");
await page.waitForSelector("#mock-area .bigstat");
const mockText = await page.textContent("#mock-area");
check("mock score+estimate", /分/.test(mockText) && mockText.includes("及格預估") && mockText.includes("不保證通過"), mockText.trim().slice(0,60));
const recs = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_00700_records")||"[]"));
check("00700 record saved", recs.length===1 && recs[0].total===80, JSON.stringify(recs[0]));
await page.click('[data-view="mock"]');
check("mock daily limit 00700", (await page.textContent("#mock-area")).includes("今天已考過"));

// 切回 00100：模擬考額度獨立、錯題本獨立
await page.click('[data-exam="00100"]');
check("back 00100 total", (await page.textContent("#total-count")).includes("1,045"));
await page.click('[data-view="mock"]');
check("00100 mock quota separate", (await page.textContent("#mock-area")).includes("開始模擬考"));
await page.click('[data-view="wrong"]');
const wrong001 = await page.textContent("#wrong-area");
check("00100 wrong book separate", wrong001.includes("目前沒有錯題") || !wrong001.includes("室內配線"), wrong001.trim().slice(0,40));

// 及格預估無紀錄時不編數字（00100）
await page.click('[data-view="home"]');
check("estimate needs mock first", (await page.textContent("#coach")).includes("先考一次模擬考"));

// 每日上限擋下（00100 塞 20）
await page.evaluate(() => { const d=new Date(); const t=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  localStorage.setItem("eq2_00100_daily", JSON.stringify({date:t,count:20})); });
await page.reload({ waitUntil: "networkidle" });
await page.click("#go-practice");
check("practice daily limit", (await page.textContent("#practice-area")).includes("今日任務已完成"));

// 配題情境：無日期20 / 剩30天35 / 剩14天75 / 下限20 / 上限100 / 日期已過與當天 / 兩職類獨立 / 計數與上限一致
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
check("quota no exam date =20", (await page.textContent("#practice-title")).includes("今日任務 20 題"));
const dateOffset = n => page.evaluate(n => { const d=new Date(); d.setDate(d.getDate()+n);
  return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }, n);
const setExamDate = async n => { await page.click('[data-view="home"]'); await page.fill("#exam-date", await dateOffset(n)); await page.click("#exam-date-save"); };
await setExamDate(30);
check("quota 30d =35 (1045/30)", (await page.textContent("#practice-title")).includes("今日任務 35 題")
  && (await page.textContent("#coach")).includes("還剩 1,045 題未練"), await page.textContent("#practice-title"));
await setExamDate(14);
check("quota 14d =75 (1045/14)", (await page.textContent("#practice-title")).includes("今日任務 75 題"), await page.textContent("#practice-title"));
await setExamDate(365);
check("quota floor =20", (await page.textContent("#practice-title")).includes("今日任務 20 題"));
await setExamDate(5);
check("quota cap =100 + warn", (await page.textContent("#practice-title")).includes("今日任務 100 題")
  && (await page.textContent("#coach")).includes("刷不完一輪"));
await setExamDate(-1);
const pastCoach = await page.textContent("#coach");
check("quota past date =100 no negative", (await page.textContent("#practice-title")).includes("今日任務 100 題")
  && pastCoach.includes("考試日期已過") && !pastCoach.includes("-1"), pastCoach.trim().slice(0,60));
await setExamDate(0);
check("quota exam today =100", (await page.textContent("#practice-title")).includes("今日任務 100 題")
  && (await page.textContent("#coach")).includes("今天考試"));
await setExamDate(30);
await page.click('[data-exam="00700"]');
check("quota per-exam independent 00700=20", (await page.textContent("#practice-title")).includes("今日任務 20 題"));
await page.click('[data-exam="00100"]');
check("quota per-exam independent 00100=35", (await page.textContent("#practice-title")).includes("今日任務 35 題"));
await page.evaluate(() => { const d=new Date(); const t=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  localStorage.setItem("eq2_00100_daily", JSON.stringify({date:t,count:20})); });
await page.reload({ waitUntil: "networkidle" });
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const midNote = await page.textContent("#practice-area .note");
check("quota not blocked at 20/35, session 15 left", midNote.includes("今日已練 20/35") && midNote.includes("第 1／15 題"), midNote.trim());
await page.evaluate(() => { const d=new Date(); const t=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  localStorage.setItem("eq2_00100_daily", JSON.stringify({date:t,count:35})); });
await page.reload({ waitUntil: "networkidle" });
await page.click("#go-practice");
check("quota blocked at 35/35", (await page.textContent("#practice-area")).includes("今日任務已完成"));

// 中餐烹調葷/素：切換、總題數、配題、答題、模擬考組成 48+16+16
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.click('[data-exam="07602"]');
check("switch 07602 total 1,345", (await page.textContent("#total-count")).includes("1,345")
  && (await page.textContent("#total-note")).includes("食品安全衛生及營養 306"), await page.textContent("#total-note"));
check("07602 old-copy note", (await page.textContent("#excluded-note")).includes("舊版副本"));
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 4 exams", overflow <= 0, `overflow=${overflow}`);
await setExamDate(30);
check("07602 quota 30d =45 (1345/30)", (await page.textContent("#practice-title")).includes("今日任務 45 題"), await page.textContent("#practice-title"));
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
await page.click("#practice-area .option >> nth=0");
await page.waitForSelector("#next-q");
const daily07602 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_07602_daily")||"{}"));
check("07602 answer counted", daily07602.count===1, JSON.stringify(daily07602));
await page.click('[data-view="mock"]');
const mockIntro = await page.textContent("#mock-area");
check("07602 mock intro 48+16+16", mockIntro.includes("專業 48 題") && mockIntro.includes("食品安全衛生及營養 16 題"), mockIntro.trim().slice(0,80));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
const mockStems = [];
for (let i=0;i<80;i++){
  mockStems.push((await page.textContent("#mock-area .stem")).trim());
  await page.click("#mock-area .option >> nth=0");
  if(i<79) await page.click("#mock-next");
}
const comp = await page.evaluate(stems => {
  const byStem = {};
  for(const q of window.QUESTION_BANK.questions){ const cat=q.code.startsWith("076")?"pro":q.code==="90010"?"food":"common"; (byStem[q.stem] = byStem[q.stem]||new Set()).add(cat); }
  const counts = {}; let ambiguous = 0;
  for(const s of stems){
    const codes = byStem[s] ? [...byStem[s]] : [];
    if(codes.length!==1){ ambiguous++; continue; }
    const cat = codes[0];
    counts[cat] = (counts[cat]||0)+1;
  }
  return {counts, ambiguous};
}, mockStems);
check("07602 mock composition 48/16/16", comp.counts.pro>=46 && comp.counts.food>=14 && comp.counts.common>=14 && comp.ambiguous<=4, JSON.stringify(comp));
await page.click("#mock-submit");
await page.waitForSelector("#mock-area .bigstat");
const recs07602 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_07602_records")||"[]"));
check("07602 mock record total 80", recs07602.length===1 && recs07602[0].total===80, JSON.stringify(recs07602[0]));
await page.click('[data-exam="07601"]');
check("switch 07601 total 1,207", (await page.textContent("#total-count")).includes("1,207")
  && (await page.textContent("#excluded-note")).includes("刪除題 2 題"), await page.textContent("#excluded-note"));
check("07601 quota no date =20", (await page.textContent("#practice-title")).includes("今日任務 20 題"));
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
check("07601 practice starts", (await page.textContent("#practice-area")).includes("中餐烹調-素食丙級"));

// 進度代碼：匯出→清空→匯入還原；壞代碼不覆蓋
await page.click('[data-view="records"]');
await page.click("#export-code");
const code = await page.inputValue("#progress-code");
check("export code format", code.startsWith("EQ1.") && code.length>50, "len="+code.length);
const before = await page.evaluate(() => localStorage.getItem("eq2_00700_records"));
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.click('[data-view="records"]');
await page.fill("#progress-code", code);
await page.click("#import-code");
const after = await page.evaluate(() => localStorage.getItem("eq2_00700_records"));
check("import restores progress", after===before);
await page.click('[data-view="records"]');
await page.fill("#progress-code", "EQ1.壞代碼!!!");
await page.click("#import-code");
const afterBad = await page.evaluate(() => localStorage.getItem("eq2_00700_records"));
check("bad code rejected, no overwrite", afterBad===before && (await page.textContent("#code-msg")).includes("沒有覆蓋"));

// Pro 登記
await page.click('[data-view="pro"]');
check("pro price+not charging", (await page.textContent("#view-pro")).includes("149") && (await page.textContent("#view-pro")).includes("還沒正式收費"));
await page.fill("#interest-email","test@example.com");
await page.click('#interest-form button[type="submit"]');
check("interest saved", (await page.textContent("#interest-msg")).includes("登記好了"));

// 截圖 390 + 1440（乾淨狀態）
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-390.png" });
await page.setViewportSize({ width: 1440, height: 900 });
await page.reload({ waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainW = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("1440 no overflow + wide content", overflow<=0 && mainW>=1100, `overflow=${overflow} main=${mainW}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-1440.png" });
console.log(log.join("\n"));
console.log(`TOTAL ${log.filter(l=>l.startsWith("PASS")).length} PASS / ${log.filter(l=>l.startsWith("FAIL")).length} FAIL`);
await browser.close();
