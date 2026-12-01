import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { INITIAL_SEED_ORDERS, MOBILE_BRANDS, getBrandById } from './src/data/brands.ts';
import type {
  AdminAlert,
  BrandId,
  CartItem,
  ConditionGradeId,
  MobileBrand,
  NewMobileInput,
  OrderConfirmation,
  OrderFormState,
  OrderStatus,
  PhoneCategory,
  UpdateMobileInput,
  VisitorLead,
  VisitorTriggerSource,
} from './src/types/store.ts';
import {
  addMobileToBrands,
  removeMobileFromBrands,
  updateMobileFull,
  updateOrderStatus,
} from './src/utils/adminStore.ts';
import { isSafeImageUrl, sanitizeGalleryImages } from './src/utils/gallery.ts';
import {
  computeCartTotals,
  computeConfiguredPrices,
  generateOrderNumber,
} from './src/utils/pricing.ts';
import { upsertVisitorLead, validateVisitorInput } from './src/utils/visitorStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const VALID_BRAND_IDS = new Set<BrandId>([
  'apple',
  'samsung',
  'google',
  'oneplus',
  'nothing',
  'xiaomi',
  'sony',
  'motorola',
  'asus',
]);
const VALID_CATEGORIES = new Set<PhoneCategory>([
  'Flagship',
  'Foldable',
  'Compact',
  'Camera Pro',
  'Gaming',
]);
const VALID_ORDER_STATUSES = new Set<OrderStatus>([
  'Confirmed',
  'IMEI Logged',
  'Shipped',
  'Delivered',
]);
const VALID_GRADES = new Set<ConditionGradeId>(['A+', 'A', 'B+']);
const VALID_PAYMENTS = new Set<OrderFormState['paymentMethod']>(['card', 'upi', 'cod']);

// Session signing key (env var or ephemeral runtime secret — never stored in repo or client)
const sessionSecret =
  process.env.ADMIN_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

// First-run claimed admin hash (used only when process.env.ADMIN_PASSCODE is not configured)
let claimedAdminCred: { salt: string; hashHex: string } | null = null;

// Revoked session JTIs (for instant sign-out)
const revokedJtis = new Set<string>();

// Simple sliding-window failed login limiter per IP
const loginAttempts = new Map<string, number[]>();
const RATE_WINDOW_MS = 5 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 10;

function getConfiguredEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE ?? '').trim();
}

function hashPasswordScrypt(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    // Compare against dummy buffer to keep constant-time shape
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function signAdminToken(): { token: string; expiresAt: number } {
  const now = Date.now();
  const exp = now + SESSION_TTL_MS;
  const payload = {
    sub: 'admin',
    iat: now,
    exp,
    jti: crypto.randomUUID(),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', sessionSecret).update(encoded).digest('base64url');
  return { token: `${encoded}.${sig}`, expiresAt: exp };
}

function verifyAdminToken(token: string): { valid: boolean; jti?: string } {
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', sessionSecret)
    .update(encoded)
    .digest('base64url');
  if (!timingSafeStringEqual(providedSig, expectedSig)) return { valid: false };

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
      jti?: string;
    };
    if (parsed.sub !== 'admin' || typeof parsed.exp !== 'number' || !parsed.jti) {
      return { valid: false };
    }
    if (Date.now() > parsed.exp || revokedJtis.has(parsed.jti)) {
      return { valid: false };
    }
    return { valid: true, jti: parsed.jti };
  } catch {
    return { valid: false };
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim() || null;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Admin sign-in required.' });
    return;
  }
  const verified = verifyAdminToken(token);
  if (!verified.valid) {
    res.status(401).json({ error: 'Admin session expired or invalid.' });
    return;
  }
  next();
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (loginAttempts.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  loginAttempts.set(ip, recent);
  return recent.length >= MAX_FAILED_ATTEMPTS;
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const recent = (loginAttempts.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  recent.push(now);
  loginAttempts.set(ip, recent);
}

// Authoritative Server Store State (cloned from initial seed data)
let storeBrands: MobileBrand[] = structuredClone(MOBILE_BRANDS);
let storeOrders: OrderConfirmation[] = structuredClone(INITIAL_SEED_ORDERS);
let storeVisitors: VisitorLead[] = [];
let storeAlerts: AdminAlert[] = [];
let adminAlertPhone: string = (process.env.ADMIN_ALERT_PHONE ?? '').trim();
let catalogUpdatedAt: string = new Date().toISOString();

async function dispatchAdminLoginAlert(lead: VisitorLead): Promise<void> {
  const message = `REDIAL New Login: ${lead.name} (${lead.phone}) entered on ${lead.deviceSummary} at ${lead.firstSeenAt}.`;
  const targetPhone = adminAlertPhone;
  let channel: AdminAlert['channel'] = 'portal';
  let status: AdminAlert['status'] = 'queued';

  const twSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twTok = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twFrom = process.env.TWILIO_FROM_NUMBER?.trim();
  const webhookUrl = process.env.ADMIN_ALERT_WEBHOOK_URL?.trim();

  if (targetPhone && twSid && twTok && twFrom) {
    channel = 'sms';
    try {
      const form = new URLSearchParams({
        To: targetPhone,
        From: twFrom,
        Body: message,
      });
      const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twSid}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${twSid}:${twTok}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });
      if (resp.ok) status = 'sent';
    } catch {
      // Keep alert in portal queue if Twilio request fails
    }
  } else if (webhookUrl) {
    channel = 'webhook';
    try {
      const resp = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminPhone: targetPhone,
          visitorName: lead.name,
          visitorPhone: lead.phone,
          message,
          createdAt: lead.firstSeenAt,
        }),
      });
      if (resp.ok) status = 'sent';
    } catch {
      // Keep alert in portal queue if webhook fails
    }
  }

  const alert: AdminAlert = {
    id: `al-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    visitorId: lead.id,
    visitorName: lead.name,
    visitorPhone: lead.phone,
    adminPhone: targetPhone,
    channel,
    status,
    message,
    createdAt: lead.firstSeenAt,
    read: false,
  };
  storeAlerts = [alert, ...storeAlerts].slice(0, 100);
}

const VALID_VISITOR_SOURCES = new Set<VisitorTriggerSource>(['first-visit', 'interaction', 'order']);

function summarizeUserAgent(req: Request): string {
  const ua = String(req.headers['user-agent'] || '');
  if (!ua) return 'Unknown Device';
  const os = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/i.test(ua)
    ? 'iOS'
    : /Windows/i.test(ua)
    ? 'Windows'
    : /Mac OS/i.test(ua)
    ? 'macOS'
    : /Linux/i.test(ua)
    ? 'Linux'
    : 'Device';
  const browser = /Edg/i.test(ua)
    ? 'Edge'
    : /Chrome/i.test(ua)
    ? 'Chrome'
    : /Safari/i.test(ua)
    ? 'Safari'
    : /Firefox/i.test(ua)
    ? 'Firefox'
    : 'Browser';
  return `${os} · ${browser}`;
}

function touchCatalog(): void {
  catalogUpdatedAt = new Date().toISOString();
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '6mb' }));

  // --- PUBLIC STOREFRONT API ---

  // Public catalog: returns brands, mobiles, and freshness timestamp (NEVER customer orders/PII)
  app.get('/api/catalog', (_req, res) => {
    res.json({
      brands: storeBrands,
      catalogUpdatedAt,
    });
  });

  // Public visitor check-in / interaction capture: logs visitor name & mobile no for admin
  app.post('/api/visitors', (req, res) => {
    const body = (req.body ?? {}) as {
      visitorId?: unknown;
      name?: unknown;
      phone?: unknown;
      source?: unknown;
      action?: unknown;
      deviceSummary?: unknown;
    };

    const rawName = typeof body.name === 'string' ? body.name : '';
    const rawPhone = typeof body.phone === 'string' ? body.phone : '';
    const validated = validateVisitorInput(rawName, rawPhone);

    if (!validated.valid) {
      res.status(400).json({ error: validated.error ?? 'Valid name and mobile number required.' });
      return;
    }

    const source: VisitorTriggerSource =
      typeof body.source === 'string' && VALID_VISITOR_SOURCES.has(body.source as VisitorTriggerSource)
        ? (body.source as VisitorTriggerSource)
        : 'first-visit';

    const visitorId = typeof body.visitorId === 'string' ? body.visitorId : undefined;
    const isExisting = storeVisitors.some(
      (v) =>
        (visitorId && v.id === visitorId) ||
        (validated.digits.length >= 7 && v.normalizedPhone === validated.digits)
    );

    const result = upsertVisitorLead(storeVisitors, {
      visitorId,
      name: validated.cleanName,
      phone: validated.cleanPhone,
      source,
      action:
        typeof body.action === 'string' && body.action.trim()
          ? body.action.trim()
          : 'Entered REDIAL storefront',
      deviceSummary:
        typeof body.deviceSummary === 'string' && body.deviceSummary.trim()
          ? body.deviceSummary.trim()
          : summarizeUserAgent(req),
    });

    storeVisitors = result.visitors;
    if (!isExisting) {
      void dispatchAdminLoginAlert(result.lead);
    }
    res.status(201).json({
      visitor: {
        visitorId: result.lead.id,
        name: result.lead.name,
        phone: result.lead.phone,
        registeredAt: result.lead.firstSeenAt,
      },
    });
  });

  // Public customer order checkout: validates customer form and recomputes prices authoritatively
  app.post('/api/orders', (req, res) => {
    const body = req.body as {
      items?: Array<{
        brandId?: string;
        modelId?: string;
        storageCapacity?: string;
        gradeId?: string;
        quantity?: number;
      }>;
      customer?: Partial<OrderFormState>;
    };

    if (!body || !Array.isArray(body.items) || body.items.length === 0 || body.items.length > 20) {
      res.status(400).json({ error: 'Order must contain between 1 and 20 items.' });
      return;
    }

    const cust = body.customer ?? {};
    const fullName = typeof cust.fullName === 'string' ? cust.fullName.trim() : '';
    const email = typeof cust.email === 'string' ? cust.email.trim() : '';
    const phone = typeof cust.phone === 'string' ? cust.phone.trim() : '';
    const address = typeof cust.address === 'string' ? cust.address.trim() : '';
    const city = typeof cust.city === 'string' ? cust.city.trim() : '';
    const postalCode = typeof cust.postalCode === 'string' ? cust.postalCode.trim() : '';
    const paymentMethod = cust.paymentMethod;

    if (
      fullName.length < 2 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      phone.replace(/\D/g, '').length < 7 ||
      address.length < 5 ||
      city.length < 2 ||
      postalCode.length < 3 ||
      !paymentMethod ||
      !VALID_PAYMENTS.has(paymentMethod)
    ) {
      res.status(400).json({ error: 'Complete all required delivery and payment details.' });
      return;
    }

    const verifiedItems: CartItem[] = [];
    for (const rawItem of body.items) {
      const brand =
        typeof rawItem.brandId === 'string' ? getBrandById(storeBrands, rawItem.brandId) : undefined;
      if (!brand) {
        res.status(400).json({ error: 'One or more ordered brands are unavailable.' });
        return;
      }
      const model = brand.models.find((m) => m.id === rawItem.modelId);
      if (!model) {
        res.status(400).json({ error: 'One or more ordered mobiles are no longer listed.' });
        return;
      }
      const gradeId: ConditionGradeId =
        rawItem.gradeId && VALID_GRADES.has(rawItem.gradeId as ConditionGradeId)
          ? (rawItem.gradeId as ConditionGradeId)
          : 'A+';
      const storageCapacity =
        model.storageOptions.find((s) => s.capacity === rawItem.storageCapacity)?.capacity ??
        model.storageOptions[model.defaultStorageIndex]?.capacity ??
        model.storageOptions[0].capacity;
      const quantity = Math.min(10, Math.max(1, Math.round(Number(rawItem.quantity) || 1)));

      const prices = computeConfiguredPrices(model, storageCapacity, gradeId);
      verifiedItems.push({
        key: `${model.id}::${storageCapacity}::${gradeId}`,
        brandId: brand.id,
        brandName: brand.name,
        model,
        storageCapacity,
        gradeId,
        firstHandPrice: prices.firstHandPrice,
        secondHandPrice: prices.secondHandPrice,
        quantity,
      });
    }

    const totals = computeCartTotals(verifiedItems);
    const confirmation: OrderConfirmation = {
      orderNumber: generateOrderNumber(),
      createdAt: new Intl.DateTimeFormat('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date()),
      status: 'Confirmed',
      items: verifiedItems,
      firstHandTotal: totals.firstHandTotal,
      secondHandSubtotal: totals.secondHandSubtotal,
      bundleDiscount: totals.bundleDiscount,
      finalTotal: totals.finalTotal,
      totalSavings: totals.totalSavingsVsNew,
      customer: {
        fullName: fullName.slice(0, 100),
        email: email.slice(0, 120),
        phone: phone.slice(0, 40),
        address: address.slice(0, 180),
        city: city.slice(0, 80),
        postalCode: postalCode.slice(0, 24),
        paymentMethod,
      },
    };

    storeOrders = [confirmation, ...storeOrders];

    // Also log/update visitor lead so admin always captures ordering customer's name & mobile no
    const itemSummary = verifiedItems
      .map((i) => `${i.brandName} ${i.model.shortName} ×${i.quantity}`)
      .join(', ');
    const visitorId =
      typeof (body as { visitorId?: unknown }).visitorId === 'string'
        ? (body as { visitorId: string }).visitorId
        : undefined;
    storeVisitors = upsertVisitorLead(storeVisitors, {
      visitorId,
      name: confirmation.customer.fullName,
      phone: confirmation.customer.phone,
      source: 'order',
      action: `Ordered ${confirmation.orderNumber}: ${itemSummary}`,
      deviceSummary: summarizeUserAgent(req),
      isOrder: true,
    }).visitors;

    res.status(201).json({ order: confirmation });
  });

  // --- ADMIN AUTHENTICATION API ---

  app.get('/api/admin/auth-status', (req, res) => {
    const envPasscode = getConfiguredEnvPasscode();
    const configuredViaEnv = envPasscode.length > 0;
    const needsSetup = !configuredViaEnv && claimedAdminCred === null;
    const token = extractBearerToken(req);
    const authenticated = token ? verifyAdminToken(token).valid : false;

    res.json({
      needsSetup,
      configuredViaEnv,
      authenticated,
    });
  });

  // One-time atomic first-run setup when ADMIN_PASSCODE env var is not configured
  app.post('/api/admin/setup', (req, res) => {
    if (getConfiguredEnvPasscode().length > 0 || claimedAdminCred !== null) {
      res.status(409).json({ error: 'Admin password is already configured.' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Admin password must be between 6 and 128 characters.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hashHex = hashPasswordScrypt(password, salt);
    claimedAdminCred = { salt, hashHex };

    const session = signAdminToken();
    res.status(201).json(session);
  });

  app.post('/api/admin/login', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({ error: 'Too many failed sign-in attempts. Try again in 5 minutes.' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (!password) {
      res.status(400).json({ error: 'Enter the admin password.' });
      return;
    }

    const envPasscode = getConfiguredEnvPasscode();
    let authorized = false;

    if (envPasscode.length > 0) {
      authorized = timingSafeStringEqual(password, envPasscode);
    } else if (claimedAdminCred !== null) {
      const candidateHash = hashPasswordScrypt(password, claimedAdminCred.salt);
      authorized = timingSafeStringEqual(candidateHash, claimedAdminCred.hashHex);
    } else {
      res.status(409).json({ error: 'Admin password has not been set up yet.' });
      return;
    }

    if (!authorized) {
      recordFailedAttempt(clientIp);
      res.status(401).json({ error: 'Incorrect admin password.' });
      return;
    }

    const session = signAdminToken();
    res.json(session);
  });

  app.post('/api/admin/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      const verified = verifyAdminToken(token);
      if (verified.valid && verified.jti) {
        revokedJtis.add(verified.jti);
      }
    }
    res.json({ ok: true });
  });

  // --- PROTECTED ADMIN-ONLY ROUTES (Strictly require valid Bearer token) ---

  app.get('/api/admin/orders', requireAdmin, (_req, res) => {
    res.json({ orders: storeOrders });
  });

  app.get('/api/admin/visitors', requireAdmin, (_req, res) => {
    res.json({ visitors: storeVisitors });
  });

  app.delete('/api/admin/visitors/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '');
    storeVisitors = storeVisitors.filter((v) => v.id !== id);
    res.json({ visitors: storeVisitors });
  });

  app.get('/api/admin/settings', requireAdmin, (_req, res) => {
    res.json({ adminAlertPhone });
  });

  app.patch('/api/admin/settings', requireAdmin, (req, res) => {
    const phone = typeof req.body?.adminAlertPhone === 'string' ? req.body.adminAlertPhone.trim() : '';
    if (phone && phone.replace(/\D/g, '').length < 7) {
      res.status(400).json({ error: 'Enter a valid admin mobile number (at least 7 digits).' });
      return;
    }
    adminAlertPhone = phone.slice(0, 40);
    res.json({ adminAlertPhone });
  });

  app.get('/api/admin/alerts', requireAdmin, (_req, res) => {
    res.json({
      alerts: storeAlerts,
      unreadCount: storeAlerts.filter((a) => !a.read).length,
    });
  });

  app.post('/api/admin/alerts/read-all', requireAdmin, (_req, res) => {
    storeAlerts = storeAlerts.map((a) => ({ ...a, read: true }));
    res.json({ alerts: storeAlerts, unreadCount: 0 });
  });

  app.patch('/api/admin/orders/:orderNumber', requireAdmin, (req, res) => {
    const orderNumber = String(req.params.orderNumber || '');
    const status = req.body?.status as OrderStatus;
    if (!VALID_ORDER_STATUSES.has(status)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }
    storeOrders = updateOrderStatus(storeOrders, orderNumber, status);
    res.json({ orders: storeOrders });
  });

  app.delete('/api/admin/orders/:orderNumber', requireAdmin, (req, res) => {
    const orderNumber = String(req.params.orderNumber || '');
    storeOrders = storeOrders.filter((o) => o.orderNumber !== orderNumber);
    res.json({ orders: storeOrders });
  });

  app.post('/api/admin/mobiles', requireAdmin, (req, res) => {
    const body = req.body as Partial<NewMobileInput>;
    if (
      !body ||
      !body.brandId ||
      !VALID_BRAND_IDS.has(body.brandId) ||
      typeof body.name !== 'string' ||
      body.name.trim().length < 2
    ) {
      res.status(400).json({ error: 'Valid brand and mobile model name are required.' });
      return;
    }

    const first = Number(body.firstHandPrice);
    const second = Number(body.secondHandPrice);
    const year = Number(body.releaseYear);
    const stock = Number(body.inStockCount);

    if (
      !Number.isFinite(first) ||
      first < 1000 ||
      !Number.isFinite(second) ||
      second < 500 ||
      second > first ||
      !Number.isFinite(year) ||
      year < 2018 ||
      year > 2027 ||
      !Number.isFinite(stock) ||
      stock < 1
    ) {
      res.status(400).json({ error: 'Check price, release year, and stock values.' });
      return;
    }

    const category: PhoneCategory =
      body.category && VALID_CATEGORIES.has(body.category) ? body.category : 'Flagship';
    const imageUrl = isSafeImageUrl(body.imageUrl)
      ? body.imageUrl.trim()
      : '/src/assets/images/phone_apple_titanium_1796014472620.jpg';
    const safeGallery = sanitizeGalleryImages(body.galleryImages, imageUrl);

    const payload: NewMobileInput = {
      brandId: body.brandId,
      name: body.name.trim().slice(0, 80),
      category,
      releaseYear: Math.round(year),
      firstHandPrice: Math.round(first),
      secondHandPrice: Math.round(second),
      baseStorage:
        body.baseStorage === '128GB' || body.baseStorage === '256GB' || body.baseStorage === '512GB'
          ? body.baseStorage
          : '256GB',
      inStockCount: Math.round(stock),
      display: String(body.display || '6.5" OLED · 120Hz').slice(0, 120),
      processor: String(body.processor || 'Flagship Octa-Core SoC').slice(0, 120),
      camera: String(body.camera || '50MP OIS Main Camera').slice(0, 140),
      batteryHealth: String(body.batteryHealth || '96%').slice(0, 60),
      colorFinish: String(body.colorFinish || 'Studio Graphite').slice(0, 60),
      imageUrl,
      galleryImages: safeGallery,
    };

    const result = addMobileToBrands(storeBrands, payload);
    storeBrands = result.brands;
    touchCatalog();

    res.status(201).json({
      brands: storeBrands,
      created: result.created,
      catalogUpdatedAt,
    });
  });

  app.patch('/api/admin/mobiles/:modelId', requireAdmin, (req, res) => {
    const modelId = String(req.params.modelId || '');
    const body = req.body as Partial<UpdateMobileInput>;

    const first = Number(body?.firstHandPrice);
    const second = Number(body?.secondHandPrice);
    const stock = Number(body?.inStockCount);

    if (!Number.isFinite(first) || first < 1000 || !Number.isFinite(second) || second < 500) {
      res.status(400).json({ error: 'Valid 1st-hand and 2nd-hand prices in INR are required.' });
      return;
    }

    const patch: UpdateMobileInput = {
      name: typeof body.name === 'string' ? body.name.trim().slice(0, 80) : undefined,
      category:
        body.category && VALID_CATEGORIES.has(body.category) ? body.category : undefined,
      releaseYear:
        typeof body.releaseYear === 'number' && body.releaseYear >= 2018 && body.releaseYear <= 2027
          ? Math.round(body.releaseYear)
          : undefined,
      firstHandPrice: Math.round(first),
      secondHandPrice: Math.min(Math.round(first), Math.round(second)),
      inStockCount: Number.isFinite(stock) ? Math.max(0, Math.round(stock)) : 1,
      display: typeof body.display === 'string' ? body.display.slice(0, 120) : undefined,
      processor: typeof body.processor === 'string' ? body.processor.slice(0, 120) : undefined,
      ram: typeof body.ram === 'string' ? body.ram.slice(0, 80) : undefined,
      camera: typeof body.camera === 'string' ? body.camera.slice(0, 140) : undefined,
      batteryHealth:
        typeof body.batteryHealth === 'string' ? body.batteryHealth.slice(0, 80) : undefined,
      colorFinish: typeof body.colorFinish === 'string' ? body.colorFinish.slice(0, 60) : undefined,
      imageUrl: isSafeImageUrl(body.imageUrl) ? body.imageUrl.trim() : undefined,
      galleryImages:
        body.galleryImages !== undefined
          ? sanitizeGalleryImages(
              body.galleryImages,
              isSafeImageUrl(body.imageUrl)
                ? body.imageUrl.trim()
                : '/src/assets/images/phone_apple_titanium_1796014472620.jpg'
            )
          : undefined,
    };

    storeBrands = updateMobileFull(storeBrands, modelId, patch);
    touchCatalog();

    res.json({
      brands: storeBrands,
      catalogUpdatedAt,
    });
  });

  app.delete('/api/admin/mobiles/:brandId/:modelId', requireAdmin, (req, res) => {
    const brandId = String(req.params.brandId || '') as BrandId;
    const modelId = String(req.params.modelId || '');

    if (!VALID_BRAND_IDS.has(brandId)) {
      res.status(400).json({ error: 'Invalid brand ID.' });
      return;
    }

    const result = removeMobileFromBrands(storeBrands, brandId, modelId);
    if (!result.removed) {
      res.status(400).json({ error: result.reason ?? 'Could not remove mobile.' });
      return;
    }

    storeBrands = result.brands;
    touchCatalog();

    res.json({
      brands: storeBrands,
      catalogUpdatedAt,
    });
  });

  app.post('/api/admin/reset', requireAdmin, (_req, res) => {
    storeBrands = structuredClone(MOBILE_BRANDS);
    storeOrders = structuredClone(INITIAL_SEED_ORDERS);
    storeVisitors = [];
    touchCatalog();
    res.json({
      brands: storeBrands,
      orders: storeOrders,
      visitors: storeVisitors,
      catalogUpdatedAt,
    });
  });

  // --- VITE DEV MIDDLEWARE OR PRODUCTION STATIC DIST ---
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    // Ensure root/SPA fallback serves transformed index.html cleanly
    app.get('*', async (req, res, next) => {
      try {
        const url = req.originalUrl;
        const indexPath = path.resolve(__dirname, 'index.html');
        let html = fs.readFileSync(indexPath, 'utf-8');
        html = await vite.transformIndexHtml(url, html);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`REDIAL server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start REDIAL server:', err);
  process.exit(1);
});
