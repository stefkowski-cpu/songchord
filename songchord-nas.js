/* SongChord NAS: offline-first, shared collection, optimistic concurrency. */
(function (root) {
  'use strict';
  const CONFIG = 'songchord_nas_config_v1', BASE = 'songchord_nas_baseline_v1';
  const canonical = value => value === null || typeof value !== 'object' ? JSON.stringify(value) :
    Array.isArray(value) ? '[' + value.map(canonical).join(',') + ']' :
      '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  const mapOf = arr => new Map(arr.map(item => [item.id, item]));
  async function fingerprints(items) {
    const pairs = await Promise.all(items.map(async item => {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(item)));
      return [item.id, Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')];
    }));
    return Object.fromEntries(pairs);
  }
  async function hashes(book) {
    return {songs: await fingerprints(book.songs), folders: await fingerprints(book.folders)};
  }
  const getHash = (obj, id) => Object.prototype.hasOwnProperty.call(obj || {}, id) ? obj[id] : undefined;
  function mergeItems(local, remote, base, lh, rh, freshId, label) {
    const lm = mapOf(local), rm = mapOf(remote), result = [], copies = new Map();
    let conflicts = 0;
    for (const id of new Set([...rm.keys(), ...lm.keys()])) {
      const l = lm.get(id), r = rm.get(id), old = getHash(base, id);
      const left = getHash(lh, id), right = getHash(rh, id);
      if (left === right) { if (l) result.push(l); }
      else if (left === old) { if (r) result.push(r); }
      else if (right === old) { if (l) result.push(l); }
      else if (!r || !l) { conflicts++; result.push(l || r); } // geaendert schlaegt geloescht, Kennung und Verweise bleiben
      else {
        conflicts++;
        if (r) result.push(r);
        if (l) {
          const copy = JSON.parse(JSON.stringify(l));
          copy.id = freshId(); copy[label] = (copy[label] || 'Unbenannt') + ' (Sync-Konflikt)';
          copies.set(id, copy.id); result.push(copy);
        }
      }
    }
    return {result, copies, conflicts};
  }
  async function mergeBooks(local, remote, base, freshId) {
    const lh = await hashes(local), rh = await hashes(remote);
    const folders = mergeItems(local.folders, remote.folders, base.folders, lh.folders, rh.folders, freshId, 'name');
    const songResult = mergeItems(local.songs, remote.songs, base.songs, lh.songs, rh.songs, freshId, 'title');
    // Keep references valid; ambiguous folder edits preserve both folder versions.
    const valid = new Set(folders.result.map(f => f.id));
    const merged = songResult.result.map(s => {
      if (Array.isArray(s.folderIds)) {
        const ids = [...new Set(s.folderIds.filter(id=>typeof id==='string' && valid.has(id)))];
        return Object.assign({}, s, {folderIds:ids,folderId:ids[0]||null});
      }
      if (s.folderId && !valid.has(s.folderId)) return Object.assign({}, s, {folderId: null});
      return s;
    });
    // Konfliktkopien stammen von diesem Geraet: Sie zeigen aufeinander statt auf die Fassung der Gegenseite
    const songCopies = new Set(songResult.copies.values()), folderCopies = new Set(folders.copies.values());
    merged.forEach((s, i) => {
      if (!songCopies.has(s.id)) return;
      const ids = [...new Set((Array.isArray(s.folderIds) ? s.folderIds : s.folderId ? [s.folderId] : []).map(id => folders.copies.get(id) || id))];
      if (ids.length) merged[i] = Object.assign({}, s, {folderId: ids[0]}, Array.isArray(s.folderIds) ? {folderIds: ids} : {});
    });
    const folderList = folders.result.map(f => folderCopies.has(f.id) && Array.isArray(f.items) ?
      Object.assign({}, f, {items: f.items.map(x => songResult.copies.has(x.songId) ? Object.assign({}, x, {songId: songResult.copies.get(x.songId)}) : x)}) : f);
    merged.sort((a,b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || a.id.localeCompare(b.id));
    return {book: {songs: merged, folders: folderList}, remoteHashes: rh, conflicts: folders.conflicts + songResult.conflicts};
  }
  function countPending(current, base) {
    return ['songs', 'folders'].reduce((n, k) => n + [...new Set([...Object.keys(current[k]), ...Object.keys(base[k] || {})])]
      .filter(id => getHash(current[k], id) !== getHash(base[k], id)).length, 0);
  }
  const core = {canonical, hashes, mergeBooks, countPending};
  if (typeof module !== 'undefined') { module.exports = core; return; }
  // Default for the H15 household; other NAS endpoints remain configurable.
  const DEFAULT_NAS_URL = 'https://songchord-heim.synology.me:8794/songchord/';
  let cfg = {}, baseline = {}, busy = false, importBusy = false, pairBusy = false, again = false, timer, statusTimer, initialized = false;
  let state = 'not-configured', detail = '', statusSeq = 0;
  let searchEpoch = 0, searchResults = [], searchContext = {};
  const el = id => document.getElementById(id);
  // Setlists reisen als Ordner-Eintraege mit kind 'setlist' mit; der Server speichert sie unveraendert.
  const SETS = 'chordsheet_setlists', isSet = f => f.kind === 'setlist';
  const localBook = () => ({songs: JSON.parse(localStorage.getItem('chordsheet_songs') || '[]'), folders: [...JSON.parse(localStorage.getItem('chordsheet_folders') || '[]').filter(f => !isSet(f)), ...JSON.parse(localStorage.getItem(SETS) || '[]')]});
  const ready = () => !!(cfg.url && cfg.token);
  const safeView = () => ['listView', 'prefsSheet'].includes(document.body.dataset.view || 'listView') && !document.querySelector('.modal-overlay.visible');
  function read(key) { try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (_) { return {}; } }
  function baseURL(value) {
    if (!value.trim()) throw new Error('Bitte die HTTPS-Adresse der NAS eintragen.');
    const u = new URL(value.trim(), location.href);
    if (u.hostname.endsWith('.github.io')) throw new Error('Bitte die NAS-Adresse, nicht GitHub Pages, eintragen.');
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ['localhost','127.0.0.1'].includes(u.hostname))) throw new Error('Bitte eine vertrauenswürdige HTTPS-Adresse der NAS eintragen.');
    if (u.username || u.password || u.search || u.hash) throw new Error('Bitte die reine SongChord-Adresse eintragen.');
    return u.href.replace(/\/+$/, '') + '/';
  }
  let reachable = false; // letzter Abgleich hat die NAS erreicht
  function setStatus(s, message) { state = s; if (s !== 'syncing') reachable = s === 'online'; detail = message || ''; refreshStatus(); }
  async function refreshStatus() {
    const seq = ++statusSeq;
    let pending = 0;
    try { pending = await countPending(await hashes(localBook()), baseline.hashes || {}); } catch (_) {}
    if (seq !== statusSeq) return;
    const label = pending ? pending + ' lokale Änderung' + (pending === 1 ? '' : 'en') + ' offen. ' : '';
    let msg = '';
    if (!crypto.subtle) msg = 'NAS-Abgleich erfordert eine vertrauenswürdige HTTPS-Verbindung.';
    else if (!ready()) msg = 'NAS noch nicht verbunden. Abruf und Synchronisation nur im H15-WLAN.';
    else if (busy) msg = 'NAS wird synchronisiert …';
    else if (state === 'online') msg = label + (pending ? 'Lokal gespeichert.' : 'Mit NAS synchronisiert.');
    else if (state === 'error') msg = label + detail;
    else msg = label + (detail || 'Nur im H15-WLAN möglich. Lokal gespeichert; NAS derzeit nicht erreichbar.');
    ['nasStatus', 'nasPrefsStatus'].forEach(id => { if (el(id)) el(id).textContent = msg; });
    const chip = el('nasChip');
    if (chip && chip.dataset) {
      chip.dataset.state = !ready() ? 'off' : busy ? 'busy' : state === 'error' ? 'error' : pending ? 'pending' : state === 'online' ? 'ok' : 'off';
      chip.setAttribute('aria-label', msg);
      if (el('nasChipText')) el('nasChipText').textContent = ready() && pending ? 'NAS · ' + pending : 'NAS';
    }
    if (el('nasLastSync')) el('nasLastSync').textContent = baseline.at ? 'Letzter Abgleich: ' + new Date(baseline.at).toLocaleString('de-DE') : 'Noch kein erfolgreicher Abgleich';
    ['nasSyncBtn','nasPrefsSyncBtn'].forEach(id => {
      const b = el(id); if (!b) return; b.disabled = busy || importBusy || pairBusy;
      b.textContent = !ready() ? 'Gerät verbinden' : busy ? 'Synchronisiere …' : pending ? 'Jetzt synchronisieren (' + pending + ')' : 'Jetzt synchronisieren';
    });
    if (el('nasUrlImportBtn')) { el('nasUrlImportBtn').disabled = busy || importBusy || pairBusy || !ready(); }
    if (el('nasSearchBtn')) el('nasSearchBtn').disabled = importBusy || pairBusy || !ready();
    if (el('nasBestImportBtn')) el('nasBestImportBtn').disabled = busy || importBusy || pairBusy || !ready() || !searchResults.length;
    if (el('nasSearchResults') && el('nasSearchResults').querySelectorAll) el('nasSearchResults').querySelectorAll('button').forEach(b => {
      b.disabled = busy || importBusy || pairBusy || !ready();
    });
    if (el('nasUrlHint') && !importBusy) el('nasUrlHint').textContent = ready() ?
      'Nur im H15-WLAN. Die Website wird über die NAS abgerufen.' : 'Zuerst NAS in den Einstellungen verbinden. Manueller Import bleibt verfügbar.';
    if (el('nasSaveConfig')) el('nasSaveConfig').disabled = busy || importBusy || pairBusy;
    if (el('nasPairJoin')) el('nasPairJoin').hidden = ready();
    if (el('nasPairCreate')) el('nasPairCreate').hidden = !ready();
    if (el('nasPrefsSyncBtn')) el('nasPrefsSyncBtn').hidden = !ready();
    ['nasPairJoinBtn','nasFamilyCodeBtn','nasDiagBtn'].forEach(id => { if (el(id)) el(id).disabled = busy || importBusy || pairBusy; });
  }
  async function request(path, payload, timeout) {
    if (!ready()) throw new Error('NAS noch nicht eingerichtet.');
    return apiRequest(cfg.url, cfg.token, path, payload, timeout);
  }
  // iOS standalone can intermittently fail a cross-origin request even when the
  // NAS accepts CORS. Retry only the non-mutating library read and code redemption.
  // Never retry a received HTTP error, a write, an import or a paid AI request.
  async function apiRequest(url, token, path, payload, timeout) {
    const retryable = path === 'pair/redeem' || (path === 'library' && payload === undefined);
    try { return await apiRequestOnce(url, token, path, payload, timeout); }
    catch (error) {
      if (!retryable || !error.offline || error.timeout) throw error;
      if (path === 'pair/redeem') pairingMessage('NAS-Verbindung wird erneut versucht …');
      await new Promise(resolve => setTimeout(resolve, 350));
      try { return await apiRequestOnce(url, token, path, payload, timeout); }
      catch (second) { if (second.offline) second.message = 'NAS nach zwei Verbindungsversuchen nicht erreichbar. Im H15-WLAN erneut versuchen. Lokale Songs bleiben erhalten.'; throw second; }
    }
  }
  async function apiRequestOnce(url, token, path, payload, timeout) {
    const controller = new AbortController(), handle = setTimeout(() => controller.abort(), timeout || 10000);
    try {
      const res = await fetch(new URL('api/' + path, url), {
        method: payload === undefined ? 'GET' : 'POST',
        // Match the successful iOS standalone diagnostic: only the required headers.
        mode: 'cors',
        headers: Object.assign({}, token ? {Authorization:'Bearer ' + token} : {}, payload === undefined ? {} : {'Content-Type':'application/json'}),
        body: payload === undefined ? undefined : JSON.stringify(payload),
        cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal: controller.signal
      });
      if (res.status === 401 || res.status === 403) throw new Error('NAS-Zugriff verweigert. Verbindungscode / Freigabe prüfen.');
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const error = new Error(data && data.error || 'NAS-Fehler (' + res.status + ')'); error.code = res.status; throw error;
      }
      if (!data) throw new Error('NAS lieferte keine gültigen Daten.');
      return data;
    } catch (e) {
      if (e.name === 'AbortError' || e instanceof TypeError) { const err = new Error('NAS nicht erreichbar. Bitte H15-WLAN, HTTPS-Verbindung und ggf. den lokalen Netzwerkzugriff des Browsers prüfen.'); err.offline = true; err.timeout = e.name === 'AbortError'; throw err; }
      throw e;
    } finally { clearTimeout(handle); }
  }
  function persist(book, nextBase) {
    const keys = ['chordsheet_songs','chordsheet_folders',BASE,SETS];
    const plain = book.folders.filter(f => !isSet(f)), sets = book.folders.filter(isSet);
    const old = keys.map(k => localStorage.getItem(k));
    try {
      localStorage.setItem(keys[0], JSON.stringify(book.songs)); localStorage.setItem(keys[1], JSON.stringify(plain)); localStorage.setItem(SETS, JSON.stringify(sets));
      localStorage.setItem(BASE, JSON.stringify(nextBase));
    } catch (e) {
      keys.forEach((key, i) => { try { if (old[i] === null) localStorage.removeItem(key); else localStorage.setItem(key, old[i]); } catch (_) {} });
      throw new Error('Lokaler Speicher voll. NAS-Abgleich angehalten; bitte zuerst ein Backup erstellen.');
    }
    baseline = nextBase;
    // Only called in a safe view; no in-progress lyric/chord editor is overwritten.
    const changed = canonical({songs, folders, setlists}) !== canonical({songs:book.songs, folders:plain, setlists:sets});
    songs = book.songs; folders = plain; setlists = sets;
    if (currentSongId && !getSong(currentSongId)) currentSongId = null;
    if (root.noteStored) root.noteStored();
    if (changed) renderSongList();
  }
  async function synchronize(manual) {
    if (busy || importBusy || pairBusy || !ready() || !safeView() || !crypto.subtle) return;
    busy = true; setStatus('syncing');
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const remote = await request('library');
        if (!Array.isArray(remote.songs) || !Array.isArray(remote.folders) || !remote.serverId || !Number.isInteger(remote.version)) throw new Error('NAS-Bibliothek hat ein unbekanntes Format.');
        if (baseline.serverId && baseline.serverId !== remote.serverId) throw new Error('NAS-Bibliothek wurde ersetzt. Verbindung in den Einstellungen neu bestätigen.');
        if (!safeView()) return;
        const local = localBook(), before = canonical(local), beforeBase = localStorage.getItem(BASE);
        const merged = await mergeBooks(local, remote, baseline.hashes || {}, uid);
        const finalHashes = await hashes(merged.book);
        if (!safeView() || canonical(localBook()) !== before || localStorage.getItem(BASE) !== beforeBase) { schedule(800); return; }
        // Persist merged data first, together with the remote base. A failed PUT
        // is then retried without losing local edits or creating conflict copies again.
        const oldAt = baseline.at;
        persist(merged.book, {serverId:remote.serverId, hashes:merged.remoteHashes, at:oldAt});
        if (merged.conflicts) toast(merged.conflicts + ' Sync-Konflikt(e): abweichende Versionen wurden erhalten.');
        if (canonical(merged.book) !== canonical({songs:remote.songs, folders:remote.folders})) {
          try { await request('library', Object.assign({serverId:remote.serverId, version:remote.version}, merged.book)); }
          catch (e) { if (e.code === 409) { if (safeView()) continue; schedule(800); return; } throw e; }
        }
        const nextBase = {serverId:remote.serverId, hashes:finalHashes, at:new Date().toISOString()};
        localStorage.setItem(BASE, JSON.stringify(nextBase)); baseline = nextBase;
        setStatus('online');
        if (manual) toast('NAS-Abgleich abgeschlossen. Neue Änderungen werden erneut abgeglichen.');
        return;
      }
      throw new Error('Gleichzeitige Änderungen. Bitte erneut synchronisieren.');
    } catch (e) {
      setStatus(e.offline ? 'offline' : 'error', e.message);
      if (manual) toast(e.message);
    } finally { busy = false; if (state === 'syncing') state = 'offline'; refreshStatus(); if (again) { again = false; schedule(300); } }
  }
  function schedule(delay) {
    clearTimeout(timer);
    if (!ready()) return;
    // Waehrend eines laufenden Abgleichs nur vormerken, danach genau einmal nachholen
    timer = setTimeout(() => { if (busy) again = true; else synchronize(false); }, delay === undefined ? 1000 : delay);
  }
  function changed() {
    if (!initialized) return;
    clearTimeout(statusTimer); statusTimer = setTimeout(refreshStatus, 200);
    schedule(1200);
  }
  function openSettings() {
    el('nasAddress').value = cfg.url || (location.hostname.endsWith('.github.io') ? DEFAULT_NAS_URL : new URL('./', location.href).href);
    el('nasToken').value = cfg.token || '';
    refreshStatus();
  }
  function saveSettings() {
    if (busy || importBusy || pairBusy) return;
    try {
      const url = baseURL(el('nasAddress').value), token = el('nasToken').value.trim();
      if (token.length < 24) throw new Error('Bitte den NAS-Verbindungscode (mind. 24 Zeichen) eingeben.');
      if (cfg.url !== url || (baseline.serverId && state === 'error' && detail.includes('ersetzt'))) {
        if (cfg.url && !confirm('NAS-Verbindung wechseln? Lokale Songs bleiben erhalten; die Bibliotheken werden beim nächsten Abgleich zusammengeführt.')) return;
        localStorage.removeItem(BASE); baseline = {};
      }
      cfg = {url,token}; localStorage.setItem(CONFIG, JSON.stringify(cfg));
      setStatus('offline'); synchronize(true);
    } catch (e) { toast(e.message); }
  }
  function manual() {
    if (!ready()) { openPrefsSheet(); openSettings(); el('nasPairInput')?.focus(); return; }
    synchronize(true);
  }
  function pairingMessage(text, testUrl) {
    const node = el('nasPairMessage');
    if (node) { node.textContent = text; node.hidden = !text; }
    const link = el('nasPairTest');
    if (link) { link.hidden = !testUrl; if (testUrl) link.href = testUrl; }
  }
  // Run the same harmless tests inside the actual installed app, without using
  // the family code, saved bearer token, song contents or changing NAS state.
  async function diagnoseConnection() {
    if (busy || pairBusy || importBusy) return;
    pairBusy = true; refreshStatus();
    const output = el('nasDiagReport');
    if (!output) { pairBusy = false; refreshStatus(); return; }
    output.hidden = false; output.value = 'SONGCHORD V45 – NAS-DIAGNOSE\n';
    const add = line => { output.value += line + '\n'; };
    const copy = el('nasDiagCopy'); if (copy) {copy.hidden = false; copy.disabled = true;}
    try {
      const url = baseURL(el('nasAddress').value);
      add('Origin: ' + new URL(location.href).origin);
      add('NAS-Ziel: ' + url);
      if (typeof navigator !== 'undefined') {
        add('Standalone: ' + (navigator.standalone === true || (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches)));
        add('Service Worker aktiv: ' + !!navigator.serviceWorker?.controller);
        if (typeof window !== 'undefined' && typeof document !== 'undefined' && typeof window.getComputedStyle === 'function') {
          add('Viewport: ' + window.innerWidth + '×' + window.innerHeight + '; sichtbar: ' + Math.round(window.visualViewport?.height || window.innerHeight));
          for (const id of ['header','headerNav','bottomNav']) {
            const node = document.getElementById(id);
            if (!node) { add(id + ': fehlt im DOM'); continue; }
            const rect = node.getBoundingClientRect(), style = window.getComputedStyle(node);
            add(id + ': ' + style.display + '; y=' + Math.round(rect.top) + ' h=' + Math.round(rect.height));
          }
        }
      }
      async function probe(label, path, options) {
        const controller = new AbortController(), timer = setTimeout(()=>controller.abort(), 8000);
        try {
          const response = await fetch(new URL(path,url),Object.assign({mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal},options));
          add(label + ': HTTP ' + response.status);
        } catch(e) { add(label + ': ' + (e.name === 'AbortError' ? 'Timeout' : 'Netzwerkfehler (' + e.name + ')')); }
        finally { clearTimeout(timer); }
      }
      await probe('Bibliothek (ohne echten Token)','api/library',{headers:{Authorization:'Diagnostic'}});
      // Invalid JSON is rejected by read_payload before any code check/rate limit.
      const testPost={method:'POST',headers:{'Content-Type':'application/json'},body:'{'};
      await probe('Anmeldung ohne Accept-Header','api/pair/redeem',testPost);
      await probe('Anmeldung mit Accept-Header (Vergleich)','api/pair/redeem',Object.assign({},testPost,{headers:{'Content-Type':'application/json',Accept:'application/json'}}));
      if (typeof XMLHttpRequest !== 'undefined') {
        await new Promise(resolve=>{
          try {
            const xhr=new XMLHttpRequest();
            xhr.open('POST',new URL('api/pair/redeem',url).href,true);
            xhr.timeout=8000; xhr.withCredentials=false;
            xhr.setRequestHeader('Content-Type','application/json');
            xhr.onload=()=>{add('Anmeldung via XMLHttpRequest: HTTP '+xhr.status);resolve();};
            xhr.onerror=xhr.ontimeout=xhr.onabort=()=>{add('Anmeldung via XMLHttpRequest: Netzwerkfehler');resolve();};
            xhr.send('{');
          } catch(e) {add('Anmeldung via XMLHttpRequest: Netzwerkfehler');resolve();}
        });
      }
      if (typeof navigator !== 'undefined' && navigator.serviceWorker?.controller && typeof MessageChannel !== 'undefined') {
        // Independent, harmless probe made in the worker itself, not the page.
        await new Promise(resolve=>{
          const channel = new MessageChannel(); let finished = false, timer;
          const done = () => {if(finished)return;finished=true;clearTimeout(timer);channel.port1.close();resolve();};
          timer=setTimeout(()=>{add('Worker-Diagnose: keine Antwort (ggf. App neu öffnen)');done();},2000);
          channel.port1.onmessage=event=>{
            if(event.data?.started){clearTimeout(timer);timer=setTimeout(()=>{add('Worker-Diagnose: Timeout');done();},18000);return;}
            if(Array.isArray(event.data?.results))event.data.results.forEach(line=>add('Worker: '+line));
            done();
          };
          try {navigator.serviceWorker.controller.postMessage({type:'SONGCHORD_NAS_PROBE'},[channel.port2]);}
          catch(_) {add('Worker-Diagnose: nicht verfügbar');done();}
        });
      }
      add('Erwartet: HTTP 401 bei Bibliothek, HTTP 400 bei Anmeldung.');
    } catch (e) { add('Diagnose nicht möglich: ' + e.message); }
    finally { pairBusy = false; if (copy) copy.disabled = false; refreshStatus(); }
  }
  async function copyDiagnosis() {
    const output = el('nasDiagReport'); if (!output) return;
    try { await navigator.clipboard.writeText(output.value); toast('Diagnose kopiert'); }
    catch (_) { output.focus(); output.select(); }
  }
  const validCode = code => code.length >= 6 && code.length <= 32;
  // Fester Familiencode: einmal auf einem verbundenen Gerät festlegen, gilt für alle neuen Geräte.
  async function saveFamilyCode() {
    if (!ready() || busy || importBusy || pairBusy) return;
    const input = el('nasFamilyCode'), code = input.value.trim();
    if (!validCode(code)) { pairingMessage('Der Familiencode braucht 6 bis 32 Zeichen.'); return; }
    pairBusy = true; pairingMessage('Familiencode wird gespeichert …'); refreshStatus();
    try {
      await request('pair/code', {code});
      input.value = '';
      pairingMessage('Familiencode gespeichert: ' + code + '. Er gilt für alle neuen Geräte, bis du ihn änderst.');
    } catch (e) {
      pairingMessage(e.code === 404 ? 'Auf der NAS läuft noch die alte Version. Bitte zuerst den NAS-Dienst aktualisieren.' : e.message, e.offline && cfg.url);
    } finally { pairBusy = false; refreshStatus(); }
  }
  async function redeemPairCode() {
    if (ready() || busy || pairBusy || importBusy) return;
    const input = el('nasPairInput'), code = input.value.trim();
    if (!validCode(code)) { pairingMessage('Bitte den Familiencode eingeben (mindestens 6 Zeichen).'); return; }
    input.blur?.();
    pairBusy = true; pairingMessage('Gerät wird verbunden …'); refreshStatus();
    let connected = false, url = '';
    try {
      url = baseURL(el('nasAddress').value);
      const result = await apiRequest(url, '', 'pair/redeem', {code});
      if (typeof result.token !== 'string' || result.token.length < 24) throw new Error('NAS lieferte keinen gültigen Verbindungscode.');
      const next = {url, token:result.token};
      localStorage.setItem(CONFIG, JSON.stringify(next));
      localStorage.removeItem(BASE); baseline = {}; cfg = next;
      input.value = ''; el('nasToken').value = cfg.token;
      setStatus('offline'); connected = true;
      pairingMessage('Gerät verbunden – Songbibliothek wird abgeglichen.');
    } catch (e) { pairingMessage(e.message, e.offline && url); }
    finally { pairBusy = false; refreshStatus(); }
    if (connected) {
      await synchronize(true);
      pairingMessage(state === 'online' ? 'Gerät verbunden.' : 'Familiencode akzeptiert. NAS-Abgleich noch nicht abgeschlossen. ' + (detail || 'Bitte erneut synchronisieren.'));
    }
  }
  function resetSearch() {
    searchEpoch++;
    searchResults = []; searchContext = {};
    const best = el('nasBestImportBtn');
    if (best) { best.hidden = true; best.textContent = 'KI-Import aus bestem Treffer'; }
    const list = el('nasSearchResults');
    if (list) { list.textContent = ''; list.hidden = true; }
    const status = el('nasSearchStatus');
    if (status) status.textContent = ready() ? 'KI findet passende Songversionen. Nur im H15-WLAN.' : 'Für den KI-Import zuerst NAS verbinden.';
  }
  function publicResultUrl(value) {
    try {
      const u = new URL(value);
      if (['http:', 'https:'].includes(u.protocol) && !u.username && !u.password) return u.href;
    } catch (_) {}
    return '';
  }
  function activeImport(epoch) {
    return epoch === searchEpoch && el('importModal').classList.contains('visible');
  }
  async function reviewImported(data, suggested, epoch) {
    if (!data.text || typeof data.text !== 'string') throw new Error('Keine importierbaren Inhalte gefunden.');
    if (!activeImport(epoch)) return;
    const image = data.image ? await normalizeImportedImage(data.image) : '';
    if (!activeImport(epoch)) return;
    closeImportModal();
    openReview(data.text, {title:data.title || '', artist:data.artist || '', key:data.key || '', capo:data.capo || 0,
      image, imageSource:image ? publicResultUrl(data.imageSource) : '', imageRequested:true,
      sourceUrl:publicResultUrl(data.sourceUrl), sourcesChecked:Number.isInteger(data.sourcesChecked) ? data.sourcesChecked : 0}, suggested);
    el('nasImportUrl').value = '';
    toast('Songentwurf erstellt – bitte Text, Akkorde und Bild prüfen.');
  }
  function renderSearchResults() {
    const list = el('nasSearchResults');
    if (!list) return;
    list.textContent = ''; list.hidden = !searchResults.length;
    searchResults.forEach((result, index) => {
      const row = document.createElement('article'); row.className = 'nas-hit';
      const source = document.createElement('a'); source.className = 'nas-hit-title';
      source.href = result.url; source.target = '_blank'; source.rel = 'noopener noreferrer';
      source.textContent = result.title || new URL(result.url).hostname;
      const host = document.createElement('div'); host.className = 'nas-hit-host';
      host.textContent = new URL(result.url).hostname;
      row.append(source, host);
      const preview = result.preview;
      const note = document.createElement('div'); note.className = 'nas-hit-preview';
      if (!preview) note.textContent = 'Vorschau wird geprüft …';
      else if (preview.status === 'ready') {
        note.textContent = 'Akkorde und Textstruktur erkannt';
        note.className += ' nas-hit-ok';
        if (typeof preview.heading === 'string' && preview.heading && preview.heading !== result.title) {
          const heading = document.createElement('div'); heading.className = 'nas-hit-detail';
          heading.textContent = preview.heading;
          row.append(heading);
        }
        if (Array.isArray(preview.chords) && preview.chords.length) {
          const chords = document.createElement('div'); chords.className = 'nas-hit-chords';
          preview.chords.slice(0,12).forEach(chord => {
            const chip = document.createElement('span'); chip.textContent = String(chord); chords.append(chip);
          });
          row.append(chords);
        }
        if (typeof preview.excerpt === 'string' && preview.excerpt.trim()) {
          const snippet = document.createElement('div'); snippet.className = 'nas-hit-excerpt';
          snippet.textContent = preview.excerpt + ' …'; row.append(snippet);
        }
        if (Array.isArray(preview.sections) && preview.sections.length) {
          const section = document.createElement('div'); section.className = 'nas-hit-detail';
          section.textContent = preview.sections.slice(0,5).join(' · '); row.append(section);
        }
      } else if (preview.status === 'unclear') note.textContent = 'Format nicht eindeutig erkannt – KI-Import kann versucht werden.';
      else note.textContent = 'Keine automatische Vorschau verfügbar. Quelle kann im Browser geöffnet werden.';
      row.append(note);
      if (result.error) {
        const error = document.createElement('div'); error.className = 'nas-hit-detail';
        error.textContent = result.error; row.append(error);
      }
      const button = document.createElement('button'); button.type = 'button'; button.className = 'btn nas-hit-action';
      button.textContent = result.loading ? 'KI importiert …' : 'KI-Import';
      button.disabled = busy || importBusy || pairBusy || !ready();
      button.addEventListener('click', () => importSelected(index));
      row.append(button); list.append(row);
    });
  }
  async function searchSongs() {
    if (importBusy || pairBusy || !ready()) { toast('NAS-Verbindung im H15-WLAN erforderlich.'); return; }
    const title = el('webTitle').value.trim(), artist = '';
    if (!title) { toast('Bitte einen Songtitel eingeben.'); return; }
    resetSearch(); const epoch = searchEpoch, status = el('nasSearchStatus');
    searchContext = {title, artist};
    importBusy = true; status.textContent = 'KI sucht passende Songseiten …'; refreshStatus();
    try {
      const data = await request('search', {title, artist}, 55000);
      if (!activeImport(epoch)) return;
      if (!Array.isArray(data.results)) throw new Error('NAS lieferte keine gültigen Suchquellen.');
      const seen = new Set();
      searchResults = data.results.slice(0,6).map(r => ({
        url:publicResultUrl(r && r.url), title:typeof r?.title === 'string' ? r.title : ''
      })).filter(r => r.url && !seen.has(r.url) && seen.add(r.url));
      if (!searchResults.length) throw new Error('Keine passenden Songseiten gefunden. Titel oder Interpreten kürzer eingeben.');
      status.textContent = searchResults.length + ' Vorschläge – prüfe Akkordvorschauen …';
      renderSearchResults();
      try {
        const data = await request('preview', {urls:searchResults.map(r => r.url)}, 30000);
        if (!activeImport(epoch)) return;
        const previews = new Map((Array.isArray(data.previews) ? data.previews : []).map(p => [publicResultUrl(p.url),p]));
        searchResults.forEach(r => { r.preview = previews.get(r.url) || {status:'unavailable'}; });
      } catch (_) {
        if (!activeImport(epoch)) return;
        searchResults.forEach(r => { r.preview = {status:'unavailable'}; });
      }
      status.textContent = searchResults.length + ' Treffer. Wähle eine Version oder lass die KI den besten Treffer importieren.';
      if (el('nasBestImportBtn')) el('nasBestImportBtn').hidden = false;
      renderSearchResults();
    } catch (e) {
      if (activeImport(epoch)) { status.textContent = e.message; toast(e.message); }
    } finally { importBusy = false; refreshStatus(); }
  }
  async function importBest() {
    if (!searchResults.length || busy || importBusy || pairBusy || !ready()) return;
    const epoch = searchEpoch, status = el('nasSearchStatus'), button = el('nasBestImportBtn');
    // Keep the search ranking within each preview quality tier. The backend
    // compares readable source documents using the original free-form query.
    const rank = r => r.preview?.status === 'ready' ? 0 : r.preview?.status === 'unclear' ? 1 : 2;
    const urls = [...searchResults].sort((a,b) => rank(a)-rank(b)).map(r => r.url);
    importBusy = true; button.textContent = 'KI wählt und importiert …';
    status.textContent = 'KI vergleicht geeignete Treffer, bereinigt Text und Akkorde und sucht ein Songbild …';
    refreshStatus();
    try {
      const data = await request('auto-import', {title:searchContext.title, artist:'', urls, free_query:true}, 85000);
      await reviewImported(data, {}, epoch);
    } catch (e) {
      if (activeImport(epoch)) {
        status.textContent = e.message + ' Du kannst weiterhin einen Treffer direkt importieren.';
        toast(e.message);
      }
    } finally {
      importBusy = false;
      button.textContent = 'KI-Import aus bestem Treffer';
      refreshStatus();
    }
  }
  async function importSelected(index) {
    const selected = searchResults[index];
    if (!selected || busy || importBusy || pairBusy || !ready()) return;
    const epoch = searchEpoch, status = el('nasSearchStatus');
    importBusy = true; selected.loading = true; selected.error = ''; status.textContent = 'KI bereinigt die ausgewählte Songversion und sucht ein passendes Bild …';
    renderSearchResults(); refreshStatus();
    try {
      const data = await request('import', {url:selected.url}, 105000);
      await reviewImported(data, searchContext, epoch);
    } catch (e) {
      if (activeImport(epoch)) {
        selected.error = e.message; status.textContent = e.message + ' Du kannst einen anderen Treffer auswählen.';
        toast(e.message);
      }
    } finally { selected.loading = false; importBusy = false; if (activeImport(epoch)) renderSearchResults(); refreshStatus(); }
  }
  // Ein Schritt fuer die Trefferliste: suchen, pruefen, beste Version holen. Fehler behalten ihre genaue Ursache.
  async function autoImport(song, progress) {
    if (!ready()) throw new Error('KI-Import: Gerät zuerst in den Einstellungen mit der NAS verbinden.');
    if (importBusy || pairBusy) throw new Error('Der vorige Import läuft noch. Bitte gleich noch einmal versuchen.');
    importBusy = true; refreshStatus();
    try {
      progress('KI prüft die fünf Suchtreffer und importiert die beste Akkordversion …');
      // One server operation: no duplicate preview downloads, no re-import
      // cooldown between discovery and the bounded comparison/fallback.
      const data = await request('auto-import', {title:song.title, artist:song.artist, discover:true}, 240000);
      if (typeof data.text !== 'string' || !data.text.trim()) throw new Error('KI-Import lieferte keinen verwendbaren Song.');
      return Object.assign({}, data, {sourceUrl:publicResultUrl(data.sourceUrl), imageSource:publicResultUrl(data.imageSource)});
    } catch (e) {
      // Preserve precise source/AI errors rather than replacing every 422.
      if (e.timeout) throw new Error('KI-Import hat zu lange gedauert. Kein Song gespeichert.');
      if (e.offline) { reachable = false; throw new Error('NAS nicht erreichbar. KI-Import geht nur im H15-WLAN.'); }
      throw e;
    } finally { importBusy = false; refreshStatus(); }
  }
  // User-selected search: DDG first, independent KI web search only on refusal.
  async function searchBrowser(query) {
    if (!ready()) throw new Error('Gerät zuerst mit der NAS verbinden.');
    if (importBusy || pairBusy) throw new Error('Eine Anfrage läuft bereits. Bitte kurz warten.');
    importBusy = true; refreshStatus();
    try {
      const data = await request('browser-search', {query, allow_ai_fallback:true}, 75000);
      if (!['DuckDuckGo','OpenAI'].includes(data.provider) || !Array.isArray(data.results)) throw new Error('Keine gültige Trefferliste.');
      const seen = new Set();
      const results = data.results.map(r => ({
        url:publicResultUrl(r && r.url), title:typeof r?.title === 'string' ? r.title.slice(0,240) : ''
      })).filter(r => r.url && !seen.has(r.url) && seen.add(r.url)).slice(0,5);
      return {results, provider:data.provider, notice:typeof data.notice === 'string' ? data.notice.slice(0,300) : ''};
    } finally { importBusy = false; refreshStatus(); }
  }
  // Import precisely the URL selected by the user; no alternate source search.
  async function importBrowserUrl(value, song) {
    const url = publicResultUrl(value);
    if (!url) throw new Error('Bitte eine gültige Webseiten-URL eingeben.');
    if (!ready()) throw new Error('Gerät zuerst mit der NAS verbinden.');
    if (importBusy || pairBusy) throw new Error('Eine Anfrage läuft bereits. Bitte kurz warten.');
    importBusy = true; refreshStatus();
    try {
      const data = await request('import', {url,title:song.title,artist:song.artist}, 130000);
      if (typeof data.text !== 'string' || !data.text.trim()) throw new Error('Die gewählte Seite liefert keinen importierbaren Song.');
      return Object.assign({}, data, {sourceUrl:publicResultUrl(data.sourceUrl) || url,imageSource:publicResultUrl(data.imageSource)});
    } finally { importBusy = false; refreshStatus(); }
  }
  async function importUrl() {
    const input = el('nasImportUrl'), url = publicResultUrl(input.value.trim());
    if (!url) { toast('Bitte eine gültige Webseiten-URL eingeben.'); return; }
    if (busy || importBusy || pairBusy || !ready()) { toast('NAS-Verbindung im H15-WLAN erforderlich.'); return; }
    const epoch = searchEpoch, status = el('nasUrlHint');
    importBusy = true; status.textContent = 'Text, Akkorde und Songbild werden gesucht …'; refreshStatus();
    try {
      const data = await request('import', {url}, 105000);
      await reviewImported(data, {}, epoch);
    } catch (e) {
      if (activeImport(epoch)) { status.textContent = e.message + ' Bitte bei Bedarf den manuellen Import nutzen.'; toast(e.message); }
    } finally { importBusy = false; refreshStatus(); }
  }
  function init() {
    if (initialized) return;
    initialized = true; cfg = read(CONFIG); baseline = read(BASE); openSettings();
    setStatus(ready() ? 'offline' : 'not-configured');
    window.addEventListener('online', () => schedule(100));
    window.addEventListener('offline', () => setStatus('offline'));
    window.addEventListener('focus', () => schedule(100));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(100); });
    window.addEventListener('storage', e => {
      if ([CONFIG,BASE,'chordsheet_songs','chordsheet_folders',SETS].includes(e.key) && safeView() && !busy) {
        cfg = read(CONFIG); baseline = read(BASE); const book = localBook(); songs = book.songs; folders = book.folders.filter(f => !isSet(f)); setlists = book.folders.filter(isSet); if (root.noteStored) root.noteStored(); renderSongList(); refreshStatus();
      }
    });
    setInterval(() => { if (!document.hidden) synchronize(false); }, 45000);
    schedule(300);
  }
  root.SongChordNAS = {autoImport, searchBrowser, importBrowserUrl, init, changed, openSettings, saveSettings, manual, importUrl, searchSongs, importBest, resetSearch, saveFamilyCode, redeemPairCode, diagnoseConnection, copyDiagnosis, viewChanged: () => { if (initialized && safeView()) schedule(300); }};
})(typeof window !== 'undefined' ? window : globalThis);
