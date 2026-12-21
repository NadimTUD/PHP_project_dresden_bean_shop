import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseRoast, measureCoffee, nextQuantity } from '../public/coffee.js';

const products = [
    { key: 'elbe', stock: '0' },
    { key: 'plauen', stock: '9' },
    { key: 'neustadt', stock: '1' },
];

test('Taste takes priority, with the selected brewing method as fallback', () => {
    assert.equal(chooseRoast(products, 'filter', 'plauen').key, 'plauen');
    assert.equal(chooseRoast(products, 'filter', 'elbe').key, 'neustadt');
    assert.equal(chooseRoast(products, 'filter', null).key, 'neustadt');
    assert.equal(chooseRoast(products, 'espresso', 'elbe').key, 'plauen');
});

test('An empty shelf, an unknown blend or zero stock cannot produce a match', () => {
    assert.equal(chooseRoast([], 'filter', null), undefined);
    assert.equal(chooseRoast([products[0], { key: 'house', stock: '3' }], 'espresso', 'elbe'), undefined);
});

test('The brew calculator distinguishes espresso output from water input', () => {
    assert.equal(measureCoffee('espresso', 1).size, '1 Tasse');
    assert.equal(measureCoffee('espresso', 2).amounts, '36 g Kaffee · 72 g Espresso');
    assert.equal(measureCoffee('filter', 3).amounts, '45 g Kaffee · 750 ml Wasser');
    assert.equal(measureCoffee('press', 6).amounts, '96 g Kaffee · 1500 ml Wasser');
    assert.equal(measureCoffee('press', 6).size, '6 Tassen');
});

test('Quantity steps stop at the current stock and permit removal', () => {
    assert.equal(nextQuantity(1, 1, 2), 2);
    assert.equal(nextQuantity(2, 1, 2), null);
    assert.equal(nextQuantity(2, -1, 2), 1);
    assert.equal(nextQuantity(1, -1, 2), 0);
    assert.equal(nextQuantity(8, -1, 3), 3);
    assert.equal(nextQuantity(8, -1, 0), 0);
    assert.equal(nextQuantity(8, 1, 0), null);
});
