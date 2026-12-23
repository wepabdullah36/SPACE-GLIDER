/* SPACE-GLIDER static game data. No logic lives here. */
(function (root) {
    'use strict';
    const SG = root.SG = root.SG || {};

    // "glider" is the original 40x30 cyan triangle.
    SG.SHIPS = [
        { id: 'glider',  name: 'Glider',  desc: 'The original ship. Balanced.',            price: 0,    crystals: 0,  hull: 3, fuel: 100, w: 40, h: 30, gravity: 1,    thrust: 1,    magnet: 0 },
        { id: 'falcon',  name: 'Falcon',  desc: 'Small target, light armour.',             price: 300,  crystals: 0,  hull: 2, fuel: 90,  w: 32, h: 22, gravity: 1,    thrust: 1,    magnet: 0 },
        { id: 'titan',   name: 'Titan',   desc: 'Heavy hull and a big tank. Wider body.',  price: 600,  crystals: 0,  hull: 5, fuel: 140, w: 46, h: 34, gravity: 1.05, thrust: 1.03, magnet: 0 },
        { id: 'nova',    name: 'Nova',    desc: 'Built-in coin magnet.',                   price: 900,  crystals: 5,  hull: 3, fuel: 120, w: 40, h: 28, gravity: 1,    thrust: 1,    magnet: 70 },
        { id: 'phantom', name: 'Phantom', desc: 'Floaty, precise handling.',               price: 1500, crystals: 20, hull: 3, fuel: 110, w: 38, h: 24, gravity: 0.88, thrust: 0.94, magnet: 0 }
    ];

    SG.UPGRADES = [
        { id: 'hull',   name: 'Hull plating',  desc: '+1 hull point per level' },
        { id: 'tank',   name: 'Fuel tank',     desc: '+20 fuel per level' },
        { id: 'shield', name: 'Shield core',   desc: '+1.5s shield per level' },
        { id: 'magnet', name: 'Magnet coil',   desc: '+2s and wider magnet per level' },
        { id: 'boost',  name: 'Boost engine',  desc: '+0.7s boost per level' }
    ];
    SG.UPGRADE_COSTS = [100, 250, 500];

    SG.WORLDS = [
        { id: 'nebula', name: 'Neon Nebula',   sky: ['#000428', '#004e92'], gate: '#ff00ff', planet: '#6a5cff', rock: '#8d7bb5', gravity: 1,    root: 220 },
        { id: 'belt',   name: 'Asteroid Belt', sky: ['#0b0a12', '#3a2c25'], gate: '#ffae00', planet: '#b08b5e', rock: '#a08468', gravity: 1,    root: 196 },
        { id: 'mars',   name: 'Crimson Mars',  sky: ['#1a0308', '#6e1d14'], gate: '#ff4d4d', planet: '#e0563a', rock: '#b5523f', gravity: 1.06, root: 174.6 },
        { id: 'ice',    name: 'Ice Rings',     sky: ['#02131f', '#1d6a7d'], gate: '#7df9ff', planet: '#bfefff', rock: '#9fd6e6', gravity: 0.95, root: 261.6 },
        { id: 'void',   name: 'The Void',      sky: ['#000000', '#25063f'], gate: '#39ff88', planet: '#14001f', rock: '#6b4a8c', gravity: 0.92, root: 146.8 }
    ];

    // id, name, gates, speed, gap, gate movement (px), asteroid chance, drone chance
    const LEVEL_ROWS = [
        ['First Light', 8, 3.0, 220, 0, 0, 0],
        ['Drift', 10, 3.0, 210, 0, 0, 0],
        ['Pulse', 12, 3.2, 205, 0, 0.12, 0],
        ['Nebula Heart', 15, 3.3, 200, 10, 0.16, 0],
        ['Rubble', 12, 3.3, 205, 0, 0.32, 0],
        ['Tumble', 14, 3.4, 200, 0, 0.4, 0],
        ['Ore Run', 15, 3.5, 200, 15, 0.4, 0],
        ['The Crusher', 18, 3.6, 195, 20, 0.48, 0],
        ['Red Dawn', 14, 3.6, 200, 10, 0.16, 0.2],
        ['Dust Storm', 16, 3.7, 195, 20, 0.24, 0.2],
        ['Canyon', 18, 3.8, 200, 20, 0.24, 0.24],
        ['Olympus', 20, 3.9, 198, 25, 0.32, 0.24],
        ['Frostline', 16, 3.9, 192, 20, 0.24, 0.24],
        ['Shardfall', 18, 4.0, 198, 25, 0.4, 0.2],
        ['Ring Dance', 20, 4.1, 195, 30, 0.24, 0.28],
        ['Glacier Core', 22, 4.2, 192, 30, 0.32, 0.28],
        ['Edge', 20, 4.2, 195, 25, 0.32, 0.32],
        ['Event Horizon', 22, 4.3, 192, 30, 0.36, 0.32],
        ['Singularity', 24, 4.4, 190, 35, 0.4, 0.32],
        ['Beyond', 30, 4.5, 188, 35, 0.4, 0.36]
    ];
    SG.LEVELS = LEVEL_ROWS.map((r, i) => ({
        id: i + 1, world: SG.WORLDS[Math.floor(i / 4)].id, name: r[0],
        gates: r[1], speed: r[2], gap: r[3], move: r[4], asteroids: r[5], drones: r[6]
    }));

    SG.MODES = {
        classic:  { name: 'Classic Flight', desc: 'The original SPACE GLIDER: one hit ends the run.' },
        levels:   { name: 'Levels',         desc: '20 missions across 5 worlds with checkpoints.' },
        endless:  { name: 'Endless',        desc: 'Speed and hazards keep rising.' },
        time:     { name: 'Time Trial',     desc: 'Clear 20 gates fast. A hit adds 3 seconds.' },
        survival: { name: 'Survival',       desc: 'No gates. Dodge the storm and keep fuelled.' }
    };
    SG.TIME_TRIAL_GATES = 20;

    SG.POWERUPS = {
        shield: { name: 'Shield', color: '#4da6ff', icon: 'S' },
        boost:  { name: 'Boost',  color: '#ff8c1a', icon: 'B' },
        magnet: { name: 'Magnet', color: '#ff4d6d', icon: 'M' },
        repair: { name: 'Repair', color: '#4dff88', icon: '+' },
        double: { name: 'x2',     color: '#ffe14d', icon: '2' }
    };

    // Lifetime goals, claimed by hand. `stat` is a key in profile.stats.
    SG.MISSIONS = [
        { id: 'm1',  name: 'Gate Runner',     stat: 'gates',        goal: 50,   reward: 100 },
        { id: 'm2',  name: 'Coin Hunter',     stat: 'coins',        goal: 150,  reward: 120 },
        { id: 'm3',  name: 'Crystal Miner',   stat: 'crystals',     goal: 15,   reward: 150 },
        { id: 'm4',  name: 'Power Player',    stat: 'powerups',     goal: 12,   reward: 120 },
        { id: 'm5',  name: 'Explorer',        stat: 'levelsWon',    goal: 5,    reward: 200 },
        { id: 'm6',  name: 'Veteran',         stat: 'runs',         goal: 30,   reward: 150 },
        { id: 'm7',  name: 'Long Haul',       stat: 'gates',        goal: 300,  reward: 400 },
        { id: 'm8',  name: 'Combo Artist',    stat: 'bestCombo',    goal: 15,   reward: 200 },
        { id: 'm9',  name: 'Survivor',        stat: 'bestSurvival', goal: 60,   reward: 200 },
        { id: 'm10', name: 'Galaxy Cleared',  stat: 'levelsWon',    goal: 20,   reward: 1000 }
    ];

    // Three of these are picked per calendar day.
    SG.DAILY_POOL = [
        { id: 'd_gates',   name: 'Pass 25 gates',            stat: 'gates',     goal: 25, reward: 80 },
        { id: 'd_coins',   name: 'Collect 40 coins',         stat: 'coins',     goal: 40, reward: 80 },
        { id: 'd_crystal', name: 'Collect 4 crystals',       stat: 'crystals',  goal: 4,  reward: 100 },
        { id: 'd_power',   name: 'Grab 3 power-ups',         stat: 'powerups',  goal: 3,  reward: 70 },
        { id: 'd_runs',    name: 'Fly 5 runs',               stat: 'runs',      goal: 5,  reward: 60 },
        { id: 'd_level',   name: 'Complete 2 levels',        stat: 'levelsWon', goal: 2,  reward: 120 }
    ];

    SG.DAILY_REWARDS = [50, 75, 100, 125, 150, 200, 300];

    SG.ACHIEVEMENTS = [
        { id: 'first',    name: 'Lift-off',        desc: 'Finish your first run',        stat: 'runs',         goal: 1 },
        { id: 'gate10',   name: 'Threading',       desc: 'Pass 10 gates in one run',     stat: 'bestGates',    goal: 10 },
        { id: 'gate25',   name: 'Needle Pilot',    desc: 'Pass 25 gates in one run',     stat: 'bestGates',    goal: 25 },
        { id: 'gate50',   name: 'Untouchable',     desc: 'Pass 50 gates in one run',     stat: 'bestGates',    goal: 50 },
        { id: 'combo10',  name: 'On Fire',         desc: 'Reach a 10 combo',             stat: 'bestCombo',    goal: 10 },
        { id: 'combo25',  name: 'Flow State',      desc: 'Reach a 25 combo',             stat: 'bestCombo',    goal: 25 },
        { id: 'coins100', name: 'Pocket Change',   desc: 'Collect 100 coins',            stat: 'coins',        goal: 100 },
        { id: 'coins1k',  name: 'Tycoon',          desc: 'Collect 1000 coins',           stat: 'coins',        goal: 1000 },
        { id: 'crys10',   name: 'Shiny',           desc: 'Collect 10 crystals',          stat: 'crystals',     goal: 10 },
        { id: 'power20',  name: 'Charged Up',      desc: 'Grab 20 power-ups',            stat: 'powerups',     goal: 20 },
        { id: 'level1',   name: 'First Mission',   desc: 'Complete a level',             stat: 'levelsWon',    goal: 1 },
        { id: 'level10',  name: 'Halfway There',   desc: 'Complete 10 levels',           stat: 'levelsWon',    goal: 10 },
        { id: 'level20',  name: 'Star Admiral',    desc: 'Complete all 20 levels',       stat: 'levelsWon',    goal: 20 },
        { id: 'surv60',   name: 'One Minute',      desc: 'Survive 60 seconds',           stat: 'bestSurvival', goal: 60 },
        { id: 'trial',    name: 'Against Time',    desc: 'Finish a Time Trial',          stat: 'trialsDone',   goal: 1 },
        { id: 'ships',    name: 'Fleet Owner',     desc: 'Own all 5 ships',              stat: 'shipsOwned',   goal: 5 }
    ];

    // Trophies are the headline awards shown in the trophy cabinet.
    SG.TROPHIES = [
        ...SG.WORLDS.map((w, i) => ({ id: 'world_' + w.id, name: w.name + ' Cup', tier: 'gold', desc: 'Complete all 4 levels of ' + w.name, type: 'world', value: i })),
        { id: 'end_b', name: 'Endless Bronze',   tier: 'bronze', desc: '10 gates in Endless',     type: 'endless',  value: 10 },
        { id: 'end_s', name: 'Endless Silver',   tier: 'silver', desc: '25 gates in Endless',     type: 'endless',  value: 25 },
        { id: 'end_g', name: 'Endless Gold',     tier: 'gold',   desc: '50 gates in Endless',     type: 'endless',  value: 50 },
        { id: 'sur_b', name: 'Survival Bronze',  tier: 'bronze', desc: 'Survive 45s',             type: 'survival', value: 45 },
        { id: 'sur_s', name: 'Survival Silver',  tier: 'silver', desc: 'Survive 90s',             type: 'survival', value: 90 },
        { id: 'sur_g', name: 'Survival Gold',    tier: 'gold',   desc: 'Survive 180s',            type: 'survival', value: 180 },
        { id: 'stars', name: 'Perfect Galaxy',   tier: 'gold',   desc: 'Earn all 60 level stars', type: 'stars',    value: 60 }
    ];

    SG.COSMETICS = {
        hull: [
            { id: '#00ffff', name: 'Original Cyan', price: 0 }, { id: '#ffffff', name: 'Pearl', price: 80 },
            { id: '#ff4d8d', name: 'Rose', price: 120 }, { id: '#7dff5a', name: 'Lime', price: 120 },
            { id: '#ffd24a', name: 'Gold', price: 300 }
        ],
        cockpit: [
            { id: '#0080ff', name: 'Original Blue', price: 0 }, { id: '#ff0055', name: 'Red', price: 60 },
            { id: '#111133', name: 'Stealth', price: 60 }, { id: '#ffffff', name: 'White', price: 60 }
        ],
        trail: [
            { id: '#ff6600', name: 'Original Orange', price: 0 }, { id: '#00e5ff', name: 'Ion', price: 100 },
            { id: '#c04dff', name: 'Plasma', price: 150 }, { id: 'rainbow', name: 'Rainbow', price: 400 }
        ],
        decal: [
            { id: 'none', name: 'Clean', price: 0 }, { id: 'stripe', name: 'Racing stripe', price: 90 },
            { id: 'star', name: 'Star mark', price: 140 }
        ]
    };

    SG.ITEMS = [
        { id: 'startShield', name: 'Launch Shield', desc: 'Start your next run shielded',       price: 60 },
        { id: 'reserve',     name: 'Reserve Tank',  desc: 'Next run starts with +50% fuel',     price: 50 },
        { id: 'revive',      name: 'Revive Token',  desc: 'Extra checkpoint restart in Endless', price: 200 }
    ];
})(typeof window !== 'undefined' ? window : globalThis);
