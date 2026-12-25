"""Subset the museum's fonts to the characters it prints (visitors' own text falls back to system fonts).
Needs: pip install fonttools brotli; source TTFs in ../fonts-src (or pass a folder)."""
import pathlib, subprocess, sys
root = pathlib.Path(__file__).resolve().parent.parent
src = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root.parent / "fonts-src"
chars = set("".join(p.read_text("utf8") for d in ("src", "film", "kit") for p in (root / d).rglob("*.*") if p.suffix in (".ts", ".tsx", ".html")))
chars |= {chr(c) for r in ((0x20, 0x17F), (0x3040, 0x30FF), (0x2010, 0x2027), (0x2080, 0x2089)) for c in range(*r)}
# These are drawn full-width in Japanese fonts, which leaves gaps in Latin text; let Arial/Georgia supply them.
chars -= set('°…′√×¼½⅛±∞≈≤≥→') | {chr(c) for c in range(0x370, 0x400)} | {chr(c) for c in range(0x2070, 0x20A0)} | set('²³¹⁰')
txt = root / "node_modules" / ".font-chars.txt"
txt.write_text("".join(sorted(c for c in chars if c.isprintable())), "utf8")
out = root / "src" / "styles" / "fonts"; out.mkdir(parents=True, exist_ok=True)
for name, dst in (("kaiseitokumin_KaiseiTokumin-Bold.ttf", "display"), ("zenkakugothicnew_ZenKakuGothicNew-Regular.ttf", "body"), ("zenkakugothicnew_ZenKakuGothicNew-Bold.ttf", "body-bold")):
    subprocess.run([sys.executable, "-m", "fontTools.subset", str(src / name), f"--text-file={txt}", "--flavor=woff2", "--layout-features=*", f"--output-file={out / (dst + '.woff2')}"], check=True)
    print(dst, (out / (dst + ".woff2")).stat().st_size // 1024, "KB")
# The adults' page of the printed kit is in Chinese.
kit = root / "kit" / "main.ts"
txt.write_text("".join(sorted(c for c in set(kit.read_text("utf8")) if c.isprintable())), "utf8")
subprocess.run([sys.executable, "-m", "fontTools.subset", str(src / "NotoSansSC.ttf"), f"--text-file={txt}", "--flavor=woff2", f"--output-file={root / 'kit' / 'NotoSansSC-subset.woff2'}"], check=True)
