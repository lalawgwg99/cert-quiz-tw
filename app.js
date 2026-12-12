(function(){
"use strict";
const BANK = window.QUESTION_BANK.questions;
const $ = s => document.querySelector(s);
const today = () => { const d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
const store = {
  get(k, def){ try{ const v=localStorage.getItem(k); return v?JSON.parse(v):def; }catch(e){ return def; } },
  set(k,v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
};
function shuffle(a){ a=a.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; }
function esc(s){ return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
/* 30天驗證統計：只送事件類型（登記時加 email），失敗不影響使用 */
function track(type,email){
  try{
    fetch("/api/event",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify(email?{type,email}:{type}),keepalive:true}).catch(()=>{});
  }catch(e){}
}

/* ---------- 免費額度 ---------- */
const FREE_PRACTICE = 20;
function dailyPractice(){ const d=store.get("eq_daily",{date:"",count:0}); return d.date===today()?d:{date:today(),count:0}; }
function addPractice(n){ const d=dailyPractice(); d.count+=n; store.set("eq_daily",d); return d; }
function mockUsedToday(){ return store.get("eq_mock_date","")===today(); }

/* ---------- 錯題 / 成績 ---------- */
function recordAnswer(q, correct){
  const wrong = store.get("eq_wrong",{});
  if(correct){ if(wrong[q.id]){ wrong[q.id].streak=(wrong[q.id].streak||0)+1; if(wrong[q.id].streak>=2) delete wrong[q.id]; } }
  else { wrong[q.id]={count:((wrong[q.id]||{}).count||0)+1, streak:0, last:today()}; }
  store.set("eq_wrong",wrong);
}
function wrongList(){ const w=store.get("eq_wrong",{}); return BANK.filter(q=>w[q.id]).map(q=>({q,info:w[q.id]})); }

/* ---------- 導覽 ---------- */
function show(view){
  document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active", v.id==="view-"+view));
  document.querySelectorAll(".chip").forEach(c=>c.classList.toggle("active", c.dataset.view===view));
  window.scrollTo(0,0);
  if(view==="home") renderHome();
  if(view==="wrong") renderWrong();
  if(view==="records") renderRecords();
}
document.querySelectorAll(".chip").forEach(c=>c.addEventListener("click",()=>{
  const v=c.dataset.view;
  if(v==="practice") startPractice();
  else if(v==="mock") mockIntro();
  else show(v);
}));
document.querySelectorAll("[data-goto]").forEach(b=>b.addEventListener("click",()=>show(b.dataset.goto)));
$("#go-practice").addEventListener("click", startPractice);
$("#go-mock").addEventListener("click", mockIntro);

/* ---------- 首頁 ---------- */
function renderHome(){
  $("#total-count").textContent = BANK.length.toLocaleString();
  const left = FREE_PRACTICE - dailyPractice().count;
  $("#practice-status").textContent = left>0 ? `今天還可免費練 ${left} 題，答完立刻知道對錯` : "今天免費 20 題已練完，明天再來或升級 Pro";
  $("#mock-status").textContent = mockUsedToday() ? "今天的免費模擬考已用完，明天再考" : "每題 1.25 分，60 分及格，跟正式學科一樣";
  const w = wrongList().length;
  $("#wrong-status").textContent = w? `目前有 ${w} 題待複習` : "答錯的題自動收進來";
  const counts = {};
  BANK.forEach(q=>{ const k=q.subject.replace("（專業）","").replace("（共同）","")+"・"+q.section; counts[k]=(counts[k]||0)+1; });
  $("#section-list").innerHTML = Object.entries(counts).map(([k,v])=>`<div><span>${esc(k)}</span><b>${v} 題</b></div>`).join("");
}

/* ---------- 每日練習 ---------- */
let practice = null;
function startPractice(){
  show("practice");
  const left = FREE_PRACTICE - dailyPractice().count;
  const area = $("#practice-area");
  if(left<=0){
    area.innerHTML = `<h1 class="page-title">今天練完了</h1>
      <p class="body">免費版每天 20 題，你今天已經練滿。明天再來，或升級 Pro 無限刷。</p>
      <button class="primary" onclick="document.querySelector('[data-view=pro]').click()">看 Pro 衝刺版</button>
      <button class="secondary" onclick="document.querySelector('[data-view=home]').click()">回首頁</button>`;
    return;
  }
  practice = { qs: shuffle(BANK).slice(0,left), i:0, right:0, answered:false };
  renderPracticeQ();
}
function renderPracticeQ(){
  const area=$("#practice-area"), q=practice.qs[practice.i];
  practice.answered=false;
  area.innerHTML = `
    <p class="progress">每日練習 ${practice.i+1} / ${practice.qs.length}・今天已練 ${dailyPractice().count} 題</p>
    <p class="qmeta">${esc(q.subject)}・${esc(q.section)}</p>
    <p class="stem">${esc(q.stem)}</p>
    <div class="options">${q.options.map((o,idx)=>`
      <button class="option" data-idx="${idx+1}"><span class="mark">${idx+1}</span><span>${esc(o)}</span></button>`).join("")}
    </div>
    <div id="practice-feedback"></div>`;
  area.querySelectorAll(".option").forEach(btn=>btn.addEventListener("click",()=>{
    if(practice.answered) return;
    practice.answered=true;
    const pick=+btn.dataset.idx, correct = pick===q.answer;
    if(correct) practice.right++;
    addPractice(1); recordAnswer(q,correct);
    area.querySelectorAll(".option").forEach(b=>{
      const idx=+b.dataset.idx;
      if(idx===q.answer) b.classList.add("correct");
      else if(idx===pick) b.classList.add("wrong");
      b.disabled=true;
    });
    const last = practice.i===practice.qs.length-1;
    $("#practice-feedback").innerHTML = `
      <p class="feedback ${correct?"good":"bad"}">${correct?"答對了":"答錯了，正解是 "+q.answer+"．"+esc(q.options[q.answer-1])}</p>
      <button class="primary" id="practice-next">${last?"看結果":"下一題"}</button>`;
    $("#practice-next").addEventListener("click",()=>{
      if(last) practiceDone(); else { practice.i++; renderPracticeQ(); }
    });
  }));
}
function practiceDone(){
  track("practice_done");
  const area=$("#practice-area");
  area.innerHTML = `<h1 class="page-title">今天練習完成</h1>
    <div class="score ${practice.right>=practice.qs.length*0.6?"pass":"fail"}">${practice.right}<small style="font-size:24px;color:var(--muted)"> / ${practice.qs.length} 題答對</small></div>
    <p class="body">答錯的已收進錯題本。${mockUsedToday()?"":"還沒考今天的模擬考，考一次看現在幾分。"}</p>
    ${mockUsedToday()?"":'<button class="primary" id="done-mock">考模擬考</button>'}
    <button class="secondary" id="done-home">回首頁</button>`;
  const m=$("#done-mock"); if(m) m.addEventListener("click",mockIntro);
  $("#done-home").addEventListener("click",()=>show("home"));
}

/* ---------- 模擬考 ---------- */
let mock=null, mockTimer=null;
function mockIntro(){
  show("mock");
  const area=$("#mock-area");
  if(mockUsedToday()){
    area.innerHTML=`<h1 class="page-title">今天考過了</h1>
      <p class="body">免費版模擬考每天 1 次。成績在「成績」頁，明天再考一次看有沒有進步；Pro 不限次數。</p>
      <button class="primary" onclick="document.querySelector('[data-view=records]').click()">看成績</button>
      <button class="secondary" onclick="document.querySelector('[data-view=pro]').click()">看 Pro 衝刺版</button>`;
    return;
  }
  area.innerHTML=`<h1 class="page-title">模擬考</h1>
    <p class="body">80 題、100 分鐘、每題 1.25 分、60 分及格。專業科目 64 題＋共同科目 16 題（每科 4 題），跟正式學科配置接近。開始後計時，交卷才公布答案。</p>
    <p class="note">免費版每天 1 次，按下開始就算用掉今天的次數。</p>
    <button class="primary" id="mock-start">開始模擬考</button>`;
  $("#mock-start").addEventListener("click",startMock);
}
function startMock(){
  store.set("eq_mock_date",today());
  const pro = shuffle(BANK.filter(q=>q.kind==="professional")).slice(0,64);
  let common=[];
  ["90006","90007","90008","90009"].forEach(code=>{
    common = common.concat(shuffle(BANK.filter(q=>q.code===code)).slice(0,4));
  });
  mock = { qs: shuffle(pro.concat(common)), answers:{}, i:0, remain:100*60 };
  clearInterval(mockTimer);
  mockTimer=setInterval(()=>{
    mock.remain--;
    const t=$("#mock-timer");
    if(t){ t.textContent=fmtTime(mock.remain); t.classList.toggle("low",mock.remain<600); }
    if(mock.remain<=0) submitMock();
  },1000);
  renderMockQ();
}
function fmtTime(s){ s=Math.max(0,s); return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0"); }
function renderMockQ(){
  const area=$("#mock-area"), q=mock.qs[mock.i];
  const answered=Object.keys(mock.answers).length;
  area.innerHTML=`
    <div class="mock-head"><span class="progress" style="margin:0">第 ${mock.i+1} / 80 題・已答 ${answered}</span>
    <span class="timer" id="mock-timer">${fmtTime(mock.remain)}</span></div>
    <p class="qmeta">${esc(q.subject)}・${esc(q.section)}</p>
    <p class="stem">${esc(q.stem)}</p>
    <div class="options">${q.options.map((o,idx)=>`
      <button class="option ${mock.answers[q.id]===idx+1?"selected":""}" data-idx="${idx+1}">
      <span class="mark">${idx+1}</span><span>${esc(o)}</span></button>`).join("")}
    </div>
    <button class="primary" id="mock-next">${mock.i===79?"到最後一題了":"下一題"}</button>
    <button class="secondary" id="mock-prev" ${mock.i===0?"disabled":""}>上一題</button>
    <div class="navgrid">${mock.qs.map((qq,idx)=>`
      <button data-i="${idx}" class="${mock.answers[qq.id]?"answered":""} ${idx===mock.i?"current":""}">${idx+1}</button>`).join("")}
    </div>
    <button class="secondary" id="mock-submit">交卷（已答 ${answered} / 80）</button>`;
  area.querySelectorAll(".option").forEach(b=>b.addEventListener("click",()=>{
    mock.answers[q.id]=+b.dataset.idx;
    if(mock.i<79){ mock.i++; }
    renderMockQ();
  }));
  $("#mock-next").addEventListener("click",()=>{ if(mock.i<79){mock.i++;renderMockQ();} });
  $("#mock-prev").addEventListener("click",()=>{ if(mock.i>0){mock.i--;renderMockQ();} });
  area.querySelectorAll(".navgrid button").forEach(b=>b.addEventListener("click",()=>{ mock.i=+b.dataset.i; renderMockQ(); }));
  $("#mock-submit").addEventListener("click",()=>{
    const un=80-Object.keys(mock.answers).length;
    if(un>0 && !confirm(`還有 ${un} 題沒答，確定交卷？`)) return;
    submitMock();
  });
}
function submitMock(){
  track("mock_done");
  clearInterval(mockTimer);
  let right=0; const wrongQs=[];
  mock.qs.forEach(q=>{
    const ok = mock.answers[q.id]===q.answer;
    if(ok) right++; else wrongQs.push(q);
    recordAnswer(q,ok);
  });
  const score = right*1.25, pass = score>=60;
  const records=store.get("eq_records",[]);
  records.unshift({date:today(),score,right,total:80});
  store.set("eq_records",records.slice(0,50));
  const area=$("#mock-area");
  area.innerHTML=`<h1 class="page-title">${pass?"及格":"還差一點"}</h1>
    <div class="score ${pass?"pass":"fail"}">${score}<small style="font-size:24px;color:var(--muted)"> 分（答對 ${right} / 80）</small></div>
    <p class="body">${pass?"60 分及格線過了。錯題收進錯題本，考前再看一次。":"60 分及格，還差 "+(60-score)+" 分。先看下面錯哪幾題，明天再考一次。"}</p>
    <h2>錯題 ${wrongQs.length} 題</h2>
    ${wrongQs.map(q=>`<div class="wrong-item">
      <p class="qmeta">${esc(q.subject)}・${esc(q.section)}</p>
      <p class="stem">${esc(q.stem)}</p>
      <p>你的答案：${mock.answers[q.id]?mock.answers[q.id]+"．"+esc(q.options[mock.answers[q.id]-1]):"未作答"}</p>
      <p><strong>正解：${q.answer}．${esc(q.options[q.answer-1])}</strong></p></div>`).join("") || '<p class="body">全對，沒錯題。</p>'}
    <button class="primary" onclick="document.querySelector('[data-view=home]').click()">回首頁</button>`;
  window.scrollTo(0,0);
}

/* ---------- 錯題本 ---------- */
function renderWrong(){
  const list=wrongList(), area=$("#wrong-area");
  if(!list.length){
    area.innerHTML=`<p class="empty">目前沒有錯題。去練每日 20 題或考模擬考，答錯的會自動收進來。</p>`;
    return;
  }
  area.innerHTML=`<p class="body">共 ${list.length} 題。連續答對 2 次會自動移出錯題本。</p>
    <div class="row static"><span class="row-main"><strong>錯題重練專區</strong><small>只練這些錯題，練到對為止</small></span><span class="lock">Pro</span></div>
    ${list.map(({q,info})=>`<div class="wrong-item">
      <p class="qmeta">${esc(q.subject)}・${esc(q.section)}・錯 ${info.count} 次</p>
      <p class="stem">${esc(q.stem)}</p>
      <p><strong>正解：${q.answer}．${esc(q.options[q.answer-1])}</strong></p></div>`).join("")}`;
}

/* ---------- 成績 ---------- */
function renderRecords(){
  const records=store.get("eq_records",[]), area=$("#records-area");
  const wrong=wrongList().length;
  area.innerHTML=`
    <p class="body">今天免費練習：${dailyPractice().count} / ${FREE_PRACTICE} 題・錯題本 ${wrong} 題</p>
    ${records.length? records.map(r=>`<div class="record"><span>${esc(r.date)} 模擬考<br><small style="color:var(--muted)">答對 ${r.right} / ${r.total}</small></span><b style="color:${r.score>=60?"var(--good)":"var(--bad)"}">${r.score} 分</b></div>`).join("")
      : '<p class="empty">還沒有模擬考成績。考一次 80 題，就知道現在離及格多遠。</p>'}
    <button class="secondary" id="clear-data">清除本機紀錄（練習、錯題、成績）</button>`;
  $("#clear-data").addEventListener("click",()=>{
    if(!confirm("確定清除這台裝置上的全部紀錄？")) return;
    ["eq_daily","eq_mock_date","eq_wrong","eq_records"].forEach(k=>localStorage.removeItem(k));
    renderRecords(); renderHome();
  });
}

/* ---------- Pro 登記 ---------- */
$("#interest-form").addEventListener("submit",e=>{
  e.preventDefault();
  const email=$("#interest-email").value.trim();
  const list=store.get("eq_interest",[]);
  if(!list.some(x=>x.email===email)) list.push({email,date:today()});
  store.set("eq_interest",list);
  track("interest",email);
  $("#interest-msg").textContent="登記好了。正式開賣時會寄信通知你，現在不用付任何錢。";
  e.target.reset();
});

renderHome();
})();
