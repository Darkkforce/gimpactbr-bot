#!/usr/bin/env python3
"""Baixa os ícones do StarRailRes para vel/icons/ (64 px) e gera icons.data.js. Rode de novo quando sair personagem. Requer Pillow."""
import io, json, pathlib, re, unicodedata, urllib.request
from PIL import Image
BASE = "https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/"
VEL = pathlib.Path(__file__).resolve().parent.parent
get = lambda p: urllib.request.urlopen(BASE + p, timeout=30).read()
norm = lambda s: re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFD", s.lower()))
names, first = {}, {}
(VEL / "icons").mkdir(exist_ok=True)
for lang in ("en", "pt"):
    for cid, c in json.loads(get(f"index_new/{lang}/characters.json")).items():
        if "{" in c["name"]:
            continue
        out = VEL / "icons" / f"{cid}.webp"
        if not out.exists():
            Image.open(io.BytesIO(get(c["icon"]))).resize((64, 64), Image.LANCZOS).save(out, quality=82)
        names.setdefault(norm(c["name"]), cid)
        first.setdefault(norm(c["name"].split()[0]), set()).add(c["name"])
for word, full in first.items():   # primeiro nome, só quando não há ambiguidade
    if len(full) == 1:
        names.setdefault(word, names[norm(next(iter(full)))])
# apelidos e invocações (usam a foto do dono); o Desbravador não tem nome próprio nos dados
for alias, cid in {"summeretto": "1512", "ratio": "1305", "songbirds": "1512", "netherwing": "1407", "littleica": "1409", "mem": "8008", "desbravador": "8008", "trailblazer": "8008"}.items():
    if not (VEL / "icons" / f"{cid}.webp").exists():
        Image.open(io.BytesIO(get(f"icon/character/{cid}.png"))).resize((64, 64), Image.LANCZOS).save(VEL / "icons" / f"{cid}.webp", quality=82)
    names[alias] = cid
(VEL / "icons.data.js").write_text("// Gerado por tools/icons.py\nwindow.HSR_ICONS = " + json.dumps(names, sort_keys=True) + ";\n", encoding="utf-8")
print(len(set(names.values())), "ícones,", len(names), "nomes")
