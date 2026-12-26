/* Canvas drawing: animated background, ships, obstacles, pickups, particles. */
(function (root) {
    'use strict';
    const SG = root.SG = root.SG || {};
    const TAU = Math.PI * 2;

    function createRenderer(canvas) {
        const ctx = canvas.getContext('2d');
        const view = { width: 1, height: 1, scale: 1 };
        let stars = [];
        let particles = [];
        let texts = [];
        let meteor = null;
        let shake = 0;
        let clock = 0;
        let settings = { quality: 'high', reducedMotion: false, shake: true };

        function resize() {
            const w = window.innerWidth;
            const h = window.innerHeight;
            // Small screens zoom out so there is room to react; world units stay the same.
            view.scale = Math.min(1, h / 640, w / 620);
            view.width = w / view.scale;
            view.height = h / view.scale;
            const dpr = Math.min(window.devicePixelRatio || 1, settings.quality === 'high' ? 2 : 1);
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
            ctx.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, 0, 0);
            seedStars();
        }

        function seedStars() {
            const count = settings.quality === 'high' ? 200 : 80;
            stars = Array.from({ length: count }, () => ({
                x: Math.random() * view.width,
                y: Math.random() * view.height,
                size: Math.random() * 1.8 + 0.2,
                speed: Math.random() * 0.5 + 0.1,
                twinkle: Math.random() * TAU
            }));
        }

        function configure(next) {
            const qualityChanged = next.quality !== settings.quality;
            settings = next;
            if (qualityChanged) resize();
        }

        const glow = (color, blur) => {
            ctx.shadowColor = color;
            ctx.shadowBlur = settings.quality === 'high' ? blur : 0;
        };

        function circle(x, y, r, color) {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, TAU);
            ctx.fill();
        }

        function background(world, speed) {
            const { width: w, height: h } = view;
            const still = settings.reducedMotion;
            const sky = ctx.createLinearGradient(0, 0, w, h * 0.4);
            sky.addColorStop(0, world.sky[0]);
            sky.addColorStop(1, world.sky[1]);
            ctx.fillStyle = sky;
            ctx.fillRect(0, 0, w, h);

            if (settings.quality === 'high') {
                [[0.3, 0.25, world.planet], [0.75, 0.7, world.gate]].forEach(([fx, fy, color], i) => {
                    const x = w * fx + (still ? 0 : Math.sin(clock / 600 + i * 2) * 40);
                    const neb = ctx.createRadialGradient(x, h * fy, 0, x, h * fy, Math.max(w, h) * 0.35);
                    neb.addColorStop(0, color + '2e');
                    neb.addColorStop(1, color + '00');
                    ctx.fillStyle = neb;
                    ctx.fillRect(0, 0, w, h);
                });
            }

            // Planet drifting slowly across the sky.
            const span = w + 500;
            const px = still ? w * 0.78 : span - ((clock * 0.12 + span * 0.3) % span) - 200;
            const py = h * 0.22;
            const pr = Math.min(w, h) * 0.11;
            const body = ctx.createRadialGradient(px - pr * 0.4, py - pr * 0.4, pr * 0.1, px, py, pr);
            body.addColorStop(0, world.planet);
            body.addColorStop(1, '#05030c');
            circle(px, py, pr, body);
            if (world.id === 'ice' || world.id === 'belt') {
                ctx.strokeStyle = world.planet + '88';
                ctx.lineWidth = pr * 0.1;
                ctx.beginPath();
                ctx.ellipse(px, py, pr * 1.7, pr * 0.4, -0.3, 0, TAU);
                ctx.stroke();
            }
            if (world.id === 'void') {
                ctx.strokeStyle = '#c04dff';
                ctx.lineWidth = 3;
                glow('#c04dff', 25);
                ctx.beginPath();
                ctx.arc(px, py, pr * 1.08, 0, TAU);
                ctx.stroke();
                ctx.shadowBlur = 0;
            }

            stars.forEach((s) => {
                if (!still) s.x -= s.speed * (1 + speed / 2);
                if (s.x < 0 || s.x > w) { s.x = w; s.y = Math.random() * h; }
                ctx.globalAlpha = still ? 0.8 : 0.55 + 0.45 * Math.sin(clock / 30 + s.twinkle);
                circle(s.x, s.y, s.size, '#fff');
            });
            ctx.globalAlpha = 1;

            if (!still) {
                if (!meteor && Math.random() < 0.004) meteor = { x: w * (0.4 + Math.random() * 0.6), y: Math.random() * h * 0.4, life: 40 };
                if (meteor) {
                    ctx.strokeStyle = `rgba(200,240,255,${meteor.life / 40})`;
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.moveTo(meteor.x, meteor.y);
                    ctx.lineTo(meteor.x + 50, meteor.y - 20);
                    ctx.stroke();
                    meteor.x -= 12;
                    meteor.y += 5;
                    if (--meteor.life <= 0) meteor = null;
                }
            }
        }

        /* Also used for hangar previews, hence the context argument. */
        function drawShip(c, shipId, look, x, y, rotation, thrusting, scale) {
            const spec = SG.SHIPS.find((s) => s.id === shipId) || SG.SHIPS[0];
            c.save();
            c.translate(x, y);
            c.rotate(rotation || 0);
            c.scale(scale || 1, scale || 1);
            const hw = spec.w / 2;
            const hh = spec.h / 2;
            const shapes = {
                glider:  [[-hw, 0], [hw, -10], [hw, 10]],   // the original outline
                falcon:  [[hw, 0], [-hw, -hh], [-hw * 0.4, 0], [-hw, hh]],
                titan:   [[hw, -5], [hw, 5], [4, hh], [-hw, hh], [-hw * 0.7, 0], [-hw, -hh], [4, -hh]],
                nova:    [[hw, 0], [4, -7], [-hw, -hh], [-10, 0], [-hw, hh], [4, 7]],
                phantom: [[hw, 0], [-2, -5], [-hw, -hh], [-hw * 0.6, 0], [-hw, hh], [-2, 5]]
            };
            if (thrusting) {
                c.fillStyle = look.trail === 'rainbow' ? `hsl(${(clock * 8) % 360},100%,60%)` : look.trail;
                c.beginPath();
                c.moveTo(-hw * 0.9, -5);
                c.lineTo(-hw - 10 - Math.random() * 10, 0);
                c.lineTo(-hw * 0.9, 5);
                c.fill();
            }
            c.shadowColor = look.hull;
            c.shadowBlur = settings.quality === 'high' ? 14 : 0;
            c.fillStyle = look.hull;
            c.beginPath();
            shapes[spec.id].forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
            c.closePath();
            c.fill();
            c.shadowBlur = 0;
            if (look.decal === 'stripe') { c.fillStyle = '#ff2d55'; c.fillRect(-2, -5, 4, 10); c.fillRect(-9, -3, 3, 6); }
            c.fillStyle = look.cockpit;
            c.beginPath();
            c.arc(5, 0, 5, 0, TAU);
            c.fill();
            if (look.decal === 'star') {
                c.fillStyle = '#fff';
                c.beginPath();
                for (let i = 0; i < 10; i++) {
                    const r = i % 2 ? 2 : 5;
                    const a = (i / 10) * TAU - Math.PI / 2;
                    c.lineTo(-7 + Math.cos(a) * r, Math.sin(a) * r);
                }
                c.fill();
            }
            c.restore();
        }

        function gates(run) {
            const color = run.world.gate;
            const gw = SG.engine.GATE_WIDTH;
            run.gates.forEach((g) => {
                if (g.x > view.width || g.x + gw < 0) return;
                const body = ctx.createLinearGradient(g.x, 0, g.x + gw, 0);
                body.addColorStop(0, color);
                body.addColorStop(0.5, color + '66');
                body.addColorStop(1, color);
                ctx.fillStyle = body;
                glow(color, 20);
                ctx.fillRect(g.x, 0, gw, g.gapY);
                ctx.fillRect(g.x, g.gapY + g.gap, gw, view.height);
                ctx.shadowBlur = 0;
                ctx.strokeStyle = '#fff';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(g.x, g.gapY);
                ctx.lineTo(g.x + gw, g.gapY);
                ctx.moveTo(g.x, g.gapY + g.gap);
                ctx.lineTo(g.x + gw, g.gapY + g.gap);
                ctx.stroke();
            });
        }

        function hazards(run) {
            run.hazards.forEach((h) => {
                ctx.save();
                ctx.translate(h.x, h.y);
                if (h.type === 'asteroid') {
                    ctx.rotate(h.spin);
                    ctx.fillStyle = run.world.rock;
                    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    for (let i = 0; i < 9; i++) {
                        const r = h.r * (i % 3 === 0 ? 0.78 : 1.08);
                        ctx.lineTo(Math.cos((i / 9) * TAU) * r, Math.sin((i / 9) * TAU) * r);
                    }
                    ctx.closePath();
                    ctx.fill();
                    ctx.stroke();
                    circle(-h.r * 0.25, h.r * 0.1, h.r * 0.22, 'rgba(0,0,0,0.3)');
                } else {
                    glow('#ff3355', 16);
                    circle(0, 0, h.r, '#40101c');
                    ctx.strokeStyle = '#ff3355';
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.ellipse(0, 0, h.r * 1.5, h.r * 0.45, Math.sin(clock / 20) * 0.4, 0, TAU);
                    ctx.stroke();
                    circle(0, 0, 4, '#ff3355');
                }
                ctx.shadowBlur = 0;
                ctx.restore();
            });
        }

        function pickups(run) {
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            run.pickups.forEach((p) => {
                if (p.type === 'coin') {
                    const squash = Math.abs(Math.cos(clock / 12 + p.x / 40));
                    glow('#ffd24a', 10);
                    ctx.fillStyle = '#ffd24a';
                    ctx.beginPath();
                    ctx.ellipse(p.x, p.y, Math.max(2, p.r * squash), p.r, 0, 0, TAU);
                    ctx.fill();
                } else if (p.type === 'crystal') {
                    glow('#6ffcff', 16);
                    ctx.fillStyle = '#6ffcff';
                    ctx.beginPath();
                    ctx.moveTo(p.x, p.y - p.r);
                    ctx.lineTo(p.x + p.r * 0.7, p.y);
                    ctx.lineTo(p.x, p.y + p.r);
                    ctx.lineTo(p.x - p.r * 0.7, p.y);
                    ctx.fill();
                } else {
                    const fuel = p.type === 'fuel';
                    const def = fuel ? { color: '#9dff57', icon: 'F' } : SG.POWERUPS[p.power];
                    glow(def.color, 16);
                    if (fuel) {
                        ctx.fillStyle = def.color;
                        ctx.fillRect(p.x - 10, p.y - 13, 20, 26);
                        ctx.fillRect(p.x - 5, p.y - 17, 10, 4);
                    } else {
                        circle(p.x, p.y, p.r, def.color);
                    }
                    ctx.shadowBlur = 0;
                    ctx.fillStyle = '#04111f';
                    ctx.font = 'bold 15px system-ui, sans-serif';
                    ctx.fillText(def.icon, p.x, p.y + 1);
                }
                ctx.shadowBlur = 0;
            });
        }

        function burst(x, y, color, count, power) {
            const n = settings.quality === 'high' ? count : Math.ceil(count / 3);
            for (let i = 0; i < n && particles.length < 400; i++) {
                particles.push({ x, y, color, vx: (Math.random() - 0.5) * power, vy: (Math.random() - 0.5) * power, life: 1 });
            }
        }
        function floatText(x, y, text, color) { texts.push({ x, y, text, color, life: 1 }); }
        function jolt(amount) { if (settings.shake && !settings.reducedMotion) shake = amount; }
        function clearEffects() { particles = []; texts = []; shake = 0; }

        function effects(frozen) {
            for (let i = particles.length - 1; i >= 0; i--) {
                const p = particles[i];
                if (!frozen) { p.x += p.vx; p.y += p.vy; p.life -= 0.025; }
                if (p.life <= 0) { particles.splice(i, 1); continue; }
                ctx.globalAlpha = p.life;
                ctx.fillStyle = p.color;
                ctx.fillRect(p.x, p.y, 3, 3);
            }
            ctx.font = 'bold 18px system-ui, sans-serif';
            ctx.textAlign = 'center';
            for (let i = texts.length - 1; i >= 0; i--) {
                const t = texts[i];
                if (!frozen) { t.y -= 1; t.life -= 0.02; }
                if (t.life <= 0) { texts.splice(i, 1); continue; }
                ctx.globalAlpha = t.life;
                ctx.fillStyle = t.color;
                ctx.fillText(t.text, t.x, t.y);
            }
            ctx.globalAlpha = 1;
        }

        /* `run` may be null (menus): only the background is drawn. */
        function draw(run, look, opts) {
            const frozen = !!(opts && opts.frozen);
            if (!frozen) clock++;
            ctx.save();
            if (shake > 0.5 && !frozen) {
                ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
                shake *= 0.88;
            }
            background(run ? run.world : SG.WORLDS[0], run && !run.over ? SG.engine.tuning(run).speed : 1);
            if (run) {
                gates(run);
                pickups(run);
                hazards(run);
                const s = run.ship;
                const cx = s.x + s.width / 2;
                const cy = s.y + s.height / 2;
                const t = run.timers;
                const visible = !run.over || run.won;
                if (visible && !(t.invuln > 0 && Math.floor(clock / 5) % 2)) {
                    drawShip(ctx, run.spec.id, look, cx, cy, s.rotation, s.velocity < 0 || t.boost > 0);
                }
                if (visible && !frozen && (s.velocity < 0 || t.boost > 0)) {
                    const color = look.trail === 'rainbow' ? `hsl(${(clock * 8) % 360},100%,60%)` : look.trail;
                    burst(s.x - 8, cy, color, 2, 3);
                }
                if (visible && t.shield > 0 && (t.shield > 90 || Math.floor(clock / 8) % 2)) {
                    ctx.strokeStyle = '#4da6ff';
                    ctx.lineWidth = 3;
                    glow('#4da6ff', 18);
                    ctx.beginPath();
                    ctx.arc(cx, cy, s.width * 0.8, 0, TAU);
                    ctx.stroke();
                    ctx.shadowBlur = 0;
                }
                if (visible && t.magnet > 0) {
                    ctx.strokeStyle = 'rgba(255,77,109,0.45)';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(cx, cy, 40 + (clock % 30), 0, TAU);
                    ctx.stroke();
                }
                effects(frozen);
                const wx = run.weather && run.weather.active && !run.over ? run.weather.type : '';
                if (wx === 'fog') {
                    const fog = ctx.createRadialGradient(cx, cy, 90, cx, cy, 480);
                    fog.addColorStop(0, 'rgba(150,170,200,0)');
                    fog.addColorStop(1, 'rgba(150,170,200,0.92)');
                    ctx.fillStyle = fog;
                    ctx.fillRect(-20, -20, run.width + 40, run.height + 40);
                } else if (wx === 'flare' || wx === 'radiation') {
                    ctx.fillStyle = wx === 'flare' ? 'rgba(255,140,0,0.14)' : 'rgba(80,255,80,0.11)';
                    ctx.fillRect(-20, -20, run.width + 40, run.height + 40);
                }
            }
            ctx.restore();
        }

        resize();
        return { view, resize, configure, draw, drawShip, burst, floatText, jolt, clearEffects };
    }

    SG.render = { createRenderer };
})(window);
