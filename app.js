(function(){
"use strict";
const ALL = window.QUESTION_BANK.questions;
// 職類資料驅動：新增職類只要在這裡加一筆（必填 group 類群），選擇面板自動產生；
// 禁止再往首頁加一排職類按鈕（2026-12-14 改版，見 README）。
const EXAMS = {
  "00100": {name:"冷凍空調裝修丙級", short:"冷凍空調", group:"電機電子類", excluded:"含圖／符號題 13 題暫未收錄（專業 662 題中收錄 649 題）。"},
  "00700": {name:"室內配線丙級", short:"室內配線", group:"電機電子類", excluded:"含圖／符號題 55 題暫未收錄（專業 617 題中收錄 562 題，多為電工符號圖題）。"},
  "07602": {name:"中餐烹調-葷食丙級", short:"中餐-葷食", group:"餐飲食品類", cooking:true, excluded:"專業 644 題中收錄 643 題（1 題格式異常未收）。專業題庫目前為公開鏡像的舊版副本，116 年版核對中，題數可能與最新公告略有差異。"},
  "07601": {name:"中餐烹調-素食丙級", short:"中餐-素食", group:"餐飲食品類", cooking:true, excluded:"專業 507 題中收錄 505 題（官方刪除題 2 題未收）。專業題庫副本無封面，版次核對中。"},
  "01000": {name:"電器修護丙級", short:"電器修護", group:"電機電子類", excluded:"含圖／符號題 26 題暫未收錄（專業 603 題中收錄 577 題，多為識圖章符號圖題）。專業題庫副本無封面，版次核對中。"}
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
const bank = () => ALL.filter(q => q.exam===exam || q.exam==="common" || (EXAMS[exam].cooking && q.exam==="food"));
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
  $("#total-note").textContent = "題可練（專業 "+proBank().length.toLocaleString()+(EXAMS[exam].cooking?"＋食品安全衛生及營養 306":"")+"＋共同 396）";
  $("#excluded-note").textContent = e.excluded+"共同科目含圖題 4 題亦未收錄。";
  const dc = dailyCount();
  const qinfo = dailyQuota(); const quota = qinfo.quota;
  const rw = remainingWork();
  $("#practice-title").textContent = dc>=quota ? "今日任務已完成" : "今日任務 "+quota+" 題";
  $("#practice-status").textContent = dc>=quota ? "今天已練滿，明天再來（或去考模擬考）"
    : "已練 "+dc+"/"+quota+"，錯題優先、弱章節加權";
  $("#mock-status").textContent = localStorage.getItem(K("mock_date"))===today()
    ? "今天已考過，明天可再考" : "每題 1.25 分，60 分及格，今天可考";
  const wn = Object.keys(wrongMap()).length;
  $("#wrong-status").textContent = wn ? "目前 "+wn+" 題待複習" : "答錯的題自動收進來";
  $("#wrong-exam-note").textContent = e.name+"・連續答對 2 次自動移出";

  // 教練區：倒數 / 今日任務 / 及格預估 / 連續天數
  const cd = countdown(); const est = estimate(); const st = streak();
  const practicedToday = load(K("days"),[]).includes(today());
  let coach = "";
  const remainNote = '還剩 '+rw.unseen.toLocaleString()+' 題未練'+(rw.wrong?'、'+rw.wrong+' 題錯題待複習':'')+'。';
  if(cd===null){
    coach += '<div class="coach-main"><span class="coach-num">'+Math.min(dc,quota)+'<small>/'+quota+'</small></span>'
      +'<div><strong>今日任務 '+quota+' 題</strong><p>設定考試日期後，每天依剩餘天數自動配題，考前刷完一輪。'+remainNote+'</p></div></div>';
  } else if(cd<=0){
    coach += '<div class="coach-main"><span class="coach-num">'+Math.min(dc,quota)+'<small>/'+quota+'</small></span>'
      +'<div><strong>'+(cd===0?'今天考試':'考試日期已過')+'</strong><p>今日任務 '+quota+' 題，已練 '+Math.min(dc,quota)+'/'+quota+'。'+remainNote
      +'考完了可以重新設定新的考試日期。</p></div></div>';
  } else {
    coach += '<div class="coach-main"><span class="coach-num">'+cd+'<small>天</small></span>'
      +'<div><strong>距離考試</strong><p>今日任務 '+quota+' 題，已練 '+Math.min(dc,quota)+'/'+quota
      +(dc>=quota?'，完成。':'，練完今天的量就好。')+remainNote
      +(qinfo.capped?'依目前進度，考前可能刷不完一輪，先練錯題與弱章節。':'照這個量練，考前可以刷完一輪。')
      +'</p></div></div>';
  }
  coach += '<div class="coach-sub">';
  if(est){
    coach += '<p>及格預估 <strong>'+est.est+' 分</strong>（近 '+est.n+' 次模擬考平均 '+est.avg+' 分，題庫覆蓋 '+est.cov+'%）'
      +(est.est>=60 ? '，在及格線以上。' : '，還差 '+(Math.round((60-est.est)*10)/10)+' 分到及格線。')
      +'<br><small>依目前練習估算，不保證通過。</small></p>';
  } else {
    coach += '<p>及格預估：先考一次模擬考，就能估算你離 60 分還差多少。</p>';
  }
  coach += '<p>連續練習 <strong>'+st+' 天</strong>'+(practicedToday?"，今天已練。":"，今天還沒練。")+'</p></div>';
  $("#coach").innerHTML = coach;
  $("#exam-date").value = examDate();

  // 弱點清單
  const weak = weakSections();
  $("#weak-list").innerHTML = weak.length
    ? weak.map(g=>'<div class="weak-row"><span><strong>'+esc(g.section)+'</strong><small>'+esc(g.subject)+'・答 '+g.seen+' 題次，正確率 '+Math.round(g.acc*100)+'%</small></span>'
        +'<button class="secondary inline" data-section="'+esc(g.key)+'">練這章</button></div>').join("")
    : '<p class="note">每章至少答 5 題次後，這裡會列出正確率最低的章節。</p>';
  document.querySelectorAll("#weak-list [data-section]").forEach(btn=>{
    btn.addEventListener("click", ()=>{ show("practice"); startPractice(btn.dataset.section); });
  });

  // 題庫範圍
  const counts = {};
  for(const q of b){ const key=q.subject+"・"+q.section; counts[key]=(counts[key]||0)+1; }
  $("#section-list").innerHTML = Object.keys(counts)
    .map(k=>'<div><span>'+esc(k)+'</span><b>'+counts[k]+'</b></div>').join("");
}

// ---------- 練習 ----------
let session = null;
function startPractice(sectionKey){
  const dc = dailyCount();
  const quota = dailyQuota().quota;
  const area = $("#practice-area");
  if(dc>=quota){
    area.innerHTML = '<h1 class="page-title">今日任務已完成</h1>'
      +'<p class="body">今天的 '+quota+' 題練滿了。明天依剩餘天數重新配題，或去考一次模擬考。</p>'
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
    area.innerHTML = '<h1 class="page-title">練習完成</h1>'
      +'<div class="bigstat"><span>'+right+'<small>/'+total+'</small></span><small>答對題數，錯題已收進錯題本</small></div>'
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
      $("#feedback").innerHTML = '<p class="verdict '+(ok?"ok":"no")+'">'+(ok?"答對了":"答錯了，正確答案是 "+q.answer)+'</p>'
        +explSlot(q)
        +'<button class="primary" id="next-q">'+(session.i+1>=session.qs.length?"看結果":"下一題")+'</button>';
      fillExpl($("#feedback"));
      $("#next-q").addEventListener("click", ()=>{ session.i++; renderPracticeQ(); });
    });
  });
}

// ---------- 模擬考 ----------
let mock = null, mockTimer = null;
function startMock(){
  const area = $("#mock-area");
  if(localStorage.getItem(K("mock_date"))===today()){
    area.innerHTML = '<h1 class="page-title">今天已考過模擬考</h1>'
      +'<p class="body">免費版每職類每天 1 次，明天可再考。成績在「成績」頁。</p>'
      +'<button class="primary" data-goto="records">看成績</button>'
      +'<button class="secondary" data-goto="pro">Pro 模擬考不限次</button>';
    bindGoto(area); return;
  }
  const cooking = !!EXAMS[exam].cooking;
  const qs = shuffle(proBank()).slice(0, cooking?48:64)
    .concat(cooking ? shuffle(ALL.filter(q=>q.exam==="food")).slice(0,16) : [])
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
    +'<div class="bigstat"><span>'+score+'<small>分</small></span><small>答對 '+right+'／80 題，'+(score>=60?"及格":"未達 60 分及格線")+'</small></div>'
    +(est?'<p class="body">及格預估 '+est.est+' 分（近 '+est.n+' 次模擬考平均 '+est.avg+' 分，題庫覆蓋 '+est.cov+'%）。依目前練習估算，不保證通過。</p>':'')
    +'<h2>錯題（已收進錯題本）</h2>'
    +(wrongQs.length ? wrongQs.map(q=>'<div class="wrong-item"><p><strong>'+esc(q.stem)+'</strong></p><p class="note">正確答案 '+q.answer+'：'+esc(q.options[q.answer-1])+'・'+esc(q.subject)+'・'+esc(q.section)+'</p>'+explSlot(q)+'</div>').join("")
                      : '<p class="body">全對，沒有錯題。</p>')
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
    : '<p class="body">目前沒有錯題。去練今日任務，答錯的會自動收進來。</p>'
      +'<button class="primary" data-goto="practice">開始今日任務</button>';
  bindGoto($("#wrong-area"));
  fillExpl($("#wrong-area"));
}
function renderRecords(){
  const recs = load(K("records"),[]); const est = estimate(); const cov = coverage();
  let html = '<p class="note">'+esc(EXAMS[exam].name)+'・連續練習 '+streak()+' 天・題庫覆蓋 '+cov.seen+'/'+cov.total+' 題（'+Math.round(cov.ratio*100)+'%）</p>';
  if(est) html += '<div class="bigstat"><span>'+est.est+'<small>分</small></span><small>及格預估（近 '+est.n+' 次模擬考平均 '+est.avg+' 分）・依目前練習估算，不保證通過</small></div>';
  html += recs.length
    ? '<div class="rows">'+recs.slice().reverse().map(r=>'<div class="row static"><span class="row-main"><strong>'+r.score+' 分</strong><small>'+r.date+'・答對 '+r.right+'/'+r.total+'</small></span><span class="'+(r.score>=60?"pass":"fail")+'">'+(r.score>=60?"及格":"未及格")+'</span></div>').join("")+'</div>'
    : '<p class="body">還沒有模擬考成績。考一次 80 題模擬考，這裡會記錄分數並估算及格機會。</p><button class="primary" data-goto="mock">去模擬考</button>';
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
    $("#mock-area").innerHTML = '<h1 class="page-title">今天已考過模擬考</h1>'
      +'<p class="body">免費版每職類每天 1 次，明天可再考。成績在「成績」頁。</p>'
      +'<button class="primary" data-goto="records">看成績</button>'
      +'<button class="secondary" data-goto="pro">Pro 模擬考不限次</button>';
    bindGoto($("#mock-area"));
  }
  if(view==="mock" && !mock && localStorage.getItem(K("mock_date"))!==today()){
    $("#mock-area").innerHTML = '<h1 class="page-title">模擬考</h1>'
      +'<p class="body">'+esc(EXAMS[exam].name)+'學科：'+(EXAMS[exam].cooking?'專業 48 題＋食品安全衛生及營養 16 題＋共同科目每科 4 題':'專業 64 題＋共同科目每科 4 題')+'，共 80 題，100 分鐘，每題 1.25 分，60 分及格。免費版每職類每天 1 次，按下開始就計次。</p>'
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
    if(q.exam===code || q.exam==="common" || (e.cooking && q.exam==="food")) n++;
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
  ["電腦軟體應用","電腦軟體應用丙級"],["烘焙食品","烘焙食品丙級"],
  ["美容","美容丙級"],["工業配線","工業配線丙級"],["自來水管配管","自來水管配管丙級"],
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
  if(name.length<2 || name.length>30){ msg.textContent="請填職類名稱（2–30 字）。"; return; }
  if(wishVoted().includes(name)){
    msg.textContent="你已經投過「"+name+"」了"+(wishVotes?"，目前 "+(wishVotes[name]||0)+" 票。":"。");
    return;
  }
  const email = $("#wish-email").value.trim();
  if(email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){
    msg.textContent="Email 格式看起來不對，改好再投，或清空 Email 直接投票。"; return;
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
      ? "這個 Email 已投過「"+name+"」，目前 "+d.count+" 票。"
      : "已收到，「"+name+"」目前 "+d.count+" 票"+(rank?"，排第 "+rank+" 名":"")+"。"
        +(email?"上線時寄信通知你。":"");
  }catch(e){
    msg.textContent="送出失敗，請稍後再試。";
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
  if(!v){ $("#exam-date-msg").textContent="請先選日期。"; return; }
  localStorage.setItem(K("exam_date"), v);
  renderHome();
  $("#exam-date-msg").textContent = "已設定："+v+"（"+EXAMS[exam].name+"）";
});
$("#exam-date-clear").addEventListener("click", ()=>{
  localStorage.removeItem(K("exam_date")); renderHome();
  $("#exam-date-msg").textContent = "已清除考試日期。";
});

$("#export-code").addEventListener("click", ()=>{
  $("#progress-code").value = exportCode();
  $("#code-msg").textContent = "代碼已產生，複製起來保存，或貼到另一台裝置匯入。";
});
$("#copy-code").addEventListener("click", async ()=>{
  const v = $("#progress-code").value.trim();
  if(!v){ $("#code-msg").textContent="先產生代碼，或貼上要複製的代碼。"; return; }
  try{ await navigator.clipboard.writeText(v); $("#code-msg").textContent="已複製。"; }
  catch(e){ $("#progress-code").select(); $("#code-msg").textContent="請長按代碼手動複製。"; }
});
$("#import-code").addEventListener("click", ()=>{
  try{
    importCode($("#progress-code").value);
    session=null; mock=null;
    $("#code-msg").textContent="匯入完成，進度已還原。";
    show("home");
  }catch(e){
    $("#code-msg").textContent="代碼格式不對，沒有覆蓋你現在的進度。請確認整串代碼有複製完整。";
  }
});

$("#interest-form").addEventListener("submit", ev=>{
  ev.preventDefault();
  const email = $("#interest-email").value.trim();
  if(!email) return;
  const list = load("eq_interest",[]);
  if(!list.some(x=>x.email===email)){ list.push({email:email, date:today()}); save("eq_interest",list); }
  track("interest", {email:email});
  $("#interest-msg").textContent = "登記好了，Pro 開賣時寄信通知你。現在先免費練。";
});

renderHome();
})();
