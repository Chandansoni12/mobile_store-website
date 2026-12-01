import test from 'node:test';
import assert from 'node:assert/strict';
import { MOBILE_BRANDS, STUDIO_IMAGES } from '../data/brands';
import {
  addMobileToBrands,
  filterAndSortCatalog,
  removeMobileFromBrands,
  updateMobilePricing,
  updateOrderStatus,
} from './adminStore';
import { OrderConfirmation } from '../types/store';

test('every brand starts with 5 certified second-hand mobiles (45 total)', () => {
  assert.equal(MOBILE_BRANDS.length, 9);
  const total = MOBILE_BRANDS.reduce((sum, b) => sum + b.models.length, 0);
  assert.equal(total, 45);
  for (const brand of MOBILE_BRANDS) {
    assert.ok(brand.models.length >= 5, `${brand.name} should have at least 5 models`);
  }
});

test('filterAndSortCatalog filters by brand, category, query, and sorts properly', () => {
  const appleOnly = filterAndSortCatalog(MOBILE_BRANDS, {
    brandId: 'apple',
    category: 'all',
    query: '',
    sortBy: 'price-asc',
  });
  assert.equal(appleOnly.length, 5);
  assert.ok(appleOnly[0].model.secondHandPrice <= appleOnly[4].model.secondHandPrice);

  const foldables = filterAndSortCatalog(MOBILE_BRANDS, {
    brandId: 'all',
    category: 'Foldable',
    query: '',
    sortBy: 'savings',
  });
  assert.ok(foldables.length >= 4);
  assert.ok(foldables.every((f) => f.model.category === 'Foldable'));

  const searched = filterAndSortCatalog(MOBILE_BRANDS, {
    brandId: 'all',
    category: 'all',
    query: 'xperia pro',
    sortBy: 'newest',
  });
  assert.equal(searched.length, 1);
  assert.equal(searched[0].model.id, 'xperia-pro-i');
});

test('admin can add a mobile, update its 1st/2nd-hand pricing, and remove it', () => {
  const { brands: withAdded, created } = addMobileToBrands(MOBILE_BRANDS, {
    brandId: 'apple',
    name: 'iPhone 16 Pro',
    category: 'Flagship',
    releaseYear: 2024,
    firstHandPrice: 92999,
    secondHandPrice: 69999,
    baseStorage: '256GB',
    inStockCount: 4,
    display: '6.3" Super Retina XDR 120Hz',
    processor: 'Apple A18 Pro',
    camera: '48MP Fusion + 5x Telephoto',
    batteryHealth: '99%',
    colorFinish: 'Desert Titanium',
    imageUrl: STUDIO_IMAGES.appleTitanium,
  });

  const appleAfterAdd = withAdded.find((b) => b.id === 'apple')!;
  assert.equal(appleAfterAdd.models.length, 6);
  assert.equal(appleAfterAdd.models[0].name, 'iPhone 16 Pro');

  const updatedBrands = updateMobilePricing(withAdded, created.id, {
    firstHandPrice: 95999,
    secondHandPrice: 66999,
    inStockCount: 7,
  });
  const edited = updatedBrands.find((b) => b.id === 'apple')!.models[0];
  assert.equal(edited.firstHandPrice, 95999);
  assert.equal(edited.secondHandPrice, 66999);
  assert.equal(edited.inStockCount, 7);

  const removedRes = removeMobileFromBrands(updatedBrands, 'apple', created.id);
  assert.equal(removedRes.removed, true);
  assert.equal(removedRes.brands.find((b) => b.id === 'apple')!.models.length, 5);
});

test('updateOrderStatus transitions customer order cleanly', () => {
  const sampleOrders: OrderConfirmation[] = [
    {
      orderNumber: 'RD-2041',
      createdAt: 'Nov 30, 2026',
      status: 'Confirmed',
      items: [],
      firstHandTotal: 1199,
      secondHandSubtotal: 749,
      bundleDiscount: 0,
      finalTotal: 749,
      totalSavings: 450,
      customer: {
        fullName: 'Maya Lin',
        email: 'maya@example.com',
        phone: '+1 555 210 9981',
        address: '88 Crosby St',
        city: 'New York',
        postalCode: '10012',
        paymentMethod: 'card',
      },
    },
  ];

  const shipped = updateOrderStatus(sampleOrders, 'RD-2041', 'Shipped');
  assert.equal(shipped[0].status, 'Shipped');
});
