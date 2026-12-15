// Correzioni dalla code review a posteriori di a8e87de (dialetti.html).
//
// 1. caricaVocQuiz: il limite di 15 s valeva anche per lo scaricamento del
//    corpo di index.html (~1,2 MB). Su rete lenta scattava a metà download e
//    il vocabolario vuoto restava in memoria fino al ricaricamento della
//    pagina (nessun nuovo tentativo). Ora: 15 s per la risposta, 90 s per lo
//    scaricamento; dopo un fallimento si riprova solo al cambio dialetto
//    (riprovaVocQuizSeFallito), non a ogni lettera della lista libera.
// 2. renderExtraWords: ridisegnava tutta la tabella a ogni parola della lista
//    libera (salto della pagina, perdita del cursore). Va ridisegnata solo se
//    cambiano i completamenti, che sono l'unica cosa da cui dipende.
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

const attendi = () => new Promise(r => setImmediate(r));

// Ambiente per caricaVocQuiz con timer finti: `scadi(ms)` simula il passare
// di ms millisecondi (scattano i limiti non più lunghi di ms).
function ambienteCarica(fetchFinto) {
  const timer = new Map();
  let prossimo = 1;
  const ctx = {
    ADMIN: false, adminIndexVoc: [], BLOCK_INDEX_RE: /x/,
    adminEstraiArray: t => JSON.parse(t),
    AbortController, console: { warn() {} },
    currentDialect: 'sp', guidedMode: true, conta: { guidata: 0, tabella: 0 },
    renderGuided() { ctx.conta.guidata++; }, renderTable() { ctx.conta.tabella++; },
    updateProgress() {}, updateStats() {},
    renderAddCheck() { ctx.conta.riquadro = (ctx.conta.riquadro || 0) + 1; },
    document: { getElementById: () => ({ value: 'casa' }), activeElement: null },
    mostraAddCheck(html) { ctx.riquadroTesto = html; },
    setTimeout: (fn, ms) => { const id = prossimo++; timer.set(id, { fn, ms }); return id; },
    clearTimeout: (id) => { timer.delete(id); },
    fetch: fetchFinto,
  };
  const codice = ['idVoce', 'mappaPerIdVoce', 'caricaVocQuiz', 'riprovaVocQuizSeFallito', 'caricaVocQuizListaLibera',
    'campoInUso', 'ridisegnaQuandoLibero', 'avvisaAttesaVocQuiz'].map(n => estraiFunzione(DIAL, n)).join('\n');
  vm.runInNewContext(`var mappaQuizPubblico = null, vocQuizPronto = false, vocQuizPubblico = null, vocQuizPromise = null, vocQuizFallito = false, vocQuizInCorso = false, ridisegnoInAttesa = false;
    const VOC_QUIZ_TIMEOUT_MS = 15000, VOC_QUIZ_CORPO_TIMEOUT_MS = 90000;\n${codice}
    this.stato = () => ({ mappa: mappaQuizPubblico, pronto: vocQuizPronto, fallito: vocQuizFallito, inCorso: vocQuizInCorso, inAttesa: ridisegnoInAttesa });
    this.ridisegnaQuandoLibero = ridisegnaQuandoLibero;
    this.avvisaAttesaVocQuiz = avvisaAttesaVocQuiz;
    this.caricaVocQuiz = caricaVocQuiz;
    this.riprovaVocQuizSeFallito = riprovaVocQuizSeFallito;
    this.caricaVocQuizListaLibera = caricaVocQuizListaLibera;`, ctx);
  ctx.scadi = (ms) => {
    for (const [id, t] of [...timer]) if (t.ms <= ms) { timer.delete(id); t.fn(); }
  };
  return ctx;
}

test('review4 punto 1: il limite di tempo non interrompe lo scaricamento già iniziato', async () => {
  let finisciCorpo;
  const ctx = ambienteCarica((url, opt) => Promise.resolve({
    ok: true,
    text: () => new Promise((res, rej) => {
      opt.signal.addEventListener('abort', () => rej(new Error('aborted')));
      finisciCorpo = () => res(JSON.stringify([{ it: 'casa', sp: 'ca' }]));
    }),
  }));
  const p = ctx.caricaVocQuiz();
  await attendi();          // il server ha risposto, il corpo sta arrivando
  ctx.scadi(15000);         // passano 15 s durante lo scaricamento
  finisciCorpo();
  await p;
  const { mappa, pronto } = ctx.stato();
  assert.strictEqual(pronto, true);
  assert.ok(mappa.get('casa'), 'il vocabolario scaricato lentamente deve arrivare');
});

test('review4 punto 1: senza risposta del server il limite scatta (niente "Carico" infinito)', async () => {
  const ctx = ambienteCarica((url, opt) => new Promise((res, rej) => {
    opt.signal.addEventListener('abort', () => rej(new Error('aborted')));
  }));
  const p = ctx.caricaVocQuiz();
  ctx.scadi(15000);
  await p;
  assert.strictEqual(ctx.stato().pronto, true);
  assert.strictEqual(ctx.stato().fallito, true);
});

test('review4 punto 1: scaricamento bloccato dopo la risposta: scatta il limite lungo', async () => {
  const ctx = ambienteCarica((url, opt) => Promise.resolve({
    ok: true,
    text: () => new Promise((res, rej) => {
      opt.signal.addEventListener('abort', () => rej(new Error('aborted')));
    }),
  }));
  const p = ctx.caricaVocQuiz();
  await attendi();
  ctx.scadi(15000);
  await attendi();
  assert.strictEqual(ctx.stato().pronto, false, '15 s non bastano a interrompere lo scaricamento');
  ctx.scadi(90000);
  await p;
  assert.strictEqual(ctx.stato().pronto, true);
  assert.strictEqual(ctx.stato().fallito, true);
});

test('review4 punto 1: dopo un fallimento si riprova solo su richiesta (cambio dialetto)', async () => {
  let chiamate = 0;
  const ctx = ambienteCarica(() => {
    chiamate++;
    if (chiamate === 1) return Promise.reject(new Error('rete giù'));
    return Promise.resolve({ ok: true, text: () => Promise.resolve(JSON.stringify([{ it: 'casa', sp: 'ca' }])) });
  });
  await ctx.caricaVocQuiz();
  assert.strictEqual(ctx.stato().pronto, true);
  await ctx.caricaVocQuiz();               // lista libera mentre si scrive
  assert.strictEqual(chiamate, 1, 'niente nuovo scaricamento a ogni lettera');
  assert.strictEqual(ctx.riprovaVocQuizSeFallito(), true);  // cambio dialetto
  assert.strictEqual(ctx.riprovaVocQuizSeFallito(), false, 'un tentativo alla volta');
  await ctx.caricaVocQuiz();
  assert.strictEqual(chiamate, 2, 'deve rifare la richiesta');
  assert.ok(ctx.stato().mappa.get('casa'));
  assert.strictEqual(ctx.riprovaVocQuizSeFallito(), false, 'riuscito: niente altri tentativi');
  await ctx.caricaVocQuiz();
  assert.strictEqual(chiamate, 2);
});

// Ambiente per renderExtraWords con DOM finto e contatori dei ridisegni.
function ambienteExtra() {
  const ctx = {
    ADMIN: false, currentDialect: 'sp', guidedMode: false,
    document: { getElementById: () => ({ innerHTML: '' }) },
    escapeHtml: s => String(s),
    conta: { tabella: 0, guidata: 0 },
  };
  const codice = ['idVoce', 'renderExtraWords'].map(n => estraiFunzione(DIAL, n)).join('\n');
  vm.runInNewContext(`var extraWords = [];
    var chiaveCompletamenti = '';
    function renderTable() { conta.tabella++; }
    function renderGuided() { conta.guidata++; }
    ${codice}
    this.metti = l => { extraWords = l; };
    this.renderExtraWords = renderExtraWords;`, ctx);
  return ctx;
}

test('review4 punto 2: parola nuova o variante non ridisegna la tabella', () => {
  const ctx = ambienteExtra();
  ctx.metti([{ it: 'gabbiano', tr: 'x', tipo: 'nuova' }]);
  ctx.renderExtraWords();
  ctx.metti([{ it: 'gabbiano', tr: 'x', tipo: 'nuova' }, { it: 'casa', tr: 'y', tipo: 'variante' }]);
  ctx.renderExtraWords();
  assert.strictEqual(ctx.conta.tabella, 0);
});

test('review4 punto 2: aggiungere o togliere un completamento ridisegna una volta', () => {
  const ctx = ambienteExtra();
  ctx.metti([{ it: 'pane', tr: 'x', tipo: 'completa' }]);
  ctx.renderExtraWords();
  assert.strictEqual(ctx.conta.tabella, 1);
  ctx.metti([{ it: 'pane', tr: 'x', tipo: 'completa' }, { it: 'gabbiano', tr: 'y', tipo: 'nuova' }]);
  ctx.renderExtraWords();
  assert.strictEqual(ctx.conta.tabella, 1, 'i completamenti non sono cambiati');
  ctx.metti([]);
  ctx.renderExtraWords();
  assert.strictEqual(ctx.conta.tabella, 2);
});

test('review4 punto 2: con ridisegna=false (cambio dialetto) nessun ridisegno', () => {
  const ctx = ambienteExtra();
  ctx.metti([{ it: 'pane', tr: 'x', tipo: 'completa' }]);
  ctx.renderExtraWords();
  ctx.metti([]);
  ctx.renderExtraWords(false);
  assert.strictEqual(ctx.conta.tabella, 1);
  // e lo stato resta allineato: rimettere la lista vuota non ridisegna
  ctx.renderExtraWords();
  assert.strictEqual(ctx.conta.tabella, 1);
});

// Fetch che fallisce la prima volta e poi riesce, contando le richieste.
function fallisceUnaVolta() {
  const stato = { chiamate: 0 };
  stato.fetch = () => {
    stato.chiamate++;
    if (stato.chiamate === 1) return Promise.reject(new Error('rete giù'));
    return Promise.resolve({ ok: true, text: () => Promise.resolve(JSON.stringify([{ it: 'casa', sp: 'ca' }])) });
  };
  return stato;
}

test('review5: nuovo tentativo al cambio dialetto: la guidata torna su "Carico"', async () => {
  const f = fallisceUnaVolta();
  const ctx = ambienteCarica(f.fetch);
  await ctx.caricaVocQuiz();
  assert.strictEqual(ctx.riprovaVocQuizSeFallito(true), true);
  assert.strictEqual(ctx.stato().pronto, false, 'niente lista senza filtro durante il tentativo');
  assert.strictEqual(ctx.stato().mappa, null);
  await ctx.caricaVocQuiz();
  assert.strictEqual(ctx.stato().pronto, true);
  assert.ok(ctx.stato().mappa.get('casa'));
});

test('review5: lista libera senza cambio dialetto: un nuovo tentativo al clic, poi riquadro doppioni aggiornato', async () => {
  const f = fallisceUnaVolta();
  const ctx = ambienteCarica(f.fetch);
  await ctx.caricaVocQuiz();                 // primo caricamento: fallito
  ctx.document.activeElement = { tagName: 'INPUT' }; // la persona sta scrivendo
  ctx.caricaVocQuizListaLibera();            // clic sul campo
  assert.strictEqual(ctx.stato().inCorso, true, 'il cambio dialetto deve vedere lo scaricamento in corso');
  assert.strictEqual(ctx.stato().pronto, true, 'la guidata resta com\'è, niente salti');
  ctx.caricaVocQuizListaLibera();            // altro clic mentre scarica
  await ctx.caricaVocQuiz();                 // lettere scritte: stesso tentativo
  await attendi();
  assert.strictEqual(f.chiamate, 2, 'un solo nuovo scaricamento');
  assert.ok(ctx.stato().mappa.get('casa'));
  // review6: niente ridisegno di guidata/tabella mentre si scrive,
  // ma il riquadro dei doppioni sì (i suoi pulsanti erano senza il quiz)
  assert.strictEqual(ctx.conta.guidata, 0, 'la pagina non salta mentre si scrive');
  assert.strictEqual(ctx.conta.tabella, 0);
  assert.strictEqual(ctx.conta.riquadro, 1, 'riquadro doppioni ricalcolato col quiz');
  assert.strictEqual(ctx.stato().inCorso, false);
  assert.strictEqual(ctx.stato().inAttesa, true, 'ridisegno rimandato a quando non si scrive');
  // review7: il cursore esce dai campi → un solo ridisegno, col filtro del quiz
  ctx.document.activeElement = null;
  ctx.ridisegnaQuandoLibero();
  assert.strictEqual(ctx.conta.guidata, 1);
  assert.strictEqual(ctx.stato().inAttesa, false);
  ctx.caricaVocQuizListaLibera();            // riuscito: niente altro
  await attendi();
  assert.strictEqual(f.chiamate, 2);
  assert.strictEqual(ctx.conta.riquadro, 1);
  assert.strictEqual(ctx.conta.guidata, 1);
});

test('review7: in attesa del vocabolario il riquadro dice che sta controllando', async () => {
  let rispondi;
  const ctx = ambienteCarica(() => new Promise(r => { rispondi = r; }));
  ctx.riquadroTesto = '';
  ctx.avvisaAttesaVocQuiz();
  assert.strictEqual(ctx.riquadroTesto, '', 'nessuno scaricamento: nessun avviso');
  const p = ctx.caricaVocQuiz();
  ctx.avvisaAttesaVocQuiz();
  assert.match(ctx.riquadroTesto, /Controllo/);
  rispondi({ ok: true, text: () => Promise.resolve('[]') });
  await p;
  assert.strictEqual(ctx.stato().inCorso, false);
});
