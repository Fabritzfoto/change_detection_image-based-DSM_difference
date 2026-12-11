(function (global) {
    'use strict';

    var FRACTION_MAP = {
        '¼': '0.25',
        '½': '0.5',
        '¾': '0.75',
        '⅓': '0.33',
        '⅔': '0.67',
        '⅛': '0.125'
    };

    var KNOWN_UNITS = [
        'kg', 'g', 'gramm', 'mg',
        'l', 'liter', 'ml', 'cl', 'dl',
        'el', 'esslöffel', 'tl', 'teelöffel',
        'pck', 'pck.', 'päckchen', 'paket', 'beutel',
        'prise', 'prisen', 'messerspitze', 'msp', 'msp.',
        'würfel', 'stück', 'stk', 'stk.', 'st.',
        'tasse', 'tassen', 'cup', 'cups', 'becher',
        'glas', 'gläser', 'dose', 'dosen', 'bund', 'zweig', 'zweige',
        'scheibe', 'scheiben', 'blatt', 'blätter', 'tropfen', 'handvoll'
    ];

    function normalizeUnit(u) {
        if (!u) return '';
        var low = u.toLowerCase().replace(/\.$/, '');
        var map = {
            'gramm': 'g', 'g': 'g',
            'kg': 'kg',
            'liter': 'l', 'l': 'l',
            'ml': 'ml',
            'el': 'EL', 'esslöffel': 'EL',
            'tl': 'TL', 'teelöffel': 'TL',
            'pck': 'Pck.', 'päckchen': 'Pck.', 'paket': 'Pck.', 'beutel': 'Pck.',
            'prise': 'Prise', 'prisen': 'Prisen',
            'msp': 'Msp.', 'messerspitze': 'Msp.',
            'würfel': 'Würfel',
            'stück': 'Stück', 'stk': 'Stück', 'st': 'Stück',
            'tasse': 'Tasse', 'tassen': 'Tassen',
            'cup': 'Cup', 'cups': 'Cups',
            'becher': 'Becher', 'glas': 'Glas', 'gläser': 'Gläser',
            'dose': 'Dose', 'dosen': 'Dosen', 'blatt': 'Blatt', 'blätter': 'Blätter',
            'handvoll': 'Handvoll'
        };
        return map[low] || u;
    }

    function parseLeadingNumber(str) {
        var s = str.trim();
        // Replace unicode fractions with space + decimal
        Object.keys(FRACTION_MAP).forEach(function (ch) {
            s = s.replace(new RegExp('(\\d)\\s*' + ch, 'g'), function (_, d) {
                return String(Number(d) + Number(FRACTION_MAP[ch]));
            });
            s = s.replace(new RegExp(ch, 'g'), FRACTION_MAP[ch]);
        });

        // Match mixed fraction like "1 1/2"
        var mixed = s.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)\b\s*(.*)$/);
        if (mixed) {
            var valMixed = Number(mixed[1]) + (Number(mixed[2]) / Number(mixed[3]));
            return { amount: Math.round(valMixed * 100) / 100, rest: mixed[4] };
        }

        // Match simple fraction like "1/2"
        var frac = s.match(/^(\d+)\s*\/\s*(\d+)\b\s*(.*)$/);
        if (frac) {
            var valFrac = Number(frac[1]) / Number(frac[2]);
            return { amount: Math.round(valFrac * 100) / 100, rest: frac[3] };
        }

        // Match range like "2-3" or "2–3"
        var range = s.match(/^(\d+(?:[.,]\d+)?)\s*[-–]\s*(\d+(?:[.,]\d+)?)\b\s*(.*)$/);
        if (range) {
            var a = Number(range[1].replace(',', '.'));
            return { amount: a, rest: range[3], rangeNote: range[1] + '–' + range[2] };
        }

        // Match standard decimal or integer (even glued to unit like "250g")
        var std = s.match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
        if (std) {
            return { amount: Number(std[1].replace(',', '.')), rest: std[2] };
        }

        return { amount: null, rest: str.trim() };
    }

    function stripLeadingDecor(line) {
        return String(line || '')
            .replace(/^[\s•\-\*–—▪◦·]+/, '')
            .replace(/^(?:[\uD83C-\uDBFF][\uDC00-\uDFFF]|[\u2600-\u27BF]|[\uFE0F\u200D])+\s*/g, '')
            .replace(/^[\s•\-\*–—▪◦·]+/, '')
            .trim();
    }

    function parseIngredientLine(line) {
        var cleaned = stripLeadingDecor(line);
        if (!cleaned) return null;

        var numRes = parseLeadingNumber(cleaned);
        var amount = numRes.amount;
        var rest = numRes.rest || '';
        var unit = '';
        var name = rest;
        var note = '';

        if (rest) {
            var tokenMatch = rest.match(/^([A-Za-zÄÖÜäöüß]+\.?)\s+(.*)$/);
            if (tokenMatch) {
                var candidateUnit = tokenMatch[1].toLowerCase();
                if (KNOWN_UNITS.indexOf(candidateUnit) !== -1 || KNOWN_UNITS.indexOf(candidateUnit.replace(/\.$/, '')) !== -1) {
                    unit = normalizeUnit(tokenMatch[1]);
                    name = tokenMatch[2].trim();
                }
            }
        }

        // Extract trailing note in parentheses, e.g. "Butter (weich)" -> keep short adjectives or split note
        var paren = name.match(/^(.*?)\s*\(([^)]{2,})\)\s*$/);
        if (paren && paren[1].trim().length >= 2) {
            name = paren[1].trim();
            note = paren[2].trim();
        }

        // Also handle comma notes like "Äpfel, geschält und gewürfelt"
        if (!note && name.indexOf(',') !== -1) {
            var parts = name.split(',');
            if (parts[0].trim().length >= 2 && parts.slice(1).join(',').trim().length >= 3) {
                name = parts[0].trim();
                note = parts.slice(1).join(',').trim();
            }
        }

        if (!name && unit) {
            name = unit;
            unit = '';
        }

        if (amount !== null && !unit) {
            unit = 'Stück';
        }

        return {
            amount: amount,
            unit: unit,
            name: name || cleaned,
            note: note
        };
    }

    function detectOvenAndTimes(fullText) {
        var ovenTemp = 180;
        var ovenMode = 'Ober-/Unterhitze';
        var bakeMinutes = 0;
        var prepMinutes = 20;
        var restMinutes = 0;

        var ovenMatch = fullText.match(/(\d{2,3})\s*(?:°\s*C?|Grad(?:\s*C)?)\s*(Umluft|Heißluft|Ober-?\s*\/?\s*Unterhitze|O\/U)?/i);
        if (ovenMatch) {
            var t = Number(ovenMatch[1]);
            if (t >= 80 && t <= 280) {
                ovenTemp = t;
                var m = (ovenMatch[2] || '').toLowerCase();
                if (m.indexOf('umluft') !== -1 || m.indexOf('heißluft') !== -1) {
                    ovenMode = 'Umluft';
                } else {
                    ovenMode = 'Ober-/Unterhitze';
                }
            }
        } else if (/umluft|heißluft/i.test(fullText)) {
            ovenMode = 'Umluft';
        }

        // Explicit labels
        var bakeLabel = fullText.match(/backzeit\s*:?\s*(?:ca\.?\s*)?(\d+)\s*(?:[-–]\s*\d+\s*)?(min|minuten|std|stunden)/i);
        if (bakeLabel) {
            bakeMinutes = Number(bakeLabel[1]) * (/^std/i.test(bakeLabel[2]) ? 60 : 1);
        } else {
            var bakeInline = fullText.match(/(?:ca\.?\s*)?(\d+)\s*(?:[-–]\s*\d+\s*)?(?:min\.?|minuten)\s+(?:goldbraun\s+|goldgelb\s+|knusprig\s+)?backen/i);
            if (bakeInline) {
                bakeMinutes = Number(bakeInline[1]);
            }
        }

        var prepLabel = fullText.match(/(?:arbeitszeit|vorbereitung|zubereitungszeit)\s*:?\s*(?:ca\.?\s*)?(\d+)\s*(min|minuten|std|stunden)/i);
        if (prepLabel) {
            prepMinutes = Number(prepLabel[1]) * (/^std/i.test(prepLabel[2]) ? 60 : 1);
        }

        var restLabel = fullText.match(/(?:ruhezeit|gehzeit|kühlzeit)\s*:?\s*(?:ca\.?\s*)?(\d+(?:[.,]\d+)?)\s*(min|minuten|std|stunden)/i);
        if (restLabel) {
            restMinutes = Math.round(Number(restLabel[1].replace(',', '.')) * (/^std/i.test(restLabel[2]) ? 60 : 1));
        }

        return {
            ovenTemp: ovenTemp,
            ovenMode: ovenMode,
            bakeMinutes: bakeMinutes || 35,
            prepMinutes: prepMinutes || 20,
            restMinutes: restMinutes || 0
        };
    }

    function detectBaseForm(fullText) {
        var spring = fullText.match(/(?:springform|tortenform|tarteform|runde\s+form)[^\n\d]{0,18}(\d{2})\s*cm/i)
            || fullText.match(/Ø\s*(\d{2})\s*cm/i);
        if (spring) {
            var d = Number(spring[1]);
            return { type: 'round', diameter: d, width: d, length: d, count: 12, unitLabel: 'Stücke', label: 'Springform Ø ' + d + ' cm' };
        }

        var loaf = fullText.match(/kastenform[^\n\d]{0,15}(\d{2})\s*cm/i);
        if (loaf) {
            var l = Number(loaf[1]);
            return { type: 'loaf', diameter: l, width: 11, length: l, count: 14, unitLabel: 'Scheiben', label: 'Kastenform ' + l + ' cm' };
        }

        var rect = fullText.match(/(\d{2})\s*[x×]\s*(\d{2})\s*cm/i);
        if (rect) {
            var w = Math.min(Number(rect[1]), Number(rect[2]));
            var len = Math.max(Number(rect[1]), Number(rect[2]));
            return { type: 'rect', diameter: 26, width: w, length: len, count: 20, unitLabel: 'Stücke', label: 'Form ' + w + '×' + len + ' cm' };
        }

        if (/backblech/i.test(fullText)) {
            return { type: 'rect', diameter: 26, width: 30, length: 40, count: 20, unitLabel: 'Stücke', label: 'Backblech 30×40 cm' };
        }

        var countMatch = fullText.match(/(?:für\s+|ca\.?\s*)?(\d{1,3})\s*(muffins|cupcakes|plätzchen|kekse|kipferl|brötchen|schnecken|stücke|portionen)/i);
        if (countMatch) {
            var c = Number(countMatch[1]);
            var uLabel = countMatch[2].charAt(0).toUpperCase() + countMatch[2].slice(1);
            return { type: 'servings', diameter: 26, width: 30, length: 40, count: c, unitLabel: uLabel, label: c + ' ' + uLabel };
        }

        return { type: 'round', diameter: 26, width: 26, length: 26, count: 12, unitLabel: 'Stücke', label: 'Springform Ø 26 cm' };
    }

    function looksLikeIngredient(line) {
        var s = stripLeadingDecor(line);
        if (!s || s.length > 95) return false;
        if (/^\d+\s*\.\s+[A-ZÄÖÜ]/.test(s)) return false; // Likely numbered step "1. Backofen vorheizen..."
        if (/^(?:\d|¼|½|¾|⅓|⅔)/.test(s)) return true;
        if (/^(?:etwas|einige|wenig|prise|prisen|nach\s+bedarf|abrieb)\b/i.test(s)) return true;
        return false;
    }

    function parseRecipeText(rawText) {
        var text = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
        if (!text) {
            return null;
        }

        var lines = text.split('\n').map(function (l) { return l.trim(); });
        var title = 'Importiertes Rezept';
        var startIdx = 0;

        for (var i = 0; i < lines.length; i++) {
            if (!lines[i]) continue;
            if (!/^zutaten\b/i.test(lines[i]) && !looksLikeIngredient(lines[i])) {
                title = lines[i].replace(/^#+\s*/, '').replace(/:$/, '').trim();
                startIdx = i + 1;
            }
            break;
        }

        var mode = 'auto'; // 'ingredients' | 'steps' | 'auto'
        var groups = [];
        var currentGroup = { name: 'Zutaten', items: [] };
        var steps = [];

        for (var j = startIdx; j < lines.length; j++) {
            var line = lines[j];
            if (!line) continue;

            // Section headers
            if (/^(?:zutaten(?:\s+für.*)?)\s*:?$/i.test(line)) {
                mode = 'ingredients';
                var customName = line.replace(/:$/, '').trim();
                if (currentGroup.items.length > 0) {
                    groups.push(currentGroup);
                    currentGroup = { name: customName, items: [] };
                } else {
                    currentGroup.name = customName;
                }
                continue;
            }

            if (/^(?:zubereitung|anleitung|schritte|so\s+geht'?s|vorgehen)\s*:?$/i.test(line)) {
                mode = 'steps';
                continue;
            }

            // Ingredient sub-group header like "Für den Teig:" or "Für die Streusel:"
            if (/^für\s+.+:?$/i.test(line) && line.length < 55 && !/[.!?]$/.test(line)) {
                if (mode !== 'steps') {
                    mode = 'ingredients';
                    if (currentGroup.items.length > 0) {
                        groups.push(currentGroup);
                    }
                    currentGroup = { name: line.replace(/:$/, '').trim(), items: [] };
                    continue;
                }
            }

            // Skip pure hashtag clouds (e.g. from Instagram captions)
            if (/^(?:#[A-Za-zÄÖÜäöüß0-9_]+\s*)+$/.test(line)) {
                continue;
            }

            // Skip metadata-only summary lines like "Backzeit: 45 Min"
            if (/^(?:backzeit|arbeitszeit|vorbereitung|ruhezeit|gehzeit|portionen|schwierigkeit|ofen|temperatur)\s*:/i.test(line)) {
                continue;
            }

            if (mode === 'steps') {
                var cleanStep = line.replace(/^\d+\s*[.)]\s*/, '').replace(/^[\-\*•]\s*/, '').trim();
                if (cleanStep.length >= 6) {
                    steps.push({ text: cleanStep, tip: '' });
                }
                continue;
            }

            if (mode === 'ingredients') {
                if (/^\d+\s*[.)]\s+[A-ZÄÖÜ]/.test(line) || line.length > 95) {
                    mode = 'steps';
                    steps.push({ text: line.replace(/^\d+\s*[.)]\s*/, '').trim(), tip: '' });
                } else {
                    var parsedItem = parseIngredientLine(line);
                    if (parsedItem) currentGroup.items.push(parsedItem);
                }
                continue;
            }

            // Auto mode: decide per line
            if (looksLikeIngredient(line)) {
                var autoItem = parseIngredientLine(line);
                if (autoItem) currentGroup.items.push(autoItem);
            } else if (line.length > 25 || /^\d+\s*[.)]\s*/.test(line)) {
                if (currentGroup.items.length > 0) {
                    mode = 'steps';
                }
                steps.push({ text: line.replace(/^\d+\s*[.)]\s*/, '').trim(), tip: '' });
            }
        }

        if (currentGroup.items.length > 0) {
            groups.push(currentGroup);
        }

        if (groups.length === 0) {
            groups.push({ name: 'Zutaten', items: [{ amount: null, unit: '', name: '', note: '' }] });
        }
        if (steps.length === 0) {
            steps.push({ text: '', tip: '' });
        }

        var meta = detectOvenAndTimes(text);
        var form = detectBaseForm(text);

        return {
            title: title,
            subtitle: '',
            category: 'kuchen',
            collections: [],
            tags: [],
            favorite: false,
            rating: 5,
            difficulty: 'Mittel',
            prepMinutes: meta.prepMinutes,
            bakeMinutes: meta.bakeMinutes,
            restMinutes: meta.restMinutes,
            ovenTemp: meta.ovenTemp,
            ovenMode: meta.ovenMode,
            baseForm: form,
            ingredientGroups: groups,
            steps: steps,
            image: '',
            originalScan: '',
            bakeLog: [],
            source: 'Schnell-Import',
            sourceUrl: ''
        };
    }

    global.BackbuchParser = {
        parseIngredientLine: parseIngredientLine,
        parseRecipeText: parseRecipeText
    };
})(window);
