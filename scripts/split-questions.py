#!/usr/bin/env python3
"""把 data/questions.json 拆成懶載入檔：data/q/common.js＋data/q/<代號>.js。

每科檔含該科專業＋專屬共用科目（food/info/beauty），common.js 含共同科目。
前端只載選的那科＋common，不再載 4.48MB 全包 data/questions.js。
新增職類或題庫換版後必須重跑：python3 scripts/split-questions.py
（專屬共用對照與 app.js EXAMS.shared / gen-landing.py META.shared 一致。）
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHARED = {"07602": "food", "07601": "food", "07700": "food",
          "11800": "info", "118002": "info", "12000": "info", "10000": "beauty", "06700": "beauty", "100002": "beauty", "06000": "beauty"}


def write_part(name, qs):
    out = ROOT / "data" / "q" / f"{name}.js"
    out.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps(qs, ensure_ascii=False, separators=(",", ":"))
    out.write_text(
        "window.__Q_PARTS=window.__Q_PARTS||{};"
        f"window.__Q_PARTS[{json.dumps(name)}]={body};\n", encoding="utf-8")
    print(f"data/q/{name}.js {len(qs)} 題 {out.stat().st_size/1024:.0f}KB")
    return len(qs)


def main():
    bank = json.loads((ROOT / "data/questions.json").read_text(encoding="utf-8"))
    questions = bank["questions"]
    codes = [e["code"] for e in bank["meta"]["exams"]]
    total = write_part("common", [q for q in questions if q["exam"] == "common"])
    for code in codes:
        qs = [q for q in questions if q["exam"] == code]
        shared = SHARED.get(code)
        if shared:
            qs += [q for q in questions if q["exam"] == shared]
        if not qs:
            print(f"錯誤：{code} 沒有題目", file=sys.stderr)
            sys.exit(1)
        write_part(code, qs)
        total += len([q for q in questions if q["exam"] == code])
    # 專屬共用科目被多科共用、common 只算一次，總數核對用專業＋共同＋各共用科目
    expect = len(questions)
    got = (len([q for q in questions if q["exam"] == "common"])
           + sum(len([q for q in questions if q["exam"] == c]) for c in codes)
           + sum(len([q for q in questions if q["exam"] == k])
                 for k in ("food", "info", "beauty")))
    assert got == expect, f"拆分總數 {got} != 題庫 {expect}"
    print(f"拆分完成：{len(codes)} 科＋common，題庫共 {expect} 題核對一致")


if __name__ == "__main__":
    main()
