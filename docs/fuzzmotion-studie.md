# FuzzMotion · Machbarkeitsstudie

**Empfehlung für einen ersten Prototyp.** Ein 2.5D-Rig aus transparenten Bildebenen lässt sich mit dem vorhandenen Canvas-2D-Renderer umsetzen. Eine feste Projektzeit steuert die Bewegungen. Die Ausgabefläche bleibt dieselbe, sodass sich das Rig später in Vorschau und Export integrieren lässt.

| Funktion | Ansatz für den Prototyp |
| --- | --- |
| Bewegliche Bildebenen | Torso, Kopf, Augenlider, Mund, linkes/rechtes Ohr und linker/rechter Flügel als getrennte PNGs. Jede Ebene erhält Drehpunkt, Reihenfolge und Bewegungslimits. |
| Kopf und Atmung | Geglättete Keyframes für Neigung und Verschiebung des Kopfs. Langsame periodische Skalierung für Atmung. Gesichtsebenen erben die Kopfbewegung. |
| Augen und Mund | Geschlossene und offene Lider als austauschbare Sprites. Drei bis fünf Mundbilder für geschlossen, leicht offen und offen, bei Bedarf ergänzt um gerundete Mundformen. |
| Lippenbewegung | Sprachspur separat auswerten. Geglättete Lautstärke mit Schwellwerten und Hysterese steuert, wie weit sich der Mund öffnet. Damit entsteht Sprechbewegung. Für erkennbare Vokale und Konsonanten braucht es zeitlich markierte Mundformen, etwa als importierte Cue-Datei. |
| Flügel und Ohren | Gestaffelte Drehachsen, dämpfende Keyframes und leicht versetzte Bewegungen. Vorder- und Rückebenen berücksichtigen Verdeckungen. |

## Auswahl kostenloser Technologien

| Technologie | Lizenz und Eignung auf dem iPhone | Rechenaufwand |
| --- | --- | --- |
| Canvas 2D und Web Audio | Browser-APIs ohne zusätzliche Bibliothekslizenz. Entspricht den APIs des bestehenden Studios. Marcels Phase-1-Clip belegt Canvas-Aufnahme für dieses Gerät und einen konkreten Clip. Ein Rig ist auf dem Gerät noch zu messen. | Gering für wenige Sprites und einfache Transforms. Große Texturen und mehrere transparente Vollbildflächen erhöhen Speicherbedarf und Renderzeit. |
| PixiJS 8 | MIT. Sprite-Hierarchien, Masken und GPU-Effekte. WebGL als erster Prüfpfad für Safari. Renderer, Export und Kontextverlust auf einem echten iPhone prüfen. | Gut für viele Sprites. Große Filterflächen und zusätzliche Renderpasses können den Gewinn aufheben. [Lizenz](https://github.com/pixijs/pixijs/blob/dev/LICENSE) · [Renderer](https://pixijs.com/8.x/guides/components/renderers) |
| Three.js | MIT. Geeignet für echte räumliche Schichten, Kameraperspektive oder ein späteres 3D-Rig. Aktuelle WebGL-Renderer setzen WebGL 2 voraus. Safari unterstützt WebGL 2 seit Version 15, GPU-Speicher und Leistung bleiben geräteabhängig. | Mehr Aufwand für Szene, Materialien und Renderziele. Für einfache Sprite-Rigs erst bei konkretem 3D-Bedarf wählen. [Lizenz](https://github.com/mrdoob/three.js/blob/dev/LICENSE) · [Renderer](https://threejs.org/docs/#api/en/renderers/WebGLRenderer) · [Kompatibilität](https://developer.mozilla.org/en-US/docs/Web/API/WebGL2RenderingContext#browser_compatibility) |
| MediaPipe Face Landmarker | Apache-2.0 für den Projektcode. Lizenzen einzelner Modellartefakte vor der Bündelung separat prüfen. Optional für kameragesteuerte Gesichtsbewegungen. Die Videoanalyse liefert Gesichtsparameter und kann synchron den UI-Thread blockieren. | Höher wegen Modell-Inferenz. Worker oder Vorberechnung mit gedrosselter Bildrate evaluieren. [Lizenz](https://github.com/google-ai-edge/mediapipe/blob/master/LICENSE) · [Web-Dokumentation](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker/web_js) |

## Messplan

1. Einen frei verwendbaren Testcharakter mit acht Bildebenen erstellen. Einen zehnsekündigen Clip mit Sprache, Blinzeln, Kopfneigung und Flügelbewegung rendern.
2. Auf Marcels iPhone zunächst 480p, danach 720p testen. Exportzeit, tatsächliche Bildrate, Frame-Lücken, Speicherabbrüche, Tonversatz und Wiedergabe in Dateien dokumentieren.
3. Dieselbe Szene ohne Rig exportieren und als Ausgangswert vergleichen. PixiJS oder Three.js erst prüfen, wenn ein konkreter Renderingbedarf sichtbar wird.
4. Das Layout der Cue-Datei und die Zuordnung der Mundbilder separat testen. Lautstärkegesteuerter Mund und erkannte Sprachlaute sind getrennte Abnahmekriterien.

WebGL 2 und Projektlizenzen wurden anhand der verlinkten Quellen geprüft. Es wurde kein FuzzMotion-Prototyp gebaut und kein Gerätebenchmark durchgeführt.
