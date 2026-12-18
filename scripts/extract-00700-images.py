#!/usr/bin/env python3
"""從 00700 官方 PDF 副本裁出含圖題的圖（電工符號/電路圖），產出圖片檔與對照表。

需要 PyMuPDF（pip install pymupdf pillow）；平常改題庫不用跑這支，
只有換版次 PDF 時重跑。產出：
  data/img/00700/<題號>-s<n>.webp   題幹附圖
  data/img/00700/<題號>-o<n>.webp   選項附圖
  data/image-questions-00700.json   題號 -> {images, option_images, stem_fix}
parse_questions.py 讀對照表，把有圖的排除題收回可用題庫。

歸屬方法：PDF 內嵌圖依座標歸到「它前面最近的題號」；再以 ① 位置分
題幹圖（① 之前）/ 選項圖（① 之後，依序對到空選項）。
少數版面特殊題用 OVERRIDES 明確指定（逐題人工核對過）。
"""
import json, pathlib, re, sys
import pymupdf

ROOT = pathlib.Path(__file__).resolve().parent.parent
PDF = ROOT / "sources" / "00700_mirror_onlinetest.pdf"
IMG_DIR = ROOT / "data" / "img" / "00700"
MANIFEST = ROOT / "data" / "image-questions-00700.json"
CODE = "00700"

# 逐題人工核對後的特殊指定：題號 -> ("stem", [圖序]) 或 ("options", [選項序(0起), ...])
# 圖序 = 該題所有圖依閱讀順序（頁、y、x）的編號
OVERRIDES = {
    # 電流表符號在題幹句中、電路圖在選項下方，兩張都是題幹圖
    "00700-03-29": ("stem", [1]),  # 只留電路圖，句中的 A0 符號圖由題幹文字交代
    # 已收錄但選項缺 √3 圖（選項文字不完整），補選項圖
    "00700-11-24": ("options", [1]),
    "00700-13-4": ("options", [1]),
    "00700-13-5": ("options", [1, 3]),
    # 已收錄，題幹的斷路器符號圖補上
    "00700-01-45": ("stem", [0]),
    "00700-01-46": ("stem", [0]),
    "00700-01-47": ("stem", [0]),
}

# 題幹裡符號被抽掉留下的空缺，補成看得懂的句子（圖顯示在題幹下方）
STEM_FIXES = {
    "符號， 為下列何者？": "符號，下圖為下列何者？",
    "符號， 為": "符號，下圖為",
}
STEM_FIX_EXACT = {
    "00700-03-29": "如下圖所示三相三線平衡電路，I＝80 安培，CT 比值為 100/5，則 A0 電流表指示值為多少安培？",
}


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
                m = re.search(r"00700.*工作項目(\d+)：", compact)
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
    qs, _ = parse(PDF, CODE, "室內配線丙級（專業）", "professional", CODE)
    by_id = {q["id"]: q for q in qs}
    excluded = [q["id"] for q in qs if q["image"]]
    targets = excluded + [q for q in OVERRIDES if q not in excluded]

    doc = pymupdf.open(PDF)
    starts, markers, images = locate(doc)
    assigned = assign(starts, images)

    IMG_DIR.mkdir(parents=True, exist_ok=True)
    manifest, problems = {}, []
    for qid in targets:
        q = by_id[qid]
        figs = assigned.get(qid, [])
        if not figs:
            problems.append(f"{qid} 找不到圖")
            continue
        if qid in OVERRIDES:
            kind, idxs = OVERRIDES[qid]
            stem_figs = [figs[i] for i in idxs] if kind == "stem" else []
            opt_figs = [(idxs[i], figs[i]) for i in range(len(idxs))] if kind == "options" else []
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
            entry["images"].append(f"data/img/00700/{name}")
        for oi, (pno, rect) in opt_figs:
            name = f"{qid}-o{oi + 1}.webp"
            render(doc, pno, rect, IMG_DIR / name)
            entry["option_images"][oi] = f"data/img/00700/{name}"
        if qid in STEM_FIX_EXACT:
            entry["stem_fix"] = STEM_FIX_EXACT[qid]
        else:
            stem = q["stem"]
            for old, new in STEM_FIXES.items():
                stem = stem.replace(old, new)
            if stem != q["stem"]:
                entry["stem_fix"] = stem
        manifest[qid] = entry
        print(qid, "stem圖", len(entry["images"]),
              "選項圖", [i + 1 for i, p in enumerate(entry["option_images"]) if p],
              "|", q["stem"][:40], "|", q["options"], "ans", q["answer"])

    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\n排除題 {len(excluded)}，收回 {sum(1 for q in excluded if q in manifest)}，"
          f"另補已收錄題 {len(manifest) - sum(1 for q in excluded if q in manifest)}，問題 {problems}")


if __name__ == "__main__":
    main()
