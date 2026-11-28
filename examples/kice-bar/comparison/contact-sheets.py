"""Make numbered source contact sheets (Pillow; no network/fonts or chart build required).

    python3 examples/kice-bar/comparison/contact-sheets.py [output-directory]
"""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, nargs='?', default=ROOT / 'test-results/bar-contact-sheets')
    output = parser.parse_args().output
    entries = json.loads((HERE / 'inventory.json').read_text(encoding='utf-8'))['references']
    output.mkdir(parents=True, exist_ok=True)
    for start in range(0, len(entries), 9):
        page = Image.new('RGB', (1260, 885), '#ededed')
        draw = ImageDraw.Draw(page)
        for j, entry in enumerate(entries[start:start + 9]):
            path = ROOT / entry['source']
            if not path.is_file():
                raise SystemExit(f'Local reference PNG missing: {path}')
            with Image.open(path) as source:
                thumb = source.convert('RGB')
                thumb.thumbnail((409, 262), Image.Resampling.LANCZOS)
            x, y = (j % 3) * 420, (j // 3) * 295
            page.paste(thumb, (x + (420 - thumb.width) // 2, y + 25))
            draw.text((x + 5, y + 4), f"{start+j+1:03d}  {entry['id']}", fill='black')
        page.save(output / f'sheet-{start // 9 + 1:02d}.png')
    print(f'{len(entries)} references → {output}')


if __name__ == '__main__':
    main()
