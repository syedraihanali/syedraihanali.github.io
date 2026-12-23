/* projects.js: rows that open, and a filter that moves the rows instead of swapping them. */

import { $, $$, calm } from './util.js';

const SOFT = getComputedStyle(document.documentElement).getPropertyValue('--soft').trim() || 'ease-out';
const play = (el, frames, duration = 480) => (calm.matches ? null : el.animate(frames, { duration, easing: SOFT }));

export function setupProjects() {
    const list = $('[data-list]'), buttons = $$('[data-filter] button'), status = $('[data-filter-status]');
    const items = $$('.proj', list).map((li) => ({ li, row: $('.proj__row', li), button: $('h3 button', li), more: $('.proj__more', li), cats: li.dataset.cat.split(' ') }));

    const toggle = (it, on = !it.li.classList.contains('is-open'), quiet = false) => {
        const from = it.more.offsetHeight;
        for (const a of it.more.getAnimations()) a.cancel();
        it.li.classList.toggle('is-open', on);
        it.button.setAttribute('aria-expanded', String(on));
        if (quiet) return;
        const to = on ? it.more.scrollHeight : 0;
        const move = play(it.more, { height: [`${from}px`, `${to}px`], visibility: ['visible', 'visible'] });
        play(it.more.firstElementChild, { opacity: on ? [0, 1] : [1, 0] }, 320);
        move?.finished.catch(() => { /* turned around half way */ });
    };
    for (const it of items) {
        toggle(it, false, true);
        it.row.addEventListener('click', (e) => { if (!e.target.closest('a') && !getSelection().toString()) toggle(it); });
    }

    const filter = (cat) => {
        const before = new Map(items.filter((it) => !it.li.hidden).map((it) => [it, it.li.getBoundingClientRect().top])), height = list.offsetHeight;
        for (const it of items) it.li.hidden = cat !== 'all' && !it.cats.includes(cat);
        for (const it of items) {
            if (it.li.hidden) continue;
            const was = before.get(it), now = it.li.getBoundingClientRect().top;
            if (was === undefined) play(it.li, { opacity: [0, 1] }, 420);
            else if (was !== now) play(it.li, { transform: [`translateY(${was - now}px)`, 'none'] });
        }
        if (list.offsetHeight !== height) play(list, { height: [`${height}px`, `${list.offsetHeight}px`] });
        const n = items.filter((it) => !it.li.hidden).length;
        status.textContent = `${n} ${n === 1 ? 'project' : 'projects'} shown`;
    };
    for (const b of buttons) b.addEventListener('click', () => {
        for (const x of buttons) x.setAttribute('aria-pressed', String(x === b));
        filter(b.dataset.showCat);
    });
    return { open: (repo) => { const it = items.find((x) => x.li.dataset.repo === repo); if (it) toggle(it, true, true); } };
}
