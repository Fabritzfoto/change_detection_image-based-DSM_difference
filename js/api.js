(function (global) {
    'use strict';

    var LOCAL_STORAGE_KEY = 'mein_backbuch_state_v1';
    var PENDING_OFFLINE_KEY = 'mein_backbuch_pending_drive_sync_v1';
    var MOBILE_GEMINI_KEY_STORAGE = 'mein_backbuch_mobile_gemini_v1';
    var GEMINI_MODELS_CACHE_KEY = 'mein_backbuch_gemini_models_v1';
    var DEFAULT_GEMINI_MODELS = [
        { id: 'gemini-2.5-flash', displayName: 'Gemini 2.5 Flash (Empfohlen – schnell & günstig)' },
        { id: 'gemini-2.5-pro', displayName: 'Gemini 2.5 Pro (besonders stark bei schwerer Handschrift)' },
        { id: 'gemini-2.5-flash-lite', displayName: 'Gemini 2.5 Flash-Lite (sehr sparsam)' }
    ];
    var saveTimer = null;
    var serverAvailable = false;
    var statusCallback = null;
    var remoteMergeCallback = null;

    function hasPendingOfflineSync() {
        try { return localStorage.getItem(PENDING_OFFLINE_KEY) === '1'; } catch (e) { return false; }
    }

    function setPendingOfflineSync(flag) {
        try {
            if (flag) localStorage.setItem(PENDING_OFFLINE_KEY, '1');
            else localStorage.removeItem(PENDING_OFFLINE_KEY);
        } catch (e) { }
    }

    function readCachedLocalState() {
        try {
            var raw = localStorage.getItem(LOCAL_STORAGE_KEY);
            if (raw) {
                var parsed = JSON.parse(raw);
                if (parsed && Array.isArray(parsed.recipes)) {
                    return normalizeState(parsed);
                }
            }
        } catch (e) { }
        return null;
    }

    function setStatusCallback(fn) {
        statusCallback = fn;
    }

    function setRemoteMergeCallback(fn) {
        remoteMergeCallback = fn;
    }

    function notifyStatus(state, text) {
        if (typeof statusCallback === 'function') {
            statusCallback(state, text);
        }
    }

    function isServerAvailable() {
        return serverAvailable;
    }

    function isDriveActive() {
        return Boolean(global.BackbuchGDrive && global.BackbuchGDrive.isEnabled() && global.BackbuchGDrive.isSignedIn());
    }

    function getStorageMode() {
        if (global.BackbuchGDrive && global.BackbuchGDrive.isEnabled()) {
            return isDriveActive() ? 'gdrive' : 'gdrive-disconnected';
        }
        return serverAvailable ? 'local' : 'browser';
    }

    async function checkHealth() {
        if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') {
            serverAvailable = false;
            return { ok: false, offline: true };
        }
        try {
            var res = await fetch('/api/health', { cache: 'no-store' });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            var ct = (res.headers.get('content-type') || '').toLowerCase();
            if (ct.indexOf('application/json') === -1) throw new Error('Not local API');
            var data = await res.json();
            serverAvailable = Boolean(data && data.ok);
            return data;
        } catch (err) {
            serverAvailable = false;
            return { ok: false, offline: true };
        }
    }

    async function loadState() {
        await checkHealth();

        // 1. If Google Drive mode is enabled: reuse cached token or attempt automatic silent reconnect
        if (global.BackbuchGDrive && global.BackbuchGDrive.isEnabled()) {
            try {
                if (!global.BackbuchGDrive.isSignedIn()) {
                    notifyStatus('saving', '☁️ Verbinde automatisch …');
                    await global.BackbuchGDrive.trySilentReconnect();
                }
                if (global.BackbuchGDrive.isSignedIn()) {
                    notifyStatus('saving', 'Lade aus Google Drive …');
                    var cachedBefore = readCachedLocalState();
                    var pendingOffline = hasPendingOfflineSync();
                    var gd = await global.BackbuchGDrive.loadState();
                    if (gd && gd.initialized && gd.state) {
                        var normDrive = normalizeState(gd.state);
                        if (pendingOffline && cachedBefore && global.BackbuchSync) {
                            var mergedStart = global.BackbuchSync.mergeStates(cachedBefore, normDrive);
                            normDrive = normalizeState(mergedStart.mergedState);
                            await global.BackbuchGDrive.saveState(normDrive);
                        }
                        setPendingOfflineSync(false);
                        saveToLocalStorage(normDrive);
                        notifyStatus('saved', '☁️ Google Drive ✓');
                        return normDrive;
                    }
                    var initialDrive = cachedBefore || global.BackbuchSeed.createInitialState();
                    await global.BackbuchGDrive.saveState(initialDrive);
                    setPendingOfflineSync(false);
                    saveToLocalStorage(initialDrive);
                    notifyStatus('saved', '☁️ Google Drive ✓');
                    return initialDrive;
                }
            } catch (eDrive) {
                console.warn('Google Drive konnte beim Start nicht geladen werden:', eDrive);
            }

            // Drive enabled, currently offline/not yet silently signed in -> show latest cached Drive snapshot first!
            var cachedDrive = readCachedLocalState();
            if (cachedDrive) {
                notifyStatus('error', '☁️ Bitte verbinden');
                return cachedDrive;
            }
            notifyStatus('error', '☁️ Bitte verbinden');
        }

        // 2. Local Backbuch.exe server
        if (serverAvailable) {
            try {
                var res = await fetch('/api/state', { cache: 'no-store' });
                if (res.ok) {
                    var parsed = await res.json();
                    if (parsed && parsed.initialized && Array.isArray(parsed.recipes)) {
                        var mode = getStorageMode();
                        notifyStatus(mode === 'gdrive-disconnected' ? 'error' : 'saved', mode === 'gdrive-disconnected' ? '☁️ Bitte verbinden' : 'Lokal gespeichert');
                        return normalizeState(parsed);
                    }
                    if (parsed && parsed.initialized === false) {
                        var initial = global.BackbuchSeed.createInitialState();
                        await saveStateNow(initial);
                        return initial;
                    }
                }
            } catch (e) {
                console.error('Fehler beim Laden vom Server (überschreibe bestehende Datei NICHT):', e);
                notifyStatus('error', 'Ladefehler – bitte F5');
            }
            var fallbackCached = readCachedLocalState();
            if (fallbackCached) return fallbackCached;
            return global.BackbuchSeed.createInitialState();
        }

        // 3. Browser cache / PWA offline emergency read fallback
        try {
            var raw = localStorage.getItem(LOCAL_STORAGE_KEY);
            if (raw) {
                var localParsed = JSON.parse(raw);
                if (localParsed && Array.isArray(localParsed.recipes)) {
                    var m = getStorageMode();
                    notifyStatus(m === 'gdrive-disconnected' ? 'error' : 'saved', m === 'gdrive-disconnected' ? '☁️ Offline / Anmelden' : 'Browser-Speicher');
                    return normalizeState(localParsed);
                }
            }
        } catch (e2) {
            console.warn('Fehler beim Lesen aus localStorage:', e2);
        }

        var seed = global.BackbuchSeed.createInitialState();
        saveToLocalStorage(seed);
        notifyStatus('saved', 'Browser-Speicher');
        return seed;
    }

    function normalizeState(st) {
        var base = global.BackbuchSeed.createInitialState();
        st.version = st.version || 1;
        st.initialized = true;
        st.settings = Object.assign({}, base.settings, st.settings || {});
        st.collections = Array.isArray(st.collections) ? st.collections : base.collections;
        st.pantry = st.pantry || base.pantry;
        st.pantry.staples = Array.isArray(st.pantry.staples) ? st.pantry.staples : base.pantry.staples;
        st.pantry.available = Array.isArray(st.pantry.available) ? st.pantry.available : [];
        st.shoppingList = Array.isArray(st.shoppingList) ? st.shoppingList : [];
        st.recipes = Array.isArray(st.recipes) ? st.recipes : [];
        st.recipes.forEach(function (r) {
            if (typeof r.sourceUrl !== 'string') r.sourceUrl = '';
            if (typeof r.originalScan !== 'string') r.originalScan = '';
            if (!Array.isArray(r.bakeLog)) r.bakeLog = [];
        });
        if (global.BackbuchSync) {
            global.BackbuchSync.ensureSyncMeta(st);
        }
        return st;
    }

    function saveToLocalStorage(state) {
        try {
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
        } catch (e) {
            console.warn('localStorage voll oder nicht verfügbar:', e);
        }
    }

    function scheduleSave(state, delayMs) {
        if (saveTimer) {
            clearTimeout(saveTimer);
        }
        notifyStatus('saving', 'Speichere …');
        saveTimer = setTimeout(function () {
            saveTimer = null;
            saveStateNow(state);
        }, typeof delayMs === 'number' ? delayMs : 450);
    }

    async function saveStateNow(state) {
        if (saveTimer) {
            clearTimeout(saveTimer);
            saveTimer = null;
        }

        saveToLocalStorage(state);

        // 1. Central Google Drive storage mode
        if (global.BackbuchGDrive && global.BackbuchGDrive.isEnabled()) {
            if (!global.BackbuchGDrive.isSignedIn()) {
                await global.BackbuchGDrive.trySilentReconnect();
            }
            if (!global.BackbuchGDrive.isSignedIn()) {
                setPendingOfflineSync(true);
                notifyStatus('error', '☁️ Nicht angemeldet');
                return { ok: false, authRequired: true, error: 'Lokal zwischengespeichert – bitte kurz mit Google verbinden, um in Drive zu sichern.' };
            }
            notifyStatus('saving', '☁️ Speichere in Drive …');
            try {
                var gdRes = await global.BackbuchGDrive.saveState(state);
                if (gdRes && gdRes.mergedFromRemote && gdRes.state && typeof remoteMergeCallback === 'function') {
                    remoteMergeCallback(normalizeState(gdRes.state));
                }
                setPendingOfflineSync(false);
                // Keep local read-cache fresh
                saveToLocalStorage(gdRes.state || state);
                notifyStatus('saved', '☁️ Google Drive ✓');
                return gdRes;
            } catch (errDrive) {
                console.error('Google Drive Speichern fehlgeschlagen:', errDrive);
                setPendingOfflineSync(true);
                notifyStatus('error', errDrive.message === 'AUTH_EXPIRED' ? '☁️ Sitzung abgelaufen' : '☁️ Sync-Fehler');
                return { ok: false, authRequired: errDrive.message === 'AUTH_EXPIRED', error: errDrive.message };
            }
        }

        // 2. Local PC Backbuch.exe server
        if (!serverAvailable) {
            notifyStatus('saved', 'Browser-Speicher ✓');
            return { ok: true, offline: true };
        }

        notifyStatus('saving', 'Speichere …');
        try {
            var res = await fetch('/api/state', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json; charset=utf-8' },
                body: JSON.stringify(state, null, 2)
            });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            var data = await res.json();
            notifyStatus('saved', 'Gespeichert ✓');
            return data;
        } catch (err) {
            console.error('Speichern fehlgeschlagen:', err);
            notifyStatus('error', 'Speicherfehler!');
            return { ok: false, error: err.message };
        }
    }

    async function syncDriveNow(currentState) {
        if (!global.BackbuchGDrive || !global.BackbuchGDrive.isEnabled()) {
            return { ok: false, authRequired: false };
        }
        if (!global.BackbuchGDrive.isSignedIn()) {
            await global.BackbuchGDrive.trySilentReconnect();
        }
        if (!isDriveActive()) {
            return { ok: false, authRequired: true };
        }
        notifyStatus('saving', '☁️ Synchronisiere …');
        try {
            var pushPending = hasPendingOfflineSync();
            var res = await global.BackbuchGDrive.syncNow(currentState, pushPending);
            setPendingOfflineSync(false);
            notifyStatus('saved', '☁️ Google Drive ✓');
            if (res && res.state) {
                var norm = normalizeState(res.state);
                saveToLocalStorage(norm);
                return Object.assign({}, res, { state: norm });
            }
            return res;
        } catch (e) {
            notifyStatus('error', e.message === 'AUTH_EXPIRED' ? '☁️ Bitte verbinden' : '☁️ Sync-Fehler');
            return { ok: false, authRequired: e.message === 'AUTH_EXPIRED', error: e.message };
        }
    }

    function compressImageFile(file, maxDimension, quality) {
        maxDimension = maxDimension || 1400;
        quality = quality || 0.84;

        return new Promise(function (resolve, reject) {
            var reader = new FileReader();
            reader.onerror = function () { reject(new Error('Datei konnte nicht gelesen werden')); };
            reader.onload = function () {
                var img = new Image();
                img.onerror = function () { reject(new Error('Kein gültiges Bildformat')); };
                img.onload = function () {
                    var w = img.naturalWidth || img.width;
                    var h = img.naturalHeight || img.height;
                    var scale = Math.min(1, maxDimension / Math.max(w, h));
                    var targetW = Math.max(1, Math.round(w * scale));
                    var targetH = Math.max(1, Math.round(h * scale));

                    var canvas = document.createElement('canvas');
                    canvas.width = targetW;
                    canvas.height = targetH;
                    var ctx = canvas.getContext('2d');
                    ctx.fillStyle = '#FFFDF9';
                    ctx.fillRect(0, 0, targetW, targetH);
                    ctx.drawImage(img, 0, 0, targetW, targetH);

                    var dataUrl = canvas.toDataURL('image/jpeg', quality);
                    resolve(dataUrl);
                };
                img.src = reader.result;
            };
            reader.readAsDataURL(file);
        });
    }

    async function uploadImage(file, nameHint) {
        var dataUrl = await compressImageFile(file, 1400, 0.84);

        if (isDriveActive()) {
            return await global.BackbuchGDrive.uploadImageDataUrl(dataUrl, nameHint || 'rezept');
        }

        if (!serverAvailable) {
            return { ok: true, url: dataUrl };
        }

        var res = await fetch('/api/images', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: JSON.stringify({
                name: nameHint || 'rezept',
                dataUrl: dataUrl
            })
        });
        if (!res.ok) {
            throw new Error('Bild konnte nicht gespeichert werden');
        }
        return await res.json();
    }

    async function deleteImage(imageUrl) {
        if (!imageUrl) return { ok: true };
        if (global.BackbuchGDrive && global.BackbuchGDrive.isDriveRef(imageUrl)) {
            if (isDriveActive()) {
                return await global.BackbuchGDrive.deleteImage(imageUrl);
            }
            return { ok: true };
        }
        if (!serverAvailable || !imageUrl.startsWith('/images/')) {
            return { ok: true };
        }
        var filename = imageUrl.substring('/images/'.length);
        try {
            var res = await fetch('/api/images/' + encodeURIComponent(filename), { method: 'DELETE' });
            return await res.json();
        } catch (e) {
            return { ok: false };
        }
    }

    async function listBackups() {
        if (isDriveActive()) {
            return await global.BackbuchGDrive.listBackups();
        }
        if (!serverAvailable) return { ok: true, backups: [] };
        var res = await fetch('/api/backups', { cache: 'no-store' });
        return await res.json();
    }

    async function createBackup(stateForDrive) {
        if (isDriveActive()) {
            return await global.BackbuchGDrive.createBackup(stateForDrive);
        }
        if (!serverAvailable) return { ok: false, error: 'Nur mit Backbuch.exe oder Google Drive verfügbar' };
        var res = await fetch('/api/backups/create', { method: 'POST' });
        return await res.json();
    }

    async function restoreBackup(nameOrId) {
        if (isDriveActive()) {
            return await global.BackbuchGDrive.restoreBackup(nameOrId);
        }
        if (!serverAvailable) return { ok: false, error: 'Nur mit Backbuch.exe oder Google Drive verfügbar' };
        var res = await fetch('/api/backups/restore', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: JSON.stringify({ name: nameOrId })
        });
        return await res.json();
    }

    async function openDataFolder() {
        if (!serverAvailable) return { ok: false };
        var res = await fetch('/api/open-data-folder', { method: 'POST' });
        return await res.json();
    }

    async function openExternalUrl(url) {
        if (!url) return { ok: false };
        if (!serverAvailable) {
            window.open(url, '_blank', 'noopener,noreferrer');
            return { ok: true };
        }
        var res = await fetch('/api/open-url', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: JSON.stringify({ url: url })
        });
        return await res.json();
    }

    async function fetchUrl(url) {
        if (!serverAvailable) {
            return { ok: false, error: 'Direkter Website-Abruf ist aus Browser-Sicherheitsgründen nur über Backbuch.exe möglich. Auf dem Handy einfach die Caption unten einfügen oder den Gemini-Reel-Prompt nutzen!' };
        }
        var res = await fetch('/api/fetch-url', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: JSON.stringify({ url: url })
        });
        return await res.json();
    }

    async function importImageFromUrl(url, nameHint) {
        if (!serverAvailable || !url) return { ok: false };
        var res = await fetch('/api/images/from-url', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: JSON.stringify({ url: url, name: nameHint || 'rezept' })
        });
        var data = await res.json();
        if (data && data.ok && data.url && isDriveActive()) {
            // Also upload to Drive so phone can see it
            try {
                var imgRes = await fetch(data.url);
                var blob = await imgRes.blob();
                var dUrl = await new Promise(function (resolve, reject) {
                    var r = new FileReader();
                    r.onload = function () { resolve(r.result); };
                    r.onerror = reject;
                    r.readAsDataURL(blob);
                });
                var up = await global.BackbuchGDrive.uploadImageDataUrl(dUrl, nameHint || 'rezept');
                if (up && up.ok && up.url) return up;
            } catch (e) { }
        }
        return data;
    }

    // Optional Gemini API (supports BOTH local Backbuch.exe gemini.key.json AND mobile browser-local key!)
    function readMobileGeminiConfig() {
        try {
            var raw = localStorage.getItem(MOBILE_GEMINI_KEY_STORAGE);
            if (raw) return JSON.parse(raw);
        } catch (e) { }
        return { apiKey: '', model: 'gemini-2.5-flash' };
    }

    function maskKey(k) {
        if (!k) return '';
        return k.length <= 8 ? '••••' : (k.slice(0, 4) + '••••••••' + k.slice(-4));
    }

    async function getGeminiConfig() {
        if (serverAvailable) {
            var res = await fetch('/api/gemini/config', { cache: 'no-store' });
            return await res.json();
        }
        var m = readMobileGeminiConfig();
        return {
            ok: true,
            configured: Boolean(m.apiKey),
            model: m.model || 'gemini-2.5-flash',
            maskedKey: maskKey(m.apiKey)
        };
    }

    async function saveGeminiConfig(cfg) {
        cfg = cfg || {};
        if (serverAvailable) {
            var res = await fetch('/api/gemini/config', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json; charset=utf-8' },
                body: JSON.stringify(cfg)
            });
            return await res.json();
        }
        var cur = readMobileGeminiConfig();
        var nextKey = cfg.clearKey ? '' : (cfg.apiKey ? String(cfg.apiKey).trim() : cur.apiKey);
        var nextModel = cfg.model || cur.model || 'gemini-2.5-flash';
        try {
            if (!nextKey) localStorage.removeItem(MOBILE_GEMINI_KEY_STORAGE);
            else localStorage.setItem(MOBILE_GEMINI_KEY_STORAGE, JSON.stringify({ apiKey: nextKey, model: nextModel }));
        } catch (e) { }
        return { ok: true, configured: Boolean(nextKey), model: nextModel, maskedKey: maskKey(nextKey) };
    }

    async function extractWithGemini(payload) {
        if (serverAvailable) {
            var res = await fetch('/api/gemini/extract', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json; charset=utf-8' },
                body: JSON.stringify(payload || {})
            });
            return await res.json();
        }

        // Direct browser call on Android PWA (using locally stored Gemini key on that device)
        var m = readMobileGeminiConfig();
        if (!m.apiKey) {
            return { ok: false, error: 'Kein Gemini-API-Schlüssel auf diesem Gerät gespeichert.' };
        }
        var parts = [{ text: (payload && payload.prompt) || '' }];
        ((payload && payload.images) || []).slice(0, 6).forEach(function (im) {
            var d = typeof im === 'string' ? im : (im && im.dataUrl);
            var match = String(d || '').match(/^data:(image\/[a-zA-Z]+);base64,(.+)$/);
            if (match) {
                var mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
                parts.push({ inline_data: { mime_type: mime, data: match[2] } });
            }
        });

        var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(m.model || 'gemini-2.5-flash') + ':generateContent?key=' + encodeURIComponent(m.apiKey);
        var gRes = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ role: 'user', parts: parts }],
                generationConfig: { temperature: 0.2, responseMimeType: 'application/json' }
            })
        });
        var gJson = await gRes.json();
        if (!gRes.ok) {
            return { ok: false, error: 'Gemini-API-Fehler: ' + ((gJson && gJson.error && gJson.error.message) || ('HTTP ' + gRes.status)) };
        }
        var txt = '';
        try {
            txt = gJson.candidates[0].content.parts.map(function (p) { return p.text || ''; }).join('');
        } catch (e) { }
        return txt ? { ok: true, rawText: txt, model: m.model } : { ok: false, error: 'Keine Antwort von Gemini erhalten.' };
    }

    function filterAndSortGeminiModels(rawList) {
        var seen = {};
        var cleaned = [];
        (rawList || []).forEach(function (m) {
            if (!m) return;
            var rawId = String(m.id || m.name || '').trim();
            if (rawId.indexOf('models/') === 0) rawId = rawId.substring(7);
            var low = rawId.toLowerCase();
            if (!rawId || low.indexOf('gemini-') !== 0) return;
            if (/embedding|imagen|veo|tts|aqa|robotics|computer-use/.test(low)) return;
            if (Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.indexOf('generateContent') === -1) return;
            if (seen[rawId]) return;
            seen[rawId] = true;
            cleaned.push({
                id: rawId,
                displayName: String(m.displayName || rawId).trim()
            });
        });

        function scoreModel(id) {
            var low = id.toLowerCase();
            var verMatch = low.match(/gemini-(\d+(?:\.\d+)?)/);
            var ver = verMatch ? parseFloat(verMatch[1]) : 1;
            var bonus = 0;
            if (low.indexOf('flash') !== -1 && low.indexOf('lite') === -1) bonus += 0.35;
            else if (low.indexOf('pro') !== -1) bonus += 0.25;
            else if (low.indexOf('lite') !== -1) bonus += 0.15;
            if (low.indexOf('exp') !== -1 || low.indexOf('preview') !== -1 || low.indexOf('thinking') !== -1) bonus -= 0.08;
            if (/-\d{3,}$/.test(low)) bonus -= 0.05;
            return ver * 10 + bonus;
        }

        cleaned.sort(function (a, b) {
            var diff = scoreModel(b.id) - scoreModel(a.id);
            return diff !== 0 ? diff : a.id.localeCompare(b.id);
        });
        return cleaned;
    }

    function getCachedGeminiModels() {
        try {
            var raw = localStorage.getItem(GEMINI_MODELS_CACHE_KEY);
            if (raw) {
                var parsed = JSON.parse(raw);
                if (parsed && Array.isArray(parsed.models) && parsed.models.length > 0) {
                    return {
                        models: parsed.models,
                        fetchedAt: parsed.fetchedAt || '',
                        isLive: true
                    };
                }
            }
        } catch (e) { }
        return {
            models: DEFAULT_GEMINI_MODELS.slice(),
            fetchedAt: '',
            isLive: false
        };
    }

    function saveCachedGeminiModels(models) {
        var stamp = new Date().toLocaleDateString('de-DE') + ' ' + new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
        try {
            localStorage.setItem(GEMINI_MODELS_CACHE_KEY, JSON.stringify({
                models: models,
                fetchedAt: stamp
            }));
        } catch (e) { }
        return stamp;
    }

    async function listGeminiModels(optionalApiKey) {
        var typedKey = String(optionalApiKey || '').trim();
        var rawModels = null;

        if (serverAvailable) {
            try {
                var res = await fetch('/api/gemini/models', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json; charset=utf-8' },
                    body: JSON.stringify({ apiKey: typedKey })
                });
                if (res.status !== 404) {
                    var data = await res.json();
                    if (!res.ok || !data.ok) {
                        return { ok: false, error: (data && data.error) || ('HTTP ' + res.status) };
                    }
                    rawModels = data.models || [];
                }
            } catch (e) {
                return { ok: false, error: 'Verbindung zu lokalem Server fehlgeschlagen: ' + e.message };
            }
        }

        if (rawModels === null) {
            var m = readMobileGeminiConfig();
            var effectiveKey = typedKey || (m && m.apiKey) || '';
            if (!effectiveKey) {
                return { ok: false, error: 'Bitte zuerst einen Gemini-API-Schlüssel eingeben oder speichern.' };
            }
            try {
                var gRes = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=' + encodeURIComponent(effectiveKey));
                var gJson = await gRes.json();
                if (!gRes.ok) {
                    return { ok: false, error: 'Google-API-Fehler: ' + ((gJson && gJson.error && gJson.error.message) || ('HTTP ' + gRes.status)) };
                }
                rawModels = (gJson && gJson.models) || [];
            } catch (err) {
                return { ok: false, error: 'Konnte Google-Modelle nicht abrufen (offline?): ' + err.message };
            }
        }

        var sorted = filterAndSortGeminiModels(rawModels);
        if (!sorted.length) {
            return { ok: false, error: 'Es wurden keine passenden Gemini-Modelle für diesen Schlüssel gefunden.' };
        }
        var stamp = saveCachedGeminiModels(sorted);
        return { ok: true, models: sorted, fetchedAt: stamp };
    }

    global.BackbuchApi = {
        setStatusCallback: setStatusCallback,
        setRemoteMergeCallback: setRemoteMergeCallback,
        isServerAvailable: isServerAvailable,
        isDriveActive: isDriveActive,
        getStorageMode: getStorageMode,
        checkHealth: checkHealth,
        loadState: loadState,
        normalizeState: normalizeState,
        scheduleSave: scheduleSave,
        saveStateNow: saveStateNow,
        syncDriveNow: syncDriveNow,
        compressImageFile: compressImageFile,
        uploadImage: uploadImage,
        deleteImage: deleteImage,
        listBackups: listBackups,
        createBackup: createBackup,
        restoreBackup: restoreBackup,
        openDataFolder: openDataFolder,
        openExternalUrl: openExternalUrl,
        fetchUrl: fetchUrl,
        importImageFromUrl: importImageFromUrl,
        getGeminiConfig: getGeminiConfig,
        saveGeminiConfig: saveGeminiConfig,
        extractWithGemini: extractWithGemini,
        getCachedGeminiModels: getCachedGeminiModels,
        listGeminiModels: listGeminiModels,
        filterAndSortGeminiModels: filterAndSortGeminiModels
    };
})(window);
