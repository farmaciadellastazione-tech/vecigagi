// dialetti.html, barra admin in basso su UNA riga (segnalazione di Dino
// 2026-12-23: la barra andava su tre righe, la seconda coperta dalla barra di
// Windows e 🚀 Promuovi fuori schermo). Fuori restano i comandi di tutti i
// giorni; quelli rari stanno nel menu "⋯ Altro" (si apre verso l'alto).
// Lo stato sta su una riga, troncato con "…": il testo intero va nel title.
//   eseguire con:  node --test
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const DIAL = fs.readFileSync(ROOT + '/dialetti.html', 'utf8').replace(/\r\n/g, '\n');

const i = DIAL.indexOf('<div class="submit-area admin-only">');
const BARRA = DIAL.slice(i, DIAL.indexOf('\n</div>\n', i));
const j = BARRA.indexOf('<details class="admin-altro"');
const MENU = j >= 0 ? BARRA.slice(j, BARRA.indexOf('</details>', j)) : '';
const FUORI = j >= 0 ? BARRA.slice(0, j) + BARRA.slice(BARRA.indexOf('</details>', j)) : BARRA;

test('barra admin: i comandi rari stanno nel menu "⋯ Altro"', () => {
  assert.ok(MENU, 'menu <details class="admin-altro"> non trovato nella barra admin');
  for (const f of ['adminMostraToken()', 'adminResetToken()', 'adminImportApri()', 'adminImportDaLG()',
                   'apriExportModal()', 'adminImportaDaIndex()', 'adminPulisciGiaInIndex()', 'adminScartaGiaInIndex()']) {
    assert.ok(MENU.includes(f), `${f} deve stare nel menu`);
    assert.ok(!FUORI.includes(f), `${f} non deve restare fuori dal menu`);
  }
});

test('barra admin: fuori restano Annulla, Salva, +AI, Verifica, Promuovi', () => {
  for (const s of ['adminReset()', 'id="btn-gh-save"', 'id="ai-fill-toggle"', 'id="ai-verify-toggle"', 'id="btn-gh-promote"']) {
    assert.ok(FUORI.includes(s), `${s} deve restare visibile nella barra`);
    assert.ok(!MENU.includes(s), `${s} non deve finire nel menu`);
  }
});

test('barra admin: stato su una riga, testo intero nel title', () => {
  assert.match(DIAL, /\.submit-area\.admin-only \.submit-count \{[^}]*white-space: nowrap[^}]*text-overflow: ellipsis/);
  const s = DIAL.indexOf('function adminLog(');
  assert.match(DIAL.slice(s, DIAL.indexOf('\n}', s)), /el\.title = msg/);
});
