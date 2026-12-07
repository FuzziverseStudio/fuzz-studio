# Audioimport im Visual Production Studio

## Ursache

Die Felder für Musik und Stimme führten im Dateidialog nur `audio/*` auf. Danach verlangten sowohl die Registrierung als auch die JSON-Validierung einen passenden MIME-Typ. Die iOS-Dateien-App und ihre Dokumentanbieter können Dateien mit leerem oder generischem Typ übergeben. So konnte eine gültige Datei vor der Decodierung abgewiesen werden. Die Rückmeldung erschien im Vorschauabschnitt weiter oben und war beim Dateiauswählen leicht zu übersehen. Welchen MIME-Typ das betroffene iPhone tatsächlich geliefert hat, konnte ich nicht auslesen.

## Änderung

- Die Dateiauswahl nennt MP3, WAV, M4A und AAC ausdrücklich und lässt weiterhin andere Audioformate zu, wenn der Browser sie dekodieren kann. Eine bekannte Dateiendung reicht für die Zuordnung als Audio. Erst die erfolgreiche lokale Decodierung bestätigt den Import und liefert die Dauer.
- Die Audiodatei wird im Musik- oder Sprachabschnitt mit Dateiname, Dauer und einer Schaltfläche für **Abspielen / Pause** angezeigt. Die Lautstärke wirkt in der Vorschau und im Export. Fehlermeldungen für leere, zu große, beschädigte und unlesbare Medien erscheinen nahe am jeweiligen Dateifeld.
- Musik und Stimme werden auf einer gemeinsamen Audiozeitachse nach ihrer Startzeit geplant. Die Visuals folgen dieser Zeitachse. Bei einer Abweichung von mehr als 250 ms richtet das Studio einen sichtbaren Videoclip wieder an seiner Szenenzeit aus. Der Recorder erhält die gemischte Audiospur. Die bestehende MP4-Priorität und der WebM-Rückfall gelten weiterhin.
- Derselbe Importpfad verarbeitet die zum JSON-Auftrag ausgewählten Audiodateien. Die Bearbeitung und das Audio bleiben im Browser. Das klassische Studio unter `/` ist unverändert.

## Geprüft

Die gesamte Node-/Playwright-Suite lief unter Chromium 156 auf Linux erfolgreich. Automatisch erzeugte MP3-, PCM-WAV-, AAC/M4A- und AAC/ADTS-Dateien wurden mit leerem oder generischem MIME-Typ beziehungsweise `video/mp4` als M4A-Typ importiert. Die Prüfung deckte Namens- und Daueranzeige, Play/Pause, einen defekten WAV-Import und JSON-Medienzuordnung ab. Für einen MP4-Export bestätigten FFprobe und FFmpeg eine Audiospur und das Audiosignal nach der geplanten Verzögerung von 0,5 Sekunden. Die gemischten Tonspuren und die Phase-1-Regressionen wurden ebenfalls erneut getestet.

**Der Fix wurde weder in Safari noch in Chrome auf einem echten iPhone getestet.** Der Picker-Test setzt den Dateityp im Desktop-Browser gezielt. Er überprüft den Umgang der App mit diesen Daten, ersetzt jedoch nicht den iOS-Dateidialog oder die nativen Codec-Pfade.

## Gerätetest

1. Die Testversion in Safari und anschließend in Chrome auf dem iPhone öffnen. Unter **Musik hinzufügen** oder **Stimme hinzufügen** über **Dateien** je eine MP3-, WAV-, M4A- und AAC-Datei auswählen.
2. Prüfen, ob beim Import Dateiname und Dauer erscheinen. **Abspielen** und **Pause** antippen und die Lautstärke ändern.
3. Eine Startzeit von 0,5 Sekunden setzen und einen kurzen Clip in 480p als MP4 exportieren. Die Datei in der Dateien-App abspielen und prüfen, ob der Ton hörbar und der Einsatz zeitlich passend ist.
4. Bei einem Fehler Browser, iOS-Version, Endung und den Wortlaut der Meldung notieren.
