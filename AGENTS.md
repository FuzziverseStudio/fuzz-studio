# Entwicklungsregeln für FUZZYWARE ENGINE

Diese Regeln gelten für das gesamte Repository und alle KI-Programmieragenten. Marcel verantwortet die Freigabe zur Produktion.

1. Beginne mit dem aktuellen Stand von `main` und arbeite auf einem eigenen Entwicklungsbranch. Verwende einen ausdrücklich vorgegebenen Branchnamen. Pushe niemals direkt auf `main`, führe keinen Merge oder Force-Push ohne ausdrückliche Autorisierung durch und aktiviere keine automatische Veröffentlichung oder automatischen Merge.
2. Erstelle zur Prüfung einen Pull Request gegen `main`. Beschreibe Änderungen, Risiken, tatsächlich ausgeführte Tests und noch offene Prüfungen auf Deutsch. Warte vor dem Merge auf Marcels ausdrückliche Freigabe.
3. Priorisiere iPhone und Safari. Halte die Bedienung verständlich und teste über die normalen Bedienelemente. Erhalte bestehende Funktionen und die Kompatibilität mit vorhandenen Produktionsaufträgen. Dokumentiere beabsichtigte Abweichungen.
4. Verarbeite lokale Medien lokal. Aktiviere keine kostenpflichtigen APIs oder Dienste und kaufe keine Credits. Speichere keine Zugangsdaten, API-Schlüssel, privaten Produktionsmedien oder anderen vertraulichen Daten im öffentlichen Repository.
5. Prüfe neue oder geänderte Exportpfade mit tatsächlichen Testdateien. Überprüfe mindestens Container, Videospur und bei Export mit Ton die Audiospur. Teste Fehlerpfade und wiederholte Exporte. Beschreibe Browser, Betriebssystem und Testumfang.
6. Kennzeichne simulierte Browser-APIs und fehlende Geräteprüfungen ausdrücklich. Eine mobile Bildschirmgröße im Desktop-Browser ersetzt keinen Test auf echtem iOS. Behaupte nur Ergebnisse, die du tatsächlich erhalten hast.
7. Halte die App ohne Build und ohne externe Laufzeitabhängigkeiten nutzbar, bis Marcel einer Änderung dieses Betriebsmodells zustimmt. Halte technische Entscheidungen und Reproduktionsschritte im Repository nachvollziehbar.
