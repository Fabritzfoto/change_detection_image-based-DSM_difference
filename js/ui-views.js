(function (global) {
    'use strict';

    function esc(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function getCategory(catId) {
        var cats = global.BackbuchSeed.CATEGORIES;
        for (var i = 0; i < cats.length; i++) {
            if (cats[i].id === catId) return cats[i];
        }
        return cats[0];
    }

    function totalMinutes(rec) {
        return (Number(rec.prepMinutes) || 0) + (Number(rec.bakeMinutes) || 0) + (Number(rec.restMinutes) || 0);
    }

    function formatMinutes(min) {
        var m = Number(min) || 0;
        if (m <= 0) return '–';
        if (m < 60) return m + ' Min.';
        var h = Math.floor(m / 60);
        var rem = m % 60;
        return rem > 0 ? (h + ' Std. ' + rem + ' Min.') : (h + ' Std.');
    }

    function formatDateDe(isoDate) {
        if (!isoDate) return '';
        var m = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (m) return m[3] + '.' + m[2] + '.' + m[1];
        return isoDate;
    }

    function renderCategoryArtwork(catId) {
        var cat = getCategory(catId);
        var c = cat.color || '#C85A32';
        var shapes = {
            cake: '<ellipse cx="100" cy="112" rx="56" ry="12" fill="rgba(45,34,27,0.12)"/><rect x="54" y="64" width="92" height="44" rx="10" fill="' + c + '" opacity="0.9"/><path d="M54 74 Q66 86 78 74 T102 74 T126 74 T146 74 L146 64 Q146 54 136 54 L64 54 Q54 54 54 64 Z" fill="#FFF8EE"/><circle cx="100" cy="46" r="8" fill="#D94E3B"/><path d="M100 38 Q106 30 112 33" stroke="#4E7352" stroke-width="3" fill="none" stroke-linecap="round"/>',
            sheet: '<rect x="44" y="48" width="112" height="72" rx="10" fill="' + c + '" opacity="0.9"/><rect x="52" y="56" width="96" height="56" rx="6" fill="#6E3B25" opacity="0.88"/><circle cx="72" cy="74" r="7" fill="#C93B46"/><circle cx="100" cy="70" r="7" fill="#C93B46"/><circle cx="128" cy="76" r="7" fill="#C93B46"/><circle cx="84" cy="96" r="7" fill="#C93B46"/><circle cx="116" cy="95" r="7" fill="#C93B46"/>',
            cookie: '<path d="M100 34 L112 62 L142 66 L120 86 L126 116 L100 101 L74 116 L80 86 L58 66 L88 62 Z" fill="' + c + '" opacity="0.92" stroke="#FFF8EE" stroke-width="4" stroke-linejoin="round"/><circle cx="100" cy="76" r="8" fill="#FFF8EE" opacity="0.85"/>',
            swirl: '<circle cx="100" cy="80" r="42" fill="' + c + '" opacity="0.9"/><path d="M100 80 m-4 0 a4 4 0 1 0 8 0 a11 11 0 1 0 -22 0 a19 19 0 1 0 38 0 a27 27 0 1 0 -54 0" fill="none" stroke="#FFF8EE" stroke-width="5.5" stroke-linecap="round"/>',
            bread: '<ellipse cx="100" cy="112" rx="58" ry="11" fill="rgba(45,34,27,0.12)"/><path d="M46 98 C46 58 72 44 100 44 C128 44 154 58 154 98 C154 106 146 110 136 110 L64 110 C54 110 46 106 46 98 Z" fill="' + c + '"/><path d="M74 56 L86 78 M98 52 L110 76 M120 58 L130 78" stroke="#FAF2E4" stroke-width="4.5" stroke-linecap="round"/>',
            muffin: '<path d="M68 82 L76 116 L124 116 L132 82 Z" fill="#D9B99B"/><path d="M58 82 C58 58 76 44 100 44 C124 44 142 58 142 82 Z" fill="' + c + '"/><circle cx="88" cy="64" r="4" fill="#FFF8EE"/><circle cx="112" cy="68" r="4" fill="#FFF8EE"/><circle cx="100" cy="54" r="4" fill="#FFF8EE"/>',
            savory: '<circle cx="100" cy="80" r="42" fill="#D9B99B"/><circle cx="100" cy="80" r="34" fill="' + c + '" opacity="0.9"/><circle cx="88" cy="70" r="6" fill="#FAF6F0"/><circle cx="114" cy="76" r="6" fill="#FAF6F0"/><circle cx="98" cy="96" r="6" fill="#FAF6F0"/>',
            dessert: '<path d="M64 68 L136 68 L122 108 L78 108 Z" fill="' + c + '" opacity="0.88"/><ellipse cx="100" cy="68" rx="36" ry="10" fill="#FFF8EE"/><rect x="96" y="108" width="8" height="14" fill="#B8A38E"/><ellipse cx="100" cy="123" rx="22" ry="5" fill="#B8A38E"/>'
        };
        return '<div class="recipe-thumb-art" style="background:linear-gradient(135deg, ' + c + '24, ' + c + '0A);">'
            + '<svg viewBox="0 0 200 150" width="100%" height="100%" aria-hidden="true">'
            + (shapes[cat.icon] || shapes.cake)
            + '</svg></div>';
    }

    function renderImageEl(src, alt, extraAttrs) {
        if (!src) return '';
        var attrs = extraAttrs ? (' ' + extraAttrs) : '';
        if (global.BackbuchGDrive && global.BackbuchGDrive.isDriveRef(src)) {
            return '<img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" data-gdrive-src="' + esc(src) + '" class="img-loading" alt="' + esc(alt || '') + '"' + attrs + '>';
        }
        return '<img src="' + esc(src) + '" alt="' + esc(alt || '') + '"' + attrs + '>';
    }

    function renderStars(rating) {
        var r = Math.max(0, Math.min(5, Number(rating) || 0));
        var s = '';
        for (var i = 1; i <= 5; i++) {
            s += i <= r ? '★' : '☆';
        }
        return '<span class="stars" aria-label="' + r + ' von 5 Sternen">' + s + '</span>';
    }

    /* ============================================================
       1. RECIPES OVERVIEW
       ============================================================ */

    function isInstagramRecipe(rec) {
        if (!rec) return false;
        var s = String(rec.source || '').toLowerCase();
        var u = String(rec.sourceUrl || '').toLowerCase();
        return /instagram|insta\s*reel/.test(s) || /instagram\.com|instagr\.am/.test(u);
    }

    function collectSortedSources(recipes) {
        var map = {};
        var instagramCount = 0;
        var emptyCount = 0;

        (recipes || []).forEach(function (r) {
            if (isInstagramRecipe(r)) instagramCount++;
            var raw = String(r.source || '').trim();
            if (!raw) {
                emptyCount++;
                return;
            }
            var key = raw.toLowerCase();
            if (!map[key]) {
                map[key] = { name: raw, key: key, count: 0 };
            }
            map[key].count++;
        });

        var items = Object.keys(map).map(function (k) { return map[k]; });
        items.sort(function (a, b) {
            return a.name.localeCompare(b.name, 'de', { sensitivity: 'base' });
        });

        return {
            items: items,
            instagramCount: instagramCount,
            emptyCount: emptyCount
        };
    }

    function filterRecipes(state, filters) {
        var q = (filters.query || '').trim().toLowerCase();
        var curYear = new Date().getFullYear();
        var list = (state.recipes || []).filter(function (rec) {
            if (filters.category && rec.category !== filters.category) return false;
            if (filters.collection && (!rec.collections || rec.collections.indexOf(filters.collection) === -1)) return false;
            if (filters.source) {
                if (filters.source === '__instagram__') {
                    if (!isInstagramRecipe(rec)) return false;
                } else if (filters.source === '__none__') {
                    if (String(rec.source || '').trim() !== '') return false;
                } else {
                    if (String(rec.source || '').trim().toLowerCase() !== String(filters.source).trim().toLowerCase()) return false;
                }
            }
            if (filters.difficulty && rec.difficulty !== filters.difficulty) return false;
            if (filters.onlyFavorites && !rec.favorite) return false;
            if (filters.tag && (!rec.tags || rec.tags.indexOf(filters.tag) === -1)) return false;
            if (filters.bakedPeriod) {
                var logs = rec.bakeLog || [];
                if (filters.bakedPeriod === 'never') {
                    if (logs.length > 0) return false;
                } else if (filters.bakedPeriod === 'any') {
                    if (logs.length === 0) return false;
                } else if (filters.bakedPeriod === 'thisYear') {
                    if (!logs.some(function (l) { return String(l.date || '').indexOf(String(curYear) + '-') === 0; })) return false;
                } else if (filters.bakedPeriod === 'lastYear') {
                    if (!logs.some(function (l) { return String(l.date || '').indexOf(String(curYear - 1) + '-') === 0; })) return false;
                } else if (/^\d{4}$/.test(filters.bakedPeriod)) {
                    if (!logs.some(function (l) { return String(l.date || '').indexOf(filters.bakedPeriod + '-') === 0; })) return false;
                }
            }
            if (filters.maxMinutes) {
                var activeMin = (Number(rec.prepMinutes) || 0) + (Number(rec.bakeMinutes) || 0);
                if (activeMin > Number(filters.maxMinutes)) return false;
            }
            if (q) {
                var hay = [
                    rec.title,
                    rec.subtitle,
                    rec.source,
                    (rec.tags || []).join(' '),
                    (rec.bakeLog || []).map(function (b) { return b.note; }).join(' '),
                    (rec.ingredientGroups || []).map(function (g) {
                        return (g.items || []).map(function (i) { return i.name; }).join(' ');
                    }).join(' ')
                ].join(' ').toLowerCase();
                if (hay.indexOf(q) === -1) return false;
            }
            return true;
        });

        var sort = filters.sort || 'updated';
        list.sort(function (a, b) {
            if (sort === 'alpha') return a.title.localeCompare(b.title, 'de');
            if (sort === 'rating') return (b.rating || 0) - (a.rating || 0) || a.title.localeCompare(b.title, 'de');
            if (sort === 'fastest') return ((a.prepMinutes || 0) + (a.bakeMinutes || 0)) - ((b.prepMinutes || 0) + (b.bakeMinutes || 0));
            if (sort === 'mostBaked') return ((b.bakeLog || []).length) - ((a.bakeLog || []).length);
            return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
        });

        return list;
    }

    function renderRecipeCardsHtml(recipes) {
        if (!recipes.length) {
            return '<div class="empty-state">'
                + '<h3>Keine passenden Rezepte gefunden</h3>'
                + '<p style="margin-bottom:14px;">Ändere deine Filter oder lege direkt ein neues Lieblingsrezept an.</p>'
                + '<button type="button" class="btn btn-primary" data-action="new-recipe">+ Neues Rezept anlegen</button>'
                + '</div>';
        }

        return '<div class="recipe-grid">' + recipes.map(function (rec) {
            var cat = getCategory(rec.category);
            var activeMin = (Number(rec.prepMinutes) || 0) + (Number(rec.bakeMinutes) || 0);
            var logCount = (rec.bakeLog || []).length;
            var lastLog = logCount > 0 ? rec.bakeLog[0].date : '';
            var thumbHtml = rec.image
                ? renderImageEl(rec.image, rec.title, 'loading="lazy"')
                : renderCategoryArtwork(rec.category);

            return '<article class="recipe-card" data-open-recipe="' + esc(rec.id) + '">'
                + '<div class="recipe-thumb">'
                +   thumbHtml
                +   '<span class="thumb-cat-badge" style="background:' + esc(cat.color) + ';">' + esc(cat.name) + '</span>'
                +   '<button type="button" class="thumb-fav-btn ' + (rec.favorite ? 'is-fav' : '') + '" data-toggle-fav="' + esc(rec.id) + '" title="' + (rec.favorite ? 'Aus Favoriten entfernen' : 'Als Favorit merken') + '">' + (rec.favorite ? '♥' : '♡') + '</button>'
                + '</div>'
                + '<div class="recipe-card-body">'
                +   '<h3>' + esc(rec.title) + '</h3>'
                +   (rec.subtitle ? '<p class="recipe-card-sub">' + esc(rec.subtitle) + '</p>' : '')
                +   '<div class="recipe-card-meta">'
                +     '<span>⏱️ ' + esc(formatMinutes(activeMin)) + '</span>'
                +     (rec.ovenTemp ? '<span>🔥 ' + esc(rec.ovenTemp) + ' °C</span>' : '')
                +     '<span>' + esc(rec.difficulty || 'Mittel') + '</span>'
                +     renderStars(rec.rating)
                +     (logCount > 0 ? '<span class="baked-pill" title="Zuletzt am ' + esc(formatDateDe(lastLog)) + '">✓ ' + logCount + '× gebacken</span>' : '')
                +   '</div>'
                + '</div>'
                + '</article>';
        }).join('') + '</div>';
    }

    function renderRecipesView(container, state, filters) {
        var matched = filterRecipes(state, filters);

        var hasActiveFilter = Boolean(filters.query || filters.category || filters.collection || filters.source || filters.difficulty || filters.maxMinutes || filters.onlyFavorites || filters.bakedPeriod);
        var thisYear = new Date().getFullYear();
        var lastYear = thisYear - 1;
        var sourcesInfo = collectSortedSources(state.recipes);

        var colLabel = '';
        if (filters.collection) {
            var foundCol = (state.collections || []).find(function (c) { return c.id === filters.collection; });
            if (foundCol) colLabel += ' · Sammlung „' + foundCol.name + '“';
        }
        if (filters.source) {
            var srcTitle = filters.source === '__instagram__'
                ? 'Alle Instagram Reels'
                : (filters.source === '__none__' ? 'Ohne Quellenangabe' : filters.source);
            colLabel += ' · Quelle „' + srcTitle + '“';
        }

        container.innerHTML = ''
            + '<div class="page-header">'
            +   '<div>'
            +     '<h2>Deine Backrezepte</h2>'
            +     '<p class="page-subtitle" id="recipes-count-line">' + matched.length + ' von ' + (state.recipes || []).length + ' Rezepten angezeigt' + esc(colLabel) + '</p>'
            +   '</div>'
            +   '<div class="header-actions">'
            +     '<button type="button" class="btn btn-outline" id="btn-random-recipe" title="Wählt ein zufälliges Rezept aus der aktuellen Auswahl">🎲 Überrasch mich!</button>'
            +     '<button type="button" class="btn btn-soft" data-action="quick-import">✨ Rezept importieren</button>'
            +     '<button type="button" class="btn btn-primary" data-action="new-recipe">+ Neues Rezept</button>'
            +   '</div>'
            + '</div>'
            + '<section class="filter-panel">'
            +   '<div class="search-row">'
            +     '<div class="search-box">'
            +       '<span class="search-ico">🔍</span>'
            +       '<input type="text" class="input" id="filter-query" placeholder="Rezepte, Zutaten, Quellen oder Notizen durchsuchen … (Strg+K)" value="' + esc(filters.query || '') + '">'
            +       (filters.query ? '<button type="button" class="search-clear" id="btn-clear-query" title="Suche leeren">✕</button>' : '')
            +     '</div>'
            +     '<button type="button" class="chip ' + (filters.onlyFavorites ? 'active' : '') + '" id="filter-fav-chip">♥ Nur Favoriten</button>'
            +     '<button type="button" class="chip mobile-filter-toggle ' + (filters._mobileOpen ? 'active' : '') + '" id="btn-mobile-filter-toggle">⚙️ Filter</button>'
            +     (hasActiveFilter ? '<button type="button" class="btn btn-ghost btn-sm" id="btn-reset-filters">Filter zurücksetzen</button>' : '')
            +   '</div>'
            +   '<div class="filter-controls ' + (filters._mobileOpen || hasActiveFilter ? '' : 'mobile-collapsed') + '">'
            +     '<select class="select" id="filter-category" aria-label="Kategorie">'
            +       '<option value="">Alle Kategorien</option>'
            +       global.BackbuchSeed.CATEGORIES.map(function (c) {
                        return '<option value="' + esc(c.id) + '" ' + (filters.category === c.id ? 'selected' : '') + '>' + esc(c.name) + '</option>';
                    }).join('')
            +     '</select>'
            +     '<select class="select" id="filter-collection" aria-label="Sammlung">'
            +       '<option value="">Alle Sammlungen</option>'
            +       (state.collections || []).map(function (c) {
                        return '<option value="' + esc(c.id) + '" ' + (filters.collection === c.id ? 'selected' : '') + '>' + esc(c.name) + '</option>';
                    }).join('')
            +     '</select>'
            +     '<select class="select" id="filter-source" aria-label="Quelle">'
            +       '<option value="">Alle Quellen (A–Z)</option>'
            +       (sourcesInfo.instagramCount > 0
                        ? '<option value="__instagram__" ' + (filters.source === '__instagram__' ? 'selected' : '') + '>📱 Alle Instagram Reels (' + sourcesInfo.instagramCount + ')</option>'
                        : '')
            +       sourcesInfo.items.map(function (s) {
                        var isSel = filters.source && filters.source.toLowerCase() === s.key;
                        return '<option value="' + esc(s.name) + '" ' + (isSel ? 'selected' : '') + '>' + esc(s.name) + ' (' + s.count + ')</option>';
                    }).join('')
            +       (sourcesInfo.emptyCount > 0
                        ? '<option value="__none__" ' + (filters.source === '__none__' ? 'selected' : '') + '>Ohne Quellenangabe (' + sourcesInfo.emptyCount + ')</option>'
                        : '')
            +     '</select>'
            +     '<select class="select" id="filter-time" aria-label="Zeit">'
            +       '<option value="">Alle Zeiten</option>'
            +       '<option value="30" ' + (filters.maxMinutes === '30' ? 'selected' : '') + '>Schnell (≤ 30 Min.)</option>'
            +       '<option value="60" ' + (filters.maxMinutes === '60' ? 'selected' : '') + '>Bis 60 Min.</option>'
            +       '<option value="90" ' + (filters.maxMinutes === '90' ? 'selected' : '') + '>Bis 90 Min.</option>'
            +     '</select>'
            +     '<select class="select" id="filter-difficulty" aria-label="Schwierigkeit">'
            +       '<option value="">Alle Stufen</option>'
            +       ['Leicht', 'Mittel', 'Anspruchsvoll'].map(function (d) {
                        return '<option value="' + d + '" ' + (filters.difficulty === d ? 'selected' : '') + '>' + d + '</option>';
                    }).join('')
            +     '</select>'
            +     '<select class="select" id="filter-baked" aria-label="Gebacken">'
            +       '<option value="">Gebacken: Egal</option>'
            +       '<option value="thisYear" ' + (filters.bakedPeriod === 'thisYear' ? 'selected' : '') + '>Dieses Jahr (' + thisYear + ')</option>'
            +       '<option value="lastYear" ' + (filters.bakedPeriod === 'lastYear' ? 'selected' : '') + '>Letztes Jahr (' + lastYear + ')</option>'
            +       '<option value="any" ' + (filters.bakedPeriod === 'any' ? 'selected' : '') + '>Schon mal gebacken</option>'
            +       '<option value="never" ' + (filters.bakedPeriod === 'never' ? 'selected' : '') + '>Noch nie gebacken</option>'
            +     '</select>'
            +     '<select class="select" id="filter-sort" aria-label="Sortierung">'
            +       '<option value="updated" ' + (filters.sort === 'updated' ? 'selected' : '') + '>Zuletzt bearbeitet</option>'
            +       '<option value="alpha" ' + (filters.sort === 'alpha' ? 'selected' : '') + '>A – Z</option>'
            +       '<option value="rating" ' + (filters.sort === 'rating' ? 'selected' : '') + '>Beste Bewertung</option>'
            +       '<option value="fastest" ' + (filters.sort === 'fastest' ? 'selected' : '') + '>Schnellste zuerst</option>'
            +       '<option value="mostBaked" ' + (filters.sort === 'mostBaked' ? 'selected' : '') + '>Am häufigsten gebacken</option>'
            +     '</select>'
            +   '</div>'
            + '</section>'
            + '<div id="recipes-grid-host">' + renderRecipeCardsHtml(matched) + '</div>';
    }

    /* ============================================================
       2. RECIPE DETAIL VIEW + LIVE PAN/PORTION SCALER
       ============================================================ */

    function renderRecipeDetailView(container, state, recipe, detailState) {
        var cat = getCategory(recipe.category);
        var baseForm = recipe.baseForm || { type: 'round', diameter: 26, width: 26, length: 26, count: 12, unitLabel: 'Stücke' };
        var scaleFactor = detailState.scaleFactor || 1;
        var scaleHint = detailState.scaleHint || '';
        var activeFormLabel = detailState.activeFormLabel || global.BackbuchMath.describeForm(baseForm);
        var ovenConv = recipe.ovenTemp ? global.BackbuchMath.convertOven(recipe.ovenTemp, recipe.ovenMode === 'Umluft' ? 'umluft' : 'oberUnter') : null;

        var photoHtml = recipe.image
            ? renderImageEl(recipe.image, recipe.title)
            : renderCategoryArtwork(recipe.category);

        var colBadges = (recipe.collections || []).map(function (cid) {
            var c = (state.collections || []).find(function (x) { return x.id === cid; });
            return c ? '<span class="pill" style="border:1px solid ' + esc(c.color || '#C85A32') + '44;color:' + esc(c.color || '#C85A32') + ';">🗂️ ' + esc(c.name) + '</span>' : '';
        }).join('');

        var starButtons = [1, 2, 3, 4, 5].map(function (n) {
            return '<button type="button" class="star-btn ' + (n <= (recipe.rating || 0) ? 'filled' : '') + '" data-rate-recipe="' + n + '" title="' + n + ' Sterne">★</button>';
        }).join('');

        // Scaler panel HTML
        var canConvertPan = baseForm.type !== 'servings';
        var presets = global.BackbuchSeed.FORM_PRESETS.filter(function (p) { return p.type !== 'servings'; });

        var ingGroupsHtml = (recipe.ingredientGroups || []).map(function (grp, gi) {
            var rows = (grp.items || []).map(function (item, ii) {
                if (!item.name) return '';
                var key = gi + '-' + ii;
                var isChecked = Boolean(detailState.checkedIngredients[key]);
                var scaled = (item.amount !== null && item.amount !== '' && !isNaN(Number(item.amount)))
                    ? Number(item.amount) * scaleFactor
                    : null;
                var fmt = global.BackbuchMath.formatQuantity(scaled, item.unit, item.name, { roundGrams: state.settings.roundGrams });
                var qtyStr = fmt.display ? (fmt.display + (item.unit ? ' ' + item.unit : '')) : '';

                return '<label class="ingredient-row ' + (isChecked ? 'checked' : '') + '">'
                    + '<input type="checkbox" data-detail-ing="' + key + '" ' + (isChecked ? 'checked' : '') + '>'
                    + '<span class="ing-qty ing-main tabular">' + esc(qtyStr) + '</span>'
                    + '<span class="ing-text ing-main">' + esc(item.name)
                    + (item.note ? '<span class="ing-note">' + esc(item.note) + '</span>' : '')
                    + (fmt.hint ? '<span class="ing-egg-hint">🥚 Tipp: ' + esc(fmt.hint) + '</span>' : '')
                    + '</span></label>';
            }).join('');
            return '<div class="ingredient-group"><h4>' + esc(grp.name || 'Zutaten') + '</h4><div class="ingredient-list">' + rows + '</div></div>';
        }).join('');

        var stepsHtml = (recipe.steps || []).map(function (st, si) {
            var detected = global.BackbuchTimer.extractTimersFromText(st.text);
            var timerBtns = detected.length
                ? '<div class="step-timers">' + detected.map(function (t) {
                    return '<button type="button" class="btn btn-soft btn-sm" data-start-step-timer="' + t.seconds + '" data-step-timer-label="' + esc(recipe.title + ' (Schritt ' + (si + 1) + ')') + '">⏱️ ' + esc(t.label) + ' starten</button>';
                }).join('') + '</div>'
                : '';

            return '<div class="step-card">'
                + '<div class="step-num">' + (si + 1) + '</div>'
                + '<div>'
                +   '<p>' + esc(st.text) + '</p>'
                +   (st.tip ? '<div class="step-tip"><strong>💡 Tipp:</strong> ' + esc(st.tip) + '</div>' : '')
                +   timerBtns
                + '</div>'
                + '</div>';
        }).join('');

        var todayIso = new Date().toISOString().slice(0, 10);
        var yesterdayIso = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
        var logDateMode = detailState.logDateMode || 'today';
        var logCustomDate = detailState.logCustomDate || todayIso;

        var sortedLogs = (recipe.bakeLog || []).map(function (entry, bi) {
            return { entry: entry, index: bi };
        });

        var bakeLogList = sortedLogs.length
            ? sortedLogs.map(function (wrap) {
                var entry = wrap.entry;
                var bi = wrap.index;
                return '<div class="bakelog-item">'
                    + '<div>'
                    +   '<div class="detail-badges" style="margin-bottom:3px;">'
                    +     '<strong class="tabular">📅 ' + esc(formatDateDe(entry.date)) + '</strong>'
                    +     (entry.result ? '<span class="pill pill-sage">' + esc(entry.result) + '</span>' : '')
                    +   '</div>'
                    +   (entry.note ? '<p style="color:var(--text-muted);">' + esc(entry.note) + '</p>' : '<p style="color:var(--text-soft);font-size:0.86rem;">Gebacken</p>')
                    + '</div>'
                    + '<button type="button" class="btn btn-ghost btn-sm" data-delete-bakelog="' + bi + '" title="Eintrag löschen">🗑️</button>'
                    + '</div>';
            }).join('')
            : '<p class="page-subtitle">Noch kein Eintrag vorhanden. Klicke einfach auf „✓ Heute gebacken“, um festzuhalten, wann du es gemacht hast!</p>';

        var isInstaSource = Boolean(recipe.sourceUrl && /instagram\.com|instagr\.am/i.test(recipe.sourceUrl));

        container.innerHTML = ''
            + '<div class="detail-topbar">'
            +   '<button type="button" class="btn btn-outline" id="btn-detail-back">← Alle Rezepte</button>'
            +   '<div class="header-actions">'
            +     '<button type="button" class="btn btn-primary btn-lg" id="btn-start-bake-mode">👩‍🍳 Jetzt backen! (Back-Modus)</button>'
            +     '<button type="button" class="btn btn-sage" id="btn-detail-quick-baked" title="Heute oder rückwirkend als gebacken eintragen">✓ Gebacken!</button>'
            +     '<button type="button" class="btn btn-outline" id="btn-detail-fav">' + (recipe.favorite ? '♥ Favorit' : '♡ Merken') + '</button>'
            +     '<button type="button" class="btn btn-outline" id="btn-detail-print">🖨️ Drucken / PDF</button>'
            +     '<button type="button" class="btn btn-outline" id="btn-detail-edit">✏️ Bearbeiten</button>'
            +     '<button type="button" class="btn btn-ghost" id="btn-detail-duplicate" title="Als Kopie duplizieren">📄 Kopieren</button>'
            +     '<button type="button" class="btn btn-danger btn-sm" id="btn-detail-delete">🗑️</button>'
            +   '</div>'
            + '</div>'
            + '<section class="detail-hero">'
            +   '<div class="detail-photo">' + photoHtml + '</div>'
            +   '<div class="detail-info">'
            +     '<div class="detail-badges">'
            +       '<span class="pill" style="background:' + esc(cat.color) + ';color:#fff;">' + esc(cat.name) + '</span>'
            +       '<span class="pill">' + esc(recipe.difficulty || 'Mittel') + '</span>'
            +       colBadges
            +       (recipe.source ? '<button type="button" class="pill" style="border:1px solid var(--border-strong);cursor:pointer;" data-jump-source="' + esc(recipe.source) + '" title="Alle Rezepte dieser Quelle anzeigen">📚 Quelle: ' + esc(recipe.source) + '</button>' : '')
            +       (recipe.sourceUrl ? '<button type="button" class="btn btn-soft btn-sm" data-open-url="' + esc(recipe.sourceUrl) + '">' + (isInstaSource ? '📱 Original-Reel öffnen' : '🔗 Original-Link öffnen') + '</button>' : '')
            +     '</div>'
            +     '<h2>' + esc(recipe.title) + '</h2>'
            +     (recipe.subtitle ? '<p style="color:var(--text-muted);font-size:1rem;">' + esc(recipe.subtitle) + '</p>' : '')
            +     '<div class="detail-badges">'
            +       '<div class="star-picker" title="Bewertung ändern">' + starButtons + '</div>'
            +     '</div>'
            +     '<div class="kpi-strip">'
            +       '<div class="kpi-box"><small>Vorbereitung</small><strong>' + esc(formatMinutes(recipe.prepMinutes)) + '</strong></div>'
            +       '<div class="kpi-box"><small>Backzeit</small><strong>' + esc(formatMinutes(recipe.bakeMinutes)) + '</strong></div>'
            +       (recipe.restMinutes ? '<div class="kpi-box"><small>Ruhe-/Gehzeit</small><strong>' + esc(formatMinutes(recipe.restMinutes)) + '</strong></div>' : '')
            +       (recipe.ovenTemp
                        ? '<div class="kpi-box"><small>Backofen</small><strong>' + esc(recipe.ovenTemp) + ' °C</strong><span class="kpi-sub">' + esc(recipe.ovenMode || 'O/U') + (ovenConv ? ' · ' + (recipe.ovenMode === 'Umluft' ? (ovenConv.oberUnter + ' °C O/U') : (ovenConv.umluft + ' °C Umluft')) : '') + '</span></div>'
                        : '')
            +       '<div class="kpi-box"><small>Original-Form</small><strong>' + esc(global.BackbuchMath.describeForm(baseForm)) + '</strong></div>'
            +     '</div>'
            +   '</div>'
            + '</section>'

            + '<section class="scaler-card">'
            +   '<div class="scaler-top">'
            +     '<div>'
            +       '<h3 style="font-size:1.1rem;">⚖️ Mengen- &amp; Backform-Umrechner</h3>'
            +       '<span style="font-size:0.84rem;color:var(--text-muted);">Aktiv: <strong>' + esc(activeFormLabel) + '</strong> (Faktor <strong class="tabular">' + global.BackbuchMath.formatGermanNumber(scaleFactor, 2) + '×</strong>)</span>'
            +     '</div>'
            +     '<div class="scaler-controls">'
            +       '<div class="stepper">'
            +         '<button type="button" id="scaler-minus" title="Menge verringern">−</button>'
            +         '<span class="tabular">' + global.BackbuchMath.formatGermanNumber(scaleFactor, 2) + '×</span>'
            +         '<button type="button" id="scaler-plus" title="Menge erhöhen">+</button>'
            +       '</div>'
            +       [0.5, 1, 1.5, 2].map(function (f) {
                        return '<button type="button" class="chip ' + (Math.abs(scaleFactor - f) < 0.01 ? 'active' : '') + '" data-scale-preset="' + f + '">' + String(f).replace('.', ',') + '×</button>';
                    }).join('')
            +       (canConvertPan
                        ? '<select class="select" id="scaler-pan-preset" style="width:auto;min-width:210px;" aria-label="Auf andere Backform umrechnen">'
                            + '<option value="">📐 Auf andere Backform umrechnen …</option>'
                            + presets.map(function (p) {
                                return '<option value="' + esc(p.id) + '" ' + (detailState.selectedPanPreset === p.id ? 'selected' : '') + '>' + esc(p.label) + '</option>';
                            }).join('')
                            + '<option value="custom-round" ' + (detailState.selectedPanPreset === 'custom-round' ? 'selected' : '') + '>Eigene runde Form (Ø cm) …</option>'
                            + '<option value="custom-rect" ' + (detailState.selectedPanPreset === 'custom-rect' ? 'selected' : '') + '>Eigenes Rechteck/Blech (cm) …</option>'
                            + '</select>'
                        : '')
            +       (scaleFactor !== 1 ? '<button type="button" class="btn btn-ghost btn-sm" id="scaler-reset">Zurücksetzen</button>' : '')
            +     '</div>'
            +   '</div>'
            +   (detailState.selectedPanPreset === 'custom-round'
                    ? '<div class="scaler-controls"><label style="font-size:0.86rem;font-weight:600;">Ziel-Durchmesser (cm):</label><input type="number" class="input" id="custom-round-d" min="10" max="45" step="1" style="width:90px;" value="' + esc(detailState.customDiameter || 20) + '"><button type="button" class="btn btn-soft btn-sm" id="btn-apply-custom-pan">Umrechnen</button></div>'
                    : '')
            +   (detailState.selectedPanPreset === 'custom-rect'
                    ? '<div class="scaler-controls"><label style="font-size:0.86rem;font-weight:600;">Ziel-Form (cm):</label><input type="number" class="input" id="custom-rect-w" min="10" max="60" style="width:82px;" value="' + esc(detailState.customWidth || 20) + '"><span>×</span><input type="number" class="input" id="custom-rect-l" min="10" max="60" style="width:82px;" value="' + esc(detailState.customLength || 30) + '"><button type="button" class="btn btn-soft btn-sm" id="btn-apply-custom-pan">Umrechnen</button></div>'
                    : '')
            +   (scaleHint ? '<div class="alert-box alert-honey"><span>💡</span><span>' + esc(scaleHint) + '</span></div>' : '')
            + '</section>'

            + '<div class="detail-columns">'
            +   '<section class="card">'
            +     '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;">'
            +       '<h3 style="font-size:1.3rem;">Zutaten</h3>'
            +       '<span style="font-size:0.78rem;color:var(--text-soft);">Zum Abhaken anklicken</span>'
            +     '</div>'
            +     ingGroupsHtml
            +     '<div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:8px;">'
            +       '<button type="button" class="btn btn-soft btn-block" id="btn-add-all-shopping">🛒 Alle Zutaten auf die Einkaufsliste</button>'
            +       '<button type="button" class="btn btn-outline btn-sm btn-block" id="btn-add-unchecked-shopping">Nur nicht-abgehakte Zutaten übernehmen</button>'
            +     '</div>'
            +   '</section>'

            +   '<section class="card">'
            +     '<h3 style="font-size:1.3rem;margin-bottom:14px;">Zubereitung</h3>'
            +     '<div class="step-list">' + stepsHtml + '</div>'
            +   '</section>'
            + '</div>'

            + (recipe.originalScan
                ? '<section class="card bakelog-section">'
                +   '<h3 style="font-size:1.15rem;margin-bottom:10px;">✍️ Handgeschriebene Original-Seite</h3>'
                +   '<div class="scan-card-inline">'
                +     renderImageEl(recipe.originalScan, 'Original-Handschrift', 'id="img-open-scan-lightbox"')
                +     '<div>'
                +       '<p class="page-subtitle" style="margin-bottom:10px;">Gespeichertes Originalfoto aus deinem Kochbuch als Erinnerung und zum Nachschlagen.</p>'
                +       '<button type="button" class="btn btn-outline btn-sm" id="btn-open-scan-lightbox">🔍 Groß ansehen</button>'
                +     '</div>'
                +   '</div>'
                + '</section>'
                : '')

            + '<section class="card bakelog-section">'
            +   '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;">'
            +     '<div>'
            +       '<h3 style="font-size:1.25rem;">📅 Wann gebacken?</h3>'
            +       '<p class="page-subtitle">Bereits <strong>' + (recipe.bakeLog || []).length + '×</strong> festgehalten</p>'
            +     '</div>'
            +     '<button type="button" class="btn btn-ghost btn-sm" id="btn-goto-chronik">Zur kompletten Back-Chronik →</button>'
            +   '</div>'
            +   '<form id="bakelog-form" class="card-subtle" style="display:flex;flex-direction:column;gap:10px;margin-bottom:14px;">'
            +     '<div class="chip-row">'
            +       '<button type="button" class="chip chip-sage ' + (logDateMode === 'today' ? 'active' : '') + '" data-log-mode="today">Heute</button>'
            +       '<button type="button" class="chip chip-sage ' + (logDateMode === 'yesterday' ? 'active' : '') + '" data-log-mode="yesterday">Gestern</button>'
            +       '<button type="button" class="chip chip-sage ' + (logDateMode === 'custom' ? 'active' : '') + '" data-log-mode="custom">Anderes Datum (rückwirkend) …</button>'
            +       (logDateMode === 'custom'
                        ? '<input type="date" id="log-date" class="input" style="width:165px;" value="' + esc(logCustomDate) + '">'
                        : '<input type="hidden" id="log-date" value="' + (logDateMode === 'yesterday' ? yesterdayIso : todayIso) + '">')
            +     '</div>'
            +     '<div class="quick-bake-bar">'
            +       '<input type="text" id="log-note" class="input" placeholder="Optionaler Hinweis (z. B. 5 Min. kürzer, für Geburtstag) – kann leer bleiben">'
            +       '<button type="submit" class="btn btn-sage">✓ Als gebacken speichern</button>'
            +     '</div>'
            +   '</form>'
            +   '<div class="bakelog-list">' + bakeLogList + '</div>'
            + '</section>';
    }

    /* ============================================================
       3. RECIPE EDITOR
       ============================================================ */

    function renderRecipeEditorView(container, state, draft, isNew) {
        var bf = draft.baseForm || { type: 'round', diameter: 26, width: 30, length: 40, count: 12, unitLabel: 'Stücke' };

        var groupsHtml = (draft.ingredientGroups || []).map(function (grp, gi) {
            var rows = (grp.items || []).map(function (it, ii) {
                return '<div class="ing-edit-row" data-group="' + gi + '" data-item="' + ii + '">'
                    + '<input type="text" class="input" data-ing-field="amount" placeholder="Menge" value="' + esc(it.amount != null ? String(it.amount).replace('.', ',') : '') + '">'
                    + '<input type="text" class="input" data-ing-field="unit" placeholder="g, ml, EL" list="unit-suggestions" value="' + esc(it.unit || '') + '">'
                    + '<input type="text" class="input" data-ing-field="name" placeholder="Zutat (z. B. Weizenmehl)" value="' + esc(it.name || '') + '">'
                    + '<input type="text" class="input" data-ing-field="note" placeholder="Hinweis (optional)" value="' + esc(it.note || '') + '">'
                    + '<button type="button" class="btn btn-ghost btn-sm" data-del-ing="' + gi + ':' + ii + '" title="Zeile entfernen">✕</button>'
                    + '</div>';
            }).join('');

            return '<div class="editor-group-box" data-ing-group="' + gi + '">'
                + '<div style="display:flex;gap:10px;align-items:center;margin-bottom:10px;">'
                +   '<input type="text" class="input" data-group-name="' + gi + '" value="' + esc(grp.name || 'Zutaten') + '" placeholder="Gruppenname (z. B. Für den Teig)" style="font-weight:700;">'
                +   ((draft.ingredientGroups || []).length > 1 ? '<button type="button" class="btn btn-danger btn-sm" data-del-group="' + gi + '">Gruppe löschen</button>' : '')
                + '</div>'
                + rows
                + '<button type="button" class="btn btn-soft btn-sm" data-add-ing="' + gi + '">+ Zutat hinzufügen</button>'
                + '</div>';
        }).join('');

        var stepsHtml = (draft.steps || []).map(function (st, si) {
            return '<div class="step-edit-row" data-step-idx="' + si + '">'
                + '<div class="step-num" style="width:30px;height:30px;font-size:0.85rem;">' + (si + 1) + '</div>'
                + '<div style="display:flex;flex-direction:column;gap:7px;">'
                +   '<textarea class="textarea" data-step-field="text" rows="2" placeholder="Beschreibe diesen Zubereitungsschritt …">' + esc(st.text || '') + '</textarea>'
                +   '<input type="text" class="input" data-step-field="tip" placeholder="Optionaler Back-Tipp (z. B. Stäbchenprobe oder Lagerung)" value="' + esc(st.tip || '') + '">'
                + '</div>'
                + '<div style="display:flex;flex-direction:column;gap:4px;">'
                +   '<button type="button" class="btn btn-ghost btn-sm" data-move-step="' + si + ':-1" ' + (si === 0 ? 'disabled' : '') + ' title="Nach oben">↑</button>'
                +   '<button type="button" class="btn btn-ghost btn-sm" data-move-step="' + si + ':1" ' + (si === draft.steps.length - 1 ? 'disabled' : '') + ' title="Nach unten">↓</button>'
                +   '<button type="button" class="btn btn-ghost btn-sm" data-del-step="' + si + '" title="Entfernen">✕</button>'
                + '</div>'
                + '</div>';
        }).join('');

        var existingSources = collectSortedSources(state.recipes).items.map(function (s) { return s.name; });
        var baseSuggestions = ['Dr. Oetker', 'Familienrezept', 'Handgeschriebenes Kochbuch', 'Instagram Reel', 'Rewe'];
        var sourceSet = {};
        existingSources.concat(baseSuggestions).forEach(function (nm) {
            if (nm && !sourceSet[nm.toLowerCase()]) sourceSet[nm.toLowerCase()] = nm;
        });
        var sortedSourceSuggestions = Object.keys(sourceSet)
            .map(function (k) { return sourceSet[k]; })
            .sort(function (a, b) { return a.localeCompare(b, 'de', { sensitivity: 'base' }); });

        container.innerHTML = ''
            + '<datalist id="unit-suggestions">'
            +   '<option value="g"><option value="kg"><option value="ml"><option value="l"><option value="EL"><option value="TL"><option value="Pck."><option value="Prise"><option value="Stück"><option value="Würfel"><option value="Glas"><option value="Cup">'
            + '</datalist>'
            + '<datalist id="source-suggestions">'
            +   sortedSourceSuggestions.map(function (s) { return '<option value="' + esc(s) + '">'; }).join('')
            + '</datalist>'
            + '<div class="page-header">'
            +   '<div>'
            +     '<h2>' + (isNew ? 'Neues Backrezept anlegen' : 'Rezept bearbeiten') + '</h2>'
            +     '<p class="page-subtitle">Du kannst auch einfach Text aus einer Website oder E-Mail einfügen und automatisch erkennen lassen.</p>'
            +   '</div>'
            +   '<div class="header-actions">'
            +     '<button type="button" class="btn btn-soft" id="btn-editor-smart-import">✨ Import-Hub (Reel / Foto / KI)</button>'
            +     '<button type="button" class="btn btn-outline" id="btn-editor-cancel">Abbrechen</button>'
            +     '<button type="button" class="btn btn-primary" id="btn-editor-save">💾 Rezept speichern</button>'
            +   '</div>'
            + '</div>'

            + '<div class="card editor-section">'
            +   '<h3>1. Grunddaten &amp; Einordnung</h3>'
            +   '<div class="editor-grid">'
            +     '<div class="field"><label for="ed-title">Rezeptname *</label><input type="text" id="ed-title" class="input" placeholder="z. B. Omas Käsekuchen" value="' + esc(draft.title || '') + '"></div>'
            +     '<div class="field"><label for="ed-category">Kategorie</label><select id="ed-category" class="select">'
            +       global.BackbuchSeed.CATEGORIES.map(function (c) {
                        return '<option value="' + esc(c.id) + '" ' + (draft.category === c.id ? 'selected' : '') + '>' + esc(c.name) + '</option>';
                    }).join('')
            +     '</select></div>'
            +     '<div class="field" style="grid-column:1/-1;"><label for="ed-subtitle">Kurzbeschreibung</label><input type="text" id="ed-subtitle" class="input" placeholder="Was macht dieses Rezept besonders?" value="' + esc(draft.subtitle || '') + '"></div>'
            +     '<div class="field"><label for="ed-difficulty">Schwierigkeit</label><select id="ed-difficulty" class="select">'
            +       ['Leicht', 'Mittel', 'Anspruchsvoll'].map(function (d) {
                        return '<option value="' + d + '" ' + (draft.difficulty === d ? 'selected' : '') + '>' + d + '</option>';
                    }).join('')
            +     '</select></div>'
            +     '<div class="field"><label for="ed-source">Quelle / Herkunft (optional)</label><input type="text" id="ed-source" class="input" list="source-suggestions" placeholder="z. B. Dr. Oetker, Rewe, @backAccount, Omas Kochbuch" value="' + esc(draft.source || '') + '"></div>'
            +     '<div class="field"><label for="ed-source-url">Original-Link / Instagram-Reel (optional)</label><input type="url" id="ed-source-url" class="input" placeholder="https://www.instagram.com/reel/…" value="' + esc(draft.sourceUrl || '') + '"></div>'
            +     '<div class="field" style="grid-column:1/-1;"><label>Sammlungen / Hefte</label><div class="chip-row" style="padding-top:4px;">'
            +       (state.collections || []).map(function (col) {
                        var active = (draft.collections || []).indexOf(col.id) !== -1;
                        return '<button type="button" class="chip ' + (active ? 'active' : '') + '" data-ed-col="' + esc(col.id) + '">🗂️ ' + esc(col.name) + '</button>';
                    }).join('')
            +     '</div></div>'
            +   '</div>'
            + '</div>'

            + '<div class="card editor-section">'
            +   '<h3>2. Fotos (optional)</h3>'
            +   '<div class="split-2">'
            +     '<div>'
            +       '<label style="display:block;font-size:0.86rem;font-weight:600;color:var(--text-muted);margin-bottom:8px;">📷 Titelbild des Gebäcks</label>'
            +       (draft.image
                        ? '<div class="photo-preview-wrap">'
                            + renderImageEl(draft.image, 'Vorschau')
                            + '<div style="display:flex;flex-direction:column;gap:8px;">'
                            +   '<label class="btn btn-outline btn-sm" style="cursor:pointer;">📷 Anderes Foto<input type="file" id="ed-photo-input" accept="image/*" class="hidden"></label>'
                            +   '<button type="button" class="btn btn-danger btn-sm" id="btn-ed-remove-photo">Entfernen</button>'
                            + '</div>'
                            + '</div>'
                        : '<label class="photo-dropzone" id="ed-photo-dropzone" style="display:block;">'
                            + '<input type="file" id="ed-photo-input" accept="image/*" class="hidden">'
                            + '<div style="font-size:1.5rem;margin-bottom:4px;">📷</div>'
                            + '<strong>Rezeptfoto hierher ziehen oder wählen</strong>'
                            + '<p style="font-size:0.82rem;color:var(--text-muted);margin-top:4px;">Platzsparend gespeichert in <code>data/bilder</code></p>'
                            + '</label>')
            +     '</div>'
            +     '<div>'
            +       '<label style="display:block;font-size:0.86rem;font-weight:600;color:var(--text-muted);margin-bottom:8px;">✍️ Handgeschriebene Original-Seite (Erinnerung)</label>'
            +       (draft.originalScan
                        ? '<div class="photo-preview-wrap">'
                            + renderImageEl(draft.originalScan, 'Original-Handschrift')
                            + '<div style="display:flex;flex-direction:column;gap:8px;">'
                            +   '<label class="btn btn-outline btn-sm" style="cursor:pointer;">✍️ Anderes Original<input type="file" id="ed-scan-input" accept="image/*" class="hidden"></label>'
                            +   '<button type="button" class="btn btn-danger btn-sm" id="btn-ed-remove-scan">Entfernen</button>'
                            + '</div>'
                            + '</div>'
                        : '<label class="photo-dropzone" id="ed-scan-dropzone" style="display:block;">'
                            + '<input type="file" id="ed-scan-input" accept="image/*" class="hidden">'
                            + '<div style="font-size:1.5rem;margin-bottom:4px;">✍️</div>'
                            + '<strong>Original-Handschrift / Foto anhängen</strong>'
                            + '<p style="font-size:0.82rem;color:var(--text-muted);margin-top:4px;">Bleibt als großes Originalfoto direkt beim Rezept</p>'
                            + '</label>')
            +     '</div>'
            +   '</div>'
            + '</div>'

            + '<div class="card editor-section">'
            +   '<h3>3. Zeiten, Backofen &amp; Original-Backform</h3>'
            +   '<div class="editor-grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));">'
            +     '<div class="field"><label for="ed-prep">Vorbereitung (Min.)</label><input type="number" id="ed-prep" class="input" min="0" value="' + esc(draft.prepMinutes || 0) + '"></div>'
            +     '<div class="field"><label for="ed-bake">Backzeit (Min.)</label><input type="number" id="ed-bake" class="input" min="0" value="' + esc(draft.bakeMinutes || 0) + '"></div>'
            +     '<div class="field"><label for="ed-rest">Ruhe-/Gehzeit (Min.)</label><input type="number" id="ed-rest" class="input" min="0" value="' + esc(draft.restMinutes || 0) + '"></div>'
            +     '<div class="field"><label for="ed-oven-temp">Ofentemperatur (°C)</label><input type="number" id="ed-oven-temp" class="input" min="0" max="300" value="' + esc(draft.ovenTemp || 0) + '"></div>'
            +     '<div class="field"><label for="ed-oven-mode">Heizart</label><select id="ed-oven-mode" class="select">'
            +       ['Ober-/Unterhitze', 'Umluft', 'Ohne Backen'].map(function (m) {
                        return '<option value="' + m + '" ' + (draft.ovenMode === m ? 'selected' : '') + '>' + m + '</option>';
                    }).join('')
            +     '</select></div>'
            +   '</div>'
            +   '<div class="editor-grid" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));margin-top:14px;padding-top:14px;border-top:1px solid var(--border);">'
            +     '<div class="field"><label for="ed-form-type">Original-Backform / Basis</label><select id="ed-form-type" class="select">'
            +       '<option value="round" ' + (bf.type === 'round' ? 'selected' : '') + '>Runde Springform / Tarte</option>'
            +       '<option value="rect" ' + (bf.type === 'rect' ? 'selected' : '') + '>Backblech / Auflaufform</option>'
            +       '<option value="loaf" ' + (bf.type === 'loaf' ? 'selected' : '') + '>Kastenform</option>'
            +       '<option value="servings" ' + (bf.type === 'servings' ? 'selected' : '') + '>Stückzahl / Portionen</option>'
            +     '</select></div>'
            +     (bf.type === 'round' ? '<div class="field"><label for="ed-form-diameter">Durchmesser (cm)</label><input type="number" id="ed-form-diameter" class="input" min="10" max="50" value="' + esc(bf.diameter || 26) + '"></div>' : '')
            +     (bf.type === 'rect' ? '<div class="field"><label for="ed-form-width">Breite (cm)</label><input type="number" id="ed-form-width" class="input" min="10" max="60" value="' + esc(bf.width || 30) + '"></div><div class="field"><label for="ed-form-length">Länge (cm)</label><input type="number" id="ed-form-length" class="input" min="10" max="60" value="' + esc(bf.length || 40) + '"></div>' : '')
            +     (bf.type === 'loaf' ? '<div class="field"><label for="ed-form-length">Länge (cm)</label><input type="number" id="ed-form-length" class="input" min="15" max="40" value="' + esc(bf.length || 25) + '"></div>' : '')
            +     (bf.type === 'servings' ? '<div class="field"><label for="ed-form-count">Anzahl</label><input type="number" id="ed-form-count" class="input" min="1" max="500" value="' + esc(bf.count || 12) + '"></div><div class="field"><label for="ed-form-unit">Einheit (z. B. Muffins, Kipferl)</label><input type="text" id="ed-form-unit" class="input" value="' + esc(bf.unitLabel || 'Stück') + '"></div>' : '')
            +   '</div>'
            + '</div>'

            + '<div class="card editor-section">'
            +   '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">'
            +     '<h3>4. Zutaten</h3>'
            +     '<button type="button" class="btn btn-outline btn-sm" id="btn-ed-add-group">+ Neue Zutatengruppe (z. B. Belag / Guss)</button>'
            +   '</div>'
            +   groupsHtml
            + '</div>'

            + '<div class="card editor-section">'
            +   '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">'
            +     '<h3>5. Zubereitungsschritte</h3>'
            +     '<button type="button" class="btn btn-soft btn-sm" id="btn-ed-add-step">+ Schritt hinzufügen</button>'
            +   '</div>'
            +   stepsHtml
            + '</div>'

            + '<div style="display:flex;justify-content:flex-end;gap:10px;">'
            +   '<button type="button" class="btn btn-outline" id="btn-editor-cancel-bottom">Abbrechen</button>'
            +   '<button type="button" class="btn btn-primary btn-lg" id="btn-editor-save-bottom">💾 Rezept speichern</button>'
            + '</div>';
    }

    /* ============================================================
       4. COLLECTIONS VIEW
       ============================================================ */

    function renderCollectionsView(container, state) {
        var colors = ['#C85A32', '#5B7B5E', '#B88424', '#8C5A3C', '#B55B6E', '#6B5E8C'];
        var cards = (state.collections || []).map(function (col) {
            var count = (state.recipes || []).filter(function (r) {
                return r.collections && r.collections.indexOf(col.id) !== -1;
            }).length;

            return '<div class="card" style="border-top:5px solid ' + esc(col.color || '#C85A32') + ';display:flex;flex-direction:column;gap:10px;">'
                + '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">'
                +   '<div>'
                +     '<h3 style="font-size:1.25rem;">' + esc(col.name) + '</h3>'
                +     '<p class="page-subtitle">' + esc(col.description || 'Persönliche Rezeptsammlung') + '</p>'
                +   '</div>'
                +   '<span class="pill tabular">' + count + ' ' + (count === 1 ? 'Rezept' : 'Rezepte') + '</span>'
                + '</div>'
                + '<div style="margin-top:auto;display:flex;gap:8px;flex-wrap:wrap;padding-top:8px;">'
                +   '<button type="button" class="btn btn-soft btn-sm" data-open-collection="' + esc(col.id) + '">📖 Rezepte öffnen</button>'
                +   '<button type="button" class="btn btn-ghost btn-sm" data-delete-collection="' + esc(col.id) + '">🗑️ Löschen</button>'
                + '</div>'
                + '</div>';
        }).join('');

        container.innerHTML = ''
            + '<div class="page-header">'
            +   '<div>'
            +     '<h2>Sammlungen &amp; Rezepthefte</h2>'
            +     '<p class="page-subtitle">Sortiere deine Rezepte in übersichtliche Hefte – z. B. für Feste, Weihnachten oder schnelle Alltagskuchen.</p>'
            +   '</div>'
            + '</div>'
            + '<form id="new-collection-form" class="card" style="margin-bottom:22px;display:grid;grid-template-columns:1fr 1.3fr auto auto;gap:12px;align-items:end;">'
            +   '<div class="field"><label for="col-name">Name des neuen Heftes</label><input type="text" id="col-name" class="input" placeholder="z. B. Geburtstags-Torten" required></div>'
            +   '<div class="field"><label for="col-desc">Kurze Beschreibung</label><input type="text" id="col-desc" class="input" placeholder="z. B. Festliche Kuchen für besondere Anlässe"></div>'
            +   '<div class="field"><label for="col-color">Farbe</label><select id="col-color" class="select">'
            +     colors.map(function (c, i) {
                    var names = ['Terrakotta', 'Salbei', 'Honiggold', 'Kakao', 'Beere', 'Pflaume'];
                    return '<option value="' + c + '">' + names[i] + '</option>';
                }).join('')
            +   '</select></div>'
            +   '<button type="submit" class="btn btn-primary">+ Sammlung anlegen</button>'
            + '</form>'
            + '<div class="recipe-grid">' + (cards || '<div class="empty-state"><h3>Noch keine Sammlungen</h3><p>Lege oben dein erstes Rezeptheft an.</p></div>') + '</div>';
    }

    /* ============================================================
       5. PANTRY FINDER ("Was kann ich heute backen?")
       ============================================================ */

    function renderPantryView(container, state) {
        var matches = global.BackbuchShopping.matchRecipesWithPantry(state.recipes, state.pantry);
        var staples = state.pantry.staples || [];
        var avail = state.pantry.available || [];
        var allSelected = staples.concat(avail);

        // Custom items not in standard groups
        var presetSet = {};
        global.BackbuchSeed.COMMON_PANTRY_GROUPS.forEach(function (g) {
            g.items.forEach(function (it) { presetSet[it.toLowerCase()] = true; });
        });
        var customItems = avail.filter(function (it) { return !presetSet[it.toLowerCase()]; });

        var groupsHtml = global.BackbuchSeed.COMMON_PANTRY_GROUPS.map(function (grp, gi) {
            var isStapleGroup = gi === 0;
            return '<div style="margin-bottom:14px;">'
                + '<h4 style="font-family:var(--font-sans);font-size:0.84rem;text-transform:uppercase;letter-spacing:0.04em;color:var(--text-muted);margin-bottom:8px;">' + esc(grp.title) + '</h4>'
                + '<div class="chip-row">'
                + grp.items.map(function (item) {
                    var active = isStapleGroup ? (staples.indexOf(item) !== -1) : (avail.indexOf(item) !== -1);
                    return '<button type="button" class="chip ' + (isStapleGroup ? 'chip-sage ' : '') + (active ? 'active' : '') + '" data-pantry-toggle="' + esc(item) + '" data-pantry-bucket="' + (isStapleGroup ? 'staples' : 'available') + '">' + (active ? '✓ ' : '') + esc(item) + '</button>';
                }).join('')
                + '</div></div>';
        }).join('');

        var matchesHtml = matches.map(function (m) {
            var badgeClass = m.missingItems.length === 0 ? 'pill-sage' : (m.missingItems.length <= 2 ? 'pill-honey' : 'pill');
            var badgeText = m.missingItems.length === 0
                ? '✓ Alle Zutaten da!'
                : (m.missingItems.length === 1 ? 'Nur 1 Zutat fehlt' : (m.missingItems.length + ' Zutaten fehlen'));

            return '<div class="pantry-match-card">'
                + '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">'
                +   '<div>'
                +     '<h3 style="font-size:1.15rem;">' + esc(m.recipe.title) + '</h3>'
                +     '<span style="font-size:0.83rem;color:var(--text-muted);">' + m.matchedCount + ' von ' + m.totalCount + ' Zutaten vorhanden (' + m.percent + ' %)</span>'
                +   '</div>'
                +   '<span class="pill ' + badgeClass + '">' + badgeText + '</span>'
                + '</div>'
                + '<div class="match-bar"><div class="match-bar-fill" style="width:' + m.percent + '%;background:' + (m.percent === 100 ? 'var(--sage)' : (m.percent >= 70 ? 'var(--honey)' : 'var(--accent)')) + ';"></div></div>'
                + (m.missingItems.length > 0
                    ? '<div class="chip-row"><span style="font-size:0.8rem;color:var(--text-soft);">Fehlt noch:</span>'
                        + m.missingItems.map(function (it) { return '<span class="pill">' + esc(it.name) + '</span>'; }).join('')
                        + '</div>'
                    : '')
                + '<div style="display:flex;gap:8px;flex-wrap:wrap;">'
                +   '<button type="button" class="btn btn-primary btn-sm" data-open-recipe="' + esc(m.recipe.id) + '">📖 Rezept öffnen</button>'
                +   (m.missingItems.length > 0
                        ? '<button type="button" class="btn btn-soft btn-sm" data-pantry-shop-missing="' + esc(m.recipe.id) + '">🛒 Fehlende auf Einkaufsliste</button>'
                        : '')
                + '</div>'
                + '</div>';
        }).join('');

        container.innerHTML = ''
            + '<div class="page-header">'
            +   '<div>'
            +     '<h2>Was kann ich heute backen?</h2>'
            +     '<p class="page-subtitle">Hake kurz an, was du im Haus hast – dein Backbuch zeigt sofort passende Rezepte.</p>'
            +   '</div>'
            +   '<span class="pill pill-sage">' + allSelected.length + ' Zutaten ausgewählt</span>'
            + '</div>'
            + '<div class="split-2">'
            +   '<section class="card">'
            +     '<h3 style="font-size:1.2rem;margin-bottom:12px;">Deine Vorräte</h3>'
            +     groupsHtml
            +     (customItems.length
                    ? '<div style="margin-bottom:12px;"><h4 style="font-family:var(--font-sans);font-size:0.84rem;color:var(--text-muted);margin-bottom:6px;">Eigene Vorräte</h4><div class="chip-row">'
                        + customItems.map(function (c) {
                            return '<button type="button" class="chip active" data-pantry-toggle="' + esc(c) + '" data-pantry-bucket="available">✓ ' + esc(c) + ' ✕</button>';
                        }).join('')
                        + '</div></div>'
                    : '')
            +     '<form id="pantry-custom-form" style="display:flex;gap:8px;margin-top:12px;">'
            +       '<input type="text" id="pantry-custom-input" class="input" placeholder="Weitere Zutat (z. B. Kokosraspel, Rhabarber) …">'
            +       '<button type="submit" class="btn btn-soft">+ Hinzufügen</button>'
            +     '</form>'
            +   '</section>'
            +   '<section>'
            +     '<h3 style="font-size:1.2rem;margin-bottom:12px;">Passende Rezepte</h3>'
            +     (matchesHtml || '<div class="empty-state"><h3>Noch keine Rezepte vorhanden</h3></div>')
            +   '</section>'
            + '</div>';
    }

    /* ============================================================
       6. SHOPPING LIST VIEW
       ============================================================ */

    function renderShoppingView(container, state) {
        var list = state.shoppingList || [];
        var openCount = list.filter(function (i) { return !i.checked; }).length;
        var doneCount = list.length - openCount;

        var groupsHtml = global.BackbuchShopping.SHOPPING_CATEGORIES.map(function (cat) {
            var items = list.filter(function (i) { return (i.category || 'Sonstiges') === cat; });
            if (!items.length) return '';
            // Open first, checked last
            items.sort(function (a, b) { return Number(a.checked) - Number(b.checked); });

            return '<div class="shopping-group">'
                + '<h3>' + esc(cat) + '</h3>'
                + items.map(function (item) {
                    var qty = '';
                    if (item.amount !== null && item.amount !== undefined && item.amount !== '') {
                        var fmt = global.BackbuchMath.formatQuantity(item.amount, item.unit, item.name, { roundGrams: state.settings.roundGrams });
                        qty = fmt.display + (item.unit ? ' ' + item.unit : '');
                    }
                    return '<div class="shopping-row ' + (item.checked ? 'checked' : '') + '">'
                        + '<input type="checkbox" data-shop-toggle="' + esc(item.id) + '" ' + (item.checked ? 'checked' : '') + ' style="width:19px;height:19px;accent-color:var(--sage);">'
                        + (qty ? '<strong class="tabular" style="min-width:74px;">' + esc(qty) + '</strong>' : '')
                        + '<div style="flex:1;">'
                        +   '<span class="shopping-name" style="font-weight:600;">' + esc(item.name) + '</span>'
                        +   ((item.sources && item.sources.length) ? '<div style="font-size:0.78rem;color:var(--text-soft);">Für: ' + esc(item.sources.join(', ')) + '</div>' : '')
                        + '</div>'
                        + '<button type="button" class="btn btn-ghost btn-sm" data-shop-del="' + esc(item.id) + '" title="Entfernen">✕</button>'
                        + '</div>';
                }).join('')
                + '</div>';
        }).join('');

        container.innerHTML = ''
            + '<div class="page-header">'
            +   '<div>'
            +     '<h2>Einkaufsliste</h2>'
            +     '<p class="page-subtitle">' + openCount + ' offen · ' + doneCount + ' erledigt · Gleiche Zutaten werden automatisch summiert</p>'
            +   '</div>'
            +   '<div class="header-actions">'
            +     '<button type="button" class="btn btn-primary" id="btn-shop-copy">📋 Für Handy / WhatsApp kopieren</button>'
            +     '<button type="button" class="btn btn-outline" id="btn-shop-print">🖨️ Liste drucken</button>'
            +     (doneCount > 0 ? '<button type="button" class="btn btn-soft" id="btn-shop-clear-done">Erledigte entfernen (' + doneCount + ')</button>' : '')
            +     (list.length > 0 ? '<button type="button" class="btn btn-danger btn-sm" id="btn-shop-clear-all">Alles leeren</button>' : '')
            +   '</div>'
            + '</div>'
            + '<form id="shop-add-form" class="card" style="margin-bottom:20px;display:grid;grid-template-columns:100px 100px 1fr auto;gap:10px;align-items:end;">'
            +   '<div class="field"><label for="shop-amount">Menge</label><input type="text" id="shop-amount" class="input" placeholder="z. B. 250"></div>'
            +   '<div class="field"><label for="shop-unit">Einheit</label><input type="text" id="shop-unit" class="input" placeholder="g, ml, Stück"></div>'
            +   '<div class="field"><label for="shop-name">Zutat hinzufügen</label><input type="text" id="shop-name" class="input" placeholder="z. B. Schlagsahne, Backpapier …" required></div>'
            +   '<button type="submit" class="btn btn-primary">+ Auf Liste</button>'
            + '</form>'
            + (groupsHtml || '<div class="empty-state"><h3>Deine Einkaufsliste ist leer</h3><p>Öffne ein Rezept und klicke auf „Alle Zutaten auf die Einkaufsliste“, oder füge oben eigene Artikel hinzu.</p></div>');
    }

    /* ============================================================
       7. KITCHEN HELPERS (5 TABS)
       ============================================================ */

    function renderHelpersView(container, activeTab) {
        activeTab = activeTab || 'oven';
        var tabs = [
            { id: 'oven', label: '🔥 Ofen-Umrechner' },
            { id: 'measure', label: '🥄 EL / TL / Cup ↔ Gramm' },
            { id: 'yeast', label: '🍞 Hefe-Umrechner' },
            { id: 'subs', label: '🆘 Zutat-Ersatz-Lexikon' },
            { id: 'pan', label: '📐 Freier Backform-Rechner' }
        ];

        var bodyHtml = '';

        if (activeTab === 'oven') {
            bodyHtml = '<div class="card">'
                + '<h3 style="margin-bottom:12px;">Backofen-Temperaturen umrechnen</h3>'
                + '<div class="editor-grid" style="max-width:520px;">'
                +   '<div class="field"><label for="hlp-oven-val">Temperatur / Stufe</label><input type="number" id="hlp-oven-val" class="input" value="180" min="1" max="550"></div>'
                +   '<div class="field"><label for="hlp-oven-mode">Ausgangs-Heizart</label><select id="hlp-oven-mode" class="select"><option value="oberUnter">Ober-/Unterhitze (°C)</option><option value="umluft">Umluft / Heißluft (°C)</option><option value="fahrenheit">US Fahrenheit (°F)</option><option value="gas">Gasstufe (1–8)</option></select></div>'
                + '</div>'
                + '<div id="hlp-oven-out" class="result-grid"></div>'
                + '<div style="margin-top:22px;padding-top:16px;border-top:1px solid var(--border);">'
                +   '<h4 style="font-family:var(--font-sans);margin-bottom:10px;color:var(--text-muted);">Richtwerte für die Backstube (Ober-/Unterhitze · Umluft)</h4>'
                +   '<div class="chip-row">'
                +     '<span class="pill">Baiser / Makronen: 100–120 °C · 90–100 °C</span>'
                +     '<span class="pill">Käsekuchen: 160–170 °C · 140–150 °C</span>'
                +     '<span class="pill">Rührkuchen / Plätzchen: 175–180 °C · 155–160 °C</span>'
                +     '<span class="pill">Hefeteig / Streusel: 180–190 °C · 160–170 °C</span>'
                +     '<span class="pill">Brot &amp; Pizza: 230–250 °C · 210–230 °C</span>'
                +   '</div>'
                + '</div>'
                + '</div>';
        } else if (activeTab === 'measure') {
            bodyHtml = '<div class="card">'
                + '<h3 style="margin-bottom:12px;">Zutaten-Maß-Umrechner</h3>'
                + '<p class="page-subtitle" style="margin-bottom:14px;">Da 1 EL Mehl (10 g) anders wiegt als 1 EL Honig (21 g), rechnet dieser Helfer für jede Zutat exakt um.</p>'
                + '<div class="editor-grid" style="grid-template-columns:1.6fr 1fr 1fr;">'
                +   '<div class="field"><label for="hlp-meas-ing">Zutat</label><select id="hlp-meas-ing" class="select">'
                +     global.BackbuchSeed.MEASUREMENT_INGREDIENTS.map(function (m) {
                        return '<option value="' + esc(m.id) + '">' + esc(m.name) + '</option>';
                    }).join('')
                +   '</select></div>'
                +   '<div class="field"><label for="hlp-meas-val">Menge</label><input type="number" id="hlp-meas-val" class="input" value="1" min="0" step="0.25"></div>'
                +   '<div class="field"><label for="hlp-meas-unit">Einheit</label><select id="hlp-meas-unit" class="select"><option value="el">Esslöffel (EL)</option><option value="tl">Teelöffel (TL)</option><option value="cup">US-Cup (240 ml)</option><option value="g">Gramm (g)</option><option value="ml">Milliliter (ml)</option><option value="pck">Päckchen (falls üblich)</option></select></div>'
                + '</div>'
                + '<div id="hlp-meas-out" class="result-grid"></div>'
                + '</div>';
        } else if (activeTab === 'yeast') {
            bodyHtml = '<div class="card">'
                + '<h3 style="margin-bottom:12px;">Frischhefe ↔ Trockenhefe Umrechner</h3>'
                + '<p class="page-subtitle" style="margin-bottom:14px;">Faustregel: 1 Würfel Frischhefe (42 g) entspricht 2 Päckchen Trockenhefe (14 g).</p>'
                + '<div class="editor-grid" style="max-width:520px;">'
                +   '<div class="field"><label for="hlp-yeast-val">Menge</label><input type="number" id="hlp-yeast-val" class="input" value="21" min="0" step="0.5"></div>'
                +   '<div class="field"><label for="hlp-yeast-type">Hefe-Art</label><select id="hlp-yeast-type" class="select"><option value="fresh_g">Frischhefe (Gramm)</option><option value="fresh_cubes">Frischhefe (Würfel à 42 g)</option><option value="dry_packs">Trockenhefe (Päckchen à 7 g)</option><option value="dry_g">Trockenhefe (Gramm)</option></select></div>'
                + '</div>'
                + '<div id="hlp-yeast-out"></div>'
                + '</div>';
        } else if (activeTab === 'subs') {
            bodyHtml = '<div class="card" style="margin-bottom:16px;">'
                + '<div class="field"><label for="hlp-sub-search">Welche Zutat fehlt dir gerade?</label><input type="text" id="hlp-sub-search" class="input" placeholder="z. B. Ei, Buttermilch, Backpulver, Butter, Sahnesteif …"></div>'
                + '</div>'
                + '<div id="hlp-sub-grid" class="sub-grid"></div>';
        } else if (activeTab === 'pan') {
            bodyHtml = '<div class="card">'
                + '<h3 style="margin-bottom:12px;">Freier Backform-Vergleich</h3>'
                + '<p class="page-subtitle" style="margin-bottom:16px;">Vergleiche beliebige Formen (rund, eckig, Kastenform) und rechne direkt Beispielmengen um.</p>'
                + '<div class="split-2">'
                +   '<div class="card-subtle">'
                +     '<h4 style="margin-bottom:10px;">Original-Form im Rezept</h4>'
                +     '<div class="field" style="margin-bottom:10px;"><label for="hlp-pan-a-type">Formtyp</label><select id="hlp-pan-a-type" class="select"><option value="round">Runde Springform</option><option value="rect">Backblech / Rechteck</option><option value="loaf">Kastenform</option></select></div>'
                +     '<div id="hlp-pan-a-dims" class="editor-grid"></div>'
                +   '</div>'
                +   '<div class="card-subtle">'
                +     '<h4 style="margin-bottom:10px;">Deine gewünschte Ziel-Form</h4>'
                +     '<div class="field" style="margin-bottom:10px;"><label for="hlp-pan-b-type">Formtyp</label><select id="hlp-pan-b-type" class="select"><option value="round">Runde Springform</option><option value="rect" selected>Backblech / Rechteck</option><option value="loaf">Kastenform</option></select></div>'
                +     '<div id="hlp-pan-b-dims" class="editor-grid"></div>'
                +   '</div>'
                + '</div>'
                + '<div id="hlp-pan-out" style="margin-top:16px;"></div>'
                + '</div>';
        }

        container.innerHTML = ''
            + '<div class="page-header">'
            +   '<div>'
            +     '<h2>Küchen-Helfer</h2>'
            +     '<p class="page-subtitle">Praktische Umrechner und Retter für den Back-Alltag – immer sofort griffbereit.</p>'
            +   '</div>'
            + '</div>'
            + '<div class="tab-bar">'
            +   tabs.map(function (t) {
                    return '<button type="button" class="tab-btn ' + (t.id === activeTab ? 'active' : '') + '" data-helper-tab="' + t.id + '">' + t.label + '</button>';
                }).join('')
            + '</div>'
            + bodyHtml;
    }

    /* ============================================================
       4b. BACK-CHRONIK VIEW (JAHRES- & SAISON-ÜBERBLICK)
       ============================================================ */

    var MONTH_NAMES_DE = [
        'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
        'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'
    ];

    function matchesSeasonOrMonth(monthNum, period) {
        if (!period || period === 'all') return true;
        if (period === 'spring') return monthNum >= 3 && monthNum <= 5;
        if (period === 'summer') return monthNum >= 6 && monthNum <= 8;
        if (period === 'autumn') return monthNum >= 9 && monthNum <= 11;
        if (period === 'winter') return monthNum === 12 || monthNum <= 2;
        return Number(period) === monthNum;
    }

    function collectChronikData(recipes, chronikState) {
        var yearFilter = (chronikState && chronikState.year) || 'all';
        var periodFilter = (chronikState && chronikState.period) || 'all';

        var allYearsMap = {};
        var allEntries = [];

        (recipes || []).forEach(function (rec) {
            (rec.bakeLog || []).forEach(function (entry, idx) {
                var d = String(entry.date || '');
                var m = d.match(/^(\d{4})-(\d{2})-(\d{2})/);
                var yr = m ? Number(m[1]) : 0;
                var mo = m ? Number(m[2]) : 0;
                if (yr > 0) allYearsMap[yr] = true;
                allEntries.push({
                    recipe: rec,
                    logIndex: idx,
                    date: d,
                    year: yr,
                    month: mo,
                    note: entry.note || '',
                    result: entry.result || ''
                });
            });
        });

        var filtered = allEntries.filter(function (e) {
            if (yearFilter !== 'all' && String(e.year) !== String(yearFilter)) return false;
            if (!matchesSeasonOrMonth(e.month, periodFilter)) return false;
            return true;
        });

        filtered.sort(function (a, b) {
            return String(b.date).localeCompare(String(a.date));
        });

        var byRecipeMap = {};
        filtered.forEach(function (e) {
            if (!byRecipeMap[e.recipe.id]) {
                byRecipeMap[e.recipe.id] = { recipe: e.recipe, count: 0, entries: [], lastDate: e.date };
            }
            byRecipeMap[e.recipe.id].count++;
            byRecipeMap[e.recipe.id].entries.push(e);
            if (e.date > byRecipeMap[e.recipe.id].lastDate) byRecipeMap[e.recipe.id].lastDate = e.date;
        });

        var byRecipe = Object.keys(byRecipeMap).map(function (id) { return byRecipeMap[id]; });
        byRecipe.sort(function (a, b) {
            if (b.count !== a.count) return b.count - a.count;
            return String(b.lastDate).localeCompare(String(a.lastDate));
        });

        var notBaked = (recipes || []).filter(function (r) { return !byRecipeMap[r.id]; });
        var years = Object.keys(allYearsMap).map(Number).sort(function (a, b) { return b - a; });

        return {
            entries: filtered,
            byRecipe: byRecipe,
            notBaked: notBaked,
            years: years,
            topRecipe: byRecipe.length ? byRecipe[0] : null
        };
    }

    function renderChronikView(container, state, chronikState) {
        var nowYear = new Date().getFullYear();
        var prevYear = nowYear - 1;
        var yearFilter = chronikState.year || 'all';
        var periodFilter = chronikState.period || 'all';
        var viewMode = chronikState.mode || 'recipes'; // 'recipes' | 'timeline'

        var data = collectChronikData(state.recipes, chronikState);

        // Build year chips (always show Alle, Dieses Jahr, Letztes Jahr + any older years with entries)
        var extraYears = data.years.filter(function (y) { return y !== nowYear && y !== prevYear; });

        var yearLabel = yearFilter === 'all' ? 'alle Jahre' : ('das Jahr ' + yearFilter);
        var contentHtml = '';

        if (data.entries.length === 0) {
            contentHtml = '<div class="empty-state">'
                + '<h3>Noch keine Einträge für ' + esc(yearLabel) + '</h3>'
                + '<p style="margin-bottom:14px;">Du kannst jederzeit auch rückwirkend eintragen, was du z. B. letztes Weihnachten oder letzten Sommer gebacken hast.</p>'
                + '<button type="button" class="btn btn-sage" id="btn-chronik-empty-add">+ Rückwirkend eintragen</button>'
                + '</div>';
        } else if (viewMode === 'recipes') {
            contentHtml = '<div class="recipe-grid">' + data.byRecipe.map(function (grp) {
                var rec = grp.recipe;
                var thumb = rec.image
                    ? renderImageEl(rec.image, rec.title)
                    : renderCategoryArtwork(rec.category);
                var datesList = grp.entries.slice(0, 4).map(function (e) {
                    return '<div style="font-size:0.83rem;color:var(--text-muted);">• <strong class="tabular">' + esc(formatDateDe(e.date)) + '</strong>' + (e.note ? ' – ' + esc(e.note) : '') + '</div>';
                }).join('');

                return '<article class="recipe-card" data-open-recipe="' + esc(rec.id) + '">'
                    + '<div class="recipe-thumb" style="height:135px;">'
                    +   thumb
                    +   '<span class="thumb-cat-badge" style="background:var(--sage);">✓ ' + grp.count + '× gebacken</span>'
                    + '</div>'
                    + '<div class="recipe-card-body">'
                    +   '<h3>' + esc(rec.title) + '</h3>'
                    +   '<div style="display:flex;flex-direction:column;gap:3px;">' + datesList + '</div>'
                    + '</div>'
                    + '</article>';
            }).join('') + '</div>';
        } else {
            // Timeline grouped by YYYY-MM
            var monthsOrder = [];
            var monthBuckets = {};
            data.entries.forEach(function (e) {
                var key = (e.year && e.month) ? (e.year + '-' + (e.month < 10 ? '0' : '') + e.month) : '0000-00';
                if (!monthBuckets[key]) {
                    monthBuckets[key] = {
                        label: (e.year && e.month) ? (MONTH_NAMES_DE[e.month - 1] + ' ' + e.year) : 'Ohne Datum',
                        items: []
                    };
                    monthsOrder.push(key);
                }
                monthBuckets[key].items.push(e);
            });

            contentHtml = monthsOrder.map(function (k) {
                var bucket = monthBuckets[k];
                return '<div class="chronik-month">'
                    + '<h3>' + esc(bucket.label) + ' (' + bucket.items.length + ')</h3>'
                    + bucket.items.map(function (e) {
                        var thumb = e.recipe.image
                            ? renderImageEl(e.recipe.image, '')
                            : renderCategoryArtwork(e.recipe.category);
                        return '<div class="chronik-entry">'
                            + '<div class="chronik-mini-thumb">' + thumb + '</div>'
                            + '<div style="flex:1;min-width:0;">'
                            +   '<div class="detail-badges" style="margin-bottom:2px;">'
                            +     '<span class="pill pill-sage tabular">' + esc(formatDateDe(e.date)) + '</span>'
                            +     '<strong style="font-size:1.02rem;">' + esc(e.recipe.title) + '</strong>'
                            +   '</div>'
                            +   (e.note ? '<p style="color:var(--text-muted);font-size:0.88rem;">' + esc(e.note) + '</p>' : '')
                            + '</div>'
                            + '<button type="button" class="btn btn-soft btn-sm" data-open-recipe="' + esc(e.recipe.id) + '">Öffnen</button>'
                            + '<button type="button" class="btn btn-ghost btn-sm" data-chronik-del="' + esc(e.recipe.id) + ':' + e.logIndex + '" title="Eintrag entfernen">🗑️</button>'
                            + '</div>';
                    }).join('')
                    + '</div>';
            }).join('');
        }

        var notBakedHtml = (data.notBaked.length > 0 && yearFilter !== 'all')
            ? '<details class="card" style="margin-top:22px;">'
                + '<summary style="cursor:pointer;font-weight:700;color:var(--text-muted);">💡 Inspiration: ' + data.notBaked.length + ' Rezepte, die du in ' + esc(yearFilter) + ' noch nicht gebacken hast</summary>'
                + '<div class="chip-row" style="margin-top:12px;">'
                + data.notBaked.map(function (r) {
                    return '<button type="button" class="chip" data-open-recipe="' + esc(r.id) + '">📖 ' + esc(r.title) + '</button>';
                }).join('')
                + '</div></details>'
            : '';

        container.innerHTML = ''
            + '<div class="page-header">'
            +   '<div>'
            +     '<h2>Back-Chronik &amp; Jahresrückblick</h2>'
            +     '<p class="page-subtitle">Sieh auf einen Blick, welche Rezepte du dieses oder letztes Jahr gebacken hast.</p>'
            +   '</div>'
            +   '<div class="header-actions">'
            +     '<button type="button" class="btn btn-sage" id="btn-chronik-add">+ Heute / rückwirkend eintragen</button>'
            +   '</div>'
            + '</div>'
            + '<section class="filter-panel">'
            +   '<div class="chip-row">'
            +     '<button type="button" class="chip ' + (yearFilter === 'all' ? 'active' : '') + '" data-chronik-year="all">Alle Jahre</button>'
            +     '<button type="button" class="chip ' + (String(yearFilter) === String(nowYear) ? 'active' : '') + '" data-chronik-year="' + nowYear + '">Dieses Jahr (' + nowYear + ')</button>'
            +     '<button type="button" class="chip ' + (String(yearFilter) === String(prevYear) ? 'active' : '') + '" data-chronik-year="' + prevYear + '">Letztes Jahr (' + prevYear + ')</button>'
            +     extraYears.map(function (y) {
                    return '<button type="button" class="chip ' + (String(yearFilter) === String(y) ? 'active' : '') + '" data-chronik-year="' + y + '">' + y + '</button>';
                }).join('')
            +   '</div>'
            +   '<div class="filter-controls" style="justify-content:space-between;">'
            +     '<select class="select" id="chronik-period" aria-label="Zeitraum / Saison">'
            +       '<option value="all" ' + (periodFilter === 'all' ? 'selected' : '') + '>Ganzes Jahr (alle Monate)</option>'
            +       '<option value="spring" ' + (periodFilter === 'spring' ? 'selected' : '') + '>🌸 Frühling (März – Mai)</option>'
            +       '<option value="summer" ' + (periodFilter === 'summer' ? 'selected' : '') + '>☀️ Sommer (Juni – August)</option>'
            +       '<option value="autumn" ' + (periodFilter === 'autumn' ? 'selected' : '') + '>🍂 Herbst (September – November)</option>'
            +       '<option value="winter" ' + (periodFilter === 'winter' ? 'selected' : '') + '>❄️ Winter &amp; Advent (Dez – Feb)</option>'
            +       MONTH_NAMES_DE.map(function (mn, mi) {
                        var mVal = String(mi + 1);
                        return '<option value="' + mVal + '" ' + (periodFilter === mVal ? 'selected' : '') + '>' + mn + '</option>';
                    }).join('')
            +     '</select>'
            +     '<div class="chip-row">'
            +       '<button type="button" class="chip ' + (viewMode === 'recipes' ? 'active' : '') + '" data-chronik-mode="recipes">📋 Nach Rezept</button>'
            +       '<button type="button" class="chip ' + (viewMode === 'timeline' ? 'active' : '') + '" data-chronik-mode="timeline">🗓️ Zeitstrahl</button>'
            +     '</div>'
            +   '</div>'
            + '</section>'
            + '<div class="result-grid" style="margin-top:0;margin-bottom:20px;">'
            +   '<div class="result-tile"><small>Backvorgänge</small><strong class="tabular">' + data.entries.length + '×</strong></div>'
            +   '<div class="result-tile"><small>Verschiedene Rezepte</small><strong class="tabular">' + data.byRecipe.length + '</strong></div>'
            +   '<div class="result-tile"><small>Meistgebacken im Zeitraum</small><strong style="font-size:1.05rem;">' + (data.topRecipe ? esc(data.topRecipe.recipe.title) + ' (' + data.topRecipe.count + '×)' : '–') + '</strong></div>'
            + '</div>'
            + contentHtml
            + notBakedHtml;
    }

    /* ============================================================
       8. SETTINGS & BACKUPS VIEW
       ============================================================ */

    function renderSettingsView(container, state, backups, geminiConfig, driveStatus, settingsUi) {
        var serverOn = global.BackbuchApi.isServerAvailable();
        var s = state.settings || {};
        var gCfg = geminiConfig || { configured: false, model: 'gemini-2.5-flash', maskedKey: '' };
        var dSt = driveStatus || (global.BackbuchGDrive ? global.BackbuchGDrive.getStatus() : { enabled: false, signedIn: false, clientId: '', userEmail: '', lastSyncedAt: '' });
        var driveActive = Boolean(dSt.enabled && dSt.signedIn);
        var ui = settingsUi || {};

        var driveOpen = (typeof ui.driveOpen === 'boolean') ? ui.driveOpen : !driveActive;
        var geminiOpen = (typeof ui.geminiOpen === 'boolean') ? ui.geminiOpen : false;

        var cachedModelsInfo = (global.BackbuchApi && global.BackbuchApi.getCachedGeminiModels)
            ? global.BackbuchApi.getCachedGeminiModels()
            : { models: [{ id: 'gemini-2.5-flash', displayName: 'Gemini 2.5 Flash' }], fetchedAt: '', isLive: false };
        var modelList = (ui.geminiModels && ui.geminiModels.length) ? ui.geminiModels : cachedModelsInfo.models;
        var modelsFetchedAt = ui.geminiModelsFetchedAt || cachedModelsInfo.fetchedAt || '';
        var currentModel = gCfg.model || 'gemini-2.5-flash';
        var currentInList = modelList.some(function (m) { return m.id === currentModel; });
        var useCustomModel = Boolean(ui.forceCustomModel) || !currentInList;

        var modelOptionsHtml = modelList.map(function (m) {
            var label = (m.displayName && m.displayName.toLowerCase() !== m.id.toLowerCase())
                ? (m.id + ' — ' + m.displayName)
                : m.id;
            return '<option value="' + esc(m.id) + '" ' + (!useCustomModel && currentModel === m.id ? 'selected' : '') + '>' + esc(label) + '</option>';
        }).join('')
        + '<option value="__custom__" ' + (useCustomModel ? 'selected' : '') + '>✏️ Anderes Modell manuell eingeben …</option>';

        var backupRows = (backups && backups.length)
            ? backups.map(function (b) {
                var kb = Math.max(1, Math.round((b.sizeBytes || 0) / 1024));
                var restoreKey = b.id || b.name;
                return '<div class="shopping-row">'
                    + '<div style="flex:1;"><strong>' + esc(b.name) + '</strong><div style="font-size:0.8rem;color:var(--text-muted);">Erstellt am ' + esc(b.createdAt) + ' · ' + kb + ' KB</div></div>'
                    + '<button type="button" class="btn btn-outline btn-sm" data-restore-backup="' + esc(restoreKey) + '">↩️ Wiederherstellen</button>'
                    + '</div>';
            }).join('')
            : '<p class="page-subtitle">Noch keine Sicherungen gefunden.</p>';

        var driveBadgeClass = driveActive ? 'pill-sage' : (dSt.enabled ? 'pill-honey' : '');
        var driveBadgeText = driveActive
            ? ('✓ Verbunden' + (dSt.userEmail ? (' · ' + dSt.userEmail) : ''))
            : (dSt.enabled ? 'Sitzung pausiert' : 'Nicht verbunden');

        var originHint = (window.location.origin && window.location.origin !== 'null') ? window.location.origin : 'http://localhost:18425';

        container.innerHTML = ''
            + '<div class="page-header">'
            +   '<div>'
            +     '<h2>Einstellungen</h2>'
            +     '<p class="page-subtitle">Darstellung, Back-Alltag, Datensicherungen und einmalige Cloud-/KI-Verbindungen.</p>'
            +   '</div>'
            + '</div>'

            // CATEGORY 1: DARSTELLUNG & BACK-ALLTAG
            + '<div class="settings-category">'
            +   '<div class="settings-cat-header">'
            +     '<h3 class="settings-cat-title">🎨 Darstellung &amp; Back-Alltag</h3>'
            +     '<span class="settings-cat-hint">Persönliche Vorlieben für den täglichen Gebrauch</span>'
            +   '</div>'
            +   '<section class="card" style="display:flex;flex-direction:column;gap:16px;">'
            +     '<div class="field"><label>Farbstil</label>'
            +       '<div class="chip-row">'
            +         '<button type="button" class="chip ' + (s.theme !== 'dark' ? 'active' : '') + '" data-set-theme="light">☀️ Warmes Backstuben-Design (Hell)</button>'
            +         '<button type="button" class="chip ' + (s.theme === 'dark' ? 'active' : '') + '" data-set-theme="dark">🌙 Abend-Bäckerei (Dunkel)</button>'
            +       '</div>'
            +     '</div>'
            +     '<label class="ingredient-row" style="padding:8px 0;">'
            +       '<input type="checkbox" id="set-round-grams" ' + (s.roundGrams ? 'checked' : '') + '>'
            +       '<span><strong>Gramm &amp; ml ab 100 auf 5er-Schritte runden</strong><span class="ing-note">Beispiel: 148 g wird beim Umrechnen sauber als 150 g angezeigt.</span></span>'
            +     '</label>'
            +     '<label class="ingredient-row" style="padding:8px 0;">'
            +       '<input type="checkbox" id="set-timer-sound" ' + (s.timerSound !== false ? 'checked' : '') + '>'
            +       '<span><strong>Akustisches Klingeln bei abgelaufenem Timer</strong><span class="ing-note">Freundlicher 3-Ton-Küchenwecker ohne externe Audiodateien.</span></span>'
            +     '</label>'
            +     '<div><button type="button" class="btn btn-soft btn-sm" id="btn-test-chime">🔔 Klingelton testen</button></div>'
            +     '<label class="ingredient-row" style="padding:8px 0;">'
            +       '<input type="checkbox" id="set-print-compact" ' + (s.printCompact ? 'checked' : '') + '>'
            +       '<span><strong>Kompakte Rezeptkarte beim Drucken (ca. A5-Breite)</strong><span class="ing-note">Ideal zum Ausschneiden und Abheften in einem kleinen Rezeptordner.</span></span>'
            +     '</label>'
            +   '</section>'
            + '</div>'

            // CATEGORY 2: SICHERUNGEN & DATEN
            + '<div class="settings-category">'
            +   '<div class="settings-cat-header">'
            +     '<h3 class="settings-cat-title">💾 Sicherungen &amp; Daten</h3>'
            +     '<span class="settings-cat-hint">Backups, Export und Wiederherstellung</span>'
            +   '</div>'
            +   '<section class="card" style="display:flex;flex-direction:column;gap:14px;">'
            +     '<div class="alert-box alert-sage"><span>' + (driveActive ? '☁️' : '💾') + '</span><span>' + (driveActive
                    ? '<strong>Zentraler Google-Drive-Speicher aktiv:</strong> Alle Rezepte &amp; Fotos liegen privat in <code>Google Drive / MeinBackbuch/</code> inklusive automatischer täglicher Cloud-Backups.'
                    : (serverOn
                        ? '<strong>Lokale Dateispeicherung aktiv:</strong> Alle Rezepte liegen in <code>data/rezepte.json</code>, Fotos in <code>data/bilder/</code>. Jeden Tag wird automatisch ein Backup angelegt.'
                        : '<strong>Browser-Speicher aktiv:</strong> Verbinde unten Google Drive für automatische Synchronisation zwischen PC und Handy.')) + '</span></div>'
            +     '<div style="display:flex;flex-wrap:wrap;gap:8px;">'
            +       ((serverOn || driveActive) ? '<button type="button" class="btn btn-primary" id="btn-create-backup">💾 Backup jetzt anlegen</button>' : '')
            +       (serverOn ? '<button type="button" class="btn btn-outline" id="btn-open-data-folder">📁 Datenordner öffnen</button>' : '')
            +       '<button type="button" class="btn btn-soft" id="btn-export-json">⬇️ Alle Daten exportieren (JSON)</button>'
            +       '<label class="btn btn-outline" style="cursor:pointer;">⬆️ JSON-Backup importieren<input type="file" id="input-import-json" accept=".json,application/json" class="hidden"></label>'
            +     '</div>'
            +     ((serverOn || driveActive)
                    ? '<div style="margin-top:6px;"><h4 style="font-family:var(--font-sans);margin-bottom:8px;color:var(--text-muted);">' + (driveActive ? 'Google-Drive-Backups' : 'Automatische &amp; manuelle Backups') + '</h4>' + backupRows + '</div>'
                    : '')
            +   '</section>'
            + '</div>'

            // CATEGORY 3: VERBINDUNGEN & EINRICHTUNG (AT THE BOTTOM, COLLAPSIBLE!)
            + '<div class="settings-category">'
            +   '<div class="settings-cat-header">'
            +     '<h3 class="settings-cat-title">🔗 Verbindungen &amp; Einrichtung</h3>'
            +     '<span class="settings-cat-hint">Einmalig einrichten – zum Aufklappen einfach antippen</span>'
            +   '</div>'
            +   '<div class="settings-stack">'

            // 3A. Google Drive Sync
            +     '<details class="card settings-accordion" id="details-gdrive" ' + (driveOpen ? 'open' : '') + '>'
            +       '<summary>'
            +         '<div>'
            +           '<h3 style="font-size:1.12rem;margin:0;">☁️ Google Drive Sync (PC &amp; Android-Handy)</h3>'
            +           '<p class="page-subtitle" style="margin-top:2px;">Eine einzige zentrale Datenbasis in deinem Google Drive (<code>MeinBackbuch/</code>).</p>'
            +         '</div>'
            +         '<div class="settings-acc-right">'
            +           '<span class="pill ' + driveBadgeClass + '">' + esc(driveBadgeText) + '</span>'
            +           '<span class="settings-acc-chevron" aria-hidden="true">▾</span>'
            +         '</div>'
            +       '</summary>'
            +       '<div class="settings-acc-body">'
            +         '<form id="gdrive-config-form" style="display:flex;flex-direction:column;gap:12px;">'
            +           '<div class="field">'
            +             '<label for="set-gdrive-client-id">Google OAuth Client-ID (Webanwendung – siehe <code>docs/GOOGLE_DRIVE_UND_HANDY_SETUP.md</code>)</label>'
            +             '<input type="text" id="set-gdrive-client-id" class="input" placeholder="1234567890-xxxx.apps.googleusercontent.com" value="' + esc(dSt.clientId || '') + '">'
            +             '<span style="font-size:0.78rem;color:var(--text-soft);">Aktuelle App-Adresse für Google Cloud „Autorisierte JavaScript-Ursprünge“: <code>' + esc(originHint) + '</code></span>'
            +           '</div>'
            +           '<div class="field">'
            +             '<label for="set-gdrive-email-hint">Backbuch-Google-Konto (E-Mail-Adresse – verhindert falsches Standard-Konto auf dem Handy)</label>'
            +             '<input type="email" id="set-gdrive-email-hint" class="input" placeholder="mein.backbuch@gmail.com" value="' + esc(dSt.preferredEmail || dSt.userEmail || '') + '" autocomplete="email">'
            +             '<span style="font-size:0.78rem;color:var(--text-soft);">Trage hier die Gmail-Adresse deines Backbuch-Kontos ein, damit Google auf dem Handy nicht automatisch dein privates Hauptkonto auswählt.</span>'
            +           '</div>'
            +           '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">'
            +             '<button type="submit" class="btn btn-primary" id="btn-gdrive-connect">' + (driveActive ? '🔄 Google-Konto wechseln / neu verbinden' : '☁️ Mit Google verbinden') + '</button>'
            +             (driveActive ? '<button type="button" class="btn btn-soft" id="btn-gdrive-sync-now">🔄 Jetzt synchronisieren</button>' : '')
            +             (driveActive && serverOn ? '<button type="button" class="btn btn-sage" id="btn-gdrive-migrate">📤 Lokale Rezepte &amp; Fotos nach Drive übertragen</button>' : '')
            +             (dSt.enabled ? '<button type="button" class="btn btn-danger btn-sm" id="btn-gdrive-disconnect">Trennen (zurück zu Lokal)</button>' : '')
            +           '</div>'
            +           '<div id="gdrive-progress-box" class="alert-box alert-sage hidden"></div>'
            +           (dSt.lastSyncedAt ? '<span style="font-size:0.82rem;color:var(--text-muted);">Letzte Synchronisation: ' + esc(dSt.lastSyncedAt) + '</span>' : '')
            +         '</form>'
            +       '</div>'
            +     '</details>'

            // 3B. Optionale Gemini-API (zukunftssicher mit Live-Modellabruf + Freitext)
            +     '<details class="card settings-accordion" id="details-gemini" ' + (geminiOpen ? 'open' : '') + '>'
            +       '<summary>'
            +         '<div>'
            +           '<h3 style="font-size:1.12rem;margin:0;">🤖 Optionale Gemini-API (1-Klick-Foto-Auslesen)</h3>'
            +           '<p class="page-subtitle" style="margin-top:2px;">Freiwillig für direktes Handschrift-/Foto-Auslesen in der App – Schlüssel bleibt nur lokal auf diesem Gerät.</p>'
            +         '</div>'
            +         '<div class="settings-acc-right">'
            +           '<span class="pill ' + (gCfg.configured ? 'pill-sage' : '') + '">' + (gCfg.configured ? ('✓ Aktiv · ' + esc(currentModel)) : 'Optional · Nicht eingerichtet') + '</span>'
            +           '<span class="settings-acc-chevron" aria-hidden="true">▾</span>'
            +         '</div>'
            +       '</summary>'
            +       '<div class="settings-acc-body">'
            +         '<form id="gemini-config-form" style="display:flex;flex-direction:column;gap:14px;">'
            +           '<div class="field">'
            +             '<label for="set-gemini-key">Gemini-API-Schlüssel (' + (serverOn ? 'gespeichert in <code>data/gemini.key.json</code>' : 'gespeichert nur lokal auf diesem Gerät') + (gCfg.configured ? (' · aktuell: <code>' + esc(gCfg.maskedKey) + '</code>') : '') + ')</label>'
            +             '<input type="password" id="set-gemini-key" class="input" placeholder="' + (gCfg.configured ? 'Neuen Schlüssel eingeben zum Überschreiben …' : 'AIza… (kostenlos über aistudio.google.com)') + '" autocomplete="off">'
            +           '</div>'
            +           '<div class="field">'
            +             '<label for="set-gemini-model">Gemini-Modell (zukunftssicher – jederzeit live aktualisierbar)</label>'
            +             '<div class="model-select-row">'
            +               '<select id="set-gemini-model" class="select">' + modelOptionsHtml + '</select>'
            +               '<button type="button" class="btn btn-soft" id="btn-fetch-gemini-models" title="Lädt alle aktuell für deinen API-Schlüssel verfügbaren Gemini-Modelle direkt von Google">🔄 Modelle live laden</button>'
            +             '</div>'
            +             '<span style="font-size:0.78rem;color:var(--text-soft);">' + (modelsFetchedAt ? ('Live-Modellliste von Google geladen am ' + esc(modelsFetchedAt) + ' (' + modelList.length + ' Modelle).') : 'Standardliste aktiv – klicke auf „Modelle live laden“, um immer alle aktuellen Google-Modelle für deinen Schlüssel abzurufen.') + '</span>'
            +           '</div>'
            +           '<div class="field ' + (useCustomModel ? '' : 'hidden') + '" id="set-gemini-model-custom-wrap">'
            +             '<label for="set-gemini-model-custom">Eigener Modellname (für beliebige neue Google-Modelle)</label>'
            +             '<input type="text" id="set-gemini-model-custom" class="input" placeholder="z. B. gemini-3-flash oder gemini-2.5-pro" value="' + esc(useCustomModel ? currentModel : '') + '">'
            +           '</div>'
            +           '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">'
            +             '<button type="submit" class="btn btn-primary">💾 API-Einstellungen speichern</button>'
            +             (gCfg.configured ? '<button type="button" class="btn btn-danger btn-sm" id="btn-clear-gemini-key">Schlüssel entfernen</button>' : '')
            +             '<span style="font-size:0.8rem;color:var(--text-muted);">Wird niemals in Google Drive, Backups oder GitHub gespeichert.</span>'
            +           '</div>'
            +         '</form>'
            +       '</div>'
            +     '</details>'

            +   '</div>'
            + '</div>';
    }

    /* ============================================================
       9. PRINT SHEET BUILDERS
       ============================================================ */

    function buildRecipePrintHtml(recipe, options) {
        options = options || {};
        var factor = options.scaleFactor || 1;
        var formLabel = options.formLabel || global.BackbuchMath.describeForm(recipe.baseForm);
        var compact = Boolean(options.compact);

        var ingHtml = (recipe.ingredientGroups || []).map(function (grp) {
            return '<div style="margin-bottom:10px;">'
                + '<strong style="color:#C85A32;font-size:9.5pt;text-transform:uppercase;">' + esc(grp.name || 'Zutaten') + '</strong>'
                + '<ul class="print-ing-list">'
                + (grp.items || []).map(function (it) {
                    if (!it.name) return '';
                    var scaled = (it.amount !== null && it.amount !== '' && !isNaN(Number(it.amount))) ? Number(it.amount) * factor : null;
                    var fmt = global.BackbuchMath.formatQuantity(scaled, it.unit, it.name, { roundGrams: options.roundGrams });
                    var qty = fmt.display ? (fmt.display + (it.unit ? ' ' + it.unit : '') + ' ') : '';
                    return '<li>☐ <strong>' + esc(qty) + '</strong>' + esc(it.name) + (it.note ? ' <span style="color:#666;">(' + esc(it.note) + ')</span>' : '') + '</li>';
                }).join('')
                + '</ul></div>';
        }).join('');

        var stepsHtml = '<ol class="print-steps">' + (recipe.steps || []).map(function (st) {
            return '<li>' + esc(st.text) + (st.tip ? '<div style="font-style:italic;color:#555;margin-top:2px;">Tipp: ' + esc(st.tip) + '</div>' : '') + '</li>';
        }).join('') + '</ol>';

        return '<div class="print-card ' + (compact ? 'compact' : '') + '">'
            + '<div class="print-header">'
            +   '<div><h1>' + esc(recipe.title) + '</h1>'
            +   (recipe.subtitle ? '<p style="color:#555;margin-top:3px;">' + esc(recipe.subtitle) + '</p>' : '')
            +   '</div>'
            +   (recipe.image ? renderImageEl(recipe.image, '', 'class="print-photo"') : '')
            + '</div>'
            + '<div class="print-meta">'
            +   '<span><strong>Form/Menge:</strong> ' + esc(formLabel) + (factor !== 1 ? ' (' + global.BackbuchMath.formatGermanNumber(factor, 2) + '×)' : '') + '</span>'
            +   '<span><strong>Vorbereitung:</strong> ' + esc(formatMinutes(recipe.prepMinutes)) + '</span>'
            +   '<span><strong>Backzeit:</strong> ' + esc(formatMinutes(recipe.bakeMinutes)) + '</span>'
            +   (recipe.restMinutes ? '<span><strong>Ruhezeit:</strong> ' + esc(formatMinutes(recipe.restMinutes)) + '</span>' : '')
            +   (recipe.ovenTemp ? '<span><strong>Ofen:</strong> ' + esc(recipe.ovenTemp) + ' °C ' + esc(recipe.ovenMode || '') + '</span>' : '')
            + '</div>'
            + '<div class="print-cols">'
            +   '<div>' + ingHtml + '</div>'
            +   '<div><strong style="color:#C85A32;font-size:9.5pt;text-transform:uppercase;display:block;margin-bottom:6px;">Zubereitung</strong>' + stepsHtml + '</div>'
            + '</div>'
            + '<div class="print-notes-box">'
            +   '<strong style="font-size:9pt;color:#666;">Eigene Notizen:</strong>'
            +   '<div class="print-note-line"></div><div class="print-note-line"></div>'
            + '</div>'
            + '</div>';
    }

    function buildShoppingPrintHtml(list, roundGrams) {
        var open = (list || []).filter(function (i) { return !i.checked; });
        var groups = global.BackbuchShopping.SHOPPING_CATEGORIES.map(function (cat) {
            var items = open.filter(function (i) { return (i.category || 'Sonstiges') === cat; });
            if (!items.length) return '';
            return '<div style="margin-bottom:12px;"><strong style="color:#C85A32;text-transform:uppercase;font-size:10pt;">' + esc(cat) + '</strong><ul class="print-ing-list">'
                + items.map(function (it) {
                    var qty = '';
                    if (it.amount !== null && it.amount !== undefined && it.amount !== '') {
                        var fmt = global.BackbuchMath.formatQuantity(it.amount, it.unit, it.name, { roundGrams: roundGrams });
                        qty = fmt.display + (it.unit ? ' ' + it.unit : '') + ' ';
                    }
                    return '<li>☐ <strong>' + esc(qty) + '</strong>' + esc(it.name) + '</li>';
                }).join('')
                + '</ul></div>';
        }).join('');

        return '<div class="print-card compact"><div class="print-header"><h1>Einkaufsliste</h1><span>Mein Backbuch</span></div>' + (groups || '<p>Keine offenen Einträge.</p>') + '</div>';
    }

    global.BackbuchViews = {
        esc: esc,
        renderImageEl: renderImageEl,
        collectSortedSources: collectSortedSources,
        filterRecipes: filterRecipes,
        renderRecipeCardsHtml: renderRecipeCardsHtml,
        renderRecipesView: renderRecipesView,
        renderRecipeDetailView: renderRecipeDetailView,
        renderRecipeEditorView: renderRecipeEditorView,
        renderCollectionsView: renderCollectionsView,
        collectChronikData: collectChronikData,
        renderChronikView: renderChronikView,
        renderPantryView: renderPantryView,
        renderShoppingView: renderShoppingView,
        renderHelpersView: renderHelpersView,
        renderSettingsView: renderSettingsView,
        buildRecipePrintHtml: buildRecipePrintHtml,
        buildShoppingPrintHtml: buildShoppingPrintHtml
    };
})(window);
