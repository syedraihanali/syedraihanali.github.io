/* theme.js: light and dark. The choice is remembered, otherwise the system decides. */

import { $, calm } from './util.js';

const root = document.documentElement, dark = matchMedia('(prefers-color-scheme: dark)');
const saved = () => { try { return localStorage.getItem('theme'); } catch { return null; } };

export function setupTheme(onChange) {
    const button = $('[data-theme-switch]'), meta = $('meta[name="theme-color"]');
    const paint = (theme) => {
        root.dataset.theme = theme;
        button.setAttribute('aria-label', theme === 'dark' ? 'Switch to light' : 'Switch to dark');
        meta.content = getComputedStyle(root).getPropertyValue('--bg').trim();
        onChange?.();
    };
    button.addEventListener('click', () => {
        const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
        try { localStorage.setItem('theme', theme); } catch { /* storage blocked */ }
        if (document.startViewTransition && !calm.matches) { root.dataset.fade = 'theme'; document.startViewTransition(() => paint(theme)).finished.finally(() => { delete root.dataset.fade; }); }
        else paint(theme);
    });
    dark.addEventListener('change', () => { if (!saved()) paint(dark.matches ? 'dark' : 'light'); });
    paint(root.dataset.theme);
}
