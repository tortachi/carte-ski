import json, re, unicodedata, math, collections
import pyogrio
from shapely.geometry import LineString
from pyproj import Transformer
T = Transformer.from_crs(4326, 2154, always_xy=True)
KX, KY = 7808.063, 11114
SRC = 'src/'
def key(s):
    s = unicodedata.normalize('NFD', (s or '').lower()); s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    s = re.sub(r"[’'`\-_.]", ' ', s)
    s = re.sub(r'^(tsd|tsf|tcd|tkd|tk|ts|tc|tph|tpf|rdp|tr)\d*\s+', '', s)
    s = re.sub(r'\b(express|des|de la|de l|du|de|les|le|la|l|d)\b', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()
def fixenc(s):
    try: return s.encode('latin1').decode('utf8')
    except Exception: return s
def L93(coords): return [T.transform(x, y) for x, y in coords]
def line(coords): return LineString(L93(coords))
CAT = {'Télésiège': 'TS', 'Télécabine': 'TC', 'Téléphérique': 'TPH', 'Téléski': 'TK', 'Tapis': 'TAPIS', 'Funiculaire': 'FUNI', 'Fil neige': 'TK',
       'chair_lift': 'TS', 'gondola': 'TC', 'cable_car': 'TPH', 'mixed_lift': 'TC', 't-bar': 'TK', 'platter': 'TK', 'drag_lift': 'TK', 'rope_tow': 'TK', 'j-bar': 'TK', 'magic_carpet': 'TAPIS', 'funicular': 'FUNI'}
CATN = {'TS': 'télésiège', 'TC': 'télécabine', 'TPH': 'téléphérique', 'TK': 'téléski', 'TAPIS': 'tapis', 'FUNI': 'funiculaire'}
def ddtcat(code, lib):
    c = (code or '').lower(); l = (lib or '').lower()
    if 'tapis' in l: return 'TAPIS'
    if c.startswith('ts') or 'telesiege' in l or 'télésiège' in l: return 'TS'
    if c.startswith('tc') or 'telecabine' in l or 'télécabine' in l or 'telemix' in l or 'télémix' in l: return 'TC'
    if c.startswith('tph') or 'telepherique' in l or 'téléphérique' in l: return 'TPH'
    if 'funi' in c or 'funiculaire' in l: return 'FUNI'
    if c.startswith(('tk', 'rdp', 'rpp', 'rd', 'tsk')) or 'teleski' in l or 'téléski' in l or 'fil' in l: return 'TK'
    return '?'
def btcat(n):
    return {'Télésiège': 'TS', 'Téléski': 'TK', 'Tapis roulant de stations de montagne': 'TAPIS'}.get(n, 'TC|TPH' if n and n.startswith('Télécabine') else '?')

# --- appli
D = json.load(open('/home/claude/carte-ski/data.json'))
app_js = open('/home/claude/carte-ski/app.js').read()
hide = set(re.findall(r"'([^']+)'", re.search(r'const PLAN_HIDE=new Set\(\[([^\]]*)\]', app_js).group(1)))
APP = []
for l in D['lifts']:
    s = l['s']; ll = [(s[i] / KX + 6.85, 45.53 - s[i + 1] / KY) for i in range(0, len(s), 2)]
    APP.append(dict(id=l['id'], n=l['n'], k=key(l['n']), cat=CAT.get(l['t'], '?'), t=l['t'], L=l.get('L'), bot=l.get('bot'), top=l.get('top'), v=l.get('v'),
                    hidden=key(l['n']) in {key(h) for h in hide}, geo=line(ll), ll=ll))
# --- OSM
O = json.load(open(SRC + 'osm.json'))['elements']
ALT = collections.defaultdict(dict)
for a in json.load(open(SRC + 'alti_ign.json')): ALT[a['id']][a['bout']] = a['z'] if a['z'] > -1000 else None
OSM = []
for w in O:
    t = w.get('tags', {})
    if 'aerialway' not in t or not w.get('geometry') or t['aerialway'] in ('station', 'goods', 'zip_line', 'pylon'): continue
    ll = [(p['lon'], p['lat']) for p in w['geometry']]
    OSM.append(dict(id=w['id'], n=t.get('name'), k=key(t.get('name')), cat=CAT.get(t['aerialway'], '?'), typ=t['aerialway'], cairn=t.get('ref:FR:CAIRN'),
                    dur=t.get('aerialway:duration'), cap=t.get('aerialway:capacity'), occ=t.get('aerialway:occupancy'), removed=any(k in t for k in ('removed', 'disused', 'abandoned')) or t['aerialway'].startswith('disused'),
                    z0=ALT[w['id']].get('bas'), z1=ALT[w['id']].get('haut'), geo=line(ll)))
# --- BD TOPO
BT = []
for f in json.load(open(SRC + 'bdtopo_BDTOPO_V3__transport_par_cable.json'))['features']:
    c = f['geometry']['coordinates']; c = c if f['geometry']['type'] == 'LineString' else [p for part in c for p in part]
    zs = [p[2] for p in c if len(p) > 2 and p[2] > 0]
    BT.append(dict(id=f['properties']['cleabs'], n=f['properties'].get('toponyme'), k=key(f['properties'].get('toponyme')), cat=btcat(f['properties'].get('nature')), nature=f['properties'].get('nature'),
                   zmin=min(zs) if zs else None, zmax=max(zs) if zs else None, z0=zs[0] if zs else None, z1=zs[-1] if zs else None, maj=(f['properties'].get('date_modification') or '')[:10], geo=line([(p[0], p[1]) for p in c])))
# --- DDT Savoie (fichier CAIRN numérisé en 2012)
df = pyogrio.read_dataframe(SRC + 'ddt/dataset/L_REMONTEE_073.TAB').to_crs(4326).cx[6.855:7.075, 45.40:45.515]
DDT = []
for _, r in df.iterrows():
    g = r.geometry; g = g if g.geom_type == 'LineString' else max(g.geoms, key=lambda x: x.length)
    DDT.append(dict(id=str(int(r['ID_FIRM'])) if r['ID_FIRM'] == r['ID_FIRM'] else None, n=fixenc(r['Nom']), k=key(fixenc(r['Nom'])), cat=ddtcat(r['code_RM'], fixenc(r['libelle_RM'])), lib=fixenc(r['libelle_RM']),
                    zmin=r['Alti_MIN'], zmax=r['Alti_MAX'], den=r['Dénivelé_M'], an=fixenc(str(r['mise_en_service'] or '')).strip() or fixenc(str(r['année_de_pose'] or '')).strip(), obs=fixenc(str(r['Observations'] or '')).strip(), geo=line(list(g.coords))))
PLAN = {key(n): t for n, t in json.load(open('/home/claude/plan/inv.json'))['lifts']}

# --- appariement géométrique : deux tracés = même remontée si leurs extrémités coïncident (± 80 m) ou s'ils se superposent (Hausdorff < 60 m)
def ends(g): c = list(g.coords); return c[0], c[-1]
def dist(a, b): return math.hypot(a[0] - b[0], a[1] - b[1])
def score(a, b):
    (a0, a1), (b0, b1) = ends(a), ends(b)
    e = min(max(dist(a0, b0), dist(a1, b1)), max(dist(a0, b1), dist(a1, b0)))
    return e, a.hausdorff_distance(b)
def match(src):
    used = {}; M = {}
    pairs = []
    for i, a in enumerate(APP):
        for j, b in enumerate(src):
            if a['geo'].distance(b['geo']) > 150: continue
            e, h = score(a['geo'], b['geo'])
            if e < 80 or h < 60: pairs.append((min(e, h), i, j, e, h))
    for s_, i, j, e, h in sorted(pairs):
        if i in M or j in used: continue
        M[i] = (j, round(e), round(h)); used[j] = i
    return M, used
MO, UO = match(OSM); MB, UB = match(BT); MD, UD = match(DDT)
for a in APP + OSM + BT + DDT: a['L2'] = round(a['geo'].length)
json.dump(dict(APP=[{k: v for k, v in a.items() if k not in ('geo', 'll')} for a in APP], OSM=[{k: v for k, v in a.items() if k != 'geo'} for a in OSM],
               BT=[{k: v for k, v in a.items() if k != 'geo'} for a in BT], DDT=[{k: v for k, v in a.items() if k != 'geo'} for a in DDT],
               MO={str(k): v for k, v in MO.items()}, MB={str(k): v for k, v in MB.items()}, MD={str(k): v for k, v in MD.items()}, PLAN=PLAN), open('cross.json', 'w'), ensure_ascii=False, default=str)
print('appli', len(APP), '| OSM', len(OSM), 'appariées', len(MO), '| BD TOPO', len(BT), 'appariées', len(MB), '| DDT', len(DDT), 'appariées', len(MD))

if __name__ == '__main__':
    pn = next(a for a in APP if a['n'] == 'Perce-Neige'); fu = [d for d in DDT if d['lib'] == 'funiculaire']
    for d in fu: print('funiculaire DDT', d['n'], round(pn['geo'].hausdorff_distance(d['geo'])), 'm de Perce-Neige', d['zmin'], d['zmax'], '| appli PN', pn['bot'], pn['top'])
    fv = next(a for a in APP if a['n'] == 'Funival'); print('Funival appli', fv['bot'], fv['top'])
    akeys = {a['k']: a for a in APP}
    used = {v[0] for v in MD.values()}
    for j, d in enumerate(DDT):
        if j in used: continue
        a = akeys.get(d['k'])
        if a: print('DDT', d['n'], '| appli', a['n'], '| écart entre tracés', round(a['geo'].distance(d['geo'])), 'm, Hausdorff', round(a['geo'].hausdorff_distance(d['geo'])), 'm', '| DDT', d['lib'], d['zmin'], d['zmax'])
