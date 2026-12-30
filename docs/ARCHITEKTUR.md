# Aufbau

```
server/
  index.js            HTTP, WebSocket, Sicherheitsheader, Aufräumarbeiten
  config.js, db.js    Einstellungen aus .env, SQLite mit Migrationen
  bus.js              Live-Verbindungen und Benachrichtigungen
  games/              Ein Regelwerk pro Datei, ohne Wissen über Netz oder Datenbank
  modules/            Konten, Freunde, Erfolge, Räume, Marktplatz, Support
  lib/                Router, Prüfungen, Passwörter, NBT- und Schematic-Leser
public/
  js/gl/              Eigene WebGL-Engine, Figuren, 3D-Tische, GLB-Lader
  js/games/           Eine Ansicht pro Spiel
  js/views/           Seiten (home.js: Startseite und Spieleübersicht)
  css/site.css        Startbild, Karten, Marktplatz; base.css enthält Farben und Grundbausteine
  js/lib/             Zustand, Verbindung, Bausteine
test/                 Regeltests und Tests gegen einen echten Server
```

## Grundsätze

- **Der Server entscheidet.** Der Browser schickt nur Zugwünsche. `view(state, seat)` gibt jeder Person nur das, was sie sehen darf. Fremde Karten und Schiffe verlassen den Server nicht.
- **Spielstände sind reines JSON.** Sie werden etwa jede Sekunde gespeichert und überstehen einen Neustart.
- **Nur echte Gegner.** Es gibt im Code keine Stelle, die für jemanden zieht. Wer die Bedenkzeit überschreitet, steigt aus.
- **Keine Dienste von außen.** Schriften, 3D und Klänge kommen vom eigenen Server.

## Ein neues Spiel ergänzen

1. `server/games/<name>.js` mit `id, name, tagline, min, max, minutes, turnSeconds, rules, create, move, active, view, leave` anlegen. Spiele im festen Takt nutzen `tickMs` und `tick` statt `turnSeconds`.
2. In `server/games/index.js` eintragen.
3. Ansicht in `public/js/games/` schreiben und in `public/js/games/index.js` mit Farbe eintragen.
4. Stillleben in `public/js/gl/props.js` unter `still` ergänzen.
5. In `test/games.test.js` unter `pick` einen Zufallszug ergänzen. Der Test spielt dann 150 Partien.

Räume, Matchmaking, Statistik, Rangliste und Erfolge funktionieren danach ohne weitere Änderung.

## Wertung

Elo mit Start bei 1000. Bei mehr als zwei Personen wird jede Gewinnerin gegen jeden Verlierer gerechnet und der Betrag geteilt. Gewertet wird nur in offenen Räumen und bei der Gegnersuche.

## Grenzen

Ein Prozess verwaltet alle Räume im Arbeitsspeicher. Für mehrere Server nebeneinander müssten Räume und `bus.js` auf einen gemeinsamen Dienst wie Redis umziehen.

## Gäste

Spielen geht ohne Konto: `POST /api/auth/guest` legt einen Nutzer mit `guest=1` an. Routen mit `member: true` (Marktplatz, Freunde, Einstellungen) lehnen Gäste ab. Runden mit Gästen zählen nicht für Wertung und Taler. Registriert sich ein Gast, wird sein Datensatz zum Konto und die Statistik bleibt. Nach sieben Tagen ohne Aktivität räumt der Server Gäste weg.
