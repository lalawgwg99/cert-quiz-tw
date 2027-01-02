#!/usr/bin/env python3
import json, pathlib, collections, sys
root = pathlib.Path(__file__).resolve().parent.parent
d = json.loads((root/"data/questions.json").read_text(encoding="utf-8"))
qs = d["questions"]; errors=[]
ids=set()
for q in qs:
    if q["id"] in ids: errors.append(f"dup {q['id']}")
    ids.add(q["id"])
    opt_imgs=q.get("option_images") or [None]*4
    if len(q["options"])!=4 or any(not o.strip() and not opt_imgs[i] for i,o in enumerate(q["options"])): errors.append(f"options {q['id']}")
    for img in (q.get("images") or [])+[p for p in opt_imgs if p]:
        if not (root/img).exists(): errors.append(f"image file missing {q['id']} {img}")
    ans=q["answer"] if isinstance(q["answer"],list) else [q["answer"]]
    if not ans or any(a not in (1,2,3,4) for a in ans) or ans!=sorted(set(ans)): errors.append(f"answer {q['id']}")
    if not q["stem"].strip(): errors.append(f"stem {q['id']}")
    if q.get("image"): errors.append(f"image leaked {q['id']}")
    if q.get("exam") not in ("00100","00700","07602","07601","01000","11800","07700","10000","01300","01600","02000","14500","15100","17800","14900","02800","06100","18100","118002","12000","007002","06700","100002","06000","common","food","info","beauty"): errors.append(f"exam {q['id']}")
print("total",len(qs),collections.Counter(q["code"] for q in qs))
for c in ("00100","00700","07602","07601","01000","11800","07700","10000","01300","01600","02000","14500","15100","17800","14900","02800","06100","18100","118002","12000","007002","06700","100002","06000"):
    pro=[q for q in qs if q["exam"]==c]
    common=[q for q in qs if q["exam"]=="common"]
    food=[q for q in qs if q["exam"]=="food"] if c.startswith(("076","077")) else ([q for q in qs if q["exam"]=="info"] if c in ("11800","118002","12000") else ([q for q in qs if q["exam"]=="beauty"] if c in ("10000","06700","100002","06000") else []))
    print(c,"professional",len(pro),"+ shared",len(food),"+ common",len(common),"=",len(pro)+len(food)+len(common))
    need=48 if (c.startswith(("076","077")) or c in ("11800","10000","12000","06700","06000")) else 64
    if len(pro)<need: errors.append(f"{c} professional <{need}, mock impossible")
    if (c.startswith(("076","077")) or c in ("11800","10000","12000","06700","06000")) and len(food)<16: errors.append(f"{c} shared common <16, mock impossible")
    if c in ("118002","007002","100002"):
        multi=[q for q in pro if isinstance(q["answer"],list)]
        print(c,"乙級單選",len(pro)-len(multi),"複選",len(multi))
        # 專業單選＝60－共同16－專屬共用抽題（資訊乙級9、美容乙級16、無共用0）
        need_single={"118002":35,"007002":44,"100002":28}[c]
        if len(pro)-len(multi)<need_single or len(multi)<20: errors.append(f"{c} 單選/複選不足，模擬考組不起來")
        draw={"118002":9,"100002":16}.get(c,0)
        if draw and len(food)<draw: errors.append(f"{c} 專屬共用 <{draw}，模擬考組不起來")
print("errors",errors)
sys.exit(1 if errors else 0)
