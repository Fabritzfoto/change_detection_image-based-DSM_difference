(function (global) {
    'use strict';

    var CATEGORIES = [
        { id: 'kuchen', name: 'Kuchen & Torten', color: '#C85A32', icon: 'cake' },
        { id: 'blech', name: 'Blechkuchen', color: '#B86B35', icon: 'sheet' },
        { id: 'plaetzchen', name: 'Plätzchen & Kekse', color: '#C98A2C', icon: 'cookie' },
        { id: 'hefe', name: 'Hefeteig & Gebäck', color: '#B96444', icon: 'swirl' },
        { id: 'brot', name: 'Brot & Brötchen', color: '#8C5A3C', icon: 'bread' },
        { id: 'muffins', name: 'Muffins & Cupcakes', color: '#B55B6E', icon: 'muffin' },
        { id: 'herzhaft', name: 'Herzhaftes', color: '#5B7B5E', icon: 'savory' },
        { id: 'dessert', name: 'Desserts & Cremes', color: '#7D6085', icon: 'dessert' }
    ];

    var FORM_PRESETS = [
        { id: 'round-18', label: 'Springform Ø 18 cm', type: 'round', diameter: 18 },
        { id: 'round-20', label: 'Springform Ø 20 cm', type: 'round', diameter: 20 },
        { id: 'round-24', label: 'Springform Ø 24 cm', type: 'round', diameter: 24 },
        { id: 'round-26', label: 'Springform Ø 26 cm', type: 'round', diameter: 26 },
        { id: 'round-28', label: 'Springform Ø 28 cm', type: 'round', diameter: 28 },
        { id: 'loaf-25', label: 'Kastenform 25 cm', type: 'loaf', length: 25, width: 11 },
        { id: 'loaf-30', label: 'Kastenform 30 cm', type: 'loaf', length: 30, width: 11 },
        { id: 'rect-small', label: 'Auflaufform 20×30 cm', type: 'rect', width: 20, length: 30 },
        { id: 'rect-med', label: 'Auflaufform 24×34 cm', type: 'rect', width: 24, length: 34 },
        { id: 'rect-sheet', label: 'Backblech 30×40 cm', type: 'rect', width: 30, length: 40 },
        { id: 'muffin-12', label: 'Muffinform (12 Stück)', type: 'servings', count: 12, unitLabel: 'Muffins' },
        { id: 'servings', label: 'Stück / Portionen', type: 'servings', count: 12, unitLabel: 'Stück' }
    ];

    var MEASUREMENT_INGREDIENTS = [
        { id: 'mehl405', name: 'Weizenmehl (Type 405)', gPerTl: 3.5, gPerEl: 10, gPerCup: 125, gPerMl: 0.53, pkgG: null },
        { id: 'mehl550', name: 'Weizenmehl (Type 550 / Dinkel)', gPerTl: 4, gPerEl: 12, gPerCup: 130, gPerMl: 0.55, pkgG: null },
        { id: 'zucker', name: 'Zucker (fein / Kristallzucker)', gPerTl: 5, gPerEl: 15, gPerCup: 200, gPerMl: 0.85, pkgG: null },
        { id: 'puderzucker', name: 'Puderzucker', gPerTl: 3, gPerEl: 10, gPerCup: 120, gPerMl: 0.51, pkgG: 250 },
        { id: 'braunerzucker', name: 'Brauner Zucker (fest gepackt)', gPerTl: 5, gPerEl: 14, gPerCup: 210, gPerMl: 0.89, pkgG: null },
        { id: 'butter', name: 'Butter (weich / geschmolzen)', gPerTl: 5, gPerEl: 14, gPerCup: 227, gPerMl: 0.96, pkgG: 250 },
        { id: 'kakao', name: 'Backkakao (ungesüßt)', gPerTl: 3, gPerEl: 8, gPerCup: 90, gPerMl: 0.38, pkgG: null },
        { id: 'staerke', name: 'Speisestärke', gPerTl: 3.5, gPerEl: 10, gPerCup: 120, gPerMl: 0.51, pkgG: null },
        { id: 'haferflocken', name: 'Haferflocken (zart)', gPerTl: 3, gPerEl: 9, gPerCup: 90, gPerMl: 0.38, pkgG: 500 },
        { id: 'mandeln', name: 'Gemahlene Mandeln / Haselnüsse', gPerTl: 3.5, gPerEl: 10, gPerCup: 105, gPerMl: 0.44, pkgG: 200 },
        { id: 'milch', name: 'Milch / Buttermilch / Sahne', gPerTl: 5, gPerEl: 15, gPerCup: 240, gPerMl: 1.03, pkgG: null },
        { id: 'oel', name: 'Speiseöl (Raps / Sonnenblume)', gPerTl: 4.5, gPerEl: 13.5, gPerCup: 215, gPerMl: 0.91, pkgG: null },
        { id: 'honig', name: 'Honig / Ahornsirup', gPerTl: 7, gPerEl: 21, gPerCup: 340, gPerMl: 1.42, pkgG: null },
        { id: 'salz', name: 'Salz (fein)', gPerTl: 6, gPerEl: 18, gPerCup: 290, gPerMl: 1.22, pkgG: null },
        { id: 'backpulver', name: 'Backpulver', gPerTl: 4, gPerEl: 12, gPerCup: 190, gPerMl: 0.8, pkgG: 16 },
        { id: 'vanillezucker', name: 'Vanillezucker', gPerTl: 4, gPerEl: 12, gPerCup: 190, gPerMl: 0.8, pkgG: 8 },
        { id: 'zimt', name: 'Zimt (gemahlen)', gPerTl: 2.5, gPerEl: 8, gPerCup: 125, gPerMl: 0.53, pkgG: null },
        { id: 'quark', name: 'Speisequark / Joghurt', gPerTl: 5.5, gPerEl: 16, gPerCup: 245, gPerMl: 1.04, pkgG: 250 }
    ];

    var SUBSTITUTIONS = [
        {
            missing: '1 Ei (zum Backen)',
            category: 'Bindung & Lockerheit',
            alternatives: [
                '60 g Apfelmus (ideal für saftige Rührkuchen & Muffins)',
                '½ sehr reife, zerdrückte Banane (passt zu Schoko- & Nusskuchen)',
                '1 EL geschrotete Leinsamen oder Chiasamen + 3 EL warmes Wasser (10 Min. quellen lassen)',
                '60 g Naturjoghurt oder Quark (für Rührteig)'
            ],
            tip: 'Für reinen Eischnee (z. B. Biskuit oder Baiser) stattdessen 3 EL Aquafaba (Kichererbsenwasser) steif schlagen.'
        },
        {
            missing: 'Buttermilch (250 ml)',
            category: 'Milchprodukte',
            alternatives: [
                '240 ml Milch + 1 EL Zitronensaft oder Apfelessig (10 Min. stehen lassen)',
                '150 g Naturjoghurt + 100 ml Milch glatt rühren',
                '250 ml Kefir (1:1 ersetzbar)'
            ],
            tip: 'Die leichte Säure reagiert super mit Natron und macht Kuchen besonders fluffig.'
        },
        {
            missing: '1 Pck. Backpulver (16 g)',
            category: 'Triebmittel',
            alternatives: [
                '1 gestrichener TL Natron + 1 EL Zitronensaft oder Essig (oder 150 g Joghurt/Buttermilch im Teig)',
                '2 TL Weinsteinbackpulver (1:1 wie normales Backpulver)'
            ],
            tip: 'Teig mit Natron sofort backen, da die Triebkraft direkt beim Mischen mit Säure startet.'
        },
        {
            missing: '1 TL Natron',
            category: 'Triebmittel',
            alternatives: [
                '3 TL Backpulver (dafür ggf. eine kleine Prise Salz im Rezept weglassen)'
            ],
            tip: 'Backpulver enthält bereits Säure und treibt etwas milder als reines Natron.'
        },
        {
            missing: 'Frischhefe ↔ Trockenhefe',
            category: 'Hefe & Teig',
            alternatives: [
                '1 Würfel Frischhefe (42 g) = 2 Päckchen Trockenhefe (14 g)',
                '½ Würfel Frischhefe (21 g) = 1 Päckchen Trockenhefe (7 g)',
                'Faustregel: Gramm Frischhefe ÷ 3 = Gramm Trockenhefe'
            ],
            tip: 'Trockenhefe direkt mit dem Mehl vermischen (kein Vorteig nötig) und dem Teig ca. 10–15 Min. länger Ruhe gönnen.'
        },
        {
            missing: 'Butter (100 g)',
            category: 'Fette',
            alternatives: [
                '80 ml neutrales Speiseöl (z. B. Raps- oder Sonnenblumenöl – perfekt für saftige Rührkuchen!)',
                '100 g gute Backmargarine (1:1 für Mürbeteig und Streusel)',
                '100 g weiches Kokosöl (gibt eine dezente Note)'
            ],
            tip: 'Für knusprige Plätzchen & Mürbeteig bleibt feste Butter/Margarine besser als flüssiges Öl.'
        },
        {
            missing: 'Crème fraîche (200 g)',
            category: 'Milchprodukte',
            alternatives: [
                '200 g Schmand (1:1, hitzebeständig)',
                '150 g Mascarpone + 50 g Naturjoghurt',
                '200 g griechischer Joghurt (10 % Fett, für kalte Cremes)'
            ],
            tip: 'Saure Sahne hat weniger Fett und kann bei großer Hitze ausflocken – dort lieber 1 TL Stärke einrühren.'
        },
        {
            missing: 'Sahnesteif (1 Pck.)',
            category: 'Cremes & Sahne',
            alternatives: [
                '1 TL Speisestärke + 1 TL Puderzucker (gut mischen und beim Schlagen einrieseln)',
                '1 EL Mascarpone pro 200 ml Sahne mit aufschlagen'
            ],
            tip: 'Schüssel, Rührbesen und Sahne vorher richtig gut kühlen – dann wird sie auch ohne Hilfsmittel sehr stabil.'
        },
        {
            missing: 'Vanillezucker (1 Pck.)',
            category: 'Aromen & Zucker',
            alternatives: [
                '½ TL Vanillepaste oder 1 TL Vanilleextrakt + 1 EL normalen Zucker',
                'Mark aus ½ Vanilleschote + 1 EL Zucker'
            ],
            tip: 'Ausgekratzte Vanilleschoten einfach in ein Schraubglas mit normalem Zucker stecken – nach 2 Wochen hast du eigenen Vanillezucker!'
        },
        {
            missing: 'Speisestärke (1 EL)',
            category: 'Bindung & Lockerheit',
            alternatives: [
                '1 EL Vanille- oder Sahnepuddingpulver (passt wunderbar in Kuchen & Obstbeläge!)',
                '1½ EL Weizenmehl (zum Andicken von Fruchtfüllungen)'
            ],
            tip: 'Puddingpulver besteht fast komplett aus Stärke + Aroma – hervorragend für Käsekuchen und Biskuit.'
        },
        {
            missing: 'Puderzucker',
            category: 'Aromen & Zucker',
            alternatives: [
                'Normalen Kristallzucker 30 Sekunden im Hochleistungsmixer oder einer sauberen Kaffeemühle fein mahlen'
            ],
            tip: 'Für Zuckerguss bei Bedarf 1 kleine Prise Speisestärke untermischen.'
        },
        {
            missing: 'Schmand (200 g)',
            category: 'Milchprodukte',
            alternatives: [
                '200 g Crème fraîche',
                '150 g Quark (40 %) + 50 ml Sahne glatt rühren'
            ],
            tip: 'Funktioniert sowohl für Käsekuchen als auch für herzhafte Zwiebelkuchen.'
        },
        {
            missing: 'Schlagsahne (200 ml, im Teig)',
            category: 'Milchprodukte',
            alternatives: [
                '150 ml Vollmilch + 50 g geschmolzene Butter (für Rührteig oder Saucen)',
                '200 ml gekühlte Vollfett-Kokosmilch (auch aufschlagbar!)'
            ],
            tip: 'Zum Aufschlagen funktioniert Milch+Butter nicht – dafür braucht es echte Sahne oder gut gekühlte Kokoscreme.'
        },
        {
            missing: 'Zitronensaft (1 EL)',
            category: 'Aromen & Zucker',
            alternatives: [
                '1 EL Limettensaft oder Orangensaft',
                '½ EL heller Apfelessig (für Teige mit Natron – schmeckt man nach dem Backen nicht!)'
            ],
            tip: 'Für intensives Zitronenaroma ist vor allem der feine Schalenabrieb einer Bio-Zitrone entscheidend.'
        }
    ];

    var COMMON_PANTRY_GROUPS = [
        {
            title: 'Immer im Haus (Grundvorrat)',
            items: ['Mehl', 'Zucker', 'Puderzucker', 'Brauner Zucker', 'Vanillezucker', 'Salz', 'Backpulver', 'Natron', 'Speisestärke', 'Zimt', 'Backkakao', 'Speiseöl', 'Honig']
        },
        {
            title: 'Kühlregal & Eier',
            items: ['Eier', 'Butter', 'Milch', 'Sahne', 'Quark', 'Frischkäse', 'Schmand', 'Joghurt', 'Buttermilch', 'Frischhefe']
        },
        {
            title: 'Obst & Frisches',
            items: ['Äpfel', 'Zitronen', 'Kirschen', 'Beeren', 'Bananen', 'Birnen', 'Pflaumen', 'Rhabarber', 'Orangen']
        },
        {
            title: 'Nüsse, Schoko & Extras',
            items: ['Trockenhefe', 'Gemahlene Mandeln', 'Haselnüsse', 'Walnüsse', 'Zartbitterschokolade', 'Vollmilchschokolade', 'Haferflocken', 'Rosinen', 'Marmelade', 'Puddingpulver']
        }
    ];

    var DEFAULT_STAPLES = ['Mehl', 'Zucker', 'Vanillezucker', 'Salz', 'Backpulver', 'Speiseöl', 'Zimt'];

    function createInitialState() {
        var now = new Date().toISOString();
        return {
            version: 1,
            initialized: true,
            settings: {
                theme: 'light',
                roundGrams: false,
                timerSound: true,
                printCompact: false
            },
            collections: [
                { id: 'col-oma', name: 'Omas Klassiker', description: 'Bewährte Lieblingsrezepte für Sonntagnachmittage', color: '#C85A32' },
                { id: 'col-schnell', name: 'Schnell für Besuch', description: 'Unkomplizierte Kuchen, die im Handumdrehen im Ofen sind', color: '#5B7B5E' },
                { id: 'col-weihnacht', name: 'Weihnachtsbäckerei', description: 'Duftende Plätzchen und Adventsgebäck', color: '#B88424' }
            ],
            pantry: {
                staples: DEFAULT_STAPLES.slice(),
                available: ['Eier', 'Butter', 'Milch', 'Äpfel', 'Zitronen']
            },
            shoppingList: [
                { id: 'shop-1', name: 'Säuerliche Äpfel (z. B. Boskop)', amount: 750, unit: 'g', category: 'Obst & Gemüse', checked: false, sources: ['Omas versunkener Apfelkuchen'] },
                { id: 'shop-2', name: 'Butter', amount: 250, unit: 'g', category: 'Kühlregal & Eier', checked: false, sources: ['Omas versunkener Apfelkuchen'] }
            ],
            recipes: [
                {
                    id: 'rec-apfelkuchen',
                    title: 'Omas versunkener Apfelkuchen',
                    subtitle: 'Herrlich saftiger Rührteig mit zimtigen Apfelspalten und knuspriger Zuckerkruste',
                    category: 'kuchen',
                    collections: ['col-oma', 'col-schnell'],
                    tags: ['Apfel', 'Klassiker', 'Rührteig', 'Herbst'],
                    favorite: true,
                    rating: 5,
                    difficulty: 'Leicht',
                    prepMinutes: 20,
                    bakeMinutes: 45,
                    restMinutes: 0,
                    ovenTemp: 180,
                    ovenMode: 'Ober-/Unterhitze',
                    baseForm: { type: 'round', diameter: 26, width: 26, length: 26, count: 12, unitLabel: 'Stücke', label: 'Springform Ø 26 cm' },
                    ingredientGroups: [
                        {
                            name: 'Für den Rührteig',
                            items: [
                                { amount: 150, unit: 'g', name: 'Butter (zimmerwarm)', note: '' },
                                { amount: 150, unit: 'g', name: 'Zucker', note: '' },
                                { amount: 1, unit: 'Pck.', name: 'Vanillezucker', note: '' },
                                { amount: 1, unit: 'Prise', name: 'Salz', note: '' },
                                { amount: 3, unit: 'Stück', name: 'Eier', note: 'Größe M' },
                                { amount: 220, unit: 'g', name: 'Weizenmehl (Type 405)', note: '' },
                                { amount: 2, unit: 'TL', name: 'Backpulver', note: '' },
                                { amount: 3, unit: 'EL', name: 'Milch', note: '' }
                            ]
                        },
                        {
                            name: 'Für den Apfelbelag',
                            items: [
                                { amount: 750, unit: 'g', name: 'Äpfel (z. B. Boskop oder Elstar)', note: 'ca. 4–5 Stück' },
                                { amount: 1, unit: 'EL', name: 'Zitronensaft', note: '' },
                                { amount: 2, unit: 'EL', name: 'Zucker', note: 'zum Bestreuen' },
                                { amount: 1, unit: 'TL', name: 'Zimt', note: '' },
                                { amount: 2, unit: 'EL', name: 'Mandelblättchen', note: 'optional' }
                            ]
                        }
                    ],
                    steps: [
                        { text: 'Den Backofen auf 180 °C Ober-/Unterhitze vorheizen. Den Boden einer Springform (Ø 26 cm) mit Backpapier auslegen und den Rand leicht einfetten.', tip: 'Mit einer Prise Mehl am Rand löst sich der Kuchen später noch leichter.' },
                        { text: 'Die Äpfel schälen, vierteln, entkernen und auf der gewölbten Seite mehrfach fächerförmig einschneiden. Sofort mit Zitronensaft beträufeln.', tip: '' },
                        { text: 'Weiche Butter, Zucker, Vanillezucker und Salz 3 Minuten mit dem Handrührgerät hell und cremig aufschlagen.', tip: '' },
                        { text: 'Die Eier einzeln nacheinander jeweils etwa 30 Sekunden gründlich unterrühren.', tip: 'Zimmerwarme Eier verbinden sich besser und der Teig gerinnt nicht.' },
                        { text: 'Mehl und Backpulver mischen, kurz auf niedriger Stufe zusammen mit der Milch unterheben und den Teig glatt in die Form streichen.', tip: '' },
                        { text: 'Die Apfelspalten kreisförmig dicht nebeneinander leicht in den Teig drücken. Mit Zimt-Zucker und nach Wunsch Mandelblättchen bestreuen.', tip: '' },
                        { text: 'Auf mittlerer Schiene 45 Minuten goldbraun backen (Stäbchenprobe machen!). Danach 15 Minuten in der Form ruhen lassen, bevor der Rand gelöst wird.', tip: 'Lauwarm mit etwas geschlagener Sahne ein Traum!' }
                    ],
                    image: '',
                    originalScan: '',
                    bakeLog: [
                        { date: '2026-10-18', note: 'Mit Boskop-Äpfeln und etwas Zitronenschale im Teig – alle waren begeistert!' },
                        { date: '2025-10-12', note: 'Herbst-Klassiker für Sonntagskaffee, 45 Min. waren genau richtig.' }
                    ],
                    source: 'Familienrezept',
                    sourceUrl: '',
                    createdAt: now,
                    updatedAt: now
                },
                {
                    id: 'rec-zimtschnecken',
                    title: 'Fluffige Zimtschnecken mit Frischkäse-Guss',
                    subtitle: 'Wunderbar weicher Hefeteig mit saftiger Zimt-Butter-Füllung wie aus der schwedischen Bäckerei',
                    category: 'hefe',
                    collections: ['col-oma'],
                    tags: ['Hefeteig', 'Zimt', 'Sonntag', 'Gemütlich'],
                    favorite: true,
                    rating: 5,
                    difficulty: 'Mittel',
                    prepMinutes: 30,
                    bakeMinutes: 22,
                    restMinutes: 90,
                    ovenTemp: 180,
                    ovenMode: 'Ober-/Unterhitze',
                    baseForm: { type: 'rect', diameter: 26, width: 24, length: 34, count: 12, unitLabel: 'Schnecken', label: 'Auflaufform 24×34 cm' },
                    ingredientGroups: [
                        {
                            name: 'Für den Hefeteig',
                            items: [
                                { amount: 500, unit: 'g', name: 'Weizenmehl (Type 550 oder 405)', note: '' },
                                { amount: 220, unit: 'ml', name: 'Milch (lauwarm)', note: '' },
                                { amount: 0.5, unit: 'Würfel', name: 'Frischhefe', note: '21 g (oder 1 Pck. Trockenhefe)' },
                                { amount: 70, unit: 'g', name: 'Zucker', note: '' },
                                { amount: 75, unit: 'g', name: 'Butter (weich)', note: '' },
                                { amount: 1, unit: 'Stück', name: 'Eier', note: '' },
                                { amount: 0.5, unit: 'TL', name: 'Salz', note: '' }
                            ]
                        },
                        {
                            name: 'Für die Zimtfüllung',
                            items: [
                                { amount: 80, unit: 'g', name: 'Butter (sehr weich)', note: '' },
                                { amount: 100, unit: 'g', name: 'Brauner Zucker', note: '' },
                                { amount: 2.5, unit: 'TL', name: 'Zimt', note: '' }
                            ]
                        },
                        {
                            name: 'Für den Frischkäse-Guss',
                            items: [
                                { amount: 100, unit: 'g', name: 'Frischkäse (Doppelrahm)', note: '' },
                                { amount: 60, unit: 'g', name: 'Puderzucker', note: '' },
                                { amount: 1, unit: 'Pck.', name: 'Vanillezucker', note: '' },
                                { amount: 2, unit: 'EL', name: 'Milch', note: '' }
                            ]
                        }
                    ],
                    steps: [
                        { text: 'Die lauwarme Milch mit 1 TL Zucker und der zerbröckelten Hefe verrühren und 10 Minuten stehen lassen, bis sich kleine Bläschen bilden.', tip: 'Milch nur handwarm (max. 37 °C) erwärmen, sonst stirbt die Hefe.' },
                        { text: 'Mehl, restlichen Zucker, Salz, Ei, weiche Butter und die Hefemilch in 8 Minuten zu einem glatten, geschmeidigen Teig verkneten.', tip: '' },
                        { text: 'Abgedeckt an einem warmen Ort 60 Minuten gehen lassen, bis sich das Volumen deutlich verdoppelt hat.', tip: '' },
                        { text: 'Den Teig auf leicht bemehlter Arbeitsfläche zu einem Rechteck (ca. 45×35 cm) ausrollen. Mit weicher Butter bestreichen und mit braunem Zucker und Zimt bestreuen.', tip: '' },
                        { text: 'Von der langen Seite her locker aufrollen und in 12 gleichmäßige Scheiben schneiden. Mit etwas Abstand in die gefettete Auflaufform setzen.', tip: 'Mit einem Stück Zwirn statt Messer geschnitten bleiben die Schnecken perfekt rund!' },
                        { text: 'Nochmals abgedeckt 30 Minuten gehen lassen. Währenddessen den Backofen auf 180 °C Ober-/Unterhitze vorheizen.', tip: '' },
                        { text: 'Die Zimtschnecken 22 Minuten goldgelb backen. Für den Guss Frischkäse, Puderzucker, Vanillezucker und Milch glatt rühren und auf die noch warmen Schnecken streichen.', tip: 'Nicht zu dunkel backen – sie sollen innen herrlich weich bleiben.' }
                    ],
                    image: '',
                    originalScan: '',
                    bakeLog: [
                        { date: '2026-11-08', note: 'Über Nacht im Kühlschrank gehen lassen – morgens nur noch kurz akklimatisieren und backen.' },
                        { date: '2025-11-30', note: '1. Advent – doppelte Menge Guss gemacht!' }
                    ],
                    source: 'Lieblings-Heferezept',
                    sourceUrl: '',
                    createdAt: now,
                    updatedAt: now
                },
                {
                    id: 'rec-schokokirsch',
                    title: 'Saftiger Schoko-Kirsch-Blechkuchen',
                    subtitle: 'Wunderbar schokoladig mit saftigen Schattenmorellen – perfekt für Familie, Kindergeburtstag & Büro',
                    category: 'blech',
                    collections: ['col-schnell'],
                    tags: ['Schokolade', 'Kirschen', 'Blechkuchen', 'Für viele'],
                    favorite: false,
                    rating: 5,
                    difficulty: 'Leicht',
                    prepMinutes: 20,
                    bakeMinutes: 30,
                    restMinutes: 0,
                    ovenTemp: 180,
                    ovenMode: 'Ober-/Unterhitze',
                    baseForm: { type: 'rect', diameter: 26, width: 30, length: 40, count: 20, unitLabel: 'Stücke', label: 'Backblech 30×40 cm' },
                    ingredientGroups: [
                        {
                            name: 'Für den Schokoteig',
                            items: [
                                { amount: 250, unit: 'g', name: 'Butter (weich)', note: '' },
                                { amount: 220, unit: 'g', name: 'Zucker', note: '' },
                                { amount: 1, unit: 'Pck.', name: 'Vanillezucker', note: '' },
                                { amount: 5, unit: 'Stück', name: 'Eier', note: '' },
                                { amount: 300, unit: 'g', name: 'Weizenmehl (Type 405)', note: '' },
                                { amount: 40, unit: 'g', name: 'Backkakao', note: '' },
                                { amount: 1, unit: 'Pck.', name: 'Backpulver', note: '' },
                                { amount: 120, unit: 'ml', name: 'Milch', note: '' },
                                { amount: 1, unit: 'Glas', name: 'Kirschen (Schattenmorellen)', note: 'ca. 350 g Abtropfgewicht' }
                            ]
                        },
                        {
                            name: 'Für die Schokoglasur',
                            items: [
                                { amount: 150, unit: 'g', name: 'Zartbitterschokolade', note: '' },
                                { amount: 2, unit: 'EL', name: 'Speiseöl', note: 'oder 30 g Butter für schönen Glanz' }
                            ]
                        }
                    ],
                    steps: [
                        { text: 'Kirschen in einem Sieb sehr gut abtropfen lassen. Backofen auf 180 °C Ober-/Unterhitze vorheizen und ein Backblech (30×40 cm) mit Backpapier auslegen.', tip: '' },
                        { text: 'Butter, Zucker und Vanillezucker 3 Minuten schaumig schlagen. Eier einzeln unterrühren.', tip: '' },
                        { text: 'Mehl, Backkakao und Backpulver mischen und im Wechsel mit der Milch kurz unterrühren, bis ein glatter Teig entsteht.', tip: '' },
                        { text: 'Den Teig gleichmäßig auf das Blech streichen, die abgetropften Kirschen darauf verteilen und leicht andrücken.', tip: '' },
                        { text: 'Im vorgeheizten Ofen 30 Minuten backen (Stäbchenprobe!). Vollständig auskühlen lassen.', tip: '' },
                        { text: 'Schokolade fein hacken, über dem warmen Wasserbad zusammen mit dem Öl schmelzen und den Kuchen damit überziehen.', tip: '' }
                    ],
                    image: '',
                    originalScan: '',
                    bakeLog: [
                        { date: '2025-07-19', note: 'Fürs Sommerfest gebacken – war ruckzuck weg.' }
                    ],
                    source: 'Eigene Sammlung',
                    sourceUrl: '',
                    createdAt: now,
                    updatedAt: now
                },
                {
                    id: 'rec-bauernbrot',
                    title: 'Knuspriges Alltags-Bauernbrot im Topf',
                    subtitle: 'Kein Knetmarathon nötig – mit krosser Kruste und wunderbar saftiger Krume',
                    category: 'brot',
                    collections: ['col-oma'],
                    tags: ['Brot', 'Herzhaft', 'Topfbrot', 'Ohne Kneten'],
                    favorite: true,
                    rating: 5,
                    difficulty: 'Leicht',
                    prepMinutes: 15,
                    bakeMinutes: 50,
                    restMinutes: 120,
                    ovenTemp: 240,
                    ovenMode: 'Ober-/Unterhitze',
                    baseForm: { type: 'round', diameter: 24, width: 24, length: 24, count: 1, unitLabel: 'Laib', label: 'Topf Ø 24 cm' },
                    ingredientGroups: [
                        {
                            name: 'Für 1 kräftigen Brotlaib',
                            items: [
                                { amount: 400, unit: 'g', name: 'Weizenmehl (Type 550)', note: '' },
                                { amount: 150, unit: 'g', name: 'Roggenmehl oder Dinkelvollkornmehl', note: '' },
                                { amount: 400, unit: 'ml', name: 'Wasser (lauwarm)', note: '' },
                                { amount: 10, unit: 'g', name: 'Frischhefe', note: 'oder ½ Pck. Trockenhefe' },
                                { amount: 12, unit: 'g', name: 'Salz', note: 'ca. 2 TL' },
                                { amount: 1, unit: 'EL', name: 'Apfelessig', note: 'macht die Krume noch saftiger' },
                                { amount: 1, unit: 'TL', name: 'Honig', note: '' }
                            ]
                        }
                    ],
                    steps: [
                        { text: 'Hefe und Honig im lauwarmen Wasser auflösen. Beide Mehlsorten, Salz und Apfelessig zugeben und mit dem Kochlöffel 2 Minuten zu einem leicht klebrigen Teig verrühren.', tip: '' },
                        { text: 'Die Schüssel abdecken und den Teig 2 Stunden bei Raumtemperatur ruhen lassen (dabei nach 45 Minuten einmal rundherum mit feuchter Hand falten).', tip: 'Für noch mehr Aroma einfach mit nur 5 g Hefe über Nacht in den Kühlschrank stellen!' },
                        { text: 'Einen ofenfesten Gusseisen- oder Emailletopf samt Deckel in den Backofen stellen und alles zusammen 25 Minuten auf 240 °C Ober-/Unterhitze kräftig vorheizen.', tip: '' },
                        { text: 'Den Teig auf eine gut bemehlte Fläche gleiten lassen, mehrmals zur Mitte hin falten und rund wirken.', tip: '' },
                        { text: 'Den heißen Topf vorsichtig herausnehmen, den Laib hineinlegen (optional auf ein Stück Backpapier), Deckel auflegen und 35 Minuten mit Deckel backen.', tip: '' },
                        { text: 'Deckel abnehmen, Temperatur auf 210 °C senken und weitere 15 Minuten offen knusprig braun backen. Auf einem Gitter mindestens 1 Stunde auskühlen lassen.', tip: 'Klopfprobe am Boden: Klingt das Brot hohl, ist es perfekt durchgebacken!' }
                    ],
                    image: '',
                    originalScan: '',
                    bakeLog: [
                        { date: '2026-09-05', note: 'Mit Dinkelvollkorn – wunderbar knusprige Kruste!' }
                    ],
                    source: 'Hausbäckerei',
                    sourceUrl: '',
                    createdAt: now,
                    updatedAt: now
                },
                {
                    id: 'rec-vanillekipferl',
                    title: 'Zarte Vanillekipferl',
                    subtitle: 'Mürbe, nussig und zergehen auf der Zunge – der zeitlose Liebling auf jedem Plätzchenteller',
                    category: 'plaetzchen',
                    collections: ['col-weihnacht', 'col-oma'],
                    tags: ['Weihnachten', 'Plätzchen', 'Mürbeteig', 'Nüsse'],
                    favorite: true,
                    rating: 5,
                    difficulty: 'Leicht',
                    prepMinutes: 35,
                    bakeMinutes: 12,
                    restMinutes: 60,
                    ovenTemp: 175,
                    ovenMode: 'Ober-/Unterhitze',
                    baseForm: { type: 'servings', diameter: 26, width: 30, length: 40, count: 50, unitLabel: 'Kipferl', label: 'ca. 50 Kipferl' },
                    ingredientGroups: [
                        {
                            name: 'Für den Mürbeteig',
                            items: [
                                { amount: 250, unit: 'g', name: 'Weizenmehl (Type 405)', note: '' },
                                { amount: 200, unit: 'g', name: 'Butter (kalt, in Stückchen)', note: '' },
                                { amount: 100, unit: 'g', name: 'Gemahlene Mandeln', note: 'oder Haselnüsse' },
                                { amount: 75, unit: 'g', name: 'Zucker', note: '' },
                                { amount: 1, unit: 'Pck.', name: 'Vanillezucker', note: '' },
                                { amount: 1, unit: 'Prise', name: 'Salz', note: '' }
                            ]
                        },
                        {
                            name: 'Zum Wälzen',
                            items: [
                                { amount: 60, unit: 'g', name: 'Puderzucker', note: '' },
                                { amount: 2, unit: 'Pck.', name: 'Vanillezucker', note: '' }
                            ]
                        }
                    ],
                    steps: [
                        { text: 'Mehl, gemahlene Mandeln, Zucker, Vanillezucker, Salz und kalte Butterstückchen rasch mit kühlen Händen zu einem glatten Mürbeteig verkneten.', tip: 'Nicht zu lange kneten, damit die Butter nicht schmilzt.' },
                        { text: 'Den Teig flach drücken, einwickeln und 60 Minuten im Kühlschrank ruhen lassen.', tip: '' },
                        { text: 'Backofen auf 175 °C Ober-/Unterhitze vorheizen und zwei Bleche mit Backpapier belegen.', tip: '' },
                        { text: 'Teig portionsweise zu daumendicken Rollen formen, gleichmäßige Stücke abschneiden und zu kleinen Hörnchen mit spitzen Enden formen.', tip: '' },
                        { text: 'Pro Blech etwa 12 Minuten backen, bis die Spitzen ganz zart goldgelb werden – die Kipferl sollen insgesamt schön hell bleiben!', tip: '' },
                        { text: 'Kipferl 3 Minuten auf dem Blech anziehen lassen (heiß zerbrechen sie leicht!), dann vorsichtig in der Mischung aus Puderzucker und Vanillezucker wenden.', tip: 'In einer Blechdose geschichtet schmecken sie nach 3 Tagen sogar noch zarter.' }
                    ],
                    image: '',
                    originalScan: '',
                    bakeLog: [
                        { date: '2025-12-14', note: 'Weihnachtsbäckerei mit doppelter Portion – 11 Min. haben gereicht.' }
                    ],
                    source: 'Weihnachtsheft',
                    sourceUrl: '',
                    createdAt: now,
                    updatedAt: now
                },
                {
                    id: 'rec-zitronenkuchen',
                    title: 'Schneller Zitronen-Rührkuchen',
                    subtitle: 'Extra frisch durch feinen Bio-Zitronenabrieb und glänzenden Zuckerguss – in 15 Minuten angerührt',
                    category: 'kuchen',
                    collections: ['col-schnell'],
                    tags: ['Schnell', 'Zitrone', 'Kastenform', 'Rührteig'],
                    favorite: false,
                    rating: 4,
                    difficulty: 'Leicht',
                    prepMinutes: 15,
                    bakeMinutes: 50,
                    restMinutes: 0,
                    ovenTemp: 175,
                    ovenMode: 'Ober-/Unterhitze',
                    baseForm: { type: 'loaf', diameter: 25, width: 11, length: 25, count: 14, unitLabel: 'Scheiben', label: 'Kastenform 25 cm' },
                    ingredientGroups: [
                        {
                            name: 'Für den Rührteig',
                            items: [
                                { amount: 200, unit: 'g', name: 'Butter (weich)', note: '' },
                                { amount: 180, unit: 'g', name: 'Zucker', note: '' },
                                { amount: 1, unit: 'Pck.', name: 'Vanillezucker', note: '' },
                                { amount: 1, unit: 'Prise', name: 'Salz', note: '' },
                                { amount: 4, unit: 'Stück', name: 'Eier', note: '' },
                                { amount: 2, unit: 'Stück', name: 'Bio-Zitronen', note: 'feiner Schalenabrieb + 3 EL Saft' },
                                { amount: 220, unit: 'g', name: 'Weizenmehl (Type 405)', note: '' },
                                { amount: 50, unit: 'g', name: 'Speisestärke', note: 'macht die Krume extra fein' },
                                { amount: 2, unit: 'TL', name: 'Backpulver', note: '' }
                            ]
                        },
                        {
                            name: 'Für den Zitronenguss',
                            items: [
                                { amount: 140, unit: 'g', name: 'Puderzucker', note: '' },
                                { amount: 3, unit: 'EL', name: 'Zitronensaft', note: 'frisch gepresst' }
                            ]
                        }
                    ],
                    steps: [
                        { text: 'Backofen auf 175 °C Ober-/Unterhitze vorheizen. Eine Kastenform (25 cm) gründlich einfetten und leicht mit Mehl ausstäuben.', tip: '' },
                        { text: 'Die Bio-Zitronen heiß abwaschen, abtrocknen, die Schale fein abreiben und den Saft auspressen.', tip: '' },
                        { text: 'Weiche Butter, Zucker, Vanillezucker, Salz und Zitronenschale 3 Minuten cremig rühren. Die Eier einzeln unterrühren.', tip: '' },
                        { text: 'Mehl, Speisestärke und Backpulver mischen und zusammen mit 3 EL Zitronensaft kurz unterheben. In die Kastenform füllen.', tip: '' },
                        { text: '50 Minuten backen. Nach 15 Minuten den Kuchen der Länge nach ca. 1 cm tief einschneiden, dann reißt er wunderschön gleichmäßig auf.', tip: '' },
                        { text: 'Aus dem Ofen nehmen, 15 Minuten in der Form ruhen lassen, stürzen und noch warm mehrmals mit einem Holzspieß einstechen. Puderzucker mit Zitronensaft glatt rühren und darüber verteilen.', tip: '' }
                    ],
                    image: '',
                    originalScan: '',
                    bakeLog: [],
                    source: 'Alltagsklassiker',
                    sourceUrl: '',
                    createdAt: now,
                    updatedAt: now
                }
            ]
        };
    }

    global.BackbuchSeed = {
        CATEGORIES: CATEGORIES,
        FORM_PRESETS: FORM_PRESETS,
        MEASUREMENT_INGREDIENTS: MEASUREMENT_INGREDIENTS,
        SUBSTITUTIONS: SUBSTITUTIONS,
        COMMON_PANTRY_GROUPS: COMMON_PANTRY_GROUPS,
        DEFAULT_STAPLES: DEFAULT_STAPLES,
        createInitialState: createInitialState
    };
})(window);
