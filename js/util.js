/* Small helpers that the other files share. */

export const $ = (selector, el = document) => el.querySelector(selector);
export const $$ = (selector, el = document) => [...el.querySelectorAll(selector)];

export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const wide = matchMedia('(min-width: 760px) and (min-height: 480px)');      // the same as in css/style.css

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** One value on a spring, like Flutter's SpringSimulation. step() is true while it moves. */
export class Spring {
    constructor(value = 0, stiffness = 260, damping = 30) { this.p = this.to = value; this.v = 0; this.k = stiffness; this.c = damping; }
    set(value) { this.p = this.to = value; this.v = 0; }
    step(dt) {
        const n = Math.max(1, Math.ceil(dt / 0.006)), d = dt / n;
        for (let i = 0; i < n; i++) { this.v += (this.k * (this.to - this.p) - this.c * this.v) * d; this.p += this.v * d; }
        if (Math.abs(this.to - this.p) < 4e-4 && Math.abs(this.v) < 6e-3) { this.set(this.to); return false; }
        return true;
    }
}

export const store = {
    get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* full or blocked */ } },
};

/** Tell screen readers what just happened. */
export const say = (text) => { const el = $('[data-toast]'); el.textContent = ''; requestAnimationFrame(() => { el.textContent = text; }); };
