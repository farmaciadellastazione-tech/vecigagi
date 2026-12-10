// Pagina "Come funziona" in italiano (2026-12-09, richiesta di Dino): accanto a
// how-it-works.html (inglese) c'è come-funziona.html. L'app manda chi la usa in
// italiano alla versione italiana, tutti gli altri a quella inglese. Le due
// pagine vanno tenute allineate: qui si controlla almeno che entrambe abbiano
// le fonti e i ringraziamenti per nome, e che si linkino a vicenda.
//   eseguire con:  node --test
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url)) + '/..';
const leggi = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const HTML = leggi('index.html');
const EN = leggi('how-it-works.html');
const IT = leggi('come-funziona.html');
const SITEMAP = leggi('sitemap.xml');

const tra = (a, b) => { const i = HTML.indexOf(a); if (i < 0) throw new Error(a); return HTML.slice(i, HTML.indexOf(b, i)); };
function conLingua(lingua) {
  const ctx = vm.createContext({
    localStorage: { getItem: () => lingua, setItem() {} },
    navigator: { language: lingua },
  });
  vm.runInContext([
    tra('function detectUILang() {', '\nconst LIVELLI = {'),
    'globalThis.urlComeFunziona = urlComeFunziona;',
  ].join('\n'), ctx);
  return ctx.urlComeFunziona();
}

test('app in italiano → come-funziona.html, altre lingue → how-it-works.html', () => {
  assert.strictEqual(conLingua('it'), 'https://linguaequiz.com/come-funziona.html');
  for (const l of ['en', 'fr', 'es', 'de', 'ru', 'zh'])
    assert.strictEqual(conLingua(l), 'https://linguaequiz.com/how-it-works.html', l);
});

test('nell\'app nessun link fisso alla pagina inglese fuori da urlComeFunziona', () => {
  const fuori = HTML.split('function urlComeFunziona').join('').match(/href: "https:\/\/linguaequiz\.com\/how-it-works\.html"/g);
  assert.strictEqual(fuori, null, 'i link React devono usare urlComeFunziona()');
  assert.ok(/urlComeFunziona\(\)/.test(tra('<div id="fb-footer-bar">', '</html>')), 'il link nella barra in basso va adattato alla lingua');
});

test('le due pagine hanno fonti e ringraziamenti per nome', () => {
  for (const [nome, pag] of [['inglese', EN], ['italiana', IT]]) {
    for (const t of ['Donatella Bordone e Vera Celsi', 'Michele Massa', 'Dizionario (del Partigiano) Italiano Carrarino',
      'Auda Fucigna', 'Riccobaldi', 'Nando Mauro Celsi', 'Franco Lena', 'Conseggio Ligure', 'Capellini']) {
      const atteso = nome === 'inglese' ? t.replace('Bordone e Vera', 'Bordone and Vera') : t;
      assert.ok(pag.includes(atteso), `pagina ${nome}: manca "${atteso}"`);
    }
  }
});

test('lingua, canonical e link reciproci tra le due versioni', () => {
  assert.ok(IT.includes('<html lang="it">'));
  assert.ok(IT.includes('rel="canonical" href="https://linguaequiz.com/come-funziona.html"'));
  assert.ok(EN.includes('rel="canonical" href="https://linguaequiz.com/how-it-works.html"'));
  for (const pag of [EN, IT]) {
    assert.ok(pag.includes('hreflang="it" href="https://linguaequiz.com/come-funziona.html"'));
    assert.ok(pag.includes('hreflang="en" href="https://linguaequiz.com/how-it-works.html"'));
  }
  assert.ok(IT.includes('href="how-it-works.html"') && EN.includes('href="come-funziona.html"'), 'link 🇮🇹/🇬🇧 visibile');
  assert.ok(SITEMAP.includes('<loc>https://linguaequiz.com/come-funziona.html</loc>'));
});
