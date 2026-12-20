// 流量統計（2026-12-20）：Cloudflare Web Analytics beacon 直接寫在各頁 head；
// GA4 在這裡載入——測量 ID 填入 GA_ID 後全站自動生效（CSP 已放行）。
// 只統計流量，不蒐集個人資料。
(function () {
  var GA_ID = "G-LMSQ5W3N0Z"; // GA4 資源「證照刷題」（571024786）
  if (!GA_ID) return;
  var s = document.createElement("script");
  s.async = true;
  s.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_ID;
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = gtag;
  gtag("js", new Date());
  gtag("config", GA_ID, { anonymize_ip: true, allow_google_signals: false, allow_ad_personalization_signals: false });
})();
