(function (global) {
    'use strict';

    var timers = [];
    var listeners = [];
    var tickInterval = null;
    var soundEnabled = true;
    var alarmLoopHandle = null;

    function setSoundEnabled(flag) {
        soundEnabled = Boolean(flag);
    }

    function subscribe(fn) {
        listeners.push(fn);
        return function () {
            listeners = listeners.filter(function (l) { return l !== fn; });
        };
    }

    function notify() {
        var snapshot = timers.map(function (t) { return Object.assign({}, t); });
        listeners.forEach(function (fn) {
            try { fn(snapshot); } catch (e) { }
        });
    }

    function formatClock(totalSeconds) {
        var sec = Math.max(0, Math.ceil(totalSeconds));
        var h = Math.floor(sec / 3600);
        var m = Math.floor((sec % 3600) / 60);
        var s = sec % 60;
        var mm = (m < 10 ? '0' : '') + m;
        var ss = (s < 10 ? '0' : '') + s;
        return h > 0 ? (h + ':' + mm + ':' + ss) : (mm + ':' + ss);
    }

    function playTimerChime() {
        if (!soundEnabled) return;
        try {
            var AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            var ctx = new AudioCtx();
            var now = ctx.currentTime;
            // Warm cheerful 3-note kitchen chime (C6 -> E6 -> G6) repeated twice
            var notes = [
                { freq: 1046.5, start: 0.0, dur: 0.22 },
                { freq: 1318.5, start: 0.16, dur: 0.22 },
                { freq: 1568.0, start: 0.32, dur: 0.45 },
                { freq: 1046.5, start: 0.85, dur: 0.22 },
                { freq: 1318.5, start: 1.01, dur: 0.22 },
                { freq: 1568.0, start: 1.17, dur: 0.55 }
            ];
            notes.forEach(function (n) {
                var osc = ctx.createOscillator();
                var gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(n.freq, now + n.start);
                gain.gain.setValueAtTime(0.001, now + n.start);
                gain.gain.exponentialRampToValueAtTime(0.22, now + n.start + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.0008, now + n.start + n.dur);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now + n.start);
                osc.stop(now + n.start + n.dur + 0.05);
            });
            setTimeout(function () {
                try { ctx.close(); } catch (e) { }
            }, 2200);
        } catch (e) {
            // Audio may be blocked until user gesture; ignore gracefully
        }
    }

    function updateAlarmLoop() {
        var anyRinging = timers.some(function (t) { return t.ringing; });
        if (anyRinging && !alarmLoopHandle) {
            playTimerChime();
            alarmLoopHandle = setInterval(function () {
                if (timers.some(function (t) { return t.ringing; })) {
                    playTimerChime();
                } else {
                    clearInterval(alarmLoopHandle);
                    alarmLoopHandle = null;
                }
            }, 4500);
        } else if (!anyRinging && alarmLoopHandle) {
            clearInterval(alarmLoopHandle);
            alarmLoopHandle = null;
        }
    }

    function ensureTicker() {
        if (tickInterval) return;
        tickInterval = setInterval(function () {
            var now = Date.now();
            var changed = false;
            var anyRunning = false;

            timers.forEach(function (t) {
                if (!t.running) return;
                anyRunning = true;
                var rem = Math.max(0, Math.round((t.endAt - now) / 1000));
                if (rem !== t.remainingSec) {
                    t.remainingSec = rem;
                    changed = true;
                }
                if (rem <= 0) {
                    t.running = false;
                    t.ringing = true;
                    t.remainingSec = 0;
                    changed = true;
                }
            });

            if (changed) {
                updateAlarmLoop();
                notify();
            }

            if (!anyRunning) {
                clearInterval(tickInterval);
                tickInterval = null;
            }
        }, 250);
    }

    function startTimer(label, durationSeconds) {
        var sec = Math.max(1, Math.round(Number(durationSeconds) || 60));
        var timer = {
            id: 'tmr-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
            label: label || 'Back-Timer',
            totalSec: sec,
            remainingSec: sec,
            running: true,
            ringing: false,
            endAt: Date.now() + sec * 1000
        };
        timers.push(timer);
        ensureTicker();
        notify();
        return timer;
    }

    function togglePause(id) {
        var t = timers.find(function (x) { return x.id === id; });
        if (!t) return;
        if (t.ringing) {
            t.ringing = false;
            updateAlarmLoop();
            notify();
            return;
        }
        if (t.running) {
            t.remainingSec = Math.max(0, Math.round((t.endAt - Date.now()) / 1000));
            t.running = false;
        } else {
            if (t.remainingSec <= 0) t.remainingSec = t.totalSec;
            t.endAt = Date.now() + t.remainingSec * 1000;
            t.running = true;
            ensureTicker();
        }
        notify();
    }

    function addSeconds(id, deltaSec) {
        var t = timers.find(function (x) { return x.id === id; });
        if (!t) return;
        t.ringing = false;
        t.remainingSec = Math.max(0, t.remainingSec + deltaSec);
        t.totalSec = Math.max(t.totalSec, t.remainingSec);
        if (t.running) {
            t.endAt = Date.now() + t.remainingSec * 1000;
        } else if (deltaSec > 0 && t.remainingSec > 0) {
            t.endAt = Date.now() + t.remainingSec * 1000;
            t.running = true;
            ensureTicker();
        }
        updateAlarmLoop();
        notify();
    }

    function resetTimer(id) {
        var t = timers.find(function (x) { return x.id === id; });
        if (!t) return;
        t.ringing = false;
        t.running = false;
        t.remainingSec = t.totalSec;
        updateAlarmLoop();
        notify();
    }

    function removeTimer(id) {
        timers = timers.filter(function (x) { return x.id !== id; });
        updateAlarmLoop();
        notify();
    }

    function getTimers() {
        return timers.map(function (t) { return Object.assign({}, t); });
    }

    function extractTimersFromText(text) {
        if (!text) return [];
        var found = [];
        var seen = {};
        var regex = /(\d+(?:[.,]\d+)?)\s*(?:[-–]\s*\d+(?:[.,]\d+)?\s*)?(Sekunden|Sek\.?|Minuten|Min\.?|Stunden|Stunde|Std\.?)/gi;
        var match;
        while ((match = regex.exec(text)) !== null) {
            var rawVal = Number(match[1].replace(',', '.'));
            var unit = match[2].toLowerCase();
            var seconds = 0;
            var label = '';
            if (unit.startsWith('sek')) {
                seconds = Math.round(rawVal);
                label = rawVal + ' Sek.';
            } else if (unit.startsWith('min')) {
                seconds = Math.round(rawVal * 60);
                label = rawVal + ' Min.';
            } else if (unit.startsWith('st')) {
                seconds = Math.round(rawVal * 3600);
                label = (String(rawVal).replace('.', ',')) + ' Std.';
            }
            if (seconds >= 5 && !seen[seconds]) {
                seen[seconds] = true;
                found.push({ seconds: seconds, label: label });
            }
        }
        return found;
    }

    global.BackbuchTimer = {
        setSoundEnabled: setSoundEnabled,
        subscribe: subscribe,
        formatClock: formatClock,
        playTimerChime: playTimerChime,
        startTimer: startTimer,
        togglePause: togglePause,
        addSeconds: addSeconds,
        resetTimer: resetTimer,
        removeTimer: removeTimer,
        getTimers: getTimers,
        extractTimersFromText: extractTimersFromText
    };
})(window);
