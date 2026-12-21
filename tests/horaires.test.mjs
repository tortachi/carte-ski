// Horaires des restaurants (js/logique/horaires.js) : texte lisible et ouvert / fermé à une date donnée.
// Dates construites en heure locale, comme dans l'appli.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyserHoraires, etatHoraires, horaireTexte } from '../js/logique/horaires.js';

// 2026-12-21 est un lundi ; 2026-12-26 un samedi
const lundi = (h, m = 0) => new Date(2026, 11, 21, h, m);
const samedi = (h, m = 0) => new Date(2026, 11, 26, h, m);

test('horaires : texte compris, en français', () => {
  assert.equal(horaireTexte('Mo-Su 07:30-19:00'), 'tous les jours 07:30-19:00');
  assert.equal(
    horaireTexte('Mo-Fr 12:00-13:30,18:30-21:30; Su 18:30-21:30'),
    'lun.–ven. 12:00-13:30, 18:30-21:30 ; dim. 18:30-21:30'
  );
  assert.equal(horaireTexte('Dec-Apr 19:00-04:00'), 'tous les jours (déc.–avr.) 19:00-04:00');
  assert.equal(horaireTexte('Mo-Fr 12:00-14:00; Sa off'), 'lun.–ven. 12:00-14:00 ; sam. fermé');
});

test('horaires : texte non compris, rendu tel quel', () => {
  const brut = 'Jan-Dec PH,Mo-Su 10:00-19:00';
  assert.equal(analyserHoraires(brut), null);
  assert.equal(horaireTexte(brut), brut);
  assert.equal(analyserHoraires(''), null);
  assert.equal(analyserHoraires(undefined), null);
  assert.equal(analyserHoraires('Mo-Su 07:30'), null);
  assert.equal(etatHoraires(brut, lundi(12)), null);
});

test('horaires : ouvert ou fermé, et heure de fermeture', () => {
  const texte = 'Mo-Fr 12:00-13:30,18:30-21:30; Sa 09:00-17:00';
  assert.deepEqual(etatHoraires(texte, lundi(12, 15)), { ouvert: true, ferme: '13:30' });
  assert.deepEqual(etatHoraires(texte, lundi(13, 30)), { ouvert: false }); // la fin est exclue
  assert.deepEqual(etatHoraires(texte, lundi(20)), { ouvert: true, ferme: '21:30' });
  assert.deepEqual(etatHoraires(texte, lundi(8)), { ouvert: false });
  assert.deepEqual(etatHoraires(texte, samedi(10)), { ouvert: true, ferme: '17:00' });
  // dimanche : aucune règle, donc fermé
  assert.deepEqual(etatHoraires(texte, new Date(2026, 11, 27, 12)), { ouvert: false });
});

test('horaires : plage qui passe minuit', () => {
  const texte = 'Mo-Su 15:00-02:00';
  assert.deepEqual(etatHoraires(texte, lundi(23)), { ouvert: true, ferme: '02:00' });
  // le lendemain à 01:00, la plage de la veille est encore ouverte
  assert.deepEqual(etatHoraires(texte, new Date(2026, 11, 22, 1)), { ouvert: true, ferme: '02:00' });
  assert.deepEqual(etatHoraires(texte, new Date(2026, 11, 22, 3)), { ouvert: false });
});

test('horaires : la règle la plus loin dans le texte gagne', () => {
  const texte = 'Mo-Su 10:00-22:00; Mo off';
  assert.deepEqual(etatHoraires(texte, lundi(12)), { ouvert: false });
  assert.deepEqual(etatHoraires(texte, samedi(12)), { ouvert: true, ferme: '22:00' });
});

test('horaires : mois hors saison, fermé en dehors', () => {
  const texte = 'Dec-Apr 19:00-04:00';
  assert.deepEqual(etatHoraires(texte, new Date(2026, 6, 10, 20)), { ouvert: false });
  assert.deepEqual(etatHoraires(texte, new Date(2026, 11, 21, 20)), { ouvert: true, ferme: '04:00' });
});
