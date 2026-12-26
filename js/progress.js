/* Progression: run results, unlocks, missions, dailies, shop. Pure logic. */
(function (root) {
    'use strict';
    const SG = root.SG = root.SG || {};

    const dayKey = (date) => {
        const d = date || new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    };

    /* Small seeded generator (mulberry32) for dailies and tests. */
    function seeded(seed) {
        let a = seed >>> 0;
        return function () {
            a = (a + 0x6D2B79F5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function dailyChallenges(key) {
        const rng = seeded([...key].reduce((h, c) => Math.imul(h, 31) + c.charCodeAt(0), 7));
        const pool = SG.DAILY_POOL.slice();
        return [0, 1, 2].map(() => pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    }

    function refreshDaily(profile, key) {
        if (profile.daily.date !== key) profile.daily = { date: key, progress: {}, claimed: [] };
    }

    const totalStars = (p) => SG.LEVELS.reduce((sum, l) => sum + Math.min(3, p.levelStars[l.id] || 0), 0);
    const levelsWon = (p) => SG.LEVELS.filter((l) => p.levelStars[l.id] > 0).length;
    const isLevelUnlocked = (p, id) => id === 1 || p.levelStars[id - 1] > 0;

    function checkUnlocks(profile) {
        const fresh = [];
        profile.stats.shipsOwned = profile.owned.length;
        SG.ACHIEVEMENTS.forEach((a) => {
            if (!profile.achievements.includes(a.id) && profile.stats[a.stat] >= a.goal) {
                profile.achievements.push(a.id);
                fresh.push('Achievement: ' + a.name);
            }
        });
        SG.TROPHIES.forEach((t) => {
            if (profile.trophies.includes(t.id)) return;
            let earned = false;
            if (t.type === 'world') earned = SG.LEVELS.slice(t.value * 4, t.value * 4 + 4).every((l) => profile.levelStars[l.id] > 0);
            if (t.type === 'endless') earned = profile.stats.bestEndless >= t.value;
            if (t.type === 'survival') earned = profile.stats.bestSurvival >= t.value;
            if (t.type === 'stars') earned = totalStars(profile) >= t.value;
            if (earned) { profile.trophies.push(t.id); fresh.push('Trophy: ' + t.name); }
        });
        return fresh;
    }

    /* Returns the 1-based leaderboard rank, or 0 if the value did not place. */
    function submitScore(data, mode, name, value, key) {
        if (!(value > 0)) return 0;
        const entry = { name, value, date: key };
        const list = data.leaderboard[mode];
        list.push(entry);
        list.sort((a, b) => (mode === 'time' ? a.value - b.value : b.value - a.value));
        list.length = Math.min(list.length, 10);
        return list.indexOf(entry) + 1;
    }

    /*
     * Folds one finished run into the profile. `run` comes from SG.engine.summary().
     * A run continued from a checkpoint reports only what happened since the restart,
     * except `score` and `gates`, which are cumulative.
     */
    function applyRun(data, profile, run, key) {
        refreshDaily(profile, key);
        const s = profile.stats;
        const gain = {
            runs: run.resumed ? 0 : 1, gates: run.gatesThisRun, coins: run.coins, crystals: run.crystals,
            powerups: run.powerups, levelsWon: 0
        };

        if (run.mode === 'levels' && run.won) {
            const before = profile.levelStars[run.level] || 0;
            if (!before) gain.levelsWon = 1;
            profile.levelStars[run.level] = Math.max(before, run.stars);
        }

        ['runs', 'gates', 'coins', 'crystals', 'powerups'].forEach((k) => { s[k] += gain[k]; });
        s.levelsWon = levelsWon(profile);
        s.hits += run.hits;
        s.playTime += run.seconds;
        s.bestCombo = Math.max(s.bestCombo, run.bestCombo);
        s.bestGates = Math.max(s.bestGates, run.gates);
        s.bestScore = Math.max(s.bestScore, run.score);
        if (run.mode === 'survival') s.bestSurvival = Math.max(s.bestSurvival, Math.floor(run.seconds));
        if (run.mode === 'endless') s.bestEndless = Math.max(s.bestEndless, run.gates);
        if (run.mode === 'time' && run.won) s.trialsDone += 1;
        if (run.mode === 'classic') profile.classicBest = Math.max(profile.classicBest, run.score);

        // Daily "complete levels" counts every win, including replays.
        const dailyGain = Object.assign({}, gain, { levelsWon: run.mode === 'levels' && run.won ? 1 : 0 });
        dailyChallenges(key).forEach((c) => {
            profile.daily.progress[c.id] = (profile.daily.progress[c.id] || 0) + (dailyGain[c.stat] || 0);
        });

        const winBonus = run.mode === 'levels' && run.won ? 20 + run.stars * 10 : 0;
        profile.coins += run.coins + winBonus;
        profile.crystals += run.crystals;

        // A checkpoint restart is the same attempt, so it replaces its earlier score.
        if (run.replaces) {
            const list = data.leaderboard[run.mode];
            const old = list.findIndex((e) => e.name === profile.name && e.value === run.replaces);
            if (old >= 0) list.splice(old, 1);
        }
        let rank = 0;
        if (run.mode === 'time') {
            if (run.won) rank = submitScore(data, 'time', profile.name, Math.round(run.seconds * 100) / 100, key);
        } else {
            rank = submitScore(data, run.mode, profile.name, run.score, key);
        }
        return { winBonus, rank, unlocked: checkUnlocks(profile) };
    }

    function claimMission(profile, id) {
        const m = SG.MISSIONS.find((x) => x.id === id);
        if (!m || profile.claimed.includes(id) || profile.stats[m.stat] < m.goal) return false;
        profile.claimed.push(id);
        profile.coins += m.reward;
        return true;
    }

    function claimDaily(profile, id, key) {
        refreshDaily(profile, key);
        const c = dailyChallenges(key).find((x) => x.id === id);
        if (!c || profile.daily.claimed.includes(id) || (profile.daily.progress[id] || 0) < c.goal) return false;
        profile.daily.claimed.push(id);
        profile.coins += c.reward;
        return true;
    }

    /* Daily login reward with a 7-day streak. A clock set backwards claims nothing. */
    function rewardStatus(profile, key) {
        const last = profile.reward.last;
        const available = !last || key > last;
        const days = last ? Math.round((Date.parse(key) - Date.parse(last)) / 86400000) : 0;
        const streak = available ? (days === 1 ? (profile.reward.streak % 7) + 1 : 1) : profile.reward.streak;
        return { available, day: streak, coins: SG.DAILY_REWARDS[streak - 1] || 0, crystals: streak === 7 ? 3 : 0 };
    }

    function claimReward(profile, key) {
        const r = rewardStatus(profile, key);
        if (!r.available) return false;
        profile.reward = { last: key, streak: r.day };
        profile.coins += r.coins;
        profile.crystals += r.crystals;
        return r;
    }

    function pay(profile, coins, crystals) {
        if (profile.coins < coins || profile.crystals < (crystals || 0)) return false;
        profile.coins -= coins;
        profile.crystals -= crystals || 0;
        return true;
    }

    function buyShip(profile, id) {
        const ship = SG.SHIPS.find((s) => s.id === id);
        if (!ship || profile.owned.includes(id) || !pay(profile, ship.price, ship.crystals)) return false;
        profile.owned.push(id);
        profile.ship = id;
        checkUnlocks(profile);
        return true;
    }

    function selectShip(profile, id) {
        if (!profile.owned.includes(id)) return false;
        profile.ship = id;
        return true;
    }

    const upgradeLevel = (profile, shipId, id) => (profile.upgrades[shipId] || {})[id] || 0;

    function buyUpgrade(profile, shipId, id) {
        const level = upgradeLevel(profile, shipId, id);
        if (!profile.owned.includes(shipId) || !SG.UPGRADES.some((u) => u.id === id)) return false;
        if (level >= SG.UPGRADE_COSTS.length || !pay(profile, SG.UPGRADE_COSTS[level])) return false;
        profile.upgrades[shipId] = Object.assign({}, profile.upgrades[shipId], { [id]: level + 1 });
        return true;
    }

    /* Buys (if needed) and equips a cosmetic. */
    function equipLook(profile, slot, id) {
        const item = (SG.COSMETICS[slot] || []).find((c) => c.id === id);
        if (!item) return false;
        if (!profile.ownedLooks.includes(id)) {
            if (!pay(profile, item.price)) return false;
            profile.ownedLooks.push(id);
        }
        profile.look[slot] = id;
        return true;
    }

    function buyItem(profile, id) {
        const item = SG.ITEMS.find((i) => i.id === id);
        if (!item || !pay(profile, item.price)) return false;
        profile.items[id] += 1;
        return true;
    }

    SG.progress = {
        dayKey, seeded, dailyChallenges, refreshDaily, totalStars, levelsWon, isLevelUnlocked, checkUnlocks,
        submitScore, applyRun, claimMission, claimDaily, rewardStatus, claimReward,
        buyShip, selectShip, upgradeLevel, buyUpgrade, equipLook, buyItem
    };
})(typeof window !== 'undefined' ? window : globalThis);
