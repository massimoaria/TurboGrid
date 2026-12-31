# Turbo Grid: piano di lavoro

Stato: **piano approvato il 31/12/2026, fase 1 approvata dall'utente, fase 2 approvata, fase 3 completata, in attesa della prova dell'utente**.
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

1. **HUD:** fascia orizzontale in alto di 64 u, classifica dei 12 compresa. Le piste usano l'area y = 64-1080; il validatore lo controlla.
2. **Erba già in fase 1** (le specifiche mettono le superfici in fase 2): senza una penalità fuori pista non si può giudicare la guida. Provvisoriamente i bordi dello schermo fermano l'auto.
3. **Boost:** 3 cariche per tutti in gara singola. In campionato 3 sono la base e l'officina ne aggiunge.
4. **Determinismo:** garantito a parità di motore JavaScript. Browser diversi possono differire nelle ultime cifre di sin/cos; senza multiplayer online non ha conseguenze.
5. **Scia:** arriva in fase 2, perché servono altre auto.

## Fase 1: Guida

Obiettivo: guidare un'auto da soli sull'Ovale del Sole, e divertirsi.

### 1.1 Progetto
- [x] `package.json`, `tsconfig` strict, Vite, Vitest, ESLint; comandi `dev`, `build`, `test`, `lint`
- [x] Regola ESLint: `sim/`, `ai/`, `data/` non importano PixiJS, `render/`, `ui/`, `audio/`; vietati `Math.random`, `Date`, `performance` in `sim/` e `ai/`
- [x] `node_modules` e `dist` esclusi dalla sincronizzazione Dropbox
- [x] `PROGRESS.md`

### 1.2 Nucleo e pista
- [x] `core/loop.ts`: passo fisso 120 Hz con accumulatore, limite ai passi arretrati, fattore di interpolazione
- [x] `core/rng.ts`: generatore con seed
- [x] `data/tracks/`: tipo `TrackDef` e Ovale del Sole
- [x] `sim/track.ts`: spline chiusa campionata a distanza costante; per un punto dà progresso, distanza dal centro e superficie

### 1.3 Fisica
- [x] `data/tuning.ts`: tutte le costanti di guida, con unità di misura
- [x] `sim/car.ts`: velocità longitudinale e laterale, aderenza limitata, sterzo dipendente dalla velocità, freno, retromarcia, boost
- [x] Derapata: a sterzo pieno si supera di poco il limite di aderenza; rilasciando, l'auto si riallinea da sola

### 1.4 Comandi e grafica
- [x] `input/keyboard.ts`: entrambi i set di tasti via `KeyboardEvent.code`; tasti rilasciati se la finestra perde il focus
- [x] `render/`: scena 1920 × 1080 scalata in 16:9, pista, cordoli, auto con ombra e ruote sterzanti, segni di gomma essenziali
- [x] Tempo sul giro attuale e migliore; tasto R per tornare al via
- [x] Pannello di regolazione (solo in sviluppo): cursori per le costanti principali e copia dei valori

### 1.5 Verifica
- [x] Test: stesso seed e stessi input danno lo stesso stato finale
- [x] Test: velocità massima, spazio di frenata, sterzo nullo da fermi, rallentamento sull'erba
- [x] Test: dopo una derapata l'auto si riallinea entro un tempo limite, senza testacoda
- [x] Test: un pilota automatico minimo (solo nei test) chiude il giro in 12-22 s
- [x] `lint`, `test`, `build` senza errori
- [x] Prova nel browser: schermata, console, fps
- [x] **Prova di guida dell'utente: approvata**

## Fase 2: Gara

Obiettivo: completare una gara di 5 giri contro 11 IA.

- [x] Muri ai due lati, urti fra auto, scia, riposizionamento
- [x] Griglia da 12, conto alla rovescia, giri e checkpoint, classifica, contromano, fine gara
- [x] IA: traiettoria a curvatura minima, profilo di velocità, sorpassi, errori, boost
- [x] `npm run sim` con CSV
- [x] Schermo: classifica, messaggi, risultati essenziali, scelta della difficoltà con i tasti 1-5
- [x] Test, prova nel browser
- [x] **Prova dell'utente: approvata**

## Fase 3: Più giocatori

- [x] Suoni di urti e derapate rifatti (richiesta dell'utente)
- [x] Schermata di ingresso: un dispositivo per giocatore, aiuti individuali, difficoltà e giri
- [x] Più controller insieme; pausa allo scollegamento e ripresa
- [x] Semaforo a 5 luci con attesa casuale, partenza anticipata
- [x] HUD per 1-4 giocatori, messaggi accanto all'auto, risultati con giro più veloce e posizioni guadagnate
- [x] Test e prova nel browser con controller simulati
- [x] **Prova dell'utente: approvata**

## Fase 4: Contenuti

- [x] Sei auto con prestazioni, massa e sagoma proprie, anche per l'IA
- [x] Formato piste: temi, zone bagnate e ghiaia, larghezza variabile, ponte; validatore
- [x] Otto piste con grafica a tema
- [x] Menu: titolo, gara, garage, opzioni, record sul giro
- [x] Nome dei giocatori (richiesta dell'utente)
- [x] Suono degli urti metallico (richiesta dell'utente)
- [x] 12 IA su 8 piste × 5 difficoltà, bilanciamento delle auto, prova nel browser
- [x] **Stop: prova dell'utente** (approvata, con richiesta di rifare il suono degli urti)

## Fase 5: Campionato

- [x] Suono degli urti rifatto: tre varianti a scelta nelle opzioni, con anteprima
- [x] Punti, spareggi, classifica, griglia inversa, premi in denaro
- [x] Officina per umani e IA, disattivabile
- [x] Salvataggio automatico dopo ogni gara e tre partite a scelta; dati corrotti rifiutati
- [x] "Carica partita" nel menu iniziale, con ripresa dalla gara successiva e scelta di chi guida
- [x] Nomi dei giocatori in classifica e nel salvataggio
- [x] Premiazione con podio
- [x] Sorpassi fra IA e bilanciamento delle auto (la pole decideva le gare)
- [x] Lint, build, 138 test, campionato provato nel browser fino alla premiazione
- [x] Calo di potenza anche per gli umani (richiesta dell'utente)
- [x] Ambienti delle otto piste rifatti (richiesta dell'utente, anticipo della fase 6)
- [x] **Stop: prova dell'utente** (approvata)

Revisione: nel browser le gare 1, 2 e 8 sono state corse con comandi simulati, i risultati dalla 3 alla 7 inseriti direttamente; il campionato completo di 8 gare con ripresa è coperto dai test.

## Fase 6: Aspetto e suono

- [x] Particelle, fari, luci dei freni, ombre e carrozzerie
- [x] Ambienti animati e gara dimostrativa dietro i menu
- [x] Vibrazione dello schermo, dissolvenze, dettagli ridotti
- [x] Suoni di pubblico, pioggia e menu
- [x] Meteo a scelta o a sorpresa (richiesta dell'utente)
- [x] Pozzanghere e lastre di ghiaccio che nascono in gara (richiesta dell'utente)
- [x] Lint, build, test, prova nel browser, prestazioni
- [x] **Stop: prova dell'utente** (approvata; corretti i comandi a fine gara)

## Fase 7: Rifinitura
- [x] Misurare i modelli a tutti i livelli e i principianti simulati su tutte le piste
- [x] Intermedio più facile, livelli facili meno facili sul bagnato
- [x] Scelta dei tasti di guida
- [x] Lampi disattivabili, rispetto delle preferenze di sistema
- [x] README, app per Mac e Windows, controlli automatici su GitHub
- [x] **Stop: prova dell'utente** (approvata; Intermedio ritoccato)

## Fase 8: Gioco in rete locale (approvata)

**Obiettivo:** da 2 a 4 persone su computer diversi della stessa rete, Mac e Windows insieme, senza internet né account. Solo nell'app desktop: una pagina del browser non può ospitare una partita.

### Scelte
- **Un computer ospita e decide tutto.** Calcola la gara; gli altri inviano i comandi e ricevono le posizioni. Scartata l'alternativa di far calcolare la stessa gara a ogni computer: Mac ARM e Windows x64 possono differire nell'ultima cifra di seni e coseni, e un computer lento fermerebbe tutti.
- **Al massimo 4 persone in tutto**, anche più di una per computer (per esempio 2 + 2). Le auto restano 12.
- **Trasporto:** moduli `net` e `dgram` di Node nel processo principale di Electron, nessuna dipendenza nuova. TCP per stanza, eventi e risultati; UDP per comandi e posizioni, dove conta solo l'ultimo messaggio.
- **Posizioni a 60 Hz**, stimate in circa 1 KB per messaggio, cioè circa 60 KB/s per ospite.
- **Trovare la partita:** elenco automatico delle stanze sulla rete; in alternativa si scrive l'indirizzo mostrato da chi ospita.
- **Ordine:** prima la gara singola, poi il campionato.

### Regole
- Pista, difficoltà, giri e meteo li sceglie chi ospita. Ognuno sceglie nome, auto, colore e aiuti sul proprio computer.
- La pausa vale per tutti e mostra chi l'ha chiesta.
- Se un ospite si scollega, la sua auto passa al PC; può rientrare dalla gara successiva. Se cade chi ospita, la gara finisce con un messaggio.
- Il campionato si salva sul computer che ospita. I record si salvano sul computer di chi li ha fatti.
- Versioni diverse del gioco non si collegano: un messaggio dice quale aggiornare.

### Lavori
- [x] **8.1 Basi.** Avviare l'app Windows su GitHub in automatico (finora mai avviata). Separare la preparazione della gara (`startRace` in `main.ts`) dai dispositivi: dati semplici che si possono inviare
- [x] **8.2 Protocollo** (`src/net/`, senza Electron né grafica): messaggi, controlli su ogni dato ricevuto, copia della gara per gli ospiti. Test in Node con ritardi e messaggi persi simulati
- [x] **8.3 Collegamento** (`desktop/`): stanza, ricerca, indirizzo a mano, ponte ristretto fra gioco e rete. Il gioco che ospita non deve rallentare quando la finestra è coperta
- [x] **8.4 Schermate:** "Rete locale" nel menu → ospita / entra → garage condiviso → gara → risultati
- [x] **8.5 Gara in rete:** semaforo, pausa, scollegamenti, suoni ed effetti anche dagli ospiti. Misurare il ritardo dei comandi; se si sente, l'auto dell'ospite si muove subito e si corregge dopo
- [x] **Stop: prova dell'utente su due computer (gara singola)**: approvata
- [x] **8.6 Campionato in rete:** officina di ciascuno sul proprio computer, salvataggio e ripresa con le stesse persone. Chi manca è guidato dal PC e può rientrare fra una gara e l'altra
- [x] **8.7** README, note, nuovi installer
- [ ] **Stop: prova dell'utente**

### Completata quando
- Due copie dell'app finiscono una gara e un campionato con la stessa classifica su entrambe.
- Con 30 ms di ritardo e il 2% di messaggi persi la gara resta fluida; oltre, degrada senza bloccarsi.
- Un ospite che sparisce non ferma gli altri; messaggi errati non bloccano il gioco.
- Il gioco su un solo computer non cambia: stessi test, stessi risultati.

### Rischi
- **Permessi:** Windows chiede di autorizzare il firewall, macOS l'accesso alla rete locale. Senza firma digitale macOS potrebbe richiederlo a ogni versione. Serve una schermata che spieghi cosa fare.
- **Reti che isolano i dispositivi** (scuole, alberghi, reti per ospiti): il collegamento non è possibile, va detto con chiarezza.
- **Wi-Fi disturbato:** qualche scatto per chi è collegato male. Con il cavo il problema sparisce.
- **Vantaggio di chi ospita:** i suoi comandi non hanno ritardo di rete.
- Posso provare due copie sullo stesso Mac; due computer veri li può provare solo l'utente.

## Fasi successive

Il piano dettagliato di ciascuna si scrive al suo inizio.

| Fase | Ordine dei lavori | Rischio principale |
|---|---|---|
| 2. Gara | muri → urti fra auto → checkpoint, giri, classifica → traiettoria e profilo di velocità → IA con sorpassi → riposizionamento → `npm run sim` di base | Ingorghi di 12 auto alla prima curva |
| 3. Più giocatori (fino a 4) | schermata di ingresso: ogni giocatore preme un tasto o un pulsante per scegliere il dispositivo → gara a 2-4 → semaforo → HUD → risultati → pausa | Tasti simultanei non letti dalla tastiera; riconoscere a colpo d'occhio 4 auto umane fra 12 |
| 4. Contenuti | validatore piste → 8 piste (ponte per ultimo) → 6 auto → difficoltà e aiuti → menu | Far stare piste larghe 110-130 u nello schermo; livelli del ponte |
| 5. Campionato | punti e spareggi → salvataggi con versione → officina → spesa dell'IA → premiazione | Miglioramenti che rendono impossibile la rimonta |
| 6. Aspetto e suono | temi → luci → particelle → rifinitura dell'audio (base già fatta in fase 2) → animazioni | 60 fps con grafica integrata |
| 7. Rifinitura | bilanciamento → opzioni → accessibilità → README | Obiettivo 8-30% di vittorie per modello |

`npm run sim` nasce in fase 2 anziché in fase 7: serve subito per provare l'IA su molte gare.

## Dopo la fase 7 (obiettivo finale dell'utente)

App desktop per **Windows x64** e **macOS ARM**: fatta in anticipo su richiesta dell'utente, con Electron (`desktop/main.js`, `electron-builder.yml`). GitHub compila gli installer (`.github/workflows/package.yml`). Manca la firma digitale, a pagamento: senza, i due sistemi mostrano un avviso al primo avvio.

## Revisione

### Fase 1
- Pista allungata da 4326 a 4643 u: con la prima versione il giro durava 11,8 s, sotto il minimo di 12.
- Sterzo reso più pronto dopo il confronto con un pilota simulato che usa solo tasti: a 150 ms di reazione il tempo fuori pista scende da 20% a 10%.
- La sensazione di guida resta da giudicare dall'utente.

### Fase 2
- 12 auto IA completano sempre 5 giri a ogni difficoltà, senza riposizionamenti.
- Il simulatore ha rivelato gare decise dalla griglia. Corretti uso del boost, profilo di velocità e scelta delle corsie; il problema è ridotto, non risolto.
