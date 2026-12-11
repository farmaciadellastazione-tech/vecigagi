// Discutere ogni risposta con l'IA (richiesta di Dino, 2026-12-11): non solo
// quando si sbaglia, anche quando la risposta è giusta, per chiarire dubbi,
// chiedere regole o etimologia. Oltre a "🤖 Spiega" c'è "💬 Chiedi", che apre
// subito la casella delle domande senza aspettare la spiegazione.
//   eseguire con:  node --test
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const HTML = fs.readFileSync(ROOT + '/index.html', 'utf8');
const tra = (a, b, da = 0) => { const i = HTML.indexOf(a, da); if (i < 0) throw new Error(a); return HTML.slice(i, HTML.indexOf(b, i)); };

const QUIZ = tra('function SchermataQuiz(', '\n// ── Onboarding Splash');
const blocco = (inizio, fine) => { const i = QUIZ.indexOf(inizio); assert.ok(i >= 0, inizio); return QUIZ.slice(i, QUIZ.indexOf(fine, i)); };
const SPIEGA = tra('function SpiegaAI(', '\n// Scelta multipla');

test('la discussione con l\'IA c\'è anche dopo una risposta giusta', () => {
  const giusta = blocco('stato === "corretto" && /*#__PURE__*/', 'stato === "sbagliato" && /*#__PURE__*/');
  assert.match(giusta, /createElement\(SpiegaAI, \{[^}]*esito: "giusta"/);
  // senza chiave anche qui "(configura IA)" deve aprire le Impostazioni
  assert.match(giusta, /createElement\(ContestoConfiguraIA\.Provider, \{\s*value: onConfiguraIA\s*\}/);
});

test('dopo una risposta sbagliata resta, con esito "sbagliata"', () => {
  const sbagliata = QUIZ.slice(QUIZ.indexOf('stato === "sbagliato" && /*#__PURE__*/'));
  assert.match(sbagliata, /createElement\(SpiegaAI, \{[^}]*esito: "sbagliata"/);
});

test('"💬 Chiedi" apre le domande senza passare dalla spiegazione', () => {
  assert.match(SPIEGA, /setStato\("domande"\)/);
  assert.match(SPIEGA, /\\uD83D\\uDCAC Chiedi|💬 Chiedi/);
  // la spiegazione si mostra (e va nel prompt) solo se è stata chiesta
  assert.match(SPIEGA, /const conSpiegazione = \(stato === "risposta" \|\| stato === "traduzione"\) && testo;/);
  assert.match(SPIEGA, /conSpiegazione \? `\\n\\nSpiegazione già data:/);
  // carta nuova: niente spiegazione vecchia
  assert.match(SPIEGA, /setTesto\(""\);\s*setDomande\(\[\]\);/);
});

test('istruzioni per le domande: giusta o sbagliata, regole ed etimologia', () => {
  const chiedi = tra('  async function chiedi()', '  function chiudi()');
  assert.match(chiedi, /esito === "giusta" \? "answered a quiz question correctly" : "just got a quiz question wrong"/);
  assert.match(chiedi, /etymology/);
  assert.match(chiedi, /well-established/);
});

// Revisione del 2026-12-11: nei dialetti l'avvertenza mancava se si premeva
// solo "🤖 Spiega" (compariva solo dopo una domanda), e ora capita anche dopo
// una risposta giusta.
test('dialetti: avvertenza anche con la sola spiegazione', () => {
  assert.match(SPIEGA, /dialetto && \(conSpiegazione \|\| domande\.length > 0\) && /);
  assert.doesNotMatch(SPIEGA, /dialetto && domande\.length > 0 && /);
});

// Revisione del 2026-12-11: con "💬 Chiedi" dopo un errore l'IA non sapeva
// cosa aveva scritto lo studente ("perché la mia risposta è sbagliata?").
test('dopo un errore l\'IA riceve la risposta dello studente', () => {
  const sbagliata = QUIZ.slice(QUIZ.indexOf('stato === "sbagliato" && /*#__PURE__*/'));
  assert.match(sbagliata, /createElement\(SpiegaAI, \{[^}]*risposta: input[^}]*esito: "sbagliata"/);
  const chiedi = tra('  async function chiedi()', '  function chiudi()');
  assert.match(chiedi, /esito === "sbagliata" && risposta\?\.trim\(\) \? `\\nRisposta dello studente: "\$\{risposta\.trim\(\)\}"\.` : ""/);
});
