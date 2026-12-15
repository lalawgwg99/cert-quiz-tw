#!/usr/bin/env python3
"""產生每職類 SEO 落地頁 exam/<代號>/index.html＋sitemap.xml＋首頁頁尾職類連結。

題數一律從 data/questions.json 實算；解析/排除數從 data/validation-report.json 實算。
新增職類時：先在 app.js EXAMS 加一筆（每日排程本來就要做），若該職類屬
食品安全衛生及營養相關（模擬考 48+16+16）或有版次註記，再在下方 META 補一筆，
然後跑 `python3 scripts/gen-landing.py`，把 exam/、sitemap.xml、index.html 一起 commit。
沒補 META 也能產（名稱取專業科目名、模擬考組成用一般 64+16），但版次註記會缺。
"""
import collections
import datetime
import html
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://cert-quiz-tw.pages.dev"

# name/cooking/version_note 需人工維護；題數不在這裡寫死
META = {
    "00100": {"name": "冷凍空調裝修丙級", "cooking": False,
              "version_note": "專業題庫副本無封面，版次以官方檔名 001003A11 為據；共同科目 90006–90009 為 116 年適用版（2027 年 1 月 1 日起報檢）。"},
    "00700": {"name": "室內配線丙級", "cooking": False,
              "version_note": "專業與共同科目皆為 116 年適用版（2027 年 1 月 1 日起報檢）。"},
    "07602": {"name": "中餐烹調-葷食丙級", "cooking": True,
              "version_note": "專業題庫目前為公開鏡像的舊版副本，116 年版核對中，題數可能與最新公告略有差異；食品安全衛生及營養 90010 與共同科目為 116 年適用版。"},
    "07601": {"name": "中餐烹調-素食丙級", "cooking": True,
              "version_note": "專業題庫副本無封面，版次核對中；食品安全衛生及營養 90010 與共同科目為 116 年適用版。"},
    "01000": {"name": "電器修護丙級", "cooking": False,
              "version_note": "專業題庫副本無封面，版次以官方檔名 010003A12 為據、核對中；共同科目 90006–90009 為 116 年適用版（2027 年 1 月 1 日起報檢）。"},
}
COMMON_CODES = ["90006", "90007", "90008", "90009"]


def esc(s):
    return html.escape(str(s), quote=True)


def chapter_rows(questions, with_subject=False):
    """依 (section_no, subject, section) 分組計數，依章序排列。"""
    counts = collections.Counter()
    order = {}
    for q in questions:
        key = (q["subject"], q["section"]) if with_subject else (q["section"],)
        counts[key] += 1
        order.setdefault(key, (q.get("section_no", ""), q["subject"], q["section"]))
    rows = []
    for key in sorted(counts, key=lambda k: order[k]):
        if with_subject:
            subj = re.sub(r"（共同）$", "", key[0])
            label = subj if subj == key[1] else f"{subj}・{key[1]}"
        else:
            label = key[0]
        rows.append(f'      <div><span>{esc(label)}</span><b>{counts[key]}</b></div>')
    return "\n".join(rows)


def main():
    bank = json.loads((ROOT / "data/questions.json").read_text(encoding="utf-8"))
    questions = bank["questions"]
    report = json.loads((ROOT / "data/validation-report.json").read_text(encoding="utf-8"))

    found = {q["exam"] for q in questions if q["exam"] not in ("common", "food")}
    codes = [c for c in META if c in found] + sorted(found - set(META))
    common = [q for q in questions if q["exam"] == "common"]
    food = [q for q in questions if q["exam"] == "food"]

    exams = {}
    for code in codes:
        pro = [q for q in questions if q["exam"] == code]
        meta = META.get(code, {})
        name = meta.get("name") or re.sub(r"（專業）$", "", pro[0]["subject"])
        cooking = bool(meta.get("cooking"))
        total = len(pro) + len(common) + (len(food) if cooking else 0)
        exams[code] = {"name": name, "cooking": cooking, "pro": pro, "total": total,
                       "version_note": meta.get("version_note", "")}
        if code not in META:
            print(f"警告：{code} {name} 不在 META，模擬考組成以一般職類計、無版次註記，"
                  "請確認後補進 scripts/gen-landing.py 的 META", file=sys.stderr)

    for code, e in exams.items():
        name, pro, total = e["name"], e["pro"], e["total"]
        rep = report.get(code, {})
        parsed, image_n = rep.get("parsed"), rep.get("image_flagged")
        excluded = ""
        if parsed and image_n:
            excluded = f"含圖／符號題 {image_n} 題暫未收錄（專業 {parsed} 題中收錄 {len(pro)} 題）。"
        elif parsed and parsed > len(pro):
            excluded = f"專業 {parsed} 題中收錄 {len(pro)} 題，其餘為官方刪除題或格式異常未收。"
        if e["cooking"]:
            mock_comp = "專業 48 題＋食品安全衛生及營養 90010 抽 16 題＋共同科目 90006–90009 每科 4 題"
            total_note = f"題可練（專業 {len(pro):,}＋食品安全衛生及營養 {len(food):,}＋共同 {len(common):,}）"
        else:
            mock_comp = "專業 64 題＋共同科目 90006–90009 每科 4 題"
            total_note = f"題可練（專業 {len(pro):,}＋共同 {len(common):,}）"
        title = f"{name}學科題庫｜證照刷題"
        desc = (f"{name}學科題庫共 {total:,} 題可練：輸入考試日期自動配每日題數，"
                f"80 題模擬考（{mock_comp}）、錯題本、章節弱點與及格預估。免費、不用註冊，手機直接刷。")
        url = f"{SITE}/exam/{code}/"
        others = "・".join(
            f'<a href="/exam/{c}/">{esc(o["name"])}</a>'
            for c, o in exams.items() if c != code)
        food_block = ""
        if e["cooking"]:
            food_block = (f'    <h3>食品安全衛生及營養 90010（{len(food):,} 題）</h3>\n'
                          f'    <div class="section-list">\n{chapter_rows(food)}\n    </div>\n')
        page = f"""<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="證照刷題">
<meta property="og:title" content="{esc(name)}學科題庫">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:locale" content="zh_TW">
<link rel="stylesheet" href="/style.css">
</head>
<body>
<header class="topbar">
  <div class="topbar-inner">
    <div class="brand"><a href="/" style="color:inherit;text-decoration:none">證照刷題</a><span>丙級學科</span></div>
  </div>
</header>
<main class="landing">
  <div class="landing-left">
    <p class="kicker">技術士技能檢定・學科</p>
    <h1>{esc(name)}學科題庫</h1>
    <div class="bigstat"><span>{total:,}</span><small>{esc(total_note)}</small></div>
    <p class="body">輸入考試日期，每天依剩餘天數自動配題，考前刷完一輪；答錯的題自動收進錯題本，章節弱點與及格預估一起看。不用註冊，進度存在你的手機裡。</p>
    <a class="primary landing-cta" href="/?exam={code}">開始練{esc(name)} →</a>
    <h2>考試方式</h2>
    <div class="rows">
      <div class="row static"><span class="row-main"><strong>模擬考 80 題・100 分鐘</strong><small>{esc(mock_comp)}，每題 1.25 分，60 分及格</small></span></div>
      <div class="row static"><span class="row-main"><strong>每日任務自動配題</strong><small>未設定考試日期每天 20 題；設定後依剩餘天數配題（上限 100 題），錯題優先</small></span></div>
      <div class="row static"><span class="row-main"><strong>免費範圍</strong><small>每日任務＋每職類每天 1 次模擬考；Pro 衝刺版 NT$149／30 天尚未正式收費</small></span></div>
    </div>
    <h2>來源與版次</h2>
    <p class="body">題目與答案來自勞動部勞動力發展署技能檢定中心公開的學科測試參考資料。{esc(excluded)}{esc(e["version_note"])}本站不是官方網站，題庫版本與考試規定以技能檢定中心最新公告為準。</p>
  </div>
  <div class="landing-right">
    <h2>章節與題數</h2>
    <h3>專業科目（{len(pro):,} 題）</h3>
    <div class="section-list">
{chapter_rows(pro)}
    </div>
{food_block}    <h3>共同科目（{len(common):,} 題）</h3>
    <div class="section-list">
{chapter_rows(common, with_subject=True)}
    </div>
    <p class="note">含圖題暫未收錄，共同科目含圖題 {sum(report.get(c, {}).get('image_flagged', 0) for c in COMMON_CODES)} 題亦未收。</p>
  </div>
</main>
<footer>證照刷題・丙級學科題庫・免費驗證版<br>
其他職類題庫：{others}<br>
非官方網站，考試規定以技能檢定中心公告為準<br>聯絡：<a href="mailto:mumu9988@muse.ai">mumu9988@muse.ai</a></footer>
</body>
</html>
"""
        out = ROOT / "exam" / code / "index.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(page, encoding="utf-8")
        print(f"exam/{code}/index.html {name} 總 {total:,} 題（專業 {len(pro):,}）")

    today = datetime.date.today().isoformat()
    urls = [f"""  <url>
    <loc>{SITE}/</loc>
    <lastmod>{today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>"""]
    for code in codes:
        urls.append(f"""  <url>
    <loc>{SITE}/exam/{code}/</loc>
    <lastmod>{today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>""")
    (ROOT / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "\n".join(urls) + "\n</urlset>\n", encoding="utf-8")
    print(f"sitemap.xml 共 {len(urls)} 條")

    # 首頁頁尾職類連結（文字連結、非按鈕排），介於 markers 之間自動同步
    index = ROOT / "index.html"
    text = index.read_text(encoding="utf-8")
    links = "・".join(f'<a href="/exam/{c}/">{esc(e["name"])}</a>' for c, e in exams.items())
    block = f"<!-- exam-links:start -->\n各職類題庫：{links}<br>\n<!-- exam-links:end -->"
    new_text, n = re.subn(r"<!-- exam-links:start -->.*?<!-- exam-links:end -->",
                          block, text, flags=re.S)
    if n == 1 and new_text != text:
        index.write_text(new_text, encoding="utf-8")
        print("index.html 頁尾職類連結已同步")
    elif n != 1:
        print("警告：index.html 找不到 exam-links markers，頁尾未同步", file=sys.stderr)


if __name__ == "__main__":
    main()
