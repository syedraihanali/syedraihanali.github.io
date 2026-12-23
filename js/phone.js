/* ------------------------------------------------------------------
   phone.js: the phone beside the text.

   It has one number, `at`: 0 is the home screen, 1 to 6 are the apps.
   Scrolling moves the number, so apps open and slide past while you
   read. Tapping an icon goes straight to a number. Swipe left and right
   for the screens of an app, swipe up from the bottom to go home.
   ------------------------------------------------------------------ */

import { $, $$, calm, wide, clamp, mix, smooth, Spring, say } from './util.js';

const { min, max, abs, round, floor, ceil, exp } = Math;
const HINT = 'The phone works. Open an app.';

export function setupPhone() {
    const show = $('[data-show]'), stage = $('[data-stage]'), screen = $('[data-phone]');
    const board = $('[data-board]', screen), wall = $('.wall', screen), bar = $('.bar', screen), homebar = $('[data-home]', screen), note = $('[data-note]', screen);
    const caption = $('[data-now]', stage), prev = $('[data-prev]', stage), next = $('[data-next]', stage);

    const apps = $$('.win', screen).map((el) => ({
        el, id: el.dataset.win, name: el.dataset.name, tint: el.dataset.tint.split(' '), dark: 'dark' in el.dataset,
        pages: $$('.win__page', el), own: $$('.win__page:not([data-poster])', el).length, cover: $('.win__icon', el), icon: $(`[data-open="${el.dataset.win}"] img`, board),
        block: document.getElementById(el.dataset.win), page: new Spring(0, 300, 33), box: null, top: 0,
    }));

    let full = { x: 0, y: 0, w: 0, h: 0 }, R = 0, head = 0, view = 0, tints = [];
    let at = 0;             // what the phone shows. 2.4 is on the way from the second app to the third
    let shown = -1;         // the same as a whole number, once it is past half way
    let play = null;        // a jump that ignores the scroll position: { a, b, t, from }
    let hold = null;        // a finger or the mouse on the screen
    let lift = null;        // an app pulled up from the bottom edge: { box, t }
    let raf = 0, last = 0, demo = 0, swallow = false;

    /* ---------- measuring ---------- */
    const rgb = (c) => { const m = /^#(..)(..)(..)$/.exec(c); return m ? m.slice(1).map((v) => parseInt(v, 16)) : c.match(/[\d.]+/g).slice(0, 3).map(Number); };
    const colours = () => {
        const root = document.documentElement, dark = root.dataset.theme === 'dark' ? 1 : 0;
        tints = [rgb(getComputedStyle(root).getPropertyValue('--panel').trim()), ...apps.map((a) => rgb(a.tint[dark]))];
    };
    const measure = () => {
        full = { x: 0, y: 0, w: screen.clientWidth, h: screen.clientHeight };
        R = parseFloat(getComputedStyle(screen).borderTopLeftRadius);
        head = parseFloat(getComputedStyle(stage).top) || 0;
        view = stage.clientHeight;
        for (const a of apps) {
            let x = 0, y = 0;
            for (let el = a.icon; el && el !== screen; el = el.offsetParent) { x += el.offsetLeft; y += el.offsetTop; }
            a.box = { x, y, w: a.icon.offsetWidth, h: a.icon.offsetWidth };
            a.top = a.block.getBoundingClientRect().top + scrollY;
        }
    };
    const load = (a) => { for (const img of $$('img[data-src]', a.el)) { img.src = img.dataset.src; img.removeAttribute('data-src'); } };

    /** The scroll position as a position of the phone. An app rests while its text is in the middle. */
    const read = () => {
        const middle = scrollY + head + view * 0.5, zone = view * 0.3;
        return apps.reduce((sum, a) => sum + smooth(-zone, zone, middle - a.top), 0);
    };

    /* ---------- drawing ---------- */
    const see = (el, on) => { el.style.visibility = on ? '' : 'hidden'; };       // '' and not 'visible', or a child would show through a hidden parent
    const between = (a, b, t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), w: mix(a.w, b.w, t), h: mix(a.h, b.h, t) });

    /** The home screen, `far` behind an open app: 0 is in front, 1 is out of sight. */
    const behind = (far) => {
        board.style.transform = far ? `scale(${mix(1, 0.88, far)})` : 'none';
        board.style.opacity = 1 - smooth(0.1, 0.85, far);
        bar.style.opacity = 1 - smooth(0.05, 0.5, far);
        wall.style.transform = far ? `scale(${mix(1, 1.14, far)})` : 'none';
        see(board, far < 0.999);
    };
    /** One app in a box somewhere on the screen. The clip keeps the shape, so nothing inside is squeezed. */
    const put = (a, box, radius) => {
        const k = box.w / full.w, rest = box === full;
        a.el.style.transform = rest ? 'none' : `translate(${box.x}px, ${box.y}px) scale(${k})`;
        a.el.style.clipPath = rest ? 'none' : `inset(0 0 ${max(0, full.h - box.h / k)}px 0 round ${radius / k}px)`;
        a.cover.style.transform = `scale(1, ${box.h / box.w})`;
        see(a.el, true);
    };
    /** An app between its icon (t = 0) and a box, normally the whole screen (t = 1). */
    const open = (a, t, box = full) => {
        put(a, t === 1 ? box : between(a.box, box, t), mix(a.box.w * 0.235, R, clamp(t)));
        a.cover.style.opacity = 1 - smooth(0.05, 0.4, t);
        a.icon.style.opacity = 0;
        behind(clamp(t) * clamp((box.w / full.w - 0.3) / 0.7));
    };
    /** Two apps side by side, like swiping along the bottom edge of a phone. */
    const slide = (a, b, t, way) => {
        const k = 1 - 0.1 * smooth(0, 0.3, min(t, 1 - t)), step = full.w * 1.08 * k;
        for (const [app, d] of [[a, -t], [b, 1 - t]]) {
            put(app, { x: way * d * step + (full.w * (1 - k)) / 2, y: (full.h * (1 - k)) / 2, w: full.w * k, h: full.h * k }, R * k);
            app.cover.style.opacity = 0;
        }
        behind(1);
    };
    /** The screens inside one app: the next one slides over, the last one moves back a little. */
    const turn = (a) => a.pages.forEach((el, i) => {
        const d = i - a.page.p;
        el.style.transform = `translateX(${d > 0 ? min(d, 1) * 100 : max(d, -1) * 28}%)`;
        el.style.setProperty('--shade', d < 0 ? (min(-d, 1) * 0.28).toFixed(3) : 0);
        see(el, abs(d) < 1);
    });

    const draw = () => {
        const [a, b] = play ? [play.a, play.b] : [floor(at), ceil(at)];
        const t = play ? play.t.p : calm.matches ? round(at) - a : at - a;
        for (const x of apps) { see(x.el, false); x.icon.style.opacity = 1; }
        for (const n of [a, b]) if (n) load(apps[n - 1]);
        if (!play && (t === 0 || t === 1)) {
            const n = t ? b : a;
            if (n) open(apps[n - 1], 1, lift ? between(full, lift.box, lift.t.p) : full); else behind(0);
        } else if (a && b) slide(apps[a - 1], apps[b - 1], t, b > a ? 1 : -1);
        else open(apps[max(a, b) - 1], a ? 1 - t : t, play?.from);

        stage.style.backgroundColor = `rgb(${[0, 1, 2].map((i) => round(mix(tints[a][i], tints[b][i], clamp(t))))})`;
        const n = play ? play.b : round(at);
        if (n !== shown) change(n);
    };

    /* ---------- the line below the phone ---------- */
    const label = () => {
        const a = apps[shown - 1], i = a ? a.page.to : 0;
        caption.textContent = a ? a.pages[i].dataset.caption : HINT;
        prev.disabled = !a || i === 0;
        next.disabled = !a || i === a.pages.length - 1;
    };
    const change = (n) => {
        shown = n;
        clearTimeout(demo);
        const a = apps[n - 1];
        homebar.tabIndex = a ? 0 : -1;
        homebar.classList.toggle('is-light', !a || a.dark);
        label();
        if (!a) return;
        load(a);
        if (apps[n]) load(apps[n]);
        if (!calm.matches) demo = setTimeout(walk, 2000, a, 1);
    };
    /** Go through the screens of an app once, by itself. Any touch stops it. */
    const walk = (a, i) => {
        if (apps[shown - 1] !== a || i >= a.own || document.hidden) return;
        go(a, i, false);
        demo = setTimeout(walk, 2400, a, i + 1);
    };
    const go = (a, i, tell = true) => {
        a.page.to = clamp(i, 0, a.pages.length - 1);
        if (calm.matches) { a.page.set(a.page.to); turn(a); }
        label();
        if (tell) { clearTimeout(demo); say(`${a.name}: ${a.pages[a.page.to].dataset.caption}`); }
        wake();
    };
    const flip = (d) => { const a = apps[shown - 1]; if (a) go(a, a.page.to + d); };
    prev.addEventListener('click', () => flip(-1));
    next.addEventListener('click', () => flip(1));

    /* ---------- the loop. It only runs while something moves ---------- */
    const wake = () => { if (!raf && wide.matches) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    const frame = (now) => {
        const dt = clamp((now - last) / 1000, 0.001, 0.05);
        last = now; raf = 0;
        let busy = false;
        if (play) { if (play.t.step(dt)) busy = true; else { at = play.b; play = null; } }
        if (!play && !hold) {
            const goal = read(), d = goal - at;
            if (abs(d) > 1.3 && !calm.matches) { play = { a: round(at), b: round(goal), t: new Spring(0, 200, 27) }; play.t.to = 1; busy = true; }     // the page jumped
            else { at = abs(d) < 5e-4 || calm.matches ? goal : at + d * (1 - exp(-dt * 14)); busy ||= at !== goal; }
        }
        if (lift && !hold) { if (lift.t.step(dt)) busy = true; else lift = null; }
        for (const [i, a] of apps.entries()) {
            if (i !== shown - 1 && !play && abs(at - i - 1) >= 1 && a.page.p) { a.page.set(0); turn(a); }
            if (hold?.app !== a && (a.page.p !== a.page.to || a.page.v)) { if (a.page.step(dt)) busy = true; turn(a); }
        }
        draw();
        if (busy) raf = requestAnimationFrame(frame);
    };

    /* ---------- straight to an app, or home ---------- */
    /** The phone moves by itself while the text beside it changes. */
    const jump = (n, from) => {
        const now = play ? play.b : round(at), a = apps[n - 1];
        if (n !== now) {
            play = { a: now, b: n, t: new Spring(0, n && now ? 190 : 230, 26), from };
            play.t.to = 1;
            if (calm.matches) play.t.set(1);
            lift = null;
        }
        history.pushState(null, '', a ? `#${a.id}` : location.pathname + location.search);
        show.classList.add('is-away');
        setTimeout(() => {
            scrollTo({ top: a ? a.top - head : 0, behavior: 'instant' });
            show.classList.remove('is-away');
            const text = a ? a.block : $('#home');
            text.tabIndex = -1;
            text.focus({ preventScroll: true });
        }, calm.matches ? 0 : 130);
        wake();
    };
    board.addEventListener('click', (e) => {
        const link = e.target.closest('[data-open]');
        if (!link || !wide.matches || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        jump(apps.findIndex((a) => a.id === link.dataset.open) + 1);
    });
    homebar.addEventListener('click', () => { if (shown) { jump(0); say('Home screen'); } });

    /* ---------- fingers ---------- */
    screen.addEventListener('click', (e) => {
        if (swallow) { e.preventDefault(); e.stopPropagation(); swallow = false; }
        else if (e.target.closest('.win')) { const a = apps[shown - 1]; if (a?.pages.length > 1) go(a, (a.page.to + 1) % a.pages.length); }
    }, true);
    screen.addEventListener('pointerdown', (e) => {
        swallow = false;
        const app = apps[shown - 1];
        if (!wide.matches || !app || play || e.button) return;
        const low = (e.clientY - screen.getBoundingClientRect().top) / full.h > 0.9;
        hold = { id: e.pointerId, app, low, x: e.clientX, y: e.clientY, page: app.page.p, axis: '', vx: 0, vy: 0, lx: e.clientX, ly: e.clientY, lt: e.timeStamp };
    });
    addEventListener('pointermove', (e) => {
        if (!hold || e.pointerId !== hold.id) return;
        const dx = e.clientX - hold.x, dy = e.clientY - hold.y;
        if (!hold.axis) {
            if (max(abs(dx), abs(dy)) < 6) return;
            if (hold.low && -dy > abs(dx)) hold.axis = 'home';
            else if (abs(dx) > abs(dy)) hold.axis = 'page';
            else { hold = null; return; }
            clearTimeout(demo);
            swallow = true;
            screen.setPointerCapture(hold.id);
        }
        const dt = max(1, e.timeStamp - hold.lt);
        hold.vx = mix(hold.vx, (e.clientX - hold.lx) / dt, 0.6); hold.vy = mix(hold.vy, (e.clientY - hold.ly) / dt, 0.6);
        hold.lx = e.clientX; hold.ly = e.clientY; hold.lt = e.timeStamp;
        if (hold.axis === 'page') {
            const end = hold.app.pages.length - 1, p = hold.page - dx / full.w;
            hold.app.page.p = p < 0 ? p * 0.25 : p > end ? end + (p - end) * 0.25 : p;
            turn(hold.app);
        } else {
            const k = clamp(1 + (dy / full.h) * 0.8, 0.35, 1), w = full.w * k, h = full.h * k;
            lift = { box: { x: dx + (full.w - w) / 2, y: max(0, full.h - h + min(0, dy) * 0.35), w, h }, t: new Spring(1, 300, 30) };
            wake();
        }
    });
    const drop = (e) => {
        if (!hold || e.pointerId !== hold.id) return;
        const { app, axis, vx, vy, y } = hold;
        hold = null;
        if (axis === 'page') { app.page.v = (-vx * 1000) / full.w; go(app, round(app.page.p - (vx * 180) / full.w)); }
        if (axis === 'home') { if (vy < -0.35 || e.clientY - y < -full.h * 0.16) jump(0, lift.box); else lift.t.to = 0; }
        wake();
    };
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', drop);

    /* ---------- one message, like on any phone ---------- */
    const ring = () => {
        if (!wide.matches || calm.matches || document.hidden || scrollY > innerHeight * 0.4) return;
        note.hidden = false;
        const island = { transform: 'translateY(-95%) scale(.34)', opacity: 0 }, open = { transform: 'none', opacity: 1 }, css = getComputedStyle(note);
        note.animate([island, { opacity: 1, offset: 0.3 }, open], { duration: 640, easing: css.getPropertyValue('--snappy'), fill: 'both' });
        setTimeout(() => { note.animate([open, { opacity: 1, offset: 0.6 }, island], { duration: 420, easing: css.getPropertyValue('--soft'), fill: 'both' }).onfinish = () => { note.hidden = true; }; }, 6500);
    };
    setTimeout(ring, 1600);

    /* ---------- start ---------- */
    const start = () => { if (!wide.matches) return; colours(); measure(); if (!play) at = read(); wake(); };
    for (const a of apps) { a.el.hidden = false; see(a.el, false); turn(a); }
    addEventListener('scroll', wake, { passive: true });
    new ResizeObserver(start).observe(show);
    addEventListener('resize', start);
    start();
    return {
        jump,
        colours: () => { colours(); wake(); },
        settle: () => { if (wide.matches) { play = lift = null; at = read(); draw(); } },
    };
}
