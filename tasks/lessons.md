# Lezioni

- **Non far provare il gioco nella finestra di Chrome comandata dall'automazione.** Può simulare il focus e quindi non segnalare quando la finestra lo perde: i tasti restano premuti. Chiudere quella scheda dopo le verifiche e dare all'utente l'indirizzo da aprire nel suo browser.
- **Non inviare tasti finti in una finestra che l'utente può usare**, e rilasciarli sempre a fine prova.
- **Ogni input "tenuto premuto" ha bisogno di vie di rilascio** (focus perso, scheda nascosta, ripartenza). Vale anche per il gamepad in fase 3.
- **La difficoltà si tara sulle persone, non solo sull'IA.** Controllare che i livelli siano davvero diversi in tempo sul giro e provarli con giocatori simulati di capacità diversa (inesperto, occasionale, bravo) prima di consegnare.
- **Un parametro può non avere effetto sulla pista in uso** (la quota in curva sull'ovale veloce): misurarlo.
- **Suoni:** un'onda semplice con il tono che sale sembra una moto o un ronzio. Per un'auto servono gli scoppi irregolari dei cilindri, le risonanze e marce lunghe. Non potendo ascoltare, offrire più varianti confrontabili al volo.
- **Soglie di suoni ed effetti:** misurare prima i valori reali in gara (qui scivolata e forza degli urti), poi tarare. Una soglia scelta a intuito aveva reso le derapate mute.
- **Aiuti alla guida:** devono completare l'azione del giocatore, mai sostituirla. Provare sempre anche il caso "nessuno tocca lo sterzo", non solo se i principianti vanno bene.

- **Seed indipendenti nelle misure.** Ripetere gli stessi seed su otto piste dà 40 gare indipendenti, non 320: la Lince sembrava vincere il 5% o il 14% a seconda del blocco. Usare seed diversi per ogni pista e guardare la dispersione prima di toccare il bilanciamento.
- **Il livello Base va provato su ogni pista**, non solo sull'ovale: con più curve il principiante simulato passava dal 4° al 9° posto.
- **Un comando che apre un programma di sistema può restare appeso** (anteprime di macOS): per vedere un disegno usare il browser.
- **Prima di correggere, isolare la causa con un esperimento piccolo.** Tre modifiche a intuito sui sorpassi non hanno cambiato nulla; una prova con due sole auto ha mostrato subito che su quattro piste la più veloce non passava mai.
- **Cambiare i sorpassi cambia il bilanciamento.** Quando il più veloce passa davvero, piccole differenze fra le auto decidono la gara: rimisurare modelli e livelli di difficoltà.
- **Decorare non è riempire.** Forme generiche sparse a caso sembrano senza senso: comporre un luogo riconoscibile (punti di riferimento, strade, acqua), poi riempire i vuoti.

- **Le schermate si guardano, non basta che il codice compili.** L'asfalto bagnato era quasi bianco per un segno invertito: nessun test lo vedeva.
- **Ciò che si anima deve avere una posizione iniziale** anche quando l'animazione è spenta (dettagli ridotti).
- **Ogni schermata deve rispondere ai tasti di conferma e di uscita**, anche le attese: se i comandi ovvi non fanno nulla, per chi gioca il gioco è bloccato. Provare i finali con tutti i tasti, non solo con quelli scritti nel suggerimento.

- **Tarare la difficoltà anche su chi va forte.** Avevo abbassato l'Intermedio guardando solo il giocatore simulato lento: l'utente ha finito per doppiare tutti. Regola: ogni modifica a un livello si misura con un pilota lento e uno bravo, guardando anche il distacco e i doppiati, e il giudizio dell'utente vale più della simulazione.
- **I salvataggi automatici si provano come gioca una persona in difficoltà:** tasti a colpi, a caso, nessun tasto. Il test con il gas sempre premuto passava, ma con i tasti a colpi l'auto restava a muro 197 volte su 200.
