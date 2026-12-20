// dialetti.html, lato ADMIN: bozza automatica delle modifiche non salvate
// (richiesta di Dino 2026-12-20, dopo l'avviso all'uscita: "e perché non farlo?").
// Copre ciò che l'avviso non copre: crash, PC riavviato, scheda scartata dal browser.
// La bozza tiene solo le voci toccate, ciascuna com'era al caricamento ("prima")
// e com'è ora ("dopo"). Al recupero si applica sopra i candidati appena scaricati
// da GitHub, ma SOLO dove la voce è ancora com'era: se nel frattempo è cambiata
// (promozione in un'altra scheda, edit.html...) si salta e si segnala, per non
// rifare il guaio delle sovrascritture (vedi memoria "dialetti save clobber").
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
const NOMI = ['chiaviVoci', 'fotografaVoci', 'bozzaAdminDaStato', 'applicaBozzaAdmin'];
function ambiente() {
  const ctx = { JSON, Map, Set, Object, Array, String };
  vm.createContext(ctx);
  vm.runInContext(NOMI.map(estraiFunzione).join('\n') + '\nObject.assign(this, {' + NOMI.join(',') + '});', ctx);
  return ctx;
}
const semplice = x => JSON.parse(JSON.stringify(x));
const copia = x => JSON.parse(JSON.stringify(x));

const BASE = [
  { it: 'casa', tema: 'casa', sp: 'ca' },
  { it: 'cane', tema: 'animali' },
  { it: 'gatto', tema: 'animali', cr: 'gat' },
];

test('bozza: niente modifiche → vuota', () => {
  const { fotografaVoci, bozzaAdminDaStato } = ambiente();
  assert.deepStrictEqual(semplice(bozzaAdminDaStato(fotografaVoci(BASE), copia(BASE))), []);
});

test('bozza: solo le voci toccate (modificata, scartata, nuova, rinominata)', () => {
  const { fotografaVoci, bozzaAdminDaStato } = ambiente();
  const foto = fotografaVoci(BASE);
  const voc = copia(BASE);
  voc[1].sp = 'can'; voc[1].ok = true;       // modificata
  voc.splice(2, 1);                           // gatto scartata
  voc[0].it = 'casetta';                      // rinomina: casa tolta, casetta nuova
  voc.push({ it: 'topo', tema: 'animali' });  // nuova
  const b = semplice(bozzaAdminDaStato(foto, voc));
  const per = Object.fromEntries(b.map(m => [m.k, m]));
  assert.deepStrictEqual(Object.keys(per).sort(), ['cane', 'casa', 'casetta', 'gatto', 'topo']);
  assert.deepStrictEqual(per.cane.prima, BASE[1]);
  assert.deepStrictEqual(per.cane.dopo, { it: 'cane', tema: 'animali', sp: 'can', ok: true });
  assert.strictEqual(per.gatto.dopo, null);
  assert.strictEqual(per.casa.dopo, null);
  assert.strictEqual(per.casetta.prima, null);
  assert.strictEqual(per.topo.prima, null);
});

test('chiavi: due candidati con lo stesso it restano distinti', () => {
  const { chiaviVoci, fotografaVoci, bozzaAdminDaStato } = ambiente();
  const doppi = [{ it: 'aa', sp: 'ala' }, { it: 'aa', sp: 'alla' }];
  const k = chiaviVoci(doppi);
  assert.strictEqual(new Set(k).size, 2);
  const voc = copia(doppi); voc[1].ok = true;
  const b = semplice(bozzaAdminDaStato(fotografaVoci(doppi), voc));
  assert.strictEqual(b.length, 1);
  assert.deepStrictEqual(b[0].prima, doppi[1]);
});

test('recupero: si applica sopra i candidati freschi, voce per voce', () => {
  const { fotografaVoci, bozzaAdminDaStato, applicaBozzaAdmin } = ambiente();
  const foto = fotografaVoci(BASE);
  const voc = copia(BASE);
  voc[1].sp = 'can';
  voc.splice(2, 1);
  voc.push({ it: 'topo', tema: 'animali' });
  const bozza = semplice(bozzaAdminDaStato(foto, voc));
  // GitHub nel frattempo ha una voce in più, che non va toccata
  const fresco = [...copia(BASE), { it: 'zucca', tema: 'cibo' }];
  const r = semplice(applicaBozzaAdmin(fresco, bozza));
  assert.deepStrictEqual(r.saltate, []);
  assert.deepStrictEqual(r.applicate.sort(), ['cane', 'gatto', 'topo']);
  assert.deepStrictEqual(r.voc.map(v => v.it), ['casa', 'cane', 'zucca', 'topo']);
  assert.strictEqual(r.voc[1].sp, 'can');
});

test('recupero: una voce cambiata su GitHub dopo l\'inizio del lavoro NON si sovrascrive', () => {
  const { fotografaVoci, bozzaAdminDaStato, applicaBozzaAdmin } = ambiente();
  const foto = fotografaVoci(BASE);
  const voc = copia(BASE);
  voc[0].sp = 'cà';                 // casa: modificata da me
  voc[2].ok = true;                 // gatto: modificata da me
  const bozza = semplice(bozzaAdminDaStato(foto, voc));
  const fresco = copia(BASE);
  fresco[0].mn = 'ca';              // casa: cambiata altrove nel frattempo
  fresco.splice(2, 1);              // gatto: promossa altrove (tolta dai candidati)
  const r = semplice(applicaBozzaAdmin(fresco, bozza));
  assert.deepStrictEqual(r.applicate, []);
  assert.deepStrictEqual(r.saltate.sort(), ['casa', 'gatto']);
  assert.deepStrictEqual(r.voc, fresco); // niente toccato, gatto NON ricompare
});

test('recupero: voce già come nella bozza → conta come applicata, niente doppioni', () => {
  const { fotografaVoci, bozzaAdminDaStato, applicaBozzaAdmin } = ambiente();
  const foto = fotografaVoci(BASE);
  const voc = copia(BASE);
  voc.push({ it: 'topo', tema: 'animali' });
  const bozza = semplice(bozzaAdminDaStato(foto, voc));
  const r = semplice(applicaBozzaAdmin(copia(voc), bozza)); // già salvata, ad es. da un'altra scheda
  assert.deepStrictEqual(r.applicate, ['topo']);
  assert.strictEqual(r.voc.filter(v => v.it === 'topo').length, 1);
});

test('cablaggio: salva a ogni modifica, proposta dopo il caricamento, pulizia dopo salva/promuovi/annulla', () => {
  assert.match(estraiFunzione('adminUpdateBadges'), /programmaBozzaAdmin\(\)/);
  const carica = estraiFunzione('adminCaricaDaGitHub');
  assert.match(carica, /adminBozzaAttiva = false/);                   // durante il caricamento non si tocca
  assert.match(carica, /adminFotografia = fotografaVoci\(adminVoc\)/);
  assert.match(carica, /proponiRecuperoBozzaAdmin\(\)/);
  assert.match(estraiFunzione('adminSalvaSuGitHub'), /azzeraBozzaAdmin\(/);
  assert.match(estraiFunzione('adminPromuovi'), /azzeraBozzaAdmin\(/);
  assert.match(estraiFunzione('adminReset'), /togliBozzaAdmin\(\)/);
  assert.match(DIAL, /addEventListener\('pagehide'[^\n]*salvaBozzaAdmin/);
});
