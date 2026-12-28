// Verifica AI in promozione (Dino, 2026-12-28): quando la verifica segnala una
// traduzione sbagliata, la si corregge subito in una casella (prima l'avviso
// diceva "correggile nei candidati", ma dialetti.html non permette di
// modificare le lingue straniere). Le lingue che il quiz ha già non si
// chiedono: nella promozione vince comunque il quiz.
//   eseguire con:  node --test
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const DIAL = fs.readFileSync(ROOT + '/dialetti.html', 'utf8');

function estraiFunzione(src, nome) {
  const i = src.search(new RegExp('(async )?function ' + nome + '\\('));
  assert.ok(i >= 0, `${nome} non trovata`);
  let depth = 0, j = src.indexOf('{', i), inStr = false, q = null, esc = false, lc = false, bc = false;
  for (; j < src.length; j++) {
    const c = src[j], c2 = src[j + 1];
    if (lc) { if (c === '\n') lc = false; continue; }
    if (bc) { if (c === '*' && c2 === '/') { bc = false; j++; } continue; }
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === q) inStr = false; continue; }
    if (c === '/' && c2 === '/') { lc = true; j++; continue; }
    if (c === '/' && c2 === '*') { bc = true; j++; continue; }
    if (c === '"' || c === "'" || c === '`') { inStr = true; q = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return src.slice(i, j + 1); }
  }
  throw new Error(`graffe non bilanciate in ${nome}`);
}
function ambiente(quiz = []) {
  const ctx = {
    adminIndexByIt: new Map(quiz.map(v => [v.it.toLowerCase(), v])),
    adminRowKey: v => String(v.it).toLowerCase().trim(),
  };
  vm.runInNewContext(['problemiDaCorreggere', 'applicaCorrezioneVerifica', 'problemiNonAbbinati'].map(n => estraiFunzione(DIAL, n)).join('\n') +
    '\nObject.assign(this, {problemiDaCorreggere, applicaCorrezioneVerifica, problemiNonAbbinati});', ctx);
  return ctx;
}

test('la correzione scritta va nella traduzione del candidato', () => {
  const { applicaCorrezioneVerifica } = ambiente();
  const ok = [{ it: 'decina', en: 'about ten', de: 'Zehner' }];
  assert.strictEqual(applicaCorrezioneVerifica(ok, { it: 'decina', lang: 'de' }, 'etwa zehn'), true);
  assert.strictEqual(ok[0].de, 'etwa zehn');
});

test('casella svuotata: la traduzione si toglie', () => {
  const { applicaCorrezioneVerifica } = ambiente();
  const ok = [{ it: 'decina', de: 'Zehner' }];
  assert.strictEqual(applicaCorrezioneVerifica(ok, { it: 'decina', lang: 'de' }, '   '), true);
  assert.ok(!('de' in ok[0]));
});

test('Annulla sulla singola voce: la traduzione resta com\'era', () => {
  const { applicaCorrezioneVerifica } = ambiente();
  const ok = [{ it: 'decina', de: 'Zehner' }];
  assert.strictEqual(applicaCorrezioneVerifica(ok, { it: 'decina', lang: 'de' }, null), false);
  assert.strictEqual(ok[0].de, 'Zehner');
});

test('niente caselle per le lingue che il quiz ha già (vince il quiz)', () => {
  const { problemiDaCorreggere } = ambiente([{ it: 'cavallo', en: 'horse', de: '' }]);
  const ok = [{ it: 'cavallo', en: 'hourse', de: 'Pferd' }, { it: 'decina', de: 'Zehner' }];
  const p = [{ it: 'cavallo', lang: 'en' }, { it: 'cavallo', lang: 'de' }, { it: 'decina', lang: 'de' }, { it: 'sconosciuta', lang: 'fr' }];
  assert.deepStrictEqual(JSON.parse(JSON.stringify(problemiDaCorreggere(ok, p))),
    [{ it: 'cavallo', lang: 'de' }, { it: 'decina', lang: 'de' }]);
});

test('adminPromuovi chiede la correzione in una casella, non rimanda ai candidati', () => {
  const src = estraiFunzione(DIAL, 'adminPromuovi');
  assert.match(src, /problemiDaCorreggere\(ok, problemi\)/);
  assert.match(src, /prompt\(/);
  assert.match(src, /applicaCorrezioneVerifica\(ok, p, /);
  assert.doesNotMatch(src, /Annulla per correggerle prima nei candidati/);
});

test('review: una segnalazione con l\'italiano riscritto dall\'AI non sparisce in silenzio', () => {
  const { problemiNonAbbinati, problemiDaCorreggere } = ambiente();
  const ok = [{ it: 'decina', de: 'Zehner' }];
  const p = [{ it: 'la decina', lang: 'de' }, { it: 'decina', lang: 'de' }];
  assert.deepStrictEqual(JSON.parse(JSON.stringify(problemiNonAbbinati(ok, p))), [{ it: 'la decina', lang: 'de' }]);
  assert.strictEqual(problemiDaCorreggere(ok, p).length, 1);
  const src = estraiFunzione(DIAL, 'adminPromuovi');
  assert.match(src, /problemiNonAbbinati\(ok, problemi\)/, 'adminPromuovi deve mostrare anche le segnalazioni non abbinate');
});
