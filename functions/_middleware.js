// 舊址 cert-quiz-tw.pages.dev 301 轉到自有子網域 quiz.taicalc.com（2026-12-20 換址）
// _redirects 的絕對網址規則在 Pages 未生效，改用 middleware 依主機名判斷。
export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (url.hostname === "cert-quiz-tw.pages.dev") {
    url.hostname = "quiz.taicalc.com";
    return Response.redirect(url.toString(), 301);
  }
  return context.next();
}
