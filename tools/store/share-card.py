"""生成中英两张 1200×630 分享卡。

版本号从 index.html 读，避免卡片上再出现「v3.6 而产品是 v3.8」这种自相矛盾。
Run: python3 tools/store/share-card.py
"""
import pathlib, re
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parents[2]
VER = re.search(r"ORCS v(\d+\.\d+)", (ROOT / "index.html").read_text(encoding="utf-8")).group(1)

W, H = 1200, 630
BG, INK, MUTE, ACC, PANEL = (237, 241, 242), (11, 26, 32), (88, 109, 116), (10, 106, 114), (251, 252, 252)
SANS = "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf"
SANS_B = "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf"
SERIF = "/usr/share/fonts/truetype/noto/NotoSerif-Bold.ttf"
SERIF_ZH = "/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc"
SANS_ZH = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
SANS_ZH_B = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"

CONTENT = {
    "zh": dict(
        brand="ORCS · 器官替代推演台",
        head="把「能回补多少年」拆成可复算的参数",
        sub=["12 器官 × 6 条替代路径：区间估计、十年总成本", "与不确定性，全部在本地算给你看。"],
        panel=("B 方案 · 六项序贯替代", [("回补", "9.9", "年"), ("生理年龄", "56.5", "岁"), ("十年总成本", "1,236", "万")],
               "单次 760 万 · 增量 124 万 / 回补年"),
        foot="示例参数 · 非医疗器械 · 不替代临床判断",
        serif=SERIF_ZH, sans=SANS_ZH, sans_b=SANS_ZH_B, out="share-card-1200x630.png",
    ),
    "en": dict(
        brand="ORCS · ORGAN REPLACEMENT SIMULATOR",
        head="Turn “how many years back” into recomputable parameters",
        sub=["12 organs × 6 pathways: interval estimates, ten-year cost", "and uncertainty — all computed on your device."],
        panel=("Combination B · six sequential replacements", [("Rollback", "9.9", "yrs"), ("Biological age", "56.5", "yrs"), ("Ten-year cost", "1,236", "¥10k")],
               "760 ¥10k once · 124 ¥10k per rollback-year"),
        foot="Illustrative parameters · Not a medical device · Not a substitute for clinical judgement",
        serif=SERIF, sans=SANS, sans_b=SANS_B, out="share-card-en-1200x630.png",
    ),
}


def draw_card(lang):
    c = CONTENT[lang]
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    for x in range(0, W, 60):                      # 极淡的网格，和站点的仪器感对齐
        d.line([x, 0, x, H], fill=(232, 237, 238))
    for y in range(0, H, 60):
        d.line([0, y, W, y], fill=(232, 237, 238))

    d.text((72, 78), c["brand"], font=ImageFont.truetype(c["sans_b"], 20), fill=ACC)
    d.line([72, 112, 600, 112], fill=(120, 160, 163), width=2)

    # 标题必须在左栏 620px 内折完：英文长句按词折，中文按字折，字号不够就降
    LEFT = 620
    size = 54 if lang == "zh" else 46
    lines = []
    while size >= 30:
        fh = ImageFont.truetype(c["serif"], size)
        lines, cur = [], ""
        units = list(c["head"]) if lang == "zh" else c["head"].split(" ")
        sep = "" if lang == "zh" else " "
        for u in units:
            trial = (cur + sep + u) if cur else u
            if d.textlength(trial, font=fh) <= LEFT or not cur:
                cur = trial
            else:
                lines.append(cur); cur = u
        lines.append(cur)
        if len(lines) <= 2 and all(d.textlength(l, font=fh) <= LEFT for l in lines):
            break
        size -= 2
    y = 150
    for ln in lines:
        d.text((72, y), ln, font=fh, fill=INK); y += int(size * 1.28)
    fs = ImageFont.truetype(c["sans"], 21)
    y += 10
    for ln in c["sub"]:
        d.text((72, y), ln, font=fs, fill=MUTE); y += 32

    # 右侧读数卡
    px, py, pw, ph = 712, 96, 416, 440
    d.rectangle([px, py, px + pw, py + ph], fill=PANEL, outline=(203, 214, 217), width=1)
    d.rectangle([px, py, px + pw, py + 7], fill=ACC)
    d.text((px + 26, py + 30), c["panel"][0], font=ImageFont.truetype(c["sans_b"], 17), fill=ACC)
    ry = py + 74
    for label, num, unit in c["panel"][1]:
        d.text((px + 26, ry), label, font=ImageFont.truetype(c["sans"], 17), fill=MUTE)
        fn = ImageFont.truetype(c["sans_b"], 46)
        d.text((px + 24, ry + 22), num, font=fn, fill=INK)
        d.text((px + 30 + d.textlength(num, font=fn), ry + 44), unit, font=ImageFont.truetype(c["sans"], 16), fill=MUTE)
        ry += 104
    d.text((px + 26, py + ph - 34), c["panel"][2], font=ImageFont.truetype(c["sans"], 15), fill=MUTE)

    d.line([72, 560, W - 72, 560], fill=(203, 214, 217), width=1)
    d.text((72, 578), c["foot"], font=ImageFont.truetype(c["sans"], 17), fill=MUTE)
    tag = f"SUB-0117 / D4 · v{VER}"
    d.text((W - 72 - d.textlength(tag, font=ImageFont.truetype(c["sans"], 17)), 578), tag,
           font=ImageFont.truetype(c["sans"], 17), fill=MUTE)

    out = ROOT / "assets" / c["out"]
    im.save(out, optimize=True)
    print(f"{c['out']}  {out.stat().st_size // 1024} KB  v{VER}")


if __name__ == "__main__":
    for lg in ("zh", "en"):
        draw_card(lg)
