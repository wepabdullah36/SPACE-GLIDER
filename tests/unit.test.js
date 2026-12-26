'use strict';
/* Run with:  node --test tests/unit.test.js  */
const test = require('node:test');
const assert = require('node:assert/strict');
['data', 'storage', 'progress', 'engine'].forEach((f) => require(`../js/${f}.js`));
const { SG } = globalThis;
const { engine, progress, storage } = SG;

const memory = (init = {}) => {
    const m = new Map(Object.entries(init));
    return {
        getItem: (k) => (m.has(k) ? m.get(k) : null),
        setItem: (k, v) => m.set(k, String(v)),
        removeItem: (k) => m.delete(k)
    };
};

/* Autopilot: flap whenever the ship sinks below the lower part of the next gap. */
function bot(run) {
    const s = run.ship;
    const gate = run.gates.find((g) => g.x + engine.GATE_WIDTH >= s.x);
    const target = gate ? gate.gapY + gate.gap - 45 : run.height / 2 + 40;
    return { flap: s.velocity >= 0 && s.y + s.height + s.velocity >= target };
}

test('counts: 5 ships, 5 worlds, 20 levels', () => {
    assert.equal(SG.SHIPS.length, 5);
    assert.equal(SG.WORLDS.length, 5);
    assert.equal(SG.LEVELS.length, 20);
    SG.WORLDS.forEach((w) => assert.equal(SG.LEVELS.filter((l) => l.world === w.id).length, 4));
});

test('classic keeps the original physics, gap, speed and one-hit rule', () => {
    const run = engine.create({ mode: 'classic', width: 1200, height: 700, rng: progress.seeded(1) });
    assert.equal(run.ship.x, 300);
    assert.equal(run.ship.y, 350);
    engine.step(run, {});
    assert.equal(run.ship.velocity, 0.4);
    const x = run.gates[0].x;
    engine.step(run, { flap: true });
    assert.equal(run.ship.velocity, -8 + 0.4);
    assert.equal(x - run.gates[0].x, 3);
    assert.equal(run.gates[0].gap, 200);
    assert.equal(run.maxHp, 1);
    assert.equal(run.pickups.length + run.hazards.length, 0);
    for (let i = 0; i < 500 && !run.over; i++) engine.step(run, {});
    assert.ok(run.over && !run.won);
});

test('classic scores one point per gate', () => {
    const run = engine.create({ mode: 'classic', rng: progress.seeded(3) });
    for (let i = 0; i < 3000 && run.gatesPassed < 5; i++) engine.step(run, bot(run));
    assert.equal(run.score, run.gatesPassed);
    assert.ok(run.score >= 1);
});

/* Collisions are switched off here: this checks goals, checkpoints and wins for every level. */
test('all 20 levels reach their gate goal and report a win', () => {
    SG.LEVELS.forEach((level) => {
        const run = engine.create({ mode: 'levels', level: level.id, rng: progress.seeded(level.id) });
        let checkpoints = 0;
        for (let i = 0; i < 12000 && !run.over; i++) {
            run.timers.invuln = 999;
            run.fuel = run.maxFuel;
            engine.step(run, bot(run));
            checkpoints += run.events.filter((e) => e.type === 'checkpoint').length;
        }
        assert.ok(run.won, `level ${level.id} did not finish`);
        assert.equal(run.gatesPassed, level.gates);
        assert.equal(checkpoints, Math.floor((level.gates - 1) / 5));
    });
});

test('hull, shield, invulnerability and time penalty', () => {
    const crash = (run) => { run.ship.y = run.height - 1; engine.step(run, {}); };
    const run = engine.create({ mode: 'endless' });
    run.timers.shield = 100;
    crash(run);
    assert.equal(run.hp, 3);
    assert.equal(run.timers.shield, 0);
    run.timers.invuln = 0;
    crash(run);
    assert.equal(run.hp, 2);
    crash(run);
    assert.equal(run.hp, 2, 'invulnerable right after a hit');

    const timed = engine.create({ mode: 'time' });
    crash(timed);
    assert.equal(timed.penalty, 180);
    assert.ok(!timed.over);
});

test('empty tank stops the thrusters and ends the run', () => {
    const run = engine.create({ mode: 'survival', rng: progress.seeded(2) });
    run.fuel = 0;
    for (let i = 0; i < 300 && !run.over; i++) { run.timers.invuln = 99; engine.step(run, { flap: true }); }
    assert.equal(run.reason, 'fuel');
});

test('each power-up and pickup has its effect', () => {
    const run = engine.create({ mode: 'endless', rng: progress.seeded(5) });
    const grab = (type, power) => {
        run.pickups.length = 0;
        run.ship.y = 300;
        run.ship.velocity = 0;
        run.pickups.push({ type, power, x: run.ship.x + 22, y: run.ship.y + 15, r: 13 });
        engine.step(run, {});
    };
    ['shield', 'boost', 'magnet', 'double'].forEach((k) => { grab('power', k); assert.ok(run.timers[k] > 0, k); });
    run.hp = 1; grab('power', 'repair'); assert.equal(run.hp, 2);
    run.fuel = 10; grab('fuel'); assert.ok(run.fuel > 39);
    grab('coin'); assert.equal(run.coins, 1);
    grab('crystal'); assert.equal(run.crystals, 1);
});

test('magnet pulls coins in', () => {
    const run = engine.create({ mode: 'endless' });
    run.pickups = [{ type: 'coin', x: run.ship.x + 140, y: run.ship.y + 60, r: 9 }];
    run.timers.magnet = 300;
    for (let i = 0; i < 25; i++) engine.step(run, { flap: run.ship.velocity > 3 });
    assert.equal(run.coins, 1);
});

test('hold and button control schemes', () => {
    const hold = engine.create({ mode: 'endless', controls: 'hold' });
    for (let i = 0; i < 10; i++) engine.step(hold, { hold: true });
    assert.ok(hold.ship.velocity < 0);
    const direct = engine.create({ mode: 'endless', controls: 'buttons' });
    for (let i = 0; i < 10; i++) engine.step(direct, { down: true });
    assert.ok(direct.ship.velocity > 4);
    for (let i = 0; i < 40; i++) engine.step(direct, {});
    assert.ok(Math.abs(direct.ship.velocity) < 0.1);
});

test('checkpoint resume restores gates and score', () => {
    const run = engine.create({ mode: 'levels', level: 4, resume: { gates: 10, score: 123 } });
    assert.equal(run.gatesPassed, 10);
    assert.equal(run.score, 123);
    assert.equal(engine.summary(run).gatesThisRun, 0);
});

test('time trial finishes at 20 gates; endless changes world every 15', () => {
    const fly = (mode, stopAt) => {
        const run = engine.create({ mode, rng: progress.seeded(9) });
        const worlds = new Set();
        for (let i = 0; i < 30000 && !run.over && run.gatesPassed < stopAt; i++) {
            run.timers.invuln = 999;
            run.fuel = run.maxFuel;
            engine.step(run, bot(run));
            worlds.add(run.world.id);
        }
        return { run, worlds };
    };
    const timed = fly('time', 99).run;
    assert.ok(timed.won);
    assert.equal(timed.gatesPassed, 20);
    assert.equal(fly('endless', 61).worlds.size, 5);
});

test('gates, asteroids and drones all damage the ship; gates move', () => {
    ['asteroid', 'drone'].forEach((type) => {
        const run = engine.create({ mode: 'endless' });
        run.hazards = [{ type, x: run.ship.x + 20, y: run.ship.y + 15, baseY: run.ship.y + 15, amp: 0, vx: 0, vy: 0, r: 15, spin: 0 }];
        engine.step(run, {});
        assert.equal(run.hits, 1, type);
    });
    const run = engine.create({ mode: 'levels', level: 20 });
    Object.assign(run.gates[0], { x: run.ship.x, baseY: 10, gapY: 10, move: 0, gap: 100 });
    engine.step(run, {});
    assert.equal(run.hits, 1);
    const moving = engine.create({ mode: 'levels', level: 20 });
    const before = moving.gates[0].gapY;
    for (let i = 0; i < 30; i++) engine.step(moving, {});
    assert.notEqual(moving.gates[0].gapY, before);
});

test('clean gates build a combo multiplier; a hit resets it', () => {
    const run = engine.create({ mode: 'endless' });
    const pass = () => {
        run.gates = [{ x: run.ship.x - 80, gapY: 100, baseY: 100, gap: 500, move: 0, passed: false }];
        run.ship.y = 250;
        run.ship.velocity = 0;
        engine.step(run, {});
    };
    for (let i = 0; i < 10; i++) pass();
    assert.ok(run.combo >= 10);
    assert.ok(engine.multiplier(run) >= 3);
    run.ship.y = -50;
    engine.step(run, {});
    assert.equal(run.combo, 0);
});

test('world trophies and statistics are recorded', () => {
    const data = storage.sanitize(null);
    const p = data.profiles[0];
    for (let level = 1; level <= 4; level++) {
        progress.applyRun(data, p, {
            mode: 'levels', level, won: true, stars: 2, score: 10, gates: 8, gatesThisRun: 8, coins: 1,
            crystals: 0, powerups: 0, hits: 1, bestCombo: 3, seconds: 15, resumed: false
        }, '2026-12-23');
    }
    assert.ok(p.trophies.includes('world_nebula'));
    assert.deepEqual([p.stats.runs, p.stats.gates, p.stats.hits, p.stats.levelsWon, p.stats.playTime], [4, 32, 4, 4, 60]);
});

test('resize keeps gaps on screen', () => {
    const run = engine.create({ mode: 'levels', level: 20, width: 1400, height: 900 });
    engine.resize(run, 700, 460);
    assert.equal(run.ship.x, 175);
    run.gates.forEach((g) => assert.ok(g.gapY >= 20 && g.gapY + g.gap <= 460));
});

test('run results update coins, stars, unlocks, leaderboard and dailies', () => {
    const store = storage.createStore(memory());
    const p = store.profile();
    const result = progress.applyRun(store.data, p, {
        mode: 'levels', level: 1, won: true, stars: 3, score: 90, gates: 8, gatesThisRun: 8, coins: 12,
        crystals: 1, powerups: 1, hits: 0, bestCombo: 8, seconds: 20, resumed: false
    }, '2026-12-23');
    assert.equal(p.coins, 12 + result.winBonus);
    assert.equal(p.levelStars[1], 3);
    assert.ok(progress.isLevelUnlocked(p, 2));
    assert.ok(!progress.isLevelUnlocked(p, 3));
    assert.equal(result.rank, 1);
    assert.ok(p.achievements.includes('level1'));
    assert.equal(progress.dailyChallenges('2026-12-23').length, 3);
    assert.deepEqual(progress.dailyChallenges('2026-12-23'), progress.dailyChallenges('2026-12-23'));
});

test('time leaderboard is fastest first and capped at 10', () => {
    const data = storage.sanitize(null);
    for (let i = 15; i > 0; i--) progress.submitScore(data, 'time', 'A', i, '2026-01-01');
    assert.deepEqual(data.leaderboard.time.map((e) => e.value), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('missions and daily rewards cannot be claimed twice', () => {
    const p = storage.newProfile('p1', 'A');
    assert.ok(!progress.claimMission(p, 'm1'));
    p.stats.gates = 50;
    assert.ok(progress.claimMission(p, 'm1'));
    assert.ok(!progress.claimMission(p, 'm1'));
    assert.equal(progress.claimReward(p, '2026-12-23').coins, 50);
    assert.equal(progress.claimReward(p, '2026-12-23'), false);
    assert.equal(progress.claimReward(p, '2026-12-22'), false, 'clock moved back');
    assert.equal(progress.claimReward(p, '2026-12-24').day, 2);
    assert.equal(progress.claimReward(p, '2026-12-30').day, 1, 'streak broken');
});

test('shop: ships, upgrades, looks and items', () => {
    const p = storage.newProfile('p1', 'A');
    assert.ok(!progress.buyShip(p, 'falcon'));
    p.coins = 2000;
    assert.ok(progress.buyShip(p, 'falcon'));
    assert.equal(p.ship, 'falcon');
    assert.ok(progress.buyUpgrade(p, 'falcon', 'hull'));
    assert.equal(engine.create({ mode: 'endless', shipId: 'falcon', upgrades: p.upgrades.falcon }).maxHp, 3);
    assert.ok(progress.equipLook(p, 'hull', '#ffd24a'));
    assert.ok(progress.buyItem(p, 'revive'));
    assert.equal(p.coins, 2000 - 300 - 100 - 300 - 200);
    assert.ok(!progress.buyShip(p, 'phantom'), 'needs crystals too');
});

test('original best score is carried over', () => {
    const store = storage.createStore(memory({ spaceGliderBest: '17' }));
    assert.equal(store.profile().classicBest, 17);
    assert.equal(store.data.leaderboard.classic[0].value, 17);
});

test('corrupt and hostile save data is repaired', () => {
    const backend = memory({ [storage.KEY]: '{not json' });
    const store = storage.createStore(backend);
    assert.ok(store.recovered);
    assert.equal(backend.getItem(storage.BACKUP_KEY), '{not json');
    const data = storage.sanitize({
        active: 'zzz', settings: { music: 9, controls: 'x' },
        profiles: [{ name: '<img src=x>', coins: -5, ship: 'titan', owned: 'all', upgrades: { glider: { hull: 99 } } }],
        leaderboard: { endless: 'no' }
    });
    const p = data.profiles[0];
    assert.equal(data.active, p.id);
    assert.ok(!/[<>]/.test(p.name));
    assert.equal(p.coins, 0);
    assert.equal(p.ship, 'glider');
    assert.equal(p.upgrades.glider.hull, 3);
    assert.equal(data.settings.music, 1);
    assert.equal(data.settings.controls, 'tap');
});

test('profiles, export/import and blocked storage', () => {
    const store = storage.createStore(memory());
    store.addProfile('B'); store.addProfile('C'); store.addProfile('D');
    assert.equal(store.addProfile('E'), null);
    assert.ok(store.deleteProfile('p2'));
    const copy = storage.createStore(memory());
    assert.ok(copy.importData(store.exportData()));
    assert.equal(copy.data.profiles.length, 3);
    assert.ok(!copy.importData('{"a":1}'));
    const blocked = storage.createStore({ getItem() { throw new Error(); }, setItem() { throw new Error(); } });
    assert.equal(blocked.save(), false);
});

test('space weather warns, activates and clears; Classic stays calm', () => {
    const SG = globalThis.SG;
    const fly = (mode) => {
        const run = SG.engine.create({ mode, rng: () => 0.5 });
        const seen = new Set();
        for (let i = 0; i < 1600; i++) {
            run.hp = run.maxHp = 99; run.over = false; run.fuel = run.maxFuel; run.ship.y = 300; run.ship.velocity = 0;
            SG.engine.step(run, {});
            seen.add(run.weather ? (run.weather.active ? 'active' : 'warn') : 'calm');
        }
        return [[...seen].sort().join(), run.weather];
    };
    assert.deepStrictEqual(fly('endless'), ['active,calm,warn', null]);
    assert.strictEqual(fly('classic')[0], 'calm');
});
