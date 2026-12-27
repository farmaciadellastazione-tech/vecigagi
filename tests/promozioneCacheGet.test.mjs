// dialetti.html, adminGhPutFile: la GET /contents che precede ogni PUT deve
// leggere il file FRESCO (cache: 'no-store'). Bug trovato il 2026-12-27 dalla
// promozione rimasta a metà f79c496: "Salva su dialetti" e subito dopo
// "Promuovi" (stesso minuto). GitHub concede al browser 60 s di cache sulle
// risposte di /contents: la GET della promozione riceveva la copia di PRIMA del
// salvataggio, la guardia anti-clobber la vedeva diversa dallo snapshot e
// bloccava il secondo PUT (dialetti), dopo che il primo (index) era già scritto.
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
  return DIAL.slice(start, DIAL.indexOf('\n}', start) + 2);
}

// Un "browser" che, se la richiesta non chiede no-store, risponde con la copia
// in cache (quella letta prima del salvataggio appena fatto).
function ambiente({ inCache, suGitHub, snapshot }) {
  const b64 = s => Buffer.from(s, 'utf8').toString('base64');
  const chiamate = [];
  const ctx = {
    GH_OWNER: 'o', GH_REPO: 'r', GH_BRANCH: 'main', GH_TOKEN_KEY: 'tok',
    GH_PATH_DIALETTI: 'dialetti.html', GH_PATH_INDEX: 'index.html',
    adminDialFile: snapshot, adminIndexFile: null,
    localStorage: { getItem: () => 'token', removeItem() {} },
    confirm: () => false, TextEncoder, TextDecoder, Uint8Array, JSON, Object, String, Error,
    btoa: s => Buffer.from(s, 'binary').toString('base64'),
    atob: s => Buffer.from(s, 'base64').toString('binary'),
    fetch: async (url, opts = {}) => {
      chiamate.push(opts);
      if (opts.method === 'PUT') return { ok: true, json: async () => ({ content: { sha: 'nuovo' } }) };
      const testo = opts.cache === 'no-store' ? suGitHub : inCache;
      return { ok: true, json: async () => ({ sha: 'x', content: b64(testo) }) };
    },
  };
  vm.createContext(ctx);
  vm.runInContext(['adminDecodificaContenutoGh', 'adminSnapshotPerPath', 'adminGhPutFile'].map(estraiFunzione).join('\n')
    + '\nthis.put = adminGhPutFile;', ctx);
  return { put: ctx.put, chiamate };
}

test('Salva e subito Promuovi: la promozione legge il file fresco e scrive', async () => {
  const salvato = 'dialetti DOPO il salvataggio';
  const { put, chiamate } = ambiente({ inCache: 'dialetti PRIMA del salvataggio', suGitHub: salvato, snapshot: salvato });
  assert.strictEqual(await put('dialetti.html', 'dialetti promosso', 'Promozione'), 'nuovo');
  assert.ok(chiamate.some(o => o.method === 'PUT'), 'il PUT deve partire');
});

test('la guardia anti-clobber resta: se il file su GitHub è davvero cambiato, si ferma', async () => {
  const { put, chiamate } = ambiente({ inCache: 'vecchio', suGitHub: 'cambiato da edit.html', snapshot: 'caricato' });
  await assert.rejects(put('dialetti.html', 'x', 'm'), /è cambiato dopo il caricamento/);
  assert.ok(!chiamate.some(o => o.method === 'PUT'), 'niente PUT se il file è cambiato');
});
