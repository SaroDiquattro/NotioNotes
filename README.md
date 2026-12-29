<p align="center">
  <img src="docs/images/banner.jpg" alt="NotioNotes: dalle tue note Notion a un PDF su cui scrivere" width="100%">
</p>

# NotioNotes

Estensione per Google Chrome (Manifest V3) che trasforma una pagina Notion in un PDF leggibile, con pagine larghe, tabelle complete e formule. È pensata per annotare il PDF comodamente, per esempio in Samsung Notes.

L'estensione avvia l'export HTML di Notion, legge lo ZIP scaricato e mostra un'anteprima che puoi regolare prima di salvarla come PDF. Tutto avviene nel browser: nessun contenuto viene inviato a server esterni.

## Cosa fa

- Apre il menu di Notion (••• > Export) e avvia l'esportazione in HTML, senza modificare la pagina.
- Riconosce lo ZIP dell'export tra gli altri download e lo apre da solo nell'anteprima, in una nuova scheda.
- Mostra formule (KaTeX incluso offline), immagini e tabelle.
- Adatta la larghezza delle colonne delle tabelle al loro contenuto, come il doppio clic su "adatta colonna" in Notion: le colonne strette restano strette e il testo va a capo solo se la tabella supera la larghezza della pagina.
- Colora il codice come su Notion: il codice inline è rosso-arancio su sfondo grigio e i blocchi di codice sono evidenziati in base al linguaggio (Prism incluso offline).
- Usa il titolo della pagina Notion come titolo e nome suggerito del PDF.

## Installazione

1. Scarica questa repository: pulsante verde **Code** > **Download ZIP**, poi estrai lo ZIP in una cartella stabile (non cancellarla dopo l'installazione).
2. Apri `chrome://extensions` in Chrome.
3. Attiva **Modalità sviluppatore** (Developer mode) in alto a destra.
4. Premi **Carica estensione non pacchettizzata** (Load unpacked).
5. Seleziona la cartella `extension` (quella che contiene `manifest.json`).
6. Dal pulsante Estensioni di Chrome, fissa **NotioNotes** alla barra.

Non servono Python, programmi o librerie aggiuntive.

## Come si usa

1. Apri una pagina Notion nel browser, con il tuo account già connesso.
2. Premi l'icona dell'estensione.
3. L'estensione apre More > Export, sceglie HTML e avvia l'esportazione.
4. Attendi il download: l'anteprima si apre in un'altra scheda e carica lo ZIP da sola.
   La prima volta premi **Apri automaticamente** e consenti l'accesso a `file.notion.com`: Chrome lo chiede una volta sola.
   Se finiscono più download insieme, l'estensione prende solo lo ZIP dell'export avviato da quella pagina; se resta un dubbio, ti mostra l'elenco **ZIP trovati** e scegli tu.
   Se qualcosa non va, **Scegli da Download** apre il selettore direttamente sulla cartella Download (puoi anche usare il campo "ZIP di Notion", senza estrarre lo ZIP).
5. Regola l'anteprima (vedi le opzioni sotto).
6. Premi **Salva PDF** e scegli **Salva come PDF**, con scala 100% e intestazioni e piè di pagina disattivati.

Se il menu non viene riconosciuto (il percorso atteso è in inglese: ••• > More > Export > HTML), fai l'export HTML manualmente da Notion e seleziona lo ZIP nell'anteprima.

## Opzioni dell'anteprima

| Opzione | Valori |
|---|---|
| Larghezza | 1200 (predefinita), 1400, 1600, 1800 px |
| Formato | Pagine separate (predefinito) o pagina continua |
| Dimensione testo | 100%, 110%, 115%, 120% (predefinita), 130% (la scelta viene ricordata) |
| Colonne tabelle | Adattate al contenuto (predefinito) o larghezza uguale per tutte le colonne |
| Testo | Nero puro (predefinito) o colori originali |

I valori predefiniti (1200 px, 120%, pagine separate) sono pensati per Samsung Notes. Le tabelle mantengono la dimensione del testo originale.

I titoli seguono la dimensione del testo e hanno le stesse proporzioni che vedi in Notion: rispetto al testo, il titolo della pagina è 2,5 volte più grande, il titolo 1 1,875, il titolo 2 1,5, il titolo 3 1,25 e il titolo 4 (`####`) 1,125.

Nel formato a pagine separate un titolo, anche a scomparsa (toggle), resta sulla stessa pagina del contenuto che lo segue, e la frase che introduce una tabella resta con la tabella. Le formule nel testo non vanno a capo staccandosi dalla parentesi o dalla punteggiatura vicina; solo quelle molto lunghe possono ancora andare a capo.

Con **Adattate al contenuto** le parole restano intere; solo se una tabella non entra nella pagina vengono spezzate le parole molto lunghe, come i link.

Il codice resta colorato anche con **Nero puro**: il nero vale per il testo normale, mentre il codice inline e i blocchi di codice mantengono i colori di Notion e lo sfondo grigio anche nel PDF.

## Dati e permessi

- Anteprima e conversione avvengono interamente nel browser.
- Non servono password, token Notion o account aggiuntivi, e non usa API private di Notion.
- `activeTab` e `scripting`: per azionare il menu sulla scheda scelta.
- `downloads`: per rilevare il download dell'export (non elimina file).
- `file.notion.com` (facoltativo, chiesto al primo uso): per rileggere lo ZIP appena scaricato dallo stesso link di Notion e aprirlo da solo. Il file va solo da Notion al tuo browser. Se lo rifiuti, apri lo ZIP a mano.
- `storage`: per lo stato temporaneo dell'operazione, che si azzera alla chiusura del browser.

## Limiti

- Notion può cambiare la propria interfaccia: l'automazione del menu potrebbe richiedere aggiornamenti.
- Puoi avviare export da più schede Notion: ogni anteprima riceve il proprio ZIP. Disattiva l'inclusione delle sottopagine se vuoi solo la pagina corrente.
- Pensata per testo, formule, tabelle semplici e immagini. Video, embed e database interattivi possono non essere riprodotti.
- Le pagine PDF hanno proporzioni A4 ma dimensioni personalizzate, per mantenere il layout largo.
- ZIP: massimo 150 MB compressi e 250 MB estratti, senza password o ZIP64.
- L'installazione tramite "Carica estensione non pacchettizzata" è per uso personale: l'estensione non è pubblicata sul Chrome Web Store.

## Rimozione

Da `chrome://extensions` premi **Rimuovi** sulla scheda NotioNotes.

## Struttura della repository

```
extension/            cartella da caricare in Chrome
  manifest.json
  app/                anteprima (app.html, app.css, app.js, zip.js)
  background/         service worker (worker.js)
  content/            script che avvia l'export nella pagina Notion (export.js)
  icons/              icone 16, 32, 48 e 128 px
  vendor/katex/       stili e font KaTeX inclusi offline, con licenza
  vendor/prism/       Prism per colorare i blocchi di codice, incluso offline, con licenza
docs/images/          immagini del README
```

Se aggiorni da una versione precedente alla 0.2.0, rimuovi la vecchia estensione da `chrome://extensions` e carica di nuovo la cartella `extension`.

## Licenza

Distribuita con licenza [MIT](LICENSE). Include [KaTeX](https://katex.org/) (licenza MIT, vedi [`extension/vendor/katex/LICENSE`](extension/vendor/katex/LICENSE)) e [Prism](https://prismjs.com/) 1.30.0 (licenza MIT, vedi [`extension/vendor/prism/LICENSE`](extension/vendor/prism/LICENSE)).
