import json, math
X = json.load(open('cross.json')); APP, OSM, BT, DDT, PLAN = X['APP'], X['OSM'], X['BT'], X['DDT'], X['PLAN']
MO, MB, MD = X['MO'], X['MB'], X['MD']
CATN = {'TS': 'télésiège', 'TC': 'télécabine', 'TPH': 'téléphérique', 'TK': 'téléski', 'TAPIS': 'tapis', 'FUNI': 'funiculaire', 'TC|TPH': 'télécabine ou téléphérique', '?': '?'}
def num(v):
    try: return float(str(v).replace(',', '.'))
    except Exception: return None
def dur(v):
    if v is None: return None
    s = str(v)
    if ':' in s: m, sec = s.split(':')[:2]; return int(m) + int(sec) / 60
    return num(s)
rows = []
for i, a in enumerate(APP):
    o = OSM[MO[str(i)][0]] if str(i) in MO else None
    b = BT[MB[str(i)][0]] if str(i) in MB else None
    d = DDT[MD[str(i)][0]] if str(i) in MD else None
    E = []; OK = []; ENR = []
    # existence
    src = [n for n, s in (('OSM', o), ('IGN', b), ('DDT 2012', d)) if s]
    if a['k'] in PLAN: src.append('plan 2026-27')
    if o and o['removed']: E.append('OSM la marque comme démontée ou hors service')
    # nom
    if o and o['k'] and o['k'] != a['k']: E.append(f"nom : appli « {a['n']} », OSM « {o['n']} »")
    if d and d['k'] and d['k'] != a['k'] and not (o and d['k'] == o['k']): E.append(f"nom : appli « {a['n']} », DDT 2012 « {d['n']} »")
    if a['k'] not in PLAN and not a['hidden']: E.append('nom absent de la liste lue sur le plan officiel')
    # type
    cats = {('OSM', o['cat']) if o else None, ('IGN', b['cat']) if b else None, ('DDT', d['cat']) if d else None} - {None}
    bad = [f"{s} {CATN.get(c, c)}" for s, c in cats if c != '?' and a['cat'] not in c.split('|')]
    if bad: E.append(f"type : appli {CATN.get(a['cat'])}, " + ', '.join(bad))
    # altitudes (IGN RGE ALTI aux extrémités OSM = référence)
    ref = None
    if o and o['z0'] and o['z1']: ref = (min(o['z0'], o['z1']), max(o['z0'], o['z1']), 'IGN RGE ALTI')
    elif b and b['zmin']: ref = (b['zmin'], b['zmax'], 'IGN BD TOPO')
    if ref and a['bot'] is not None:
        db, dt = a['bot'] - ref[0], a['top'] - ref[1]
        if abs(db) > 25 or abs(dt) > 25: E.append(f"altitudes : appli {a['bot']}→{a['top']} m, {ref[2]} {round(ref[0])}→{round(ref[1])} m")
        else: OK.append('altitudes')
        if d and d['zmin'] and (abs(d['zmin'] - ref[0]) > 40 or abs(d['zmax'] - ref[1]) > 40): E.append(f"altitudes DDT 2012 {round(d['zmin'])}→{round(d['zmax'])} m (ancienne remontée ou erreur DDT)")
    if o and o['z0'] and o['z1'] and o['z0'] > o['z1'] + 5: E.append('OSM tracée du haut vers le bas (sens à vérifier)')
    # longueur (horizontale)
    if o and a['L'] and o['L2']:
        if abs(a['L'] - o['L2']) > max(40, .1 * o['L2']): E.append(f"longueur : appli {a['L']} m, tracé OSM {o['L2']} m" + (f", IGN {b['L2']} m" if b else ''))
        else: OK.append('longueur')
    # durée
    dm = dur(o['dur']) if o else None
    if dm and a['L'] and a['v']:
        est = a['L'] / a['v'] / 60
        r = est / dm
        if r < .7 or r > 1.4: E.append(f"durée : appli ≈ {est:.1f} min (estimation {a['v']} m/s), OSM {dm:g} min")
        else: OK.append('durée')
        ENR.append(f'durée {dm:g} min (OSM)')
    # identifiant officiel CAIRN : OSM et DDT doivent concorder
    if o and o['cairn'] and d and d['id']:
        if o['cairn'] == d['id']: OK.append('identifiant CAIRN'); ENR.append(f"CAIRN {o['cairn']} (OSM = DDT)")
        else: E.append(f"identifiant CAIRN : OSM {o['cairn']}, DDT {d['id']}")
    elif o and o['cairn']: ENR.append(f"CAIRN {o['cairn']} (OSM seul)")
    if o and o['cap']: ENR.append(f"débit {o['cap']} pers./h (OSM)")
    if o and o['occ']: ENR.append(f"{o['occ']} places (OSM)")
    if d and d['an']: ENR.append(f"mise en service {d['an']} (DDT 2012)")
    rows.append(dict(n=a['n'], hidden=a['hidden'], src=src, E=E, OK=OK, ENR=ENR, bt=bool(b)))
# remontées des sources absentes de l'appli
lostB = [b for j, b in enumerate(BT) if str(j) not in {str(v[0]) for v in MB.values()}]
lostD = [d for j, d in enumerate(DDT) if j not in {v[0] for v in MD.values()}]
json.dump(dict(rows=rows, lostB=lostB, lostD=lostD), open('report.json', 'w'), ensure_ascii=False, indent=1, default=str)
vis = [r for r in rows if not r['hidden']]
print('Remontées de l\'appli :', len(vis), '(+', len(rows) - len(vis), 'masquées)')
print('  dans 3 sources ou plus :', sum(len(r['src']) >= 3 for r in vis), '| sans aucun écart :', sum(not r['E'] for r in vis))
print('  sans aucune source :', [r['n'] for r in vis if not r['src']])
print()
for r in vis:
    if r['E']: print('•', r['n'], '[' + ', '.join(r['src']) + ']'); [print('    -', e) for e in r['E']]
print('\nMasquées (PLAN_HIDE) :', [(r['n'], r['src']) for r in rows if r['hidden']])
print('\nIGN BD TOPO sans équivalent dans l\'appli :', [(b['nature'], b['n'], b['zmin'] and round(b['zmin']), b['zmax'] and round(b['zmax'])) for b in lostB])
print('\nDDT 2012 sans équivalent :', len(lostD), [(d['n'], d['lib'][:18]) for d in lostD])
