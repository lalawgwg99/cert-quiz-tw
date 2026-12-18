(function(){
"use strict";
const ALL = window.QUESTION_BANK.questions;
// 職類資料驅動：新增職類只要在這裡加一筆（必填 group 類群），選擇面板自動產生；
// 禁止再往首頁加一排職類按鈕（2026-12-14 改版，見 README）。
const EXAMS = {
  "00100": {name:"冷凍空調裝修丙級", short:"冷凍空調", group:"電機電子類", excluded:"有 13 題要看圖或符號，暫時沒收進來（專業 662 題收了 649 題）。"},
  "00700": {name:"室內配線丙級", short:"室內配線", group:"電機電子類", excluded:"有 55 題要看圖或符號，暫時沒收進來（專業 617 題收了 562 題，大多是電工符號圖）。"},
  "07602": {name:"中餐烹調-葷食丙級", short:"中餐-葷食", group:"餐飲食品類", shared:{key:"food",name:"食品安全衛生及營養",count:306}, excluded:"專業 644 題收了 643 題（1 題題目有問題沒收）。先提醒你：葷食專業題庫目前是舊版副本，116 年新版還在核對，題數可能和最新公告差一點。"},
  "07601": {name:"中餐烹調-素食丙級", short:"中餐-素食", group:"餐飲食品類", shared:{key:"food",name:"食品安全衛生及營養",count:306}, excluded:"專業 507 題收了 505 題（官方刪掉的 2 題沒收）。這份題庫副本沒有封面，版次還在核對。"},
  "01000": {name:"電器修護丙級", short:"電器修護", group:"電機電子類", excluded:"有 26 題要看圖或符號，暫時沒收進來（專業 603 題收了 577 題，大多在識圖那一章）。這份題庫副本沒有封面，版次還在核對。"},
  "11800": {name:"電腦軟體應用丙級", short:"電腦軟體應用", group:"資訊類", shared:{key:"info",name:"資訊相關職類共用工作項目",count:106}, excluded:"專業 748 題全收。資訊共用工作項目 120 題收了 106 題，14 題要看流程圖或程式片段圖，暫時沒收進來。"},
  "07700": {name:"烘焙食品丙級", short:"烘焙食品", group:"餐飲食品類", shared:{key:"food",name:"食品安全衛生及營養",count:306}, excluded:"麵包、西點蛋糕、餅乾三項共用這一份學科題庫。有 1 題選項是圖，暫時沒收進來（專業 513 題收了 512 題）。這份題庫副本沒有封面，版次還在核對。"},
  "10000": {name:"美容丙級", short:"美容", group:"美容美髮類", shared:{key:"beauty",name:"美容美髮相關職類安全衛生共同科目",count:299}, excluded:"專業 361 題收了 359 題、美容美髮安全衛生共同科目 300 題收了 299 題（各有空格在句首的題型暫時沒收）。這兩份題庫副本沒有封面，版次還在核對。"}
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
function wrongMap(){ return load(K("wrong"),{}); }
function statsMap(){ return load(K("stats"),{}); }
function markPracticedDay(){
  const days = load(K("days"),[]);
  if(!days.includes(today())){ days.push(today()); save(K("days"),days); }
}
function streak(){
  const days = new Set(load(K("days"),[]));
  let n=0; const d=new Date();
  if(!days.has(fmtDate(d))) d.setDate(d.getDate()-1);
  while(days.has(fmtDate(d))){ n++; d.setDate(d.getDate()-1); }
  return n;
}
function recordAnswer(q, ok){
  const st = statsMap(); const s = st[q.id]||{seen:0,correct:0};
  s.seen++; if(ok) s.correct++; st[q.id]=s; save(K("stats"),st);
  const w = wrongMap();
  if(ok){ if(w[q.id]){ w[q.id].streak=(w[q.id].streak||0)+1; if(w[q.id].streak>=2) delete w[q.id]; else w[q.id].last=today(); } }
  else { w[q.id]={count:((w[q.id]||{}).count||0)+1, streak:0, last:today()}; }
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
  if(!recs.length) return null;
  const last3 = recs.slice(-3);
  const avg = last3.reduce((s,r)=>s+r.score,0)/last3.length;
  const cov = coverage().ratio;
  const est = Math.round(avg*(0.7+0.3*cov)*10)/10;
  return {avg:Math.round(avg*10)/10, cov:Math.round(cov*100), est:est, n:last3.length};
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
  take(shuffle(Object.keys(w).map(id=>byId[id]).filter(Boolean)));
  const weakKeys = new Set(weakSections().filter(g=>g.acc<0.7).map(g=>g.key));
  if(weakKeys.size) take(shuffle(b.filter(q=>weakKeys.has(q.subject+"|"+q.section) && !(st[q.id]&&st[q.id].correct>0))));
  take(shuffle(b.filter(q=>!st[q.id])));
  take(shuffle(b));
  return picked;
}

// ---------- 首頁 ----------
function renderHome(){
  const e = EXAMS[exam]; const b = bank();
  $("#home-kicker").textContent = e.name;
  $("#total-count").textContent = b.length.toLocaleString();
  $("#total-note").textContent = "題可以練（專業 "+proBank().length.toLocaleString()+(EXAMS[exam].shared?"＋"+EXAMS[exam].shared.name+" "+EXAMS[exam].shared.count:"")+"＋共同 396）";
  $("#excluded-note").textContent = e.excluded+"共同科目也有 4 題要看圖，一樣先沒收。";
  const dc = dailyCount();
  const qinfo = dailyQuota(); const quota = qinfo.quota;
  const rw = remainingWork();
  $("#practice-title").textContent = dc>=quota ? "今日任務已完成" : "今日任務 "+quota+" 題";
  $("#practice-status").textContent = dc>=quota ? "今天練完了，明天再來。想多練就去考模擬考"
    : "已練 "+dc+"/"+quota+" 題，錯過的先練";
  $("#mock-status").textContent = localStorage.getItem(K("mock_date"))===today()
    ? "今天已考過，明天可再考" : "80 題，每題 1.25 分，60 分及格，今天可以考";
  const wn = Object.keys(wrongMap()).length;
  $("#wrong-status").textContent = wn ? "目前 "+wn+" 題待複習" : "答錯的題會自己收進來";
  $("#wrong-exam-note").textContent = e.name+"・同一題連續答對 2 次，就會從錯題本移出去，表示你會了";

  // 教練區：倒數 / 今日任務 / 及格預估 / 連續天數
  const cd = countdown(); const est = estimate(); const st = streak();
  const practicedToday = load(K("days"),[]).includes(today());
  let coach = "";
  const remainNote = '還有 '+rw.unseen.toLocaleString()+' 題沒練過'+(rw.wrong?'，加上 '+rw.wrong+' 題錯題等你複習':'')+'。';
  if(cd===null){
    coach += '<div class="coach-main"><span class="coach-num">'+Math.min(dc,quota)+'<small>/'+quota+'</small></span>'
      +'<div><strong>今天練 '+quota+' 題就好</strong><p>還沒填考試日期也沒關係。填了之後，會依剩下的天數把題目分好，考前剛好刷完一輪。'+remainNote+'</p></div></div>';
  } else if(cd<=0){
    coach += '<div class="coach-main"><span class="coach-num">'+Math.min(dc,quota)+'<small>/'+quota+'</small></span>'
      +'<div><strong>'+(cd===0?'今天考試，加油':'考試日期過了')+'</strong><p>今天練 '+quota+' 題，已練 '+Math.min(dc,quota)+'/'+quota+'。'+remainNote
      +'考完了的話，把新的考試日期填進來就好。</p></div></div>';
  } else {
    coach += '<div class="coach-main"><span class="coach-num">'+cd+'<small>天</small></span>'
      +'<div><strong>距離考試還有</strong><p>剩 '+cd+' 天，每天 '+quota+' 題'
      +(qinfo.capped?'，老實說有點趕，可能刷不完一輪。先把錯題和弱的章節練熟，比較實際。':'，照這個速度，刷得完。')
      +'今天已練 '+Math.min(dc,quota)+'/'+quota+(dc>=quota?'，今天的份量完成了。':'，練完今天的就好，不用多。')+remainNote
      +'</p></div></div>';
  }
  coach += '<div class="coach-sub">';
  if(est){
    coach += '<p>及格預估 <strong>'+est.est+' 分</strong>'
      +(est.est>=60 ? '，已經在 60 分及格線上面了，穩住就好。' : '，離 60 分及格還差 '+(Math.round((60-est.est)*10)/10)+' 分，再練幾天就追得上。')
      +'<br><small>這個數字是拿你最近 '+est.n+' 次模擬考平均 '+est.avg+' 分，再看你題庫練過幾成（'+est.cov+'%）推算的。只是參考，不保證通過。</small></p>';
  } else {
    coach += '<p>想知道你現在大概考幾分嗎？先考一次模擬考，我們就幫你估離 60 分及格還差多少。</p>';
  }
  coach += '<p>你已經連續練了 <strong>'+st+' 天</strong>'+(practicedToday?'，今天也練過了，很好。':'，今天還沒練，練完今天的份量就好。')+'</p></div>';
  $("#coach").innerHTML = coach;
  $("#exam-date").value = examDate();

  // 弱點清單
  const weak = weakSections();
  $("#weak-list").innerHTML = weak.length
    ? weak.map(g=>'<div class="weak-row"><span><strong>'+esc(g.section)+'</strong><small>'+esc(g.subject)+'・答了 '+g.seen+' 次，答對率 '+Math.round(g.acc*100)+'%</small></span>'
        +'<button class="secondary inline" data-section="'+esc(g.key)+'">就練這章</button></div>').join("")
    : '<p class="note">還看不出你哪一章比較弱。每一章至少答 5 次之後，這裡會把最弱的幾章列出來。</p>';
  document.querySelectorAll("#weak-list [data-section]").forEach(btn=>{
    btn.addEventListener("click", ()=>{ show("practice"); startPractice(btn.dataset.section); });
  });

  // 題庫範圍
  const counts = {};
  for(const q of b){ const key=q.section; counts[key]=(counts[key]||0)+1; }
  const maxCount = Math.max(...Object.values(counts));
  $("#section-list").innerHTML = Object.keys(counts)
    .map(k=>'<div class="bar-row" data-count="'+counts[k]+'"><span>'+esc(k)+'</span><b>'+counts[k]+' 題</b>'
      +'<i class="bar-track" aria-hidden="true"><i class="bar-fill'+(counts[k]===maxCount?' bar-max':'')
      +'" style="width:'+Math.round(counts[k]/maxCount*100)+'%"></i></i></div>').join("");
}

// ---------- 練習 ----------
let session = null;
function startPractice(sectionKey){
  const dc = dailyCount();
  const quota = dailyQuota().quota;
  const area = $("#practice-area");
  if(dc>=quota){
    area.innerHTML = '<h1 class="page-title">今天的份量練完了</h1>'
      +'<p class="body">今天的 '+quota+' 題都練完了，不用再多練。明天會依剩下的天數重新分好。想再練的話，去考一次模擬考看看自己幾分。</p>'
      +'<button class="primary" data-goto="mock">去模擬考</button>'
      +'<button class="secondary" data-goto="pro">Pro 無限刷題 NT$149／30 天</button>';
    bindGoto(area); return;
  }
  let qs;
  if(sectionKey){
    const pool = bank().filter(q=>q.subject+"|"+q.section===sectionKey);
    const st = statsMap(); const w = wrongMap();
    qs = shuffle(pool.filter(q=>w[q.id])).concat(shuffle(pool.filter(q=>!w[q.id] && !st[q.id])), shuffle(pool));
    const seenIds=new Set(); qs = qs.filter(q=>!seenIds.has(q.id) && seenIds.add(q.id)).slice(0, Math.min(quota-dc, pool.length));
  } else {
    qs = dailyTaskQuestions(quota-dc);
  }
  session = {qs:qs, i:0, right:0, section:sectionKey||null};
  renderPracticeQ();
}
function renderPracticeQ(){
  const area = $("#practice-area");
  if(!session || session.i>=session.qs.length){
    const right = session?session.right:0, total = session?session.qs.length:0;
    area.innerHTML = '<h1 class="page-title">練完了，辛苦了</h1>'
      +'<div class="bigstat"><span>'+right+'<small>/'+total+'</small></span><small>題答對。答錯的已經收進錯題本，明天會再出現</small></div>'
      +'<button class="primary" data-goto="home">回首頁看進度</button>'
      +'<button class="secondary" data-goto="wrong">看錯題本</button>';
    bindGoto(area); track("practice_done"); session=null; return;
  }
  const q = session.qs[session.i];
  const dc = dailyCount();
  area.innerHTML =
    '<p class="kicker">'+esc(EXAMS[exam].name)+'・'+(session.section?"章節練習":"今日任務")+'</p>'
    +'<div class="progress"><span style="width:'+(session.i/session.qs.length*100)+'%"></span></div>'
    +'<p class="note">第 '+(session.i+1)+'／'+session.qs.length+' 題（今日已練 '+dc+'/'+dailyQuota().quota+'）・'+esc(q.subject)+'・'+esc(q.section)+'</p>'
    +'<h2 class="stem">'+esc(q.stem)+'</h2>'
    +'<div class="options">'+q.options.map((o,idx)=>
      '<button class="option" data-idx="'+(idx+1)+'"><b>'+(idx+1)+'</b><span>'+esc(o)+'</span></button>').join("")
    +'</div><div id="feedback"></div>';
  area.querySelectorAll(".option").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      const pick = Number(btn.dataset.idx); const ok = pick===q.answer;
      if(ok) session.right++;
      recordAnswer(q, ok); bumpDaily();
      area.querySelectorAll(".option").forEach(b=>{
        b.disabled = true;
        if(Number(b.dataset.idx)===q.answer) b.classList.add("correct");
        else if(b===btn) b.classList.add("wrong-pick");
      });
      $("#feedback").innerHTML = '<p class="verdict '+(ok?"ok":"no")+'">'+(ok?"答對了":"這題答錯了，正確答案是 "+q.answer+"。沒關係，它會進錯題本，之後再練一次")+'</p>'
        +explSlot(q)
        +'<button class="primary" id="next-q">'+(session.i+1>=session.qs.length?"看結果":"下一題")+'</button>';
      fillExpl($("#feedback"));
      $("#next-q").addEventListener("click", ()=>{ session.i++; renderPracticeQ(); });
    });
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
      +'<p class="body">免費版一科每天考 1 次，明天再來考。剛剛的成績在「成績」頁看得到。</p>'
      +'<button class="primary" data-goto="records">看成績</button>'
      +'<button class="secondary" data-goto="pro">Pro 模擬考不限次</button>';
    bindGoto(area); return;
  }
  const shared = EXAMS[exam].shared;
  const qs = shuffle(proBank()).slice(0, shared?48:64)
    .concat(shared ? shuffle(ALL.filter(q=>q.exam===shared.key)).slice(0,16) : [])
    .concat(...["90006","90007","90008","90009"].map(c=>shuffle(commonBank(c)).slice(0,4)));
  mock = {qs:shuffle(qs), answers:{}, i:0, deadline:Date.now()+100*60*1000};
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
  const answered = Object.keys(mock.answers).length;
  area.innerHTML =
    '<p class="kicker">'+esc(EXAMS[exam].name)+'・模擬考</p>'
    +'<div class="progress"><span style="width:'+(answered/mock.qs.length*100)+'%"></span></div>'
    +'<p class="note">第 '+(mock.i+1)+'／80 題・已作答 '+answered+' 題・<span id="mock-clock"></span></p>'
    +'<h2 class="stem">'+esc(q.stem)+'</h2>'
    +'<div class="options">'+q.options.map((o,idx)=>
      '<button class="option'+(mock.answers[q.id]===idx+1?" picked":"")+'" data-idx="'+(idx+1)+'"><b>'+(idx+1)+'</b><span>'+esc(o)+'</span></button>').join("")
    +'</div>'
    +'<div class="mock-nav">'
    +'<button class="secondary inline" id="mock-prev"'+(mock.i===0?" disabled":"")+'>上一題</button>'
    +(mock.i<79 ? '<button class="secondary inline" id="mock-next">下一題</button>'
                : '<button class="primary inline" id="mock-submit">交卷</button>')
    +'</div>'
    +(mock.i<79 ? '<button class="secondary" id="mock-submit2">提前交卷</button>' : '');
  area.querySelectorAll(".option").forEach(btn=>{
    btn.addEventListener("click", ()=>{ mock.answers[q.id]=Number(btn.dataset.idx); renderMockQ(); });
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
  let right=0; const wrongQs=[];
  for(const q of mock.qs){
    const ok = mock.answers[q.id]===q.answer;
    if(ok) right++; else wrongQs.push(q);
    recordAnswer(q, ok);
  }
  const score = Math.round(right*1.25*100)/100;
  const recs = load(K("records"),[]);
  recs.push({date:today(), score:score, right:right, total:80});
  save(K("records"), recs);
  track("mock_done");
  const est = estimate();
  $("#mock-area").innerHTML =
    '<h1 class="page-title">模擬考結果</h1>'
    +'<div class="bigstat"><span>'+score+'<small>分</small></span><small>答對 '+right+'／80 題，'+(score>=60?"及格了":"還沒到 60 分，差 "+(Math.round((60-score)*100)/100)+" 分")+'</small></div>'
    +scoreBar(score, "這次模擬考分數")
    +(est?'<p class="body">及格預估 '+est.est+' 分：這是拿你最近 '+est.n+' 次模擬考平均 '+est.avg+' 分，再看你題庫練過幾成（'+est.cov+'%）推算的。只是參考，不保證通過。</p>':'')
    +'<h2>這次答錯的題（已經收進錯題本）</h2>'
    +(wrongQs.length ? wrongQs.map(q=>'<div class="wrong-item"><p><strong>'+esc(q.stem)+'</strong></p><p class="note">正確答案 '+q.answer+'：'+esc(q.options[q.answer-1])+'・'+esc(q.subject)+'・'+esc(q.section)+'</p>'+explSlot(q)+'</div>').join("")
                      : '<p class="body">全對，一題都沒錯，太強了。</p>')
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
  $("#wrong-area").innerHTML = items.length
    ? items.map(({q,info})=>'<div class="wrong-item"><p><strong>'+esc(q.stem)+'</strong></p>'
        +'<p class="note">正確答案 '+q.answer+'：'+esc(q.options[q.answer-1])+'</p>'
        +'<p class="note">'+esc(q.subject)+'・'+esc(q.section)+'・答錯 '+info.count+' 次</p>'+explSlot(q)+'</div>').join("")
    : '<p class="body">錯題本是空的，很好。去練今天的任務，答錯的題會自己收進來。</p>'
      +'<button class="primary" data-goto="practice">開始今日任務</button>';
  bindGoto($("#wrong-area"));
  fillExpl($("#wrong-area"));
}
function renderRecords(){
  const recs = load(K("records"),[]); const est = estimate(); const cov = coverage();
  let html = '<p class="note">'+esc(EXAMS[exam].name)+'・你連續練了 '+streak()+' 天・整個題庫你練過 '+cov.seen+'/'+cov.total+' 題（'+Math.round(cov.ratio*100)+'%）</p>';
  if(est) html += '<div class="bigstat"><span>'+est.est+'<small>分</small></span><small>及格預估：拿你最近 '+est.n+' 次模擬考平均 '+est.avg+' 分推算的，只是參考，不保證通過</small></div>' + scoreBar(est.est, "及格預估");
  html += recs.length
    ? '<div class="rows">'+recs.slice().reverse().map(r=>'<div class="row static"><span class="row-main"><strong>'+r.score+' 分</strong><small>'+r.date+'・答對 '+r.right+'/'+r.total+'</small></span><span class="'+(r.score>=60?"pass":"fail")+'">'+(r.score>=60?"及格":"未及格")+'</span></div>').join("")+'</div>'
    : '<p class="body">還沒有成績。先考一次 80 題模擬考，這裡就會記下你的分數，還會幫你估離及格還差多少。</p><button class="primary" data-goto="mock">去考模擬考</button>';
  $("#records-area").innerHTML = html;
  bindGoto($("#records-area"));
}

// ---------- 進度代碼 ----------
const CODE_KEYS = [];
for(const ex of Object.keys(EXAMS))
  for(const s of ["daily","mock_date","wrong","records","exam_date","stats","days","quota"])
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
function show(view){
  document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active", v.id==="view-"+view));
  document.querySelectorAll(".chip").forEach(c=>c.classList.toggle("active", c.dataset.view===view));
  window.scrollTo(0,0);
  if(view==="home") renderHome();
  if(view==="wrong") renderWrong();
  if(view==="records") renderRecords();
  if(view==="practice" && !session) startPractice();
  if(view==="mock" && !mock && localStorage.getItem(K("mock_date"))===today()){
    $("#mock-area").innerHTML = '<h1 class="page-title">今天已經考過了</h1>'
      +'<p class="body">免費版一科每天考 1 次，明天再來考。剛剛的成績在「成績」頁看得到。</p>'
      +'<button class="primary" data-goto="records">看成績</button>'
      +'<button class="secondary" data-goto="pro">Pro 模擬考不限次</button>';
    bindGoto($("#mock-area"));
  }
  if(view==="mock" && !mock && localStorage.getItem(K("mock_date"))!==today()){
    $("#mock-area").innerHTML = '<h1 class="page-title">模擬考，照正式考試考一次</h1>'
      +'<p class="body">'+esc(EXAMS[exam].name)+'學科：'+(EXAMS[exam].shared?'專業 48 題（你這一科的題）＋'+EXAMS[exam].shared.name+' 16 題＋共同科目每科 4 題':'專業 64 題（你這一科的題）＋共同科目每科 4 題')+'，一共 80 題。給你 100 分鐘，每題 1.25 分，60 分及格。共同科目就是每一科都要考的那幾科。免費版一科每天考 1 次，按下開始就算一次，準備好再按。</p>'
      +'<button class="primary" id="mock-start">開始模擬考</button>';
    $("#mock-start").addEventListener("click", startMock);
  }
}
function bindGoto(root){
  root.querySelectorAll("[data-goto]").forEach(btn=>{
    btn.addEventListener("click", ()=>show(btn.dataset.goto));
  });
}
document.querySelectorAll(".chip").forEach(c=>c.addEventListener("click", ()=>show(c.dataset.view)));

// ---------- 職類選擇面板（搜尋＋類群分組，資料驅動，可擴充 30+ 種） ----------
function examTotal(code){
  const e = EXAMS[code];
  if(e.count!=null) return e.count;
  let n = 0;
  for(const q of ALL)
    if(q.exam===code || q.exam==="common" || (e.shared && q.exam===e.shared.key)) n++;
  return n;
}
function renderPicker(){
  const kw = $("#picker-search").value.trim();
  const groups = []; const byGroup = {};
  for(const code of Object.keys(EXAMS)){
    const e = EXAMS[code];
    if(kw && !(e.name.includes(kw) || (e.short||"").includes(kw) || (e.group||"").includes(kw))) continue;
    const g = e.group || "其他類";
    if(!byGroup[g]){ byGroup[g]=[]; groups.push(g); }
    byGroup[g].push(code);
  }
  $("#picker-rows").innerHTML = groups.map(g =>
    '<h3 class="picker-group">'+esc(g)+'</h3>'
    + byGroup[g].map(code => {
        const e = EXAMS[code]; const sel = code===exam;
        return '<button class="picker-row'+(sel?" selected":"")+'" data-exam="'+esc(code)+'"'
          +(sel?' aria-current="true"':'')+'>'
          +'<span class="picker-name">'+esc(e.name)+'</span>'
          +'<span class="picker-meta">'+examTotal(code).toLocaleString()+' 題'
          +(sel?' <span class="picker-check">✓ 目前職類</span>':'')+'</span></button>';
      }).join("")
  ).join("");
  $("#picker-empty").hidden = groups.length>0;
}
function openPicker(){
  $("#picker-search").value = "";
  renderPicker();
  renderWish();
  loadWish();
  $("#exam-picker").hidden = false;
  document.body.classList.add("picker-open");
  $("#picker-list").scrollTop = 0;
  $("#picker-search").focus();
}

// ---------- 許願投票（面板底部，其他職類考生不白走） ----------
// 候選順序與每日新增職類排程一致；票數來自 /api/wish，GET 只回票數不回 email
const WISH_CANDIDATES = [
  ["工業配線","工業配線丙級"],["自來水管配管","自來水管配管丙級"],
  ["汽車修護","汽車修護丙級"],["機車修護","機器腳踏車修護丙級"],
  ["堆高機","堆高機操作單一級"],["照顧服務員","照顧服務員單一級"]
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
    msg.textContent="Email 看起來少了什麼，改好再投；不想留就清空，一樣能投票。"; return;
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
function closePicker(){
  $("#exam-picker").hidden = true;
  document.body.classList.remove("picker-open");
}
function switchExam(code){
  closePicker();
  if(code===exam || !EXAMS[code]){ show("home"); return; }
  exam = code; localStorage.setItem("eq2_exam", exam);
  session=null; mock=null; clearInterval(mockTimer);
  show("home");
}
$("#exam-current").addEventListener("click", openPicker);
$("#picker-close").addEventListener("click", closePicker);
$("#picker-backdrop").addEventListener("click", closePicker);
$("#picker-search").addEventListener("input", renderPicker);
$("#picker-list").addEventListener("click", ev=>{
  const row = ev.target.closest(".picker-row");
  if(row) switchExam(row.dataset.exam);
});
document.addEventListener("keydown", ev=>{
  if(ev.key==="Escape" && !$("#exam-picker").hidden) closePicker();
});
bindGoto(document);
$("#go-practice").addEventListener("click", ()=>show("practice"));
$("#go-mock").addEventListener("click", ()=>show("mock"));

$("#exam-date-save").addEventListener("click", ()=>{
  const v = $("#exam-date").value;
  if(!v){ $("#exam-date-msg").textContent="先選一個日期，再按設定。"; return; }
  localStorage.setItem(K("exam_date"), v);
  renderHome();
  $("#exam-date-msg").textContent = "好，"+EXAMS[exam].name+"考試是 "+v+"，每天的題數幫你分好了。";
});
$("#exam-date-clear").addEventListener("click", ()=>{
  localStorage.removeItem(K("exam_date")); renderHome();
  $("#exam-date-msg").textContent = "考試日期清掉了，每天先練 20 題。";
});

$("#export-code").addEventListener("click", ()=>{
  $("#progress-code").value = exportCode();
  $("#code-msg").textContent = "代碼好了。複製起來存好，到新手機貼上就能把進度帶過去。";
});
$("#copy-code").addEventListener("click", async ()=>{
  const v = $("#progress-code").value.trim();
  if(!v){ $("#code-msg").textContent="先按「產生進度代碼」，或把代碼貼進來再複製。"; return; }
  try{ await navigator.clipboard.writeText(v); $("#code-msg").textContent="已複製。"; }
  catch(e){ $("#progress-code").select(); $("#code-msg").textContent="自動複製沒成功，長按代碼自己複製一下。"; }
});
$("#import-code").addEventListener("click", ()=>{
  try{
    importCode($("#progress-code").value);
    session=null; mock=null;
    $("#code-msg").textContent="好了，你的進度都回來了。";
    show("home");
  }catch(e){
    $("#code-msg").textContent="這串代碼看起來不完整，所以沒有動你現在的進度。確認整串都有複製到，再試一次。";
  }
});

$("#interest-form").addEventListener("submit", ev=>{
  ev.preventDefault();
  const email = $("#interest-email").value.trim();
  if(!email) return;
  const list = load("eq_interest",[]);
  if(!list.some(x=>x.email===email)){ list.push({email:email, date:today()}); save("eq_interest",list); }
  track("interest", {email:email});
  $("#interest-msg").textContent = "登記好了。Pro 開賣時會寄信通知你，現在先免費練就好。";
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

renderHome();
})();
