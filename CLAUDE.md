# LinguaeQuiz — convenzioni del progetto

## Architettura

- **App React single-file**: tutto il quiz vive in `index.html` (React 18, JSX **già precompilato** in `React.createElement` — niente Babel a runtime). Nessun build step *a runtime* in produzione.
- **Nessun backend**: hosting su GitHub Pages, dati utente in `localStorage`.
- `edit.html` è l'editor del vocabolario (vedi sezione dedicata).
- `index17.html` è una copia di backup di una versione precedente — non modificare salvo richiesta esplicita.

### Tailwind — CSS statico (IMPORTANTE)

`index.html` **non** usa più il Play CDN (`cdn.tailwindcss.com`): carica `tailwind.css`, un file **pre-buildato e committato** (Tailwind v3 CLI). Questo elimina ~400KB di JS render-blocking e la compilazione JIT in-browser.

**Obbligo**: se cambi le **classi Tailwind nel JSX** di `index.html`, rigenera il CSS:

```
npm run build:css
```

e committa `tailwind.css` aggiornato. Se dimentichi, la classe nuova resta senza stile (degradazione visibile, non un crash). `edit.html` riscrive solo `VOCABOLARIO_DEFAULT` (non le classi), quindi le sue modifiche **non** richiedono il rebuild. La config delle classi/colori è in `tailwind.config.js`; le sorgenti scansionate sono `content: ['./index.html']`. Solo letterali: **niente classi costruite dinamicamente** (es. `` `bg-${x}-500` ``), altrimenti la CLI le elimina.

## Pagine statiche per la SEO delle storie lunghe

`storie.html` mostra tutte le storie di Lettura Guidata su un'unica URL, con testo iniettato a runtime da `storie.js`: per le opere lunghe (l'Eneide in genovese di Nicolò Bacigalupo, le poesie di Ubaldo Mazzini in spezzino) questo penalizzava l'indicizzazione Google (un solo title/meta per tutto, testo assente dall'HTML iniziale).

`tools/build_storie_pages.mjs` genera pagine HTML statiche dedicate (`storia-eneide.html` + una per libro, `storia-mazzini-*.html`), con testo scritto staticamente e title/meta/canonical/schema.org propri per ciascuna opera.

**Obbligo**: dopo ogni modifica a `storie.js` che tocca l'Eneide o le poesie di Mazzini (nuove parti, correzioni), rilancia:

```
npm run build:storie
```

e committa i file generati. Sono **derivati**: non editarli a mano. Aggiungi manualmente eventuali nuove opere lunghe allo script (raggruppamento, sitemap.xml) quando servono pagine dedicate.

### Pagine per dialetto

`tools/build_dialetti_pages.mjs` genera `dialetto-spezzino.html`, `dialetto-carrarino.html`, `dialetto-manarolese.html`, `dialetto-genovese.html`: tutte le voci di `VOCABOLARIO_DEFAULT` (verificate o no, scelta di Dino) nella grafia, divise per tema, con title/meta/canonical propri. Aggiorna anche il `<lastmod>` di queste pagine in `sitemap.xml`.

**Obbligo**: dopo le modifiche al vocabolario (anche quelle salvate da `edit.html`, che scrive su `main`: prima fai pull), rilancia:

```
npm run build:dialetti
```

e committa i file generati. Sono **derivati**: non editarli a mano.

Lo stesso comando aggiorna anche i **conteggi del `README.md`** (voci per lingua, percentuali, numero di temi, mese): stanno tra segnaposto `<!--conta:XX-->…<!--/conta-->`, `<!--perc:XX-->…<!--/perc-->`, `<!--data-->…<!--/data-->`. Il resto del README è scritto a mano. Il test `tests/readmeConteggi.test.mjs` fallisce se il README non è allineato al vocabolario. Per una lingua nuova nel README basta scrivere la riga con il segnaposto del suo codice.

## Pagina "Come funziona" in due lingue

`how-it-works.html` (inglese) e `come-funziona.html` (italiano) sono la stessa pagina tradotta, scritte a mano: **ogni modifica va fatta in tutte e due**. L'app sceglie la versione con `urlComeFunziona()` (italiano se la lingua dell'app è `it`, inglese altrimenti). `tests/comeFunziona.test.mjs` controlla fonti, ringraziamenti, hreflang e link reciproci.

## Vocabolario

Il vocabolario è l'array `VOCABOLARIO_DEFAULT` definito dentro `index.html` (cerca `const VOCABOLARIO_DEFAULT = [`). Ogni voce è un oggetto con `tema`, `livello` e i codici lingua come chiavi (`it`, `en`, `fr`, `sp`, `mn`, `ge`, `cr`, ecc.).

### Convenzione `/` nei campi lingua

Il carattere `/` ha **due significati diversi** in base al codice lingua:

- **Dialetti senza TTS propria — `mn`, `sp`, `ge`, `cr`** (manarolese, spezzino, genovese, carrarino): `/` separa **pronuncia/grafia tradizionale**.
  - Il TTS legge la **prima parte** (pronuncia foneticamente adattata per la voce italiana del browser).
  - La UI può mostrare la grafia tradizionale (seconda parte).
  - Esempio: `sp:"camalàaee/camalae"` → TTS dice `camalàaee`, grafia mostrata `camalae`.
  - Se manca la `/`, viene letta la grafia così com'è (fallback transitorio).
  - La lista canonica è in `DIALETTI_TTS_ITA` in `index.html`.
  - **Trucco TTS `d'z`**: la TTS italiana legge la `z` come affricata sorda [ts] (es. "zucchero" → [tsukˈkero]). Nei dialetti liguri/spezzini/genovesi le parole tipo "Zena" (Genova) si pronunciano invece con [z] sonoro (come la `s` di "casa"/"rosa" nell'italiano del nord). Per ingannare la TTS, si scrive `d'z...` davanti: la TTS produce [dz] che approssima [z]. Esempio: `sp:"d'zena/Zena"` → TTS dice `dzena` ≈ `zena`, grafia mostrata `Zena`. **Non confondere con un errore di trascrizione.**
- **Tutti gli altri codici**: `/` separa **sinonimi** (parole diverse con stesso significato). Es. `cr:"branzin/branzino"`.

Quando aggiungi/modifichi voci dialettali, rispetta la convenzione `pronuncia/grafia` per `mn/sp/ge/cr`.

### `VOC_VERSION`

In `index.html` c'è `const VOC_VERSION = N;`. **Incrementa `VOC_VERSION` ogni volta che cambia la struttura del vocabolario** (nuovi campi, nuova semantica, nuove chiavi lingua). Serve a invalidare la cache locale degli utenti: se la versione salvata è inferiore, il browser ricarica il vocabolario.

Non serve incrementarlo per semplici aggiunte/correzioni di voci (lo fa già `edit.html` automaticamente).

## Workflow di editing del vocabolario — IMPORTANTE

`edit.html` è un editor che:
1. Carica `index.html` da GitHub (raw).
2. Estrae l'array `VOCABOLARIO_DEFAULT` riconoscendolo con `BLOCK_START_RE = /^\s*const VOCABOLARIO_DEFAULT = \[/m`.
3. Permette di modificare le voci.
4. Al salvataggio **riscrive `index.html` su GitHub** sostituendo il blocco `VOCABOLARIO_DEFAULT`.

**Conseguenza critica**: ogni modifica a `index.html` (anche al codice React, non solo al vocabolario) **deve essere committata e pushata su GitHub PRIMA** di aprire `edit.html`, altrimenti `edit.html` lavorerà sulla versione vecchia e il successivo salvataggio sovrascriverà le modifiche locali non pushate.

Sequenza corretta:
1. Modifica `index.html` (codice o vocabolario manuale).
2. `git add` + `git commit` + `git push`.
3. Solo ora apri `edit.html` per gestire il vocabolario.

## Linguaggio della comunicazione

L'autore è italiano: risposte e commenti nei file in italiano salvo richiesta diversa.

## Testing rules
- Never modify existing tests to make them pass (fix the implementation)
- Never update snapshots without explicit instruction
- Use transactions for database tests (roll back after each test)
- Mark flaky tests with @pytest.mark.flaky
- Write the failing test before fixing any reported bug
- Run the full suite before declaring work complete
