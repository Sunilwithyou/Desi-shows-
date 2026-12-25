"""Builds the static Telugu movies addon (lists only, no streams).
Titles come from Wikidata; posters, ratings and dates from Stremio's public Cinemeta."""
import json, os, re, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
OUT = sys.argv[1]
UA = {'User-Agent': 'telugu-movies-addon/1.0 (https://github.com/Sunilwithyou/Desi-shows-)'}
def get(url, tries=4, method='GET', t=90):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={**UA, 'Accept': 'application/json,*/*'}, method=method), timeout=t) as r:
                return r.read() if method == 'GET' else r.status
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
        except Exception: pass
        time.sleep(3 * (i + 1))
    return None
Q = '''SELECT ?imdb (MIN(?d) AS ?date) (MAX(?s) AS ?sl) (COUNT(DISTINCT ?l) AS ?langs) (SAMPLE(?lab) AS ?name) (SAMPLE(?art) AS ?wiki) WHERE {
 ?f wdt:P364 wd:Q8097; wdt:P345 ?imdb; wdt:P31 ?t; wikibase:sitelinks ?s . ?f wdt:P364 ?l .
 VALUES ?t { wd:Q11424 wd:Q24862 wd:Q202866 wd:Q229390 wd:Q31235 wd:Q20650540 wd:Q29168811 }
 OPTIONAL { ?f wdt:P577 ?d } OPTIONAL { ?f rdfs:label ?lab FILTER(LANG(?lab)="en") }
 OPTIONAL { ?a schema:about ?f; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?art } } GROUP BY ?imdb'''
raw = get('https://query.wikidata.org/sparql?format=json&query=' + urllib.parse.quote(Q), t=120)
if not raw: sys.exit('Wikidata did not answer; keeping the old lists')
films = {}
for r in json.loads(raw)['results']['bindings']:
    v = lambda k: r[k]['value'] if k in r else ''
    if re.fullmatch(r'tt\d{7,9}', v('imdb')): films[v('imdb')] = dict(sl=int(v('sl')), n=int(v('langs')), date=v('date')[:10], name=re.sub(r'\s*\([^)]*\)$', '', v('name')), wiki=v('wiki'))
print('wikidata films', len(films))
# The first language named in the Wikipedia intro is the film's main language.
intro = {}
def wiki(batch):
    r = get('https://en.wikipedia.org/w/api.php?action=query&format=json&prop=extracts&exintro=1&explaintext=1&exlimit=20&redirects=1&titles=' + urllib.parse.quote('|'.join(batch)))
    if not r: return
    q = json.loads(r).get('query', {}); back = {x['to']: x['from'] for x in q.get('redirects', [])}
    for g in q.get('pages', {}).values(): intro[back.get(g['title'], g['title'])] = g.get('extract', '')
W = [f['wiki'] for f in films.values() if f['wiki']]
with ThreadPoolExecutor(3) as ex: list(ex.map(wiki, [W[i:i + 20] for i in range(0, len(W), 20)]))
def telugu(f):
    m = re.search(r'\b(Telugu|Tamil|Hindi|Kannada|Malayalam|Bengali|Marathi|English|Odia|Urdu|Sanskrit)\b', intro.get(f['wiki'], '')[:600])
    return m[1] == 'Telugu' if m else f['n'] == 1
films = {i: f for i, f in films.items() if telugu(f)}
print('wiki intros', len(intro), 'main language Telugu', len(films))
now = datetime.now(timezone.utc)
def one(it):
    i, f = it; sl = f['sl']
    r = get(f'https://v3-cinemeta.strem.io/meta/movie/{i}.json', 3, t=30)
    try: m = json.loads(r)['meta']
    except Exception: return None
    if not m or not m.get('name') or m.get('type') != 'movie': return None
    g = m.get('genres') or m.get('genre') or []
    if 'Adult' in g: return None
    y = re.match(r'\d{4}', str(m.get('releaseInfo') or m.get('year') or ''))
    try: rel = datetime.fromisoformat(m['released'].replace('Z', '+00:00'))
    except Exception: rel = None
    try: wd = datetime.fromisoformat(f['date'] + 'T00:00:00+00:00')
    except ValueError: wd = None
    if wd and wd.year > 1900 and (wd.month, wd.day) != (1, 1): rel = min(rel, wd) if rel else wd
    elif not rel: rel = wd
    y = rel.year if rel else int(y[0]) if y else 0
    if not y or y > now.year: return None
    poster = f'https://images.metahub.space/poster/medium/{i}/img'
    if get(poster, 2, 'HEAD', 20) != 200: return None
    try: rate = float(m.get('imdbRating') or 0)
    except ValueError: rate = 0
    pop = float((m.get('popularities') or {}).get('moviedb') or 0)
    meta = dict(id=i, type='movie', name=f['name'] or m['name'], poster=poster, posterShape='poster', background=f'https://images.metahub.space/background/medium/{i}/img', releaseInfo=str(y), genres=g[:3])
    if rate: meta['imdbRating'] = f'{rate:.1f}'
    return dict(m=meta, y=y, rel=rel, score=sl + 2 * min(pop, 15) + (3 * (rate - 5) if rate else -3))
with ThreadPoolExecutor(12) as ex: L = [x for x in ex.map(one, films.items()) if x]
print('usable films', len(L))
if len(L) < 400: sys.exit('Too few films; keeping the old lists')
best = lambda a, b: sorted((x for x in L if a <= x['y'] <= b and not (x['rel'] and x['rel'] > now)), key=lambda x: -x['score'])
latest = sorted((x for x in L if x['rel'] and now - timedelta(days=1095) < x['rel'] <= now), key=lambda x: x['rel'], reverse=True)
C = [('te-latest', 'Telugu: Latest', latest, 200), ('te-top', 'Telugu: Popular', best(0, 9999), 200), ('te-2020s', 'Telugu: 2020s', best(2020, 2029), 300), ('te-2010s', 'Telugu: 2010s', best(2010, 2019), 300),
     ('te-2000s', 'Telugu: 2000s', best(2000, 2009), 300), ('te-90s', 'Telugu: 90s', best(1990, 1999), 200), ('te-classics', 'Telugu: Classics', best(0, 1989), 200)]
def w(p, o):
    p = os.path.join(OUT, p); os.makedirs(os.path.dirname(p), exist_ok=True)
    json.dump(o, open(p, 'w'), ensure_ascii=False, separators=(',', ':'))
B = 'https://sunilwithyou.github.io/Desi-shows-/tfi/'
stats, ids = {}, set()
for cid, name, xs, cap in C:
    xs = [x['m'] for x in xs[:cap]]
    if len(xs) >= 100: xs = xs[:len(xs) // 100 * 100]
    stats[cid] = len(xs); ids |= {x['id'] for x in xs}
    w(f'catalog/movie/{cid}.json', {'metas': xs[:100]})
    for s in range(100, len(xs) + 101, 100): w(f'catalog/movie/{cid}/skip={s}.json', {'metas': xs[s:s + 100]})
w('manifest.json', dict(id='community.sunilwithyou.telugu-movies', version='1.0.0', name='Telugu Movies by Decade',
  description='Telugu cinema lists: latest, popular, and the best of each decade from classics to today. Lists only, no streams.',
  logo=B + 'logo.png', background=B + 'bg.jpg', resources=['catalog'], types=['movie'], idPrefixes=['tt'],
  catalogs=[dict(type='movie', id=c, name=n, extra=[dict(name='skip', isRequired=False)]) for c, n, _, _ in C], behaviorHints=dict(configurable=False)))
w('stats.json', dict(updated=now.date().isoformat(), movies=len(ids), lists=stats))
print(stats, len(ids))
for cid, n, xs, _ in C: print(n, '|', '; '.join(f"{x['m']['name']} ({x['y']})" for x in xs[:15]))
