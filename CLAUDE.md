# CLAUDE.md: Turbo Grid (titolo provvisorio)

Gioco arcade di corse con vista dall'alto, ispirato allo stile di *Super Off Road*, ma con monoposto di tipo Formula 1 e grafica moderna. L'intera pista è sempre visibile in una sola schermata fissa. Corrono 12 auto: da 1 a 4 guidate da persone sullo stesso computer, le altre dal PC.

## 1. Requisiti irrinunciabili

1. La pista è tutta a schermo: niente scrolling, niente split screen.
2. In gara ci sono sempre 12 auto: da 1 a 4 umani, le altre guidate dall'IA (da 11 a 8).
3. Due modalità: **Gara singola** (pista a scelta) e **Campionato** (tutte le piste in sequenza, con classifica a punti).
4. Almeno 6 auto selezionabili, con caratteristiche che si sentono davvero alla guida.
5. Cinque livelli di difficoltà: Base, Intermedio, Avanzato, Pro, Super Pro.
6. Guida immediata e divertente: è un arcade, non un simulatore. In caso di dubbio, la giocabilità prevale sul realismo.
7. Nomi, loghi, livree, piloti e circuiti sono di fantasia. Non usare marchi F1, team reali, né grafica o suoni di Super Off Road.

## 2. Stack tecnico

- **TypeScript** in modalità `strict`, **Vite**, **PixiJS** (rendering WebGL), **Vitest** (test).
- Il gioco gira nel browser desktop (Chrome, Edge, Firefox, Safari recenti), senza server.
- Fisica e IA scritte nel progetto: nessun motore fisico esterno.
- Audio con Web Audio API, suoni sintetizzati da codice.
- Grafica procedurale (vettori, texture generate, particelle). Nessun asset esterno senza licenza verificata e approvazione dell'utente.
- Usa le versioni stabili correnti e controlla la documentazione della versione installata prima di usare le API di PixiJS.
- Non aggiungere altre dipendenze a runtime senza chiedere.

### Comandi da predisporre

| Comando | Scopo |
|---|---|
| `npm run dev` | Avvio in sviluppo |
| `npm run build` | Controllo dei tipi e build di produzione |
| `npm test` | Test automatici |
| `npm run lint` | Lint |
| `npm run sim` | Gare simulate senza grafica, con risultati in CSV (sezione 10) |

## 3. Architettura

```
src/
  core/      loop a passo fisso, RNG con seed, macchina a stati delle schermate
  sim/       fisica, collisioni, giri, classifica, regole di gara
  ai/        traiettoria, profilo di velocità, comportamento dei piloti
  data/      auto, piste, difficoltà, costanti di bilanciamento
  render/    pista, auto, effetti, HUD
  ui/        menu e schermate
  input/     tastiera e gamepad
  audio/     motore, effetti, mixer
  storage/   salvataggi
  net/       gioco in rete locale: messaggi, chi ospita, ospiti
  i18n/      testi (italiano predefinito, inglese)
desktop/     app Electron per Mac e Windows, connessioni di rete
scripts/     simulatore da riga di comando, prova dell'app
tests/
```

Regole:

- `sim/`, `ai/` e `data/` **non importano mai** PixiJS, DOM o audio. Devono funzionare in Node.
- Simulazione a **passo fisso di 120 Hz**, rendering interpolato e indipendente dal refresh del monitor.
- La simulazione è deterministica: stesso seed e stessi input danno lo stesso risultato. In `sim/` e `ai/` non usare `Math.random()` né l'orologio di sistema.
- Umani e IA producono lo stesso tipo di comando: `{ throttle, brake, steer, boost }`. La fisica non sa chi guida.
- La simulazione emette eventi (urto, sorpasso, giro completato, boost); grafica e audio li ascoltano.
- Tutti i valori di bilanciamento stanno in `data/`, non sparsi nel codice.

## 4. Mondo di gioco e fisica

Spazio logico fisso di **1920 × 1080 unità**, scalato alla finestra mantenendo le proporzioni 16:9.

Valori di partenza, da rifinire provando il gioco:

| Parametro | Valore |
|---|---|
| Dimensioni auto | 40 × 18 u |
| Larghezza pista | 110-130 u |
| Velocità massima di riferimento | 420 u/s |
| Accelerazione iniziale | 260 u/s², decrescente con la velocità |
| Frenata | 500 u/s² |
| Accelerazione laterale massima su asfalto | 450 u/s² |
| Durata di un giro | 12-22 s |

Modello di guida:

- Scomponi la velocità in componente longitudinale e laterale rispetto all'auto. L'aderenza riduce quella laterale fino a un limite; oltre il limite l'auto scivola.
- La derapata deve essere leggibile e controllabile, mai un testacoda casuale.
- Lo sterzo dipende dalla velocità: nullo da fermi, pronto a velocità media, più stabile ad alta velocità.
- **Scia:** dietro un'altra auto, fino a +4% di velocità massima.
- **Boost:** +20% di velocità massima per circa 1,2 s; 3 cariche ogni 5 giri (3, 6 o 9 per gara), uguali per tutti.

Superfici:

| Superficie | Aderenza | Velocità massima |
|---|---|---|
| Asfalto | 100% | 100% |
| Cordolo | 92% | 100% |
| Asfalto bagnato | 70% | 95% |
| Erba | 55% | 55% |
| Ghiaia | 45% | 40% |
| Pozzanghera (si forma in gara) | 60% | 93% |
| Lastra di ghiaccio (si forma in gara) | 42% | 100% |

Meteo, scelto prima della gara e uguale per tutte le auto (valori in `data/weather.ts`):

| Meteo | Aderenza e frenata | Accelerazione | Velocità massima |
|---|---|---|---|
| Sole, notte | 100% | 100% | 100% |
| Pioggia debole | 88% | 96% | 98% |
| Pioggia forte | 75% | 90% | 95% |
| Neve e ghiaccio | 62% | 82% | 92% |

- Si può anche scegliere "tipico della pista" (predefinito) o "a sorpresa". In campionato la sorpresa dipende dal seed, quindi non cambia ricaricando.
- Con pioggia e neve, durante la gara nascono pozzanghere o lastre di ghiaccio in punti casuali della pista; resta sempre un passaggio libero a lato.

Collisioni:

- Tra auto: approssima ogni auto con 3 cerchi e risolvi con impulsi. Gli urti spostano e rallentano, ma non eliminano nessuno.
- Con i muri: rimbalzo smorzato. Un contatto radente costa poco, uno frontale molto.
- Le auto non devono mai attraversare i muri né restare incastrate. Se un'auto resta bloccata per 2 s (tasti premuti senza muoversi, o ferma fuori pista), riportala al centro della corsia con 1,5 s di immunità agli urti.
- Nessun danno permanente nella prima versione.

## 5. Auto

Sei modelli, ciascuno con **30 punti totali** (scala 1-10), così nessuno è migliore in assoluto:

| Modello | Velocità | Accelerazione | Tenuta | Freni | Robustezza | Carattere |
|---|---|---|---|---|---|---|
| Falco | 9 | 6 | 5 | 5 | 5 | Imbattibile sui rettilinei |
| Vipera | 6 | 9 | 6 | 5 | 4 | Scatta in uscita di curva |
| Mantide | 5 | 6 | 9 | 7 | 3 | Regina delle piste tortuose |
| Toro | 6 | 5 | 5 | 6 | 8 | Vince i contatti |
| Lince | 6 | 6 | 6 | 6 | 6 | Equilibrata, per iniziare |
| Cometa | 8 | 7 | 4 | 4 | 7 | Veloce ma difficile |

- Converti i punti in moltiplicatori fisici con intervalli contenuti: circa ±6% per la velocità massima, ±15% per le altre voci. Una piccola correzione per modello (al massimo ±2%) li rende equivalenti nel complesso.
- La robustezza agisce su massa negli urti e velocità persa nei contatti.
- Ogni modello ha una sagoma riconoscibile dall'alto. Il colore si sceglie a parte. Più auto in gara possono usare lo stesso modello, mai la stessa combinazione di colore e numero.

## 6. Piste

Otto piste di fantasia, definite come dati (`data/tracks/`), non come codice:

| # | Nome | Tema | Caratteristica |
|---|---|---|---|
| 1 | Ovale del Sole | Deserto | Semplice, per imparare |
| 2 | Porto Vecchio | Città sul mare | Curve ad angolo retto, muri vicini |
| 3 | Bosco Nero | Foresta | Curve veloci in sequenza |
| 4 | Neon City | Città di notte | Luci al neon, chicane |
| 5 | Passo Alpino | Montagna | Tornanti stretti |
| 6 | Laguna | Tropicale | Tratti bagnati |
| 7 | Vulcano | Lava e roccia | Larghezza variabile, ghiaia insidiosa |
| 8 | Gran Finale | Stadio notturno | Tracciato a otto con ponte |

Formato: punti di controllo di una spline chiusa, larghezza in ogni punto, zone di superficie, muri, linea di partenza, 12 posizioni in griglia, checkpoint, tema grafico. Da questi dati si derivano geometria, collisioni, traiettoria IA e miniatura per i menu.

Vincoli da controllare con un validatore automatico:

- tutto il tracciato sta nello schermo e non finisce sotto l'HUD;
- i tratti non contigui non si sovrappongono (salvo il ponte);
- nessuna curva ha raggio troppo stretto per la larghezza della pista;
- la griglia contiene 12 auto senza sovrapposizioni.

Per il ponte, assegna a ogni tratto un livello: le auto si toccano solo se sono sullo stesso livello e l'ordine di disegno segue il livello.

## 7. Intelligenza artificiale e difficoltà

1. Precalcola per ogni pista una traiettoria ideale (curvatura minima entro i bordi).
2. Calcola il profilo di velocità con un passaggio in avanti (accelerazione) e uno all'indietro (frenata), in base alla singola auto.
3. Il pilota segue un punto davanti a sé sulla traiettoria, regolando sterzo, gas e freno.
4. Per sorpassi e difesa sceglie tra più traiettorie parallele, evitando le auto vicine.
5. Usa il boost quando conviene: rettilinei, uscite di curva, attacco.

Ogni pilota IA ha nome e personalità (aggressività, costanza, uso del boost), con piccole variazioni. Il gruppo non deve muoversi come un trenino.

| Parametro | Base | Intermedio | Avanzato | Pro | Super Pro |
|---|---|---|---|---|---|
| Quota della velocità massima sui rettilinei | 74% | 80% | 90% | 96% | 100% |
| Quota della velocità limite in curva | 66% | 75% | 90% | 97% | 100% |
| Differenza di passo fra il migliore e il peggiore | 14% | 10% | 7% | 5% | 3% |
| Errori medi per giro | 1,5 | 1,0 | 0,5 | 0,2 | 0,05 |
| Aggressività nei sorpassi | Minima | Bassa | Media | Alta | Molto alta |
| Uso del boost | Casuale | Semplice | Buono | Molto buono | Ottimale |
| Uscite di pista per auto e per gara | 0,35 | 0,30 | 0,25 | 0,20 | 0,12 |
| Attesa di chi è indietro | 14% | 8% | 3% | No | No |
| Rincorsa di chi è davanti | 3% | 20% | 2% | No | No |
| Calo di potenza dell'umano, per gara | 10% | 12,5% | 15% | 17,5% | 20% |
| Aiuti all'umano | Sterzo e frenata | Frenata leggera | No | No | No |

- Con poca aderenza (pioggia, neve) l'IA usa una parte in più del margine lasciato da queste quote, altrimenti i livelli facili diventano troppo facili (`difficultyUnder` in `data/weather.ts`). Mai oltre il 100%.
- La compensazione del distacco modifica la velocità che l'IA *cerca* di tenere, mai i limiti fisici dell'auto.
- **L'IA non bara**, nemmeno a Super Pro: stessa fisica, stesso boost, stesse regole.
- **Imprevisti dell'IA:** ogni tanto le auto guidate dal PC escono di pista, hanno un calo di potenza temporaneo o si ritirano per guasto. Un'auto ritirata accosta, non ostacola nessuno e viene classificata in fondo.
- **Calo di potenza per gli umani:** in ogni gara ciascun giocatore ha una probabilità di perdere potenza per 3 s, poi il motore si riprende. Mai ritiri né uscite di pista decise dal gioco.
- Base deve essere vincibile da chi gioca per la prima volta, anche da ragazzini senza esperienza, con gli aiuti attivi; Super Pro deve impegnare un giocatore esperto.
- Gli aiuti correggono i comandi del giocatore, non guidano al suo posto: senza sterzare l'auto deve uscire di pista. Si possono disattivare. Con più giocatori la difficoltà è comune, gli aiuti sono individuali.

## 8. Regole di gara

- Giri: 5 (breve, predefinito), 10 (media) o 15 (lunga). Partenza con semaforo; chi parte in anticipo perde 1 s di accelerazione.
- Il giro vale solo passando tutti i checkpoint in ordine. Segnala il contromano.
- Classifica in tempo reale per giri completati e distanza percorsa lungo la pista.
- Quando tutti gli umani hanno finito, la gara prosegue al massimo 10 s; poi le posizioni restanti seguono l'ordine in pista.
- **Griglia, gara singola:** umani in fondo. **Campionato:** prima gara a sorteggio, poi ordine inverso di classifica.

Campionato:

- 8 gare, punti **25-18-15-12-10-8-6-4-2-1** ai primi 10, zero all'11° e al 12°. A parità contano le vittorie, poi i secondi posti e così via.
- Umani e IA mantengono auto e identità per tutto il campionato.
- **Officina tra le gare:** i premi in denaro comprano miglioramenti (velocità, accelerazione, tenuta, freni; massimo 3 livelli ciascuno) e cariche boost extra. Anche l'IA spende con le stesse regole. L'officina si può disattivare all'inizio.
- I miglioramenti devono contare, senza rendere impossibile la rimonta a chi è indietro.
- Dopo ogni gara il campionato si può salvare (e viene comunque salvato in automatico). Dal menu iniziale si carica una partita salvata e si riprende dalla gara successiva.

## 9. Interfaccia, grafica e audio

### Schermate

Titolo → numero di giocatori → modalità → difficoltà → auto e colore (per ogni giocatore) → pista (solo gara singola) → gara → risultati → classifica e officina (campionato) → premiazione. Più pausa, opzioni, record sul giro e, nel menu iniziale, caricamento di un campionato salvato.

Ogni giocatore può scrivere il proprio nome (massimo 10 caratteri), da tastiera o da controller. Il nome compare in risultati, classifiche, record e salvataggi; in pista restano i marcatori P1-P4.

### Comandi

| Azione | Giocatore 1 | Giocatore 2 | Gamepad |
|---|---|---|---|
| Gas / freno | W / S | ↑ / ↓ | Grilletto destro / sinistro |
| Sterzo | A / D | ← / → | Levetta sinistra |
| Boost | Spazio | Invio | Pulsante inferiore |
| Pausa | Esc | Esc | Start |

- Sterzo relativo all'auto: sinistra gira l'auto alla propria sinistra. Tenendo premuto il freno da fermi si va in retromarcia.
- Usa `KeyboardEvent.code`, così i comandi non dipendono dal layout. Tasti riassegnabili.
- In giocatore singolo sono validi entrambi i set di tasti.
- Tutti i menu si usano da tastiera e gamepad. Gestisci lo scollegamento del gamepad mettendo in pausa.
- Molte tastiere non leggono tanti tasti insieme: suggerisci un gamepad nella schermata per più giocatori.
- Fino a 4 giocatori: ognuno sceglie il proprio dispositivo, cioè uno dei due set di tasti o un gamepad. Al massimo 2 giocano da tastiera; il terzo e il quarto usano un gamepad.

### Rete locale (solo app desktop)

- Da 2 a 4 persone in tutto, anche più di una per computer. Chi ospita calcola la gara e decide pista, difficoltà, giri, meteo; gli ospiti inviano i comandi e mostrano una copia.
- La pausa vale per tutti. L'auto di chi si scollega passa al PC. Se chi ospita chiude, la partita finisce.
- Campionato: si salva sul computer di chi ospita. Ognuno usa l'officina sul proprio schermo; si parte quando tutti sono pronti. Chi manca è guidato dal PC e può rientrare fra una gara e l'altra.
- Giocano insieme solo copie identiche (versione e commit). Ogni dato ricevuto va controllato prima dell'uso.

### Direzione artistica

- Aspetto di un diorama moderno: colori saturi, luci e ombre morbide, forme pulite. **Non** pixel art.
- Asfalto con grana, traiettoria gommata, cordoli, erba, tribune, alberi e dettagli animati a tema.
- Auto con ombra, ruote anteriori che sterzano, luci dei freni, fiamma del boost.
- Effetti: segni di gomma persistenti, fumo, scintille, polvere, schizzi, coriandoli. Bagliori nelle piste notturne. Vibrazione dello schermo leggera e disattivabile.
- **La leggibilità viene prima degli effetti.** Le auto umane si riconoscono subito: contorno luminoso e marcatore P1-P4.
- HUD compatto ai bordi: posizione, giro, boost, tempo e classifica dei 12. Non copre mai la pista.
- Non affidare informazioni al solo colore: aggiungi numeri o simboli.

### Audio

Motore con tono legato alla velocità, sgommate, urti, boost, semaforo, pubblico e musica originale semplice. Volumi separati per musica ed effetti. Avvia l'audio solo dopo la prima azione dell'utente.

## 10. Qualità e verifiche

**Prestazioni:** 60 fps stabili a 1080p con 12 auto ed effetti su un portatile con grafica integrata. Riusa gli oggetti delle particelle; disegna gli sfondi statici una sola volta.

**Test automatici minimi:**

- determinismo della simulazione;
- conteggio dei giri, checkpoint saltati, contromano;
- classifica, punti e spareggi;
- collisioni senza attraversamento dei muri alla velocità massima con boost;
- validità di tutte le piste;
- 12 auto IA completano 5 giri su ogni pista e a ogni difficoltà;
- salvataggio, ripresa e gestione di dati corrotti.

**Simulatore di bilanciamento:**

```
npm run sim -- --track all --difficulty pro --races 200 --seed 1 --out results.csv
```

Una riga per auto e per gara: `race_id, seed, track, difficulty, driver, car, grid, finish, best_lap, total_time, collisions, resets`. Ruota auto, piloti e posizioni in griglia per non confondere gli effetti.

Obiettivi:

- a parità di pilota, ogni modello vince tra l'8% e il 30% delle gare sull'insieme delle piste, corretto per il numero di presenze;
- il tempo medio sul giro migliora a ogni livello di difficoltà;
- meno di 0,2 riposizionamenti per auto per gara.

## 11. Piano di sviluppo

Procedi una fase alla volta. A fine fase il gioco deve essere avviabile. **Fermati, riassumi cosa provare e attendi conferma prima di continuare.**

| Fase | Contenuto | Completata quando |
|---|---|---|
| 1. Guida | Progetto, loop, pista 1, un'auto, tastiera | Guidare da soli è già divertente |
| 2. Gara | Superfici, muri, urti, giri, IA di base, 12 auto | Si completa una gara di 5 giri contro 11 IA |
| 3. Più giocatori | Da 2 a 4 giocatori, assegnazione di tastiera e gamepad, HUD, semaforo, risultati | Da 2 a 4 persone finiscono una gara insieme |
| 4. Contenuti | 6 auto, 8 piste, 5 difficoltà, menu completi | Ogni combinazione è giocabile; piste e IA superano i test |
| 5. Campionato | Punti, classifica, officina, salvataggi | Un campionato arriva alla premiazione, anche dopo una ripresa |
| 6. Aspetto e suono | Temi, luci, particelle, audio, animazioni | Raggiunti direzione artistica e 60 fps |
| 7. Rifinitura | Bilanciamento con il simulatore, opzioni, accessibilità, README | Raggiunti gli obiettivi della sezione 10 |

La fase 1 è la più importante: non passare oltre finché la guida non convince. Fino alla fase 5 basta una grafica semplice ma ordinata.

## 12. Come lavorare

- All'inizio di ogni sessione leggi `PROGRESS.md`; a fine lavoro aggiornalo con stato, decisioni prese e problemi aperti.
- Prima di ogni fase proponi un piano breve.
- Prima di dichiarare finito un lavoro esegui `npm run lint`, `npm test` e `npm run build`. Se hai un browser a disposizione, avvia il gioco e controlla schermata e console.
- Non dichiarare verificato ciò che non hai provato: la sensazione di guida la giudica l'utente. Indica quali costanti modificare per regolarla.
- Codice e identificatori in inglese; testi del gioco in `i18n/`; comunicazione con l'utente in italiano.
- Commit piccoli e descrittivi, se il progetto è un repository git.
- Per i dettagli non specificati scegli la soluzione più semplice coerente con la sezione 1 e annotala in `PROGRESS.md`. Chiedi solo se la scelta cambia il gioco in modo sostanziale.

### Fuori ambito per ora

Multiplayer via internet, dispositivi mobili, editor di piste, pit stop, usura gomme, danni permanenti, meteo che cambia durante la gara, replay.
