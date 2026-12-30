/* 落地頁／文章頁「先試做 5 題」：資料由產生器內嵌 application/json（CSP 相容），
   這支外部檔負責渲染與作答。不存進度；只送 try_start/try_done 漏斗計數（不計入完成測驗）。 */
(function () {
  "use strict";
  // 文末「每天 20:00 提醒」：產生每日行事曆 .ics（與 app.js 提醒三件套同一格式）
  document.querySelectorAll("[data-ics]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var code = btn.getAttribute("data-ics");
      var d = new Date(); d.setDate(d.getDate() + 1);
      var pad = function (n) { return String(n).padStart(2, "0"); };
      var day = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
      var ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//cert-quiz//reminder//ZH",
        "BEGIN:VEVENT", "UID:cert-quiz-daily-" + code + "@quiz.taicalc.com",
        "DTSTAMP:" + day + "T120000Z", "DTSTART:" + day + "T200000",
        "RRULE:FREQ=DAILY", "SUMMARY:證照刷題：練 5 題",
        "DESCRIPTION:一次練 5 題就好，到期錯題先練。https://quiz.taicalc.com/?exam=" + code + "&start=wrong",
        "URL:https://quiz.taicalc.com/?exam=" + code + "&start=wrong",
        "END:VEVENT", "END:VCALENDAR"].join("\r\n");
      var a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
      a.download = "證照刷題-每日提醒.ics";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    });
  });
  var box = document.getElementById("try-box");
  var dataEl = document.getElementById("try-data");
  if (!box || !dataEl) return;
  var data;
  try { data = JSON.parse(dataEl.textContent); } catch (e) { return; }
  var qs = data.questions || [];
  if (!qs.length) return;
  var i = 0, right = 0, started = false;
  function track(type) {
    try { fetch("/api/event", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: type, exam: data.code }) }); } catch (e) {}
  }
  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  function fig(q) {
    return (q.images || []).map(function (src) {
      return '<figure class="q-fig"><img src="' + esc(src) + '" alt="題目附圖：'
        + esc(q.stem) + '" loading="lazy"></figure>';
    }).join("");
  }
  function optInner(q, o, idx) {
    var src = (q.option_images || [])[idx];
    return "<b>" + (idx + 1) + "</b><span>" + esc(o)
      + (src ? '<img class="opt-img" src="' + esc(src) + '" alt="選項 ' + (idx + 1) + ' 附圖" loading="lazy">' : "")
      + "</span>";
  }
  function render() {
    if (i >= qs.length) {
      track("try_done");
      box.innerHTML = '<p class="verdict ok">試做完了：答對 ' + right + "／" + qs.length + " 題。</p>"
        + '<p class="body">想繼續？進去一次練 5 題，不限次數，錯題會自動排回來複習。</p>'
        + '<a class="primary landing-cta" href="/?exam=' + encodeURIComponent(data.code)
        + '&start=practice">開始練 5 題 →</a>';
      return;
    }
    var q = qs[i];
    var ans = Array.isArray(q.answer) ? q.answer : [q.answer];
    var multi = Array.isArray(q.answer);
    box.innerHTML = '<p class="note">第 ' + (i + 1) + "／" + qs.length + " 題・"
      + esc(q.subject) + "・" + esc(q.section) + "</p>"
      + '<h3 class="stem try-stem">' + esc(q.stem) + "</h3>" + fig(q)
      + (multi ? '<p class="note judge">複選題：正確答案不只一個，全部選出來再按送出，全對才給分。</p>' : "")
      + '<div class="options">' + q.options.map(function (o, idx) {
          return '<button class="option" data-idx="' + (idx + 1) + '">'
            + optInner(q, o, idx) + "</button>";
        }).join("") + '</div><div class="try-feedback">'
      + (multi ? '<button class="primary" data-try-submit disabled>選好，送出答案</button>' : "")
      + "</div>";
    function judge(picks) {
      if (!started) { started = true; track("try_start"); }
      var sorted = picks.slice().sort(function (a, b) { return a - b; });
      var ok = sorted.length === ans.length && ans.every(function (v, j) { return v === sorted[j]; });
      if (ok) right++;
      box.querySelectorAll(".option").forEach(function (b) {
        b.disabled = true;
        var idx = Number(b.dataset.idx);
        if (ans.indexOf(idx) >= 0) b.classList.add("correct");
        else if (sorted.indexOf(idx) >= 0) b.classList.add("wrong-pick");
      });
      box.querySelector(".try-feedback").innerHTML =
        '<p class="verdict ' + (ok ? "ok" : "no") + '">'
        + (ok ? "答對了" : "答錯了，正確答案是 " + ans.join("、") + (multi ? "（複選要全對）" : "")) + "</p>"
        + '<button class="primary" data-try-next>'
        + (i + 1 >= qs.length ? "看結果" : "下一題") + "</button>";
      box.querySelector("[data-try-next]").addEventListener("click", function () {
        i++; render();
      });
    }
    if (multi) {
      var picked = {};
      var submit = box.querySelector("[data-try-submit]");
      box.querySelectorAll(".option").forEach(function (btn) {
        btn.addEventListener("click", function () {
          if (!started) { started = true; track("try_start"); }
          var idx = Number(btn.dataset.idx);
          if (picked[idx]) { delete picked[idx]; btn.classList.remove("picked"); }
          else { picked[idx] = true; btn.classList.add("picked"); }
          submit.disabled = !Object.keys(picked).length;
        });
      });
      submit.addEventListener("click", function () {
        judge(Object.keys(picked).map(Number));
      });
    } else {
      box.querySelectorAll(".option").forEach(function (btn) {
        btn.addEventListener("click", function () { judge([Number(btn.dataset.idx)]); });
      });
    }
  }
  render();
})();
