/* Synthesised sound effects and music (Web Audio, no asset files). */
(function (root) {
    'use strict';
    const SG = root.SG = root.SG || {};

    function createAudio() {
        let ctx = null;
        let sfxGain = null;
        let musicGain = null;
        let timer = null;
        let beat = 0;
        let nextAt = 0;
        let rootHz = 220;
        let settings = { music: 0.35, sfx: 0.6, mute: false };

        /* Browsers only allow audio after a user gesture, so this is called from input events. */
        function unlock() {
            const AC = root.AudioContext || root.webkitAudioContext;
            if (!AC) return;
            try {
                if (!ctx) {
                    ctx = new AC();
                    sfxGain = ctx.createGain();
                    musicGain = ctx.createGain();
                    sfxGain.connect(ctx.destination);
                    musicGain.connect(ctx.destination);
                    apply();
                }
                if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
            } catch (e) { ctx = null; }
        }

        function apply() {
            if (!ctx) return;
            sfxGain.gain.value = settings.mute ? 0 : settings.sfx;
            musicGain.gain.value = settings.mute ? 0 : settings.music * 0.5;
        }

        function configure(next) { settings = next; apply(); }

        function tone(out, freq, duration, type, volume, at, slide) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, at);
            if (slide) osc.frequency.exponentialRampToValueAtTime(slide, at + duration);
            gain.gain.setValueAtTime(volume, at);
            gain.gain.exponentialRampToValueAtTime(0.001, at + duration);
            osc.connect(gain);
            gain.connect(out);
            osc.start(at);
            osc.stop(at + duration);
        }

        // flap, gate and crash keep the pitches of the original game.
        const SOUNDS = {
        weatherWarn: [[440, 0.18, 'square', 0.12, 0], [330, 0.25, 'square', 0.12, 0.2]],
            flap: [[400, 0.1, 'sine', 0.3]],
            gate: [[800, 0.1, 'sine', 0.3]],
            crash: [[200, 0.5, 'sine', 0.35]],
            hit: [[160, 0.25, 'sawtooth', 0.2]],
            coin: [[988, 0.07, 'square', 0.08], [1319, 0.1, 'square', 0.08, 0.06]],
            crystal: [[1200, 0.2, 'triangle', 0.25, 0, 2000]],
            fuel: [[300, 0.2, 'triangle', 0.3, 0, 700]],
            power: [[440, 0.3, 'square', 0.12, 0, 1320]],
            shieldBreak: [[900, 0.3, 'sawtooth', 0.15, 0, 200]],
            checkpoint: [[523, 0.12, 'triangle', 0.3], [784, 0.2, 'triangle', 0.3, 0.1]],
            win: [[523, 0.15, 'triangle', 0.3], [659, 0.15, 'triangle', 0.3, 0.12], [784, 0.35, 'triangle', 0.3, 0.24]],
            click: [[660, 0.05, 'sine', 0.15]]
        };

        function play(name) {
            if (!ctx || !SOUNDS[name] || settings.mute || !settings.sfx) return;
            SOUNDS[name].forEach(([f, d, type, vol, delay, slide]) => tone(sfxGain, f, d, type, vol, ctx.currentTime + (delay || 0), slide));
        }

        function schedule() {
            if (!ctx || ctx.state !== 'running' || settings.mute || !settings.music) return;
            const step = 0.28;
            if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
            const arp = [1, 1.5, 2, 2.4, 3, 2.4, 2, 1.5];
            const bass = [1, 1, 0.8, 0.9];
            while (nextAt < ctx.currentTime + 0.6) {
                tone(musicGain, rootHz * arp[beat % arp.length], 0.25, 'triangle', 0.14, nextAt);
                if (beat % 8 === 0) tone(musicGain, (rootHz / 2) * bass[(beat / 8) % bass.length], 2.1, 'sine', 0.35, nextAt);
                beat++;
                nextAt += step;
            }
        }

        function music(hz) {
            rootHz = hz;
            if (!timer) timer = setInterval(schedule, 150);
        }

        function suspend(hidden) {
            if (!ctx) return;
            if (hidden) ctx.suspend(); else ctx.resume();
        }

        return { unlock, configure, play, music, suspend };
    }

    SG.audio = { createAudio };
})(window);
