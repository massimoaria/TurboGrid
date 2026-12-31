# Stato del progetto

**Fase attuale:** 1 (Guida), completata nel codice. **In attesa della prova di guida dell'utente**: non iniziare la fase 2 prima della conferma.

Avvio: `npm run dev`. Comandi: WASD o frecce, Spazio/Invio boost, R torna al via, Esc pausa, T pannello di regolazione (solo in sviluppo). Controller: grilletti gas/freno, levetta o croce direzionale per lo sterzo, A/✕ boost, Y/△ torna al via, Start pausa.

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
- Giro diviso in 8 settori da attraversare in ordine: i tagli non contano. È la base dei checkpoint della fase 2.
- In prova libera il boost si ricarica a ogni giro. In gara no.
- App desktop per Windows x64 e macOS ARM: richiesta dall'utente per dopo la fase 7.

- Boost di 2 s invece di 1,2: chiesto dall'utente dopo la prima prova.
- La tastiera dimentica i tasti premuti quando la finestra perde il focus, la scheda si nasconde o si preme R.

- Controller e pausa minima anticipati dalla fase 3 su richiesta dell'utente. In fase 3 resta da assegnare un controller a ciascun giocatore.
- Risposta di levetta e grilletti: `src/data/input.ts`.

## Problemi aperti

- Controller provato solo con dati simulati: manca la prova con l'Xbox reale dell'utente.
- Supportata la disposizione "standard" dei browser (Xbox, PlayStation, simili). Volanti e controller con disposizione propria richiedono la schermata di riassegnazione dei comandi.
- I bordi dello schermo fanno da barriera provvisoria; rocce e cactus sono solo decorativi. I muri arrivano in fase 2.
- Fps misurati solo su questo Mac (circa 120), non su un portatile con grafica integrata.
- Provato solo in Chrome.
