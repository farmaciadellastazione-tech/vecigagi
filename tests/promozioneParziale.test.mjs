// Promozione parziale dei candidati (Dino, 2026-12-16): promuovere un
// candidato nel quiz non lo cancella per intero. Escono dai candidati solo le
// traduzioni promosse; la voce resta, per gli altri dialetti, finché nella
// voce del quiz mancano dialetti (sp/mn/cr/ge non tradotti né "non traducibili").
// E alla fusione in una voce già nel quiz, tema e livello del quiz prevalgono
// ("l'index prevale sul candidato"): il candidato li riempie solo se mancano.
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

function ambiente() {
  const ctx = {};
  const costanti = [
    DIAL.match(/const DIALECT_ALL_COLS\s*=\s*\[[^\]]*\];/)[0],
    DIAL.match(/const ADMIN_KEY_ORDER_INDEX\s*=\s*\[[^\]]*\];/)[0],
  ].join('\n');
  const codice = ['residuoDopoPromozione', 'campoDaFondere', 'candidatiDopoPromozione']
    .map(n => estraiFunzione(DIAL, n)).join('\n');
  vm.runInNewContext(costanti + '\n' + codice +
    '\nObject.assign(this, {residuoDopoPromozione, campoDaFondere, candidatiDopoPromozione});', ctx);
  return ctx;
}
const semplice = x => JSON.parse(JSON.stringify(x));

test('promosso solo lo spezzino: il candidato resta, senza sp né en, per gli altri dialetti', () => {
  const { residuoDopoPromozione } = ambiente();
  const cand = { tema: 'casa', livello: 'A1', it: 'divano', en: 'sofa', sp: 'sofà', fonte: 'NVdB', ok: true,
    src: { sp: '📕 Capellini' }, verif: 'sp:g', note: { sp: 'p. 12' } };
  const voceQuiz = { tema: 'casa', livello: 'A1', it: 'divano', en: 'sofa', sp: 'sofà' };
  assert.deepStrictEqual(semplice(residuoDopoPromozione(cand, voceQuiz)),
    { tema: 'casa', livello: 'A1', it: 'divano', fonte: 'NVdB' });
});

test('tutti i dialetti nel quiz (tradotti o non traducibili): il candidato sparisce', () => {
  const { residuoDopoPromozione } = ambiente();
  const cand = { tema: 'casa', it: 'divano', mn: 'sofà', ok: true, nt: ['cr'] };
  const voceQuiz = { tema: 'casa', it: 'divano', sp: 'sofà', mn: 'sofà', ge: 'sofà' };
  assert.strictEqual(residuoDopoPromozione(cand, voceQuiz), null, 'cr non traducibile nel candidato conta come coperto');
  const voceQuiz2 = { tema: 'casa', it: 'divano', sp: 'a', mn: 'b', cr: 'c', ge: 'd' };
  assert.strictEqual(residuoDopoPromozione({ it: 'divano', ge: 'd' }, voceQuiz2), null);
  const voceQuiz3 = { it: 'divano', sp: 'a', mn: 'b', ge: 'd', nt: ['cr'] };
  assert.strictEqual(residuoDopoPromozione({ it: 'divano', ge: 'd' }, voceQuiz3), null, 'nt del quiz conta come coperto');
});

test('il residuo prende tema e livello dalla voce del quiz e tiene nt e campi extra', () => {
  const { residuoDopoPromozione } = ambiente();
  const cand = { tema: 'oggetti', livello: 'A1', it: 'scatola', sp: 'scatoa', nt: ['ge'], audio: { sp: 'x.mp3' } };
  const voceQuiz = { tema: 'casa', livello: 'A2', it: 'scatola', sp: 'scatoa' };
  assert.deepStrictEqual(semplice(residuoDopoPromozione(cand, voceQuiz)),
    { tema: 'casa', livello: 'A2', it: 'scatola', nt: ['ge'], audio: { sp: 'x.mp3' } });
});

test('punto 4: tema e livello del quiz non vengono sovrascritti, le traduzioni sì', () => {
  const { campoDaFondere } = ambiente();
  const esistente = { tema: 'casa', livello: 'A2', it: 'divano', sp: 'vecchio' };
  assert.strictEqual(campoDaFondere('tema', esistente), false);
  assert.strictEqual(campoDaFondere('livello', esistente), false);
  assert.strictEqual(campoDaFondere('sp', esistente), true, 'una traduzione promossa corregge il quiz');
  assert.strictEqual(campoDaFondere('mn', esistente), true);
  assert.strictEqual(campoDaFondere('tema', { it: 'divano' }), true, 'tema mancante nel quiz: lo riempie il candidato');
  assert.strictEqual(campoDaFondere('livello', { it: 'divano', livello: '' }), true);
});

test('il residuo sostituisce il candidato promosso, al suo posto; quello completo sparisce', () => {
  const { residuoDopoPromozione, candidatiDopoPromozione } = ambiente();
  const a = { it: 'divano', sp: 'sofà', ok: true };
  const b = { it: 'sole', mn: 'sô' };
  const c = { it: 'mare', sp: 'a', mn: 'b', cr: 'c', ge: 'd', ok: true };
  const indice = new Map([[a, { it: 'divano', sp: 'sofà' }], [c, { it: 'mare', sp: 'a', mn: 'b', cr: 'c', ge: 'd' }]]);
  const promosse = new Set([a, c]);
  const conResidui = [a, b, c].map(v => promosse.has(v) ? (residuoDopoPromozione(v, indice.get(v)) || v) : v);
  const dopo = candidatiDopoPromozione(conResidui, promosse);
  assert.deepStrictEqual(semplice(dopo), [{ it: 'divano' }, { it: 'sole', mn: 'sô' }]);
});

test('adminPromuovi usa il residuo e la regola del punto 4', () => {
  const src = estraiFunzione(DIAL, 'adminPromuovi');
  assert.match(src, /residuoDopoPromozione\(/);
  assert.match(src, /campoDaFondere\(k, esistente\)/);
});
