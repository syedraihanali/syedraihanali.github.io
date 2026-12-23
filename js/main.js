/* ------------------------------------------------------------------
   main.js: connects the phone, the live data and the page.
   ------------------------------------------------------------------ */

import { $, $$, calm, wide, say } from './util.js';
import { setupPhone } from './phone.js';
import { setupProjects } from './projects.js';
import { setupTheme } from './theme.js';
import { setupForm } from './form.js';
import { Line, Weeks } from './charts.js';
import { setupPaint } from './paint.js';
import { loadAir, savedAir, loadGitHub, savedGitHub, splitYear } from './live.js';

const root = document.documentElement;
const nf = new Intl.NumberFormat('en-US');
const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 300));

const phone = setupPhone();
setupTheme(phone.colours);
setupForm();
setupProjects();
setupPaint();
root.dataset.ready = 'yes';          // the first script in index.html waits for this. Without it, it shows everything

/* ---------- Getting around ---------- */
const top = $('[data-top]'), name = $('#name');
const places = ['home', 'apps', 'projects', 'experience', 'about', 'contact'].map((id) => document.getElementById(id));
const links = $$('.top__nav a, .tabs a');
let here = '';
const locate = () => {
    const line = innerHeight * 0.45;
    let id = 'home';
    for (const el of places) if (el.getBoundingClientRect().top <= line) id = el.id;
    if (scrollY + innerHeight > root.scrollHeight - 4) id = 'contact';
    if (id === here) return;
    here = id;
    for (const a of links) {
        const to = a.hash.slice(1), on = to === id || (id === 'about' && to === 'experience' && a.closest('.tabs'));
        if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    }
};
let waiting = false;
addEventListener('scroll', () => { if (!waiting) { waiting = true; requestAnimationFrame(() => { waiting = false; locate(); }); } }, { passive: true });
new IntersectionObserver(([e]) => top.classList.toggle('is-past', !e.isIntersecting), { rootMargin: '-64px 0px 0px' }).observe(name);
locate();

/** Change the page the way an app does: no long ride past everything in between. */
const swap = (kind, change) => {
    if (!document.startViewTransition || calm.matches) { change(); return Promise.resolve(); }
    root.dataset.fade = kind;
    return document.startViewTransition(change).finished.finally(() => { delete root.dataset.fade; });
};
document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href^="#"]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const goal = document.getElementById(a.hash.slice(1));
    if (!goal) return;
    e.preventDefault();
    const go = () => {
        if (goal.id === 'home') { history.pushState(null, '', location.pathname + location.search); scrollTo({ top: 0, behavior: 'instant' }); }
        else { if (location.hash !== a.hash) history.pushState(null, '', a.hash); goal.scrollIntoView({ behavior: 'instant', block: 'start' }); }
        goal.tabIndex = -1;
        goal.focus({ preventScroll: true });
        locate();
    };
    // Beside the phone there is nothing to swap: the phone moves and the text follows.
    if (wide.matches && (goal.id === 'home' || goal.id === 'apps') && scrollY < places[2].offsetTop - innerHeight) { phone.jump(goal.id === 'home' ? 0 : 1); return; }
    const icon = a.matches('[data-open]') && $('img', a), twin = icon && $('.app__icon', goal);
    if (!icon) { swap('go', () => { go(); if (goal.closest('[data-show]')) phone.settle(); }); return; }
    // On a phone the icon you tap flies to the top of its page, like a Hero in Flutter.
    twin.loading = 'eager';
    icon.style.viewTransitionName = 'app-icon';
    swap('open', () => { icon.style.viewTransitionName = ''; twin.style.viewTransitionName = 'app-icon'; go(); }).then(() => { twin.style.viewTransitionName = ''; });
});

/* ---------- Dhaka time ---------- */
const clock = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Dhaka', hour: 'numeric', minute: '2-digit' });
const time = (t) => clock.format(t).toLowerCase();
const ahead = 6 + new Date().getTimezoneOffset() / 60, hrs = Math.abs(ahead);
$('[data-offset]').textContent = ahead ? `That's ${hrs} ${hrs === 1 ? 'hour' : 'hours'} ${ahead > 0 ? 'ahead of' : 'behind'} you.` : 'The same time as yours.';
const tell = () => { const t = time(Date.now()); $('[data-clock]').textContent = t.replace(/ .*/, ''); $('[data-clock-long]').textContent = `It's ${t} (GMT+6).`; };
tell();
setInterval(tell, 10000);
$('[data-year-now]').textContent = new Date().getFullYear();

/* ---------- The air in Dhaka ---------- */
const AQI = { 1: 'Good', 2: 'Fair', 3: 'Moderate', 4: 'Poor', 5: 'Very poor' };
const SERIES = {
    pm25: { k: 1, name: 'PM2.5', unit: 'µg/m³', zero: true, limit: { value: 15, name: 'WHO guideline for a day: 15' } },
    temp: { k: 2, name: 'Temperature', unit: '°C' },
    humidity: { k: 3, name: 'Humidity', unit: '%' },
};
const env = (k, v) => $$(`[data-env="${k}"]`).forEach((el) => { el.textContent = v; });
const uvWord = (u) => (u < 3 ? 'low' : u < 6 ? 'moderate' : u < 8 ? 'high' : u < 11 ? 'very high' : 'extreme');
const dhaka = (opt) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', ...opt });
const stamp = dhaka({ day: 'numeric', month: 'short', year: 'numeric' }), short = dhaka({ day: 'numeric', month: 'short' }), long = dhaka({ weekday: 'long', day: 'numeric', month: 'long' });
const ago = (ms) => {
    const m = Math.round((Date.now() - ms) / 60000);
    return m < 60 ? `${Math.max(1, m)} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`;
};
const airBox = $('[data-chart="air"]'), pick = document.createElement('div');
pick.className = 'filter';
pick.setAttribute('role', 'group');
pick.setAttribute('aria-label', 'Which readings to show');
for (const [key, s] of Object.entries(SERIES)) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = s.name; b.dataset.series = key;
    b.setAttribute('aria-pressed', String(key === 'pm25'));
    b.addEventListener('click', () => { series = key; for (const x of pick.children) x.setAttribute('aria-pressed', String(x === b)); drawAir(); });
    pick.append(b);
}
airBox.append(pick);
const airChart = new Line(airBox, { label: 'Daily averages in Dhaka' });
let air = savedAir, series = 'pm25';
function drawAir() {
    const s = SERIES[series];
    airChart.set({ ...s, items: air.days.map((d) => { const date = new Date(`${d[0]}T06:00:00Z`); return { value: d[s.k], short: short.format(date), long: long.format(date) }; }) });
}
function showAir(next = air) {
    air = next;
    const [t, temp, pm, hum, weather, aqi, uv] = air.last, sky = (weather || '').toLowerCase();
    env('temp', Math.round(temp)); env('weather', sky.replace(/^./, (c) => c.toUpperCase())); env('weather-low', sky);
    env('aqi', (AQI[aqi] || 'Unknown').toLowerCase()); env('pm25', Math.round(pm)); env('humidity', Math.round(hum));
    env('uv', Math.round(uv * 10) / 10); env('uv-label', uvWord(uv));
    env('status', air.live ? 'Latest' : 'Saved');
    env('time', air.live ? ago(t) : `${stamp.format(t)}, ${time(t)}`);
    drawAir();
}

/* ---------- My year on GitHub ---------- */
const yearBox = $('[data-chart="year"]'), legend = document.createElement('p');
legend.className = 'legend';
legend.innerHTML = '<span><i></i>Me</span><span><i class="is-auto"></i>The logger</span>';
yearBox.append(legend);
const yearChart = new Weeks(yearBox, { label: 'GitHub contributions per week' });
const spark = $('[data-spark]');
const monthName = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }), dayName = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const many = (n, word) => n && `${nf.format(n)} ${word}${n === 1 ? '' : 's'}`;
function showGitHub({ repos, followers, stars, perRepo, year: days }) {
    const put = (k, v) => { if (Number.isFinite(v)) $$(`[data-gh="${k}"]`).forEach((el) => { el.textContent = nf.format(v); }); };
    put('repos', repos); put('followers', followers); put('stars', stars);
    if (perRepo) {
        const of = (repo) => perRepo[repo] || [0, 0];
        for (const el of $$('[data-stars]')) { const [s] = of(el.dataset.stars); el.hidden = s < 5; $('span', el).textContent = nf.format(s); }
        for (const el of $$('[data-counts]')) { const [s, f] = of(el.dataset.counts); el.hidden = !(s + f); $('span', el).textContent = [many(s, 'star'), many(f, 'fork')].filter(Boolean).join(', '); }
    }
    if (!days) return;
    const total = days.reduce((s, d) => s + d.count, 0), log = days.reduce((s, d) => s + d.log, 0), weeks = [];
    put('total', total);
    put('share', Math.round((log / (total || 1)) * 100));
    let month = '';
    for (let i = 0; i < days.length; i += 7) {
        const w = days.slice(i, i + 7), a = new Date(`${w[0].date}T00:00:00Z`), b = new Date(`${w.at(-1).date}T00:00:00Z`), m = monthName.format(a);
        const logs = w.reduce((s, d) => s + d.log, 0);
        weeks.push({ log: logs, own: w.reduce((s, d) => s + d.count, 0) - logs, long: `${dayName.format(a)} to ${dayName.format(b)}`, month: m !== month ? m : '' });
        month = m;
    }
    yearChart.set(weeks);
    const recent = weeks.slice(-13, -1).map((w) => w.own + w.log), most = Math.max(1, ...recent);
    spark.replaceChildren(...recent.map((v) => { const i = document.createElement('i'); i.style.height = `${(v / most) * 100}%`; return i; }));
}

/* ---------- Copy ---------- */
for (const b of $$('[data-copy]')) b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); } catch { say(b.dataset.copy); return; }
    say('Email address copied');
    b.classList.add('is-done');
    clearTimeout(b.timer);
    b.timer = setTimeout(() => b.classList.remove('is-done'), 1600);
});

/* ---------- Ready ---------- */
showGitHub(savedGitHub);
showAir();
idle(() => loadAir().then(showAir).catch(() => { /* the saved reading stays */ }));
idle(async () => {
    try {
        const data = await loadGitHub();
        showGitHub({ ...data, year: undefined });
        if (data.days) showGitHub({ year: await splitYear(data.days) });
    } catch { /* the saved year stays */ }
});
root.classList.add('is-ready');
