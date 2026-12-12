// QA: run with NODE_PATH pointing at a playwright install, e.g.
// NODE_PATH=~/workspace/0050life/node_modules node scripts/qa.mjs
import { createRequire } from "module";
const require = createRequire(process.env.HOME + "/workspace/0050life/package.json");
const { chromium } = require("playwright");
const base = "http://127.0.0.1:8765/";
const browser = await chromium.launch({ executablePath: process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const log = [];
const check = (name, ok, extra="") => { log.push(`${ok?"PASS":"FAIL"} ${name} ${extra}`); if(!ok) process.exitCode=1; };
page.on("dialog", d => d.accept());
page.on("pageerror", e => check("no pageerror", false, String(e)));
await page.goto(base, { waitUntil: "networkidle" });
check("home total", (await page.textContent("#total-count")).includes("1,045"));
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check("no horizontal overflow", overflow <= 0, `overflow=${overflow}`);
// practice: answer 3 questions (first option each)
await page.click("#go-practice");
for (let i=0;i<3;i++){
  await page.waitForSelector("#practice-area .option");
  await page.click("#practice-area .option >> nth=0");
  await page.waitForSelector("#practice-next");
  const fb = await page.textContent("#practice-feedback");
  if(i===0) check("practice feedback", /答對了|答錯了/.test(fb), fb.trim().slice(0,30));
  await page.click("#practice-next");
}
const daily = await page.evaluate(() => JSON.parse(localStorage.getItem("eq_daily")));
check("daily count=3", daily.count===3, JSON.stringify(daily));
// mock: start, answer all 80 via clicking first option (auto-advance), submit
await page.click('[data-view="mock"]');
await page.click("#mock-start");
await page.waitForSelector("#mock-area .option");
check("mock timer", /\d\d:\d\d/.test(await page.textContent("#mock-timer")));
for (let i=0;i<80;i++){ await page.click("#mock-area .option >> nth=0"); }
await page.waitForSelector("#mock-submit");
await page.click("#mock-submit");
await page.waitForSelector(".score");
const scoreText = await page.textContent(".score");
check("mock score shown", /分/.test(scoreText), scoreText.trim());
const records = await page.evaluate(() => JSON.parse(localStorage.getItem("eq_records")||"[]"));
check("record saved", records.length===1 && records[0].total===80, JSON.stringify(records[0]));
// mock again same day -> blocked
await page.click('[data-view="mock"]');
check("mock daily limit", (await page.textContent("#mock-area")).includes("今天考過了"));
// wrong book
await page.click('[data-view="wrong"]');
const wrongText = await page.textContent("#wrong-area");
check("wrong book has items or empty msg", /共 \d+ 題|目前沒有錯題/.test(wrongText), wrongText.trim().slice(0,40));
// pro interest
await page.click('[data-view="pro"]');
check("pro price+not charging", (await page.textContent("#view-pro")).includes("149") && (await page.textContent("#view-pro")).includes("還沒正式收費"));
await page.fill("#interest-email","test@example.com");
await page.click('#interest-form button[type="submit"]');
check("interest saved", (await page.textContent("#interest-msg")).includes("登記好了"));
// records page
await page.click('[data-view="records"]');
check("records page", (await page.textContent("#records-area")).includes("模擬考"));
await page.screenshot({ path: "preview-390-records.png" });
// practice limit: set daily to 20, reload, start -> blocked
await page.evaluate(() => { const d=new Date(); const t=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); localStorage.setItem("eq_daily", JSON.stringify({date:t,count:20})); });
await page.reload({ waitUntil: "networkidle" });
await page.click("#go-practice");
check("practice daily limit", (await page.textContent("#practice-area")).includes("今天練完了"));
await page.screenshot({ path: "preview-390-practice-limit.png" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.screenshot({ path: "preview-390.png" });
console.log(log.join("\n"));
await browser.close();
