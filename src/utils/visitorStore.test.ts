import test from 'node:test';
import assert from 'node:assert/strict';
import { upsertVisitorLead, validateVisitorInput } from './visitorStore.ts';

test('validateVisitorInput validates name and phone number length', () => {
  const badName = validateVisitorInput('A', '9876543210');
  assert.equal(badName.valid, false);

  const badPhone = validateVisitorInput('Rohan', '12345');
  assert.equal(badPhone.valid, false);

  const ok = validateVisitorInput('  Rohan   Verma ', '+91 98765-43210');
  assert.equal(ok.valid, true);
  assert.equal(ok.cleanName, 'Rohan Verma');
  assert.equal(ok.digits, '919876543210');
});

test('upsertVisitorLead creates, deduplicates by phone/id, and increments orders', () => {
  const first = upsertVisitorLead([], {
    visitorId: 'vis-1',
    name: 'Aarav Patel',
    phone: '+91 98201 11223',
    source: 'first-visit',
    action: 'Entered storefront on mobile',
    deviceSummary: 'Android · Chrome',
  });
  assert.equal(first.visitors.length, 1);
  assert.equal(first.lead.interactionsCount, 1);
  assert.equal(first.lead.orderCount, 0);

  const second = upsertVisitorLead(first.visitors, {
    visitorId: 'vis-1',
    name: 'Aarav Patel',
    phone: '919820111223',
    source: 'order',
    action: 'Placed order RD-3001',
    isOrder: true,
  });
  assert.equal(second.visitors.length, 1);
  assert.equal(second.lead.interactionsCount, 2);
  assert.equal(second.lead.orderCount, 1);
  assert.equal(second.lead.source, 'order');
});
