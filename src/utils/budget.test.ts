import test from 'node:test';
import assert from 'node:assert/strict';
import { MOBILE_BRANDS } from '../data/brands.ts';
import { recommendByBudget } from './budget.ts';
import { getPhoneGallery, isSafeImageUrl, sanitizeGalleryImages } from './gallery.ts';
import { updateMobileFull } from './adminStore.ts';

test('recommendByBudget separates strictly within-budget and above-budget stretch recommendations', () => {
  const result = recommendByBudget(MOBILE_BRANDS, {
    budget: 42000,
    stretchAmount: 22000,
    priority: 'balanced',
  });

  assert.ok(result.withinBudget.length > 0, 'Expected within-budget recommendations');
  assert.ok(result.aboveBudget.length > 0, 'Expected above-budget stretch recommendations');

  for (const item of result.withinBudget) {
    assert.ok(
      item.model.secondHandPrice <= 42000,
      `Expected ${item.model.name} (₹${item.model.secondHandPrice}) <= ₹42,000`
    );
    assert.equal(item.overBy, 0);
  }

  for (const item of result.aboveBudget) {
    assert.ok(
      item.model.secondHandPrice > 42000,
      `Expected stretch upgrade ${item.model.name} (₹${item.model.secondHandPrice}) > ₹42,000`
    );
    assert.ok(item.overBy > 0);
    assert.ok(item.highlightNote.includes('stretch'));
  }
});

test('isSafeImageUrl allows studio assets, https URLs, and base64 raster images while blocking unsafe schemes', () => {
  assert.equal(isSafeImageUrl('/src/assets/images/phone_apple_titanium_1796014472620.jpg'), true);
  assert.equal(isSafeImageUrl('https://images.example.com/phone.webp'), true);
  assert.equal(isSafeImageUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);

  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeImageUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeImageUrl('http://insecure.example.com/pic.jpg'), false);
  assert.equal(isSafeImageUrl('/etc/passwd'), false);
});

test('getPhoneGallery always supplies 2-3 verification images and honors custom admin galleries', () => {
  const sample = MOBILE_BRANDS[0].models[0];
  const defaultGallery = getPhoneGallery(sample);
  assert.equal(defaultGallery.length, 3);
  assert.ok(defaultGallery.every((img) => isSafeImageUrl(img.url)));

  const updatedBrands = updateMobileFull(MOBILE_BRANDS, sample.id, {
    firstHandPrice: 1199,
    secondHandPrice: 725,
    inStockCount: 8,
    name: 'iPhone 15 Pro Max Certified',
    galleryImages: [
      { url: '/src/assets/images/phone_apple_titanium_1796014472620.jpg', label: 'Front Finish' },
      { url: '/src/assets/images/phone_camera_flagship_1796014477096.jpg', label: 'Rear Lenses' },
      { url: 'javascript:alert(1)', label: 'Bad Injection' },
    ],
  });

  const editedModel = updatedBrands[0].models.find((m) => m.id === sample.id)!;
  assert.equal(editedModel.name, 'iPhone 15 Pro Max Certified');
  assert.equal(editedModel.secondHandPrice, 725);
  assert.equal(editedModel.galleryImages?.length, 2);
  assert.equal(
    sanitizeGalleryImages([{ url: 'javascript:alert(1)', label: 'XSS' }], sample.imageUrl),
    undefined
  );
});
