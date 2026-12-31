# Stato del progetto

**Fase attuale:** 2 (Gara), completata nel codice. **In attesa della prova dell'utente**: non iniziare la fase 3 prima della conferma.
Fase 1 (Guida) approvata dall'utente il 31/12/2026.

Avvio: `npm run dev`. Comandi: WASD o frecce, Spazio/Invio boost, R nuova gara, Esc pausa, 1-5 nuova gara con quella difficoltà, L numero di giri, H aiuti alla guida, M audio, N suono del motore, T pannello di regolazione (solo in sviluppo). Controller: grilletti gas/freno, levetta o croce direzionale per lo sterzo, A/✕ boost, Y/△ nuova gara, Start pausa.

Simulatore: `npm run sim -- --difficulty all --races 20`. Per molte gare lanciare un processo per difficoltà, in parallelo.

## Regolare la guida

Tutte le costanti sono in `src/data/tuning.ts`. Il pannello (T) le cambia dal vivo e copia i valori.

| Sensazione | Costante |
|---|---|
| Scivola troppo / troppo poco | `steerOverGrip`, `lateralGrip` |
| La derapata si chiude troppo presto / tardi | `selfAlign` |
| Sterzo lento / nervoso | `steerAttack`, `yawResponse` |
| Il freno non aiuta a inserirsi | `brakeTurnIn` |
| Troppo veloce o lenta | `topSpeed`, `acceleration`, `braking` |

## Decisioni

- TypeScript 6.0.3 e Vitest 4.1.12: le versioni successive non sono compatibili con typescript-eslint e con Node 25.
- `tsconfig.sim.json` compila `sim/`, `ai/`, `data/` senza tipi DOM: un'API del browser lì dentro è un errore di build.
- Fascia HUD in alto di 64 u; le piste stanno sotto.
- Fuori pista vale la superficie "erba" anche nel deserto, dove è disegnata come sabbia.
- Giro diviso in 8 checkpoint da passare in ordine: i tagli non contano.
- App desktop per Windows x64 e macOS ARM: richiesta dall'utente per dopo la fase 7.

- Boost di 2 s invece di 1,2: chiesto dall'utente dopo la prima prova.
- La tastiera dimentica i tasti premuti quando la finestra perde il focus, la scheda si nasconde o si preme R.

- Controller e pausa minima anticipati dalla fase 3 su richiesta dell'utente. In fase 3 resta da assegnare un controller a ciascun giocatore.
- Risposta di levetta e grilletti: `src/data/input.ts`.

- **12 auto e fino a 4 giocatori** (richiesta dell'utente). Punti ai primi 10. Al massimo 2 giocatori da tastiera. Ogni colore umano (P1-P4) appartiene a un pilota IA, che resta fuori quando quel giocatore corre.
- Muri a distanza fissa dalla linea centrale (`runoff` nella pista): l'interno della pista non è più raggiungibile.
- L'IA usa solo il comando `{ throttle, brake, steer, boost }`. Il suo profilo di velocità contiene curve e frenate ma non l'accelerazione: quella la decide la fisica, altrimenti il pilota si tratterrebbe durante boost e scia.
- **Difficoltà rifatta** dopo la prova dell'utente (suo miglior giro 12,58, vicino al passo del vecchio livello Base): i livelli agiscono anche sui rettilinei, il passo dei piloti è più vario ai livelli bassi e l'IA aspetta chi resta indietro. Valori in `data/difficulty.ts`. Si parte da Base.
- Riferimenti sull'Ovale, giro medio dell'IA: Base 16,2 s, Intermedio 14,6, Avanzato 13,1, Pro 12,5, Super Pro 12,2.
- **Aiuti alla guida** a Base (sterzo e frenata) e Intermedio (frenata), in `ai/assist.ts`; tasto H per toglierli. Modificano solo il comando, non la fisica.
- **Imprevisti dell'IA** (richiesta dell'utente): uscite di pista, calo di potenza, ritiro. Valori in `data/incidents.ts` e `offsPerRace`. Mai per gli umani.
- La scelta della difficoltà con i tasti 1-5 è provvisoria, fino ai menu della fase 4.

- **Difficoltà approvata dall'utente** (31/12/2026).
- **Durata:** 5, 10 o 15 giri. Cariche boost e imprevisti crescono in proporzione (riferimento: 5 giri).
- Difficoltà, giri e aiuti si cambiano solo prima del via, in pausa o a gara finita: un tasto sbagliato non butta via la gara. R invece ricomincia sempre.
- **Audio anticipato dalla fase 6** su richiesta dell'utente: tutto sintetizzato in `src/audio/`, livelli in `data/audio.ts`, brano in `data/music.ts`. Un tasto per tutto / solo effetti / solo musica / spento; i volumi separati arrivano con la schermata delle opzioni.
- **Motore rifatto:** il primo suonava come una moto (nota dell'utente). Ora si simulano gli scoppi dei cilindri, con risonanze di scarico, aspirazione e 6 marce. Tre motori (V8, V10, V6 turbo) con il tasto N, valori in `data/engines.ts`: l'utente ha scelto il **V6 turbo**, ora predefinito (31/12/2026). Gli altri restano per i modelli di auto della fase 4.
- Le scelte sono salvate in `localStorage` (`storage/settings.ts`), con controllo dei dati.

## Problemi aperti

- L'audio è stato misurato, non ascoltato: timbro e volumi li giudica l'utente. Pubblico e semaforo mancano ancora.
- Alcuni browser non attivano l'audio con il solo controller: serve un tasto o un clic.
- La taratura della difficoltà si basa su giocatori simulati: va confermata da persone vere, soprattutto ragazzi alle prime armi.
- **Chi parte in pole vince troppo spesso fra le IA** (50-60% delle gare sull'Ovale, oltre 80% a Super Pro): in aria libera gira 0,3-0,7 s più veloce del gruppo. Rivedere in fase 4 con piste più lente e auto diverse, poi in fase 7.
- Le zone bagnate e di ghiaia hanno già la fisica ma nessuna pista le usa: arrivano con le piste della fase 4.
- Partenza anticipata e semaforo: fase 3.

- Controller Xbox provato dall'utente: funziona.
- Supportata la disposizione "standard" dei browser (Xbox, PlayStation, simili). Volanti e controller con disposizione propria richiedono la schermata di riassegnazione dei comandi.
- Fps misurati solo su questo Mac (circa 120), non su un portatile con grafica integrata.
- Provato solo in Chrome.
