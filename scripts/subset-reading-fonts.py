"""Build optional WOFF2s from the checked-in OFL faces. Run from the repo root
with Python 3, fonttools 4.69.1 and brotli 1.2.1. No build-time dependency.
Stale subsets are ignored by Hugo when their matching text changes.
"""
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import re

from fontTools.merge import Merger
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

FONTS = Path("static/fonts/noto-serif-sc/v5.2.8")
MANIFESTS = Path("assets/fonts/reading")
POSTS = ("ai-agent/posts/agent-eval-from-failures", "growth/posts/2026-annual-review")


def subset(text, weight, name):
    chars = {ord(c) for c in text if re.match(r"[\u3000-\u303f\u3400-\u9fff\uff01-\uff60]", c)}
    opts = Options()
    # Standalone horizontal Chinese ideographs. Preserve original advances.
    opts.layout_features = []
    opts.drop_tables += ["BASE", "vhea", "vmtx", "STAT", "GSUB", "GPOS"]
    with TemporaryDirectory() as scratch:
        pieces = []
        for source in sorted((FONTS / "files").glob(f"*-{weight}-normal.woff2")):
            face = TTFont(source, recalcTimestamp=False)
            keep = chars.intersection(face.getBestCmap())
            if not keep:
                continue
            cutter = Subsetter(options=opts)
            cutter.populate(unicodes=keep)
            cutter.subset(face)
            filename = Path(scratch) / source.stem
            face.flavor = None
            face.save(filename)
            pieces.append(str(filename))
            chars -= keep
        combined = Merger().merge(pieces)
        # The merger sets both timestamps to now. Use the original font date.
        combined["head"].created = face["head"].created
        combined["head"].modified = face["head"].modified
        combined.recalcTimestamp = False
        combined.flavor = "woff2"
        output = Path(scratch) / "combined.woff2"
        combined.save(output)
        payload = output.read_bytes()
        if name == "study-display":
            asset = FONTS / "study-display.woff2"
        else:
            asset = FONTS / f"{name}-{weight}-{sha256(payload).hexdigest()[:12]}.woff2"
        asset.write_bytes(payload)
        print(asset, len(payload), "bytes", len(combined.getBestCmap()), "characters")
        return "/" + asset.relative_to("static").as_posix()


def main():
    MANIFESTS.mkdir(parents=True, exist_ok=True)
    subset("从这篇认识我熊鑫伟正在写的我的旅行书产品发布记录构建文章游记写作项目和一路上思考", 700, "study-display")
    for post in POSTS:
        source = Path(f"content/zh/{post}.md")
        text = source.read_text()
        bold = " ".join(re.findall(r"^title:.*|^#+ .*|\*\*[^*]+\*\*", text, re.M))
        # Preserve Latin text and punctuation with the original, hinted faces.
        manifest = (FONTS / "noto-serif-sc.css").read_text()
        css = [rule.replace("url(./", f"url(/{FONTS.relative_to('static')}/")
               .replace("font-display: swap", "font-display: optional")
               for rule in re.findall(r"@font-face\s*\{[^}]+\}", manifest)
               if "noto-serif-sc-latin-" in rule]
        for weight, copy in [(400, text), (700, bold)]:
            url = subset(copy, weight, source.stem)
            css.append(
                '@font-face{font-family:"Noto Serif SC";font-display:optional;'
                f'font-weight:{weight};src:url("{url}") format("woff2");'
                'unicode-range:U+3000-303F,U+3400-9FFF,U+FF01-FF60}'
            )
        digest = sha256(text.encode()).hexdigest()[:12]
        (MANIFESTS / f"{source.stem}-{digest}.css").write_text("\n".join(css) + "\n")


if __name__ == "__main__":
    main()
