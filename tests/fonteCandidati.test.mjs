// Campo `fonte` dei candidati (2026-12-16): le parole fondamentali del Nuovo
// vocabolario di base (De Mauro 2016) aggiunte ai CANDIDATI portano
// fonte:"NVdB", per riconoscerle e filtrarle in edit.html e nella tabella
// admin di dialetti.html. Alla promozione nel quiz il campo non passa in
// index.html; il candidato esce dai candidati, o resta senza le traduzioni
// promosse se mancano altri dialetti (tests/promozioneParziale.test.mjs).
//   eseguire con:  node --test
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const DIAL = fs.readFileSync(ROOT + '/dialetti.html', 'utf8');
const EDIT = fs.readFileSync(ROOT + '/edit.html', 'utf8');
const INDEX = fs.readFileSync(ROOT + '/index.html', 'utf8');

function estraiFunzione(src, nome) {
  const i = src.indexOf('function ' + nome + '(');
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

function estraiArray(src, marcatore) {
  const i = src.indexOf(marcatore);
  assert.ok(i >= 0, marcatore + ' non trovato');
  let j = src.indexOf('[', i), d = 0, q = null, esc = false;
  for (let k = j; k < src.length; k++) {
    const c = src[k];
    if (q) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if (c === '[') d++;
    else if (c === ']') { d--; if (!d) return vm.runInNewContext('(' + src.slice(j, k + 1) + ')'); }
  }
  throw new Error('array non chiuso');
}

test('dialetti.html: fontePassa filtra per fonte, senza fonte o tutte', () => {
  const ctx = {};
  vm.runInNewContext(estraiFunzione(DIAL, 'fontePassa') + '\nthis.f = fontePassa;', ctx);
  const nv = { it: 'divano', fonte: 'NVdB' }, senza = { it: 'gabbiano' };
  assert.strictEqual(ctx.f(nv, 'all'), true);
  assert.strictEqual(ctx.f(senza, 'all'), true);
  assert.strictEqual(ctx.f(nv, 'NVdB'), true);
  assert.strictEqual(ctx.f(senza, 'NVdB'), false);
  assert.strictEqual(ctx.f(nv, '__senza__'), false);
  assert.strictEqual(ctx.f(senza, '__senza__'), true);
  assert.strictEqual(ctx.f({ it: 'x', fonte: '  ' }, '__senza__'), true, 'fonte vuota = senza fonte');
});

test('dialetti.html: il filtro fonte è nella tabella admin', () => {
  const corpo = estraiFunzione(DIAL, 'rigaPassaFiltri');
  assert.match(corpo, /fontePassa\(e, fonteFilter\)/);
  assert.match(DIAL, /data-fonte="NVdB"/);
});

test('edit.html: fontePassa, menu Fonte e filtro collegati', () => {
  const ctx = { SENZA: '__senza__' };
  vm.runInNewContext(estraiFunzione(EDIT, 'fontePassa') + '\nthis.f = fontePassa;', ctx);
  assert.strictEqual(ctx.f({ fonte: 'NVdB' }, ''), true);
  assert.strictEqual(ctx.f({}, ''), true);
  assert.strictEqual(ctx.f({ fonte: 'NVdB' }, 'NVdB'), true);
  assert.strictEqual(ctx.f({}, 'NVdB'), false);
  assert.strictEqual(ctx.f({}, '__senza__'), true);
  assert.strictEqual(ctx.f({ fonte: 'NVdB' }, '__senza__'), false);
  assert.match(EDIT, /id="fonte-select"/);
  assert.match(estraiFunzione(EDIT, 'filtroVoci'), /fontePassa\(v, currentFonte\)/);
  assert.match(estraiFunzione(EDIT, 'popolaTemiSelect'), /popolaFontiSelect\(\)/);
});

test('edit.html: salvando i candidati il campo fonte non si perde', () => {
  // serializzaVoce accoda i campi fuori da KEY_ORDER: fonte deve restare fuori
  // dall'elenco (e quindi accodato), non essere scartato.
  const corpo = estraiFunzione(EDIT, 'serializzaVoce');
  assert.match(corpo, /Object\.keys\(v\)\.forEach\(k => \{ if \(!KEY_ORDER\.includes\(k\)/);
});

test('promozione: fonte non passa in index.html e il candidato promosso è tolto per identità', () => {
  const ctx = {};
  vm.runInNewContext(DIAL.match(/const ADMIN_KEY_ORDER_INDEX\s*=\s*\[[^\]]*\];/)[0] + '\nthis.k = ADMIN_KEY_ORDER_INDEX;', ctx);
  assert.ok(!ctx.k.includes('fonte'), 'fonte non deve finire in index.html');
  assert.ok(!ctx.k.includes('ok'));
  const c2 = {};
  vm.runInNewContext(estraiFunzione(DIAL, 'candidatiDopoPromozione') + '\nthis.f = candidatiDopoPromozione;', c2);
  const a = { it: 'divano', fonte: 'NVdB' }, b = { it: 'scatola', fonte: 'NVdB' };
  assert.deepStrictEqual([...c2.f([a, b], new Set([a]))], [b]);
});

test('dati: i candidati NVdB hanno fonte valida e non sono già nel quiz', () => {
  const CAND = estraiArray(DIAL, 'const CANDIDATI = [');
  const VOC = estraiArray(INDEX, 'const VOCABOLARIO_DEFAULT = [');
  const nv = CAND.filter(v => v.fonte === 'NVdB');
  assert.ok(nv.length > 0, 'nessun candidato NVdB');
  CAND.filter(v => 'fonte' in v).forEach(v => assert.strictEqual(typeof v.fonte, 'string', v.it));
  // confronto senza accenti, maiuscole e specificazioni, su ogni alternativa con |
  const chiave = x => String(x).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\([^)]*\)/g, '').trim();
  const perChiave = new Map();
  VOC.forEach(v => String(v.it || '').split('|').map(chiave).forEach(k => { if (!perChiave.has(k)) perChiave.set(k, []); perChiave.get(k).push(v); }));
  // Un candidato NVdB già nel quiz va bene come resto di una promozione parziale
  // (senza traduzioni proprie) o se porta solo dialetti che il quiz non ha o che
  // ha in forma diversa (da rivedere con il filtro ⚠️ Confl.). È un doppione se
  // ripete un valore identico al quiz, o una lingua non dialettale che il quiz ha già.
  const LINGUE = ['en','fr','es','de','pt','ru','ca','sp','mn','cr','ge','ko','ar','zh','ja','ia','la','grc'];
  const DIALETTI = ['sp','mn','cr','ge'];
  const doppioni = [];
  nv.forEach(v => {
    const nelQuiz = String(v.it).split('|').flatMap(p => perChiave.get(chiave(p)) || []);
    if (!nelQuiz.length) return;
    LINGUE.forEach(k => {
      const val = String(v[k] || '').trim(); if (!val) return;
      const valori = nelQuiz.map(q => String(q[k] || '').trim()).filter(Boolean);
      if (valori.includes(val) || (!DIALETTI.includes(k) && valori.length)) doppioni.push(v.it + ' ' + k);
    });
  });
  assert.deepStrictEqual([...doppioni], [], 'candidati NVdB che ripetono traduzioni già nel quiz');
});
