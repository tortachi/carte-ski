/*
 * Résumé d'un trajet calculé : liste des étapes (pistes, remontées, navettes) avec durées et distances.
 */
import { NOM_COULEUR } from '../base/constantes.js';
import { heureTexte } from '../base/outils.js';
import { PISTES, REGLAGES, REMONTEES } from '../etat.js';
import { VITESSES } from '../logique/itineraire.js';
import { nomArret, reseauNavettes, traceNavette } from './navettes.js';
export function resumerTrajet(G, R) {
  /** @type {any} */
  const st = [];
  let ski = 0,
    desc = 0,
    lifts = 0;
  const pace = REGLAGES.pace;
  let walkBefore = 0;
  for (const j of R.path) {
    const t = G.ty[j],
      r = G.rf[j],
      L = G.ln[j],
      a = G.fr[j],
      b = G.to[j];
    let kind,
      ref,
      lab,
      sec,
      via = [];
    if (t === 0 || t === 5) {
      const p = PISTES[r];
      kind = 'p';
      ref = p.c + '|' + (p.n || '');
      lab = p.n || 'Piste ' + NOM_COULEUR[p.c].toLowerCase();
      sec = t === 0 ? L / ((VITESSES[p.c] * pace) / 3.6) : L / ((8 * pace) / 3.6);
      ski += L;
      desc += Math.max(0, G.Z[a] - G.Z[b]);
      st.c = p.c;
    } else if (t === 1 || t === 3) {
      const l = REMONTEES[r];
      kind = 'l';
      ref = l.id + t;
      lab =
        (t === 3 ? 'Descente en ' : '') + l.t.toLowerCase() + ' ' + l.n + (t === 3 ? ' (si autorisée ce jour-là)' : '');
      sec = L / l.v;
      lifts++;
    } else if (t === 4) {
      kind = 'bus';
      ref = 'bus';
      const A = nomArret(G, a),
        B = nomArret(G, b);
      lab = `Navette gratuite${A && B ? ' ' + A + ' → ' + B : ''}`;
      sec = r * 60;
      via = (reseauNavettes(G).via.get(a + '-' + b) || []).map(n => nomArret(G, n)).filter(Boolean);
    } else if (t === 7) {
      kind = 'w';
      ref = 'w' + j;
      lab = 'Sentier piéton';
      sec = L / 1.2;
    } else if (t === 6) {
      kind = 'bus';
      ref = 'tr' + j;
      const dp = R.dep + R.dist[b] / 60 - 10;
      lab = `Train violet ${r === 0 ? "Tignes 1800 → Val d'Isère" : "Val d'Isère → Tignes 1800"}, départ ${heureTexte(dp)}`;
      sec = 600;
    } else {
      // passage à pied : rattaché à l'étape précédente, son temps compris (sinon les étapes ne font pas le total)
      const walk = R.dist ? R.dist[b] - R.dist[a] : L / 1.2;
      if (st.length) {
        st[st.length - 1].L += L;
        st[st.length - 1].sec += walk;
        st[st.length - 1].pts.push(G.X[2 * b], G.X[2 * b + 1]);
      } else walkBefore += walk;
      continue;
    }
    if (R.dist) sec = Math.max(sec, R.dist[b] - R.dist[a]);
    // marche avant la première étape : comptée dans celle-ci
    sec += walkBefore;
    walkBefore = 0;
    const last = st[st.length - 1];
    const bus = t === 4 || t === 6;
    if (last && last.kind === kind && last.ref === ref) {
      last.sec += sec;
      last.L += L;
      if (bus) last.pts.push(...traceNavette(G, a, b).slice(2));
      else last.pts.push(G.X[2 * b], G.X[2 * b + 1]);
      if (kind === 'bus' && ref === 'bus') {
        // navette qui continue : l'arrêt où l'on est passé devient « via »
        const M = nomArret(G, a),
          B = nomArret(G, b);
        last.via.push(...(M ? [M] : []), ...via);
        if (B) last.lab = last.lab.replace(/→ .*$/, '→ ' + B);
      }
    } else
      st.push({
        kind,
        ref,
        lab,
        sec,
        L,
        c: kind === 'p' ? PISTES[r].c : null,
        id: kind === 'p' ? PISTES[r].id : kind === 'l' ? REMONTEES[r].id : null,
        up: t === 1,
        t,
        via,
        pts: bus ? traceNavette(G, a, b).slice() : [G.X[2 * a], G.X[2 * a + 1], G.X[2 * b], G.X[2 * b + 1]]
      });
  }
  // fusionner les petits tronçons de piste sans nom dans le précédent de même couleur
  const out = [];
  for (const s of st) {
    const l = out[out.length - 1];
    // … et une même piste découpée en plusieurs morceaux dans OSM (« Henri » puis « Henri ») n'apparaît qu'une fois
    if (
      l &&
      s.kind === 'p' &&
      l.kind === 'p' &&
      (s.ref === l.ref || ((!s.ref.split('|')[1] || s.L < 80) && l.c === s.c))
    ) {
      l.sec += s.sec;
      l.L += s.L;
      l.pts.push(...s.pts);
    } else out.push(s);
  }
  // un bout sans nom en début de descente (juste après une remontée) : rattaché à la piste qui suit
  for (let i = out.length - 2; i >= 0; i--) {
    const s = out[i],
      n = out[i + 1];
    if (s.kind === 'p' && n.kind === 'p' && !s.ref.split('|')[1] && s.c === n.c) {
      n.sec += s.sec;
      n.L += s.L;
      n.pts = [...s.pts, ...n.pts];
      out.splice(i, 1);
    }
  }
  // navettes : les arrêts traversés, pour ne pas croire à un trajet direct
  for (const s of out) {
    if (s.kind !== 'bus' || !s.via || !s.via.length) continue;
    const ends = s.lab.match(/gratuite (.*) → (.*)$/),
      v = [...new Set(s.via)].filter(n => !ends || (n !== ends[1] && n !== ends[2]));
    if (v.length) s.lab += ` (via ${v.join(', ')})`;
  }
  return { steps: out, ski, desc, lifts };
}

/* lieux */
