#!/usr/bin/env python3
"""產生分享圖 og.png（1200×630，LINE/FB/Threads 的 og:image）。

程式疊字（Pillow＋Noto Sans CJK TC），色票與 style.css 一致。
圖上不列職類清單：職類每天新增，清單隔天就過期；職類名單在
index.html 的 og:title/og:description 文字裡維護即可，圖不用跟著改。
改文案或色票時改這支再跑 `python3 scripts/gen-og.py`。
"""
import pathlib

from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
BOLD = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
REGULAR = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
TC = 3  # TTC 內 Noto Sans CJK TC 的 face index

BG, INK, MUTED = "#f7f5ef", "#191d1b", "#5c665f"
ACCENT, WARM, PANEL = "#0e5a6d", "#c75b12", "#efe9da"


def font(path, size):
    return ImageFont.truetype(path, size, index=TC)


def main():
    img = Image.new("RGB", (1200, 630), BG)
    d = ImageDraw.Draw(img)
    x = 96

    d.text((x, 82), "丙 級 學 科 題 庫", font=font(BOLD, 34), fill=WARM)
    d.text((x - 4, 138), "證照刷題", font=font(BOLD, 160), fill=INK)
    d.rectangle([x, 348, x + 176, 358], fill=WARM)
    d.text((x, 396), "填上考試日期，每天練幾題幫你排好",
           font=font(BOLD, 44), fill=INK)
    d.text((x, 484), "免費、不用註冊，手機打開就能練",
           font=font(REGULAR, 30), fill=MUTED)

    # 右側色塊：站上教練區的「重點數字」語言（panel 底＋accent 大數字）
    px, pw = 884, 220
    d.rectangle([px, 96, px + pw, 534], fill=PANEL)
    cx = px + pw // 2
    d.text((cx, 150), "60", font=font(BOLD, 118), fill=ACCENT, anchor="ma")
    d.text((cx, 292), "分及格", font=font(BOLD, 40), fill=INK, anchor="ma")
    d.text((cx, 372), "離及格還差多少", font=font(REGULAR, 27),
           fill=MUTED, anchor="ma")
    d.text((cx, 414), "幫你估出來", font=font(REGULAR, 27),
           fill=MUTED, anchor="ma")

    out = ROOT / "og.png"
    img.save(out, "PNG", optimize=True)
    print(f"{out} {img.size[0]}x{img.size[1]}")


if __name__ == "__main__":
    main()
