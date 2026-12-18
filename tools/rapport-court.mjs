// Rapport de tests court (npm run test:court) : seulement les échecs, avec leur message, puis le total.
// La sortie complète de 173 tests fait des milliers de lignes, pour rien quand tout passe.
const LIGNES = 25; // au plus, par échec
export default async function* rapportCourt(source) {
  let ok = 0,
    ko = 0;
  for await (const { type, data } of source) {
    if (type === 'test:pass' && data.details?.type !== 'suite') ok++;
    else if (type === 'test:fail') {
      ko++;
      const e = data.details?.error,
        msg = String(e?.cause?.stack || e?.cause || e?.message || e).split('\n');
      yield `✖ ${data.name} (${data.file}:${data.line})\n${msg.slice(0, LIGNES).join('\n')}\n\n`;
    }
  }
  yield `${ok} réussis, ${ko} en échec\n`;
}
