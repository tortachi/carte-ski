import json, os, urllib.request, urllib.parse, time, traceback
S, W, N, E = 45.400, 6.855, 45.515, 7.075   # domaine Tignes – Val d'Isère
os.makedirs('out', exist_ok=True); LOG = []
def get(url, data=None, timeout=180):
    req = urllib.request.Request(url, data=data, headers={'User-Agent': 'carte-ski-croisement/1.0 (github.com/tortachi/carte-ski)'})
    with urllib.request.urlopen(req, timeout=timeout) as r: return r.read()
def step(name, fn):
    try: fn(); LOG.append(f'OK   {name}')
    except Exception as e: LOG.append(f'ECHEC {name} : {e}'); traceback.print_exc()
def save(name, b): open('out/' + name, 'wb').write(b); print(name, len(b), 'octets')

def osm():
    q = f'[out:json][timeout:180];(way["aerialway"]({S},{W},{N},{E});way["piste:type"="downhill"]({S},{W},{N},{E}););out tags geom;'
    for k in range(3):
      for host in ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']:
        try:
            b = get(host, urllib.parse.urlencode({'data': q}).encode())
            if len(json.loads(b).get('elements', [])) > 50: save('osm.json', b); return
            print(host, 'réponse trop courte :', b[:300])
        except Exception as e: print(host, e)
      time.sleep(30)
    raise RuntimeError('Overpass indisponible')

def bdtopo():
    cap = get('https://data.geopf.fr/wfs/ows?SERVICE=WFS&REQUEST=GetCapabilities&VERSION=2.0.0').decode('utf8', 'ignore')
    names = sorted({t.split('</Name>')[0] for t in cap.split('<Name>')[1:] if 'BDTOPO' in t.split('</Name>')[0]})
    save('bdtopo_couches.txt', '\n'.join(names).encode())
    for lay in [n for n in names if any(k in n.lower() for k in ['cable', 'piste', 'toponymie_transport', 'zone_d_activite'])]:
        u = ('https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=' + lay +
             f'&SRSNAME=EPSG:4326&BBOX={S},{W},{N},{E},urn:ogc:def:crs:EPSG::4326&OUTPUTFORMAT=application/json&COUNT=5000')
        try: save('bdtopo_' + lay.replace(':', '__') + '.json', get(u))
        except Exception as e: LOG.append(f'  couche {lay} : {e}')

def ddt73():
    meta = json.loads(get('https://www.data.gouv.fr/api/1/datasets/remontees-mecaniques-savoie/'))
    save('ddt73_meta.json', json.dumps(meta, ensure_ascii=False, indent=1).encode())
    for r in meta.get('resources', []):
        u = r.get('url', ''); LOG.append(f'  ressource {r.get("format")} {u[:160]}')
    for r in meta.get('resources', []):
        u = r.get('url', '')
        if 'atomArchive' in u and 'developpement-durable' in u:
            try: save('ddt73_archive.zip', get(u))
            except Exception as e: LOG.append(f'  archive : {e}')
    # le jeu vient d'un catalogue géo-IDE : on tente son WFS en GeoJSON
    for r in meta.get('resources', []):
        u = r.get('url', '')
        if 'wfs' in u.lower() or 'ows' in u.lower():
            q0 = urllib.parse.parse_qs(urllib.parse.urlparse(u).query); base = u.split('?')[0] + '?map=' + q0.get('map', [''])[0] + '&'
            try:
                cap = get(base + 'SERVICE=WFS&REQUEST=GetCapabilities&VERSION=2.0.0').decode('utf8', 'ignore')
                save('ddt73_wfs_cap.xml', cap.encode())
                lays = [t.split('</Name>')[0] for t in cap.split('<Name>')[1:]]
                LOG.append('  couches DDT : ' + ', '.join(lays))
                for lay in lays[:4]:
                    save('ddt73_' + lay.split(':')[-1][:40] + '.json', get(base + 'SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=' + lay + '&SRSNAME=EPSG:4326&OUTPUTFORMAT=' + urllib.parse.quote('application/json')))
            except Exception as e: LOG.append(f'  WFS {base[:90]} : {e}')
            break

def alti():
    # altitudes IGN (RGE ALTI) aux deux extrémités de chaque remontée OSM
    d = json.load(open('out/osm.json')); pts = []
    for w in d['elements']:
        if w.get('type') == 'way' and 'aerialway' in w.get('tags', {}) and w.get('geometry'):
            g = w['geometry']; pts += [(w['id'], 'bas', g[0]['lon'], g[0]['lat']), (w['id'], 'haut', g[-1]['lon'], g[-1]['lat'])]
    res = []
    for i in range(0, len(pts), 100):
        ch = pts[i:i+100]
        u = ('https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?resource=ign_rge_alti_wld&zonly=true&lon=' +
             '|'.join(f'{p[2]:.6f}' for p in ch) + '&lat=' + '|'.join(f'{p[3]:.6f}' for p in ch))
        z = json.loads(get(u))['elevations']; res += [dict(id=p[0], bout=p[1], lon=p[2], lat=p[3], z=zz) for p, zz in zip(ch, z)]; time.sleep(0.3)
    save('alti_ign.json', json.dumps(res).encode())

step('OpenStreetMap (Overpass)', osm)
step('IGN BD TOPO (WFS Géoplateforme)', bdtopo)
step('DDT Savoie (data.gouv)', ddt73)
step('Altitudes IGN RGE ALTI', alti)
save('journal.txt', ('\n'.join(LOG) + '\n').encode()); print('\n'.join(LOG))
