// Promozione in una voce già nel quiz (Dino, 2026-12-27): "l'index prevale sul
// candidato" anche per le lingue non dialettali. Il candidato riempie en/fr/es/
// de/pt… solo se il quiz non le ha; una cella dialettale del candidato invece
// corregge ancora il quiz. src e verif degli altri dialetti non si perdono, e
// +AI traduce solo le lingue che mancano anche nel quiz (prima ritraduceva le
// righe "da completare" e sovrascriveva 225 traduzioni già riviste).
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
const costante = nome => DIAL.match(new RegExp('const ' + nome + '\\s*=\\s*\\[[^\\]]*\\];'))[0];
function ambiente(extra = {}) {
  const ctx = Object.assign({}, extra);
  vm.runInNewContext([costante('DIALECT_ALL_COLS'), costante('ADMIN_KEY_ORDER_INDEX'), costante('AI_FILL_LANGS'),
    ...['campoDaFondere', 'unisciTagCelle', 'lingueDaRiempireAI'].map(n => estraiFunzione(DIAL, n))].join('\n') +
    '\nObject.assign(this, {campoDaFondere, unisciTagCelle, lingueDaRiempireAI});', ctx);
  return ctx;
}
const semplice = x => JSON.parse(JSON.stringify(x));

test('lingue non dialettali: il quiz prevale, il candidato riempie solo i vuoti', () => {
  const { campoDaFondere } = ambiente();
  const quiz = { it: 'telefonare', en: 'to phone', fr: '', sp: 'telefonae' };
  assert.strictEqual(campoDaFondere('en', quiz), false, 'en già nel quiz: non si tocca');
  assert.strictEqual(campoDaFondere('fr', quiz), true, 'fr vuoto nel quiz: lo riempie il candidato');
  assert.strictEqual(campoDaFondere('de', quiz), true, 'de assente nel quiz: lo riempie il candidato');
  assert.strictEqual(campoDaFondere('ru', { it: 'x', ru: 'да' }), false);
  assert.strictEqual(campoDaFondere('sp', quiz), true, 'un dialetto del candidato corregge ancora il quiz');
  assert.strictEqual(campoDaFondere('ge', { it: 'x', ge: 'vecchio' }), true);
});

test('src e verif: si uniscono a quelli del quiz invece di sostituirli', () => {
  const { unisciTagCelle } = ambiente();
  const quiz = { it: 'vivo', cr: 'viv', src: { cr: '🔗 dialetti.html' }, verif: 'cr:g' };
  const pulita = { it: 'vivo', ge: 'vivu/vivo', src: { ge: '🔗 dialetti.html' }, verif: 'ge:g' };
  const r = unisciTagCelle(quiz, pulita);
  assert.deepStrictEqual(semplice(r.src), { cr: '🔗 dialetti.html', ge: '🔗 dialetti.html' });
  assert.deepStrictEqual(r.verif.split(',').sort(), ['cr:g', 'ge:g']);
});

test('src e verif: per la cella promossa vince il candidato', () => {
  const { unisciTagCelle } = ambiente();
  const r = unisciTagCelle({ it: 'x', src: { sp: 'vecchia' }, verif: 'sp:r,mn:g' }, { it: 'x', src: { sp: '📕 Capellini' }, verif: 'sp:g' });
  assert.deepStrictEqual(semplice(r.src), { sp: '📕 Capellini' });
  assert.deepStrictEqual(r.verif.split(',').sort(), ['mn:g', 'sp:g']);
});

test('src e verif: niente tag da nessuna parte → niente campi', () => {
  const { unisciTagCelle } = ambiente();
  const r = unisciTagCelle({ it: 'x' }, { it: 'x' });
  assert.strictEqual(r.src, undefined);
  assert.strictEqual(r.verif, undefined);
});

test('+AI: traduce solo le lingue che mancano sia nel candidato sia nel quiz', () => {
  const quizPerIt = new Map([['telefonare', { it: 'telefonare', en: 'to phone', fr: 'téléphoner', es: 'telefonear', de: '', pt: 'telefonar' }]]);
  const { lingueDaRiempireAI } = ambiente({ adminIndexByIt: quizPerIt, adminRowKey: v => String(v.it).toLowerCase().trim() });
  assert.deepStrictEqual([...lingueDaRiempireAI({ it: 'telefonare', sp: 'telefonae' })], ['de']);
  assert.deepStrictEqual([...lingueDaRiempireAI({ it: 'telefonare', de: 'anrufen' })], []);
  assert.deepStrictEqual([...lingueDaRiempireAI({ it: 'nuova', en: 'new' })], ['fr', 'es', 'de', 'pt'], 'voce nuova: mancano quelle del candidato');
});

test('adminPromuovi e adminAIFillBatch usano le nuove regole', () => {
  const promuovi = estraiFunzione(DIAL, 'adminPromuovi');
  assert.match(promuovi, /campoDaFondere\(k, esistente\)/);
  assert.match(promuovi, /unisciTagCelle\(esistente, pulita\)/);
  assert.match(promuovi, /lingueDaRiempireAI\(v\)\.length/, 'il riempimento AI sceglie le voci con lingue mancanti anche nel quiz');
  const fill = estraiFunzione(DIAL, 'adminAIFillBatch');
  assert.match(fill, /lingueDaRiempireAI\(v\)/);
  assert.match(fill, /dal significato italiano/i, "il prompt chiede di tradurre dall'italiano, non dall'inglese");
});
