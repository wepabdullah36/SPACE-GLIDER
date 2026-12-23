'use strict';
/*
 * Browser tests. Needs Playwright with Chromium (only for testing, not for the game):
 *   node tests/e2e.js            (set SHOTS=dir to save screenshots)
 */
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, devices } = require('playwright');

const URL = process.env.URL || pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const SHOTS = process.env.SHOTS;
let passed = 0;
let failed = 0;
const errors = [];

async function check(name, fn) {
    try { await fn(); passed++; console.log('ok   ' + name); }
    catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message.split('\n')[0]); }
}

const click = (page, action, arg) =>
    page.click(`#screen [data-action="${action}"]` + (arg === undefined ? '' : `[data-arg="${arg}"]`), { timeout: 3000 });
const state = (page, fn, arg) => page.evaluate(fn, arg);
const shot = async (page, name) => {
    if (!SHOTS) return;
    await page.waitForTimeout(450);     // let the entry animation finish
    await page.screenshot({ path: path.join(SHOTS, name + '.png') });
};

/* Autopilot that presses the real keyboard thrust path via synthetic events. */
const startBot = (page) => page.evaluate(() => {
    window.bot = setInterval(() => {
        const run = window.SG.debug.run;
        if (!run || run.over) return;
        const s = run.ship;
        const g = run.gates.find((x) => x.x + 80 >= s.x);
        const target = g ? g.gapY + g.gap - 45 : run.height / 2 + 40;
        if (s.velocity >= 0 && s.y + s.height + s.velocity * 2 >= target) {
            window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
            window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
        }
    }, 16);
});
const stopBot = (page) => page.evaluate(() => clearInterval(window.bot));

async function open(browser, options) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('requestfailed', (r) => errors.push('request failed ' + r.url()));
    await page.goto(URL);
    return { context, page };
}

(async () => {
    const browser = await chromium.launch();
    const { context, page } = await open(browser, { viewport: { width: 1280, height: 760 } });

    await check('main menu loads with original branding', async () => {
        assert.match(await page.textContent('#screen'), /ABDULLAH IMRAN[\s\S]*SPACE GLIDER/);
        await shot(page, 'menu');
    });

    await check('every menu page opens and returns', async () => {
        for (const name of ['modes', 'hangar', 'shop', 'missions', 'trophies', 'leaderboard', 'stats', 'profiles', 'settings']) {
            await click(page, 'go', name);
            assert.ok(await page.isVisible('#screen .panel'), name);
            await shot(page, name);
            await click(page, 'go', 'menu');
        }
    });

    await check('classic: thrust by click and key, scoring, crash, best score, retry', async () => {
        await click(page, 'go', 'modes');
        await click(page, 'play', 'classic');
        await page.mouse.click(600, 400);
        await page.waitForTimeout(40);
        assert.ok(await state(page, () => SG.debug.run.ship.velocity < 0), 'mouse thrust');
        await page.waitForTimeout(300);
        await page.keyboard.press('Space');
        await page.waitForTimeout(40);
        assert.ok(await state(page, () => SG.debug.run.ship.velocity < 0), 'space thrust');
        await startBot(page);
        await page.waitForFunction(() => SG.debug.run.score >= 2, null, { timeout: 20000 });
        await shot(page, 'classic');
        await stopBot(page);
        await page.waitForSelector('#screen .results', { timeout: 10000 });
        assert.match(await page.textContent('#screen'), /MISSION FAILED[\s\S]*Best Score/);
        assert.ok(await state(page, () => Number(localStorage.getItem('spaceGliderBest')) >= 2));
        await click(page, 'restart');
        assert.equal(await state(page, () => SG.debug.run.score), 0);
    });

    await check('pause freezes the game, resume continues', async () => {
        await page.keyboard.press('Escape');
        const x = await state(page, () => SG.debug.run.gates[0].x);
        await page.waitForTimeout(300);
        assert.equal(await state(page, () => SG.debug.run.gates[0].x), x);
        await shot(page, 'pause');
        await click(page, 'resume');
        await page.waitForTimeout(1400);        // one second "get ready", then movement
        assert.ok(await state(page, () => SG.debug.run.gates[0].x) < x, 'game did not resume');
        await page.keyboard.press('Escape');    // no-op if the ship already crashed
        await page.waitForSelector('#screen [data-action="quit"]', { timeout: 5000 });
        await click(page, 'quit');
    });

    await check('settings apply and survive a reload', async () => {
        await click(page, 'go', 'settings');
        await page.selectOption('[data-setting="controls"]', 'buttons');
        await page.selectOption('[data-setting="quality"]', 'low');
        await page.check('[data-setting="mute"]');
        await page.check('[data-setting="showFps"]');
        await page.reload();
        const s = await state(page, () => SG.debug.store.data.settings);
        assert.deepEqual([s.controls, s.quality, s.mute, s.showFps], ['buttons', 'low', true, true]);
        assert.ok(await page.isVisible('#fps'));
    });

    await check('up/down steering works with on-screen buttons', async () => {
        await click(page, 'go', 'modes');
        await click(page, 'play', 'endless');
        const box = await page.locator('#btnDown').boundingBox();
        await page.mouse.move(box.x + 40, box.y + 40);
        await page.mouse.down();
        await page.waitForTimeout(150);
        assert.ok(await state(page, () => SG.debug.run.ship.velocity > 2));
        await page.mouse.up();
        await page.keyboard.press('KeyP');
        await click(page, 'quit');
        await state(page, () => { SG.debug.store.data.settings.controls = 'tap'; SG.debug.store.data.settings.quality = 'high'; SG.debug.app.applySettings(); });
    });

    await check('hold-to-thrust and a (mocked) gamepad control the ship', async () => {
        await state(page, () => { SG.debug.store.data.settings.controls = 'hold'; SG.debug.app.start('endless'); });
        await page.keyboard.down('Space');
        await page.waitForTimeout(200);
        assert.ok(await state(page, () => SG.debug.run.ship.velocity < -3), 'hold');
        await page.keyboard.up('Space');
        await state(page, () => {
            SG.debug.app.start('endless');
            const pad = { axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) };
            window.pad = pad;
            navigator.getGamepads = () => [pad];
            pad.buttons[0].pressed = true;
        });
        await page.waitForTimeout(150);
        assert.ok(await state(page, () => SG.debug.run.ship.velocity < 0), 'gamepad thrust');
        await state(page, () => { window.pad.buttons[0].pressed = false; window.pad.buttons[9].pressed = true; });
        await page.waitForSelector('[data-action="resume"]', { timeout: 2000 });
        await state(page, () => { navigator.getGamepads = () => []; SG.debug.store.data.settings.controls = 'tap'; });
        await click(page, 'quit');
    });

    await check('sound effects and music are generated; mute silences them', async () => {
        await state(page, () => {
            window.tones = 0;
            const original = AudioContext.prototype.createOscillator;
            AudioContext.prototype.createOscillator = function () { window.tones++; return original.call(this); };
        });
        // the settings test above left the game muted
        await state(page, () => { SG.debug.store.data.settings.mute = false; SG.debug.app.applySettings(); });
        await click(page, 'go', 'stats');       // a real click unlocks audio
        await page.waitForTimeout(900);
        assert.ok(await state(page, () => window.tones > 2), 'no tones scheduled');
        await state(page, () => { SG.debug.store.data.settings.mute = true; SG.debug.app.applySettings(); window.tones = 0; });
        await click(page, 'go', 'menu');
        await page.waitForTimeout(600);
        assert.equal(await state(page, () => window.tones), 0);
        await state(page, () => { SG.debug.store.data.settings.mute = false; SG.debug.app.applySettings(); });
    });

    await check('all five worlds render', async () => {
        for (const id of [1, 5, 9, 13, 17]) {
            await state(page, (level) => SG.debug.app.start('levels', level), id);
            const expected = ['nebula', 'belt', 'mars', 'ice', 'void'][(id - 1) / 4];
            assert.deepEqual(await state(page, () => [SG.debug.run.level.id, SG.debug.run.world.id]), [id, expected]);
            await page.waitForTimeout(700);
            await shot(page, 'world-' + id);
        }
        await page.keyboard.press('Escape');
        await click(page, 'quit');
    });

    await check('shop, hangar, upgrades and looks spend saved coins', async () => {
        await state(page, () => { SG.debug.store.profile().coins = 3000; SG.debug.store.save(); });
        await click(page, 'go', 'shop');
        await click(page, 'buyItem', 'startShield');
        await click(page, 'go', 'hangar');
        await click(page, 'buyShip', 'titan');
        await click(page, 'upgrade', 'hull');
        await click(page, 'look', 'hull|#ffd24a');
        await shot(page, 'hangar-owned');
        await page.reload();
        const p = await state(page, () => SG.debug.store.profile());
        assert.equal(p.ship, 'titan');
        assert.equal(p.upgrades.titan.hull, 1);
        assert.equal(p.look.hull, '#ffd24a');
        assert.equal(p.coins, 3000 - 60 - 600 - 100 - 300);
    });

    await check('level 1 can be finished; level 2 unlocks', async () => {
        await click(page, 'go', 'modes');
        await click(page, 'go', 'levels');
        assert.ok(await page.isDisabled('[data-action="level"][data-arg="2"]'));
        await shot(page, 'levels');
        await click(page, 'level', '1');
        assert.ok(await state(page, () => SG.debug.run.timers.shield > 0), 'launch shield used');
        await startBot(page);
        await page.waitForFunction(() => SG.debug.run.gatesPassed >= 3, null, { timeout: 20000 });
        await shot(page, 'level');
        await page.waitForSelector('#screen .results', { timeout: 40000 });
        await stopBot(page);
        assert.match(await page.textContent('#screen'), /MISSION COMPLETE/);
        await shot(page, 'results');
        assert.ok(await state(page, () => SG.debug.store.profile().levelStars[1] > 0));
        await click(page, 'level', '2');
        assert.equal(await state(page, () => SG.debug.run.level.id), 2);
    });

    await check('checkpoint continue after a crash', async () => {
        await startBot(page);
        await page.waitForFunction(() => SG.debug.run.gatesPassed >= 5, null, { timeout: 30000 });
        await stopBot(page);
        await state(page, () => { const r = SG.debug.run; r.hp = 1; r.timers.invuln = 0; r.timers.shield = 0; r.timers.boost = 0; r.ship.y = -50; r.ship.velocity = -5; });
        await page.waitForSelector('[data-action="continue"]', { timeout: 5000 });
        await click(page, 'continue');
        assert.equal(await state(page, () => SG.debug.run.gatesPassed), 5);
        await page.keyboard.press('Escape');
        await click(page, 'quit');
    });

    await check('revive token pays for a second Endless restart', async () => {
        await state(page, () => { SG.debug.store.profile().items.revive = 1; SG.debug.app.start('endless'); });
        const die = async () => {
            await state(page, () => {
                const r = SG.debug.run;
                r.checkpoint = r.checkpoint || { gates: 10, score: 100 };
                Object.assign(r.timers, { invuln: 0, shield: 0, boost: 0 });
                r.hp = 1; r.ship.y = -50; r.ship.velocity = -5;
            });
            await page.waitForSelector('#screen .results', { timeout: 5000 });
        };
        await die();
        await click(page, 'continue');
        await die();
        assert.match(await page.textContent('[data-action="continue"]'), /Revive Token/);
        await click(page, 'continue');
        assert.equal(await state(page, () => SG.debug.store.profile().items.revive), 0);
        await die();
        assert.equal(await page.$('[data-action="continue"]'), null);
        await click(page, 'quit');
    });

    await check('time trial and survival run; survival reaches the leaderboard', async () => {
        await click(page, 'go', 'modes');
        await click(page, 'play', 'time');
        await page.waitForTimeout(500);
        assert.match(await page.textContent('#gameScore'), /s$/);
        await page.keyboard.press('Escape');
        await click(page, 'quit');
        await click(page, 'go', 'modes');
        await click(page, 'play', 'survival');
        await startBot(page);
        await page.waitForTimeout(3000);
        await shot(page, 'survival');
        await stopBot(page);
        await page.keyboard.press('Escape');
        await click(page, 'quit');
        assert.ok(await state(page, () => SG.debug.store.data.leaderboard.survival.length === 1));
    });

    await check('daily reward, profiles, export/import and reset', async () => {
        await click(page, 'go', 'missions');
        const before = await state(page, () => SG.debug.store.profile().coins);
        await click(page, 'reward');
        assert.equal(await state(page, () => SG.debug.store.profile().coins), before + 50);
        await click(page, 'go', 'menu');
        await click(page, 'go', 'profiles');
        await page.fill('#pilotName', 'Sara');
        await click(page, 'addProfile');
        assert.equal(await state(page, () => SG.debug.store.profile().name), 'Sara');
        await click(page, 'profile', 'p1');
        await click(page, 'deleteProfile', 'p2');
        await click(page, 'deleteProfile', 'p2');
        assert.equal(await state(page, () => SG.debug.store.data.profiles.length), 1);
        await click(page, 'go', 'menu');
        await click(page, 'go', 'settings');
        await click(page, 'export');
        const save = await page.inputValue('#saveText');
        await click(page, 'reset');
        await click(page, 'reset');
        assert.equal(await state(page, () => SG.debug.store.profile().coins), 0);
        await page.fill('#saveText', save);
        await click(page, 'import');
        assert.ok(await state(page, () => SG.debug.store.profile().owned.includes('titan')));
    });

    await check('corrupted save does not break the game', async () => {
        await state(page, () => localStorage.setItem('spaceGlider.save.v1', '{broken'));
        await page.reload();
        assert.match(await page.textContent('#screen'), /backed up/);
    });
    await context.close();

    for (const [name, options] of [
        ['phone-portrait', devices['iPhone 13']],
        ['phone-landscape', devices['iPhone 13 landscape']],
        ['tablet', devices['iPad (gen 7)']]
    ]) {
        await check(`${name}: fits the screen and touch thrust works`, async () => {
            const { context: c, page: p } = await open(browser, options);
            const fits = () => p.evaluate(() => {
                const s = document.getElementById('screen');
                return s.scrollWidth <= window.innerWidth && [...s.querySelectorAll('button')].every((b) => {
                    const r = b.getBoundingClientRect();
                    return r.left >= 0 && r.right <= window.innerWidth + 1;
                });
            });
            assert.ok(await fits(), 'menu overflows');
            await shot(p, name + '-menu');
            await p.tap('[data-action="go"][data-arg="hangar"]');
            assert.ok(await fits(), 'hangar overflows');
            await p.tap('[data-action="go"][data-arg="menu"]');
            await p.tap('[data-action="go"][data-arg="modes"]');
            await p.tap('[data-action="play"][data-arg="endless"]');
            await p.tap('#btnThrust');
            await p.waitForTimeout(40);
            assert.ok(await p.evaluate(() => SG.debug.run.ship.velocity < 0), 'thrust button');
            await p.waitForTimeout(600);
            await shot(p, name + '-game');
            await c.close();
        });
    }

    await check('original copy in legacy/ still starts', async () => {
        const { context: c, page: p } = await open(browser, {});
        await p.goto(new globalThis.URL('legacy/original.html', URL).href);
        await p.click('text=START MISSION');
        assert.ok(await p.isVisible('#gameScore'));
        await c.close();
    });

    await check('no JavaScript errors or failed requests', async () => assert.deepEqual(errors, []));
    await browser.close();
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
})();
