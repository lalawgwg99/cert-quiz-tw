#!/usr/bin/env python3
"""批次產證照刷題白話詳解（NVIDIA Build 階躍 Step 免費模型）。

可續跑：輸出 data/explanations.json，以題目 id 為 key，已產過的跳過，
每產一題就原子存檔。中斷/VM 重啟後重跑同一指令即可接著跑。

用法：
  python3 gen-explanations.py --sample 30          # 樣本批：00100 跨 section 挑 30 題
  python3 gen-explanations.py --all --parallel 5   # 全題庫
  python3 gen-explanations.py --code 00100         # 單一職類
"""
import argparse, json, os, subprocess, sys, threading, time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone

BASE = os.path.expanduser("~/workspace/exam-quiz")
QPATH = os.path.join(BASE, "data/questions.json")
EPATH = os.path.join(BASE, "data/explanations.json")
HELPER = os.path.expanduser(
    "~/workspace/custom-connectors/custom.nvidia-build/bin/chat.py")
MODEL = "stepfun-ai/step-5-preview"
LOCK = threading.Lock()

PROMPT = """你是台灣技術士技能檢定學科的輔導老師。請為下面這題寫白話詳解，給考生看。

題目：{stem}
選項：
1. {o1}
2. {o2}
3. {o3}
4. {o4}
正確答案：第 {answer} 個「{ans_text}」

要求：
- 繁體中文，白話，像老師在旁邊講解，130 字以內，越短越好。
- 先講為什麼正確答案對，再用一句話講其他選項為什麼錯或容易混淆的點。
- 不要編造法規數字、罰鍰、期限；題目和選項沒給的數字不要自己加。
- 直接輸出詳解本文，不要開場白、不要標題、不要重述題目。"""


def load_json(path, default):
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    return default


def save_atomic(path, data):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


def gen_one(q):
    prompt = PROMPT.format(
        stem=q["stem"], o1=q["options"][0], o2=q["options"][1],
        o3=q["options"][2], o4=q["options"][3],
        answer=q["answer"], ans_text=q["options"][q["answer"] - 1])
    last_err = ""
    for attempt in range(3):  # 首次 + 重試 2 次
        t0 = time.time()
        try:
            r = subprocess.run(
                [sys.executable, HELPER, "--model", MODEL,
                 "--max-tokens", "2500"],
                input=prompt, capture_output=True, text=True, timeout=420)
            out = r.stdout.strip()
            if r.returncode == 0 and out and out != "None" and len(out) >= 20:
                return out, time.time() - t0, None
            last_err = (r.stderr or "").strip()[-300:] or f"empty/short output: {out[:80]!r}"
        except subprocess.TimeoutExpired:
            last_err = "timeout 420s"
        if attempt < 2:
            wait = 30 if ("503" in last_err or "429" in last_err) else 10
            time.sleep(wait)
    return None, time.time() - t0, last_err


def pick_sample(qs, n, code="00100"):
    """跨 section 輪流挑，確保每章都有。"""
    by_sec = {}
    for q in qs:
        if q["code"] == code and not q.get("image"):
            by_sec.setdefault(q["section"], []).append(q)
    picked, secs = [], sorted(by_sec)
    i = 0
    while len(picked) < n and any(by_sec[s] for s in secs):
        s = secs[i % len(secs)]
        if by_sec[s]:
            picked.append(by_sec[s].pop(0))
        i += 1
    return picked


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sample", type=int, default=0)
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--code", default="")
    ap.add_argument("--parallel", type=int, default=3)
    a = ap.parse_args()

    qs = load_json(QPATH, {})["questions"]
    expl = load_json(EPATH, {})
    skipped_image = sum(1 for q in qs if q.get("image"))

    if a.sample:
        todo_all = pick_sample(qs, a.sample)
    elif a.code:
        todo_all = [q for q in qs if q["code"] == a.code and not q.get("image")]
    elif a.all:
        todo_all = [q for q in qs if not q.get("image")]
    else:
        ap.error("need --sample N, --code CODE or --all")

    todo = [q for q in todo_all if q["id"] not in expl]
    print(f"題庫 {len(qs)}，image 跳過 {skipped_image}，本次範圍 {len(todo_all)}，"
          f"已產 {len(todo_all) - len(todo)}，待產 {len(todo)}，平行 {a.parallel}",
          flush=True)
    if not todo:
        return

    done = fail = 0
    times = []
    t_start = time.time()

    def work(q):
        text, dt, err = gen_one(q)
        return q, text, dt, err

    with ThreadPoolExecutor(max_workers=a.parallel) as ex:
        futs = {ex.submit(work, q): q for q in todo}
        for fut in as_completed(futs):
            q, text, dt, err = fut.result()
            with LOCK:
                if text:
                    expl[q["id"]] = {
                        "explanation": text,
                        "model": MODEL,
                        "generated_at": datetime.now(timezone.utc).isoformat(),
                    }
                    save_atomic(EPATH, expl)
                    done += 1
                    times.append(dt)
                    print(f"[{done + fail}/{len(todo)}] OK {q['id']} "
                          f"{dt:.0f}s {len(text)}字", flush=True)
                else:
                    fail += 1
                    print(f"[{done + fail}/{len(todo)}] FAIL {q['id']}: {err}",
                          flush=True)
    avg = sum(times) / len(times) if times else 0
    print(f"完成：成功 {done}，失敗 {fail}，平均 {avg:.0f}s/題，"
          f"總耗時 {(time.time() - t_start) / 60:.1f} 分鐘，"
          f"explanations.json 現有 {len(expl)} 題", flush=True)


if __name__ == "__main__":
    main()
