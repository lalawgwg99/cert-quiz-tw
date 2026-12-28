#!/usr/bin/env python3
"""產生搜尋型文章 guide/<代號>/index.html（2026-12-20 第一批 4 篇）。

對準考生真搜的字：「<職類>丙級 學科 題庫／怎麼準備／及格分數」。
判斷句先行：開頭結論＋關鍵數字，再給細節。題數/章節一律從
data/questions.json 實算，職類名稱/版次註記沿用 gen-landing.py 的 META，
不另寫一份數字。新增文章：在下方 GUIDES 加一筆（文案人工寫、數字自動算），
跑 `python3 scripts/gen-guide.py` 再跑 `python3 scripts/gen-landing.py`
（落地頁連文章、sitemap 收 guide 都由 gen-landing 掃 guide/ 目錄自動帶），
把 guide/、exam/、sitemap.xml、index.html 一起 commit。
"""
import collections
import datetime
import html
import importlib.util
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://quiz.taicalc.com"
CSS_VER = "mobile1"
def exam_taxonomy():
    """分類單一來源：app.js EXAMS 的排列順序與 group（2026-12-27 重整，見 README「職類分類」）。
    回傳 (順序清單, {代號: 類群})；app.js 改分類，落地頁/頁尾重產自動跟上。"""
    text = (ROOT / "app.js").read_text(encoding="utf-8")
    pairs = re.findall(r'^  "(\d{5})": \{[^}]*group:"([^"]+)"', text, re.M)
    m = re.search(r'const EXAM_ORDER = \[([^\]]+)\]', text)
    order = re.findall(r'"(\d{5})"', m.group(1)) if m else [c for c, _ in pairs]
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


_spec = importlib.util.spec_from_file_location("gen_landing", ROOT / "scripts/gen-landing.py")
_gl = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_gl)
META, chapter_rows, try_block = _gl.META, _gl.chapter_rows, _gl.try_block

_spec2 = importlib.util.spec_from_file_location("career_data", ROOT / "scripts/career-data.py")
_cd = importlib.util.module_from_spec(_spec2)
_spec2.loader.exec_module(_cd)
CAREER, SUBSIDY = _cd.CAREER, _cd.SUBSIDY


def career_block(code):
    """guide「考過之後」段（2026-12-28 第一期 5 科）：判斷句＋薪資大數字＋工作＋升等路徑。
    資料單一來源 scripts/career-data.py；沒資料的科回空字串。"""
    c = CAREER.get(code)
    if not c:
        return ""
    return f"""  <h2 id="after">考過之後</h2>
  <p class="guide-lead">{esc(c["judgment"])}</p>
  <div class="rows">
    <div class="row static"><span class="row-main"><strong class="career-num">{esc(c["salary"])}</strong><small>一般月薪。{esc(c["salary_note"])}</small></span></div>
    <div class="row static"><span class="row-main"><strong>能做的工作</strong><small>{esc(c["jobs"])}</small></span></div>
    <div class="row static"><span class="row-main"><strong>往上怎麼走</strong><small>{esc(c["path"])}</small></span></div>
  </div>
  <p class="body">{esc(c["body"])}</p>
  <p class="body">補助先講清：一般身分考過沒有獎金；訓練費補助與特定身分報名費全免是真的，見<a href="/subsidy/">技術士考照補助：哪筆錢你領得到</a>。查證日期 {esc(c["verified_date"])}，規定以官方公告為準。</p>
"""


def esc(s):
    return html.escape(str(s), quote=True)


# 每篇人工文案：judgment=判斷句（結論先行）、focus=章節重點白話、
# plan=練習排法補充、faq=3 題（與 JSON-LD FAQPage 同步產生，不會不一致）
GUIDES = {
    "00100": {
        "title": "冷凍空調裝修丙級學科怎麼準備？題庫、及格分數一次看",
        "desc": "冷凍空調裝修丙級學科 80 題、60 分及格。這裡有 1,045 題免費題庫，故障排除 127 題和冷媒系統 126 題兩章就佔專業題三分之一以上，先練這兩章，再照考試日期每天分題刷完。",
        "judgment": "先講結論：這一科先抓病因，再記步驟，不用平均用力。故障排除 127 題、冷媒系統處理 126 題，兩章加起來 253 題，"
                    "佔專業 649 題三分之一以上。先把這兩章練熟，再補電路系統處理 105 題，專業 64 題裡大半就穩了。",
        "focus": "故障排除考症狀對原因：不冷、結霜、壓縮機不轉。記法一句：先問冷媒夠不夠、通不通，再問電到不到——"
                 "冷媒量、膨脹閥（控制冷媒流量的閥）先想，電路後想，順序對了選項就刪得掉。"
                 "冷媒系統處理考充填、回收、抽真空（把管路裡的空氣抽乾）的步驟和壓力數值，記住壓力高、管子小，數字題錯過就進錯題本，隔天排回來練到記住。"
                 "識圖與製圖只有 21 題，其中 13 題要看圖、沒收進題庫，這章靠術科經驗補，學科不用花太多時間。",
        "plan": "課表這樣排：第一週只攻故障排除和冷媒系統兩章，點下面章節列各刷一輪，症狀對原因不用想了再進每日任務。"
                "之後填考試日期，系統把 1,045 題分到每一天，錯題優先排回來。模擬考每週至少 2 次，看分數條離 60 分還差多少；"
                "及格預估連續兩次站上 65 分以上，考場通常就夠用了。",
        "faq": [
            ("冷凍空調丙級學科幾題、幾分及格？",
             "80 題單選、100 分鐘，每題 1.25 分，60 分及格。組成是專業 64 題＋共同科目（職業安全衛生、工作倫理與職業道德、環境保護、節能減碳）每科 4 題。"),
            ("完全沒基礎，學科來得及嗎？",
             "學科題目全部出自技能檢定中心公開題庫，刷完一輪就有機會。把考試日期填進來，系統會把 1,045 題平均分到每一天；剩 30 天就是每天約 35 題，錯題會優先排回來練。"),
            ("題庫是最新版嗎？",
             "共同科目是 116 年版；專業副本無封面，版次照官方檔名 001003A11，另有 13 題要看圖沒收。規定以技能檢定中心公告為準。"),
        ],
    },
    "00700": {
        "title": "室內配線丙級學科怎麼準備？電工符號圖片題也在題庫裡",
        "desc": "室內配線丙級學科 80 題、60 分及格，1,013 題免費練。最怕的電工符號和電路圖題這裡有圖有題，49 題符號章全收，照考試日期每天分題刷完一輪。",
        "judgment": "先講結論：這一科先認圖，再刷大章。電工符號 49 題是最多人丟分的地方——不是難，是別的題庫沒圖、練不到，"
                    "考場看到符號只能猜。這裡符號章連圖一起收了，題幹是圖、選項也是圖。先把符號認熟，"
                    "再練電動機裝置 67 題和電工儀表 61 題兩大章，專業 64 題裡大半就穩了。",
        "focus": "電工符號章考接地、插座、開關、斷路器的圖形辨識。記法一句：先看符號長什麼樣，再想它裝在哪裡——"
                 "接地符號像三條橫線往下收，看到就選接地，不用背定義。"
                 "電動機裝置 67 題是最大章，考啟動方式、保護裝置、接線，錯的多半是把保護和控制搞混，錯一題就看詳解講為什麼。"
                 "電工儀表 61 題考三用電表、鉤表、絕緣電阻計怎麼量、量什麼，記住每支表只量一件事，選項裡量錯對象的先刪。"
                 "用電法規 20 題多是數字規定，背不起來沒關係，錯了進錯題本，排明天、3 天、7 天到期複習，反覆練就記住了。",
        "plan": "課表這樣排：第一週只攻電工符號章，點下面章節列直接練，認圖不用想了再進每日任務。"
                "之後填考試日期，系統把 1,013 題分到每一天，錯題優先排回來。模擬考的專業 64 題會混符號題，"
                "考前至少完整考 3 次，確認看圖不卡時間；及格預估連續兩次站上 65 分以上，考場通常就夠用了。",
        "faq": [
            ("室內配線丙級學科幾題、幾分及格？",
             "80 題單選、100 分鐘，每題 1.25 分，60 分及格。組成是專業 64 題＋共同科目每科 4 題。"),
            ("電工符號題有圖可以練嗎？",
             "有，這科就是靠圖拉分。專業 617 題全收，原本 55 題含圖題（電工符號、電路圖、儀表圖）已從官方題庫裁圖收回，題幹圖和選項圖都看得到，錯題本和模擬考裡也一樣。先練符號章，認圖速度上來，考場就不會卡在看圖。"),
            ("題庫是最新版嗎？",
             "專業和共同科目都是 116 年版（官方檔名 007003A14），2027-01-01 起報檢適用。規定以技能檢定中心公告為準。"),
        ],
    },
    "07602": {
        "title": "中餐烹調丙級學科怎麼準備？葷食素食差在哪、題庫幾題",
        "desc": "中餐烹調丙級學科 80 題、60 分及格，葷食 1,345 題、素食 1,207 題免費練。葷素是兩份不同題庫，衛生和營養是大章，先分清考哪一項再刷題。",
        "judgment": "先講結論：這一科第一步不是刷題，是先確認自己報葷食還是素食——兩項是兩份不同的題庫，刷錯份等於白練。"
                    "選對份之後先練衛生和營養兩大章，葷食衛生知識 101 題、營養知識 90 題；素食食品安全衛生知識 84 題、營養知識 73 題。兩大章穩了，專業 48 題裡大半就穩了。",
        "focus": "葷食專業 643 題，衛生知識 101 題最大、營養知識 90 題第二；素食專業 505 題，食物性質之認識與選購 86 題、食品安全衛生知識 84 題最大。"
                 "衛生章考溫度、保存期限、交叉污染（生熟食碰在一起互相污染）。記法一句：數字題不背課本，錯了就進錯題本，排明天、3 天、7 天到期複習，反覆練就記住了。"
                 "營養章考六大類食物和營養素，記住每類食物主要給什麼，選項裡給錯類別的先刪。"
                 "兩項都要另外考食品安全衛生及營養 16 題（從 306 題裡抽），和專業衛生章重疊多，練專業時等於一起準備，不用另外排時間。",
        "plan": "課表這樣排：先選對葷食或素食題庫，第一週只攻衛生、營養兩章，點下面章節列各刷一輪。"
                "之後填考試日期，系統把整份題庫分到每一天，錯題優先排回來。模擬考組成是專業 48＋食品安全衛生及營養 16＋共同科目 16，"
                "考前至少完整考 3 次確認節奏；及格預估連續兩次站上 65 分以上，考場通常就夠用了。",
        "faq": [
            ("中餐烹調丙級學科幾題、幾分及格？",
             "80 題單選、100 分鐘，每題 1.25 分，60 分及格。組成是專業 48 題＋食品安全衛生及營養 16 題＋共同科目每科 4 題，葷食素食都一樣。"),
            ("葷食和素食題庫差在哪？",
             "兩份不同題庫：葷食專業 643 題、素食專業 505 題，章節也不同。報哪一項就練哪一份，食品安全衛生及營養和共同科目兩項共用。"),
            ("題庫是最新版嗎？",
             "葷食目前是舊版副本，116 年新版核對中，題數可能差一點；素食專業副本無封面、版次核對中。其餘科目 116 年版。規定以技能檢定中心公告為準。"),
        ],
    },
    "11800": {
        "title": "電腦軟體應用丙級學科怎麼準備？題庫、及格分數一次看",
        "desc": "電腦軟體應用丙級學科 80 題、60 分及格，1,250 題免費練。電腦概論和系統軟體兩章佔專業題近八成，先攻這兩章，再照考試日期每天分題刷完。",
        "judgment": "先講結論：這一科先刷兩大章，剩下都是補。電腦概論 334 題、系統軟體使用 243 題，兩章加起來 577 題，"
                    "佔專業 748 題近八成。先把這兩章刷熟，再補資訊安全 117 題，專業 48 題裡大半就穩了。",
        "focus": "電腦概論 334 題考硬體、數字系統、網路基礎，範圍廣但題目直白。記法一句：不用背，用刷的——觀念重複出現，刷完一輪就有印象，錯題會自己排回來。"
                 "系統軟體使用 243 題考作業系統（開機後管電腦的那套軟體）操作觀念，和術科用的軟體環境連動，邊練術科邊刷這章最省力。"
                 "資訊安全 117 題考密碼、病毒、防護觀念，記住先問這是防誰、擋什麼，選項裡目的對不上的先刪。"
                 "另外要考資訊相關職類共用工作項目 16 題（從 106 題裡抽），其中 14 題流程圖和程式片段圖沒收進題庫，那部分靠基本觀念補。",
        "plan": "課表這樣排：第一週只攻電腦概論和系統軟體兩章，點下面章節列各刷一輪，再進每日任務。"
                "填考試日期後系統把 1,250 題分到每一天，錯題優先排回來。模擬考組成是專業 48＋資訊共用 16＋共同科目 16，"
                "每週至少完整考 2 次；及格預估連續兩次站上 65 分以上，考場通常就夠用了。",
        "faq": [
            ("電腦軟體應用丙級學科幾題、幾分及格？",
             "80 題單選、100 分鐘，每題 1.25 分，60 分及格。組成是專業 48 題＋資訊相關職類共用工作項目 16 題＋共同科目每科 4 題。"),
            ("電腦概論題目那麼多，要全部背嗎？",
             "不用背，用刷的。填考試日期後系統把 1,250 題分到每一天，錯題優先排回來；概論題重複觀念多，刷完一輪正確率自然上來。"),
            ("題庫是最新版嗎？",
             "專業是 115 年版（官方檔名 118003A14）；資訊共用和共同科目 116 年版。資訊共用 14 題要看圖，沒收。規定以技能檢定中心公告為準。"),
        ],
    },
    "02000": {
        "title": "汽車修護丙級學科怎麼準備？題庫、及格分數一次看",
        "desc": "汽車修護丙級學科 80 題、60 分及格，1,161 題免費練。引擎、底盤、電系三章佔專業題八成以上，測微器和警告燈圖題也有圖可練，照考試日期每天分題刷完。",
        "judgment": "先講結論：這一科先攻三章，其他都是補。汽車引擎修護 241 題、汽車底盤修護 192 題、汽車電系修護 191 題，"
                    "三章加起來 624 題，佔專業 765 題八成以上。先把三章刷熟，專業 64 題裡大半就穩了，剩下四章加起來才 141 題。",
        "focus": "引擎章考汽油與柴油引擎的構造、燃油、點火、冷卻潤滑，題目多半是症狀對原因。記法一句：先問油來了沒、火來了沒、壓縮夠不夠，順序對了選項就刪得掉。"
                 "底盤章考傳動、煞車、轉向、懸吊，煞車和定位角度（車輪傾斜的角度）圖題不少，這裡連圖一起收，先看圖在量什麼再選。"
                 "電系章考電瓶、充電、啟動、燈路和電路符號，警告燈圖題先認圖形再想系統：油壺是機油、油槍是燃油、電瓶圖是充電系統。"
                 "器具使用與保養 39 題有測微器（量厚度的精密尺）和游標卡尺讀數圖題，讀法固定，練幾題就不用想了。",
        "plan": "課表這樣排：第一週只攻引擎、底盤、電系三章，點下面章節列各刷一輪，再進每日任務。"
                "填考試日期後系統把 1,161 題分到每一天，錯題優先排回來；剩 30 天就是每天約 39 題。"
                "模擬考每週至少完整考 2 次，看分數條離 60 分還差多少；及格預估連續兩次站上 65 分以上，考場通常就夠用了。",
        "faq": [
            ("汽車修護丙級學科幾題、幾分及格？",
             "80 題單選、100 分鐘，每題 1.25 分，60 分及格。組成是專業 64 題＋共同科目（職業安全衛生、工作倫理與職業道德、環境保護、節能減碳）每科 4 題。"),
            ("測微器和警告燈的圖題有圖可以練嗎？",
             "有。專業 765 題全收，48 題含圖題（測微器、游標卡尺、煞車操作、電路符號、儀錶警告燈）已從官方題庫裁圖收回，練習、錯題本和模擬考裡都看得到圖。"),
            ("題庫是最新版嗎？",
             "共同科目是 116 年版；專業副本無封面，版次照官方檔名 020003A11，核對中。規定以技能檢定中心公告為準。"),
        ],
    },
    "14500": {
        "title": "機器腳踏車修護丙級學科怎麼準備？題庫、及格分數一次看",
        "desc": "機器腳踏車修護丙級學科 80 題、60 分及格，995 題免費練。引擎和電系兩章佔專業題三分之二，測微器、感知器和電器符號圖題也有圖可練，照考試日期每天分題刷完。",
        "judgment": "先講結論：這一科先攻兩章，其他都是補。引擎相關裝備 249 題、電系系統相關裝備 153 題，"
                    "兩章加起來 402 題，佔專業 599 題三分之二。先把兩章刷熟，再補使用器具 67 題，專業 64 題裡大半就穩了。",
        "focus": "引擎章考構造、燃油、點火、冷卻潤滑和感知器（量溫度、位置再回報電腦的零件），題目多半是症狀對原因。"
                 "記法一句：先問油來了沒、火來了沒、壓縮夠不夠，順序對了選項就刪得掉。"
                 "電系章考充電、啟動、點火、燈路和電器符號，符號圖題先認圖形再想功能：兩條平行線是電容器、三角加線是二極體、鋸齒是電阻。"
                 "使用器具 67 題有測微器（量厚度的精密尺）、游標卡尺和扭力扳手讀數圖題，讀法固定，練幾題就不用想了。"
                 "煞車、懸吊傳動、車輪三章加起來 118 題，靠術科經驗理解，不用另外背。",
        "plan": "課表這樣排：第一週只攻引擎和電系兩章，點下面章節列各刷一輪，再進每日任務。"
                "填考試日期後系統把 995 題分到每一天，錯題優先排回來；剩 30 天就是每天約 34 題。"
                "模擬考每週至少完整考 2 次，看分數條離 60 分還差多少；及格預估連續兩次站上 65 分以上，考場通常就夠用了。",
        "faq": [
            ("機器腳踏車修護丙級學科幾題、幾分及格？",
             "80 題單選、100 分鐘，每題 1.25 分，60 分及格。組成是專業 64 題＋共同科目（職業安全衛生、工作倫理與職業道德、環境保護、節能減碳）每科 4 題。"),
            ("測微器和電器符號的圖題有圖可以練嗎？",
             "有。專業 599 題全收，37 題含圖題（測微器、游標卡尺、感知器波形、電器符號、規格表）已從官方題庫裁圖收回，練習、錯題本和模擬考裡都看得到圖。"),
            ("題庫是最新版嗎？",
             "共同科目是 116 年版；專業副本無封面，版次照官方檔名 145003A13，核對中。規定以技能檢定中心公告為準。"),
        ],
    },
    "01000": {
        "title": "電器修護丙級學科怎麼準備？題庫、及格分數一次看",
        "desc": "電器修護丙級學科 80 題、60 分及格，973 題免費練。冷凍類故障排除 169 題是最大章，先練故障判斷，再照考試日期每天分題刷完。",
        "judgment": "先講結論：這一科考的是查故障，不是背構造。冷凍類故障排除 169 題、工作方法 120 題、電動類故障排除 90 題，"
                    "三章加起來 379 題，佔專業 577 題六成半以上。先把這三章刷熟，專業 64 題裡大半就穩了。",
        "focus": "冷凍類考冰箱、冷氣不冷、結霜、壓縮機不轉的症狀對原因。記法一句：先問冷媒夠不夠、通不通，再問電到不到。"
                 "工作方法 120 題考拆裝、焊接、配線的基本功，和術科連動，邊練術科邊刷這章最省力。"
                 "電動類考馬達、風扇、洗衣機，電熱類考電鍋、熱水器、電暖器，兩章都是症狀對原因，錯題會自己排回來練到記住。"
                 "識圖章 35 題裡 26 題要看圖、沒收進題庫，這章靠術科經驗補，學科不用花太多時間。",
        "plan": "課表這樣排：第一週只攻冷凍類和工作方法兩章，點下面章節列各刷一輪，再進每日任務。"
                "填考試日期後系統把 973 題分到每一天，錯題優先排回來；剩 30 天就是每天約 33 題。"
                "模擬考每週至少完整考 2 次，看分數條離 60 分還差多少；及格預估連續兩次站上 65 分以上，考場通常就夠用了。",
        "faq": [
            ("電器修護丙級學科幾題、幾分及格？",
             "80 題單選、100 分鐘，每題 1.25 分，60 分及格。組成是專業 64 題＋共同科目（職業安全衛生、工作倫理與職業道德、環境保護、節能減碳）每科 4 題。"),
            ("沒修過家電，學科來得及嗎？",
             "學科題目全部出自技能檢定中心公開題庫，刷完一輪就有機會。把考試日期填進來，系統會把 973 題平均分到每一天，錯題優先排回來練。"),
            ("題庫是最新版嗎？",
             "共同科目是 116 年版；專業副本無封面，版次照官方檔名 010003A12，核對中，另有 26 題要看圖沒收。規定以技能檢定中心公告為準。"),
        ],
    },
    "15100": {
        "title": "堆高機操作單一級學科怎麼準備？題庫、及格分數一次看",
        "desc": "堆高機操作單一級學科 80 題、60 分及格，996 題免費練。只有三章：操作技術 252 題、安全與防護 191 題、基本保養檢查 157 題，儀表警示燈和安全標貼圖題也有圖可練。",
        "judgment": "先講結論：這一科只有三章，不用挑，照大小刷。操作技術 252 題、安全與防護 191 題，兩章加起來 443 題，"
                    "佔專業 600 題七成以上。先把兩章刷熟，再補基本保養檢查 157 題，專業 64 題裡大半就穩了。",
        "focus": "操作技術考行駛、裝卸、堆疊的操作順序和荷重計算（貨叉能載多重，要看荷載中心離貨叉多遠）。"
                 "記法一句：貨越往外、能載越輕，荷重圖題先找荷載中心位置再讀限制荷重。"
                 "安全與防護考法規數字和安全標貼圖題，標貼先看圖裡的人在做什麼、紅圈斜線就是禁止，43 題含圖題這裡連圖一起收。"
                 "基本保養檢查考引擎、電瓶、煞車、輪胎的每日檢查，和術科第一站作業前檢查是同一套，邊練術科邊刷最省力。",
        "plan": "課表這樣排：第一週只攻操作技術和安全與防護兩章，點下面章節列各刷一輪，再進每日任務。"
                "填考試日期後系統把 996 題分到每一天，錯題優先排回來；剩 30 天就是每天約 34 題。"
                "模擬考每週至少完整考 2 次，看分數條離 60 分還差多少；及格預估連續兩次站上 65 分以上，考場通常就夠用了。",
        "faq": [
            ("堆高機操作單一級學科幾題、幾分及格？",
             "80 題單選、100 分鐘，每題 1.25 分，60 分及格。組成是專業 64 題＋共同科目（職業安全衛生、工作倫理與職業道德、環境保護、節能減碳）每科 4 題。"),
            ("儀表警示燈和安全標貼的圖題有圖可以練嗎？",
             "有。專業 600 題全收，43 題含圖題（儀表警示燈、安全標貼、貨物包裝標誌、荷重圖）已從官方題庫裁圖收回，練習、錯題本和模擬考裡都看得到圖。"),
            ("題庫是最新版嗎？",
             "共同科目是 116 年版；專業副本無封面，版次核對中。規定以技能檢定中心公告為準。"),
        ],
    },
    "01300": {
        "title": "工業配線丙級學科怎麼準備？題庫、及格分數一次看",
        "desc": "工業配線丙級學科 80 題、60 分及格，996 題免費練。電氣器具之使用、主電路裝配、控制電路裝配三章佔專業題三分之二，識圖符號和電路圖題也有圖可練。",
        "judgment": "先講結論：這一科先攻三章，其他都是補。電氣器具之使用 148 題、主電路裝配 142 題、控制電路裝配 117 題，"
                    "三章加起來 407 題，佔專業 600 題三分之二。先把三章刷熟，專業 64 題裡大半就穩了。",
        "focus": "電氣器具之使用考開關、電磁接觸器、積熱電驛（過載時跳開保護馬達的零件）的選用和接法，數字題多，錯過就進錯題本。"
                 "主電路和控制電路裝配考配線順序與電路圖，圖題先認符號再追電流路徑：電源進來先過保護、再到接觸器、最後到馬達。"
                 "識圖與繪圖 61 題全是符號和圖面判讀，這裡連圖一起收，先看圖在表示哪個器具再選。"
                 "檢查及故障排除 62 題是症狀對原因，和術科連動，邊練術科邊刷最省力。",
        "plan": "課表這樣排：第一週只攻電氣器具之使用、主電路、控制電路三章，點下面章節列各刷一輪，再進每日任務。"
                "填考試日期後系統把 996 題分到每一天，錯題優先排回來；剩 30 天就是每天約 34 題。"
                "模擬考每週至少完整考 2 次，看分數條離 60 分還差多少；及格預估連續兩次站上 65 分以上，考場通常就夠用了。",
        "faq": [
            ("工業配線丙級學科幾題、幾分及格？",
             "80 題單選、100 分鐘，每題 1.25 分，60 分及格。組成是專業 64 題＋共同科目（職業安全衛生、工作倫理與職業道德、環境保護、節能減碳）每科 4 題。"),
            ("識圖符號和電路圖題有圖可以練嗎？",
             "有。專業 600 題全收，含圖題（識圖符號、電路圖、器具圖）已從官方題庫裁圖收回，練習、錯題本和模擬考裡都看得到圖。"),
            ("題庫是最新版嗎？",
             "專業是 115 年版（官方檔名 013003A13）；共同科目 116 年版。規定以技能檢定中心公告為準。"),
        ],
    },
    "17800": {
        "title": "照顧服務員單一級學科怎麼準備？題庫、及格分數一次看",
        "desc": "照顧服務員單一級學科 80 題、60 分及格，1,017 題免費練。身體照顧 191 題最大章，生活照顧 102 題、家庭支持 101 題，三章佔專業題六成以上。",
        "judgment": "先講結論：這一科先攻身體照顧一章，再補兩章。身體照顧 191 題、生活照顧 102 題、家庭支持 101 題，"
                    "三章加起來 394 題，佔專業 621 題六成以上。先把三章刷熟，專業 64 題裡大半就穩了。",
        "focus": "身體照顧考清潔、翻身移位、管路與生命徵象（體溫、脈搏、呼吸、血壓）的正確做法，數字題多：飲水量、灌食高度、沖洗方向這類，錯過就進錯題本。"
                 "生活照顧考進食、排泄、睡眠與失智照顧，情境題先想安全、再想尊重案主意願。"
                 "緊急及意外事件處理 88 題考跌倒、燙傷、哽塞與心肺復甦，和術科同一套，邊練術科邊刷最省力。"
                 "職業倫理 67 題考隱私、界線與紀錄，原則一句：案主的事不外傳、做不到的事不私下處理、通知單位。",
        "plan": "課表這樣排：第一週只攻身體照顧、生活照顧、家庭支持三章，點下面章節列各刷一輪，再進每日任務。"
                "填考試日期後系統把 1,017 題分到每一天，錯題優先排回來；剩 30 天就是每天約 34 題。"
                "模擬考每週至少完整考 2 次，看分數條離 60 分還差多少；及格預估連續兩次站上 65 分以上，考場通常就夠用了。",
        "faq": [
            ("照顧服務員單一級學科幾題、幾分及格？",
             "80 題單選、100 分鐘，每題 1.25 分，60 分及格。組成是專業 64 題＋共同科目（職業安全衛生、工作倫理與職業道德、環境保護、節能減碳）每科 4 題。"),
            ("沒做過照顧工作，學科來得及嗎？",
             "學科題目全部出自技能檢定中心公開題庫，刷完一輪就有機會。把考試日期填進來，系統會把 1,017 題平均分到每一天，錯題優先排回來練。"),
            ("題庫是最新版嗎？",
             "共同科目是 116 年版；專業副本無封面，版次核對中，官方刪的 4 題沒收。規定以技能檢定中心公告為準。"),
        ],
    },
    "07700": {
        "title": "烘焙食品丙級學科怎麼準備？題庫、及格分數一次看",
        "desc": "烘焙食品丙級學科 80 題、60 分及格，1,214 題免費練。麵包、西點蛋糕、餅乾三項共用同一份學科題庫，產品製作 177 題、原料之選用 159 題兩章佔專業題六成以上。",
        "judgment": "先講結論：三項共用一份題庫，先攻兩章。產品製作 177 題、原料之選用 159 題，"
                    "兩章加起來 336 題，佔專業 512 題六成以上。先把兩章刷熟，專業 48 題裡大半就穩了。",
        "focus": "產品製作考攪拌、發酵、烘烤的順序與溫度時間，數字題多，錯過就進錯題本。"
                 "原料之選用考麵粉、糖、油脂、蛋與膨脹劑（讓麵糊膨起來的材料）的功用，先記每種原料在成品裡負責什麼。"
                 "食品之貯存 59 題與品質鑑定 50 題考保存條件和成品判斷，和食品安全衛生及營養共用科目 16 題互相呼應，一起刷。"
                 "產品分類 30 題、烘品食品之包裝 37 題題量小，考前一週掃一輪即可。",
        "plan": "課表這樣排：第一週只攻產品製作和原料之選用兩章，點下面章節列各刷一輪，再進每日任務。"
                "填考試日期後系統把 1,214 題分到每一天，錯題優先排回來；剩 30 天就是每天約 41 題。"
                "模擬考每週至少完整考 2 次，看分數條離 60 分還差多少；及格預估連續兩次站上 65 分以上，考場通常就夠用了。",
        "faq": [
            ("烘焙食品丙級學科幾題、幾分及格？",
             "80 題單選、100 分鐘，每題 1.25 分，60 分及格。組成是專業 48 題＋食品安全衛生及營養 16 題＋共同科目（職業安全衛生、工作倫理與職業道德、環境保護、節能減碳）每科 4 題。"),
            ("麵包、西點蛋糕、餅乾的學科題庫一樣嗎？",
             "一樣，三項共用同一份學科題庫，差別在術科。練這一科就是三項一起準備。"),
            ("題庫是最新版嗎？",
             "食品安全衛生及營養和共同科目是 116 年版；專業副本無封面，版次照官方檔名 077003A12，核對中。規定以技能檢定中心公告為準。"),
        ],
    },
    "14900": {
        "title": "會計事務丙級學科怎麼準備？題庫、及格分數一次看",
        "desc": "會計事務丙級學科 80 題、60 分及格，1,158 題免費練。人工記帳、資訊兩項共用同一份學科題庫，平時會計處理程序 239 題、期末會計處理程序 221 題兩章佔專業題六成。",
        "judgment": "先講結論：兩項共用一份題庫，先攻兩章。平時會計處理程序 239 題、期末會計處理程序 221 題，"
                    "兩章加起來 460 題，佔專業 762 題六成。先把兩章刷熟，專業 64 題裡大半就穩了。",
        "focus": "平時會計處理程序考分錄、過帳、試算與傳票，計算題多：折扣條件、進銷項稅額這類，先把公式寫下來再刷，錯過就進錯題本。"
                 "期末會計處理程序考調整、結帳與財務報表（把一期經營結果整理成的表），先記順序：調整→結帳→編表，順序對了大半題就對了。"
                 "會計基本概念 145 題考會計原則與帳簿種類，是地基，刷兩章前先掃一輪。"
                 "會計資訊系統概念 133 題考電腦化會計與內部控制，相關法令之規定只有 24 題，考前一週掃一輪即可。",
        "plan": "課表這樣排：第一週只攻平時和期末兩章，點下面章節列各刷一輪，再進每日任務。"
                "填考試日期後系統把 1,158 題分到每一天，錯題優先排回來；剩 30 天就是每天約 39 題。"
                "模擬考每週至少完整考 2 次，看分數條離 60 分還差多少；及格預估連續兩次站上 65 分以上，考場通常就夠用了。",
        "faq": [
            ("會計事務丙級學科幾題、幾分及格？",
             "80 題單選、100 分鐘，每題 1.25 分，60 分及格。組成是專業 64 題＋共同科目（職業安全衛生、工作倫理與職業道德、環境保護、節能減碳）每科 4 題。"),
            ("人工記帳和資訊的學科題庫一樣嗎？",
             "一樣，兩項共用同一份學科題庫，差別在術科。練這一科就是兩項一起準備。"),
            ("題庫是最新版嗎？",
             "共同科目是 116 年版；專業副本無封面，版次照官方檔名 149003A15，核對中。規定以技能檢定中心公告為準。"),
        ],
    },
    "10000": {
        "title": "美容丙級學科怎麼準備？題庫、及格分數一次看",
        "desc": "美容丙級學科 80 題、60 分及格，1,054 題免費練。皮膚認識 167 題佔專業題近半，另有美容美髮安全衛生共同科目抽 16 題要一起準備。",
        "judgment": "先講結論：這一科先攻皮膚認識一章，再補共同科目。皮膚認識 167 題佔專業 359 題近半，"
                    "美容美髮安全衛生共同科目 299 題抽 16 題。兩邊刷熟，80 題裡就穩了大半。",
        "focus": "皮膚認識考皮膚構造、膚質判斷與皮膚疾病，先記每種膚況的特徵再對選項。"
                 "彩粧 67 題、化粧設計 66 題考色彩與臉型修飾，和術科同一套，邊練術科邊刷最省力。"
                 "護膚 59 題考清潔、按摩與保養程序，順序題先想流程再選。"
                 "美容美髮共同科目考化粧品認識與衛生急救，消毒方法和急救步驟是數字題，錯過就進錯題本。",
        "plan": "課表這樣排：第一週只攻皮膚認識和美容美髮共同科目，點下面章節列各刷一輪，再進每日任務。"
                "填考試日期後系統把 1,054 題分到每一天，錯題優先排回來；剩 30 天就是每天約 36 題。"
                "模擬考每週至少完整考 2 次，看分數條離 60 分還差多少；及格預估連續兩次站上 65 分以上，考場通常就夠用了。",
        "faq": [
            ("美容丙級學科幾題、幾分及格？",
             "80 題單選、100 分鐘，每題 1.25 分，60 分及格。組成是專業 48 題＋美容美髮相關職類安全衛生共同科目 16 題＋共同科目（職業安全衛生、工作倫理與職業道德、環境保護、節能減碳）每科 4 題。"),
            ("美容美髮共同科目是什麼？",
             "美容、男子理髮、女子美髮三科都要考的安全衛生共同科目，抽 16 題。題庫裡化粧品認識和衛生及急救知識兩章共 299 題，一起練。"),
            ("題庫是最新版嗎？",
             "共同科目是 116 年版；專業和美容美髮共同副本無封面，版次照官方檔名 100003A15 與 900120A10，核對中。規定以技能檢定中心公告為準。"),
        ],
    },
    "02800": {
        "title": "工業電子丙級學科怎麼準備？題庫、及格分數一次看",
        "desc": "工業電子丙級學科 80 題、60 分及格，1,047 題免費練。電子學 147 題、電工學 128 題兩章佔專業題四成以上，符號與電路圖題也收了，照圖練。",
        "judgment": "先講結論：先攻電子學和電工學兩章。電子學 147 題、電工學 128 題，"
                    "兩章加起來 275 題，佔專業 651 題四成以上。兩章刷熟，專業 64 題裡大半就穩了。",
        "focus": "電子學考二極體、電晶體、運算放大器（把訊號放大的積體電路）的電路判斷，圖題多，照圖看接法再選。"
                 "電工學考電阻電容電感、交流電與諧振，計算題先寫公式再代數字，錯過就進錯題本。"
                 "數位系統 65 題考邏輯閘與正反器，真值表（把輸入輸出列成表）先自己推一遍。"
                 "電子電機識圖 57 題全是符號題，圖都收進來了，認符號就是送分；手工具、裝配、零組件、測試、儀表五章共 254 題，考前兩週掃一輪。",
        "plan": "課表這樣排：第一週只攻電子學和電工學兩章，點下面章節列各刷一輪，再進每日任務。"
                "填考試日期後系統把 1,047 題分到每一天，錯題優先排回來；剩 30 天就是每天約 35 題。"
                "模擬考每週至少完整考 2 次，看分數條離 60 分還差多少；及格預估連續兩次站上 65 分以上，考場通常就夠用了。",
        "faq": [
            ("工業電子丙級學科幾題、幾分及格？",
             "80 題單選、100 分鐘，每題 1.25 分，60 分及格。組成是專業 64 題＋共同科目（職業安全衛生、工作倫理與職業道德、環境保護、節能減碳）每科 4 題。"),
            ("符號圖題要怎麼練？",
             "電子電機識圖 57 題的符號圖都收進題庫了，練習時直接看圖作答。先認二極體、電晶體、邏輯閘這幾類最常出現的符號。"),
            ("題庫是最新版嗎？",
             "共同科目是 116 年版；專業副本無封面，版次照官方檔名 028003A11，核對中。規定以技能檢定中心公告為準。"),
        ],
    },
    "01600": {
        "title": "自來水管配管丙級學科怎麼準備？題庫、及格分數一次看",
        "desc": "自來水管配管丙級學科 80 題、60 分及格，1,109 題免費練。作業整備、管路裝配、施工圖說、管之加工四章佔專業題六成以上，管線符號圖題也收了。",
        "judgment": "先講結論：先攻四章。作業整備 126 題、管路裝配 112 題、施工圖說 109 題、管之加工 109 題，"
                    "四章加起來 456 題，佔專業 713 題六成以上。四章刷熟，專業 64 題裡大半就穩了。",
        "focus": "作業整備考材料規格、工具與安全準備，數字題多，錯過就進錯題本。"
                 "管路裝配考配管順序與接合方式，先想施工流程再選。"
                 "施工圖說全是管線符號與圖面判讀，圖都收進來了，認符號就是送分。"
                 "管之加工考切管、絞牙（在管端切出螺紋）與彎管，管之接合 94 題接著刷；管路檢驗、固定、防護、保溫四章共 163 題，考前一週掃一輪。",
        "plan": "課表這樣排：第一週只攻作業整備和管路裝配兩章，點下面章節列各刷一輪，再進每日任務。"
                "填考試日期後系統把 1,109 題分到每一天，錯題優先排回來；剩 30 天就是每天約 37 題。"
                "模擬考每週至少完整考 2 次，看分數條離 60 分還差多少；及格預估連續兩次站上 65 分以上，考場通常就夠用了。",
        "faq": [
            ("自來水管配管丙級學科幾題、幾分及格？",
             "80 題單選、100 分鐘，每題 1.25 分，60 分及格。組成是專業 64 題＋共同科目（職業安全衛生、工作倫理與職業道德、環境保護、節能減碳）每科 4 題。"),
            ("施工圖說的符號圖要怎麼練？",
             "施工圖說 109 題的管線符號圖都收進題庫了，練習時直接看圖作答。先認閥門、接頭、管件這幾類最常出現的符號。"),
            ("題庫是最新版嗎？",
             "專業和共同科目都是 116 年版，專業官方檔名 016003A13。規定以技能檢定中心公告為準。"),
        ],
    },
    "06100": {
        "title": "固定式起重機操作單一級學科怎麼準備？題庫、及格分數一次看",
        "desc": "固定式起重機操作單一級學科 80 題、60 分及格，996 題免費練。作業之準備與檢點 267 題、吊掛操作與指揮 224 題，兩章佔專業題八成以上，吊掛方法圖題也收了。",
        "judgment": "先講結論：先攻兩章。作業之準備與檢點 267 題、吊掛、操作與指揮 224 題，"
                    "兩章加起來 491 題，佔專業 600 題八成以上。兩章刷熟，專業 64 題裡大半就穩了。",
        "focus": "作業之準備與檢點考鋼索、吊鉤、軌道與各裝置的檢點標準，數字題多（撓度、荷重倍數這類），錯過就進錯題本。"
                 "吊掛、操作與指揮考吊掛方法、指揮手勢與荷重計算，吊掛圖題都收進來了，照圖認環眼、穿環、半掛三種吊法。"
                 "安全措施 76 題考緩衝裝置、防脫裝置與作業禁區，安全衛生法規 33 題考檢查期限與罰則，考前一週掃一輪即可。",
        "plan": "課表這樣排：第一週只攻準備檢點和吊掛指揮兩章，點下面章節列各刷一輪，再進每日任務。"
                "填考試日期後系統把 996 題分到每一天，錯題優先排回來；剩 30 天就是每天約 34 題。"
                "模擬考每週至少完整考 2 次，看分數條離 60 分還差多少；及格預估連續兩次站上 65 分以上，考場通常就夠用了。",
        "faq": [
            ("固定式起重機操作單一級學科幾題、幾分及格？",
             "80 題單選、100 分鐘，每題 1.25 分，60 分及格。組成是專業 64 題＋共同科目（職業安全衛生、工作倫理與職業道德、環境保護、節能減碳）每科 4 題。"),
            ("吊掛方法的圖題要怎麼練？",
             "吊掛、操作與指揮章的吊掛圖題都收進題庫了，練習時直接看圖作答。先分清環眼吊法、穿環吊法、半掛吊法三種圖面差在哪。"),
            ("題庫是最新版嗎？",
             "共同科目是 116 年版；專業副本無封面，版次照官方檔名 061004A13，核對中。規定以技能檢定中心公告為準。"),
        ],
    },
    "18100": {
        "title": "門市服務丙級學科怎麼準備？題庫、及格分數一次看",
        "desc": "門市服務丙級學科 80 題、60 分及格，1,018 題免費練。零售概論 135 題、顧客服務作業 129 題，兩章佔專業題四成以上，陳列與賣場平面圖題也收了。",
        "judgment": "先講結論：先攻兩章。零售概論 135 題、顧客服務作業 129 題，"
                    "兩章加起來 264 題，佔專業 622 題四成以上。再加上門市行政 90 題，三章就過半了。",
        "focus": "零售概論考零售型態、連鎖經營與行銷觀念，名詞定義題多，先把直營／加盟、量販／超商的差別分清。"
                 "顧客服務作業考客訴處理與服務流程，情境題多，記住先安撫、再處理的順序。"
                 "商品處理作業 87 題的陳列圖、賣場平面圖題都收進來了，照圖認視線焦點與動線。"
                 "櫃台作業 54 題考 POS 與結帳流程，簡易設備操作 66 題考照明與設備安全，考前掃一輪即可。",
        "plan": "課表這樣排：第一週只攻零售概論和顧客服務兩章，點下面章節列各刷一輪，再進每日任務。"
                "填考試日期後系統把 1,018 題分到每一天，錯題優先排回來；剩 30 天就是每天約 34 題。"
                "模擬考每週至少完整考 2 次，看分數條離 60 分還差多少；及格預估連續兩次站上 65 分以上，考場通常就夠用了。",
        "faq": [
            ("門市服務丙級學科幾題、幾分及格？",
             "80 題單選、100 分鐘，每題 1.25 分，60 分及格。組成是專業 64 題＋共同科目（職業安全衛生、工作倫理與職業道德、環境保護、節能減碳）每科 4 題。"),
            ("陳列和賣場平面圖的圖題要怎麼練？",
             "商品處理作業章的陳列圖、視線範圍與賣場平面圖題都收進題庫了，練習時直接看圖作答。先認視線焦點、消費者動線這兩類最常出現的圖。"),
            ("題庫是最新版嗎？",
             "專業是 115 年公告版，官方檔名 181003A13；共同科目是 116 年版。規定以技能檢定中心公告為準。"),
        ],
    },
}

# 中餐文章同時服務葷/素兩科：落地頁連結與刷題入口各給一份
EXTRA = {
    "07602": {"also": ["07601"]},
}

# 相關科內鏈（2026-12-27 內鏈缺口第 3 項）：同群優先，群內只有兩科的補一科內容相近的。
# 值 = [(相關科代號, 一句白話理由)]，錨點自動用該篇標題前段。
RELATED = {
    "07602": [("07700", "食品安全衛生那 16 題兩科共用"), ("17800", "飲食和衛生觀念相通")],
    "07700": [("07602", "食品安全衛生那 16 題兩科共用"), ("17800", "飲食和衛生觀念相通")],
    "00700": [("01300", "配線觀念相通"), ("00100", "水電空調常一起考"), ("01600", "水電不分家")],
    "00100": [("00700", "水電空調常一起考"), ("01000", "冰箱冷氣故障判斷相通")],
    "01600": [("00700", "水電不分家"), ("00100", "同屬水電空調類")],
    "14900": [("11800", "資訊和商業常一起準備"), ("02800", "電腦相關觀念相通")],
    "11800": [("14900", "資訊和商業常一起準備"), ("02800", "電腦相關觀念相通")],
    "02000": [("14500", "引擎和電系觀念相通"), ("15100", "車輛機械相近")],
    "14500": [("02000", "引擎和電系觀念相通"), ("15100", "車輛機械相近")],
    "02800": [("01300", "電路觀念相通"), ("01000", "家電電路相通")],
    "01300": [("02800", "電路觀念相通"), ("00700", "配線觀念相通")],
    "01000": [("00100", "冰箱冷氣故障判斷相通"), ("02800", "家電電路相通")],
    "17800": [("10000", "同屬生活服務類"), ("07602", "飲食和衛生觀念相通")],
    "10000": [("17800", "同屬生活服務類"), ("07602", "衛生觀念相通")],
    "15100": [("06100", "同屬機械操作類，安全法規相近"), ("02000", "車輛機械相近")],
    "06100": [("15100", "同屬機械操作類，安全法規相近"), ("01300", "工業現場觀念相近")],
    "18100": [("14900", "同屬資訊商業類，帳表觀念相通"), ("11800", "POS 和電腦操作相近")],
}

# 中餐文章錨點統一（2026-12-27 內鏈缺口第 2 項）：葷/素 exam、頁尾清單同一寫法，
# 與文章實際標題一致，不暗示有葷食/素食專篇。
GUIDE_ANCHOR = {"07602": "中餐烹調丙級學科怎麼準備（葷食素食差在哪）"}


def guide_anchor(code):
    return GUIDE_ANCHOR.get(code) or GUIDES[code]["title"].split("？")[0]


def chapter_stats(qs):
    counts = collections.Counter(q["section"] for q in qs)
    return counts.most_common()


def subsidy_page(tax_order, tax_group):
    """補助總覽 /subsidy/（2026-12-28）：三種錢分開講，資料在 career-data.py SUBSIDY。
    expires 已過期自動標「這項已截止」，不靠人記得下架。"""
    today = datetime.date.today()
    title = "技術士考照補助：哪筆錢你領得到"
    desc = "一般身分考丙級，考過沒有常態獎金。真的領得到的是訓練費補助（在職 80%、特定對象 100%，3 年最高 10 萬）與 13 類特定對象檢定費全免；原住民丙級 6,000 元是全國例外。"
    rows = []
    for s in SUBSIDY:
        expired = s.get("expires") and datetime.date.fromisoformat(s["expires"]) < today
        note = "這項已截止，以官方公告為準。" if expired else ""
        src = f' <a href="{esc(s["source_url"])}" rel="noopener">官方出處</a>' if s.get("source_url") else ""
        rows.append(
            f'    <div class="row static"><span class="row-main"><strong>{esc(s["kind"])}・{esc(s["title"])}</strong>'
            f'<small>{esc(s["body"])}{note}（查證 {esc(s["verified_date"])}{src}）</small></span></div>')
    career_links = "、".join(
        f'<a href="/guide/{c}/#after">{esc(META[c]["name"])}考過之後</a>'
        for c in tax_order if c in CAREER)
    other_guides = grouped_links(
        [c for c in tax_order if c in GUIDES], tax_group,
        lambda c: f'<a href="/guide/{c}/">{esc(guide_anchor(c))}</a>')
    jsonld = {"@context": "https://schema.org", "@type": "Article",
              "headline": title, "description": desc, "inLanguage": "zh-Hant",
              "datePublished": today.isoformat(), "dateModified": today.isoformat(),
              "author": {"@type": "Organization", "name": "證照刷題"},
              "publisher": {"@type": "Organization", "name": "證照刷題"},
              "mainEntityOfPage": f"{SITE}/subsidy/", "image": f"{SITE}/og.png"}
    page = f"""<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}｜證照刷題</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{SITE}/subsidy/">
<meta property="og:type" content="article">
<meta property="og:site_name" content="證照刷題">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{SITE}/subsidy/">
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
<script type="application/ld+json">
{json.dumps(jsonld, ensure_ascii=False)}
</script>
<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{{"token": "5f216d6a42d34ca794565135b624356e"}}'></script>
<script defer src="/analytics.js"></script>
</head>
<body class="has-sticky-cta">
<header class="topbar">
  <div class="topbar-inner">
    <div class="brand"><a href="/" style="color:inherit;text-decoration:none">證照刷題</a><span>丙級・單一級學科</span></div>
  </div>
</header>
<main class="guide">
  <p class="kicker">技術士技能檢定・補助</p>
  <h1>{esc(title)}</h1>
  <p class="guide-lead">先講結論：一般身分考丙級，考過沒有常態獎金可領。真的領得到的是訓練費補助和特定身分報名費全免，下面三種錢分開講，哪筆是你的看身分。</p>
  <div class="rows">
{chr(10).join(rows)}
  </div>
  <h2>考過之後：工作、薪水、往上怎麼走</h2>
  <p class="body">先看這幾科：{career_links}。每科判斷句、薪資口徑、法規門檻和升等路徑都寫好了，數字綁查證日期。</p>
  <a class="primary landing-cta" href="/">開始練 5 題 →</a>
  <h2>規定以官方公告為準</h2>
  <p class="body">本站不是官方網站。補助資格、金額與期限以勞動部、勞動力發展署及設籍縣市當年度公告為準；縣市計畫常有年度預算，考過先查、別過期。</p>
</main>
<footer>證照刷題・丙級・單一級學科題庫・目前免費
<details class="fold"><summary>學科怎麼準備</summary><div class="fold-body">{other_guides}</div></details>
不是官方網站，規定以技能檢定中心公告為準・有問題寫信：<a href="mailto:mumu9988@muse.ai">聯絡信箱</a>・<a href="/sitemap.xml">網站地圖</a><br>本站使用 Google Analytics 與 Cloudflare 統計流量，不蒐集個人資料。</footer>
</body>
</html>
"""
    out = ROOT / "subsidy" / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page, encoding="utf-8")
    print("subsidy/index.html 補助總覽")


def main():
    bank = json.loads((ROOT / "data/questions.json").read_text(encoding="utf-8"))
    questions = bank["questions"]
    common = [q for q in questions if q["exam"] == "common"]
    today = datetime.date.today().isoformat()

    def exam_data(code):
        meta = META[code]
        pro = [q for q in questions if q["exam"] == code]
        shared = meta.get("shared")
        shared_qs = [q for q in questions if q["exam"] == shared[0]] if shared else []
        return meta, pro, shared, shared_qs, len(pro) + len(shared_qs) + len(common)

    tax_order, tax_group = exam_taxonomy()
    guide_codes = [c for c in tax_order if c in GUIDES] + [c for c in GUIDES if c not in tax_order]
    for code in guide_codes:
        g = GUIDES[code]
        meta, pro, shared, shared_qs, total = exam_data(code)
        name = meta["name"]
        also = EXTRA.get(code, {}).get("also", [])
        if shared:
            mock_comp = f"專業 48 題＋{shared[1]} 16 題＋共同科目每科 4 題"
        else:
            mock_comp = "專業 64 題＋共同科目每科 4 題"
        top = chapter_stats(pro)[:3]
        top_text = "、".join(f"{s} {n} 題" for s, n in top)
        url = f"{SITE}/guide/{code}/"

        cta_codes = [code] + also
        ctas = "\n".join(
            f'    <a class="primary landing-cta" href="/?exam={c}&start=practice">開始練 5 題（{META[c]["name"]}）→</a>'
            for c in cta_codes)
        exam_links = "、".join(
            f'<a href="/exam/{c}/">{esc(META[c]["name"])}學科題庫（{exam_data(c)[4]:,} 題）</a>'
            for c in cta_codes)
        related = "；".join(
            f'<a href="/guide/{c}/">{esc(guide_anchor(c))}</a>（{esc(note)}）'
            for c, note in RELATED.get(code, []))
        related_block = (f'  <h2>相關科也看看</h2>\n'
                         f'  <p class="body">準備這一科的人，常順便看這幾科：{related}。</p>\n'
                         if related else "")
        other_guides = grouped_links(
            [c for c in guide_codes if c != code], tax_group,
            lambda c: f'<a href="/guide/{c}/">{esc(guide_anchor(c))}</a>')

        shared_block = ""
        if shared:
            shared_block = (f'    <h3>{esc(shared[1])}（{len(shared_qs):,} 題，模擬考抽 16 題）</h3>\n'
                            f'{chapter_rows(shared_qs, code, chart_label=shared[1] + "各章題數")}\n')
        also_block = ""
        for c in also:
            _, apro, _, _, atotal = exam_data(c)
            also_block += (f'    <h3>{esc(META[c]["name"])}專業科目（{len(apro):,} 題，'
                           f'加共同共 {atotal:,} 題）</h3>\n'
                           f'{chapter_rows(apro, c, chart_label=META[c]["name"] + "專業科目各章題數")}\n')

        faq_all = list(g["faq"]) + (CAREER[code]["faq"] if code in CAREER else [])
        faq_html = "\n".join(
            f'    <details class="faq-item"><summary>{esc(q)}</summary><p class="body">{esc(a)}</p></details>'
            for q, a in faq_all)
        jsonld = {
            "@context": "https://schema.org",
            "@graph": [
                {"@type": "Article", "headline": g["title"], "description": g["desc"],
                 "inLanguage": "zh-Hant", "datePublished": today, "dateModified": today,
                 "author": {"@type": "Organization", "name": "證照刷題"},
                 "publisher": {"@type": "Organization", "name": "證照刷題"},
                 "mainEntityOfPage": url, "image": f"{SITE}/og.png"},
                {"@type": "FAQPage", "mainEntity": [
                    {"@type": "Question", "name": q,
                     "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq_all]},
            ],
        }
        page = f"""<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(g["title"])}｜證照刷題</title>
<meta name="description" content="{esc(g["desc"])}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="證照刷題">
<meta property="og:title" content="{esc(g["title"])}">
<meta property="og:description" content="{esc(g["desc"])}">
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
<script type="application/ld+json">
{json.dumps(jsonld, ensure_ascii=False)}
</script>
<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{{"token": "5f216d6a42d34ca794565135b624356e"}}'></script>
<script defer src="/analytics.js"></script>
</head>
<body>
<header class="topbar">
  <div class="topbar-inner">
    <div class="brand"><a href="/" style="color:inherit;text-decoration:none">證照刷題</a><span>丙級・單一級學科</span></div>
  </div>
</header>
<main class="guide">
  <p class="kicker">技術士技能檢定・學科（筆試）準備・{esc(tax_group.get(code, "其他類"))}</p>
  <h1>{esc(g["title"])}</h1>
  <p class="guide-lead">{esc(g["judgment"])}</p>
  <p class="body">直接刷題：{exam_links}，點章就能練。</p>
  <div class="rows">
    <div class="row static"><span class="row-main"><strong>學科 80 題・100 分鐘・60 分及格</strong><small>{esc(mock_comp)}，每題 1.25 分</small></span></div>
    <div class="row static"><span class="row-main"><strong>題庫共 {total:,} 題，免費練</strong><small>專業 {len(pro):,} 題{("＋" + shared[1] + " " + format(len(shared_qs), ",") + " 題") if shared else ""}＋共同科目 {len(common):,} 題。免註冊</small></span></div>
    <div class="row static"><span class="row-main"><strong>最大的章先練</strong><small>{esc(top_text)}</small></span></div>
    <a class="row" href="/?exam={code}&start=pro"><span class="row-main"><strong>116 年第 1 梯次 1/4～1/13 報名</strong><small>留 Email，報名開始提醒你，衝刺排程好了也通知你。免費，不寄廣告</small></span><span class="row-go">›</span></a>
  </div>
{ctas}
{try_block(code, name, pro)}
  <h2>每一章有幾題，先練大的</h2>
  <p class="body">{esc(g["focus"])}</p>
  <p class="note">條越長題越多。點開看全部章節，點一章直接練那章。</p>
  <details class="fold"><summary>全部章節（點開選章練）</summary><div class="fold-body">
  <h3>{esc(name)}專業科目（{len(pro):,} 題）</h3>
{chapter_rows(pro, code, chart_label=name + "專業科目各章題數")}
{also_block}{shared_block}  <details class="fold"><summary>共同科目（{len(common):,} 題，每科抽 4 題）</summary><div class="fold-body">
{chapter_rows(common, code, with_subject=True, chart_label="共同科目各科題數")}
  </div></details>
  </div></details>
  <h2>練習怎麼排</h2>
  <p class="body">一次 5 題，不限次。填考試日期，每天建議量分到考前（20–100 題）。錯題自動排明天複習，答對推 3 天、7 天，再對就移出。先做 20 題診斷估分，進階考 80 題模擬考（每天 1 次），估算不保證通過。</p>
  <p class="body">{esc(g["plan"])}</p>
{ctas}
{career_block(code)}  <h2>常見問題</h2>
{faq_html}
{related_block}  <details class="fold"><summary>題目從哪裡來</summary><div class="fold-body">
  <p class="body">題目來自技能檢定中心公開題庫。{esc(meta.get("version_note", ""))}不是官方網站，規定以技能檢定中心公告為準。</p>
  </div></details>
</main>
<div class="sticky-cta"><a href="/?exam={code}&start=practice">開始練 5 題 →</a></div>
<footer>證照刷題・丙級・單一級學科題庫・目前免費<br>
直接刷題：{exam_links}・<a href="/subsidy/">技術士考照補助</a>
<details class="fold"><summary>其他科怎麼準備</summary><div class="fold-body">{other_guides}</div></details>
不是官方網站，規定以技能檢定中心公告為準・有問題寫信：<a href="mailto:mumu9988@muse.ai">聯絡信箱</a>・<a href="/sitemap.xml">網站地圖</a><br>本站使用 Google Analytics 與 Cloudflare 統計流量，不蒐集個人資料。</footer>
<script src="/try.js?v={CSS_VER}"></script>
</body>
</html>
"""
        out = ROOT / "guide" / code / "index.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(page, encoding="utf-8")
        print(f"guide/{code}/index.html {g['title']} 總 {total:,} 題")

    subsidy_page(tax_order, tax_group)

    # 首頁頁尾文章連結（markers 之間自動同步）
    index = ROOT / "index.html"
    text = index.read_text(encoding="utf-8")
    links = grouped_links(
        guide_codes, tax_group,
        lambda c: f'<a href="/guide/{c}/">{esc(guide_anchor(c))}</a>')
    block = f"<!-- guide-links:start -->\n學科怎麼準備（照分類）：<br>{links}<br>\n<!-- guide-links:end -->"
    if "<!-- guide-links:start -->" in text:
        new_text, n = re.subn(r"<!-- guide-links:start -->.*?<!-- guide-links:end -->",
                              block, text, flags=re.S)
    else:
        new_text, n = re.subn(r"(<!-- exam-links:end -->)", r"\1\n" + block, text, count=1)
    if n == 1 and new_text != text:
        index.write_text(new_text, encoding="utf-8")
        print("index.html 頁尾文章連結已同步")
    elif n != 1:
        print("警告：index.html 找不到 exam-links markers，頁尾文章連結未同步")


if __name__ == "__main__":
    main()
