/* ------------------------------------------------------------------
   paint.js: the switch in the footer. It shows how this page is laid
   out, the way Flutter does with debugPaintSizeEnabled: cyan boxes,
   blue padding, yellow arrows for things that are centred.
   ------------------------------------------------------------------ */

import { $, $$, say } from './util.js';

const NS = 'http://www.w3.org/2000/svg';
const NAMES = [
    ['.top', 'AppBar'], ['.tabs', 'NavigationBar'], ['.btn--solid', 'FilledButton'], ['.btn', 'OutlinedButton'], ['.filter', 'SegmentedButton'],
    ['form', 'Form'], ['input, textarea', 'TextField'], ['select', 'DropdownMenu'], ['.list', 'ListView'], ['.proj', 'ExpansionTile'], ['.strip', 'PageView'],
    ['.plot', 'CustomPaint'], ['.device', 'Phone'], ['.stage', 'Center'], ['.hero, .app', 'Center'], ['img', 'Image'], ['svg', 'Icon'],
    ['button', 'IconButton'], ['a', 'TextButton'], ['h1, h2, h3, p, dt, dd, label', 'Text'],
];
const SKIP = '.sr, .skip, .sprite, .trap, .tip, .screen *, .plot *, .debug, svg *, option';

export function setupPaint() {
    const button = $('[data-paint]'), value = $('b', button);
    let on = false, layers = [], boxes = new Map(), label, banner, watch;

    const name = (el) => {
        const known = NAMES.find(([s]) => el.matches(s));
        if (known) return known[1];
        const css = getComputedStyle(el), cols = css.display === 'grid' ? css.gridTemplateColumns.split(' ').length : css.display.includes('flex') ? 2 : 1;
        return cols > 1 ? 'Row' : 'Column';
    };
    const layer = (host, height) => {
        const svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('class', 'debug');
        svg.setAttribute('aria-hidden', 'true');
        if (height) svg.style.height = `${height}px`;
        host.append(svg);
        layers.push(svg);
        return svg;
    };
    const rect = (x0, y0, x1, y1, back) => (back ? `M${x0} ${y0}V${y1}H${x1}V${y0}Z` : `M${x0} ${y0}H${x1}V${y1}H${x0}Z`);
    const arrow = (x0, y0, x1, y1) => {
        if (Math.hypot(x1 - x0, y1 - y0) < 26) return '';
        const a = Math.atan2(y1 - y0, x1 - x0), wing = (d) => `${x1 - 9 * Math.cos(a + d)} ${y1 - 9 * Math.sin(a + d)}`;
        return `M${x0} ${y0}L${x1} ${y1}M${wing(0.6)}L${x1} ${y1}L${wing(-0.6)}`;
    };

    const draw = () => {
        for (const l of layers) l.remove();
        layers = []; boxes = new Map();
        const root = document.documentElement;
        for (const [host, all] of [[document.body, 'main, main *, .end, .end *'], [$('.stage'), '.stage, .stage *'], [$('.top'), '.top, .top *'], [$('.tabs'), '.tabs, .tabs *']]) {
            if (!host.offsetHeight) continue;                    // the tab bar on a wide screen
            const page = host === document.body, base = page ? { left: -scrollX, top: -scrollY } : host.getBoundingClientRect();
            let edge = '', pad = '', inner = '', arrows = '';
            for (const el of $$(all)) {
                if (el.matches(SKIP) || (page && el.closest('.stage'))) continue;
                const css = getComputedStyle(el), r = el.getBoundingClientRect();
                if (!r.width || !r.height || css.visibility === 'hidden' || (css.display === 'inline' && !el.matches('img, svg'))) continue;
                boxes.set(el, r);
                const x0 = Math.round(r.left - base.left) + 0.5, y0 = Math.round(r.top - base.top) + 0.5, x1 = Math.round(r.right - base.left) - 0.5, y1 = Math.round(r.bottom - base.top) - 0.5;
                const [t, ri, b, l] = ['Top', 'Right', 'Bottom', 'Left'].map((k) => parseFloat(css[`padding${k}`]) || 0), box = [x0 + l, y0 + t, x1 - ri, y1 - b];
                edge += rect(x0, y0, x1, y1);
                if (t + ri + b + l > 3 && !el.matches('ul, ol')) { pad += rect(x0, y0, x1, y1) + rect(...box, true); inner += rect(...box); }
                if (el.matches('.hero, .app, .stage')) {
                    const kids = [...el.children].filter((k) => k !== host && !k.matches(SKIP)).map((k) => k.getBoundingClientRect()).filter((k) => k.height);
                    const top = Math.min(...kids.map((k) => k.top)) - base.top, bottom = Math.max(...kids.map((k) => k.bottom)) - base.top, x = (box[0] + box[2]) / 2;
                    arrows += arrow(x, top, x, box[1]) + arrow(x, bottom, x, box[3]);
                    if (el === host) { const left = Math.min(...kids.map((k) => k.left)) - base.left, y = (top + bottom) / 2; arrows += arrow(left, y, box[0], y) + arrow(box[2] - left, y, box[2], y); }
                }
            }
            const svg = layer(host, page ? root.scrollHeight : 0);
            for (const [d, cls] of [[pad, 'pad'], [inner, 'inner'], [edge, 'edge'], [arrows, 'arrows']]) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('class', cls); svg.append(p); }
        }
    };

    const point = (e) => {
        let el = e.target;
        while (el && !boxes.has(el)) el = el.parentElement;
        label.hidden = !el;
        if (!el) return;
        const r = el.getBoundingClientRect();
        label.textContent = `${name(el)}  ${Math.round(r.width)} × ${Math.round(r.height)}`;
        label.style.transform = `translate(${Math.min(e.clientX + 14, innerWidth - label.offsetWidth - 8)}px, ${Math.min(e.clientY + 18, innerHeight - 40)}px)`;
    };

    const toggle = () => {
        on = !on;
        value.textContent = on;
        button.setAttribute('aria-pressed', String(on));
        say(on ? 'Layout lines are on' : 'Layout lines are off');
        if (!on) {
            watch.disconnect();
            for (const l of [...layers, label, banner]) l.remove();
            layers = [];
            removeEventListener('pointermove', point);
            return;
        }
        label = document.createElement('p');
        label.className = 'debug-label';
        label.hidden = true;
        banner = document.createElement('button');
        banner.className = 'debug-banner';
        banner.type = 'button';
        banner.setAttribute('aria-label', 'Hide the layout lines');
        banner.innerHTML = '<span>DEBUG</span>';
        banner.addEventListener('click', toggle);
        document.body.append(label, banner);
        addEventListener('pointermove', point, { passive: true });
        watch = new ResizeObserver(draw);                 // also draws the first time
        watch.observe($('main'));
    };
    button.addEventListener('click', toggle);
}
