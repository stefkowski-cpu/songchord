# Entwicklungsrichtlinie: SongChord & RubiChord

Verbindlich für alle Entwicklungsassistenten (ChatGPT, Claude Code und weitere).
Diese Richtlinie gilt bei jeder neuen Anforderung, Fehlerkorrektur, Optimierung und Erweiterung.

## Produktgrenzen

| Edition | Repository | Profil |
|---|---|---|
| SongChord | `stefkowski-cpu/songchord` | Private Nutzung, KI- und URL-Import, NAS-Synchronisation, Familienfreigabe. |
| RubiChord | `stefkowski-cpu/Rubichords` | Kommerzielle Edition: Local-first, manuelle Eingabe, Copy & Paste, Dateiimport; keine KI-/Web-Importe, keine NAS-Anbindung. |

Der Produktname lautet **RubiChord** (Repository: Rubichords). Die Repositories sind unabhängig und besitzen getrennte Versionshistorien, App-Identitäten, Datenbanken, Speicherkennungen und Caches.

## 1. Vor jeder Änderung: Kategorien prüfen

**A – Beide Editionen (Regelfall):** Allgemeine UI-, UX-, Funktions-, Musik-, Qualitäts- und Performanceverbesserungen, einschließlich Songkatalog, Editor, Import bereitgestellter Texte und Dateien, Drag & Drop, Undo/Redo, Transponieren, Akkordgenerator, Instrumente/Klänge, Jam Board, Recorder, Chord Player, Teleprompter, Cover, Navigation, Barrierefreiheit, allgemeine PWA-Fehler. Immer beide Codebasen gezielt aktualisieren und testen, auch wenn der Auftrag nur in einem Repository begonnen wurde. Unterschiedliche Infrastruktur berücksichtigen.

**B – Nur SongChord:** Private Infrastruktur und private Sonderfunktionen (NAS, Synchronisation, Familienfreigabe, H15, bestehende KI-/Web-Import-Integration, lokale private Automatisierungen). Nur im SongChord-Repository ändern. RubiChord darf keine privaten Infrastruktur-, Zugangs- oder Suchmodule übernehmen.

**C – Nur RubiChord:** Ausschließlich kommerzielle bzw. produktspezifische Anforderungen (Branding, Lizenzen, Kauf/Premium, Stores, kommerzielles Onboarding, Marketing, Support, rechtliche Anforderungen und abweichende Speicher-/Backup-Architektur). Nur im Rubichords-Repository ändern. Allgemein nützliche Funktionen bleiben Kategorie A, auch wenn die ursprüngliche Idee aus der kommerziellen Edition stammt.

Eindeutige Kategorie selbständig bestimmen; nur bei wesentlicher Unklarheit nachfragen. Eine einseitige Umsetzung sachlich begründen. Explizite aktuelle Nutzeranweisungen (z. B. nur eine Edition ändern) haben Vorrang.

## 2. Umsetzung und GitHub

1. Beide aktuellen GitHub-Stände prüfen, insbesondere parallele Arbeit anderer Assistenten und lokale ungesicherte Änderungen.
2. Kategorie A/B/C benennen und Umfang festlegen.
3. Änderungen separat auf Basis des jeweiligen aktuellen Stands implementieren; keine ganze Edition über die andere kopieren, keine Git-Historie spiegeln, keine privaten Daten übertragen.
4. Je betroffener Edition passende Regressionstests ausführen; gemeinsame Funktionen müssen in beiden gleichwertig nutzbar bleiben. Produktgrenzen zusätzlich überprüfen.
5. Nur die betroffenen Repositories mit eigenen Commits aktualisieren und die Remote-Commits verifizieren. Bei A sind beide GitHub-Aktualisierungen Bestandteil der Aufgabe; falls eine nicht möglich ist, klar als offen melden, niemals stillschweigend auslassen.
6. Eigenständige Versionsnummern und Versionshistorien pflegen. Keine fremden Änderungen überschreiben, keine Force-Pushes. Falls konkurrierende Änderungen einen sicheren Stand verhindern, neu prüfen und nötigenfalls Rücksprache halten.

## 3. Schutz der privaten Infrastruktur

Allgemeine Funktions- und UI-Updates dürfen weder NAS-Backend noch Datenbank, gespeicherte Songs, Konfiguration, Familiencode, API-Key, Zertifikate, Reverse Proxy, Router oder DSM verändern. Keine Zugangsdaten anfordern, protokollieren, committen oder übertragen. Bestehende private Funktionen nicht unbeabsichtigt entfernen.

SongChord-NAS-Updates nach dem vereinbarten Verfahren: direkt einfügbares PowerShell-Skript, SSH mit Nutzeranmeldung vor Ort, bekannte Ausgangsversion und Prüfsummen prüfen, Backup der betroffenen Dateien, bei Abweichung ohne Änderungen abbrechen, Ergebnis samt SSH-Exit-Code anzeigen und in Windows-Zwischenablage kopieren. Keine unnötigen Dienstneustarts. Backend-/Infrastrukturänderungen, Dienstneustart oder kostenpflichtige API-Tests nur nach ausdrücklicher Freigabe, wenn diese nicht bereits konkret erteilt wurde. Kein NAS-Update für reine Dokumentationsänderungen.

## 4. Kommerzielle Edition

RubiChord bleibt ohne Entwickler-Cloud, NAS, KI-/automatisierte Webseitenimporte und private Infrastruktur. Lokale Daten, eigene bzw. zur Verarbeitung berechtigt bereitgestellte Inhalte, explizite Dateiimporte und Backups. Keine geschützten Beispiel-Songs oder ungeprüften Assets mitliefern. Lizenz-, Datenschutz-, App-Store- und Backup-Anforderungen berücksichtigen; `COMMERCIAL_CHECKLIST.md` bei relevanten Änderungen pflegen.

GitHub-Aktualisierung bedeutet hier Code-Commit/Push, nicht öffentliche Veröffentlichung. Keine neue Netlify-/GitHub-Pages-Veröffentlichung, keine App-Store-Veröffentlichung, keine kostenpflichtigen Dienste oder Monetarisierung eigenständig aktivieren. Vorhandene Hosting-Einstellungen nicht ungefragt verändern.

## 5. Abschlussbericht (verbindlich)

- Änderung und Kategorie A/B/C mit kurzer Begründung.
- Je Edition: umgesetzt / bewusst nicht betroffen / offen; Versionsstand, Commit-Link und Testergebnis.
- Relevante Einschränkungen, Unterschiede und ungetestete Bereiche nennen.
- NAS-Update erforderlich? Wenn ja, nach obigem Verfahren bereitstellen, ansonsten explizit nicht erforderlich.
- Bei RubiChord relevante offene Release-Punkte aus der kommerziellen Checkliste beachten.

Ziel: Gemeinsame musikalische Funktionen und Bedienqualität bleiben langfristig gleichwertig, während private Infrastruktur und kommerzielle Besonderheiten strikt getrennt bleiben.
