# Stato del progetto

**Fase attuale:** 8 (Rete locale). Gara singola in rete approvata dall'utente su due computer. Campionato in rete completato nel codice (8.6-8.7). **In attesa della prova dell'utente.**
Fasi da 1 a 7 approvate dall'utente il 31/12/2026.

Avvio: `npm run dev`. Titolo → gara singola (pista, difficoltà, giri, meteo) → garage (ognuno entra con il suo dispositivo e sceglie nome, auto, colore, aiuti) → gara. Dal titolo anche campionato, carica partita (se esiste un salvataggio), record e opzioni.
Menu: su/giù e destra/sinistra (frecce, WASD o controller), Spazio, Invio o A/✕ conferma, Esc o B/○ indietro. M musica, N motore.
In gara: Esc/Start pausa; in pausa o alla fine R/Y altra gara, Q/B menu. Da soli R/Y ricomincia sempre. T pannello di regolazione (solo in sviluppo).

Simulatore: `npm run sim -- --difficulty all --races 20`, con `--weather` per il meteo. Per molte gare lanciare un processo per difficoltà, in parallelo.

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
- **App desktop** (richiesta dell'utente): Electron, perché ha lo stesso motore grafico e gli stessi calcoli su Mac e Windows. La pagina è servita da `game://turbogrid`, così i salvataggi restano fra una versione e l'altra. Non cambiare quell'indirizzo né `appId`.
- **Gioco in rete locale** (domanda dell'utente, da progettare con l'app desktop): più PC, uno ospita. L'app può contenere il programma che ospita. La simulazione deterministica permette di scambiare solo i comandi; va verificato che Mac e Windows diano gli stessi risultati numerici.

- Boost di 2 s invece di 1,2: chiesto dall'utente dopo la prima prova.
- La tastiera dimentica i tasti premuti quando la finestra perde il focus, la scheda si nasconde o si preme R.

- Controller e pausa minima anticipati dalla fase 3 su richiesta dell'utente.
- Risposta di levetta e grilletti: `src/data/input.ts`.

- **12 auto e fino a 4 giocatori** (richiesta dell'utente). Punti ai primi 10. Al massimo 2 giocatori da tastiera. Ogni colore umano (P1-P4) appartiene a un pilota IA, che resta fuori quando quel giocatore corre.
- Muri a distanza fissa dalla linea centrale (`runoff` nella pista): l'interno della pista non è più raggiungibile.
- L'IA usa solo il comando `{ throttle, brake, steer, boost }`. Il suo profilo di velocità contiene curve e frenate ma non l'accelerazione: quella la decide la fisica, altrimenti il pilota si tratterrebbe durante boost e scia.
- **Difficoltà rifatta** dopo la prova dell'utente (suo miglior giro 12,58, vicino al passo del vecchio livello Base): i livelli agiscono anche sui rettilinei, il passo dei piloti è più vario ai livelli bassi e l'IA aspetta chi resta indietro. Valori in `data/difficulty.ts`. Si parte da Base.
- Riferimenti sull'Ovale, giro medio dell'IA: Base 16,2 s (prima della modifica della fase 4), Intermedio 14,6, Avanzato 13,1, Pro 12,5, Super Pro 12,2.
- **Aiuti alla guida** a Base (sterzo e frenata) e Intermedio (frenata), in `ai/assist.ts`; ognuno sceglie i propri nella schermata di ingresso. Modificano solo il comando, non la fisica. L'aiuto allo sterzo si attiva solo quando il giocatore sterza dalla parte giusta e svanisce in 1 s: prima guidava da solo (nota dell'utente). Regolazione: `assistFade` in `data/ai.ts` e `steering` in `data/difficulty.ts`.
- **Imprevisti dell'IA** (richiesta dell'utente): uscite di pista, calo di potenza, ritiro. Valori in `data/incidents.ts` e `offsPerRace`. Per gli umani c'è solo il calo di potenza (richiesta successiva dell'utente): 3 s, al massimo uno per gara, con probabilità per gara dal 10% (Base) al 20% (Super Pro), uguale per 5, 10 o 15 giri. Valori `humanPowerLoss` in `data/difficulty.ts` e `humanPowerLossTime` in `data/incidents.ts`.

- **Difficoltà approvata dall'utente** (31/12/2026).
- **Durata:** 5, 10 o 15 giri. Cariche boost e imprevisti crescono in proporzione (riferimento: 5 giri).
- **Audio anticipato dalla fase 6** su richiesta dell'utente: tutto sintetizzato in `src/audio/`, livelli in `data/audio.ts`, brano in `data/music.ts`. Un tasto per tutto / solo effetti / solo musica / spento; i volumi separati arrivano con la schermata delle opzioni.
- **Motore rifatto:** il primo suonava come una moto (nota dell'utente). Ora si simulano gli scoppi dei cilindri, con risonanze di scarico, aspirazione e 6 marce. Tre motori (V8, V10, V6 turbo) con il tasto N, valori in `data/engines.ts`: l'utente ha scelto il **V6 turbo**, ora predefinito (31/12/2026). Gli altri restano per i modelli di auto della fase 4.
- Le scelte sono salvate in `localStorage` (`storage/settings.ts`), con controllo dei dati.

- **Un giocatore solo** può usare qualsiasi dispositivo, anche dopo essere entrato con un altro. Con più giocatori ognuno ha solo il proprio.
- **Semaforo:** 5 luci, poi un'attesa casuale di 0,5-1,5 s. Chi tiene il gas quando si spengono resta 1 s senza motore; prima si può accelerare a vuoto. Con gli aiuti attivi non succede. L'IA ha un tempo di reazione di 0,1-0,35 s. Valori in `START` (`data/race.ts`).
- **Controller scollegato:** pausa. Il primo pulsante premuto su un controller libero restituisce l'auto al giocatore, poi Start riprende.
- **Urti e derapate** (`audio/contactSounds.ts`): prima erano quasi inudibili, perché tarati su valori che in gara non si raggiungono, e alcuni urti contro il giocatore non suonavano. Ora tarati sui valori misurati nelle gare. Volumi in `data/audio.ts`.

- **Auto** (`data/cars.ts`): da punti a moltiplicatori con `CAR_EFFECT`; ogni auto in gara ha la propria `tuning`. Effetti per 4 punti di differenza: 6% velocità, 20% accelerazione, 7% tenuta, 30% freni. In più ogni modello ha una piccola correzione (`trim`, al massimo ±2% su velocità e tenuta), perché a parità di punti i modelli non erano equivalenti. I modelli dell'IA si estraggono a ogni gara.
- **Piste** (`data/tracks/circuits.ts`): contorni di rettilinei e curve, trasformati in spline da `shape.ts`. `sim/validateTrack.ts` controlla schermo, sovrapposizioni, raggi e griglia.
- **Ponte:** ogni auto viene cercata solo vicino alla sua ultima posizione, quindi resta sulla propria strada; due auto lontane lungo il giro non si toccano anche se sovrapposte sullo schermo.
- **Base rallentato in curva** (66% invece di 75%): sulle piste più tortuose il principiante simulato arrivava 9°, ora fra il 2° e il 5° posto.
- **Griglia dell'IA:** chi è più in forma parte tendenzialmente dietro (`GRID_CHANCE`).
- **Colori:** il giocatore sceglie fra i 12 dei piloti; il pilota con quel colore resta fuori.
- **Nomi dei giocatori** (richiesta dell'utente): riga "Nome" del garage. Si scrive da tastiera oppure lettera per lettera con il controller.
- **Urti metallici** (nota dell'utente: "un bong"): via il tono grave, ora colpi ravvicinati di lamiera fra 800 e 7000 Hz.
- **Urti rifatti ancora** (nota dell'utente: "non è verosimile"): colpi e cedimenti della lamiera sintetizzati in `audio/impactSound.ts`. Tre varianti nelle opzioni (Lamiera, Pesante, Carbonio), valori in `data/impacts.ts`. Da scegliere con l'utente.
- **Campionato** (`sim/championship.ts`, valori in `data/championship.ts`): premi da 900 a 560, miglioramenti a 350, 600 e 900 (0,7 punti ciascuno), carica boost a 250 valida solo per la gara dopo. L'IA non compra freni, perché non ne trae vantaggio.
- **Salvataggi** (`storage/saves.ts`): uno automatico dopo ogni gara e tre a scelta. Uscire a metà gara non la conta: si riparte da quella. In campionato non si può ricominciare la gara.
- **Sorpassi fra IA:** le auto si somigliano troppo per passarsi, quindi la griglia decideva la gara. Ora un pilota IA con dietro un'altra IA più veloce resiste 0,8-3 s, poi allarga e rallenta un momento. Con un umano dietro non lo fa. Valori `pressureGap`, `patience`, `pressedTime`, `pressedPace` in `data/ai.ts`.
- **Intermedio più lento in curva** (75% invece di 82%): il giocatore occasionale simulato arrivava 10°-11°.

- **Ambienti delle piste** (anticipati dalla fase 6: per l'utente gli oggetti attorno al tracciato "non hanno alcun significato"): ogni tema è composto a mano in `render/scenery/places.ts`, con oggetti in `buildings.ts` e `nature.ts`. `site.ts` tiene la mappa dello spazio libero, così nulla finisce sulla pista. Tutto è disegnato una volta sola. Asfalto con grana, traiettoria gommata, caselle di griglia e gomme all'esterno delle curve.

- **Fase 6, effetti** (`render/particles.ts`, `carEffects.ts`, valori in `data/effects.ts`): fumo, polvere, schizzi, scintille, scia del boost, coriandoli, da gruppi fissi di particelle riusate. Fari e luci dei freni. Vibrazione dello schermo e dettagli ridotti nelle opzioni.
- **Ambienti vivi** (`render/scenery/life.ts`): pubblico, bandiere, barche, lava, funivia, uccelli, ombre di nuvole. Con i dettagli ridotti restano fermi; il meteo si muove sempre.
- **Gara dimostrativa** dietro titolo e scelta della pista (`render/demo.ts`).
- **Meteo** (richiesta dell'utente, `data/weather.ts`): agisce sulla `tuning` di ogni auto, così IA e aiuti si adattano da soli. "Tipico della pista" è il valore predefinito, per non togliere la notte a Neon City e Gran Finale. Con pioggia e neve queste due restano notturne; solo "sole" le porta di giorno.
- **Pozzanghere e ghiaccio** (richiesta dell'utente, `sim/patches.ts`, valori in `PATCHES`): posizioni decise dal seed, comparsa legata alla parte di gara percorsa dal primo. L'IA cerca di evitarle (`patchCost`). L'utente ha scritto "lungo il traguardo": inteso come lungo tutta la pista, traguardo compreso.
- **Suoni del pubblico, della pioggia e dei menu**: livelli in `data/audio.ts`.

- **Fine gara** (segnalazione dell'utente: "è rimasto freezato"): il gioco non era bloccato, ma dopo il traguardo e ai risultati quasi nessun comando rispondeva. Ora Spazio, Invio, Esc, A e Start portano ai risultati e poi avanti, dopo 1,2 s di lettura.
- **Fase 7, bilanciamento:** 200 gare per livello, ogni modello vince fra l'11% e il 25%, giro medio più veloce a ogni livello, nessun riposizionamento. Intermedio: l'utente doppiava tutti, quindi passo riportato a 80% e 75% e rincorsa di chi è in fuga dal 3% al 20% (`chaseHumans`). Il pilota bravo simulato vince ancora sempre, ma con il secondo a 0,05-0,25 giri; l'occasionale arriva in media 8° sull'asciutto e 5°-6° sul bagnato. Sul bagnato `SLIPPERY_PACE` alza il passo dell'IA dei livelli facili.
- **Fase 7, tasti** (`data/keys.ts`, `ui/screens/keys.ts`): i tasti di guida si scelgono nelle opzioni; se un tasto è già usato i due si scambiano. I menu usano sempre quelli fissi, così nessuno resta bloccato.
- **Fase 7, accessibilità:** l'opzione "Vibrazione e lampi" spegne anche i flash; parte spenta se il sistema chiede meno movimento.
- **GitHub:** repository privato `TurboGrid`. Ogni push su `main` esegue lint, build e test.
- **Fase 8, rete locale:** `ai/raceSetup.ts` prepara la gara da dati semplici, uguali su ogni computer. `net/host.ts` calcola e invia 60 istantanee al secondo (UDP, circa 1,2 KB) più eventi e risultato finale (TCP); `net/replica.ts` porta ogni istantanea al presente con velocità e rotazione delle auto, senza mostrare nulla in ritardo. `desktop/lan.js` gestisce le connessioni, porta 47810 TCP e UDP. Chi cerca una partita fa una domanda e chi ospita risponde: così solo chi ospita ha bisogno del permesso del firewall.
- `race.here`: i giocatori seduti a questo computer. Suoni, messaggi e pannelli sono per loro; `race.players` resta l'elenco di tutti gli umani.
- **Misure con due copie su questo Mac:** ritardo dei comandi circa 8 ms per chi ospita, circa 30 ms per l'ospite. Non serve anticipare l'auto dell'ospite.
- `scripts/smoke.mjs` avvia due copie dell'app impacchettata e le collega: GitHub lo esegue su Mac e Windows a ogni compilazione. I computer Windows di GitHub non hanno scheda grafica (0,5 fotogrammi al secondo con due copie): la rete si prova da una pagina ferma, quindi **gioco e rete insieme su Windows** li verifica solo l'utente.
- Versioni: `npm version patch` e `git push --follow-tags`; se le prove passano, gli installer escono da soli nella pagina Releases. Repository pubblico, licenza MIT.
- Prove con il server di sviluppo: `TURBOGRID_URL=http://localhost:5173/ npx electron . --user-data-dir=/tmp/a` (solo app non impacchettata).
- **Auto bloccata a muro (segnalata giocando in rete dal Mac):** ora riparte dal centro dopo 2 s senza spostarsi di 60 u (`stuckTime`, `stuckRadius` in `data/race.ts`), anche premendo tasti a caso o nessuno. Prima il conto ripartiva a ogni rilascio. Sterzo bloccato alla ripartenza: causa probabile, non riprodotta, il menu degli accenti di macOS; disattivato nell'app, e comunque vince l'ultima direzione premuta.
- **Campionato in rete:** chi ospita sceglie dopo "Ospita una partita" fra gara singola, campionato e ripresa. Il campionato sta solo sul suo computer, negli stessi salvataggi di quelli locali: uno salvato in locale si può riprendere in rete e viceversa. Alla ripresa ognuno sceglie il proprio pilota (`Lobby.roster`, `pick`), proposto in base a nome e colore. Fra una gara e l'altra si parte quando tutti scelgono "Prossima gara". L'ospite dice solo quali miglioramenti vuole: chi ospita rifà gli acquisti (`outfit` in `sim/championship.ts`) e rifiuta quelli non pagabili. Chi manca è guidato dal PC, tiene punti e premi, e può rientrare quando finisce la gara in corso.
- I record sul giro in rete ora si salvano solo sul computer di chi li ha fatti (prima chi ospita registrava anche quelli degli ospiti, con il nome sbagliato). Anche suoni e messaggi di chi ospita sono solo per i suoi giocatori.

## Problemi aperti

- **Campionato in rete:** provato solo con due copie su questo Mac, non su due computer, né con più giocatori per computer.
- L'auto di chi manca è guidata dal PC con calma ma al passo pieno del livello: può fare più punti del suo proprietario.

- A Intermedio con più giocatori l'IA rincorre il primo degli umani: chi è più lento può trovarsi un gruppo più veloce. Da provare.
- I record sul giro non distinguono il meteo: in pratica si battono solo sull'asciutto.


- L'audio è stato misurato, non ascoltato: timbro e volumi li giudica l'utente, compresi pubblico, pioggia e menu.
- Alcuni browser non attivano l'audio con il solo controller: serve un tasto o un clic.
- La taratura della difficoltà si basa su giocatori simulati: va confermata da persone vere, soprattutto ragazzi alle prime armi.
- Fra sole IA, a Super Pro in campionato la pole vince fra il 30% e il 45% delle gare (12 campionati simulati): chi sta davanti si supera con fatica. A Base circa il 5%. Il campione è di solito uno dei piloti con più talento.
- **App Windows compilata ma mai avviata:** serve un PC Windows. L'app Mac è stata avviata, ma senza l'avviso di sicurezza che compare a chi la scarica dal browser.
- `npm audit` segnala vulnerabilità solo negli strumenti di compilazione (electron-builder), non nel gioco.
- Su questo Mac con CPU rallentata 4 volte: mediana 8-9 ms per fotogramma, 95° percentile 11-12 ms, anche con pioggia forte e neve. La scheda grafica non è stata rallentata: resta da provare un portatile con grafica integrata.
- Partite a 2-4 provate solo con comandi simulati, un controller vero alla volta.

- Controller Xbox provato dall'utente: funziona.
- Supportata la disposizione "standard" dei browser (Xbox, PlayStation, simili). Volanti e controller con disposizione propria richiedono la schermata di riassegnazione dei comandi.
- Fps misurati solo su questo Mac (circa 120), non su un portatile con grafica integrata.
- Provato solo in Chrome.
