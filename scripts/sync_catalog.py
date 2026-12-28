import urllib.request
import re
import json
import pathlib
from datetime import datetime, timezone, timedelta
from html import unescape

HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept-Language': 'zh-HK,zh;q=0.9,en;q=0.8'
}

def scrape_chillveg():
    req = urllib.request.Request('https://www.chillveg.store/products', headers=HEADERS)
    html = urllib.request.urlopen(req, timeout=25).read().decode('utf-8', errors='ignore')
    cards = re.split(r'(?=<product-item\b|class="product-item\b)', html)
    items = []
    seen = set()

    for card in cards[1:]:
        t_m = re.search(r'class="title[^"]*"[^>]*>\s*([^<{][^<]*?)\s*<', card, re.S)
        i_m = re.search(r'https://shoplineimg\.com/6218baeabed70c00260c77bb/([a-f0-9]+)/\d+x\.(jpg|jpeg|png)', card, re.I)
        p_m = re.search(r'HK\$[\d,]+(?:\.\d+)?', card)
        if not t_m or not i_m:
            continue
        title = unescape(t_m.group(1)).strip()
        if not title or title in seen:
            continue
        seen.add(title)
        ext = i_m.group(2).lower()
        items.append({
            'src': f'https://shoplineimg.com/6218baeabed70c00260c77bb/{i_m.group(1)}/800x.{ext}',
            'caption': title,
            'price': p_m.group(0) if p_m else '',
            'subtitle': 'Chillveg 精選款式'
        })
    return items

def main():
    items = scrape_chillveg()
    hk_tz = timezone(timedelta(hours=8))
    now_str = datetime.now(hk_tz).strftime('%Y-%m-%d %H:%M HKT')
    root = pathlib.Path(__file__).resolve().parent.parent
    out = root / 'catalog.json'
    payload = {
        'updatedAt': now_str,
        'source': 'https://www.chillveg.store/products',
        'photos': items
    }
    out.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'Synced {len(items)} products to {out} ({now_str})')

if __name__ == '__main__':
    main()
