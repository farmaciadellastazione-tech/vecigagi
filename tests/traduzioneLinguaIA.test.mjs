// Traduzione di Spiega/Chiedi nella lingua voluta (richiesta di Dino,
// 2026-12-11): prima "🇮🇹 Traduci" traduceva solo in italiano e spariva se
// l'IA rispondeva già in italiano. Ora c'è sempre, con un menu delle lingue
// (attive, più italiano e lingua dei menu; niente dialetti, che l'IA scrive
// male, né la lingua in cui ha già risposto). Di partenza: l'ultima scelta,
// poi la lingua dei menu, poi l'italiano. Le traduzioni si tengono per lingua.
//   eseguire con:  node --test
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const HTML = fs.readFileSync(ROOT + '/index.html', 'utf8');
const tra = (a, b, da = 0) => { const i = HTML.indexOf(a, da); if (i < 0) throw new Error(a); return HTML.slice(i, HTML.indexOf(b, i)); };
const SPIEGA = tra('function SpiegaAI(', '\n// Scelta multipla');

const ctx = vm.createContext({});
vm.runInContext([
  fs.readFileSync(ROOT + '/vocab.js', 'utf8').match(/const DIALETTI_TTS_ITA = [^\r\n]*/)[0],
  tra('function lingueTraduzioneIA(', '\n}') + '\n}',
  tra('function linguaTraduzioneIA(', '\n}') + '\n}',
  'Object.assign(globalThis, { lingueTraduzioneIA, linguaTraduzioneIA });',
].join('\n'), ctx);
const LINGUE = [
  { codice: 'it', nome: 'Italiano', attiva: false },
  { codice: 'en', nome: 'Inglese', attiva: true },
  { codice: 'fr', nome: 'Francese', attiva: true },
  { codice: 'de', nome: 'Tedesco', attiva: false },
  { codice: 'es', nome: 'Spagnolo', attiva: false },
  { codice: 'sp', nome: 'Spezzino', attiva: true },
];
const codici = (cod, ui) => ctx.lingueTraduzioneIA(LINGUE, cod, ui).map(l => l.codice);

test('menu: lingue attive, italiano e lingua dei menu; niente dialetti né la lingua della risposta', () => {
  assert.deepEqual(codici('en', 'es'), ['it', 'fr', 'es']);
  // risposta in italiano: l'italiano non c'è, le altre sì
  assert.deepEqual(codici('it', 'it'), ['en', 'fr']);
  assert.ok(!codici('fr', 'sp').includes('sp'));
});

test('lingua di partenza: ultima scelta, poi lingua dei menu, poi italiano', () => {
  const op = ctx.lingueTraduzioneIA(LINGUE, 'en', 'es');
  assert.equal(ctx.linguaTraduzioneIA(op, 'fr', 'es'), 'fr');
  assert.equal(ctx.linguaTraduzioneIA(op, 'en', 'es'), 'es'); // l'ultima scelta è la lingua della risposta
  assert.equal(ctx.linguaTraduzioneIA(op, null, 'en'), 'it'); // lingua dei menu = lingua della risposta
  assert.equal(ctx.linguaTraduzioneIA([], null, 'en'), '');
});

test('il componente usa il menu, salva la scelta e traduce nella lingua scelta', () => {
  assert.match(SPIEGA, /createElement\("select", \{/);
  assert.match(SPIEGA, /saveJSON\(SK_LINGUA_TRAD_IA, /);
  assert.match(SPIEGA, /async function traduciIn\(cod\)/);
  assert.match(SPIEGA, /Translate to \$\{nomeTrad\} concisely\./);
  assert.doesNotMatch(SPIEGA, /"Translate to Italian concisely\."/);
});

test('traduzioni tenute per lingua (spiegazione e risposte alle domande)', () => {
  assert.match(SPIEGA, /tradSpiega\[cod\]/);
  assert.match(SPIEGA, /x\.t\?\.\[cod\]/);
});

test('la riga in alto dice in che lingua è tradotto', () => {
  assert.match(SPIEGA, /" \\u00B7 tradotto in " \+ nomeLingua\(linguaTrad\)|" · tradotto in " \+ nomeLingua\(linguaTrad\)/);
});
