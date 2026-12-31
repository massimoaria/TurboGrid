# Lezioni

- **Non far provare il gioco nella finestra di Chrome comandata dall'automazione.** Può simulare il focus e quindi non segnalare quando la finestra lo perde: i tasti restano premuti. Chiudere quella scheda dopo le verifiche e dare all'utente l'indirizzo da aprire nel suo browser.
- **Non inviare tasti finti in una finestra che l'utente può usare**, e rilasciarli sempre a fine prova.
- **Ogni input "tenuto premuto" ha bisogno di vie di rilascio** (focus perso, scheda nascosta, ripartenza). Vale anche per il gamepad in fase 3.
