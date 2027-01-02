// QA: 需本機 server http://127.0.0.1:8765/ 與 playwright（0050life 安裝）
import { createRequire } from "module";
const require = createRequire(process.env.HOME + "/workspace/0050life/package.json");
const { chromium } = require("playwright");
const base = process.env.QA_BASE || "http://127.0.0.1:8765/";
import { readdirSync, readFileSync, existsSync } from "fs";
const shells = readdirSync(process.env.HOME + "/.cache/ms-playwright")
  .filter(d => d.startsWith("chromium_headless_shell-")).sort();
const browser = await chromium.launch({ executablePath: process.env.HOME
  + "/.cache/ms-playwright/" + shells[shells.length-1]
  + "/chrome-headless-shell-linux64/chrome-headless-shell", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const qaEvents = [];
await page.route("**/api/event", async route => {
  try { qaEvents.push(JSON.parse(route.request().postData() || "{}")); } catch(e) {}
  return route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true }) });
});
const log = [];
const check = (name, ok, extra="") => { log.push(`${ok?"PASS":"FAIL"} ${name} ${extra}`); if(!ok) process.exitCode=1; };
page.on("dialog", d => d.accept());
page.on("pageerror", e => check("no pageerror", false, String(e)));
// 選科走首頁分類目錄：點科直接開始練，再回首頁驗切換（2026-12-30 UI 重排）
const switchExam = async code => {
  await page.click('[data-view="home"]');
  await page.fill("#catalog-search", "");
  await page.click(`.catalog-row[data-exam="${code}"]`);
  await page.waitForSelector("#view-practice.active .option");
  await page.click('[data-view="home"]');
  await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中")
    && document.querySelectorAll("#section-list .bar-row").length > 0);
};
const todayStr = await page.evaluate(() => { const d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }).catch(()=>null);
await page.goto(base, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
check("home 00100 total 1,045", (await page.textContent("#total-count")).includes("1,045"));
let overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow", overflow <= 0, `overflow=${overflow}`);
const flowInfo = await page.evaluate(() => ({
  homeBars: document.querySelectorAll("#section-list .bar-row").length,
  homeBarSum: [...document.querySelectorAll("#section-list .bar-row")].reduce((s,b)=>s+Number(b.dataset.count),0),
  title: document.querySelector("#home-title").textContent,
  catalogRows: document.querySelectorAll(".catalog-row").length,
  searchTop: document.querySelector("#catalog-search").getBoundingClientRect().top,
  visibleChars: document.body.innerText.length,
}));
check("home catalog first + section bars + short title", flowInfo.catalogRows===24
  && flowInfo.homeBars>0 && flowInfo.homeBarSum===1045
  && flowInfo.title.includes("選你的科") && flowInfo.searchTop<844, JSON.stringify(flowInfo));

// 分類目錄：搜尋過濾、類群分組、目前標記、點科直接練
const headerBtns = await page.evaluate(() => document.querySelectorAll("header [data-exam], .exam-btn").length);
check("no exam button row in header", headerBtns===0, `count=${headerBtns}`);
check("current strip shows exam", (await page.textContent(".current-strip")).includes("冷凍空調裝修丙級"));
// 2026-12-18：換職類做大（首屏第一步）、導覽一列不換行、信箱不露出地址
const entryInfo = await page.evaluate(() => {
  const chips = [...document.querySelectorAll(".chip")];
  const mailLinks = [...document.querySelectorAll('a[href^="mailto:"]')];
  const search = document.querySelector("#catalog-search");
  return {
    searchH: search.getBoundingClientRect().height,
    titleFont: parseFloat(getComputedStyle(document.querySelector("#home-title")).fontSize),
    groupTabs: document.querySelectorAll(".group-tab").length,
    chipTops: [...new Set(chips.map(c => Math.round(c.getBoundingClientRect().top)))],
    chipCount: chips.length,
    bodyText: document.body.innerText,
    mailLabels: mailLinks.map(a => a.textContent.trim()),
  };
});
check("catalog search big + group index", entryInfo.searchH >= 48 && entryInfo.titleFont >= 26
  && entryInfo.groupTabs === 8, JSON.stringify(entryInfo));
check("nav chips one row 390", entryInfo.chipCount === 6 && entryInfo.chipTops.length === 1,
  JSON.stringify(entryInfo.chipTops));
check("email hidden, label 聯絡信箱", !entryInfo.bodyText.includes("mumu9988@muse.ai")
  && entryInfo.mailLabels.length >= 2 && entryInfo.mailLabels.every(s => s === "聯絡信箱"),
  JSON.stringify(entryInfo.mailLabels));
const catalogInfo = await page.evaluate(() => ({
  rows: document.querySelectorAll(".catalog-row").length,
  groups: [...document.querySelectorAll(".catalog-group-title")].map(g=>g.textContent),
  selected: document.querySelector(".catalog-row.selected")?.dataset.exam,
  selectedMark: document.querySelector(".catalog-row.selected")?.textContent.includes("目前"),
  minRowH: Math.min(...[...document.querySelectorAll(".catalog-row")].map(r=>r.getBoundingClientRect().height)),
  counts: [...document.querySelectorAll(".catalog-row .catalog-meta")].map(m=>m.textContent.trim()),
}));
check("catalog 24 exams grouped 7類群照序", catalogInfo.rows===24
  && catalogInfo.groups.join("|")==="餐飲3 科|水電・空調4 科|資訊・商業5 科|汽機車2 科|電機・電子3 科|生活服務5 科|機械操作2 科",
  JSON.stringify(catalogInfo.groups));
check("catalog selected marked + row>=48 + counts", catalogInfo.selected==="00100" && catalogInfo.selectedMark
  && catalogInfo.minRowH>=48 && catalogInfo.counts.some(c=>c.includes("1,045"))
  && catalogInfo.counts.some(c=>c.includes("973")) && catalogInfo.counts.some(c=>c.includes("1,250")), JSON.stringify(catalogInfo));
const catalogOrder = await page.evaluate(() =>
  [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam).join(","));
check("catalog order 組內熱門序+葷素相鄰",
  catalogOrder==="07602,07601,07700,00700,007002,00100,01600,14900,18100,11800,118002,12000,02000,14500,02800,01300,01000,17800,10000,100002,06700,06000,15100,06100",
  catalogOrder);
await page.fill("#catalog-search", "冷氣");
const aliasRows = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 別名 冷氣 -> 00100", aliasRows.join()==="00100", aliasRows.join());
await page.fill("#catalog-search", "水電");
const aliasRows2 = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 水電 -> 室內丙乙/自來水", aliasRows2.join()==="00700,007002,01600", aliasRows2.join());
await page.fill("#catalog-search", "中餐");
const searchRows = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 中餐 -> 葷/素 only", searchRows.join()==="07602,07601", searchRows.join());
await page.click('.catalog-row[data-exam="07602"]');
await page.waitForSelector("#view-practice.active .option");
await page.click('[data-view="home"]');
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("catalog pick switches exam+task", (await page.textContent("#home-kicker")).includes("中餐烹調-葷食")
  && (await page.textContent("#total-count")).includes("1,345")
  && (await page.textContent("#practice-title")).includes("今日任務"));
await switchExam("00100");
check("catalog switch back 00100", (await page.textContent("#total-count")).includes("1,045"));

// 切換室內配線
await switchExam("00700");
check("switch 00700 total 1,013", (await page.textContent("#total-count")).includes("1,013"));
check("00700 excluded note 全收", (await page.textContent("#excluded-note")).includes("617 題全收"));

// 考試日期倒數：設 30 天後
const future = await page.evaluate(() => { const d=new Date(); d.setDate(d.getDate()+30);
  return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); });
await page.evaluate(()=>{document.querySelector("#exam-date").closest("details").open=true;}); await page.fill("#exam-date", future);
await page.click("#exam-date-save");
check("countdown 30", (await page.textContent("#coach")).includes("30") && (await page.textContent("#coach")).includes("距離考試"));
check("coach plain 刷得完 sentence", (await page.textContent("#coach")).includes("刷得完"));
check("coach pace judge 天數", /約 \d+ 天刷完一輪/.test(await page.textContent("#coach")), (await page.textContent("#coach")).trim().slice(0,80));

// 每日任務配題：錯題優先（先塞 2 題錯題進 00700）
const wrongIds = await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="00700").slice(0,2);
  const w = {}; qs.forEach(q=>w[q.id]={count:1,streak:0,last:"2026-01-01"});
  localStorage.setItem("eq2_00700_wrong", JSON.stringify(w));
  return qs.map(q=>q.stem);
});
check("daily task quota title 34", (await page.textContent("#practice-title")).includes("今日任務 34 題"));
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const firstStem = await page.textContent("#practice-area .stem");
const secondCheck = await page.evaluate(() => document.querySelector("#practice-area .note").textContent);
check("daily task starts, wrong-first pool", wrongIds.includes(firstStem.trim()), firstStem.trim().slice(0,30));
check("daily task quota 34 (1013/30) 5題組", secondCheck.includes("第 1／5 題"), secondCheck.trim());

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
check("streak 2", (await page.textContent("#coach")).includes("連續練了") && (await page.textContent("#coach")).includes("2 天"));

// 弱點統計：塞某章節 stats（seen 10 correct 2）
await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="00700" && q.section_no==="02").slice(0,5);
  const st = {}; qs.forEach(q=>st[q.id]={seen:2,correct:0});
  const cur = JSON.parse(localStorage.getItem("eq2_00700_stats")||"{}");
  localStorage.setItem("eq2_00700_stats", JSON.stringify(Object.assign(cur, st)));
});
await page.reload({ waitUntil: "networkidle" });
const weakText = await page.textContent("#weak-list");
check("weak list shows section+acc", weakText.includes("工具使用") && weakText.includes("答對率"), weakText.trim().slice(0,60));
check("weak judge 先練哪章+已練", weakText.includes("先練「工具使用」") && /已練 \d+\/\d+/.test(weakText), weakText.trim().slice(0,80));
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
    loadedParts: Object.keys(window.__Q_PARTS||{}),
    common: ["90006","90007","90008","90009"].map(c=>all.filter(q=>q.code===c).length),
  };
});
check("bank composition lazy only current+common", mockComp.pro007===617 && mockComp.pro001===0 && mockComp.common.join()==="100,100,99,97" && mockComp.loadedParts.includes("00700") && mockComp.loadedParts.includes("common") && !mockComp.loadedParts.includes("02000"), JSON.stringify(mockComp));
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
check("mock judge 差幾題+假設行", /再多對 \d+ 題就及格|超過及格線/.test(mockText)
  && mockText.includes("每題 1.25 分、60 分及格（答對 48 題）"), mockText.trim().slice(0,120));
check("estimate judge 差幾題", /約再多對 \d+ 題就及格|在 60 分及格線上了/.test(mockText), mockText.trim().slice(0,120));
const scoreBarInfo = await page.evaluate(() => ({
  bars: document.querySelectorAll("#mock-area .score-bar svg").length,
  aria: document.querySelector("#mock-area .score-bar")?.getAttribute("aria-label") || "",
  text: document.querySelector("#mock-area .score-bar")?.textContent || "",
}));
check("mock score bar with 60 line", scoreBarInfo.bars===1 && scoreBarInfo.aria.includes("60 分及格")
  && scoreBarInfo.text.includes("60 分及格線"), JSON.stringify(scoreBarInfo));
const recs = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_00700_records")||"[]"));
check("00700 record saved", recs.length===1 && recs[0].total===80, JSON.stringify(recs[0]));
await page.click('[data-view="records"]');
const recText = await page.textContent("#records-area");
check("records estimate judge", recText.includes("及格預估") && /約再多對 \d+ 題就及格|在 60 分及格線上了/.test(recText), recText.trim().slice(0,80));
await page.click('[data-view="mock"]');
check("mock daily limit 00700", (await page.textContent("#mock-area")).includes("今天已經考過了"));

// 切回 00100：模擬考額度獨立、錯題本獨立
await switchExam("00100");
check("back 00100 total", (await page.textContent("#total-count")).includes("1,045"));
await page.click('[data-view="mock"]');
check("00100 mock quota separate", (await page.textContent("#mock-area")).includes("開始模擬考"));
await page.click('[data-view="wrong"]');
const wrong001 = await page.textContent("#wrong-area");
check("00100 wrong book separate", wrong001.includes("錯題本是空的") || !wrong001.includes("室內配線"), wrong001.trim().slice(0,40));

// 及格預估無紀錄時不編數字（00100）
await page.click('[data-view="home"]');
check("estimate needs diag/mock first", (await page.textContent("#coach")).includes("20 題診斷"));

// 每日上限已拆（00100 塞 20，達建議量仍可練 5 題）
await page.evaluate(() => { const d=new Date(); const t=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  localStorage.setItem("eq2_00100_daily", JSON.stringify({date:t,count:20})); });
await page.reload({ waitUntil: "networkidle" });
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
check("no daily limit at quota", (await page.textContent("#practice-area")).includes("第 1／5 題")
  && !(await page.textContent("#practice-area")).includes("今天的份量練完了"));

// 配題情境：無日期20 / 剩30天35 / 剩14天75 / 下限20 / 上限100 / 日期已過與當天 / 兩職類獨立 / 計數與上限一致
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
check("quota no exam date =20", (await page.textContent("#practice-title")).includes("今日任務 20 題"));
check("coach no-date pace judge", (await page.textContent("#coach")).includes("約 53 天刷完一輪"), (await page.textContent("#coach")).trim().slice(0,80));
const dateOffset = n => page.evaluate(n => { const d=new Date(); d.setDate(d.getDate()+n);
  return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }, n);
const setExamDate = async n => { await page.click('[data-view="home"]'); await page.evaluate(()=>{document.querySelector("#exam-date").closest("details").open=true;}); await page.fill("#exam-date", await dateOffset(n)); await page.click("#exam-date-save"); };
await setExamDate(30);
check("quota 30d =35 (1045/30)", (await page.textContent("#practice-title")).includes("今日任務 35 題")
  && (await page.textContent("#coach")).includes("還有 1,045 題沒練過"), await page.textContent("#practice-title"));
await setExamDate(14);
check("quota 14d =75 (1045/14)", (await page.textContent("#practice-title")).includes("今日任務 75 題"), await page.textContent("#practice-title"));
await setExamDate(365);
check("quota floor =20", (await page.textContent("#practice-title")).includes("今日任務 20 題"));
await setExamDate(5);
check("quota cap =100 + warn", (await page.textContent("#practice-title")).includes("今日任務 100 題")
  && (await page.textContent("#coach")).includes("有點趕"));
await setExamDate(-1);
const pastCoach = await page.textContent("#coach");
check("quota past date =100 no negative", (await page.textContent("#practice-title")).includes("今日任務 100 題")
  && pastCoach.includes("考試日期過了") && !pastCoach.includes("-1"), pastCoach.trim().slice(0,60));
await setExamDate(0);
check("quota exam today =100", (await page.textContent("#practice-title")).includes("今日任務 100 題")
  && (await page.textContent("#coach")).includes("今天考試"));
await setExamDate(30);
await switchExam("00700");
check("quota per-exam independent 00700=20", (await page.textContent("#practice-title")).includes("今日任務 20 題"));
await switchExam("00100");
check("quota per-exam independent 00100=35", (await page.textContent("#practice-title")).includes("今日任務 35 題"));
await page.evaluate(() => { const d=new Date(); const t=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  localStorage.setItem("eq2_00100_daily", JSON.stringify({date:t,count:20})); });
await page.reload({ waitUntil: "networkidle" });
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const midNote = await page.textContent("#practice-area .note");
check("quota suggestion 20/35, session 5", midNote.includes("第 1／5 題"), midNote.trim());
await page.evaluate(() => { const d=new Date(); const t=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  localStorage.setItem("eq2_00100_daily", JSON.stringify({date:t,count:35})); });
await page.reload({ waitUntil: "networkidle" });
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
check("quota reached still practice 35/35", (await page.textContent("#practice-area")).includes("第 1／5 題"));

// 中餐烹調葷/素：切換、總題數、配題、答題、模擬考組成 48+16+16
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await switchExam("07602");
check("switch 07602 total 1,345", (await page.textContent("#total-count")).includes("1,345")
  && (await page.textContent("#total-note")).includes("食品安全衛生及營養 306"), await page.textContent("#total-note"));
check("07602 old-copy note", (await page.textContent("#excluded-note")).includes("舊版副本"));
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 5 exams", overflow <= 0, `overflow=${overflow}`);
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
await switchExam("07601");
check("switch 07601 total 1,207", (await page.textContent("#total-count")).includes("1,207")
  && (await page.textContent("#excluded-note")).includes("官方刪的 2 題"), await page.textContent("#excluded-note"));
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
check("bad code rejected, no overwrite", afterBad===before && (await page.textContent("#code-msg")).includes("沒有動你現在的進度"));

// Pro 登記
await page.click('[data-view="pro"]');
check("pro price+not charging", (await page.textContent("#view-pro")).includes("149") && (await page.textContent("#view-pro")).includes("還沒開始收費"));
await page.fill("#interest-email","test@example.com");
await page.click('#interest-form button[type="submit"]');
check("interest saved", (await page.textContent("#interest-msg")).includes("登記好了"));

// 許願投票：mock /api/wish（不污染正式站票數），投票→票數+1→重複不重計→排名
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
const wishState = { votes: { "汽車修護乙級": 5, "中餐烹調乙級": 3 }, emails: new Set() };
await page.route("**/api/wish", async route => {
  const req = route.request();
  if (req.method() === "GET")
    return route.fulfill({ contentType: "application/json",
      body: JSON.stringify({ ok: true, votes: wishState.votes }) });
  const body = JSON.parse(req.postData() || "{}");
  let duplicate = false;
  if (body.email) {
    const k = body.name + ":" + body.email.toLowerCase();
    if (wishState.emails.has(k)) duplicate = true; else wishState.emails.add(k);
  }
  if (!duplicate) wishState.votes[body.name] = (wishState.votes[body.name] || 0) + 1;
  return route.fulfill({ contentType: "application/json", body: JSON.stringify(
    { ok: true, duplicate, name: body.name, count: wishState.votes[body.name], votes: wishState.votes }) });
});
await page.click(".wish-fold summary");
await page.waitForSelector("#wish-list .wish-row");
await page.evaluate(() => document.querySelector(".wish").scrollIntoView());
await page.waitForFunction(() => document.querySelector("#wish-list").textContent.includes("5 票"));
const wishInfo = await page.evaluate(() => ({
  rows: document.querySelectorAll(".wish-row").length,
  title: document.querySelector(".wish-fold summary").textContent,
  first: document.querySelector(".wish-row").textContent.replace(/\s+/g, " "),
}));
check("wish 3 candidates + counts", wishInfo.rows === 3 && wishInfo.title.includes("沒有你的科")
  && wishInfo.first.includes("汽車修護乙級") && wishInfo.first.includes("5 票"), JSON.stringify(wishInfo));
await page.click('[data-wish="汽車修護乙級"]');
await page.waitForFunction(() => document.querySelector("#wish-msg").textContent.includes("收到了"));
const wishMsg1 = await page.textContent("#wish-msg");
check("wish vote +1 and rank", wishMsg1.includes("6 票") && wishMsg1.includes("排第 1 名"), wishMsg1);
const wishBtnState = await page.evaluate(() => {
  const b = document.querySelector('[data-wish="汽車修護乙級"]');
  return { disabled: b.disabled, label: b.textContent, voted: localStorage.getItem("eq_wish_voted") };
});
check("wish voted marked, no revote", wishBtnState.disabled && wishBtnState.label.includes("已投票")
  && wishBtnState.voted.includes("汽車修護乙級"), JSON.stringify(wishBtnState));
await page.fill("#wish-email", "wish@example.com");
await page.fill("#wish-other-name", "配電線路裝修");
await page.click("#wish-other-btn");
await page.waitForFunction(() => document.querySelector("#wish-msg").textContent.includes("配電線路裝修"));
const wishMsg3 = await page.textContent("#wish-msg");
check("wish custom name vote + email + rank3", wishMsg3.includes("1 票") && wishMsg3.includes("排第 3 名") && wishMsg3.includes("上線時寄信通知"), wishMsg3);
check("wish mock totals", wishState.votes["汽車修護乙級"] === 6
  && wishState.votes["配電線路裝修"] === 1, JSON.stringify(wishState.votes));
await page.evaluate(() => document.querySelector(".wish").scrollIntoView());
await page.screenshot({ path: "preview-wish-390.png" });
await page.evaluate(()=>{document.querySelector(".wish-fold").open=false;});
await page.unroute("**/api/wish");

// 深連結 ?exam= 切職類且不清除進度；無效代號忽略
await page.evaluate(() => {
  localStorage.setItem("eq2_exam", "00100");
  const w = {}; w["00700-01-1"] = { count: 1, streak: 0, last: "2026-01-01" };
  localStorage.setItem("eq2_00700_wrong", JSON.stringify(w));
});
await page.goto(base + "?exam=00700", { waitUntil: "networkidle" });
check("deep link switches exam", (await page.textContent("#home-kicker")).includes("室內配線丙級")
  && (await page.textContent("#total-count")).includes("1,013"));
check("deep link keeps progress", (await page.textContent("#wrong-status")).includes("今天到期 1 題"),
  await page.textContent("#wrong-status"));
await page.goto(base + "?exam=99999", { waitUntil: "networkidle" });
check("deep link invalid code ignored", (await page.textContent("#home-kicker")).includes("室內配線丙級"));
const footerLinks = await page.evaluate(() =>
  [...document.querySelectorAll("footer a")].map(a => a.getAttribute("href")));
check("footer exam text links", ["00100", "00700", "07602", "07601", "01000", "11800", "118002", "07700", "10000", "01300", "01600", "02000", "14500", "15100", "17800", "14900", "02800", "06100", "18100", "12000", "007002", "06700", "100002", "06000"]
  .every(c => footerLinks.includes("/exam/" + c + "/")), footerLinks.join(","));

// 含圖題（2026-12-18 00700、2026-12-19 01300、2026-12-20 01600、2026-12-21 02000、2026-12-22 14500、2026-12-23 15100）：排除題裁圖收回，圖片檔都在、錯題本與練習都顯示
const imgBank = await page.evaluate(async () => {
  for (const code of ["01300","01600","02000","14500","15100"]) {
    if (!window.__Q_PARTS[code]) await new Promise((res, rej) => {
      const s=document.createElement("script"); s.src="data/q/"+code+".js";
      s.onload=res; s.onerror=rej; document.head.appendChild(s); });
  }
  const allParts = ["00700","01300","01600","02000","14500","15100"]
    .flatMap(c => window.__Q_PARTS[c]);
  const qs = allParts.filter(q => q.images || q.option_images);
  const paths = qs.flatMap(q => [...(q.images || []), ...(q.option_images || []).filter(Boolean)]);
  const bad = [];
  for (const src of paths) {
    const r = await fetch(src, { method: "HEAD" }).catch(() => null);
    if (!r || !r.ok) bad.push(src);
  }
  const sec01 = allParts.filter(q => q.exam === "00700" && q.section_no === "01").length;
  const sec013 = allParts.filter(q => q.exam === "01300" && q.section_no === "01").length;
  const sec016 = allParts.filter(q => q.exam === "01600" && q.section_no === "01").length;
  return { qCount: qs.length, imgCount: paths.length, bad, sec01, sec013, sec016,
           codes: [...new Set(qs.map(q => q.code))].sort().join(",") };
});
check("image questions bank 340q/513img files ok", imgBank.qCount === 340 && imgBank.imgCount === 513
  && imgBank.bad.length === 0 && imgBank.codes === "00700,01300,01600,02000,14500,15100" && imgBank.sec01 === 49 && imgBank.sec013 === 61 && imgBank.sec016 === 109, JSON.stringify(imgBank));
await page.evaluate(() => {
  const w = { "00700-01-1": {count:3,streak:0,last:"2026-01-01"},
              "00700-01-7": {count:2,streak:0,last:"2026-01-01"},
              "00700-18-5": {count:1,streak:0,last:"2026-01-01"} };
  localStorage.setItem("eq2_00700_wrong", JSON.stringify(w));
});
await page.reload({ waitUntil: "networkidle" });
await page.click('[data-view="wrong"]');
await page.waitForSelector("#wrong-area .wrong-item");
const wrongImg = await page.evaluate(() => ({
  items: document.querySelectorAll("#wrong-area .wrong-item").length,
  stemFigs: document.querySelectorAll("#wrong-area .q-fig img").length,
  optImgs: document.querySelectorAll("#wrong-area .opt-img").length,
  loaded: [...document.querySelectorAll("#wrong-area img")].every(i => i.complete && i.naturalWidth > 0),
}));
check("wrong book shows stem+option images", wrongImg.items === 3 && wrongImg.stemFigs === 2
  && wrongImg.optImgs === 1 && wrongImg.loaded, JSON.stringify(wrongImg));
await page.click("#go-wrong-practice");
await page.waitForSelector("#practice-area .option");
await page.waitForFunction(() => [...document.querySelectorAll("#practice-area .opt-img")]
  .every(i => i.complete && i.naturalWidth > 0));
const pracImg = await page.evaluate(() => ({
  stem: document.querySelector("#practice-area .stem").textContent,
  optImgs: document.querySelectorAll("#practice-area .option .opt-img").length,
  loaded: [...document.querySelectorAll("#practice-area .opt-img")].every(i => i.complete && i.naturalWidth > 0),
  overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  optH: Math.min(...[...document.querySelectorAll("#practice-area .option")].map(b => b.getBoundingClientRect().height)),
}));
check("practice symbol options render", pracImg.stem.includes("交流伏特計") && pracImg.optImgs === 4
  && pracImg.loaded && pracImg.overflow <= 0 && pracImg.optH >= 44, JSON.stringify(pracImg));
await page.click("#practice-area .option >> nth=2");
await page.waitForSelector("#next-q");
check("practice symbol answer correct", (await page.textContent("#feedback")).includes("答對了"));
await page.click("#next-q");
await page.waitForSelector("#practice-area .q-fig img");
const stemFig = await page.evaluate(() => {
  const img = document.querySelector("#practice-area .q-fig img");
  return { alt: img.alt, loaded: img.complete && img.naturalWidth > 0,
           overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
});
check("practice stem figure renders", stemFig.loaded && stemFig.alt.includes("題目附圖") && stemFig.overflow <= 0,
  JSON.stringify(stemFig));


// 選章節練習＋練錯題（2026-12-18）：首頁章節列可點、只出該章、進度整合、離開小結、每日練習頁清單、深連結、9 科抽驗、錯題排序與移出
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
const answerCurrent = async (correct) => {
  const ans = await page.evaluate(() => {
    const stem = document.querySelector("#practice-area .stem").textContent.trim();
    const q = window.QUESTION_BANK.questions.find(q => q.stem === stem);
    return q ? q.answer : 1;
  });
  await page.click(`#practice-area .option >> nth=${correct ? ans - 1 : ans % 4}`);
  await page.waitForSelector("#next-q");
};
await page.evaluate(() => document.querySelectorAll("details.fold").forEach(d => d.open = true));
const homeChapter = await page.evaluate(() => {
  const rows = [...document.querySelectorAll("#section-list .chapter-row")];
  const fault = rows.find(r => r.dataset.section.endsWith("|故障排除"));
  return { rows: rows.length,
    sum: rows.reduce((s, r) => s + Number(r.dataset.count), 0),
    minH: Math.min(...rows.map(r => r.getBoundingClientRect().height)),
    groups: [...document.querySelectorAll("#section-list .chapter-group")].map(g => g.textContent),
    faultText: fault ? fault.textContent.replace(/\s+/g, " ") : "" };
});
check("home chapter rows clickable+grouped", homeChapter.rows === 12 && homeChapter.sum === 1045
  && homeChapter.minH >= 48 && homeChapter.groups.join() === "專業科目（649 題）,共同科目（396 題）"
  && homeChapter.faultText.includes("127 題") && homeChapter.faultText.includes("已練 0/127")
  && homeChapter.faultText.includes("練這章"), JSON.stringify(homeChapter));
await page.click('#section-list .chapter-row[data-section$="|故障排除"]');
await page.waitForSelector("#practice-area .option");
const chapterHead = await page.textContent("#practice-area");
check("chapter practice only that chapter", chapterHead.includes("章節練習・故障排除")
  && chapterHead.includes("第 1／5 題"), chapterHead.trim().slice(0, 80));
await answerCurrent(true); await page.click("#next-q");
await answerCurrent(true); await page.click("#next-q");
await answerCurrent(false);
await page.click("#leave-practice");
const leaveSummary = await page.textContent("#practice-area");
check("leave summary right/answered+chapter progress", leaveSummary.includes("先到這裡")
  && leaveSummary.includes("2/3") && leaveSummary.includes("已練 3/127")
  && leaveSummary.includes("繼續練這章"), leaveSummary.trim().slice(0, 100));
const afterChapter = await page.evaluate(() => ({
  daily: JSON.parse(localStorage.getItem("eq2_00100_daily") || "{}").count,
  wrong: Object.keys(JSON.parse(localStorage.getItem("eq2_00100_wrong") || "{}")).length,
  days: JSON.parse(localStorage.getItem("eq2_00100_days") || "[]").length,
}));
check("chapter progress integrated daily+wrong+streak", afterChapter.daily === 3
  && afterChapter.wrong === 1 && afterChapter.days === 1, JSON.stringify(afterChapter));
await page.click('[data-view="home"]');
const faultAfter = await page.evaluate(() =>
  document.querySelector('#section-list .chapter-row[data-section$="|故障排除"]').textContent);
check("home chapter seen updated 3/127", faultAfter.includes("已練 3/127"), faultAfter.replace(/\s+/g, " "));
// 每日練習頁：今日任務＋章節清單
await page.click('[data-view="practice"]');
const hub = await page.evaluate(() => ({
  text: document.querySelector("#practice-area").textContent,
  rows: document.querySelectorAll("#practice-area .chapter-row").length,
}));
check("practice hub daily+chapter list", hub.text.includes("開始練 5 題")
  && hub.text.includes("選一章練") && hub.rows === 12, hub.text.trim().slice(0, 60));
await page.click('#practice-area .chapter-row[data-section$="|識圖與製圖"]');
await page.waitForSelector("#practice-area .option");
check("hub chapter starts", (await page.textContent("#practice-area")).includes("章節練習・識圖與製圖"));
await page.click("#leave-practice");
// 深連結 chapter 直接開該章；無效章節回首頁
await page.goto(base + "?exam=00100&chapter=" + encodeURIComponent("冷媒系統處理"), { waitUntil: "networkidle" });
await page.waitForSelector("#practice-area .option");
check("deep link chapter opens practice", (await page.textContent("#practice-area")).includes("章節練習・冷媒系統處理"));
await page.goto(base + "?exam=00100&chapter=" + encodeURIComponent("不存在的章"), { waitUntil: "networkidle" });
check("deep link invalid chapter stays home", (await page.textContent("#home-kicker")).includes("冷凍空調裝修丙級")
  && await page.evaluate(() => document.querySelector("#view-home").classList.contains("active")));
// 15 科章節列抽驗（含專屬共用科目章節）
const chapterExpect = { "00100": 1045, "00700": 1013, "07602": 1345, "07601": 1207,
  "01000": 973, "11800": 1250, "07700": 1214, "10000": 1054, "01300": 996, "01600": 1109, "02000": 1161, "14500": 995, "15100": 996, "17800": 1017, "14900": 1158, "02800": 1047, "06100": 996, "18100": 1018, "118002": 1278, "12000": 1108, "007002": 1235, "06700": 1303, "100002": 1400, "06000": 1134 };
for (const [code, total] of Object.entries(chapterExpect)) {
  await page.goto(base + "?exam=" + code, { waitUntil: "networkidle" });
  await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中")
    && document.querySelectorAll("#section-list .bar-row").length > 0);
  const info = await page.evaluate(() => {
    const rows = [...document.querySelectorAll("#section-list .chapter-row")];
    return { rows: rows.length, sum: rows.reduce((s, r) => s + Number(r.dataset.count), 0),
      sections: rows.map(r => r.dataset.section.split("|")[1]),
      groups: [...document.querySelectorAll("#section-list .chapter-group")].map(g => g.textContent) };
  });
  check("chapter rows " + code + " sum=" + total, info.sum === total && info.rows >= (code === "15100" ? 7 : code === "06100" ? 8 : code === "14900" ? 9 : 10),
    JSON.stringify(info.groups));
  if (code === "07602") check("07602 food chapters", info.sections.includes("食品安全衛生"));
  if (code === "11800") check("11800 info chapters", info.sections.includes("資訊運算"));
  if (code === "10000") check("10000 beauty chapters", info.sections.includes("化粧品認識"));
  if (code === "06700") check("06700 chapters", info.sections.includes("燙髮") && info.sections.includes("頭髮生理") && info.sections.includes("化粧品認識"));
  if (code === "100002") check("100002 chapters", info.sections.includes("人體生理學概要") && info.sections.includes("彩粧造型設計") && info.sections.includes("化粧品認識"));
  if (code === "06000") check("06000 chapters", info.sections.includes("修剃臉部") && info.sections.includes("修剪頭髮") && info.sections.includes("化粧品認識"));
  if (code === "01300") check("01300 chapters", info.sections.includes("識圖與繪圖") && info.sections.includes("控制電路裝配"));
  if (code === "01600") check("01600 chapters", info.sections.includes("施工圖說") && info.sections.includes("管路檢驗"));
  if (code === "02000") check("02000 chapters", info.sections.includes("汽車引擎修護") && info.sections.includes("汽車電系修護"));
  if (code === "14500") check("14500 chapters", info.sections.includes("檢查、調整及更換引擎相關裝備") && info.sections.includes("檢查、調整及更換煞車系統相關裝備"));
  if (code === "15100") check("15100 chapters", info.sections.includes("操作技術") && info.sections.includes("安全與防護") && info.sections.includes("基本保養檢查"));
  if (code === "17800") check("17800 chapters", info.sections.includes("身體照顧") && info.sections.includes("生活照顧") && info.sections.includes("職業倫理"));
  if (code === "14900") check("14900 chapters", info.sections.includes("平時會計處理程序") && info.sections.includes("期末會計處理程序") && info.sections.includes("相關法令之規定"));
  if (code === "02800") check("02800 chapters", info.sections.includes("電子學") && info.sections.includes("電工學") && info.sections.includes("電子電機識圖"));
  if (code === "06100") check("06100 chapters", info.sections.includes("作業之準備與檢點") && info.sections.includes("吊掛、操作與指揮") && info.sections.includes("安全衛生法規"));
  if (code === "18100") check("18100 chapters", info.sections.includes("零售概論") && info.sections.includes("顧客服務作業") && info.sections.includes("櫃台作業"));
  if (code === "118002") check("118002 chapters", info.sections.includes("電腦概論") && info.sections.includes("資訊安全") && info.sections.includes("資訊運算"));
  if (code === "007002") check("007002 chapters", info.sections.includes("電動機工程裝修") && info.sections.includes("工程識圖繪製") && info.sections.includes("變壓器工程裝修"));
  if (code === "12000") check("12000 chapters", info.sections.includes("工作方法") && info.sections.includes("裝配及檢修") && info.sections.includes("資訊運算"));
}
// 練錯題：按鈕只在有錯題時出現、到期先出、同日連對不畢業、7天到期答對才移出
await page.evaluate(() => localStorage.clear());
await page.goto(base + "?exam=00100", { waitUntil: "networkidle" });
await page.click('[data-view="wrong"]');
check("wrong practice btn hidden when empty",
  await page.evaluate(() => !document.querySelector("#go-wrong-practice")));
const seededWrong = await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q => q.exam === "00100").slice(0, 3);
  const w = {};
  w[qs[0].id] = { count: 5, streak: 0, last: "2026-01-01" };
  w[qs[1].id] = { count: 3, streak: 0, last: "2026-01-01" };
  w[qs[2].id] = { count: 1, streak: 0, last: "2026-01-01" };
  localStorage.setItem("eq2_00100_wrong", JSON.stringify(w));
  return qs.map(q => q.stem);
});
await page.click('[data-view="home"]');
await page.click('[data-view="wrong"]');
check("wrong practice btn shows count",
  (await page.textContent("#go-wrong-practice")).includes("練錯題（3 題，先練 5 題）"));
await page.click("#go-wrong-practice");
await page.waitForSelector("#practice-area .option");
const wrongHead = await page.textContent("#practice-area");
const wrongFirst = (await page.textContent("#practice-area .stem")).trim();
check("wrong practice most-wrong first", wrongHead.includes("錯題練習")
  && wrongFirst === seededWrong[0], wrongFirst.slice(0, 30));
for (let i = 0; i < 3; i++) { await answerCurrent(true); await page.click("#next-q"); }
const wrongSummary = await page.textContent("#practice-area");
check("wrong summary + still 3 left after 1 correct", wrongSummary.includes("3/3")
  && wrongSummary.includes("錯題本還剩 3 題"), wrongSummary.trim().slice(0, 100));
await page.click("#again-practice");
await page.waitForSelector("#practice-area .option");
for (let i = 0; i < 3; i++) { await answerCurrent(true); await page.click("#next-q"); }
const wrongSummary2 = await page.textContent("#practice-area");
const wrongLeft = await page.evaluate(() =>
  Object.keys(JSON.parse(localStorage.getItem("eq2_00100_wrong") || "{}")).length);
check("same-day correct does not graduate", wrongSummary2.includes("錯題本還剩 3 題")
  && wrongLeft === 3, wrongSummary2.trim().slice(0, 100));
// 模擬 7 天到期（stage=2, due=今天）再答對 -> 畢業移出
await page.evaluate(() => {
  const w = JSON.parse(localStorage.getItem("eq2_00100_wrong"));
  const d=new Date(); const t=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  for (const id in w) { w[id].stage = 2; w[id].due = t; }
  localStorage.setItem("eq2_00100_wrong", JSON.stringify(w));
});
await page.click("#again-practice");
await page.waitForSelector("#practice-area .option");
for (let i = 0; i < 3; i++) { await answerCurrent(true); await page.click("#next-q"); }
const wrongSummary3 = await page.textContent("#practice-area");
check("wrong graduated at 7d due correct", wrongSummary3.includes("錯題本還剩 0 題"),
  wrongSummary3.trim().slice(0, 100));
await page.click('[data-view="wrong"]');
check("wrong book empty after practice",
  (await page.textContent("#wrong-area")).includes("錯題本是空的")
  && await page.evaluate(() => !document.querySelector("#go-wrong-practice")));

// 電器修護 01000：切換、總題數、排除註記、搜尋、配題、錯題優先、答題、模擬考 64+16 全程、成績/預估、錯題本獨立
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.fill("#catalog-search", "電器");
const search010 = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 電器 -> 01000 only", search010.join()==="01000", search010.join());
await page.click('.catalog-row[data-exam="01000"]');
await page.waitForSelector("#view-practice.active .option");
await page.click('[data-view="home"]');
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("switch 01000 total 973", (await page.textContent("#home-kicker")).includes("電器修護丙級")
  && (await page.textContent("#total-count")).includes("973")
  && (await page.textContent("#total-note")).includes("專業 577"), await page.textContent("#total-note"));
check("01000 excluded note 26", (await page.textContent("#excluded-note")).includes("26 題")
  && (await page.textContent("#excluded-note")).includes("版次核對中"), await page.textContent("#excluded-note"));
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 01000", overflow <= 0, `overflow=${overflow}`);
await setExamDate(30);
check("01000 quota 30d =33 (973/30)", (await page.textContent("#practice-title")).includes("今日任務 33 題"), await page.textContent("#practice-title"));
const wrong010 = await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="01000").slice(0,2);
  const w = {}; qs.forEach(q=>w[q.id]={count:1,streak:0,last:"2026-01-01"});
  localStorage.setItem("eq2_01000_wrong", JSON.stringify(w));
  return qs.map(q=>q.stem);
});
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const first010 = await page.textContent("#practice-area .stem");
check("01000 daily wrong-first", wrong010.includes(first010.trim()), first010.trim().slice(0,30));
await page.click("#practice-area .option >> nth=0");
await page.waitForSelector("#next-q");
const daily010 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_01000_daily")||"{}"));
check("01000 answer counted", daily010.count===1, JSON.stringify(daily010));
await page.click('[data-view="mock"]');
const mockIntro010 = await page.textContent("#mock-area");
check("01000 mock intro 64+16", mockIntro010.includes("專業 64 題") && mockIntro010.includes("共同科目每科 4 題"), mockIntro010.trim().slice(0,80));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
for (let i=0;i<80;i++){
  await page.click("#mock-area .option >> nth=0");
  if(i<79) await page.click("#mock-next");
}
await page.click("#mock-submit");
await page.waitForSelector("#mock-area .bigstat");
const mockText010 = await page.textContent("#mock-area");
check("01000 mock score+estimate", /分/.test(mockText010) && mockText010.includes("及格預估"), mockText010.trim().slice(0,60));
const recs010 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_01000_records")||"[]"));
check("01000 mock record total 80", recs010.length===1 && recs010[0].total===80, JSON.stringify(recs010[0]));
await page.click('[data-view="records"]');
check("01000 records estimate+streak", (await page.textContent("#records-area")).includes("及格預估")
  && (await page.textContent("#records-area")).includes("連續練"));
await page.click('[data-view="wrong"]');
check("01000 wrong book has items", !(await page.textContent("#wrong-area")).includes("錯題本是空的"));

// 電腦軟體應用 11800：搜尋切換、總題數（含 90011 資訊共用 106）、排除註記、配題、錯題優先、模擬考 48+16+16 全程、成績/錯題本
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.fill("#catalog-search", "電腦軟體");
const search118 = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 電腦軟體 -> 丙+乙", search118.join()==="11800,118002", search118.join());
await page.click('.catalog-row[data-exam="11800"]');
await page.waitForSelector("#view-practice.active .option");
await page.click('[data-view="home"]');
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("switch 11800 total 1,250", (await page.textContent("#home-kicker")).includes("電腦軟體應用丙級")
  && (await page.textContent("#total-count")).includes("1,250")
  && (await page.textContent("#total-note")).includes("專業 748")
  && (await page.textContent("#total-note")).includes("資訊相關職類共用工作項目 106"), await page.textContent("#total-note"));
check("11800 excluded note 14 flow/code", (await page.textContent("#excluded-note")).includes("14 題")
  && (await page.textContent("#excluded-note")).includes("要看圖"), await page.textContent("#excluded-note"));
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 11800", overflow <= 0, `overflow=${overflow}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-11800-390.png" });
await setExamDate(30);
check("11800 quota 30d =42 (1250/30)", (await page.textContent("#practice-title")).includes("今日任務 42 題"), await page.textContent("#practice-title"));
const wrong118 = await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="11800").slice(0,2);
  const w = {}; qs.forEach(q=>w[q.id]={count:1,streak:0,last:"2026-01-01"});
  localStorage.setItem("eq2_11800_wrong", JSON.stringify(w));
  return qs.map(q=>q.stem);
});
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const first118 = await page.textContent("#practice-area .stem");
check("11800 daily wrong-first", wrong118.includes(first118.trim()), first118.trim().slice(0,30));
await page.click("#practice-area .option >> nth=0");
await page.waitForSelector("#next-q");
const daily118 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_11800_daily")||"{}"));
check("11800 answer counted", daily118.count===1, JSON.stringify(daily118));
await page.click('[data-view="mock"]');
const mockIntro118 = await page.textContent("#mock-area");
check("11800 mock intro 48+16+16", mockIntro118.includes("專業 48 題")
  && mockIntro118.includes("資訊相關職類共用工作項目 16 題")
  && mockIntro118.includes("共同科目每科 4 題"), mockIntro118.trim().slice(0,80));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
const mockStems118 = [];
for (let i=0;i<80;i++){
  mockStems118.push((await page.textContent("#mock-area .stem")).trim());
  await page.click("#mock-area .option >> nth=0");
  if(i<79) await page.click("#mock-next");
}
const comp118 = await page.evaluate((stems) => {
  const byStem = {};
  for (const q of window.QUESTION_BANK.questions) { if (!["11800","info","common"].includes(q.exam)) continue; (byStem[q.stem] = byStem[q.stem] || new Set()).add(q.exam); }
  const counts = { pro:0, info:0, common:0 }; let ambiguous = 0;
  for (const s of stems) {
    const exams = byStem[s];
    if (!exams || exams.size !== 1) { ambiguous++; continue; }
    const e = [...exams][0];
    if (e === "11800") counts.pro++; else if (e === "info") counts.info++; else if (e === "common") counts.common++;
  }
  return { counts, ambiguous };
}, mockStems118);
check("11800 mock composition 48/16/16", comp118.counts.pro+comp118.ambiguous>=48 && comp118.counts.info+comp118.ambiguous>=16 && comp118.counts.common+comp118.ambiguous>=16 && comp118.counts.pro+comp118.counts.info+comp118.counts.common+comp118.ambiguous===80, JSON.stringify(comp118));
await page.click("#mock-submit");
await page.waitForSelector("#mock-area .bigstat");
const mockText118 = await page.textContent("#mock-area");
check("11800 mock score+estimate", /分/.test(mockText118) && mockText118.includes("及格預估"), mockText118.trim().slice(0,60));
const recs118 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_11800_records")||"[]"));
check("11800 mock record total 80", recs118.length===1 && recs118[0].total===80, JSON.stringify(recs118[0]));
await page.click('[data-view="records"]');
check("11800 records estimate+streak", (await page.textContent("#records-area")).includes("及格預估")
  && (await page.textContent("#records-area")).includes("連續練"));
await page.click('[data-view="wrong"]');
check("11800 wrong book has items", !(await page.textContent("#wrong-area")).includes("錯題本是空的"));
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(base + "?exam=11800", { waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainW118 = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("11800 1440 no overflow + wide", overflow<=0 && mainW118>=1100, `overflow=${overflow} main=${mainW118}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-11800-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });


// 烘焙食品 07700：搜尋切換、總題數（含 90010 食品共同 306）、三項共用註記、配題、錯題優先、模擬考 48+16+16 全程、成績/錯題本
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.fill("#catalog-search", "烘焙");
const search077 = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 烘焙 -> 07700 only", search077.join()==="07700", search077.join());
await page.click('.catalog-row[data-exam="07700"]');
await page.waitForSelector("#view-practice.active .option");
await page.click('[data-view="home"]');
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("switch 07700 total 1,214", (await page.textContent("#home-kicker")).includes("烘焙食品丙級")
  && (await page.textContent("#total-count")).includes("1,214")
  && (await page.textContent("#total-note")).includes("專業 512")
  && (await page.textContent("#total-note")).includes("食品安全衛生及營養 306"), await page.textContent("#total-note"));
check("07700 excluded note three-items + 1 image", (await page.textContent("#excluded-note")).includes("麵包、西點蛋糕、餅乾三項共用")
  && (await page.textContent("#excluded-note")).includes("1 題"), await page.textContent("#excluded-note"));
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 07700", overflow <= 0, `overflow=${overflow}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-07700-390.png" });
await setExamDate(30);
check("07700 quota 30d =41 (1214/30)", (await page.textContent("#practice-title")).includes("今日任務 41 題"), await page.textContent("#practice-title"));
const wrong077 = await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="07700").slice(0,2);
  const w = {}; qs.forEach(q=>w[q.id]={count:1,streak:0,last:"2026-01-01"});
  localStorage.setItem("eq2_07700_wrong", JSON.stringify(w));
  return qs.map(q=>q.stem);
});
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const first077 = await page.textContent("#practice-area .stem");
check("07700 daily wrong-first", wrong077.includes(first077.trim()), first077.trim().slice(0,30));
await page.click("#practice-area .option >> nth=0");
await page.waitForSelector("#next-q");
const daily077 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_07700_daily")||"{}"));
check("07700 answer counted", daily077.count===1, JSON.stringify(daily077));
await page.click('[data-view="mock"]');
const mockIntro077 = await page.textContent("#mock-area");
check("07700 mock intro 48+16+16", mockIntro077.includes("專業 48 題")
  && mockIntro077.includes("食品安全衛生及營養 16 題")
  && mockIntro077.includes("共同科目每科 4 題"), mockIntro077.trim().slice(0,80));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
const mockStems077 = [];
for (let i=0;i<80;i++){
  mockStems077.push((await page.textContent("#mock-area .stem")).trim());
  await page.click("#mock-area .option >> nth=0");
  if(i<79) await page.click("#mock-next");
}
const comp077 = await page.evaluate((stems) => {
  const byStem = {};
  for (const q of window.QUESTION_BANK.questions) (byStem[q.stem] = byStem[q.stem] || new Set()).add(q.exam);
  const counts = { pro:0, food:0, common:0 }; let ambiguous = 0;
  for (const s of stems) {
    const exams = byStem[s];
    if (!exams || exams.size !== 1) { ambiguous++; continue; }
    const e = [...exams][0];
    if (e === "07700") counts.pro++; else if (e === "food") counts.food++; else if (e === "common") counts.common++;
  }
  return { counts, ambiguous };
}, mockStems077);
check("07700 mock composition 48/16/16", comp077.counts.pro>=46 && comp077.counts.food>=14 && comp077.counts.common>=14 && comp077.ambiguous<=4, JSON.stringify(comp077));
await page.click("#mock-submit");
await page.waitForSelector("#mock-area .bigstat");
const mockText077 = await page.textContent("#mock-area");
check("07700 mock score+estimate", /分/.test(mockText077) && mockText077.includes("及格預估"), mockText077.trim().slice(0,60));
const recs077 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_07700_records")||"[]"));
check("07700 mock record total 80", recs077.length===1 && recs077[0].total===80, JSON.stringify(recs077[0]));
await page.click('[data-view="records"]');
check("07700 records estimate+streak", (await page.textContent("#records-area")).includes("及格預估")
  && (await page.textContent("#records-area")).includes("連續練"));
await page.click('[data-view="wrong"]');
check("07700 wrong book has items", !(await page.textContent("#wrong-area")).includes("錯題本是空的"));
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(base + "?exam=07700", { waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainW077 = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("07700 1440 no overflow + wide", overflow<=0 && mainW077>=1100, `overflow=${overflow} main=${mainW077}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-07700-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });

// 美容 10000：搜尋切換、總題數（含 90012 美容美髮安全衛生共同 299）、排除註記、配題、錯題優先、模擬考 48+16+16 全程、成績/錯題本
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.fill("#catalog-search", "美容");
const search100 = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 美容 -> 10000+100002", search100.join()==="10000,100002", search100.join());
await page.click('.catalog-row[data-exam="10000"]');
await page.waitForSelector("#view-practice.active .option");
await page.click('[data-view="home"]');
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("switch 10000 total 1,054", (await page.textContent("#home-kicker")).includes("美容丙級")
  && (await page.textContent("#total-count")).includes("1,054")
  && (await page.textContent("#total-note")).includes("專業 359")
  && (await page.textContent("#total-note")).includes("美容美髮相關職類安全衛生共同科目 299"), await page.textContent("#total-note"));
check("10000 excluded note blank-first + no-cover", (await page.textContent("#excluded-note")).includes("無封面")
  && (await page.textContent("#excluded-note")).includes("版次核對中"), await page.textContent("#excluded-note"));
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 10000", overflow <= 0, `overflow=${overflow}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-10000-390.png" });
await setExamDate(30);
check("10000 quota 30d =36 (1054/30)", (await page.textContent("#practice-title")).includes("今日任務 36 題"), await page.textContent("#practice-title"));
const wrong100 = await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="10000").slice(0,2);
  const w = {}; qs.forEach(q=>w[q.id]={count:1,streak:0,last:"2026-01-01"});
  localStorage.setItem("eq2_10000_wrong", JSON.stringify(w));
  return qs.map(q=>q.stem);
});
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const first100 = await page.textContent("#practice-area .stem");
check("10000 daily wrong-first", wrong100.includes(first100.trim()), first100.trim().slice(0,30));
await page.click("#practice-area .option >> nth=0");
await page.waitForSelector("#next-q");
const daily100 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_10000_daily")||"{}"));
check("10000 answer counted", daily100.count===1, JSON.stringify(daily100));
await page.click('[data-view="mock"]');
const mockIntro100 = await page.textContent("#mock-area");
check("10000 mock intro 48+16+16", mockIntro100.includes("專業 48 題")
  && mockIntro100.includes("美容美髮相關職類安全衛生共同科目 16 題")
  && mockIntro100.includes("共同科目每科 4 題"), mockIntro100.trim().slice(0,80));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
const mockStems100 = [];
for (let i=0;i<80;i++){
  mockStems100.push((await page.textContent("#mock-area .stem")).trim());
  await page.click("#mock-area .option >> nth=0");
  if(i<79) await page.click("#mock-next");
}
const comp100 = await page.evaluate((stems) => {
  const byStem = {};
  for (const q of window.QUESTION_BANK.questions) (byStem[q.stem] = byStem[q.stem] || new Set()).add(q.exam);
  const counts = { pro:0, beauty:0, common:0 }; let ambiguous = 0;
  for (const s of stems) {
    const exams = byStem[s];
    if (!exams || exams.size !== 1) { ambiguous++; continue; }
    const e = [...exams][0];
    if (e === "10000") counts.pro++; else if (e === "beauty") counts.beauty++; else if (e === "common") counts.common++;
  }
  return { counts, ambiguous };
}, mockStems100);
check("10000 mock composition 48/16/16", comp100.counts.pro>=46 && comp100.counts.beauty>=14 && comp100.counts.common>=14 && comp100.ambiguous<=4, JSON.stringify(comp100));
await page.click("#mock-submit");
await page.waitForSelector("#mock-area .bigstat");
const mockText100 = await page.textContent("#mock-area");
check("10000 mock score+estimate", /分/.test(mockText100) && mockText100.includes("及格預估"), mockText100.trim().slice(0,60));
const recs100 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_10000_records")||"[]"));
check("10000 mock record total 80", recs100.length===1 && recs100[0].total===80, JSON.stringify(recs100[0]));
await page.click('[data-view="records"]');
check("10000 records estimate+streak", (await page.textContent("#records-area")).includes("及格預估")
  && (await page.textContent("#records-area")).includes("連續練"));
await page.click('[data-view="wrong"]');
check("10000 wrong book has items", !(await page.textContent("#wrong-area")).includes("錯題本是空的"));
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(base + "?exam=10000", { waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainW100 = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("10000 1440 no overflow + wide", overflow<=0 && mainW100>=1100, `overflow=${overflow} main=${mainW100}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-10000-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });

// 工業配線 01300：搜尋切換、總題數、含圖題收回註記、配題、錯題優先、模擬考 64+16 全程、成績/錯題本、含圖題渲染
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.fill("#catalog-search", "工業配線");
const search013 = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 工業配線 -> 01300 only", search013.join()==="01300", search013.join());
await page.click('.catalog-row[data-exam="01300"]');
await page.waitForSelector("#view-practice.active .option");
await page.click('[data-view="home"]');
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("switch 01300 total 996", (await page.textContent("#home-kicker")).includes("工業配線丙級")
  && (await page.textContent("#total-count")).includes("996")
  && (await page.textContent("#total-note")).includes("專業 600"), await page.textContent("#total-note"));
check("01300 excluded note all recovered", (await page.textContent("#excluded-note")).includes("600 題全收")
  && (await page.textContent("#excluded-note")).includes("識圖符號與電路圖題"), await page.textContent("#excluded-note"));
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 01300", overflow <= 0, `overflow=${overflow}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-01300-390.png" });
await setExamDate(30);
check("01300 quota 30d =34 (996/30)", (await page.textContent("#practice-title")).includes("今日任務 34 題"), await page.textContent("#practice-title"));
const wrong013 = await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="01300").slice(0,2);
  const w = {}; qs.forEach(q=>w[q.id]={count:1,streak:0,last:"2026-01-01"});
  localStorage.setItem("eq2_01300_wrong", JSON.stringify(w));
  return qs.map(q=>q.stem);
});
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const first013 = await page.textContent("#practice-area .stem");
check("01300 daily wrong-first", wrong013.includes(first013.trim()), first013.trim().slice(0,30));
await page.click("#practice-area .option >> nth=0");
await page.waitForSelector("#next-q");
const daily013 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_01300_daily")||"{}"));
check("01300 answer counted", daily013.count===1, JSON.stringify(daily013));
// 含圖題渲染：識圖章節練習第一題應有題幹圖且不溢出
await page.evaluate(() => {
  localStorage.setItem("eq2_01300_wrong", JSON.stringify({ "01300-01-1": {count:2,streak:0,last:"2026-01-01"} }));
});
await page.goto(base + "?exam=01300&chapter=" + encodeURIComponent("識圖與繪圖"), { waitUntil: "networkidle" });
await page.waitForSelector("#practice-area .option");
const img013 = await page.evaluate(() => {
  const imgs = [...document.querySelectorAll("#practice-area img")];
  return { n: imgs.length, loaded: imgs.every(i=>i.complete && i.naturalWidth>0),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
});
check("01300 image question renders", img013.n>=1 && img013.loaded && img013.overflow<=0, JSON.stringify(img013));
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-01300-imgq-390.png" });
await page.click("#leave-practice");
await page.click('[data-view="mock"]');
const mockIntro013 = await page.textContent("#mock-area");
check("01300 mock intro 64+16", mockIntro013.includes("專業 64 題")
  && mockIntro013.includes("共同科目每科 4 題"), mockIntro013.trim().slice(0,80));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
const mockStems013 = [];
for (let i=0;i<80;i++){
  mockStems013.push((await page.textContent("#mock-area .stem")).trim());
  await page.click("#mock-area .option >> nth=0");
  if(i<79) await page.click("#mock-next");
}
const comp013 = await page.evaluate((stems) => {
  const byStem = {};
  for (const q of window.QUESTION_BANK.questions) (byStem[q.stem] = byStem[q.stem] || new Set()).add(q.exam);
  const counts = { pro:0, common:0 }; let ambiguous = 0;
  for (const s of stems) {
    const exams = byStem[s];
    if (!exams || exams.size !== 1) { ambiguous++; continue; }
    const e = [...exams][0];
    if (e === "01300") counts.pro++; else if (e === "common") counts.common++;
  }
  return { counts, ambiguous };
}, mockStems013);
check("01300 mock composition 64/16", comp013.counts.pro>=62 && comp013.counts.common>=14 && comp013.ambiguous<=4, JSON.stringify(comp013));
await page.click("#mock-submit");
await page.waitForSelector("#mock-area .bigstat");
const mockText013 = await page.textContent("#mock-area");
check("01300 mock score+estimate", /分/.test(mockText013) && mockText013.includes("及格預估"), mockText013.trim().slice(0,60));
const recs013 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_01300_records")||"[]"));
check("01300 mock record total 80", recs013.length===1 && recs013[0].total===80, JSON.stringify(recs013[0]));
await page.click('[data-view="records"]');
check("01300 records estimate+streak", (await page.textContent("#records-area")).includes("及格預估")
  && (await page.textContent("#records-area")).includes("連續練"));
await page.click('[data-view="wrong"]');
check("01300 wrong book has items", !(await page.textContent("#wrong-area")).includes("錯題本是空的"));
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(base + "?exam=01300", { waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainW013 = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("01300 1440 no overflow + wide", overflow<=0 && mainW013>=1100, `overflow=${overflow} main=${mainW013}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-01300-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });

// 自來水管配管 01600：搜尋切換、總題數、含圖題收回註記、配題、錯題優先、模擬考 64+16 全程、成績/錯題本、含圖題渲染
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.fill("#catalog-search", "自來水");
const search016 = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 自來水 -> 01600 only", search016.join()==="01600", search016.join());
await page.click('.catalog-row[data-exam="01600"]');
await page.waitForSelector("#view-practice.active .option");
await page.click('[data-view="home"]');
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("switch 01600 total 1109", (await page.textContent("#home-kicker")).includes("自來水管配管丙級")
  && (await page.textContent("#total-count")).includes("1,109")
  && (await page.textContent("#total-note")).includes("專業 713"), await page.textContent("#total-note"));
check("01600 excluded note all recovered", (await page.textContent("#excluded-note")).includes("713 題全收")
  && (await page.textContent("#excluded-note")).includes("管線符號與管路圖題"), await page.textContent("#excluded-note"));
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 01600", overflow <= 0, `overflow=${overflow}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-01600-390.png" });
await setExamDate(30);
check("01600 quota 30d =37 (1109/30)", (await page.textContent("#practice-title")).includes("今日任務 37 題"), await page.textContent("#practice-title"));
const wrong016 = await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="01600").slice(0,2);
  const w = {}; qs.forEach(q=>w[q.id]={count:1,streak:0,last:"2026-01-01"});
  localStorage.setItem("eq2_01600_wrong", JSON.stringify(w));
  return qs.map(q=>q.stem);
});
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const first016 = await page.textContent("#practice-area .stem");
check("01600 daily wrong-first", wrong016.includes(first016.trim()), first016.trim().slice(0,30));
await page.click("#practice-area .option >> nth=0");
await page.waitForSelector("#next-q");
const daily016 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_01600_daily")||"{}"));
check("01600 answer counted", daily016.count===1, JSON.stringify(daily016));
// 含圖題渲染：施工圖說章節練習第一題應有選項圖且不溢出
await page.evaluate(() => {
  localStorage.setItem("eq2_01600_wrong", JSON.stringify({ "01600-01-6": {count:2,streak:0,last:"2026-01-01"} }));
});
await page.goto(base + "?exam=01600&chapter=" + encodeURIComponent("施工圖說"), { waitUntil: "networkidle" });
await page.waitForSelector("#practice-area .option");
const img016 = await page.evaluate(() => {
  const imgs = [...document.querySelectorAll("#practice-area img")];
  return { n: imgs.length, loaded: imgs.every(i=>i.complete && i.naturalWidth>0),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
});
check("01600 image question renders", img016.n>=1 && img016.loaded && img016.overflow<=0, JSON.stringify(img016));
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-01600-imgq-390.png" });
await page.click("#leave-practice");
await page.click('[data-view="mock"]');
const mockIntro016 = await page.textContent("#mock-area");
check("01600 mock intro 64+16", mockIntro016.includes("專業 64 題")
  && mockIntro016.includes("共同科目每科 4 題"), mockIntro016.trim().slice(0,80));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
const mockStems016 = [];
for (let i=0;i<80;i++){
  mockStems016.push((await page.textContent("#mock-area .stem")).trim());
  await page.click("#mock-area .option >> nth=0");
  if(i<79) await page.click("#mock-next");
}
const comp016 = await page.evaluate((stems) => {
  const byStem = {};
  for (const q of window.QUESTION_BANK.questions) (byStem[q.stem] = byStem[q.stem] || new Set()).add(q.exam);
  const counts = { pro:0, common:0 }; let ambiguous = 0;
  for (const s of stems) {
    const exams = byStem[s];
    if (!exams || exams.size !== 1) { ambiguous++; continue; }
    const e = [...exams][0];
    if (e === "01600") counts.pro++; else if (e === "common") counts.common++;
  }
  return { counts, ambiguous };
}, mockStems016);
check("01600 mock composition 64/16", comp016.counts.pro>=62 && comp016.counts.common>=14 && comp016.ambiguous<=4, JSON.stringify(comp016));
await page.click("#mock-submit");
await page.waitForSelector("#mock-area .bigstat");
const mockText016 = await page.textContent("#mock-area");
check("01600 mock score+estimate", /分/.test(mockText016) && mockText016.includes("及格預估"), mockText016.trim().slice(0,60));
const recs016 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_01600_records")||"[]"));
check("01600 mock record total 80", recs016.length===1 && recs016[0].total===80, JSON.stringify(recs016[0]));
await page.click('[data-view="records"]');
check("01600 records estimate+streak", (await page.textContent("#records-area")).includes("及格預估")
  && (await page.textContent("#records-area")).includes("連續練"));
await page.click('[data-view="wrong"]');
check("01600 wrong book has items", !(await page.textContent("#wrong-area")).includes("錯題本是空的"));
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(base + "?exam=01600", { waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainW016 = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("01600 1440 no overflow + wide", overflow<=0 && mainW016>=1100, `overflow=${overflow} main=${mainW016}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-01600-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });

// 汽車修護 02000：搜尋切換、總題數、含圖題收回註記、配題、錯題優先、模擬考 64+16 全程、成績/錯題本、含圖題渲染
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.fill("#catalog-search", "汽車");
const search020 = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 汽車 -> 02000 only", search020.join()==="02000", search020.join());
await page.click('.catalog-row[data-exam="02000"]');
await page.waitForSelector("#view-practice.active .option");
await page.click('[data-view="home"]');
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("switch 02000 total 1109", (await page.textContent("#home-kicker")).includes("汽車修護丙級")
  && (await page.textContent("#total-count")).includes("1,161")
  && (await page.textContent("#total-note")).includes("專業 765"), await page.textContent("#total-note"));
check("02000 excluded note all recovered", (await page.textContent("#excluded-note")).includes("765 題全收")
  && (await page.textContent("#excluded-note")).includes("測微器、煞車與電系符號圖題"), await page.textContent("#excluded-note"));
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 02000", overflow <= 0, `overflow=${overflow}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-02000-390.png" });
await setExamDate(30);
check("02000 quota 30d =39 (1161/30)", (await page.textContent("#practice-title")).includes("今日任務 39 題"), await page.textContent("#practice-title"));
const wrong020 = await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="02000").slice(0,2);
  const w = {}; qs.forEach(q=>w[q.id]={count:1,streak:0,last:"2026-01-01"});
  localStorage.setItem("eq2_02000_wrong", JSON.stringify(w));
  return qs.map(q=>q.stem);
});
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const first020 = await page.textContent("#practice-area .stem");
check("02000 daily wrong-first", wrong020.includes(first020.trim()), first020.trim().slice(0,30));
await page.click("#practice-area .option >> nth=0");
await page.waitForSelector("#next-q");
const daily020 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_02000_daily")||"{}"));
check("02000 answer counted", daily020.count===1, JSON.stringify(daily020));
// 含圖題渲染：汽車電系修護章節練習（選項圖題 05-3 錯題優先）應有選項圖且不溢出
await page.evaluate(() => {
  localStorage.setItem("eq2_02000_wrong", JSON.stringify({ "02000-05-3": {count:2,streak:0,last:"2026-01-01"} }));
});
await page.goto(base + "?exam=02000&chapter=" + encodeURIComponent("汽車電系修護"), { waitUntil: "networkidle" });
await page.waitForSelector("#practice-area .option");
const img020 = await page.evaluate(() => {
  const imgs = [...document.querySelectorAll("#practice-area img")];
  return { n: imgs.length, loaded: imgs.every(i=>i.complete && i.naturalWidth>0),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
});
check("02000 image question renders", img020.n>=1 && img020.loaded && img020.overflow<=0, JSON.stringify(img020));
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-02000-imgq-390.png" });
await page.click("#leave-practice");
await page.click('[data-view="mock"]');
const mockIntro020 = await page.textContent("#mock-area");
check("02000 mock intro 64+16", mockIntro020.includes("專業 64 題")
  && mockIntro020.includes("共同科目每科 4 題"), mockIntro020.trim().slice(0,80));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
const mockStems020 = [];
for (let i=0;i<80;i++){
  mockStems020.push((await page.textContent("#mock-area .stem")).trim());
  await page.click("#mock-area .option >> nth=0");
  if(i<79) await page.click("#mock-next");
}
const comp020 = await page.evaluate((stems) => {
  const byStem = {};
  for (const q of window.QUESTION_BANK.questions) (byStem[q.stem] = byStem[q.stem] || new Set()).add(q.exam);
  const counts = { pro:0, common:0 }; let ambiguous = 0;
  for (const s of stems) {
    const exams = byStem[s];
    if (!exams || exams.size !== 1) { ambiguous++; continue; }
    const e = [...exams][0];
    if (e === "02000") counts.pro++; else if (e === "common") counts.common++;
  }
  return { counts, ambiguous };
}, mockStems020);
check("02000 mock composition 64/16", comp020.counts.pro>=62 && comp020.counts.common>=14 && comp020.ambiguous<=4, JSON.stringify(comp020));
await page.click("#mock-submit");
await page.waitForSelector("#mock-area .bigstat");
const mockText020 = await page.textContent("#mock-area");
check("02000 mock score+estimate", /分/.test(mockText020) && mockText020.includes("及格預估"), mockText020.trim().slice(0,60));
const recs020 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_02000_records")||"[]"));
check("02000 mock record total 80", recs020.length===1 && recs020[0].total===80, JSON.stringify(recs020[0]));
await page.click('[data-view="records"]');
check("02000 records estimate+streak", (await page.textContent("#records-area")).includes("及格預估")
  && (await page.textContent("#records-area")).includes("連續練"));
await page.click('[data-view="wrong"]');
check("02000 wrong book has items", !(await page.textContent("#wrong-area")).includes("錯題本是空的"));
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(base + "?exam=02000", { waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainW020 = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("02000 1440 no overflow + wide", overflow<=0 && mainW020>=1100, `overflow=${overflow} main=${mainW020}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-02000-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });

// 機器腳踏車修護 14500：搜尋切換、總題數、含圖題收回註記、配題、錯題優先、模擬考 64+16 全程、成績/錯題本、含圖題渲染
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.fill("#catalog-search", "機車");
const search145 = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 機車 -> 14500 only", search145.join()==="14500", search145.join());
await page.click('.catalog-row[data-exam="14500"]');
await page.waitForSelector("#view-practice.active .option");
await page.click('[data-view="home"]');
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("switch 14500 total 995", (await page.textContent("#home-kicker")).includes("機器腳踏車修護丙級")
  && (await page.textContent("#total-count")).includes("995")
  && (await page.textContent("#total-note")).includes("專業 599"), await page.textContent("#total-note"));
check("14500 excluded note all recovered", (await page.textContent("#excluded-note")).includes("599 題全收")
  && (await page.textContent("#excluded-note")).includes("測微器、感知器與電器符號圖題"), await page.textContent("#excluded-note"));
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 14500", overflow <= 0, `overflow=${overflow}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-14500-390.png" });
await setExamDate(30);
check("14500 quota 30d =34 (995/30)", (await page.textContent("#practice-title")).includes("今日任務 34 題"), await page.textContent("#practice-title"));
const wrong145 = await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="14500").slice(0,2);
  const w = {}; qs.forEach(q=>w[q.id]={count:1,streak:0,last:"2026-01-01"});
  localStorage.setItem("eq2_14500_wrong", JSON.stringify(w));
  return qs.map(q=>q.stem);
});
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const first145 = await page.textContent("#practice-area .stem");
check("14500 daily wrong-first", wrong145.includes(first145.trim()), first145.trim().slice(0,30));
await page.click("#practice-area .option >> nth=0");
await page.waitForSelector("#next-q");
const daily145 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_14500_daily")||"{}"));
check("14500 answer counted", daily145.count===1, JSON.stringify(daily145));
// 含圖題渲染：電系章節練習（電器符號圖題 04-10 錯題優先）應有題幹圖且不溢出
await page.evaluate(() => {
  localStorage.setItem("eq2_14500_wrong", JSON.stringify({ "14500-04-10": {count:2,streak:0,last:"2026-01-01"} }));
});
await page.goto(base + "?exam=14500&chapter=" + encodeURIComponent("檢查、更換電系系統相關裝備"), { waitUntil: "networkidle" });
await page.waitForSelector("#practice-area .option");
const img145 = await page.evaluate(() => {
  const imgs = [...document.querySelectorAll("#practice-area img")];
  return { n: imgs.length, loaded: imgs.every(i=>i.complete && i.naturalWidth>0),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
});
check("14500 image question renders", img145.n>=1 && img145.loaded && img145.overflow<=0, JSON.stringify(img145));
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-14500-imgq-390.png" });
await page.click("#leave-practice");
await page.click('[data-view="mock"]');
const mockIntro145 = await page.textContent("#mock-area");
check("14500 mock intro 64+16", mockIntro145.includes("專業 64 題")
  && mockIntro145.includes("共同科目每科 4 題"), mockIntro145.trim().slice(0,80));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
const mockStems145 = [];
for (let i=0;i<80;i++){
  mockStems145.push((await page.textContent("#mock-area .stem")).trim());
  await page.click("#mock-area .option >> nth=0");
  if(i<79) await page.click("#mock-next");
}
const comp145 = await page.evaluate((stems) => {
  const byStem = {};
  for (const q of window.QUESTION_BANK.questions) (byStem[q.stem] = byStem[q.stem] || new Set()).add(q.exam);
  const counts = { pro:0, common:0 }; let ambiguous = 0;
  for (const s of stems) {
    const exams = byStem[s];
    if (!exams || exams.size !== 1) { ambiguous++; continue; }
    const e = [...exams][0];
    if (e === "14500") counts.pro++; else if (e === "common") counts.common++;
  }
  return { counts, ambiguous };
}, mockStems145);
check("14500 mock composition 64/16", comp145.counts.pro>=62 && comp145.counts.common>=14 && comp145.ambiguous<=4, JSON.stringify(comp145));
await page.click("#mock-submit");
await page.waitForSelector("#mock-area .bigstat");
const mockText145 = await page.textContent("#mock-area");
check("14500 mock score+estimate", /分/.test(mockText145) && mockText145.includes("及格預估"), mockText145.trim().slice(0,60));
const recs145 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_14500_records")||"[]"));
check("14500 mock record total 80", recs145.length===1 && recs145[0].total===80, JSON.stringify(recs145[0]));
await page.click('[data-view="records"]');
check("14500 records estimate+streak", (await page.textContent("#records-area")).includes("及格預估")
  && (await page.textContent("#records-area")).includes("連續練"));
await page.click('[data-view="wrong"]');
check("14500 wrong book has items", !(await page.textContent("#wrong-area")).includes("錯題本是空的"));
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(base + "?exam=14500", { waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainW145 = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("14500 1440 no overflow + wide", overflow<=0 && mainW145>=1100, `overflow=${overflow} main=${mainW145}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-14500-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });

// 堆高機操作 15100：搜尋切換、總題數、含圖題收回註記、配題、錯題優先、模擬考 64+16 全程、成績/錯題本、含圖題渲染
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.fill("#catalog-search", "堆高機");
const search151 = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 堆高機 -> 15100 only", search151.join()==="15100", search151.join());
await page.click('.catalog-row[data-exam="15100"]');
await page.waitForSelector("#view-practice.active .option");
await page.click('[data-view="home"]');
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("switch 15100 total 996", (await page.textContent("#home-kicker")).includes("堆高機操作單一級")
  && (await page.textContent("#total-count")).includes("996")
  && (await page.textContent("#total-note")).includes("專業 600"), await page.textContent("#total-note"));
check("15100 excluded note all recovered", (await page.textContent("#excluded-note")).includes("600 題全收")
  && (await page.textContent("#excluded-note")).includes("儀表警示燈、安全標貼與貨物標誌圖題"), await page.textContent("#excluded-note"));
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 15100", overflow <= 0, `overflow=${overflow}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-15100-390.png" });
await setExamDate(30);
check("15100 quota 30d =34 (996/30)", (await page.textContent("#practice-title")).includes("今日任務 34 題"), await page.textContent("#practice-title"));
const wrong151 = await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="15100").slice(0,2);
  const w = {}; qs.forEach(q=>w[q.id]={count:1,streak:0,last:"2026-01-01"});
  localStorage.setItem("eq2_15100_wrong", JSON.stringify(w));
  return qs.map(q=>q.stem);
});
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const first151 = await page.textContent("#practice-area .stem");
check("15100 daily wrong-first", wrong151.includes(first151.trim()), first151.trim().slice(0,30));
await page.click("#practice-area .option >> nth=0");
await page.waitForSelector("#next-q");
const daily151 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_15100_daily")||"{}"));
check("15100 answer counted", daily151.count===1, JSON.stringify(daily151));
// 含圖題渲染：安全與防護章節練習（安全標貼圖題 03-101 錯題優先）應有題幹圖且不溢出
await page.evaluate(() => {
  localStorage.setItem("eq2_15100_wrong", JSON.stringify({ "15100-03-101": {count:2,streak:0,last:"2026-01-01"} }));
});
await page.goto(base + "?exam=15100&chapter=" + encodeURIComponent("安全與防護"), { waitUntil: "networkidle" });
await page.waitForSelector("#practice-area .option");
const img151 = await page.evaluate(() => {
  const imgs = [...document.querySelectorAll("#practice-area img")];
  return { n: imgs.length, loaded: imgs.every(i=>i.complete && i.naturalWidth>0),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
});
check("15100 image question renders", img151.n>=1 && img151.loaded && img151.overflow<=0, JSON.stringify(img151));
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-15100-imgq-390.png" });
await page.click("#leave-practice");
await page.click('[data-view="mock"]');
const mockIntro151 = await page.textContent("#mock-area");
check("15100 mock intro 64+16", mockIntro151.includes("專業 64 題")
  && mockIntro151.includes("共同科目每科 4 題"), mockIntro151.trim().slice(0,80));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
const mockStems151 = [];
for (let i=0;i<80;i++){
  mockStems151.push((await page.textContent("#mock-area .stem")).trim());
  await page.click("#mock-area .option >> nth=0");
  if(i<79) await page.click("#mock-next");
}
const comp151 = await page.evaluate((stems) => {
  const byStem = {};
  for (const q of window.QUESTION_BANK.questions) (byStem[q.stem] = byStem[q.stem] || new Set()).add(q.exam);
  const counts = { pro:0, common:0 }; let ambiguous = 0;
  for (const s of stems) {
    const exams = byStem[s];
    if (!exams || exams.size !== 1) { ambiguous++; continue; }
    const e = [...exams][0];
    if (e === "15100") counts.pro++; else if (e === "common") counts.common++;
  }
  return { counts, ambiguous };
}, mockStems151);
check("15100 mock composition 64/16", comp151.counts.pro>=62 && comp151.counts.common>=14 && comp151.ambiguous<=4, JSON.stringify(comp151));
await page.click("#mock-submit");
await page.waitForSelector("#mock-area .bigstat");
const mockText151 = await page.textContent("#mock-area");
check("15100 mock score+estimate", /分/.test(mockText151) && mockText151.includes("及格預估"), mockText151.trim().slice(0,60));
const recs151 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_15100_records")||"[]"));
check("15100 mock record total 80", recs151.length===1 && recs151[0].total===80, JSON.stringify(recs151[0]));
await page.click('[data-view="records"]');
check("15100 records estimate+streak", (await page.textContent("#records-area")).includes("及格預估")
  && (await page.textContent("#records-area")).includes("連續練"));
await page.click('[data-view="wrong"]');
check("15100 wrong book has items", !(await page.textContent("#wrong-area")).includes("錯題本是空的"));
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(base + "?exam=15100", { waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainW151 = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("15100 1440 no overflow + wide", overflow<=0 && mainW151>=1100, `overflow=${overflow} main=${mainW151}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-15100-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });

// 照顧服務員 17800：搜尋切換、總題數、刪題註記、配題、錯題優先、章節深連結、模擬考 64+16 全程、成績/錯題本
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.fill("#catalog-search", "照顧");
const search178 = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 照顧 -> 17800 only", search178.join()==="17800", search178.join());
await page.click('.catalog-row[data-exam="17800"]');
await page.waitForSelector("#view-practice.active .option");
await page.click('[data-view="home"]');
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("switch 17800 total 1017", (await page.textContent("#home-kicker")).includes("照顧服務員單一級")
  && (await page.textContent("#total-count")).includes("1,017")
  && (await page.textContent("#total-note")).includes("專業 621"), await page.textContent("#total-note"));
check("17800 excluded note deleted", (await page.textContent("#excluded-note")).includes("625 收 621")
  && (await page.textContent("#excluded-note")).includes("官方刪的 4 題沒收"), await page.textContent("#excluded-note"));
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 17800", overflow <= 0, `overflow=${overflow}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-17800-390.png" });
await setExamDate(30);
check("17800 quota 30d =34 (1017/30)", (await page.textContent("#practice-title")).includes("今日任務 34 題"), await page.textContent("#practice-title"));
const wrong178 = await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="17800").slice(0,2);
  const w = {}; qs.forEach(q=>w[q.id]={count:1,streak:0,last:"2026-01-01"});
  localStorage.setItem("eq2_17800_wrong", JSON.stringify(w));
  return qs.map(q=>q.stem);
});
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const first178 = await page.textContent("#practice-area .stem");
check("17800 daily wrong-first", wrong178.includes(first178.trim()), first178.trim().slice(0,30));
await page.click("#practice-area .option >> nth=0");
await page.waitForSelector("#next-q");
const daily178 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_17800_daily")||"{}"));
check("17800 answer counted", daily178.count===1, JSON.stringify(daily178));
await page.goto(base + "?exam=17800&chapter=" + encodeURIComponent("身體照顧"), { waitUntil: "networkidle" });
await page.waitForSelector("#practice-area .option");
check("17800 chapter deep link", (await page.textContent("#practice-area")).includes("章節練習・身體照顧"));
await page.click("#leave-practice");
await page.click('[data-view="mock"]');
const mockIntro178 = await page.textContent("#mock-area");
check("17800 mock intro 64+16", mockIntro178.includes("專業 64 題")
  && mockIntro178.includes("共同科目每科 4 題"), mockIntro178.trim().slice(0,80));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
const mockStems178 = [];
for (let i=0;i<80;i++){
  mockStems178.push((await page.textContent("#mock-area .stem")).trim());
  await page.click("#mock-area .option >> nth=0");
  if(i<79) await page.click("#mock-next");
}
const comp178 = await page.evaluate((stems) => {
  const byStem = {};
  for (const q of window.QUESTION_BANK.questions) (byStem[q.stem] = byStem[q.stem] || new Set()).add(q.exam);
  const counts = { pro:0, common:0 }; let ambiguous = 0;
  for (const s of stems) {
    const exams = byStem[s];
    if (!exams || exams.size !== 1) { ambiguous++; continue; }
    const e = [...exams][0];
    if (e === "17800") counts.pro++; else if (e === "common") counts.common++;
  }
  return { counts, ambiguous };
}, mockStems178);
check("17800 mock composition 64/16", comp178.counts.pro>=62 && comp178.counts.common>=14 && comp178.ambiguous<=4, JSON.stringify(comp178));
await page.click("#mock-submit");
await page.waitForSelector("#mock-area .bigstat");
const mockText178 = await page.textContent("#mock-area");
check("17800 mock score+estimate", /分/.test(mockText178) && mockText178.includes("及格預估"), mockText178.trim().slice(0,60));
const recs178 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_17800_records")||"[]"));
check("17800 mock record total 80", recs178.length===1 && recs178[0].total===80, JSON.stringify(recs178[0]));
await page.click('[data-view="records"]');
check("17800 records estimate+streak", (await page.textContent("#records-area")).includes("及格預估")
  && (await page.textContent("#records-area")).includes("連續練"));
await page.click('[data-view="wrong"]');
check("17800 wrong book has items", !(await page.textContent("#wrong-area")).includes("錯題本是空的"));
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(base + "?exam=17800", { waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainW178 = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("17800 1440 no overflow + wide", overflow<=0 && mainW178>=1100, `overflow=${overflow} main=${mainW178}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-17800-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });

// 會計事務 14900：搜尋切換、總題數、兩項共用註記、配題、錯題優先、章節深連結、模擬考 64+16 全程、成績/錯題本
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.fill("#catalog-search", "會計");
const search149 = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 會計 -> 14900 only", search149.join()==="14900", search149.join());
await page.click('.catalog-row[data-exam="14900"]');
await page.waitForSelector("#view-practice.active .option");
await page.click('[data-view="home"]');
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("switch 14900 total 1017", (await page.textContent("#home-kicker")).includes("會計事務丙級")
  && (await page.textContent("#total-count")).includes("1,158")
  && (await page.textContent("#total-note")).includes("專業 762"), await page.textContent("#total-note"));
check("14900 excluded note two-items", (await page.textContent("#excluded-note")).includes("762 題全收")
  && (await page.textContent("#excluded-note")).includes("人工記帳、資訊兩項共用"), await page.textContent("#excluded-note"));
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 14900", overflow <= 0, `overflow=${overflow}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-14900-390.png" });
await setExamDate(30);
check("14900 quota 30d =39 (1158/30)", (await page.textContent("#practice-title")).includes("今日任務 39 題"), await page.textContent("#practice-title"));
const wrong149 = await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="14900").slice(0,2);
  const w = {}; qs.forEach(q=>w[q.id]={count:1,streak:0,last:"2026-01-01"});
  localStorage.setItem("eq2_14900_wrong", JSON.stringify(w));
  return qs.map(q=>q.stem);
});
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const first149 = await page.textContent("#practice-area .stem");
check("14900 daily wrong-first", wrong149.includes(first149.trim()), first149.trim().slice(0,30));
await page.click("#practice-area .option >> nth=0");
await page.waitForSelector("#next-q");
const daily149 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_14900_daily")||"{}"));
check("14900 answer counted", daily149.count===1, JSON.stringify(daily149));
await page.goto(base + "?exam=14900&chapter=" + encodeURIComponent("平時會計處理程序"), { waitUntil: "networkidle" });
await page.waitForSelector("#practice-area .option");
check("14900 chapter deep link", (await page.textContent("#practice-area")).includes("章節練習・平時會計處理程序"));
await page.click("#leave-practice");
await page.click('[data-view="mock"]');
const mockIntro149 = await page.textContent("#mock-area");
check("14900 mock intro 64+16", mockIntro149.includes("專業 64 題")
  && mockIntro149.includes("共同科目每科 4 題"), mockIntro149.trim().slice(0,80));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
const mockStems149 = [];
for (let i=0;i<80;i++){
  mockStems149.push((await page.textContent("#mock-area .stem")).trim());
  await page.click("#mock-area .option >> nth=0");
  if(i<79) await page.click("#mock-next");
}
const comp149 = await page.evaluate((stems) => {
  const byStem = {};
  for (const q of window.QUESTION_BANK.questions) (byStem[q.stem] = byStem[q.stem] || new Set()).add(q.exam);
  const counts = { pro:0, common:0 }; let ambiguous = 0;
  for (const s of stems) {
    const exams = byStem[s];
    if (!exams || exams.size !== 1) { ambiguous++; continue; }
    const e = [...exams][0];
    if (e === "14900") counts.pro++; else if (e === "common") counts.common++;
  }
  return { counts, ambiguous };
}, mockStems149);
check("14900 mock composition 64/16", comp149.counts.pro+comp149.ambiguous>=63 && comp149.counts.common>=14 && comp149.ambiguous<=4, JSON.stringify(comp149));
await page.click("#mock-submit");
await page.waitForSelector("#mock-area .bigstat");
const mockText149 = await page.textContent("#mock-area");
check("14900 mock score+estimate", /分/.test(mockText149) && mockText149.includes("及格預估"), mockText149.trim().slice(0,60));
const recs149 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_14900_records")||"[]"));
check("14900 mock record total 80", recs149.length===1 && recs149[0].total===80, JSON.stringify(recs149[0]));
await page.click('[data-view="records"]');
check("14900 records estimate+streak", (await page.textContent("#records-area")).includes("及格預估")
  && (await page.textContent("#records-area")).includes("連續練"));
await page.click('[data-view="wrong"]');
check("14900 wrong book has items", !(await page.textContent("#wrong-area")).includes("錯題本是空的"));
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(base + "?exam=14900", { waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainW149 = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("14900 1440 no overflow + wide", overflow<=0 && mainW149>=1100, `overflow=${overflow} main=${mainW149}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-14900-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });

// 工業電子 02800：搜尋切換、總題數、含圖註記、配題、錯題優先、章節深連結、模擬考 64+16 全程、成績/錯題本
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.fill("#catalog-search", "工業電子");
const search028 = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 工業電子 -> 02800 only", search028.join()==="02800", search028.join());
await page.click('.catalog-row[data-exam="02800"]');
await page.waitForSelector("#view-practice.active .option");
await page.click('[data-view="home"]');
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("switch 02800 total 1047", (await page.textContent("#home-kicker")).includes("工業電子丙級")
  && (await page.textContent("#total-count")).includes("1,047")
  && (await page.textContent("#total-note")).includes("專業 651"), await page.textContent("#total-note"));
check("02800 excluded note img", (await page.textContent("#excluded-note")).includes("651 題全收")
  && (await page.textContent("#excluded-note")).includes("電子電機符號與電路圖題"), await page.textContent("#excluded-note"));
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 02800", overflow <= 0, `overflow=${overflow}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-02800-390.png" });
await setExamDate(30);
check("02800 quota 30d =35 (1047/30)", (await page.textContent("#practice-title")).includes("今日任務 35 題"), await page.textContent("#practice-title"));
const wrong028 = await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="02800").slice(0,2);
  const w = {}; qs.forEach(q=>w[q.id]={count:1,streak:0,last:"2026-01-01"});
  localStorage.setItem("eq2_02800_wrong", JSON.stringify(w));
  return qs.map(q=>q.stem);
});
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const first028 = await page.textContent("#practice-area .stem");
check("02800 daily wrong-first", wrong028.includes(first028.trim()), first028.trim().slice(0,30));
await page.click("#practice-area .option >> nth=0");
await page.waitForSelector("#next-q");
const daily028 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_02800_daily")||"{}"));
check("02800 answer counted", daily028.count===1, JSON.stringify(daily028));
await page.goto(base + "?exam=02800&chapter=" + encodeURIComponent("電子學"), { waitUntil: "networkidle" });
await page.waitForSelector("#practice-area .option");
check("02800 chapter deep link", (await page.textContent("#practice-area")).includes("章節練習・電子學"));
await page.click("#leave-practice");
await page.click('[data-view="mock"]');
const mockIntro028 = await page.textContent("#mock-area");
check("02800 mock intro 64+16", mockIntro028.includes("專業 64 題")
  && mockIntro028.includes("共同科目每科 4 題"), mockIntro028.trim().slice(0,80));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
const mockStems028 = [];
for (let i=0;i<80;i++){
  mockStems028.push((await page.textContent("#mock-area .stem")).trim());
  await page.click("#mock-area .option >> nth=0");
  if(i<79) await page.click("#mock-next");
}
const comp028 = await page.evaluate((stems) => {
  const byStem = {};
  for (const q of window.QUESTION_BANK.questions) (byStem[q.stem] = byStem[q.stem] || new Set()).add(q.exam);
  const counts = { pro:0, common:0 }; let ambiguous = 0;
  for (const s of stems) {
    const exams = byStem[s];
    if (!exams || exams.size !== 1) { ambiguous++; continue; }
    const e = [...exams][0];
    if (e === "02800") counts.pro++; else if (e === "common") counts.common++;
  }
  return { counts, ambiguous };
}, mockStems028);
check("02800 mock composition 64/16", comp028.counts.pro>=62 && comp028.counts.common>=14 && comp028.ambiguous<=4, JSON.stringify(comp028));
await page.click("#mock-submit");
await page.waitForSelector("#mock-area .bigstat");
const mockText028 = await page.textContent("#mock-area");
check("02800 mock score+estimate", /分/.test(mockText028) && mockText028.includes("及格預估"), mockText028.trim().slice(0,60));
const recs028 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_02800_records")||"[]"));
check("02800 mock record total 80", recs028.length===1 && recs028[0].total===80, JSON.stringify(recs028[0]));
await page.click('[data-view="records"]');
check("02800 records estimate+streak", (await page.textContent("#records-area")).includes("及格預估")
  && (await page.textContent("#records-area")).includes("連續練"));
await page.click('[data-view="wrong"]');
check("02800 wrong book has items", !(await page.textContent("#wrong-area")).includes("錯題本是空的"));
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(base + "?exam=02800", { waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainW028 = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("02800 1440 no overflow + wide", overflow<=0 && mainW028>=1100, `overflow=${overflow} main=${mainW028}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-02800-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });

// 固定式起重機操作 06100：搜尋切換、總題數、含圖註記、配題、錯題優先、章節深連結、模擬考 64+16 全程、成績/錯題本
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.fill("#catalog-search", "固定式起重機");
const search061 = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 固定式起重機 -> 06100 only", search061.join()==="06100", search061.join());
await page.click('.catalog-row[data-exam="06100"]');
await page.waitForSelector("#view-practice.active .option");
await page.click('[data-view="home"]');
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("switch 06100 total 996", (await page.textContent("#home-kicker")).includes("固定式起重機操作單一級")
  && (await page.textContent("#total-count")).includes("996")
  && (await page.textContent("#total-note")).includes("專業 600"), await page.textContent("#total-note"));
check("06100 excluded note img", (await page.textContent("#excluded-note")).includes("600 題全收")
  && (await page.textContent("#excluded-note")).includes("軸距與吊掛方法圖題"), await page.textContent("#excluded-note"));
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 06100", overflow <= 0, `overflow=${overflow}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-06100-390.png" });
await setExamDate(30);
check("06100 quota 30d =34 (996/30)", (await page.textContent("#practice-title")).includes("今日任務 34 題"), await page.textContent("#practice-title"));
const wrong061 = await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="06100").slice(0,2);
  const w = {}; qs.forEach(q=>w[q.id]={count:1,streak:0,last:"2026-01-01"});
  localStorage.setItem("eq2_06100_wrong", JSON.stringify(w));
  return qs.map(q=>q.stem);
});
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const first061 = await page.textContent("#practice-area .stem");
check("06100 daily wrong-first", wrong061.includes(first061.trim()), first061.trim().slice(0,30));
await page.click("#practice-area .option >> nth=0");
await page.waitForSelector("#next-q");
const daily061 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_06100_daily")||"{}"));
check("06100 answer counted", daily061.count===1, JSON.stringify(daily061));
await page.goto(base + "?exam=06100&chapter=" + encodeURIComponent("吊掛、操作與指揮"), { waitUntil: "networkidle" });
await page.waitForSelector("#practice-area .option");
check("06100 chapter deep link", (await page.textContent("#practice-area")).includes("章節練習・吊掛、操作與指揮"));
await page.click("#leave-practice");
await page.click('[data-view="mock"]');
const mockIntro061 = await page.textContent("#mock-area");
check("06100 mock intro 64+16", mockIntro061.includes("專業 64 題")
  && mockIntro061.includes("共同科目每科 4 題"), mockIntro061.trim().slice(0,80));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
const mockStems061 = [];
for (let i=0;i<80;i++){
  mockStems061.push((await page.textContent("#mock-area .stem")).trim());
  await page.click("#mock-area .option >> nth=0");
  if(i<79) await page.click("#mock-next");
}
const comp061 = await page.evaluate((stems) => {
  const byStem = {};
  for (const q of window.QUESTION_BANK.questions) (byStem[q.stem] = byStem[q.stem] || new Set()).add(q.exam);
  const counts = { pro:0, common:0 }; let ambiguous = 0;
  for (const s of stems) {
    const exams = byStem[s];
    if (!exams || exams.size !== 1) { ambiguous++; continue; }
    const e = [...exams][0];
    if (e === "06100") counts.pro++; else if (e === "common") counts.common++;
  }
  return { counts, ambiguous };
}, mockStems061);
check("06100 mock composition 64/16", comp061.counts.pro>=62 && comp061.counts.common>=14 && comp061.ambiguous<=4, JSON.stringify(comp061));
await page.click("#mock-submit");
await page.waitForSelector("#mock-area .bigstat");
const mockText061 = await page.textContent("#mock-area");
check("06100 mock score+estimate", /分/.test(mockText061) && mockText061.includes("及格預估"), mockText061.trim().slice(0,60));
const recs061 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_06100_records")||"[]"));
check("06100 mock record total 80", recs061.length===1 && recs061[0].total===80, JSON.stringify(recs061[0]));
await page.click('[data-view="records"]');
check("06100 records estimate+streak", (await page.textContent("#records-area")).includes("及格預估")
  && (await page.textContent("#records-area")).includes("連續練"));
await page.click('[data-view="wrong"]');
check("06100 wrong book has items", !(await page.textContent("#wrong-area")).includes("錯題本是空的"));
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(base + "?exam=06100", { waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainW061 = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("06100 1440 no overflow + wide", overflow<=0 && mainW061>=1100, `overflow=${overflow} main=${mainW061}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-06100-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });

// 門市服務 18100：搜尋切換、總題數、含圖註記、配題、錯題優先、章節深連結、模擬考 64+16 全程、成績/錯題本
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.fill("#catalog-search", "門市服務");
const search181 = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 門市服務 -> 18100 only", search181.join()==="18100", search181.join());
await page.click('.catalog-row[data-exam="18100"]');
await page.waitForSelector("#view-practice.active .option");
await page.click('[data-view="home"]');
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("switch 18100 total 1018", (await page.textContent("#home-kicker")).includes("門市服務丙級")
  && (await page.textContent("#total-count")).includes("1,018")
  && (await page.textContent("#total-note")).includes("專業 622"), await page.textContent("#total-note"));
check("18100 excluded note img", (await page.textContent("#excluded-note")).includes("622 題全收")
  && (await page.textContent("#excluded-note")).includes("陳列與賣場平面圖題"), await page.textContent("#excluded-note"));
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 18100", overflow <= 0, `overflow=${overflow}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-18100-390.png" });
await setExamDate(30);
check("18100 quota 30d =34 (1018/30)", (await page.textContent("#practice-title")).includes("今日任務 34 題"), await page.textContent("#practice-title"));
const wrong181 = await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="18100").slice(0,2);
  const w = {}; qs.forEach(q=>w[q.id]={count:1,streak:0,last:"2026-01-01"});
  localStorage.setItem("eq2_18100_wrong", JSON.stringify(w));
  return qs.map(q=>q.stem);
});
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const first181 = await page.textContent("#practice-area .stem");
check("18100 daily wrong-first", wrong181.includes(first181.trim()), first181.trim().slice(0,30));
await page.click("#practice-area .option >> nth=0");
await page.waitForSelector("#next-q");
const daily181 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_18100_daily")||"{}"));
check("18100 answer counted", daily181.count===1, JSON.stringify(daily181));
await page.goto(base + "?exam=18100&chapter=" + encodeURIComponent("顧客服務作業"), { waitUntil: "networkidle" });
await page.waitForSelector("#practice-area .option");
check("18100 chapter deep link", (await page.textContent("#practice-area")).includes("章節練習・顧客服務作業"));
await page.click("#leave-practice");
await page.click('[data-view="mock"]');
const mockIntro181 = await page.textContent("#mock-area");
check("18100 mock intro 64+16", mockIntro181.includes("專業 64 題")
  && mockIntro181.includes("共同科目每科 4 題"), mockIntro181.trim().slice(0,80));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
const mockStems181 = [];
for (let i=0;i<80;i++){
  mockStems181.push((await page.textContent("#mock-area .stem")).trim());
  await page.click("#mock-area .option >> nth=0");
  if(i<79) await page.click("#mock-next");
}
const comp181 = await page.evaluate((stems) => {
  const byStem = {};
  for (const q of window.QUESTION_BANK.questions) (byStem[q.stem] = byStem[q.stem] || new Set()).add(q.exam);
  const counts = { pro:0, common:0 }; let ambiguous = 0;
  for (const s of stems) {
    const exams = byStem[s];
    if (!exams || exams.size !== 1) { ambiguous++; continue; }
    const e = [...exams][0];
    if (e === "18100") counts.pro++; else if (e === "common") counts.common++;
  }
  return { counts, ambiguous };
}, mockStems181);
check("18100 mock composition 64/16", comp181.counts.pro>=62 && comp181.counts.common>=14 && comp181.ambiguous<=4, JSON.stringify(comp181));
await page.click("#mock-submit");
await page.waitForSelector("#mock-area .bigstat");
const mockText181 = await page.textContent("#mock-area");
check("18100 mock score+estimate", /分/.test(mockText181) && mockText181.includes("及格預估"), mockText181.trim().slice(0,60));
const recs181 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_18100_records")||"[]"));
check("18100 mock record total 80", recs181.length===1 && recs181[0].total===80, JSON.stringify(recs181[0]));
await page.click('[data-view="records"]');
check("18100 records estimate+streak", (await page.textContent("#records-area")).includes("及格預估")
  && (await page.textContent("#records-area")).includes("連續練"));
await page.click('[data-view="wrong"]');
check("18100 wrong book has items", !(await page.textContent("#wrong-area")).includes("錯題本是空的"));
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(base + "?exam=18100", { waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainW181 = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("18100 1440 no overflow + wide", overflow<=0 && mainW181>=1100, `overflow=${overflow} main=${mainW181}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-18100-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });

// 電腦軟體應用乙級 118002（2026-12-28 加做乙級第一科）：面板乙級標籤/搜尋、複選作答、診斷組成、模擬考組成與計分
await page.goto(base + "?exam=118002", { waitUntil: "networkidle" });
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("118002 total 1278 + kicker 乙級", (await page.textContent("#home-kicker")).includes("電腦軟體應用乙級")
  && (await page.textContent("#total-count")).includes("1,278"));
check("118002 mock-status 複選", (await page.textContent("#mock-status")).includes("單選 60＋複選 20"));
await page.fill("#catalog-search", "乙級");
const searchB = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r => r.dataset.exam));
check("catalog search 乙級 -> 007002+118002+100002", searchB.join() === "007002,118002,100002", searchB.join());
const levelTag = await page.evaluate(() => document.querySelector('.catalog-row[data-exam="118002"] .level-tag')?.textContent);
check("catalog 乙級標籤", levelTag === "乙級", String(levelTag));
await page.click('.catalog-row[data-exam="118002"]');
await page.waitForSelector("#view-practice.active .option");
await page.click('[data-view="home"]');
// 複選作答：種子 session 第一題複選、第二題單選，接續進來作答
const seedB = await page.evaluate(() => {
  const bank = window.QUESTION_BANK.questions;
  const multi = bank.find(q => q.exam === "118002" && Array.isArray(q.answer));
  const single = bank.find(q => q.exam === "118002" && !Array.isArray(q.answer));
  localStorage.setItem("eq2_118002_session", JSON.stringify({
    exam: "118002", ids: [multi.id, single.id], i: 0, right: 0, answered: 0,
    section: null, mode: "daily", label: "今日任務", currentPick: null, results: [] }));
  return { multiAns: multi.answer, singleAns: single.answer };
});
await page.reload({ waitUntil: "networkidle" });
await page.waitForSelector("#resume-btn");
await page.click("#resume-btn");
await page.waitForSelector("#multi-submit");
check("118002 複選題提示+送出鈕", (await page.textContent("#practice-area")).includes("複選：全部選對才給分"));
for (const a of seedB.multiAns) await page.click(`#practice-area .option[data-idx="${a}"]`);
await page.click("#multi-submit");
await page.waitForSelector("#next-q");
check("118002 複選全對答對", (await page.textContent("#feedback")).includes("答對了"));
await page.click("#next-q");
await page.waitForSelector("#practice-area .option");
const wrongPick = seedB.singleAns === 1 ? 2 : 1;
await page.click(`#practice-area .option[data-idx="${wrongPick}"]`);
await page.waitForSelector("#next-q");
check("118002 單選答錯顯示答案", (await page.textContent("#feedback")).includes("答錯了，正確答案是 " + seedB.singleAns));
await page.click("#next-q");
await page.waitForFunction(() => document.querySelector("#practice-area").textContent.includes("練完了"));
check("118002 練習小結 1/2", (await page.textContent("#practice-area")).includes("1/2"));
// 診斷組成：專業單選 9＋複選 5＋資訊共用 2＋共同 4
await page.goto(base + "?exam=118002", { waitUntil: "networkidle" });
await page.click("#go-diag");
await page.waitForSelector("#practice-area .option");
const diagB = await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem("eq2_118002_session"));
  const byId = {}; window.QUESTION_BANK.questions.forEach(q => byId[q.id] = q);
  const qs = s.ids.map(id => byId[id]);
  return { n: qs.length, multi: qs.filter(q => Array.isArray(q.answer)).length,
           info: qs.filter(q => q.exam === "info").length,
           common: qs.filter(q => q.exam === "common").length };
});
check("118002 診斷組成 20題含複選5", diagB.n === 20 && diagB.multi === 5 && diagB.info === 2 && diagB.common === 4,
  JSON.stringify(diagB));
await page.evaluate(() => localStorage.removeItem("eq2_118002_session"));
// 模擬考：介紹文、組成（複選 20）、全對計分 100
await page.goto(base + "?exam=118002", { waitUntil: "networkidle" });
await page.click('[data-view="mock"]');
const mockIntroB = await page.textContent("#mock-area");
check("118002 mock intro 乙級組成", mockIntroB.includes("專業單選 35 題＋複選 20 題")
  && mockIntroB.includes("資訊相關職類共用工作項目 9 題") && mockIntroB.includes("複選每題 2 分"), mockIntroB.trim().slice(0, 80));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
let multiSeen = 0;
for (let i = 0; i < 80; i++) {
  const stem = (await page.textContent("#mock-area .stem")).trim();
  const optTexts = await page.evaluate(() =>
    [...document.querySelectorAll("#mock-area .option")].map(o => o.textContent.replace(/\s+/g, " ").trim()));
  const ans = await page.evaluate(({ st, opts }) => {
    const norm = s => String(s).replace(/\s+/g, " ").trim();
    const cands = window.QUESTION_BANK.questions.filter(x => x.stem === st);
    const q = cands.find(x => x.options.every((o, i) => opts[i] && opts[i].includes(norm(o).slice(0, 12))))
      || cands[0];
    return q ? (Array.isArray(q.answer) ? q.answer : [q.answer]) : null;
  }, { st: stem, opts: optTexts });
  if (!ans) { check("118002 mock 題幹對得到題庫", false, stem.slice(0, 40)); break; }
  if (ans.length > 1) multiSeen++;
  for (const a of ans) await page.click(`#mock-area .option[data-idx="${a}"]`);
  if (i < 79) await page.click("#mock-next");
}
check("118002 mock 複選 20 題", multiSeen === 20, "multi=" + multiSeen);
await page.click("#mock-submit");
await page.waitForFunction(() => document.querySelector("#mock-area").textContent.includes("模擬考結果"));
const mockTextB = await page.textContent("#mock-area");
check("118002 mock 全對 100 分+算法", mockTextB.includes("100") && mockTextB.includes("答對 80／80 題")
  && mockTextB.includes("單選 60 題每題 1 分＋複選 20 題每題 2 分"), mockTextB.trim().slice(0, 80));
const recsB = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_118002_records") || "[]"));
check("118002 mock record 100", recsB.length === 1 && recsB[0].score === 100 && recsB[0].total === 80,
  JSON.stringify(recsB[0]));
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + "?exam=118002", { waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 118002", overflow <= 0, `overflow=${overflow}`);
await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: "preview-118002-390.png" });
await page.setViewportSize({ width: 1440, height: 900 });
await page.reload({ waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainWB = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("118002 1440 no overflow + wide", overflow <= 0 && mainWB >= 1100, `overflow=${overflow} main=${mainWB}`);
await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: "preview-118002-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });

// 電腦硬體裝修 12000：搜尋切換、總題數、含圖註記、配題、錯題優先、章節深連結、模擬考 48+16+16 全程、成績/錯題本
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.fill("#catalog-search", "硬體裝修");
const search120 = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 硬體裝修 -> 12000 only", search120.join()==="12000", search120.join());
await page.click('.catalog-row[data-exam="12000"]');
await page.waitForSelector("#view-practice.active .option");
await page.click('[data-view="home"]');
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("switch 12000 total 1108", (await page.textContent("#home-kicker")).includes("電腦硬體裝修丙級")
  && (await page.textContent("#total-count")).includes("1,108")
  && (await page.textContent("#total-note")).includes("專業 606"), await page.textContent("#total-note"));
check("12000 excluded note img", (await page.textContent("#excluded-note")).includes("606 題全收")
  && (await page.textContent("#excluded-note")).includes("程式碼圖題"), await page.textContent("#excluded-note"));
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 12000", overflow <= 0, `overflow=${overflow}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-12000-390.png" });
await setExamDate(30);
check("12000 quota 30d =37 (1108/30)", (await page.textContent("#practice-title")).includes("今日任務 37 題"), await page.textContent("#practice-title"));
const wrong120 = await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="12000").slice(0,2);
  const w = {}; qs.forEach(q=>w[q.id]={count:1,streak:0,last:"2026-01-01"});
  localStorage.setItem("eq2_12000_wrong", JSON.stringify(w));
  return qs.map(q=>q.stem);
});
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const first120 = await page.textContent("#practice-area .stem");
check("12000 daily wrong-first", wrong120.includes(first120.trim()), first120.trim().slice(0,30));
await page.click("#practice-area .option >> nth=0");
await page.waitForSelector("#next-q");
const daily120 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_12000_daily")||"{}"));
check("12000 answer counted", daily120.count===1, JSON.stringify(daily120));
await page.goto(base + "?exam=12000&chapter=" + encodeURIComponent("工作方法"), { waitUntil: "networkidle" });
await page.waitForSelector("#practice-area .option");
check("12000 chapter deep link", (await page.textContent("#practice-area")).includes("章節練習・工作方法"));
await page.click("#leave-practice");
await page.click('[data-view="mock"]');
const mockIntro120 = await page.textContent("#mock-area");
check("12000 mock intro 48+16+16", mockIntro120.includes("專業 48 題")
  && mockIntro120.includes("資訊相關職類共用工作項目 16 題")
  && mockIntro120.includes("共同科目每科 4 題"), mockIntro120.trim().slice(0,100));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
const mockStems120 = [];
for (let i=0;i<80;i++){
  mockStems120.push((await page.textContent("#mock-area .stem")).trim());
  await page.click("#mock-area .option >> nth=0");
  if(i<79) await page.click("#mock-next");
}
const comp120 = await page.evaluate((stems) => {
  const byStem = {};
  for (const q of window.QUESTION_BANK.questions) (byStem[q.stem] = byStem[q.stem] || new Set()).add(q.exam);
  const counts = { pro:0, info:0, common:0 }; let ambiguous = 0;
  for (const s of stems) {
    const exams = byStem[s];
    if (!exams || exams.size !== 1) { ambiguous++; continue; }
    const e = [...exams][0];
    if (e === "12000") counts.pro++; else if (e === "info") counts.info++; else if (e === "common") counts.common++;
  }
  return { counts, ambiguous };
}, mockStems120);
check("12000 mock composition 48/16/16", comp120.counts.pro>=46 && comp120.counts.info>=14 && comp120.counts.common>=14 && comp120.ambiguous<=4, JSON.stringify(comp120));
await page.click("#mock-submit");
await page.waitForSelector("#mock-area .bigstat");
const mockText120 = await page.textContent("#mock-area");
check("12000 mock score+estimate", /分/.test(mockText120) && mockText120.includes("及格預估"), mockText120.trim().slice(0,60));
const recs120 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_12000_records")||"[]"));
check("12000 mock record total 80", recs120.length===1 && recs120[0].total===80, JSON.stringify(recs120[0]));
await page.click('[data-view="records"]');
check("12000 records estimate+streak", (await page.textContent("#records-area")).includes("及格預估")
  && (await page.textContent("#records-area")).includes("連續練"));
await page.click('[data-view="wrong"]');
check("12000 wrong book has items", !(await page.textContent("#wrong-area")).includes("錯題本是空的"));
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(base + "?exam=12000", { waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainW120 = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("12000 1440 no overflow + wide", overflow<=0 && mainW120>=1100, `overflow=${overflow} main=${mainW120}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-12000-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });

// 室內配線乙級 007002（2026-12-30 乙級第二科，無專屬共用科目）：總題數、診斷組成、模擬考 44+20+16 全對計分、390/1440
await page.evaluate(() => localStorage.clear());
await page.goto(base + "?exam=007002", { waitUntil: "networkidle" });
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("007002 total 1235 + kicker 乙級", (await page.textContent("#home-kicker")).includes("室內配線乙級")
  && (await page.textContent("#total-count")).includes("1,235")
  && (await page.textContent("#total-note")).includes("專業 839"), await page.textContent("#total-note"));
check("007002 excluded note 複選243", (await page.textContent("#excluded-note")).includes("複選 243"),
  await page.textContent("#excluded-note"));
await page.click("#go-diag");
await page.waitForSelector("#practice-area .option");
const diag7 = await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem("eq2_007002_session"));
  const byId = {}; window.QUESTION_BANK.questions.forEach(q => byId[q.id] = q);
  const qs = s.ids.map(id => byId[id]);
  return { n: qs.length, multi: qs.filter(q => Array.isArray(q.answer)).length,
           pro: qs.filter(q => q.exam === "007002").length,
           common: qs.filter(q => q.exam === "common").length };
});
check("007002 診斷組成 20題 專業16含複選5+共同4", diag7.n === 20 && diag7.multi === 5 && diag7.pro === 16 && diag7.common === 4,
  JSON.stringify(diag7));
await page.evaluate(() => localStorage.removeItem("eq2_007002_session"));
await page.goto(base + "?exam=007002", { waitUntil: "networkidle" });
await page.click('[data-view="mock"]');
const mockIntro7 = await page.textContent("#mock-area");
check("007002 mock intro 乙級無共用組成", mockIntro7.includes("專業單選 44 題＋複選 20 題")
  && mockIntro7.includes("複選每題 2 分"), mockIntro7.trim().slice(0, 80));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
let multiSeen7 = 0;
for (let i = 0; i < 80; i++) {
  const stem = (await page.textContent("#mock-area .stem")).trim();
  const optTexts = await page.evaluate(() =>
    [...document.querySelectorAll("#mock-area .option")].map(o => o.textContent.replace(/\s+/g, " ").trim()));
  const figSrc = await page.evaluate(() =>
    [...document.querySelectorAll("#mock-area img")].map(im => im.getAttribute("src")));
  const ans = await page.evaluate(({ st, opts, figs }) => {
    const norm = s => String(s).replace(/\s+/g, " ").trim();
    const cands = window.QUESTION_BANK.questions.filter(x => x.stem === st);
    const q = cands.find(x => [...(x.images || []), ...(x.option_images || [])].filter(Boolean).some(p => figs.some(f => f.endsWith(p.split("/").pop()))))
      || cands.find(x => x.options.every((o, i) => opts[i] && opts[i].includes(norm(o).slice(0, 12))))
      || cands[0];
    return q ? (Array.isArray(q.answer) ? q.answer : [q.answer]) : null;
  }, { st: stem, opts: optTexts, figs: figSrc });
  if (!ans) { check("007002 mock 題幹對得到題庫", false, stem.slice(0, 40)); break; }
  if (ans.length > 1) multiSeen7++;
  for (const a of ans) await page.click(`#mock-area .option[data-idx="${a}"]`);
  if (i < 79) await page.click("#mock-next");
}
check("007002 mock 複選 20 題", multiSeen7 === 20, "multi=" + multiSeen7);
await page.click("#mock-submit");
await page.waitForFunction(() => document.querySelector("#mock-area").textContent.includes("模擬考結果"));
const mockText7 = await page.textContent("#mock-area");
check("007002 mock 全對 100 分", mockText7.includes("100") && mockText7.includes("答對 80／80 題"),
  mockText7.trim().slice(0, 80));
const recs7 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_007002_records") || "[]"));
check("007002 mock record 100", recs7.length === 1 && recs7[0].score === 100 && recs7[0].total === 80,
  JSON.stringify(recs7[0]));
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + "?exam=007002", { waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 007002", overflow <= 0, `overflow=${overflow}`);
await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: "preview-007002-390.png" });
await page.setViewportSize({ width: 1440, height: 900 });
await page.reload({ waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainW7 = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("007002 1440 no overflow + wide", overflow <= 0 && mainW7 >= 1100, `overflow=${overflow} main=${mainW7}`);
await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: "preview-007002-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });

// 女子美髮 06700（2026-12-31 丙級，美容美髮共同抽 16）：搜尋切換、總題數、配題、錯題優先、章節深連結、模擬考 48+16+16、390/1440
await page.evaluate(() => localStorage.clear());
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base, { waitUntil: "networkidle" });
await page.fill("#catalog-search", "女子美髮");
const search67 = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 女子美髮 -> 06700 only", search67.join()==="06700", search67.join());
await page.click('.catalog-row[data-exam="06700"]');
await page.waitForSelector("#view-practice.active .option");
await page.click('[data-view="home"]');
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("switch 06700 total 1303", (await page.textContent("#home-kicker")).includes("女子美髮丙級")
  && (await page.textContent("#total-count")).includes("1,303")
  && (await page.textContent("#total-note")).includes("專業 608"), await page.textContent("#total-note"));
check("06700 excluded note 全收+115版", (await page.textContent("#excluded-note")).includes("608 題全收")
  && (await page.textContent("#excluded-note")).includes("067003A13"), await page.textContent("#excluded-note"));
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 06700", overflow <= 0, `overflow=${overflow}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-06700-390.png" });
await setExamDate(30);
check("06700 quota 30d =44 (1303/30)", (await page.textContent("#practice-title")).includes("今日任務 44 題"), await page.textContent("#practice-title"));
const wrong67 = await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="06700").slice(0,2);
  const w = {}; qs.forEach(q=>w[q.id]={count:1,streak:0,last:"2026-01-01"});
  localStorage.setItem("eq2_06700_wrong", JSON.stringify(w));
  return qs.map(q=>q.stem);
});
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const first67 = await page.textContent("#practice-area .stem");
check("06700 daily wrong-first", wrong67.includes(first67.trim()), first67.trim().slice(0,30));
await page.goto(base + "?exam=06700&chapter=" + encodeURIComponent("燙髮"), { waitUntil: "networkidle" });
await page.waitForSelector("#practice-area .option");
check("06700 chapter deep link", (await page.textContent("#practice-area")).includes("章節練習・燙髮"));
await page.click("#leave-practice");
await page.click('[data-view="mock"]');
const mockIntro67 = await page.textContent("#mock-area");
check("06700 mock intro 48+16+16", mockIntro67.includes("專業 48 題")
  && mockIntro67.includes("美容美髮相關職類安全衛生共同科目 16 題")
  && mockIntro67.includes("共同科目每科 4 題"), mockIntro67.trim().slice(0,100));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
const mockStems67 = [];
for (let i=0;i<80;i++){
  mockStems67.push((await page.textContent("#mock-area .stem")).trim());
  await page.click("#mock-area .option >> nth=0");
  if(i<79) await page.click("#mock-next");
}
const comp67 = await page.evaluate((stems) => {
  const byStem = {};
  for (const q of window.QUESTION_BANK.questions) (byStem[q.stem] = byStem[q.stem] || new Set()).add(q.exam);
  const counts = { pro:0, beauty:0, common:0 }; let ambiguous = 0;
  for (const s of stems) {
    const exams = byStem[s];
    if (!exams || exams.size !== 1) { ambiguous++; continue; }
    const e = [...exams][0];
    if (e === "06700") counts.pro++; else if (e === "beauty") counts.beauty++; else if (e === "common") counts.common++;
  }
  return { counts, ambiguous };
}, mockStems67);
check("06700 mock composition 48/16/16", comp67.counts.pro>=46 && comp67.counts.beauty>=14 && comp67.counts.common>=14 && comp67.ambiguous<=4, JSON.stringify(comp67));
await page.click("#mock-submit");
await page.waitForSelector("#mock-area .bigstat");
const recs67 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_06700_records")||"[]"));
check("06700 mock record total 80", recs67.length===1 && recs67[0].total===80, JSON.stringify(recs67[0]));
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(base + "?exam=06700", { waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainW67 = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("06700 1440 no overflow + wide", overflow<=0 && mainW67>=1100, `overflow=${overflow} main=${mainW67}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-06700-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });


// 美容乙級 100002（2027-01-01 乙級第三科，美容美髮共同抽 16）：搜尋切換、配題、診斷 7+5+4+4、模擬考 28+20+16+16 全對、390/1440
await page.evaluate(() => localStorage.clear());
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base, { waitUntil: "networkidle" });
await page.fill("#catalog-search", "美容乙級");
const search100b = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 美容乙級 -> 100002 only", search100b.join()==="100002", search100b.join());
await page.click('.catalog-row[data-exam="100002"]');
await page.waitForSelector("#view-practice.active .option");
await page.click('[data-view="home"]');
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("switch 100002 total 1400", (await page.textContent("#home-kicker")).includes("美容乙級")
  && (await page.textContent("#total-count")).includes("1,400")
  && (await page.textContent("#total-note")).includes("專業 705"), await page.textContent("#total-note"));
check("100002 excluded note 複選161", (await page.textContent("#excluded-note")).includes("複選 161"),
  await page.textContent("#excluded-note"));
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 100002", overflow <= 0, `overflow=${overflow}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-100002-390.png" });
await setExamDate(30);
check("100002 quota 30d =47 (1400/30)", (await page.textContent("#practice-title")).includes("今日任務 47 題"), await page.textContent("#practice-title"));
await page.click("#go-diag");
await page.waitForSelector("#practice-area .option");
const diag100b = await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem("eq2_100002_session"));
  const byId = {}; window.QUESTION_BANK.questions.forEach(q => byId[q.id] = q);
  const qs = s.ids.map(id => byId[id]);
  return { n: qs.length, multi: qs.filter(q => Array.isArray(q.answer)).length,
           pro: qs.filter(q => q.exam === "100002").length,
           beauty: qs.filter(q => q.exam === "beauty").length,
           common: qs.filter(q => q.exam === "common").length };
});
check("100002 診斷組成 20題 專業12含複選5+美容美髮4+共同4", diag100b.n === 20 && diag100b.multi === 5 && diag100b.pro === 12 && diag100b.beauty === 4 && diag100b.common === 4,
  JSON.stringify(diag100b));
await page.evaluate(() => localStorage.removeItem("eq2_100002_session"));
await page.goto(base + "?exam=100002", { waitUntil: "networkidle" });
await page.click('[data-view="mock"]');
const mockIntro100b = await page.textContent("#mock-area");
check("100002 mock intro 28+20+16+16", mockIntro100b.includes("專業單選 28 題＋複選 20 題")
  && mockIntro100b.includes("美容美髮相關職類安全衛生共同科目 16 題")
  && mockIntro100b.includes("複選每題 2 分"), mockIntro100b.trim().slice(0,100));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
let multiSeen100b = 0; const mockStems100b = [];
for (let i = 0; i < 80; i++) {
  const stem = (await page.textContent("#mock-area .stem")).trim();
  mockStems100b.push(stem);
  const optTexts100b = await page.evaluate(() =>
    [...document.querySelectorAll("#mock-area .option")].map(o => o.textContent.replace(/\s+/g, " ").trim()));
  const ans = await page.evaluate(({ st, opts }) => {
    const norm = s => String(s).replace(/\s+/g, " ").trim();
    const cands = window.QUESTION_BANK.questions.filter(x => x.stem === st);
    const q = cands.find(x => x.options.every((o, i) => opts[i] && opts[i].includes(norm(o).slice(0, 12))))
      || cands[0];
    return q ? (Array.isArray(q.answer) ? q.answer : [q.answer]) : null;
  }, { st: stem, opts: optTexts100b });
  if (!ans) { check("100002 mock 題幹對得到題庫", false, stem.slice(0,40)); break; }
  if (ans.length > 1) multiSeen100b++;
  for (const a of ans) await page.click(`#mock-area .option[data-idx="${a}"]`);
  if (i < 79) await page.click("#mock-next");
}
check("100002 mock 複選 20 題", multiSeen100b === 20, "multi=" + multiSeen100b);
const comp100b = await page.evaluate((stems) => {
  const byStem = {};
  for (const q of window.QUESTION_BANK.questions) (byStem[q.stem] = byStem[q.stem] || new Set()).add(q.exam);
  const counts = { pro:0, beauty:0, common:0 }; let ambiguous = 0;
  for (const s of stems) {
    const exams = byStem[s];
    if (!exams || exams.size !== 1) { ambiguous++; continue; }
    const e = [...exams][0];
    if (e === "100002") counts.pro++; else if (e === "beauty") counts.beauty++; else if (e === "common") counts.common++;
  }
  return { counts, ambiguous };
}, mockStems100b);
check("100002 mock composition 48/16/16", comp100b.counts.pro>=44 && comp100b.counts.beauty>=13 && comp100b.counts.common>=13 && comp100b.ambiguous<=6, JSON.stringify(comp100b));
await page.click("#mock-submit");
await page.waitForFunction(() => document.querySelector("#mock-area").textContent.includes("模擬考結果"));
const mockText100b = await page.textContent("#mock-area");
check("100002 mock 全對 100 分", mockText100b.includes("100") && mockText100b.includes("答對 80／80 題"),
  mockText100b.trim().slice(0,80));
const recs100b = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_100002_records")||"[]"));
check("100002 mock record 100", recs100b.length===1 && recs100b[0].score===100 && recs100b[0].total===80, JSON.stringify(recs100b[0]));
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(base + "?exam=100002", { waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainW100b = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("100002 1440 no overflow + wide", overflow<=0 && mainW100b>=1100, `overflow=${overflow} main=${mainW100b}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-100002-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });


// 男子理髮 06000（2027-01-02 丙級，美容美髮共同抽 16）：搜尋切換、總題數、配題、錯題優先、章節深連結、模擬考 48+16+16、390/1440
await page.evaluate(() => localStorage.clear());
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base, { waitUntil: "networkidle" });
await page.fill("#catalog-search", "男子理髮");
const search60 = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
check("catalog search 男子理髮 -> 06000 only", search60.join()==="06000", search60.join());
await page.click('.catalog-row[data-exam="06000"]');
await page.waitForSelector("#view-practice.active .option");
await page.click('[data-view="home"]');
await page.waitForFunction(() => !document.querySelector("#coach").textContent.includes("載入題庫中"));
check("switch 06000 total 1134", (await page.textContent("#home-kicker")).includes("男子理髮丙級")
  && (await page.textContent("#total-count")).includes("1,134")
  && (await page.textContent("#total-note")).includes("專業 439"), await page.textContent("#total-note"));
check("06000 excluded note 全收", (await page.textContent("#excluded-note")).includes("439 題全收"),
  await page.textContent("#excluded-note"));
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("390 no overflow 06000", overflow <= 0, `overflow=${overflow}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-06000-390.png" });
await setExamDate(30);
check("06000 quota 30d =38 (1134/30)", (await page.textContent("#practice-title")).includes("今日任務 38 題"), await page.textContent("#practice-title"));
const wrong60 = await page.evaluate(() => {
  const qs = window.QUESTION_BANK.questions.filter(q=>q.exam==="06000").slice(0,2);
  const w = {}; qs.forEach(q=>w[q.id]={count:1,streak:0,last:"2026-01-01"});
  localStorage.setItem("eq2_06000_wrong", JSON.stringify(w));
  return qs.map(q=>q.stem);
});
await page.click("#go-practice");
await page.waitForSelector("#practice-area .option");
const first60 = await page.textContent("#practice-area .stem");
check("06000 daily wrong-first", wrong60.includes(first60.trim()), first60.trim().slice(0,30));
await page.goto(base + "?exam=06000&chapter=" + encodeURIComponent("修剃臉部"), { waitUntil: "networkidle" });
await page.waitForSelector("#practice-area .option");
check("06000 chapter deep link", (await page.textContent("#practice-area")).includes("章節練習・修剃臉部"));
await page.click("#leave-practice");
await page.click('[data-view="mock"]');
const mockIntro60 = await page.textContent("#mock-area");
check("06000 mock intro 48+16+16", mockIntro60.includes("專業 48 題")
  && mockIntro60.includes("美容美髮相關職類安全衛生共同科目 16 題")
  && mockIntro60.includes("共同科目每科 4 題"), mockIntro60.trim().slice(0,100));
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
const mockStems60 = [];
for (let i=0;i<80;i++){
  mockStems60.push((await page.textContent("#mock-area .stem")).trim());
  await page.click("#mock-area .option >> nth=0");
  if(i<79) await page.click("#mock-next");
}
const comp60 = await page.evaluate((stems) => {
  const byStem = {};
  for (const q of window.QUESTION_BANK.questions) (byStem[q.stem] = byStem[q.stem] || new Set()).add(q.exam);
  const counts = { pro:0, beauty:0, common:0 }; let ambiguous = 0;
  for (const s of stems) {
    const exams = byStem[s];
    if (!exams || exams.size !== 1) { ambiguous++; continue; }
    const e = [...exams][0];
    if (e === "06000") counts.pro++; else if (e === "beauty") counts.beauty++; else if (e === "common") counts.common++;
  }
  return { counts, ambiguous };
}, mockStems60);
check("06000 mock composition 48/16/16", comp60.counts.pro>=46 && comp60.counts.beauty>=14 && comp60.counts.common>=14 && comp60.ambiguous<=4, JSON.stringify(comp60));
await page.click("#mock-submit");
await page.waitForSelector("#mock-area .bigstat");
const recs60 = await page.evaluate(() => JSON.parse(localStorage.getItem("eq2_06000_records")||"[]"));
check("06000 mock record total 80", recs60.length===1 && recs60[0].total===80, JSON.stringify(recs60[0]));
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(base + "?exam=06000", { waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainW60 = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("06000 1440 no overflow + wide", overflow<=0 && mainW60>=1100, `overflow=${overflow} main=${mainW60}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-06000-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });

// 落地頁：24 頁標題/總題數/章節加總/CTA 深連結；sitemap 含 14 頁
const landingExpect = { "00100": "1,045", "00700": "1,013", "07602": "1,345", "07601": "1,207", "01000": "973", "11800": "1,250", "07700": "1,214", "10000": "1,054", "01300": "996", "01600": "1,109", "02000": "1,161", "14500": "995", "15100": "996", "17800": "1,017", "14900": "1,158", "02800": "1,047", "06100": "996", "18100": "1,018", "118002": "1,278", "12000": "1,108", "007002": "1,235", "06700": "1,303", "100002": "1,400", "06000": "1,134" };
for (const [code, total] of Object.entries(landingExpect)) {
  await page.goto(base + "exam/" + code + "/", { waitUntil: "networkidle" });
  await page.evaluate(() => document.querySelectorAll("details").forEach(d => d.open = true));
  const info = await page.evaluate(() => ({
    title: document.title,
    h1: document.querySelector("h1")?.textContent || "",
    firstPara: document.querySelector(".landing-left .body")?.textContent || "",
    big: document.querySelector(".bigstat span").textContent,
    cta: document.querySelector(".landing-cta").getAttribute("href"),
    sum: [...document.querySelectorAll(".chapter-link")].reduce((s, b) => s + Number(b.dataset.count), 0),
    charts: document.querySelectorAll(".section-list[role=group]").length,
    maxBarW: Math.max(...[...document.querySelectorAll(".chapter-link .bar-fill")].map(r => parseFloat(r.style.width))),
    minRowH: Math.min(...[...document.querySelectorAll(".chapter-link")].map(r => r.getBoundingClientRect().height)),
    chartAria: [...document.querySelectorAll(".section-list[role=group]")].every(f => (f.getAttribute("aria-label") || "").includes("共")),
    chapterHrefs: [...document.querySelectorAll(".chapter-link")].map(a => a.getAttribute("href")),
    body: document.body.textContent,
  }));
  check("landing " + code + " title+total+bar chart sum+cta",
    info.title.endsWith("學科題庫｜證照刷題") && info.h1.endsWith("學科題庫")
    && info.firstPara.startsWith(info.h1 + "，線上免費刷") && info.big === total
    && info.sum === Number(total.replace(",", "")) && info.cta === "/?exam=" + code + "&start=practice"
    && info.charts >= 2 && info.maxBarW === 100 && info.minRowH >= 48 && info.chartAria
    && info.chapterHrefs.every(h => h.startsWith("/?exam=" + code + "&chapter="))
    && !info.body.includes("條越長題越多") && info.body.includes("練這章"),
    JSON.stringify({ title: info.title, big: info.big, sum: info.sum, cta: info.cta, charts: info.charts, maxBarW: info.maxBarW, minRowH: info.minRowH }));
  check("landing " + code + " email hidden", !info.body.includes("mumu9988@muse.ai")
    && info.body.includes("聯絡信箱"));
  if (code === "07602")
    check("landing 07602 old-copy note + mock 48", info.body.includes("舊版副本") && info.body.includes("專業 48 題"));
  if (code === "07700")
    check("landing 07700 three-items + mock 48+16 food", info.body.includes("麵包、西點蛋糕、餅乾三項共用")
      && info.body.includes("專業 48 題") && info.body.includes("食品安全衛生及營養 16 題"));
  if (code === "10000")
    check("landing 10000 no-cover + mock 48+16 beauty", info.body.includes("100003A15")
      && info.body.includes("專業 48 題") && info.body.includes("美容美髮相關職類安全衛生共同科目 16 題"));
  if (code === "01300")
    check("landing 01300 version + mock 64", info.body.includes("013003A13")
      && info.body.includes("專業 64 題") && info.body.includes("識圖符號與電路圖題也收了"));
  if (code === "01600")
    check("landing 01600 version + mock 64", info.body.includes("016003A13")
      && info.body.includes("專業 64 題") && info.body.includes("管線符號與管路圖題也收了"));
  if (code === "02000")
    check("landing 02000 version + mock 64", info.body.includes("020003A11")
      && info.body.includes("專業 64 題") && info.body.includes("測微器、煞車與電系符號圖題也收了"));
  if (code === "14500")
    check("landing 14500 version + mock 64", info.body.includes("145003A13")
      && info.body.includes("專業 64 題") && info.body.includes("測微器、感知器與電器符號圖題也收了"));
  if (code === "15100")
    check("landing 15100 no-cover + mock 64", info.body.includes("專業副本無封面")
      && info.body.includes("專業 64 題") && info.body.includes("儀表警示燈、安全標貼與貨物標誌圖題也收了"));
  if (code === "17800")
    check("landing 17800 no-cover + mock 64", info.body.includes("專業副本無封面")
      && info.body.includes("專業 64 題") && info.body.includes("官方刪的 4 題沒收"));
  if (code === "14900")
    check("landing 14900 two-items + mock 64", info.body.includes("人工記帳、資訊兩項共用")
      && info.body.includes("專業 64 題") && info.body.includes("149003A15"));
  if (code === "06100")
    check("landing 06100 version + mock 64", info.body.includes("061004A13")
      && info.body.includes("專業 64 題") && info.body.includes("軸距與吊掛方法圖題也收了"));
  if (code === "18100")
    check("landing 18100 version + mock 64", info.body.includes("181003A13")
      && info.body.includes("專業 64 題") && info.body.includes("陳列與賣場平面圖題也收了"));
  if (code === "02800")
    check("landing 02800 version + mock 64", info.body.includes("028003A11")
      && info.body.includes("專業 64 題") && info.body.includes("電子電機符號與電路圖題也收了"));
  if (code === "11800")
    check("landing 11800 version + mock 48+16 info", info.body.includes("115 年版") && info.body.includes("專業 48 題")
      && info.body.includes("資訊相關職類共用工作項目 16 題") && info.body.includes("14 題要看圖"));
  if (code === "118002")
    check("landing 118002 version + mock 乙級組成", info.body.includes("118002A15") && info.body.includes("專業單選 35 題＋複選 20 題")
      && info.body.includes("資訊相關職類共用工作項目 9 題") && info.body.includes("複選每題 2 分"));
  if (code === "12000")
    check("landing 12000 version + mock 48+16 info", info.body.includes("120003A13") && info.body.includes("專業 48 題")
      && info.body.includes("資訊相關職類共用工作項目 16 題") && info.body.includes("識圖符號、電路波形與程式碼圖題也收了"));
  if (code === "06700")
    check("landing 06700 version + mock 48+16 beauty", info.body.includes("067003A13") && info.body.includes("專業 48 題")
      && info.body.includes("美容美髮相關職類安全衛生共同科目 16 題"));
  if (code === "100002")
    check("landing 100002 version + mock 乙級28+20+16", info.body.includes("100002A14") && info.body.includes("專業單選 28 題＋複選 20 題")
      && info.body.includes("美容美髮相關職類安全衛生共同科目 16 題") && info.body.includes("複選每題 2 分"));
  if (code === "06000")
    check("landing 06000 version + mock 48+16 beauty", info.body.includes("060003A12") && info.body.includes("專業 48 題")
      && info.body.includes("美容美髮相關職類安全衛生共同科目 16 題"));
}
await page.goto(base + "exam/00100/", { waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("landing 390 no overflow", overflow <= 0, `overflow=${overflow}`);
await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({ path: "preview-landing-390.png" });
await page.setViewportSize({ width: 1440, height: 900 });
await page.reload({ waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const landingW = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("landing 1440 wide no overflow", overflow <= 0 && landingW >= 1100, `overflow=${overflow} main=${landingW}`);
await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({ path: "preview-landing-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });
const sitemap = await page.evaluate(async () => (await (await fetch("/sitemap.xml")).text()));
check("sitemap has home + 24 landing + 23 guide + subsidy", sitemap.includes("quiz.taicalc.com/</loc>")
  && ["00100", "00700", "07602", "07601", "01000", "11800", "118002", "07700", "10000", "01300", "01600", "02000", "14500", "15100", "17800", "14900", "02800", "06100", "18100", "12000", "007002", "06700", "100002", "06000"].every(c => sitemap.includes("/exam/" + c + "/"))
  && ["00100", "00700", "07602", "11800", "118002", "02000", "14500", "01000", "15100", "01300", "17800", "07700", "14900", "10000", "02800", "01600", "06100", "18100", "12000", "007002", "06700", "100002", "06000"].every(c => sitemap.includes("/guide/" + c + "/"))
  && sitemap.includes("/subsidy/"));
// 搜尋型文章 11 篇（2026-12-20 首批 4 篇、12-21 汽車修護、12-22 機車修護＋電器修護補、12-23 堆高機＋工業配線補、12-24 照顧服務員＋烘焙補）：判斷句/關鍵數字/JSON-LD/內連/信箱隱藏
const guideExpect = {
  "00100": { total: "1,045", kw: ["故障排除", "60 分及格", "專業 64 題"] },
  "00700": { total: "1,013", kw: ["電工符號", "49 題", "116 年版"] },
  "07602": { total: "1,345", kw: ["葷食", "素食", "1,207", "舊版副本"] },
  "11800": { total: "1,250", kw: ["電腦概論", "資訊相關職類共用工作項目 16 題", "115 年版"] },
  "02000": { total: "1,161", kw: ["汽車引擎修護", "624 題", "020003A11"] },
  "14500": { total: "995", kw: ["引擎相關裝備 249 題", "402 題", "145003A13"] },
  "01000": { total: "973", kw: ["冷凍類故障排除 169 題", "379 題", "010003A12"] },
  "15100": { total: "996", kw: ["操作技術 252 題", "443 題", "安全標貼"] },
  "01300": { total: "996", kw: ["電氣器具之使用 148 題", "407 題", "013003A13"] },
  "17800": { total: "1,017", kw: ["身體照顧 191 題", "394 題", "官方刪的 4 題"] },
  "07700": { total: "1,214", kw: ["產品製作 177 題", "336 題", "077003A12"] },
  "14900": { total: "1,158", kw: ["平時會計處理程序 239 題", "460 題", "149003A15"] },
  "10000": { total: "1,054", kw: ["皮膚認識 167 題", "美容美髮相關職類安全衛生共同科目 16 題", "100003A15"] },
  "02800": { total: "1,047", kw: ["電子學 147 題", "275 題", "028003A11"] },
  "01600": { total: "1,109", kw: ["作業整備 126 題", "456 題", "016003A13"] },
  "06100": { total: "996", kw: ["作業之準備與檢點 267 題", "491 題", "061004A13"] },
  "18100": { total: "1,018", kw: ["零售概論 135 題", "264 題", "181003A13"] },
  "118002": { total: "1,278", kw: ["電腦概論 326 題", "複選 20 題", "118002A15"] },
  "12000": { total: "1,108", kw: ["工作方法 203 題", "367 題", "120003A13"] },
  "007002": { total: "1,235", kw: ["電動機工程裝修 114 題", "複選 20 題", "007002A16"] },
  "06700": { total: "1,303", kw: ["燙髮 97 題", "186 題", "067003A13"] },
  "100002": { total: "1,400", kw: ["人體生理學概要 281 題", "484 題", "100002A14"] },
  "06000": { total: "1,134", kw: ["修剃臉部 70 題", "133 題", "060003A12"] },
};
for (const [code, exp] of Object.entries(guideExpect)) {
  await page.goto(base + "guide/" + code + "/", { waitUntil: "networkidle" });
  const info = await page.evaluate(() => {
    const ld = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent);
    const types = ld["@graph"].map(x => x["@type"]);
    const faq = ld["@graph"].find(x => x["@type"] === "FAQPage");
    return {
      title: document.title,
      canonical: document.querySelector('link[rel="canonical"]').href,
      lead: document.querySelector(".guide-lead")?.textContent || "",
      body: document.body.textContent,
      types, faqN: faq ? faq.mainEntity.length : 0,
      faqVisible: faq ? faq.mainEntity.every(q => document.body.innerText.includes(q.name)) : false,
      cta: [...document.querySelectorAll(".landing-cta")].map(a => a.getAttribute("href")),
      guideLinks: [...document.querySelectorAll('footer a[href^="/guide/"]')].length,
      mainExamLinks: [...document.querySelectorAll('main a[href^="/exam/"]')].map(a => a.getAttribute("href")),
      relatedLinks: [...document.querySelectorAll('main a[href^="/guide/"]')].length,
      footerExam: !!document.querySelector('footer a[href^="/exam/"]'),
      icons: document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]').length,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  check("guide " + code + " title+canonical+jsonld+faq", info.title.includes("學科怎麼準備")
    && info.canonical === "https://quiz.taicalc.com/guide/" + code + "/"
    && info.types.includes("Article") && info.types.includes("FAQPage")
    && info.faqN === (["00700","00100","07602","17800","15100"].includes(code) ? 5 : 3) && info.faqVisible, JSON.stringify(info.types));
  check("guide " + code + " judgment+numbers+links", info.lead.includes("先講結論")
    && info.body.includes(exp.total) && exp.kw.every(k => info.body.includes(k))
    && info.cta.includes("/?exam=" + code + "&start=practice") && info.guideLinks === 22 && info.icons === 8
    && info.overflow <= 0, `overflow=${info.overflow} icons=${info.icons}`);
  check("guide " + code + " email hidden", !info.body.includes("mumu9988@muse.ai")
    && info.body.includes("聯絡信箱"));
  check("guide " + code + " internal links body exam+related",
    info.mainExamLinks.includes("/exam/" + code + "/") && info.relatedLinks >= 2
    && !info.body.includes("題庫頁："), JSON.stringify(info.mainExamLinks));
}
await page.goto(base + "guide/00700/", { waitUntil: "networkidle" });
await page.screenshot({ path: "preview-guide-390.png" });
await page.setViewportSize({ width: 1440, height: 900 });
await page.reload({ waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const guideW = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("guide 1440 wide no overflow", overflow <= 0 && guideW >= 1100, `overflow=${overflow} main=${guideW}`);
await page.screenshot({ path: "preview-guide-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });
// 落地頁連文章＋首頁頁尾文章連結
await page.goto(base + "exam/07601/", { waitUntil: "networkidle" });
check("landing links guide (07601->07602)", await page.evaluate(() =>
  !!document.querySelector('a[href="/guide/07602/"]')));
check("chinese food guide anchor unified", await page.evaluate(() =>
  [...document.querySelectorAll('a[href="/guide/07602/"]')].every(a =>
    a.textContent.includes("中餐烹調丙級學科怎麼準備（葷食素食差在哪）"))));
await page.goto(base, { waitUntil: "networkidle" });
check("home exam links in footer", await page.evaluate(() =>
  ["/exam/00700/", "/exam/07602/", "/exam/118002/"].every(h =>
    document.querySelector('footer a[href="' + h + '"]'))));
// 內鏈死鏈掃描：guide/exam/首頁所有站內連結目標檔案都要存在
{
  const fs = await import("node:fs");
  const pages = ["index.html",
    ...fs.readdirSync("exam").map(c => "exam/" + c + "/index.html"),
    ...fs.readdirSync("guide").map(c => "guide/" + c + "/index.html")];
  const dead = [];
  for (const f of pages) {
    const html = fs.readFileSync(f, "utf8");
    for (const m of html.matchAll(/href="(\/(?:exam|guide)\/\d{5}\/)"/g)) {
      if (!fs.existsSync(m[1].slice(1) + "index.html")) dead.push(f + " -> " + m[1]);
    }
  }
  check("internal links no dead exam/guide targets", dead.length === 0, dead.join("; "));
}

// ===== 補助＋考過之後第一期（2026-12-28）：5 科 guide 段＋/subsidy/＋exam 一行＋過期守門 =====
{
  const careerExpect = {
    "00700": ["42,990", "水電工", "乙級是開業分水嶺"],
    "00100": ["36,888", "冷氣安裝維修", "甲級"],
    "07602": ["41,304", "中餐廚師", "持證比例"],
    "17800": ["34,230", "居服員", "90 小時"],
    "15100": ["4.0 萬", "堆高機操作員", "18 小時"],
  };
  for (const [code, kw] of Object.entries(careerExpect)) {
    await page.goto(base + "guide/" + code + "/", { waitUntil: "networkidle" });
    const info = await page.evaluate(() => ({
      after: !!document.querySelector("#after"),
      body: document.body.innerText,
      subsidyLink: !!document.querySelector('main a[href="/subsidy/"]'),
      numSize: parseFloat(getComputedStyle(document.querySelector(".career-num")).fontSize),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    check("guide " + code + " 考過之後段+薪資口徑+補助連結",
      info.after && kw.every(k => info.body.includes(k)) && info.body.includes("一般身分考過沒有獎金")
      && info.body.includes("查證日期 2026-12-28") && info.subsidyLink && info.numSize >= 40
      && info.overflow <= 0, JSON.stringify(info.numSize));
  }
  await page.goto(base + "subsidy/", { waitUntil: "networkidle" });
  const sub = await page.evaluate(() => ({
    body: document.body.innerText,
    canonical: document.querySelector('link[rel="canonical"]').href,
    careerLinks: [...document.querySelectorAll('main a[href^="/guide/"]')].map(a => a.getAttribute("href")),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  check("subsidy 總覽紅線+三種錢+已截止標示",
    sub.canonical === "https://quiz.taicalc.com/subsidy/"
    && sub.body.includes("考過沒有常態獎金") && sub.body.includes("產業人才投資方案")
    && sub.body.includes("13 類特定對象") && sub.body.includes("丙級 6,000 元")
    && sub.body.includes("這項已截止") && !sub.body.includes("考過領獎金")
    && sub.careerLinks.filter(h => h.includes("#after")).length === 5 && sub.overflow <= 0,
    sub.careerLinks.join(","));
  for (const code of ["00700", "00100", "07602", "07601", "17800", "15100"]) {
    await page.goto(base + "exam/" + code + "/", { waitUntil: "networkidle" });
    check("exam " + code + " 考過能做什麼一行連 guide#after", await page.evaluate(() =>
      [...document.querySelectorAll('a[href$="#after"]')].some(a => a.textContent.includes("考過能做什麼"))));
  }
  await page.goto(base + "exam/11800/", { waitUntil: "networkidle" });
  check("exam 11800 無 career 資料不硬加行", await page.evaluate(() =>
    !document.body.innerText.includes("考過能做什麼")));
  await page.goto(base, { waitUntil: "networkidle" });
  check("home 補助連結頁尾", await page.evaluate(() =>
    !!document.querySelector('footer a[href="/subsidy/"]')));
  // 過期守門（shift left）：career-data 每筆 verified_date 超過 180 天未複查 FAIL
  const fs2 = await import("node:fs");
  const dataText = fs2.readFileSync("scripts/career-data.py", "utf8");
  const dates = [...dataText.matchAll(/"verified_date": "(\d{4}-\d{2}-\d{2})"/g)].map(m => m[1]);
  const maxAge = Math.max(...dates.map(d => (Date.now() - new Date(d + "T00:00:00+08:00")) / 86400000));
  check("career-data 過期守門 verified_date<=180天", dates.length >= 13 && maxAge <= 180,
    `筆數=${dates.length} 最舊=${Math.round(maxAge)}天`);
}
await page.goto(base, { waitUntil: "networkidle" });
// 流量統計：CF beacon＋analytics.js 全站（首頁/落地頁/文章頁）＋隱私句
for (const path of ["", "exam/00100/", "guide/00700/"]) {
  await page.goto(base + path, { waitUntil: "networkidle" });
  const an = await page.evaluate(() => ({
    beacon: !!document.querySelector('script[src*="static.cloudflareinsights.com/beacon.min.js"]'),
    token: document.querySelector('script[data-cf-beacon]')?.dataset.cfBeacon || "",
    gaLoader: !!document.querySelector('script[src="/analytics.js"]'),
    privacy: document.body.textContent.includes("不蒐集個人資料"),
  }));
  check("analytics beacon " + (path || "home"), an.beacon && an.token.includes("5f216d6a42d34ca794565135b624356e") && an.gaLoader && an.privacy, JSON.stringify(an));
}
await page.goto(base, { waitUntil: "networkidle" });
check("home footer guide links", await page.evaluate(() =>
  document.querySelectorAll('footer a[href^="/guide/"]').length === 23));
// 落地頁章節列點下去直接進該章練習
await page.goto(base + "exam/00100/", { waitUntil: "networkidle" });
await page.evaluate(() => document.querySelectorAll("details").forEach(d => d.open = true));
await page.click('.chapter-link[href*="chapter="]:has-text("故障排除")');
await page.waitForSelector("#practice-area .option");
check("landing chapter click opens chapter practice",
  (await page.textContent("#practice-area")).includes("章節練習・故障排除"));
await page.goto(base, { waitUntil: "networkidle" });

// ===== 留客 8 件（2026-12-25）=====
// 乾淨狀態開始
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.waitForFunction(() => document.querySelectorAll("#section-list .bar-row").length > 0);
const homeOrder = await page.evaluate(() => {
  const start = document.querySelector("#go-practice-main").getBoundingClientRect().top;
  const date = document.querySelector(".exam-date-box").getBoundingClientRect().top;
  return { startBeforeDate: start < date,
    diag: !!document.querySelector("#go-diag"),
    coach: document.querySelector("#coach").textContent,
    meta: document.querySelector("#current-meta").textContent,
    parts: Object.keys(window.__Q_PARTS || {}) };
});
check("home start before date box + diag entry", homeOrder.startBeforeDate && homeOrder.diag);
check("lazy load only 00100+common initially", homeOrder.parts.sort().join() === "00100,common", homeOrder.parts.join());
check("coach due+freeze", homeOrder.meta.includes("今日") && homeOrder.coach.includes("本週可補簽 1 次"), homeOrder.coach.slice(0,120));

// 連練兩組 5 題、practice_done 每組一次、提醒三件套
const evBefore = qaEvents.filter(e=>e.type==="practice_done").length;
await page.click("#go-practice-main");
for (let g=0; g<2; g++){
  for (let i=0;i<5;i++){
    await page.waitForSelector("#practice-area .option");
    await page.click("#practice-area .option >> nth=0");
    await page.waitForSelector("#next-q");
    await page.click("#next-q");
  }
  await page.waitForSelector("#again-practice");
  const sum = await page.textContent("#practice-area");
  if (g===0) check("summary again 5 + reminder bundle", sum.includes("再練 5 題")
    && sum.includes("加到主畫面") && sum.includes("下載每日提醒"), sum.slice(0,160));
  if (g===0) await page.click("#again-practice");
}
check("practice_done twice for two groups", qaEvents.filter(e=>e.type==="practice_done").length === evBefore+2,
  JSON.stringify(qaEvents.slice(-3)));
// ics 內容（攔截 download 前先驗函式產出經由按鈕存在＋點擊不報錯）
const [icsDownload] = await Promise.all([
  page.waitForEvent("download"), page.click("#remind-ics")]);
const icsPath = await icsDownload.path();
const icsBody = icsPath ? (await import("fs")).readFileSync(icsPath, "utf8") : "";
check("ics daily rrule 20:00", icsBody.includes("RRULE:FREQ=DAILY") && icsBody.includes("T200000")
  && icsBody.includes("練 5 題"), icsBody.slice(0,160));

// 接續上次：開一組答 2 題離開，首頁顯示繼續，點了回第 3 題
await page.click("#again-practice");
for (let i=0;i<2;i++){
  await page.waitForSelector("#practice-area .option");
  await page.click("#practice-area .option >> nth=0");
  await page.waitForSelector("#next-q");
  await page.click("#next-q");
}
await page.click("#leave-practice");
await page.click('[data-view="home"]');
await page.waitForSelector("#resume-btn");
check("resume box shows position", (await page.textContent("#resume-box")).includes("上次練到第 3／5 題"),
  await page.textContent("#resume-box"));
await page.click("#resume-btn");
await page.waitForSelector("#practice-area .option");
check("resume back to q3", (await page.textContent("#practice-area .note")).includes("第 3／5 題"));
// 練完清除接續
for (let i=0;i<3;i++){
  await page.click("#practice-area .option >> nth=0");
  await page.waitForSelector("#next-q");
  await page.click("#next-q");
}
await page.waitForSelector("#again-practice");
await page.click('[data-view="home"]');
check("resume cleared after finish", await page.evaluate(() => !document.querySelector("#resume-btn")));

// 到期排程：舊格式 wrong 自動補 due=今天；答對推 3 天；同日再答對不畢業
await page.evaluate(() => {
  const q = window.QUESTION_BANK.questions.find(q=>q.exam==="00100");
  localStorage.setItem("eq2_00100_wrong", JSON.stringify({[q.id]:{count:2,streak:0,last:"2026-01-01"}}));
  window.__qaWrongId = q.id; window.__qaWrongAnswer = q.answer;
});
await page.reload({ waitUntil: "networkidle" });
await page.waitForFunction(() => document.querySelector("#current-meta").textContent.includes("到期錯題 1 題"));
check("old wrong gets due today", true);
await page.click('[data-view="wrong"]');
await page.click("#go-wrong-practice");
await page.waitForSelector("#practice-area .option");
const ansIdx = await page.evaluate(() => {
  const id = Object.keys(JSON.parse(localStorage.getItem("eq2_00100_wrong")))[0];
  return window.QUESTION_BANK.questions.find(q=>q.id===id).answer;
});
await page.click(`#practice-area .option[data-idx="${ansIdx}"]`);
await page.waitForSelector("#next-q");
const sched1 = await page.evaluate(() => {
  const w = JSON.parse(localStorage.getItem("eq2_00100_wrong"));
  const e = Object.values(w)[0];
  const d=new Date(); d.setDate(d.getDate()+3);
  const fmt=x=>x.getFullYear()+"-"+String(x.getMonth()+1).padStart(2,"0")+"-"+String(x.getDate()).padStart(2,"0");
  return { stage:e.stage, due:e.due, expect:fmt(d) };
});
check("due correct pushes +3d stage1", sched1.stage===1 && sched1.due===sched1.expect, JSON.stringify(sched1));

// 診斷 20 題出預估＋弱章節＋practice_done
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.waitForFunction(() => document.querySelectorAll("#section-list .bar-row").length > 0);
const evDiagBefore = qaEvents.filter(e=>e.type==="practice_done").length;
await page.click("#go-diag");
for (let i=0;i<20;i++){
  await page.waitForSelector("#practice-area .option");
  if (i===0) check("diag 20 questions", (await page.textContent("#practice-area .note")).includes("第 1／20 題"));
  await page.click("#practice-area .option >> nth=0");
  await page.waitForSelector("#next-q");
  await page.click("#next-q");
}
await page.waitForSelector("#again-practice");
const diagText = await page.textContent("#practice-area");
check("diag estimate+weak+assumption", diagText.includes("及格預估") && diagText.includes("最弱的是")
  && diagText.includes("依這 20 題") && diagText.includes("不保證通過")
  && diagText.includes("報名＋衝刺排程提醒你"), diagText.slice(0,200));
check("diag counts practice_done", qaEvents.filter(e=>e.type==="practice_done").length === evDiagBefore+1);
await page.screenshot({ path: "preview-retention-diag-390.png" });
await page.click('[data-view="home"]');
check("coach estimate from diag labelled", (await page.textContent("#coach")).includes("依 20 題快速診斷推算"));

// Pro 頁誠實：無已免費項目當賣點
await page.click('[data-view="pro"]');
const proText = await page.textContent("#view-pro");
check("pro honest items", proText.includes("考前衝刺計畫") && proText.includes("到期複習進階")
  && proText.includes("模擬考不限次") && proText.includes("都免費")
  && !proText.includes("無限刷題"), proText.slice(0,200));
check("interest reason reminder", proText.includes("116 年第 1 梯次 1/4～1/13 報名")
  && proText.includes("報名開始提醒你") && proText.includes("衝刺排程好了也通知你")
  && proText.includes("只寄這兩件事，不寄廣告") && proText.includes("登記提醒（免費）")
  && !proText.includes("開賣"), proText.slice(0,300));

// streak freeze：昨天斷、今天+前天有練 -> 不歸零
await page.evaluate(() => {
  const fmt=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  const days=[]; const d=new Date();
  days.push(fmt(d));
  d.setDate(d.getDate()-2); days.push(fmt(d));
  d.setDate(d.getDate()-1); days.push(fmt(d));
  localStorage.setItem("eq2_00100_days", JSON.stringify(days));
});
await page.reload({ waitUntil: "networkidle" });
await page.waitForFunction(() => document.querySelector("#coach").textContent.includes("連續練了"));
const freezeCoach = await page.textContent("#coach");
check("streak freeze keeps streak", /連續練了\s*3 天/.test(freezeCoach), freezeCoach.slice(0,160));

// 試做題：落地頁 00700（含圖）＋文章頁作答
await page.goto(base + "exam/00700/", { waitUntil: "networkidle" });
await page.waitForSelector("#try-box .option");
const tryInfo = await page.evaluate(() => ({
  stem: document.querySelector("#try-box .stem")?.textContent || "",
  opts: document.querySelectorAll("#try-box .option").length,
  imgs: document.querySelectorAll("#try-box img").length,
  cta: document.querySelector('a[href*="start=practice"]')?.getAttribute("href") || "",
}));
check("landing try first question + image opts", tryInfo.stem.length>3 && tryInfo.opts===4 && tryInfo.imgs>=4
  && tryInfo.cta.includes("exam=00700"), JSON.stringify(tryInfo));
await page.screenshot({ path: "preview-retention-try-390.png" });
for (let i=0;i<5;i++){
  await page.waitForSelector("#try-box .option");
  await page.click("#try-box .option >> nth=0");
  await page.waitForSelector("#try-box [data-try-next]");
  if (i===0) check("try feedback", /答對了|答錯了/.test(await page.textContent("#try-box")));
  await page.click("#try-box [data-try-next]");
}
check("try finish CTA to practice", (await page.textContent("#try-box")).includes("開始練 5 題"));
await page.goto(base + "guide/00100/", { waitUntil: "networkidle" });
await page.waitForSelector("#try-box .option");
check("guide try question", (await page.textContent("#try-box")).includes("第 1／5 題"));

// SW 註冊與版本
await page.goto(base, { waitUntil: "networkidle" });
const swInfo = await page.evaluate(async () => {
  const reg = await navigator.serviceWorker.getRegistration("/");
  const keys = await caches.keys();
  return { scope: reg ? reg.scope : "", keys };
});
const swVer = readFileSync(process.cwd() + "/sw.js", "utf8").match(/VERSION = "([^"]+)"/)[1];
check("service worker registered + cache version", swInfo.scope.endsWith("/")
  && swInfo.keys.includes(swVer), JSON.stringify({ ...swInfo, swVer }));
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.waitForFunction(() => document.querySelectorAll("#section-list .bar-row").length > 0);
await page.screenshot({ path: "preview-retention-home-390.png" });
await page.setViewportSize({ width: 1440, height: 900 });
await page.reload({ waitUntil: "networkidle" });
await page.screenshot({ path: "preview-retention-home-1440.png" });
await page.setViewportSize({ width: 390, height: 844 });

// 截圖 390 + 1440（乾淨狀態）
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-390.png" });

// 擴充性：注入 20 種假職類（共 33 種）驗證面板可捲動搜尋；假資料只在記憶體，reload 即消失
await page.evaluate(() => {
  for(let i=1;i<=20;i++)
    window.CERT_QUIZ_EXAMS["fake"+i] = {name:"假職類"+String(i).padStart(2,"0")+"丙級",
      short:"假職類"+i, group:i<=12?"測試類甲":"測試類乙", count:800+i, excluded:""};
});
await page.evaluate(() => document.querySelector("#catalog-search").dispatchEvent(new Event("input",{bubbles:true})));
const fakeInfo = await page.evaluate(() => ({
  rows: document.querySelectorAll(".catalog-row").length,
  groups: document.querySelectorAll(".catalog-group").length,
}));
check("catalog 44 exams grouped", fakeInfo.rows===44 && fakeInfo.groups===9, JSON.stringify(fakeInfo));
await page.fill("#catalog-search", "假職類2");
const fakeSearch = await page.evaluate(() => document.querySelectorAll(".catalog-row").length);
// 「假職類2」命中 02（short）＋20，共 2 列
check("catalog 44 exams search filters", fakeSearch===2, `rows=${fakeSearch}`);
await page.evaluate(()=>{document.querySelector(".wish-fold").open=false;});
await page.reload({ waitUntil: "networkidle" });
const realRows = await page.evaluate(() => document.querySelectorAll(".catalog-row").length);
check("fake exams purged after reload", realRows===24, `rows=${realRows}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-ui2-catalog-390.png" });
await page.evaluate(()=>{document.querySelector(".wish-fold").open=false;});
await page.setViewportSize({ width: 1440, height: 900 });
await page.reload({ waitUntil: "networkidle" });
overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const mainW = await page.evaluate(() => document.querySelector("main").getBoundingClientRect().width);
check("1440 no overflow + wide content", overflow<=0 && mainW>=1100, `overflow=${overflow} main=${mainW}`);
await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({ path: "preview-1440.png" });

// 手機閱讀改造（2026-12-28）：摺疊、黏底主行動、首屏按鈕、屏數上限
await page.setViewportSize({ width: 390, height: 844 });
for (const [path, maxScreens] of [["", 7.5], ["guide/00700/", 6.5], ["exam/00700/", 5.5]]) {
  await page.goto(base + path, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  if (!path) await page.reload({ waitUntil: "networkidle" });
  const mob = await page.evaluate(() => {
    const sticky = document.querySelector(".sticky-cta a");
    const startBtn = document.querySelector("#go-practice-main, .landing-cta, .sticky-cta a");
    const r = startBtn ? startBtn.getBoundingClientRect() : null;
    return {
      screens: document.documentElement.scrollHeight / 844,
      folds: document.querySelectorAll("details.fold, details.faq-item").length,
      stickyVisible: sticky ? getComputedStyle(sticky.parentElement).display !== "none"
        && sticky.getBoundingClientRect().height >= 48 : null,
      startInFirstScreen: r ? (r.top < 844 && r.bottom > 0) : false,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  check("mobile reading " + (path || "home") + " screens/fold/sticky",
    mob.screens <= maxScreens && mob.folds >= 2 && mob.overflow <= 0
    && (path ? mob.stickyVisible === true : mob.startInFirstScreen),
    JSON.stringify(mob));
  // 摺疊可開合：點第一個 summary 後 open 狀態翻轉
  const foldToggle = await page.evaluate(() => {
    const d = document.querySelector("details.fold");
    if (!d) return null;
    const before = d.open;
    d.querySelector("summary").click();
    return d.open !== before;
  });
  check("mobile fold toggles " + (path || "home"), foldToggle === true);
}
// UI 重排（2026-12-30）：類別索引過濾、點科直接練、文案長度上限、溢出掃描
{
  await page.goto(base, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.click('.group-tab[data-group="水電・空調"]');
  const grp = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
  check("ui2 group tab filters 水電・空調", grp.join()==="00700,007002,00100,01600", grp.join());
  await page.fill("#catalog-search", "看護");
  const alias = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
  check("ui2 alias 看護 -> 17800", alias.join()==="17800", alias.join());
  await page.fill("#catalog-search", "乙級");
  const lvl = await page.evaluate(() => [...document.querySelectorAll(".catalog-row")].map(r=>r.dataset.exam));
  check("ui2 search 乙級 -> 3科", lvl.join()==="007002,118002,100002", lvl.join());
  await page.fill("#catalog-search", "");
  await page.click('.catalog-row[data-exam="00700"]');
  await page.waitForSelector("#view-practice.active .option");
  check("ui2 click exam starts practice", (await page.textContent("#practice-area")).includes("室內配線丙級"));
  const lens = {};
  for (const [name,path] of [["home",""],["exam","exam/00700/"],["guide","guide/00700/"],["subsidy","subsidy/"]]) {
    await page.goto(base+path, { waitUntil: "networkidle" });
    lens[name] = await page.evaluate(() => document.body.innerText.replace(/\s+/g,"").length);
  }
  check("ui2 visible text caps", lens.home<2400 && lens.exam<1300 && lens.guide<2900 && lens.subsidy<2200, JSON.stringify(lens));
  await page.goto(base, { waitUntil: "networkidle" });
  const bad = await page.evaluate(() => [...document.querySelectorAll("body *")]
    .filter(el=>{if(el.closest(".group-index,.chips"))return false;const r=el.getBoundingClientRect();return r.width>0&&(r.right>391||r.left<-1);})
    .map(el=>el.tagName+"."+el.className).slice(0,5));
  check("ui2 390 element overflow scan", bad.length===0, JSON.stringify(bad));
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({ path: "preview-ui2-home-390.png" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload({ waitUntil: "networkidle" });
  await page.screenshot({ path: "preview-ui2-home-1440.png" });
  await page.setViewportSize({ width: 390, height: 844 });
}
// guide/exam 工具化（2026-12-30）：每篇四入口（試做/開始練/章節、錯題、報名+行事曆、診斷）＋無死鏈
{
  const root = process.cwd();
  let badPages = [];
  for (const kind of ["guide", "exam"]) {
    for (const code of readdirSync(`${root}/${kind}`).sort()) {
      const html = readFileSync(`${root}/${kind}/${code}/index.html`, "utf8");
      const need = ['id="try-box"', `/?exam=${code}&start=practice`, "chapter=",
        `/?exam=${code}&start=wrong`, `/?exam=${code}&start=diag`,
        `data-ics="${code}"`, "明天回來練", "sticky-cta"];
      const miss = need.filter(s => !html.includes(s));
      if ((html.match(new RegExp(`exam=${code}&start=pro`, "g")) || []).length !== 1) miss.push("pro x1");
      for (const m of html.matchAll(/href="(\/[^"#]*)/g)) {
        const path = decodeURIComponent(m[1].split("?")[0]);
        if (path === "/") continue;
        const f = root + path + (path.endsWith("/") ? "index.html" : "");
        if (!existsSync(f)) miss.push("dead " + m[1]);
      }
      if (miss.length) badPages.push(`${kind}/${code}:${miss.join(",")}`);
    }
  }
  check("guide+exam tool entries all pages, no dead links", badPages.length === 0, badPages.join(" | "));
  // 廢話瘦身（2026-12-31）：同頁同句不重複、無眉標/裝飾句、同一功能只講一次
  const trimBad = [];
  const trimFiles = ["index.html", "subsidy/index.html",
    ...["guide","exam"].flatMap(k => readdirSync(`${root}/${k}`).sort().map(c => `${k}/${c}/index.html`))];
  for (const f of trimFiles) {
    const html = readFileSync(`${root}/${f}`, "utf8");
    const txt = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "")
      .replace(/<[^>]+>/g, "\n");
    const sents = txt.match(/[^。\n]{12,}。/g) || [];
    const seen = new Set(), dup = [];
    for (const s of sents) { const k = s.trim(); if (seen.has(k)) dup.push(k); seen.add(k); }
    if (dup.length) trimBad.push(`${f} dup:${dup[0].slice(0,30)}`);
    if (html.includes('class="kicker"') && f !== "index.html") trimBad.push(`${f} kicker`);
    if (txt.includes("條越長題越多") || txt.includes("證照刷題・目前免費")) trimBad.push(`${f} filler`);
    if ((txt.match(/不是官方網站/g) || []).length > 1) trimBad.push(`${f} disclaimer x2`);
  }
  check("trim no duplicate sentences / filler", trimBad.length === 0, trimBad.join(" | "));
  // guide 390：溢出掃描＋工具列觸控高度
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + "guide/00700/", { waitUntil: "networkidle" });
  const g = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    bad: [...document.querySelectorAll("body *")]
      .filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > 391 || r.left < -1); })
      .map(el => el.tagName + "." + el.className).slice(0, 5),
    rowH: [...document.querySelectorAll("a.row,button.row")].map(el => el.getBoundingClientRect().height),
    sticky: !!document.querySelector(".sticky-cta a"),
  }));
  check("guide tool 390 overflow 0 + rows>=44", g.overflow <= 0 && g.bad.length === 0
    && g.rowH.length >= 4 && g.rowH.every(h => h >= 44) && g.sticky, JSON.stringify(g));
  await page.screenshot({ path: "preview-guide-tool-guide-390.png" });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(300);
  await page.screenshot({ path: "preview-guide-tool-guide-return-390.png" });
  // .ics 下載真的觸發
  const dlPromise = page.waitForEvent("download", { timeout: 5000 }).catch(() => null);
  await page.click("[data-ics]");
  const dl = await dlPromise;
  check("guide ics download", !!dl && dl.suggestedFilename().endsWith(".ics"),
    dl ? dl.suggestedFilename() : "no download");
  // exam 390＋1440
  await page.goto(base + "exam/00700/", { waitUntil: "networkidle" });
  const exOv = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check("exam tool 390 overflow 0", exOv <= 0, `overflow=${exOv}`);
  await page.screenshot({ path: "preview-guide-tool-exam-390.png" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload({ waitUntil: "networkidle" });
  await page.screenshot({ path: "preview-guide-tool-exam-1440.png" });
  await page.goto(base + "guide/00700/", { waitUntil: "networkidle" });
  const gOv = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check("guide tool 1440 overflow 0", gOv <= 0, `overflow=${gOv}`);
  await page.screenshot({ path: "preview-guide-tool-guide-1440.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  // start=wrong 深連結：沒錯題顯示空錯題本；有錯題直接進錯題練習
  await page.goto(base, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.goto(base + "?exam=00700&start=wrong", { waitUntil: "networkidle" });
  await page.waitForSelector("#view-wrong.active");
  check("start=wrong empty wrong book", (await page.textContent("#wrong-area")).includes("錯題本是空的"));
  const qid = await page.evaluate(async () => {
    const html = await (await fetch("guide/00700/")).text();
    return JSON.parse(html.match(/id="try-data">(.*?)<\/script>/s)[1]).questions[0].id;
  });
  await page.evaluate(id => {
    const d = new Date(); const s = d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
    localStorage.setItem("eq2_00700_wrong", JSON.stringify({ [id]: { count: 1, due: s } }));
  }, qid);
  await page.goto(base + "?exam=00700&start=wrong", { waitUntil: "networkidle" });
  await page.waitForSelector("#view-practice.active .option");
  check("start=wrong with wrong starts practice", (await page.textContent("#practice-area")).includes("錯題練習"));
  await page.evaluate(() => localStorage.clear());
}
// 漏斗埋點（2026-12-28）：五個新事件都要送出且帶科別；QA 全程攔截 /api/event，不灌正式統計
{
  const need = ["practice_start","try_start","try_done","diagnosis_done","interest_view","mock_start"];
  const got = Object.fromEntries(need.map(n=>[n, qaEvents.filter(e=>e.type===n)]));
  check("funnel events all sent", need.every(n=>got[n].length>=1),
    JSON.stringify(Object.fromEntries(need.map(n=>[n,got[n].length]))));
  check("funnel try events exam=00700", got.try_start.some(e=>e.exam==="00700") && got.try_done.some(e=>e.exam==="00700"),
    JSON.stringify(qaEvents.filter(e=>e.type.startsWith("try_"))));
  check("funnel events carry exam", need.every(n=>got[n].every(e=>/^\d{5,6}$/.test(e.exam||""))));
}
console.log(log.join("\n"));
console.log(`TOTAL ${log.filter(l=>l.startsWith("PASS")).length} PASS / ${log.filter(l=>l.startsWith("FAIL")).length} FAIL`);
await browser.close();
