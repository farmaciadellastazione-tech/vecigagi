// "🤖 Era giusta?" in Ascolta e scrivi (richiesta di Dino, 2026-12-11): si sente
// la parola in una lingua e la si traduce nell'altra, quindi un sinonimo può
// essere giusto. Era escluso perché si pensava che lì si trascrivesse (è il
// Dettato, che resta escluso).
//   eseguire con:  node --test
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const HTML = fs.readFileSync(ROOT + '/index.html', 'utf8');
const tra = (a, b, da = 0) => { const i = HTML.indexOf(a, da); if (i < 0) throw new Error(a); return HTML.slice(i, HTML.indexOf(b, i)); };

test('Ascolta tra le modalità di "Era giusta?", il Dettato no', () => {
  const m = HTML.match(/const MODALITA_ERA_GIUSTA = (\[[^\]]*\]);/);
  assert.ok(m);
  const modalita = JSON.parse(m[1]);
  assert.ok(modalita.includes('ascolto'));
  assert.ok(!modalita.includes('dettato'));
});

test('in Ascolta la schermata d\'errore monta il pulsante con la modalità', () => {
  const QUIZ = tra('function SchermataQuiz(', '\n// ── Onboarding Splash');
  const sbagliata = QUIZ.slice(QUIZ.indexOf('stato === "sbagliato" && /*#__PURE__*/'));
  // la schermata d'errore è la stessa per Ascolta (riproveremo)
  assert.match(sbagliata, /modalita === "ascolto"/);
  assert.match(sbagliata, /createElement\(EraGiusta, \{[^}]*modalita: modalita/);
});

test('il commento sulle modalità non dice più che Ascolta è escluso', () => {
  const M = HTML.slice(HTML.indexOf('const MODALITA_ERA_GIUSTA') - 500, HTML.indexOf('const MODALITA_ERA_GIUSTA'));
  assert.doesNotMatch(M, /No dettato\/ascolto/);
  assert.match(M, /Ascolta/);
});
