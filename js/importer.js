(function (global) {
    'use strict';

    var SCHEMA_VERSION = 'backbuch-recipe-v1';

    var SCHEMA_SNIPPET = [
        '{',
        '  "schemaVersion": "backbuch-recipe-v1",',
        '  "recipes": [',
        '    {',
        '      "title": "Name des Rezepts",',
        '      "subtitle": "Kurze Beschreibung in 1 Satz",',
        '      "category": "kuchen | blech | plaetzchen | hefe | brot | muffins | herzhaft | dessert",',
        '      "difficulty": "Leicht | Mittel | Anspruchsvoll",',
        '      "tags": ["Stichwort1", "Stichwort2"],',
        '      "prepMinutes": 20,',
        '      "bakeMinutes": 45,',
        '      "restMinutes": 0,',
        '      "ovenTemp": 180,',
        '      "ovenMode": "Ober-/Unterhitze | Umluft | Ohne Backen",',
        '      "baseForm": {',
        '        "type": "round | rect | loaf | servings",',
        '        "diameter": 26,',
        '        "width": 30,',
        '        "length": 40,',
        '        "count": 12,',
        '        "unitLabel": "Stück"',
        '      },',
        '      "source": "Name / @InstagramAccount / Kochbuch S. 12",',
        '      "sourceUrl": "https://... (optional)",',
        '      "ingredientGroups": [',
        '        {',
        '          "name": "Für den Teig",',
        '          "items": [',
        '            { "amount": 250, "unit": "g", "name": "Weizenmehl (Type 405)", "note": "optional" }',
        '          ]',
        '        }',
        '      ],',
        '      "steps": [',
        '        { "text": "Klar formulierter Schritt auf Deutsch.", "tip": "Optionaler Tipp oder leer" }',
        '      ],',
        '      "notes": "Optionale Anmerkung (z. B. [bitte prüfen] bei schwer lesbarer Handschrift)"',
        '    }',
        '  ]',
        '}'
    ].join('\n');

    var GEMINI_PROMPTS = {
        reel: {
            id: 'reel',
            title: '📱 Prompt für Instagram Reel / Video',
            subtitle: 'Für Gemini Web-Chat: Reel-Video, Screenshots oder Link + Text anhängen und diesen Prompt senden.',
            text: [
                'Extrahiere das Backrezept aus diesem Instagram Reel (Video, gesprochener Text, eingeblendeter Text und/oder Beschreibung) für mein Programm „Mein Backbuch“.',
                '',
                'Wichtige Regeln:',
                '- Gib AUSSCHLIESSLICH einen gültigen JSON-Codeblock (```json ... ```) im untenstehenden Format aus – ohne langen Text davor oder danach.',
                '- Übersetze fremdsprachige Rezepte sauber ins Deutsche und nutze deutsche Einheiten (g, ml, EL, TL, Pck., Prise, Stück).',
                '- Bei US-Cups oder °F rechne sinnvoll in Gramm/ml und °C um (Originalmaß kannst du kurz in "note" vermerken).',
                '- Wenn im Video eine Backform genannt oder gezeigt wird (z. B. Springform 26 cm, Kastenform, Blech, 12 Muffins), trage sie passend in "baseForm" ein.',
                '- Trage den Instagram-Account (z. B. @name) in "source" und den Reel-Link (falls vorhanden) in "sourceUrl" ein.',
                '- Wenn eine Menge nur geschätzt oder undeutlich ist, markiere sie kurz mit "[bitte prüfen]" im Feld "note".',
                '- "amount" muss eine Zahl (z. B. 250 oder 0.5) oder null sein.',
                '',
                'Ziel-Format:',
                '```json',
                SCHEMA_SNIPPET,
                '```'
            ].join('\n')
        },
        handwriting: {
            id: 'handwriting',
            title: '✍️ Prompt für handgeschriebenes Kochbuch / Foto',
            subtitle: 'Für Gemini Web-Chat: Foto(s) deiner handgeschriebenen Seite(n) anhängen – erkennt auch mehrere Rezepte pro Seite!',
            text: [
                'Lies das bzw. alle Backrezepte auf dem angehängten Foto aus meinem handgeschriebenen Kochbuch sorgfältig aus und wandle sie in das JSON-Format für „Mein Backbuch“ um.',
                '',
                'Wichtige Regeln:',
                '- Gib AUSSCHLIESSLICH einen gültigen JSON-Codeblock (```json ... ```) im untenstehenden Format aus.',
                '- Falls auf dem Foto MEHRERE Rezepte stehen (z. B. auf einer Doppelseite), gib ALLE Rezepte als Einträge im Array "recipes" aus!',
                '- Übersetze alte Maße behutsam in moderne Einheiten (z. B. 1 Pfund -> 500 g, ½ Pfd -> 250 g, 1 Messerspitze -> 1 Msp.) und behalte den Originalbegriff bei Bedarf kurz in "note".',
                '- Korrigiere offensichtliche Rechtschreibfehler, aber erfinde KEINE fehlenden Zutaten dazu. Schwer lesbare Wörter oder unsichere Zahlen markiere direkt mit "[bitte prüfen]".',
                '- Trenne Zutatengruppen sauber (z. B. "Für den Teig", "Für den Belag", "Für den Guss").',
                '- Formuliere knappe Stichwort-Anleitungen aus der Handschrift als klare, gut lesbare Schritte auf Deutsch.',
                '- "amount" muss eine Zahl (z. B. 250 oder 0.5) oder null sein.',
                '',
                'Ziel-Format:',
                '```json',
                SCHEMA_SNIPPET,
                '```'
            ].join('\n')
        },
        gem: {
            id: 'gem',
            title: '🌟 Dauer-Anweisung für eigenen Gemini Gem / Agent',
            subtitle: 'Einmal als Gemini Gem („Mein Backbuch-Assistent“) speichern – danach einfach nur noch Fotos, Reels oder Links hineinwerfen!',
            text: [
                'Du bist mein persönlicher „Mein Backbuch“-Import-Assistent.',
                'Immer wenn ich dir ein Foto (z. B. aus einem handgeschriebenen Kochbuch oder einer Zeitschrift), ein Video/Instagram-Reel, Screenshots, einen Link oder freien Rezepttext schicke, wandelst du alle darin enthaltenen Backrezepte direkt in das „backbuch-recipe-v1“-JSON-Format um.',
                '',
                'Deine festen Regeln:',
                '1. Antworte immer mit einem einzigen, direkt kopierbaren ```json ... ``` Codeblock im Schema "backbuch-recipe-v1".',
                '2. Enthält die Vorlage mehrere Rezepte (z. B. zwei Rezepte auf einer Buchseite), füge alle in das Array "recipes" ein.',
                '3. Alles auf Deutsch mit klaren deutschen Einheiten (g, kg, ml, l, EL, TL, Pck., Prise, Msp., Stück, Würfel). Alte Maße (Pfund -> 500 g) oder US-Maße (Cups/°F) sinnvoll umrechnen und kurz in "note" vermerken.',
                '4. Erfinde nichts hinzu: unleserliche oder im Video ungenannte Angaben mit "[bitte prüfen]" markieren.',
                '5. "category" muss genau einer dieser Werte sein: "kuchen", "blech", "plaetzchen", "hefe", "brot", "muffins", "herzhaft", "dessert".',
                '6. "ovenMode" muss sein: "Ober-/Unterhitze", "Umluft" oder "Ohne Backen".',
                '7. "baseForm.type" muss sein: "round" (mit diameter in cm), "rect" (mit width & length in cm), "loaf" (mit length in cm) oder "servings" (mit count & unitLabel).',
                '8. "amount" ist immer eine Zahl (Dezimalpunkt, z. B. 0.5) oder null.',
                '',
                'Verbindliches Ziel-Schema:',
                '```json',
                SCHEMA_SNIPPET,
                '```'
            ].join('\n')
        }
    };

    function mapCategory(rawCat) {
        var valid = ['kuchen', 'blech', 'plaetzchen', 'hefe', 'brot', 'muffins', 'herzhaft', 'dessert'];
        var s = String(rawCat || '').toLowerCase().trim();
        if (valid.indexOf(s) !== -1) return s;
        if (/blech/.test(s)) return 'blech';
        if (/plätz|plaetz|keks|cookie|kipferl|lebkuchen|makron/.test(s)) return 'plaetzchen';
        if (/hefe|schnecke|zopf|brioche|stollen|berliner|krapfen|hörnchen/.test(s)) return 'hefe';
        if (/brot|brötchen|semmel|baguette|focaccia|ciabatta|sauerteig/.test(s)) return 'brot';
        if (/muffin|cupcake|brownie/.test(s)) return 'muffins';
        if (/herzhaft|quiche|pizza|zwiebel|salzig|flammkuchen|pikant/.test(s)) return 'herzhaft';
        if (/dessert|creme|tiramisu|pudding|mousse|eis|nachtisch/.test(s)) return 'dessert';
        return 'kuchen';
    }

    function mapDifficulty(raw) {
        var s = String(raw || '').toLowerCase();
        if (/leicht|einfach|easy|simpel/.test(s)) return 'Leicht';
        if (/anspruch|schwer|hard|profi/.test(s)) return 'Anspruchsvoll';
        return 'Mittel';
    }

    function mapOvenMode(raw) {
        var s = String(raw || '').toLowerCase();
        if (/umluft|heißluft|heissluft|fan|convection/.test(s)) return 'Umluft';
        if (/ohne|kein|no.?bake|kühl/.test(s)) return 'Ohne Backen';
        return 'Ober-/Unterhitze';
    }

    function parseFlexibleAmount(val) {
        if (val === null || val === undefined || val === '') return null;
        if (typeof val === 'number') return isNaN(val) ? null : val;
        var s = String(val).trim().replace(',', '.');
        var fracMap = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 0.33, '⅔': 0.67, '⅛': 0.125 };
        if (fracMap[s] !== undefined) return fracMap[s];
        var mixed = s.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
        if (mixed) return Math.round((Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3])) * 100) / 100;
        var frac = s.match(/^(\d+)\s*\/\s*(\d+)$/);
        if (frac) return Math.round((Number(frac[1]) / Number(frac[2])) * 100) / 100;
        var n = Number(s);
        return isNaN(n) ? null : n;
    }

    function normalizeBaseForm(rawForm) {
        var f = rawForm && typeof rawForm === 'object' ? rawForm : {};
        var type = String(f.type || '').toLowerCase();
        if (type !== 'round' && type !== 'rect' && type !== 'loaf' && type !== 'servings') {
            var lbl = String(f.label || '').toLowerCase();
            if (/kasten/.test(lbl)) type = 'loaf';
            else if (/blech|auflauf|rechteck|×|x/.test(lbl)) type = 'rect';
            else if (/stück|muffin|kipferl|plätzchen|portion|schnecken|brötchen/.test(lbl)) type = 'servings';
            else type = 'round';
        }
        var out = {
            type: type,
            diameter: Number(f.diameter) || 26,
            width: Number(f.width) || (type === 'loaf' ? 11 : 30),
            length: Number(f.length) || (type === 'loaf' ? 25 : 40),
            count: Number(f.count) || 12,
            unitLabel: String(f.unitLabel || 'Stück').trim() || 'Stück'
        };
        out.label = (f.label && String(f.label).trim()) || (global.BackbuchMath ? global.BackbuchMath.describeForm(out) : 'Springform Ø 26 cm');
        return out;
    }

    function normalizeSingleRecipe(raw, defaults) {
        defaults = defaults || {};
        var now = new Date().toISOString();
        var r = raw && typeof raw === 'object' ? raw : {};

        // Ingredient groups (support both grouped and flat array!)
        var groups = [];
        if (Array.isArray(r.ingredientGroups) && r.ingredientGroups.length > 0) {
            r.ingredientGroups.forEach(function (g) {
                var items = (Array.isArray(g.items) ? g.items : []).map(function (it) {
                    if (typeof it === 'string') {
                        return global.BackbuchParser ? global.BackbuchParser.parseIngredientLine(it) : { amount: null, unit: '', name: it, note: '' };
                    }
                    return {
                        amount: parseFlexibleAmount(it.amount),
                        unit: String(it.unit || '').trim(),
                        name: String(it.name || '').trim(),
                        note: String(it.note || '').trim()
                    };
                }).filter(function (x) { return x && x.name; });
                if (items.length > 0) {
                    groups.push({ name: String(g.name || 'Zutaten').trim(), items: items });
                }
            });
        } else if (Array.isArray(r.ingredients) && r.ingredients.length > 0) {
            var flatItems = r.ingredients.map(function (it) {
                if (typeof it === 'string') {
                    return global.BackbuchParser ? global.BackbuchParser.parseIngredientLine(it) : { amount: null, unit: '', name: it, note: '' };
                }
                return {
                    amount: parseFlexibleAmount(it.amount),
                    unit: String(it.unit || '').trim(),
                    name: String(it.name || '').trim(),
                    note: String(it.note || '').trim()
                };
            }).filter(function (x) { return x && x.name; });
            if (flatItems.length > 0) {
                groups.push({ name: 'Zutaten', items: flatItems });
            }
        }
        if (groups.length === 0) {
            groups.push({ name: 'Zutaten', items: [{ amount: null, unit: '', name: '', note: '' }] });
        }

        // Steps (support both { text, tip } and plain strings)
        var rawSteps = Array.isArray(r.steps) ? r.steps : (Array.isArray(r.instructions) ? r.instructions : []);
        var steps = rawSteps.map(function (st) {
            if (typeof st === 'string') return { text: st.trim(), tip: '' };
            return {
                text: String(st.text || st.step || '').trim(),
                tip: String(st.tip || '').trim()
            };
        }).filter(function (s) { return s.text; });

        if (r.notes && String(r.notes).trim()) {
            var noteStr = String(r.notes).trim();
            if (steps.length > 0 && !steps[steps.length - 1].tip) {
                steps[steps.length - 1].tip = noteStr;
            } else {
                steps.push({ text: 'Hinweis: ' + noteStr, tip: '' });
            }
        }
        if (steps.length === 0) {
            steps.push({ text: '', tip: '' });
        }

        // Tags
        var tags = Array.isArray(r.tags)
            ? r.tags.map(function (t) { return String(t || '').trim().replace(/^#/, ''); }).filter(Boolean)
            : [];

        // Check for "[bitte prüfen]" markers
        var reviewHints = [];
        var blob = JSON.stringify(r);
        if (/\[bitte prüfen\]|\[unleserlich\]/i.test(blob)) {
            reviewHints.push('Einige Stellen wurden mit „[bitte prüfen]“ markiert – bitte kurz kontrollieren.');
        }

        var recipe = {
            id: 'rec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
            title: String(r.title || r.name || defaults.title || 'Importiertes Rezept').trim(),
            subtitle: String(r.subtitle || r.description || '').trim(),
            category: mapCategory(r.category || defaults.category),
            collections: Array.isArray(r.collections) ? r.collections.slice() : [],
            tags: tags,
            favorite: Boolean(r.favorite),
            rating: Math.max(0, Math.min(5, Number(r.rating) || 5)),
            difficulty: mapDifficulty(r.difficulty),
            prepMinutes: Math.max(0, Math.round(Number(r.prepMinutes) || 0)),
            bakeMinutes: Math.max(0, Math.round(Number(r.bakeMinutes) || 0)),
            restMinutes: Math.max(0, Math.round(Number(r.restMinutes) || 0)),
            ovenTemp: Math.max(0, Math.round(Number(r.ovenTemp) || 0)),
            ovenMode: mapOvenMode(r.ovenMode),
            baseForm: normalizeBaseForm(r.baseForm),
            ingredientGroups: groups,
            steps: steps,
            image: String(r.image || defaults.image || '').trim(),
            originalScan: String(r.originalScan || defaults.originalScan || '').trim(),
            bakeLog: Array.isArray(r.bakeLog) ? r.bakeLog.slice() : [],
            source: String(r.source || defaults.source || 'KI-Import').trim(),
            sourceUrl: String(r.sourceUrl || defaults.sourceUrl || '').trim(),
            createdAt: now,
            updatedAt: now
        };

        return { recipe: recipe, warnings: reviewHints };
    }

    function extractJsonFromAiResponse(rawText) {
        var text = String(rawText || '').trim();
        if (!text) return null;

        // 1. Try direct JSON.parse
        try {
            return JSON.parse(text);
        } catch (e) { }

        // 2. Try fenced code block ```json ... ``` or ``` ... ```
        var fenceRegex = /```(?:json)?\s*([\s\S]*?)```/gi;
        var match;
        while ((match = fenceRegex.exec(text)) !== null) {
            try {
                return JSON.parse(match[1].trim());
            } catch (e2) { }
        }

        // 3. Try outermost { ... } or [ ... ]
        var firstBrace = text.indexOf('{');
        var firstBracket = text.indexOf('[');
        var start = -1;
        var endChar = '}';
        if (firstBracket !== -1 && (firstBrace === -1 || firstBracket < firstBrace)) {
            start = firstBracket;
            endChar = ']';
        } else if (firstBrace !== -1) {
            start = firstBrace;
            endChar = '}';
        }
        if (start !== -1) {
            var end = text.lastIndexOf(endChar);
            if (end > start) {
                try {
                    return JSON.parse(text.substring(start, end + 1));
                } catch (e3) { }
            }
        }

        return null;
    }

    function normalizeImportedRecipes(payloadOrText, defaults) {
        var data = typeof payloadOrText === 'string'
            ? extractJsonFromAiResponse(payloadOrText)
            : payloadOrText;

        if (!data || typeof data !== 'object') {
            return { ok: false, error: 'Kein gültiges Rezept-JSON erkannt. Bitte den kompletten JSON-Block aus Gemini einfügen.', recipes: [], warnings: [] };
        }

        var rawList = [];
        if (Array.isArray(data)) {
            rawList = data;
        } else if (Array.isArray(data.recipes)) {
            rawList = data.recipes;
        } else if (data.recipe && typeof data.recipe === 'object') {
            rawList = [data.recipe];
        } else if (data.title || data.name || data.ingredientGroups || data.ingredients) {
            rawList = [data];
        }

        if (rawList.length === 0) {
            return { ok: false, error: 'Im JSON wurden keine Rezepte gefunden.', recipes: [], warnings: [] };
        }

        var normalized = [];
        var allWarnings = [];
        rawList.forEach(function (item) {
            var res = normalizeSingleRecipe(item, defaults);
            normalized.push(res.recipe);
            res.warnings.forEach(function (w) {
                if (allWarnings.indexOf(w) === -1) allWarnings.push(w);
            });
        });

        return { ok: true, recipes: normalized, warnings: allWarnings };
    }

    function parseIsoDurationMinutes(iso) {
        if (!iso) return 0;
        var m = String(iso).match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i);
        if (!m) return 0;
        var days = Number(m[1]) || 0;
        var hours = Number(m[2]) || 0;
        var mins = Number(m[3]) || 0;
        return (days * 1440) + (hours * 60) + mins;
    }

    function findRecipeNodeInJsonLd(node) {
        if (!node || typeof node !== 'object') return null;
        if (Array.isArray(node)) {
            for (var i = 0; i < node.length; i++) {
                var f = findRecipeNodeInJsonLd(node[i]);
                if (f) return f;
            }
            return null;
        }
        var t = node['@type'];
        var isRecipe = (typeof t === 'string' && t.toLowerCase() === 'recipe')
            || (Array.isArray(t) && t.some(function (x) { return String(x).toLowerCase() === 'recipe'; }));
        if (isRecipe) return node;
        if (Array.isArray(node['@graph'])) {
            return findRecipeNodeInJsonLd(node['@graph']);
        }
        return null;
    }

    function flattenSchemaInstructions(instr) {
        var out = [];
        if (!instr) return out;
        if (typeof instr === 'string') {
            instr.split(/\n+/).forEach(function (line) {
                var c = line.trim();
                if (c) out.push({ text: c, tip: '' });
            });
            return out;
        }
        if (Array.isArray(instr)) {
            instr.forEach(function (item) {
                if (typeof item === 'string') {
                    var c = item.trim();
                    if (c) out.push({ text: c, tip: '' });
                } else if (item && typeof item === 'object') {
                    if (Array.isArray(item.itemListElement)) {
                        out = out.concat(flattenSchemaInstructions(item.itemListElement));
                    } else if (item.text) {
                        out.push({ text: String(item.text).trim(), tip: '' });
                    }
                }
            });
        } else if (typeof instr === 'object' && instr.text) {
            out.push({ text: String(instr.text).trim(), tip: '' });
        }
        return out;
    }

    function extractSchemaImageUrl(imgField) {
        if (!imgField) return '';
        if (typeof imgField === 'string') return imgField;
        if (Array.isArray(imgField)) return extractSchemaImageUrl(imgField[0]);
        if (typeof imgField === 'object') return imgField.url || imgField.contentUrl || '';
        return '';
    }

    function parseSchemaOrgRecipe(jsonLdBlocks, pageMeta) {
        pageMeta = pageMeta || {};
        var recipeNode = null;

        for (var i = 0; i < (jsonLdBlocks || []).length; i++) {
            try {
                var parsed = JSON.parse(jsonLdBlocks[i]);
                recipeNode = findRecipeNodeInJsonLd(parsed);
                if (recipeNode) break;
            } catch (e) { }
        }
        if (!recipeNode) return null;

        var rawIngs = Array.isArray(recipeNode.recipeIngredient) ? recipeNode.recipeIngredient : [];
        var items = rawIngs.map(function (line) {
            return global.BackbuchParser
                ? global.BackbuchParser.parseIngredientLine(String(line))
                : { amount: null, unit: '', name: String(line), note: '' };
        }).filter(function (x) { return x && x.name; });

        var steps = flattenSchemaInstructions(recipeNode.recipeInstructions);
        var combinedText = [recipeNode.name, recipeNode.description, recipeNode.recipeYield]
            .concat(steps.map(function (s) { return s.text; }))
            .join('\n');

        var parsedHints = global.BackbuchParser ? global.BackbuchParser.parseRecipeText(combinedText) : null;
        var prepMin = parseIsoDurationMinutes(recipeNode.prepTime) || (parsedHints ? parsedHints.prepMinutes : 20);
        var cookMin = parseIsoDurationMinutes(recipeNode.cookTime) || (parsedHints ? parsedHints.bakeMinutes : 35);

        var authorName = '';
        if (typeof recipeNode.author === 'string') authorName = recipeNode.author;
        else if (recipeNode.author && recipeNode.author.name) authorName = recipeNode.author.name;
        else if (Array.isArray(recipeNode.author) && recipeNode.author[0] && recipeNode.author[0].name) authorName = recipeNode.author[0].name;

        var tags = [];
        if (typeof recipeNode.keywords === 'string') {
            tags = recipeNode.keywords.split(',').map(function (k) { return k.trim(); }).filter(Boolean).slice(0, 6);
        } else if (Array.isArray(recipeNode.keywords)) {
            tags = recipeNode.keywords.map(function (k) { return String(k).trim(); }).filter(Boolean).slice(0, 6);
        }

        var res = normalizeSingleRecipe({
            title: recipeNode.name || pageMeta.ogTitle || pageMeta.pageTitle || 'Web-Rezept',
            subtitle: recipeNode.description || '',
            category: recipeNode.recipeCategory || 'kuchen',
            tags: tags,
            prepMinutes: prepMin,
            bakeMinutes: cookMin,
            ovenTemp: parsedHints ? parsedHints.ovenTemp : 180,
            ovenMode: parsedHints ? parsedHints.ovenMode : 'Ober-/Unterhitze',
            baseForm: parsedHints ? parsedHints.baseForm : undefined,
            ingredientGroups: [{ name: 'Zutaten', items: items }],
            steps: steps,
            source: authorName || 'Website-Import',
            sourceUrl: pageMeta.finalUrl || pageMeta.url || ''
        });

        return {
            recipe: res.recipe,
            imageUrl: extractSchemaImageUrl(recipeNode.image) || pageMeta.ogImage || ''
        };
    }

    function parseInstagramCaption(captionText, reelUrl, ogTitle) {
        var raw = String(captionText || '').trim();
        if (!raw) return null;

        // Extract @account from caption or ogTitle ("Name (@handle) on Instagram: ...")
        var handle = '';
        var handleMatch = (ogTitle || '').match(/@([a-zA-Z0-9._]+)/) || raw.match(/@([a-zA-Z0-9._]+)/);
        if (handleMatch) {
            handle = '@' + handleMatch[1];
        }

        // Extract hashtags cleanly (e.g. #backen #apfelkuchen)
        var tags = [];
        var seenTags = {};
        var tagMatches = raw.match(/#([A-Za-zÄÖÜäöüß0-9_]{2,28})/g) || [];
        tagMatches.forEach(function (ht) {
            var clean = ht.slice(1);
            var low = clean.toLowerCase();
            // Skip generic Instagram noise tags
            if (/^(reels?|insta|instagram|fyp|foryou|viral|trending|foodporn|reelitfeelit|explorepage)$/.test(low)) return;
            if (!seenTags[low] && tags.length < 8) {
                seenTags[low] = true;
                tags.push(clean);
            }
        });

        // Strip trailing hashtag clouds and leading decorative emojis per line
        var cleanedLines = raw.split(/\r?\n/).map(function (line) {
            var l = line.trim();
            // Skip lines that are purely hashtags or "speichere dir dieses Rezept"
            if (/^(?:#[\wÄÖÜäöüß]+\s*)+$/.test(l)) return '';
            // Remove inline hashtag tails
            l = l.replace(/(?:\s+#[A-Za-zÄÖÜäöüß0-9_]+)+\s*$/, '').trim();
            // Strip leading emojis / pictographs / dingbats (safe ES5 surrogate-pair regex)
            l = l.replace(/^(?:[\uD83C-\uDBFF][\uDC00-\uDFFF]|\u2600-\u27BF|[\u2700-\u27BF]|[\u2022\u25AA\u25AB\u25CF\u2713\u2714\u27A1\u2B50\uFE0F\u200D])+\s*/g, '').trim();
            return l;
        }).filter(Boolean);

        // If Instagram wrapped caption in quotes like 'User on Instagram: "..."'
        if (cleanedLines.length > 0 && /^.+?\son\s+Instagram:\s*"/i.test(cleanedLines[0])) {
            cleanedLines[0] = cleanedLines[0].replace(/^.+?\son\s+Instagram:\s*"/i, '').replace(/"$/, '').trim();
        }

        var parsed = global.BackbuchParser.parseRecipeText(cleanedLines.join('\n'));
        if (!parsed) return null;

        parsed.tags = tags.length ? tags : parsed.tags;
        parsed.source = handle ? ('Instagram ' + handle) : 'Instagram Reel';
        parsed.sourceUrl = String(reelUrl || '').trim();
        if (!parsed.originalScan) parsed.originalScan = '';

        return parsed;
    }

    global.BackbuchImporter = {
        SCHEMA_VERSION: SCHEMA_VERSION,
        SCHEMA_SNIPPET: SCHEMA_SNIPPET,
        GEMINI_PROMPTS: GEMINI_PROMPTS,
        extractJsonFromAiResponse: extractJsonFromAiResponse,
        normalizeImportedRecipes: normalizeImportedRecipes,
        parseSchemaOrgRecipe: parseSchemaOrgRecipe,
        parseInstagramCaption: parseInstagramCaption,
        parseIsoDurationMinutes: parseIsoDurationMinutes
    };
})(window);
