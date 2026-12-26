/* Menu screens. Each page returns HTML; clicks are dispatched through data-action. */
(function (root) {
    'use strict';
    const SG = root.SG = root.SG || {};

    function createUI(el, app) {
        const { progress } = SG;
        const { store, renderer } = app;
        let current = 'menu';
        let armed = '';          // destructive buttons need a second click
        let message = '';
        let lastResult = null;

        const me = () => store.profile();
        const today = () => progress.dayKey();
        const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
        const btn = (label, action, arg, cls, disabled) =>
            `<button type="button" class="button ${cls || ''}" data-action="${action}" data-arg="${arg === undefined ? '' : esc(arg)}"${disabled ? ' disabled' : ''}>${label}</button>`;
        const panel = (title, body, back) =>
            `<div class="panel"><header><h2>${title}</h2><span class="wallet">${me().coins} coins · ${me().crystals} crystals</span></header>
             <div class="body">${body}</div><footer>${btn('Back', 'go', back || 'menu', 'ghost')}</footer></div>`;
        const bar = (value, goal) => `<span class="meter"><i style="width:${Math.min(100, (value / goal) * 100)}%"></i></span>`;
        const card = (title, text, extra, cls) => `<article class="card ${cls || ''}"><h3>${title}</h3><p>${text}</p>${extra || ''}</article>`;

        function claimable() {
            const p = me();
            progress.refreshDaily(p, today());
            return SG.MISSIONS.some((m) => !p.claimed.includes(m.id) && p.stats[m.stat] >= m.goal) ||
                progress.dailyChallenges(today()).some((c) => !p.daily.claimed.includes(c.id) && p.daily.progress[c.id] >= c.goal) ||
                progress.rewardStatus(p, today()).available;
        }

        const PAGES = {
            menu() {
                const p = me();
                return `<div class="menu">
                    <p class="brand">ABDULLAH IMRAN</p>
                    <h1>SPACE GLIDER</h1>
                    <p class="pilot">${esc(p.name)} · ${p.coins} coins · ${p.crystals} crystals · ★ ${progress.totalStars(p)}/60</p>
                    ${btn('START MISSION', 'go', 'modes', 'big')}
                    <nav class="grid-nav">
                        ${btn('Hangar', 'go', 'hangar', 'ghost')}${btn('Shop', 'go', 'shop', 'ghost')}
                        ${btn('Missions' + (claimable() ? ' <b class="dot">●</b>' : ''), 'go', 'missions', 'ghost')}${btn('Trophies', 'go', 'trophies', 'ghost')}
                        ${btn('Leaderboard', 'go', 'leaderboard', 'ghost')}${btn('Statistics', 'go', 'stats', 'ghost')}
                        ${btn('Profiles', 'go', 'profiles', 'ghost')}${btn('Settings', 'go', 'settings', 'ghost')}
                    </nav>
                    <p class="instructions">Click or Tap to thrust your spaceship</p>
                    ${store.recovered ? '<p class="warn">Damaged save data was found and backed up. A fresh save was created.</p>' : ''}
                    ${store.persistent ? '' : '<p class="warn">This browser is blocking storage, so progress will not be kept.</p>'}
                </div>`;
            },
            modes() {
                const p = me();
                const cards = Object.entries(SG.MODES).map(([id, m]) => card(m.name, m.desc,
                    btn(id === 'levels' ? 'Choose level' : 'Fly', id === 'levels' ? 'go' : 'play', id === 'levels' ? 'levels' : id)));
                const ship = SG.SHIPS.find((s) => s.id === p.ship);
                return panel('Choose a mode', `<p class="hint">Ship: <b>${ship.name}</b> (Classic always flies the original Glider)</p>
                    <div class="cards">${cards.join('')}</div>`);
            },
            levels() {
                const p = me();
                const worlds = SG.WORLDS.map((w) => `<h3 class="section" style="color:${w.gate}">${w.name}</h3><div class="levels">` +
                    SG.LEVELS.filter((l) => l.world === w.id).map((l) => {
                        const open = progress.isLevelUnlocked(p, l.id);
                        const stars = p.levelStars[l.id] || 0;
                        return `<button type="button" class="level" data-action="level" data-arg="${l.id}"${open ? '' : ' disabled'}>
                            <b>${l.id}</b><span>${l.name}</span><small>${open ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : 'Locked'} · ${l.gates} gates</small></button>`;
                    }).join('') + '</div>').join('');
                return panel('Select level', worlds, 'modes');
            },
            hangar() {
                const p = me();
                const ships = SG.SHIPS.map((s) => {
                    const owned = p.owned.includes(s.id);
                    const price = `${s.price} coins${s.crystals ? ' + ' + s.crystals + ' crystals' : ''}`;
                    const action = owned
                        ? btn(p.ship === s.id ? 'Selected' : 'Select', 'selectShip', s.id, '', p.ship === s.id)
                        : btn('Buy · ' + price, 'buyShip', s.id, '', p.coins < s.price || p.crystals < s.crystals);
                    return `<article class="card ${p.ship === s.id ? 'active' : ''}"><canvas class="preview" width="120" height="70" data-ship="${s.id}"></canvas>
                        <h3>${s.name}</h3><p>${s.desc}<br><small>Hull ${s.hull} · Fuel ${s.fuel}</small></p>${action}</article>`;
                }).join('');
                const upgrades = SG.UPGRADES.map((u) => {
                    const lv = progress.upgradeLevel(p, p.ship, u.id);
                    const max = lv >= SG.UPGRADE_COSTS.length;
                    return card(u.name, `${u.desc}<br><small>Level ${lv}/3</small>`,
                        btn(max ? 'Maxed' : `Upgrade · ${SG.UPGRADE_COSTS[lv]}`, 'upgrade', u.id, '', max || p.coins < SG.UPGRADE_COSTS[lv]));
                }).join('');
                const looks = Object.entries(SG.COSMETICS).map(([slot, list]) => `<div class="swatches"><span>${slot}</span>` +
                    list.map((c) => {
                        const owned = p.ownedLooks.includes(c.id);
                        const dot = slot === 'decal' ? '' : `<i style="background:${c.id === 'rainbow' ? 'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)' : c.id}"></i>`;
                        return `<button type="button" class="swatch ${p.look[slot] === c.id ? 'active' : ''}" data-action="look" data-arg="${slot}|${c.id}"${!owned && p.coins < c.price ? ' disabled' : ''}>${dot}${c.name}${owned ? '' : ' · ' + c.price}</button>`;
                    }).join('') + '</div>').join('');
                return panel('Hangar', `<div class="cards">${ships}</div>
                    <h3 class="section">Customize</h3>${looks}
                    <h3 class="section">Upgrades for ${SG.SHIPS.find((s) => s.id === p.ship).name}</h3><div class="cards">${upgrades}</div>`);
            },
            shop() {
                const p = me();
                const items = SG.ITEMS.map((i) => card(i.name, `${i.desc}<br><small>Owned: ${p.items[i.id]}</small>`,
                    btn('Buy · ' + i.price, 'buyItem', i.id, '', p.coins < i.price))).join('');
                return panel('Shop', `<div class="cards">${items}</div>
                    <p class="hint">Launch Shield and Reserve Tank are used automatically on your next run (not in Classic).</p>
                    <p class="hint">Ships, paint and upgrades are sold in the Hangar. Coins and crystals are earned by flying; nothing costs real money.</p>
                    ${btn('Open Hangar', 'go', 'hangar')}`);
            },
            missions() {
                const p = me();
                const key = today();
                progress.refreshDaily(p, key);
                const reward = progress.rewardStatus(p, key);
                const goalCard = (c, value, claimed, action) => card(c.name, `${Math.min(Math.floor(value), c.goal)}/${c.goal} · ${c.reward} coins`,
                    bar(value, c.goal) + btn(claimed ? 'Claimed' : 'Claim', action, c.id, '', claimed || value < c.goal));
                return panel('Missions', `
                    <h3 class="section">Daily reward</h3>
                    <div class="days">${SG.DAILY_REWARDS.map((c, i) => `<span class="${i < reward.day - (reward.available ? 1 : 0) ? 'done' : ''}">Day ${i + 1}<br>${c}</span>`).join('')}</div>
                    ${btn(reward.available ? `Claim day ${reward.day}: ${reward.coins} coins` : 'Come back tomorrow', 'reward', '', '', !reward.available)}
                    <h3 class="section">Today's challenges</h3>
                    <div class="cards">${progress.dailyChallenges(key).map((c) => goalCard(c, p.daily.progress[c.id] || 0, p.daily.claimed.includes(c.id), 'claimDaily')).join('')}</div>
                    <h3 class="section">Career missions</h3>
                    <div class="cards">${SG.MISSIONS.map((m) => goalCard(m, p.stats[m.stat], p.claimed.includes(m.id), 'claimMission')).join('')}</div>`);
            },
            trophies() {
                const p = me();
                const trophies = SG.TROPHIES.map((t) => {
                    const got = p.trophies.includes(t.id);
                    return card(`<span class="cup ${got ? t.tier : ''}">🏆</span> ${t.name}`, t.desc, '', got ? 'active' : 'locked');
                }).join('');
                const list = SG.ACHIEVEMENTS.map((a) => {
                    const got = p.achievements.includes(a.id);
                    return card(`${got ? '✔ ' : ''}${a.name}`, a.desc, got ? '' : bar(p.stats[a.stat], a.goal), got ? 'active' : 'locked');
                }).join('');
                return panel('Trophies & achievements', `<h3 class="section">Trophy cabinet ${p.trophies.length}/${SG.TROPHIES.length}</h3><div class="cards">${trophies}</div>
                    <h3 class="section">Achievements ${p.achievements.length}/${SG.ACHIEVEMENTS.length}</h3><div class="cards">${list}</div>`);
            },
            leaderboard(tab) {
                const mode = SG.MODES[tab] ? tab : 'classic';
                const rows = store.data.leaderboard[mode].map((e, i) =>
                    `<tr><td>${i + 1}</td><td>${esc(e.name)}</td><td>${mode === 'time' ? e.value.toFixed(2) + 's' : e.value}</td><td>${esc(e.date || '—')}</td></tr>`).join('');
                return panel('Leaderboard', `<div class="tabs">${Object.entries(SG.MODES).map(([id, m]) => btn(m.name, 'tab', id, id === mode ? '' : 'ghost')).join('')}</div>
                    ${rows ? `<table><tr><th>#</th><th>Pilot</th><th>${mode === 'time' ? 'Time' : 'Score'}</th><th>Date</th></tr>${rows}</table>` : '<p class="hint">No scores yet. Fly a run to set one.</p>'}
                    <p class="hint">Scores are stored on this device only.</p>`);
            },
            stats() {
                const p = me();
                const s = p.stats;
                const rows = [['Runs flown', s.runs], ['Gates passed', s.gates], ['Most gates in a run', s.bestGates], ['Best score', s.bestScore],
                    ['Classic best', p.classicBest], ['Best combo', s.bestCombo], ['Coins collected', s.coins], ['Crystals collected', s.crystals],
                    ['Power-ups grabbed', s.powerups], ['Collisions', s.hits], ['Levels completed', `${s.levelsWon}/20`], ['Level stars', `${progress.totalStars(p)}/60`],
                    ['Longest survival', s.bestSurvival + 's'], ['Time trials finished', s.trialsDone], ['Flight time', `${Math.floor(s.playTime / 60)}m ${Math.floor(s.playTime % 60)}s`]];
                return panel(`Statistics · ${esc(p.name)}`, `<table>${rows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>`);
            },
            profiles() {
                const list = store.data.profiles.map((p) => card(esc(p.name), `${p.coins} coins · ★ ${progress.totalStars(p)}`,
                    btn(p.id === store.data.active ? 'Active' : 'Switch', 'profile', p.id, '', p.id === store.data.active) +
                    (store.data.profiles.length > 1 ? btn(armed === 'del' + p.id ? 'Confirm delete' : 'Delete', 'deleteProfile', p.id, 'danger') : ''),
                    p.id === store.data.active ? 'active' : '')).join('');
                return panel('Pilot profiles', `<div class="cards">${list}</div>
                    <label class="row">Name <input id="pilotName" maxlength="16" placeholder="Pilot name"></label>
                    ${btn('Create profile', 'addProfile', '', '', store.data.profiles.length >= SG.storage.MAX_PROFILES)}
                    ${btn('Rename active', 'rename')}
                    <p class="hint">Up to ${SG.storage.MAX_PROFILES} local profiles.</p>`);
            },
            settings() {
                const s = store.data.settings;
                const range = (k, label) => `<label class="row">${label}<input type="range" min="0" max="1" step="0.05" value="${s[k]}" data-setting="${k}"></label>`;
                const check = (k, label) => `<label class="row">${label}<input type="checkbox" data-setting="${k}"${s[k] ? ' checked' : ''}></label>`;
                const select = (k, label, options) => `<label class="row">${label}<select data-setting="${k}">${options.map(([v, t]) => `<option value="${v}"${s[k] === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
                return panel('Settings', `
                    <h3 class="section">Sound</h3>${range('music', 'Music volume')}${range('sfx', 'Effects volume')}${check('mute', 'Mute all')}
                    <h3 class="section">Controls</h3>${select('controls', 'Flight control', [['tap', 'Tap to thrust (original)'], ['hold', 'Hold to thrust'], ['buttons', 'Up / down steering']])}
                    <p class="hint">Space, W or ↑ thrust · S or ↓ descend (steering) · P or Esc pause · Gamepad: A thrust, Start pause.</p>
                    <h3 class="section">Display</h3>${select('quality', 'Graphics quality', [['high', 'High'], ['low', 'Low (faster)']])}
                    ${check('shake', 'Screen shake')}${check('reducedMotion', 'Reduced motion')}${check('showFps', 'Show FPS')}
                    <h3 class="section">Save data</h3>
                    <textarea id="saveText" rows="3" placeholder="Export shows your save here. Paste a save and press Import."></textarea>
                    ${btn('Export', 'export', '', 'ghost')}${btn('Import', 'import', '', 'ghost')}
                    ${btn(armed === 'reset' ? 'Confirm: erase everything' : 'Reset all data', 'reset', '', 'danger')}
                    <p class="hint">${esc(message)}</p>`);
            },
            pause() {
                return `<div class="menu"><h1>PAUSED</h1>${btn('Resume', 'resume', '', 'big')}${btn('Restart', 'restart', '', 'ghost')}
                    ${btn(store.data.settings.mute ? 'Unmute' : 'Mute', 'mute', '', 'ghost')}${btn('Main menu', 'quit', '', 'ghost')}</div>`;
            },
            results() {
                const r = lastResult;
                const s = r.summary;
                const title = s.won ? 'MISSION COMPLETE' : s.reason === 'fuel' ? 'OUT OF FUEL' : 'MISSION FAILED';
                const rows = [];
                if (s.mode === 'time') rows.push(['Time', s.won ? s.seconds.toFixed(2) + 's' : 'Not finished']);
                else rows.push(['Final Score', s.score]);
                if (s.mode === 'classic') rows.push(['Best Score', me().classicBest]);
                else rows.push(['Coins', s.coins + (r.winBonus ? ` (+${r.winBonus} bonus)` : '')], ['Crystals', s.crystals], ['Best combo', s.bestCombo]);
                if (s.mode !== 'survival') rows.push(['Gates', s.gates]);
                else rows.push(['Survived', Math.floor(s.seconds) + 's']);
                return `<div class="menu results"><h1>${title}</h1>
                    <p class="hint">${SG.MODES[s.mode].name}${s.level ? ' · Level ' + s.level + ': ' + SG.LEVELS[s.level - 1].name : ''}</p>
                    ${s.mode === 'levels' && s.won ? `<p class="stars">${'★'.repeat(s.stars)}${'☆'.repeat(3 - s.stars)}</p>` : ''}
                    <table>${rows.map((x) => `<tr><td>${x[0]}</td><td>${x[1]}</td></tr>`).join('')}</table>
                    ${r.rank ? `<p class="good">Leaderboard rank #${r.rank}</p>` : ''}
                    ${r.unlocked.map((u) => `<p class="good">${esc(u)}</p>`).join('')}
                    ${r.continueLabel ? btn(r.continueLabel, 'continue', '', 'big') : ''}
                    ${s.mode === 'levels' && s.won && s.level < SG.LEVELS.length ? btn('Next level', 'level', s.level + 1, 'big') : ''}
                    ${btn('RETRY MISSION', 'restart')}${btn('Main menu', 'quit', '', 'ghost')}</div>`;
            }
        };

        function show(name, arg) {
            if (name !== current) { armed = ''; message = ''; }
            const same = name === current;
            const scroller = el.querySelector('.body');
            const scroll = same && scroller ? scroller.scrollTop : 0;
            current = name;
            el.innerHTML = PAGES[name](arg);
            el.classList.remove('hidden');
            el.querySelectorAll('canvas.preview').forEach((c) => {
                renderer.drawShip(c.getContext('2d'), c.dataset.ship, me().look, 60, 35, 0, true, 1.5);
            });
            const body = el.querySelector('.body');
            if (body) body.scrollTop = scroll;
        }
        const hide = () => { el.classList.add('hidden'); current = ''; };
        const refresh = (arg) => show(current, arg);
        const value = (id) => (el.querySelector('#' + id) || {}).value || '';

        const ACTIONS = {
            go: (arg) => show(arg),
            tab: (arg) => show('leaderboard', arg),
            play: (arg) => app.start(arg),
            level: (arg) => app.start('levels', Number(arg)),
            resume: () => app.resume(),
            restart: () => app.restart(),
            continue: () => app.continueRun(),
            quit: () => app.quit(),
            mute: () => { store.data.settings.mute = !store.data.settings.mute; app.applySettings(); refresh(); },
            selectShip: (arg) => { progress.selectShip(me(), arg); },
            buyShip: (arg) => { progress.buyShip(me(), arg); },
            upgrade: (arg) => { progress.buyUpgrade(me(), me().ship, arg); },
            look: (arg) => { progress.equipLook(me(), ...arg.split('|')); },
            buyItem: (arg) => { progress.buyItem(me(), arg); },
            reward: () => { progress.claimReward(me(), today()); },
            claimMission: (arg) => { progress.claimMission(me(), arg); },
            claimDaily: (arg) => { progress.claimDaily(me(), arg, today()); },
            profile: (arg) => { store.selectProfile(arg); },
            addProfile: () => { store.addProfile(value('pilotName')); },
            rename: () => { store.renameProfile(store.data.active, value('pilotName')); },
            deleteProfile: (arg) => {
                if (armed === 'del' + arg) { store.deleteProfile(arg); armed = ''; } else armed = 'del' + arg;
            },
            export: () => {
                const box = el.querySelector('#saveText');
                box.value = store.exportData();
                box.select();
            },
            import: () => {
                message = store.importData(value('saveText')) ? 'Save imported.' : 'That text is not a valid SPACE GLIDER save.';
                app.applySettings();
                refresh();
            },
            reset: () => {
                if (armed === 'reset') { store.reset(); armed = ''; message = 'All data erased.'; app.applySettings(); } else armed = 'reset';
                refresh();
            }
        };
        // These change saved data, then the page is redrawn.
        const PERSIST = ['selectShip', 'buyShip', 'upgrade', 'look', 'buyItem', 'reward', 'claimMission', 'claimDaily',
            'profile', 'addProfile', 'rename', 'deleteProfile'];

        el.addEventListener('click', (e) => {
            const target = e.target.closest('[data-action]');
            if (!target || target.disabled) return;
            const { action, arg } = target.dataset;
            app.audio.unlock();
            app.audio.play('click');
            ACTIONS[action](arg);
            if (PERSIST.includes(action)) { store.save(); refresh(); }
        });
        el.addEventListener('change', (e) => {
            const key = e.target.dataset.setting;
            if (!key) return;
            const t = e.target;
            store.data.settings[key] = t.type === 'checkbox' ? t.checked : t.type === 'range' ? Number(t.value) : t.value;
            app.applySettings();
        });

        return { show, hide, get current() { return current; }, setResult(r) { lastResult = r; } };
    }

    SG.ui = { createUI };
})(window);
