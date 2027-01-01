"""
把 Noto Serif SC 完整字重裁成当前页面实际用字的 woff2 子集，显著缩小首屏字体。
用法：python scripts/subset-fonts.py
依赖：pip install fonttools brotli
注意：替换小作文正文/改文案后请重新运行本脚本，否则新增汉字会回退到系统宋体。
"""
from __future__ import annotations

import string
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TEXT_FILES = [
    ROOT / "index.html",
    *sorted((ROOT / "js").glob("*.js")),
    *sorted((ROOT / "css").glob("*.css")),
]
EXTRA = set(string.printable) | set("♪♫♩♬✦·—…“”‘’《》〈〉「」『』【】（）()，。！？；：、")

chars: set[str] = set(EXTRA)
for file in TEXT_FILES:
    chars.update(file.read_text(encoding="utf-8"))
text = "".join(sorted(chars))
glyph_file = ROOT / "_glyphs.txt"
glyph_file.write_text(text, encoding="utf-8")
print(f"[fonts] glyph chars: {len(chars)} -> {glyph_file.name}")

jobs = [
    ("noto-serif-sc-300.woff2", "noto-serif-sc-300-subset.woff2"),
    ("noto-serif-sc-400.woff2", "noto-serif-sc-400-subset.woff2"),
]

for src_name, dst_name in jobs:
    src = ROOT / "vendor" / "fonts" / src_name
    dst = ROOT / "vendor" / "fonts" / dst_name
    cmd = [
        sys.executable,
        "-m",
        "fontTools.subset",
        str(src),
        f"--text-file={glyph_file}",
        "--flavor=woff2",
        f"--output-file={dst}",
        "--layout-features=*",
        "--no-hinting",
    ]
    subprocess.run(cmd, check=True)
    print(f"[fonts] {src_name} -> {dst_name} ({dst.stat().st_size / 1024:.1f} KB)")

glyph_file.unlink(missing_ok=True)
