// Brewing suggestions per cup; prices and stock always come from the server.
export const recipes = {
    espresso: {
        label: 'Siebträger', grams: 18, liquid: 36, unit: 'g Espresso',
        hint: 'Fein mahlen und pro Tasse in etwa 25–30 Sekunden beziehen.',
    },
    filter: {
        label: 'Handfilter', grams: 15, liquid: 250, unit: 'ml Wasser',
        hint: 'Mittelfein mahlen, 30 Sekunden vorquellen lassen und langsam aufgießen.',
    },
    press: {
        label: 'French Press', grams: 16, liquid: 250, unit: 'ml Wasser',
        hint: 'Grob mahlen, vier Minuten ziehen lassen und langsam herunterdrücken.',
    },
};

export const profiles = {
    elbe: { method: 'espresso', flavor: 'Kräftig und schokoladig' },
    neustadt: { method: 'filter', flavor: 'Fruchtig und frisch' },
    plauen: { method: 'press', flavor: 'Mild und nussig' },
};

export function measureCoffee(method, count) {
    const { grams, liquid, unit, hint } = recipes[method];
    const size = count === 1 ? '1 Tasse' : count + ' Tassen';
    const amounts = grams * count + ' g Kaffee · ' + liquid * count + ' ' + unit;
    return { size, amounts, hint };
}

// Favor taste, then the brewing method. Never recommend a sold-out roast.
export function chooseRoast(products, method, taste) {
    const available = products.filter(p => profiles[p.key] && Number(p.stock) > 0);
    return available.find(p => p.key === taste)
        ?? available.find(p => profiles[p.key].method === method)
        ?? available[0];
}

// When stock drops, a single minus click should restore a valid quantity.
export function nextQuantity(quantity, step, max) {
    if (step < 0) return Math.max(0, Math.min(quantity - 1, max));
    return quantity < max ? quantity + 1 : null;
}
