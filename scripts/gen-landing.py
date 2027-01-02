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
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://quiz.taicalc.com"

# name/shared/version_note 需人工維護；題數不在這裡寫死。shared=(exam鍵,顯示名,report代號)：該職類專屬共用科目，模擬考 48+16+16
META = {
    "00100": {"name": "冷凍空調裝修丙級", "shared": None,
              "version_note": "專業副本無封面，版次照官方檔名 001003A11。共同科目 116 年版。"},
    "00700": {"name": "室內配線丙級", "shared": None,
              "version_note": "專業和共同科目都是 116 年版，電工符號與電路圖題也收了。"},
    "07602": {"name": "中餐烹調-葷食丙級", "shared": ("food", "食品安全衛生及營養", "90010"),
              "version_note": "葷食是舊版副本，116 年新版核對中，題數可能差一點。其餘 116 年版。"},
    "07601": {"name": "中餐烹調-素食丙級", "shared": ("food", "食品安全衛生及營養", "90010"),
              "version_note": "專業副本無封面，版次核對中。其餘 116 年版。"},
    "01000": {"name": "電器修護丙級", "shared": None,
              "version_note": "專業副本無封面，版次照官方檔名 010003A12，核對中。共同科目 116 年版。"},
    "11800": {"name": "電腦軟體應用丙級", "shared": ("info", "資訊相關職類共用工作項目", "90011"),
              "version_note": "專業是 115 年版（官方檔名 118003A14）；資訊共用和共同科目 116 年版。資訊共用 14 題要看圖，沒收。"},
    "07700": {"name": "烘焙食品丙級", "shared": ("food", "食品安全衛生及營養", "90010"),
              "version_note": "麵包、西點蛋糕、餅乾三項共用這份題庫。專業副本無封面，版次照官方檔名 077003A12，核對中。其餘 116 年版。"},
    "10000": {"name": "美容丙級", "shared": ("beauty", "美容美髮相關職類安全衛生共同科目", "90012"),
              "version_note": "專業和美容美髮共同副本無封面，版次照官方檔名 100003A15 與 900120A10，核對中。共同科目 116 年版。"},
    "01300": {"name": "工業配線丙級", "shared": None,
              "version_note": "專業是 115 年版（官方檔名 013003A13），識圖符號與電路圖題也收了。共同科目 116 年版。"},
    "01600": {"name": "自來水管配管丙級", "shared": None,
              "version_note": "專業和共同科目都是 116 年版（官方檔名 016003A13），管線符號與管路圖題也收了。"},
    "02000": {"name": "汽車修護丙級", "shared": None,
              "version_note": "專業副本無封面，版次照官方檔名 020003A11，核對中；測微器、煞車與電系符號圖題也收了。共同科目 116 年版。"},
    "14500": {"name": "機器腳踏車修護丙級", "shared": None,
              "version_note": "專業副本無封面，版次照官方檔名 145003A13，核對中；測微器、感知器與電器符號圖題也收了。共同科目 116 年版。"},
    "15100": {"name": "堆高機操作單一級", "shared": None,
              "version_note": "專業副本無封面，版次核對中；儀表警示燈、安全標貼與貨物標誌圖題也收了。共同科目 116 年版。"},
    "17800": {"name": "照顧服務員單一級", "shared": None,
              "version_note": "專業副本無封面，版次核對中；官方刪的 4 題沒收。共同科目 116 年版。"},
    "14900": {"name": "會計事務丙級", "shared": None,
              "version_note": "人工記帳、資訊兩項共用這份學科題庫。專業副本無封面，版次照官方檔名 149003A15，核對中。共同科目 116 年版。"},
    "02800": {"name": "工業電子丙級", "shared": None,
              "version_note": "專業副本無封面，版次照官方檔名 028003A11，核對中；電子電機符號與電路圖題也收了。共同科目 116 年版。"},
    "06100": {"name": "固定式起重機操作單一級", "shared": None,
              "version_note": "專業副本無封面，版次照官方檔名 061004A13，核對中；軸距與吊掛方法圖題也收了。共同科目 116 年版。"},
    "18100": {"name": "門市服務丙級", "shared": None,
              "version_note": "專業是 115 年公告版（官方檔名 181003A13），陳列與賣場平面圖題也收了。共同科目 116 年版。"},
    "118002": {"name": "電腦軟體應用乙級", "shared": ("info", "資訊相關職類共用工作項目", "90011", 9), "level": "b",
               "version_note": "專業是 115 年適用版（官方檔名 118002A15，含單選 626 題＋複選 150 題，Excel、Word 圖表題也收了）；資訊共用和共同科目 116 年版。資訊共用 14 題要看圖，沒收。"},
    "12000": {"name": "電腦硬體裝修丙級", "shared": ("info", "資訊相關職類共用工作項目", "90011"),
              "version_note": "專業、資訊共用和共同科目都是 116 年版（官方檔名 120003A13），識圖符號、電路波形與程式碼圖題也收了。資訊共用 14 題要看圖，沒收。"},
    "007002": {"name": "室內配線乙級", "level": "b",
               "version_note": "專業和共同科目都是 116 年版（官方檔名 007002A16，含單選 596 題＋複選 243 題），電工符號與電路圖題也收了。"},
    "06700": {"name": "女子美髮丙級", "shared": ("beauty", "美容美髮相關職類安全衛生共同科目", "90012"),
              "version_note": "專業是 115 年版（官方檔名 067003A13）；美容美髮共同副本無封面（900120A10），版次核對中。共同科目 116 年版。"},
    "100002": {"name": "美容乙級", "shared": ("beauty", "美容美髮相關職類安全衛生共同科目", "90012", 16), "level": "b",
               "version_note": "專業副本無封面，版次照官方檔名 100002A14，核對中（含單選 544 題＋複選 161 題）；美容美髮共同副本無封面（900120A10）。共同科目 116 年版。"},
    "06000": {"name": "男子理髮丙級", "shared": ("beauty", "美容美髮相關職類安全衛生共同科目", "90012"),
              "version_note": "專業副本無封面，版次照官方檔名 060003A12，核對中；美容美髮共同副本無封面（900120A10），版次核對中。共同科目 116 年版。"},
}
COMMON_CODES = ["90006", "90007", "90008", "90009"]

import importlib.util as _ilu
_spec = _ilu.spec_from_file_location("career_data", ROOT / "scripts/career-data.py")
_cd = _ilu.module_from_spec(_spec)
_spec.loader.exec_module(_cd)
CAREER = _cd.CAREER
CSS_VER = "trim1"
def exam_taxonomy():
    """分類單一來源：app.js EXAMS 的排列順序與 group（2026-12-27 重整，見 README「職類分類」）。
    回傳 (順序清單, {代號: 類群})；app.js 改分類，落地頁/頁尾重產自動跟上。"""
    text = (ROOT / "app.js").read_text(encoding="utf-8")
    pairs = re.findall(r'^  "(\d{5,6})": \{[^}]*group:"([^"]+)"', text, re.M)
    m = re.search(r'const EXAM_ORDER = \[([^\]]+)\]', text)
    order = re.findall(r'"(\d{5,6})"', m.group(1)) if m else [c for c, _ in pairs]
    return order, dict(pairs)


def grouped_links(codes, groups, link_of):
    """依類群分行輸出連結：類群名：科・科<br>（codes 已照分類順序排）。"""
    lines, cur, buf = [], None, []
    for c in codes:
        g = groups.get(c, "其他類")
        if g != cur:
            if buf:
                lines.append(f"{cur}：" + "・".join(buf))
            cur, buf = g, []
        buf.append(link_of(c))
    if buf:
        lines.append(f"{cur}：" + "・".join(buf))
    return "<br>\n".join(lines)



def try_questions(pro):
    """試做 5 題：跨章節各挑第一題；有含圖題就把第 3 題換成含圖題，圖也要練得到。
    答案直接取題庫，不另寫。"""
    seen, picked = set(), []
    for q in pro:
        if q["section"] not in seen:
            seen.add(q["section"]); picked.append(q)
        if len(picked) == 5:
            break
    if len(picked) < 5:
        for q in pro:
            if q not in picked:
                picked.append(q)
            if len(picked) == 5:
                break
    img = next((q for q in pro if q.get("images") or q.get("option_images")), None)
    if img and img not in picked and len(picked) == 5:
        picked[2] = img
    multi = next((q for q in pro if isinstance(q["answer"], list)), None)
    if multi and multi not in picked and len(picked) == 5:
        picked[4] = multi  # 乙級試做要練得到複選題
    out = []
    for q in picked:
        item = {k: q[k] for k in ("id", "subject", "section", "stem", "options", "answer")}
        for k in ("images", "option_images"):
            if q.get(k):
                item[k] = ["/" + s.lstrip("/") for s in q[k]]
        out.append(item)
    return out


def try_block(code, name, pro):
    """先試做 5 題：第一題直接出現在頁面上，資料內嵌 JSON＋外部 try.js（CSP 相容）。"""
    data = json.dumps({"code": code, "questions": try_questions(pro)},
                      ensure_ascii=False).replace("</", "<\\/")
    return (
        '    <section class="try-box" aria-label="先試做 5 題">\n'
        f'      <h2>先試 5 題</h2>\n'
        '      <div id="try-box"></div>\n'
        f'      <script type="application/json" id="try-data">{data}</script>\n'
        '    </section>\n')


def esc(s):
    return html.escape(str(s), quote=True)


def diag_row(code):
    """診斷入口（2026-12-30 工具化）：guide/exam 首屏附近，連 start=diag。"""
    return (f'      <a class="row" href="/?exam={code}&start=diag"><span class="row-main">'
            f'<strong>20 題診斷</strong><small>估離 60 分及格差多少</small></span>'
            f'<span class="row-go">›</span></a>\n')


def return_block(code):
    """文末回訪理由（2026-12-30 工具化，12-31 瘦身）：到期錯題＋行事曆提醒（報名提醒只在頁首出現一次）。
    錯題入口連 start=wrong（沒錯題時 app 顯示空錯題本＋去練習）；.ics 由 try.js 產生。"""
    return f'''    <h2>明天回來練</h2>
    <div class="rows">
      <a class="row" href="/?exam={code}&start=wrong"><span class="row-main"><strong>練到期錯題</strong><small>答錯排明天複習；還沒錯題先練 5 題</small></span><span class="row-go">›</span></a>
      <button type="button" class="row" data-ics="{code}"><span class="row-main"><strong>每天 20:00 提醒我練</strong><small>下載行事曆提醒，每天一次</small></span><span class="row-go">›</span></button>
    </div>
'''


def chapter_rows(questions, code, with_subject=False, chart_label=""):
    """依章節分組計數，產生可點的章節列（橫條＋題數，數字實算）。

    每一列連到 /?exam=<代號>&chapter=<章節>，進站直接練那章（2026-12-18）。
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
            section = key[1]
        else:
            label = section = key[0]
        rows.append((label, section, counts[key]))
    if not rows:
        return ""
    max_n = max(n for _, _, n in rows)
    parts = [f'    <div class="section-list" role="group" '
             f'aria-label="{esc(chart_label)}，共 {sum(n for _, _, n in rows):,} 題，'
             f'最多的是{esc(max(rows, key=lambda r: r[2])[0])} {max_n} 題">']
    for label, section, n in rows:
        w = max(4, round(n / max_n * 100))
        href = f"/?exam={code}&chapter={urllib.parse.quote(section)}"
        parts.append(
            f'      <a class="bar-row chapter-link" data-count="{n}" href="{href}"'
            f' aria-label="練{esc(label)}，共 {n} 題">'
            f'<span class="chapter-name">{esc(label)}</span><b>{n} 題</b>'
            f'<span class="chapter-meta">練這章 ›</span>'
            f'<i class="bar-track" aria-hidden="true">'
            f'<i class="bar-fill{" bar-max" if n == max_n else ""}" style="width:{w}%"></i></i></a>')
    parts.append("    </div>")
    return "\n".join(parts)

def main():
    bank = json.loads((ROOT / "data/questions.json").read_text(encoding="utf-8"))
    questions = bank["questions"]
    report = json.loads((ROOT / "data/validation-report.json").read_text(encoding="utf-8"))

    found = {q["exam"] for q in questions if q["exam"] not in ("common", "food", "info", "beauty")}
    tax_order, tax_group = exam_taxonomy()
    codes = [c for c in tax_order if c in found] + sorted(found - set(tax_order))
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
        meta = META.get(code, {})
        name, pro, total = e["name"], e["pro"], e["total"]
        rep = report.get(code, {})
        parsed, image_n = rep.get("parsed"), rep.get("image_flagged")
        excluded = ""
        if parsed and image_n:
            excluded = f"{image_n} 題要看圖，沒收（專業 {parsed} 收 {len(pro)}）。"
        elif parsed and parsed > len(pro):
            excluded = f"專業 {parsed} 收 {len(pro)}，其餘是官方刪的或題目有問題。"
        if meta.get("level") == "b":
            if e["shared"]:
                draw = e["shared"][3] if len(e["shared"]) > 3 else 16
                mock_comp = f"專業單選 {44-draw} 題＋複選 20 題＋{e['shared'][1]} {draw} 題＋共同科目每科 4 題，單選每題 1 分、複選每題 2 分（全對才給分）"
                total_note = f"題（專業 {len(pro):,}＋{e['shared'][1]} {len(e['shared_qs']):,}＋共同 {len(common):,}）"
            else:
                mock_comp = "專業單選 44 題＋複選 20 題＋共同科目每科 4 題，單選每題 1 分、複選每題 2 分（全對才給分）"
                total_note = f"題（專業 {len(pro):,}＋共同 {len(common):,}）"
        elif e["shared"]:
            mock_comp = f"專業 48 題＋{e['shared'][1]} 16 題＋共同科目每科 4 題"
            total_note = f"題（專業 {len(pro):,}＋{e['shared'][1]} {len(e['shared_qs']):,}＋共同 {len(common):,}）"
        else:
            mock_comp = "專業 64 題＋共同科目每科 4 題"
            total_note = f"題（專業 {len(pro):,}＋共同 {len(common):,}）"
        title = f"{name}學科題庫｜證照刷題"
        desc = (f"{name}學科題庫共 {total:,} 題，免費、免註冊。一次練 5 題不限次，"
                f"20 題診斷估離 60 分及格差多少，錯題到期排回來。")
        url = f"{SITE}/exam/{code}/"
        others = grouped_links(
            [c for c in exams if c != code], tax_group,
            lambda c: f'<a href="/exam/{c}/">{esc(exams[c]["name"])}</a>')
        guide_code = code if (ROOT / "guide" / code / "index.html").exists() else ("07602" if code == "07601" and (ROOT / "guide" / "07602" / "index.html").exists() else None)
        guide_anchor = ("中餐烹調丙級學科怎麼準備（葷食素食差在哪）"
                        if guide_code == "07602" else f"{name}學科怎麼準備")
        guide_link = (f'    <p class="body">先看重點：<a href="/guide/{guide_code}/">{esc(guide_anchor)}</a></p>\n' if guide_code else "")
        footer_guide = (f'學科怎麼準備：<a href="/guide/{guide_code}/">{esc(guide_anchor)}</a><br>\n' if guide_code else "")
        career_code = code if code in CAREER else ("07602" if code == "07601" else None)
        career_row = (f'      <a class="row" href="/guide/{career_code}/#after"><span class="row-main"><strong>考過能做什麼</strong>'
                      f'<small>{esc(CAREER[career_code]["exam_line"])}。工作、薪水、往上怎麼走看這段</small></span><span class="row-go">›</span></a>\n'
                      if career_code else "")
        food_block = ""
        if e["shared"]:
            food_block = (f'    <h3>{e["shared"][1]}（{len(e["shared_qs"]):,} 題）</h3>\n'
                          f'{chapter_rows(e["shared_qs"], code, chart_label=e["shared"][1] + "各章題數")}\n')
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
<meta name="theme-color" content="#f7f5ef">
<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16.png">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">
<link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png">
<link rel="icon" type="image/png" sizes="512x512" href="/favicon-512.png">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="stylesheet" href="/style.css?v={CSS_VER}">
<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{{"token": "5f216d6a42d34ca794565135b624356e"}}'></script>
<script defer src="/analytics.js"></script>
</head>
<body class="has-sticky-cta">
<header class="topbar">
  <div class="topbar-inner">
    <div class="brand"><a href="/" style="color:inherit;text-decoration:none">證照刷題</a></div>
  </div>
</header>
<main class="landing">
  <div class="landing-left">
      <h1>{esc(name)}學科題庫</h1>
    <div class="bigstat"><span>{total:,}</span><small>{esc(total_note)}</small></div>
    <p class="body">{esc(name)}學科題庫，線上免費刷。一次 5 題，不限次，免註冊。</p>
    <a class="primary landing-cta" href="/?exam={code}&start=practice">開始練 5 題 →</a>
{try_block(code, name, pro)}
{guide_link}
    <div class="rows">
      <div class="row static"><span class="row-main"><strong>模擬考 80 題・100 分鐘</strong><small>{esc(mock_comp)}，60 分及格，每天 1 次</small></span></div>
{diag_row(code)}{career_row}      <a class="row" href="/?exam={code}&start=pro"><span class="row-main"><strong>116 年第 1 梯次 1/4～1/13 報名</strong><small>留 Email 提醒你，免費，不寄廣告</small></span><span class="row-go">›</span></a>
    </div>
    <details class="fold"><summary>題目從哪裡來</summary><div class="fold-body">
    <p class="body">題目來自技能檢定中心公開題庫。{esc(excluded)}{esc(e["version_note"])}</p>
    </div></details>
{return_block(code)}  </div>
  <div class="landing-right">
    <h2>章節題數</h2>
    <details class="fold"><summary>全部章節</summary><div class="fold-body">
    <h3>專業科目（{len(pro):,} 題）</h3>
{chapter_rows(pro, code, chart_label=name + "專業科目各章題數")}
{food_block}    <details class="fold"><summary>共同科目（{len(common):,} 題）</summary><div class="fold-body">
{chapter_rows(common, code, with_subject=True, chart_label="共同科目各科題數")}
    <p class="note">共同科目 {sum(report.get(c, {}).get('image_flagged', 0) for c in COMMON_CODES)} 題要看圖，沒收。</p>
    </div></details>
    </div></details>
  </div>
</main>
<div class="sticky-cta"><a href="/?exam={code}&start=practice">開始練 5 題 →</a></div>
<footer>{footer_guide}<details class="fold"><summary>其他科的題庫</summary><div class="fold-body">{others}</div></details>
不是官方網站，規定以技能檢定中心公告為準・<a href="mailto:mumu9988@muse.ai">聯絡信箱</a><br>流量統計不蒐集個人資料。</footer>
<script src="/try.js?v={CSS_VER}"></script>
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
    for gdir in sorted((ROOT / "guide").glob("*/index.html")) if (ROOT / "guide").exists() else []:
        urls.append(f"""  <url>
    <loc>{SITE}/guide/{gdir.parent.name}/</loc>
    <lastmod>{today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>""")
    if (ROOT / "subsidy" / "index.html").exists():
        urls.append(f"""  <url>
    <loc>{SITE}/subsidy/</loc>
    <lastmod>{today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>""")
    (ROOT / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "\n".join(urls) + "\n</urlset>\n", encoding="utf-8")
    print(f"sitemap.xml 共 {len(urls)} 條")

    # 首頁頁尾職類連結（文字連結、非按鈕排），介於 markers 之間自動同步
    index = ROOT / "index.html"
    text = index.read_text(encoding="utf-8")
    links = grouped_links(list(exams), tax_group,
                          lambda c: f'<a href="/exam/{c}/">{esc(exams[c]["name"])}</a>')
    block = f"<!-- exam-links:start -->\n{links}<br>\n<!-- exam-links:end -->"
    new_text, n = re.subn(r"<!-- exam-links:start -->.*?<!-- exam-links:end -->",
                          block, text, flags=re.S)
    if n == 1 and new_text != text:
        index.write_text(new_text, encoding="utf-8")
        print("index.html 頁尾職類連結已同步")
    elif n != 1:
        print("警告：index.html 找不到 exam-links markers，頁尾未同步", file=sys.stderr)


if __name__ == "__main__":
    main()
