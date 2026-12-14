#!/usr/bin/env python3
import json, pathlib, collections, sys
root = pathlib.Path(__file__).resolve().parent.parent
d = json.loads((root/"data/questions.json").read_text(encoding="utf-8"))
qs = d["questions"]; errors=[]
ids=set()
for q in qs:
    if q["id"] in ids: errors.append(f"dup {q['id']}")
    ids.add(q["id"])
    if len(q["options"])!=4 or any(not o.strip() for o in q["options"]): errors.append(f"options {q['id']}")
    if q["answer"] not in (1,2,3,4): errors.append(f"answer {q['id']}")
    if not q["stem"].strip(): errors.append(f"stem {q['id']}")
    if q.get("image"): errors.append(f"image leaked {q['id']}")
    if q.get("exam") not in ("00100","00700","common"): errors.append(f"exam {q['id']}")
print("total",len(qs),collections.Counter(q["code"] for q in qs))
for c in ("00100","00700"):
    pro=[q for q in qs if q["exam"]==c]
    common=[q for q in qs if q["exam"]=="common"]
    print(c,"professional",len(pro),"+ common",len(common),"=",len(pro)+len(common))
    if len(pro)<64: errors.append(f"{c} professional <64, mock impossible")
print("errors",errors)
sys.exit(1 if errors else 0)
