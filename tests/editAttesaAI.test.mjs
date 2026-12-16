// edit.html conRetryAI: lettura dell'attesa suggerita dal provider (2026-12-16).
// Stesso bug corretto in dialetti.html: "try again in 260ms" era letto come
// 260 minuti (falso limite giornaliero); Gemini ("retry in 34s", PerDay,
// retryDelay) non era riconosciuto.
//   eseguire con:  node --test
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const EDIT = fs.readFileSync(ROOT + '/edit.html', 'utf8').replace(/\r\n/g, '\n');

function estraiFunzione(nome) {
  let start = EDIT.indexOf('async function ' + nome + '(');
  if (start === -1) start = EDIT.indexOf('function ' + nome + '(');
  assert.ok(start >= 0, `funzione ${nome} non trovata in edit.html`);
  return EDIT.slice(start, EDIT.indexOf('\n}', start) + 2);
}

function ambiente(provider = 'groq') {
  const attese = [];
  const ctx = { setTimeout: (fn, ms) => { attese.push(ms); fn(); }, aiConfig: { provider, key: 'k' } };
  vm.createContext(ctx);
  vm.runInContext(estraiFunzione('conRetryAI'), ctx);
  return { ctx, attese };
}

async function unoPoiOk(ctx, msg) {
  let n = 0;
  ctx.fn = async () => { if (++n < 2) throw new Error(msg); return 'ok'; };
  return vm.runInContext('conRetryAI(fn)', ctx);
}

test('"try again in 260ms" = meno di un secondo, non 260 minuti', async () => {
  const { ctx, attese } = ambiente();
  assert.strictEqual(await unoPoiOk(ctx, 'Groq HTTP 429: Rate limit (TPM). Please try again in 260ms.'), 'ok');
  assert.deepStrictEqual(attese, [760]);
});

test('"try again in 1m2.5s" resta 62,5 s', async () => {
  const { ctx, attese } = ambiente();
  assert.strictEqual(await unoPoiOk(ctx, 'Groq HTTP 429: Please try again in 1m2.5s.'), 'ok');
  assert.deepStrictEqual(attese, [63000]);
});

test('Gemini al minuto: "retry in 12.2s" rispettato', async () => {
  const { ctx, attese } = ambiente('gemini');
  assert.strictEqual(await unoPoiOk(ctx, 'Gemini HTTP 429: {"error":{"message":"Quota exceeded for GenerateRequestsPerMinutePerProjectPerModel-FreeTier. Please retry in 12.2s."}}'), 'ok');
  assert.deepStrictEqual(attese, [12700]);
});

test('Gemini giornaliero (PerDay, retryDelay): nessun ritentativo, errore marcato', async () => {
  const { ctx, attese } = ambiente('gemini');
  let n = 0;
  ctx.fn = async () => { n++; throw new Error('Gemini HTTP 429: {"error":{"code":429,"details":[{"violations":[{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}]},{"retryDelay":"34s"}]}}'); };
  await assert.rejects(vm.runInContext('conRetryAI(fn)', ctx), e => e.limiteGiornaliero === true && /34s/.test(e.message));
  assert.strictEqual(n, 1);
  assert.deepStrictEqual(attese, []);
});
