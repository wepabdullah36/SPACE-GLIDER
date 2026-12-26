/* Wires everything together: run lifecycle, fixed-step loop and HUD. */
(function () {
    'use strict';
    const { engine, progress } = window.SG;
    const $ = (id) => document.getElementById(id);
    const STEP = 1000 / engine.FPS;

    let backend;
    try { backend = window.localStorage; } catch (e) { backend = null; }   // blocked storage
    backend = backend || { getItem: () => null, setItem() { throw new Error('unavailable'); }, removeItem() {} };

    const store = SG.storage.createStore(backend);
    const canvas = $('gameCanvas');
    const renderer = SG.render.createRenderer(canvas);
    const audio = SG.audio.createAudio();
    const touch = { thrust: $('btnThrust'), up: $('btnUp'), down: $('btnDown') };
    const hud = $('hud');

    let run = null;
    let paused = false;
    let countdown = 0;          // short "get ready" after resuming
    let ended = false;
    let lastArgs = null;
    let restartsUsed = 0;
    let lastScore = 0;
    let endTimer = 0;
    let previous = performance.now();
    let owed = 0;
    let fps = 60;

    const app = {
        store, renderer, audio,
        start(mode, level) {
            restartsUsed = 0;
            lastScore = 0;
            begin({ mode, level });
        },
        restart() { if (lastArgs) app.start(lastArgs.mode, lastArgs.level); },
        continueRun() {
            if (!run || !canContinue()) return;
            if (run.mode === 'endless' && restartsUsed > 0) store.profile().items.revive--;
            restartsUsed++;
            begin({ mode: run.mode, level: lastArgs.level, resume: run.checkpoint });
        },
        pause() {
            if (!run || run.over || paused) return;
            paused = true;
            input.clear();
            ui.show('pause');
        },
        resume() {
            paused = false;
            countdown = 60;
            input.clear();
            ui.hide();
            document.activeElement.blur();
        },
        quit() {
            // Leaving mid-run keeps the coins and progress earned so far.
            if (run && !ended) settle();
            clearTimeout(endTimer);
            run = null;
            paused = false;
            hud.classList.add('hidden');
            $('touch').classList.add('hidden');
            renderer.clearEffects();
            ui.show('menu');
            audio.music(SG.WORLDS[0].root);
        },
        applySettings() {
            const s = store.data.settings;
            renderer.configure(s);
            audio.configure(s);
            $('fps').classList.toggle('hidden', !s.showFps);
            store.save();
        }
    };

    const ui = SG.ui.createUI($('screen'), app);
    const input = SG.input.createInput(canvas, touch,
        () => (paused ? app.resume() : app.pause()),
        () => { audio.unlock(); });
    input.setActive(() => !!run && !run.over && !paused);

    function begin(args) {
        if (run && !ended) settle();
        clearTimeout(endTimer);
        const p = store.profile();
        const items = {};
        if (args.mode !== 'classic' && !args.resume) {
            const usesFuel = args.mode !== 'time';
            ['startShield', 'reserve'].forEach((k) => {
                if (p.items[k] > 0 && (k !== 'reserve' || usesFuel)) { items[k] = true; p.items[k]--; }
            });
        }
        lastArgs = { mode: args.mode, level: args.level };
        run = engine.create(Object.assign({
            width: renderer.view.width, height: renderer.view.height,
            shipId: p.ship, upgrades: p.upgrades[p.ship], items, controls: store.data.settings.controls
        }, args));
        ended = false;
        paused = false;
        countdown = 0;
        owed = 0;
        store.save();
        input.clear();
        renderer.clearEffects();
        ui.hide();
        hud.classList.remove('hidden');
        showTouch();
        document.activeElement.blur();
        audio.unlock();
        audio.music(run.world.root);
        drawHud();
    }

    function showTouch() {
        const steering = run.controls === 'buttons';
        const coarse = window.matchMedia('(pointer: coarse)').matches;
        $('touch').classList.remove('hidden');
        touch.up.classList.toggle('hidden', !steering);
        touch.down.classList.toggle('hidden', !steering);
        touch.thrust.classList.toggle('hidden', steering || !coarse);
    }

    function canContinue() {
        if (!run || run.won || !run.checkpoint) return false;
        if (run.mode === 'levels') return true;
        return run.mode === 'endless' && (restartsUsed === 0 || store.profile().items.revive > 0);
    }

    /* Banks a run's results exactly once. */
    function settle() {
        ended = true;
        const summary = engine.summary(run);
        if (run.resumed) summary.replaces = lastScore;
        lastScore = summary.score;
        const result = progress.applyRun(store.data, store.profile(), summary, progress.dayKey());
        store.save();
        return Object.assign({ summary }, result);
    }

    function endRun() {
        const result = settle();
        if (canContinue()) {
            result.continueLabel = `Continue from gate ${run.checkpoint.gates}` +
                (run.mode === 'endless' && restartsUsed > 0 ? ' (uses 1 Revive Token)' : '');
        }
        ui.setResult(result);
        $('touch').classList.add('hidden');
        endTimer = setTimeout(() => {          // same pause as the original
            hud.classList.add('hidden');
            ui.show('results');
        }, 500);
    }

    const TEXT = {
        checkpoint: ['CHECKPOINT', '#39ff88'], perfect: ['PERFECT', '#ffe14d'], fuel: ['+FUEL', '#9dff57'],
        crystal: ['+CRYSTAL', '#6ffcff'], shieldBreak: ['SHIELD DOWN', '#4da6ff'], world: ['NEW WORLD', '#ffffff']
    };

    function react(event) {
        if (event.type !== 'perfect' && event.type !== 'world') audio.play(event.type);
        const cx = event.x + run.ship.width / 2;
        if (TEXT[event.type]) renderer.floatText(event.x + 20, event.y - 14, TEXT[event.type][0], TEXT[event.type][1]);
        if (event.type === 'power') {
            renderer.floatText(event.x, event.y - 14, SG.POWERUPS[event.power].name.toUpperCase(), SG.POWERUPS[event.power].color);
            renderer.burst(event.x, event.y, SG.POWERUPS[event.power].color, 20, 6);
        }
        if (event.type === 'flap') renderer.burst(event.x, event.y + run.ship.height / 2, store.profile().look.trail === 'rainbow' ? '#ff66ff' : store.profile().look.trail, 10, 4);
        if (event.type === 'coin') renderer.burst(event.x, event.y, '#ffd24a', 6, 4);
        if (event.type === 'hit') { renderer.burst(cx, event.y, '#ff4d4d', 25, 7); renderer.jolt(12); }
        if (event.type === 'crash') { renderer.burst(cx, event.y, '#ff8c1a', 60, 9); renderer.jolt(20); }
        if (event.type === 'win') renderer.burst(cx, event.y, '#39ff88', 60, 9);
        if (event.type === 'world') audio.music(run.world.root);
    }

    function drawHud() {
        const classic = run.mode === 'classic';
        const goal = engine.goalGates(run);
        $('gameScore').textContent = run.mode === 'time' ? ((run.frame + run.penalty) / engine.FPS).toFixed(1) + 's' : run.score;
        hud.classList.toggle('classic', classic);
        $('hudMode').textContent = run.level ? `L${run.level.id} · ${run.level.name}` : SG.MODES[run.mode].name;
        $('hudGoal').textContent = Number.isFinite(goal) ? `Gate ${run.gatesPassed}/${goal}`
            : run.mode === 'survival' ? `${Math.floor(run.frame / engine.FPS)}s` : `Gate ${run.gatesPassed}`;
        $('hudHull').textContent = run.mode === 'time' ? '' : '♥'.repeat(run.hp) + '♡'.repeat(Math.max(0, run.maxHp - run.hp));
        $('hudFuel').classList.toggle('hidden', !run.usesFuel);
        const ratio = Math.min(1, run.fuel / run.maxFuel);
        $('hudFuelBar').style.width = ratio * 100 + '%';
        $('hudFuel').classList.toggle('low', ratio < 0.25);
        $('hudCoins').textContent = `● ${run.coins}   ◆ ${run.crystals}`;
        const w = run.weather;
        const warning = w ? `${w.active ? '' : 'INCOMING: '}${w.name}` : '';
        if ($('hudWeather').textContent !== warning) $('hudWeather').textContent = warning;
        const mult = engine.multiplier(run);
        $('hudCombo').textContent = run.combo > 1 ? `COMBO ${run.combo}${mult > 1 ? ' · x' + mult : ''}` : '';
        $('hudTimers').textContent = ['shield', 'boost', 'magnet', 'double'].filter((k) => run.timers[k] > 0)
            .map((k) => `${SG.POWERUPS[k].name} ${Math.ceil(run.timers[k] / engine.FPS)}s`).join('  ·  ');
    }

    function frame(now) {
        const elapsed = Math.min(100, now - previous);
        previous = now;
        fps += (1000 / Math.max(1, elapsed) - fps) * 0.05;

        if (run && !paused && !run.over) {
            // Fixed 60 Hz steps: the same speed on 60, 120 and 144 Hz screens.
            owed += elapsed;
            while (owed >= STEP && !run.over) {
                owed -= STEP;
                if (countdown > 0) { countdown--; continue; }
                engine.step(run, input.read());
                run.events.forEach(react);
            }
            drawHud();
            if (run.over && !ended) endRun();
        } else {
            owed = 0;
            input.read();       // keeps the gamepad pause button working
        }
        $('getReady').classList.toggle('hidden', !(countdown > 0 && !paused));
        if (store.data.settings.showFps) $('fps').textContent = Math.round(fps) + ' FPS';
        renderer.draw(run, run && run.mode === 'classic' ? CLASSIC_LOOK : store.profile().look, { frozen: paused });
        requestAnimationFrame(frame);
    }

    const CLASSIC_LOOK = { hull: '#00ffff', cockpit: '#0080ff', trail: '#ff6600', decal: 'none' };

    window.addEventListener('resize', () => {
        renderer.resize();
        if (run) engine.resize(run, renderer.view.width, renderer.view.height);
    });
    document.addEventListener('visibilitychange', () => {
        audio.suspend(document.hidden);
        if (document.hidden) app.pause();
    });
    ['pointerdown', 'keydown'].forEach((type) => window.addEventListener(type, () => {
        audio.unlock();
        audio.music(run ? run.world.root : SG.WORLDS[0].root);
    }, { once: true }));
    $('btnPause').addEventListener('click', () => app.pause());

    app.applySettings();
    ui.show('menu');
    // Read-only handle used by the browser tests.
    window.SG.debug = { get run() { return run; }, store, app };
    requestAnimationFrame(frame);
})();
