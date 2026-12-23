/* ------------------------------------------------------------------
   charts.js: two small charts, drawn as SVG at their real size.
   Point at them, or focus one and use the arrow keys. The same numbers
   are in a table that screen readers can reach.
   ------------------------------------------------------------------ */

import { $, calm, clamp, mix, say } from './util.js';

const NS = 'http://www.w3.org/2000/svg';
const make = (tag, attrs = {}, parent) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    parent?.append(el);
    return el;
};
const add = (tag, cls, parent, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text !== undefined) el.textContent = text; parent?.append(el); return el; };

/** Round steps for the axis: 0, 50, 100 … */
const ticks = (lo, hi, n = 4) => {
    if (!(hi > lo)) hi = lo + 1;                    // all values are the same
    const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
    const out = [];
    for (let v = Math.floor(lo / step) * step; v < hi + step * 0.999; v += step) out.push(Math.round(v * 100) / 100);
    return out;
};

/** What both charts share: the frame, the axes, the pointer, the keyboard and the table. */
class Chart {
    constructor(box, { label, height = 236 }) {
        this.box = box; this.H = height; this.label = label;
        this.plot = add('div', 'plot', box);
        this.plot.tabIndex = 0;
        this.plot.setAttribute('role', 'group');
        this.svg = make('svg', { 'aria-hidden': 'true' }, this.plot);
        this.tip = add('div', 'tip', this.plot);
        this.tip.hidden = true;
        this.table = add('table', '', add('div', 'sr', box));
        this.at = -1;
        const move = (e) => { const x = e.clientX - this.plot.getBoundingClientRect().left; this.point(this.nearest(x)); };
        this.plot.addEventListener('pointermove', move);
        this.plot.addEventListener('pointerdown', move);
        this.plot.addEventListener('pointerleave', () => this.point(-1));
        this.plot.addEventListener('blur', () => this.point(-1));
        this.plot.addEventListener('keydown', (e) => {
            const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
            if (!d) return;
            e.preventDefault();
            this.point(clamp((this.at < 0 ? this.items.length : this.at) + d, 0, this.items.length - 1));
            say(this.words(this.at));
        });
        new ResizeObserver(() => { const w = this.plot.clientWidth; if (w && w !== this.W) { this.W = w; this.draw(); } }).observe(this.plot);
    }

    axes(ys, y, unit = '') {
        const { svg, W, pad } = this;
        svg.setAttribute('viewBox', `0 0 ${W} ${this.H}`);
        svg.setAttribute('width', W); svg.setAttribute('height', this.H);
        svg.replaceChildren();
        for (const v of ys) {
            make('line', { class: 'grid', x1: pad.l, x2: W, y1: Math.round(y(v)) + 0.5, y2: Math.round(y(v)) + 0.5 }, svg);
            make('text', { class: 'tick', x: pad.l - 10, y: y(v) + 4.5, 'text-anchor': 'end' }, svg).textContent = v + unit;
        }
    }

    point(i) {
        if (i === this.at || !this.items) return;
        this.at = i;
        this.mark(i);
        this.tip.hidden = i < 0;
        if (i < 0) return;
        this.tip.replaceChildren(...this.read(i));
        const x = this.x(i), w = this.tip.offsetWidth;
        this.tip.style.transform = `translateX(${clamp(x - w / 2, 0, this.W - w)}px)`;
    }

    rows(head, body) {
        this.table.replaceChildren();
        add('caption', '', this.table, this.label);
        const tr = add('tr', '', add('thead', '', this.table));
        for (const h of head) add('th', '', tr, h).scope = 'col';
        const tb = add('tbody', '', this.table);
        for (const r of body) { const row = add('tr', '', tb); r.forEach((c, i) => { const cell = add(i ? 'td' : 'th', '', row, c); if (!i) cell.scope = 'row'; }); }
    }
}

/** Daily averages as a line. set() moves the line from the old values to the new ones. */
export class Line extends Chart {
    pad = { l: 40, r: 8, t: 28, b: 30 };
    set({ items, unit, name, zero, limit }) {
        const old = this.ends;
        Object.assign(this, { items, unit, name, limit });
        const vs = items.map((d) => d.value), lo = zero ? 0 : Math.min(...vs), hi = Math.max(...vs, limit?.value ?? -Infinity);
        this.ys = ticks(lo, hi); this.lo = this.ys[0]; this.hi = this.ys.at(-1);
        this.plot.setAttribute('aria-label', `${name} in Dhaka, average of each day. Use the arrow keys to read the days.`);
        this.rows(['Day', `${name}, ${unit}`], items.map((d) => [d.long, d.value]));
        if (!this.W) return;
        this.at = -1; this.tip.hidden = true;
        if (!old || calm.matches || old.length !== items.length) { this.draw(); return; }
        const t0 = performance.now(), token = (this.token = {});
        const step = (now) => {
            if (this.token !== token) return;
            const t = clamp((now - t0) / 520), e = 1 - (1 - t) ** 3.2;
            this.draw(items.map((d, i) => mix(old[i], this.y(d.value), e)));
            if (t < 1) requestAnimationFrame(step); else { this.token = null; this.draw(); }
        };
        requestAnimationFrame(step);
    }
    x = (i) => { const { pad, W, items } = this; return pad.l + 6 + ((W - pad.l - pad.r - 12) * i) / (items.length - 1); };
    y = (v) => { const { pad, H, lo, hi } = this; return H - pad.b - ((H - pad.t - pad.b) * (v - lo)) / (hi - lo); };
    nearest(px) { const a = this.x(0), b = this.x(this.items.length - 1); return Math.round(clamp((px - a) / (b - a)) * (this.items.length - 1)); }

    draw(ys = this.items?.map((d) => this.y(d.value))) {
        if (!this.items || !this.W) return;
        const { svg, items, pad, H, W, limit } = this, n = items.length;
        this.axes(this.ys, this.y);
        const every = W < 420 ? 4 : 3;
        items.forEach((d, i) => { if ((n - 1 - i) % every === 0) make('text', { class: 'tick', x: this.x(i), y: H - 6, 'text-anchor': i === n - 1 ? 'end' : i ? 'middle' : 'start', dx: i === n - 1 ? 6 : 0 }, svg).textContent = d.short; });
        const line = ys.map((y, i) => `${i ? 'L' : 'M'}${this.x(i).toFixed(1)} ${y.toFixed(1)}`).join('');
        make('path', { class: 'area', d: `${line}L${this.x(n - 1)} ${H - pad.b}L${this.x(0)} ${H - pad.b}Z` }, svg);
        if (limit) {
            const y = Math.round(this.y(limit.value)) + 0.5;
            make('line', { class: 'limit', x1: pad.l, x2: W, y1: y, y2: y }, svg);
            make('text', { class: 'note-text', x: pad.l + 6, y: y - 7 }, svg).textContent = limit.name;
        }
        this.cross = make('line', { class: 'cross', y1: pad.t - 8, y2: H - pad.b, visibility: 'hidden' }, svg);
        make('path', { class: 'line', d: line }, svg);
        this.dot = make('circle', { class: 'dot', r: 4.5, cx: this.x(n - 1), cy: ys[n - 1] }, svg);
        this.end = make('text', { class: 'value', x: W, y: ys[n - 1] - 13, 'text-anchor': 'end' }, svg);
        this.end.textContent = `${items[n - 1].value}${this.unit === '°C' || this.unit === '%' ? this.unit : ''}`;
        this.ends = ys;
    }
    mark(i) {
        const k = i < 0 ? this.items.length - 1 : i;
        this.cross.setAttribute('visibility', i < 0 ? 'hidden' : 'visible');
        this.cross.setAttribute('x1', this.x(k)); this.cross.setAttribute('x2', this.x(k));
        this.dot.setAttribute('cx', this.x(k)); this.dot.setAttribute('cy', this.y(this.items[k].value));
        this.end.setAttribute('visibility', i < 0 ? 'visible' : 'hidden');
    }
    read(i) { const d = this.items[i]; return [add('b', '', null, `${d.value} ${this.unit}`), add('span', '', null, d.long)]; }
    words(i) { const d = this.items[i]; return `${d.long}: ${d.value} ${this.unit}`; }
}

/** Contributions per week: mine at the bottom, the logger's on top. */
export class Weeks extends Chart {
    pad = { l: 40, r: 0, t: 28, b: 30 };
    set(items) {
        this.items = items;
        this.ys = ticks(0, Math.max(...items.map((d) => d.own + d.log))); this.hi = this.ys.at(-1);
        this.plot.setAttribute('aria-label', 'Contributions per week. Use the arrow keys to read the weeks.');
        this.rows(['Week', 'By me', 'By the logger'], items.map((d) => [d.long, d.own, d.log]));
        this.at = -1; this.tip.hidden = true;
        this.draw();
    }
    x = (i) => { const { pad, W, items } = this; return pad.l + ((W - pad.l) * (i + 0.5)) / items.length; };
    y = (v) => { const { pad, H, hi } = this; return H - pad.b - ((H - pad.t - pad.b) * v) / hi; };
    nearest(px) { const { pad, W, items } = this; return clamp(Math.floor(((px - pad.l) / (W - pad.l)) * items.length), 0, items.length - 1); }

    draw() {
        if (!this.items || !this.W) return;
        const { svg, items, pad, H, W } = this, slot = (W - pad.l) / items.length, w = Math.max(2, slot - 2), r = Math.min(3, w / 2);
        this.axes(this.ys, this.y);
        const cap = (x, top, bottom) => (bottom - top < 0.6 ? '' : `M${x} ${bottom}V${top + Math.min(r, bottom - top)}q0 ${-Math.min(r, bottom - top)} ${r} ${-Math.min(r, bottom - top)}h${w - 2 * r}q${r} 0 ${r} ${Math.min(r, bottom - top)}V${bottom}Z`);
        this.cols = items.map((d, i) => {
            const g = make('g', { class: 'week' }, svg), x = pad.l + i * slot + 1, y0 = this.y(0), y1 = this.y(d.own), y2 = this.y(d.own + d.log);
            make('path', { class: 'mine', d: cap(x, y1, y0) }, g);
            make('path', { class: 'auto', d: cap(x, y2, d.own ? y1 - 2 : y0) }, g);
            return g;
        });
        const starts = items.flatMap((d, i) => (d.month ? [i] : []));
        if (starts[1] < 3) starts.shift();          // the first month is often cut off
        let lastX = -99;
        for (const i of starts) { const x = pad.l + i * slot; if (x - lastX > 34 && x < W - 24) { make('text', { class: 'tick', x, y: H - 6 }, svg).textContent = items[i].month; lastX = x; } }
    }
    mark(i) { this.svg.classList.toggle('is-read', i >= 0); this.cols.forEach((g, k) => g.classList.toggle('is-on', k === i)); }
    read(i) { const d = this.items[i]; return [add('b', '', null, `${d.own + d.log} contributions`), add('span', '', null, `${d.own} by me, ${d.log} by the logger`), add('span', '', null, d.long)]; }
    words(i) { const d = this.items[i]; return `${d.long}: ${d.own} by me, ${d.log} by the logger`; }
}
