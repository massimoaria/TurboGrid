# Turbo Grid: piano di lavoro

Stato: **piano in attesa di approvazione**. Nessun codice scritto.
Le specifiche stanno in `CLAUDE.md`; qui ci sono solo ordine dei lavori, scelte e verifiche.

## Versioni

| Pacchetto | Versione | Motivo |
|---|---|---|
| pixi.js | 8.24.0 | Unica dipendenza a runtime |
| vite | 8.4.6 | Corrente |
| typescript | 6.0.3 | La 7.1.2 non è ancora supportata da typescript-eslint (richiede < 6.1.0) |
| vitest | 4.1.12 | La 5.1.2 esclude Node 25, installato qui (25.2.1) |
| eslint / typescript-eslint | 10.17.0 / 8.79.0 | Correnti |
| tsx | 4.23.18 | Solo sviluppo: esegue `npm run sim` |

## Scelte sui punti aperti delle specifiche

1. **HUD:** fascia orizzontale in alto di 64 u, classifica dei 10 compresa. Le piste usano l'area y = 64-1080; il validatore lo controlla.
2. **Erba già in fase 1** (le specifiche mettono le superfici in fase 2): senza una penalità fuori pista non si può giudicare la guida. Provvisoriamente i bordi dello schermo fermano l'auto.
3. **Boost:** 3 cariche per tutti in gara singola. In campionato 3 sono la base e l'officina ne aggiunge.
4. **Determinismo:** garantito a parità di motore JavaScript. Browser diversi possono differire nelle ultime cifre di sin/cos; senza multiplayer online non ha conseguenze.
5. **Scia:** arriva in fase 2, perché servono altre auto.

## Fase 1: Guida

Obiettivo: guidare un'auto da soli sull'Ovale del Sole, e divertirsi.

### 1.1 Progetto
- [ ] `package.json`, `tsconfig` strict, Vite, Vitest, ESLint; comandi `dev`, `build`, `test`, `lint`
- [ ] Regola ESLint: `sim/`, `ai/`, `data/` non importano PixiJS, `render/`, `ui/`, `audio/`; vietati `Math.random`, `Date`, `performance` in `sim/` e `ai/`
- [ ] `node_modules` e `dist` esclusi dalla sincronizzazione Dropbox
- [ ] `PROGRESS.md`

### 1.2 Nucleo e pista
- [ ] `core/loop.ts`: passo fisso 120 Hz con accumulatore, limite ai passi arretrati, fattore di interpolazione
- [ ] `core/rng.ts`: generatore con seed
- [ ] `data/tracks/`: tipo `TrackDef` e Ovale del Sole
- [ ] `sim/track.ts`: spline chiusa campionata a distanza costante; per un punto dà progresso, distanza dal centro e superficie

### 1.3 Fisica
- [ ] `data/tuning.ts`: tutte le costanti di guida, con unità di misura
- [ ] `sim/car.ts`: velocità longitudinale e laterale, aderenza limitata, sterzo dipendente dalla velocità, freno, retromarcia, boost
- [ ] Derapata: a sterzo pieno si supera di poco il limite di aderenza; rilasciando, l'auto si riallinea da sola

### 1.4 Comandi e grafica
- [ ] `input/keyboard.ts`: entrambi i set di tasti via `KeyboardEvent.code`; tasti rilasciati se la finestra perde il focus
- [ ] `render/`: scena 1920 × 1080 scalata in 16:9, pista, cordoli, auto con ombra e ruote sterzanti, segni di gomma essenziali
- [ ] Tempo sul giro attuale e migliore; tasto R per tornare al via
- [ ] Pannello di regolazione (solo in sviluppo): cursori per le costanti principali e copia dei valori

### 1.5 Verifica
- [ ] Test: stesso seed e stessi input danno lo stesso stato finale
- [ ] Test: velocità massima, spazio di frenata, sterzo nullo da fermi, rallentamento sull'erba
- [ ] Test: dopo una derapata l'auto si riallinea entro un tempo limite, senza testacoda
- [ ] Test: un pilota automatico minimo (solo nei test) chiude il giro in 12-22 s
- [ ] `lint`, `test`, `build` senza errori
- [ ] Prova nel browser: schermata, console, fps
- [ ] **Stop: prova di guida dell'utente**

## Fasi successive

Il piano dettagliato di ciascuna si scrive al suo inizio.

| Fase | Ordine dei lavori | Rischio principale |
|---|---|---|
| 2. Gara | muri → urti fra auto → checkpoint, giri, classifica → traiettoria e profilo di velocità → IA con sorpassi → riposizionamento → `npm run sim` di base | Ingorghi di 10 auto alla prima curva |
| 3. Due giocatori | gamepad → secondo giocatore → semaforo → HUD → risultati → pausa | Tasti simultanei non letti dalla tastiera |
| 4. Contenuti | validatore piste → 8 piste (ponte per ultimo) → 6 auto → difficoltà e aiuti → menu | Far stare piste larghe 110-130 u nello schermo; livelli del ponte |
| 5. Campionato | punti e spareggi → salvataggi con versione → officina → spesa dell'IA → premiazione | Miglioramenti che rendono impossibile la rimonta |
| 6. Aspetto e suono | temi → luci → particelle → audio → animazioni | 60 fps con grafica integrata |
| 7. Rifinitura | bilanciamento → opzioni → accessibilità → README | Obiettivo 8-30% di vittorie per modello |

`npm run sim` nasce in fase 2 anziché in fase 7: serve subito per provare l'IA su molte gare.

## Revisione

Da compilare a fine fase.
