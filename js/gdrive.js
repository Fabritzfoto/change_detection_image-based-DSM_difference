(function (global) {
    'use strict';

    var CONFIG_KEY = 'mein_backbuch_gdrive_cfg_v1';
    var TOKEN_STORAGE_KEY = 'mein_backbuch_gdrive_token_v1';
    var IMG_CACHE_NAME = 'backbuch-drive-img-v1';
    var DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email';
    var ROOT_FOLDER_NAME = 'MeinBackbuch';
    var IMAGES_FOLDER_NAME = 'bilder';
    var BACKUPS_FOLDER_NAME = 'backups';
    var STATE_FILE_NAME = 'rezepte.json';

    var fetchImpl = function () { return global.fetch.apply(global, arguments); };
    var gisLoadPromise = null;
    var pendingSilentPromise = null;
    var proactiveRefreshTimer = null;
    var lastSilentFailureReason = '';
    var tokenClient = null;
    var accessToken = '';
    var tokenExpiresAt = 0;
    var lastKnownModifiedTime = '';
    var lastSyncedAt = '';
    var blobUrlCache = {};
    var pendingImageLoads = {};
    var imgObserver = null;

    function setFetchImpl(fn) {
        fetchImpl = fn || function () { return global.fetch.apply(global, arguments); };
    }

    function readConfig() {
        var defaultCid = (global.BACKBUCH_CONFIG && global.BACKBUCH_CONFIG.googleClientId) || '';
        var base = {
            enabled: false,
            clientId: defaultCid,
            preferredEmail: '',
            userEmail: '',
            rootFolderId: '',
            imagesFolderId: '',
            backupsFolderId: '',
            stateFileId: ''
        };
        try {
            var raw = localStorage.getItem(CONFIG_KEY);
            if (raw) {
                var parsed = JSON.parse(raw);
                base = Object.assign(base, parsed || {});
            }
        } catch (e) { }
        if (!base.clientId && defaultCid) {
            base.clientId = defaultCid;
        }
        return base;
    }

    function writeConfig(patch) {
        var next = Object.assign(readConfig(), patch || {});
        try {
            localStorage.setItem(CONFIG_KEY, JSON.stringify(next));
        } catch (e) { }
        return next;
    }

    function clearProactiveRefresh() {
        if (proactiveRefreshTimer) {
            clearTimeout(proactiveRefreshTimer);
            proactiveRefreshTimer = null;
        }
    }

    function scheduleProactiveRefresh() {
        clearProactiveRefresh();
        if (!isEnabled() || !accessToken || !tokenExpiresAt) return;
        var msUntilRefresh = (tokenExpiresAt - Date.now()) - 240000; // 4 min before expiry
        if (msUntilRefresh < 15000) msUntilRefresh = 15000;
        proactiveRefreshTimer = setTimeout(function () {
            proactiveRefreshTimer = null;
            if (isEnabled()) {
                trySilentReconnect().catch(function () { });
            }
        }, msUntilRefresh);
    }

    function loadSessionToken() {
        if (accessToken && Date.now() < tokenExpiresAt - 60000) {
            return accessToken;
        }
        try {
            var raw = localStorage.getItem(TOKEN_STORAGE_KEY);
            if (!raw && typeof sessionStorage !== 'undefined') {
                // One-time migration from legacy sessionStorage
                raw = sessionStorage.getItem(TOKEN_STORAGE_KEY);
                if (raw) {
                    localStorage.setItem(TOKEN_STORAGE_KEY, raw);
                    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
                }
            }
            if (raw) {
                var parsed = JSON.parse(raw);
                if (parsed && parsed.token && parsed.expiresAt && Date.now() < parsed.expiresAt - 60000) {
                    accessToken = parsed.token;
                    tokenExpiresAt = parsed.expiresAt;
                    scheduleProactiveRefresh();
                    return accessToken;
                }
                localStorage.removeItem(TOKEN_STORAGE_KEY);
            }
        } catch (e) { }
        accessToken = '';
        tokenExpiresAt = 0;
        return '';
    }

    function saveSessionToken(token, expiresInSec) {
        accessToken = token || '';
        tokenExpiresAt = token ? (Date.now() + (Number(expiresInSec) || 3500) * 1000) : 0;
        try {
            if (token) {
                localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify({ token: token, expiresAt: tokenExpiresAt }));
                scheduleProactiveRefresh();
            } else {
                localStorage.removeItem(TOKEN_STORAGE_KEY);
                clearProactiveRefresh();
            }
            if (typeof sessionStorage !== 'undefined') {
                sessionStorage.removeItem(TOKEN_STORAGE_KEY);
            }
        } catch (e) { }
    }

    function setTestAccessToken(token, expiresInSec) {
        saveSessionToken(token, expiresInSec || 3600);
    }

    function isDriveRef(url) {
        return typeof url === 'string' && url.indexOf('gdrive:') === 0 && url.length > 7;
    }

    function extractFileId(ref) {
        return isDriveRef(ref) ? ref.substring(7) : '';
    }

    function isEnabled() {
        var cfg = readConfig();
        return Boolean(cfg.enabled && cfg.clientId);
    }

    function isSignedIn() {
        return Boolean(loadSessionToken());
    }

    function getStatus() {
        var cfg = readConfig();
        return {
            enabled: Boolean(cfg.enabled),
            clientId: cfg.clientId || '',
            preferredEmail: cfg.preferredEmail || '',
            configured: Boolean(cfg.clientId),
            signedIn: isSignedIn(),
            userEmail: cfg.userEmail || '',
            lastSyncedAt: lastSyncedAt || '',
            stateFileId: cfg.stateFileId || ''
        };
    }

    function ensureGisLoaded(timeoutMs) {
        if (global.google && global.google.accounts && global.google.accounts.oauth2) {
            return Promise.resolve();
        }
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            return Promise.reject(new Error('Offline – Google Login nicht verfügbar.'));
        }
        if (global.__backbuchGisFailed) {
            return Promise.reject(new Error('Google Login ist momentan nicht erreichbar (offline?).'));
        }
        var maxWait = Number(timeoutMs) || 6000;
        if (gisLoadPromise) return gisLoadPromise;

        gisLoadPromise = new Promise(function (resolve, reject) {
            var settled = false;
            var pollTimer = null;
            var timeoutTimer = null;

            function done(err) {
                if (settled) return;
                settled = true;
                if (pollTimer) clearInterval(pollTimer);
                if (timeoutTimer) clearTimeout(timeoutTimer);
                if (err) {
                    gisLoadPromise = null;
                    reject(err);
                } else {
                    resolve();
                }
            }

            timeoutTimer = setTimeout(function () {
                done(new Error('Google Login-Bibliothek reagiert momentan nicht (offline?).'));
            }, maxWait);

            pollTimer = setInterval(function () {
                if (global.google && global.google.accounts && global.google.accounts.oauth2) {
                    done(null);
                } else if (global.__backbuchGisFailed) {
                    done(new Error('Google Login ist momentan nicht erreichbar (offline?).'));
                }
            }, 80);

            var existingScript = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
            if (!existingScript) {
                var s = document.createElement('script');
                s.src = 'https://accounts.google.com/gsi/client';
                s.async = true;
                s.defer = true;
                s.onload = function () {
                    if (global.google && global.google.accounts && global.google.accounts.oauth2) {
                        done(null);
                    }
                };
                s.onerror = function () {
                    done(new Error('Google Login ist momentan nicht erreichbar (offline?).'));
                };
                document.head.appendChild(s);
            }
        });

        return gisLoadPromise;
    }

    async function requestAccessToken(modeOrInteractive) {
        var mode = 'quick';
        if (modeOrInteractive === true || modeOrInteractive === 'interactive') {
            mode = 'interactive';
        } else if (modeOrInteractive === 'silent') {
            mode = 'silent';
        } else {
            mode = 'quick';
        }

        var cfg = readConfig();
        if (!cfg.clientId) {
            throw new Error('Bitte zuerst die Google OAuth Client-ID in den Einstellungen eintragen.');
        }

        var existing = loadSessionToken();
        if (existing && mode !== 'interactive') {
            return existing;
        }

        await ensureGisLoaded(mode === 'silent' ? 4000 : 8000);

        return new Promise(function (resolve, reject) {
            var settled = false;
            var silentGuard = null;

            function finish(err, tok) {
                if (settled) return;
                settled = true;
                if (silentGuard) clearTimeout(silentGuard);
                if (err) reject(err);
                else resolve(tok);
            }

            if (mode === 'silent') {
                silentGuard = setTimeout(function () {
                    finish(new Error('silent_timeout'));
                }, 5500);
            }

            var targetEmail = String(cfg.preferredEmail || cfg.userEmail || '').trim();
            var initCfg = {
                client_id: cfg.clientId,
                scope: DRIVE_SCOPE,
                callback: function (resp) {
                    if (resp && resp.access_token) {
                        lastSilentFailureReason = '';
                        saveSessionToken(resp.access_token, resp.expires_in);
                        finish(null, resp.access_token);
                    } else {
                        var errCode = (resp && (resp.error || resp.error_description)) || 'Google-Anmeldung abgebrochen.';
                        finish(new Error(errCode));
                    }
                },
                error_callback: function (err) {
                    var msg = (err && (err.type || err.message)) || 'Google-Anmeldefenster wurde geschlossen.';
                    finish(new Error(msg));
                }
            };
            if (targetEmail) {
                initCfg.hint = targetEmail;
            }

            tokenClient = global.google.accounts.oauth2.initTokenClient(initCfg);

            var promptVal = 'select_account';
            if (mode === 'silent') {
                promptVal = 'none';
            } else if (mode === 'quick') {
                promptVal = targetEmail ? '' : 'select_account';
            } else if (mode === 'interactive') {
                promptVal = 'select_account';
            }

            var reqOpts = { prompt: promptVal };
            if (targetEmail) {
                reqOpts.hint = targetEmail;
                reqOpts.login_hint = targetEmail;
            }

            try {
                tokenClient.requestAccessToken(reqOpts);
            } catch (reqErr) {
                finish(reqErr);
            }
        });
    }

    async function trySilentReconnect() {
        if (!isEnabled()) return '';
        var existing = loadSessionToken();
        if (existing) return existing;
        if (pendingSilentPromise) return pendingSilentPromise;

        pendingSilentPromise = (async function () {
            try {
                var tok = await requestAccessToken('silent');
                if (tok) {
                    var cfg = readConfig();
                    if (!cfg.userEmail) {
                        await fetchUserEmail(tok);
                    }
                    return tok;
                }
                return '';
            } catch (err) {
                lastSilentFailureReason = (err && err.message) || 'silent_failed';
                return '';
            } finally {
                pendingSilentPromise = null;
            }
        })();

        return pendingSilentPromise;
    }

    async function reconnectQuick() {
        var token = await requestAccessToken('quick');
        var cfg = readConfig();
        if (!cfg.userEmail) {
            await fetchUserEmail(token);
        }
        writeConfig({ enabled: true });
        await ensureFolders();
        return getStatus();
    }

    async function getValidToken(allowInteractive) {
        var existing = loadSessionToken();
        if (existing) return existing;
        var silentTok = await trySilentReconnect();
        if (silentTok) return silentTok;
        if (allowInteractive) {
            return await requestAccessToken('quick');
        }
        throw new Error('AUTH_EXPIRED');
    }

    async function fetchUserEmail(token) {
        try {
            var res = await fetchImpl('https://www.googleapis.com/oauth2/v3/userinfo', {
                headers: { 'Authorization': 'Bearer ' + token }
            });
            if (res.ok) {
                var info = await res.json();
                if (info && info.email) {
                    writeConfig({ userEmail: info.email });
                    return info.email;
                }
            }
        } catch (e) { }
        return '';
    }

    async function connectInteractive(clientIdInput, preferredEmailInput) {
        var prev = readConfig();
        var patch = {};
        if (clientIdInput && String(clientIdInput).trim()) {
            patch.clientId = String(clientIdInput).trim();
        }
        if (typeof preferredEmailInput === 'string') {
            var cleanEmail = preferredEmailInput.trim().toLowerCase();
            patch.preferredEmail = cleanEmail;
            if (cleanEmail && prev.userEmail && prev.userEmail.toLowerCase() !== cleanEmail) {
                patch.userEmail = '';
                patch.rootFolderId = '';
                patch.imagesFolderId = '';
                patch.backupsFolderId = '';
                patch.stateFileId = '';
                lastKnownModifiedTime = '';
            }
        }
        if (Object.keys(patch).length > 0) {
            writeConfig(patch);
        }
        var token = await requestAccessToken('interactive');
        var actualEmail = await fetchUserEmail(token);
        var cfg = readConfig();
        if (cfg.preferredEmail && actualEmail && actualEmail.toLowerCase() !== cfg.preferredEmail.toLowerCase()) {
            saveSessionToken('', 0);
            writeConfig({ userEmail: '' });
            if (global.google && global.google.accounts && global.google.accounts.oauth2) {
                try { global.google.accounts.oauth2.revoke(token, function () { }); } catch (e) { }
            }
            throw new Error('Google hat „' + actualEmail + '“ statt „' + cfg.preferredEmail + '“ gewählt. Bitte melde dein Backbuch-Konto kurz unter accounts.google.com/AddSession im Browser an und verbinde erneut.');
        }
        if (prev.userEmail && actualEmail && prev.userEmail.toLowerCase() !== actualEmail.toLowerCase()) {
            writeConfig({ rootFolderId: '', imagesFolderId: '', backupsFolderId: '', stateFileId: '' });
            lastKnownModifiedTime = '';
        }
        writeConfig({ enabled: true });
        await ensureFolders();
        return getStatus();
    }

    function disconnect() {
        var tok = loadSessionToken();
        saveSessionToken('', 0);
        lastKnownModifiedTime = '';
        lastSilentFailureReason = '';
        writeConfig({
            enabled: false,
            userEmail: '',
            rootFolderId: '',
            imagesFolderId: '',
            backupsFolderId: '',
            stateFileId: ''
        });
        if (tok && global.google && global.google.accounts && global.google.accounts.oauth2) {
            try { global.google.accounts.oauth2.revoke(tok, function () { }); } catch (e) { }
        }
    }

    async function driveApi(url, options, _retried) {
        var token = await getValidToken(false);
        var opts = Object.assign({}, options || {});
        opts.headers = Object.assign({}, opts.headers || {}, {
            'Authorization': 'Bearer ' + token
        });
        var res = await fetchImpl(url, opts);
        if (res.status === 401) {
            saveSessionToken('', 0);
            if (!_retried) {
                var refreshed = await trySilentReconnect();
                if (refreshed) {
                    return await driveApi(url, options, true);
                }
            }
            throw new Error('AUTH_EXPIRED');
        }
        return res;
    }

    async function findOrCreateFolder(name, parentId) {
        var q = "name='" + name.replace(/'/g, "\\'") + "' and mimeType='application/vnd.google-apps.folder' and trashed=false";
        if (parentId) {
            q += " and '" + parentId + "' in parents";
        } else {
            q += " and 'root' in parents";
        }
        var listUrl = 'https://www.googleapis.com/drive/v3/files?spaces=drive&fields=files(id,name)&q=' + encodeURIComponent(q);
        var res = await driveApi(listUrl, { method: 'GET' });
        if (!res.ok) throw new Error('Google Drive Ordner-Suche fehlgeschlagen (HTTP ' + res.status + ')');
        var data = await res.json();
        if (data && data.files && data.files.length > 0) {
            return data.files[0].id;
        }

        var meta = {
            name: name,
            mimeType: 'application/vnd.google-apps.folder'
        };
        if (parentId) meta.parents = [parentId];

        var createRes = await driveApi('https://www.googleapis.com/drive/v3/files?fields=id', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: JSON.stringify(meta)
        });
        if (!createRes.ok) throw new Error('Google Drive Ordner konnte nicht erstellt werden (HTTP ' + createRes.status + ')');
        var created = await createRes.json();
        return created.id;
    }

    async function ensureFolders(forceRefresh) {
        var cfg = readConfig();
        if (!forceRefresh && cfg.rootFolderId && cfg.imagesFolderId && cfg.backupsFolderId) {
            return {
                rootFolderId: cfg.rootFolderId,
                imagesFolderId: cfg.imagesFolderId,
                backupsFolderId: cfg.backupsFolderId
            };
        }
        var rootId = await findOrCreateFolder(ROOT_FOLDER_NAME, '');
        var imgId = await findOrCreateFolder(IMAGES_FOLDER_NAME, rootId);
        var bakId = await findOrCreateFolder(BACKUPS_FOLDER_NAME, rootId);
        writeConfig({
            rootFolderId: rootId,
            imagesFolderId: imgId,
            backupsFolderId: bakId
        });
        return { rootFolderId: rootId, imagesFolderId: imgId, backupsFolderId: bakId };
    }

    async function findFileInFolder(name, folderId) {
        var q = "name='" + name.replace(/'/g, "\\'") + "' and '" + folderId + "' in parents and trashed=false";
        var url = 'https://www.googleapis.com/drive/v3/files?spaces=drive&fields=files(id,name,modifiedTime,size)&q=' + encodeURIComponent(q);
        var res = await driveApi(url, { method: 'GET' });
        if (!res.ok) throw new Error('Google Drive Dateisuche fehlgeschlagen (HTTP ' + res.status + ')');
        var data = await res.json();
        return (data && data.files && data.files.length > 0) ? data.files[0] : null;
    }

    async function uploadMultipartText(fileId, metadata, jsonText) {
        var boundary = 'backbuch_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
        var body = ''
            + '--' + boundary + '\r\n'
            + 'Content-Type: application/json; charset=UTF-8\r\n\r\n'
            + JSON.stringify(metadata) + '\r\n'
            + '--' + boundary + '\r\n'
            + 'Content-Type: application/json; charset=UTF-8\r\n\r\n'
            + jsonText + '\r\n'
            + '--' + boundary + '--';

        var url = fileId
            ? ('https://www.googleapis.com/upload/drive/v3/files/' + encodeURIComponent(fileId) + '?uploadType=multipart&fields=id,modifiedTime')
            : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,modifiedTime';

        var res = await driveApi(url, {
            method: fileId ? 'PATCH' : 'POST',
            headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
            body: body
        });
        if (!res.ok) {
            throw new Error('Google Drive Upload fehlgeschlagen (HTTP ' + res.status + ')');
        }
        return await res.json();
    }

    async function loadState() {
        var folders = await ensureFolders();
        var fileMeta = await findFileInFolder(STATE_FILE_NAME, folders.rootFolderId);
        if (!fileMeta) {
            writeConfig({ stateFileId: '' });
            lastKnownModifiedTime = '';
            return { initialized: false, fileId: '' };
        }
        writeConfig({ stateFileId: fileMeta.id });
        var dlRes = await driveApi('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileMeta.id) + '?alt=media', {
            method: 'GET'
        });
        if (!dlRes.ok) throw new Error('Konnte rezepte.json nicht aus Google Drive laden (HTTP ' + dlRes.status + ')');
        var parsed = await dlRes.json();
        lastKnownModifiedTime = fileMeta.modifiedTime || '';
        lastSyncedAt = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
        return {
            initialized: Boolean(parsed && parsed.initialized && Array.isArray(parsed.recipes)),
            state: parsed,
            modifiedTime: lastKnownModifiedTime,
            fileId: fileMeta.id
        };
    }

    async function checkRemoteModifiedTime() {
        var cfg = readConfig();
        if (!cfg.stateFileId) {
            var folders = await ensureFolders();
            var found = await findFileInFolder(STATE_FILE_NAME, folders.rootFolderId);
            if (!found) return '';
            writeConfig({ stateFileId: found.id });
            return found.modifiedTime || '';
        }
        var res = await driveApi('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(cfg.stateFileId) + '?fields=id,modifiedTime,trashed', {
            method: 'GET'
        });
        if (res.status === 404) {
            writeConfig({ stateFileId: '' });
            return '';
        }
        if (!res.ok) return lastKnownModifiedTime;
        var data = await res.json();
        if (data && data.trashed) {
            writeConfig({ stateFileId: '' });
            return '';
        }
        return (data && data.modifiedTime) || '';
    }

    async function saveState(localState) {
        var folders = await ensureFolders();
        var cfg = readConfig();
        var stateToWrite = localState;
        var mergedFromRemote = false;

        // Optimistic concurrency check against remote modifiedTime
        var remoteMod = await checkRemoteModifiedTime();
        cfg = readConfig();

        if (remoteMod && cfg.stateFileId && lastKnownModifiedTime && remoteMod !== lastKnownModifiedTime) {
            // Another device saved in the meantime -> smart merge before writing!
            var dlRes = await driveApi('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(cfg.stateFileId) + '?alt=media', {
                method: 'GET'
            });
            if (dlRes.ok) {
                var remoteState = await dlRes.json();
                if (remoteState && Array.isArray(remoteState.recipes) && global.BackbuchSync) {
                    var merged = global.BackbuchSync.mergeStates(localState, remoteState);
                    stateToWrite = merged.mergedState;
                    mergedFromRemote = merged.hadChangesFromRemote;
                }
            }
        }

        var jsonText = JSON.stringify(stateToWrite, null, 2);
        var meta = cfg.stateFileId
            ? { name: STATE_FILE_NAME, mimeType: 'application/json' }
            : { name: STATE_FILE_NAME, mimeType: 'application/json', parents: [folders.rootFolderId] };

        var saved = await uploadMultipartText(cfg.stateFileId || '', meta, jsonText);
        if (saved && saved.id) {
            writeConfig({ stateFileId: saved.id });
        }
        lastKnownModifiedTime = (saved && saved.modifiedTime) || lastKnownModifiedTime;
        lastSyncedAt = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

        // Fire-and-forget daily backup in Google Drive
        ensureDailyDriveBackup(folders.backupsFolderId, jsonText).catch(function () { });

        return {
            ok: true,
            modifiedTime: lastKnownModifiedTime,
            mergedFromRemote: mergedFromRemote,
            state: stateToWrite
        };
    }

    async function syncNow(localState, pushLocalChanges) {
        var remoteMod = await checkRemoteModifiedTime();
        if (!remoteMod) {
            return await saveState(localState);
        }
        if (!pushLocalChanges && lastKnownModifiedTime && remoteMod === lastKnownModifiedTime) {
            lastSyncedAt = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
            return { ok: true, upToDate: true, state: localState };
        }
        var loaded = await loadState();
        if (loaded && loaded.initialized && loaded.state && global.BackbuchSync) {
            var merged = global.BackbuchSync.mergeStates(localState, loaded.state);
            if (pushLocalChanges) {
                var saved = await saveState(merged.mergedState);
                return {
                    ok: true,
                    mergedFromRemote: merged.hadChangesFromRemote,
                    pushedLocal: true,
                    state: saved.state || merged.mergedState
                };
            }
            return {
                ok: true,
                mergedFromRemote: merged.hadChangesFromRemote,
                state: merged.mergedState
            };
        }
        if (pushLocalChanges) {
            return await saveState(localState);
        }
        return { ok: true, state: localState };
    }

    async function ensureDailyDriveBackup(backupsFolderId, jsonText) {
        var dailyName = 'auto_' + new Date().toISOString().slice(0, 10) + '.json';
        var existing = await findFileInFolder(dailyName, backupsFolderId);
        if (existing) return;
        await uploadMultipartText('', {
            name: dailyName,
            mimeType: 'application/json',
            parents: [backupsFolderId]
        }, jsonText);
        await pruneDriveBackups(backupsFolderId, 15);
    }

    async function pruneDriveBackups(backupsFolderId, maxKeep) {
        var list = await listBackups();
        if (!list.ok || !list.backups || list.backups.length <= maxKeep) return;
        for (var i = maxKeep; i < list.backups.length; i++) {
            try {
                await driveApi('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(list.backups[i].id), { method: 'DELETE' });
            } catch (e) { }
        }
    }

    async function listBackups() {
        var folders = await ensureFolders();
        var q = "'" + folders.backupsFolderId + "' in parents and trashed=false";
        var url = 'https://www.googleapis.com/drive/v3/files?spaces=drive&orderBy=modifiedTime%20desc&fields=files(id,name,size,modifiedTime)&q=' + encodeURIComponent(q);
        var res = await driveApi(url, { method: 'GET' });
        if (!res.ok) return { ok: true, backups: [] };
        var data = await res.json();
        var backups = ((data && data.files) || []).map(function (f) {
            var dt = f.modifiedTime ? new Date(f.modifiedTime).toLocaleString('de-DE') : '';
            return {
                id: f.id,
                name: f.name,
                sizeBytes: Number(f.size) || 0,
                createdAt: dt
            };
        });
        return { ok: true, backups: backups };
    }

    async function createBackup(state) {
        var folders = await ensureFolders();
        var stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        var name = 'backup_' + stamp + '.json';
        await uploadMultipartText('', {
            name: name,
            mimeType: 'application/json',
            parents: [folders.backupsFolderId]
        }, JSON.stringify(state, null, 2));
        await pruneDriveBackups(folders.backupsFolderId, 15);
        return { ok: true, name: name };
    }

    async function restoreBackup(fileId) {
        var res = await driveApi('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?alt=media', { method: 'GET' });
        if (!res.ok) return { ok: false, error: 'Backup konnte nicht aus Google Drive geladen werden.' };
        var parsed = await res.json();
        if (!parsed || !Array.isArray(parsed.recipes)) {
            return { ok: false, error: 'Ungültige Backup-Datei.' };
        }
        await saveState(parsed);
        return { ok: true, state: parsed };
    }

    function dataUrlToBytes(dataUrl) {
        var m = String(dataUrl || '').match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        if (!m) throw new Error('Ungültige Bilddaten');
        var mime = m[1].toLowerCase();
        if (mime === 'image/jpg') mime = 'image/jpeg';
        var binStr = atob(m[2]);
        var bytes = new Uint8Array(binStr.length);
        for (var i = 0; i < binStr.length; i++) {
            bytes[i] = binStr.charCodeAt(i);
        }
        return { mime: mime, bytes: bytes };
    }

    function sanitizeSlug(str) {
        return String(str || 'rezept')
            .toLowerCase()
            .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
            .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'rezept';
    }

    async function uploadImageDataUrl(dataUrl, nameHint) {
        var folders = await ensureFolders();
        var dec = dataUrlToBytes(dataUrl);
        var ext = dec.mime.indexOf('png') !== -1 ? 'png' : (dec.mime.indexOf('webp') !== -1 ? 'webp' : 'jpg');
        var fname = sanitizeSlug(nameHint) + '_' + Date.now() + '.' + ext;

        var boundary = 'bbimg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
        var metaJson = JSON.stringify({
            name: fname,
            mimeType: dec.mime,
            parents: [folders.imagesFolderId]
        });

        var enc = new TextEncoder();
        var part1 = enc.encode('--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + metaJson + '\r\n--' + boundary + '\r\nContent-Type: ' + dec.mime + '\r\n\r\n');
        var part3 = enc.encode('\r\n--' + boundary + '--');

        var body = new Uint8Array(part1.length + dec.bytes.length + part3.length);
        body.set(part1, 0);
        body.set(dec.bytes, part1.length);
        body.set(part3, part1.length + dec.bytes.length);

        var res = await driveApi('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name', {
            method: 'POST',
            headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
            body: body
        });
        if (!res.ok) throw new Error('Bild-Upload zu Google Drive fehlgeschlagen (HTTP ' + res.status + ')');
        var created = await res.json();
        var ref = 'gdrive:' + created.id;

        // Pre-populate local memory cache immediately so the user sees the uploaded photo without extra download
        try {
            var blob = new Blob([dec.bytes], { type: dec.mime });
            blobUrlCache[created.id] = URL.createObjectURL(blob);
        } catch (e) { }

        return { ok: true, fileId: created.id, url: ref };
    }

    async function deleteImage(ref) {
        var fileId = extractFileId(ref);
        if (!fileId) return { ok: true };
        try {
            if (blobUrlCache[fileId]) {
                URL.revokeObjectURL(blobUrlCache[fileId]);
                delete blobUrlCache[fileId];
            }
            await driveApi('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId), { method: 'DELETE' });
            return { ok: true };
        } catch (e) {
            return { ok: false };
        }
    }

    async function resolveDriveImageUrl(ref) {
        var fileId = extractFileId(ref);
        if (!fileId) return ref || '';
        if (blobUrlCache[fileId]) return blobUrlCache[fileId];
        if (pendingImageLoads[fileId]) return pendingImageLoads[fileId];

        pendingImageLoads[fileId] = (async function () {
            var cacheKey = 'https://backbuch-cache.local/gdrive/' + fileId;
            try {
                if ('caches' in global) {
                    var cache = await caches.open(IMG_CACHE_NAME);
                    var cachedRes = await cache.match(cacheKey);
                    if (cachedRes) {
                        var cBlob = await cachedRes.blob();
                        blobUrlCache[fileId] = URL.createObjectURL(cBlob);
                        return blobUrlCache[fileId];
                    }
                }
            } catch (eCache) { }

            try {
                var res = await driveApi('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?alt=media', {
                    method: 'GET'
                });
                if (!res.ok) return '';
                var blob = await res.blob();
                try {
                    if ('caches' in global) {
                        var cache2 = await caches.open(IMG_CACHE_NAME);
                        await cache2.put(cacheKey, new Response(blob, { headers: { 'Content-Type': blob.type || 'image/jpeg' } }));
                    }
                } catch (ePut) { }
                blobUrlCache[fileId] = URL.createObjectURL(blob);
                return blobUrlCache[fileId];
            } catch (err) {
                return '';
            } finally {
                delete pendingImageLoads[fileId];
            }
        })();

        return pendingImageLoads[fileId];
    }

    function applyResolvedImg(imgEl) {
        var ref = imgEl.getAttribute('data-gdrive-src');
        if (!ref || imgEl.getAttribute('data-gdrive-loaded') === '1') return;
        imgEl.setAttribute('data-gdrive-loaded', '1');
        resolveDriveImageUrl(ref).then(function (objUrl) {
            if (objUrl) {
                imgEl.src = objUrl;
                imgEl.classList.remove('img-loading');
            }
        });
    }

    function hydrateDriveImages(rootEl) {
        var root = rootEl || document;
        var imgs = root.querySelectorAll('img[data-gdrive-src]');
        if (!imgs.length) return;

        if ('IntersectionObserver' in global) {
            if (!imgObserver) {
                imgObserver = new IntersectionObserver(function (entries) {
                    entries.forEach(function (entry) {
                        if (entry.isIntersecting) {
                            imgObserver.unobserve(entry.target);
                            applyResolvedImg(entry.target);
                        }
                    });
                }, { rootMargin: '250px' });
            }
            imgs.forEach(function (img) {
                if (img.getAttribute('data-gdrive-loaded') === '1') return;
                imgObserver.observe(img);
            });
        } else {
            imgs.forEach(applyResolvedImg);
        }
    }

    async function migrateLocalStateToDrive(localState, onProgress) {
        var progress = typeof onProgress === 'function' ? onProgress : function () { };
        var cloned = JSON.parse(JSON.stringify(localState));

        // Collect all local /images/... paths referenced in recipes
        var localImgTasks = [];
        (cloned.recipes || []).forEach(function (r) {
            if (r.image && r.image.indexOf('/images/') === 0) {
                localImgTasks.push({ recipe: r, field: 'image', url: r.image, name: r.title });
            }
            if (r.originalScan && r.originalScan.indexOf('/images/') === 0) {
                localImgTasks.push({ recipe: r, field: 'originalScan', url: r.originalScan, name: r.title + '-original' });
            }
        });

        var uploadedMap = {};
        for (var i = 0; i < localImgTasks.length; i++) {
            var task = localImgTasks[i];
            progress('Lade Foto ' + (i + 1) + ' von ' + localImgTasks.length + ' zu Google Drive hoch …');
            if (uploadedMap[task.url]) {
                task.recipe[task.field] = uploadedMap[task.url];
                continue;
            }
            try {
                var imgRes = await fetchImpl(task.url);
                if (!imgRes.ok) continue;
                var blob = await imgRes.blob();
                var dataUrl = await new Promise(function (resolve, reject) {
                    var reader = new FileReader();
                    reader.onload = function () { resolve(reader.result); };
                    reader.onerror = reject;
                    reader.readAsDataURL(blob);
                });
                var up = await uploadImageDataUrl(dataUrl, task.name);
                if (up && up.ok && up.url) {
                    uploadedMap[task.url] = up.url;
                    task.recipe[task.field] = up.url;
                }
            } catch (eImg) {
                console.warn('Konnte lokales Bild nicht migrieren:', task.url, eImg);
            }
        }

        progress('Speichere Rezept-Datenbank in Google Drive …');
        // Check if Drive already has recipes -> merge instead of overwriting!
        var existing = await loadState();
        var finalState = cloned;
        if (existing && existing.initialized && existing.state && global.BackbuchSync) {
            finalState = global.BackbuchSync.mergeStates(cloned, existing.state).mergedState;
        }
        var saveRes = await saveState(finalState);
        writeConfig({ enabled: true });
        return {
            ok: true,
            migratedImages: Object.keys(uploadedMap).length,
            state: saveRes.state || finalState
        };
    }

    global.BackbuchGDrive = {
        setFetchImpl: setFetchImpl,
        setTestAccessToken: setTestAccessToken,
        readConfig: readConfig,
        writeConfig: writeConfig,
        isDriveRef: isDriveRef,
        extractFileId: extractFileId,
        isEnabled: isEnabled,
        isSignedIn: isSignedIn,
        getStatus: getStatus,
        connectInteractive: connectInteractive,
        reconnectQuick: reconnectQuick,
        trySilentReconnect: trySilentReconnect,
        requestAccessToken: requestAccessToken,
        disconnect: disconnect,
        ensureFolders: ensureFolders,
        loadState: loadState,
        saveState: saveState,
        syncNow: syncNow,
        listBackups: listBackups,
        createBackup: createBackup,
        restoreBackup: restoreBackup,
        uploadImageDataUrl: uploadImageDataUrl,
        deleteImage: deleteImage,
        resolveDriveImageUrl: resolveDriveImageUrl,
        hydrateDriveImages: hydrateDriveImages,
        migrateLocalStateToDrive: migrateLocalStateToDrive
    };
})(window);
