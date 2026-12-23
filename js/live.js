/* ------------------------------------------------------------------
   live.js: Dhaka's air and my GitHub year, fetched in the browser.
   Everything is cached, times out, and falls back to a saved snapshot.
   ------------------------------------------------------------------ */

import { YEAR, GITHUB, READINGS, DAYS } from './snapshot.js';
import { store } from './util.js';

const get = async (url, as = 'json', ms = 8000) => {
    const res = await fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined });
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return res[as]();
};

/* ---------- Dhaka Environment Logger ---------- */
const CSV = 'https://raw.githubusercontent.com/syedraihanali/dhaka-environment-logger/main/data/csv/';
const DHAKA = 6 * 3600000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

const cells = (line) => {
    const out = [];
    let cur = '', quoted = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') { if (quoted && line[i + 1] === '"') { cur += '"'; i++; } else quoted = !quoted; }
        else if (ch === ',' && !quoted) { out.push(cur); cur = ''; }
        else cur += ch;
    }
    return [...out, cur];
};

// "2026-11-04 10:45:47 PM BDT" → milliseconds
const when = (s) => {
    const m = /^(\d{4})-(\d\d)-(\d\d) (\d{1,2}):(\d\d):(\d\d) (AM|PM)/.exec(s || '');
    return m ? Date.UTC(m[1], m[2] - 1, m[3], (m[4] % 12) + (m[7] === 'PM' ? 12 : 0), m[5], m[6]) - DHAKA : NaN;
};

const parse = (text) => {
    const [head, ...lines] = text.split(/\r?\n/).filter((l) => l.trim()).map(cells);
    if (!head) return [];
    const col = Object.fromEntries(head.map((h, i) => [h.trim(), i]));
    const n = (r, k) => parseFloat(r[col[k]]);
    return lines.map((r) => [when(r[col.time_local]), n(r, 'temp_c'), n(r, 'air_pm2_5'), n(r, 'humidity'), (r[col.weather] || '').trim(), Math.round(n(r, 'air_aqi')), n(r, 'uv_index')])
        .filter((r) => isFinite(r[0]) && isFinite(r[1]) && isFinite(r[2]));
};

const months = new Map();
const month = (tag) => {
    if (!months.has(tag)) months.set(tag, get(`${CSV}environment_${tag}.csv`, 'text').then(parse).catch(() => []));
    return months.get(tag);
};
const tagOf = (ms) => iso(ms + DHAKA).slice(0, 7).replace('-', '_');
const monthBefore = (tag) => { const [y, m] = tag.split('_').map(Number); return m === 1 ? `${y - 1}_12` : `${y}_${String(m - 1).padStart(2, '0')}`; };

/** The average of each day in Dhaka: [date, PM2.5, °C, humidity %]. */
const daily = (rows) => {
    const by = new Map();
    for (const [t, temp, pm, hum] of rows) {
        const d = iso(t + DHAKA), a = by.get(d) || [0, 0, 0, 0];
        by.set(d, [a[0] + 1, a[1] + pm, a[2] + temp, a[3] + hum]);
    }
    return [...by].map(([d, [n, pm, temp, hum]]) => [d, Math.round(pm / n), Math.round(temp / n), Math.round(hum / n)]);
};

/** The latest reading and the last two weeks. `live` is false when we only have the snapshot. */
export async function loadAir() {
    const key = 'air-v2', cached = store.get(key);
    if (cached && Date.now() - cached.t < 20 * 60000) return { ...cached, live: true };
    const now = tagOf(Date.now());
    let rows = await month(now), days = daily(rows);
    if (days.length < 14) { rows = (await month(monthBefore(now))).concat(rows); days = daily(rows); }
    if (days.length < 2) return savedAir;
    // A reading can miss a value, for example the UV index. Then use the newest one there is.
    const has = (v) => (typeof v === 'string' ? v : Number.isFinite(v)), newest = [...rows].reverse();
    const last = READINGS.map((old, k) => (newest.find((r) => has(r[k])) ?? READINGS)[k]);
    const data = { t: Date.now(), last, days: days.slice(-14) };
    store.set(key, data);
    return { ...data, live: true };
}
export const savedAir = { last: READINGS, days: DAYS, live: false };

/* ---------- GitHub ---------- */
const USER = 'syedraihanali';
const API = 'https://api.github.com/users/';

export async function loadGitHub() {
    const key = 'github-v1', TTL = 3600000, cached = store.get(key);
    if (cached && Date.now() - cached.t < TTL) return cached;
    const [user, repos, year] = await Promise.allSettled([
        get(API + USER),
        get(`${API}${USER}/repos?per_page=100&type=owner`),
        get(`https://github-contributions-api.jogruber.de/v4/${USER}?y=last`),
    ]);
    const data = { t: Date.now() };
    if (user.status === 'fulfilled') Object.assign(data, { repos: user.value.public_repos, followers: user.value.followers });
    if (repos.status === 'fulfilled' && Array.isArray(repos.value)) {
        data.stars = repos.value.filter((r) => !r.fork).reduce((s, r) => s + (r.stargazers_count || 0), 0);
        data.perRepo = Object.fromEntries(repos.value.map((r) => [r.name, [r.stargazers_count || 0, r.forks_count || 0]]));
    }
    if (year.status === 'fulfilled' && Array.isArray(year.value?.contributions) && year.value.contributions.length > 300) {
        data.days = year.value.contributions.map((d) => [d.date, d.count || 0]);
    }
    // When one source failed, keep the partial answer for five minutes only.
    if (data.repos === undefined || !data.days) data.t -= TTL - 300000;
    if (data.repos !== undefined || data.days || data.perRepo) store.set(key, data);
    return data;
}

const saved = () => {
    const start = Date.parse(`${YEAR.start}T00:00:00Z`);
    return YEAR.count.map((count, i) => ({ date: iso(start + i * 86400000), count, log: YEAR.log[i] }));
};
export const savedGitHub = { ...GITHUB, year: saved() };

/**
 * Split every day of the contribution calendar into the commits the logger made
 * by itself (one per reading) and the rest. Days after the snapshot are counted
 * from the logger's own files.
 */
export async function splitYear(days) {
    const known = new Map(savedGitHub.year.map((d) => [d.date, d.log]));
    const lastKnown = savedGitHub.year.at(-1).date, thisMonth = tagOf(Date.now());
    const need = new Set(days.filter(([date]) => date >= lastKnown).map(([date]) => date.slice(0, 7).replace('-', '_')).concat(thisMonth));
    const cacheKey = 'log-days-v1', cache = store.get(cacheKey) || {}, counts = {};
    await Promise.all([...need].map(async (tag) => {
        let sum = cache[tag];
        if (!sum) {
            const rows = await month(tag);
            sum = {};
            for (const [t] of rows) { const day = iso(t); sum[day] = (sum[day] || 0) + 1; }          // GitHub counts by UTC day
            if (rows.length && tag !== thisMonth) { cache[tag] = sum; store.set(cacheKey, cache); }
        }
        for (const [day, n] of Object.entries(sum)) counts[day] = (counts[day] || 0) + n;
    }));
    return days.map(([date, count]) => {
        const log = date < lastKnown ? known.get(date) : counts[date] ?? known.get(date);
        return { date, count, log: Math.min(count, log ?? 0) };
    });
}
