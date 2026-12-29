import urllib.request
import re
import json
import time
import pathlib
from datetime import datetime, timezone, timedelta
from html import unescape

HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept-Language': 'zh-HK,zh;q=0.9,en;q=0.8'
}

def scrape_page(page_num):
    url = 'https://www.chillveg.store/products' if page_num == 1 else f'https://www.chillveg.store/products?page={page_num}'
    req = urllib.request.Request(url, headers=HEADERS)
    html = urllib.request.urlopen(req, timeout=25).read().decode('utf-8', errors='ignore')
    cards = re.split(r'(?=<product-item\b|class="product-item\b)', html)
    page_items = []

    for card in cards[1:]:
        t_m = re.search(r'class="title[^"]*"[^>]*>\s*([^<{][^<]*?)\s*<', card, re.S)
        i_m = re.search(r'https://shoplineimg\.com/6218baeabed70c00260c77bb/([a-f0-9]+)/\d+x\.(jpg|jpeg|png)', card, re.I)
        p_m = re.search(r'HK\$[\d,]+(?:\.\d+)?', card)
        if not t_m or not i_m:
            continue
        title = unescape(t_m.group(1)).strip()
        if not title:
            continue
        ext = i_m.group(2).lower()
        page_items.append({
            'src': f'https://shoplineimg.com/6218baeabed70c00260c77bb/{i_m.group(1)}/800x.{ext}',
            'caption': title,
            'price': p_m.group(0) if p_m else '',
            'subtitle': 'Chillveg 精選款式'
        })
    return page_items

def scrape_all_chillveg(max_pages=30):
    all_items = []
    seen_keys = set()

    for page in range(1, max_pages + 1):
        try:
            page_items = scrape_page(page)
        except Exception as e:
            print(f'Page {page} fetch error: {e}')
            break

        if not page_items:
            print(f'Page {page}: 0 items (done)')
            break

        added = 0
        for item in page_items:
            key = (item['caption'].upper(), item['src'])
            if key in seen_keys:
                continue
            seen_keys.add(key)
            all_items.append(item)
            added += 1

        print(f'Page {page}: found {len(page_items)} cards, added {added} new (total {len(all_items)})')
        if added == 0:
            break
        time.sleep(0.3)

    return all_items

def main():
    items = scrape_all_chillveg()
    hk_tz = timezone(timedelta(hours=8))
    now_str = datetime.now(hk_tz).strftime('%Y-%m-%d %H:%M HKT')
    root = pathlib.Path(__file__).resolve().parent.parent
    out = root / 'catalog.json'
    payload = {
        'updatedAt': now_str,
        'source': 'https://www.chillveg.store/products',
        'totalCount': len(items),
        'photos': items
    }
    out.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'Synced ALL {len(items)} products to {out} ({now_str})')

if __name__ == '__main__':
    main()
