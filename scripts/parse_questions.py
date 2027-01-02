#!/usr/bin/env python3
"""Parse official 技能檢定學科測試參考資料 PDFs (via pdftotext -layout) into JSON.
Questions with missing image/symbol content (empty option or empty 「」 in stem)
are flagged image=True and excluded from the usable bank, listed in report.
"""
import json, re, subprocess, pathlib, collections

ROOT = pathlib.Path(__file__).resolve().parent.parent
SOURCES = [
    # file, code, subject, kind, exam (professional code or "common")
    # 116 年版官方文件副本（onlinetest.tw 公開鏡像，2026-12-14 抓取）
    ("00100_mirror_onlinetest.pdf", "00100", "冷凍空調裝修丙級（專業）", "professional", "00100"),
    ("00700_mirror_onlinetest.pdf", "00700", "室內配線丙級（專業）", "professional", "00700"),
    ("07602_mirror_onlinetest.pdf", "07602", "中餐烹調-葷食丙級（專業）", "professional", "07602"),
    ("07601_mirror_onlinetest.pdf", "07601", "中餐烹調-素食丙級（專業）", "professional", "07601"),
    ("01000_mirror_onlinetest.pdf", "01000", "電器修護丙級（專業）", "professional", "01000"),
    ("11800_mirror_onlinetest.pdf", "11800", "電腦軟體應用丙級（專業）", "professional", "11800"),
    ("07700_mirror_onlinetest.pdf", "07700", "烘焙食品丙級（專業）", "professional", "07700"),
    ("10000_mirror_onlinetest.pdf", "10000", "美容丙級（專業）", "professional", "10000"),
    ("01300_mirror_onlinetest.pdf", "01300", "工業配線丙級（專業）", "professional", "01300"),
    ("01600_mirror_onlinetest.pdf", "01600", "自來水管配管丙級（專業）", "professional", "01600"),
    ("02000_mirror_onlinetest.pdf", "02000", "汽車修護丙級（專業）", "professional", "02000"),
    ("14500_mirror_onlinetest.pdf", "14500", "機器腳踏車修護丙級（專業）", "professional", "14500"),
    ("15100_mirror_ilabor.pdf", "15100", "堆高機操作單一級（專業）", "professional", "15100"),
    ("17800_mirror_onlinetest.pdf", "17800", "照顧服務員單一級（專業）", "professional", "17800"),
    ("14900_mirror_onlinetest.pdf", "14900", "會計事務丙級（專業）", "professional", "14900"),
    ("02800_mirror_onlinetest.pdf", "02800", "工業電子丙級（專業）", "professional", "02800"),
    ("06100_mirror_onlinetest.pdf", "06100", "固定式起重機操作單一級（專業）", "professional", "06100"),
    ("18100_mirror_onlinetest.pdf", "18100", "門市服務丙級（專業）", "professional", "18100"),
    ("12000_mirror_onlinetest.pdf", "12000", "電腦硬體裝修丙級（專業）", "professional", "12000"),
    ("06700_mirror_onlinetest.pdf", "06700", "女子美髮丙級（專業）", "professional", "06700"),
    ("06000_mirror_onlinetest.pdf", "06000", "男子理髮丙級（專業）", "professional", "06000"),
    # 乙級：代號用官方級別代號（職類代號＋級別碼 2）與丙級區分；第 6 欄是 PDF 頁首印的職類代號
    ("11800b_mirror_onlinetest.pdf", "118002", "電腦軟體應用乙級（專業）", "professional", "118002", "11800"),
    ("00700b_mirror_onlinetest.pdf", "007002", "室內配線乙級（專業）", "professional", "007002", "00700"),
    ("10000b_mirror_onlinetest.pdf", "100002", "美容乙級（專業）", "professional", "100002", "10000"),
    ("90012_mirror_onlinetest.pdf", "90012", "美容美髮相關職類安全衛生共同科目（美容美髮共同）", "common", "beauty"),
    ("90011_mirror_onlinetest.pdf", "90011", "資訊相關職類共用工作項目（資訊類共同）", "common", "info"),
    ("90010_mirror_onlinetest.pdf", "90010", "食品安全衛生及營養（食品類共同）", "common", "food"),
    ("90006_mirror_onlinetest.pdf", "90006", "職業安全衛生（共同）", "common", "common"),
    ("90007_mirror_onlinetest.pdf", "90007", "工作倫理與職業道德（共同）", "common", "common"),
    ("90008_mirror_onlinetest.pdf", "90008", "環境保護（共同）", "common", "common"),
    ("90009_mirror_onlinetest.pdf", "90009", "節能減碳（共同）", "common", "common"),
]

# 14500 官方 PDF 工作項目 05/07 標題被截斷（煞車系統相／懸吊、傳動），
# 依同份文件 03/04/06「…相關裝備」格式補全顯示名，題目文字不動。
SECTION_FIX = {"14500": {"05": "檢查、調整及更換煞車系統相關裝備",
                         "07": "檢查、調整及更換懸吊、傳動系統相關裝備"}}
# 空格在句首題型（選項在前、題幹後半黏在選項④後）：逐題對官方原頁收回，
# stem 補空格、options 去掉黏住的後半句。只收已逐題核對的題目。
BLANK_STEM_FIX = {
    ("06700", "01", 13): ("（　）的觸覺最敏銳。", ["鼻子", "指尖", "頭皮", "背部"]),
    ("06700", "01", 41): ("（　）不會感到疲勞，可以長時間工作。", ["內臟肌", "骨骼肌", "心肌", "平滑肌"]),
    ("06700", "01", 45): ("（　）血型者，是全能給血者。", ["Ａ型", "Ｂ型", "ＡＢ型", "Ｏ型"]),
    ("06700", "01", 46): ("（　）血型者，是全能受血者。", ["Ａ型", "Ｂ型", "ＡＢ型", "Ｏ型"]),
    ("06700", "04", 33): ("（　）是顧客對美髮師能力的第一印象。", ["洗髮", "燙髮", "染髮", "整髮"]),
    ("06700", "07", 5): ("（　）並不是燙捲頭髮的目的。", ["增加視覺髮量感", "增加蓬鬆", "修飾臉型頭型", "破壞髮質"]),
    ("100002", "03", 3): ("（　）不但會破壞細胞膜，並且具有使蛋白質及酵素產生變化的特性，可說是皮膚老化的一大元凶。", ["玻璃醣醛酸", "保濕因子", "過氧化脂質", "磷脂質"]),
}
HEADER = re.compile(r'(\d{5})\s*(.+?)\s*工作項目\s*(\d+)：([^\n]+)')
# 答案單選 (3)、複選 (34)/(1234)（乙級複選題，官方 PDF 多位數格式）
QSTART = re.compile(r'^(\d+)\.\s*\(\s*([1-4]{1,4})\s*\)\s*(.*)$')
CIRCLED = "①②③④"

def clean(s):
    s = s.replace("\f", " ")
    s = re.sub(r'\s+', ' ', s).strip()
    # remove spaces between CJK chars introduced by layout? keep simple: remove space before punctuation
    s = re.sub(r'\s+([，。？、；：％%）])', r'\1', s)
    s = re.sub(r'([（])\s+', r'\1', s)
    s = re.sub(r'(?<=[\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])', '', s)
    return s

def parse(pdf_path, code, subject, kind, exam="common", header_code=None):
    text = subprocess.run(["pdftotext", "-layout", str(pdf_path), "-"],
                          capture_output=True, text=True, check=True).stdout
    lines = text.splitlines()
    questions, failures = [], []
    section = None
    section_cont = False  # 工作項目名稱在 PDF 換行（如 90010），下一行是續行
    cur = None  # dict with num, ans, buf(list), section
    def flush():
        nonlocal cur
        if cur is None:
            return
        raw = clean(" ".join(cur["buf"]))
        # split options by circled numbers
        parts = re.split(r'[①②③④]', raw)
        if len(parts) != 5:
            failures.append({**cur_meta(cur), "reason": f"選項切分失敗 parts={len(parts)}", "raw": raw[:200]})
            cur = None; return
        stem = parts[0].strip()
        options = [p.strip().rstrip('。').strip() for p in parts[1:]]
        # trailing 。 on last option already stripped; also strip trailing period variants
        image = False
        reasons = []
        if any(o == "" for o in options):
            image = True; reasons.append("有選項為空（符號/圖片選項）")
        if re.search(r'「\s*」', stem) or "如下圖" in stem or "下圖" in stem or "如圖" in stem or "左圖" in stem or "右圖" in stem or "上圖" in stem or stem == "代表" or "圖上表示" in stem or re.search(r"符號，\s*為", stem) or "圖示表示" in stem or "流程圖" in stem or "程式片段" in stem or "程式之片段" in stem or re.search(r"下列\s*(C/C\+\+|Python)\s*程式", stem):
            image = True; reasons.append("題幹含圖/符號")
        if stem == "" and (code, cur["section_no"], cur["num"]) in BLANK_STEM_FIX:
            stem, options = BLANK_STEM_FIX[(code, cur["section_no"], cur["num"])]
            options = list(options)
        if stem == "":
            failures.append({**cur_meta(cur), "reason": "空題幹", "raw": raw[:200]}); cur = None; return
        if "刪題" in stem or ("刪除" in stem and len(stem) < 12):
            failures.append({**cur_meta(cur), "reason": "官方刪除題", "raw": raw[:200]}); cur = None; return
        q = {
            "id": f"{code}-{cur['section_no']}-{cur['num']}",
            "code": code, "subject": subject, "kind": kind, "exam": exam,
            "section_no": cur["section_no"], "section": cur["section"],
            "num": cur["num"], "stem": stem, "options": options,
            "answer": cur["ans"], "image": image,
        }
        if image:
            q["image_reason"] = "；".join(reasons)
        questions.append(q)
        cur = None
    def cur_meta(c):
        return {"code": code, "section": c["section"], "num": c["num"]}
    for line in lines:
        s = line.strip()
        if re.fullmatch(r'Page \d+ of \d+', s):
            continue
        compact = re.sub(r'\s+', '', s)
        m = HEADER.search(compact)
        if m and m.group(1) == (header_code or code):
            flush()
            section = (m.group(3).zfill(2), SECTION_FIX.get(code, {}).get(m.group(3).zfill(2), m.group(4)))
            section_cont = True
            continue
        if section_cont and s and not QSTART.match(s) and len(compact) <= 12:
            section = (section[0], section[1] + compact)
            section_cont = False
            continue
        if s:
            section_cont = False
        qm = QSTART.match(s)
        if qm and section:
            flush()
            digits = [int(d) for d in qm.group(2)]
            assert digits == sorted(set(digits)), f"答案格式異常 {code} {qm.group(0)[:40]}"
            cur = {"num": int(qm.group(1)),
                   "ans": digits[0] if len(digits) == 1 else digits,
                   "buf": [qm.group(3)], "section_no": section[0], "section": section[1]}
            continue
        if cur is not None and s:
            # stop collecting cover/footer junk before first section handled by section check
            cur["buf"].append(s)
    flush()
    return questions, failures

def main():
    all_q, report = [], {}
    # 含圖題對照表（scripts/extract-00700-images.py 從官方 PDF 裁圖產出）：
    # 有圖的題目收回可用，題目帶 images（題幹附圖）/ option_images（選項附圖）
    img_manifest = {}
    for mf_name in ("image-questions-00700.json", "image-questions-01300.json", "image-questions-01600.json", "image-questions-02000.json", "image-questions-14500.json", "image-questions-15100.json", "image-questions-14900.json", "image-questions-02800.json", "image-questions-06100.json", "image-questions-18100.json", "image-questions-118002.json", "image-questions-12000.json", "image-questions-007002.json"):
        mf = ROOT / "data" / mf_name
        if mf.exists():
            img_manifest.update(json.loads(mf.read_text(encoding="utf-8")))
    for src in SOURCES:
        fname, code, subject, kind, exam = src[:5]
        header_code = src[5] if len(src) > 5 else None
        qs, fails = parse(ROOT / "sources" / fname, code, subject, kind, exam, header_code)
        recovered = 0
        for q in qs:
            entry = img_manifest.get(q["id"]) if code in ("00700", "01300", "01600", "02000", "14500", "15100", "14900", "02800", "06100", "18100", "118002", "12000", "007002") else None
            if entry:
                if entry.get("images"): q["images"] = entry["images"]
                if any(entry.get("option_images") or []): q["option_images"] = entry["option_images"]
                if entry.get("stem_fix"): q["stem"] = entry["stem_fix"]
                if entry.get("options_fix"): q["options"] = entry["options_fix"]
                if q["image"]:
                    q["image"] = False; q.pop("image_reason", None); recovered += 1
        usable = [q for q in qs if not q["image"]]
        img = [q for q in qs if q["image"]]
        # sequence check per section
        seq_issues = []
        by_sec = collections.defaultdict(list)
        for q in qs:
            by_sec[q["section_no"]].append(q["num"])
        for sec, nums in sorted(by_sec.items()):
            expected = list(range(1, max(nums) + 1)) if nums else []
            if nums != expected:
                seq_issues.append({"section_no": sec, "count": len(nums), "max": max(nums),
                                   "missing": sorted(set(expected) - set(nums)),
                                   "dup": [n for n, c in collections.Counter(nums).items() if c > 1]})
        report[code] = {
            "subject": subject, "file": fname, "parsed": len(qs),
            "usable": len(usable), "image_flagged": len(img), "image_recovered": recovered,
            "failures": fails, "seq_issues": seq_issues,
            "sections": {sec: len(nums) for sec, nums in sorted(by_sec.items())},
            "image_list": [{"id": q["id"], "section": q["section"], "num": q["num"],
                            "reason": q.get("image_reason", ""), "stem": q["stem"][:60]} for q in img],
        }
        all_q.extend(usable)
        print(code, subject, "parsed", len(qs), "usable", len(usable),
              "image", len(img), "fail", len(fails), "seq_issues", seq_issues)
    # validation of usable
    errors = []
    ids = set()
    for q in all_q:
        if q["id"] in ids: errors.append(f"dup id {q['id']}")
        ids.add(q["id"])
        opt_imgs = q.get("option_images") or [None] * 4
        if len(q["options"]) != 4 or any(not o and not opt_imgs[i] for i, o in enumerate(q["options"])): errors.append(f"options {q['id']}")
        ans = q["answer"] if isinstance(q["answer"], list) else [q["answer"]]
        if not ans or any(a not in (1, 2, 3, 4) for a in ans) or ans != sorted(set(ans)):
            errors.append(f"answer {q['id']}")
        if not q["stem"]: errors.append(f"stem {q['id']}")
    out = {
        "meta": {
            "exams": [
                {"code": "00100", "name": "冷凍空調裝修丙級", "short": "冷凍空調"},
                {"code": "00700", "name": "室內配線丙級", "short": "室內配線"},
                {"code": "07602", "name": "中餐烹調-葷食丙級", "short": "中餐葷食"},
                {"code": "07601", "name": "中餐烹調-素食丙級", "short": "中餐素食"},
                {"code": "01000", "name": "電器修護丙級", "short": "電器修護"},
                {"code": "11800", "name": "電腦軟體應用丙級", "short": "電腦軟體應用"},
                {"code": "07700", "name": "烘焙食品丙級", "short": "烘焙食品"},
                {"code": "10000", "name": "美容丙級", "short": "美容"},
                {"code": "01300", "name": "工業配線丙級", "short": "工業配線"},
                {"code": "01600", "name": "自來水管配管丙級", "short": "自來水管配管"},
                {"code": "02000", "name": "汽車修護丙級", "short": "汽車修護"},
                {"code": "14500", "name": "機器腳踏車修護丙級", "short": "機車修護"},
                {"code": "15100", "name": "堆高機操作單一級", "short": "堆高機"},
                {"code": "17800", "name": "照顧服務員單一級", "short": "照顧服務員"},
                {"code": "14900", "name": "會計事務丙級", "short": "會計事務"},
                {"code": "02800", "name": "工業電子丙級", "short": "工業電子"},
                {"code": "06100", "name": "固定式起重機操作單一級", "short": "固定式起重機"},
                {"code": "18100", "name": "門市服務丙級", "short": "門市服務"},
                {"code": "118002", "name": "電腦軟體應用乙級", "short": "電腦軟體應用乙級"},
                {"code": "12000", "name": "電腦硬體裝修丙級", "short": "電腦硬體裝修"},
                {"code": "007002", "name": "室內配線乙級", "short": "室內配線乙級"},
                {"code": "06700", "name": "女子美髮丙級", "short": "女子美髮"},
                {"code": "100002", "name": "美容乙級", "short": "美容乙級"},
                {"code": "06000", "name": "男子理髮丙級", "short": "男子理髮"},
            ],
            "generated": "2027-01-02",
            "version": "共同科目與資訊共用工作項目（90011）116 年適用版（2027-01-01 起報檢）；電腦軟體應用專業 115 年適用版（118003A14）；中餐烹調-葷食專業為舊版副本、素食與電器修護與烘焙食品（077003A12）與美容（100003A15）專業副本無封面、美容美髮安全衛生共同（900120A10）副本無封面，版次核對中；工業配線專業 115 年適用版（013003A13）；自來水管配管專業 116 年適用版（016003A13）；汽車修護專業副本無封面（020003A11）、機器腳踏車修護專業副本無封面（145003A13）、堆高機操作專業副本無封面（新北市勞工局公開副本，PDF 建立 2025-04-28）、照顧服務員專業副本無封面（PDF 建立 2018-12-11，章節題數與 115 年索引一致）；會計事務專業副本無封面（149003A15，PDF 建立 2025-04-23，人工記帳／資訊共用學科）、工業電子專業副本無封面（028003A11，PDF 建立 2022-03-16）、固定式起重機操作專業副本無封面（061004A13，PDF 建立 2021-11-09），版次核對中；門市服務專業 115 年公告版（181003A13／V115051413，封面明示）；電腦軟體應用乙級專業 115 年適用版（118002A15／V114112415，封面明示，含複選題 150 題）；電腦硬體裝修專業 116 年適用版（120003A13／V115031313，封面明示）；室內配線乙級專業 116 年適用版（007002A16／V115120916，封面明示，含複選題 243 題）；女子美髮專業 115 年適用版（067003A13／V114112113，封面明示）；美容乙級專業副本無封面（100002A14，PDF 建立 2023-07-20，含複選題 161 題）、男子理髮專業副本無封面（060003A12，PDF 建立 2023-07-20），版次核對中",
            "note": "題目與答案解析自勞動部勞動力發展署技能檢定中心公開學科測試參考資料 PDF；00700、01300、01600、02000、14500、15100、02800、06100、18100、118002、12000 與 007002 含圖題已裁圖收錄，其餘圖片/符號題排除並列於 validation-report.json",
            "total_usable": len(all_q),
            "common_usable": sum(1 for q in all_q if q["kind"] == "common"),
            "professional_usable": {c: sum(1 for q in all_q if q["exam"] == c) for c in ("00100", "00700", "07602", "07601", "01000", "11800", "07700", "10000", "01300", "01600", "02000", "14500", "15100", "17800", "14900", "02800", "06100", "18100", "118002", "12000", "007002", "06700", "100002", "06000")},
        },
        "questions": all_q,
    }
    (ROOT / "data" / "questions.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    report["_validation_errors"] = errors
    (ROOT / "data" / "validation-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print("TOTAL usable", len(all_q), "pro", out["meta"]["professional_usable"],
          "common", out["meta"]["common_usable"], "errors", errors)
    # questions.js for the static site
    (ROOT / "data" / "questions.js").write_text(
        "window.QUESTION_BANK=" + json.dumps(out, ensure_ascii=False, indent=1) + ";\n",
        encoding="utf-8")

if __name__ == "__main__":
    main()
