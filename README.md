# SongChord mega – NAS-Synchronisation & URL-Import

Die eigenständige PWA bleibt auf GitHub Pages erreichbar: https://stefkowski-cpu.github.io/songchord/

## Verhalten

- Song-Neusuche: Beim Tippen werden ab zwei Zeichen nach 250 ms Pause Titel, Interpreten und Cover aus dem öffentlichen Deezer-Verzeichnis angezeigt. Varianten wie Remaster, Mixes und Takes werden pro Interpret zusammengefasst. Beim Tippen fallen keine KI-Suchanfragen an. Jede Zeile bietet „Selbst suchen“ und „KI-Import“. Selbst suchen zeigt die ersten bis zu fünf organischen DuckDuckGo-Treffer mit Titel, Domain, „Im Browser öffnen“ (Original im separaten Browser-Tab) und „KI-Import“ (exakt diese URL). Die Linkliste bleibt im App-Modal. Der zentrale Link öffnet jederzeit die unveränderte DuckDuckGo-Suche extern. Verweigert DuckDuckGo den Abruf (z. B. HTTP 202), startet der neue Client ausdrücklich eine einmalige alternative KI-Websuche über den vorhandenen API-Key. Deren echte zitierte URLs werden als KI-Websuche gekennzeichnet (nicht als DuckDuckGo-Treffer); bei erfolgreichem DuckDuckGo-Abruf fallen keine KI-Suchkosten an. Schlagen beide Suchwege fehl, bleibt der externe Link und bei Bedarf der URL-Import verfügbar. Der direkte KI-Import der Song-Zeile prüft dieselben fünf Treffer auf der NAS, lädt jede Quelle für den Vergleich einmal ab und wählt eine einzelne passende Akkordversion. Nur wenn keine passende Quelle nutzbar ist, folgt einmalig eine zusätzliche KI-Websuche. Fehler werden konkret angezeigt; gesperrte Seiten werden nicht umgangen. Bei Abbruch oder Verwerfen des Entwurfs bleibt die vorherige Trefferliste einschließlich Suchbegriff erhalten. KI-geprüfte Zeilen werden nicht erneut pauschal als Werbung oder akkordloser Text beanstandet; normale Bearbeitung und Speichern bleiben möglich.

- Importprüfung: Die Ausgangstonart stammt aus der Songquelle oder wird aus den erkannten Akkorden geschätzt und kann korrigiert werden. Die Auswahl der Zieltonart transponiert die angezeigten Chords einschließlich Slash-Bass unmittelbar; Dur/Moll und Kapo bleiben bei der Transposition unverändert. Gespeichert wird exakt die Vorschau mit der gewählten Zieltonart. Bei fehlenden Akkorden muss die Ausgangstonart manuell festgelegt werden.

- Navigation: Das Plus im Kopf des Songkatalogs öffnet „Neuer Song“ (Live-Suche, manuelle Eingabe, weitere Importmöglichkeiten). Der Zurück-Pfeil führt in den Katalog; solange dort eine Suche offen ist, bringt „Zurück zu den Treffern“ genau dorthin zurück. Der Songkatalog zeigt gespeicherte Songs wahlweise nach Interpreten gruppiert (Standard, einklappbar), nach Ordnern oder als eine Liste mit Filter und Sortierung. Ein nicht gefundener lokaler Suchbegriff kann zur Songsuche übernommen werden. Der Katalog bleibt die Startansicht. Der neue DuckDuckGo-Endpunkt erfordert ein gemeinsam aktualisiertes Frontend und SongChord-Backend. DSM-, Netzwerk- und Zugangskonfiguration bleiben unverändert.

- Songs (einschließlich Bilder, Akkorde, Notizen und Verlauf) werden wie bisher lokal gespeichert. Ordner werden ebenfalls synchronisiert.
- Zusätzlich kann jedes Gerät eine gemeinsame Bibliothek auf einer **privaten Synology im H15-WLAN** nutzen. Die NAS wird nicht öffentlich freigegeben.
- Unterwegs funktionieren lokale Songs und manuelle Importe unverändert. Änderungen werden angezeigt und beim nächsten Abgleich übertragen. **Jetzt synchronisieren** startet den Abruf und Upload; beim Öffnen, Zurückkehren in die Übersicht und periodisch im Vordergrund wird ebenfalls abgeglichen.
- Die NAS-Erreichbarkeit ist das Erkennungskriterium: Browser stellen den WLAN-Namen (SSID) nicht zuverlässig bereit. Die Netzbegrenzung muss durch NAS/Router-Firewall und private DNS-/IP-Konfiguration erfolgen. Ein VPN mit Zugang zur NAS wäre technisch ebenfalls erreichbar; für eine strikte WLAN-Grenze VPN/andere Netze ausschließen.
- Konflikte werden pro Datensatz ermittelt. Bei zwei abweichenden Bearbeitungen bleibt die NAS-Version und eine lokale Kopie mit „(Sync-Konflikt)“ erhalten. Wenn ein Gerät löscht und das andere gleichzeitig bearbeitet, bleibt die Bearbeitung erhalten (gegebenenfalls als Kopie). Die letzten 20 vorherigen Serverstände liegen zusätzlich in SQLite.
- Synchronisation läuft nur in der Übersicht/Einstellungen, nicht während einer Songbearbeitung oder bei offenen Dialogen. Der Browser bleibt maßgeblich für noch nicht synchronisierte Bearbeitungen; bei Speichermangel wird der Abgleich angehalten.
- GitHub Pages und die auf der NAS installierte PWA besitzen getrennte lokale Browser-Speicher. Beide verbinden sich unabhängig per NAS-Adresse und Verbindungscode mit derselben Bibliothek. Der erste Abgleich führt beide Bestände zusammen, statt ein Gerät zu überschreiben. Bei einem frisch verbundenen Gerät ohne Abgleichverlauf können alte, inzwischen gelöschte Songs wieder aufgenommen werden. Vor dem ersten Abgleich empfiehlt sich ein JSON-Backup auf jedem Gerät. Nur eine aktive SongChord-Registerkarte pro Browser-Origin verwenden, insbesondere beim Bearbeiten.
- Direktimport: öffentliche URL eingeben, NAS ruft abrufbaren HTML-/Textinhalt ab; OpenAI wählt vorhandene Songzeilen aus, statt Lyrics oder Akkorde zu erfinden. Die bestehende Prüfansicht bleibt obligatorisch. URLs mit Zugriffsschutz, ausschließlich dynamisch nachgeladenen Inhalten oder gesperrtem Abruf funktionieren möglicherweise nicht. Kein Umgehen von Zugangssperren. Nur berechtigt nutzbare Inhalte importieren.
- API-Key ausschließlich auf der NAS. Die App speichert lediglich den davon getrennten NAS-Verbindungscode lokal.
- Weitere Importmöglichkeiten (ältere KI-Suche mit Vorschau): Freies Suchfeld für Songtitel mit oder ohne Interpret (auch in beliebiger Reihenfolge). „KI-Import“ startet die KI-Quellensuche, prüft die Seiten und delegiert die automatische Auswahl an den vorhandenen KI-Vergleich. Die manuelle DuckDuckGo-Suche ist hiervon unabhängig. Bis zu sechs belegte Treffer werden geprüft; nur öffentlich abrufbare Seiten mit erkannter Akkord-/Textstruktur werden angezeigt. Liefert die erste Suche ausschließlich ungeeignete Quellen, versucht die Oberfläche einmalig eine weitere KI-Suche mit Ausschlusshinweisen für die bisherigen Domains (best effort; keine Garantie, dass Suchanbieter die Hinweise berücksichtigen). Der Suchbegriff bleibt unverändert sichtbar. Bei einem späteren HTTP-Zugriffsfehler verschwindet die betroffene Quelle. Ein weiterer KI-Suchaufruf verursacht gegebenenfalls zusätzliche API-Kosten; keine Zugriffssperren werden umgangen. Jeder Treffer zeigt vor dem Import die erkannten Akkorde, verfügbaren Songinformationen und Abschnitte sowie, wenn verfügbar, eine kurze echte Textprobe. „Webseite prüfen“ öffnet die Originalseite in einem eigenen, abgeschirmten Browser-Modal, direkt neben „KI-Import starten“. Sofern eine Seite die Einbettung nicht gestattet (oder nur HTTP unterstützt), öffnet der im Modal verbleibende Link „Im Browser öffnen“ die Originalseite in einem separaten Tab. Es wird keine Webseite über einen Proxy umgeschrieben oder eine Zugriffssperre umgangen. Das Modal bietet „Nicht geeignet“ und „KI-Import starten“ für genau diese Quelle. „Nicht geeignet“ entfernt die Quelle aus der aktuellen Suche, ohne einen Import aufzurufen. „Besten Treffer prüfen“ zeigt die vorab geprüfte Version in KI-Suchrangfolge. „KI-Import starten“ wählt genau die angezeigte Quelle. „KI-Import abbrechen“ invalidiert die laufende Anfrage für die App und leert die Suchliste; eine bereits gestartete Server-/KI-Anfrage kann bis zu ihrem Ende weiterlaufen und Kosten verursachen. Die Suchanfrage bleibt im Eingabefeld. Ein später verworfener Entwurf kehrt zur vorhandenen Trefferliste zurück und blendet seine Quelle aus, ohne den Song zu speichern oder erneut zu suchen. Die KI entfernt Werbung und Navigation, übernimmt keine erfundenen Inhalte und zeigt den Entwurf mit Quellenlink und Bild zur Prüfung. Titelvarianten und Schreibfehler werden toleriert; bei einem Fehler bleibt die Liste erhalten. Die Websuche und der gewählte Import verursachen API-Kosten, die Vorschau benötigt keinen weiteren KI-Aufruf. Nur berechtigt nutzbare Inhalte importieren.
- Songbild: zuerst öffentliche Bildmetadaten der ausgewählten Seite, danach bis zu zwei andere Treffer, zuletzt ein exakt nach Titel und Interpret passender Cover-Art-Archive-/MusicBrainz-Katalogtreffer (nur öffentliche Metadaten; kein weiterer API-Key). Nur begrenzte JPEG/PNG/WebP/GIF-Dateien mit plausiblen Bildmaßen werden heruntergeladen, lokal zugeschnitten und vor dem Speichern als austauschbarer Bildvorschlag angezeigt. Bildquelle wird beim Song mitgespeichert. Bildabruf erfolgt best effort; bei fehlendem Bild bleibt der manuelle Bilddialog verfügbar. Kein Umgehen von Zugriffsbeschränkungen.

## Einfache Gerätekopplung

Auf einem bereits verbundenen Gerät unter Einstellungen → NAS-Synchronisation einmal einen **Familiencode** festlegen (6 bis 32 Zeichen, Ziffern oder Wörter, Groß-/Kleinschreibung egal). Neue Geräte geben ihn im H15-WLAN einmalig ein und sind danach dauerhaft verbunden; die NAS-Adresse ist vorbelegt und unter „Manuelle Verbindung / erweiterte Einstellungen“ änderbar. Der Code gilt, bis er geändert wird. Auf der NAS liegt nur ein gesalzener Hash in der SQLite-Datenbank. Nach zehn Fehlversuchen ist die Eingabe zehn Minuten gesperrt. Ein neuer Code trennt bereits verbundene Geräte nicht; dafür `token` in der Konfiguration ändern. Dies ist eine Familienbibliothek, kein Mehrbenutzer-/Rollen-System. NAS-Dienst und App müssen beide auf diesem Stand sein.

## Synology-Installation (DSM, DS214play)

Benötigt: Python **3.8 oder neuer**, DSM-Reverse-Proxy mit vertrauenswürdigem HTTPS-Zertifikat und eine im eigenen Netz auflösbare NAS-Adresse. Kein Docker, keine pip-Pakete nötig. Die konkrete DSM-/Python-Version und die HTTPS-Erreichbarkeit müssen am Gerät geprüft werden. Der Dienst ist unabhängig von anderen NAS-Projekten.

1. Repository als ZIP herunterladen und entpacken (z.B. nach `/volume1/songchord-app`). Das Verzeichnis muss `index.html`, `songchord-nas.js`, die Icons, `sw.js` und `nas/server.py` enthalten.
2. Separates, nicht öffentlich freigegebenes Datenverzeichnis anlegen, z.B. `/volume1/songchord-data`. SSH/Terminal zur Einrichtung oder DSM Aufgabenplaner nutzen. `python3 --version` prüfen. Rechte für den ausführenden DSM-Benutzer setzen, möglichst nur dieser Benutzer.
3. `nas/config.example.json` in das private Datenverzeichnis als `config.local.json` kopieren. Einen zufälligen, separaten NAS-Verbindungscode erzeugen:

   ```sh
   python3 -c "import secrets; print(secrets.token_urlsafe(32))"
   ```

   Dort Token, tatsächliche HTTPS-Origin (ohne abschließenden Schrägstrich und ohne Pfad) und Datenbankpfad eintragen. Der OpenAI-Key kann zunächst leer bleiben (Sync funktioniert ohne ihn); später lokal in `openai_api_key` eintragen. Den Key niemals im GitHub-Repository, Chat oder Frontend hinterlegen. Modell ist konfigurierbar; Standard `gpt-5.4-mini`. Eingaben zur KI werden an den OpenAI-Dienst übertragen, `store: false` gesetzt. API-Nutzung wird getrennt von ChatGPT Plus abgerechnet. Bei Bedarf Projektbudget/Alerts und API-Nutzungslimits einrichten.
4. Rechte der Konfigurationsdatei einschränken und Dienst zum Test im Terminal starten:

   ```sh
   chmod 600 /volume1/songchord-data/config.local.json
   python3 /volume1/songchord-app/nas/server.py --config /volume1/songchord-data/config.local.json
   ```

   Der Dienst hört standardmäßig nur auf `127.0.0.1:8766`. Er liefert ausschließlich die bekannten PWA-Dateien und die authentisierten API-Endpunkte aus. Keine Konfiguration oder Datenbank wird per HTTP veröffentlicht.
5. DSM Reverse Proxy einrichten: z.B. `https://songchord.<deine-private-domain>` Port 443 → `http://127.0.0.1:8766`. Die HTTPS-Adresse muss im H15-WLAN auf die private NAS-IP auflösen und auf allen Geräten ein gültiges, vertrauenswürdiges Zertifikat haben. Keine Router-Portfreigaben, keine öffentliche Reverse-Proxy-Freigabe; Firewall nur für das H15-Netz (Gastnetz/VPN ausschließen, wenn Zugriff strikt WLAN-gebunden sein soll). Origin der privaten NAS und `https://stefkowski-cpu.github.io` in `allowed_origins` eintragen. NAS-Dienst anschließend über den DSM-Aufgabenplaner als Startaufgabe mit geeignetem nicht privilegiertem Benutzer starten. Falls Python nicht im Aufgabenplaner-PATH liegt, vollständigen Pfad einsetzen. Neustart nach Konfigurationsänderungen.
6. Im Browser die NAS-PWA unter `https://songchord.<deine-private-domain>/songchord/` aufrufen. Unter Einstellungen -> NAS-Synchronisation Adresse (einschließlich `/songchord/`) und den NAS-Verbindungscode eintragen. Das gleiche auf der GitHub-PWA und jedem weiteren Gerät wiederholen. **Jetzt synchronisieren** betätigen. Der OpenAI-Key gehört NICHT in das Verbindungsfeld.
7. Test: Song und Bild auf Gerät A speichern; Gerät B abgleichen; WLAN ausschalten und Song lokal bearbeiten, WLAN wieder einschalten und abgleichen. Für URL-Import unter „Import“ im URL-Feld eine öffentliche Songseite eingeben.

### Browser und HTTPS

Die GitHub-PWA läuft über HTTPS. Ein direkter Aufruf einer unverschlüsselten NAS-API aus der GitHub-PWA kann durch Browser blockiert werden. Deshalb ist ein vertrauenswürdiger privater HTTPS-Endpunkt vorgesehen. Je nach Browser-/iOS-Version kann eine Freigabe für lokales Netzwerk erforderlich sein; manche Browser können Cross-Origin-Zugriffe auf private Netzwerke weiter einschränken. Dann bleibt der NAS-Zugang über dieselbe private HTTPS-Adresse im WLAN und der lokale GitHub-Zugang erhalten; keine Browser-Sicherheitsregeln deaktivieren. Die praktische Freigabe muss auf den tatsächlichen Geräten getestet werden.

### Datensicherung

SQLite-Datenbank im separaten Datenverzeichnis sichern (bei laufendem Prozess SQLite-Backup-API bzw. DSM-Aufgabe mit konsistentem Snapshot nutzen; nicht nur die Hauptdatei kopieren, wenn WAL aktiv ist). Vorhandene JSON-Exportfunktion zusätzlich nutzen. Konfigurationsdatei enthält Geheimnisse und muss gesondert geschützt werden. Die SQLite-Historie ist kein Ersatz für ein externes Backup.

### Alternative: direktes HTTPS ohne DSM-Reverse-Proxy

Der Backend-Dienst kann auch mit einem eigenen TLS-Zertifikat betrieben werden. Die private Konfigurationsdatei benötigt dafür `tls_cert` und `tls_key` (absolute Pfade), `bind` (private numerische NAS-IP), einen freien `port`, `allowed_networks` (z. B. das tatsächliche Heimnetz als CIDR) sowie den vollständigen HTTPS-Origin einschließlich Port in `allowed_origins`. Externe Bindings ohne TLS und explizite Subnetzfreigabe lehnt der Server ab. Das Zertifikat muss die private IP im Subject Alternative Name enthalten; die ausstellende CA muss auf den zugreifenden Geräten vertrauenswürdig sein. Keine private Schlüsseldatei in einem freigegebenen App-Verzeichnis speichern. Router-/NAS-Firewall und Gastnetz-/VPN-Trennung zusätzlich prüfen. Direktes HTTPS ersetzt den bisherigen laufenden HTTP-Dienst; nicht zwei Instanzen für die gleiche Bibliothek dauerhaft starten.

## Entwicklung / Tests

```sh
node tests/sync.test.js
node tests/pairing_ui.test.js
python3 -m unittest discover -s tests -v
```

Webseite und API können lokal unter `http://127.0.0.1:8766/songchord/` getestet werden; hierfür zusätzlich Origin `http://127.0.0.1:8766` freigeben. Loopback ist die einzige akzeptierte HTTP-Ausnahme. Ein echter OpenAI-Aufruf setzt einen konfigurierten Key voraus.

### H15: Vertrauenswürdige lokale SongChord-Adresse

Für neue Geräte ist `https://songchord-heim.synology.me:8794/songchord/` voreingestellt. Der DNS-Name muss intern auf die private NAS-IP zeigen; der DSM-Reverse-Proxy übernimmt das öffentlich vertrauenswürdige Zertifikat und leitet an den lokalen SongChord-Dienst weiter. Das Zugriffskontrollprofil lässt ausschließlich das Heimnetz zu; keine Router-Portfreigaben einrichten. Die vollständige neue Origin einschließlich Port muss zusätzlich in `allowed_origins` des NAS-Dienstes stehen. Bereits gespeicherte NAS-Adressen und Synchronisationsstände bleiben erhalten.

### H15: Aktualisierung ohne Änderung der NAS-Konfiguration

`nas/update.py` dient der gezielten Aktualisierung der vier Anwendungsdateien auf der vorhandenen H15-Installation. Es muss mit einem überprüften Commit und dem zugehörigen Manifest gestartet werden, prüft die bereits installierte Version, prüft vor dem Dateiaustausch mit einer echten Anfrage die Linkliste für „Good Luck, Babe!“ (Chappell Roan) einschließlich alternativer KI-Websuche, wenn DuckDuckGo den Abruf verweigert; es wird kein Song importiert oder gespeichert, bei KI-Fallback können API-Kosten entstehen, sichert den alten Anwendungscode und startet ausschließlich den SongChord-Dienst neu. Bei einem Fehler wird der vorherige Anwendungsstand wiederhergestellt. Die aktive Konfiguration, Datenbank, Familiencodes, API-Key, Zertifikate und Routereinstellungen werden nicht verändert.

Zusätzlicher UI-Test: `node tests/search_ui.test.js`. Die Tests simulieren Antworten der Websuche und den Import; ein Live-Test auf der tatsächlichen NAS bleibt erforderlich.

### H15: Diagnose

`nas/diagnose.py` liest auf der NAS nur aus: Dienst, Dateistand, Konfiguration (ohne Zugangsdaten auszugeben), Bibliothek, OpenAI-Modellzugriff und Heim-Adresse. Es ändert nichts.

`nas/diagnose-search.py` führt eine einzelne KI-Websuche für den Beispielbegriff „beatles hey jude“ aus (API-Kosten möglich) und prüft die Webseiten mit der vorhandenen NAS-Logik. Die Ausgabe nennt ausschließlich Diagnosedaten (Domain, Abrufstatus, erkannte Struktur, Zahl der Akkorde, Vorhandensein einer Textprobe), keine Zugangsdaten oder Songtexte. Der Server und gespeicherte Songs werden nicht verändert.


### H15: gemeinsames UI-Update (v39)

`nas/update-combined-ui.py` führt die Katalog- und Icon-Änderungen sowie die Live-Transponierung zusammen. Das Skript verlangt den unveränderten v37-NAS-Server und Client, kennt ausschließlich die freigegebenen v37/v38-UI-Stände und verifiziert alle sieben neuen statischen Dateien vor dem Austausch. Es sichert den alten Stand einschließlich Dateimetadaten. Nach erfolgreicher UI-Prüfung werden die fünf Icon-/Manifest-Dateien ersetzt; im Fehlerfall erfolgt ein Rollback. Kein Serverneustart, kein KI-Aufruf und keine Änderung an Konfiguration oder Bibliothek.

### v40 – GitHub-PWA-Verbindungsstabilisierung

Die im iPhone-Standalone-Modus beobachteten sporadischen Transportfehler bekommen einen einmaligen, begrenzten Wiederholungsversuch beim Bibliotheksabruf und beim Einlösen des Familiencodes (nur bei Netzwerkfehlern, nicht bei HTTP-Antworten oder Timeout). Bibliotheksschreibvorgänge, Codeänderungen und KI-Anfragen werden nicht automatisch wiederholt. Bei Fehlern bleiben lokale Songs erhalten; der Status unterscheidet eine akzeptierte Gerätefreigabe von einem noch ausstehenden Bibliotheksabgleich. Service-Worker-Cache und Script-Version sind v40.

Vorläufige Veröffentlichung ausschließlich über GitHub Pages. Die NAS bleibt auf v39 (`40de739842649a0ac422ff8414a7e246bb73a04b`); das dortige Installationsskript bleibt an diesen Commit gebunden. Keine Backend-/Router-/Zertifikatsänderungen oder Neustarts. Die Wirksamkeit der Wiederholung muss im iPhone-PWA-Modus bestätigt werden. Netlify ist nicht Bestandteil des Betriebs; Commit-Nachrichten enthalten `[skip netlify]`.

### v41 – tatsächliche iPhone-PWA und CORS-Header

Der externe Diagnosetest lieferte HTTP 401/400 im Standalone-Modus, v40 meldete auf dem iPhone aber weiterhin Transportfehler. Der Client verwendet explizites CORS und nur die erforderlichen Authorization-/Content-Type-Header (kein eigener Accept-Header). In den NAS-Einstellungen steht ein rein lesender Diagnosetest direkt in der installierten App bereit, mit Vergleich der Accept-Header und XMLHttpRequest, ohne Verbindungscodes, authentisierte Datenabfragen, Familiencodeversuche, Datenänderungen oder KI-Aufrufe. Die NAS bleibt vorerst unverändert auf v39; Veröffentlichung ausschließlich GitHub Pages mit `[skip netlify]`.

### v42 – umkehrbarer Service-Worker-Vergleich (GitHub Pages)

In v41 scheiterten alle NAS-Anfragen aus der installierten App mit aktivem Worker, während die separate Diagnose-PWA die API erreichte. In den NAS-Einstellungen kann daher vorübergehend ausschließlich die Service-Worker-Registrierung dieser GitHub-PWA pausiert und wieder aktiviert werden. Keine Löschung des lokalen Speichers, der Gerätefreigabe oder des Cache-Inhalts; solange pausiert benötigt das Öffnen der App Internet. Ein zusätzlicher rein lesender Worker-interner Test sendet nur zwei fest definierte Probeanfragen ohne gültige Zugangsdaten und meldet HTTP-Statuscodes. Die Diagnose muss auf dem iPhone bestätigen, ob der Worker tatsächlich ursächlich ist. NAS weiterhin v39, unverändert; GitHub-Commits mit `[skip netlify]`.

### v43 – stabile Navigation im iOS-Standalone-Modus

Nachweis auf dem tatsächlichen iPhone: Die GitHub-PWA meldete sich nach Pausieren des Service Workers erfolgreich bei der NAS an; die Navigation war jedoch weiterhin unsichtbar. Für installierte iOS-Web-Apps werden Header und Bottom-Navigation deshalb als normale Grid-Zeilen und der aktive Hauptinhalt als eigener Scrollbereich statt als `position: fixed`-Leisten dargestellt. Die App berücksichtigt die sichtbare Höhe des Displays und die Tastatur; normaler Browser und Desktop behalten die bisherige Darstellung. Auf neuen GitHub-iOS-PWAs startet der Service Worker pausiert, damit die einmalige Familiencode-Anmeldung funktioniert. Ohne Worker wird zum Öffnen Internet benötigt; lokale Songs und Gerätefreigaben bleiben erhalten. Cache-Aktivierung ist weiterhin ausdrücklich möglich. Eine belastbare vollständig internetfreie iPhone-Nutzung mit gleichzeitigem NAS-Abgleich bleibt zu lösen; die NAS bleibt v39.


### v44 – iOS-Navigation im sichtbaren Header

Auf dem iPhone zeigte v43 den Header, aber nicht die untere Navigationsleiste. Die vier vorhandenen Tabs werden daher beim Start der installierten iOS-App direkt unter dem Titel in den Header verschoben. Die Einstellungen erhalten zusätzlich einen Zurück-Pfeil. Im Browser bleibt die untere Leiste unverändert; NAS, Anmeldung, Synchronisierung und Service-Worker-Pause bleiben unverändert. Die tatsächliche Darstellung auf dem iPhone muss noch bestätigt werden.


### v45 – Browser-first PWA

Die PWA verwendet wieder dieselbe HTML-Struktur, denselben Dokument-Scroll und dieselben Bottom-Tabs wie der funktionierende Browser. Alle experimentellen iOS-Grid-, Viewport- und DOM-Umbauten sind entfernt. Ein natives Hauptmenü in der Titelleiste bietet in beiden Modi dieselben vier Navigationsaktionen; die Einstellungen haben zusätzlich einen Zurück-Pfeil. Der neue PWA-Start ist von der Darstellung getrennt. Nur für die installierte iOS-GitHub-App (oder bei zuvor explizit pausiertem Cache) wird kein Service Worker registriert; eine alte Registrierung wird nur online, nach einem Erreichbarkeitstest und bei exakt passendem SongChord-Scope abgemeldet. Keine Löschung von Cache-Inhalten, lokalen Songs oder Zugangsdaten, kein automatisches Neuladen. Der Start der iPhone-GitHub-PWA benötigt somit Internet. Browser/andere Geräte behalten Offline-Caching, soweit es nicht ausdrücklich früher pausiert wurde. Die NAS, das NAS-Backend und die Request-Logik bleiben unverändert. Ein tatsächlicher iOS-Gerätetest steht aus. Die Diagnose meldet zusätzlich die Position und Größe der Navigation ohne private Daten.


### v46 – eingebettete Akkorde beim Import
Explizite Akkordangaben in runden oder eckigen Klammern werden vor der Importprüfung als Akkordzeile über dem bereinigten Liedtext dargestellt. Eine vorhandene Akkordzeile wird mit den Angaben zusammengeführt: identische Folgen werden als Duplikate erkannt, sonst werden übereinstimmende Akkordvorkommen positionsbezogen abgeglichen. Nicht als Akkorde erkannte Klammern, echte Wiederholungen und Abschnittsmarkierungen bleiben erhalten. Die Bereinigung erfolgt lokal im Importparser, ohne zusätzliche KI-Abfrage, Backend- oder NAS-Konfigurationsänderung. Bereits gespeicherte Songs werden nicht verändert.

### v47 – Studio-Audio

Eine gemeinsame Web-Audio-Engine für Jam Board, Abspielmodus und Akkordvorschau
ersetzt den extern geladenen Soundfont-Player. 30 tatsächliche MP3-Instrumententöne
(4,58 MB insgesamt) sind aus einer gepinnten CC-BY-3.0-Sammlung übernommen und
werden erst beim Öffnen einer Audioansicht oder beim Instrumentenwechsel geladen.
Piano, Akustikgitarre, raue E-Gitarre (Amp-/Cabinet-Processing) und Xylophon sind
samplebasiert; E-Piano und Ambient-Synth sind warme modellierte Klänge. Die
Gitarren nutzen passende vorhandene Griffbilder und leicht versetzte Anschläge,
Slash-Akkorde einen eigenen Basston. Gemeinsam genutzte Pegelkontrolle,
Kompressor, kurzer Raumhall und Stop-/Lade-Abbruchlogik für jeden Wiedergabekanal.
Wenn Aufnahmen fehlen, wird ein Ersatzklang ausdrücklich angekündigt.
Bei iPhone-PWAs ohne Service Worker gilt weiterhin der normale Browsercache;
vollständig offline ist das Laden neuer Samples nicht garantiert. Keine
Änderungen an NAS-Server, Songs, Authentisierung, Import oder PWA-Navigation.
Audio-Quellen: `audio/ATTRIBUTION.md`. Ein akustischer Vergleich auf einem echten
iPhone bleibt erforderlich.

### v48 – Akkordbibliothek und Gitarrengriff-Editor

Eigener Einstieg **Akkorde** in Fußnavigation und Kopfmenü. Die Standardbibliothek kann durchsucht und als Vorlage geladen werden; eigene Griffe werden nach Namen gefiltert, mit sechs Saiten in Standardstimmung E–A–D–G–H–e, Bünden 1–24, offenen und stummen Saiten sowie einem Barré über zwei bis sechs Saiten bearbeitet. Der Ton wird direkt aus den tatsächlich gewählten Saiten und Bünden mit der gemeinsamen Audio-Engine gespielt, wahlweise als Akustikgitarre oder raue E-Gitarre. Automatische Wiedergabe ist abschaltbar. Harmonische Namen werden über exakte Tonklassenmengen (einschließlich Umkehrungen) vorgeschlagen; mehrdeutige Namen werden als Alternativen gezeigt. Nicht erkannte Kombinationen erhalten einen Vorschlag aus Basston und Tonmenge. Standardgriffe werden nie überschrieben. Eigene Griffe haben die gemeinsame Standardfarbe #ab527c und können individuell umgefärbt werden.

Die eigene Bibliothek ist lokal gespeichert. Beim Einfügen eines eigenen Griffs über den Song-Akkordpicker wird dessen Definition als Snapshot im Song gespeichert und mit dem bestehenden Song-Datensatz synchronisiert; keine Änderung an NAS-Backend oder Synchronisations-JavaScript. Synchronisierte Song-Griffe stehen auch als Vorlagen in der Bibliothek zur Verfügung. Bearbeitungen von Bibliotheksgriffen ändern keine bereits gespeicherten Song-Snapshots rückwirkend. Das Transponieren eines Songs mit eigenen Griffen wird bewusst verhindert, bis diese ersetzt sind, damit keine falschen Griffnamen oder Töne entstehen. Benutzerdefinierte Namen müssen sich von Standardakkordnamen unterscheiden. Kein physischer iPhone-Test.

### v49 – Tonart und Kapodaster im Griffeditor

Tonart (alle Dur- und natürlichen Molltonarten oder frei) markiert leitereigene Töne und kennzeichnet tonartfremde Töne. Optional lässt sich die Bibliothek auf Griffe mit ausschließlich leitereigenen klingenden Tönen begrenzen. Kapodaster in Bund 0–12 verändert die klingenden MIDI-Noten, nicht die relativen Fingerpositionen; physische Bünde werden angezeigt und beim 24. Bund begrenzt. Griffname ohne Kapo und tatsächlich klingender Akkord werden getrennt angezeigt. Eigene Griffe speichern den Kapo als optionales Feld und spielen auch in der Songansicht mit der gespeicherten Tonhöhe; alte Griffe ohne Kapo-Feld entsprechen Bund 0. Die Tonart ist eine lokale Orientierung, kein automatisches Umstimmen. Keine Änderung der NAS-Anbindung oder des bereits bestehenden Song-Transpositionsverhaltens.

### v50 – Textbearbeitung direkt in der Akkordansicht

Jeder geöffnete Song beginnt in der Akkordansicht. Über **Text bearbeiten** werden die Textzeilen direkt im Akkord-Tab editierbar, ohne das bisherige Antippen von Wörtern zum Akkordsetzen im Normalmodus zu verändern. Der Inline-Editor erlaubt auch Zeilenumbrüche und das Ergänzen neuer Textzeilen. Beim Übernehmen werden Akkordpositionen anhand unveränderter Textzeichen neu zugeordnet; auch beim Löschen von Text bleiben die Akkorde erhalten. Beim Aufteilen einer Zeile werden nachfolgende Spacer-Zuordnungen verschoben, damit Abschnitts- und Zwischenakkorde erhalten bleiben. Abbrechen verwirft den Textentwurf; beim Ansichtswechsel wird ein offener Entwurf übernommen. Bei stark umgeschriebenen Zeilen kann eine manuelle Positionskorrektur erforderlich sein. Keine Änderung an NAS-Backend oder Synchronisationslogik.

### v51 – Song aus Jam Board

Die vollständige aktuelle Jam-Akkordfolge (einschließlich Wiederholungen) bleibt im Verlauf erhalten, nicht nur die letzten zwölf Einträge. Rückgängig und Löschen gelten für die gesamte Folge. **Song erstellen** speichert sie als normalen Song mit der Tonart des ersten gespielten Akkords, vier Akkorden pro leerer Textzeile und frei bearbeitbaren Positionswerten. Kein Rhythmus oder Aufnahmedauer wird abgeleitet. Die erste Texteingabe in akkordgefüllten leeren Zeilen erhält die vorhandenen Akkordpositionen; Kollisionen beim Verschieben werden abgewiesen. Die Folge bleibt nach dem Speichern im Jam Board verfügbar. Normale Song-Synchronisation, keine NAS-Backend-Änderung.

### v52 – Klavier-Akkorde

Die Akkordbibliothek bietet Gitarre und Klavier. Am Klavier per Taste Noten wählen, Tonart prüfen, Oktaven wechseln, Standardakkorde laden, Umkehrungen spielen und eigene Voicings mit MIDI-Tönen und eigener Farbe speichern. Standardakkorde und eigene Voicings lassen sich mit Konzertflügel oder E-Piano anhören. Das Akkord-Popup bietet Gitarren- und Klavierdiagramme. Im Jam Board und der Akkord-Wiedergabe zeigt die Klaviatur bei gewähltem Klavierklang die tatsächlich gespielten Noten; eigene Akkorde stehen auch im Jam Board zur Auswahl. Eigene Definitionen werden lokal und bei Verwendung im Song mitgespeichert. Kapodaster bleiben ausschließlich Gitarren-Griffen vorbehalten. Keine Änderung an NAS-Backend, Audio-Samples oder Synchronisationslogik.

### v53 – Akkorde per Drag & Drop verschieben

In der Akkordansicht einen Akkord mit dem Finger ungefähr 300 ms festhalten, danach frei auf eine andere Zeichenposition oder eine sichtbare Text-/Zwischenzeile ziehen und loslassen. Am Desktop genügt Ziehen mit der Maus. Die schwebende Akkordkarte liegt oberhalb der Berührungsstelle; die grüne Markierung zeigt das Ziel, Rot eine belegte Position. Schnelle Wischgesten bleiben Scrollgesten. Abbruch oder Loslassen außerhalb einer gültigen Zeile ändert nichts. Ein **Rückgängig**-Button nimmt die letzte Drag-Verschiebung zurück, solange deren Zeilen nicht bearbeitet wurden und die Position noch frei ist. Alle bisherigen Pfeil-/Schritt- und Textbearbeitungsfunktionen bleiben unverändert. Kein Backend- oder Audio-Update.

### v54 – Mehrstufiges Undo/Redo im Songeditor

Unter den Song-Tabs stehen nun dauerhaft **Rückgängig**, **Wiederholen** und **Verlauf** bereit. Bis zu 50 tatsächliche Änderungen pro Song werden als separate Bearbeitungsstände geführt: Drag & Drop, Pfeilpositionierung, Hinzufügen/Ersetzen/Löschen eines Akkords, direkte und vollständige Textbearbeitung, Abschnittszuordnung sowie Tonartwechsel/Transponierung. Auch die in einem Song eingebetteten eigenen Griffdefinitionen werden wiederhergestellt. Der Verlauf erlaubt einen direkten Sprung zu jedem verfügbaren Stand; eine neue Änderung nach Undo verwirft den bisherigen Redo-Zweig. Strg/Cmd+Z und Strg+Y bzw. Strg/Cmd+Umschalt+Z funktionieren außerhalb von Eingabefeldern. Während eines offenen Textentwurfs bleiben die Song-Undo-Steuerungen gesperrt. Die Historie ist pro Song und Browser-Sitzung getrennt (bis zu 20 Songs im Arbeitsspeicher, begrenztes Session-Storage für Wiederladen). Sie wird nicht auf die NAS synchronisiert. Bei abweichendem Liedtext-/Akkord-/Tonartstand, etwa durch eine andere Geräteversion, wird der alte Verlauf verworfen, statt fremde Änderungen zu überschreiben. Song-Metadaten wie Titel, Bilder und Notizen bleiben von Undo/Redo unberührt. Der wiederhergestellte Songstand wird wie bisher gespeichert und synchronisiert. Keine Änderung an NAS-Backend oder Audio.

### v55 – Akkord-Badges in Grautönen

Unter **Einstellungen → Akkord-Farben** schaltet „Akkorde in Grautönen“ global zwischen den individuell gespeicherten Farben (Standard) und kontrastreichen, luminanzbasierten Grautönen um. Songansicht, Akkordauswahl, Wiedergabe, Jam Board, Bibliothek, eigene Griffe und Zieh-Vorschau verwenden dieselbe Darstellung. Tonart-Kacheln mit Akkordfarben folgen dem Schalter. Funktionsfarben wie die Ampel der Jam-Übergänge und die Positionsmarker bleiben unverändert. Farbwahl und Farbvorschauen in den Einstellungen zeigen weiterhin die tatsächlichen Farben. Die Einstellung wird lokal gespeichert; bestehende Akkordfarben, Songs, NAS und Audio bleiben unverändert.

### v56 – Kontrast der Instrumentenwahl

Der inaktive Gitarre-/Klavier-Schalter nutzt Hintergrund, Rahmen und Textfarbe des aktuellen Light-/Dark-Themes. Dies gilt für Akkordbibliothek und Song-Popup. Der aktive Schalter bleibt rot mit weißer Schrift.

### v57 – Ganze Textzeilen mit Akkorden löschen

In der Akkordansicht unter **Text bearbeiten** gibt es für bestehende Zeilen „Zeile inkl. Akkorden löschen“. Wird der Inhalt einer zuvor nicht leeren Zeile vollständig entfernt und übernommen, wird sie ebenfalls ganz gelöscht. Das entfernt die Zeile, ihre Akkorde und den direkt zugehörigen Post-Spacer. Nachfolgende Zwischenzeilen behalten ihre Zuordnung; leere Abschnitte, deren letzte Textzeile gelöscht wurde, entfallen. Eigenständige Abschnitte ohne Textzeilen (z. B. ein instrumentales Intro) werden nicht mitgelöscht. Im Text-Tab entfernt „Zeile(n) löschen“ die aktuelle bzw. markierten Zeilen; beim normalen Bearbeiten des Gesamtexts werden unveränderte Zeilen auch nach mehreren Löschungen anhand ihrer Inhalte wieder zugeordnet, ohne die restlichen Akkorde zu verlieren. Bei identischen Wiederholungszeilen ist der explizite Löschbutton am präzisesten. Teilweise Textänderungen behalten die Akkorde und ordnen sie an die neue Textposition. Alle Löschungen laufen über das bestehende Undo/Redo-System. NAS-Backend und Audio unverändert.

### v58 – Zeilen in Abschnitten und Akkorden einfügen und löschen

Im Tab **Abschnitte** lassen sich beliebige Zeilen gemeinsam markieren und inklusive ihrer Akkorde löschen. **Zeilen hinzufügen** steht in beiden Tabs bereit: Die Einfügeposition ist frei wählbar, standardmäßig nach der letzten ausgewählten Zeile bzw. am Songende. Mehrzeiliger Text wird in einzelne neue Zeilen aufgeteilt; leere neue Zeilen bieten Akkordpositionen auch ohne Text. Andere Akkorde und Zwischenzeilen behalten ihre Zuordnung. Beide Aktionen sind jeweils ein Undo-/Redo-Schritt. Keine Änderung an NAS-Backend oder Audio.

### v59 – Direkter Copy-&-Paste-Import von Text und Akkorden

Unter **Neuer Song** ist **Text & Akkorde einfügen** wieder direkt erreichbar. Eingefügte Akkordblätter lassen sich lokal und ohne KI-Aufruf prüfen und speichern. Der Import unterstützt klassische Akkordzeilen, ChordPro, Markdown-fett markierte Akkorde und entsprechend markierte Akkorde in HTML-Zwischenablageinhalten. Bei zu einer Zeile zusammengefallenen, deutlich markierten Akkord-/Textfolgen werden die Zeilen rekonstruiert; Instrumentalgruppen bleiben erhalten. Nicht eindeutig markierte Akkorde in vollständig zusammengefallenem Klartext können nicht immer sicher rekonstruiert werden. Der Import zeigt weiterhin eine bearbeitbare Vorschau vor dem Speichern. NAS-Backend und Synchronisation bleiben unverändert.

### v60 – Gitarrengriffe im Chord Player

Der Chord Player zeigt bei Akustik- und E-Gitarre den aktuellen Griff als kompaktes Griffdiagramm mit Barré, offenen und gedämpften Saiten und Bundpositionen. Eigene Gitarrengriffe inklusive Kapodaster werden ebenfalls dargestellt. Die Anzeige folgt dem aktuellen Akkord, auch beim Zurückspringen oder Instrumentwechsel. Wenn kein Griff zur tatsächlich verwendeten Audio-Voicing hinterlegt ist, erscheint ein entsprechender Hinweis statt eines falschen Griffs. Die Klavierdarstellung bleibt erhalten; Audio, NAS-Anbindung und Synchronisation sind unverändert.

### v61 – Mehr Gitarren- und Klavierklänge

Sechs zusätzliche Sounds: weicher und brillanter Flügel, gezupfte Akustikgitarre, Konzertgitarre (Nylon), cleane und Crunch-E-Gitarre. Acht zusätzliche Flügel-Samples reduzieren die Tonhöhenverschiebung; acht echte Nylon-Gitarrenaufnahmen bilden eine neue eigene Sample-Bank. Die anderen neuen Sounds sind Klang-/Anschlagprofile der vorhandenen Aufnahmen, keine neuen Instrumentaufnahmen. Die Auswahl ist in Jam Board, Chord Player, Song-Akkordvorschau und Akkordbibliothek verfügbar; die bestehenden Klangvarianten bleiben erhalten. Samples werden nach Bedarf geladen und zwischengespeichert, ohne API-Key. Gitarrengriffe und Klaviertasten bleiben instrumentgerecht. NAS-Backend, Songdaten und Synchronisation sind unverändert. Die Herkunft der Aufnahmen ist in audio/ATTRIBUTION.md dokumentiert.

### v62 – Zuschaltbare Griffanzeige im Teleprompter

Im Teleprompter lässt sich unten unter **Akkord-Griffanzeige** zwischen Aus, Gitarre und Klavier wählen (Standard Aus, lokal gespeichert). Das aktuelle Diagramm folgt einer Leseposition nahe der oberen Bildschirmkante; der zugehörige Akkord im Text wird umrandet. Automatisches und manuelles Scrollen, Zurückscrollen und Schriftgrößenwechsel werden berücksichtigt. Bei mehreren Akkorden auf derselben sichtbaren Textzeile verteilt sich der Wechsel näherungsweise über die Scrollposition der Zeile; es ist keine musikalische Takt- oder Audiosynchronisation. Bei Text ohne neue Akkorde bleibt der bisherige Griff erhalten. Der Modus funktioniert auch im Vollbild ohne Tonwiedergabe. Die Darstellung nutzt die vorhandenen Gitarrengriffe und Klavierbelegungen; nicht vorhandene Griffe erhalten einen Hinweis. NAS, Datenbank, Audio und Chord-Player-Verhalten bleiben unverändert.

### v63 – Neuer Player mit drei Ansichten

Teleprompter und Chord Player sind zu einem Player zusammengefasst. Unter **Wiedergabe** (Regler-Symbol) stehen die Ansichten **Blatt** (ganzer Text), **Bühne** (großer Akkord) und **Akkordspur** (die nächsten Akkorde mit Griffbild) zur Wahl, jeweils mit eigenem Aufbau für iPhone hoch, iPhone quer und iPad quer. **Mit Ton** entspricht dem bisherigen Chord Player, **Nur Text** dem stummen Auto-Scroll; beim Umschalten bleibt die Stelle im Song erhalten. Der Regler steuert je nach Betriebsart BPM oder Zeilen pro Minute, beide Werte bleiben getrennt am Song gespeichert. Die Pfeile springen in beiden Betriebsarten zum vorigen oder nächsten Akkord. Ohne gespeicherte Auswahl startet der Player mit Ton und „Automatisch weiter“.

Bühne und iPad-Akkordspur zeigen einen Spiegel des Notenblatts (`#plMirror`); `#playSheet` bleibt dort unsichtbarer Taktgeber für Auto-Scroll und Leseposition. Die Griffanzeige folgt dem Instrument oder der festen **Griffbild-Art**; `songchord_tp_grip_mode` wird übernommen. Ansicht, Betriebsart und Griffbild werden nur lokal gespeichert. Songdaten, Audio-Engine, NAS-Backend und Synchronisation sind unverändert.

### v64 – Schalter „Auto“ im Player

„Automatisch abspielen“ steht bei **Mit Ton** als Schalter **Auto** direkt neben dem Tempo, in allen Ansichten und Formaten. Ausgeschaltet spielt jeder Tipp auf Play den nächsten Akkord; das Symbol zeigt das an. Die Einstellung ist dieselbe wie bisher (`chordsheet_cp_auto`).

### v65 – Songseite und Editor neu

- **Songseite:** zeigt Text und Akkorde, dazu **Abspielen** und **Editieren**. Die Zeile darüber klappt die Wiedergabe-Einstellungen auf, in derselben Darstellung wie im Player, ergänzt um Mit Ton/Nur Text, Tempo und Transponieren. Am großen Bildschirm und im Querformat steht alles rechts.
- **Editor:** ein durchgehendes Dokument statt drei Reitern. Akkorde wandern beim Schreiben mit ihrem Wort. Grundton antippen setzt den Akkord, die Varianten (m, 7, maj7, sus …) stehen direkt darunter. Akkorde lassen sich ziehen. Kopierte Zeilen bringen ihre Akkorde mit. Akkordzeilen ohne Text bleiben erhalten (`_spacerChords`), das Songformat ist unverändert.
- **Griffbild** im Editor, abschaltbar (`songchord_edit_grip`). „Griff bearbeiten“ führt zum Griff-Editor und zurück an dieselbe Stelle.
- **Tempo:** überall BPM und Takte pro Minute. „Nur Text“ nutzt dasselbe Tempo; eine Zeile dauert so viele Takte, wie ihre Akkorde brauchen, oder fest 1/2/4/8 (`lineBars`). Ein älteres `scrollSpeed` behält sein Lauftempo und wird bei der nächsten Tempoänderung umgerechnet.
- **Griffe:** F, Fm, F7, Fm7 und C7 korrigiert. Bei Vierklängen darf die Quinte im Gitarrengriff fehlen, damit der gezeigte Griff auch klingt.
- **Akkordspur im großen Querformat:** Die Blöcke sind nummeriert und mit Pfeilen verbunden. Der laufende Block ist hervorgehoben („Jetzt“), der folgende markiert („Danach“), gespielte treten zurück.

### v66 – Passende nächste Akkorde

- Der Editor hat den Umschalter **Passend / Im Song / Alle** (`songchord_edit_palette`). „Passend“ schlägt zum vorherigen Akkord übliche Folgeakkorde der Tonart vor, dazu Farbakkorde. Passt die eingetragene Tonart überwiegend nicht zu den Akkorden, wird eine passendere angenommen und angezeigt; gespeichert wird sie nicht.
- Auf einem freien Wort setzt der Vorschlag sofort. Steht dort schon ein Akkord, wird er mit dem nächsten Tipp in den Text gesetzt.
- „Griff bearbeiten“ ist jetzt ein Stift-Symbol am Griffbild.
- **Songsuche beim Tippen:** Antwortet Deezer nicht (Werbeblocker, DNS-Filter, Störung), springen iTunes und danach MusicBrainz ein. Erst wenn alle drei ausfallen, erscheint ein Hinweis mit „Erneut versuchen“.

### v67 – Nach dem Import direkt weiter

- „Speichern“ öffnet den importierten Song, „Speichern & editieren“ öffnet ihn gleich im Editor. Gespeichert wird in beiden Fällen zuerst; „Abbrechen“ im Editor verwirft nur die Änderungen danach.

### v68 – Akkord-Audit Gitarre und Klavier

- Alle hinterlegten Griffe gegen eine unabhängige Solltabelle geprüft: falsche oder fehlende Töne, Basston, Barré, Fingerzahl. Fehlerhafte Griffe sind durch gängige Standardgriffe ersetzt, dazu neue Griffe für 7#9, 6/9, 7b5, 7#5, m7b5 und 5.
- `getChordIntervals` liest die Schreibweise jetzt wirklich (CM7, Csus, C9sus4, C7b9, Cm13 …). Vorher galt Unbekanntes als Dur und CM7 als Cm7.
- Notennamen folgen dem Akkord (Cm = C Eb G). Bei Slash-Akkorden liegt der Basston auch im Gitarrenklang unten.
- `tests/chord_audit.test.js` prüft jeden hinterlegten Griff und jeden auswählbaren Akkord dauerhaft.

### v69 – Klaviereditor: alle Tasten im Blick

- Die große Tastatur lässt sich von C1 bis B6 wischen. Beim Öffnen, bei Umkehrungen und beim Zurücksetzen steht der Ausschnitt so, dass alle Töne zu sehen sind; sehr weite Akkorde zeigen bis zu 21 statt 14 weiße Tasten.
- Darunter liegt die ganze Tastatur als Miniatur mit Rahmen um den Ausschnitt (antippen oder ziehen). Liegt nach dem Verschieben ein Ton außerhalb, führt ein Knopf wie „‹ Eb2“ zurück. Die Oktavtasten entfallen.
- Akkorderkennung benennt den Basston passend zum Akkord (Cm/Eb statt Cm/D#).
- „Nächste Umkehrung“ heißt jetzt „Tiefsten Ton nach oben“.

### v70 – Songkatalog als Plattenwand

- Kacheln statt Liste, sortiert nach „Zuletzt“, „A–Z“ oder „Interpret“, dazu „Kann ich“ und „Ordner“. Am iPhone liegt die Suche unten, ab 940 px Breite steht rechts eine Vorschau. „Zuletzt“ merkt sich jedes Gerät für sich (`chordsheet_recent`).
- Jeder Song hat ein Akkord-Cover aus den Farben seiner Akkorde. Eigene Bilder (`song.image`) bleiben zusätzlich gespeichert; der Schalter „Akkordfarben / Bilder“ gilt für die ganze Übersicht. Neue Bilder werden mit 320 statt 192 px gesichert.
- „Kann ich / Kann ich nicht“: aufklappbare Akkordauswahl, beim Start zu. Gleich klingende Akkorde zählen als einer, der Basston zählt nicht. Für Gitarre wird bis Bund 7 ein Kapo gesucht, mit dem nur leichte offene Griffe übrig bleiben.
- Der NAS-Status steht als Punkt im Kopf; antippen öffnet den Abgleich.

### v71 – Vorschau mit Text und Akkorden

- Die Vorschau neben der Übersicht zeigt Text und Akkorde zum Scrollen statt des großen Covers. Leere Songs bieten dort „Text eingeben“ an.

### v72 – Griffbild passt zum Instrument

- „Griffbild-Art“ startet auf jedem Gerät wieder mit „Automatisch“; ein alter Wert aus dem früheren Teleprompter wird nicht mehr übernommen. Beim Wechsel zwischen Gitarre und Tasteninstrument wechselt das Griffbild immer mit.

### v73 – Pedal und Fernbedienung

- Weiter, Zurück und Start/Pause im Player lassen sich per Bluetooth-Pedal (Tastatur-Modus) oder MIDI auslösen. Standard sind Bild- und Pfeiltasten sowie die Leertaste; andere Signale werden in den Einstellungen oder unter „Wiedergabe → Pedal & Fernbedienung“ angelernt und dort getestet (`songchord_pedal`, je Gerät).
- MIDI nutzt die Web-MIDI-API (Note, Controller ab 64, Programmwechsel, Start/Stopp) und steht nur in Browsern bereit, die sie kennen, nicht in Safari.
- Ein gehaltenes Pedal zählt einmal. Der Tempo-Regler gibt nach dem Ziehen den Fokus ab, damit das Pedal nicht das Tempo verstellt.

### v74 – Neue Startseite

- Oben steht der zuletzt geöffnete Song groß mit Akkorden und Abspielknopf, darunter alle Songs als „Plattenstapel“: Titel, die ersten vier Akkorde als Farbfelder, Abspielen.
- Sortierung und Ordner liegen in einer Auswahl, „Kann ich“ ist ein Filter daneben und zeigt die Zahl der passenden Songs. Der Wechsel zwischen Akkordfarben und eigenen Bildern ist ein Icon; eigene Bilder stehen quadratisch links in der Zeile, die Akkordfarben bleiben als schmale Streifen.
- Am Smartphone schweben Suche und „Neuer Song“ unten, Menü und NAS-Status liegen auf dem Bild. Hell/Dunkel steht dort nur noch in den Einstellungen. Ab 940 px Breite übernimmt die Vorschau rechts den großen Song.

### v75 – Klangdauer

- „Klangdauer“ in der Wiedergabe (Songseite und Player) legt fest, wie lange ein Akkord klingt: vom kurzen Anschlag bis „Bis zum nächsten Akkord“ (Standard, wie bisher). Die Einheit ist wählbar: Schläge und Takte folgen dem Songtempo, Sekunden bleiben fest (`songchord_sound_len`, je Gerät).
- Nach dem Loslassen des Reglers erklingt ein Beispielakkord. Der Akkordwechsel selbst bleibt unverändert; das Jam Board behält seine eigene Klangdauer.
- Das Blatt „Wiedergabe“ ist kompakter: flachere Kacheln, Klangauswahl und Zeilen.


### v76 – Mehrfachordner und Credits
Songs können in beliebig vielen Ordnern oder ohne Ordner abgelegt werden. Eigene wird einmalig leer eingerichtet und kann umbenannt oder entfernt werden. Neue Songs werden dort zugeordnet, sofern der Ordner existiert. Das Löschen eines Ordners löscht keine Songs. Alte Einzelordner bleiben kompatibel. Strukturierte optionale Credits (inklusive ChordPro-Metadaten).
Keine mitgelieferten Beispielsongs in der privaten Edition.

### v77 – Credits übersichtlicher

- Credits öffnen als Blatt: erst lesen (nur ausgefüllte Angaben, Links antippbar), dann bei Bedarf bearbeiten. Rechte sind mit einem Tipp wählbar, seltene Angaben werden über „+“ ergänzt, „Interpret übernehmen“ und „Wie Musik“ sparen Tipparbeit.
- Im Editor steht eine Zeile „Credits“ mit der aktuellen Kurzfassung; auf der Songseite öffnet die Credits-Zeile das Blatt. Leere Credits werden nicht mehr als „Unbekannt“ gespeichert.
- Leere Überschrift „Beispielsongs“ aus den Einstellungen entfernt.

### v78 – Ein Weg für alle Dateien

- „Datei öffnen“ ist der einzige Weg für Dateien, unter „Neuer Song“ und unter „Sichern und laden“. Die App erkennt selbst Text, ChordPro, Songdatei, Songbook-Export und RubiChord-Backup (die mitgelieferten Beispielsongs darin werden ausgelassen). Alles wird vorher geprüft; bei einem Fehler bleibt die Bibliothek unverändert. Gibt es Songs schon in anderer Fassung, wird einmal für die ganze Datei gefragt, gleiche Songs werden übersprungen. Danach erscheint eine Zusammenfassung.
- „Von einer Webseite“ ist ein eigener Punkt; in den Einstellungen führt das Laden nicht mehr zur Websuche.

### v79 – Griffe vor der Auswahl ansehen

- In „Kann ich“ lassen sich die Griffe vor der Auswahl ansehen: „Griffe zeigen“ macht aus den Akkorden Kacheln mit Griffbild (wird gemerkt), sonst erscheint der Griff beim Darüberfahren mit der Maus oder beim Halten mit dem Finger. Ein Tipp oder Klick wählt weiterhin sofort aus. Gezeigt wird Gitarre oder Klavier wie im Editor, umschaltbar direkt über den Kacheln.

### v85 – Akkorde überall gleich editieren
- **Ein Akkord-Editor von überall:** Songseite und Vorschau: Akkord antippen. Player: Akkord gedrückt halten, Rechtsklick oder das große Akkordfeld mit dem Stift antippen (Blatt, Bühne, Akkordspur). „Fertig“ und „Abbrechen“ führen an dieselbe Stelle zurück. Im Auftritt gesperrt.
- **Länge direkt am Akkord:** steht im Editor immer beim gewählten Akkord, mit Plus und Minus. Wer sie ändert, schaltet die Akkordlängen für diesen Song ein.
- **Editieren überall erreichbar:** auch im Songmenü, in der Vorschau und in den Player-Einstellungen, überall mit demselben Wort.
- **Kleine Displays:** niedrigere Akkordleiste, damit der gewählte Akkord sichtbar bleibt. Hinweise erscheinen beim Editieren oben.

### v84 – Akkordlängen, Taktleiste und Metronom
- **Akkordlängen (Schalter pro Song, anfangs aus):** Jeder Akkord kann eine eigene Länge bekommen: ½, 1, 2 oder 4 Takte oder einzelne Schläge. Gespeichert werden nur Abweichungen (`len`, `newBar`, `wait` am Akkord, `meter` am Abschnitt, `chordLengths` am Song). Ausgeschaltet läuft alles wie bisher, die Werte bleiben erhalten.
- **Editor:** Knopf „Länge“ mit „Danach neuer Takt“, „Hier warten“ und Übertragen auf gleiche Abschnitte. Hinweise bei unvollständigen Takten und Zeilen ohne Akkord. Taktart pro Abschnitt.
- **Mittippen:** Der Song läuft mit Klick, jeder Tipp (auch Pedal oder Leertaste) holt den nächsten Akkord und speichert die Länge. Rückgängig möglich.
- **Eine Uhr für alles:** Ton, Text, Taktleiste und Metronom laufen auf demselben Schlag, ohne Verzug über den Song. Mit Akkordlängen folgt auch „Nur Text“ den Akkorden.
- **Taktleiste:** vier Takte des Abschnitts mit Schlägen, antippbar. Taktstriche im Text zuschaltbar.
- **Metronom:** Klick, Holzblock, Rimshot, Shaker, Triangel, Schlagzeug oder stumm, eigene Lautstärke, 0 bis 2 Takte Einzählen. Alle Klänge werden im Gerät erzeugt.
- **Taktarten:** zusätzlich 12/8, 5/4 (3 + 2) und 7/8 (2 + 2 + 3).

### v83 – Korrekturen aus der Prüfung vom 27.12.2026
- **Dateien:** Eine Datei mit kaputten Zeilen wird ganz abgelehnt, fehlende oder doppelte Kennungen werden ersetzt. Vergleich berücksichtigt jetzt Taktart, Zwischenzeilen, Credits, Griffe und Bild. „Ersetzen“ ersetzt ganz, „Beide behalten“ verbindet mitgebrachte Setlists mit der neuen Fassung.
- **Bestand:** Beschädigte Songs werden beim Start repariert, das Original liegt unter `songchord_original_songs`. Zwei offene Fenster überschreiben sich nicht mehr: Änderungen werden pro Song, Ordner und Setlist abgeglichen, bei gleichzeitiger Änderung bleiben beide Fassungen. Voller Speicher führt zum letzten gesicherten Stand zurück.
- **NAS-Abgleich (nur App, Server unverändert):** Geändert schlägt gelöscht, Kennung und Setlist-Verweise bleiben. Konfliktkopien zeigen auf die eigene Fassung. Änderungen während eines Abgleichs werden direkt danach nachgeholt. Der Offline-Speicher ist an den Installationspfad gebunden.
- **Recorder:** Verlassen oder zweiter Tipp während der Mikrofon-Freigabe bricht sauber ab.
- **Bedienung:** Leere Entwürfe verschwinden beim Abbrechen, mehrere Löschungen lassen sich gemeinsam zurücknehmen, Tempo überall 20–300 BPM, Taktart 2/4, Ordner per Tastatur, Fokus in allen Dialogen, Player-Knöpfe ab 320 px ohne Überlappung, fehlende Songs in Setlists sichtbar, Credits auf dem Ausdruck, Hinweis zur KI-Ausweichsuche.

### v82 – Wischen für Setlists und am Computer, Kapodaster im Editor
- **Kapodaster im Editor:** eigene Kachel neben der Tonart, solange Gitarrengriffe gezeigt werden. Die Tonart ist auch hier die klingende.
- **Wischen überall:** auch bei den Setlists (Löschen mit Rückgängig, Bearbeiten, Kopieren) und den Einträgen einer Setlist (Entfernen mit Rückgängig, Song bearbeiten; Zurück führt wieder in die Setlist). Am Computer mit gedrückter Maustaste ziehen oder mit zwei Fingern auf dem Trackpad.

### v81 – Neue Farbwelten und Feinarbeit am Player
- **Aktueller Akkord bleibt sichtbar:** Bei „Nur Text“ liegt die Leselinie fast in der Bildmitte statt am oberen Rand, mit Ton bleibt die Zeile davor länger stehen. Am Songende läuft der Schlussakkord nicht mehr aus dem Bild.
- **Instrument wechseln** geht in den Wiedergabe-Einstellungen auch bei „Nur Text“.
- **Fünf Farbwelten** in den Einstellungen: Dunkel, Abend, Warmgrau, Papier und Hell. Sonne/Mond oben wechselt zwischen der zuletzt gewählten hellen und dunklen.
- **Kapodaster** erscheint nur, wenn Gitarrengriffe gezeigt werden, nicht bei Klavier.

### v80 – Setlists, Bühne und Akkorde einspielen

- **Setlists** neben den Songs: Songs der Reihe nach antippen, Reihenfolge durch Ziehen oder mit Pfeilen ändern, Pausen, Notiz und Tonart nur für diesen Auftritt, freiwillig Datum und Uhrzeit. Am Auftrittstag steht die Setlist oben auf der Startseite. Eine Setlist verweist auf Songs und kopiert sie nicht.
- **Bühne:** Plan der ganzen Setlist, Player mit „2 von 6“ und dem nächsten Song, danach ein Übergang mit dem nächsten Titel und seinen Akkorden. Weiter per Tipp oder Pedal, nichts startet von selbst. Der Stand bleibt 12 Stunden erhalten, falls die App neu lädt.
- **Bildschirm bleibt an** auf der Bühne, im Player, im Jam Board und im Recorder, soweit das Gerät es erlaubt (Wake Lock). Der Bühnenplan zeigt, ob es klappt.
- **Tonart und Kapodaster** in den Wiedergabe-Einstellungen, im Player und auf der Songseite. Die Tonart ist immer die klingende; mit Kapo stehen die Griffe hinter dem Bund im Text und der Ton passt dazu. Klavier zeigt die klingenden Akkorde. Auf der Bühne gilt beides nur für diesen Auftritt. Neues Songfeld `capo` (0–11).
- **Wischen in der Songliste** (Touch): nach links Papierkorb mit sofortigem Löschen und 6 Sekunden „Rückgängig“, nach rechts Bearbeiten und Setlist.
- **Akkorde einspielen:** Im Editor hört „Spielen“ über das Mikrofon zu und setzt den erkannten Akkord ans gewählte Wort; ähnliche Akkorde stehen zur Korrektur daneben. Auswertung nur auf dem Gerät, keine Aufnahme.
- Setlists werden über die NAS mit abgeglichen. Sie reisen als Ordner-Eintrag mit `kind: "setlist"`, der Server bleibt unverändert. Geräte mit einer älteren App-Fassung zeigen sie bis zum Update als leeren Ordner.


### v86 – Browserrecherche mit direkter Rückkehr
- Songauswahl, private KI-Importe, NAS-Suche und Synchronisation bleiben erhalten. „Web öffnen“ ist ein direkter DuckDuckGo-Weg ohne NAS-/KI-Aufruf. Auch die Browserlinks der bestehenden Trefferliste bereiten den Einfügedialog vor.
- Titel/Interpret stehen bei Rückkehr bereits im Dialog. Einfügen ist ausdrücklich nutzergesteuert und nutzt den bestehenden lokalen Parser. Abbruch führt zu den bisherigen Treffern zurück; kein leerer Song.
- Suchkontext im selben Tab für bis zu 24 Stunden; kein garantiertes Recovery nach Verlust der gesamten Browsersitzung. Native Browser-Integration nur mit nativer Verpackung.
- Nur Frontend und Cache geändert; NAS-Backend und Synchronisations-JavaScript bleiben unverändert.
