(function (global) {
    'use strict';

    function computeFormArea(form) {
        if (!form) return 1;
        var type = form.type || 'round';
        if (type === 'round') {
            var d = Number(form.diameter) || 26;
            var r = d / 2;
            return Math.PI * r * r;
        }
        if (type === 'rect') {
            var w = Number(form.width) || 30;
            var l = Number(form.length) || 40;
            return w * l;
        }
        if (type === 'loaf') {
            var ll = Number(form.length) || 25;
            var lw = Number(form.width) || 11;
            return ll * lw;
        }
        return Math.max(1, Number(form.count) || 1);
    }

    function describeForm(form) {
        if (!form) return 'Standard';
        if (form.type === 'round') {
            return 'Springform Ø ' + (Number(form.diameter) || 26) + ' cm';
        }
        if (form.type === 'rect') {
            return 'Blech / Form ' + (Number(form.width) || 30) + '×' + (Number(form.length) || 40) + ' cm';
        }
        if (form.type === 'loaf') {
            return 'Kastenform ' + (Number(form.length) || 25) + ' cm';
        }
        return (Number(form.count) || 12) + ' ' + (form.unitLabel || 'Stück');
    }

    function computeFormScale(baseForm, targetForm) {
        if (!baseForm || !targetForm) {
            return { factor: 1, hint: '' };
        }

        var factor = 1;
        if (baseForm.type === 'servings' && targetForm.type === 'servings') {
            factor = Math.max(0.1, (Number(targetForm.count) || 1) / Math.max(1, Number(baseForm.count) || 1));
        } else if (baseForm.type !== 'servings' && targetForm.type !== 'servings') {
            var baseArea = computeFormArea(baseForm);
            var targetArea = computeFormArea(targetForm);
            factor = targetArea / Math.max(1, baseArea);
        } else {
            factor = 1;
        }

        factor = Math.round(factor * 1000) / 1000;

        var hint = '';
        if (baseForm.type === 'round' && targetForm.type === 'rect' && factor >= 1.5) {
            hint = 'Umrechnung auf Blech/rechteckige Form: Der Teig verteilt sich meist flacher – prüfe ca. 10–15 Min. früher mit der Stäbchenprobe!';
        } else if (baseForm.type === 'rect' && targetForm.type === 'round' && factor <= 0.75) {
            hint = 'Vom Blech in die Springform: Wenn der Teig höher eingefüllt wird, kann sich die Backzeit um 5–10 Min. verlängern.';
        } else if (factor < 0.72) {
            hint = 'Deutlich kleinere Form: Backzeit evtl. um 5–15 Min. verkürzen – rechtzeitig die Stäbchenprobe machen.';
        } else if (factor > 1.35) {
            hint = 'Deutlich größere Menge: Je nach Teighöhe die Backzeit beobachten und gegen Ende mit Backpapier abdecken, falls es zu dunkel wird.';
        }

        return { factor: factor, hint: hint };
    }

    function formatGermanNumber(num, decimals) {
        if (typeof decimals === 'number') {
            return num.toFixed(decimals).replace('.', ',').replace(/,0+$/, '').replace(/(,\d*?)0+$/, '$1');
        }
        return String(num).replace('.', ',');
    }

    function toFriendlyFraction(num) {
        var whole = Math.floor(num + 1e-9);
        var frac = num - whole;
        var map = [
            { val: 0, str: '' },
            { val: 0.25, str: '¼' },
            { val: 1 / 3, str: '⅓' },
            { val: 0.5, str: '½' },
            { val: 2 / 3, str: '⅔' },
            { val: 0.75, str: '¾' },
            { val: 1, str: '1' }
        ];

        var best = map[0];
        var minDiff = 99;
        for (var i = 0; i < map.length; i++) {
            var d = Math.abs(frac - map[i].val);
            if (d < minDiff) {
                minDiff = d;
                best = map[i];
            }
        }

        if (minDiff <= 0.085) {
            if (best.str === '1') {
                return String(whole + 1);
            }
            if (whole === 0) {
                return best.str || formatGermanNumber(num, 1);
            }
            return best.str ? (whole + ' ' + best.str) : String(whole);
        }

        return formatGermanNumber(num, 1);
    }

    function formatQuantity(amount, unit, ingredientName, options) {
        if (amount === null || amount === undefined || amount === '' || isNaN(Number(amount))) {
            return { display: '', hint: '' };
        }
        var num = Number(amount);
        if (num <= 0) {
            return { display: '', hint: '' };
        }

        options = options || {};
        var u = (unit || '').trim();
        var uLow = u.toLowerCase();
        var nameLow = (ingredientName || '').toLowerCase();

        var isEgg = /\beier?\b|\beigelb\b|\beiwei[sß]\b/.test(nameLow) && (uLow === '' || uLow === 'stück' || uLow === 'stk' || uLow === 'stk.');
        var hint = '';
        if (isEgg) {
            var fracEgg = Math.abs(num - Math.round(num));
            if (fracEgg > 0.14) {
                var lowEgg = Math.floor(num);
                var highEgg = Math.ceil(num);
                if (lowEgg === 0) {
                    hint = '1 kleines Ei (Gr. S) oder 1 verquirltes Ei anteilig verwenden';
                } else {
                    hint = lowEgg + ' ' + (lowEgg === 1 ? 'Ei' : 'Eier') + ' (Gr. L) oder ' + highEgg + ' Eier (Gr. S)';
                }
                return { display: formatGermanNumber(num, 1), hint: hint };
            }
            return { display: String(Math.round(num)), hint: '' };
        }

        // Weight / Volume units
        if (uLow === 'g' || uLow === 'ml') {
            var rounded;
            if (options.roundGrams) {
                if (num >= 100) rounded = Math.round(num / 5) * 5;
                else if (num >= 15) rounded = Math.round(num);
                else rounded = Math.round(num * 10) / 10;
            } else {
                if (num >= 15) rounded = Math.round(num);
                else rounded = Math.round(num * 10) / 10;
            }
            return { display: formatGermanNumber(rounded, rounded % 1 === 0 ? 0 : 1), hint: '' };
        }

        if (uLow === 'kg' || uLow === 'l') {
            return { display: formatGermanNumber(num, 2), hint: '' };
        }

        // Friendly fractions for TL, EL, Pck., Würfel, Cup, Prise, Stück, etc.
        return { display: toFriendlyFraction(num), hint: '' };
    }

    function convertOven(temp, fromMode) {
        var t = Number(temp);
        if (isNaN(t)) t = 180;
        var oberUnter;

        if (fromMode === 'umluft') {
            oberUnter = t + 20;
        } else if (fromMode === 'fahrenheit') {
            oberUnter = Math.round(((t - 32) * 5) / 9);
        } else if (fromMode === 'gas') {
            var gasToC = { 1: 150, 2: 165, 3: 180, 4: 195, 5: 210, 6: 225, 7: 240, 8: 255 };
            oberUnter = gasToC[Math.min(8, Math.max(1, Math.round(t)))] || 180;
        } else {
            oberUnter = t;
        }

        var umluft = Math.max(50, Math.round(oberUnter - 20));
        var fahrenheit = Math.round((oberUnter * 9) / 5 + 32);

        var gasStufe = 1;
        if (oberUnter >= 250) gasStufe = 8;
        else if (oberUnter >= 235) gasStufe = 7;
        else if (oberUnter >= 220) gasStufe = 6;
        else if (oberUnter >= 205) gasStufe = 5;
        else if (oberUnter >= 190) gasStufe = 4;
        else if (oberUnter >= 175) gasStufe = 3;
        else if (oberUnter >= 160) gasStufe = 2;

        return {
            oberUnter: Math.round(oberUnter),
            umluft: umluft,
            fahrenheit: fahrenheit,
            gasStufe: gasStufe
        };
    }

    function convertMeasurement(value, fromUnit, toUnit, ingredientObj) {
        var val = Number(value);
        if (isNaN(val) || val < 0 || !ingredientObj) return null;

        // Convert source to grams
        var grams;
        switch (fromUnit) {
            case 'g': grams = val; break;
            case 'ml': grams = val * ingredientObj.gPerMl; break;
            case 'tl': grams = val * ingredientObj.gPerTl; break;
            case 'el': grams = val * ingredientObj.gPerEl; break;
            case 'cup': grams = val * ingredientObj.gPerCup; break;
            case 'pck':
                if (!ingredientObj.pkgG) return null;
                grams = val * ingredientObj.pkgG;
                break;
            default: return null;
        }

        // Convert grams to target
        switch (toUnit) {
            case 'g': return grams;
            case 'ml': return grams / ingredientObj.gPerMl;
            case 'tl': return grams / ingredientObj.gPerTl;
            case 'el': return grams / ingredientObj.gPerEl;
            case 'cup': return grams / ingredientObj.gPerCup;
            case 'pck':
                if (!ingredientObj.pkgG) return null;
                return grams / ingredientObj.pkgG;
            default: return null;
        }
    }

    function convertYeast(value, fromType) {
        var v = Number(value);
        if (isNaN(v) || v < 0) v = 0;

        var freshGrams = 0;
        switch (fromType) {
            case 'fresh_g': freshGrams = v; break;
            case 'fresh_cubes': freshGrams = v * 42; break;
            case 'dry_g': freshGrams = v * 3; break;
            case 'dry_packs': freshGrams = v * 21; break;
            default: freshGrams = v;
        }

        var freshCubes = freshGrams / 42;
        var dryGrams = freshGrams / 3;
        var dryPacks = freshGrams / 21;

        // Typical home baking ratio: ~21g fresh yeast for 500g flour (direct dough),
        // or up to 1000g flour for lighter doughs
        var flourDirect = Math.round((freshGrams / 21) * 500 / 25) * 25;
        var overnightFresh = Math.max(1, Math.round((freshGrams * 0.25) * 10) / 10);

        return {
            freshGrams: Math.round(freshGrams * 10) / 10,
            freshCubes: Math.round(freshCubes * 100) / 100,
            dryGrams: Math.round(dryGrams * 10) / 10,
            dryPacks: Math.round(dryPacks * 100) / 100,
            flourDirect: flourDirect,
            overnightFresh: overnightFresh
        };
    }

    global.BackbuchMath = {
        computeFormArea: computeFormArea,
        describeForm: describeForm,
        computeFormScale: computeFormScale,
        formatGermanNumber: formatGermanNumber,
        toFriendlyFraction: toFriendlyFraction,
        formatQuantity: formatQuantity,
        convertOven: convertOven,
        convertMeasurement: convertMeasurement,
        convertYeast: convertYeast
    };
})(window);
