# Eigene 3D-Modelle

Lege `.glb`-Dateien in diesen Ordner und ordne sie in `models.json` einem Platz zu:

```json
{
  "king": "mein-koenig.glb",
  "die": { "file": "wuerfel.glb", "keepColors": true }
}
```

Ohne `keepColors` färbt HugoGames das Modell in der Spielerfarbe. Mit `keepColors` bleiben die Farben des Modells. Größe und Standfläche werden automatisch angepasst.

| Platz | Verwendet in |
| --- | --- |
| `king` `queen` `rook` `bishop` `knight` `pawn` | Schach, Startseite |
| `disc` | 4 Gewinnt |
| `stone` `crown` | Dame, Mühle-Bild |
| `die` | Kniffel, Startseite. Das Modell braucht die 1 oben, die 2 vorn (+z) und die 3 rechts (+x), eine Kantenlänge und den Mittelpunkt im Ursprung. |
| `keg` `ball` `ship` `cross` `ring` | Bilder von Tombola, Bingo, Schiffe versenken, Tic-Tac-Toe |

Geeignet sind unbewegte Modelle ohne Draco- oder Meshopt-Komprimierung, möglichst unter 2 MB und 50.000 Dreiecken. Pro Datei wird die erste Farbtextur verwendet.
