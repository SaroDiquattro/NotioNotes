# Notion → PDF

Estensione per Google Chrome (Manifest V3) che trasforma una pagina Notion in un PDF leggibile, con pagine larghe, tabelle complete e formule. È pensata per annotare il PDF comodamente, per esempio in Samsung Notes.

L'estensione avvia l'export HTML di Notion, legge lo ZIP scaricato e mostra un'anteprima che puoi regolare prima di salvarla come PDF. Tutto avviene nel browser: nessun contenuto viene inviato a server esterni.

## Cosa fa

- Apre il menu di Notion (••• > Export) e avvia l'esportazione in HTML, senza modificare la pagina.
- Rileva lo ZIP scaricato e apre un'anteprima in una nuova scheda.
- Mostra formule (KaTeX incluso offline), immagini e tabelle.
- Usa il titolo della pagina Notion come titolo e nome suggerito del PDF.

## Installazione

1. Scarica questa repository: pulsante verde **Code** > **Download ZIP**, poi estrai lo ZIP in una cartella stabile (non cancellarla dopo l'installazione).
2. Apri `chrome://extensions` in Chrome.
3. Attiva **Modalità sviluppatore** (Developer mode) in alto a destra.
4. Premi **Carica estensione non pacchettizzata** (Load unpacked).
5. Seleziona la cartella che contiene `manifest.json`.
6. Dal pulsante Estensioni di Chrome, fissa **Notion PDF** alla barra.

Non servono Python, programmi o librerie aggiuntive.

## Come si usa

1. Apri una pagina Notion nel browser, con il tuo account già connesso.
2. Premi l'icona dell'estensione.
3. L'estensione apre More > Export, sceglie HTML e avvia l'esportazione.
4. Attendi il download: l'anteprima si apre in un'altra scheda.
   Se serve selezionare lo ZIP a mano, il nome del file compare nell'anteprima e **Mostra ZIP scaricato** lo individua in Esplora file. Selezionalo nel campo "ZIP di Notion", senza estrarlo.
5. Regola l'anteprima (vedi le opzioni sotto).
6. Premi **Salva PDF** e scegli **Salva come PDF**, con scala 100% e intestazioni e piè di pagina disattivati.

Se il menu non viene riconosciuto (il percorso atteso è in inglese: ••• > More > Export > HTML), fai l'export HTML manualmente da Notion e seleziona lo ZIP nell'anteprima.

## Opzioni dell'anteprima

| Opzione | Valori |
|---|---|
| Larghezza | 1200, 1400 (predefinita), 1600, 1800 px |
| Formato | Pagine separate (predefinito) o pagina continua |
| Dimensione testo | 100%, 110%, 115%, 120%, 130% (la scelta viene ricordata) |
| Testo | Nero puro (predefinito) o colori originali |

Per Samsung Notes un buon punto di partenza è 1200 px e 115%. Le tabelle mantengono la dimensione del testo originale.

## Dati e permessi

- Anteprima e conversione avvengono interamente nel browser.
- Non servono password, token Notion o account aggiuntivi, e non usa API private di Notion.
- `activeTab` e `scripting`: per azionare il menu sulla scheda scelta.
- `downloads`: per rilevare il download dell'export (non elimina file).
- `storage`: per lo stato temporaneo dell'operazione, che si azzera alla chiusura del browser.

## Limiti

- Notion può cambiare la propria interfaccia: l'automazione del menu potrebbe richiedere aggiornamenti.
- Avvia un export per volta. Disattiva l'inclusione delle sottopagine se vuoi solo la pagina corrente.
- Pensata per testo, formule, tabelle semplici e immagini. Video, embed e database interattivi possono non essere riprodotti.
- Le pagine PDF hanno proporzioni A4 ma dimensioni personalizzate, per mantenere il layout largo.
- ZIP: massimo 150 MB compressi e 250 MB estratti, senza password o ZIP64. Oltre 5 MB lo ZIP va aperto manualmente nell'anteprima.
- L'installazione tramite "Carica estensione non pacchettizzata" è per uso personale: l'estensione non è pubblicata sul Chrome Web Store.

## Rimozione

Da `chrome://extensions` premi **Rimuovi** sulla scheda Notion PDF.

## Licenza

Distribuita con licenza [MIT](LICENSE). Include [KaTeX](https://katex.org/) (licenza MIT, vedi `LICENSE-KaTeX.txt`).
