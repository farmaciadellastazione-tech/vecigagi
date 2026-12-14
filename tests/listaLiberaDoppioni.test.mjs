// Test del controllo doppioni della "lista libera" di dialetti.html
// (sezione "➕ Aggiungi una parola non presente nella lista").
//
// Prima: addCustomWord confrontava la parola italiana solo con i CANDIDATI,
// in modo esatto e senza guardare il dialetto. Quindi:
//   - una parola già nel quiz (index.html) non veniva segnalata;
//   - una parola tra i candidati ma SENZA il dialetto scelto veniva rifiutata
//     ("cercala nella tabella sopra", tabella invisibile in modalità guidata);
//   - "dolce" non trovava `dessert | dolce`, "corbezzolo" non trovava
//     `corbezzolo (frutto)`.
//
// Dopo: cercaDoppione(parola, col, candidati, vocQuiz) restituisce una voce
// per significato con lo stato rispetto al dialetto: manca / tradotta / nt.
//   eseguire con:  node --test
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const DIAL = fs.readFileSync(ROOT + '/dialetti.html', 'utf8');
const INDEX = fs.readFileSync(ROOT + '/index.html', 'utf8');

// Estrae il testo di una function dichiarata in `src` bilanciando le graffe
// (salta stringhe e commenti: i commenti in italiano hanno apostrofi).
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
  const codice = ['chiaviParolaIt', 'grafiaDialetto', 'cercaDoppione']
    .map(n => estraiFunzione(DIAL, n)).join('\n');
  const ctx = {};
  vm.runInNewContext(codice + '\nthis.cercaDoppione = cercaDoppione; this.chiaviParolaIt = chiaviParolaIt;', ctx);
  return ctx;
}

const CAND = [
  { tema: 'casa', it: 'casa', sp: 'ca' },
  { tema: 'cibo', it: 'pane.' },                                  // manca sp
  { tema: 'natura', it: 'corbezzolo (arbusto)', nt: ['sp'] },     // non traducibile in sp
  { tema: 'cibo', it: 'acciuga' },                                 // anche nel quiz, senza sp
];
const QUIZ = [
  { tema: 'cibo', it: 'dessert | dolce', sp: 'dossu' },
  { tema: 'natura', it: 'corbezzolo (frutto)| corbezzolo ' },
  { tema: 'mestieri', it: 'facchino', sp: 'camalàaee/camalae' },
  { tema: 'cibo', it: 'acciuga', mn: 'anciöa' },
];

test('parola assente ovunque: nessuna corrispondenza (= parola nuova)', () => {
  const { cercaDoppione } = ambiente();
  assert.deepStrictEqual([...cercaDoppione('gabbiano', 'sp', CAND, QUIZ)], []);
  assert.deepStrictEqual([...cercaDoppione('   ', 'sp', CAND, QUIZ)], []);
});

test('confronto senza maiuscole, punto finale, parentesi; ogni alternativa con |', () => {
  const { cercaDoppione } = ambiente();
  const pane = cercaDoppione('Pane', 'sp', CAND, QUIZ);
  assert.strictEqual(pane.length, 1);
  assert.strictEqual(pane[0].it, 'pane.');

  const dolce = cercaDoppione('dolce', 'sp', CAND, QUIZ);
  assert.strictEqual(dolce.length, 1);
  assert.strictEqual(dolce[0].it, 'dessert | dolce');

  // omonimi: due voci con significati diversi, tutte e due restituite
  const corb = cercaDoppione('corbezzolo', 'sp', CAND, QUIZ);
  assert.strictEqual(corb.length, 2);
});

test('stato rispetto al dialetto scelto: manca / tradotta / nt', () => {
  const { cercaDoppione } = ambiente();
  const pane = cercaDoppione('pane', 'sp', CAND, QUIZ)[0];
  assert.strictEqual(pane.stato, 'manca');
  assert.strictEqual(pane.fonte, 'candidati');

  const casa = cercaDoppione('casa', 'sp', CAND, QUIZ)[0];
  assert.strictEqual(casa.stato, 'tradotta');
  assert.strictEqual(casa.valore, 'ca');

  const arbusto = cercaDoppione('corbezzolo', 'sp', CAND, QUIZ).find(r => r.it.includes('arbusto'));
  assert.strictEqual(arbusto.stato, 'nt');

  // nel quiz senza sp, ma con mn: per lo spezzino manca, per il manarolese c'è
  assert.strictEqual(cercaDoppione('dolce', 'mn', CAND, QUIZ)[0].stato, 'manca');
});

test('valore mostrato = grafia (parte dopo la /), non la pronuncia per la TTS', () => {
  const { cercaDoppione } = ambiente();
  const r = cercaDoppione('facchino', 'sp', CAND, QUIZ)[0];
  assert.strictEqual(r.stato, 'tradotta');
  assert.strictEqual(r.fonte, 'quiz');
  assert.strictEqual(r.valore, 'camalae');
});

test('stessa voce nel quiz e tra i candidati: un solo risultato, prevale il quiz', () => {
  const { cercaDoppione } = ambiente();
  const r = cercaDoppione('acciuga', 'mn', CAND, QUIZ);
  assert.strictEqual(r.length, 1);
  assert.strictEqual(r[0].fonte, 'quiz');
  assert.strictEqual(r[0].valore, 'anciöa');
  // la traduzione del candidato conta se il quiz non ce l'ha
  const cand2 = [{ tema: 'cibo', it: 'acciuga', sp: 'anciùa' }];
  const r2 = cercaDoppione('acciuga', 'sp', cand2, QUIZ);
  assert.strictEqual(r2.length, 1);
  assert.strictEqual(r2[0].fonte, 'quiz');
  assert.strictEqual(r2[0].stato, 'tradotta');
  assert.strictEqual(r2[0].valore, 'anciùa');
});

test('dati reali: ogni voce del quiz con lo spezzino viene trovata come tradotta', () => {
  const { cercaDoppione } = ambiente();
  const m = /^\s*const VOCABOLARIO_DEFAULT = \[/m.exec(INDEX);
  assert.ok(m, 'VOCABOLARIO_DEFAULT non trovato');
  const start = m.index + m[0].length;
  let depth = 1, i = start, inStr = false, esc = false, q = null;
  for (; i < INDEX.length; i++) {
    const c = INDEX[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === q) inStr = false; }
    else if (c === '"' || c === "'") { inStr = true; q = c; }
    else if (c === '[') depth++;
    else if (c === ']') { depth--; if (depth === 0) break; }
  }
  const voc = vm.runInNewContext('[' + INDEX.slice(start, i) + ']');
  const conSp = voc.filter(v => v.it && v.sp);
  assert.ok(conSp.length > 100);
  for (const v of conSp.slice(0, 200)) {
    const r = cercaDoppione(v.it, 'sp', [], voc);
    assert.ok(r.some(x => x.it === v.it && x.stato === 'tradotta'), `non trovata: ${v.it}`);
  }
});

// ── Correzioni dalla code review (2026-12-14) ──────────────────────────────
function ambiente2() {
  const codice = ['idVoce', 'chiaviParolaIt', 'grafiaDialetto', 'cercaDoppione',
    'completaAutomatica', 'giaInLista', 'parolaPerFoglio']
    .map(n => estraiFunzione(DIAL, n)).join('\n');
  const ctx = {};
  vm.runInNewContext(codice + '\nObject.assign(this, {idVoce, cercaDoppione, completaAutomatica, giaInLista, parolaPerFoglio});', ctx);
  return ctx;
}

test('review 2: due omonimi sono voci diverse anche nella lista dell\'utente', () => {
  const { giaInLista } = ambiente2();
  const lista = [{ it: 'corbezzolo (frutto)| corbezzolo ', tipo: 'completa' }];
  assert.strictEqual(giaInLista(lista, 'corbezzolo (arbusto)| corbezzolo', 'completa'), false);
  assert.strictEqual(giaInLista(lista, 'Corbezzolo (frutto)|corbezzolo', 'completa'), true);
  // stessa voce ma tipo diverso (es. completa e poi variante): non è un doppione
  assert.strictEqual(giaInLista(lista, 'corbezzolo (frutto)| corbezzolo ', 'variante'), false);
  // parola nuova scritta due volte
  assert.strictEqual(giaInLista([{ it: 'gabbiano', tipo: 'nuova' }], 'Gabbiano.', 'nuova'), true);
});

test('review 4: completamento automatico solo se la parola coincide con la voce', () => {
  const { cercaDoppione, completaAutomatica } = ambiente2();
  const cand = [{ it: 'piano (strumento)' }, { it: 'pane.' }, { it: 'dessert | dolce' }];
  const voci = p => cercaDoppione(p, 'sp', cand, []);
  // "piano" non è "piano (strumento)": deve scegliere la persona
  assert.strictEqual(completaAutomatica('piano', voci('piano'), 'sp'), false);
  // "dolce" è solo un'alternativa della voce: deve scegliere la persona
  assert.strictEqual(completaAutomatica('dolce', voci('dolce'), 'sp'), false);
  // "Pane" coincide con "pane." (maiuscole e punto finale a parte)
  assert.strictEqual(completaAutomatica('Pane', voci('pane'), 'sp'), true);
  // dialetto nuovo: mai automatico
  assert.strictEqual(completaAutomatica('pane', cercaDoppione('pane', undefined, cand, []), 'new'), false);
  // già tradotta: mai automatico
  const trad = cercaDoppione('pane', 'sp', [{ it: 'pane', sp: 'pan' }], []);
  assert.strictEqual(completaAutomatica('pane', trad, 'sp'), false);
});

test('review 5: nel foglio la parola porta l\'etichetta completa/variante', () => {
  const { parolaPerFoglio } = ambiente2();
  assert.strictEqual(parolaPerFoglio({ it: 'dolce', tipo: 'variante' }), '[VARIANTE] dolce');
  assert.strictEqual(parolaPerFoglio({ it: 'affari', tipo: 'completa' }), '[COMPLETA] affari');
  assert.strictEqual(parolaPerFoglio({ it: 'gabbiano', tipo: 'nuova' }), 'gabbiano');
  assert.strictEqual(parolaPerFoglio({ it: 'gabbiano' }), 'gabbiano');
});

// ── Seconda code review (2026-12-14): stessa voce in lista libera e guidata ──
test('review 2bis: la lista guidata nasconde le voci già completate dalla lista libera', () => {
  const codice = ['idVoce', 'giaCompletataInLibera'].map(n => estraiFunzione(DIAL, n)).join('\n');
  const ctx = {};
  vm.runInNewContext(codice + '\nthis.giaCompletataInLibera = giaCompletataInLibera;', ctx);
  const { giaCompletataInLibera } = ctx;
  const extra = [
    { it: 'acciuga', tipo: 'completa' },
    { it: 'benvenuto', tipo: 'variante' },
    { it: 'gabbiano', tipo: 'nuova' },
  ];
  assert.strictEqual(giaCompletataInLibera({ it: 'acciuga' }, extra), true);
  assert.strictEqual(giaCompletataInLibera({ it: 'Acciuga.' }, extra), true);
  // solo i completamenti: varianti e parole nuove non nascondono nulla
  assert.strictEqual(giaCompletataInLibera({ it: 'benvenuto' }, extra), false);
  assert.strictEqual(giaCompletataInLibera({ it: 'gabbiano' }, extra), false);
  // omonimi: completato il frutto, l'arbusto resta in lista guidata
  assert.strictEqual(giaCompletataInLibera({ it: 'corbezzolo (arbusto)' },
    [{ it: 'corbezzolo (frutto)', tipo: 'completa' }]), false);
  assert.strictEqual(giaCompletataInLibera({ it: 'pane' }, []), false);
});

// ── Lista guidata: niente parole già tradotte nel quiz (2026-12-14) ─────────
// Prima: per il pubblico dialMancante guardava solo i candidati, quindi la
// guidata chiedeva ~290 parole spezzine già tradotte in index.html (es. "anno",
// nel quiz sp:"ano"). Solo l'admin aveva il confronto con index.
function ambienteGuidata() {
  const codice = ['idVoce', 'mappaPerIdVoce', 'giaTradottaNelQuiz'].map(n => estraiFunzione(DIAL, n)).join('\n');
  const ctx = {};
  vm.runInNewContext(codice + '\nObject.assign(this, {mappaPerIdVoce, giaTradottaNelQuiz});', ctx);
  return ctx;
}

function estraiArray(src, re) {
  const m = re.exec(src);
  assert.ok(m, 'array non trovato: ' + re);
  const start = m.index + m[0].length;
  let depth = 1, i = start, inStr = false, esc = false, q = null;
  for (; i < src.length; i++) {
    const c = src[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === q) inStr = false; }
    else if (c === '"' || c === "'") { inStr = true; q = c; }
    else if (c === '[') depth++;
    else if (c === ']') { depth--; if (depth === 0) break; }
  }
  return vm.runInNewContext('[' + src.slice(start, i) + ']');
}

test('guidata: voce già tradotta nel quiz in quel dialetto', () => {
  const { mappaPerIdVoce, giaTradottaNelQuiz } = ambienteGuidata();
  const quiz = mappaPerIdVoce([
    { it: 'anno', sp: 'ano', mn: '' },
    { it: 'corbezzolo (frutto)', sp: 'armòtoo' },
    { it: 'pane.' , ge: 'pan' },
  ]);
  assert.strictEqual(giaTradottaNelQuiz({ it: 'anno' }, 'sp', quiz), true);
  assert.strictEqual(giaTradottaNelQuiz({ it: 'Anno.' }, 'sp', quiz), true);
  assert.strictEqual(giaTradottaNelQuiz({ it: 'anno' }, 'mn', quiz), false);   // vuoto = manca
  assert.strictEqual(giaTradottaNelQuiz({ it: 'pane' }, 'sp', quiz), false);   // c'è, ma non in sp
  assert.strictEqual(giaTradottaNelQuiz({ it: 'pane' }, 'ge', quiz), true);
  // omonimi distinti: il frutto tradotto non toglie l'arbusto
  assert.strictEqual(giaTradottaNelQuiz({ it: 'corbezzolo (arbusto)' }, 'sp', quiz), false);
  assert.strictEqual(giaTradottaNelQuiz({ it: 'gabbiano' }, 'sp', quiz), false);
  // vocabolario non caricato: si comporta come prima (nessuna parola tolta)
  assert.strictEqual(giaTradottaNelQuiz({ it: 'anno' }, 'sp', null), false);
});

test('guidata, dati reali: le candidate già tradotte nel quiz vengono riconosciute', () => {
  const { mappaPerIdVoce, giaTradottaNelQuiz } = ambienteGuidata();
  const voc = estraiArray(INDEX, /^\s*const VOCABOLARIO_DEFAULT = \[/m);
  const cand = estraiArray(DIAL, /^\s*const CANDIDATI = \[/m);
  const quiz = mappaPerIdVoce(voc);
  const anno = cand.find(e => e.it === 'anno');
  if (anno && !anno.sp) assert.strictEqual(giaTradottaNelQuiz(anno, 'sp', quiz), true, '"anno" deve risultare già tradotta in sp');
  const senzaSp = cand.filter(e => !e.sp);
  const tolte = senzaSp.filter(e => giaTradottaNelQuiz(e, 'sp', quiz));
  assert.ok(tolte.length > 100, `attese molte candidate già tradotte in sp, trovate ${tolte.length}`);
  assert.ok(tolte.length < senzaSp.length, 'non devono sparire tutte');
});

// ── Terza code review (2026-12-14) ──────────────────────────────────────────
function ambienteReview3() {
  const codice = ['idVoce', 'mappaPerIdVoce', 'giaTradottaNelQuiz', 'traduzioneNelQuiz', 'giaInContributi']
    .map(n => estraiFunzione(DIAL, n)).join('\n');
  const ctx = {};
  vm.runInNewContext(codice + '\nObject.assign(this, {mappaPerIdVoce, giaTradottaNelQuiz, traduzioneNelQuiz, giaInContributi});', ctx);
  return ctx;
}

test('review3 punto 1: voci doppie nel quiz, conta la traduzione in qualunque delle due', () => {
  const { mappaPerIdVoce, giaTradottaNelQuiz, traduzioneNelQuiz } = ambienteReview3();
  for (const quizVoci of [
    [{ it: 'cane', sp: 'can' }, { it: 'cane', en: 'dog' }],   // tradotta la prima
    [{ it: 'cane', en: 'dog' }, { it: 'Cane.', sp: 'can' }],  // tradotta l'ultima
  ]) {
    const m = mappaPerIdVoce(quizVoci);
    assert.strictEqual(giaTradottaNelQuiz({ it: 'cane' }, 'sp', m), true);
    assert.strictEqual(traduzioneNelQuiz({ it: 'cane' }, 'sp', m), 'can');
    assert.strictEqual(giaTradottaNelQuiz({ it: 'cane' }, 'mn', m), false);
    assert.strictEqual(traduzioneNelQuiz({ it: 'cane' }, 'mn', m), '');
  }
  assert.strictEqual(traduzioneNelQuiz({ it: 'cane' }, 'sp', null), '');
});

test('review3 punto 4: parola già tradotta nella guidata riconosciuta senza maiuscole/punto', () => {
  const { giaInContributi } = ambienteReview3();
  const contributi = { 'Pescecane.': 'pescecan', 'corbezzolo (frutto)': 'x' };
  assert.strictEqual(giaInContributi(contributi, 'pescecane'), true);
  assert.strictEqual(giaInContributi(contributi, 'Pescecane.'), true);
  assert.strictEqual(giaInContributi(contributi, 'corbezzolo (arbusto)'), false);
  assert.strictEqual(giaInContributi({}, 'pescecane'), false);
});
