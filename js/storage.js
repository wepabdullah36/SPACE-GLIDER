/* Save data and player profiles (localStorage with validation). */
(function (root) {
    'use strict';
    const SG = root.SG = root.SG || {};
    const KEY = 'spaceGlider.save.v1';
    const BACKUP_KEY = 'spaceGlider.save.corrupt';
    const LEGACY_BEST = 'spaceGliderBest';   // key used by the original game
    const MAX_PROFILES = 4;

    const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
    const num = (v, d = 0) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : d);
    const cleanName = (v, d) => (String(v == null ? '' : v).replace(/[<>&"'`]/g, '').trim().slice(0, 16) || d);

    const STAT_KEYS = ['runs', 'gates', 'coins', 'crystals', 'powerups', 'levelsWon', 'bestCombo',
        'bestGates', 'bestSurvival', 'trialsDone', 'shipsOwned', 'hits', 'playTime', 'bestScore', 'bestEndless'];

    function newProfile(id, name) {
        const stats = {};
        STAT_KEYS.forEach((k) => { stats[k] = 0; });
        stats.shipsOwned = 1;
        return {
            id, name, coins: 0, crystals: 0,
            owned: ['glider'], ship: 'glider', upgrades: {},
            look: { hull: '#00ffff', cockpit: '#0080ff', trail: '#ff6600', decal: 'none' },
            ownedLooks: ['#00ffff', '#0080ff', '#ff6600', 'none'],
            items: { startShield: 0, reserve: 0, revive: 0 },
            levelStars: {}, stats,
            achievements: [], trophies: [], claimed: [],
            daily: { date: '', progress: {}, claimed: [] },
            reward: { last: '', streak: 0 },
            classicBest: 0
        };
    }

    const strings = (v, fallback) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string'))] : fallback);
    const numberMap = (v) => {
        const out = {};
        if (isObject(v)) Object.keys(v).forEach((k) => { out[k] = num(v[k]); });
        return out;
    };

    /* Rebuilds a profile field by field so damaged values can never reach the game. */
    function cleanProfile(raw, index) {
        const p = newProfile('p' + (index + 1), 'Pilot ' + (index + 1));
        if (!isObject(raw)) return p;
        if (typeof raw.id === 'string' && /^p\d+$/.test(raw.id)) p.id = raw.id;
        p.name = cleanName(raw.name, p.name);
        p.coins = Math.floor(num(raw.coins));
        p.crystals = Math.floor(num(raw.crystals));
        p.classicBest = Math.floor(num(raw.classicBest));
        p.owned = strings(raw.owned, p.owned).filter((id) => SG.SHIPS.some((s) => s.id === id));
        if (!p.owned.includes('glider')) p.owned.unshift('glider');
        p.ship = p.owned.includes(raw.ship) ? raw.ship : 'glider';
        if (isObject(raw.upgrades)) {
            Object.keys(raw.upgrades).forEach((shipId) => {
                const src = numberMap(raw.upgrades[shipId]);
                p.upgrades[shipId] = {};
                SG.UPGRADES.forEach((u) => { p.upgrades[shipId][u.id] = Math.min(3, Math.floor(src[u.id] || 0)); });
            });
        }
        p.ownedLooks = [...new Set(p.ownedLooks.concat(strings(raw.ownedLooks, [])))];
        if (isObject(raw.look)) {
            Object.keys(p.look).forEach((k) => {
                if (SG.COSMETICS[k].some((c) => c.id === raw.look[k]) && p.ownedLooks.includes(raw.look[k])) p.look[k] = raw.look[k];
            });
        }
        if (isObject(raw.items)) Object.keys(p.items).forEach((k) => { p.items[k] = Math.floor(num(raw.items[k])); });
        p.levelStars = numberMap(raw.levelStars);
        if (isObject(raw.stats)) STAT_KEYS.forEach((k) => { p.stats[k] = num(raw.stats[k], p.stats[k]); });
        p.stats.shipsOwned = p.owned.length;
        p.achievements = strings(raw.achievements, []);
        p.trophies = strings(raw.trophies, []);
        p.claimed = strings(raw.claimed, []);
        if (isObject(raw.daily)) {
            p.daily = { date: String(raw.daily.date || ''), progress: numberMap(raw.daily.progress), claimed: strings(raw.daily.claimed, []) };
        }
        if (isObject(raw.reward)) p.reward = { last: String(raw.reward.last || ''), streak: Math.floor(num(raw.reward.streak)) };
        return p;
    }

    function defaultSettings() {
        return { music: 0.35, sfx: 0.6, mute: false, shake: true, quality: 'high', reducedMotion: false, controls: 'tap', showFps: false };
    }

    function cleanSettings(raw) {
        const s = defaultSettings();
        if (!isObject(raw)) return s;
        ['music', 'sfx'].forEach((k) => { s[k] = Math.min(1, num(raw[k], s[k])); });
        ['mute', 'shake', 'reducedMotion', 'showFps'].forEach((k) => { if (typeof raw[k] === 'boolean') s[k] = raw[k]; });
        if (['high', 'low'].includes(raw.quality)) s.quality = raw.quality;
        if (['tap', 'hold', 'buttons'].includes(raw.controls)) s.controls = raw.controls;
        return s;
    }

    function sanitize(raw) {
        const src = isObject(raw) ? raw : {};
        let profiles = Array.isArray(src.profiles) ? src.profiles.slice(0, MAX_PROFILES).map(cleanProfile) : [];
        const seen = new Set();
        profiles = profiles.filter((p) => !seen.has(p.id) && seen.add(p.id));
        if (!profiles.length) profiles = [newProfile('p1', 'Pilot 1')];
        const leaderboard = {};
        Object.keys(SG.MODES).forEach((mode) => {
            const list = isObject(src.leaderboard) && Array.isArray(src.leaderboard[mode]) ? src.leaderboard[mode] : [];
            leaderboard[mode] = list.filter(isObject)
                .map((e) => ({ name: cleanName(e.name, 'Pilot'), value: num(e.value), date: String(e.date || '').slice(0, 10) }))
                .slice(0, 10);
        });
        return {
            version: 1,
            active: profiles.some((p) => p.id === src.active) ? src.active : profiles[0].id,
            profiles, leaderboard,
            settings: cleanSettings(src.settings)
        };
    }

    /* `backend` is a localStorage-like object; if it throws, the game runs in memory. */
    function createStore(backend) {
        const read = (k) => { try { return backend.getItem(k); } catch (e) { return null; } };
        const write = (k, v) => { try { backend.setItem(k, v); return true; } catch (e) { return false; } };

        const text = read(KEY);
        let parsed = null;
        let recovered = false;
        if (text) {
            try { parsed = JSON.parse(text); } catch (e) { write(BACKUP_KEY, text); recovered = true; }
        }
        const store = {
            data: sanitize(parsed),
            recovered,
            persistent: true,
            profile() { return store.data.profiles.find((p) => p.id === store.data.active); },
            save() {
                store.persistent = write(KEY, JSON.stringify(store.data));
                // Keep the original best-score key in step so legacy/original.html still shows it.
                const best = Math.max(0, ...store.data.profiles.map((p) => p.classicBest));
                if (best > num(read(LEGACY_BEST))) write(LEGACY_BEST, String(best));
                return store.persistent;
            },
            addProfile(name) {
                if (store.data.profiles.length >= MAX_PROFILES) return null;
                let n = 1;
                while (store.data.profiles.some((p) => p.id === 'p' + n)) n++;
                const p = newProfile('p' + n, cleanName(name, 'Pilot ' + n));
                store.data.profiles.push(p);
                store.data.active = p.id;
                store.save();
                return p;
            },
            selectProfile(id) {
                if (store.data.profiles.some((p) => p.id === id)) { store.data.active = id; store.save(); }
            },
            renameProfile(id, name) {
                const p = store.data.profiles.find((x) => x.id === id);
                if (p) { p.name = cleanName(name, p.name); store.save(); }
            },
            deleteProfile(id) {
                if (store.data.profiles.length <= 1) return false;
                store.data.profiles = store.data.profiles.filter((p) => p.id !== id);
                if (store.data.active === id) store.data.active = store.data.profiles[0].id;
                store.save();
                return true;
            },
            exportData() { return JSON.stringify(store.data); },
            importData(json) {
                let incoming;
                try { incoming = JSON.parse(json); } catch (e) { return false; }
                if (!isObject(incoming) || !Array.isArray(incoming.profiles)) return false;
                store.data = sanitize(incoming);
                store.save();
                return true;
            },
            reset() {
                store.data = sanitize(null);
                try { backend.removeItem(LEGACY_BEST); } catch (e) { /* storage unavailable */ }
                store.save();
            }
        };

        // First launch after upgrading: carry over the original best score.
        if (!text) {
            const legacy = Math.floor(num(read(LEGACY_BEST)));
            if (legacy > 0) {
                store.data.profiles[0].classicBest = legacy;
                store.data.leaderboard.classic.push({ name: 'Pilot 1', value: legacy, date: '' });
            }
        }
        return store;
    }

    SG.storage = { createStore, sanitize, newProfile, KEY, BACKUP_KEY, LEGACY_BEST, MAX_PROFILES };
})(typeof window !== 'undefined' ? window : globalThis);
