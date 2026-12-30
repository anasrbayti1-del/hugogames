# HugoGames

Zwölf Brett-, Karten- und Würfelspiele online gegen echte Menschen, dazu ein Marktplatz für Minecraft-Schematics und Map Arts.

## Online stellen

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/anasrbayti1-del/hugogames)

Der kostenlose Plan ist zum Ausprobieren: Er schläft nach 15 Minuten ohne Besuch ein, und bei jedem Neustart gehen Konten und Uploads verloren.

## Starten

Du brauchst [Node.js](https://nodejs.org) ab Version 22.13. Alles andere liegt bei.

```bash
npm start
```

Danach <http://localhost:3000> öffnen. Zum Ausprobieren zu zweit ein normales und ein privates Browserfenster nehmen und zwei Konten anlegen. Im selben WLAN erreichen andere Geräte die Seite nur, wenn `PUBLIC_ORIGIN` auf die Adresse deines Rechners zeigt, zum Beispiel `http://192.168.1.20:3000`.

| Befehl | Zweck |
| --- | --- |
| `npm start` | Server starten |
| `npm run dev` | Starten und bei Änderungen am Server neu laden |
| `npm run demo` | Mit Beispielinhalten auf Port 3100 starten, getrennt von der echten Datenbank (Ordner `data-demo`) |
| `npm test` | Alle automatischen Tests |
| `npm run admin -- Spielername` | Einem bestehenden Konto Adminrechte geben |
| `node scripts/demo-schematic.js haus.schem` | Beispieldatei für den Marktplatz erzeugen |

## Veröffentlichen

1. `.env.example` nach `.env` kopieren und ausfüllen. `PUBLIC_ORIGIN` muss genau der Adresse im Browser entsprechen, sonst lehnt der Server Anmeldungen und Live-Verbindungen ab.
2. Betreiberangaben (`OPERATOR_…`) eintragen. Sie erscheinen in Impressum und Datenschutz.
3. Einen Server mieten, auf dem dauerhaft ein Node-Prozess laufen darf. Reiner Webspace und Serverless-Dienste reichen nicht, weil laufende Spiele eine stehende Verbindung brauchen.
4. HTTPS davorschalten und `TRUST_PROXY=1` setzen. `docker compose up -d` startet HugoGames zusammen mit Caddy, das die Zertifikate selbst holt. Vorher `HUGO_DOMAIN` in `.env` setzen.
5. Den Ordner `data/` regelmäßig sichern. Darin liegen Datenbank, Schematics und Vorschaubilder.

Vor dem Start klären: siehe `docs/VOR-DEM-START.md`.

## Startbild und Logo

Die Originale liegen unverändert in `public/assets/brand/` als `home.png` und `logo.png`. Die `.webp`-Dateien und Icons daneben sind nur verkleinerte oder komprimierte Fassungen davon. Wer das Bild tauscht, muss auch diese neu erzeugen.

## Taler

Preise auf dem Marktplatz sind in Talern, einer reinen Spielwährung ohne Geldwert. Startguthaben und Belohnung für Siege stehen in `server/modules/coins.js`, der Startwert zusätzlich als Standardwert in `server/db.js`.

## Eigene 3D-Modelle

Dateien nach `public/assets/models/` legen und in `models.json` eintragen. Details stehen in `public/assets/models/LIESMICH.md`.

Weiteres zum Aufbau: `docs/ARCHITEKTUR.md`
