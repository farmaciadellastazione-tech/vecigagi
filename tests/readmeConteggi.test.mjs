// Conteggi del README aggiornati in automatico (2026-12-09, richiesta di Dino:
// "bisognerà ogni tanto aggiornare read-me"). I numeri per lingua erano fermi a
// luglio (genovese 521 contro 1648 reali). Ora stanno tra segnaposto
// <!--conta:XX-->…<!--/conta--> e li riscrive `npm run build:dialetti`.
//   eseguire con:  node --test
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { contaLingue, aggiornaReadme, VOCABOLARIO, TEMI } from '../tools/build_dialetti_pages.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const README = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');

test('contaLingue: celle vuote e "?" non contano, totale e temi presenti', () => {
  const voc = [
    { tema: 'a', it: 'uno', en: 'one', ge: '?' },
    { tema: 'b', it: 'due', en: '', ge: 'doî/doî' },
  ];
  const c = contaLingue(voc, { a: {}, b: {}, c: {} });
  assert.strictEqual(c.totale, 2);
  assert.strictEqual(c.temi, 3);
  assert.strictEqual(c.en, 1);
  assert.strictEqual(c.ge, 1);
  assert.strictEqual(c.it, 2);
});

test('aggiornaReadme: riscrive numeri, percentuali e data solo tra i segnaposto', () => {
  const src = 'A <!--conta:en-->9<!--/conta--> | <!--perc:en-->1%<!--/perc--> ' +
    '<!--conta:sq-->—<!--/conta--> (<!--data-->July 2026<!--/data-->) testo libero 9';
  const out = aggiornaReadme(src, { totale: 2000, en: 1500 }, new Date('2026-12-09'));
  assert.strictEqual(out,
    'A <!--conta:en-->1,500<!--/conta--> | <!--perc:en-->75%<!--/perc--> ' +
    '<!--conta:sq-->—<!--/conta--> (<!--data-->December 2026<!--/data-->) testo libero 9');
});

test('il README committato è allineato al vocabolario (rilancia npm run build:dialetti)', () => {
  assert.ok(README.includes('<!--conta:ge-->'), 'segnaposto mancanti nel README');
  // data null = non toccare la data: il test non deve fallire solo perché è cambiato il mese
  const atteso = aggiornaReadme(README, contaLingue(VOCABOLARIO, TEMI), null);
  assert.strictEqual(README, atteso);
});
