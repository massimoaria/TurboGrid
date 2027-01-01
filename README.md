<p align="center"><img src="docs/icon.png" width="128" alt="Icona di Turbo Grid"></p>

<h1 align="center">Turbo Grid</h1>

<p align="center">Dodici monoposto, otto piste, tutto in una sola schermata.</p>

<p align="center">Creato da <a href="https://massimoaria.com"><b>Massimo Aria</b></a> e <b>Lorenzo Aria</b></p>

<p align="center"><a href="https://massimoaria.github.io/TurboGrid/play/"><b>Prova subito nel browser</b></a> · <a href="https://github.com/massimoaria/TurboGrid/releases/latest"><b>Scarica per Mac e Windows</b></a> · <a href="https://massimoaria.github.io/TurboGrid/">Sito</a></p>

![Gara sotto la pioggia a Neon City](docs/neonCity.jpg)

Turbo Grid è un gioco arcade di corse con vista dall'alto. La pista è sempre tutta visibile e la guida è immediata: si parte in pochi secondi, da soli o con gli amici.

- **Da 1 a 4 giocatori** sullo stesso computer, oppure su più computer della stessa rete locale. Le altre auto le guida il PC.
- **Gara singola o campionato** in otto gare, con punti, officina per migliorare l'auto e salvataggio dopo ogni gara.
- **Sei auto** con caratteri diversi e **otto piste**, dal deserto alla città di notte.
- **Cinque livelli di difficoltà**, da Base (con aiuti alla guida) a Super Pro.
- **Meteo a scelta:** sole, notte, pioggia debole o forte, neve. Durante la gara si formano pozzanghere e lastre di ghiaccio.
- In italiano e in inglese.

| | |
|---|---|
| ![Schermata iniziale](docs/title.jpg) | ![Ovale del Sole](docs/sunOval.jpg) |
| ![Passo Alpino con la neve](docs/alpinePass.jpg) | ![Laguna](docs/lagoon.jpg) |

## Installazione

Scarica il file per il tuo computer dalla pagina [Releases](https://github.com/massimoaria/TurboGrid/releases/latest). Le app non hanno una firma digitale a pagamento, quindi al primo avvio il sistema mostra un avviso.

### Mac (Apple silicon, da M1 in poi)

1. Scarica il file `.dmg`, aprilo e trascina **Turbo Grid** nelle Applicazioni.
2. Apri il gioco. Se macOS lo blocca, chiudi l'avviso.
3. Vai in **Impostazioni di Sistema → Privacy e sicurezza** e scegli **Apri comunque**.

### Windows (64 bit)

1. Scarica il file `.exe` e aprilo.
2. Se compare l'avviso di Windows, scegli **Ulteriori informazioni → Esegui comunque**.
3. Segui l'installazione.

## Come si gioca

1. Scegli **Gara singola** o **Campionato**, poi difficoltà, giri e meteo.
2. Nel garage ogni giocatore entra premendo il proprio tasto di boost, poi sceglie nome, auto e colore.
3. Al semaforo non tenere premuto il gas: chi parte in anticipo perde un secondo.

**Qualche consiglio**

- Usa il **boost** sui rettilinei: ne hai 3 ogni 5 giri.
- Resta **in scia** a un'altra auto per guadagnare velocità.
- Erba e ghiaia rallentano molto: meglio frenare prima che uscire di pista.
- Se è la prima volta, comincia con la **Lince**, l'**Ovale del Sole** e il livello **Base**.

### Comandi

| Azione | Giocatore 1 | Giocatore 2 | Controller |
|---|---|---|---|
| Gas / freno | W / S | ↑ / ↓ | Grilletto destro / sinistro |
| Sterzo | A / D | ← / → | Levetta sinistra |
| Boost | Spazio | Invio | A / ✕ |
| Pausa | Esc | Esc | Start |

Da fermi, il freno fa andare in retromarcia. I tasti si cambiano in **Opzioni → Tasti di guida**. Alla tastiera si gioca al massimo in due: il terzo e il quarto giocatore usano un controller.

### Le auto

| Auto | Velocità | Accelerazione | Tenuta | Freni | Robustezza | Carattere |
|---|---|---|---|---|---|---|
| Falco | 9 | 6 | 5 | 5 | 5 | Imbattibile sui rettilinei |
| Vipera | 6 | 9 | 6 | 5 | 4 | Scatta in uscita di curva |
| Mantide | 5 | 6 | 9 | 7 | 3 | Regina delle curve |
| Toro | 6 | 5 | 5 | 6 | 8 | Vince i contatti |
| Lince | 6 | 6 | 6 | 6 | 6 | Equilibrata, per iniziare |
| Cometa | 8 | 7 | 4 | 4 | 7 | Veloce ma difficile |

### Le piste

1. **Ovale del Sole:** semplice, per imparare
2. **Porto Vecchio:** curve ad angolo retto e muri vicini
3. **Bosco Nero:** curve veloci in sequenza
4. **Neon City:** chicane fra le luci della notte
5. **Passo Alpino:** tornanti stretti di montagna
6. **Laguna:** attenzione ai tratti bagnati
7. **Vulcano:** la pista si stringe e la ghiaia frena
8. **Gran Finale:** tracciato a otto con ponte

## Giocare in rete locale

Gara singola o campionato, da 2 a 4 persone in tutto. Serve l'app per Mac o Windows, la stessa versione su tutti i computer.

1. Uno sceglie **Rete locale → Ospita una partita**, poi gara singola o campionato.
2. Gli altri scelgono **Rete locale** e la partita dall'elenco. Se non compare, scrivono l'indirizzo che chi ospita vede nel garage.
3. Ognuno entra nel garage con il proprio dispositivo. Quando tutti sono pronti si parte.

In campionato:

- ognuno usa l'officina sul proprio computer; la gara parte quando tutti hanno scelto **Prossima gara**;
- la partita si salva sul computer di chi ospita. Per continuare un altro giorno: **Ospita una partita → Riprendi un campionato**, poi ognuno sceglie il proprio pilota;
- l'auto di chi manca la guida il PC. Chi si è scollegato può rientrare: riprende il suo pilota dalla gara successiva.

Se il sistema chiede il permesso di usare la rete, va accettato (su Windows: "Reti private"). Il gioco usa la porta 47810, TCP e UDP. Alcune reti di scuole e alberghi isolano i computer: lì non funziona.

## Sviluppo

Serve Node.js 24 o successivo.

```
npm ci
npm run dev       # nel browser
npm test
npm run lint
npm run sim -- --difficulty pro --races 20   # gare simulate, risultati in CSV
npm run app       # app desktop
npm run package   # installer per il sistema in uso, nella cartella release/
```

## Installer per Mac e Windows

Li compila GitHub (`.github/workflows/package.yml`) per macOS con Apple silicon e Windows a 64 bit:

- **a mano:** scheda Actions → Package → Run workflow. I file restano allegati all'esecuzione per 7 giorni;
- **con una versione:** `npm version patch`, poi `git push --follow-tags`. I file compaiono nella pagina Releases.

## Note

Nomi, auto, piloti e circuiti sono di fantasia. Grafica e suoni sono generati dal codice.

## Autori

Turbo Grid è un gioco di **[Massimo Aria](https://massimoaria.com)** e **Lorenzo Aria**.

## Licenza

[MIT](LICENSE)
