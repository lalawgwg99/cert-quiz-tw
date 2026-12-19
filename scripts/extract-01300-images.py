#!/usr/bin/env python3
"""從 01300 官方 PDF 副本裁出含圖題的圖（電工符號/電路圖），產出圖片檔與對照表。

需要 PyMuPDF（pip install pymupdf pillow）；平常改題庫不用跑這支，
只有換版次 PDF 時重跑。產出：
  data/img/01300/<題號>-s<n>.webp   題幹附圖
  data/img/01300/<題號>-o<n>.webp   選項附圖
  data/image-questions-01300.json   題號 -> {images, option_images, stem_fix}
parse_questions.py 讀對照表，把有圖的排除題收回可用題庫。

歸屬方法：PDF 內嵌圖依座標歸到「它前面最近的題號」；再以 ① 位置分
題幹圖（① 之前）/ 選項圖（① 之後，依序對到空選項）。
少數版面特殊題用 OVERRIDES 明確指定（逐題人工核對過）。
"""
import json, pathlib, re, sys
import pymupdf

ROOT = pathlib.Path(__file__).resolve().parent.parent
PDF = ROOT / "sources" / "01300_mirror_onlinetest.pdf"
IMG_DIR = ROOT / "data" / "img" / "01300"
MANIFEST = ROOT / "data" / "image-questions-01300.json"
CODE = "01300"

# 逐題人工核對後（2026-12-19 對照表逐題看圖）的特殊指定：
# 題號 -> (題幹圖序清單, [(選項序0起, 圖序), ...])；圖序 = 該題所有圖依閱讀順序編號
OVERRIDES = {
    # 06-5：小 Y 符號圖在選項1（文字修正補 Y，不掛圖），大電路圖是題幹圖
    "01300-06-5": ([1], []),
}
# 只做文字修正、不掛圖的題（符號是 Y/√/φ/± 等小圖，補回文字比掛圖好讀；
# 逐題對原頁核對過）。值 = {"stem": 新題幹, "options": 新選項清單}（可只給一項）
TEXT_FIXES = {
    "01300-01-41": {"stem": "電子裝置中，下圖符號表示"},
    "01300-02-5": {"options": ["φ2.6～2.8", "φ3.0～3.4", "φ3.6～3.8", "φ4.0～4.2"]},
    "01300-04-59": {"stem": "三只單相 220V/110V 之變壓器，一次接成 Y，二次接成△，一次側線電壓為 220V 時，其二次側電壓應為"},
    "01300-04-83": {"stem": "可使用 Y－△起動器之電動機為"},
    "01300-04-85": {"options": ["V", "Y", "雙 Y", "雙△"]},
    "01300-04-86": {"stem": "感應電動機採用 Y－△起動時，其起動電流為△接之",
                    "options": ["3 倍", "1/3 倍", "1/√3 倍", "相等"]},
    "01300-04-121": {"options": ["±1%", "±5%", "±10%", "±15%"]},
    "01300-05-7": {"options": ["直熱式熱電偶檢出裝置", "傍熱式熱電偶裝置",
                               "直熱式電阻溫度之檢出裝置", "光電式溫度之檢出裝置"]},
    "01300-05-47": {"options": ["100/√2 V", "100V", "100√2 V", "200V"]},
    "01300-05-51": {"stem": "三相 Y 型負載達平衡時，若測出相電流為 10A，則線電流為"},
    "01300-05-57": {"options": ["100V", "220V", "220√2 V", "220/√2 V"]},
    "01300-05-63": {"options": ["3 倍", "√3 倍", "1/3 倍", "1/√3 倍"]},
    "01300-05-72": {"stem": "Y 連接之三相平衡負載，若改為△連接，則其功率將為",
                    "options": ["不變", "原來的 1/3 倍", "原來的 3 倍", "原來的 1/√3 倍"]},
    "01300-05-73": {"options": ["2√3 倍", "√3 倍", "3 倍", "2 倍"]},
    "01300-05-90": {"options": ["√2 倍", "π倍", "1/√2 倍", "√2π 倍"]},
    "01300-05-95": {"stem": "三相 Y 連接之電阻負載，若改為△連接，則功率為原來 Y 連接時之"},
    "01300-06-5": {"options": ["Y－△啟動控制", "正逆轉控制", "斷續動作控制", "ON、OFF 起動控制"]},
    "01300-06-32": {"options": ["Y－△起動", "二次電阻起動", "自耦變壓器起動", "全壓起動"]},
    "01300-06-34": {"options": ["Y－△起動器", "二次電阻起動器", "電抗起動器", "自耦變壓器起動"]},
}
# 文字修正題若同時是含圖排除題（01-41、04-85、05-7、06-5），仍要掛圖（04-85 除外：
# 兩張 Y 小圖已補成文字，不掛圖）
NO_IMAGE = {"01300-04-85"}


def locate(doc):
    """回傳 starts[(page,y,section,num)]、markers{題號:(page,y,x)}、images[(page,rect)]"""
    starts, markers, images = [], {}, []
    section = None
    for pno, page in enumerate(doc):
        for block in page.get_text("dict")["blocks"]:
            if block["type"] == 1:
                images.append((pno, pymupdf.Rect(block["bbox"])))
                continue
            for line in block["lines"]:
                txt = "".join(s["text"] for s in line["spans"]).strip()
                compact = re.sub(r"\s+", "", txt)
                m = re.search(r"01300.*工作項目(\d+)：", compact)
                if m:
                    section = m.group(1).zfill(2)
                qm = re.match(r"^(\d+)\.\s*\(([1-4])\)", txt)
                if qm and section:
                    starts.append((pno, line["bbox"][1], section, int(qm.group(1))))
    starts.sort()
    # 每題的 ① 位置（分題幹圖/選項圖用）
    for pno, page in enumerate(doc):
        for inst in page.search_for("①"):
            cand = None
            for s in starts:
                if (s[0], s[1]) <= (pno, inst.y0 + 2):
                    cand = s
                else:
                    break
            if cand:
                qid = f"{CODE}-{cand[2]}-{cand[3]}"
                if qid not in markers:  # 只取該題第一個 ①
                    markers[qid] = (pno, inst.y0, inst.x0)
    return starts, markers, images


def assign(starts, images):
    out = {}
    for pno, rect in images:
        cand = None
        for s in starts:
            if (s[0], s[1]) <= (pno, rect.y0 + 2):
                cand = s
            else:
                break
        if cand:
            out.setdefault(f"{CODE}-{cand[2]}-{cand[3]}", []).append((pno, rect))
    for v in out.values():
        v.sort(key=lambda t: (t[0], round(t[1].y0 / 10), t[1].x0))
    return out


def render(doc, pno, rect, path):
    pad = 0.8
    clip = pymupdf.Rect(rect.x0 - pad, rect.y0 - pad, rect.x1 + pad, rect.y1 + pad)
    zoom = 4 if rect.width < 80 else (3 if rect.width < 200 else 2.5)
    pix = doc[pno].get_pixmap(clip=clip, matrix=pymupdf.Matrix(zoom, zoom))
    pix.save(str(path.with_suffix(".png")))
    from PIL import Image
    im = Image.open(path.with_suffix(".png")).convert("RGB")
    im.save(path, "WEBP", quality=90)
    path.with_suffix(".png").unlink()
    return im.size


def main():
    sys.path.insert(0, str(ROOT / "scripts"))
    from parse_questions import parse
    qs, _ = parse(PDF, CODE, "工業配線丙級（專業）", "professional", CODE)
    by_id = {q["id"]: q for q in qs}
    excluded = [q["id"] for q in qs if q["image"]]
    targets = excluded + [q for q in list(OVERRIDES) + list(TEXT_FIXES) if q not in excluded]

    doc = pymupdf.open(PDF)
    starts, markers, images = locate(doc)
    assigned = assign(starts, images)

    IMG_DIR.mkdir(parents=True, exist_ok=True)
    manifest, problems = {}, []
    for qid in targets:
        q = by_id[qid]
        figs = assigned.get(qid, [])
        if not figs and qid in excluded and qid not in NO_IMAGE:
            problems.append(f"{qid} 找不到圖")
            continue
        if qid in NO_IMAGE or (qid in TEXT_FIXES and qid not in excluded and qid not in OVERRIDES):
            stem_figs, opt_figs = [], []  # 只補文字，不掛圖
        elif qid in OVERRIDES:
            stem_idxs, opt_pairs = OVERRIDES[qid]
            stem_figs = [figs[i] for i in stem_idxs]
            opt_figs = [(oi, figs[fi]) for oi, fi in opt_pairs]
        else:
            mk = markers.get(qid)
            stem_figs, opt_raw = [], []
            for pno, rect in figs:
                # 題幹圖在 ① 之前：上一頁/上方，或與 ① 同行且在它左邊（符號嵌在題幹句中）
                cy = (rect.y0 + rect.y1) / 2
                before = mk and (pno < mk[0] or (pno == mk[0] and
                                 (cy < mk[1] - 2 or (abs(cy - (mk[1] + 6)) < 14 and rect.x1 <= mk[2] + 2))))
                (stem_figs if before else opt_raw).append((pno, rect))
            empty = [i for i, o in enumerate(q["options"]) if not o.strip()]
            if not empty and len(opt_raw) == 1 and not stem_figs:
                # 選項全是文字、只有一張圖：必是題幹圖（圖在選項下方或跨頁時 ① 判斷會失準）
                stem_figs, opt_raw = opt_raw, []
            if len(opt_raw) != len(empty):
                problems.append(f"{qid} 選項圖 {len(opt_raw)} 張 vs 空選項 {len(empty)} 個 {q['options']}")
                continue
            opt_figs = list(zip(empty, opt_raw))
        entry = {"images": [], "option_images": [None, None, None, None]}
        for n, (pno, rect) in enumerate(stem_figs, 1):
            name = f"{qid}-s{n}.webp"
            render(doc, pno, rect, IMG_DIR / name)
            entry["images"].append(f"data/img/01300/{name}")
        for oi, (pno, rect) in opt_figs:
            name = f"{qid}-o{oi + 1}.webp"
            render(doc, pno, rect, IMG_DIR / name)
            entry["option_images"][oi] = f"data/img/01300/{name}"
        fix = TEXT_FIXES.get(qid, {})
        if fix.get("stem"):
            entry["stem_fix"] = fix["stem"]
        if fix.get("options"):
            entry["options_fix"] = fix["options"]
        manifest[qid] = entry
        print(qid, "stem圖", len(entry["images"]),
              "選項圖", [i + 1 for i, p in enumerate(entry["option_images"]) if p],
              "|", q["stem"][:40], "|", q["options"], "ans", q["answer"])

    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\n排除題 {len(excluded)}，收回 {sum(1 for q in excluded if q in manifest)}，"
          f"另補已收錄題 {len(manifest) - sum(1 for q in excluded if q in manifest)}，問題 {problems}")


if __name__ == "__main__":
    main()
