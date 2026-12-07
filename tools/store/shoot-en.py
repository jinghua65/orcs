"""Shot the six English store frames from the live /en/ page, then compose 1080x1920.

Run: python3 tools/store/shoot-en.py
Out: assets/store/en/store-0N-<slug>-1080x1920.png
"""
import json, pathlib, subprocess, sys
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "assets/store/en"
SHOTS = pathlib.Path("/tmp/orcs-en-shots")
URL = "https://jinghua65.github.io/orcs/en/"

W, H = 1080, 1920
CLIP_W, CLIP_H = 1080, 1548          # 0.6977 — same ratio as the Chinese set's inner frame
FRAME_W, FRAME_H = 872, 1249
FRAME_X, FRAME_TOP = 64, 352

BG = (237, 241, 242)
INK = (23, 41, 43)
ACC = (10, 106, 114)
MUTE = (94, 111, 113)
LINE = (206, 214, 214)

SANS = "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf"
SANS_B = "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf"
SERIF = "/usr/share/fonts/truetype/noto/NotoSerif-Bold.ttf"

FRAMES = [
    ("01", "one-screen-five-readings",
     "One screen, five readings",
     'Turn “how many years younger”\ninto an auditable curve',
     "Age, rollback, ten-year cost, immune load, evidence grade — recomputed on every change.",
     0, ["66.4 → 56.5", "1,236 ¥10k", "grade D"]),
    ("02", "twelve-organs",
     "Twelve organs, real markers",
     "Twelve organs, and the markers\nbehind each figure",
     "Reserve bars, decline rates and a priority index — every cell traceable to a source.",
     1704, ["12 organs", "priority 80", "6 markers each"]),
    ("03", "six-pathways",
     "Six pathways, one frame",
     "Six pathways per organ,\nscored on the same frame",
     "Fit grade, immune load, ten-year cost, durability — no pathway escapes the same six axes.",
     2536, ["6 dimensions", "A 90 → D 40", "6 per organ"]),
    ("04", "every-reading-recomputes",
     "Move a slider, recompute",
     "Move one slider and every\nreading recomputes",
     "Twelve organ inputs in, compensation gain and cost out. Nothing is hidden behind a paywall.",
     3519, ["52 parameters", "500 runs", "0 server calls"]),
    ("05", "ten-year-interval",
     "Ten years, with an interval",
     "Ten years, with an 80%\ninterval — not one line",
     "The band is the honest part: 55.2–57.6, not a single confident number.",
     4630, ["55.2 – 57.6", "B 56.5", "C 52.3"]),
    ("06", "ranker-inside-constraints",
     "Ranking inside constraints",
     "A ranker that only orders\ninside your constraints",
     "Budget, immunity and duration become hard walls; the recommendation is what survives them.",
     8376, ["ceiling 300", "immune < 45", "M3 preferred"]),
]


def shoot():
    SHOTS.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/local/bin/chromium", args=["--no-sandbox"])
        pg = b.new_page(viewport={"width": W, "height": 1920}, device_scale_factor=1)
        pg.goto(URL, wait_until="networkidle", timeout=90000)
        # walk the page so lazy charts and canvas layers paint before we clip
        total = pg.evaluate("()=>document.body.scrollHeight")
        for y in range(0, total, 900):
            pg.evaluate(f"window.scrollTo(0,{y})")
            pg.wait_for_timeout(120)
        pg.evaluate("""() => {
          // 英文条目下截图里出现「中文」按钮，正是审核最容易挑的那一处，先藏掉
          document.querySelectorAll('a,button,span,li').forEach((el) => {
            const t = (el.innerText || '').trim();
            if (t === '中文' && el.offsetWidth > 0 && el.querySelectorAll('*').length < 3) {
              el.style.visibility = 'hidden';
            }
          });
        }""")
        pg.evaluate("window.scrollTo(0,0)")
        pg.wait_for_timeout(800)
        for idx, slug, cap, head, sub, y, _ in FRAMES:
            pg.evaluate(f"window.scrollTo(0,{y})")
            pg.wait_for_timeout(450)
            pg.screenshot(path=str(SHOTS / f"{idx}.png"),
                          clip={"x": 0, "y": 0, "width": CLIP_W, "height": CLIP_H})
        b.close()


def fit(text, font, width, draw):
    """Greedy wrap on explicit \\n then on spaces."""
    lines = []
    for block in text.split("\n"):
        words, cur = block.split(" "), ""
        for w in words:
            trial = (cur + " " + w).strip()
            if draw.textlength(trial, font=font) <= width or not cur:
                cur = trial
            else:
                lines.append(cur); cur = w
        lines.append(cur)
    return lines


def compose(idx, slug, cap, head, sub, kpis):
    canvas = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(canvas)
    f_num = ImageFont.truetype(SANS_B, 20)
    f_brand = ImageFont.truetype(SANS, 21)
    f_cap = ImageFont.truetype(SANS_B, 22)
    f_head = ImageFont.truetype(SERIF, 44)
    f_sub = ImageFont.truetype(SANS, 21)
    f_kpi = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", 38)  # 需要 → 与 − 字形
    f_small = ImageFont.truetype(SANS, 16)
    f_tiny = ImageFont.truetype(SANS, 15)

    # header
    d.rectangle([56, 56, 100, 100], fill=ACC)
    d.text((62, 65), "OR", font=ImageFont.truetype(SERIF, 22), fill=(255, 255, 255))
    d.text((114, 68), "ORCS · Organ Replacement & Functional Compensation", font=f_brand, fill=INK)
    tag = f"{idx} / 06"
    d.text((W - 56 - d.textlength(tag, font=f_num), 68), tag, font=f_num, fill=ACC)
    d.line([56, 118, W - 56, 118], fill=LINE, width=1)

    # caption + headline
    d.text((56, 146), cap.upper(), font=f_cap, fill=ACC)
    y = 182
    for ln in fit(head, f_head, W - 112, d):
        d.text((56, y), ln, font=f_head, fill=INK); y += 58
    y += 6
    for ln in fit(sub, f_sub, W - 130, d):
        d.text((56, y), ln, font=f_sub, fill=MUTE); y += 30

    # product frame
    shot = Image.open(SHOTS / f"{idx}.png").convert("RGB").resize((FRAME_W, FRAME_H), Image.LANCZOS)
    canvas.paste(shot, (FRAME_X, FRAME_TOP))
    # 底边渐隐：帧总是在正文中间被切断，硬边看起来像渲染失败，渐隐才像「还有下文」
    fade_h = 130
    band = shot.crop((0, FRAME_H - fade_h, FRAME_W, FRAME_H)).convert("RGBA")
    for i in range(fade_h):
        a = int(255 * (i / fade_h) ** 1.6)
        overlay = Image.new("RGBA", (FRAME_W, 1), BG + (a,))
        band.paste(Image.alpha_composite(band.crop((0, i, FRAME_W, i + 1)), overlay), (0, i))
    canvas.paste(band.convert("RGB"), (FRAME_X, FRAME_TOP + FRAME_H - fade_h))
    d.rectangle([FRAME_X - 1, FRAME_TOP - 1, FRAME_X + FRAME_W, FRAME_TOP + FRAME_H], outline=LINE, width=1)

    # kpi row
    ky = 1652
    d.line([56, ky - 26, W - 56, ky - 26], fill=ACC, width=1)
    xs = (56, 396, 736)
    for (x, k) in zip(xs, kpis):
        f = f_kpi
        while d.textlength(k, font=f) > 300 and f.size > 24:
            f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", f.size - 2)
        d.text((x, ky + (38 - f.size)), k, font=f, fill=INK)

    # footer
    d.line([56, 1794, W - 56, 1794], fill=LINE, width=1)
    d.text((56, 1812), "Every figure recomputes from the three sliders.", font=f_small, fill=MUTE)
    foot = "ORCS v3.8 · Illustrative parameters · Not a medical device"
    d.text((W - 56 - d.textlength(foot, font=f_tiny), 1814), foot, font=f_tiny, fill=MUTE)

    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"store-{idx}-{slug}-1080x1920.png"
    canvas.save(path, optimize=True)
    print(f"{path.name}  {path.stat().st_size // 1024} KB")


if __name__ == "__main__":
    shoot()
    for f in FRAMES:
        compose(f[0], f[1], f[2], f[3], f[4], f[6])
