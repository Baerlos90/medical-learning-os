"""Genera le icone PWA (PNG) e la favicon SVG. Uso: python3 scripts/make_icons.py"""
from PIL import Image, ImageDraw
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "public" / "icons"
OUT.mkdir(parents=True, exist_ok=True)
BG, GOLD, GOLD2, LINE = (14, 16, 20), (201, 164, 92), (226, 194, 127), (120, 98, 58)

# Nodi del "skill tree" in coordinate 0..1
NODES = {"top": (0.5, 0.26), "l": (0.28, 0.56), "r": (0.72, 0.56), "bl": (0.28, 0.8), "br": (0.72, 0.8)}
EDGES = [("top", "l"), ("top", "r"), ("l", "bl"), ("r", "br"), ("l", "r")]

def draw(size, pad=0.0, rounded=True):
    s = size * 4
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if rounded:
        d.rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.22), fill=BG)
    else:
        d.rectangle([0, 0, s, s], fill=BG)
    inner = s * (1 - 2 * pad)
    P = lambda k: (s * pad + NODES[k][0] * inner, s * pad + NODES[k][1] * inner)
    for a, b in EDGES:
        d.line([P(a), P(b)], fill=LINE if (a, b) == ("l", "r") else GOLD, width=int(s * 0.028))
    for k, (x, y) in {k: P(k) for k in NODES}.items():
        r = inner * (0.085 if k == "top" else 0.06)
        if k == "top":  # diamante
            d.polygon([(x, y - r * 1.3), (x + r * 1.3, y), (x, y + r * 1.3), (x - r * 1.3, y)], fill=GOLD2)
        else:
            d.ellipse([x - r, y - r, x + r, y + r], fill=BG, outline=GOLD, width=int(s * 0.022))
    return img.resize((size, size), Image.LANCZOS)

draw(192).save(OUT / "icon-192.png")
draw(512).save(OUT / "icon-512.png")
draw(512, pad=0.12, rounded=False).save(OUT / "icon-maskable-512.png")
draw(180, rounded=False).save(OUT / "apple-touch-icon.png")

lines = "".join(
    f'<line x1="{NODES[a][0]*64:.1f}" y1="{NODES[a][1]*64:.1f}" x2="{NODES[b][0]*64:.1f}" y2="{NODES[b][1]*64:.1f}" stroke="{"#78623a" if (a,b)==("l","r") else "#c9a45c"}" stroke-width="1.8"/>'
    for a, b in EDGES)
circles = "".join(
    f'<circle cx="{x*64:.1f}" cy="{y*64:.1f}" r="3.8" fill="#0e1014" stroke="#c9a45c" stroke-width="1.4"/>'
    for k, (x, y) in NODES.items() if k != "top")
tx, ty = NODES["top"][0] * 64, NODES["top"][1] * 64
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0e1014"/>'
       f'{lines}{circles}<path d="M{tx} {ty-7} L{tx+7} {ty} L{tx} {ty+7} L{tx-7} {ty}Z" fill="#e2c27f"/></svg>')
(OUT / "favicon.svg").write_text(svg)
print("icone generate in", OUT)

# Versione desktop (Electron): .ico multi-risoluzione per l'exe e PNG per la finestra
ROOT = OUT.parent.parent
(ROOT / "build").mkdir(exist_ok=True)
big = draw(256)
big.save(ROOT / "build" / "icon.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
draw(512).save(ROOT / "desktop" / "icon.png")
print("icone desktop generate")
