import test from 'node:test';
import assert from 'node:assert/strict';
import { MOBILE_BRANDS } from '../data/brands';
import {
  buildPurchaseLink,
  computeCartTotals,
  computeConfiguredPrices,
  formatMoney,
  parsePurchaseLink,
} from './pricing';
import { CartItem } from '../types/store';

test('computeConfiguredPrices calculates 1st-hand vs 2nd-hand pricing across storage and grades', () => {
  const apple = MOBILE_BRANDS[0];
  const iphone15 = apple.models[0]; // 256GB: ₹1,00,999 -> ₹62,999

  const baseMint = computeConfiguredPrices(iphone15, '256GB', 'A+');
  assert.equal(baseMint.firstHandPrice, 100999);
  assert.equal(baseMint.secondHandPrice, 62999);
  assert.equal(baseMint.savingsAmount, 38000);
  assert.equal(baseMint.savingsPercent, 38);

  const upgradedGood = computeConfiguredPrices(iphone15, '512GB', 'B+');
  assert.equal(upgradedGood.firstHandPrice, 117999);
  assert.equal(upgradedGood.secondHandPrice, Math.round((62999 + 9000) * 0.84));
  assert.ok(upgradedGood.secondHandPrice < upgradedGood.firstHandPrice);
  assert.ok(upgradedGood.savingsPercent >= 45);
});

test('computeCartTotals applies 5% multi-device bundle discount for 2+ units and computes total savings vs new', () => {
  const model1 = MOBILE_BRANDS[0].models[0];
  const model2 = MOBILE_BRANDS[1].models[0];

  const singleItem: CartItem[] = [
    {
      key: `${model1.id}::256GB::A+`,
      brandId: 'apple',
      brandName: 'APPLE',
      model: model1,
      storageCapacity: '256GB',
      gradeId: 'A+',
      firstHandPrice: 100999,
      secondHandPrice: 62999,
      quantity: 1,
    },
  ];
  const singleTotals = computeCartTotals(singleItem);
  assert.equal(singleTotals.bundleDiscount, 0);
  assert.equal(singleTotals.finalTotal, 62999);
  assert.equal(singleTotals.totalSavingsVsNew, 38000);

  const twoItems: CartItem[] = [
    ...singleItem,
    {
      key: `${model2.id}::256GB::A+`,
      brandId: 'samsung',
      brandName: 'SAMSUNG',
      model: model2,
      storageCapacity: '256GB',
      gradeId: 'A+',
      firstHandPrice: 108999,
      secondHandPrice: 65999,
      quantity: 1,
    },
  ];
  const bundleTotals = computeCartTotals(twoItems);
  assert.equal(bundleTotals.itemCount, 2);
  assert.equal(bundleTotals.firstHandTotal, 209998);
  assert.equal(bundleTotals.secondHandSubtotal, 128998);
  assert.equal(bundleTotals.bundleDiscount, 6449.9);
  assert.equal(bundleTotals.finalTotal, 122548.1);
  assert.equal(bundleTotals.totalSavingsVsNew, 87449.9);
});

test('formatMoney omits decimals for whole rupees and preserves paise otherwise', () => {
  assert.equal(formatMoney(62999), '₹62,999');
  assert.equal(formatMoney(100999), '₹1,00,999');
  assert.equal(formatMoney(1461.1), '₹1,461.10');
});

test('purchase deep-link round-trips cleanly', () => {
  const url = buildPurchaseLink(
    'https://redial.store',
    'apple',
    'iphone-15-pro-max',
    '512GB',
    'A+'
  );
  const query = url.slice(url.indexOf('?'));
  const parsed = parsePurchaseLink(query);
  assert.deepEqual(parsed, {
    brandId: 'apple',
    modelId: 'iphone-15-pro-max',
    storageCapacity: '512GB',
    gradeId: 'A+',
  });

  assert.equal(parsePurchaseLink('?brand=unknown'), null);
});
