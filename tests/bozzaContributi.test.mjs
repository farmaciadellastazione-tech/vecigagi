// dialetti.html, lato pubblico: protezione delle traduzioni non inviate
// (richiesta di Dino 2026-12-17, "un sistema di protezione dei dati analogo").
// Prima: traduzioni e parole libere vivevano solo in memoria; chiudendo o
// ricaricando la pagina (o cambiando dialetto, per guidata/tabella senza
// nemmeno chiedere) si perdevano. Dopo: avviso alla chiusura, bozza nel
// browser con proposta di recupero, conferma al cambio dialetto.
// L'audio NON va nella bozza (troppo grande): al recupero va registrato di nuovo.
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
  let start = DIAL.indexOf('async function ' + nome + '(');
  if (start === -1) start = DIAL.indexOf('function ' + nome + '(');
  assert.ok(start >= 0, `funzione ${nome} non trovata in dialetti.html`);
  return DIAL.slice(start, DIAL.indexOf('\n}', start) + 2);
}
function ambiente(nomi, extra = {}) {
  const ctx = { ...extra };
  vm.createContext(ctx);
  vm.runInContext(nomi.map(estraiFunzione).join('\n') + '\nObject.assign(this, {' + nomi.join(',') + '});', ctx);
  return ctx;
}
const semplice = x => JSON.parse(JSON.stringify(x));

test('bozzaDaStato: niente da salvare → null', () => {
  const { bozzaDaStato } = ambiente(['bozzaDaStato']);
  assert.strictEqual(bozzaDaStato('sp', '', {}, [], 1), null);
});

test('bozzaDaStato: traduzioni e parole libere, audio solo come segno', () => {
  const { bozzaDaStato } = ambiente(['bozzaDaStato']);
  const b = bozzaDaStato('sp', '', { casa: 'ca' }, [{ it: 'divano', en: '', tr: 'sofà', tipo: 'completa', audio: { size: 9 } }], 123);
  assert.deepStrictEqual(semplice(b), { v: 1, dialetto: 'sp', nome: '', contributi: { casa: 'ca' }, savedAt: 123,
    extra: [{ it: 'divano', en: '', tr: 'sofà', tipo: 'completa', audio: true }] });
});

test('testoRipristinoBozza: conta, dialetto, avviso audio', () => {
  const { testoRipristinoBozza } = ambiente(['testoRipristinoBozza'], { DIALECT_NAMES: { sp: 'Spezzino' } });
  const t = testoRipristinoBozza({ dialetto: 'sp', nome: '', contributi: { a: 'x', b: 'y' }, extra: [{ it: 'c', tr: 'z', audio: true }], savedAt: Date.now() });
  assert.match(t, /3 traduzioni non inviate/);
  assert.match(t, /Spezzino/);
  assert.match(t, /pronunc/i);
  const t2 = testoRipristinoBozza({ dialetto: 'new', nome: 'Sarzanese', contributi: { a: 'x' }, extra: [], savedAt: Date.now() });
  assert.match(t2, /1 traduzione non inviata/);
  assert.match(t2, /Sarzanese/);
  assert.doesNotMatch(t2, /pronunc/i);
});

test('messaggioCambioDialetto: chiede anche per le traduzioni di guidata/tabella', () => {
  const { messaggioCambioDialetto } = ambiente(['messaggioCambioDialetto']);
  assert.strictEqual(messaggioCambioDialetto(0, 0), null);
  assert.match(messaggioCambioDialetto(2, 0), /2 traduzioni non inviate/);
  assert.match(messaggioCambioDialetto(0, 1), /la parola che hai aggiunto/);
  assert.match(messaggioCambioDialetto(1, 3), /1 traduzione non inviata.*3 parole/s);
});

test('salvataggio automatico: in un punto solo (updateSubmit), mai per l\'admin', () => {
  assert.match(estraiFunzione('updateSubmit'), /salvaBozzaContributi\(\)/);
  const store = {};
  const ctx = ambiente(['bozzaDaStato', 'salvaBozzaContributi'], {
    ADMIN: false, SK_BOZZA_CONTRIBUTI: 'k', currentDialect: 'sp', customDialectName: '',
    contributions: { casa: 'ca' }, extraWords: [], Date,
    localStorage: { setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } },
  });
  ctx.salvaBozzaContributi();
  assert.deepStrictEqual(JSON.parse(store.k).contributi, { casa: 'ca' });
  ctx.contributions = {}; ctx.salvaBozzaContributi();
  assert.ok(!('k' in store), 'vuota: tolta');
  ctx.ADMIN = true; ctx.contributions = { x: 'y' }; ctx.salvaBozzaContributi();
  assert.ok(!('k' in store), 'admin: mai');
});

test('cablaggio: avviso alla chiusura, conferma al cambio dialetto, recupero all\'avvio', () => {
  assert.match(DIAL, /addEventListener\('beforeunload'[\s\S]{0,300}contributiNonInviati\(\)/);
  assert.match(estraiFunzione('setDialect'), /messaggioCambioDialetto\(/);
  assert.match(DIAL, /\} else \{\n  guidedMode = true;[\s\S]*?proponiRecuperoBozza\(\);/);
  const r = estraiFunzione('ripristinaBozza');
  assert.match(r, /audio: null/);
  assert.match(r, /setDialect\(/);
});
