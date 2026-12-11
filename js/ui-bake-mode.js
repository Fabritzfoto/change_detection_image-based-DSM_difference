(function (global) {
    'use strict';

    var activeSession = null;
    var wakeLockSentinel = null;

    function esc(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    async function requestWakeLock() {
        try {
            if ('wakeLock' in navigator && navigator.wakeLock) {
                wakeLockSentinel = await navigator.wakeLock.request('screen');
                if (activeSession) {
                    activeSession.wakeLockActive = true;
                    render();
                }
            }
        } catch (e) {
            // Not supported or denied - fail silently
        }
    }

    function releaseWakeLock() {
        if (wakeLockSentinel) {
            try { wakeLockSentinel.release(); } catch (e) { }
            wakeLockSentinel = null;
        }
    }

    function open(recipe, options) {
        options = options || {};
        activeSession = {
            recipe: recipe,
            scaleFactor: options.scaleFactor || 1,
            formLabel: options.formLabel || (global.BackbuchMath.describeForm(recipe.baseForm)),
            roundGrams: Boolean(options.roundGrams),
            stepIndex: 0,
            fontSizeRem: window.innerWidth <= 760 ? 1.35 : 1.65,
            showIngredients: window.innerWidth > 760,
            checkedIngredients: Object.assign({}, options.checkedIngredients || {}),
            wakeLockActive: false,
            onLogBake: options.onLogBake || null,
            onClose: options.onClose || null
        };

        var overlay = document.getElementById('bake-mode-overlay');
        overlay.classList.remove('hidden');
        document.body.classList.add('bake-mode-active');
        document.body.style.overflow = 'hidden';

        requestWakeLock();
        render();
    }

    function close(fromPopState) {
        var onCloseCb = activeSession && activeSession.onClose;
        activeSession = null;
        releaseWakeLock();
        var overlay = document.getElementById('bake-mode-overlay');
        overlay.classList.add('hidden');
        overlay.innerHTML = '';
        document.body.classList.remove('bake-mode-active');
        document.body.style.overflow = '';
        if (typeof onCloseCb === 'function') {
            onCloseCb(Boolean(fromPopState));
        }
    }

    function isOpen() {
        return Boolean(activeSession);
    }

    function handleKeydown(e) {
        if (!activeSession) return;
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) {
            return;
        }
        if (e.key === 'Escape') {
            close();
        } else if (e.key === 'ArrowRight' || e.key === ' ') {
            e.preventDefault();
            nextStep();
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            prevStep();
        }
    }

    function nextStep() {
        if (!activeSession) return;
        var steps = activeSession.recipe.steps || [];
        if (activeSession.stepIndex < steps.length - 1) {
            activeSession.stepIndex++;
            render();
        }
    }

    function prevStep() {
        if (!activeSession) return;
        if (activeSession.stepIndex > 0) {
            activeSession.stepIndex--;
            render();
        }
    }

    function render() {
        if (!activeSession) return;
        var overlay = document.getElementById('bake-mode-overlay');
        var rec = activeSession.recipe;
        var steps = rec.steps && rec.steps.length ? rec.steps : [{ text: 'Keine Schritte eingetragen.', tip: '' }];
        var idx = Math.min(activeSession.stepIndex, steps.length - 1);
        var step = steps[idx];
        var progress = Math.round(((idx + 1) / steps.length) * 100);

        // Count ingredients
        var totalIng = 0;
        var doneIng = 0;
        (rec.ingredientGroups || []).forEach(function (g, gi) {
            (g.items || []).forEach(function (it, ii) {
                if (!it.name) return;
                totalIng++;
                if (activeSession.checkedIngredients[gi + '-' + ii]) doneIng++;
            });
        });

        var ingHtml = (rec.ingredientGroups || []).map(function (grp, gi) {
            var rows = (grp.items || []).map(function (item, ii) {
                if (!item.name) return '';
                var key = gi + '-' + ii;
                var isChecked = Boolean(activeSession.checkedIngredients[key]);
                var scaled = (item.amount !== null && item.amount !== '' && !isNaN(Number(item.amount)))
                    ? Number(item.amount) * activeSession.scaleFactor
                    : null;
                var fmt = global.BackbuchMath.formatQuantity(scaled, item.unit, item.name, { roundGrams: activeSession.roundGrams });
                var qtyStr = fmt.display ? (fmt.display + (item.unit ? ' ' + item.unit : '')) : '';
                return '<label class="ingredient-row ' + (isChecked ? 'checked' : '') + '" style="padding:9px 8px;font-size:1.05rem;">'
                    + '<input type="checkbox" data-bake-ing="' + key + '" ' + (isChecked ? 'checked' : '') + ' style="width:21px;height:21px;">'
                    + '<span class="ing-qty ing-main tabular">' + esc(qtyStr) + '</span>'
                    + '<span class="ing-text ing-main">' + esc(item.name)
                    + (item.note ? '<span class="ing-note">' + esc(item.note) + '</span>' : '')
                    + (fmt.hint ? '<span class="ing-egg-hint">🥚 ' + esc(fmt.hint) + '</span>' : '')
                    + '</span></label>';
            }).join('');
            return '<div class="ingredient-group"><h4>' + esc(grp.name || 'Zutaten') + '</h4><div class="ingredient-list">' + rows + '</div></div>';
        }).join('');

        var detectedTimers = global.BackbuchTimer.extractTimersFromText(step.text);
        var timersHtml = detectedTimers.length
            ? '<div class="step-timers">' + detectedTimers.map(function (t) {
                return '<button type="button" class="btn btn-soft btn-lg" data-bake-timer-sec="' + t.seconds + '" data-bake-timer-label="' + esc(rec.title + ' – Schritt ' + (idx + 1)) + '">⏱️ Timer starten (' + esc(t.label) + ')</button>';
            }).join('') + '</div>'
            : '';

        var ovenBadge = rec.ovenTemp
            ? '<span class="pill pill-accent">🔥 ' + esc(rec.ovenTemp) + ' °C ' + esc(rec.ovenMode || '') + '</span>'
            : '';

        var isLast = idx === steps.length - 1;

        overlay.innerHTML = ''
            + '<header class="bake-header">'
            +   '<div>'
            +     '<h2 style="font-size:1.35rem;">' + esc(rec.title) + '</h2>'
            +     '<div class="detail-badges" style="margin-top:4px;">'
            +       '<span class="pill">' + esc(activeSession.formLabel) + (activeSession.scaleFactor !== 1 ? ' (' + global.BackbuchMath.formatGermanNumber(activeSession.scaleFactor, 2) + '×)' : '') + '</span>'
            +       ovenBadge
            +       (activeSession.wakeLockActive ? '<span class="pill pill-sage">☀️ Bildschirm bleibt an</span>' : '')
            +     '</div>'
            +   '</div>'
            +   '<div class="header-actions">'
            +     '<button type="button" class="btn btn-outline btn-sm" id="bake-toggle-ing">' + (activeSession.showIngredients ? 'Zutaten ausblenden' : 'Zutaten zeigen (' + doneIng + '/' + totalIng + ')') + '</button>'
            +     '<button type="button" class="btn btn-outline btn-sm" id="bake-font-down" title="Schrift kleiner">A−</button>'
            +     '<button type="button" class="btn btn-outline btn-sm" id="bake-font-up" title="Schrift größer">A+</button>'
            +     '<button type="button" class="btn btn-soft btn-sm" id="bake-custom-timer">⏱️ + Timer</button>'
            +     '<button type="button" class="btn btn-danger btn-sm" id="bake-close">✕ Beenden</button>'
            +   '</div>'
            + '</header>'
            + '<div class="bake-body ' + (activeSession.showIngredients ? '' : 'hide-ingredients') + '">'
            +   (activeSession.showIngredients
                    ? '<aside class="bake-ingredients-pane">'
                    +   '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">'
                    +     '<h3 style="font-size:1.2rem;">Zutaten abhaken</h3>'
                    +     '<span class="pill pill-sage tabular">' + doneIng + ' / ' + totalIng + '</span>'
                    +   '</div>'
                    +   ingHtml
                    + '</aside>'
                    : '')
            +   '<section class="bake-step-pane" style="--bake-font-size:' + activeSession.fontSizeRem + 'rem;">'
            +     '<div>'
            +       '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">'
            +         '<strong style="font-size:1.1rem;color:var(--accent);">Schritt ' + (idx + 1) + ' von ' + steps.length + '</strong>'
            +         '<span class="pill tabular">' + progress + ' %</span>'
            +       '</div>'
            +       '<div class="bake-progress-track"><div class="bake-progress-fill" style="width:' + progress + '%;"></div></div>'
            +     '</div>'
            +     '<div class="bake-step-text">' + esc(step.text) + '</div>'
            +     (step.tip ? '<div class="step-tip" style="font-size:1.05rem;"><strong>💡 Back-Tipp:</strong> ' + esc(step.tip) + '</div>' : '')
            +     timersHtml
            +     (isLast
                    ? '<div class="card-subtle" style="margin-top:8px;display:flex;flex-direction:column;gap:10px;">'
                    +   '<div><strong>🎉 Fast geschafft!</strong><p class="page-subtitle" style="margin-top:2px;">Mit einem Klick als heute gebacken festhalten (optional mit kurzem Hinweis):</p></div>'
                    +   '<div class="quick-bake-bar">'
                    +     '<input type="text" id="bake-finish-note" class="input" placeholder="Optionaler Hinweis (z. B. 5 Min. kürzer, kam super an) …">'
                    +     '<button type="button" class="btn btn-sage btn-lg" id="bake-finish-log">✓ Heute gebacken!</button>'
                    +   '</div>'
                    + '</div>'
                    : '')
            +   '</section>'
            + '</div>'
            + '<footer class="bake-footer">'
            +   '<button type="button" class="btn btn-outline bake-nav-btn" id="bake-prev" ' + (idx === 0 ? 'disabled' : '') + '>← Zurück</button>'
            +   '<div class="chip-row">'
            +     steps.map(function (_, si) {
                    return '<button type="button" class="chip ' + (si === idx ? 'active' : '') + '" data-bake-jump="' + si + '">' + (si + 1) + '</button>';
                  }).join('')
            +   '</div>'
            +   (isLast
                    ? '<button type="button" class="btn btn-sage bake-nav-btn" id="bake-done-btn">Fertig ✓</button>'
                    : '<button type="button" class="btn btn-primary bake-nav-btn" id="bake-next">Nächster Schritt →</button>')
            + '</footer>';

        bindEvents(overlay);
    }

    function bindEvents(overlay) {
        var closeBtn = overlay.querySelector('#bake-close');
        if (closeBtn) closeBtn.addEventListener('click', close);

        var doneBtn = overlay.querySelector('#bake-done-btn');
        if (doneBtn) doneBtn.addEventListener('click', close);

        var prevBtn = overlay.querySelector('#bake-prev');
        if (prevBtn) prevBtn.addEventListener('click', prevStep);

        var nextBtn = overlay.querySelector('#bake-next');
        if (nextBtn) nextBtn.addEventListener('click', nextStep);

        var toggleIng = overlay.querySelector('#bake-toggle-ing');
        if (toggleIng) {
            toggleIng.addEventListener('click', function () {
                activeSession.showIngredients = !activeSession.showIngredients;
                render();
            });
        }

        var fontUp = overlay.querySelector('#bake-font-up');
        if (fontUp) {
            fontUp.addEventListener('click', function () {
                activeSession.fontSizeRem = Math.min(2.5, Math.round((activeSession.fontSizeRem + 0.15) * 100) / 100);
                render();
            });
        }

        var fontDown = overlay.querySelector('#bake-font-down');
        if (fontDown) {
            fontDown.addEventListener('click', function () {
                activeSession.fontSizeRem = Math.max(1.15, Math.round((activeSession.fontSizeRem - 0.15) * 100) / 100);
                render();
            });
        }

        var customTimerBtn = overlay.querySelector('#bake-custom-timer');
        if (customTimerBtn) {
            customTimerBtn.addEventListener('click', function () {
                if (global.BackbuchApp && global.BackbuchApp.openTimerModal) {
                    global.BackbuchApp.openTimerModal(activeSession.recipe.title);
                }
            });
        }

        var logBtn = overlay.querySelector('#bake-finish-log');
        if (logBtn) {
            logBtn.addEventListener('click', function () {
                var cb = activeSession.onLogBake;
                var recId = activeSession.recipe.id;
                var noteEl = overlay.querySelector('#bake-finish-note');
                var noteVal = noteEl ? noteEl.value.trim() : '';
                close();
                if (typeof cb === 'function') cb(recId, noteVal);
            });
        }

        overlay.querySelectorAll('[data-bake-ing]').forEach(function (chk) {
            chk.addEventListener('change', function () {
                activeSession.checkedIngredients[chk.getAttribute('data-bake-ing')] = chk.checked;
                render();
            });
        });

        overlay.querySelectorAll('[data-bake-jump]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                activeSession.stepIndex = Number(btn.getAttribute('data-bake-jump'));
                render();
            });
        });

        overlay.querySelectorAll('[data-bake-timer-sec]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var sec = Number(btn.getAttribute('data-bake-timer-sec'));
                var label = btn.getAttribute('data-bake-timer-label');
                global.BackbuchTimer.startTimer(label, sec);
                if (global.BackbuchApp && global.BackbuchApp.toast) {
                    global.BackbuchApp.toast('Timer gestartet: ' + label);
                }
            });
        });
    }

    document.addEventListener('keydown', handleKeydown);

    global.BackbuchBakeMode = {
        open: open,
        close: close,
        isOpen: isOpen
    };
})(window);
