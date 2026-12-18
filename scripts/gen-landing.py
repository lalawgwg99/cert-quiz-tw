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

# name/shared/version_note 需人工維護；題數不在這裡寫死。shared=(exam鍵,顯示名,report代號)：該職類專屬共用科目，模擬考 48+16+16
META = {
    "00100": {"name": "冷凍空調裝修丙級", "shared": None,
              "version_note": "專業題庫的副本沒有封面，版次是照官方檔名 001003A11 確認的。共同科目是 116 年版，2027 年 1 月 1 日起報名考試的人適用。"},
    "00700": {"name": "室內配線丙級", "shared": None,
              "version_note": "專業和共同科目都是 116 年版，2027 年 1 月 1 日起報名考試的人適用。"},
    "07602": {"name": "中餐烹調-葷食丙級", "shared": ("food", "食品安全衛生及營養", "90010"),
              "version_note": "先提醒你：葷食專業題庫目前是舊版副本，116 年新版還在核對，題數可能和最新公告差一點，核對好會換上新版。食品安全衛生及營養和共同科目是 116 年版。"},
    "07601": {"name": "中餐烹調-素食丙級", "shared": ("food", "食品安全衛生及營養", "90010"),
              "version_note": "專業題庫的副本沒有封面，版次還在核對。食品安全衛生及營養和共同科目是 116 年版。"},
    "01000": {"name": "電器修護丙級", "shared": None,
              "version_note": "專業題庫的副本沒有封面，版次是照官方檔名 010003A12 確認的，還在核對。共同科目是 116 年版，2027 年 1 月 1 日起報名考試的人適用。"},
    "11800": {"name": "電腦軟體應用丙級", "shared": ("info", "資訊相關職類共用工作項目", "90011"),
              "version_note": "專業題庫是 115 年版（官方檔名 118003A14，114 年 11 月 24 日公告、115 年 1 月 1 日起報名考試的人適用）；資訊共用工作項目和共同科目是 116 年版，2027 年 1 月 1 日起報名考試的人適用。資訊共用工作項目有 14 題要看流程圖或程式片段圖，暫時沒收進來。"},
    "07700": {"name": "烘焙食品丙級", "shared": ("food", "食品安全衛生及營養", "90010"),
              "version_note": "麵包、西點蛋糕、餅乾三項共用這一份學科題庫。專業題庫的副本沒有封面，版次是照官方檔名 077003A12 確認的，還在核對。食品安全衛生及營養和共同科目是 116 年版，2027 年 1 月 1 日起報名考試的人適用。"},
    "10000": {"name": "美容丙級", "shared": ("beauty", "美容美髮相關職類安全衛生共同科目", "90012"),
              "version_note": "專業和美容美髮安全衛生共同科目的副本都沒有封面，版次是照官方檔名 100003A15 與 900120A10 確認的，還在核對。共同科目是 116 年版，2027 年 1 月 1 日起報名考試的人適用。"},
}
COMMON_CODES = ["90006", "90007", "90008", "90009"]


def esc(s):
    return html.escape(str(s), quote=True)


def chapter_rows(questions, with_subject=False, chart_label=""):
    """依章節分組計數，產生橫條圖 SVG（條越長題越多，數字實算）。

    viewBox 寬 360，手機 390px 下字體約 13px 可讀、不溢出；
    每列帶 data-count 供 QA 加總核對，最多題那條用暖色標出。
    """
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
        rows.append((label, counts[key]))
    if not rows:
        return ""
    max_n = max(n for _, n in rows)
    row_h, bar_w = 38, 360
    parts = [f'    <figure class="bar-chart" role="img" '
             f'aria-label="{esc(chart_label)}，共 {sum(n for _, n in rows):,} 題，'
             f'最多的是{esc(max(rows, key=lambda r: r[1])[0])} {max_n} 題">',
             f'    <svg viewBox="0 0 {bar_w} {row_h * len(rows)}" aria-hidden="true" focusable="false">']
    for i, (label, n) in enumerate(rows):
        y = i * row_h
        w = max(4, round(n / max_n * bar_w))
        fill = "#c75b12" if n == max_n else "#0e5a6d"
        parts.append(
            f'      <g class="bar-row" data-count="{n}">'
            f'<text x="0" y="{y + 14}" font-size="13.5" fill="#191d1b">{esc(label)}</text>'
            f'<text x="{bar_w}" y="{y + 14}" text-anchor="end" font-size="13.5" '
            f'font-weight="700" fill="#0e5a6d">{n} 題</text>'
            f'<rect x="0" y="{y + 20}" width="{bar_w}" height="9" rx="4.5" fill="#e6e1d2"/>'
            f'<rect class="bar-rect" x="0" y="{y + 20}" width="{w}" height="9" rx="4.5" fill="{fill}"/>'
            f'</g>')
    parts.append("    </svg></figure>")
    return "\n".join(parts)

def main():
    bank = json.loads((ROOT / "data/questions.json").read_text(encoding="utf-8"))
    questions = bank["questions"]
    report = json.loads((ROOT / "data/validation-report.json").read_text(encoding="utf-8"))

    found = {q["exam"] for q in questions if q["exam"] not in ("common", "food", "info", "beauty")}
    codes = [c for c in META if c in found] + sorted(found - set(META))
    common = [q for q in questions if q["exam"] == "common"]

    exams = {}
    for code in codes:
        pro = [q for q in questions if q["exam"] == code]
        meta = META.get(code, {})
        name = meta.get("name") or re.sub(r"（專業）$", "", pro[0]["subject"])
        shared = meta.get("shared")
        shared_qs = [q for q in questions if q["exam"] == shared[0]] if shared else []
        total = len(pro) + len(common) + len(shared_qs)
        exams[code] = {"name": name, "shared": shared, "shared_qs": shared_qs, "pro": pro, "total": total,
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
            excluded = f"有 {image_n} 題要看圖或符號，暫時沒收進來（專業 {parsed} 題收了 {len(pro)} 題）。"
        elif parsed and parsed > len(pro):
            excluded = f"專業 {parsed} 題收了 {len(pro)} 題，剩下的是官方刪掉的題，或題目有問題沒收。"
        if e["shared"]:
            mock_comp = f"專業 48 題（你這一科的題）＋{e['shared'][1]} 16 題＋共同科目每科 4 題"
            total_note = f"題可以練（專業 {len(pro):,}＋{e['shared'][1]} {len(e['shared_qs']):,}＋共同 {len(common):,}）"
        else:
            mock_comp = "專業 64 題（你這一科的題）＋共同科目每科 4 題"
            total_note = f"題可以練（專業 {len(pro):,}＋共同 {len(common):,}）"
        title = f"{name}學科題庫｜證照刷題"
        desc = (f"{name}學科題庫共 {total:,} 題。填上考試日期，每天練幾題幫你分好，"
                f"考前刷完一輪；還有 80 題模擬考和錯題本，會估你離 60 分及格還差多少。"
                f"免費、不用註冊，手機打開就能練。")
        url = f"{SITE}/exam/{code}/"
        others = "・".join(
            f'<a href="/exam/{c}/">{esc(o["name"])}</a>'
            for c, o in exams.items() if c != code)
        food_block = ""
        if e["shared"]:
            food_block = (f'    <h3>{e["shared"][1]}（{len(e["shared_qs"]):,} 題）</h3>\n'
                          f'{chapter_rows(e["shared_qs"], chart_label=e["shared"][1] + "各章題數")}\n')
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
<meta property="og:image" content="{SITE}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="zh_TW">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="/style.css?v=plain1">
</head>
<body>
<header class="topbar">
  <div class="topbar-inner">
    <div class="brand"><a href="/" style="color:inherit;text-decoration:none">證照刷題</a><span>丙級學科</span></div>
  </div>
</header>
<main class="landing">
  <div class="landing-left">
    <p class="kicker">技術士技能檢定・學科，就是筆試那一科</p>
    <h1>{esc(name)}學科題庫</h1>
    <div class="bigstat"><span>{total:,}</span><small>{esc(total_note)}</small></div>
    <p class="body">把你的考試日期填進去，每天要練幾題就幫你分好了，考前剛好刷完一輪。答錯的題會自己收進錯題本，明天再出現；還會告訴你哪一章比較弱、離 60 分及格還差多少。不用註冊，進度就存在你的手機裡。</p>
    <a class="primary landing-cta" href="/?exam={code}">開始練{esc(name)} →</a>
    <h2>考什麼、怎麼考</h2>
    <div class="rows">
      <div class="row static"><span class="row-main"><strong>模擬考 80 題，給你 100 分鐘</strong><small>{esc(mock_comp)}。每題 1.25 分，60 分及格。共同科目就是每一科都要考的那幾科</small></span></div>
      <div class="row static"><span class="row-main"><strong>每天練幾題，幫你算好</strong><small>沒填考試日期就每天 20 題；填了之後依剩下的天數分（最多一天 100 題），錯過的題先練</small></span></div>
      <div class="row static"><span class="row-main"><strong>現在免費</strong><small>每天的任務照練，模擬考一科每天 1 次。Pro 衝刺版 NT$149 用 30 天，還沒開始收費</small></span></div>
    </div>
    <h2>題目從哪裡來</h2>
    <p class="body">題目和答案都來自技能檢定中心公開的學科題庫，我們一題一題整理進來。{esc(excluded)}{esc(e["version_note"])}這裡不是官方網站，考試規定還是以技能檢定中心公告為準。</p>
  </div>
  <div class="landing-right">
    <h2>每一章有幾題</h2>
    <p class="note">條越長，題目越多。先練長的那幾章，比較划算；橘色那條是題目最多的一章。</p>
    <h3>專業科目，就是你這一科的題（{len(pro):,} 題）</h3>
{chapter_rows(pro, chart_label=name + "專業科目各章題數")}
{food_block}    <h3>共同科目，每一科都要考（{len(common):,} 題）</h3>
{chapter_rows(common, with_subject=True, chart_label="共同科目各科題數")}
    <p class="note">要看圖的題暫時沒收，共同科目也有 {sum(report.get(c, {}).get('image_flagged', 0) for c in COMMON_CODES)} 題是這樣。</p>
  </div>
</main>
<footer>證照刷題・丙級學科題庫・目前免費<br>
其他科的題庫：{others}<br>
這裡不是官方網站，考試規定以技能檢定中心公告為準<br>有問題寫信：<a href="mailto:mumu9988@muse.ai">mumu9988@muse.ai</a></footer>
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
