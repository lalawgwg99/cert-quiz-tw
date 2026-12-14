#!/usr/bin/env python3
"""把 data/explanations.json 拆成 data/expl/<code>.json（{id: 詳解}），
網站依職類懶載入，不拖慢首頁。產完一批詳解後跑這支再部署。"""
import json, os, collections

BASE = os.path.expanduser("~/workspace/exam-quiz")
qs = {q["id"]: q for q in json.load(
    open(os.path.join(BASE, "data/questions.json"), encoding="utf-8"))["questions"]}
expl = json.load(open(os.path.join(BASE, "data/explanations.json"), encoding="utf-8"))
by_code = collections.defaultdict(dict)
for qid, e in expl.items():
    q = qs.get(qid)
    if q:
        by_code[q["code"]][qid] = e["explanation"]
outdir = os.path.join(BASE, "data/expl")
os.makedirs(outdir, exist_ok=True)
for code, m in sorted(by_code.items()):
    with open(os.path.join(outdir, code + ".json"), "w", encoding="utf-8") as f:
        json.dump(m, f, ensure_ascii=False, separators=(",", ":"))
    print(code, len(m))
print("total", sum(len(m) for m in by_code.values()))
