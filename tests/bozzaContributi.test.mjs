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

test('salvataggio automatico: in un punto solo (updateSubmit), solo nella propria voce, mai per l\'admin', () => {
  assert.match(estraiFunzione('updateSubmit'), /salvaBozzaContributi\(\)/);
  const store = { 'p:altra': '{"v":1}' };
  const ctx = ambiente(['togliBozza', 'cediSeAdottata', 'bozzaDaStato', 'salvaBozzaContributi'], {
    ADMIN: false, SK_BOZZA_PREFISSO: 'p:', ID_SCHEDA: 'mia', ripristinoBozzaInCorso: false, cedendoBozza: false, currentDialect: 'sp', customDialectName: '',
    contributions: { casa: 'ca' }, extraWords: [], Date, JSON,
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } },
  });
  ctx.salvaBozzaContributi();
  assert.deepStrictEqual(JSON.parse(store['p:mia']).contributi, { casa: 'ca' });
  ctx.contributions = {}; ctx.salvaBozzaContributi();
  assert.deepStrictEqual(Object.keys(store), ['p:altra'], 'vuota: tolta solo la propria');
  ctx.ripristinoBozzaInCorso = true; ctx.contributions = { x: 'y' }; ctx.salvaBozzaContributi();
  assert.deepStrictEqual(Object.keys(store), ['p:altra'], 'durante il recupero non si tocca');
  ctx.ripristinoBozzaInCorso = false; ctx.ADMIN = true; ctx.salvaBozzaContributi();
  assert.deepStrictEqual(Object.keys(store), ['p:altra'], 'admin: mai');
});

test('cablaggio: avviso alla chiusura, conferma al cambio dialetto, recupero all\'avvio', () => {
  assert.match(DIAL, /addEventListener\('beforeunload'[\s\S]{0,300}contributiNonInviati\(\)/);
  assert.match(estraiFunzione('setDialect'), /messaggioCambioDialetto\(/);
  assert.match(DIAL, /\} else \{\n  guidedMode = true;[\s\S]*?proponiRecuperoBozza\(\);/);
  const r = estraiFunzione('ripristinaBozza');
  assert.match(r, /audio: null/);
  assert.match(r, /setDialect\(/);
});

test('review: si propone la bozza di una scheda chiusa o ferma da oltre 3 minuti, mai di una aperta', () => {
  const { sceltaBozzaDaRecuperare } = ambiente(['sceltaBozzaDaRecuperare'], { BOZZA_VIVA_MS: 180000 });
  const b = (savedAt, vivaAt, chiusa) => ({ v: 1, dialetto: 'sp', contributi: { a: 'x' }, extra: [], savedAt, vivaAt, chiusa });
  const ora = 1000000;
  assert.strictEqual(sceltaBozzaDaRecuperare({ altra: b(ora - 90000, ora - 90000) }, 'mia', ora), null, 'in background da 90 s: viva');
  assert.strictEqual(sceltaBozzaDaRecuperare({ altra: b(ora - 5000, ora - 5000, true) }, 'mia', ora).id, 'altra', 'chiusa o ricaricata: subito');
  assert.strictEqual(sceltaBozzaDaRecuperare({ altra: b(1, ora - 200000) }, 'mia', ora).id, 'altra', 'crash: ferma da oltre 3 minuti');
  const s = sceltaBozzaDaRecuperare({ a: b(10, 10), c: b(20, 20), d: b(5, 5) }, 'mia', ora);
  assert.strictEqual(s.id, 'c', 'la più recente');
  assert.strictEqual(s.altre, 2, 'le altre restano per la prossima apertura');
  assert.strictEqual(sceltaBozzaDaRecuperare({}, 'mia', ora), null);
});

test('review: chiusura segnata, scheda viva riscrive la sua bozza, niente id condiviso fra schede duplicate', () => {
  assert.match(DIAL, /addEventListener\('pagehide', segnaBozzaChiusa\)/);
  assert.match(estraiFunzione('segnalaSchedaViva'), /salvaBozzaContributi\(\)/);
  assert.doesNotMatch(DIAL, /sessionStorage\.getItem\('dialetti_id_scheda'\)/);
});

test('review: il nome di "Altro dialetto" entra nella bozza; recupero protetto da errori', () => {
  assert.match(estraiFunzione('updateCustomDialect'), /salvaBozzaContributi\(\)/);
  const r = estraiFunzione('ripristinaBozza');
  assert.match(r, /ripristinoBozzaInCorso = true;[\s\S]*finally \{\s*ripristinoBozzaInCorso = false;/);
});

test('review: bozza recuperata altrove → la scheda d\'origine, al risveglio, cede invece di riscriverla', () => {
  const store = { 'p:mia': JSON.stringify({ adottata: true, adottataAt: 1 }) };
  const svuotati = [];
  const avvisi = [];
  const ctx = ambiente(['togliBozza', 'cediSeAdottata', 'bozzaDaStato', 'salvaBozzaContributi'], {
    ADMIN: false, SK_BOZZA_PREFISSO: 'p:', ID_SCHEDA: 'mia', ripristinoBozzaInCorso: false, cedendoBozza: false,
    currentDialect: 'sp', customDialectName: '', contributions: { casa: 'ca' }, extraWords: [], guidedMode: true, Date, JSON,
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } },
    document: { querySelectorAll: () => [] }, renderExtraWords: () => {}, renderGuided: () => svuotati.push(1), renderTable: () => {},
    updateProgress: () => {}, updateSubmit: () => {}, alert: m => avvisi.push(m),
  });
  ctx.salvaBozzaContributi(); // es. dal segnale "viva" o da pageshow
  assert.deepStrictEqual(Object.keys(store), [], 'non riscrive la bozza adottata');
  assert.deepStrictEqual(semplice(ctx.contributions), {}, 'svuota le traduzioni di questa scheda');
  assert.strictEqual(avvisi.length, 1);
  const p = estraiFunzione('proponiRecuperoBozza');
  assert.match(p, /segnaBozzaAdottata\(scelta\.id\)/);
  assert.match(estraiFunzione('segnaBozzaChiusa'), /!b\.adottata/);
});

test('review: la bozza si rilegge dopo la domanda; con pronunce registrate la scheda d\'origine chiede', () => {
  const p = estraiFunzione('proponiRecuperoBozza');
  assert.match(p, /const risposta = confirm\([\s\S]*?localStorage\.getItem\(SK_BOZZA_PREFISSO \+ scelta\.id\)[\s\S]*?=== JSON\.stringify\(scelta\.b\)/);
  const store = { 'p:mia': JSON.stringify({ adottata: true, adottataAt: 1 }) };
  const ctx = ambiente(['togliBozza', 'cediSeAdottata'], {
    SK_BOZZA_PREFISSO: 'p:', ID_SCHEDA: 'mia', cedendoBozza: false, JSON,
    contributions: { a: 'b' }, extraWords: [{ it: 'x', tr: 'y', audio: {} }],
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } },
    confirm: () => false, alert: () => {},
  });
  assert.strictEqual(ctx.cediSeAdottata(), false, 'tenute qui');
  assert.strictEqual(ctx.extraWords.length, 1, 'pronunce non perse');
});

test('review: scheda nascosta → niente domanda né salvataggio finché non torna visibile', () => {
  const store = { 'p:mia': JSON.stringify({ adottata: true, adottataAt: 1 }) };
  let domande = 0;
  const ctx = ambiente(['togliBozza', 'cediSeAdottata'], {
    SK_BOZZA_PREFISSO: 'p:', ID_SCHEDA: 'mia', cedendoBozza: false, JSON,
    contributions: { a: 'b' }, extraWords: [{ it: 'x', tr: 'y', audio: {} }],
    document: { visibilityState: 'hidden', querySelectorAll: () => [] },
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } },
    confirm: () => { domande++; return false; }, alert: () => {},
  });
  assert.strictEqual(ctx.cediSeAdottata(), true, 'chi chiama non salva');
  assert.strictEqual(domande, 0);
  assert.ok(JSON.parse(store['p:mia']).adottata, 'il segno resta per quando torna visibile');
  assert.strictEqual(ctx.extraWords.length, 1);
});

// Ambiente per proponiRecuperoBozza: confirm scriptato, store finto.
function ambienteProposta({ risposte, visibile = true, contributi = {}, chipOk = true, dialettoDopo = null }) {
  const bozza = { v: 1, dialetto: 'sp', nome: '', contributi: { casa: 'ca' }, extra: [], savedAt: 1, vivaAt: 1, chiusa: true };
  const store = { 'p:vecchia': JSON.stringify(bozza) };
  const ascoltatori = [];
  const ctx = ambiente(['leggiTutteLeBozze', 'togliBozza', 'segnaBozzaAdottata', 'pulisciSegniAdottata', 'sceltaBozzaDaRecuperare',
    'testoRipristinoBozza', 'contributiNonInviati', 'ripristinaBozza', 'proponiRecuperoBozza'], {
    ADMIN: false, SK_BOZZA_PREFISSO: 'p:', BOZZA_VIVA_MS: 180000, ID_SCHEDA: 'mia', DIALECT_NAMES: { sp: 'Spezzino' },
    ripristinoBozzaInCorso: false, contributions: contributi, extraWords: [], currentDialect: null, customDialectName: '', guidedMode: true,
    Date, JSON, Object,
    localStorage: { get length() { return Object.keys(store).length; }, key: i => Object.keys(store)[i],
      getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } },
    document: { visibilityState: visibile ? 'visible' : 'hidden', querySelector: () => (chipOk ? {} : null), getElementById: () => null,
      addEventListener: (ev, fn) => ascoltatori.push(fn), removeEventListener: () => {} },
    confirm: () => risposte.shift(), alert: () => {},
    renderExtraWords: () => {}, renderGuided: () => {}, renderTable: () => {}, updateProgress: () => {}, updateStats: () => {}, updateSubmit: () => {},
  });
  ctx.setDialect = d => { ctx.currentDialect = dialettoDopo === null ? d : dialettoDopo; };
  return { ctx, store, ascoltatori };
}

test('review finale: confirm bloccato dal browser (sempre false) → la bozza NON si cancella', () => {
  const { ctx, store } = ambienteProposta({ risposte: [false, false] });
  ctx.proponiRecuperoBozza();
  assert.ok(store['p:vecchia'], 'bozza ancora salvata');
});

test('review finale: NO esplicito e confermato → la bozza si cancella', () => {
  const { ctx, store } = ambienteProposta({ risposte: [false, true] });
  ctx.proponiRecuperoBozza();
  assert.ok(!store['p:vecchia']);
});

test('review finale: scheda nascosta → nessuna domanda finché non diventa visibile', () => {
  let domande = 0;
  const { ctx, store, ascoltatori } = ambienteProposta({ risposte: [], visibile: false });
  ctx.confirm = () => { domande++; return false; };
  ctx.proponiRecuperoBozza();
  assert.strictEqual(domande, 0);
  assert.strictEqual(ascoltatori.length, 1, 'aspetta visibilitychange');
  assert.ok(store['p:vecchia']);
});

test('review finale: lavoro già iniziato in questa scheda → niente proposta, bozza conservata', () => {
  let domande = 0;
  const { ctx, store } = ambienteProposta({ risposte: [], contributi: { mare: 'mâ' } });
  ctx.confirm = () => { domande++; return true; };
  ctx.proponiRecuperoBozza();
  assert.strictEqual(domande, 0);
  assert.ok(store['p:vecchia']);
});

test('review finale: cambio dialetto annullato durante il recupero → niente traduzioni nel dialetto sbagliato', () => {
  const { ctx, store } = ambienteProposta({ risposte: [true], dialettoDopo: 'mn' });
  ctx.currentDialect = 'mn';
  ctx.proponiRecuperoBozza();
  assert.deepStrictEqual(semplice(ctx.contributions), {}, 'nessuna traduzione sp in mn');
  assert.ok(!JSON.parse(store['p:vecchia']).adottata, 'bozza non adottata');
});

test('review finale: recupero normale → traduzioni ripristinate e bozza adottata', () => {
  const { ctx, store } = ambienteProposta({ risposte: [true] });
  ctx.proponiRecuperoBozza();
  assert.deepStrictEqual(semplice(ctx.contributions), { casa: 'ca' });
  assert.ok(JSON.parse(store['p:vecchia']).adottata);
});

test('review: bozza cambiata mentre è aperta la domanda "Cancellare per sempre?" → non si cancella', () => {
  const { ctx, store } = ambienteProposta({ risposte: [false] });
  ctx.confirm = (() => { let n = 0; return () => { n++; if (n === 2) { const b = JSON.parse(store['p:vecchia']); b.vivaAt = 999; b.chiusa = false; store['p:vecchia'] = JSON.stringify(b); return true; } return false; }; })();
  ctx.proponiRecuperoBozza();
  assert.ok(store['p:vecchia'], 'la bozza aggiornata resta');
});
