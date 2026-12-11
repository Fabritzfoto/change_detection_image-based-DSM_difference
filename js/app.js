(function (global) {
    'use strict';

    var state = null;
    var currentView = 'recipes'; // recipes | recipe-detail | recipe-editor | collections | chronik | pantry | shopping | helpers | settings
    var activeRecipeId = null;
    var activeHelperTab = 'oven';
    var cachedBackups = [];
    var cachedGeminiConfig = { configured: false, model: 'gemini-2.5-flash', maskedKey: '' };
    var settingsUi = { driveOpen: null, geminiOpen: null, geminiModels: null, geminiModelsFetchedAt: '', forceCustomModel: false };

    var chronikState = {
        year: 'all',
        period: 'all',
        mode: 'recipes'
    };

    var filters = {
        query: '',
        category: '',
        collection: '',
        source: '',
        maxMinutes: '',
        difficulty: '',
        bakedPeriod: '',
        onlyFavorites: false,
        tag: '',
        sort: 'updated'
    };

    var detailState = createFreshDetailState();
    var editorDraft = null;
    var editorIsNew = true;

    // Scroll memory, scroll-to-top animation & History API back-navigation
    var LIST_VIEWS = { recipes: true, chronik: true, collections: true, pantry: true, shopping: true };
    var viewScrollPositions = {};
    var historyDepth = 0;
    var historyInitialized = false;
    var activeHistoryOverlay = null;
    var staleOverlayEntry = false;
    var scrollAnimId = null;
    var scrollRafPending = false;

    function getScrollY() {
        return Math.max(
            window.pageYOffset || 0,
            document.documentElement ? (document.documentElement.scrollTop || 0) : 0,
            document.body ? (document.body.scrollTop || 0) : 0
        );
    }

    function cancelScrollAnim() {
        if (scrollAnimId !== null) {
            cancelAnimationFrame(scrollAnimId);
            scrollAnimId = null;
        }
    }

    function setScrollY(y) {
        cancelScrollAnim();
        var target = Math.max(0, Math.round(Number(y) || 0));
        window.scrollTo(0, target);
        if (document.documentElement) document.documentElement.scrollTop = target;
        if (document.body) document.body.scrollTop = target;
        var main = document.getElementById('main-content');
        if (main) main.scrollTop = 0;
    }

    function smoothScrollToTop(durationMs) {
        cancelScrollAnim();
        var startY = getScrollY();
        if (startY <= 2) {
            setScrollY(0);
            updateScrollTopButton();
            return;
        }
        var dur = Math.max(120, Number(durationMs) || 240);
        var startTs = null;
        function step(ts) {
            if (startTs === null) startTs = ts;
            var p = Math.min(1, (ts - startTs) / dur);
            var eased = 1 - Math.pow(1 - p, 3);
            var cur = Math.round(startY * (1 - eased));
            window.scrollTo(0, cur);
            if (document.documentElement) document.documentElement.scrollTop = cur;
            if (document.body) document.body.scrollTop = cur;
            if (p < 1) {
                scrollAnimId = requestAnimationFrame(step);
            } else {
                scrollAnimId = null;
                updateScrollTopButton();
            }
        }
        scrollAnimId = requestAnimationFrame(step);
    }

    function updateScrollTopButton() {
        var btn = document.getElementById('scroll-top-btn');
        if (!btn) return;
        var modalOpen = !document.getElementById('modal-backdrop').classList.contains('hidden');
        var bakeOpen = global.BackbuchBakeMode && global.BackbuchBakeMode.isOpen();
        if (modalOpen || bakeOpen) {
            btn.classList.remove('visible');
            return;
        }
        var show = false;
        if (currentView === 'recipes') {
            var filterPanel = document.querySelector('#main-content .filter-panel');
            if (filterPanel) {
                var threshold = window.innerWidth <= 760 ? 58 : 10;
                show = filterPanel.getBoundingClientRect().bottom < threshold;
            } else {
                show = getScrollY() > 260;
            }
        } else {
            show = getScrollY() > 320;
        }
        btn.classList.toggle('visible', show);
    }

    function scheduleScrollBtnUpdate() {
        if (scrollRafPending) return;
        scrollRafPending = true;
        requestAnimationFrame(function () {
            scrollRafPending = false;
            updateScrollTopButton();
        });
    }

    function pushOverlayHistory(kind) {
        if (!historyInitialized || !window.history || typeof window.history.pushState !== 'function') return;
        if (activeHistoryOverlay === kind) return;
        var entry = { bbApp: true, view: currentView, recipeId: activeRecipeId || null, overlay: kind };
        if (staleOverlayEntry) {
            staleOverlayEntry = false;
            try { window.history.replaceState(entry, ''); } catch (e) { }
        } else {
            historyDepth++;
            try { window.history.pushState(entry, ''); } catch (e) { }
        }
        activeHistoryOverlay = kind;
    }

    function markOverlayClosed(kind, fromPopState) {
        if (activeHistoryOverlay === kind) {
            activeHistoryOverlay = null;
            if (!fromPopState) {
                staleOverlayEntry = true;
            }
        }
    }

    function goBackOr(fallbackView, fallbackOpts) {
        if (historyDepth > 0 && window.history && typeof window.history.back === 'function') {
            window.history.back();
            return;
        }
        navigate(fallbackView || 'recipes', Object.assign({ restoreScroll: true }, fallbackOpts || {}));
    }

    function createFreshDetailState() {
        return {
            scaleFactor: 1,
            scaleHint: '',
            activeFormLabel: '',
            selectedPanPreset: '',
            customDiameter: 20,
            customWidth: 20,
            customLength: 30,
            checkedIngredients: {},
            logDateMode: 'today',
            logCustomDate: new Date().toISOString().slice(0, 10)
        };
    }

    function addBakeLogEntry(recipe, dateStr, noteStr) {
        if (!recipe) return;
        var dt = dateStr || new Date().toISOString().slice(0, 10);
        recipe.bakeLog = recipe.bakeLog || [];
        recipe.bakeLog.unshift({
            date: dt,
            note: String(noteStr || '').trim()
        });
        recipe.bakeLog.sort(function (a, b) {
            return String(b.date || '').localeCompare(String(a.date || ''));
        });
    }

    function esc(s) {
        return global.BackbuchViews.esc(s);
    }

    function toast(msg) {
        var host = document.getElementById('toast-container');
        if (!host) return;
        var el = document.createElement('div');
        el.className = 'toast';
        el.textContent = msg;
        host.appendChild(el);
        setTimeout(function () {
            if (el.parentNode) el.parentNode.removeChild(el);
        }, 2800);
    }

    function persist(immediate) {
        if (!state) return;
        updateSidebarBadges();
        if (immediate) {
            global.BackbuchApi.saveStateNow(state);
        } else {
            global.BackbuchApi.scheduleSave(state);
        }
    }

    function applyTheme() {
        var dark = state && state.settings && state.settings.theme === 'dark';
        document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
        var metaTheme = document.getElementById('meta-theme-color');
        if (metaTheme) {
            metaTheme.setAttribute('content', dark ? '#1A1512' : '#2D221B');
        }
        var icon = document.getElementById('theme-toggle-icon');
        var label = document.getElementById('theme-toggle-label');
        if (icon) icon.textContent = dark ? '☀️' : '🌙';
        if (label) label.textContent = dark ? 'Hell' : 'Dunkel';
    }

    function updateSidebarBadges() {
        if (!state) return;
        var br = document.getElementById('badge-recipes');
        var bc = document.getElementById('badge-collections');
        var bch = document.getElementById('badge-chronik');
        var bs = document.getElementById('badge-shopping');
        if (br) br.textContent = String((state.recipes || []).length);
        if (bc) bc.textContent = String((state.collections || []).length);
        var totalBakes = (state.recipes || []).reduce(function (sum, r) { return sum + ((r.bakeLog || []).length); }, 0);
        if (bch) {
            bch.textContent = String(totalBakes);
            bch.style.display = totalBakes > 0 ? '' : 'none';
        }
        var openShop = (state.shoppingList || []).filter(function (i) { return !i.checked; }).length;
        if (bs) {
            bs.textContent = String(openShop);
            bs.style.display = openShop > 0 ? '' : 'none';
        }
        var mbs = document.getElementById('mobile-badge-shopping');
        if (mbs) {
            mbs.textContent = String(openShop);
            mbs.classList.toggle('hidden', openShop <= 0);
        }
    }

    function updateDriveAuthBanner() {
        var banner = document.getElementById('drive-auth-banner');
        if (!banner) return;
        var needAuth = global.BackbuchApi.getStorageMode() === 'gdrive-disconnected';
        banner.classList.toggle('hidden', !needAuth);
    }

    function highlightNav() {
        var navView = (currentView === 'recipe-detail' || currentView === 'recipe-editor') ? 'recipes' : currentView;
        document.querySelectorAll('.nav-item[data-view]').forEach(function (btn) {
            btn.classList.toggle('active', btn.getAttribute('data-view') === navView);
        });
        document.querySelectorAll('.mb-tab[data-mb-view]').forEach(function (btn) {
            btn.classList.toggle('active', btn.getAttribute('data-mb-view') === navView);
        });
        var moreTab = document.getElementById('mb-tab-more');
        if (moreTab) {
            var isMore = ['chronik', 'collections', 'pantry', 'helpers', 'settings'].indexOf(navView) !== -1;
            moreTab.classList.toggle('active', isMore);
        }
    }

    function navigate(view, opts) {
        opts = opts || {};

        // Save current list view scroll position before switching away
        if (historyInitialized && LIST_VIEWS[currentView] && view !== currentView) {
            viewScrollPositions[currentView] = getScrollY();
        }

        // Tapping the already-active nav tab scrolls smoothly back to top
        if (historyInitialized && view === currentView && !opts.recipeId && !opts.fromPopState && !opts.forceRender && !opts.replaceHistory) {
            if (opts.resetScroll) {
                viewScrollPositions[view] = 0;
                renderCurrentView();
            }
            if (getScrollY() > 20) {
                smoothScrollToTop(240);
            }
            return;
        }

        currentView = view;
        if (opts.recipeId) {
            activeRecipeId = opts.recipeId;
            detailState = createFreshDetailState();
            var rec = findRecipe(activeRecipeId);
            if (rec) {
                detailState.activeFormLabel = global.BackbuchMath.describeForm(rec.baseForm);
            }
        } else if (view !== 'recipe-detail' && view !== 'recipe-editor') {
            activeRecipeId = null;
        }

        if (!opts.fromPopState && window.history && typeof window.history.pushState === 'function') {
            var histEntry = { bbApp: true, view: currentView, recipeId: activeRecipeId || null, overlay: null };
            if (!historyInitialized || opts.replaceHistory || staleOverlayEntry) {
                staleOverlayEntry = false;
                activeHistoryOverlay = null;
                historyInitialized = true;
                try { window.history.replaceState(histEntry, ''); } catch (e) { }
            } else {
                activeHistoryOverlay = null;
                historyDepth++;
                try { window.history.pushState(histEntry, ''); } catch (e) { }
            }
        }

        highlightNav();
        renderCurrentView();

        var targetY = 0;
        if (opts.resetScroll) {
            viewScrollPositions[view] = 0;
            targetY = 0;
        } else if (opts.restoreScroll && LIST_VIEWS[view]) {
            targetY = viewScrollPositions[view] || 0;
        }

        setScrollY(targetY);
        requestAnimationFrame(function () {
            setScrollY(targetY);
            updateScrollTopButton();
            if (targetY > 0) {
                setTimeout(function () {
                    if (currentView === view) {
                        setScrollY(targetY);
                        updateScrollTopButton();
                    }
                }, 60);
            }
        });
    }

    function findRecipe(id) {
        return (state && state.recipes || []).find(function (r) { return r.id === id; }) || null;
    }

    function createBlankDraft() {
        return {
            id: 'rec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
            title: '',
            subtitle: '',
            category: 'kuchen',
            collections: [],
            tags: [],
            favorite: false,
            rating: 5,
            difficulty: 'Leicht',
            prepMinutes: 20,
            bakeMinutes: 40,
            restMinutes: 0,
            ovenTemp: 180,
            ovenMode: 'Ober-/Unterhitze',
            baseForm: { type: 'round', diameter: 26, width: 30, length: 40, count: 12, unitLabel: 'Stücke', label: 'Springform Ø 26 cm' },
            ingredientGroups: [
                { name: 'Für den Teig', items: [{ amount: null, unit: 'g', name: '', note: '' }] }
            ],
            steps: [{ text: '', tip: '' }],
            image: '',
            originalScan: '',
            bakeLog: [],
            source: '',
            sourceUrl: ''
        };
    }

    function openNewRecipe(prefilledDraft) {
        editorDraft = prefilledDraft ? JSON.parse(JSON.stringify(prefilledDraft)) : createBlankDraft();
        if (!editorDraft.id) {
            editorDraft.id = 'rec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
        }
        editorIsNew = true;
        navigate('recipe-editor');
    }

    function openEditRecipe(id) {
        var rec = findRecipe(id);
        if (!rec) return;
        editorDraft = JSON.parse(JSON.stringify(rec));
        editorIsNew = false;
        navigate('recipe-editor');
    }

    async function renderCurrentView() {
        var main = document.getElementById('main-content');
        if (!main || !state) return;

        if (currentView === 'recipes') {
            global.BackbuchViews.renderRecipesView(main, state, filters);
            wireRecipesView(main);
        } else if (currentView === 'recipe-detail') {
            var rec = findRecipe(activeRecipeId);
            if (!rec) {
                navigate('recipes');
                return;
            }
            global.BackbuchViews.renderRecipeDetailView(main, state, rec, detailState);
            wireRecipeDetailView(main, rec);
        } else if (currentView === 'recipe-editor') {
            global.BackbuchViews.renderRecipeEditorView(main, state, editorDraft, editorIsNew);
            wireRecipeEditorView(main);
        } else if (currentView === 'collections') {
            global.BackbuchViews.renderCollectionsView(main, state);
            wireCollectionsView(main);
        } else if (currentView === 'chronik') {
            global.BackbuchViews.renderChronikView(main, state, chronikState);
            wireChronikView(main);
        } else if (currentView === 'pantry') {
            global.BackbuchViews.renderPantryView(main, state);
            wirePantryView(main);
        } else if (currentView === 'shopping') {
            global.BackbuchViews.renderShoppingView(main, state);
            wireShoppingView(main);
        } else if (currentView === 'helpers') {
            global.BackbuchViews.renderHelpersView(main, activeHelperTab);
            wireHelpersView(main);
        } else if (currentView === 'settings') {
            var dStatus = global.BackbuchGDrive ? global.BackbuchGDrive.getStatus() : null;
            global.BackbuchViews.renderSettingsView(main, state, cachedBackups, cachedGeminiConfig, dStatus, settingsUi);
            wireSettingsView(main);
            try {
                var results = await Promise.all([
                    global.BackbuchApi.listBackups(),
                    global.BackbuchApi.getGeminiConfig()
                ]);
                cachedBackups = (results[0] && results[0].backups) || [];
                if (results[1] && results[1].ok) cachedGeminiConfig = results[1];
                if (currentView === 'settings') {
                    var freshDrive = global.BackbuchGDrive ? global.BackbuchGDrive.getStatus() : null;
                    global.BackbuchViews.renderSettingsView(main, state, cachedBackups, cachedGeminiConfig, freshDrive, settingsUi);
                    wireSettingsView(main);
                }
            } catch (e) { }
        }

        if (global.BackbuchGDrive) {
            global.BackbuchGDrive.hydrateDriveImages(main);
        }
        updateDriveAuthBanner();
        updateScrollTopButton();
    }

    /* ============================================================
       WIRING: RECIPES LIST
       ============================================================ */

    function wireRecipeCardsEvents(root) {
        root.querySelectorAll('[data-open-recipe]').forEach(function (el) {
            el.addEventListener('click', function (e) {
                if (e.target.closest('[data-toggle-fav]')) return;
                navigate('recipe-detail', { recipeId: el.getAttribute('data-open-recipe') });
            });
        });

        root.querySelectorAll('[data-toggle-fav]').forEach(function (btn) {
            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                var rec = findRecipe(btn.getAttribute('data-toggle-fav'));
                if (!rec) return;
                rec.favorite = !rec.favorite;
                persist();
                renderCurrentView();
                toast(rec.favorite ? 'Zu Favoriten hinzugefügt ♥' : 'Aus Favoriten entfernt');
            });
        });

        root.querySelectorAll('[data-action="new-recipe"]').forEach(function (btn) {
            btn.addEventListener('click', function () { openNewRecipe(); });
        });
        root.querySelectorAll('[data-action="quick-import"]').forEach(function (btn) {
            btn.addEventListener('click', openQuickImportModal);
        });
    }

    function wireRecipesView(main) {
        wireRecipeCardsEvents(main);

        var queryInput = main.querySelector('#filter-query');
        if (queryInput) {
            queryInput.addEventListener('input', function () {
                filters.query = queryInput.value;
                var matched = global.BackbuchViews.filterRecipes(state, filters);
                var gridHost = main.querySelector('#recipes-grid-host');
                var countLine = main.querySelector('#recipes-count-line');
                if (gridHost) {
                    gridHost.innerHTML = global.BackbuchViews.renderRecipeCardsHtml(matched);
                    wireRecipeCardsEvents(gridHost);
                    if (global.BackbuchGDrive) global.BackbuchGDrive.hydrateDriveImages(gridHost);
                }
                if (countLine) {
                    countLine.textContent = matched.length + ' von ' + state.recipes.length + ' Rezepten angezeigt';
                }
            });
        }

        var clearQ = main.querySelector('#btn-clear-query');
        if (clearQ) {
            clearQ.addEventListener('click', function () {
                filters.query = '';
                renderCurrentView();
            });
        }

        var favChip = main.querySelector('#filter-fav-chip');
        if (favChip) {
            favChip.addEventListener('click', function () {
                filters.onlyFavorites = !filters.onlyFavorites;
                viewScrollPositions.recipes = 0;
                renderCurrentView();
            });
        }

        var mobFilterBtn = main.querySelector('#btn-mobile-filter-toggle');
        if (mobFilterBtn) {
            mobFilterBtn.addEventListener('click', function () {
                filters._mobileOpen = !filters._mobileOpen;
                renderCurrentView();
            });
        }

        var resetBtn = main.querySelector('#btn-reset-filters');
        if (resetBtn) {
            resetBtn.addEventListener('click', function () {
                filters = { query: '', category: '', collection: '', source: '', maxMinutes: '', difficulty: '', bakedPeriod: '', onlyFavorites: false, tag: '', sort: filters.sort };
                viewScrollPositions.recipes = 0;
                renderCurrentView();
            });
        }

        var bindSelect = function (id, key) {
            var sel = main.querySelector(id);
            if (sel) {
                sel.addEventListener('change', function () {
                    filters[key] = sel.value;
                    viewScrollPositions.recipes = 0;
                    renderCurrentView();
                });
            }
        };
        bindSelect('#filter-category', 'category');
        bindSelect('#filter-collection', 'collection');
        bindSelect('#filter-source', 'source');
        bindSelect('#filter-time', 'maxMinutes');
        bindSelect('#filter-difficulty', 'difficulty');
        bindSelect('#filter-baked', 'bakedPeriod');
        bindSelect('#filter-sort', 'sort');

        var randomBtn = main.querySelector('#btn-random-recipe');
        if (randomBtn) {
            randomBtn.addEventListener('click', function () {
                var matched = global.BackbuchViews.filterRecipes(state, filters);
                if (!matched.length) {
                    toast('Keine Rezepte in der aktuellen Auswahl.');
                    return;
                }
                var pick = matched[Math.floor(Math.random() * matched.length)];
                toast('🎲 Zufalls-Tipp: ' + pick.title);
                navigate('recipe-detail', { recipeId: pick.id });
            });
        }
    }

    /* ============================================================
       WIRING: RECIPE DETAIL
       ============================================================ */

    function collectScaledIngredients(recipe, onlyUnchecked) {
        var factor = detailState.scaleFactor || 1;
        var out = [];
        (recipe.ingredientGroups || []).forEach(function (grp, gi) {
            (grp.items || []).forEach(function (it, ii) {
                if (!it.name) return;
                if (onlyUnchecked && detailState.checkedIngredients[gi + '-' + ii]) return;
                var scaled = (it.amount !== null && it.amount !== '' && !isNaN(Number(it.amount)))
                    ? Number(it.amount) * factor
                    : null;
                out.push({ amount: scaled, unit: it.unit, name: it.name });
            });
        });
        return out;
    }

    function wireRecipeDetailView(main, recipe) {
        main.querySelector('#btn-detail-back').addEventListener('click', function () {
            goBackOr('recipes', { restoreScroll: true });
        });

        main.querySelector('#btn-detail-fav').addEventListener('click', function () {
            recipe.favorite = !recipe.favorite;
            persist();
            renderCurrentView();
        });

        main.querySelector('#btn-detail-edit').addEventListener('click', function () {
            openEditRecipe(recipe.id);
        });

        main.querySelector('#btn-detail-duplicate').addEventListener('click', function () {
            var copy = JSON.parse(JSON.stringify(recipe));
            copy.id = 'rec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
            copy.title = recipe.title + ' (Kopie)';
            copy.bakeLog = [];
            copy.createdAt = new Date().toISOString();
            copy.updatedAt = copy.createdAt;
            state.recipes.unshift(copy);
            persist(true);
            toast('Rezept dupliziert!');
            openEditRecipe(copy.id);
        });

        main.querySelector('#btn-detail-delete').addEventListener('click', function () {
            if (!window.confirm('Möchtest du „' + recipe.title + '“ wirklich dauerhaft löschen?')) return;
            var imgToDelete = recipe.image;
            var scanToDelete = recipe.originalScan;
            state.recipes = state.recipes.filter(function (r) { return r.id !== recipe.id; });
            if (global.BackbuchSync) global.BackbuchSync.recordDeletion(state, 'recipe', recipe.id);
            if (imgToDelete) global.BackbuchApi.deleteImage(imgToDelete);
            if (scanToDelete) global.BackbuchApi.deleteImage(scanToDelete);
            persist(true);
            toast('Rezept gelöscht');
            navigate('recipes');
        });

        var quickBakedBtn = main.querySelector('#btn-detail-quick-baked');
        if (quickBakedBtn) {
            quickBakedBtn.addEventListener('click', function () {
                openQuickBakedModal(recipe.id);
            });
        }

        main.querySelectorAll('[data-open-url]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                global.BackbuchApi.openExternalUrl(btn.getAttribute('data-open-url'));
            });
        });

        main.querySelectorAll('[data-jump-source]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                filters.source = btn.getAttribute('data-jump-source');
                navigate('recipes', { resetScroll: true });
            });
        });

        var openScan = function () {
            if (recipe.originalScan) openScanLightbox(recipe.originalScan, recipe.title);
        };
        var scanImg = main.querySelector('#img-open-scan-lightbox');
        var scanBtn = main.querySelector('#btn-open-scan-lightbox');
        if (scanImg) scanImg.addEventListener('click', openScan);
        if (scanBtn) scanBtn.addEventListener('click', openScan);

        var gotoChronik = main.querySelector('#btn-goto-chronik');
        if (gotoChronik) {
            gotoChronik.addEventListener('click', function () { navigate('chronik'); });
        }

        main.querySelector('#btn-detail-print').addEventListener('click', async function () {
            var sheet = document.getElementById('print-sheet');
            var recForPrint = Object.assign({}, recipe);
            if (recForPrint.image && global.BackbuchGDrive && global.BackbuchGDrive.isDriveRef(recForPrint.image)) {
                recForPrint.image = await global.BackbuchGDrive.resolveDriveImageUrl(recForPrint.image);
            }
            sheet.innerHTML = global.BackbuchViews.buildRecipePrintHtml(recForPrint, {
                scaleFactor: detailState.scaleFactor,
                formLabel: detailState.activeFormLabel,
                roundGrams: state.settings.roundGrams,
                compact: state.settings.printCompact
            });
            window.print();
        });

        main.querySelector('#btn-start-bake-mode').addEventListener('click', function () {
            pushOverlayHistory('bake');
            global.BackbuchBakeMode.open(recipe, {
                scaleFactor: detailState.scaleFactor,
                formLabel: detailState.activeFormLabel,
                roundGrams: state.settings.roundGrams,
                checkedIngredients: detailState.checkedIngredients,
                onLogBake: function (recId, noteVal) {
                    var r = findRecipe(recId);
                    if (!r) return;
                    addBakeLogEntry(r, new Date().toISOString().slice(0, 10), noteVal || '');
                    persist(true);
                    toast('🎉 Als heute gebacken eingetragen!');
                    renderCurrentView();
                },
                onClose: function (fromPopState) {
                    markOverlayClosed('bake', fromPopState);
                    updateScrollTopButton();
                }
            });
            updateScrollTopButton();
        });

        main.querySelectorAll('[data-rate-recipe]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                recipe.rating = Number(btn.getAttribute('data-rate-recipe'));
                persist();
                renderCurrentView();
            });
        });

        // Scaler controls
        var setManualFactor = function (newFactor) {
            detailState.scaleFactor = Math.max(0.25, Math.min(8, Math.round(newFactor * 100) / 100));
            detailState.selectedPanPreset = '';
            detailState.activeFormLabel = global.BackbuchMath.describeForm(recipe.baseForm);
            detailState.scaleHint = detailState.scaleFactor < 0.72
                ? 'Kleinere Menge: Backzeit evtl. etwas verkürzen und Stäbchenprobe machen.'
                : (detailState.scaleFactor > 1.4 ? 'Größere Menge: Backzeit im Auge behalten.' : '');
            renderCurrentView();
        };

        main.querySelector('#scaler-minus').addEventListener('click', function () {
            setManualFactor(detailState.scaleFactor - 0.25);
        });
        main.querySelector('#scaler-plus').addEventListener('click', function () {
            setManualFactor(detailState.scaleFactor + 0.25);
        });
        main.querySelectorAll('[data-scale-preset]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                setManualFactor(Number(btn.getAttribute('data-scale-preset')));
            });
        });

        var resetBtn = main.querySelector('#scaler-reset');
        if (resetBtn) {
            resetBtn.addEventListener('click', function () {
                detailState = createFreshDetailState();
                detailState.activeFormLabel = global.BackbuchMath.describeForm(recipe.baseForm);
                renderCurrentView();
            });
        }

        var panSel = main.querySelector('#scaler-pan-preset');
        if (panSel) {
            panSel.addEventListener('change', function () {
                var val = panSel.value;
                detailState.selectedPanPreset = val;
                if (!val) {
                    setManualFactor(1);
                    return;
                }
                if (val === 'custom-round' || val === 'custom-rect') {
                    renderCurrentView();
                    return;
                }
                var preset = global.BackbuchSeed.FORM_PRESETS.find(function (p) { return p.id === val; });
                if (preset) {
                    var res = global.BackbuchMath.computeFormScale(recipe.baseForm, preset);
                    detailState.scaleFactor = res.factor;
                    detailState.scaleHint = res.hint;
                    detailState.activeFormLabel = preset.label;
                    renderCurrentView();
                }
            });
        }

        var customPanBtn = main.querySelector('#btn-apply-custom-pan');
        if (customPanBtn) {
            customPanBtn.addEventListener('click', function () {
                var target;
                if (detailState.selectedPanPreset === 'custom-round') {
                    var d = Number(main.querySelector('#custom-round-d').value) || 20;
                    detailState.customDiameter = d;
                    target = { type: 'round', diameter: d };
                } else {
                    var w = Number(main.querySelector('#custom-rect-w').value) || 20;
                    var l = Number(main.querySelector('#custom-rect-l').value) || 30;
                    detailState.customWidth = w;
                    detailState.customLength = l;
                    target = { type: 'rect', width: w, length: l };
                }
                var res = global.BackbuchMath.computeFormScale(recipe.baseForm, target);
                detailState.scaleFactor = res.factor;
                detailState.scaleHint = res.hint;
                detailState.activeFormLabel = global.BackbuchMath.describeForm(target);
                renderCurrentView();
            });
        }

        // Ingredient checkboxes
        main.querySelectorAll('[data-detail-ing]').forEach(function (chk) {
            chk.addEventListener('change', function () {
                var key = chk.getAttribute('data-detail-ing');
                detailState.checkedIngredients[key] = chk.checked;
                chk.closest('.ingredient-row').classList.toggle('checked', chk.checked);
            });
        });

        main.querySelector('#btn-add-all-shopping').addEventListener('click', function () {
            var items = collectScaledIngredients(recipe, false);
            state.shoppingList = global.BackbuchShopping.mergeIngredientsIntoShoppingList(state.shoppingList, items, recipe.title);
            persist(true);
            toast('🛒 ' + items.length + ' Zutaten auf die Einkaufsliste gesetzt!');
        });

        main.querySelector('#btn-add-unchecked-shopping').addEventListener('click', function () {
            var items = collectScaledIngredients(recipe, true);
            if (!items.length) {
                toast('Alle Zutaten sind bereits abgehakt!');
                return;
            }
            state.shoppingList = global.BackbuchShopping.mergeIngredientsIntoShoppingList(state.shoppingList, items, recipe.title);
            persist(true);
            toast('🛒 ' + items.length + ' fehlende Zutaten übernommen!');
        });

        // Step timers
        main.querySelectorAll('[data-start-step-timer]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var sec = Number(btn.getAttribute('data-start-step-timer'));
                var lbl = btn.getAttribute('data-step-timer-label');
                global.BackbuchTimer.startTimer(lbl, sec);
                toast('⏱️ Timer gestartet: ' + lbl);
            });
        });

        // Simplified bake log date chips & form
        main.querySelectorAll('[data-log-mode]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                detailState.logDateMode = btn.getAttribute('data-log-mode');
                renderCurrentView();
            });
        });

        var customDateEl = main.querySelector('#log-date');
        if (customDateEl && detailState.logDateMode === 'custom') {
            customDateEl.addEventListener('change', function () {
                detailState.logCustomDate = customDateEl.value;
            });
        }

        var logForm = main.querySelector('#bakelog-form');
        if (logForm) {
            logForm.addEventListener('submit', function (e) {
                e.preventDefault();
                var dt = (main.querySelector('#log-date') && main.querySelector('#log-date').value) || new Date().toISOString().slice(0, 10);
                var noteVal = (main.querySelector('#log-note') && main.querySelector('#log-note').value.trim()) || '';
                addBakeLogEntry(recipe, dt, noteVal);
                detailState.logDateMode = 'today';
                persist(true);
                toast('✓ Als gebacken gespeichert!');
                renderCurrentView();
            });
        }

        main.querySelectorAll('[data-delete-bakelog]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var idx = Number(btn.getAttribute('data-delete-bakelog'));
                recipe.bakeLog.splice(idx, 1);
                persist(true);
                renderCurrentView();
            });
        });
    }

    /* ============================================================
       WIRING: RECIPE EDITOR
       ============================================================ */

    function syncDraftFromDom(main) {
        if (!editorDraft) return;
        var val = function (id) {
            var el = main.querySelector(id);
            return el ? el.value : '';
        };

        editorDraft.title = val('#ed-title').trim();
        editorDraft.subtitle = val('#ed-subtitle').trim();
        editorDraft.category = val('#ed-category') || 'kuchen';
        editorDraft.difficulty = val('#ed-difficulty') || 'Mittel';
        editorDraft.source = val('#ed-source').trim();
        editorDraft.sourceUrl = val('#ed-source-url').trim();
        editorDraft.tags = Array.isArray(editorDraft.tags) ? editorDraft.tags : [];

        editorDraft.prepMinutes = Math.max(0, Number(val('#ed-prep')) || 0);
        editorDraft.bakeMinutes = Math.max(0, Number(val('#ed-bake')) || 0);
        editorDraft.restMinutes = Math.max(0, Number(val('#ed-rest')) || 0);
        editorDraft.ovenTemp = Math.max(0, Number(val('#ed-oven-temp')) || 0);
        editorDraft.ovenMode = val('#ed-oven-mode') || 'Ober-/Unterhitze';

        var formType = val('#ed-form-type') || 'round';
        editorDraft.baseForm = editorDraft.baseForm || {};
        editorDraft.baseForm.type = formType;
        if (main.querySelector('#ed-form-diameter')) editorDraft.baseForm.diameter = Number(val('#ed-form-diameter')) || 26;
        if (main.querySelector('#ed-form-width')) editorDraft.baseForm.width = Number(val('#ed-form-width')) || 30;
        if (main.querySelector('#ed-form-length')) editorDraft.baseForm.length = Number(val('#ed-form-length')) || 40;
        if (main.querySelector('#ed-form-count')) editorDraft.baseForm.count = Number(val('#ed-form-count')) || 12;
        if (main.querySelector('#ed-form-unit')) editorDraft.baseForm.unitLabel = val('#ed-form-unit').trim() || 'Stück';
        editorDraft.baseForm.label = global.BackbuchMath.describeForm(editorDraft.baseForm);

        // Groups & ingredients
        var newGroups = [];
        main.querySelectorAll('[data-ing-group]').forEach(function (gBox) {
            var gIdx = gBox.getAttribute('data-ing-group');
            var gNameEl = gBox.querySelector('[data-group-name="' + gIdx + '"]');
            var gName = gNameEl ? gNameEl.value.trim() : 'Zutaten';
            var items = [];
            gBox.querySelectorAll('.ing-edit-row').forEach(function (row) {
                var rawAmt = row.querySelector('[data-ing-field="amount"]').value.trim().replace(',', '.');
                var numAmt = rawAmt !== '' && !isNaN(Number(rawAmt)) ? Number(rawAmt) : null;
                var unit = row.querySelector('[data-ing-field="unit"]').value.trim();
                var name = row.querySelector('[data-ing-field="name"]').value.trim();
                var note = row.querySelector('[data-ing-field="note"]').value.trim();
                items.push({ amount: numAmt, unit: unit, name: name, note: note });
            });
            newGroups.push({ name: gName || 'Zutaten', items: items });
        });
        if (newGroups.length) editorDraft.ingredientGroups = newGroups;

        // Steps
        var newSteps = [];
        main.querySelectorAll('.step-edit-row').forEach(function (row) {
            var txt = row.querySelector('[data-step-field="text"]').value.trim();
            var tip = row.querySelector('[data-step-field="tip"]').value.trim();
            newSteps.push({ text: txt, tip: tip });
        });
        if (newSteps.length) editorDraft.steps = newSteps;
    }

    function wireRecipeEditorView(main) {
        var saveHandler = function () {
            syncDraftFromDom(main);
            if (!editorDraft.title) {
                toast('Bitte gib dem Rezept noch einen Namen.');
                var titleInput = main.querySelector('#ed-title');
                if (titleInput) titleInput.focus();
                return;
            }
            // Strip empty rows cleanly
            editorDraft.ingredientGroups = editorDraft.ingredientGroups
                .map(function (g) {
                    return {
                        name: g.name || 'Zutaten',
                        items: (g.items || []).filter(function (i) { return i.name; })
                    };
                })
                .filter(function (g) { return g.items.length > 0; });
            if (editorDraft.ingredientGroups.length === 0) {
                editorDraft.ingredientGroups = [{ name: 'Zutaten', items: [] }];
            }
            editorDraft.steps = (editorDraft.steps || []).filter(function (s) { return s.text; });
            if (editorDraft.steps.length === 0) {
                editorDraft.steps = [{ text: 'Alle Zutaten nach Belieben zubereiten.', tip: '' }];
            }

            var now = new Date().toISOString();
            editorDraft.updatedAt = now;
            if (!editorDraft.createdAt) editorDraft.createdAt = now;

            if (editorIsNew) {
                state.recipes.unshift(editorDraft);
            } else {
                var idx = state.recipes.findIndex(function (r) { return r.id === editorDraft.id; });
                if (idx !== -1) state.recipes[idx] = editorDraft;
                else state.recipes.unshift(editorDraft);
            }

            var savedId = editorDraft.id;
            persist(true);
            toast('✓ Rezept „' + editorDraft.title + '“ gespeichert!');
            navigate('recipe-detail', { recipeId: savedId });
        };

        var cancelHandler = function () {
            if (!editorIsNew && editorDraft && editorDraft.id) {
                goBackOr('recipe-detail', { recipeId: editorDraft.id });
            } else {
                goBackOr('recipes', { restoreScroll: true });
            }
        };

        main.querySelector('#btn-editor-save').addEventListener('click', saveHandler);
        main.querySelector('#btn-editor-save-bottom').addEventListener('click', saveHandler);
        main.querySelector('#btn-editor-cancel').addEventListener('click', cancelHandler);
        main.querySelector('#btn-editor-cancel-bottom').addEventListener('click', cancelHandler);
        main.querySelector('#btn-editor-smart-import').addEventListener('click', openQuickImportModal);

        // Form type switcher re-renders dimension fields
        main.querySelector('#ed-form-type').addEventListener('change', function () {
            syncDraftFromDom(main);
            renderCurrentView();
        });

        // Collection toggle chips
        main.querySelectorAll('[data-ed-col]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                syncDraftFromDom(main);
                var cid = btn.getAttribute('data-ed-col');
                editorDraft.collections = editorDraft.collections || [];
                var pos = editorDraft.collections.indexOf(cid);
                if (pos === -1) editorDraft.collections.push(cid);
                else editorDraft.collections.splice(pos, 1);
                renderCurrentView();
            });
        });

        // Photo upload & Drag&Drop
        var handlePhotoFile = async function (file) {
            if (!file) return;
            syncDraftFromDom(main);
            toast('Bild wird optimiert und gespeichert …');
            try {
                var oldImg = editorDraft.image;
                var up = await global.BackbuchApi.uploadImage(file, editorDraft.title || 'rezept');
                if (up && up.url) {
                    editorDraft.image = up.url;
                    if (oldImg && oldImg !== up.url) {
                        global.BackbuchApi.deleteImage(oldImg);
                    }
                    toast('📷 Foto hinzugefügt!');
                    renderCurrentView();
                }
            } catch (e) {
                toast('Fehler beim Hochladen: ' + e.message);
            }
        };

        var photoInput = main.querySelector('#ed-photo-input');
        if (photoInput) {
            photoInput.addEventListener('change', function () {
                if (photoInput.files && photoInput.files[0]) {
                    handlePhotoFile(photoInput.files[0]);
                }
            });
        }

        var dropzone = main.querySelector('#ed-photo-dropzone');
        if (dropzone) {
            dropzone.addEventListener('dragover', function (e) {
                e.preventDefault();
                dropzone.classList.add('dragover');
            });
            dropzone.addEventListener('dragleave', function () {
                dropzone.classList.remove('dragover');
            });
            dropzone.addEventListener('drop', function (e) {
                e.preventDefault();
                dropzone.classList.remove('dragover');
                if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                    handlePhotoFile(e.dataTransfer.files[0]);
                }
            });
        }

        var removePhotoBtn = main.querySelector('#btn-ed-remove-photo');
        if (removePhotoBtn) {
            removePhotoBtn.addEventListener('click', function () {
                syncDraftFromDom(main);
                if (editorDraft.image) {
                    global.BackbuchApi.deleteImage(editorDraft.image);
                }
                editorDraft.image = '';
                renderCurrentView();
            });
        }

        // Original handwritten scan upload & Drag&Drop
        var handleScanFile = async function (file) {
            if (!file) return;
            syncDraftFromDom(main);
            toast('Original-Seite wird gespeichert …');
            try {
                var oldScan = editorDraft.originalScan;
                var up = await global.BackbuchApi.uploadImage(file, (editorDraft.title || 'rezept') + '-original');
                if (up && up.url) {
                    editorDraft.originalScan = up.url;
                    if (oldScan && oldScan !== up.url) {
                        global.BackbuchApi.deleteImage(oldScan);
                    }
                    toast('✍️ Original-Seite angehängt!');
                    renderCurrentView();
                }
            } catch (e) {
                toast('Fehler beim Hochladen: ' + e.message);
            }
        };

        var scanInput = main.querySelector('#ed-scan-input');
        if (scanInput) {
            scanInput.addEventListener('change', function () {
                if (scanInput.files && scanInput.files[0]) {
                    handleScanFile(scanInput.files[0]);
                }
            });
        }

        var scanDropzone = main.querySelector('#ed-scan-dropzone');
        if (scanDropzone) {
            scanDropzone.addEventListener('dragover', function (e) {
                e.preventDefault();
                scanDropzone.classList.add('dragover');
            });
            scanDropzone.addEventListener('dragleave', function () {
                scanDropzone.classList.remove('dragover');
            });
            scanDropzone.addEventListener('drop', function (e) {
                e.preventDefault();
                scanDropzone.classList.remove('dragover');
                if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                    handleScanFile(e.dataTransfer.files[0]);
                }
            });
        }

        var removeScanBtn = main.querySelector('#btn-ed-remove-scan');
        if (removeScanBtn) {
            removeScanBtn.addEventListener('click', function () {
                syncDraftFromDom(main);
                if (editorDraft.originalScan) {
                    global.BackbuchApi.deleteImage(editorDraft.originalScan);
                }
                editorDraft.originalScan = '';
                renderCurrentView();
            });
        }

        // Dynamic ingredient groups & rows
        main.querySelector('#btn-ed-add-group').addEventListener('click', function () {
            syncDraftFromDom(main);
            editorDraft.ingredientGroups.push({
                name: 'Für Belag / Guss',
                items: [{ amount: null, unit: 'g', name: '', note: '' }]
            });
            renderCurrentView();
        });

        main.querySelectorAll('[data-del-group]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                syncDraftFromDom(main);
                editorDraft.ingredientGroups.splice(Number(btn.getAttribute('data-del-group')), 1);
                renderCurrentView();
            });
        });

        main.querySelectorAll('[data-add-ing]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                syncDraftFromDom(main);
                var gi = Number(btn.getAttribute('data-add-ing'));
                editorDraft.ingredientGroups[gi].items.push({ amount: null, unit: 'g', name: '', note: '' });
                renderCurrentView();
            });
        });

        main.querySelectorAll('[data-del-ing]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                syncDraftFromDom(main);
                var parts = btn.getAttribute('data-del-ing').split(':');
                editorDraft.ingredientGroups[Number(parts[0])].items.splice(Number(parts[1]), 1);
                renderCurrentView();
            });
        });

        // Dynamic steps
        main.querySelector('#btn-ed-add-step').addEventListener('click', function () {
            syncDraftFromDom(main);
            editorDraft.steps.push({ text: '', tip: '' });
            renderCurrentView();
        });

        main.querySelectorAll('[data-del-step]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                syncDraftFromDom(main);
                if (editorDraft.steps.length <= 1) return;
                editorDraft.steps.splice(Number(btn.getAttribute('data-del-step')), 1);
                renderCurrentView();
            });
        });

        main.querySelectorAll('[data-move-step]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                syncDraftFromDom(main);
                var parts = btn.getAttribute('data-move-step').split(':');
                var i = Number(parts[0]);
                var dir = Number(parts[1]);
                var target = i + dir;
                if (target < 0 || target >= editorDraft.steps.length) return;
                var tmp = editorDraft.steps[i];
                editorDraft.steps[i] = editorDraft.steps[target];
                editorDraft.steps[target] = tmp;
                renderCurrentView();
            });
        });
    }

    function wireChronikView(main) {
        main.querySelectorAll('[data-chronik-year]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                chronikState.year = btn.getAttribute('data-chronik-year');
                renderCurrentView();
            });
        });

        var periodSel = main.querySelector('#chronik-period');
        if (periodSel) {
            periodSel.addEventListener('change', function () {
                chronikState.period = periodSel.value;
                renderCurrentView();
            });
        }

        main.querySelectorAll('[data-chronik-mode]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                chronikState.mode = btn.getAttribute('data-chronik-mode');
                renderCurrentView();
            });
        });

        var addBtn = main.querySelector('#btn-chronik-add');
        var emptyAddBtn = main.querySelector('#btn-chronik-empty-add');
        if (addBtn) addBtn.addEventListener('click', function () { openQuickBakedModal(''); });
        if (emptyAddBtn) emptyAddBtn.addEventListener('click', function () { openQuickBakedModal(''); });

        main.querySelectorAll('[data-open-recipe]').forEach(function (el) {
            el.addEventListener('click', function () {
                navigate('recipe-detail', { recipeId: el.getAttribute('data-open-recipe') });
            });
        });

        main.querySelectorAll('[data-chronik-del]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var parts = btn.getAttribute('data-chronik-del').split(':');
                var rec = findRecipe(parts[0]);
                var idx = Number(parts[1]);
                if (!rec || !rec.bakeLog) return;
                rec.bakeLog.splice(idx, 1);
                persist(true);
                toast('Eintrag entfernt');
                renderCurrentView();
            });
        });
    }

    /* ============================================================
       WIRING: COLLECTIONS, PANTRY, SHOPPING
       ============================================================ */

    function wireCollectionsView(main) {
        var form = main.querySelector('#new-collection-form');
        if (form) {
            form.addEventListener('submit', function (e) {
                e.preventDefault();
                var name = main.querySelector('#col-name').value.trim();
                var desc = main.querySelector('#col-desc').value.trim();
                var color = main.querySelector('#col-color').value;
                if (!name) return;
                state.collections.push({
                    id: 'col-' + Date.now(),
                    name: name,
                    description: desc,
                    color: color
                });
                persist(true);
                toast('Sammlung „' + name + '“ erstellt!');
                renderCurrentView();
            });
        }

        main.querySelectorAll('[data-open-collection]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                filters.collection = btn.getAttribute('data-open-collection');
                navigate('recipes', { resetScroll: true });
            });
        });

        main.querySelectorAll('[data-delete-collection]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var cid = btn.getAttribute('data-delete-collection');
                if (!window.confirm('Sammlung löschen? (Die Rezepte selbst bleiben natürlich erhalten.)')) return;
                state.collections = state.collections.filter(function (c) { return c.id !== cid; });
                if (global.BackbuchSync) global.BackbuchSync.recordDeletion(state, 'collection', cid);
                state.recipes.forEach(function (r) {
                    if (r.collections) r.collections = r.collections.filter(function (x) { return x !== cid; });
                });
                if (filters.collection === cid) filters.collection = '';
                persist(true);
                renderCurrentView();
            });
        });
    }

    function wirePantryView(main) {
        main.querySelectorAll('[data-pantry-toggle]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var item = btn.getAttribute('data-pantry-toggle');
                var bucket = btn.getAttribute('data-pantry-bucket') === 'staples' ? 'staples' : 'available';
                var arr = state.pantry[bucket];
                var idx = arr.indexOf(item);
                if (idx === -1) arr.push(item);
                else arr.splice(idx, 1);
                if (global.BackbuchSync) global.BackbuchSync.ensureSyncMeta(state).pantryUpdatedAt = new Date().toISOString();
                persist();
                renderCurrentView();
            });
        });

        var form = main.querySelector('#pantry-custom-form');
        if (form) {
            form.addEventListener('submit', function (e) {
                e.preventDefault();
                var input = main.querySelector('#pantry-custom-input');
                var val = input.value.trim();
                if (!val) return;
                if (state.pantry.available.indexOf(val) === -1) {
                    state.pantry.available.push(val);
                    if (global.BackbuchSync) global.BackbuchSync.ensureSyncMeta(state).pantryUpdatedAt = new Date().toISOString();
                    persist();
                }
                renderCurrentView();
            });
        }

        main.querySelectorAll('[data-open-recipe]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                navigate('recipe-detail', { recipeId: btn.getAttribute('data-open-recipe') });
            });
        });

        main.querySelectorAll('[data-pantry-shop-missing]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var recId = btn.getAttribute('data-pantry-shop-missing');
                var matches = global.BackbuchShopping.matchRecipesWithPantry(state.recipes, state.pantry);
                var m = matches.find(function (x) { return x.recipe.id === recId; });
                if (!m || !m.missingItems.length) return;
                state.shoppingList = global.BackbuchShopping.mergeIngredientsIntoShoppingList(state.shoppingList, m.missingItems, m.recipe.title);
                persist(true);
                toast('🛒 ' + m.missingItems.length + ' fehlende Zutaten auf die Einkaufsliste gesetzt!');
            });
        });
    }

    function wireShoppingView(main) {
        var form = main.querySelector('#shop-add-form');
        if (form) {
            form.addEventListener('submit', function (e) {
                e.preventDefault();
                var rawAmt = main.querySelector('#shop-amount').value.trim().replace(',', '.');
                var amt = rawAmt !== '' && !isNaN(Number(rawAmt)) ? Number(rawAmt) : null;
                var unit = main.querySelector('#shop-unit').value.trim();
                var name = main.querySelector('#shop-name').value.trim();
                if (!name) return;
                state.shoppingList = global.BackbuchShopping.mergeIngredientsIntoShoppingList(state.shoppingList, [{ amount: amt, unit: unit, name: name }], '');
                persist(true);
                renderCurrentView();
            });
        }

        main.querySelectorAll('[data-shop-toggle]').forEach(function (chk) {
            chk.addEventListener('change', function () {
                var it = state.shoppingList.find(function (x) { return x.id === chk.getAttribute('data-shop-toggle'); });
                if (!it) return;
                it.checked = chk.checked;
                it.updatedAt = new Date().toISOString();
                persist();
                renderCurrentView();
            });
        });

        main.querySelectorAll('[data-shop-del]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var id = btn.getAttribute('data-shop-del');
                state.shoppingList = state.shoppingList.filter(function (x) { return x.id !== id; });
                if (global.BackbuchSync) global.BackbuchSync.recordDeletion(state, 'shopping', id);
                persist(true);
                renderCurrentView();
            });
        });

        var copyBtn = main.querySelector('#btn-shop-copy');
        if (copyBtn) {
            copyBtn.addEventListener('click', async function () {
                var txt = global.BackbuchShopping.formatShoppingListAsText(state.shoppingList);
                try {
                    await navigator.clipboard.writeText(txt);
                    toast('📋 Einkaufsliste kopiert – bereit für WhatsApp oder Notizen!');
                } catch (e) {
                    openModal('Einkaufsliste kopieren', '<textarea class="textarea" rows="12" readonly>' + esc(txt) + '</textarea>');
                }
            });
        }

        var printBtn = main.querySelector('#btn-shop-print');
        if (printBtn) {
            printBtn.addEventListener('click', function () {
                document.getElementById('print-sheet').innerHTML = global.BackbuchViews.buildShoppingPrintHtml(state.shoppingList, state.settings.roundGrams);
                window.print();
            });
        }

        var clearDone = main.querySelector('#btn-shop-clear-done');
        if (clearDone) {
            clearDone.addEventListener('click', function () {
                state.shoppingList = state.shoppingList.filter(function (i) { return !i.checked; });
                persist(true);
                renderCurrentView();
            });
        }

        var clearAll = main.querySelector('#btn-shop-clear-all');
        if (clearAll) {
            clearAll.addEventListener('click', function () {
                if (!window.confirm('Komplette Einkaufsliste leeren?')) return;
                state.shoppingList = [];
                persist(true);
                renderCurrentView();
            });
        }
    }

    /* ============================================================
       WIRING: KITCHEN HELPERS
       ============================================================ */

    function wireHelpersView(main) {
        main.querySelectorAll('[data-helper-tab]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                activeHelperTab = btn.getAttribute('data-helper-tab');
                renderCurrentView();
            });
        });

        if (activeTabIs('oven')) {
            var updateOven = function () {
                var val = Number(main.querySelector('#hlp-oven-val').value) || 180;
                var mode = main.querySelector('#hlp-oven-mode').value;
                var res = global.BackbuchMath.convertOven(val, mode);
                main.querySelector('#hlp-oven-out').innerHTML = ''
                    + '<div class="result-tile"><small>Ober-/Unterhitze</small><strong class="tabular">' + res.oberUnter + ' °C</strong></div>'
                    + '<div class="result-tile"><small>Umluft / Heißluft</small><strong class="tabular">' + res.umluft + ' °C</strong></div>'
                    + '<div class="result-tile"><small>US Fahrenheit</small><strong class="tabular">' + res.fahrenheit + ' °F</strong></div>'
                    + '<div class="result-tile"><small>Gasofen</small><strong class="tabular">Stufe ' + res.gasStufe + '</strong></div>';
            };
            main.querySelector('#hlp-oven-val').addEventListener('input', updateOven);
            main.querySelector('#hlp-oven-mode').addEventListener('change', updateOven);
            updateOven();
        }

        if (activeTabIs('measure')) {
            var updateMeas = function () {
                var ingId = main.querySelector('#hlp-meas-ing').value;
                var val = Number(main.querySelector('#hlp-meas-val').value);
                var unit = main.querySelector('#hlp-meas-unit').value;
                var ing = global.BackbuchSeed.MEASUREMENT_INGREDIENTS.find(function (m) { return m.id === ingId; });
                if (!ing || isNaN(val)) return;

                var units = [
                    { id: 'g', label: 'Gramm (g)' },
                    { id: 'ml', label: 'Milliliter (ml)' },
                    { id: 'el', label: 'Esslöffel (EL)' },
                    { id: 'tl', label: 'Teelöffel (TL)' },
                    { id: 'cup', label: 'US-Cup' }
                ];
                if (ing.pkgG) units.push({ id: 'pck', label: 'Päckchen (' + ing.pkgG + ' g)' });

                main.querySelector('#hlp-meas-out').innerHTML = units.map(function (u) {
                    var res = global.BackbuchMath.convertMeasurement(val, unit, u.id, ing);
                    var str = res == null ? '–' : global.BackbuchMath.formatGermanNumber(res, res >= 20 ? 0 : 1);
                    return '<div class="result-tile"><small>' + esc(u.label) + '</small><strong class="tabular">' + esc(str) + '</strong></div>';
                }).join('');
            };
            main.querySelector('#hlp-meas-ing').addEventListener('change', updateMeas);
            main.querySelector('#hlp-meas-val').addEventListener('input', updateMeas);
            main.querySelector('#hlp-meas-unit').addEventListener('change', updateMeas);
            updateMeas();
        }

        if (activeTabIs('yeast')) {
            var updateYeast = function () {
                var val = Number(main.querySelector('#hlp-yeast-val').value) || 0;
                var type = main.querySelector('#hlp-yeast-type').value;
                var y = global.BackbuchMath.convertYeast(val, type);
                main.querySelector('#hlp-yeast-out').innerHTML = ''
                    + '<div class="result-grid">'
                    +   '<div class="result-tile"><small>Frischhefe (Gramm)</small><strong class="tabular">' + global.BackbuchMath.formatGermanNumber(y.freshGrams, 1) + ' g</strong></div>'
                    +   '<div class="result-tile"><small>Frischhefe (Würfel à 42 g)</small><strong class="tabular">' + global.BackbuchMath.toFriendlyFraction(y.freshCubes) + '</strong></div>'
                    +   '<div class="result-tile"><small>Trockenhefe (Gramm)</small><strong class="tabular">' + global.BackbuchMath.formatGermanNumber(y.dryGrams, 1) + ' g</strong></div>'
                    +   '<div class="result-tile"><small>Trockenhefe (Pck. à 7 g)</small><strong class="tabular">' + global.BackbuchMath.toFriendlyFraction(y.dryPacks) + '</strong></div>'
                    + '</div>'
                    + '<div class="alert-box alert-sage" style="margin-top:14px;"><span>💡</span><span>Passt für ca. <strong>' + y.flourDirect + ' g Mehl</strong> bei normaler Gehzeit (1–1,5 Std.). Für besonders aromatisches <strong>Über-Nacht-Gehen im Kühlschrank</strong> reichen sogar schon ca. <strong>' + global.BackbuchMath.formatGermanNumber(y.overnightFresh, 1) + ' g Frischhefe</strong>!</span></div>';
            };
            main.querySelector('#hlp-yeast-val').addEventListener('input', updateYeast);
            main.querySelector('#hlp-yeast-type').addEventListener('change', updateYeast);
            updateYeast();
        }

        if (activeTabIs('subs')) {
            var renderSubs = function () {
                var q = (main.querySelector('#hlp-sub-search').value || '').trim().toLowerCase();
                var list = global.BackbuchSeed.SUBSTITUTIONS.filter(function (s) {
                    if (!q) return true;
                    return (s.missing + ' ' + s.category + ' ' + s.alternatives.join(' ') + ' ' + s.tip).toLowerCase().indexOf(q) !== -1;
                });
                main.querySelector('#hlp-sub-grid').innerHTML = list.map(function (s) {
                    return '<div class="card" style="display:flex;flex-direction:column;gap:8px;">'
                        + '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">'
                        +   '<h3 style="font-size:1.1rem;">' + esc(s.missing) + '</h3>'
                        +   '<span class="pill">' + esc(s.category) + '</span>'
                        + '</div>'
                        + '<ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px;">'
                        +   s.alternatives.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('')
                        + '</ul>'
                        + '<div class="step-tip" style="margin-top:auto;">💡 ' + esc(s.tip) + '</div>'
                        + '</div>';
                }).join('') || '<div class="empty-state"><h3>Kein passender Eintrag gefunden</h3></div>';
            };
            main.querySelector('#hlp-sub-search').addEventListener('input', renderSubs);
            renderSubs();
        }

        if (activeTabIs('pan')) {
            var panState = {
                a: { type: 'round', diameter: 26, width: 20, length: 30 },
                b: { type: 'rect', diameter: 20, width: 30, length: 40 },
                sampleQty: 250
            };

            var renderDims = function (slot) {
                var f = panState[slot];
                var host = main.querySelector('#hlp-pan-' + slot + '-dims');
                if (f.type === 'round') {
                    host.innerHTML = '<div class="field"><label>Durchmesser (cm)</label><input type="number" class="input" data-pan-dim="' + slot + ':diameter" value="' + f.diameter + '" min="8" max="50"></div>';
                } else if (f.type === 'rect') {
                    host.innerHTML = '<div class="field"><label>Breite (cm)</label><input type="number" class="input" data-pan-dim="' + slot + ':width" value="' + f.width + '" min="8" max="60"></div>'
                        + '<div class="field"><label>Länge (cm)</label><input type="number" class="input" data-pan-dim="' + slot + ':length" value="' + f.length + '" min="8" max="60"></div>';
                } else {
                    host.innerHTML = '<div class="field"><label>Kastenlänge (cm)</label><input type="number" class="input" data-pan-dim="' + slot + ':length" value="' + (f.length || 25) + '" min="12" max="40"></div>';
                }
                host.querySelectorAll('[data-pan-dim]').forEach(function (inp) {
                    inp.addEventListener('input', function () {
                        var parts = inp.getAttribute('data-pan-dim').split(':');
                        panState[parts[0]][parts[1]] = Number(inp.value) || 20;
                        updatePanResult();
                    });
                });
            };

            var updatePanResult = function () {
                var res = global.BackbuchMath.computeFormScale(panState.a, panState.b);
                var areaA = Math.round(global.BackbuchMath.computeFormArea(panState.a));
                var areaB = Math.round(global.BackbuchMath.computeFormArea(panState.b));
                var convertedSample = Math.round(panState.sampleQty * res.factor);

                main.querySelector('#hlp-pan-out').innerHTML = ''
                    + '<div class="result-grid">'
                    +   '<div class="result-tile"><small>Umrechnungsfaktor</small><strong class="tabular">' + global.BackbuchMath.formatGermanNumber(res.factor, 2) + '×</strong></div>'
                    +   '<div class="result-tile"><small>Fläche Original</small><strong class="tabular">' + areaA + ' cm²</strong></div>'
                    +   '<div class="result-tile"><small>Fläche Ziel-Form</small><strong class="tabular">' + areaB + ' cm²</strong></div>'
                    +   '<div class="result-tile"><small>Beispiel: ' + panState.sampleQty + ' g werden zu</small><strong class="tabular">' + convertedSample + ' g</strong></div>'
                    + '</div>'
                    + '<div style="margin-top:12px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;">'
                    +   '<label for="hlp-pan-sample" style="font-size:0.86rem;font-weight:600;">Schnelltest-Menge (g/ml):</label>'
                    +   '<input type="number" id="hlp-pan-sample" class="input" style="width:110px;" value="' + panState.sampleQty + '">'
                    + '</div>'
                    + (res.hint ? '<div class="alert-box alert-honey" style="margin-top:12px;"><span>💡</span><span>' + esc(res.hint) + '</span></div>' : '');

                var sInp = main.querySelector('#hlp-pan-sample');
                if (sInp) {
                    sInp.addEventListener('input', function () {
                        panState.sampleQty = Number(sInp.value) || 0;
                        updatePanResult();
                    });
                }
            };

            main.querySelector('#hlp-pan-a-type').addEventListener('change', function (e) {
                panState.a.type = e.target.value;
                renderDims('a');
                updatePanResult();
            });
            main.querySelector('#hlp-pan-b-type').addEventListener('change', function (e) {
                panState.b.type = e.target.value;
                renderDims('b');
                updatePanResult();
            });
            renderDims('a');
            renderDims('b');
            updatePanResult();
        }
    }

    function activeTabIs(id) {
        return activeHelperTab === id;
    }

    /* ============================================================
       WIRING: SETTINGS & BACKUPS
       ============================================================ */

    function wireSettingsView(main) {
        main.querySelectorAll('[data-set-theme]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                state.settings.theme = btn.getAttribute('data-set-theme');
                applyTheme();
                persist(true);
                renderCurrentView();
            });
        });

        var rg = main.querySelector('#set-round-grams');
        if (rg) rg.addEventListener('change', function () { state.settings.roundGrams = rg.checked; persist(true); });

        var ts = main.querySelector('#set-timer-sound');
        if (ts) ts.addEventListener('change', function () {
            state.settings.timerSound = ts.checked;
            global.BackbuchTimer.setSoundEnabled(ts.checked);
            persist(true);
        });

        var pc = main.querySelector('#set-print-compact');
        if (pc) pc.addEventListener('change', function () { state.settings.printCompact = pc.checked; persist(true); });

        var chimeBtn = main.querySelector('#btn-test-chime');
        if (chimeBtn) chimeBtn.addEventListener('click', function () {
            global.BackbuchTimer.setSoundEnabled(true);
            global.BackbuchTimer.playTimerChime();
            global.BackbuchTimer.setSoundEnabled(state.settings.timerSound !== false);
        });

        var openFolderBtn = main.querySelector('#btn-open-data-folder');
        if (openFolderBtn) {
            openFolderBtn.addEventListener('click', function () {
                global.BackbuchApi.openDataFolder();
            });
        }

        var createBackupBtn = main.querySelector('#btn-create-backup');
        if (createBackupBtn) {
            createBackupBtn.addEventListener('click', async function () {
                await global.BackbuchApi.saveStateNow(state);
                var res = await global.BackbuchApi.createBackup(state);
                if (res && res.ok) {
                    toast('💾 Backup erstellt: ' + res.name);
                    var bList = await global.BackbuchApi.listBackups();
                    cachedBackups = (bList && bList.backups) || [];
                    renderCurrentView();
                } else {
                    toast('Backup konnte nicht erstellt werden.');
                }
            });
        }

        // Google Drive Sync configuration & 1-click migration
        var gdriveForm = main.querySelector('#gdrive-config-form');
        if (gdriveForm && global.BackbuchGDrive) {
            gdriveForm.addEventListener('submit', async function (e) {
                e.preventDefault();
                var cid = main.querySelector('#set-gdrive-client-id').value.trim();
                var emailHintEl = main.querySelector('#set-gdrive-email-hint');
                var emailHint = emailHintEl ? emailHintEl.value.trim() : '';
                if (!cid) {
                    toast('Bitte zuerst deine Google OAuth Client-ID eintragen.');
                    return;
                }
                var btn = main.querySelector('#btn-gdrive-connect');
                if (btn) btn.disabled = true;
                try {
                    await global.BackbuchGDrive.connectInteractive(cid, emailHint);
                    toast('☁️ Mit Google Drive verbunden! Lade Rezepte …');
                    state = await global.BackbuchApi.loadState();
                    applyTheme();
                    updateSidebarBadges();
                    updateDriveAuthBanner();
                    renderCurrentView();
                } catch (err) {
                    toast('Google-Anmeldung: ' + err.message);
                    if (btn) btn.disabled = false;
                }
            });
        }

        var gSyncBtn = main.querySelector('#btn-gdrive-sync-now');
        if (gSyncBtn) {
            gSyncBtn.addEventListener('click', async function () {
                await triggerManualSync();
                renderCurrentView();
            });
        }

        var gMigrateBtn = main.querySelector('#btn-gdrive-migrate');
        if (gMigrateBtn && global.BackbuchGDrive) {
            gMigrateBtn.addEventListener('click', async function () {
                if (!window.confirm('Alle lokalen Rezepte & Fotos aus diesem PC-Ordner jetzt nach Google Drive (MeinBackbuch/) übertragen? (Bestehende Cloud-Rezepte werden dabei automatisch zusammengeführt.)')) return;
                var box = main.querySelector('#gdrive-progress-box');
                if (box) {
                    box.classList.remove('hidden');
                    box.textContent = 'Starte Übertragung nach Google Drive …';
                }
                gMigrateBtn.disabled = true;
                try {
                    // Load fresh local state from Backbuch.exe so local images & edits are complete
                    var localRes = await fetch('/api/state', { cache: 'no-store' });
                    var localData = localRes.ok ? await localRes.json() : state;
                    var sourceState = (localData && localData.initialized && Array.isArray(localData.recipes)) ? localData : state;
                    var res = await global.BackbuchGDrive.migrateLocalStateToDrive(sourceState, function (msg) {
                        if (box) box.textContent = '📤 ' + msg;
                    });
                    if (res && res.ok) {
                        state = global.BackbuchApi.normalizeState(res.state);
                        updateSidebarBadges();
                        toast('🎉 Umzug fertig! ' + res.migratedImages + ' Fotos nach Google Drive übertragen.');
                        renderCurrentView();
                    }
                } catch (err) {
                    toast('Migration fehlgeschlagen: ' + err.message);
                    gMigrateBtn.disabled = false;
                }
            });
        }

        var gDisconnBtn = main.querySelector('#btn-gdrive-disconnect');
        if (gDisconnBtn && global.BackbuchGDrive) {
            gDisconnBtn.addEventListener('click', async function () {
                if (!window.confirm('Google-Drive-Verbindung trennen und zurück zum lokalen Speicher wechseln? (Deine Daten in Google Drive bleiben unberührt.)')) return;
                global.BackbuchGDrive.disconnect();
                state = await global.BackbuchApi.loadState();
                applyTheme();
                updateSidebarBadges();
                updateDriveAuthBanner();
                toast('Verbindung getrennt – Lokal-Modus aktiv.');
                renderCurrentView();
            });
        }

        main.querySelectorAll('[data-restore-backup]').forEach(function (btn) {
            btn.addEventListener('click', async function () {
                var name = btn.getAttribute('data-restore-backup');
                if (!window.confirm('Sicherung „' + name + '“ wiederherstellen? Dein aktueller Stand wird vorher automatisch zusätzlich gesichert.')) return;
                var res = await global.BackbuchApi.restoreBackup(name);
                if (res && res.ok) {
                    state = await global.BackbuchApi.loadState();
                    applyTheme();
                    updateSidebarBadges();
                    toast('✓ Backup wiederhergestellt!');
                    renderCurrentView();
                } else {
                    toast('Wiederherstellung fehlgeschlagen.');
                }
            });
        });

        var exportBtn = main.querySelector('#btn-export-json');
        if (exportBtn) {
            exportBtn.addEventListener('click', function () {
                var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json;charset=utf-8' });
                var url = URL.createObjectURL(blob);
                var a = document.createElement('a');
                a.href = url;
                a.download = 'mein-backbuch-export-' + new Date().toISOString().slice(0, 10) + '.json';
                a.click();
                URL.revokeObjectURL(url);
                toast('⬇️ Export-Datei heruntergeladen!');
            });
        }

        var importInp = main.querySelector('#input-import-json');
        if (importInp) {
            importInp.addEventListener('change', function () {
                var file = importInp.files && importInp.files[0];
                if (!file) return;
                var reader = new FileReader();
                reader.onload = async function () {
                    try {
                        var parsed = JSON.parse(reader.result);
                        if (!parsed || !Array.isArray(parsed.recipes)) {
                            throw new Error('Ungültige Backbuch-Datei');
                        }
                        if (!window.confirm('Datei enthält ' + parsed.recipes.length + ' Rezepte. Möchtest du deinen aktuellen Stand damit ersetzen?')) return;
                        if (global.BackbuchApi.isServerAvailable()) {
                            await global.BackbuchApi.createBackup();
                        }
                        state = parsed;
                        await global.BackbuchApi.saveStateNow(state);
                        applyTheme();
                        updateSidebarBadges();
                        toast('✓ ' + state.recipes.length + ' Rezepte importiert!');
                        navigate('recipes');
                    } catch (e) {
                        toast('Import fehlgeschlagen: ' + e.message);
                    }
                };
                reader.readAsText(file, 'utf-8');
            });
        }

        var detailsDrive = main.querySelector('#details-gdrive');
        if (detailsDrive) {
            detailsDrive.addEventListener('toggle', function () {
                settingsUi.driveOpen = detailsDrive.open;
            });
        }
        var detailsGemini = main.querySelector('#details-gemini');
        if (detailsGemini) {
            detailsGemini.addEventListener('toggle', function () {
                settingsUi.geminiOpen = detailsGemini.open;
            });
        }

        var modelSel = main.querySelector('#set-gemini-model');
        var customWrap = main.querySelector('#set-gemini-model-custom-wrap');
        var customInp = main.querySelector('#set-gemini-model-custom');
        if (modelSel && customWrap) {
            modelSel.addEventListener('change', function () {
                var isCustom = modelSel.value === '__custom__';
                settingsUi.forceCustomModel = isCustom;
                customWrap.classList.toggle('hidden', !isCustom);
                if (isCustom && customInp) customInp.focus();
            });
        }

        var fetchModelsBtn = main.querySelector('#btn-fetch-gemini-models');
        if (fetchModelsBtn) {
            fetchModelsBtn.addEventListener('click', async function () {
                var keyInputEl = main.querySelector('#set-gemini-key');
                var typedKey = keyInputEl ? keyInputEl.value.trim() : '';
                settingsUi.geminiOpen = true;
                fetchModelsBtn.disabled = true;
                fetchModelsBtn.textContent = '⏳ Lade Modelle …';
                try {
                    var res = await global.BackbuchApi.listGeminiModels(typedKey);
                    if (res && res.ok && res.models && res.models.length) {
                        settingsUi.geminiModels = res.models;
                        settingsUi.geminiModelsFetchedAt = res.fetchedAt || '';
                        settingsUi.forceCustomModel = false;
                        toast('✓ ' + res.models.length + ' aktuelle Gemini-Modelle von Google geladen!');
                        renderCurrentView();
                    } else {
                        toast((res && res.error) || 'Modelle konnten nicht geladen werden.');
                        fetchModelsBtn.disabled = false;
                        fetchModelsBtn.textContent = '🔄 Modelle live laden';
                    }
                } catch (err) {
                    toast('Fehler beim Laden der Modelle: ' + err.message);
                    fetchModelsBtn.disabled = false;
                    fetchModelsBtn.textContent = '🔄 Modelle live laden';
                }
            });
        }

        var geminiForm = main.querySelector('#gemini-config-form');
        if (geminiForm) {
            geminiForm.addEventListener('submit', async function (e) {
                e.preventDefault();
                settingsUi.geminiOpen = true;
                var keyVal = main.querySelector('#set-gemini-key').value.trim();
                var selVal = main.querySelector('#set-gemini-model').value;
                var modelVal = selVal === '__custom__'
                    ? (customInp ? customInp.value.trim() : '')
                    : selVal;
                if (!modelVal) {
                    toast('Bitte einen gültigen Modellnamen auswählen oder eingeben (z. B. gemini-2.5-flash).');
                    return;
                }
                var res = await global.BackbuchApi.saveGeminiConfig({ apiKey: keyVal, model: modelVal });
                if (res && res.ok) {
                    cachedGeminiConfig = res;
                    toast('✓ Gemini-API-Einstellungen gespeichert!');
                    if (keyVal) {
                        global.BackbuchApi.listGeminiModels(keyVal).then(function (mRes) {
                            if (mRes && mRes.ok && mRes.models && mRes.models.length) {
                                settingsUi.geminiModels = mRes.models;
                                settingsUi.geminiModelsFetchedAt = mRes.fetchedAt || '';
                                if (currentView === 'settings') renderCurrentView();
                            }
                        }).catch(function () { });
                    }
                    renderCurrentView();
                } else {
                    toast('Fehler: ' + ((res && res.error) || 'Konnte nicht gespeichert werden'));
                }
            });
        }

        var clearKeyBtn = main.querySelector('#btn-clear-gemini-key');
        if (clearKeyBtn) {
            clearKeyBtn.addEventListener('click', async function () {
                if (!window.confirm('Gespeicherten Gemini-API-Schlüssel wirklich entfernen?')) return;
                settingsUi.geminiOpen = true;
                var res = await global.BackbuchApi.saveGeminiConfig({ clearKey: true });
                if (res && res.ok) {
                    cachedGeminiConfig = res;
                    toast('Gemini-API-Schlüssel entfernt.');
                    renderCurrentView();
                }
            });
        }
    }

    /* ============================================================
       MODALS: QUICK BAKED, LIGHTBOX, 4-TAB IMPORT HUB & TIMER
       ============================================================ */

    function openModal(title, bodyHtml, opts) {
        opts = opts || {};
        var backdrop = document.getElementById('modal-backdrop');
        var wasHidden = backdrop.classList.contains('hidden');
        var card = document.getElementById('modal-card');
        card.className = 'modal-card' + (opts.wide ? ' modal-wide' : '');
        card.innerHTML = ''
            + '<div class="modal-header">'
            +   '<h3>' + esc(title) + '</h3>'
            +   '<button type="button" class="btn btn-ghost btn-sm" id="modal-close-btn">✕</button>'
            + '</div>'
            + bodyHtml;
        backdrop.classList.remove('hidden');
        if (wasHidden) {
            pushOverlayHistory('modal');
        }
        updateScrollTopButton();
        card.querySelector('#modal-close-btn').addEventListener('click', function () { closeModal(); });
    }

    function closeModal(opts) {
        opts = opts || {};
        var backdrop = document.getElementById('modal-backdrop');
        if (backdrop.classList.contains('hidden')) return;
        backdrop.classList.add('hidden');
        markOverlayClosed('modal', Boolean(opts.fromPopState));
        updateScrollTopButton();
    }

    async function openScanLightbox(imgUrl, title) {
        var resolved = imgUrl;
        if (global.BackbuchGDrive && global.BackbuchGDrive.isDriveRef(imgUrl)) {
            resolved = await global.BackbuchGDrive.resolveDriveImageUrl(imgUrl);
        }
        openModal('✍️ Original-Handschrift: ' + (title || ''), ''
            + '<img class="lightbox-img" src="' + esc(resolved) + '" alt="Original-Handschrift">'
            + '<div style="display:flex;justify-content:flex-end;margin-top:12px;">'
            +   '<button type="button" class="btn btn-outline" id="btn-lb-close">Schließen</button>'
            + '</div>', { wide: true });
        document.getElementById('btn-lb-close').addEventListener('click', closeModal);
    }

    function openQuickBakedModal(preselectedRecipeId) {
        var todayIso = new Date().toISOString().slice(0, 10);
        var yesterdayIso = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
        var selectedRec = preselectedRecipeId ? findRecipe(preselectedRecipeId) : null;
        var recipesSorted = (state.recipes || []).slice().sort(function (a, b) { return a.title.localeCompare(b.title, 'de'); });

        if (!recipesSorted.length) {
            toast('Lege zuerst mindestens ein Rezept an.');
            return;
        }

        openModal(selectedRec ? ('✓ Gebacken: ' + selectedRec.title) : '📅 Rezept als gebacken eintragen', ''
            + '<form id="quick-baked-modal-form" style="display:flex;flex-direction:column;gap:14px;">'
            +   (selectedRec
                    ? '<input type="hidden" id="qb-recipe-id" value="' + esc(selectedRec.id) + '">'
                    : '<div class="field"><label for="qb-recipe-id">Welches Rezept hast du gebacken?</label><select id="qb-recipe-id" class="select">'
                        + recipesSorted.map(function (r) {
                            return '<option value="' + esc(r.id) + '">' + esc(r.title) + '</option>';
                        }).join('')
                        + '</select></div>')
            +   '<div class="field">'
            +     '<label>Wann?</label>'
            +     '<div class="chip-row" style="margin-bottom:6px;">'
            +       '<button type="button" class="chip chip-sage active" data-qb-date="' + todayIso + '">Heute</button>'
            +       '<button type="button" class="chip chip-sage" data-qb-date="' + yesterdayIso + '">Gestern</button>'
            +       '<button type="button" class="chip chip-sage" data-qb-date="custom">Anderes Datum (rückwirkend) …</button>'
            +     '</div>'
            +     '<input type="date" id="qb-date" class="input hidden" style="max-width:200px;" value="' + todayIso + '">'
            +   '</div>'
            +   '<div class="field">'
            +     '<label for="qb-note">Optionaler Hinweis / Kommentar</label>'
            +     '<input type="text" id="qb-note" class="input" placeholder="z. B. 5 Min. kürzer gebacken, für Omas Geburtstag … (kann leer bleiben)">'
            +   '</div>'
            +   '<div style="display:flex;justify-content:flex-end;gap:8px;">'
            +     '<button type="button" class="btn btn-outline" id="btn-qb-cancel">Abbrechen</button>'
            +     '<button type="submit" class="btn btn-sage">✓ Speichern</button>'
            +   '</div>'
            + '</form>');

        var dateInput = document.getElementById('qb-date');
        document.querySelectorAll('[data-qb-date]').forEach(function (chip) {
            chip.addEventListener('click', function () {
                document.querySelectorAll('[data-qb-date]').forEach(function (c) { c.classList.remove('active'); });
                chip.classList.add('active');
                var val = chip.getAttribute('data-qb-date');
                if (val === 'custom') {
                    dateInput.classList.remove('hidden');
                    dateInput.focus();
                } else {
                    dateInput.classList.add('hidden');
                    dateInput.value = val;
                }
            });
        });

        document.getElementById('btn-qb-cancel').addEventListener('click', closeModal);
        document.getElementById('quick-baked-modal-form').addEventListener('submit', function (e) {
            e.preventDefault();
            var recId = document.getElementById('qb-recipe-id').value;
            var rec = findRecipe(recId);
            if (!rec) return;
            var dt = dateInput.value || todayIso;
            var note = document.getElementById('qb-note').value.trim();
            addBakeLogEntry(rec, dt, note);
            persist(true);
            closeModal();
            toast('✓ „' + rec.title + '“ als gebacken eingetragen!');
            renderCurrentView();
        });
    }

    async function copyToClipboardWithFallback(text, successMsg) {
        try {
            await navigator.clipboard.writeText(text);
            toast(successMsg || '📋 In die Zwischenablage kopiert!');
        } catch (e) {
            var ta = document.createElement('textarea');
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand('copy'); toast(successMsg || '📋 Kopiert!'); } catch (e2) { }
            document.body.removeChild(ta);
        }
    }

    function openBatchImportPreview(recipes, warnings, sharedScanUrl) {
        if (!recipes || recipes.length === 0) return;

        if (recipes.length === 1) {
            var single = recipes[0];
            if (sharedScanUrl && !single.originalScan) single.originalScan = sharedScanUrl;
            closeModal();
            openNewRecipe(single);
            toast(warnings && warnings.length ? ('⚠️ ' + warnings[0]) : '✨ Rezept erkannt! Kurz prüfen & speichern.');
            return;
        }

        openModal('✨ ' + recipes.length + ' Rezepte erkannt – Mehrfach-Import', ''
            + '<p class="page-subtitle" style="margin-bottom:12px;">Wähle aus, welche der erkannten Rezepte direkt in dein Backbuch übernommen werden sollen:</p>'
            + (warnings && warnings.length ? '<div class="alert-box alert-honey" style="margin-bottom:12px;"><span>⚠️</span><span>' + esc(warnings.join(' ')) + '</span></div>' : '')
            + '<div style="margin-bottom:14px;">'
            + recipes.map(function (r, idx) {
                var ingCount = (r.ingredientGroups || []).reduce(function (s, g) { return s + (g.items || []).length; }, 0);
                var stepCount = (r.steps || []).length;
                return '<label class="batch-row" style="cursor:pointer;">'
                    + '<input type="checkbox" data-batch-idx="' + idx + '" checked style="width:19px;height:19px;margin-top:3px;accent-color:var(--sage);">'
                    + '<div style="flex:1;">'
                    +   '<strong>' + esc(r.title) + '</strong>'
                    +   (r.subtitle ? '<div style="font-size:0.84rem;color:var(--text-muted);">' + esc(r.subtitle) + '</div>' : '')
                    +   '<div style="font-size:0.78rem;color:var(--text-soft);margin-top:2px;">' + ingCount + ' Zutaten · ' + stepCount + ' Schritte · ' + esc(r.baseForm && r.baseForm.label || '') + '</div>'
                    + '</div>'
                    + '</label>';
            }).join('')
            + '</div>'
            + '<div style="display:flex;justify-content:flex-end;gap:8px;">'
            +   '<button type="button" class="btn btn-outline" id="btn-batch-cancel">Abbrechen</button>'
            +   '<button type="button" class="btn btn-primary" id="btn-batch-commit">✓ Ausgewählte Rezepte importieren</button>'
            + '</div>', { wide: true });

        document.getElementById('btn-batch-cancel').addEventListener('click', closeModal);
        document.getElementById('btn-batch-commit').addEventListener('click', function () {
            var chosen = [];
            document.querySelectorAll('[data-batch-idx]').forEach(function (chk) {
                if (chk.checked) {
                    var r = recipes[Number(chk.getAttribute('data-batch-idx'))];
                    if (sharedScanUrl && !r.originalScan) r.originalScan = sharedScanUrl;
                    chosen.push(r);
                }
            });
            if (!chosen.length) {
                toast('Bitte mindestens ein Rezept auswählen.');
                return;
            }
            for (var i = chosen.length - 1; i >= 0; i--) {
                state.recipes.unshift(chosen[i]);
            }
            persist(true);
            closeModal();
            toast('🎉 ' + chosen.length + ' Rezepte erfolgreich importiert!');
            navigate('recipes');
        });
    }

    function openQuickImportModal(initialTab) {
        var hubState = {
            tab: (typeof initialTab === 'string' && initialTab) ? initialTab : 'ai', // ai | reel | handwriting | text
            reelUrl: '',
            reelCaption: '',
            reelNotice: '',
            aiJsonText: '',
            aiPreviewPrompt: '',
            handwritingImages: [], // [{ name, dataUrl, file }]
            keepScanAsOriginal: true,
            busy: false
        };

        // Refresh Gemini config in background
        global.BackbuchApi.getGeminiConfig().then(function (cfg) {
            if (cfg && cfg.ok) {
                var changed = cachedGeminiConfig.configured !== cfg.configured;
                cachedGeminiConfig = cfg;
                if (changed && !document.getElementById('modal-backdrop').classList.contains('hidden')) {
                    renderHub();
                }
            }
        }).catch(function () { });

        function renderHub() {
            var tabs = [
                { id: 'ai', label: '🤖 KI / Gemini-Import' },
                { id: 'reel', label: '📱 Instagram Reel / Link' },
                { id: 'handwriting', label: '✍️ Handschrift-Foto' },
                { id: 'text', label: '📋 Freier Text' }
            ];

            var tabBar = '<div class="tab-bar" style="margin-bottom:14px;">'
                + tabs.map(function (t) {
                    return '<button type="button" class="tab-btn ' + (hubState.tab === t.id ? 'active' : '') + '" data-hub-tab="' + t.id + '">' + t.label + '</button>';
                }).join('')
                + '</div>';

            var body = '';

            if (hubState.tab === 'ai') {
                var prompts = global.BackbuchImporter.GEMINI_PROMPTS;
                body = ''
                    + '<p class="page-subtitle" style="margin-bottom:12px;">Perfekt für <strong>Gemini Web-Chat</strong>, einen eigenen <strong>Gemini Gem</strong> oder <strong>Gemini-Agenten</strong> (komplett kostenlos, auch für mehrere Rezepte auf einer Kochbuch-Doppelseite!):</p>'
                    + '<div class="prompt-cards">'
                    +   ['reel', 'handwriting', 'gem'].map(function (key) {
                            var p = prompts[key];
                            return '<div class="prompt-card">'
                                + '<strong style="font-size:0.9rem;">' + esc(p.title) + '</strong>'
                                + '<p>' + esc(p.subtitle) + '</p>'
                                + '<div style="display:flex;gap:6px;flex-wrap:wrap;">'
                                +   '<button type="button" class="btn btn-soft btn-sm" data-copy-prompt="' + key + '">📋 Prompt kopieren</button>'
                                +   '<button type="button" class="btn btn-ghost btn-sm" data-show-prompt="' + key + '">Ansehen</button>'
                                + '</div>'
                                + '</div>';
                        }).join('')
                    + '</div>'
                    + (hubState.aiPreviewPrompt
                            ? '<div class="card-subtle" style="margin-bottom:12px;">'
                                + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><strong>Prompt-Vorschau (Schema <code>backbuch-recipe-v1</code>)</strong><button type="button" class="btn btn-ghost btn-sm" id="btn-hide-prompt-preview">Ausblenden</button></div>'
                                + '<textarea class="textarea" rows="6" readonly style="font-family:Consolas,monospace;font-size:0.8rem;">' + esc(prompts[hubState.aiPreviewPrompt].text) + '</textarea>'
                                + '</div>'
                            : '')
                    + '<div class="field" style="margin-bottom:10px;">'
                    +   '<label for="hub-ai-json">Antwort aus Gemini hier einfügen (JSON oder kompletter Codeblock – unterstützt 1 oder viele Rezepte!)</label>'
                    +   '<textarea id="hub-ai-json" class="textarea" rows="8" style="font-family:Consolas,monospace;font-size:0.84rem;" placeholder="```json\n{ &quot;schemaVersion&quot;: &quot;backbuch-recipe-v1&quot;, &quot;recipes&quot;: [ ... ] }\n```">' + esc(hubState.aiJsonText) + '</textarea>'
                    + '</div>'
                    + '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">'
                    +   '<label class="btn btn-outline btn-sm" style="cursor:pointer;">📂 .json-Datei laden<input type="file" id="hub-ai-file" accept=".json,application/json,text/plain" class="hidden"></label>'
                    +   '<div style="display:flex;gap:8px;">'
                    +     '<button type="button" class="btn btn-outline" id="hub-cancel">Abbrechen</button>'
                    +     '<button type="button" class="btn btn-primary" id="hub-ai-run">✨ Rezept(e) importieren</button>'
                    +   '</div>'
                    + '</div>';
            } else if (hubState.tab === 'reel') {
                body = ''
                    + '<p class="page-subtitle" style="margin-bottom:12px;">Füge einen <strong>Instagram-Reel-Link</strong> oder eine <strong>Rezept-Website</strong> ein (z. B. Chefkoch, Backblogs). Der Original-Link wird automatisch anklickbar beim Rezept gespeichert.</p>'
                    + '<div style="display:flex;gap:8px;margin-bottom:12px;">'
                    +   '<input type="url" id="hub-reel-url" class="input" placeholder="https://www.instagram.com/reel/… oder Rezept-Website" value="' + esc(hubState.reelUrl) + '">'
                    +   '<button type="button" class="btn btn-primary" id="hub-reel-fetch" ' + (hubState.busy ? 'disabled' : '') + '>' + (hubState.busy ? 'Lade …' : '🌐 Link abrufen') + '</button>'
                    + '</div>'
                    + (hubState.reelNotice ? '<div class="alert-box alert-honey" style="margin-bottom:12px;"><span>💡</span><span>' + esc(hubState.reelNotice) + '</span></div>' : '')
                    + '<div class="field" style="margin-bottom:12px;">'
                    +   '<label for="hub-reel-caption">Oder Instagram-Beschreibung (Caption) direkt einfügen (Emojis &amp; #Hashtags werden automatisch sauber verarbeitet)</label>'
                    +   '<textarea id="hub-reel-caption" class="textarea" rows="7" placeholder="🧈 200 g Butter\n🥚 3 Eier\n…\n#backen #apfelkuchen">' + esc(hubState.reelCaption) + '</textarea>'
                    + '</div>'
                    + '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">'
                    +   '<button type="button" class="btn btn-soft btn-sm" id="hub-reel-copy-gemini">🤖 Rezept nur im Video? Gemini-Reel-Prompt kopieren</button>'
                    +   '<div style="display:flex;gap:8px;">'
                    +     '<button type="button" class="btn btn-outline" id="hub-cancel">Abbrechen</button>'
                    +     '<button type="button" class="btn btn-primary" id="hub-reel-parse-caption">✨ Caption auswerten</button>'
                    +   '</div>'
                    + '</div>';
            } else if (hubState.tab === 'handwriting') {
                var apiReady = Boolean(cachedGeminiConfig && cachedGeminiConfig.configured);
                body = ''
                    + '<p class="page-subtitle" style="margin-bottom:12px;">Digitalisiere Rezepte aus deinem <strong>handgeschriebenen Kochbuch</strong> – wahlweise direkt in der App per Gemini-API oder komplett kostenlos über den Gemini Web-Chat / deinen Gem.</p>'
                    + '<label class="photo-dropzone" id="hub-hw-dropzone" style="display:block;margin-bottom:10px;">'
                    +   '<input type="file" id="hub-hw-files" accept="image/*" multiple class="hidden">'
                    +   '<div style="font-size:1.5rem;margin-bottom:3px;">✍️📷</div>'
                    +   '<strong>Foto(s) deiner handgeschriebenen Rezeptseite hierher ziehen oder auswählen (1–4 Fotos)</strong>'
                    +   '<p style="font-size:0.82rem;color:var(--text-muted);margin-top:4px;">Auch ganze Doppelseiten mit mehreren Rezepten möglich!</p>'
                    + '</label>'
                    + (hubState.handwritingImages.length
                            ? '<div class="scan-thumbs">' + hubState.handwritingImages.map(function (im, i) {
                                return '<div class="scan-thumb-item"><img src="' + esc(im.dataUrl) + '" alt=""><button type="button" class="scan-thumb-del" data-hw-del="' + i + '" title="Entfernen">✕</button></div>';
                            }).join('') + '</div>'
                            : '')
                    + '<label class="ingredient-row" style="padding:8px 0;margin-top:4px;">'
                    +   '<input type="checkbox" id="hub-hw-keep-scan" ' + (hubState.keepScanAsOriginal ? 'checked' : '') + '>'
                    +   '<span><strong>Erstes Foto als Original-Handschrift am Rezept speichern</strong><span class="ing-note">So bleibt Omas Handschrift als Erinnerung jederzeit groß ansehbar beim Rezept.</span></span>'
                    + '</label>'
                    + '<div class="card-subtle" style="margin:10px 0 12px;display:flex;flex-direction:column;gap:10px;">'
                    +   (apiReady
                            ? '<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">'
                                + '<div><strong>🚀 Direkt-Erkennung aktiv (' + esc(cachedGeminiConfig.model) + ')</strong><div style="font-size:0.82rem;color:var(--text-muted);">Liest die ausgewählten Fotos direkt aus und öffnet das erkannte Rezept.</div></div>'
                                + '<button type="button" class="btn btn-primary" id="hub-hw-direct-extract" ' + (hubState.busy || !hubState.handwritingImages.length ? 'disabled' : '') + '>' + (hubState.busy ? '⏳ Gemini liest Handschrift …' : '✨ Jetzt direkt auslesen') + '</button>'
                                + '</div>'
                            : '<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">'
                                + '<div><strong>Kostenlos über Gemini Web-Chat / Gem:</strong><div style="font-size:0.82rem;color:var(--text-muted);">1. Prompt kopieren → 2. Foto + Prompt an Gemini senden → 3. JSON-Antwort unten einfügen (oder optional API-Key in den Einstellungen hinterlegen).</div></div>'
                                + '<button type="button" class="btn btn-soft btn-sm" id="hub-hw-copy-prompt">📋 Handschrift-Prompt kopieren</button>'
                                + '</div>')
                    + '</div>'
                    + '<div class="field" style="margin-bottom:10px;">'
                    +   '<label for="hub-hw-json">Gemini-JSON-Antwort einfügen (falls du den kostenlosen Web-Chat nutzt)</label>'
                    +   '<textarea id="hub-hw-json" class="textarea" rows="5" style="font-family:Consolas,monospace;font-size:0.83rem;" placeholder="JSON aus Gemini Web-Chat hier einfügen …">' + esc(hubState.aiJsonText) + '</textarea>'
                    + '</div>'
                    + '<div style="display:flex;justify-content:flex-end;gap:8px;">'
                    +   '<button type="button" class="btn btn-outline" id="hub-cancel">Abbrechen</button>'
                    +   '<button type="button" class="btn btn-primary" id="hub-hw-import-json">✨ JSON übernehmen</button>'
                    + '</div>';
            } else {
                var sample = 'Saftiger Marmorkuchen (Springform Ø 26 cm)\n\nZutaten:\n250 g Butter\n200 g Zucker\n1 Pck. Vanillezucker\n4 Eier\n300 g Mehl\n1 Pck. Backpulver\n100 ml Milch\n3 EL Backkakao\n\nZubereitung:\n1. Backofen auf 180 °C Ober-/Unterhitze vorheizen.\n2. Butter, Zucker und Eier schaumig rühren.\n3. Mehl, Backpulver und Milch unterheben, die Hälfte mit Kakao verrühren und 50 Minuten backen.';
                body = ''
                    + '<p class="page-subtitle" style="margin-bottom:12px;">Kopiere ein beliebiges Rezept aus einer E-Mail, WhatsApp oder Website hier hinein. Zutaten, Mengen, Schritte, Backzeit und Ofentemperatur werden lokal &amp; offline erkannt.</p>'
                    + '<textarea id="quick-import-textarea" class="textarea" rows="10" placeholder="Rezepttext hier einfügen …"></textarea>'
                    + '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:12px;flex-wrap:wrap;">'
                    +   '<button type="button" class="btn btn-ghost btn-sm" id="btn-fill-sample-import">Beispieltext einfügen</button>'
                    +   '<div style="display:flex;gap:8px;">'
                    +     '<button type="button" class="btn btn-outline" id="hub-cancel">Abbrechen</button>'
                    +     '<button type="button" class="btn btn-primary" id="btn-run-import">✨ Erkennen &amp; in Editor öffnen</button>'
                    +   '</div>'
                    + '</div>';
                hubState._textSample = sample;
            }

            openModal('✨ Rezept importieren', tabBar + body, { wide: true });

            // Wire tabs
            document.querySelectorAll('[data-hub-tab]').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    captureCurrentHubInputs();
                    hubState.tab = btn.getAttribute('data-hub-tab');
                    renderHub();
                });
            });

            var cancelBtn = document.getElementById('hub-cancel');
            if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

            if (hubState.tab === 'ai') {
                document.querySelectorAll('[data-copy-prompt]').forEach(function (btn) {
                    btn.addEventListener('click', function () {
                        var key = btn.getAttribute('data-copy-prompt');
                        copyToClipboardWithFallback(global.BackbuchImporter.GEMINI_PROMPTS[key].text, '📋 Prompt kopiert! Jetzt in Gemini einfügen.');
                    });
                });
                document.querySelectorAll('[data-show-prompt]').forEach(function (btn) {
                    btn.addEventListener('click', function () {
                        captureCurrentHubInputs();
                        var key = btn.getAttribute('data-show-prompt');
                        hubState.aiPreviewPrompt = hubState.aiPreviewPrompt === key ? '' : key;
                        renderHub();
                    });
                });
                var hidePreview = document.getElementById('btn-hide-prompt-preview');
                if (hidePreview) hidePreview.addEventListener('click', function () { captureCurrentHubInputs(); hubState.aiPreviewPrompt = ''; renderHub(); });

                var aiFile = document.getElementById('hub-ai-file');
                if (aiFile) {
                    aiFile.addEventListener('change', function () {
                        var f = aiFile.files && aiFile.files[0];
                        if (!f) return;
                        var r = new FileReader();
                        r.onload = function () {
                            hubState.aiJsonText = String(r.result || '');
                            renderHub();
                            toast('📂 Datei geladen – klicke auf „Rezept(e) importieren“!');
                        };
                        r.readAsText(f, 'utf-8');
                    });
                }

                document.getElementById('hub-ai-run').addEventListener('click', function () {
                    captureCurrentHubInputs();
                    var res = global.BackbuchImporter.normalizeImportedRecipes(hubState.aiJsonText, { sourceUrl: hubState.reelUrl });
                    if (!res.ok) {
                        toast(res.error);
                        return;
                    }
                    openBatchImportPreview(res.recipes, res.warnings, '');
                });
            }

            if (hubState.tab === 'reel') {
                document.getElementById('hub-reel-fetch').addEventListener('click', async function () {
                    captureCurrentHubInputs();
                    if (!hubState.reelUrl) {
                        toast('Bitte zuerst eine Web-Adresse oder Instagram-Reel-URL einfügen.');
                        return;
                    }
                    hubState.busy = true;
                    hubState.reelNotice = '';
                    renderHub();

                    try {
                        var res = await global.BackbuchApi.fetchUrl(hubState.reelUrl);
                        hubState.busy = false;
                        if (!res || !res.ok) {
                            hubState.reelNotice = (res && res.error ? res.error + ' ' : '') + 'Tipp: Kopiere einfach die Beschreibung (Caption) unten hinein – oder nutze den Gemini-Reel-Prompt für gesprochene Video-Rezepte!';
                            renderHub();
                            return;
                        }

                        // 1. Schema.org Recipe JSON-LD (best for baking websites & blogs!)
                        var schemaHit = global.BackbuchImporter.parseSchemaOrgRecipe(res.jsonLdBlocks, res);
                        if (schemaHit && schemaHit.recipe) {
                            if (schemaHit.imageUrl) {
                                try {
                                    var imgUp = await global.BackbuchApi.importImageFromUrl(schemaHit.imageUrl, schemaHit.recipe.title);
                                    if (imgUp && imgUp.ok && imgUp.url) schemaHit.recipe.image = imgUp.url;
                                } catch (eImg) { }
                            }
                            closeModal();
                            openNewRecipe(schemaHit.recipe);
                            toast('🌐 Rezept direkt von der Website importiert!');
                            return;
                        }

                        // 2. Instagram public caption
                        if (res.ogDescription && !res.loginWallDetected) {
                            hubState.reelCaption = res.ogDescription;
                            var parsedCap = global.BackbuchImporter.parseInstagramCaption(res.ogDescription, res.finalUrl || hubState.reelUrl, res.ogTitle);
                            if (parsedCap && parsedCap.ingredientGroups && parsedCap.ingredientGroups[0] && parsedCap.ingredientGroups[0].items.length >= 2) {
                                if (res.ogImage) {
                                    try {
                                        var igImg = await global.BackbuchApi.importImageFromUrl(res.ogImage, parsedCap.title);
                                        if (igImg && igImg.ok && igImg.url) parsedCap.image = igImg.url;
                                    } catch (eIg) { }
                                }
                                closeModal();
                                openNewRecipe(parsedCap);
                                toast('📱 Instagram-Rezept aus Beschreibung übernommen!');
                                return;
                            }
                            hubState.reelNotice = 'Beschreibung geladen, aber Zutaten waren darin nicht vollständig erkennbar (oft stehen sie direkt im Video). Prüfe die Caption unten oder kopiere den Gemini-Reel-Prompt!';
                            renderHub();
                            return;
                        }

                        hubState.reelNotice = res.isInstagram
                            ? 'Instagram hat den direkten Abruf blockiert (Login-Wand) oder das Rezept ist nur im Video sichtbar. Kopiere einfach die Caption unten hinein oder nutze den kostenlosen Gemini-Reel-Prompt!'
                            : 'Auf dieser Seite wurde kein strukturiertes Rezept gefunden. Kopiere einfach den Rezepttext in den Tab „Freier Text“ oder nutze den KI-Import.';
                        renderHub();
                    } catch (err) {
                        hubState.busy = false;
                        hubState.reelNotice = 'Abruf fehlgeschlagen: ' + err.message;
                        renderHub();
                    }
                });

                document.getElementById('hub-reel-copy-gemini').addEventListener('click', function () {
                    captureCurrentHubInputs();
                    var promptTxt = global.BackbuchImporter.GEMINI_PROMPTS.reel.text;
                    if (hubState.reelUrl) promptTxt += '\n\nReel-Link: ' + hubState.reelUrl;
                    copyToClipboardWithFallback(promptTxt, '📋 Gemini-Reel-Prompt kopiert! Antwort dann im Tab „KI / Gemini-Import“ einfügen.');
                });

                document.getElementById('hub-reel-parse-caption').addEventListener('click', function () {
                    captureCurrentHubInputs();
                    var parsed = global.BackbuchImporter.parseInstagramCaption(hubState.reelCaption, hubState.reelUrl, '');
                    if (!parsed) {
                        toast('Bitte zuerst die Reel-Beschreibung einfügen.');
                        return;
                    }
                    closeModal();
                    openNewRecipe(parsed);
                    toast('📱 Caption ausgewertet! Kurz prüfen & speichern.');
                });
            }

            if (hubState.tab === 'handwriting') {
                var addHwFiles = async function (fileList) {
                    captureCurrentHubInputs();
                    var arr = Array.prototype.slice.call(fileList || []);
                    for (var i = 0; i < arr.length && hubState.handwritingImages.length < 4; i++) {
                        try {
                            var dataUrl = await global.BackbuchApi.compressImageFile(arr[i], 1600, 0.86);
                            hubState.handwritingImages.push({ name: arr[i].name, dataUrl: dataUrl, file: arr[i] });
                        } catch (e) { }
                    }
                    renderHub();
                };

                var hwInput = document.getElementById('hub-hw-files');
                if (hwInput) hwInput.addEventListener('change', function () { addHwFiles(hwInput.files); });

                var hwDrop = document.getElementById('hub-hw-dropzone');
                if (hwDrop) {
                    hwDrop.addEventListener('dragover', function (e) { e.preventDefault(); hwDrop.classList.add('dragover'); });
                    hwDrop.addEventListener('dragleave', function () { hwDrop.classList.remove('dragover'); });
                    hwDrop.addEventListener('drop', function (e) { e.preventDefault(); hwDrop.classList.remove('dragover'); addHwFiles(e.dataTransfer.files); });
                }

                document.querySelectorAll('[data-hw-del]').forEach(function (btn) {
                    btn.addEventListener('click', function () {
                        captureCurrentHubInputs();
                        hubState.handwritingImages.splice(Number(btn.getAttribute('data-hw-del')), 1);
                        renderHub();
                    });
                });

                var hwCopy = document.getElementById('hub-hw-copy-prompt');
                if (hwCopy) {
                    hwCopy.addEventListener('click', function () {
                        copyToClipboardWithFallback(global.BackbuchImporter.GEMINI_PROMPTS.handwriting.text, '📋 Handschrift-Prompt kopiert! Jetzt mit Foto an Gemini schicken.');
                    });
                }

                var uploadOriginalScanIfWanted = async function () {
                    if (!hubState.keepScanAsOriginal || !hubState.handwritingImages.length) return '';
                    try {
                        var first = hubState.handwritingImages[0];
                        if (first.file) {
                            var up = await global.BackbuchApi.uploadImage(first.file, 'handschrift-original');
                            return (up && up.url) || '';
                        }
                    } catch (e) { }
                    return '';
                };

                var directBtn = document.getElementById('hub-hw-direct-extract');
                if (directBtn) {
                    directBtn.addEventListener('click', async function () {
                        captureCurrentHubInputs();
                        if (!hubState.handwritingImages.length) return;
                        hubState.busy = true;
                        renderHub();
                        try {
                            var apiRes = await global.BackbuchApi.extractWithGemini({
                                prompt: global.BackbuchImporter.GEMINI_PROMPTS.handwriting.text,
                                images: hubState.handwritingImages.map(function (im) { return { dataUrl: im.dataUrl }; })
                            });
                            hubState.busy = false;
                            if (!apiRes || !apiRes.ok) {
                                toast((apiRes && apiRes.error) || 'Gemini-Erkennung fehlgeschlagen.');
                                renderHub();
                                return;
                            }
                            var parsed = global.BackbuchImporter.normalizeImportedRecipes(apiRes.rawText, { source: 'Handgeschriebenes Kochbuch' });
                            if (!parsed.ok) {
                                hubState.aiJsonText = apiRes.rawText;
                                toast(parsed.error);
                                renderHub();
                                return;
                            }
                            var scanUrl = await uploadOriginalScanIfWanted();
                            openBatchImportPreview(parsed.recipes, parsed.warnings, scanUrl);
                        } catch (err) {
                            hubState.busy = false;
                            toast('Fehler bei Gemini-Anfrage: ' + err.message);
                            renderHub();
                        }
                    });
                }

                document.getElementById('hub-hw-import-json').addEventListener('click', async function () {
                    captureCurrentHubInputs();
                    var parsed = global.BackbuchImporter.normalizeImportedRecipes(hubState.aiJsonText, { source: 'Handgeschriebenes Kochbuch' });
                    if (!parsed.ok) {
                        toast(parsed.error);
                        return;
                    }
                    var scanUrl = await uploadOriginalScanIfWanted();
                    openBatchImportPreview(parsed.recipes, parsed.warnings, scanUrl);
                });
            }

            if (hubState.tab === 'text') {
                var ta = document.getElementById('quick-import-textarea');
                if (ta) ta.focus();
                document.getElementById('btn-fill-sample-import').addEventListener('click', function () {
                    ta.value = hubState._textSample;
                });
                document.getElementById('btn-run-import').addEventListener('click', function () {
                    var parsed = global.BackbuchParser.parseRecipeText(ta.value);
                    if (!parsed) {
                        toast('Bitte zuerst einen Rezepttext einfügen.');
                        return;
                    }
                    closeModal();
                    openNewRecipe(parsed);
                    toast('✨ Rezept erkannt! Prüfe kurz die Felder und klicke auf Speichern.');
                });
            }
        }

        function captureCurrentHubInputs() {
            var aiEl = document.getElementById('hub-ai-json') || document.getElementById('hub-hw-json');
            if (aiEl) hubState.aiJsonText = aiEl.value;
            var uEl = document.getElementById('hub-reel-url');
            if (uEl) hubState.reelUrl = uEl.value.trim();
            var cEl = document.getElementById('hub-reel-caption');
            if (cEl) hubState.reelCaption = cEl.value;
            var kEl = document.getElementById('hub-hw-keep-scan');
            if (kEl) hubState.keepScanAsOriginal = kEl.checked;
        }

        renderHub();
    }

    function openTimerModal(defaultLabel) {
        openModal('⏱️ Neuen Back-Timer starten', ''
            + '<div class="field" style="margin-bottom:12px;"><label for="tmr-label">Bezeichnung</label><input type="text" id="tmr-label" class="input" value="' + esc(defaultLabel || 'Backofen / Gehzeit') + '"></div>'
            + '<div class="chip-row" style="margin-bottom:14px;">'
            +   [5, 10, 15, 25, 35, 45, 60].map(function (m) {
                    return '<button type="button" class="chip" data-quick-min="' + m + '">' + m + ' Min.</button>';
                }).join('')
            + '</div>'
            + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px;">'
            +   '<div class="field"><label for="tmr-min">Minuten</label><input type="number" id="tmr-min" class="input" min="0" max="600" value="15"></div>'
            +   '<div class="field"><label for="tmr-sec">Sekunden</label><input type="number" id="tmr-sec" class="input" min="0" max="59" value="0"></div>'
            + '</div>'
            + '<div style="display:flex;justify-content:flex-end;gap:8px;">'
            +   '<button type="button" class="btn btn-outline" id="btn-tmr-cancel">Abbrechen</button>'
            +   '<button type="button" class="btn btn-primary" id="btn-tmr-start">▶ Timer starten</button>'
            + '</div>');

        document.getElementById('btn-tmr-cancel').addEventListener('click', closeModal);
        document.querySelectorAll('[data-quick-min]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                document.getElementById('tmr-min').value = btn.getAttribute('data-quick-min');
                document.getElementById('tmr-sec').value = '0';
            });
        });
        document.getElementById('btn-tmr-start').addEventListener('click', function () {
            var lbl = document.getElementById('tmr-label').value.trim() || 'Back-Timer';
            var total = (Number(document.getElementById('tmr-min').value) || 0) * 60 + (Number(document.getElementById('tmr-sec').value) || 0);
            if (total <= 0) {
                toast('Bitte eine Dauer über 0 Sekunden eingeben.');
                return;
            }
            global.BackbuchTimer.startTimer(lbl, total);
            closeModal();
            toast('⏱️ Timer gestartet: ' + lbl);
        });
    }

    /* ============================================================
       FLOATING MULTI-TIMER DOCK
       ============================================================ */

    function renderTimerDock(timers) {
        var dock = document.getElementById('timer-dock');
        var hasTimers = Boolean(timers && timers.length > 0);
        var mbt = document.getElementById('mobile-badge-timers');
        if (mbt) {
            mbt.textContent = String(hasTimers ? timers.length : 0);
            mbt.classList.toggle('hidden', !hasTimers);
        }
        if (!dock) return;
        document.body.classList.toggle('has-active-timers', hasTimers);
        if (!hasTimers) {
            dock.classList.add('hidden');
            dock.innerHTML = '';
            return;
        }
        dock.classList.remove('hidden');
        dock.innerHTML = timers.map(function (t) {
            return '<div class="timer-pill ' + (t.ringing ? 'ringing' : '') + '">'
                + '<div class="timer-pill-top">'
                +   '<strong style="font-size:0.9rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + (t.ringing ? '🔔 FERTIG: ' : '⏱️ ') + esc(t.label) + '</strong>'
                +   '<span class="timer-clock tabular">' + global.BackbuchTimer.formatClock(t.remainingSec) + '</span>'
                + '</div>'
                + '<div class="timer-controls">'
                +   (t.ringing
                        ? '<button type="button" class="btn btn-danger btn-sm" data-tmr-act="pause:' + esc(t.id) + '">🔕 Alarm aus</button>'
                        : '<button type="button" class="btn btn-soft btn-sm" data-tmr-act="pause:' + esc(t.id) + '">' + (t.running ? '⏸ Pause' : '▶ Weiter') + '</button>')
                +   '<button type="button" class="btn btn-outline btn-sm" data-tmr-act="add60:' + esc(t.id) + '">+1m</button>'
                +   '<button type="button" class="btn btn-outline btn-sm" data-tmr-act="add300:' + esc(t.id) + '">+5m</button>'
                +   '<button type="button" class="btn btn-ghost btn-sm" data-tmr-act="reset:' + esc(t.id) + '" title="Zurücksetzen">↺</button>'
                +   '<button type="button" class="btn btn-ghost btn-sm" data-tmr-act="del:' + esc(t.id) + '" title="Schließen">✕</button>'
                + '</div>'
                + '</div>';
        }).join('');

        dock.querySelectorAll('[data-tmr-act]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var parts = btn.getAttribute('data-tmr-act').split(':');
                var act = parts[0];
                var id = parts[1];
                if (act === 'pause') global.BackbuchTimer.togglePause(id);
                else if (act === 'add60') global.BackbuchTimer.addSeconds(id, 60);
                else if (act === 'add300') global.BackbuchTimer.addSeconds(id, 300);
                else if (act === 'reset') global.BackbuchTimer.resetTimer(id);
                else if (act === 'del') global.BackbuchTimer.removeTimer(id);
            });
        });
    }

    async function triggerManualSync() {
        if (!global.BackbuchGDrive || !global.BackbuchGDrive.isEnabled()) {
            toast('Tipp: Verbinde Google Drive in „Einstellungen & Cloud“ für PC & Handy.');
            return;
        }
        if (!global.BackbuchGDrive.isSignedIn()) {
            try {
                await global.BackbuchGDrive.reconnectQuick();
                var synced = await global.BackbuchApi.syncDriveNow(state);
                if (synced && synced.ok && synced.state) {
                    state = synced.state;
                } else {
                    state = await global.BackbuchApi.loadState();
                }
                applyTheme();
                updateSidebarBadges();
                updateDriveAuthBanner();
                toast(synced && synced.pushedLocal ? '☁️ Verbunden & offline Änderungen hochgeladen!' : '☁️ Verbunden & aktualisiert!');
                renderCurrentView();
            } catch (e) {
                toast('Google-Anmeldung: ' + e.message);
            }
            return;
        }
        var res = await global.BackbuchApi.syncDriveNow(state);
        updateDriveAuthBanner();
        if (res && res.ok) {
            if (res.mergedFromRemote && res.state) {
                state = res.state;
                applyTheme();
                updateSidebarBadges();
                toast('🔄 Neue Änderungen aus Google Drive geladen!');
                renderCurrentView();
            } else if (res.pushedLocal) {
                toast('☁️ Änderungen in Google Drive synchronisiert!');
            } else {
                toast('☁️ Alles auf dem neuesten Stand!');
            }
        } else if (res && res.authRequired) {
            toast('Bitte kurz erneut mit Google verbinden.');
        }
    }

    function openMobileSheet() {
        var b = document.getElementById('mobile-more-backdrop');
        if (b && b.classList.contains('hidden')) {
            b.classList.remove('hidden');
            pushOverlayHistory('sheet');
        }
    }

    function closeMobileSheet(opts) {
        opts = opts || {};
        var b = document.getElementById('mobile-more-backdrop');
        if (b && !b.classList.contains('hidden')) {
            b.classList.add('hidden');
            markOverlayClosed('sheet', Boolean(opts.fromPopState));
        }
    }

    /* ============================================================
       INITIALIZATION
       ============================================================ */

    async function init() {
        if (window.history && 'scrollRestoration' in window.history) {
            window.history.scrollRestoration = 'manual';
        }

        // Register PWA Service Worker (for installable Android app)
        if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost')) {
            navigator.serviceWorker.register('sw.js').catch(function () { });
        }

        global.BackbuchApi.setStatusCallback(function (kind, text) {
            var el = document.getElementById('save-status');
            if (el) {
                el.textContent = text;
                el.className = 'save-status ' + (kind === 'saving' ? 'saving' : (kind === 'error' ? 'error' : ''));
            }
            var mEl = document.getElementById('mobile-sync-label');
            if (mEl) mEl.textContent = text;
        });

        global.BackbuchApi.setRemoteMergeCallback(function (mergedState) {
            state = mergedState;
            updateSidebarBadges();
            toast('🔄 Änderungen vom anderen Gerät automatisch zusammengeführt!');
            renderCurrentView();
        });

        state = await global.BackbuchApi.loadState();
        applyTheme();
        global.BackbuchTimer.setSoundEnabled(state.settings.timerSound !== false);
        global.BackbuchTimer.subscribe(renderTimerDock);
        updateSidebarBadges();
        updateDriveAuthBanner();

        // Auto-refresh from Google Drive when returning to the app on phone/PC (also attempts silent token renewal)
        document.addEventListener('visibilitychange', function () {
            if (!document.hidden && global.BackbuchGDrive && global.BackbuchGDrive.isEnabled()) {
                global.BackbuchApi.syncDriveNow(state).then(function (res) {
                    updateDriveAuthBanner();
                    if (res && res.ok && res.mergedFromRemote && res.state) {
                        state = res.state;
                        updateSidebarBadges();
                        toast('🔄 Neue Änderungen aus Google Drive geladen!');
                        renderCurrentView();
                    }
                }).catch(function () {
                    updateDriveAuthBanner();
                });
            }
        });

        // Desktop sidebar & sync controls
        document.querySelectorAll('.nav-item[data-view]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var target = btn.getAttribute('data-view');
                var resetFilter = false;
                if (target === 'recipes' && filters.collection) {
                    filters.collection = '';
                    resetFilter = true;
                }
                navigate(target, { restoreScroll: !resetFilter && target === 'recipes', resetScroll: resetFilter, forceRender: resetFilter });
            });
        });

        document.getElementById('btn-nav-new-recipe').addEventListener('click', function () {
            openNewRecipe();
        });
        document.getElementById('btn-nav-quick-import').addEventListener('click', function () {
            openQuickImportModal('ai');
        });
        document.getElementById('btn-open-timer-modal').addEventListener('click', function () {
            openTimerModal('');
        });
        var toggleThemeBtn = document.getElementById('btn-toggle-theme');
        if (toggleThemeBtn) {
            toggleThemeBtn.addEventListener('click', function () {
                state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
                applyTheme();
                persist(true);
                if (currentView === 'settings') renderCurrentView();
            });
        }

        var syncNowBtn = document.getElementById('btn-sync-now');
        if (syncNowBtn) syncNowBtn.addEventListener('click', triggerManualSync);
        var mobSyncBtn = document.getElementById('mobile-sync-btn');
        if (mobSyncBtn) mobSyncBtn.addEventListener('click', triggerManualSync);
        var bannerSignIn = document.getElementById('btn-banner-drive-signin');
        if (bannerSignIn) bannerSignIn.addEventListener('click', triggerManualSync);

        // Mobile topbar & bottom tab navigation
        var mobNewBtn = document.getElementById('mobile-new-btn');
        if (mobNewBtn) mobNewBtn.addEventListener('click', function () { openNewRecipe(); });

        document.querySelectorAll('.mb-tab[data-mb-view]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                closeMobileSheet();
                var v = btn.getAttribute('data-mb-view');
                var resetFilter = false;
                if (v === 'recipes' && filters.collection) {
                    filters.collection = '';
                    resetFilter = true;
                }
                navigate(v, { restoreScroll: !resetFilter && v === 'recipes', resetScroll: resetFilter, forceRender: resetFilter });
            });
        });
        var mbTimer = document.getElementById('mb-tab-timer');
        if (mbTimer) mbTimer.addEventListener('click', function () { closeMobileSheet(); openTimerModal(''); });
        var mbMore = document.getElementById('mb-tab-more');
        if (mbMore) mbMore.addEventListener('click', openMobileSheet);

        var sheetBackdrop = document.getElementById('mobile-more-backdrop');
        if (sheetBackdrop) {
            sheetBackdrop.addEventListener('click', function (e) {
                if (e.target.id === 'mobile-more-backdrop') closeMobileSheet();
            });
        }
        document.querySelectorAll('[data-sheet-view]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                closeMobileSheet();
                navigate(btn.getAttribute('data-sheet-view'));
            });
        });
        var shImport = document.getElementById('sheet-action-import');
        if (shImport) shImport.addEventListener('click', function () { closeMobileSheet(); openQuickImportModal('ai'); });

        // Close modal on backdrop click or Escape
        document.getElementById('modal-backdrop').addEventListener('click', function (e) {
            if (e.target.id === 'modal-backdrop') closeModal();
        });

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && !document.getElementById('modal-backdrop').classList.contains('hidden')) {
                closeModal();
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                if (currentView !== 'recipes') navigate('recipes');
                setTimeout(function () {
                    var q = document.getElementById('filter-query');
                    if (q) q.focus();
                }, 30);
            }
        });

        // Scroll-to-top button & scroll listeners
        var scrollTopBtn = document.getElementById('scroll-top-btn');
        if (scrollTopBtn) {
            scrollTopBtn.addEventListener('click', function () {
                smoothScrollToTop(240);
            });
        }
        window.addEventListener('scroll', scheduleScrollBtnUpdate, { passive: true });
        document.body.addEventListener('scroll', scheduleScrollBtnUpdate, { passive: true });
        window.addEventListener('wheel', cancelScrollAnim, { passive: true });
        window.addEventListener('touchstart', cancelScrollAnim, { passive: true });

        // Browser / Android hardware Back button & swipe-back navigation
        window.addEventListener('popstate', function (ev) {
            if (historyDepth > 0) historyDepth--;

            var modalEl = document.getElementById('modal-backdrop');
            if (modalEl && !modalEl.classList.contains('hidden')) {
                closeModal({ fromPopState: true });
                return;
            }
            if (global.BackbuchBakeMode && global.BackbuchBakeMode.isOpen()) {
                global.BackbuchBakeMode.close(true);
                return;
            }
            var sheetEl = document.getElementById('mobile-more-backdrop');
            if (sheetEl && !sheetEl.classList.contains('hidden')) {
                closeMobileSheet({ fromPopState: true });
                return;
            }

            var st = ev.state;
            if (staleOverlayEntry) {
                staleOverlayEntry = false;
                if (st && st.bbApp && st.view === currentView && (st.view !== 'recipe-detail' || st.recipeId === activeRecipeId) && historyDepth > 0) {
                    window.history.back();
                    return;
                }
            }

            if (st && st.bbApp && st.view) {
                navigate(st.view, {
                    recipeId: st.recipeId || null,
                    fromPopState: true,
                    restoreScroll: Boolean(LIST_VIEWS[st.view])
                });
            } else if (currentView !== 'recipes') {
                navigate('recipes', { fromPopState: true, restoreScroll: true });
            }
        });

        // Optional URL hash deep-links (e.g. #view=pantry, #recipe=rec-apfelkuchen, #bake=rec-apfelkuchen)
        var hash = (window.location.hash || '').replace(/^#/, '');
        if (hash) {
            var params = {};
            hash.split('&').forEach(function (pair) {
                var kv = pair.split('=');
                if (kv[0]) params[kv[0]] = decodeURIComponent(kv[1] || '');
            });
            if (params.theme === 'dark' || params.theme === 'light') {
                state.settings.theme = params.theme;
                applyTheme();
            }
            if (params.tab) activeHelperTab = params.tab;
            if (params.year) chronikState.year = params.year;
            if (params.mode) chronikState.mode = params.mode;
            if (params.import) {
                navigate('recipes');
                openQuickImportModal(params.import);
                return;
            }
            if (params.bake && findRecipe(params.bake)) {
                navigate('recipe-detail', { recipeId: params.bake });
                var bakeBtn = document.getElementById('btn-start-bake-mode');
                if (bakeBtn) bakeBtn.click();
                return;
            }
            if (params.recipe && findRecipe(params.recipe)) {
                navigate('recipe-detail', { recipeId: params.recipe });
                return;
            }
            if (params.view) {
                navigate(params.view);
                return;
            }
        }

        navigate('recipes');
    }

    global.BackbuchApp = {
        toast: toast,
        openTimerModal: openTimerModal,
        openQuickImportModal: openQuickImportModal,
        navigate: navigate
    };

    document.addEventListener('DOMContentLoaded', init);
})(window);
