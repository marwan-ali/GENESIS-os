"""The firm's three piles of data. python tools/data.py ISC_NAMES_JS IRAQ_GEO_DIR MUALLAQAT_DIR"""
import re, json, sys
OUT = 'public/data/'; names, geo, poems = sys.argv[1:4]
def plain(t):
    t = re.sub('[\u0610-\u061a\u064b-\u065f\u0670\u0640\u200c-\u200f]', '', t).replace('ٱ', 'ا').replace('ی', 'ي').replace('ک', 'ك'); t = re.sub('[^ء-غف-ي \n]', ' ', t); return re.sub(' +', ' ', t).strip()
def save(f, rows): rows = list(dict.fromkeys(r for r in rows if 2 <= len(r))); open(OUT + f, 'w').write('\n'.join(rows) + '\n'); print(f, len(rows), 'lines', sum(map(len, rows)), 'letters', rows[5:400:80])
bad = {'زباله', 'خره', 'كلب', 'زب'}
save('names.txt', [n for n in sorted({plain(x) for x in re.findall(r'[\u0621-\u0652 ]{2,}', open(names).read())}) if 2 < len(n) < 14 and n not in bad and not re.search(r'(^| ).( |$)', n)])
S = set()
def walk(o):
    if isinstance(o, dict): o.get('arbName') and re.fullmatch('[ء-غف-ي\u064b-\u0652 ]+', o['arbName'].strip()) and S.add(plain(o['arbName'])); [walk(v) for v in o.values()]
    elif isinstance(o, list): [walk(v) for v in o]
raw = [json.load(open(f'{geo}/data/{f}.json')) for f in ('output', 'source1', 'source2')]; [walk(r) for r in raw]
save('places.txt', sorted(s for s in S if 2 < len(s) < 22))
t = open(poems + '/src/data/poems.ts').read(); rows = [plain(a) + ' ، ' + plain(b) for a, b in re.findall(r'\[\s*"([^"]+)",\s*"([^"]*)"\s*\]', t)]
meta = dict((m[0], m[1]) for m in re.findall(r'title: "([^"]+)", poet: "[^"]+", era: "([^"]+)"', open(poems + '/src/data/famous-poems.ts').read()))
skip = ('بطيبة', 'البردة', 'الهمزية', 'النبي', 'آيات', 'الرسول')      # praise of prophets is not material for a machine to garble
for title, body in re.findall(r'^\s+"([^"]+)": "((?:[^"\\]|\\.)*)"', open(poems + '/src/data/famous-poems-content.ts').read(), re.M):
    if meta.get(title, 'الحديث') == 'الحديث' or any(k in title for k in skip): continue
    for v in body.split('\\n'):
        h = [plain(x) for x in re.split(r'\\\\|\\', v) if plain(x)]
        if len(h) == 2: rows.append(h[0] + ' ، ' + h[1])
save('poetry.txt', [r for r in rows if 20 < len(r) < 110])
