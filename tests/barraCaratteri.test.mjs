// dialetti.html, barra CARATTERI: deve avere le lettere che le voci dialettali
// usano davvero e che la tastiera italiana non ha (segnalazione di Dino
// 2026-12-23: "mancano alcuni simboli tipo ae ç"). Conteggio nelle voci
// sp/mn/ge/cr quel giorno: ç 108, æ 82, ñ 31, ż 20 — nessuna era sulla barra.
//   eseguire con:  node --test
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const DIAL = fs.readFileSync(ROOT + '/dialetti.html', 'utf8').replace(/\r\n/g, '\n');

const EDIT = fs.readFileSync(ROOT + '/edit.html', 'utf8').replace(/\r\n/g, '\n');

function caratteri(src = DIAL) {
  const i = src.indexOf('const CARATTERI_SPECIALI = [');
  assert.ok(i >= 0, 'CARATTERI_SPECIALI non trovato');
  const blocco = src.slice(i + 'const CARATTERI_SPECIALI = '.length, src.indexOf('];', i) + 1);
  return new Function('return ' + blocco)().flat();
}

test('edit.html: lettere di tedesco (ß), francese (œ), portoghese (ã õ) e rumeno (ă ș ț, con la virgola sotto)', () => {
  const c = caratteri(EDIT);
  for (const ch of ['ß', 'œ', 'Œ', 'ã', 'õ', 'Ã', 'Õ', 'ă', 'Ă', '\u0219', '\u021B', '\u0218', '\u021A']) assert.ok(c.includes(ch), `edit.html: manca ${ch}`);
  assert.ok(!c.includes('\u015F') && !c.includes('\u0163'), 'il rumeno usa ș ț con la virgola, non ş ţ con la cediglia');
});

test('edit.html: la barra caratteri ha anche æ ç n̈ ñ ż (minuscole e maiuscole), senza doppioni', () => {
  const c = caratteri(EDIT);
  for (const ch of ['æ', 'ç', 'n\u0308', 'ñ', 'ż', 'Æ', 'Ç', 'Ñ', 'Ż']) assert.ok(c.includes(ch), `edit.html: manca ${ch}`);
  assert.strictEqual(new Set(c).size, c.length, 'edit.html: caratteri doppi nella barra');
});

test('barra caratteri: ci sono æ ç ñ ż (minuscole e maiuscole)', () => {
  const c = caratteri();
  for (const ch of ['æ', 'ç', 'ñ', 'ż', 'Æ', 'Ç', 'Ñ', 'Ż']) assert.ok(c.includes(ch), `manca ${ch}`);
});

test('barra caratteri: c\'è la n velare genovese n̈ (n + dieresi combinante, 14 voci ge)', () => {
  assert.ok(caratteri().includes('n\u0308'), 'manca n̈');
});

test('barra caratteri: restano dieresi, acuti e circonflessi, senza doppioni', () => {
  const c = caratteri();
  for (const ch of ['ä', 'ö', 'ü', 'é', 'ó', 'â', 'ê', 'ô']) assert.ok(c.includes(ch), `manca ${ch}`);
  assert.strictEqual(new Set(c).size, c.length, 'caratteri doppi nella barra');
});
