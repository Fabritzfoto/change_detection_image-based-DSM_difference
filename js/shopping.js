(function (global) {
    'use strict';

    var SHOPPING_CATEGORIES = [
        'Backzutaten & Trockenvorräte',
        'Kühlregal & Eier',
        'Obst & Gemüse',
        'Nüsse, Schoko & Gewürze',
        'Sonstiges'
    ];

    function guessSupermarketCategory(name) {
        var s = String(name || '').toLowerCase();
        if (/butter(?!milch)|margarine|milch|sahne|schmand|quark|frischkäse|joghurt|buttermilch|mascarpone|crème|creme\s+fra|eier?\b|eigelb|eiwei[sß]|frischhefe|käse|schinken|speck/.test(s)) {
            return 'Kühlregal & Eier';
        }
        if (/apfel|äpfel|zitrone|limette|orange|kirsch|schattenmorell|beere|erdbeer|himbeer|blaubeer|heidelbeer|johannisbeer|banane|birne|pflaume|zwetschge|rhabarber|aprikose|pfirsich|möhre|karotte|zucchini|kürbis|zwiebel|lauch|spinat|tomate/.test(s)) {
            return 'Obst & Gemüse';
        }
        if (/mandel|nuss|nüsse|haselnuss|walnuss|pekannuss|pistazie|schoko|kuvertüre|kakao|zimt|vanill|kardamom|muskat|nelke|anis|lebkuchen|spekulatius|rosine|cranberr|kokos|marzipan|nougat|krokant|mohn|sesam|kürbiskern|sonnenblumenkern/.test(s)) {
            return 'Nüsse, Schoko & Gewürze';
        }
        if (/mehl|zucker|salz|backpulver|natron|stärke|trockenhefe|hefe|haferflocken|öl|honig|sirup|marmelade|konfitüre|pudding|sahnesteif|gelatine|agar|essig|grieß|paniermehl|keks|löffelbiskuit/.test(s)) {
            return 'Backzutaten & Trockenvorräte';
        }
        return 'Sonstiges';
    }

    function normalizeIngredientName(name) {
        var s = String(name || '').toLowerCase();
        // Remove parenthetical notes like "(weich)", "(Type 405)", "(zimmerwarm)"
        s = s.replace(/\([^)]*\)/g, ' ');
        // Remove common baking state adjectives
        s = s.replace(/\b(weiche?r?|kalte?r?|warme?r?|lauwarme?r?|zimmerwarme?r?|geschmolzene?r?|frische?r?|gemahlene?r?|gehackte?r?|bio|fein|grob|säuerliche?r?|reife?r?|abgetropfte?r?|ungesüßte?r?|flüssige?r?)\b/g, ' ');
        s = s.replace(/[,.;:!?]/g, ' ').replace(/\s+/g, ' ').trim();
        return s;
    }

    function canonicalUnit(unit) {
        var u = String(unit || '').trim().toLowerCase().replace(/\.$/, '');
        if (u === 'gramm' || u === 'g') return 'g';
        if (u === 'kg') return 'kg';
        if (u === 'ml') return 'ml';
        if (u === 'l' || u === 'liter') return 'l';
        if (u === 'el') return 'EL';
        if (u === 'tl') return 'TL';
        if (u === 'pck' || u === 'päckchen') return 'Pck.';
        if (u === 'stück' || u === 'stk' || u === '') return 'Stück';
        return String(unit || '').trim();
    }

    function toBaseMeasure(amount, unit) {
        var u = canonicalUnit(unit);
        var val = Number(amount);
        if (isNaN(val) || val <= 0) return { amount: null, unit: u, dimension: 'none' };
        if (u === 'kg') return { amount: val * 1000, unit: 'g', dimension: 'mass' };
        if (u === 'g') return { amount: val, unit: 'g', dimension: 'mass' };
        if (u === 'l') return { amount: val * 1000, unit: 'ml', dimension: 'vol' };
        if (u === 'ml') return { amount: val, unit: 'ml', dimension: 'vol' };
        return { amount: val, unit: u, dimension: u.toLowerCase() };
    }

    function cleanDisplayIngredient(name) {
        var cleaned = String(name || '').replace(/\s*\((?:weich|zimmerwarm|kalt|lauwarm|sehr weich|in Stückchen|geschmolzen|frisch gepresst)\)/gi, '').trim();
        return cleaned || String(name || '').trim();
    }

    function mergeIngredientsIntoShoppingList(currentList, itemsToAdd, recipeTitle) {
        var list = (currentList || []).map(function (it) {
            return Object.assign({}, it, { sources: (it.sources || []).slice() });
        });

        (itemsToAdd || []).forEach(function (raw) {
            var rawName = String(raw.name || '').trim();
            if (!rawName) return;

            // Skip plain tap water
            var norm = normalizeIngredientName(rawName);
            if (norm === 'wasser') return;

            var base = toBaseMeasure(raw.amount, raw.unit);
            var matched = null;

            for (var i = 0; i < list.length; i++) {
                var existing = list[i];
                var exNorm = normalizeIngredientName(existing.name);
                var exBase = toBaseMeasure(existing.amount, existing.unit);
                if (exNorm === norm && (exBase.dimension === base.dimension || exBase.dimension === 'none' || base.dimension === 'none')) {
                    matched = existing;
                    break;
                }
            }

            if (matched) {
                var exB = toBaseMeasure(matched.amount, matched.unit);
                if (exB.amount !== null && base.amount !== null && exB.dimension === base.dimension) {
                    var sum = Math.round((exB.amount + base.amount) * 100) / 100;
                    if (exB.unit === 'g' && sum >= 1000 && sum % 100 === 0) {
                        matched.amount = sum / 1000;
                        matched.unit = 'kg';
                    } else if (exB.unit === 'ml' && sum >= 1000 && sum % 100 === 0) {
                        matched.amount = sum / 1000;
                        matched.unit = 'l';
                    } else {
                        matched.amount = sum;
                        matched.unit = exB.unit;
                    }
                } else if (exB.amount === null && base.amount !== null) {
                    matched.amount = base.amount;
                    matched.unit = base.unit;
                }
                matched.checked = false;
                if (recipeTitle && matched.sources.indexOf(recipeTitle) === -1) {
                    matched.sources.push(recipeTitle);
                }
            } else {
                list.push({
                    id: 'shop-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
                    name: cleanDisplayIngredient(rawName),
                    amount: base.amount,
                    unit: base.amount !== null ? base.unit : '',
                    category: guessSupermarketCategory(rawName),
                    checked: false,
                    sources: recipeTitle ? [recipeTitle] : []
                });
            }
        });

        return list;
    }

    function formatShoppingListAsText(list) {
        var open = (list || []).filter(function (i) { return !i.checked; });
        if (open.length === 0) return 'Einkaufsliste ist leer.';

        var lines = ['EINKAUFSLISTE (Mein Backbuch)', ''];
        SHOPPING_CATEGORIES.forEach(function (cat) {
            var catItems = open.filter(function (i) { return (i.category || 'Sonstiges') === cat; });
            if (catItems.length === 0) return;
            lines.push('— ' + cat + ' —');
            catItems.forEach(function (item) {
                var qty = '';
                if (item.amount !== null && item.amount !== undefined && item.amount !== '') {
                    var fmt = global.BackbuchMath
                        ? global.BackbuchMath.formatQuantity(item.amount, item.unit, item.name).display
                        : String(item.amount);
                    qty = fmt + (item.unit ? ' ' + item.unit : '') + ' ';
                }
                lines.push('☐ ' + qty + item.name);
            });
            lines.push('');
        });
        return lines.join('\n').trim();
    }

    function tokenizeGermanStem(text) {
        var s = normalizeIngredientName(text)
            .replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss');
        return s.split(/\s+/).filter(function (w) { return w.length >= 2; });
    }

    function ingredientMatchesPantryEntry(ingredientName, pantryTerm) {
        var ingNorm = normalizeIngredientName(ingredientName)
            .replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss');
        var panNorm = normalizeIngredientName(pantryTerm)
            .replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss');

        if (!ingNorm || !panNorm) return false;
        if (ingNorm === panNorm) return true;

        // Guard against false-positive compound words (e.g. Zucker != Puderzucker/Vanillezucker, Butter != Buttermilch)
        if (panNorm === 'zucker' && (ingNorm.indexOf('puder') !== -1 || ingNorm.indexOf('vanill') !== -1 || ingNorm.indexOf('braun') !== -1)) {
            return false;
        }
        if (panNorm === 'butter' && ingNorm.indexOf('buttermilch') !== -1) {
            return false;
        }
        if (panNorm === 'milch' && ingNorm.indexOf('buttermilch') !== -1) {
            return false;
        }

        // Exact token / word-boundary check for short terms like "ei" / "eier" / "ol"
        var panTokens = tokenizeGermanStem(pantryTerm);
        var ingTokens = tokenizeGermanStem(ingredientName);

        var isEggTerm = function (toks) {
            return toks.some(function (t) { return /^(?:bio-?)?eier?$|^eigelb$|^eiweiss$/.test(t); });
        };
        if (isEggTerm(panTokens) || isEggTerm(ingTokens)) {
            return isEggTerm(panTokens) && isEggTerm(ingTokens);
        }

        var isOilTerm = function (toks) {
            return toks.some(function (t) { return /^(?:speise|raps|sonnenblumen|oliven|kokos)?o?el$/.test(t) || /^speiseol$|^ol$/.test(t); });
        };
        if (isOilTerm(panTokens) && isOilTerm(ingTokens)) {
            return true;
        }

        // Safe substring matching only for longer terms (>= 4 chars)
        if (panNorm.length >= 4 && ingNorm.indexOf(panNorm) !== -1) return true;
        if (ingNorm.length >= 4 && panNorm.indexOf(ingNorm) !== -1) return true;

        // Friendly German stem pairs (matched on full tokens, never arbitrary inner substrings)
        var stemGroups = [
            ['apfel', 'aepfel'],
            ['zitrone', 'zitronen', 'zitronensaft', 'bio-zitronen'],
            ['kirsche', 'kirschen', 'schattenmorellen'],
            ['mandel', 'mandeln', 'mandelblattchen'],
            ['nuss', 'nusse', 'haselnuss', 'haselnusse', 'walnuss', 'walnusse'],
            ['beere', 'beeren', 'erdbeeren', 'himbeeren', 'blaubeeren', 'heidelbeeren'],
            ['banane', 'bananen'],
            ['birne', 'birnen'],
            ['pflaume', 'pflaumen', 'zwetschgen'],
            ['schokolade', 'schoko', 'zartbitterschokolade', 'vollmilchschokolade', 'kuverture'],
            ['mehl', 'weizenmehl', 'dinkelmehl', 'roggenmehl', 'dinkelvollkornmehl'],
            ['zucker', 'kristallzucker']
        ];

        for (var g = 0; g < stemGroups.length; g++) {
            var grp = stemGroups[g];
            var pIn = panTokens.some(function (t) { return grp.indexOf(t) !== -1; });
            var iIn = ingTokens.some(function (t) { return grp.indexOf(t) !== -1; });
            if (pIn && iIn) return true;
        }

        // Token-based prefix overlap (min 4-char stem)
        for (var p = 0; p < panTokens.length; p++) {
            var pt = panTokens[p];
            if (pt.length < 4) continue;
            var pStem = pt.replace(/(en|er|es|e|n|s)$/, '');
            if (pStem.length < 4) continue;
            for (var q = 0; q < ingTokens.length; q++) {
                if (ingTokens[q].indexOf(pStem) !== -1) {
                    return true;
                }
            }
        }

        return false;
    }

    function matchRecipesWithPantry(recipes, pantry) {
        var have = [].concat((pantry && pantry.staples) || [], (pantry && pantry.available) || []);
        var results = [];

        (recipes || []).forEach(function (rec) {
            var uniqueItems = [];
            var seenKeys = {};

            (rec.ingredientGroups || []).forEach(function (grp) {
                (grp.items || []).forEach(function (item) {
                    var nm = String(item.name || '').trim();
                    if (!nm) return;
                    var norm = normalizeIngredientName(nm);
                    if (!norm || norm === 'wasser') return;
                    // Skip explicitly optional ingredients when calculating missing items
                    if (item.note && /\boptional\b/i.test(item.note)) return;
                    if (!seenKeys[norm]) {
                        seenKeys[norm] = true;
                        uniqueItems.push(item);
                    }
                });
            });

            var matchedCount = 0;
            var missingItems = [];

            uniqueItems.forEach(function (item) {
                var found = false;
                for (var h = 0; h < have.length; h++) {
                    if (ingredientMatchesPantryEntry(item.name, have[h])) {
                        found = true;
                        break;
                    }
                }
                if (found) matchedCount++;
                else missingItems.push(item);
            });

            var total = uniqueItems.length;
            var percent = total > 0 ? Math.round((matchedCount / total) * 100) : 100;

            results.push({
                recipe: rec,
                percent: percent,
                matchedCount: matchedCount,
                totalCount: total,
                missingItems: missingItems
            });
        });

        results.sort(function (a, b) {
            if (b.percent !== a.percent) return b.percent - a.percent;
            if (a.missingItems.length !== b.missingItems.length) return a.missingItems.length - b.missingItems.length;
            return a.recipe.title.localeCompare(b.recipe.title, 'de');
        });

        return results;
    }

    global.BackbuchShopping = {
        SHOPPING_CATEGORIES: SHOPPING_CATEGORIES,
        guessSupermarketCategory: guessSupermarketCategory,
        normalizeIngredientName: normalizeIngredientName,
        mergeIngredientsIntoShoppingList: mergeIngredientsIntoShoppingList,
        formatShoppingListAsText: formatShoppingListAsText,
        matchRecipesWithPantry: matchRecipesWithPantry
    };
})(window);
