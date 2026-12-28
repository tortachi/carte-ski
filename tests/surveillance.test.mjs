// Surveillance du site (tools/surveillance.mjs) : quand ouvrir, compléter ou fermer le ticket.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actionTicket } from '../tools/surveillance.mjs';

test('surveillance : un seul ticket, ouvert à la panne, complété si elle dure, fermé ensuite', () => {
  assert.equal(actionTicket(1, null), 'ouvrir');
  assert.equal(actionTicket(1, 12), 'completer');
  assert.equal(actionTicket(0, 12), 'fermer');
  assert.equal(actionTicket(0, null), 'rien');
});

test('surveillance : contrôle impossible, le ticket n’est ni ouvert ni fermé', () => {
  assert.equal(actionTicket(2, null), 'rien');
  assert.equal(actionTicket(2, 12), 'rien');
});
