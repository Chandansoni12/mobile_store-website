import type { VisitorLead, VisitorTriggerSource } from '../types/store.ts';

/**
 * Strips non-digit characters (preserving leading + if present via separate raw phone)
 * so duplicate check-ins from the same phone number match reliably.
 */
export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

/**
 * Validates customer name and mobile number for visitor check-in.
 */
export function validateVisitorInput(
  name: string,
  phone: string
): { valid: boolean; error?: string; cleanName: string; cleanPhone: string; digits: string } {
  const cleanName = name.trim().replace(/\s+/g, ' ').slice(0, 100);
  const cleanPhone = phone.trim().slice(0, 40);
  const digits = normalizePhoneDigits(cleanPhone);

  if (cleanName.length < 2) {
    return {
      valid: false,
      error: 'Please enter your name (at least 2 characters).',
      cleanName,
      cleanPhone,
      digits,
    };
  }

  if (digits.length < 7 || digits.length > 15) {
    return {
      valid: false,
      error: 'Please enter a valid mobile number (7 to 15 digits).',
      cleanName,
      cleanPhone,
      digits,
    };
  }

  return { valid: true, cleanName, cleanPhone, digits };
}

export interface UpsertVisitorPayload {
  visitorId?: string;
  name: string;
  phone: string;
  source?: VisitorTriggerSource;
  action?: string;
  deviceSummary?: string;
  isOrder?: boolean;
  timestampLabel?: string;
}

/**
 * Inserts or updates a VisitorLead in the authoritative server list (most recent first).
 */
export function upsertVisitorLead(
  visitors: VisitorLead[],
  payload: UpsertVisitorPayload
): { visitors: VisitorLead[]; lead: VisitorLead } {
  const cleanName = payload.name.trim().replace(/\s+/g, ' ').slice(0, 100);
  const cleanPhone = payload.phone.trim().slice(0, 40);
  const normalizedPhone = normalizePhoneDigits(cleanPhone);
  const nowLabel =
    payload.timestampLabel ??
    new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date());

  const source: VisitorTriggerSource = payload.source ?? 'first-visit';
  const lastAction = (payload.action ?? 'Opened REDIAL storefront').trim().slice(0, 160);
  const deviceSummary = (payload.deviceSummary ?? 'Web Browser').trim().slice(0, 120);

  const existingIdx = visitors.findIndex(
    (v) =>
      (payload.visitorId && v.id === payload.visitorId) ||
      (normalizedPhone.length >= 7 && v.normalizedPhone === normalizedPhone)
  );

  if (existingIdx >= 0) {
    const prev = visitors[existingIdx];
    const nextSource: VisitorTriggerSource =
      payload.isOrder || source === 'order' || prev.source === 'order'
        ? 'order'
        : source === 'interaction'
        ? 'interaction'
        : prev.source;

    const updated: VisitorLead = {
      ...prev,
      name: cleanName.length >= 2 ? cleanName : prev.name,
      phone: cleanPhone.length >= 7 ? cleanPhone : prev.phone,
      normalizedPhone: normalizedPhone.length >= 7 ? normalizedPhone : prev.normalizedPhone,
      source: nextSource,
      lastSeenAt: nowLabel,
      lastAction,
      deviceSummary: deviceSummary || prev.deviceSummary,
      interactionsCount: prev.interactionsCount + 1,
      orderCount: prev.orderCount + (payload.isOrder ? 1 : 0),
    };
    const rest = visitors.filter((_, idx) => idx !== existingIdx);
    return { visitors: [updated, ...rest], lead: updated };
  }

  const lead: VisitorLead = {
    id:
      payload.visitorId && payload.visitorId.trim().length >= 4
        ? payload.visitorId.trim().slice(0, 64)
        : `vis-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    phone: cleanPhone,
    normalizedPhone,
    source,
    firstSeenAt: nowLabel,
    lastSeenAt: nowLabel,
    lastAction,
    deviceSummary,
    interactionsCount: 1,
    orderCount: payload.isOrder ? 1 : 0,
  };

  return { visitors: [lead, ...visitors], lead };
}
