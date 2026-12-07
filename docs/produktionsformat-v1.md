# Neural Fuzz Bridge · Produktionsformat 1

Das Visual Production Studio übernimmt JSON-Aufträge aus ChatGPT oder anderen Quellen per Dateiimport. Die Medien bleiben auf dem Gerät. Eine importierte Produktion kann bearbeitet und wieder als JSON gespeichert werden.

1. Speichere den JSON-Auftrag als Datei mit der Endung `.json`.
2. Öffne das Studio und wähle die Datei unter **Auftrag importieren**.
3. Wähle die referenzierten Bild-, Video- und Audiodateien unter **Medien für JSON auswählen**. Die Dateinamen müssen exakt übereinstimmen.
4. Starte die Vorschau. Die Engine meldet fehlende oder unlesbare Medien, bevor sie die Aufnahme beginnt.

## Vollständige Beispiele

- [FuzzBroadcast-Demo](../examples/fuzzbroadcast-demo.json) mit drei Szenen, Intro, Schlagzeile, Ticker, Abspann und Satire-Hinweis. Das Beispiel lässt sich ohne zusätzliche Dateien importieren und abspielen.
- [Produktion mit Medien und zwei Tonspuren](../examples/neural-fuzz-produktion.json). Verwende eigene Testmedien namens `buehne.jpg`, `logo.png`, `licht.mp4`, `musik.m4a` und `stimme.wav` oder passe die Dateinamen im JSON an. Das Repository enthält keine dazugehörigen Produktionsmedien.

## Felder

Der Auftrag ist ein JSON-Objekt. Alle unten aufgeführten Felder sind erforderlich, außer `satire`. Leere Listen sind zulässig, sofern keine Mindestanzahl angegeben ist. Zeitangaben sind Sekunden als JSON-Zahlen. Szenen werden in Listenreihenfolge abgespielt.

| Feld | Inhalt |
| --- | --- |
| `version` | Ganzzahl `1`. Andere Versionen werden mit einer Meldung abgelehnt. |
| `export` | `resolution` ist `480`, `720` oder `1080`. `format` ist `"9:16"`, `"16:9"` oder `"1:1"`. Die App bevorzugt MP4, sofern der Browser es aufzeichnen kann. |
| `scenes` | 1–24 Szenen bei maximal 180 Sekunden Gesamtdauer. |
| `audio` | 0–8 Spuren mit `media`, `role` (`"music"` oder `"voice"`), `start` (Zeit ab Projektbeginn) und `volume` (0–1). |
| `satire` | Optionale boolesche Einstellung. `true` zeichnet einen dauerhaften Hinweis im Video. |

### Szene

| Feld | Inhalt |
| --- | --- |
| `media` | Lokaler Dateiname eines Bildes oder Videos, oder `null` für einen generierten Hintergrund. |
| `duration` | 1–60 Sekunden. Video wird ab Anfang abgespielt, auf die Szenendauer begrenzt und zeigt bei früherem Clipende das letzte Bild. Für Ton separate Audiospuren einbinden. |
| `fit`, `x`, `y`, `scale` | `fit` ist `"contain"`, `"cover"` oder `"manual"`. `x` und `y` liegen bei −1 bis 1, `scale` bei 0,25 bis 3. Position und Größe gelten bei manueller Anpassung. |
| `transition` | `type` ist `"cut"`, `"fade"` oder `"dissolve"`. `duration` ist 0,1–3 und höchstens die halbe Szenendauer. Der Übergang beginnt mit der neuen Szene und verlängert das Projekt nicht. Überblenden nutzt das letzte gezeichnete Bild der vorigen Szene. |
| `texts` | Bis zu 12 Objekte mit `text` (1–180 Zeichen), `start`, `end` und `position` (`"top"`, `"middle"`, `"bottom"`, `"ticker"`). |
| `layers` | Bis zu sechs Bildebenen mit `media`, `x`, `y`, `width`, `opacity`, `start`, `end`. Positionen und Deckkraft liegen bei 0–1, Breite bei 0,05–0,9 als Anteil der Bildbreite. |
| `effects` | `preset` ist `"none"`, `"drift"`, `"cyber"` oder `"stage"`. `intensity` liegt bei 0–1. `reactive` ist boolesch und aktiviert Audioeffekte für das jeweilige Preset. |

Text- und Ebenenzeiten laufen relativ zum Szenenbeginn. Das Ende muss nach dem Start und spätestens am Szenenende liegen. Die Reihenfolge der Bildebenen bestimmt die Überlagerung. Texte werden darüber gezeichnet. Dateinamen dürfen keinen Pfad enthalten. Das Studio lädt keine Medien-URLs aus dem Auftrag.

## Anschluss für eine spätere KI-Integration

`studio/project.mjs` definiert Validierung und Zeitachse unabhängig von der Oberfläche. Ein künftiger Adapter kann ein JSON-Objekt erzeugen und es vor der Übergabe an dieselbe Validierung übergeben. Die Medienzuordnung kann weiterhin lokal erfolgen. Diese Phase bindet keine externen Konten, Netzwerkanfragen für Medien oder Modelle und keine bezahlten Dienste ein.
