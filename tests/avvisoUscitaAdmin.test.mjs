// dialetti.html, lato ADMIN: avviso all'uscita con modifiche non salvate
// (segnalazione di Dino 2026-12-20: "se schiaccio qualche tasto sbagliato"
// la pagina si chiude o ricarica e si perde il lavoro).
// Prima: l'avviso "lasciare la pagina?" valeva solo per il pubblico
// (contributiNonInviati() è falsa in admin); correzioni e OK dell'admin,
// che vivono solo in memoria fino a "Salva su dialetti", sparivano in silenzio
// con F5 / Ctrl+R / Alt+← / Ctrl+W.
//   eseguire con:  node --test
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const DIAL = fs.readFileSync(ROOT + '/dialetti.html', 'utf8').replace(/\r\n/g, '\n');

function estraiFunzione(nome) {
  const start = DIAL.indexOf('function ' + nome + '(');
  assert.ok(start >= 0, `funzione ${nome} non trovata in dialetti.html`);
  return DIAL.slice(start, DIAL.indexOf('\n}', start) + 2);
}
function ambiente(extra) {
  const ctx = { ...extra };
  vm.createContext(ctx);
  vm.runInContext(estraiFunzione('modificheAdminNonSalvate') + '\nthis.f = modificheAdminNonSalvate;', ctx);
  return ctx.f;
}

test('modificheAdminNonSalvate: vera solo in admin e con modifiche in sospeso', () => {
  assert.strictEqual(ambiente({ ADMIN: true, adminModifiedKeys: new Set(['casa']) })(), true);
  assert.strictEqual(ambiente({ ADMIN: true, adminModifiedKeys: new Set() })(), false);
  assert.strictEqual(ambiente({ ADMIN: false, adminModifiedKeys: new Set(['casa']) })(), false);
});

test('beforeunload: blocca l\'uscita anche per le modifiche admin non salvate', () => {
  const i = DIAL.indexOf("window.addEventListener('beforeunload'");
  assert.ok(i >= 0, 'ascoltatore beforeunload non trovato');
  const corpo = DIAL.slice(i, DIAL.indexOf('});', i));
  assert.match(corpo, /contributiNonInviati\(\)/);   // il pubblico resta protetto
  assert.match(corpo, /modificheAdminNonSalvate\(\)/); // e ora anche l'admin
});
