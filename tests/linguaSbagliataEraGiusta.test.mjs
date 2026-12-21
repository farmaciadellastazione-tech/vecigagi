// "Era giusta?" anche quando la risposta coincide con un'altra lingua
// (richiesta di Dino, 2026-12-21): l'avviso "Giusta, ma in…" resta, ma la
// parola può essere giusta anche nella lingua richiesta (es. "casa" in
// spagnolo e in portoghese). Il riquadro offre il pulsante: se l'IA accetta,
// il sinonimo è salvato e la risposta si riverifica (conta giusta); se no si
// riprova come prima, senza penalità.
//   eseguire con:  node --test
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const HTML = fs.readFileSync(ROOT + '/index.html', 'utf8');
const tra = (a, b, da = 0) => { const i = HTML.indexOf(a, da); if (i < 0) throw new Error(a); return HTML.slice(i, HTML.indexOf(b, i)); };

test('verificaRisposta conserva la risposta data in un\'altra lingua', () => {
  const v = tra('  function verificaRisposta(', '  function nonLoSo()');
  const i = v.indexOf('setLinguaSbagliata(altra)');
  assert.ok(i > 0);
  const blocco = v.slice(i, v.indexOf('return;', i));
  assert.match(blocco, /setRispostaAltraLingua\(risposta\)/);
});

test('il riquadro della lingua sbagliata monta EraGiusta con quella risposta', () => {
  const QUIZ = tra('function SchermataQuiz(', '\n// ── Onboarding Splash');
  const i = QUIZ.indexOf('linguaSbagliata && /*#__PURE__*/React.createElement("div"');
  assert.ok(i > 0);
  const riquadro = QUIZ.slice(i, QUIZ.indexOf('React.createElement("input"', i));
  assert.match(riquadro, /createElement\(EraGiusta, \{[^}]*risposta: rispostaAltraLingua/);
  assert.match(riquadro, /createElement\(EraGiusta, \{[^}]*modalita: modalita/);
  // accettata: si riverifica la stessa risposta (ora è un sinonimo salvato)
  assert.match(riquadro, /onAccettata: g => onVerifica\(g\.risposta\)/);
  // i pulsanti "(configura IA)" funzionano anche qui
  assert.match(riquadro, /ContestoConfiguraIA\.Provider/);
});

test('App passa la risposta a SchermataQuiz', () => {
  assert.match(HTML, /const \[rispostaAltraLingua, setRispostaAltraLingua\] = useState\(""\)/);
  assert.match(HTML, /rispostaAltraLingua: rispostaAltraLingua,/);
  assert.match(tra('function SchermataQuiz(', ') {'), /\brispostaAltraLingua,/);
});
