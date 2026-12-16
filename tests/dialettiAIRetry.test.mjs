// IA in dialetti.html durante la promozione (bug 2026-12-16, Dino: "dopo un
// po' che lavora si blocca", sulla verifica delle traduzioni en/fr/es/de/pt).
//
// Prima: gruppi da 15 parole uno dopo l'altro senza pausa e senza nuovi
// tentativi; al limite al minuto di Groq gratuito ogni gruppo falliva con
// "Groq HTTP 429" (senza dire quanto attendere) e la verifica si fermava.
// Dopo: stessi ritentativi di edit.html (attesa suggerita dal provider,
// stop al limite giornaliero), pausa tra i gruppi con Groq, testo
// dell'errore del provider, ragionamento ridotto (Groq low, Gemini 0).
//   eseguire con:  node --test
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const DIAL = fs.readFileSync(ROOT + '/dialetti.html', 'utf8').replace(/\r\n/g, '\n');

function estraiFunzione(nome) {
  let start = DIAL.indexOf('async function ' + nome + '(');
  if (start === -1) start = DIAL.indexOf('function ' + nome + '(');
  assert.ok(start >= 0, `funzione ${nome} non trovata in dialetti.html`);
  const chiusura = DIAL.indexOf('\n}', start);
  return DIAL.slice(start, chiusura + 2);
}

const MSG_TPD = 'Groq HTTP 429: {"error":{"message":"Rate limit reached for model `openai/gpt-oss-20b` on tokens per day (TPD): Limit 200000, Used 199654, Requested 734. Please try again in 2m50.4s."}}';
const MSG_TPM = 'Groq HTTP 429: {"error":{"message":"Rate limit reached for model `openai/gpt-oss-20b` on tokens per minute (TPM): Limit 8000, Used 7800, Requested 734. Please try again in 7.5s."}}';

function ambienteRetry() {
  const attese = [];
  const ctx = { setTimeout: (fn, ms) => { attese.push(ms); fn(); }, aiConfig: { provider: 'groq', key: 'k' } };
  vm.createContext(ctx);
  vm.runInContext(estraiFunzione('adminSecondiAttesaAI') + '\n' + estraiFunzione('adminConRetryAI'), ctx);
  return { ctx, attese };
}

test('limite al minuto (TPM): attende il tempo suggerito e riprova', async () => {
  const { ctx, attese } = ambienteRetry();
  let n = 0;
  ctx.fn = async () => { if (++n < 3) throw new Error(MSG_TPM); return 'ok'; };
  assert.strictEqual(await vm.runInContext('adminConRetryAI(fn)', ctx), 'ok');
  assert.strictEqual(n, 3);
  assert.deepStrictEqual(attese, [8000, 8000]);
});

test('limite giornaliero (TPD): nessun ritentativo, errore marcato', async () => {
  const { ctx, attese } = ambienteRetry();
  let n = 0;
  ctx.fn = async () => { n++; throw new Error(MSG_TPD); };
  await assert.rejects(vm.runInContext('adminConRetryAI(fn)', ctx), e => e.limiteGiornaliero === true && /giornaliero/i.test(e.message));
  assert.strictEqual(n, 1);
  assert.deepStrictEqual(attese, []);
});

test('JSON non valido: riprova subito fino a 2 volte', async () => {
  const { ctx } = ambienteRetry();
  let n = 0;
  ctx.fn = async () => { n++; throw new Error('Risposta AI non in JSON: bla'); };
  await assert.rejects(vm.runInContext('adminConRetryAI(fn)', ctx), /non in JSON/);
  assert.strictEqual(n, 3);
});

test('adminAICall: l\'errore HTTP riporta il testo del provider (serve a sapere quanto attendere)', async () => {
  const ctx = {
    aiConfig: { provider: 'groq', key: 'k' }, AbortController, setTimeout, clearTimeout, JSON, encodeURIComponent,
    fetch: async () => ({ ok: false, status: 429, text: async () => MSG_TPM.replace('Groq HTTP 429: ', '') }),
  };
  vm.createContext(ctx);
  vm.runInContext(estraiFunzione('adminAICall'), ctx);
  await assert.rejects(vm.runInContext('adminAICall("x")', ctx), e => /HTTP 429/.test(e.message) && /try again in 7\.5s/.test(e.message));
});

test('adminAICall: Groq con ragionamento ridotto, Gemini senza ragionamento', () => {
  const src = estraiFunzione('adminAICall');
  assert.match(src, /reasoning_effort:\s*'low'/);
  assert.match(src, /thinkingBudget:\s*0/);
});

test('promozione: riempimento e verifica usano i ritentativi, pausa con Groq, stop al limite giornaliero', () => {
  const src = estraiFunzione('adminPromuovi');
  assert.match(src, /adminConRetryAI\(\(\) => adminAIFillBatch\(chunk\)/);
  assert.match(src, /adminConRetryAI\(\(\) => adminAIVerifyBatch\(chunk\)/);
  assert.ok((src.match(/adminPausaTraGruppiAI\(\)/g) || []).length >= 2, 'pausa tra i gruppi in entrambi i cicli');
  assert.match(src, /limiteGiornaliero/);
  assert.match(estraiFunzione('adminPausaTraGruppiAI'), /groq/);
});

test('review: attesa in millisecondi ("try again in 260ms") = meno di un secondo, non 260 minuti', async () => {
  const { ctx, attese } = ambienteRetry();
  let n = 0;
  ctx.fn = async () => { if (++n < 2) throw new Error('Groq HTTP 429: Rate limit (TPM). Please try again in 260ms.'); return 'ok'; };
  assert.strictEqual(await vm.runInContext('adminConRetryAI(fn)', ctx), 'ok');
  assert.deepStrictEqual(attese, [760]);
  const c2 = ambienteRetry();
  let n2 = 0;
  c2.ctx.fn = async () => { if (++n2 < 2) throw new Error('Groq HTTP 429: Please try again in 1m2.5s.'); return 'ok'; };
  assert.strictEqual(await vm.runInContext('adminConRetryAI(fn)', c2.ctx), 'ok');
  assert.deepStrictEqual(c2.attese, [63000]);
});

test('review: limite giornaliero di Gemini (PerDay) riconosciuto; "retry in" al minuto rispettato', async () => {
  const { ctx, attese } = ambienteRetry();
  ctx.aiConfig.provider = 'gemini';
  ctx.fn = async () => { throw new Error('Gemini HTTP 429: {"error":{"code":429,"message":"You exceeded your current quota. Please retry in 34.5s.","details":[{"violations":[{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}]},{"retryDelay":"34s"}]}}'); };
  await assert.rejects(vm.runInContext('adminConRetryAI(fn)', ctx), e => e.limiteGiornaliero === true);
  assert.deepStrictEqual(attese, []);
  const c2 = ambienteRetry();
  let n = 0;
  c2.ctx.fn = async () => { if (++n < 2) throw new Error('Gemini HTTP 429: {"error":{"message":"Quota exceeded for GenerateRequestsPerMinutePerProjectPerModel-FreeTier. Please retry in 12.2s."}}'); return 'ok'; };
  assert.strictEqual(await vm.runInContext('adminConRetryAI(fn)', c2.ctx), 'ok');
  assert.deepStrictEqual(c2.attese, [12700]);
});

test('review: errore 429 reale di Gemini (lungo, JSON indentato) → limite giornaliero riconosciuto', async () => {
  const corpo = JSON.stringify({ error: { code: 429,
    message: 'You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai.google.dev/gemini-api/docs/rate-limits. To monitor your current usage, head to: https://ai.dev/usage?tab=rate-limit. \n* Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 250, model: gemini-2.5-flash\nPlease retry in 34.567890123s.',
    status: 'RESOURCE_EXHAUSTED',
    details: [
      { '@type': 'type.googleapis.com/google.rpc.Help', links: [{ description: 'Learn more about Gemini API quotas', url: 'https://ai.google.dev/gemini-api/docs/rate-limits' }] },
      { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests', quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier', quotaDimensions: { location: 'global', model: 'gemini-2.5-flash' }, quotaValue: '250' }] },
      { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '34s' } ] } }, null, 2);
  assert.ok(corpo.length > 1000, 'precondizione: corpo lungo come quelli veri');
  const ctx = {
    aiConfig: { provider: 'gemini', key: 'k' }, AbortController, setTimeout: (fn) => fn(), clearTimeout, JSON, encodeURIComponent,
    fetch: async () => ({ ok: false, status: 429, text: async () => corpo }),
  };
  vm.createContext(ctx);
  vm.runInContext(estraiFunzione('adminAICall') + '\n' + estraiFunzione('adminSecondiAttesaAI') + '\n' + estraiFunzione('adminConRetryAI'), ctx);
  let chiamate = 0;
  const vero = ctx.fetch; ctx.fetch = async (...a) => { chiamate++; return vero(...a); };
  await assert.rejects(vm.runInContext('adminConRetryAI(() => adminAICall("x"))', ctx), e => e.limiteGiornaliero === true);
  assert.strictEqual(chiamate, 1);
});

test('review: a schermo l\'errore generico resta corto', () => {
  const src = estraiFunzione('adminPromuovi');
  assert.match(src, /Batch AI fallito: \$\{testoErroreAI\(err\)\}/);
  assert.match(src, /Verifica AI fallita: \$\{testoErroreAI\(err\)\}/);
});

test('review: tempo scaduto (abort con motivo stringa) → Error con messaggio leggibile', async () => {
  const ctx = {
    aiConfig: { provider: 'groq', key: 'k' }, AbortController, clearTimeout, JSON, encodeURIComponent,
    setTimeout: (fn) => { fn(); return 0; }, // il timeout scatta subito
    fetch: (url, opt) => new Promise((_, rej) => { if (opt.signal.aborted) rej(opt.signal.reason); else opt.signal.addEventListener('abort', () => rej(opt.signal.reason)); }),
  };
  vm.createContext(ctx);
  vm.runInContext(estraiFunzione('adminAICall'), ctx);
  await assert.rejects(vm.runInContext('adminAICall("x")', ctx), e => typeof e.message === 'string' && /60 s/.test(e.message));
});

test('review: a schermo anche un errore senza message non manda in errore la promozione', () => {
  const src = estraiFunzione('adminPromuovi');
  assert.doesNotMatch(src, /err\.message\.slice/);
  assert.match(src, /testoErroreAI\(err\)/);
  const ctx = {}; vm.createContext(ctx); vm.runInContext(estraiFunzione('testoErroreAI'), ctx);
  assert.strictEqual(vm.runInContext('testoErroreAI("timeout")', ctx), 'timeout');
  assert.strictEqual(vm.runInContext('testoErroreAI(new Error("x".repeat(500))).length', ctx), 300);
});

test('review: tempo scaduto → un nuovo tentativo prima di arrendersi', async () => {
  const { ctx } = ambienteRetry();
  let n = 0;
  ctx.fn = async () => { n++; const e = new Error('il provider groq non ha risposto entro 60 s'); e.timeout = true; if (n < 2) throw e; return 'ok'; };
  assert.strictEqual(await vm.runInContext('adminConRetryAI(fn)', ctx), 'ok');
  const c2 = ambienteRetry();
  let n2 = 0;
  c2.ctx.fn = async () => { n2++; const e = new Error('non ha risposto entro 60 s'); e.timeout = true; throw e; };
  await assert.rejects(vm.runInContext('adminConRetryAI(fn)', c2.ctx), /60 s/);
  assert.strictEqual(n2, 2, 'un solo nuovo tentativo');
  assert.match(estraiFunzione('adminAICall'), /\.timeout = true/);
});

test('review: tempo scaduto avvisato a schermo; se si ripete il provider è "fermo" e la promozione smette di chiamarlo', async () => {
  const { ctx } = ambienteRetry();
  const avvisi = [];
  ctx.onAttesa = (sec, n, motivo) => avvisi.push(motivo);
  ctx.fn = async () => { const e = new Error('non ha risposto entro 60 s'); e.timeout = true; throw e; };
  await assert.rejects(vm.runInContext('adminConRetryAI(fn, onAttesa)', ctx), e => e.providerFermo === true);
  assert.deepStrictEqual(avvisi, ['timeout']);
  const src = estraiFunzione('adminPromuovi');
  assert.match(src, /err\.limiteGiornaliero \|\| err\.providerFermo/);
  assert.match(src, /motivo === 'timeout'/);
});

test('review: un provider fermo nel riempimento non fa saltare la verifica (solo il limite giornaliero)', () => {
  const src = estraiFunzione('adminPromuovi');
  assert.match(src, /if \(err\.limiteGiornaliero\) aiLimiteGiornaliero = true;/);
  assert.doesNotMatch(src, /\n\s*aiLimiteGiornaliero = true;/);
});
