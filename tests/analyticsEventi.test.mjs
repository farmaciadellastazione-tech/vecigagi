// Google Analytics (Dino, 2027-01-02): 53 utenti al mese, quasi nessuno torna,
// ma i dati erano gonfiati dalle visite di Dino. (1) Le sue visite si escludono:
// aprire dialetti.html?admin (o una pagina con ?noga) segna il browser e da lì
// index.html e dialetti.html non mandano più dati. (2) Pochi eventi anonimi per
// vedere dove ci si ferma: arrivo da un link, risposta a "Dove abiti?",
// esercizio iniziato, risposte date (1/10/50/200, una volta per browser).
//   eseguire con:  node --test
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const INDEX = fs.readFileSync(ROOT + '/index.html', 'utf8');
const DIAL = fs.readFileSync(ROOT + '/dialetti.html', 'utf8');
const GA_ID = 'G-G2KYH1T350';

// lo <script> inline subito dopo il caricamento di gtag.js
function snippetGA(html) {
  const i = html.indexOf('gtag/js?id=' + GA_ID);
  assert.ok(i >= 0, 'gtag.js non trovato');
  const a = html.indexOf('<script>', i) + '<script>'.length;
  return html.slice(a, html.indexOf('</script>', a));
}
function eseguiSnippet(html, { search = '', salvato = null } = {}) {
  const mem = new Map(salvato === null ? [] : [['lq_no_ga', salvato]]);
  const ctx = {
    location: { search },
    URLSearchParams,
    localStorage: { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)) },
    dataLayer: [],
  };
  ctx.window = ctx;
  vm.runInNewContext(snippetGA(html), ctx);
  return { disabilitato: ctx['ga-disable-' + GA_ID] === true, segnato: mem.get('lq_no_ga') === '1' };
}

test('dialetti.html?admin segna il browser e non manda dati', () => {
  assert.deepStrictEqual(eseguiSnippet(DIAL, { search: '?admin' }), { disabilitato: true, segnato: true });
});

test('browser già segnato: né index.html né dialetti.html mandano dati', () => {
  assert.strictEqual(eseguiSnippet(INDEX, { salvato: '1' }).disabilitato, true);
  assert.strictEqual(eseguiSnippet(DIAL, { salvato: '1' }).disabilitato, true);
});

test('?noga segna il browser anche da index.html (per il telefono)', () => {
  assert.deepStrictEqual(eseguiSnippet(INDEX, { search: '?noga' }), { disabilitato: true, segnato: true });
});

test('visitatore normale: Analytics resta attivo', () => {
  assert.deepStrictEqual(eseguiSnippet(INDEX), { disabilitato: false, segnato: false });
  assert.deepStrictEqual(eseguiSnippet(DIAL), { disabilitato: false, segnato: false });
});

function estraiFunzione(src, nome) {
  const i = src.indexOf('function ' + nome + '(');
  assert.ok(i >= 0, `${nome} non trovata`);
  let depth = 0, j = src.indexOf('{', i);
  for (; j < src.length; j++) { if (src[j] === '{') depth++; else if (src[j] === '}' && --depth === 0) return src.slice(i, j + 1); }
  throw new Error('graffe non bilanciate');
}

test('tracciaEvento: manda l\'evento, e non blocca nulla se Analytics manca', () => {
  const chiamate = [];
  const con = { window: { gtag: (...a) => chiamate.push(a) } };
  vm.runInNewContext(estraiFunzione(INDEX, 'tracciaEvento') + '\ntracciaEvento("zona_scelta", { zona: "sp" });', con);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(chiamate)), [['event', 'zona_scelta', { zona: 'sp' }]]);
  const senza = { window: {} };
  assert.doesNotThrow(() => vm.runInNewContext(estraiFunzione(INDEX, 'tracciaEvento') + '\ntracciaEvento("x");', senza));
});

test('soglieRisposteNuove: solo le soglie appena superate e non ancora mandate', () => {
  const ctx = {};
  vm.runInNewContext(INDEX.match(/const SOGLIE_RISPOSTE = \[[^\]]*\];/)[0] + '\n' + estraiFunzione(INDEX, 'soglieRisposteNuove') + '\nthis.f = soglieRisposteNuove;', ctx);
  assert.deepStrictEqual([...ctx.f(0, [])], []);
  assert.deepStrictEqual([...ctx.f(1, [])], [1]);
  assert.deepStrictEqual([...ctx.f(12, [1])], [10]);
  assert.deepStrictEqual([...ctx.f(250, [1, 10])], [50, 200]);
  assert.deepStrictEqual([...ctx.f(250, [1, 10, 50, 200])], []);
});

test('gli eventi partono nei punti giusti dell\'app', () => {
  assert.match(INDEX, /tracciaEvento\("arrivo_link"/, 'arrivo da un link (#quiz, #ricerca…)');
  assert.match(INDEX, /tracciaEvento\("zona_scelta"/, 'risposta a "Dove abiti?"');
  assert.match(estraiFunzione(INDEX.slice(INDEX.indexOf('function scegli(mod)')), 'scegli'), /tracciaEvento\("esercizio_iniziato"/);
  assert.match(INDEX, /tracciaEvento\("risposte_date"/);
});
