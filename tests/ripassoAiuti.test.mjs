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
  'Object.assign(globalThis, { confrontaRipasso, paroleSparseRipasso, fraseConBuchiRipasso, passiAiutinoRipasso });',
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

// Aiutino (scelta di Dino 2026-12-17): la frase aiutata non conta.
const j = x => JSON.parse(JSON.stringify(x));
const rndDa = seq => { let i = 0; return () => seq[i++ % seq.length]; };
const ordinate = a => [...a].sort();

test('aiutino: parole del riferimento in ordine sparso, senza punteggiatura', () => {
  const p = ctx.paroleSparseRipasso('Ești doar un începător.', rndDa([0.1, 0.7, 0.3]));
  assert.deepStrictEqual(ordinate(p), ordinate(['Ești', 'doar', 'un', 'începător']));
  // apostrofi e trattini dentro la parola restano
  assert.deepStrictEqual(ordinate(ctx.paroleSparseRipasso("L'avi diu: és d'hora!", Math.random)), ordinate(["L'avi", 'diu', 'és', "d'hora"]));
});

test('aiutino: le parole sparse non sono mai nell\'ordine giusto (sarebbe la soluzione)', () => {
  // generatore che lascerebbe l'ordine com'è
  for (let k = 0; k < 20; k++) {
    const p = ctx.paroleSparseRipasso('uno due tre quattro', () => 0.999999);
    assert.notDeepStrictEqual([...p], ['uno', 'due', 'tre', 'quattro']);
  }
  assert.deepStrictEqual([...ctx.paroleSparseRipasso('Salut!', Math.random)], ['Salut']);
  assert.deepStrictEqual([...ctx.paroleSparseRipasso('', Math.random)], []);
});

test('aiutino: frase con i buchi, resta la prima lettera di ogni parola', () => {
  assert.equal(ctx.fraseConBuchiRipasso('He is just a greenhorn.'), 'H_ i_ j___ a g________.');
  assert.equal(ctx.fraseConBuchiRipasso("L'acqua è fresca!"), "L'a____ è f_____!");
  assert.equal(ctx.fraseConBuchiRipasso('Am 3 pisici'), 'A_ 3 p_____');
  assert.equal(ctx.fraseConBuchiRipasso('Ещё раз'), 'Е__ р__');
});

test('aiutino: due passi nella traduzione, uno solo nel dettato e a voce', () => {
  assert.equal(ctx.passiAiutinoRipasso({ modo: 'traduzione' }), 2);
  assert.equal(ctx.passiAiutinoRipasso({ modo: 'dettato' }), 1);
  assert.equal(ctx.passiAiutinoRipasso({ modo: 'voce' }), 1);
});

test('schermata: con l\'aiutino niente statistiche, punteggio né "rifatte"; riepilogo a parte', () => {
  const S = tra('function SchermataRipassoFrasi(', '\n// ── Aiuto Frase libera');
  assert.match(S, /const aiutata = !!aiuto;\s*if \(aiutata\) \{\s*if \(primoTentativoRipasso\(item\)\) setAiutate\(n => n \+ 1\);\s*\} else if \(!primoTentativoRipasso\(item\)\)/);
  // a ogni frase nuova e a ogni sessione l'aiutino riparte da zero
  assert.equal((S.match(/setAiuto\(null\);/g) || []).length, 2);
  assert.match(S, /setAiutate\(0\);/);
  assert.match(S, /aiutate > 0 && /);
  assert.match(S, /esito\.aiutata && /);
});

// Spiega / Chiedi sulle frasi (Dino 2026-12-17): sempre, giusta o sbagliata.
vm.runInContext(tra('// ── Spiega e Chiedi sulle frasi del ripasso', '\nfunction SpiegaAI(') + '\nObject.assign(globalThis, { contestoFraseIA, promptSpiegaFrase, cartaSpiegaRipasso });', ctx);

test('spiega frase: contesto con la frase e, nella traduzione, il riferimento', () => {
  assert.equal(ctx.contestoFraseIA({ frase: 'Ești doar un începător', nomeDa: 'Rumeno' }), 'Sentence (Rumeno): "Ești doar un începător"');
  const c = ctx.contestoFraseIA({ frase: 'È solo un pivello', nomeDa: 'Italiano', rif: 'Ești doar un începător', nomeA: 'Rumeno' });
  assert.match(c, /Sentence \(Italiano\): "È solo un pivello"/);
  assert.match(c, /Reference translation \(Rumeno\): "Ești doar un începător"/);
});

test('spiega frase: spiega la frase intera, e l\'errore solo se sbagliata', () => {
  const base = { frase: 'He is just a greenhorn', nomeDa: 'Inglese', nomeRisposta: 'Inglese', regolaDialetto: '', dialetto: false };
  const g = ctx.promptSpiegaFrase({ ...base, risposta: 'He is just a greenhorn', sbagliata: false });
  assert.match(g.system, /Respond ONLY in Inglese/);
  assert.match(g.user, /He is just a greenhorn/);
  assert.doesNotMatch(g.user, /Student's answer/);
  const s = ctx.promptSpiegaFrase({ ...base, risposta: 'He is just a grenhorn', sbagliata: true });
  assert.match(s.user, /Student's answer: "He is just a grenhorn"/);
  assert.match(s.user, /what is wrong/);
});

test('spiega frase: nei dialetti niente frasi inventate, si spiega in italiano', () => {
  const p = ctx.promptSpiegaFrase({ frase: 'a lè bèla', nomeDa: 'Spezzino', nomeRisposta: 'Italiano', regolaDialetto: ' NEVER write sentences in Spezzino.', dialetto: true, sbagliata: false });
  assert.match(p.system, /Respond ONLY in Italiano/);
  assert.match(p.system, /NEVER write sentences in Spezzino/);
  assert.match(p.user, /without example sentences in the dialect/);
});

test('spiega frase: la "carta" del ripasso (traduzione e dettato)', () => {
  const tr = j(ctx.cartaSpiegaRipasso({ chiave: 'it|x', cod: 'it', testo: 'È solo un pivello', modo: 'traduzione', a: 'ro', rif: 'Ești doar un începător' }, 4));
  assert.deepStrictEqual(tr, { tipo: 'frase', key: 'it|x#4', da: 'it', a: 'ro', entry: { it: 'È solo un pivello', ro: 'Ești doar un începător' } });
  const de = j(ctx.cartaSpiegaRipasso({ chiave: 'en|y', cod: 'en', testo: 'He is just a greenhorn', modo: 'dettato', a: null }, 1));
  assert.deepStrictEqual(de, { tipo: 'frase', key: 'en|y#1', da: 'en', a: 'en', entry: { en: 'He is just a greenhorn' } });
  assert.equal(ctx.cartaSpiegaRipasso(undefined, 0), null);
});

test('schermata: Spiega/Chiedi dopo ogni risposta, con "configura IA" del ripasso', () => {
  const S = tra('function SchermataRipassoFrasi(', '\n// ── Aiuto Frase libera');
  assert.match(S, /const cartaSpiega = useMemo\(\(\) => cartaSpiegaRipasso\(item, i\), \[item, i\]\);/);
  // nessuna condizione sull'esito: compare sempre
  assert.match(S, /"Non sono riuscito a controllare: questa frase non conta\."\)\), \/\*#__PURE__\*\/React\.createElement\(ContestoConfiguraIA\.Provider, \{\s*value: onConfiguraIA/);
  assert.match(S, /React\.createElement\(SpiegaAI, \{\s*carta: cartaSpiega,/);
  const A = tra('function SpiegaAI(', '\n// Scelta multipla, progressione');
  assert.match(A, /const frase = carta\.tipo === "frase";/);
  assert.match(A, /if \(frase\) \{\s*const p = promptSpiegaFrase\(/);
  assert.match(A, /frase \? contestoFraseIA\(/);
});
