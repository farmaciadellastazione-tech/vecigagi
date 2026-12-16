// Promozione parziale dei candidati (Dino, 2026-12-16): promuovere un
// candidato nel quiz non lo cancella per intero. Escono dai candidati solo le
// traduzioni promosse; la voce resta, per gli altri dialetti, finché nella
// voce del quiz mancano dialetti (sp/mn/cr/ge né tradotti né "non traducibili",
// nt: lo usa anche index.html). L'nt del candidato passa nel quiz alla promozione.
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
  const codice = ['dialettoCoperto', 'ntSenzaTradotti', 'residuoDopoPromozione', 'unisciResidui', 'campoDaFondere', 'candidatiDopoPromozione']
    .map(n => estraiFunzione(DIAL, n)).join('\n');
  vm.runInNewContext(costanti + '\n' + codice +
    '\nObject.assign(this, {ntSenzaTradotti, residuoDopoPromozione, unisciResidui, campoDaFondere, candidatiDopoPromozione});', ctx);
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

test('tutti i dialetti tradotti nel quiz: il candidato sparisce', () => {
  const { residuoDopoPromozione } = ambiente();
  const voceQuiz2 = { tema: 'casa', it: 'divano', sp: 'a', mn: 'b', cr: 'c', ge: 'd' };
  assert.strictEqual(residuoDopoPromozione({ it: 'divano', ge: 'd', ok: true }, voceQuiz2), null);
});

test('review: un "non traducibile" del candidato non si perde', () => {
  const { residuoDopoPromozione } = ambiente();
  const cand = { tema: 'casa', it: 'calzini', mn: 'a', ok: true, nt: ['cr'] };
  // con la promozione l'nt arriva nel quiz (pulita.nt): tutto coperto, il candidato sparisce
  const voceQuiz = { tema: 'casa', it: 'calzini', sp: 'x', mn: 'a', ge: 'y' };
  assert.strictEqual(residuoDopoPromozione(cand, Object.assign({}, voceQuiz, { nt: ['cr'] })), null);
  const src = estraiFunzione(DIAL, 'adminPromuovi');
  assert.match(src, /pulita\.nt = /, 'adminPromuovi deve portare l\'nt del candidato nel quiz');
});

test('review: un dialetto "non traducibile" nel quiz (nt di index.html) conta come coperto', () => {
  const { residuoDopoPromozione } = ambiente();
  const voceQuiz = { it: 'aeroporto', cr: 'a', ge: 'b', nt: ['sp', 'mn'] };
  assert.strictEqual(residuoDopoPromozione({ it: 'aeroporto', ge: 'b' }, voceQuiz), null);
});

test('review: note, fonti e verifiche dei dialetti non promossi restano', () => {
  const { residuoDopoPromozione } = ambiente();
  const cand = { it: 'x', sp: 'a', ok: true, note: { sp: 'p.12', cr: 'forse "y"?' },
    src: { sp: '📕 Capellini', cr: '👤 parlante' }, verif: 'sp:g,cr:y' };
  const r = residuoDopoPromozione(cand, { it: 'x', sp: 'a' });
  assert.deepStrictEqual(semplice(r), { it: 'x', note: { cr: 'forse "y"?' }, src: { cr: '👤 parlante' }, verif: 'cr:y' });
});

test('review: due gemelli promossi insieme lasciano un solo residuo, con i dati di entrambi', () => {
  const { unisciResidui } = ambiente();
  const a = { it: 'vassoio', nt: ['cr'], note: { ge: 'a' } };
  const b = { it: 'vassoio', nt: ['ge'], note: { ge: 'b', cr: 'c' }, verif: 'cr:y', fonte: 'NVdB' };
  assert.deepStrictEqual(semplice(unisciResidui(a, b)),
    { it: 'vassoio', nt: ['cr', 'ge'], note: { ge: 'a', cr: 'c' }, verif: 'cr:y', fonte: 'NVdB' });
  const src = estraiFunzione(DIAL, 'adminPromuovi');
  assert.match(src, /unisciResidui\(/, 'adminPromuovi deve unire i residui dei gemelli');
});

test('il residuo prende tema e livello dalla voce del quiz e tiene i campi extra (nt passa nel quiz)', () => {
  const { residuoDopoPromozione } = ambiente();
  const cand = { tema: 'oggetti', livello: 'A1', it: 'scatola', sp: 'scatoa', nt: ['ge'], audio: { sp: 'x.mp3' } };
  const voceQuiz = { tema: 'casa', livello: 'A2', it: 'scatola', sp: 'scatoa', nt: ['ge'] };
  assert.deepStrictEqual(semplice(residuoDopoPromozione(cand, voceQuiz)),
    { tema: 'casa', livello: 'A2', it: 'scatola', audio: { sp: 'x.mp3' } });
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

test('voceUtile: il candidato serve finché nel quiz manca un dialetto (pulizia e scarta non lo toccano)', () => {
  const ctx = { DIALECT_ALL_COLS: ['mn', 'sp', 'cr', 'ge'], adminIndexByIt: new Map() };
  vm.runInNewContext(estraiFunzione(DIAL, 'adminRowKey') + '\n' + estraiFunzione(DIAL, 'dialettoCoperto') + '\n' + estraiFunzione(DIAL, 'voceUtile') +
    '\nthis.utile = voceUtile; this.chiave = adminRowKey;', ctx);
  const parziale = { it: 'divano', sp: 'a' }, completa = { it: 'mare', sp: 'a', mn: 'b', cr: 'c', ge: 'd' };
  ctx.adminIndexByIt.set(ctx.chiave(parziale), parziale);
  ctx.adminIndexByIt.set(ctx.chiave(completa), completa);
  assert.strictEqual(ctx.utile({ it: 'divano' }), true, 'manca mn/cr/ge nel quiz');
  assert.strictEqual(ctx.utile({ it: 'mare' }), false, 'tutto tradotto e niente di nuovo');
  assert.strictEqual(ctx.utile({ it: 'mare', ge: 'diverso' }), true, 'conflitto: come prima');
  const conNt = { it: 'aeroporto', cr: 'a', ge: 'b', nt: ['sp', 'mn'] };
  ctx.adminIndexByIt.set(ctx.chiave(conNt), conNt);
  assert.strictEqual(ctx.utile({ it: 'aeroporto' }), false, 'nt del quiz conta come coperto');
  const scarta = estraiFunzione(DIAL, 'adminScartaGiaInIndex');
  assert.match(scarta, /!voceUtile\(e\)/, 'scarta già-in-index deve rispettare voceUtile');
});

test('edit.html statoVsIndex: ⏳ se nel quiz mancano dialetti, ✓ se tutti tradotti', () => {
  const EDIT = fs.readFileSync(ROOT + '/edit.html', 'utf8');
  const ctx = { indexRefByIt: new Map(), isCandidatiMode: () => true,
    KEY_ORDER: ['tema','livello','it','en','fr','es','de','pt','ru','ca','sp','mn','cr','ge','ko','ar','zh','ja','ia','la','grc','pron'] };
  vm.runInNewContext(estraiFunzione(EDIT, 'rowKey') + '\n' + estraiFunzione(EDIT, 'statoVsIndex') +
    '\nthis.stato = statoVsIndex; this.chiave = rowKey;', ctx);
  ctx.indexRefByIt.set(ctx.chiave({ it: 'divano' }), { it: 'divano', sp: 'a' });
  ctx.indexRefByIt.set(ctx.chiave({ it: 'mare' }), { it: 'mare', sp: 'a', mn: 'b', cr: 'c', ge: 'd' });
  assert.strictEqual(ctx.stato({ it: 'divano' }).kind, 'attesa');
  assert.match(ctx.stato({ it: 'divano' }).label, /mn, cr, ge/);
  assert.strictEqual(ctx.stato({ it: 'mare' }).kind, 'gia-in-index');
  ctx.indexRefByIt.set(ctx.chiave({ it: 'aeroporto' }), { it: 'aeroporto', cr: 'a', ge: 'b', nt: ['sp', 'mn'] });
  assert.strictEqual(ctx.stato({ it: 'aeroporto' }).kind, 'gia-in-index', 'nt del quiz conta come coperto');
  // duplicato nei valori ma con dialetti mancanti: l'etichetta non dice di scartare
  assert.strictEqual(ctx.stato({ it: 'divano', sp: 'a' }).kind, 'duplicato');
  assert.match(ctx.stato({ it: 'divano', sp: 'a' }).label, /NON scartare/);
  assert.match(ctx.stato({ it: 'mare', sp: 'a' }).label, /si può scartare/);
});

test('review3: lista guidata e strumenti admin non chiedono un dialetto "non traducibile" nel quiz', () => {
  const ctx = { DIALECT_ALL_COLS: ['mn', 'sp', 'cr', 'ge'], adminIndexByIt: new Map(), adminIndexVoc: [1], ADMIN: true, mappaQuizPubblico: null };
  vm.runInNewContext(['adminRowKey', 'dialettoCoperto', 'dialNT', 'idVoce', 'giaTradottaNelQuiz', 'ntNelQuiz', 'dialMancante', 'mappaPerIdVoce']
    .map(n => estraiFunzione(DIAL, n)).join('\n') + '\nObject.assign(this, {dialMancante, giaTradottaNelQuiz, ntNelQuiz, mappaPerIdVoce, adminRowKey});', ctx);
  const aeroporto = { it: 'aeroporto', ge: 'b', nt: ['sp', 'mn'] };
  ctx.adminIndexByIt.set(ctx.adminRowKey(aeroporto), aeroporto);
  assert.strictEqual(ctx.dialMancante({ it: 'aeroporto' }, 'sp'), false, 'admin: nt del quiz');
  assert.strictEqual(ctx.dialMancante({ it: 'aeroporto' }, 'cr'), true);
  const mappa = ctx.mappaPerIdVoce([aeroporto]);
  assert.strictEqual(ctx.ntNelQuiz({ it: 'aeroporto' }, 'mn', mappa), true, 'pubblico: nt del quiz');
  assert.strictEqual(ctx.ntNelQuiz({ it: 'aeroporto' }, 'cr', mappa), false);
  // review4: non traducibile ≠ tradotta (il contatore delle parole presenti non la conta)
  assert.strictEqual(ctx.giaTradottaNelQuiz({ it: 'aeroporto' }, 'mn', mappa), false);
  ctx.ADMIN = false; ctx.mappaQuizPubblico = mappa;
  assert.strictEqual(ctx.dialMancante({ it: 'aeroporto' }, 'mn'), false, 'pubblico: non va proposta');
  assert.match(estraiFunzione(DIAL, 'rigaPassaFiltri'), /ntNelQuiz\(e, col, mappaQuizPubblico\)/, 'nemmeno nella vista Tutte');
});

test('review3: dopo la promozione nt non copre mai un dialetto tradotto', () => {
  const { ntSenzaTradotti } = ambiente();
  const v = { it: 'antenna', sp: 'lanténa', nt: ['sp', 'cr'] };
  ntSenzaTradotti(v);
  assert.deepStrictEqual(semplice(v), { it: 'antenna', sp: 'lanténa', nt: ['cr'] });
  const w = { it: 'x', sp: 'a', nt: ['sp'] };
  ntSenzaTradotti(w);
  assert.strictEqual('nt' in w, false, 'nt vuoto: tolto');
  // review4: solo i dialetti promossi; un nt messo a mano altrove resta
  const z = { it: 'x', sp: 'y', mn: 'nuovo', nt: ['sp', 'mn'] };
  ntSenzaTradotti(z, ['mn']);
  assert.deepStrictEqual(semplice(z), { it: 'x', sp: 'y', mn: 'nuovo', nt: ['sp'] });
  assert.match(estraiFunzione(DIAL, 'adminPromuovi'), /ntSenzaTradotti\(/);
});

test('review3: il residuo tiene solo gli nt che il quiz non ha; voceUtile non trattiene nt già nel quiz', () => {
  const { residuoDopoPromozione } = ambiente();
  const r = residuoDopoPromozione({ it: 'calzini', mn: 'a', nt: ['cr'] }, { it: 'calzini', mn: 'a', nt: ['cr'] });
  assert.deepStrictEqual(semplice(r), { it: 'calzini' }, 'manca sp/ge: resta, ma senza nt già nel quiz');
  const ctx = { DIALECT_ALL_COLS: ['mn', 'sp', 'cr', 'ge'], adminIndexByIt: new Map() };
  vm.runInNewContext(['adminRowKey', 'dialettoCoperto', 'voceUtile'].map(n => estraiFunzione(DIAL, n)).join('\n') +
    '\nthis.utile = voceUtile; this.chiave = adminRowKey;', ctx);
  const q = { it: 'calzini', sp: 'x', mn: 'a', ge: 'y', nt: ['cr'] };
  ctx.adminIndexByIt.set(ctx.chiave(q), q);
  assert.strictEqual(ctx.utile({ it: 'calzini', nt: ['cr'] }), false, 'nt già nel quiz: non serve più');
  assert.strictEqual(ctx.utile({ it: 'calzini', nt: ['sp'] }), false, 'review4: nt su un dialetto già tradotto nel quiz: non serve');
});

test('review4: edit.html, un "non traducibile" portato dal candidato su un dialetto mancante è un contributo', () => {
  const EDIT = fs.readFileSync(ROOT + '/edit.html', 'utf8');
  const ctx = { indexRefByIt: new Map(), isCandidatiMode: () => true,
    KEY_ORDER: ['tema','livello','it','en','fr','es','de','pt','ru','ca','sp','mn','cr','ge','ko','ar','zh','ja','ia','la','grc','pron'] };
  vm.runInNewContext(estraiFunzione(EDIT, 'rowKey') + '\n' + estraiFunzione(EDIT, 'statoVsIndex') +
    '\nthis.stato = statoVsIndex; this.chiave = rowKey;', ctx);
  ctx.indexRefByIt.set(ctx.chiave({ it: 'calzini' }), { it: 'calzini', mn: 'a', cr: 'b', ge: 'c' });
  assert.strictEqual(ctx.stato({ it: 'calzini', nt: ['sp'] }).kind, 'arricchisce');
  assert.strictEqual(ctx.stato({ it: 'calzini' }).kind, 'attesa');
});

test('review5: promozione, un nt del candidato su un dialetto già tradotto non arriva nel quiz', () => {
  const src = estraiFunzione(DIAL, 'adminPromuovi');
  assert.match(src, /const ntCand = \(Array\.isArray\(cand\.nt\)[\s\S]*?esistente\[c\]/, 'nt filtrato sui dialetti già tradotti');
});

test('review5: contatore pubblico, le parole non traducibili sono fuori dal totale', () => {
  const corpo = estraiFunzione(DIAL, 'updateStats');
  assert.match(corpo, /ntNelQuiz\(e, col, mappaQuizPubblico\)/);
});
