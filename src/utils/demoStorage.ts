import { INITIAL_SEED_ORDERS, MOBILE_BRANDS } from '../data/brands';
import type { AdminAlert, OrderConfirmation, VisitorLead } from '../types/store';
import { upsertVisitorLead } from './visitorStore';

const DEMO_VISITORS_KEY = 'redial_demo_visitors_v1';
const DEMO_ORDERS_KEY = 'redial_demo_orders_v1';
const DEMO_ALERTS_KEY = 'redial_demo_alerts_v1';
const DEMO_ALERT_PHONE_KEY = 'redial_demo_admin_phone_v1';

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore private mode / quota errors
  }
}

export function getDemoVisitors(): VisitorLead[] {
  return readJson<VisitorLead[]>(DEMO_VISITORS_KEY, []);
}

export function saveDemoVisitors(visitors: VisitorLead[]): void {
  writeJson(DEMO_VISITORS_KEY, visitors);
}

export function getDemoAlerts(): AdminAlert[] {
  return readJson<AdminAlert[]>(DEMO_ALERTS_KEY, []);
}

export function saveDemoAlerts(alerts: AdminAlert[]): void {
  writeJson(DEMO_ALERTS_KEY, alerts);
}

export function getDemoAdminPhone(): string {
  if (typeof window === 'undefined') return '';
  return window.localStorage.getItem(DEMO_ALERT_PHONE_KEY) ?? '';
}

export function saveDemoAdminPhone(phone: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEMO_ALERT_PHONE_KEY, phone);
  } catch {
    // Ignore
  }
}

export function getDemoOrders(): OrderConfirmation[] {
  return readJson<OrderConfirmation[]>(DEMO_ORDERS_KEY, structuredClone(INITIAL_SEED_ORDERS));
}

export function saveDemoOrders(orders: OrderConfirmation[]): void {
  writeJson(DEMO_ORDERS_KEY, orders);
}

export function recordDemoVisitor(input: {
  visitorId?: string;
  name: string;
  phone: string;
  source?: 'first-visit' | 'interaction' | 'order';
  action?: string;
  isOrder?: boolean;
}): VisitorLead {
  const existing = getDemoVisitors();
  const isNew = !existing.some(
    (v) =>
      (input.visitorId && v.id === input.visitorId) ||
      v.normalizedPhone === input.phone.replace(/\D/g, '')
  );
  const res = upsertVisitorLead(existing, {
    visitorId: input.visitorId,
    name: input.name,
    phone: input.phone,
    source: input.source ?? 'first-visit',
    action: input.action ?? 'Opened REDIAL storefront',
    deviceSummary: typeof navigator !== 'undefined' && /Mobi|Android|iPhone/i.test(navigator.userAgent)
      ? 'Mobile Browser'
      : 'Desktop Browser',
    isOrder: input.isOrder,
  });
  saveDemoVisitors(res.visitors);

  if (isNew) {
    const adminPhone = getDemoAdminPhone();
    const alerts = getDemoAlerts();
    const alert: AdminAlert = {
      id: `al-${Date.now().toString(36)}`,
      visitorId: res.lead.id,
      visitorName: res.lead.name,
      visitorPhone: res.lead.phone,
      adminPhone,
      channel: 'portal',
      status: 'queued',
      message: `REDIAL New Login: ${res.lead.name} (${res.lead.phone}) entered on ${res.lead.deviceSummary}.`,
      createdAt: res.lead.firstSeenAt,
      read: false,
    };
    saveDemoAlerts([alert, ...alerts].slice(0, 100));
  }

  return res.lead;
}

export function resetDemoData(): {
  brands: typeof MOBILE_BRANDS;
  orders: OrderConfirmation[];
  visitors: VisitorLead[];
} {
  const freshOrders = structuredClone(INITIAL_SEED_ORDERS);
  saveDemoOrders(freshOrders);
  saveDemoVisitors([]);
  saveDemoAlerts([]);
  return {
    brands: structuredClone(MOBILE_BRANDS),
    orders: freshOrders,
    visitors: [],
  };
}
