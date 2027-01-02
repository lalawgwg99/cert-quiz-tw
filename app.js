(function(){
"use strict";
let ALL = []; let loadedExam = null; // 只載選的那科＋共同科目（data/q/<代號>.js＋common.js，scripts/split-questions.py 產生）
window.QUESTION_BANK = {questions: ALL};
const loadedParts = {};
function loadPart(name){
  if(window.__Q_PARTS && window.__Q_PARTS[name]) return Promise.resolve();
  if(!loadedParts[name]) loadedParts[name] = new Promise((resolve, reject)=>{
    const s = document.createElement("script");
    s.src = "data/q/"+name+".js?v=retention1";
    s.onload = resolve; s.onerror = reject;
    document.head.appendChild(s);
  });
  return loadedParts[name];
}
async function loadExamBank(code){
  await Promise.all([loadPart("common"), loadPart(code)]);
  ALL = (window.__Q_PARTS[code]||[]).concat(window.__Q_PARTS.common||[]);
  window.QUESTION_BANK.questions = ALL;
  loadedExam = code;
  // 已載的這一科存進 SW 快取，離線也能練（快取版本與 sw.js VERSION 一致）
  if(window.caches){
    caches.open("trim1-v1").then(c=>c.addAll(
      ["data/q/common.js?v=retention1", "data/q/"+code+".js?v=retention1"]
    )).catch(()=>{});
  }
}
// 職類資料驅動：新增職類只要在這裡加一筆（必填 group 類群），選擇面板自動產生；
// 禁止再往首頁加一排職類按鈕（2026-12-14 改版，見 README）。
// 分類規則（2026-12-27 重整，詳見 README「職類分類」）：面板顯示順序照 EXAM_ORDER
// （代號是數字字串、物件鍵序不可靠，所以順序另外列）；先依 GROUP_ORDER 分組、組內熱門科在前。
// 新科：EXAMS 加一筆＋代號插進 EXAM_ORDER 所屬類群的正確位置，不要加在最後。
const GROUP_ORDER = ["餐飲","水電・空調","資訊・商業","汽機車","電機・電子","生活服務","機械操作"];
const EXAM_ORDER = ["07602","07601","07700","00700","007002","00100","01600","14900","18100","11800","118002","12000","02000","14500","02800","01300","01000","17800","10000","100002","06700","06000","15100","06100"];
const EXAMS = {
  "07602": {name:"中餐烹調-葷食丙級", short:"中餐-葷食", total:1345, group:"餐飲", alias:"中餐 葷食 廚師", shared:{key:"food",name:"食品安全衛生及營養",count:306}, excluded:"專業 644 收 643。葷食是舊版副本，116 年新版核對中，題數可能差一點。"},
  "07601": {name:"中餐烹調-素食丙級", short:"中餐-素食", total:1207, group:"餐飲", alias:"中餐 素食 廚師", shared:{key:"food",name:"食品安全衛生及營養",count:306}, excluded:"專業 507 收 505（官方刪的 2 題沒收）。副本無封面，版次核對中。"},
  "07700": {name:"烘焙食品丙級", short:"烘焙食品", total:1214, group:"餐飲", alias:"烘焙 麵包 蛋糕 餅乾", shared:{key:"food",name:"食品安全衛生及營養",count:306}, excluded:"麵包、西點蛋糕、餅乾三項共用這份題庫。1 題選項是圖沒收（專業 513 收 512）。副本無封面，版次核對中。"},
  "00700": {name:"室內配線丙級", short:"室內配線", total:1013, group:"水電・空調", alias:"水電 電工 配線", excluded:"專業 617 題全收，含電工符號與電路圖題。"},
  "007002": {name:"室內配線乙級", short:"室內配線乙級", total:1235, level:"b", group:"水電・空調", alias:"水電 電工 配線 乙級 屋內線路", excluded:"專業 839 題全收（單選 596＋複選 243），含電工符號與電路圖題。"},
  "00100": {name:"冷凍空調裝修丙級", short:"冷凍空調", total:1045, group:"水電・空調", alias:"冷氣 空調 冷凍", excluded:"13 題要看圖，沒收（專業 662 收 649）。"},
  "01600": {name:"自來水管配管丙級", short:"自來水管配管", total:1109, group:"水電・空調", alias:"水管 配管 水電", excluded:"專業 713 題全收，含管線符號與管路圖題。"},
  "14900": {name:"會計事務丙級", short:"會計事務", total:1158, group:"資訊・商業", alias:"會計 記帳", excluded:"人工記帳、資訊兩項共用這份學科題庫。專業 762 題全收。副本無封面，版次核對中。"},
  "18100": {name:"門市服務丙級", short:"門市服務", total:1018, group:"資訊・商業", alias:"門市 零售 收銀 超商 便利商店", excluded:"專業 622 題全收，含陳列與賣場平面圖題。"},
  "11800": {name:"電腦軟體應用丙級", short:"電腦軟體應用", total:1250, group:"資訊・商業", alias:"電腦 軟體 丙級", shared:{key:"info",name:"資訊相關職類共用工作項目",count:106}, excluded:"專業 748 全收。資訊共用 120 收 106，14 題要看圖沒收。"},
  "118002": {name:"電腦軟體應用乙級", short:"電腦軟體應用乙級", total:1278, level:"b", group:"資訊・商業", alias:"電腦 軟體 乙級", shared:{key:"info",name:"資訊相關職類共用工作項目",count:106,draw:9}, excluded:"專業 776 題全收（單選 626＋複選 150），含 Excel、Word 圖表題。資訊共用 120 收 106，14 題要看圖沒收。"},
  "12000": {name:"電腦硬體裝修丙級", short:"電腦硬體裝修", total:1108, group:"資訊・商業", alias:"電腦 硬體 裝修 組裝 維修", shared:{key:"info",name:"資訊相關職類共用工作項目",count:106}, excluded:"專業 606 題全收，含識圖符號、電路波形與程式碼圖題。資訊共用 120 收 106，14 題要看圖沒收。"},
  "02000": {name:"汽車修護丙級", short:"汽車修護", total:1161, group:"汽機車", alias:"汽車 修車", excluded:"專業 765 題全收，含測微器、煞車與電系符號圖題。副本無封面，版次核對中。"},
  "14500": {name:"機器腳踏車修護丙級", short:"機車修護", total:995, group:"汽機車", alias:"機車 摩托車 修車", excluded:"專業 599 題全收，含測微器、感知器與電器符號圖題。副本無封面，版次核對中。"},
  "02800": {name:"工業電子丙級", short:"工業電子", total:1047, group:"電機・電子", alias:"電子 電路", excluded:"專業 651 題全收，含電子電機符號與電路圖題。副本無封面，版次核對中。"},
  "01300": {name:"工業配線丙級", short:"工業配線", total:996, group:"電機・電子", alias:"配線 電機", excluded:"專業 600 題全收，含識圖符號與電路圖題。"},
  "01000": {name:"電器修護丙級", short:"電器修護", total:973, group:"電機・電子", alias:"電器 家電 修護", excluded:"26 題要看圖，沒收（專業 603 收 577）。副本無封面，版次核對中。"},
  "17800": {name:"照顧服務員單一級", short:"照顧服務員", total:1017, group:"生活服務", alias:"照顧 看護 長照", excluded:"專業 625 收 621（官方刪的 4 題沒收）。副本無封面，版次核對中。"},
  "10000": {name:"美容丙級", short:"美容", total:1054, group:"生活服務", alias:"美容 美髮 化妝", shared:{key:"beauty",name:"美容美髮相關職類安全衛生共同科目",count:299}, excluded:"專業 361 收 359、美容美髮共同 300 收 299。副本無封面，版次核對中。"},
  "100002": {name:"美容乙級", short:"美容乙級", total:1400, level:"b", group:"生活服務", alias:"美容 乙級 化妝 護膚", shared:{key:"beauty",name:"美容美髮相關職類安全衛生共同科目",count:299,draw:16}, excluded:"專業 705 題全收（單選 544＋複選 161）、美容美髮共同 300 收 299。副本無封面，版次核對中。"},
  "06700": {name:"女子美髮丙級", short:"女子美髮", total:1303, group:"生活服務", alias:"美髮 剪髮 燙髮 染髮 髮型師", shared:{key:"beauty",name:"美容美髮相關職類安全衛生共同科目",count:299}, excluded:"專業 608 題全收、美容美髮共同 300 收 299。專業是 115 年版（067003A13）。"},
  "06000": {name:"男子理髮丙級", short:"男子理髮", total:1134, group:"生活服務", alias:"理髮 剪髮 修面 剃鬚 男士理髮", shared:{key:"beauty",name:"美容美髮相關職類安全衛生共同科目",count:299}, excluded:"專業 439 題全收、美容美髮共同 300 收 299。副本無封面，版次核對中。"},
  "15100": {name:"堆高機操作單一級", short:"堆高機", total:996, group:"機械操作", alias:"堆高機 叉車", excluded:"專業 600 題全收，含儀表警示燈、安全標貼與貨物標誌圖題。副本無封面，版次核對中。"},
  "06100": {name:"固定式起重機操作單一級", short:"固定式起重機", total:996, group:"機械操作", alias:"起重機 天車 吊車 吊掛", excluded:"專業 600 題全收，含軸距與吊掛方法圖題。副本無封面，版次核對中。"}
};
window.CERT_QUIZ_EXAMS = EXAMS; // QA 注入假職類驗證 30+ 種擴充性用
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad = n => String(n).padStart(2,"0");
const fmtDate = d => d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const today = () => fmtDate(new Date());
function daysBetween(a,b){ return Math.round((new Date(b+"T00:00:00") - new Date(a+"T00:00:00"))/86400000); }
function shuffle(a){ a=a.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; }
function load(key, fallback){ try{ const v=localStorage.getItem(key); return v?JSON.parse(v):fallback; }catch(e){ return fallback; } }
function save(key, val){ localStorage.setItem(key, JSON.stringify(val)); }

// 舊版（只有冷凍空調）資料遷移到 00100 命名空間，不遺失
(function migrate(){
  const map = {eq_daily:"daily", eq_wrong:"wrong", eq_records:"records"};
  for(const old in map){
    const nk = "eq2_00100_"+map[old];
    if(localStorage.getItem(old) && !localStorage.getItem(nk)) localStorage.setItem(nk, localStorage.getItem(old));
  }
  const md = localStorage.getItem("eq_mock_date");
  if(md && !localStorage.getItem("eq2_00100_mock_date")) localStorage.setItem("eq2_00100_mock_date", md);
})();

let exam = localStorage.getItem("eq2_exam");
if(!EXAMS[exam]) exam = "00100";
// 深連結：/?exam=00700 進站直接切到該職類（落地頁 CTA 用），不清除任何既有進度
const deepExam = new URLSearchParams(location.search).get("exam");
if(deepExam && EXAMS[deepExam] && deepExam!==exam){
  exam = deepExam; localStorage.setItem("eq2_exam", exam);
}
const K = suffix => "eq2_"+exam+"_"+suffix;
const bank = () => ALL.filter(q => q.exam===exam || q.exam==="common" || (EXAMS[exam].shared && q.exam===EXAMS[exam].shared.key));
const proBank = () => ALL.filter(q => q.exam===exam);
const commonBank = code => ALL.filter(q => q.code===code);

// ---------- 白話詳解（依職類懶載入 data/expl/<code>.json，沒有詳解不顯示） ----------
const explCache = {};
function loadExpl(code){
  if(!explCache[code]){
    explCache[code] = fetch("data/expl/"+code+".json")
      .then(r => r.ok ? r.json() : {})
      .catch(() => ({}));
  }
  return explCache[code];
}
// ---------- 含圖題（00700 電工符號/電路圖，圖從官方 PDF 裁出） ----------
const stemFigHTML = q => (q.images||[]).map(src =>
  '<figure class="q-fig"><img src="'+esc(src)+'" alt="題目附圖：'+esc(q.stem)+'" loading="lazy"></figure>').join("");
const optImgHTML = (q, idx) => {
  const src = (q.option_images||[])[idx];
  return src ? '<img class="opt-img" src="'+esc(src)+'" alt="選項 '+(idx+1)+' 附圖" loading="lazy">' : "";
};
const optionInner = (q, o, idx) => '<b>'+(idx+1)+'</b><span>'+esc(o)+optImgHTML(q, idx)+'</span>';
// 答案：丙/單一級單選 answer 是數字；乙級複選 answer 是陣列（如 [3,4]），全對才給分
const ansList = q => Array.isArray(q.answer) ? q.answer : [q.answer];
const isMulti = q => Array.isArray(q.answer);
const ansText = q => ansList(q).join("、");
const pickList = p => Array.isArray(p) ? p : (p==null ? [] : [p]);
const isCorrect = (q, p) => { const a=ansList(q), b=pickList(p).slice().sort((x,y)=>x-y);
  return a.length===b.length && a.every((v,i)=>v===b[i]); };
const isLevelB = () => EXAMS[exam].level==="b";
// 錯題回顧一列（模擬考結果/錯題本共用）：題幹＋附圖＋正確答案（選項是圖就顯示圖）
const wrongItemHTML = (q, note) => '<div class="wrong-item"><p><strong>'+esc(q.stem)+'</strong></p>'
  + stemFigHTML(q)
  + '<p class="note">正確答案 '+ansText(q)+(isMulti(q)?'（複選，全對才給分）':'')
  + ansList(q).map(a=>q.options[a-1] ? '；'+a+'：'+esc(q.options[a-1]) : '').join("")+'</p>'
  + ansList(q).map(a=>optImgHTML(q, a-1)).join("")
  + '<p class="note">'+note+'</p>'+explSlot(q)+'</div>';
const explSlot = q => '<div class="explain" data-expl-id="'+q.id+'" data-expl-code="'+q.code+'" hidden></div>';
function fillExpl(root){
  (root||document).querySelectorAll("[data-expl-id]").forEach(el => {
    loadExpl(el.dataset.explCode).then(m => {
      const t = m[el.dataset.explId];
      if(t){ el.innerHTML = '<strong>詳解</strong>'+esc(t); el.hidden = false; }
      else el.remove();
    });
  });
}

function track(type, extra){
  try{ fetch("/api/event",{method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify(Object.assign({type:type, exam:exam}, extra||{}))}); }catch(e){}
}

// ---------- 狀態 ----------
function dailyCount(){ const d=load(K("daily"),{date:"",count:0}); return d.date===today()?d.count:0; }
function bumpDaily(){ const c=dailyCount()+1; save(K("daily"),{date:today(),count:c}); return c; }
function addDays(dateStr, n){ const d=new Date(dateStr+"T00:00:00"); d.setDate(d.getDate()+n); return fmtDate(d); }
// 錯題到期排程 1/3/7 天（取代舊「連對 2 次移出」）：答錯排明天到期；
// 到期日（或逾期）答對往後推 1→3→7 天，7 天那次再答對就畢業移出；
// 同一天（還沒到期）答對不推進，避免同一場連對直接畢業。
// 舊資料（無 due/stage）自動補 due=今天、stage=0，不遺失。
function wrongMap(){
  const w = load(K("wrong"),{}); let changed=false;
  for(const id in w){
    if(!w[id].due){ w[id].due = today(); changed=true; }
    if(w[id].stage==null){ w[id].stage = 0; changed=true; }
  }
  if(changed) save(K("wrong"), w);
  return w;
}
function dueWrongIds(){ const w=wrongMap();
  return Object.keys(w).filter(id=>w[id].due<=today())
    .sort((a,b)=>w[a].due<w[b].due?-1:w[a].due>w[b].due?1:(w[b].count||0)-(w[a].count||0)); }
function tomorrowDueCount(){ const w=wrongMap(), tm=addDays(today(),1);
  return Object.keys(w).filter(id=>w[id].due===tm).length; }
function statsMap(){ return load(K("stats"),{}); }
function markPracticedDay(){
  const days = load(K("days"),[]);
  if(!days.includes(today())){ days.push(today()); save(K("days"),days); }
}
// 連續天數＋streak freeze：每週（週一到週日）可補 1 天，斷一天不歸零；
// 由練習日期推導，不另外存狀態。回傳天數與本週還剩幾次補簽。
function weekKey(dateStr){
  const d=new Date(dateStr+"T00:00:00");
  d.setDate(d.getDate()-((d.getDay()+6)%7));
  return fmtDate(d);
}
function streakInfo(){
  const days = new Set(load(K("days"),[]));
  const usedWeeks = new Set(); let n=0, freezeUsed=false;
  const d=new Date();
  if(!days.has(fmtDate(d))) d.setDate(d.getDate()-1);
  while(true){
    const ds=fmtDate(d);
    if(days.has(ds)){ n++; d.setDate(d.getDate()-1); continue; }
    const wk=weekKey(ds);
    // 斷一天可用本週補簽接上（前一天有練才接，不無限往前跳）
    const prev=new Date(d); prev.setDate(prev.getDate()-1);
    if(!usedWeeks.has(wk) && days.has(fmtDate(prev))){
      usedWeeks.add(wk); freezeUsed=true; d.setDate(d.getDate()-1); continue;
    }
    break;
  }
  return {days:n, freezeUsed:freezeUsed,
    freezeLeft: usedWeeks.has(weekKey(today()))?0:1};
}
function streak(){ return streakInfo().days; }
function recordAnswer(q, ok){
  const st = statsMap(); const s = st[q.id]||{seen:0,correct:0};
  s.seen++; if(ok) s.correct++; st[q.id]=s; save(K("stats"),st);
  const w = wrongMap();
  if(ok){
    if(w[q.id]){
      w[q.id].streak=(w[q.id].streak||0)+1; w[q.id].last=today();
      if(w[q.id].due<=today()){
        if(w[q.id].stage>=2) delete w[q.id]; // 7 天到期再答對，畢業
        else { w[q.id].stage++; w[q.id].due=addDays(today(), [1,3,7][w[q.id].stage]); }
      }
    }
  } else {
    w[q.id]={count:((w[q.id]||{}).count||0)+1, streak:0, last:today(), stage:0, due:addDays(today(),1)};
  }
  save(K("wrong"),w);
  markPracticedDay();
}

// ---------- 教練資訊 ----------
function examDate(){ return localStorage.getItem(K("exam_date"))||""; }
function countdown(){
  const d = examDate(); if(!d) return null;
  return daysBetween(today(), d);
}
function sectionStats(){
  const st = statsMap(); const groups = {};
  for(const q of bank()){
    const key = q.subject+"|"+q.section;
    if(!groups[key]) groups[key]={key:key, subject:q.subject, section:q.section, total:0, seen:0, correct:0};
    groups[key].total++;
    const s = st[q.id];
    if(s){ groups[key].seen+=s.seen; groups[key].correct+=s.correct; }
  }
  return Object.values(groups);
}
function weakSections(){
  return sectionStats()
    .filter(g => g.seen>=5)
    .map(g => Object.assign({}, g, {acc: g.correct/g.seen}))
    .sort((a,b)=>a.acc-b.acc)
    .slice(0,3);
}
function coverage(){
  const st = statsMap(); const b = bank();
  const seen = b.filter(q=>st[q.id] && st[q.id].seen>0).length;
  return {seen:seen, total:b.length, ratio:b.length?seen/b.length:0};
}
function estimate(){
  const recs = load(K("records"),[]);
  if(recs.length){
    const last3 = recs.slice(-3);
    const avg = last3.reduce((s,r)=>s+r.score,0)/last3.length;
    const cov = coverage().ratio;
    const est = Math.round(avg*(0.7+0.3*cov)*10)/10;
    return {avg:Math.round(avg*10)/10, cov:Math.round(cov*100), est:est, n:last3.length, source:"mock"};
  }
  const diag = load(K("diag"), null);
  if(diag) return {est:diag.est, n:1, source:"diag", right:diag.right, weak:diag.weak};
  return null;
}
function estimateNote(est){
  return est.source==="diag"
    ? "依 20 題快速診斷推算（答對 "+est.right+"/20），不保證通過。考模擬考會更準。"
    : "依最近 "+est.n+" 次模擬考平均 "+est.avg+" 分推算，不保證通過。";
}

// 結果數字配判斷句（2026-12-21 設計課守則）：差幾分＝差幾題，心算替考生做完
// 60 分及格＝答對 48 題（80 題、每題 1.25 分）
const fmt1 = n => Math.round(n*10)/10;
function scoreJudge(score){
  if(score>=60) return "在 60 分及格線上了，超過 "+fmt1(score-60)+" 分";
  if(isLevelB()) return "離 60 分差 "+fmt1(60-score)+" 分（乙級單選 1 分、複選 2 分，複選全對才給分）";
  return "離 60 分差 "+fmt1(60-score)+" 分，約再多對 "+Math.ceil((60-score)/1.25)+" 題就及格";
}
function mockJudge(right, score){
  if(isLevelB()) return score>=60
    ? "及格了，超過及格線 "+fmt1(score-60)+" 分"
    : "還沒及格，差 "+fmt1(60-score)+" 分（複選一題 2 分，先把複選練穩）";
  if(right>=48) return "及格了，超過及格線 "+fmt1(score-60)+" 分（多對 "+(right-48)+" 題）";
  return "還沒及格，差 "+fmt1(60-score)+" 分，也就是再多對 "+(48-right)+" 題就及格";
}
// 每日任務判斷句：照這速度考前刷得完一輪嗎
function paceJudge(){
  const q = dailyQuota(), rw = remainingWork(), cd = countdown();
  if(rw.work===0) return "題庫刷完一輪、錯題也清了，考前考模擬考保持手感就好。";
  const days = Math.ceil(rw.work/q.quota);
  if(cd===null) return "照每天 "+q.quota+" 題，剩下 "+rw.work.toLocaleString()+" 題約 "+days+" 天刷完一輪。";
  if(cd<=0) return "";
  if(q.capped) return "有點趕：還剩 "+rw.work.toLocaleString()+" 題，每天 "+q.quota+" 題到考前只刷得完 "+(q.quota*cd).toLocaleString()+" 題，先清錯題和弱章節，及格要的題先拿。";
  return "照每天 "+q.quota+" 題，約 "+days+" 天刷完一輪，考前刷得完，還留得到時間複習錯題。";
}

// 依考試日期自動配題：(未練題＋待複習錯題，重疊只算一次) ÷ 剩餘練習天數，向上取整
// 剩餘練習天數 = 距考試天數（今天到考前一天；考試當天/已過以 1 天計，不除以零）
// 下限 20（未設日期亦 20）、上限 100；當日配題數凍結存檔，練到一半不縮水，改考試日期才重算
function remainingWork(){
  const st = statsMap(); const w = wrongMap();
  let unseen=0, work=0;
  for(const q of bank()){
    const seen = !!(st[q.id] && st[q.id].seen>0);
    if(!seen) unseen++;
    if(!seen || w[q.id]) work++;
  }
  return {unseen:unseen, wrong:Object.keys(w).length, work:work};
}
function dailyQuota(){
  const ed = examDate(); const cd = countdown();
  const stored = load(K("quota"), null);
  if(stored && stored.date===today() && stored.exam_date===ed && stored.quota>=20) return stored;
  const rw = remainingWork();
  let raw = 20, quota = 20, capped = false;
  if(ed){
    raw = Math.ceil(rw.work / Math.max(cd,1));
    quota = Math.min(100, Math.max(20, raw));
    capped = raw > 100;
  }
  quota = Math.max(quota, dailyCount()); // 今天已練的量不因改日期被追溯擋下
  const obj = {date:today(), exam_date:ed, quota:quota, raw:raw, capped:capped,
               work:rw.work, unseen:rw.unseen, wrong:rw.wrong, days_left:cd};
  save(K("quota"), obj);
  return obj;
}

// 每日任務配題：錯題優先 → 弱章節未練/低正確 → 未練題 → 其他
function dailyTaskQuestions(n){
  const b = bank(); const byId = {}; b.forEach(q=>byId[q.id]=q);
  const st = statsMap(); const w = wrongMap();
  const picked = []; const used = new Set();
  const take = qs => { for(const q of qs){ if(picked.length>=n) return; if(!used.has(q.id)){ used.add(q.id); picked.push(q); } } };
  take(dueWrongIds().map(id=>byId[id]).filter(Boolean)); // 到期錯題優先
  const weakKeys = new Set(weakSections().filter(g=>g.acc<0.7).map(g=>g.key));
  if(weakKeys.size) take(shuffle(b.filter(q=>weakKeys.has(q.subject+"|"+q.section) && !(st[q.id]&&st[q.id].correct>0))));
  take(shuffle(b.filter(q=>!st[q.id])));
  take(shuffle(b));
  return picked;
}

// ---------- 首頁 ----------
function renderHome(){
  if(loadedExam!==exam) return; // 題庫還沒載完，不用舊科資料算配題
  const e = EXAMS[exam]; const b = bank();
  $("#home-kicker").textContent = e.name;
  $("#total-count").textContent = b.length.toLocaleString();
  $("#total-note").textContent = "題（專業 "+proBank().length.toLocaleString()+(EXAMS[exam].shared?"＋"+EXAMS[exam].shared.name+" "+EXAMS[exam].shared.count:"")+"＋共同 396）";
  $("#excluded-note").textContent = e.excluded+"共同科目 4 題要看圖，也沒收。";
  const dc = dailyCount();
  const qinfo = dailyQuota(); const quota = qinfo.quota;
  const rw = remainingWork();
  $("#practice-title").textContent = "今日任務 "+quota+" 題・先練 5 題";
  $("#practice-status").textContent = dc>=quota
    ? "已達標（"+dc+" 題），可繼續練"
    : "已練 "+dc+"/"+quota+" 題，到期錯題先練";
  $("#mock-status").textContent = localStorage.getItem(K("mock_date"))===today()
    ? "今天已考過，明天再考"
    : (isLevelB() ? "單選 60＋複選 20，60 分及格" : "60 分及格，今天可考");
  const wn = Object.keys(wrongMap()).length;
  const dueN = dueWrongIds().length;
  $("#wrong-status").textContent = wn
    ? "目前 "+wn+" 題"+(dueN?"，今天到期 "+dueN+" 題":"")
    : "答錯自動收進來";
  $("#wrong-exam-note").textContent = "答錯排明天，答對推 3 天、7 天，再對移出";

  // 教練區：一句判斷＋一行數字，不搶首屏（2026-12-30 UI 重排）
  const cd = countdown(); const est = estimate(); const stInfo = streakInfo(); const st = stInfo.days;
  const practicedToday = load(K("days"),[]).includes(today());
  const remainNote = '還有 '+rw.unseen.toLocaleString()+' 題沒練過'+(rw.wrong?'，錯題 '+rw.wrong+' 題待複習':'')+'。';
  let coach = "";
  if(cd===null){
    coach += '<div class="coach-main"><span class="coach-num">'+Math.min(dc,quota)+'<small>/'+quota+'</small></span>'
      +'<div><strong>今天練 '+quota+' 題</strong><p>'+paceJudge()+remainNote+'</p></div></div>';
  } else if(cd<=0){
    coach += '<div class="coach-main"><span class="coach-num">'+Math.min(dc,quota)+'<small>/'+quota+'</small></span>'
      +'<div><strong>'+(cd===0?'今天考試，加油':'考試日期過了')+'</strong><p>已練 '+dc+'/'+quota+' 題。'+remainNote+'</p></div></div>';
  } else {
    coach += '<div class="coach-main"><span class="coach-num">'+cd+'<small>天</small></span>'
      +'<div><strong>距離考試還有</strong><p>每天建議 '+quota+' 題，今天已練 '+dc+'/'+quota+'。'+paceJudge()+remainNote+'</p></div></div>';
  }
  coach += '<p class="coach-line">'
    +(est ? '及格預估 <strong>'+est.est+' 分</strong>，'+scoreJudge(est.est)+' <small>'+estimateNote(est)+'</small>'
          : '還沒估分，做 20 題診斷估離 60 分差多少')
    +'・連續練了 <strong>'+st+' 天</strong>'+(practicedToday?'（今天練了）':'（今天還沒）')
    +'<small> 本週可補簽 '+stInfo.freezeLeft+' 次</small></p>';
  $("#coach").innerHTML = coach;
  $("#current-meta").textContent = '・今日 '+dc+'/'+quota+' 題'+(dueN?'・到期錯題 '+dueN+' 題':'')+(cd!==null&&cd>0?'・考前 '+cd+' 天':'');
  $("#detail-title").textContent = "這一科怎麼練";
  renderCatalog();
  $("#exam-date").value = examDate();
  renderResumeBox();

  // 弱點清單
  const weak = weakSections();
  let weakJudge = "";
  if(weak.length){
    const w0 = weak[0];
    const ch = chapterGroups().flatMap(g=>g.chapters).find(c=>c.key===w0.key);
    weakJudge = '<p class="body judge">先練「'+esc(w0.section)+'」（答對率 '+Math.round(w0.acc*100)+'%'+(ch?'，已練 '+ch.seen+'/'+ch.total:'')+'）。</p>';
  }
  $("#weak-list").innerHTML = weak.length
    ? weakJudge + weak.map(g=>'<div class="weak-row"><span><strong>'+esc(g.section)+'</strong><small>'+esc(g.subject)+'・答了 '+g.seen+' 次，答對率 '+Math.round(g.acc*100)+'%</small></span>'
        +'<button class="secondary inline" data-section="'+esc(g.key)+'">就練這章</button></div>').join("")
    : '<p class="note">答滿 5 次的章節，會列最弱的。</p>';
  if(weak.length) $("#weak-list").innerHTML +=
    '<p class="note">怕錯過 1/4 報名？<button class="link-btn" data-goto="pro">留 Email，報名＋衝刺排程提醒你</button></p>';
  bindGoto($("#weak-list"));
  document.querySelectorAll("#weak-list [data-section]").forEach(btn=>{
    btn.addEventListener("click", ()=>{ show("practice"); startPractice(btn.dataset.section); });
  });

  // 題庫範圍：每一章一列，點了直接練那章（2026-12-18 榮德指示）
  $("#section-list").innerHTML = chapterListHTML();
  bindChapterRows($("#section-list"));
}

// 章節清單（資料驅動）：專業→專屬共用→共同，新增職類自動支援
function chapterGroups(){
  const st = statsMap(); const groups = []; const bySubject = {};
  for(const q of bank()){
    if(!bySubject[q.subject]){
      bySubject[q.subject] = {subject:q.subject,
        kind:q.exam===exam?"pro":(q.exam==="common"?"common":"shared"), chapters:[], byKey:{}};
      groups.push(bySubject[q.subject]);
    }
    const g = bySubject[q.subject]; const key = q.subject+"|"+q.section;
    if(!g.byKey[key]){
      const ch = {key:key, subject:q.subject, section:q.section, total:0, seen:0};
      g.byKey[key] = ch; g.chapters.push(ch);
    }
    const ch = g.byKey[key]; ch.total++;
    if(st[q.id] && st[q.id].seen>0) ch.seen++;
  }
  const rank = {pro:0, shared:1, common:2};
  return groups.sort((a,b)=>rank[a.kind]-rank[b.kind]);
}
function chapterListHTML(){
  const disp = [];
  for(const g of chapterGroups()){
    const label = g.kind==="pro" ? "專業科目"
      : g.kind==="common" ? "共同科目" : EXAMS[exam].shared.name;
    let d = disp.find(x=>x.label===label);
    if(!d){ d = {label:label, total:0, chapters:[]}; disp.push(d); }
    d.total += g.chapters.reduce((sum,c)=>sum+c.total,0);
    d.chapters.push(...g.chapters);
  }
  const maxCount = Math.max(...disp.flatMap(d=>d.chapters.map(c=>c.total)));
  return disp.map(d=>'<h3 class="chapter-group">'+esc(d.label)+'（'+d.total.toLocaleString()+' 題）</h3>'
    + d.chapters.map(c=>'<button class="bar-row chapter-row" data-count="'+c.total+'" data-section="'+esc(c.key)+'"'
      +' aria-label="練'+esc(c.section)+'，共 '+c.total+' 題，已練 '+c.seen+' 題">'
      +'<span class="chapter-name">'+esc(c.section)+'</span><b>'+c.total+' 題</b>'
      +'<span class="chapter-meta">已練 '+c.seen+'/'+c.total+'・練這章 ›</span>'
      +'<i class="bar-track" aria-hidden="true"><i class="bar-fill'+(c.total===maxCount?' bar-max':'')
      +'" style="width:'+Math.round(c.total/maxCount*100)+'%"></i></i></button>').join("")
  ).join("");
}
function bindChapterRows(root){
  root.querySelectorAll(".chapter-row[data-section]").forEach(btn=>{
    btn.addEventListener("click", ()=>{ show("practice"); startPractice(btn.dataset.section); });
  });
}

// ---------- 練習 ----------
let session = null;
const GROUP = 5; // 一組 5 題，無限練；今日任務只是建議量，不擋人
function saveSession(){
  if(!session) return;
  save(K("session"), {exam:exam, ids:session.qs.map(q=>q.id), i:session.i,
    right:session.right, answered:session.answered, section:session.section,
    mode:session.mode, label:session.label, currentPick:session.currentPick||null,
    results:session.results||[]});
}
function clearSavedSession(){ localStorage.removeItem(K("session")); }
function savedSession(){
  const s = load(K("session"), null);
  if(!s || s.exam!==exam || !Array.isArray(s.ids) || !s.ids.length) return null;
  if(s.i>=s.ids.length) return null;
  return s;
}
function renderResumeBox(){
  const box = $("#resume-box"); if(!box) return;
  const s = savedSession();
  if(!s){ box.innerHTML=""; return; }
  box.innerHTML = '<div class="resume-strip"><span>上次練到第 '+(s.i+1)+'／'+s.ids.length+' 題（'+esc(s.label||"練習")+'）</span>'
    +'<button class="secondary inline" id="resume-btn">繼續上次</button></div>';
  $("#resume-btn").addEventListener("click", ()=>{ show("practice"); resumeSession(); });
}
function resumeSession(){
  const s = savedSession(); if(!s){ renderPracticeHub(); return; }
  const byId={}; bank().forEach(q=>byId[q.id]=q);
  const qs = s.ids.map(id=>byId[id]).filter(Boolean);
  if(qs.length!==s.ids.length){ clearSavedSession(); renderPracticeHub(); return; }
  session = {qs:qs, i:s.i, right:s.right||0, answered:s.answered||0,
    section:s.section||null, mode:s.mode||"daily", label:s.label||"今日任務",
    currentPick:s.currentPick||null, results:s.results||[]};
  renderPracticeQ();
}
function pickGroup(sectionKey, mode){
  if(mode==="wrong"){
    const byId={}; bank().forEach(q=>byId[q.id]=q);
    const w=wrongMap();
    const due = dueWrongIds().map(id=>byId[id]).filter(Boolean);
    const rest = Object.keys(w).filter(id=>!due.some(q=>q.id===id))
      .map(id=>byId[id]).filter(Boolean)
      .sort((a,b)=>(w[b.id].count||0)-(w[a.id].count||0));
    return due.concat(rest).slice(0, GROUP);
  }
  if(sectionKey){
    const pool = bank().filter(q=>q.subject+"|"+q.section===sectionKey);
    const st=statsMap(); const w=wrongMap();
    const dueIds = new Set(dueWrongIds());
    let qs = shuffle(pool.filter(q=>dueIds.has(q.id)))
      .concat(shuffle(pool.filter(q=>w[q.id] && !dueIds.has(q.id))),
              shuffle(pool.filter(q=>!w[q.id] && !st[q.id])), shuffle(pool));
    const seen=new Set();
    return qs.filter(q=>!seen.has(q.id) && seen.add(q.id)).slice(0, Math.min(GROUP, pool.length));
  }
  return dailyTaskQuestions(GROUP);
}
function diagQuestions(){
  const shared = EXAMS[exam].shared;
  if(isLevelB()){ // 乙級診斷照模擬考比例縮小：共用診斷題數＝模擬考抽題數/4（資訊9→2、美容16→4），專業單選補滿 20
    const pro = proBank();
    const sharedDiag = shared ? Math.round((shared.draw||16)/4) : 0;
    return shuffle(shuffle(pro.filter(q=>!isMulti(q))).slice(0,11-sharedDiag)
      .concat(shuffle(pro.filter(isMulti)).slice(0,5),
              shared ? shuffle(ALL.filter(q=>q.exam===shared.key)).slice(0,sharedDiag) : [],
              ...["90006","90007","90008","90009"].map(c=>shuffle(commonBank(c)).slice(0,1))));
  }
  const qs = shuffle(proBank()).slice(0, shared?12:16)
    .concat(shared ? shuffle(ALL.filter(q=>q.exam===shared.key)).slice(0,4) : [])
    .concat(...["90006","90007","90008","90009"].map(c=>shuffle(commonBank(c)).slice(0,1)));
  return shuffle(qs);
}
function startPractice(sectionKey, mode){
  if(mode==="diag"){
    session = {qs:diagQuestions(), i:0, right:0, answered:0, section:null,
      mode:"diag", label:"20 題快速診斷", results:[]};
  } else {
    const qs = pickGroup(sectionKey, mode);
    if(!qs.length){ show("wrong"); return; }
    session = {qs:qs, i:0, right:0, answered:0, section:sectionKey||null,
      mode:mode||(sectionKey?"chapter":"daily"),
      label:mode==="wrong"?"錯題練習":sectionKey?sectionKey.split("|")[1]:"今日任務",
      results:[]};
  }
  saveSession();
  if(mode!=="diag") track("practice_start");
  renderPracticeQ();
}
function diagWeakest(results){
  const by={};
  for(const r of results||[]){
    if(!by[r.key]) by[r.key]={key:r.key, section:r.section, n:0, right:0};
    by[r.key].n++; if(r.ok) by[r.key].right++;
  }
  const arr=Object.values(by).sort((a,b)=>(a.right/a.n)-(b.right/b.n) || b.n-a.n);
  return arr[0]||null;
}
function renderPracticeSummary(finished){
  const area = $("#practice-area"); const s = session;
  if(!s) return;
  const dc = dailyCount(), quota = dailyQuota().quota;
  const tmDue = tomorrowDueCount();
  let extra = "";
  if(s.mode==="chapter"){
    const pool = bank().filter(q=>q.subject+"|"+q.section===s.section);
    const st = statsMap();
    const seen = pool.filter(q=>st[q.id] && st[q.id].seen>0).length;
    extra = '<p class="body">「'+esc(s.label)+'」已練 '+seen+'/'+pool.length+' 題。</p>';
  } else if(s.mode==="wrong"){
    extra = '<p class="body">錯題本還剩 '+Object.keys(wrongMap()).length+' 題。答對會往後推 3 天、7 天複習，再答對就移出。</p>';
  }
  if(tmDue) extra += '<p class="body judge">明天有 '+tmDue+' 題到期複習，明天先練這幾題。</p>';
  const rate = s.answered ? Math.round(s.right/s.answered*100) : 0;
  const rateJudge = s.answered>=5
    ? (rate>=60 ? '答對率 '+rate+'%，照這水準接近及格線了。'
                : '答對率 '+rate+'%，還沒到及格水準，錯的明天到期先清。')
    : '';
  let diagHTML = "";
  if(s.mode==="diag" && finished){
    const pts = (s.results||[]).reduce((a,r)=>a+(r.pts!=null?r.pts:(r.ok?1:0)),0);
    const maxPts = (s.results||[]).reduce((a,r)=>a+(r.max!=null?r.max:1),0);
    const est = isLevelB() && maxPts ? Math.round(pts/maxPts*1000)/10
                                     : Math.round(s.right/s.qs.length*1000)/10;
    const weak = diagWeakest(s.results);
    save(K("diag"), {date:today(), right:s.right, total:s.qs.length, est:est,
      weak:weak?weak.section:""});
    diagHTML = '<div class="bigstat"><span>'+est+'<small>分</small></span>'
      +'<small>及格預估，'+scoreJudge(est)+'。</small></div>'
      + scoreBar(est, "快速診斷及格預估")
      + '<p class="note">假設：'+(isLevelB()
          ? '依這 20 題得分率推算（單選 1 分、複選 2 分，複選全對才給分），不保證通過。組成照乙級模擬考比例縮小。'
          : '依這 20 題答對率推算整份 80 題，不保證通過。組成照模擬考比例縮小（專業為主＋共同科目）。')+'</p>'
      + (weak ? '<p class="body judge">最弱的是「'+esc(weak.section)+'」：這次 '
          +weak.right+'/'+weak.n+' 題答對，先練這章最有感。</p>'
          + '<button class="secondary" id="diag-weak">就練「'+esc(weak.section)+'」</button>' : '')
      + '<p class="body">怕錯過 1/4 報名？'
      + '<button class="link-btn" data-goto="pro">留 Email，報名＋衝刺排程提醒你</button></p>';
  }
  const againLabel = s.mode==="diag" ? "再做一次診斷"
    : s.mode==="wrong" ? "再練 5 題錯題"
    : s.mode==="chapter" ? "繼續練這章（再 5 題）" : "再練 5 題";
  const canAgain = s.mode!=="wrong" || Object.keys(wrongMap()).length>0;
  area.innerHTML = '<h1 class="page-title">'+(finished?"練完了，辛苦了":"先到這裡，進度存好了")+'</h1>'
    +'<div class="bigstat"><span>'+s.right+'<small>/'+s.answered+'</small></span>'
    +'<small>題答對。'+rateJudge+'今日已練 '+dc+' 題（建議 '+quota+' 題'
    +(dc>=quota?'，達標了，還可以繼續':'')+'）</small></div>'
    +diagHTML+extra
    +(finished ? reminderHTML() : '<p class="body">回首頁點「繼續上次」回原位置。</p>')
    +(canAgain ? '<button class="primary" id="again-practice">'+againLabel+'</button>' : '')
    +'<button class="'+(canAgain?"secondary":"primary")+'" data-goto="home">回首頁看進度</button>'
    +'<button class="secondary" data-goto="wrong">看錯題本</button>';
  bindGoto(area); bindReminder(area);
  // 統計只在整組練完時送一次（診斷也算完成測驗），中途離開不送、不灌判準
  if(finished && s.answered>0){ track("practice_done"); if(s.mode==="diag") track("diagnosis_done"); }
  const sec=s.section, mode=s.mode;
  if(finished) clearSavedSession();
  session = null;
  const againBtn = $("#again-practice");
  if(againBtn) againBtn.addEventListener("click",
    ()=>startPractice(sec, mode==="wrong"||mode==="diag"?mode:undefined));
  const weakBtn = $("#diag-weak");
  if(weakBtn) weakBtn.addEventListener("click", ()=>{
    const weak = diagWeakest(s.results);
    if(weak) startPractice(weak.key);
  });
}
function renderPracticeQ(){
  const area = $("#practice-area");
  if(!session || session.i>=session.qs.length){ renderPracticeSummary(true); return; }
  const q = session.qs[session.i];
  const dc = dailyCount();
  area.innerHTML =
    '<div class="practice-head"><p class="kicker">'+esc(EXAMS[exam].name)+'・'
    +(session.mode==="chapter"?"章節練習・"+esc(session.label):session.label)+'</p>'
    +'<button class="secondary inline leave-btn" id="leave-practice">先離開</button></div>'
    +'<div class="progress"><span style="width:'+(session.i/session.qs.length*100)+'%"></span></div>'
    +'<p class="note">第 '+(session.i+1)+'／'+session.qs.length+' 題・'+esc(q.subject)+'・'+esc(q.section)+'</p>'
    +'<h2 class="stem">'+esc(q.stem)+'</h2>'+stemFigHTML(q)
    +(isMulti(q) ? '<p class="note judge">複選：全部選對才給分。</p>' : '')
    +'<div class="options">'+q.options.map((o,idx)=>
      '<button class="option" data-idx="'+(idx+1)+'">'+optionInner(q,o,idx)+'</button>').join("")
    +'</div><div id="feedback">'
    +(isMulti(q) ? '<button class="primary" id="multi-submit" disabled>選好，送出答案</button>' : '')
    +'</div>';
  $("#leave-practice").addEventListener("click", ()=>{ saveSession(); renderPracticeSummary(false); });
  const applyPick = (pick, record) => {
    const ok = isCorrect(q, pick);
    if(record){
      session.answered++;
      if(ok) session.right++;
      session.currentPick = pick;
      session.results = session.results||[];
      session.results.push({key:q.subject+"|"+q.section, section:q.section, ok:ok,
        pts:ok?(isMulti(q)?2:1):0, max:isMulti(q)?2:1});
      recordAnswer(q, ok); bumpDaily(); saveSession();
    }
    area.querySelectorAll(".option").forEach(b=>{
      b.disabled = true;
      const idx = Number(b.dataset.idx);
      if(ansList(q).includes(idx)) b.classList.add("correct");
      else if(pickList(pick).includes(idx)) b.classList.add("wrong-pick");
    });
    $("#feedback").innerHTML = '<p class="verdict '+(ok?"ok":"no")+'">'
      +(ok?"答對了":"答錯了，正確答案是 "+ansText(q)+(isMulti(q)?"（複選要全對）":"")+"，已排明天複習")+'</p>'
      +explSlot(q)
      +'<button class="primary" id="next-q">'+(session.i+1>=session.qs.length?"看結果":"下一題")+'</button>';
    fillExpl($("#feedback"));
    $("#next-q").addEventListener("click", ()=>{
      session.i++; session.currentPick=null; saveSession(); renderPracticeQ();
    });
  };
  if(isMulti(q)){
    const picked = new Set();
    const submit = $("#multi-submit");
    area.querySelectorAll(".option").forEach(btn=>{
      btn.addEventListener("click", ()=>{
        const idx = Number(btn.dataset.idx);
        if(picked.has(idx)){ picked.delete(idx); btn.classList.remove("picked"); }
        else { picked.add(idx); btn.classList.add("picked"); }
        submit.disabled = picked.size===0;
      });
    });
    submit.addEventListener("click", ()=>applyPick([...picked].sort((a,b)=>a-b), true));
  } else {
    area.querySelectorAll(".option").forEach(btn=>{
      btn.addEventListener("click", ()=>applyPick(Number(btn.dataset.idx), true));
    });
  }
  if(session.currentPick) applyPick(session.currentPick, false); // 接續時還原已答狀態
}

function renderPracticeHub(){
  const dc = dailyCount(), quota = dailyQuota().quota;
  const area = $("#practice-area");
  const s = savedSession();
  area.innerHTML = '<h1 class="page-title">每日練習</h1>'
    +'<p class="body">今日建議 '+quota+' 題，已練 '+dc+' 題。'+paceJudge()+'</p>'
    +(s ? '<button class="primary" id="hub-resume">繼續上次：第 '+(s.i+1)+'／'+s.ids.length+' 題</button>' : '')
    +'<button class="'+(s?"secondary":"primary")+'" id="hub-daily">開始練 5 題</button>'
    +'<button class="secondary" id="hub-diag">20 題快速診斷（估離及格差多少）</button>'
    +'<h2>選一章練</h2>'
    +'<div class="section-list">'+chapterListHTML()+'</div>';
  bindGoto(area); bindChapterRows(area);
  $("#hub-daily").addEventListener("click", ()=>startPractice());
  $("#hub-diag").addEventListener("click", ()=>startPractice(null,"diag"));
  const rb=$("#hub-resume");
  if(rb) rb.addEventListener("click", resumeSession);
}

// ---------- 提醒三件套（零後端）：加到主畫面＋每日行事曆 .ics＋補簽 ----------
let deferredInstall = null;
window.addEventListener("beforeinstallprompt", ev=>{
  ev.preventDefault(); deferredInstall = ev;
});
function isIOS(){ return /iPhone|iPad|iPod/.test(navigator.userAgent); }
function reminderHTML(){
  if(localStorage.getItem("eq_remind_dismissed")) return "";
  const install = deferredInstall
    ? '<button class="secondary" id="remind-install">加到主畫面，下次一點就開</button>'
    : isIOS()
      ? '<p class="body">加到主畫面：點瀏覽器下方「分享」→「加入主畫面」，下次一點就開。</p>'
      : '<p class="body">加到主畫面：點瀏覽器選單→「加入主畫面」或「安裝應用程式」，下次一點就開。</p>';
  return '<div class="reminder" id="reminder-box"><h2>明天也練 5 題？</h2>'
    + install
    + '<button class="secondary" id="remind-ics">下載每日提醒（行事曆，每天 20:00）</button>'
    + '<button class="link-btn" id="remind-dismiss">不用了，別再提醒</button></div>';
}
function icsText(){
  const d=new Date(); const stamp=fmtDate(d).replace(/-/g,"")+"T200000";
  const uid="cert-quiz-daily-"+exam+"@quiz.taicalc.com";
  return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//cert-quiz//daily//ZH",
    "BEGIN:VEVENT","UID:"+uid,"DTSTAMP:"+stamp,"DTSTART:"+stamp,
    "RRULE:FREQ=DAILY","DURATION:PT10M",
    "SUMMARY:證照刷題：練 5 題（"+EXAMS[exam].name+"）",
    "DESCRIPTION:一次練 5 題就好，到期錯題先練。https://quiz.taicalc.com/?exam="+exam+"&start=practice",
    "URL:https://quiz.taicalc.com/?exam="+exam+"&start=practice",
    "END:VEVENT","END:VCALENDAR"].join("\r\n")+"\r\n";
}
function downloadICS(){
  const blob=new Blob([icsText()],{type:"text/calendar;charset=utf-8"});
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob); a.download="證照刷題-每日提醒.ics";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href), 4000);
}
function bindReminder(root){
  const box=root.querySelector("#reminder-box"); if(!box) return;
  const ib=box.querySelector("#remind-install");
  if(ib) ib.addEventListener("click", async ()=>{
    if(!deferredInstall) return;
    deferredInstall.prompt();
    try{ await deferredInstall.userChoice; }catch(e){}
    deferredInstall=null; ib.remove();
  });
  box.querySelector("#remind-ics").addEventListener("click", downloadICS);
  box.querySelector("#remind-dismiss").addEventListener("click", ()=>{
    localStorage.setItem("eq_remind_dismissed","1"); box.remove();
  });
}

// 分數條：程式繪製 SVG，標出 60 分及格線，一眼看出離及格多遠
function scoreBar(score, label){
  const x = Math.max(0, Math.min(100, score)) / 100 * 560 + 40;
  return '<figure class="score-bar" aria-label="'+esc(label)+'：'+score+' 分，60 分及格">'
    +'<svg viewBox="0 0 640 72" role="img" aria-hidden="true" focusable="false">'
    +'<rect x="40" y="30" width="560" height="12" rx="6" fill="#d8d5c9"/>'
    +'<rect x="40" y="30" width="'+(x-40)+'" height="12" rx="6" fill="'+(score>=60?'#177245':'#c75b12')+'"/>'
    +'<line x1="376" y1="18" x2="376" y2="54" stroke="#191d1b" stroke-width="2"/>'
    +'<text x="376" y="14" text-anchor="middle" font-size="14" font-weight="700" fill="#191d1b">60 分及格線</text>'
    +'<circle cx="'+x+'" cy="36" r="9" fill="#0e5a6d" stroke="#fff" stroke-width="2"/>'
    +'<text x="'+x+'" y="68" text-anchor="middle" font-size="14" font-weight="700" fill="#0e5a6d">你 '+score+' 分</text>'
    +'<text x="40" y="68" font-size="13" fill="#5c665f">0</text>'
    +'<text x="600" y="68" text-anchor="end" font-size="13" fill="#5c665f">100</text>'
    +'</svg></figure>';
}

// ---------- 模擬考 ----------
let mock = null, mockTimer = null;
function startMock(){
  const area = $("#mock-area");
  if(localStorage.getItem(K("mock_date"))===today()){
    area.innerHTML = '<h1 class="page-title">今天已經考過了</h1>'
      +'<p class="body">免費每天 1 次，明天再考。先練 5 題。</p>'
      +'<button class="primary" data-goto="practice">先練 5 題</button>'
      +'<button class="secondary" data-goto="records">看成績</button>'
      +'<button class="secondary" data-goto="pro">留 Email，報名＋衝刺排程提醒你</button>';
    bindGoto(area); return;
  }
  const shared = EXAMS[exam].shared;
  let qs;
  if(isLevelB()){ // 乙級：專業單選＝44－專屬共用抽題（資訊9→35、美容16→28、無共用44）＋複選 20＋共同每科 4（單選 60×1 分＋複選 20×2 分）
    const pro = proBank();
    const draw = shared ? (shared.draw||16) : 0;
    qs = shuffle(pro.filter(q=>!isMulti(q))).slice(0,44-draw)
      .concat(shuffle(pro.filter(isMulti)).slice(0,20),
              shared ? shuffle(ALL.filter(q=>q.exam===shared.key)).slice(0,draw) : [],
              ...["90006","90007","90008","90009"].map(c=>shuffle(commonBank(c)).slice(0,4)));
  } else {
    qs = shuffle(proBank()).slice(0, shared?48:64)
      .concat(shared ? shuffle(ALL.filter(q=>q.exam===shared.key)).slice(0,16) : [])
      .concat(...["90006","90007","90008","90009"].map(c=>shuffle(commonBank(c)).slice(0,4)));
  }
  mock = {qs:shuffle(qs), answers:{}, i:0, deadline:Date.now()+100*60*1000};
  track("mock_start");
  localStorage.setItem(K("mock_date"), today());
  clearInterval(mockTimer);
  mockTimer = setInterval(()=>{
    const left = mock ? mock.deadline-Date.now() : 0;
    const el = $("#mock-clock");
    if(el) el.textContent = "剩餘 "+Math.max(0,Math.floor(left/60000))+" 分 "+pad(Math.max(0,Math.floor(left/1000)%60))+" 秒";
    if(left<=0 && mock) finishMock();
  },1000);
  renderMockQ();
}
function renderMockQ(){
  const area = $("#mock-area"); const q = mock.qs[mock.i];
  const answered = Object.values(mock.answers).filter(v=>pickList(v).length).length;
  area.innerHTML =
    '<p class="kicker">'+esc(EXAMS[exam].name)+'・模擬考</p>'
    +'<div class="progress"><span style="width:'+(answered/mock.qs.length*100)+'%"></span></div>'
    +'<p class="note">第 '+(mock.i+1)+'／80 題・已作答 '+answered+' 題・<span id="mock-clock"></span></p>'
    +'<h2 class="stem">'+esc(q.stem)+'</h2>'+stemFigHTML(q)
    +(isMulti(q) ? '<p class="note judge">複選（2 分）：全對才給分。</p>' : '')
    +'<div class="options">'+q.options.map((o,idx)=>
      '<button class="option'+(pickList(mock.answers[q.id]).includes(idx+1)?" picked":"")+'" data-idx="'+(idx+1)+'">'+optionInner(q,o,idx)+'</button>').join("")
    +'</div>'
    +'<div class="mock-nav">'
    +'<button class="secondary inline" id="mock-prev"'+(mock.i===0?" disabled":"")+'>上一題</button>'
    +(mock.i<79 ? '<button class="secondary inline" id="mock-next">下一題</button>'
                : '<button class="primary inline" id="mock-submit">交卷</button>')
    +'</div>'
    +(mock.i<79 ? '<button class="secondary" id="mock-submit2">提前交卷</button>' : '');
  area.querySelectorAll(".option").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      const idx = Number(btn.dataset.idx);
      if(isMulti(q)){
        const cur = new Set(pickList(mock.answers[q.id]));
        if(cur.has(idx)) cur.delete(idx); else cur.add(idx);
        mock.answers[q.id] = [...cur].sort((a,b)=>a-b);
      } else mock.answers[q.id] = idx;
      renderMockQ();
    });
  });
  const prev=$("#mock-prev"), next=$("#mock-next");
  if(prev) prev.addEventListener("click", ()=>{ mock.i--; renderMockQ(); });
  if(next) next.addEventListener("click", ()=>{ mock.i++; renderMockQ(); });
  const sub=$("#mock-submit")||$("#mock-submit2");
  if(sub) sub.addEventListener("click", finishMock);
}
function finishMock(){
  if(!mock) return;
  clearInterval(mockTimer);
  let right=0, points=0; const wrongQs=[];
  for(const q of mock.qs){
    const ok = isCorrect(q, mock.answers[q.id]);
    if(ok){ right++; points += isMulti(q)?2:1; } else wrongQs.push(q);
    recordAnswer(q, ok);
  }
  const score = isLevelB() ? points : Math.round(right*1.25*100)/100;
  const recs = load(K("records"),[]);
  recs.push({date:today(), score:score, right:right, total:80});
  save(K("records"), recs);
  track("mock_done");
  const est = estimate();
  $("#mock-area").innerHTML =
    '<h1 class="page-title">模擬考結果</h1>'
    +'<div class="bigstat"><span>'+score+'<small>分</small></span><small>答對 '+right+'／80 題，'+mockJudge(right, score)+'。</small></div>'
    +'<p class="note">算法：'+(isLevelB()
        ? '單選 60 題每題 1 分＋複選 20 題每題 2 分（全對才給分），60 分及格。'
        : '80 題、每題 1.25 分、60 分及格（答對 48 題）。')
    +(EXAMS[exam].excluded.includes("核對中")?'這一科題庫版次核對中，題目可能差一點。':'')+'</p>'
    +scoreBar(score, "這次模擬考分數")
    +(est?'<p class="body">及格預估 '+est.est+' 分，'+scoreJudge(est.est)+'。'+estimateNote(est)+'</p>':'')
    +'<p class="body">怕錯過 1/4 報名？<button class="link-btn" data-goto="pro">留 Email，報名＋衝刺排程提醒你</button></p>'
    +'<h2>答錯的題（已進錯題本）</h2>'
    +(wrongQs.length ? wrongQs.map(q=>wrongItemHTML(q, esc(q.subject)+'・'+esc(q.section))).join("")
                      : '<p class="body">全對，太強了。</p>')
    +'<button class="primary" data-goto="home">回首頁</button>';
  bindGoto($("#mock-area"));
  fillExpl($("#mock-area"));
  mock = null;
}

// ---------- 錯題本 / 成績 ----------
function renderWrong(){
  const w = wrongMap(); const byId={}; bank().forEach(q=>byId[q.id]=q);
  const items = Object.keys(w).map(id=>({q:byId[id], info:w[id]})).filter(x=>x.q)
    .sort((a,b)=>b.info.count-a.info.count);
  const dueN = dueWrongIds().length;
  $("#wrong-area").innerHTML = items.length
    ? '<p class="body">今天到期 '+dueN+' 題，明天到期 '+tomorrowDueCount()+' 題。</p>'
      +'<button class="primary" id="go-wrong-practice">練錯題（'+items.length+' 題，先練 5 題）</button>'
      + items.map(({q,info})=>wrongItemHTML(q, esc(q.subject)+'・'+esc(q.section)+'・答錯 '+info.count+' 次・'
          +(info.due<=today()?'今天到期':info.due.slice(5).replace("-","/")+' 到期'))).join("")
    : '<p class="body">錯題本是空的。答錯的題會自己收進來。</p>'
      +'<button class="primary" data-goto="practice">去每日練習</button>';
  bindGoto($("#wrong-area"));
  const wp = $("#go-wrong-practice");
  if(wp) wp.addEventListener("click", ()=>{ show("practice"); startPractice(null, "wrong"); });
  fillExpl($("#wrong-area"));
}
function renderRecords(){
  const recs = load(K("records"),[]); const est = estimate(); const cov = coverage();
  const stI = streakInfo();
  let html = '<p class="note">'+esc(EXAMS[exam].name)+'・連續練 '+stI.days+' 天（本週補簽剩 '+stI.freezeLeft+' 次）・練過 '+cov.seen+'/'+cov.total+' 題（'+Math.round(cov.ratio*100)+'%）</p>';
  if(est) html += '<div class="bigstat"><span>'+est.est+'<small>分</small></span><small>及格預估，'+scoreJudge(est.est)+'。'+estimateNote(est)+'</small></div>' + scoreBar(est.est, "及格預估");
  html += recs.length
    ? '<div class="rows">'+recs.slice().reverse().map(r=>'<div class="row static"><span class="row-main"><strong>'+r.score+' 分</strong><small>'+r.date+'・答對 '+r.right+'/'+r.total+'</small></span><span class="'+(r.score>=60?"pass":"fail")+'">'+(r.score>=60?"及格":"未及格")+'</span></div>').join("")+'</div>'
    : '<p class="body">還沒有模擬考成績。先做 20 題快速診斷，或考一次模擬考。</p><button class="primary" id="records-diag">做 20 題快速診斷</button><button class="secondary" data-goto="mock">去考模擬考</button>';
  $("#records-area").innerHTML = html;
  bindGoto($("#records-area"));
  const rd=$("#records-diag");
  if(rd) rd.addEventListener("click", ()=>{ show("practice"); startPractice(null,"diag"); });
}

// ---------- 進度代碼 ----------
const CODE_KEYS = [];
for(const ex of Object.keys(EXAMS))
  for(const s of ["daily","mock_date","wrong","records","exam_date","stats","days","quota","diag"])
    CODE_KEYS.push("eq2_"+ex+"_"+s);
CODE_KEYS.push("eq2_exam");
function exportCode(){
  const data = {};
  for(const k of CODE_KEYS){ const v=localStorage.getItem(k); if(v!==null) data[k]=v; }
  const json = JSON.stringify({v:1, app:"cert-quiz", data:data});
  return "EQ1."+btoa(unescape(encodeURIComponent(json)));
}
function importCode(code){
  code = String(code||"").trim();
  if(!code.startsWith("EQ1.")) throw new Error("格式不對");
  const json = decodeURIComponent(escape(atob(code.slice(4))));
  const obj = JSON.parse(json);
  if(!obj || obj.v!==1 || obj.app!=="cert-quiz" || typeof obj.data!=="object" || !obj.data) throw new Error("格式不對");
  const entries = Object.entries(obj.data);
  if(!entries.length) throw new Error("代碼是空的");
  for(const [k,v] of entries){
    if(!CODE_KEYS.includes(k) || typeof v!=="string") throw new Error("代碼內容不合法");
    if(k.endsWith("_exam_date") || k.endsWith("_mock_date")){
      if(!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error("代碼內容不合法");
    } else if(k==="eq2_exam"){
      if(!EXAMS[v]) throw new Error("代碼內容不合法");
    } else { JSON.parse(v); }
  }
  // 舊代碼沒有 quota：清掉本機舊配題，匯入後依還原的進度重算
  for(const ex of Object.keys(EXAMS))
    if(!entries.some(([k])=>k==="eq2_"+ex+"_quota")) localStorage.removeItem("eq2_"+ex+"_quota");
  for(const [k,v] of entries) localStorage.setItem(k,v);
  exam = localStorage.getItem("eq2_exam");
  if(!EXAMS[exam]) exam="00100";
}

// ---------- 導覽 ----------
let interestViewTracked = false;
function show(view){
  if(view==="pro" && !interestViewTracked){ interestViewTracked = true; track("interest_view"); }
  document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active", v.id==="view-"+view));
  document.querySelectorAll(".chip").forEach(c=>c.classList.toggle("active", c.dataset.view===view));
  window.scrollTo(0,0);
  if(loadedExam!==exam && view!=="home" && view!=="pro"){
    $("#coach").innerHTML = '<p class="body">載入題庫中…</p>'; show("home"); return;
  }
  if(view==="home") renderHome();
  if(view==="wrong") renderWrong();
  if(view==="records") renderRecords();
  if(view==="practice" && !session) renderPracticeHub();
  if(view==="mock" && !mock && localStorage.getItem(K("mock_date"))===today()){
    $("#mock-area").innerHTML = '<h1 class="page-title">今天已經考過了</h1>'
      +'<p class="body">免費每天 1 次，明天再考。先練 5 題。</p>'
      +'<button class="primary" data-goto="practice">先練 5 題</button>'
      +'<button class="secondary" data-goto="records">看成績</button>'
      +'<button class="secondary" data-goto="pro">留 Email，報名＋衝刺排程提醒你</button>';
    bindGoto($("#mock-area"));
  }
  if(view==="mock" && !mock && localStorage.getItem(K("mock_date"))!==today()){
    $("#mock-area").innerHTML = '<h1 class="page-title">模擬考</h1>'
      +'<p class="body">'+esc(EXAMS[exam].name)+'：'
      +(isLevelB() ? (EXAMS[exam].shared?'專業單選 '+(44-(EXAMS[exam].shared.draw||16))+' 題＋複選 20 題＋'+EXAMS[exam].shared.name+' '+(EXAMS[exam].shared.draw||16)+' 題＋共同科目每科 4 題':'專業單選 44 題＋複選 20 題＋共同科目每科 4 題')+'，共 80 題。100 分鐘，單選每題 1 分、複選每題 2 分（全對才給分），60 分及格。'
                   : (EXAMS[exam].shared?'專業 48 題＋'+EXAMS[exam].shared.name+' 16 題＋共同科目每科 4 題':'專業 64 題＋共同科目每科 4 題')+'，共 80 題。100 分鐘，每題 1.25 分，60 分及格。')
      +'免費每天 1 次，按開始就算一次。</p>'
      +'<button class="secondary" id="mock-diag">先做 20 題快速診斷</button>'
      +'<button class="primary" id="mock-start">開始模擬考</button>';
    $("#mock-start").addEventListener("click", startMock);
    $("#mock-diag").addEventListener("click", ()=>{ show("practice"); startPractice(null,"diag"); });
  }
}
function bindGoto(root){
  root.querySelectorAll("[data-goto]").forEach(btn=>{
    btn.addEventListener("click", ()=>show(btn.dataset.goto));
  });
}
document.querySelectorAll(".chip").forEach(c=>c.addEventListener("click", ()=>show(c.dataset.view)));

// ---------- 分類目錄（首頁攤開，點科直接練；2026-12-30 UI 重排） ----------
// 7 組照考生找法：先分領域，丙乙相鄰、乙級帶標籤；組內熱門在前（EXAM_ORDER）。
// 30 科也成立：搜尋（吃別名）＋類別索引過濾，資料驅動不堆按鈕。
let catalogGroup = "全部";
function examTotal(code){
  const e = EXAMS[code];
  if(e.total!=null) return e.total;
  if(e.count!=null) return e.count;
  return 0;
}
function catalogCodes(){
  return EXAM_ORDER.filter(c=>EXAMS[c])
    .concat(Object.keys(EXAMS).filter(c=>!EXAM_ORDER.includes(c)));
}
function renderGroupIndex(){
  const counts = {};
  for(const c of catalogCodes()) counts[EXAMS[c].group]=(counts[EXAMS[c].group]||0)+1;
  const kw = ($("#catalog-search")||{}).value || "";
  $("#group-index").innerHTML = ["全部"].concat(GROUP_ORDER).map(g=>
    '<button class="group-tab'+(catalogGroup===g&&!kw.trim()?" active":"")+'" data-group="'+esc(g)+'">'
    +esc(g)+' <small>'+(g==="全部"?catalogCodes().length:(counts[g]||0))+'</small></button>').join("");
}
function renderCatalog(){
  const el = $("#catalog-rows"); if(!el) return;
  const kw = $("#catalog-search").value.trim();
  const byGroup = {};
  for(const code of catalogCodes()){
    const e = EXAMS[code];
    if(kw){ if(!(e.name.includes(kw) || (e.short||"").includes(kw) || (e.alias||"").includes(kw) || code.includes(kw))) continue; }
    else if(catalogGroup!=="全部" && e.group!==catalogGroup) continue;
    (byGroup[e.group] = byGroup[e.group]||[]).push(code);
  }
  const groups = GROUP_ORDER.filter(g=>byGroup[g]).concat(Object.keys(byGroup).filter(g=>!GROUP_ORDER.includes(g)));
  el.innerHTML = groups.map(g =>
    '<section class="catalog-group" aria-label="'+esc(g)+'"><h3 class="catalog-group-title">'+esc(g)
    +'<span>'+byGroup[g].length+' 科</span></h3>'
    + byGroup[g].map(code => {
        const e = EXAMS[code]; const sel = code===exam;
        return '<button class="catalog-row'+(sel?" selected":"")+'" data-exam="'+esc(code)+'"'
          +(sel?' aria-current="true"':'')+' aria-label="'+esc(e.name)+'，'+examTotal(code).toLocaleString()+' 題，點了開始練 5 題">'
          +'<span class="catalog-name">'+esc(e.name.replace(/丙級$|乙級$|單一級$/,""))
          +(e.level==="b"?' <span class="level-tag">乙級</span>':/單一級$/.test(e.name)?' <span class="level-tag single">單一級</span>':' <span class="level-tag c">丙級</span>')
          +(sel?' <span class="catalog-check">✓ 目前</span>':'')+'</span>'
          +'<span class="catalog-meta">'+examTotal(code).toLocaleString()+' 題 <b>練 5 題 ›</b></span></button>';
      }).join("")+'</section>').join("");
  $("#catalog-empty").hidden = groups.length>0;
  renderGroupIndex();
}

// ---------- 許願投票（面板底部，其他職類考生不白走） ----------
// 候選順序與每日新增職類排程一致；票數來自 /api/wish，GET 只回票數不回 email
const WISH_CANDIDATES = [
  ["汽車修護乙級","汽車修護乙級"],
  ["中餐烹調乙級","中餐烹調乙級"],
  ["烘焙食品乙級","烘焙食品乙級"]
];
let wishVotes = null; // null=尚未載入
const wishVoted = () => load("eq_wish_voted", []);
function renderWish(){
  const voted = wishVoted();
  $("#wish-list").innerHTML = WISH_CANDIDATES.map(([key,label])=>{
    const done = voted.includes(key);
    const n = wishVotes ? (wishVotes[key]||0) : null;
    return '<div class="wish-row"><span class="wish-name">'+esc(label)+'</span>'
      +'<span class="wish-count">'+(n===null?"—":n+" 票")+'</span>'
      +'<button class="wish-btn" data-wish="'+esc(key)+'"'+(done?" disabled":"")+'>'
      +(done?"✓ 已投票":"投票")+'</button></div>';
  }).join("");
}
async function loadWish(){
  try{
    const r = await fetch("/api/wish");
    const d = await r.json();
    if(d && d.ok){ wishVotes = d.votes||{}; renderWish(); }
  }catch(e){ /* 票數載入失敗就維持 —，投票時再試 */ }
}
function wishRank(name){
  if(!wishVotes) return null;
  const mine = wishVotes[name]||0;
  return 1 + Object.values(wishVotes).filter(n=>n>mine).length;
}
async function castWish(name){
  name = String(name||"").trim();
  const msg = $("#wish-msg");
  if(name.length<2 || name.length>30){ msg.textContent="先打上你要考的科名（2 到 30 個字）。"; return; }
  if(wishVoted().includes(name)){
    msg.textContent="「"+name+"」你已經投過了"+(wishVotes?"，目前 "+(wishVotes[name]||0)+" 票。":"。");
    return;
  }
  const email = $("#wish-email").value.trim();
  if(email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){
    msg.textContent="Email 格式不對，改好或清空再投。"; return;
  }
  msg.textContent="送出中…";
  try{
    const r = await fetch("/api/wish",{method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({name:name, email:email})});
    const d = await r.json();
    if(!d || !d.ok) throw new Error("bad response");
    wishVotes = d.votes||{};
    const voted = wishVoted(); voted.push(name); save("eq_wish_voted", voted);
    renderWish();
    const rank = wishRank(name);
    msg.textContent = d.duplicate
      ? "這個 Email 已經投過「"+name+"」了，目前 "+d.count+" 票。"
      : "收到了。「"+name+"」目前 "+d.count+" 票"+(rank?"，排第 "+rank+" 名":"")+"。"
        +(email?"上線時寄信通知你。":"");
  }catch(e){
    msg.textContent="剛剛沒送出去，等一下再試一次。";
  }
}
$("#wish-list").addEventListener("click", ev=>{
  const btn = ev.target.closest("[data-wish]");
  if(btn && !btn.disabled) castWish(btn.dataset.wish);
});
$("#wish-other-btn").addEventListener("click", ()=>{
  castWish($("#wish-other-name").value);
});
async function switchExam(code, start){
  if(!EXAMS[code]) return;
  if(code===exam){
    if(start){ show("practice"); startPractice(); } else show("home");
    return;
  }
  exam = code; localStorage.setItem("eq2_exam", exam);
  session=null; mock=null; clearInterval(mockTimer);
  $("#coach").innerHTML = '<p class="body">載入題庫中…</p>';
  show("home");
  try{ await loadExamBank(exam); }catch(e){ $("#coach").innerHTML='<p class="body">題庫載入失敗，檢查網路後重新整理。</p>'; return; }
  renderHome();
  if(start){ show("practice"); startPractice(); }
}
$("#catalog-search").addEventListener("input", renderCatalog);
$("#group-index").addEventListener("click", ev=>{
  const b = ev.target.closest("[data-group]"); if(!b) return;
  catalogGroup = b.dataset.group; $("#catalog-search").value=""; renderCatalog();
});
$("#catalog-rows").addEventListener("click", ev=>{
  const row = ev.target.closest(".catalog-row");
  if(row) switchExam(row.dataset.exam, true);
});
renderWish();
document.querySelector(".wish-fold").addEventListener("toggle", ev=>{ if(ev.target.open) loadWish(); });
bindGoto(document);
$("#go-practice").addEventListener("click", ()=>{ show("practice"); startPractice(); });
const goMain=$("#go-practice-main");
if(goMain) goMain.addEventListener("click", ()=>{ show("practice"); startPractice(); });
const goDiag=$("#go-diag");
if(goDiag) goDiag.addEventListener("click", ()=>{ show("practice"); startPractice(null,"diag"); });
$("#go-mock").addEventListener("click", ()=>show("mock"));

$("#exam-date-save").addEventListener("click", ()=>{
  const v = $("#exam-date").value;
  if(!v){ $("#exam-date-msg").textContent="先選一個日期，再按設定。"; return; }
  localStorage.setItem(K("exam_date"), v);
  renderHome();
  $("#exam-date-msg").textContent = "好，考試 "+v+"，每天題數分好了。";
});
$("#exam-date-clear").addEventListener("click", ()=>{
  localStorage.removeItem(K("exam_date")); renderHome();
  $("#exam-date-msg").textContent = "已清除，每天先練 20 題。";
});

$("#export-code").addEventListener("click", ()=>{
  $("#progress-code").value = exportCode();
  $("#code-msg").textContent = "代碼好了，複製存好。";
});
$("#copy-code").addEventListener("click", async ()=>{
  const v = $("#progress-code").value.trim();
  if(!v){ $("#code-msg").textContent="先產生代碼，或貼上代碼再複製。"; return; }
  try{ await navigator.clipboard.writeText(v); $("#code-msg").textContent="已複製。"; }
  catch(e){ $("#progress-code").select(); $("#code-msg").textContent="複製沒成功，長按代碼自己複製。"; }
});
$("#import-code").addEventListener("click", async ()=>{
  try{
    importCode($("#progress-code").value);
    session=null; mock=null;
    $("#code-msg").textContent="進度回來了。";
    await loadExamBank(exam);
    show("home");
  }catch(e){
    $("#code-msg").textContent="代碼不完整，沒有動你現在的進度。整串複製再試。";
  }
});

$("#interest-form").addEventListener("submit", ev=>{
  ev.preventDefault();
  const email = $("#interest-email").value.trim();
  if(!email) return;
  const list = load("eq_interest",[]);
  if(!list.some(x=>x.email===email)){ list.push({email:email, date:today()}); save("eq_interest",list); }
  track("interest", {email:email});
  $("#interest-msg").textContent = "登記好了。1/4 報名開始前提醒你，衝刺排程好了也通知你。";
});

// 首頁氛圍短片：捲到才播、離開就停；減少動態效果的人只看 poster 靜圖
(function(){
  const v=document.getElementById("ambience-video");
  if(!v || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if(!("IntersectionObserver" in window)) return;
  new IntersectionObserver(es=>{
    es.forEach(e=>{ if(e.isIntersecting){ v.play().catch(()=>{}); } else { v.pause(); } });
  },{threshold:0.35}).observe(v);
})();

// 離線：service worker 快取殼＋已載題庫（HTML network-first，新版不卡舊快取）
if("serviceWorker" in navigator){
  navigator.serviceWorker.register("/sw.js").catch(()=>{});
}
(async function init(){
  $("#coach").innerHTML = '<p class="body">載入題庫中…</p>';
  try{ await loadExamBank(exam); }
  catch(e){ $("#coach").innerHTML='<p class="body">題庫載入失敗，檢查網路後重新整理。</p>'; return; }
  renderHome();
  const params = new URLSearchParams(location.search);
  const deepChapter = params.get("chapter");
  if(deepChapter){
    const hit = bank().find(q=>q.section===deepChapter)
      || bank().find(q=>q.subject+"|"+q.section===deepChapter);
    if(hit){ show("practice"); startPractice(hit.subject+"|"+hit.section); return; }
  }
  const start = params.get("start");
  if(start==="practice"){ show("practice"); startPractice(); }
  else if(start==="diag"){ show("practice"); startPractice(null,"diag"); }
  else if(start==="wrong"){ show("practice"); startPractice(null,"wrong"); } // 沒錯題時 startPractice 會改顯示空錯題本
  else if(start==="pro"){ show("pro"); }
})();
})();
