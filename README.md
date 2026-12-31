# Turbo Grid

Gioco arcade di corse con vista dall'alto: 12 monoposto, 8 piste, da 1 a 4 giocatori sullo stesso computer. Gara singola o campionato, cinque livelli di difficoltà, meteo a scelta.

Tutto è di fantasia: nomi, auto, piloti e circuiti. Grafica e suoni sono generati dal codice.

## Comandi

| Azione | Giocatore 1 | Giocatore 2 | Controller |
|---|---|---|---|
| Gas / freno | W / S | ↑ / ↓ | Grilletto destro / sinistro |
| Sterzo | A / D | ← / → | Levetta sinistra |
| Boost | Spazio | Invio | A / ✕ |
| Pausa | Esc | Esc | Start |

I tasti di guida si cambiano in Opzioni → Tasti di guida. Il terzo e il quarto giocatore usano un controller.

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
- **con una versione:** `npm version patch`, poi `git push --follow-tags`. I file finiscono in una release in bozza, da pubblicare.

Le app non sono firmate con un certificato a pagamento, quindi al primo avvio il sistema avvisa:

- **macOS:** Impostazioni di Sistema → Privacy e sicurezza → Apri comunque;
- **Windows:** Ulteriori informazioni → Esegui comunque.
