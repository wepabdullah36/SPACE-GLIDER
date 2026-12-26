/*
 * Game simulation. No DOM, canvas or audio, so it can be tested in Node.
 * One step() is one 60 Hz frame; the physics constants are the original ones.
 */
(function (root) {
    'use strict';
    const SG = root.SG = root.SG || {};

    const GRAVITY = 0.4;          // original
    const THRUST = -8;            // original
    const GATE_WIDTH = 80;        // original
    const CLASSIC_GAP = 200;      // original
    const CLASSIC_SPEED = 3;      // original
    const SPACING = 300;          // original: next gate once the last one is 300px in
    const FPS = 60;
    const FUEL_PER_FRAME = 0.03;
    const FUEL_PER_FLAP = 0.2;

    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

    function create(opts) {
        const mode = opts.mode || 'classic';
        const rng = opts.rng || Math.random;
        const width = opts.width || 1200;
        const height = opts.height || 700;
        const classic = mode === 'classic';
        const spec = classic ? SG.SHIPS[0] : (SG.SHIPS.find((s) => s.id === opts.shipId) || SG.SHIPS[0]);
        const up = (!classic && opts.upgrades) || {};
        const level = mode === 'levels' ? SG.LEVELS[(opts.level || 1) - 1] : null;
        const resume = opts.resume || null;
        const items = (!classic && opts.items) || {};

        const maxHp = classic ? 1 : spec.hull + (up.hull || 0);
        const maxFuel = spec.fuel + 20 * (up.tank || 0);

        const run = {
            mode, level, rng, width, height, spec, up,
            controls: opts.controls || 'tap',
            world: level ? SG.WORLDS.find((w) => w.id === level.world) : SG.WORLDS[0],
            ship: { x: width / 4, y: height / 2, width: spec.w, height: spec.h, velocity: 0, rotation: 0 },
            gates: [], pickups: [], hazards: [], events: [],
            hp: maxHp, maxHp,
            fuel: maxFuel * (items.reserve ? 1.5 : 1), maxFuel,
            usesFuel: mode === 'levels' || mode === 'endless' || mode === 'survival',
            timers: { shield: items.startShield ? 600 : 0, boost: 0, magnet: 0, double: 0, invuln: resume ? 90 : 0 },
            frame: 0, penalty: 0,
            score: resume ? resume.score : 0,
            gatesPassed: resume ? resume.gates : 0,
            startGates: resume ? resume.gates : 0,
            spawned: resume ? resume.gates : 0,
            resumed: !!resume,
            checkpoint: resume ? { score: resume.score, gates: resume.gates } : null,
            coins: 0, crystals: 0, powerups: 0, hits: 0, combo: 0, bestCombo: 0,
            over: false, won: false, reason: ''
        };
        if (mode === 'endless') run.world = SG.WORLDS[Math.floor(run.gatesPassed / 15) % SG.WORLDS.length];
        if (mode === 'survival') run.world = SG.WORLDS[1];
        if (mode === 'time') run.world = SG.WORLDS[3];
        if (mode !== 'survival') spawnGate(run);
        return run;
    }

    /* Difficulty for the next gate / the current scroll speed. */
    function tuning(run) {
        if (run.mode === 'classic') return { speed: CLASSIC_SPEED, gap: CLASSIC_GAP, move: 0, asteroids: 0, drones: 0 };
        if (run.level) return run.level;
        if (run.mode === 'time') return { speed: 4.2, gap: 205, move: 20, asteroids: 0.15, drones: 0 };
        if (run.mode === 'survival') return { speed: 3 + Math.min(3, run.frame / 3600), gap: 0, move: 0, asteroids: 1, drones: 0.3 };
        const n = run.gatesPassed;
        return {
            speed: Math.min(6, 3 + n * 0.05),
            gap: Math.max(160, 215 - n),
            move: n < 10 ? 0 : Math.min(60, (n - 10) * 2),
            asteroids: n < 8 ? 0 : Math.min(0.6, (n - 8) * 0.025),
            drones: n < 18 ? 0 : Math.min(0.45, (n - 18) * 0.02)
        };
    }

    function goalGates(run) {
        if (run.level) return run.level.gates;
        return run.mode === 'time' ? SG.TIME_TRIAL_GATES : Infinity;
    }

    function spawnGate(run) {
        if (run.spawned >= goalGates(run)) return;
        const t = tuning(run);
        const { rng, height } = run;
        const classic = run.mode === 'classic';
        const margin = classic ? 50 : 50 + t.move;
        const range = Math.max(0, height - t.gap - 2 * margin);
        let gapY = margin + rng() * range;
        const prev = run.gates[run.gates.length - 1];
        // Outside Classic, limit the height change between neighbours so every gate is reachable.
        if (!classic && prev) gapY = clamp(gapY, prev.baseY - 220, prev.baseY + 220);
        if (!classic && !prev) gapY = clamp(height / 2 - t.gap / 2, margin, margin + range);
        const gate = {
            x: prev ? Math.max(run.width, prev.x + SPACING + 3) : run.width,
            gapY, baseY: gapY, gap: t.gap, move: t.move, phase: rng() * Math.PI * 2, passed: false
        };
        run.gates.push(gate);
        run.spawned++;
        if (!classic) decorate(run, gate, t);
    }

    /* Pickups and hazards that travel with a gate. */
    function decorate(run, gate, t) {
        const { rng, height } = run;
        const mid = gate.gapY + gate.gap / 2;
        for (let i = 0; i < 3; i++) addPickup(run, 'coin', gate.x + 10 + i * 30, mid + (i === 1 ? -14 : 0));

        const between = gate.x + GATE_WIDTH + (SPACING - GATE_WIDTH) / 2;
        const free = () => clamp(mid + (rng() - 0.5) * 260, 30, height - 30);
        if (run.usesFuel && run.spawned % 3 === 0) addPickup(run, 'fuel', between - 40, free());
        if (rng() < 0.22) addPickup(run, 'crystal', between + 40, free());
        if (run.spawned > 1 && rng() < 0.2) addPickup(run, 'power', between, free(), randomPower(run));

        // Hazards sit above or below the flight line, leaving a clear lane through the middle.
        const offLane = () => {
            const side = rng() < 0.5 ? -1 : 1;
            return clamp(mid + side * (gate.gap / 2 + 20 + rng() * 90), 30, height - 30);
        };
        if (rng() < t.asteroids) addAsteroid(run, between, offLane(), 0, (rng() - 0.5) * 0.3);
        if (rng() < t.drones) addDrone(run, between + 20, offLane(), 35);
    }

    function randomPower(run) {
        const kinds = Object.keys(SG.POWERUPS).filter((k) => !(k === 'repair' && run.mode === 'time'));
        return kinds[Math.floor(run.rng() * kinds.length)];
    }

    function addPickup(run, type, x, y, power) {
        run.pickups.push({ type, x, y, power, r: type === 'coin' ? 9 : 13 });
    }
    function addAsteroid(run, x, y, vx, vy) {
        run.hazards.push({ type: 'asteroid', x, y, vx, vy, r: 14 + run.rng() * 12, spin: run.rng() * 6 });
    }
    function addDrone(run, x, y, amp) {
        run.hazards.push({ type: 'drone', x, y, baseY: y, amp, vx: 0, r: 13, spin: run.rng() * 6 });
    }

    const emit = (run, type, extra) => run.events.push(Object.assign({ type, x: run.ship.x, y: run.ship.y }, extra));

    function flap(run) {
        if (run.usesFuel && run.fuel <= 0) return;
        run.ship.velocity = THRUST * run.spec.thrust;
        if (run.usesFuel) run.fuel = Math.max(0, run.fuel - FUEL_PER_FLAP);
        emit(run, 'flap');
    }

    function moveShip(run, input) {
        const ship = run.ship;
        const g = GRAVITY * run.spec.gravity * (run.mode === 'classic' ? 1 : run.world.gravity);
        const powered = !run.usesFuel || run.fuel > 0;
        if (run.controls === 'buttons') {
            // Direct steering: no gravity unless the tank is empty.
            const dir = powered ? (input.down ? 1 : 0) - (input.up ? 1 : 0) : 0;
            ship.velocity = powered ? ship.velocity + (dir * 6 - ship.velocity) * 0.2 : ship.velocity + g;
            if (dir && run.usesFuel) run.fuel = Math.max(0, run.fuel - FUEL_PER_FRAME / 2);
        } else {
            if (run.controls === 'hold' && input.hold && powered) {
                ship.velocity = Math.max(-6 * run.spec.thrust, ship.velocity - 0.8 * run.spec.thrust);
                if (run.usesFuel) run.fuel = Math.max(0, run.fuel - FUEL_PER_FRAME);
            }
            if (run.controls === 'tap' && input.flap) flap(run);
            ship.velocity += g;
        }
        ship.y += ship.velocity;
        ship.rotation = ship.velocity * 0.05;
    }

    function finish(run, won, reason) {
        run.over = true;
        run.won = won;
        run.reason = reason;
        emit(run, won ? 'win' : 'crash');
    }

    /* Applies one collision. Shield and boost absorb it; Classic is instant. */
    function damage(run, reason) {
        const t = run.timers;
        if (t.invuln > 0 || t.boost > 0) return;
        if (t.shield > 0) {
            t.shield = 0;
            t.invuln = 60;
            emit(run, 'shieldBreak');
            return;
        }
        run.hits++;
        run.combo = 0;
        t.invuln = 90;
        if (run.mode === 'time') {
            run.penalty += 3 * FPS;
            emit(run, 'hit');
            return;
        }
        run.hp--;
        emit(run, 'hit');
        if (run.hp <= 0) finish(run, false, reason);
    }

    const rectHitsCircle = (s, c, pad) => {
        const dx = c.x - clamp(c.x, s.x + pad, s.x + s.width - pad);
        const dy = c.y - clamp(c.y, s.y + pad, s.y + s.height - pad);
        return dx * dx + dy * dy < c.r * c.r;
    };

    function collect(run, p) {
        if (p.type === 'coin') { run.coins++; emit(run, 'coin', { x: p.x, y: p.y }); return; }
        if (p.type === 'crystal') {
            run.crystals++;
            run.score += 5;
            run.fuel = Math.min(run.maxFuel, run.fuel + 8);
            emit(run, 'crystal', { x: p.x, y: p.y });
            return;
        }
        if (p.type === 'fuel') {
            run.fuel = Math.min(run.maxFuel, run.fuel + 30);
            emit(run, 'fuel', { x: p.x, y: p.y });
            return;
        }
        const t = run.timers;
        const up = run.up;
        run.powerups++;
        if (p.power === 'shield') t.shield = (8 + 1.5 * (up.shield || 0)) * FPS;
        if (p.power === 'boost') t.boost = (3 + 0.7 * (up.boost || 0)) * FPS;
        if (p.power === 'magnet') t.magnet = (7 + 2 * (up.magnet || 0)) * FPS;
        if (p.power === 'double') t.double = 10 * FPS;
        if (p.power === 'repair') run.hp = Math.min(run.maxHp, run.hp + 1);
        emit(run, 'power', { power: p.power, x: p.x, y: p.y });
    }

    function passGate(run, gate) {
        gate.passed = true;
        run.gatesPassed++;
        if (run.mode === 'classic') {
            run.score++;
        } else {
            const perfect = Math.abs(run.ship.y + run.ship.height / 2 - (gate.gapY + gate.gap / 2)) < 28;
            // A gate clipped moments ago does not count towards the combo.
            if (run.timers.invuln === 0 || run.timers.boost > 0) run.combo += perfect ? 2 : 1;
            run.bestCombo = Math.max(run.bestCombo, run.combo);
            run.score += 10 * multiplier(run) * (run.timers.double > 0 ? 2 : 1);
            if (perfect) emit(run, 'perfect');
        }
        emit(run, 'gate');

        if (run.gatesPassed >= goalGates(run)) { finish(run, true, 'complete'); return; }

        const every = run.mode === 'levels' ? 5 : run.mode === 'endless' ? 10 : 0;
        if (every && run.gatesPassed % every === 0) {
            run.checkpoint = { score: run.score, gates: run.gatesPassed };
            emit(run, 'checkpoint');
        }
        if (run.mode === 'endless' && run.gatesPassed % 15 === 0) {
            run.world = SG.WORLDS[(run.gatesPassed / 15) % SG.WORLDS.length];
            emit(run, 'world');
        }
    }

    const multiplier = (run) => Math.min(5, 1 + Math.floor(run.combo / 5));

    /* Space weather: calm, then a 3s warning, then 8s of effect. */
    const WEATHER = {
        asteroids: 'Asteroid storm', meteors: 'Meteor shower', radiation: 'Cosmic radiation: power-ups drain fast',
        flare: 'Solar flare: fuel drains fast', fog: 'Space fog: low visibility'
    };
    const CALM = 15 * FPS, WARN = 3 * FPS, ACTIVE = 8 * FPS;

    function weather(run) {
        if (run.mode === 'classic' || run.mode === 'time') return;
        const at = run.frame % (CALM + WARN + ACTIVE);
        if (at === CALM) {
            const kinds = Object.keys(WEATHER);
            const type = kinds[Math.floor(run.rng() * kinds.length)];
            run.weather = { type, name: WEATHER[type], active: false };
            emit(run, 'weatherWarn');
        }
        if (!run.weather) return;
        if (at === 0) { run.weather = null; return; }
        if (at === CALM + WARN) run.weather.active = true;
        if (!run.weather.active) return;
        const { type } = run.weather;
        const { rng, width, height, timers } = run;
        const y = () => 20 + rng() * (height - 40);
        if (type === 'asteroids' && run.frame % 50 === 0) addAsteroid(run, width + 30, y(), 0, (rng() - 0.5) * 1.2);
        if (type === 'meteors' && run.frame % 65 === 0) addAsteroid(run, width + 30, y(), -3, 1.5);
        if (type === 'flare' && run.usesFuel) run.fuel = Math.max(0, run.fuel - FUEL_PER_FRAME);
        if (type === 'radiation') ['shield', 'boost', 'magnet', 'double'].forEach((k) => { if (timers[k] > 0) timers[k]--; });
    }

    function step(run, input) {
        run.events.length = 0;
        if (run.over) return run;
        input = input || {};
        run.frame++;
        const t = run.timers;
        Object.keys(t).forEach((k) => { if (t[k] > 0) t[k] = Math.max(0, t[k] - 1); });

        weather(run);
        const tune = tuning(run);
        const speed = tune.speed * (t.boost > 0 ? 1.8 : 1);
        moveShip(run, input);
        const ship = run.ship;
        if (run.usesFuel) run.fuel = Math.max(0, run.fuel - FUEL_PER_FRAME);

        // Screen edges.
        if (ship.y < 0 || ship.y + ship.height > run.height) {
            const bottom = ship.y + ship.height > run.height;
            const dry = run.usesFuel && run.fuel <= 0 && bottom;
            if (run.mode === 'classic' || dry) {
                run.hp = 0;
                finish(run, false, dry ? 'fuel' : 'edge');
                return run;
            }
            ship.y = clamp(ship.y, 0, run.height - ship.height);
            ship.velocity = bottom ? -7 : 2;
            damage(run, 'edge');
            if (run.over) return run;
        }

        if (run.mode === 'survival') survivalSpawns(run, tune);

        run.gates.forEach((g) => {
            g.x -= speed;
            if (g.move) g.gapY = g.baseY + Math.sin(run.frame / 45 + g.phase) * g.move;
        });
        run.hazards.forEach((h) => {
            h.x -= speed - h.vx;
            h.spin += 0.02;
            if (h.type === 'drone') h.y = h.baseY + Math.sin(run.frame / 30 + h.spin) * h.amp;
            else {
                h.y += h.vy;
                if (h.y < h.r || h.y > run.height - h.r) h.vy *= -1;
            }
        });

        // Pickups, with magnet pull.
        const reach = t.magnet > 0 ? 170 + 30 * (run.up.magnet || 0) : run.spec.magnet;
        const cx = ship.x + ship.width / 2;
        const cy = ship.y + ship.height / 2;
        for (let i = run.pickups.length - 1; i >= 0; i--) {
            const p = run.pickups[i];
            p.x -= speed;
            const d = Math.hypot(cx - p.x, cy - p.y);
            if (reach && p.type !== 'power' && d < reach && d > 0) {
                const pull = Math.min(d, speed + 6);
                p.x += ((cx - p.x) / d) * pull;
                p.y += ((cy - p.y) / d) * pull;
            }
            if (rectHitsCircle(ship, p, 0)) {
                collect(run, p);
                run.pickups.splice(i, 1);
            } else if (p.x < -30) {
                run.pickups.splice(i, 1);
            }
        }

        // Gates: scoring, then collision (same rectangle test as the original).
        for (const g of run.gates) {
            if (!g.passed && g.x + GATE_WIDTH < ship.x) passGate(run, g);
            if (run.over) return run;
            if (ship.x < g.x + GATE_WIDTH && ship.x + ship.width > g.x &&
                (ship.y < g.gapY || ship.y + ship.height > g.gapY + g.gap)) {
                damage(run, 'gate');
                if (run.over) return run;
            }
        }
        for (const h of run.hazards) {
            if (rectHitsCircle(ship, h, 4)) {
                damage(run, h.type);
                if (run.over) return run;
            }
        }

        run.gates = run.gates.filter((g, i, all) => g.x + GATE_WIDTH >= 0 || i === all.length - 1);
        run.hazards = run.hazards.filter((h) => h.x > -60);
        const last = run.gates[run.gates.length - 1];
        if (run.mode !== 'survival' && last && last.x < run.width - SPACING) spawnGate(run);

        if (run.mode === 'survival' && run.frame % (FPS / 2) === 0) run.score += 5;
        return run;
    }

    function survivalSpawns(run, tune) {
        const { rng, height, width } = run;
        const every = Math.max(20, 55 - Math.floor(run.frame / 240));
        if (run.frame % every === 0) {
            addAsteroid(run, width + 30, 20 + rng() * (height - 40), -rng() * 1.2, (rng() - 0.5) * 1.6);
        }
        if (run.frame > 900 && run.frame % 180 === 0 && rng() < tune.drones + 0.3) {
            addDrone(run, width + 30, 90 + rng() * (height - 180), 60);
        }
        if (run.frame % 70 === 0) addPickup(run, 'coin', width + 20, 40 + rng() * (height - 80));
        if (run.frame % 240 === 0) addPickup(run, 'fuel', width + 20, 60 + rng() * (height - 120));
        if (run.frame % 420 === 0) addPickup(run, 'power', width + 20, 60 + rng() * (height - 120), randomPower(run));
        if (run.frame % 500 === 0) addPickup(run, 'crystal', width + 20, 60 + rng() * (height - 120));
    }

    /* Keeps the run playable when the window or orientation changes. */
    function resize(run, width, height) {
        const ky = height / run.height;
        const dx = width / 4 - run.ship.x;
        run.width = width;
        run.height = height;
        run.ship.x += dx;
        run.ship.y = clamp(run.ship.y * ky, 0, height - run.ship.height);
        const fit = (y, gap) => clamp(y * ky, 20, Math.max(20, height - gap - 20));
        run.gates.forEach((g) => { g.x += dx; g.baseY = fit(g.baseY, g.gap); g.gapY = fit(g.gapY, g.gap); });
        run.pickups.concat(run.hazards).forEach((o) => { o.x += dx; o.y *= ky; if (o.baseY !== undefined) o.baseY *= ky; });
    }

    function stars(run) {
        if (!run.won) return 0;
        if (run.hits === 0 && !run.resumed) return 3;
        return run.hp >= run.maxHp / 2 ? 2 : 1;
    }

    function summary(run) {
        return {
            mode: run.mode, level: run.level ? run.level.id : 0, won: run.won, reason: run.reason,
            score: run.score, gates: run.gatesPassed, gatesThisRun: run.gatesPassed - run.startGates,
            coins: run.coins, crystals: run.crystals, powerups: run.powerups, hits: run.hits,
            bestCombo: run.bestCombo, seconds: (run.frame + run.penalty) / FPS, stars: stars(run),
            resumed: run.resumed
        };
    }

    SG.engine = { create, step, resize, summary, stars, multiplier, goalGates, tuning, GATE_WIDTH, FPS };
})(typeof window !== 'undefined' ? window : globalThis);
