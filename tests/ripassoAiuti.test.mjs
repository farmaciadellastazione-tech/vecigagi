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
let memoria = {};
const ctx = vm.createContext({
  localStorage: { getItem: k => (k in memoria ? memoria[k] : null), setItem: (k, v) => { memoria[k] = String(v); }, removeItem: k => { delete memoria[k]; } },
  DIALETTI_TTS_ITA: ['mn', 'sp', 'ge', 'cr'],
  SK_CONVERSAZIONI: 'qml_v1_conversazioni',
});
ctx.globalThis = ctx;
vm.runInContext(fs.readFileSync(ROOT + '/vocab.js', 'utf8'), ctx);
vm.runInContext(tra('const NUMERI_PAROLE = {', '\nfunction convertiNumeri(') + '\n' + tra('function convertiNumeri(', '\n}') + '\n}\nglobalThis.convertiNumeri = convertiNumeri;', ctx);
vm.runInContext([
  tra('// ── Archivio frasi da ripassare', '\n// ── Aiuto Frase libera'),
  'Object.assign(globalThis, { confrontaRipasso, paroleSparseRipasso, fraseConBuchiRipasso, passiAiutinoRipasso, caricaStatsRipasso, registraEsitoRipasso, codaDopoEsitoRipasso, correggiEsitoRipasso, togliRipetizioneRipasso, eraGiustaRipassoDisponibile, promptEraGiustaRipasso, estraiGiudizioRipasso });',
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
  assert.equal(ctx.passiAiutinoRipasso({ modo: 'traduzione', rif: 'Ești doar un începător' }), 2);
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
  assert.match(c, /Sentence to translate \(Italiano\): "È solo un pivello"/);
  assert.match(c, /Correct translation \(Rumeno\): "Ești doar un începător"/);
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
  assert.match(S, /const cartaSpiega = useMemo\(\(\) => cartaSpiegaRipasso\(item, i, !!esito\?\.accettata\)/);
  // nessuna condizione sull'esito: compare sempre
  assert.match(S, /"🤖 Era giusta\?"\)\)\), \/\*#__PURE__\*\/React\.createElement\(ContestoConfiguraIA\.Provider, \{\s*value: onConfiguraIA/);
  assert.match(S, /React\.createElement\(SpiegaAI, \{\s*carta: cartaSpiega,/);
  const A = tra('function SpiegaAI(', '\n// Scelta multipla, progressione');
  assert.match(A, /const frase = carta\.tipo === "frase";/);
  assert.match(A, /if \(frase\) \{\s*const p = promptSpiegaFrase\(/);
  assert.match(A, /frase \? contestoFraseIA\(/);
});

// "Era giusta?" (Dino 2026-12-17): traduzione e dettato, non nel dettato dialettale.
test('era giusta: solo su una frase sbagliata, non nel dettato o a voce dei dialetti', () => {
  const no = { giusta: false };
  assert.equal(ctx.eraGiustaRipassoDisponibile({ modo: 'traduzione', cod: 'it', a: 'ro' }, no), true);
  assert.equal(ctx.eraGiustaRipassoDisponibile({ modo: 'traduzione', cod: 'sp', a: 'it' }, no), true);
  assert.equal(ctx.eraGiustaRipassoDisponibile({ modo: 'dettato', cod: 'en' }, no), true);
  assert.equal(ctx.eraGiustaRipassoDisponibile({ modo: 'voce', cod: 'en' }, no), true);
  assert.equal(ctx.eraGiustaRipassoDisponibile({ modo: 'dettato', cod: 'sp' }, no), false);
  assert.equal(ctx.eraGiustaRipassoDisponibile({ modo: 'voce', cod: 'mn' }, no), false);
  assert.equal(ctx.eraGiustaRipassoDisponibile({ modo: 'dettato', cod: 'en' }, { giusta: true }), false);
  assert.equal(ctx.eraGiustaRipassoDisponibile({ modo: 'dettato', cod: 'en' }, { giusta: null }), false);
  assert.equal(ctx.eraGiustaRipassoDisponibile(undefined, no), false);
});

test('era giusta: accettata, l\'errore registrato diventa una risposta giusta', () => {
  memoria = {};
  ctx.registraEsitoRipasso('en|x', true);
  ctx.registraEsitoRipasso('en|x', false);
  ctx.correggiEsitoRipasso('en|x');
  const st = j(ctx.caricaStatsRipasso())['en|x'];
  assert.equal(st.g, 2);
  assert.equal(st.s, 0);
  // mai sotto zero
  memoria = {};
  ctx.correggiEsitoRipasso('en|y');
  assert.equal(j(ctx.caricaStatsRipasso())['en|y'].s, 0);
});

test('era giusta: accettata, la ripetizione in coda si toglie (solo quella)', () => {
  const A = { chiave: 'en|a' }, B = { chiave: 'en|b' };
  const dopo = ctx.codaDopoEsitoRipasso([A, B], 0, false);
  assert.equal(dopo.length, 3);
  assert.deepStrictEqual(j(ctx.togliRipetizioneRipasso(dopo, 0)), [A, B]);
  // seconda ripetizione: si toglie la terza volta, non le altre
  const l = [A, B, { ...A, tentativo: 2 }, { ...A, tentativo: 3 }];
  assert.deepStrictEqual(j(ctx.togliRipetizioneRipasso(l, 2)), [A, B, { ...A, tentativo: 2 }]);
  // ultimo tentativo: nessuna ripetizione, niente da togliere
  assert.deepStrictEqual(j(ctx.togliRipetizioneRipasso([{ ...A, tentativo: 3 }], 0)), [{ ...A, tentativo: 3 }]);
});

test('era giusta: istruzioni all\'IA per traduzione e dettato', () => {
  const t = ctx.promptEraGiustaRipasso({ modo: 'traduzione', nomeDa: 'Italiano', nomeA: 'Rumeno', testo: 'È solo un pivello' }, 'E doar un începător', 'Ești doar un începător');
  assert.match(t.system, /da Italiano a Rumeno/);
  assert.match(t.system, /sinonimi/);
  assert.match(t.system, /"correct": boolean/);
  assert.match(t.user, /È solo un pivello/);
  assert.match(t.user, /Ești doar un începător/);
  assert.match(t.user, /E doar un începător/);
  const d = ctx.promptEraGiustaRipasso({ modo: 'dettato', nomeDa: 'Inglese', testo: 'I am 3' }, 'I am three', 'I am 3');
  assert.match(d.system, /Dettato in Inglese/);
  assert.match(d.system, /stessa frase scritta in un altro modo/);
  assert.match(d.user, /Frase letta: "I am 3"/);
  assert.match(d.user, /Scritta dallo studente: "I am three"/);
  assert.deepStrictEqual(j(ctx.estraiGiudizioRipasso('{"correct": true, "note": "va bene"}')), { correct: true, correction: '', note: 'va bene' });
});

test('schermata: "Era giusta?" corregge esito, punteggio e coda; Avanti ignora una risposta in ritardo', () => {
  const S = tra('function SchermataRipassoFrasi(', '\n// ── Aiuto Frase libera');
  assert.match(S, /eraGiustaRipassoDisponibile\(item, esito\) && /);
  assert.match(S, /if \(n !== richiesta\.current\) return;\s*if \(g\.correct !== true\)/);
  assert.match(S, /if \(!esito\.aiutata\) \{\s*if \(primoTentativoRipasso\(item\)\) \{\s*correggiEsitoRipasso\(item\.chiave\);\s*setPunti\(p => p \+ 1\);\s*\} else setRifatte\(r => r \+ 1\);\s*\}/);
  assert.match(S, /setItems\(l => togliRipetizioneRipasso\(l, i\)\);/);
  assert.match(S, /setAppello\(\{ stato: "idle", nota: "" \}\);\s*\/\/ Un "Era giusta\?" ancora in attesa non vale per la frase dopo\s*richiesta\.current\+\+;/);
  assert.match(S, /🤖 Era giusta\? \(configura IA\)/);
});

// Code review 2026-12-17
test('review: aiutino senza spazi (cinese, giapponese) e con una parola sola', () => {
  assert.deepStrictEqual(ordinate(ctx.paroleSparseRipasso('我爱你。', Math.random)), ordinate(['我', '爱', '你']));
  assert.notDeepStrictEqual([...ctx.paroleSparseRipasso('我爱你。', () => 0.999999)], ['我', '爱', '你']);
  assert.deepStrictEqual(ordinate(ctx.paroleSparseRipasso('私は猫が好き', Math.random)).length, 6);
  // una parola sola: il disordine sarebbe la soluzione, si va ai buchi
  assert.equal(ctx.passiAiutinoRipasso({ modo: 'traduzione', rif: 'Salut!' }), 1);
  assert.equal(ctx.passiAiutinoRipasso({ modo: 'traduzione', rif: '' }), 1);
  assert.equal(ctx.passiAiutinoRipasso({ modo: 'traduzione', rif: '我爱你' }), 2);
});

test('review: Spiega nella traduzione spiega la traduzione, non la frase di partenza', () => {
  const p = ctx.promptSpiegaFrase({ frase: 'È solo un pivello', nomeDa: 'Italiano', rif: 'Ești doar un începător', nomeA: 'Rumeno', nomeRisposta: 'Rumeno', regolaDialetto: '', dialetto: false, sbagliata: false });
  assert.match(p.user, /Explain the Rumeno translation/);
  const d = ctx.promptSpiegaFrase({ frase: 'He is just a greenhorn', nomeDa: 'Inglese', nomeRisposta: 'Inglese', regolaDialetto: '', dialetto: false, sbagliata: false });
  assert.doesNotMatch(d.user, /translation/);
});

test('review: dopo "Era giusta?" accettata Spiega riparte (carta nuova)', () => {
  const it = { chiave: 'en|y', cod: 'en', testo: 'x', modo: 'dettato' };
  assert.notEqual(ctx.cartaSpiegaRipasso(it, 1, true).key, ctx.cartaSpiegaRipasso(it, 1, false).key);
});

test('review: schermata, aiutino a voce senza tastiera; 🤔 non passa per giusta a Spiega', () => {
  const S = tra('function SchermataRipassoFrasi(', '\n// ── Aiuto Frase libera');
  assert.match(S, /if \(item\.modo !== "voce"\) rispostaRef\.current\?\.focus\(\);/);
  assert.match(S, /esito: esito\.giusta === true \? "giusta" : "sbagliata",/);
  assert.match(S, /cartaSpiegaRipasso\(item, i, !!esito\?\.accettata\), \[item, i, esito\?\.accettata\]/);
});
