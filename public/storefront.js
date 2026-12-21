import { recipes, profiles, measureCoffee, chooseRoast, nextQuantity } from './coffee.js';

// The shop remains usable as ordinary POST forms without these enhancements.
(() => {
    'use strict';
    const find = (selector, root = document) => root.querySelector(selector);
    const all = (selector, root = document) => [...root.querySelectorAll(selector)];
    const cards = all('.coffee');
    const nameOf = card => find('h3', card).textContent;
    const shelf = find('.shelf');
    const toast = find('#toast');
    let timer;

    function notify(message, cartLink = false) {
        clearTimeout(timer);
        find('span', toast).textContent = message;
        find('a', toast).hidden = !cartLink;
        toast.hidden = false;
        timer = setTimeout(() => { toast.hidden = true; }, 3400);
    }

    const motion = matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)');
    function follow(area, properties) {
        let frame = 0;
        function reset() {
            cancelAnimationFrame(frame);
            for (const prop of Object.keys(properties(0, 0))) area.style.removeProperty(prop);
        }
        area.addEventListener('pointermove', event => {
            if (!motion.matches || event.pointerType === 'touch') return;
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                const b = area.getBoundingClientRect();
                const values = properties((event.clientX - b.left) / b.width - .5,
                    (event.clientY - b.top) / b.height - .5);
                for (const [key, value] of Object.entries(values)) area.style.setProperty(key, value);
            });
        });
        area.addEventListener('pointerleave', reset);
        area.addEventListener('pointercancel', reset);
        motion.addEventListener('change', reset);
    }
    follow(find('.landscape'), (x, y) => ({ '--mx': x * 28 + 'px', '--my': y * 10 + 'px' }));

    const saved = find('#saved');
    const available = find('#available');
    const sort = find('#sort');
    const empty = find('.empty-shelf');
    const storageKey = 'dresden-bean-shop:roasts';
    function readSaved() {
        try {
            const ids = JSON.parse(localStorage.getItem(storageKey));
            if (Array.isArray(ids)) return new Set(ids);
        } catch { /* Storage can be disabled or cleared by the browser. */ }
        return new Set();
    }
    let favorites = readSaved();
    function filter() {
        const onlySaved = saved.getAttribute('aria-pressed') === 'true';
        let count = 0;
        for (const card of cards) {
            const favorite = favorites.has(card.dataset.id);
            if (favorite) count++;
            find('.save', card).setAttribute('aria-pressed', String(favorite));
            card.hidden = (onlySaved && !favorite) || (available.checked && +card.dataset.stock < 1);
        }
        find('span', saved).textContent = count ? '(' + count + ')' : '';
        empty.hidden = cards.some(card => !card.hidden);
        find('p', empty).textContent = onlySaved && !count
            ? 'Noch keine Favoriten. Merke dir eine Röstung mit dem Herz.'
            : 'Keine passende Röstung auf Lager.';
    }
    saved.onclick = () => {
        saved.setAttribute('aria-pressed', String(saved.getAttribute('aria-pressed') !== 'true'));
        filter();
    };
    available.onchange = filter;
    find('button', empty).onclick = () => {
        saved.setAttribute('aria-pressed', 'false');
        available.checked = false;
        filter();
        saved.focus();
    };
    sort.onchange = () => {
        const order = [...cards];
        if (sort.value === 'name') order.sort((a,b) => nameOf(a).localeCompare(nameOf(b), 'de'));
        if (['low', 'high'].includes(sort.value)) {
            const direction = sort.value === 'low' ? 1 : -1;
            order.sort((a,b) => direction * (a.dataset.price - b.dataset.price));
        }
        shelf.append(...order);
    };
    for (const card of cards) {
        const heart = find('.save', card);
        heart.hidden = false;
        heart.onclick = () => {
            const id = card.dataset.id;
            const remove = favorites.has(id);
            if (remove) favorites.delete(id);
            else favorites.add(id);
            let msg = nameOf(card) + (remove ? ' aus Favoriten entfernt.' : ' gemerkt.');
            try {
                localStorage.setItem(storageKey, JSON.stringify([...favorites]));
            } catch { msg += ' Nur für diesen Besuch.'; }
            filter();
            if (card.hidden) saved.focus();
            notify(msg);
        };
        follow(find('.poster', card), (x,y) => ({
            '--light-x': 50 + x * 100 + '%', '--light-y': 50 + y * 100 + '%',
            '--rx': -y * 22 + 'deg', '--ry': x * 32 + 'deg',
        }));
    }
    addEventListener('storage', e => {
        if (e.key === storageKey || e.key === null) {
            favorites = readSaved();
            filter();
        }
    });
    filter();
    find('.shelf-tools').hidden = false;

    if (!window.HTMLDialogElement || !HTMLDialogElement.prototype.showModal) return;
    const guide = find('#guide');
    const basket = find('#basket');
    const navCart = find('.shop-nav [href="/#cart"]');
    const openCart = () => {
        if (guide.open) guide.close();
        toast.hidden = true;
        if (!basket.open) basket.showModal();
    };
    for (const dialog of [guide, basket]) {
        dialog.addEventListener('click', event => {
            if (event.target.closest('.dismiss')) dialog.close();
            if (event.target !== dialog) return;
            const b = dialog.getBoundingClientRect();
            if (event.clientX < b.left || event.clientX > b.right ||
                event.clientY < b.top || event.clientY > b.bottom) dialog.close();
        });
    }
    document.addEventListener('click', event => {
        if (!event.target.closest('a[href="/#cart"]') || event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        openCart();
    });
    const cart = find('#cart');
    find('.cart-body', basket).append(cart);
    if (location.hash === '#cart') {
        openCart();
        history.replaceState(null, '', location.pathname + location.search);
    }
    function element(tag, label, cls) {
        const node = document.createElement(tag);
        node.textContent = label;
        if (cls) node.className = cls;
        return node;
    }
    function button(text, action, cls) {
        const btn = element('button', text, cls);
        btn.type = 'button';
        btn.onclick = action;
        return btn;
    }

    // Keep PHP's session and stock checks authoritative. Read totals and fresh
    // controls from the same POST/redirect/GET response as a non-JS browser.
    let pending = false;
    const message = find('.message', basket);
    function wireCart() {
        navCart.textContent = 'Warenkorb (' + cart.dataset.count + ')';
        for (const card of cards) {
            const purchase = find('.purchase', card);
            const quantity = +purchase.dataset.quantity;
            const form = find('.buy', purchase);
            if (form) {
                form.onsubmit = event => {
                    event.preventDefault();
                    change(card, form, 1);
                };
                form.hidden = quantity > 0;
                form.elements.quantity.hidden = true;
            }
            if (!quantity) continue;
            purchase.append(button('Im Warenkorb (' + quantity + ')', openCart, 'outline'));
            const row = find('li[data-id="' + card.dataset.id + '"]', cart);
            if (!row) continue;
            const remove = find('form', row);
            remove.onsubmit = event => {
                event.preventDefault();
                change(card, remove, 0);
            };
            const max = form ? +form.elements.quantity.max : 0;
            const adjust = element('div', '', 'stepper');
            for (const delta of [-1, 1]) {
                const next = nextQuantity(quantity, delta, max);
                const btn = button(delta < 0 ? '−' : '+', () => change(card, remove, next));
                btn.disabled = next === null;
                btn.dataset.step = String(delta);
                btn.setAttribute('aria-label', nameOf(card) + ': ' + (delta < 0 ? 'weniger' : 'mehr'));
                if (delta > 0) adjust.append(element('span', quantity));
                adjust.append(btn);
            }
            remove.before(adjust);
            if (quantity > max) {
                row.append(element('p', 'Nur noch ' + max + ' verfügbar. Bitte Menge anpassen.', 'shortage'));
            }
        }
        const checkout = find('.checkout button', cart);
        if (checkout) checkout.disabled = Boolean(find('.shortage', cart));
    }
    wireCart();
    async function change(card, form, quantity) {
        if (pending) return;
        const step = document.activeElement?.dataset.step;
        const data = new FormData(form);
        data.set('quantity', String(quantity));
        pending = true;
        message.textContent = '';
        document.body.setAttribute('aria-busy', 'true');
        try {
            const response = await fetch('/', { method: 'POST', body: data, mode: 'same-origin' });
            if (!response.ok) throw new Error();
            const page = new DOMParser().parseFromString(await response.text(), 'text/html');
            const updated = find('#cart', page);
            const refreshed = cards.map(c => find('.coffee[data-id="' + c.dataset.id + '"]', page));
            if (!updated || refreshed.some(c => !c)) throw new Error();
            cart.replaceChildren(...updated.childNodes);
            cart.dataset.count = updated.dataset.count;
            cards.forEach((c, i) => {
                c.dataset.stock = refreshed[i].dataset.stock;
                c.dataset.price = refreshed[i].dataset.price;
                find('.coffee-copy', c).replaceWith(find('.coffee-copy', refreshed[i]));
            });
            find('#feedback').replaceChildren();
            filter();
            wireCart();

            const problem = find('.warning', page)?.textContent;
            const result = problem || nameOf(card) + (quantity ? ' im Warenkorb.' : ' entfernt.');
            if (guide.open) {
                if (problem) showDetails(card, problem);
                else openCart();
            }
            if (basket.open) {
                message.textContent = result;
                const row = find('li[data-id="' + card.dataset.id + '"]', cart);
                const control = row && (find('[data-step="' + step + '"]:enabled', row) || find('button:enabled', row));
                (control || find('.dismiss', basket)).focus({ preventScroll: true });
            } else if (!guide.open) {
                notify(result, !problem);
                find('.purchase > button, .buy:not([hidden]) button', card)?.focus({ preventScroll: true });
            }
        } catch {
            const error = 'Warenkorb nicht bestätigt. Bitte Seite neu laden und Menge prüfen.';
            if (basket.open) message.textContent = error;
            else if (guide.open) showDetails(card, error);
            else notify(error);
        } finally {
            pending = false;
            document.body.removeAttribute('aria-busy');
        }
    }
    cart.addEventListener('submit', event => {
        if (pending) event.preventDefault();
    });

    const guideBody = find('.guide-body');
    function panel(title, caption) {
        const heading = element('h2', title);
        heading.id = 'guide-title';
        heading.tabIndex = -1;
        guideBody.replaceChildren(element('p', caption, 'eyebrow'), heading);
        if (!guide.open) guide.showModal();
        guide.scrollTop = 0;
        heading.focus({preventScroll: true});
    }
    function showDetails(card, warning = '', method = '', reason = '') {
        const key = card.dataset.key;
        panel(nameOf(card), reason ? 'Deine Empfehlung' : 'Röstprofil');
        if (reason) guideBody.append(element('p', reason));
        const sample = element('div', '', 'sample ' + key);
        const info = element('div', '', 'about');
        const flavor = find('.tasting', card).textContent;
        const level = find('.meta span', card).textContent;
        info.append(element('strong', flavor), element('span', level + ' · 250 g'),
            element('span', find('.price', card).textContent + ' · ' + find('.stock', card).textContent));
        sample.append(find('.pack', card).cloneNode(true), info);
        guideBody.append(sample);

        const brew = element('section', '', 'recipe');
        const select = element('select', '');
        select.setAttribute('aria-label', 'Zubereitung');
        for (const [id, { label }] of Object.entries(recipes)) select.add(new Option(label, id));
        select.value = method || profiles[key]?.method || 'filter';
        const output = element('output', '');
        const cups = element('input', '');
        cups.type = 'range';
        cups.min = 1;
        cups.max = 6;
        cups.value = 1;
        cups.setAttribute('aria-label', 'Anzahl der Tassen');
        const steps = element('p', '', 'muted');
        function measure() {
            const { size, amounts, hint } = measureCoffee(select.value, Number(cups.value));
            cups.setAttribute('aria-valuetext', size);
            output.textContent = size + ' · ' + amounts;
            steps.textContent = hint;
        }
        select.onchange = cups.oninput = measure;
        measure();
        brew.append(element('h3', 'Brührezept'), select, output, cups, steps);
        guideBody.append(brew);
        if (warning) guideBody.append(element('p', warning, 'shortage'));
        const actions = element('div', '', 'guide-actions');
        const form = find('.buy', card);
        actions.append(button(reason ? 'Neu starten' : 'Kaffeefinder', finder, 'outline'));
        if (find('.purchase', card).dataset.quantity !== '0') {
            actions.append(button('Zum Warenkorb', openCart));
        } else if (form) {
            actions.append(button('In den Warenkorb', () => change(card, form, 1)));
        }
        guideBody.append(actions);
    }

    function finder() {
        const products = cards.map(card => card.dataset);
        if (!chooseRoast(products)) {
            panel('Gerade vergriffen', 'Kaffeefinder');
            guideBody.append(element('p', 'Für die verfügbaren Röstungen gibt es gerade keine Empfehlung.'),
                button('Zurück zum Shop', () => guide.close(), 'outline'));
            return;
        }
        panel('Wie trinkst du deinen Kaffee?', 'Kaffeefinder · 1 von 2');
        for (const [id, { label }] of Object.entries(recipes)) {
            guideBody.append(button(label, () => taste(id), 'choice'));
        }
        function taste(method) {
            panel('Was schmeckt dir am besten?', 'Kaffeefinder · 2 von 2');
            for (const [key, { flavor }] of Object.entries(profiles)) {
                guideBody.append(button(flavor, () => recommend(key), 'choice'));
            }
            guideBody.append(button('Überrasch mich', () => recommend(null), 'choice'),
                button('Zurück', finder, 'outline'));
            function recommend(key) {
                const match = chooseRoast(products, method, key);
                if (!match) return finder();
                const pick = cards.find(card => card.dataset.id === match.id);
                const byMethod = profiles[match.key].method === method;
                const note = match.key === key ? 'Passend zu deiner Geschmackswahl: ' + find('.tasting', pick).textContent + '.'
                    : (key ? 'Dein Wunschprofil ist vergriffen. ' : '') +
                        (byMethod ? 'Diese Röstung passt gut zu deiner Zubereitung.' : 'Probier diese verfügbare Alternative.');
                showDetails(pick, '', method, note);
            }
        }
    }
    const start = find('[data-finder]');
    if (cards.some(card => profiles[card.dataset.key])) {
        start.hidden = false;
        start.onclick = finder;
    }
    for (const card of cards) {
        const details = find('.inspect', card);
        details.hidden = false;
        details.onclick = () => showDetails(card);
    }
})();
