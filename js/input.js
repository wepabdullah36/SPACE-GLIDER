/* Keyboard, mouse, touch and gamepad, merged into one input state. */
(function (root) {
    'use strict';
    const SG = root.SG = root.SG || {};

    function createInput(canvas, touch, onPause, onGesture) {
        const sources = { hold: new Set(), up: new Set(), down: new Set() };
        let flapped = false;
        let padFlap = false;
        let padPause = false;
        let active = () => false;

        const press = (kind, id) => {
            if (!active()) return;
            sources[kind].add(id);
            if (kind !== 'down') flapped = true;
        };
        const release = (id) => Object.values(sources).forEach((s) => s.delete(id));

        const KEYS = { Space: 'up', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };

        window.addEventListener('keydown', (e) => {
            onGesture();
            if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) onPause(); return; }
            const kind = KEYS[e.code];
            if (!kind || !active()) return;     // menus keep normal keyboard behaviour
            e.preventDefault();
            if (e.repeat) return;
            press(kind, e.code);
            if (kind === 'up') sources.hold.add(e.code);
        });
        window.addEventListener('keyup', (e) => release(e.code));

        function bind(element, kind) {
            element.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                onGesture();
                const id = 'ptr' + e.pointerId;
                press(kind, id);
                if (kind === 'up') press('hold', id);
                if (element.setPointerCapture) {
                    try { element.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
                }
            });
            ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => {
                element.addEventListener(type, (e) => release('ptr' + e.pointerId));
            });
            element.addEventListener('contextmenu', (e) => e.preventDefault());
        }
        bind(canvas, 'hold');        // tap anywhere to thrust, as in the original
        bind(touch.thrust, 'up');
        bind(touch.up, 'up');
        bind(touch.down, 'down');

        const clear = () => {
            Object.values(sources).forEach((s) => s.clear());
            flapped = false;
        };
        window.addEventListener('blur', clear);

        function pollPad() {
            const pads = navigator.getGamepads ? navigator.getGamepads() : [];
            const pad = [...pads].find(Boolean);
            const button = (i) => !!(pad && pad.buttons[i] && pad.buttons[i].pressed);
            const axis = pad ? pad.axes[1] || 0 : 0;
            const up = button(0) || button(12) || axis < -0.4;
            const down = button(13) || axis > 0.4;
            const pause = button(9);
            if (pause && !padPause) onPause();
            if (up && !padFlap && active()) flapped = true;
            padPause = pause;
            padFlap = up;
            return { up, down };
        }

        return {
            clear,
            setActive(fn) { active = fn; },
            read() {
                const pad = pollPad();
                const state = {
                    flap: flapped,
                    hold: sources.hold.size > 0 || pad.up,
                    up: sources.up.size > 0 || pad.up,
                    down: sources.down.size > 0 || pad.down
                };
                flapped = false;
                return state;
            }
        };
    }

    SG.input = { createInput };
})(window);
