// Risposta vocale e "Giusta, ma in…" (richiesta di Dino, 2026-12-21): il
// riquadro c'era solo nelle risposte scritte, così in Risposta vocale una
// parola di un'altra lingua confermata dalla casella svuotava la casella senza
// dire nulla. Ora lo stesso riquadro (con "🤖 Era giusta?") vale per tutte e due.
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

test('un solo riquadro, definito una volta', () => {
  assert.match(QUIZ, /const riquadroLinguaSbagliata = linguaSbagliata && \/\*#__PURE__\*\/React\.createElement\("div"/);
  assert.strictEqual((QUIZ.match(/t\.linguasbagliata/g) || []).length, 1, 'il testo del riquadro non è duplicato');
  assert.strictEqual((QUIZ.match(/risposta: rispostaAltraLingua/g) || []).length, 1);
});

test('mostrato nelle risposte scritte e in Risposta vocale', () => {
  const scritte = tra('stato === "domanda" && (modalitaEffettiva === "quiz"', 'React.createElement("input"', HTML.indexOf('function SchermataQuiz('));
  assert.match(scritte, /\briquadroLinguaSbagliata\b/);
  const voce = tra('stato === "domanda" && modalitaEffettiva === "voce"', 'React.createElement("input"', HTML.indexOf('function SchermataQuiz('));
  assert.match(voce, /\briquadroLinguaSbagliata\b/);
});

// Dalla code-review: riprovando col microfono dopo il riquadro, "🎤 Ho capito"
// deve tornare a vedersi. Confermare dalla casella azzera "Ho capito" (così
// compare il riquadro); un nuovo risultato del microfono ha la precedenza.
test('in Risposta vocale: "Ho capito" del nuovo tentativo prima del riquadro vecchio', () => {
  const voce = tra('stato === "domanda" && modalitaEffettiva === "voce"', '\\u23ED Salta', HTML.indexOf('function SchermataQuiz('));
  assert.match(voce, /percepito !== null \? [\s\S]*: linguaSbagliata \? riquadroLinguaSbagliata : /);
  // Invio e Conferma della casella azzerano "Ho capito" prima di verificare
  assert.strictEqual((voce.match(/setPercepito\(null\);\s*onVerifica\(input\)/g) || []).length, 2);
});
