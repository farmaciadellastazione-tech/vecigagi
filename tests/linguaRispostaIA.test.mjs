// Lingua delle risposte dell'IA in Spiega/Chiedi (richiesta di Dino, 2026-12-11):
// prima Spiega rispondeva nella lingua della risposta del quiz e Chiedi "nella
// lingua della domanda", che l'IA indovinava male su domande brevi. Ora una
// regola sola: la lingua della risposta del quiz; se è un dialetto (l'IA lo
// scrive male e inventa) si risponde in italiano. La lingua è scritta a
// schermo e "🇮🇹 Traduci" vale anche per le risposte alle domande.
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
const CHIEDI = tra('  async function chiedi()', '  function chiudi()', HTML.indexOf('function SpiegaAI('));
const SPIEGA_FN = tra('  async function spiega()', '  async function traduci()', HTML.indexOf('function SpiegaAI('));

const ctx = vm.createContext({});
vm.runInContext([
  fs.readFileSync(ROOT + '/vocab.js', 'utf8').match(/const DIALETTI_TTS_ITA = [^\r\n]*/)[0],
  tra('function linguaRispostaIA(', '\n}') + '\n}',
  'Object.assign(globalThis, { linguaRispostaIA });',
].join('\n'), ctx);
const LINGUE = [
  { codice: 'it', nome: 'Italiano' },
  { codice: 'en', nome: 'Inglese' },
  { codice: 'sp', nome: 'Spezzino' },
];

test('la lingua è quella della risposta del quiz', () => {
  assert.equal(ctx.linguaRispostaIA(LINGUE, 'en').nome, 'Inglese');
  assert.equal(ctx.linguaRispostaIA(LINGUE, 'en').dialetto, false);
  assert.equal(ctx.linguaRispostaIA(LINGUE, 'it').codice, 'it');
});

test('dialetto come risposta: si risponde in italiano', () => {
  for (const c of ['mn', 'sp', 'ge', 'cr']) {
    const l = ctx.linguaRispostaIA(LINGUE, c);
    assert.equal(l.codice, 'it', c);
    assert.equal(l.dialetto, true, c);
  }
  // anche se l'italiano non è fra le lingue attive
  assert.equal(ctx.linguaRispostaIA([], 'sp').nome, 'Italiano');
});

test('Spiega e Chiedi usano la stessa lingua', () => {
  assert.match(SPIEGA, /const lingua = linguaRispostaIA\(lingue, carta\.a \|\| carta\.lA\?\.codice\);/);
  assert.match(SPIEGA_FN, /Respond ONLY in \$\{lingua\.nome\}/);
  assert.match(CHIEDI, /Answer ONLY in \$\{lingua\.nome\}/);
  assert.doesNotMatch(CHIEDI, /same language the question is written in/);
});

test('dialetti: niente frasi inventate in dialetto', () => {
  assert.match(SPIEGA_FN, /lingua\.dialetto \?/);
  assert.match(CHIEDI, /lingua\.dialetto \?/);
});

test('la lingua delle risposte è scritta a schermo', () => {
  assert.match(SPIEGA, /"(\\uD83E\\uDD16|🤖) Risponde in ", lingua\.nome/);
});

// Dal 2026-12-11 (seconda richiesta di Dino) Traduci c'è sempre, anche se si
// risponde già in italiano, verso la lingua scelta: vedi traduzioneLinguaIA.test.mjs
test('"Traduci" anche per le risposte alle domande, sempre disponibile', () => {
  const traduci = tra('  async function traduci(', '  if (!hasKey)', HTML.indexOf('function SpiegaAI('));
  assert.match(traduci, /domande/);
  assert.doesNotMatch(SPIEGA, /lingua\.codice !== "it"/);
});

// Code review del 2026-12-11: una traduzione fallita ("Errore connessione…")
// veniva salvata come traduzione e non si poteva più riprovare.
test('traduzione fallita: non salvata, si può riprovare', () => {
  const traduci = tra('  async function traduci()', '  if (!hasKey)', HTML.indexOf('function SpiegaAI('));
  assert.match(traduci, /const valida = t => !!t && !\/\^Errore\/\.test\(t\);/);
  assert.match(traduci, /valida\(tDomande\[i\]\)/);
  assert.match(traduci, /setErroreTraduzione\(/);
  assert.match(SPIEGA, /erroreTraduzione && /);
});

// Code review del 2026-12-11: la protezione contro le frasi inventate in
// dialetto valeva solo se il dialetto era la lingua della risposta, non con
// carte come spezzino → italiano.
test('dialetto da una parte qualsiasi della carta: niente frasi in dialetto', () => {
  assert.match(SPIEGA, /const codDialetto = \[carta\.a \|\| carta\.lA\?\.codice, carta\.da \|\| carta\.lDA\?\.codice\]\.find\(c => DIALETTI_TTS_ITA\.includes\(c\)\);/);
  assert.match(SPIEGA_FN, /\$\{codDialetto \? /);
  assert.match(CHIEDI, /\$\{codDialetto \? /);
});
