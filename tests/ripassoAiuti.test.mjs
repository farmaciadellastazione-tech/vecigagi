// Ripasso frasi: aiuti (richiesta di Dino, 2026-12-17). Le contrazioni inglesi
// valgono come la forma intera (come nel quiz), aiutino durante la risposta,
// Spiega/Chiedi dopo ogni risposta, "Era giusta?" sulle frasi sbagliate.
//   eseguire con:  node --test
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const HTML = fs.readFileSync(ROOT + '/index.html', 'utf8');
const tra = (a, b) => { const i = HTML.indexOf(a); if (i < 0) throw new Error(a); return HTML.slice(i, HTML.indexOf(b, i)); };
const ctx = vm.createContext({
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  DIALETTI_TTS_ITA: ['mn', 'sp', 'ge', 'cr'],
  SK_CONVERSAZIONI: 'qml_v1_conversazioni',
});
ctx.globalThis = ctx;
vm.runInContext(fs.readFileSync(ROOT + '/vocab.js', 'utf8'), ctx);
vm.runInContext(tra('const NUMERI_PAROLE = {', '\nfunction convertiNumeri(') + '\n' + tra('function convertiNumeri(', '\n}') + '\n}\nglobalThis.convertiNumeri = convertiNumeri;', ctx);
vm.runInContext([
  tra('// ── Archivio frasi da ripassare', '\n// ── Aiuto Frase libera'),
  'Object.assign(globalThis, { confrontaRipasso });',
].join('\n'), ctx);

test('contrazioni inglesi: valgono come la forma intera, in tutte e due le direzioni', () => {
  // Screenshot di Dino 2026-12-17: dettato "He is just a greenhorn", scritto "He's"
  assert.equal(ctx.confrontaRipasso('He is just a greenhorn', "He's just a greenhorn", false, 'en-GB'), true);
  assert.equal(ctx.confrontaRipasso('He is just a greenhorn', 'He’s just a greenhorn', false, 'en-GB'), true);
  assert.equal(ctx.confrontaRipasso("He's just a greenhorn", 'He is just a greenhorn', false, 'en-US'), true);
  assert.equal(ctx.confrontaRipasso("I'd seen it before", 'I had seen it before', false, 'en-GB'), true);
  assert.equal(ctx.confrontaRipasso("I don't know", 'I do not know', false, 'en-GB'), true);
  assert.equal(ctx.confrontaRipasso('I cannot swim', "I can't swim", false, 'en-GB'), true);
});

test('contrazioni inglesi: il soggetto conta, e solo in inglese', () => {
  assert.equal(ctx.confrontaRipasso("She's tired", 'He is tired', false, 'en-GB'), false);
  assert.equal(ctx.confrontaRipasso('He is just a greenhorn', 'He was just a greenhorn', false, 'en-GB'), false);
  // In francese l'apostrofo resta com'era (nessuna espansione inglese)
  assert.equal(ctx.confrontaRipasso("Il s'appelle", "Il s'appelle", false, 'fr-FR'), true);
  assert.equal(ctx.confrontaRipasso('He is here', "He's here", false, 'fr-FR'), false);
});
