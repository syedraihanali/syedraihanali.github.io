/* ------------------------------------------------------------------
   form.js: the contact form. Validation, spam traps, Formspree.
   Without JavaScript the form still posts to Formspree directly.
   ------------------------------------------------------------------ */

import { $, store } from './util.js';

const nf = new Intl.NumberFormat('en-US');
const MAX = 2000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const LINK = /\b(https?:\/\/|www\.)\S+/i;

const check = {
    name(v) {
        if (!v) return 'Please enter your name.';
        if (v.length < 2) return 'That name looks a little short.';
        if (v.length > 80) return 'Please keep your name under 80 characters.';
        if (LINK.test(v)) return "Links aren't allowed in the name field.";
        return '';
    },
    email(v) {
        if (!v) return 'Please enter your email so I can reply.';
        if (v.length > 120) return 'That email is too long.';
        if (!EMAIL.test(v)) return "That email doesn't look right. Please check it.";
        return '';
    },
    message(v) {
        if (!v) return 'Please write a short message.';
        if (v.length < 10) return `A little more detail, please (${v.length} of at least 10 characters).`;
        if (v.length > MAX) return `Please keep it under ${nf.format(MAX)} characters.`;
        if ((v.match(/\bhttps?:\/\/\S+/gi) || []).length > 3) return 'Too many links. Please trim them down.';
        return '';
    },
};

// A light limit in the browser. The real spam filtering happens at Formspree.
const KEY = 'contact-form-rl', GAP = 30000, HOUR = 3600000, PER_HOUR = 3;
const recent = () => { const a = store.get(KEY); return Array.isArray(a) ? a.filter((t) => Date.now() - t < HOUR) : []; };
const limited = () => {
    const sent = recent(), now = Date.now();
    if (sent.length >= PER_HOUR) return `You've sent ${PER_HOUR} messages this hour. Please try again in about ${Math.ceil((HOUR - (now - Math.min(...sent))) / 60000)} minutes, or email me directly.`;
    const last = Math.max(0, ...sent);
    if (now - last < GAP) return `Please wait ${Math.ceil((GAP - (now - last)) / 1000)} seconds before sending another message.`;
    return '';
};

export function setupForm() {
    const form = $('#contact-form');
    if (!form) return;
    form.noValidate = true;                      // this script checks the fields. Without it the browser does
    const done = $('.sent'), button = $('.send', form), label = $('[data-send]', form), status = $('.form__status', form), counter = $('[data-counter]', form);
    const fields = Object.fromEntries(Object.keys(check).map((k) => [k, $(`#cf-${k}`, form)]));

    const show = (k, msg) => {
        fields[k].closest('.field').classList.toggle('is-wrong', !!msg);
        if (msg) fields[k].setAttribute('aria-invalid', 'true'); else fields[k].removeAttribute('aria-invalid');
        $(`#cf-${k}-error`, form).textContent = msg;
        return !msg;
    };
    const validate = (k) => show(k, check[k](fields[k].value.trim()));
    for (const k of Object.keys(fields)) {
        fields[k].addEventListener('blur', () => fields[k].value.trim() && validate(k));
        fields[k].addEventListener('input', () => fields[k].hasAttribute('aria-invalid') && validate(k));
    }
    const count = () => { counter.textContent = `${nf.format(fields.message.value.length)} / ${nf.format(MAX)}`; };
    fields.message.addEventListener('input', count);
    count();

    const finish = (name) => {
        const first = name.split(/\s+/)[0];
        $('[data-sent]', done).textContent = `Thanks${first ? `, ${first}` : ''}. Your message is on its way, and I'll get back to you within a day or two.`;
        form.hidden = true;
        done.hidden = false;
        done.focus({ preventScroll: true });
        form.reset();
        count();
    };

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (button.getAttribute('aria-busy') === 'true') return;
        status.textContent = '';
        if (form.elements._gotcha.value.trim()) { finish(''); return; }          // a bot: say thanks, send nothing
        const wrong = Object.keys(fields).filter((k) => !validate(k));
        if (wrong.length) {
            fields[wrong[0]].focus();
            status.textContent = wrong.length === 1 ? 'One field needs another look.' : `${wrong.length} fields need another look.`;
            return;
        }
        const wait = limited();
        if (wait) { status.textContent = wait; return; }

        const name = fields.name.value.trim(), topic = form.elements.topic.value;
        form.elements._subject.value = `New message from ${name}${topic ? ` · ${topic}` : ''} (syedraihanali.me)`;
        button.setAttribute('aria-busy', 'true');
        label.textContent = 'Sending…';
        try {
            const res = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
            if (res.ok) {
                store.set(KEY, [...recent(), Date.now()]);
                try { window.gtag?.('event', 'generate_lead', { method: 'contact_form', topic: topic || 'none' }); } catch { /* analytics blocked */ }
                finish(name);
            } else {
                const json = await res.json().catch(() => ({}));
                status.textContent = json.errors?.length
                    ? json.errors.map((x) => x.message).join(' ')
                    : `Your message couldn't be sent (error ${res.status}). Please try again, or email me directly.`;
            }
        } catch {
            status.textContent = 'Your message couldn\'t be sent. Please check your connection and try again, or email me directly.';
        } finally {
            button.removeAttribute('aria-busy');
            label.textContent = 'Send message';
        }
    });

    $('[data-again]', done).addEventListener('click', () => {
        done.hidden = true;
        form.hidden = false;
        fields.name.focus();
    });
}
