# Stato del progetto

**Fase attuale:** 2 (Gara), completata nel codice. **In attesa della prova dell'utente**: non iniziare la fase 3 prima della conferma.
Fase 1 (Guida) approvata dall'utente il 31/12/2026.

Avvio: `npm run dev`. Comandi: WASD o frecce, Spazio/Invio boost, R nuova gara, Esc pausa, 1-5 nuova gara con quella difficoltà, T pannello di regolazione (solo in sviluppo). Controller: grilletti gas/freno, levetta o croce direzionale per lo sterzo, A/✕ boost, Y/△ nuova gara, Start pausa.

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
- Ogni pilota IA ha una "forma" casuale a ogni gara (`formCorners`, `formStraights` in `data/ai.ts`), sempre sotto il limite dell'auto.
- La scelta della difficoltà con i tasti 1-5 è provvisoria, fino ai menu della fase 4.

## Problemi aperti

- **Chi parte in pole vince troppo spesso fra le IA** (70-90% delle gare sull'Ovale): in aria libera gira 0,3-0,7 s più veloce del gruppo. Rivedere in fase 4 con piste più lente e auto diverse, poi in fase 7.
- Le zone bagnate e di ghiaia hanno già la fisica ma nessuna pista le usa: arrivano con le piste della fase 4.
- Partenza anticipata e semaforo: fase 3.

- Controller Xbox provato dall'utente: funziona.
- Supportata la disposizione "standard" dei browser (Xbox, PlayStation, simili). Volanti e controller con disposizione propria richiedono la schermata di riassegnazione dei comandi.
- Fps misurati solo su questo Mac (circa 120), non su un portatile con grafica integrata.
- Provato solo in Chrome.
