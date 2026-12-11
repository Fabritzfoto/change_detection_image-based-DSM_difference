(function (global) {
    'use strict';

    var TOMBSTONE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

    function ensureSyncMeta(state) {
        if (!state.syncMeta || typeof state.syncMeta !== 'object') {
            state.syncMeta = {};
        }
        if (!state.syncMeta.deletedRecipes || typeof state.syncMeta.deletedRecipes !== 'object') {
            state.syncMeta.deletedRecipes = {};
        }
        if (!state.syncMeta.deletedCollections || typeof state.syncMeta.deletedCollections !== 'object') {
            state.syncMeta.deletedCollections = {};
        }
        if (!state.syncMeta.deletedShopping || typeof state.syncMeta.deletedShopping !== 'object') {
            state.syncMeta.deletedShopping = {};
        }
        return state.syncMeta;
    }

    function pruneTombstones(map) {
        var out = {};
        var cutoff = Date.now() - TOMBSTONE_MAX_AGE_MS;
        Object.keys(map || {}).forEach(function (id) {
            var ts = Date.parse(map[id]);
            if (isNaN(ts) || ts >= cutoff) {
                out[id] = map[id];
            }
        });
        return out;
    }

    function recordDeletion(state, kind, id) {
        if (!state || !id) return;
        var meta = ensureSyncMeta(state);
        var now = new Date().toISOString();
        if (kind === 'recipe') {
            meta.deletedRecipes[id] = now;
            meta.deletedRecipes = pruneTombstones(meta.deletedRecipes);
        } else if (kind === 'collection') {
            meta.deletedCollections[id] = now;
            meta.deletedCollections = pruneTombstones(meta.deletedCollections);
        } else if (kind === 'shopping') {
            meta.deletedShopping[id] = now;
            meta.deletedShopping = pruneTombstones(meta.deletedShopping);
        }
    }

    function mergeTombstoneMaps(a, b) {
        var merged = {};
        var keys = Object.keys(a || {}).concat(Object.keys(b || {}));
        keys.forEach(function (k) {
            var va = (a && a[k]) || '';
            var vb = (b && b[k]) || '';
            merged[k] = va >= vb ? va : vb;
        });
        return pruneTombstones(merged);
    }

    function mergeBakeLogs(logA, logB) {
        var seen = {};
        var combined = [];
        [].concat(logA || [], logB || []).forEach(function (entry) {
            if (!entry || !entry.date) return;
            var key = String(entry.date).trim() + '|' + String(entry.note || '').trim().toLowerCase();
            if (!seen[key]) {
                seen[key] = true;
                combined.push({
                    date: String(entry.date).trim(),
                    note: String(entry.note || '').trim(),
                    result: entry.result || undefined
                });
                if (!combined[combined.length - 1].result) {
                    delete combined[combined.length - 1].result;
                }
            }
        });
        combined.sort(function (a, b) {
            return String(b.date || '').localeCompare(String(a.date || ''));
        });
        return combined;
    }

    function clone(obj) {
        return JSON.parse(JSON.stringify(obj));
    }

    function mergeStates(localState, remoteState) {
        if (!remoteState || !Array.isArray(remoteState.recipes)) {
            return { mergedState: clone(localState), hadChangesFromRemote: false };
        }
        if (!localState || !Array.isArray(localState.recipes)) {
            return { mergedState: clone(remoteState), hadChangesFromRemote: true };
        }

        var local = clone(localState);
        var remote = clone(remoteState);
        var localMeta = ensureSyncMeta(local);
        var remoteMeta = ensureSyncMeta(remote);

        var deletedRecipes = mergeTombstoneMaps(localMeta.deletedRecipes, remoteMeta.deletedRecipes);
        var deletedCollections = mergeTombstoneMaps(localMeta.deletedCollections, remoteMeta.deletedCollections);
        var deletedShopping = mergeTombstoneMaps(localMeta.deletedShopping, remoteMeta.deletedShopping);

        var hadChangesFromRemote = false;

        // 1. Merge recipes by ID + updatedAt + tombstones + bakeLog union
        var localRecMap = {};
        local.recipes.forEach(function (r) { if (r && r.id) localRecMap[r.id] = r; });
        var remoteRecMap = {};
        remote.recipes.forEach(function (r) { if (r && r.id) remoteRecMap[r.id] = r; });

        var allRecIds = {};
        Object.keys(localRecMap).forEach(function (id) { allRecIds[id] = true; });
        Object.keys(remoteRecMap).forEach(function (id) { allRecIds[id] = true; });

        var mergedRecipes = [];
        Object.keys(allRecIds).forEach(function (id) {
            var lr = localRecMap[id];
            var rr = remoteRecMap[id];
            var delTs = deletedRecipes[id] || '';

            if (lr && !rr) {
                if (delTs && delTs >= (lr.updatedAt || '')) {
                    hadChangesFromRemote = true;
                    return; // Deleted on remote
                }
                mergedRecipes.push(lr);
                return;
            }
            if (!lr && rr) {
                if (delTs && delTs >= (rr.updatedAt || '')) {
                    return; // Deleted locally
                }
                hadChangesFromRemote = true;
                mergedRecipes.push(rr);
                return;
            }
            // Exists in both
            var lUpd = String(lr.updatedAt || '');
            var rUpd = String(rr.updatedAt || '');
            var maxUpd = lUpd >= rUpd ? lUpd : rUpd;
            if (delTs && delTs > maxUpd) {
                return;
            }
            var winner = rUpd > lUpd ? clone(rr) : clone(lr);
            if (rUpd > lUpd) hadChangesFromRemote = true;

            var mergedLog = mergeBakeLogs(lr.bakeLog, rr.bakeLog);
            if (mergedLog.length !== (lr.bakeLog || []).length) {
                hadChangesFromRemote = true;
            }
            winner.bakeLog = mergedLog;
            mergedRecipes.push(winner);
        });

        mergedRecipes.sort(function (a, b) {
            return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
        });

        // 2. Merge collections by ID + tombstones
        var colMap = {};
        (remote.collections || []).forEach(function (c) {
            if (c && c.id && !deletedCollections[c.id]) colMap[c.id] = c;
        });
        (local.collections || []).forEach(function (c) {
            if (c && c.id && !deletedCollections[c.id]) colMap[c.id] = c;
        });
        var mergedCollections = Object.keys(colMap).map(function (k) { return colMap[k]; });
        if (mergedCollections.length !== (local.collections || []).length) {
            hadChangesFromRemote = true;
        }

        // 3. Merge shopping list by ID + tombstones
        var shopMap = {};
        (remote.shoppingList || []).forEach(function (item) {
            if (item && item.id && !deletedShopping[item.id]) shopMap[item.id] = clone(item);
        });
        (local.shoppingList || []).forEach(function (item) {
            if (!item || !item.id || deletedShopping[item.id]) return;
            if (shopMap[item.id]) {
                var rItem = shopMap[item.id];
                var lTs = String(item.updatedAt || '');
                var rTs = String(rItem.updatedAt || '');
                if (rTs > lTs) {
                    shopMap[item.id] = rItem;
                    hadChangesFromRemote = true;
                } else {
                    shopMap[item.id] = clone(item);
                }
            } else {
                shopMap[item.id] = clone(item);
            }
        });
        var mergedShopping = Object.keys(shopMap).map(function (k) { return shopMap[k]; });
        if (mergedShopping.length !== (local.shoppingList || []).length) {
            hadChangesFromRemote = true;
        }

        // 4. Pantry: newest pantryUpdatedAt wins (fallback: union)
        var mergedPantry = clone(local.pantry || { staples: [], available: [] });
        var lPanTs = String(localMeta.pantryUpdatedAt || '');
        var rPanTs = String(remoteMeta.pantryUpdatedAt || '');
        if (rPanTs > lPanTs && remote.pantry) {
            mergedPantry = clone(remote.pantry);
            hadChangesFromRemote = true;
        }

        var merged = {
            version: Math.max(local.version || 1, remote.version || 1),
            initialized: true,
            settings: Object.assign({}, remote.settings || {}, local.settings || {}),
            collections: mergedCollections,
            pantry: mergedPantry,
            shoppingList: mergedShopping,
            recipes: mergedRecipes,
            syncMeta: {
                deletedRecipes: deletedRecipes,
                deletedCollections: deletedCollections,
                deletedShopping: deletedShopping,
                pantryUpdatedAt: lPanTs >= rPanTs ? lPanTs : rPanTs,
                lastMergedAt: new Date().toISOString()
            }
        };

        return {
            mergedState: merged,
            hadChangesFromRemote: hadChangesFromRemote
        };
    }

    global.BackbuchSync = {
        ensureSyncMeta: ensureSyncMeta,
        recordDeletion: recordDeletion,
        mergeBakeLogs: mergeBakeLogs,
        mergeStates: mergeStates
    };
})(window);
