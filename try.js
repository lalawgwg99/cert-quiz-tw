/* 落地頁／文章頁「先試做 5 題」：資料由產生器內嵌 application/json（CSP 相容），
   這支外部檔負責渲染與作答。作答不送統計、不存進度，做完導進完整練習。 */
(function () {
  "use strict";
  var box = document.getElementById("try-box");
  var dataEl = document.getElementById("try-data");
  if (!box || !dataEl) return;
  var data;
  try { data = JSON.parse(dataEl.textContent); } catch (e) { return; }
  var qs = data.questions || [];
  if (!qs.length) return;
  var i = 0, right = 0;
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
      box.innerHTML = '<p class="verdict ok">試做完了：答對 ' + right + "／" + qs.length + " 題。</p>"
        + '<p class="body">想繼續？進去一次練 5 題，不限次數，錯題會自動排回來複習。</p>'
        + '<a class="primary landing-cta" href="/?exam=' + encodeURIComponent(data.code)
        + '&start=practice">開始練 5 題 →</a>';
      return;
    }
    var q = qs[i];
    box.innerHTML = '<p class="note">第 ' + (i + 1) + "／" + qs.length + " 題・"
      + esc(q.subject) + "・" + esc(q.section) + "</p>"
      + '<h3 class="stem try-stem">' + esc(q.stem) + "</h3>" + fig(q)
      + '<div class="options">' + q.options.map(function (o, idx) {
          return '<button class="option" data-idx="' + (idx + 1) + '">'
            + optInner(q, o, idx) + "</button>";
        }).join("") + '</div><div class="try-feedback"></div>';
    box.querySelectorAll(".option").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var pick = Number(btn.dataset.idx);
        var ok = pick === q.answer;
        if (ok) right++;
        box.querySelectorAll(".option").forEach(function (b) {
          b.disabled = true;
          if (Number(b.dataset.idx) === q.answer) b.classList.add("correct");
          else if (b === btn) b.classList.add("wrong-pick");
        });
        box.querySelector(".try-feedback").innerHTML =
          '<p class="verdict ' + (ok ? "ok" : "no") + '">'
          + (ok ? "答對了" : "答錯了，正確答案是 " + q.answer) + "</p>"
          + '<button class="primary" data-try-next>'
          + (i + 1 >= qs.length ? "看結果" : "下一題") + "</button>";
        box.querySelector("[data-try-next]").addEventListener("click", function () {
          i++; render();
        });
      });
    });
  }
  render();
})();
