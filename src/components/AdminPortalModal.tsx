import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Check,
  Edit3,
  Image as ImageIcon,
  Lock,
  LogOut,
  PackagePlus,
  Phone,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { STUDIO_IMAGE_PRESETS } from '../data/brands';
import {
  AdminAlert,
  BrandId,
  MobileBrand,
  NewMobileInput,
  OrderConfirmation,
  OrderStatus,
  PhoneCategory,
  PhoneGalleryImage,
  PhoneModel,
  UpdateMobileInput,
  VisitorLead,
} from '../types/store';
import {
  addMobileToBrands,
  removeMobileFromBrands,
  updateMobileFull,
  updateOrderStatus,
} from '../utils/adminStore';
import {
  getDemoAdminPhone,
  getDemoAlerts,
  getDemoOrders,
  getDemoVisitors,
  resetDemoData,
  saveDemoAdminPhone,
  saveDemoAlerts,
  saveDemoOrders,
  saveDemoVisitors,
} from '../utils/demoStorage';
import { getPhoneGallery, isSafeImageUrl } from '../utils/gallery';
import { formatMoney } from '../utils/pricing';

interface AdminPortalModalProps {
  open: boolean;
  brands: MobileBrand[];
  catalogUpdatedAt: string;
  onCatalogSync: (brands: MobileBrand[], catalogUpdatedAt: string) => void;
  onShowToast: (msg: string) => void;
  onClose: () => void;
}

type AdminTab = 'orders' | 'visitors' | 'inventory';

interface GallerySlot {
  url: string;
  label: string;
}

interface NewMobileFormState {
  brandId: BrandId;
  name: string;
  category: PhoneCategory;
  releaseYear: string;
  firstHandPrice: string;
  secondHandPrice: string;
  baseStorage: string;
  inStockCount: string;
  display: string;
  processor: string;
  camera: string;
  batteryHealth: string;
  colorFinish: string;
  photos: [GallerySlot, GallerySlot, GallerySlot];
}

interface EditMobileFormState {
  modelId: string;
  brandName: string;
  name: string;
  category: PhoneCategory;
  releaseYear: string;
  firstHandPrice: string;
  secondHandPrice: string;
  inStockCount: string;
  display: string;
  processor: string;
  ram: string;
  camera: string;
  batteryHealth: string;
  colorFinish: string;
  photos: [GallerySlot, GallerySlot, GallerySlot];
}

const DEFAULT_PHOTOS: [GallerySlot, GallerySlot, GallerySlot] = [
  { url: STUDIO_IMAGE_PRESETS[0].url, label: 'Studio Overview' },
  { url: STUDIO_IMAGE_PRESETS[5].url, label: 'Rear Camera & Optics' },
  { url: STUDIO_IMAGE_PRESETS[2].url, label: 'Frame & Condition Check' },
];

const INITIAL_NEW_MOBILE: NewMobileFormState = {
  brandId: 'apple',
  name: '',
  category: 'Flagship',
  releaseYear: '2024',
  firstHandPrice: '92999',
  secondHandPrice: '62999',
  baseStorage: '256GB',
  inStockCount: '5',
  display: '6.3" LTPO OLED · 120Hz',
  processor: 'A18 Pro (3nm)',
  camera: '48MP Triple Pro Optics',
  batteryHealth: '97%',
  colorFinish: 'Desert Titanium',
  photos: DEFAULT_PHOTOS,
};

const ORDER_STATUSES: OrderStatus[] = ['Confirmed', 'IMEI Logged', 'Shipped', 'Delivered'];
const PHONE_CATEGORIES: PhoneCategory[] = ['Flagship', 'Camera Pro', 'Foldable', 'Compact', 'Gaming'];
const DEMO_AUTH_TOKEN = '__demo_bypass__';

/**
 * Compresses a user-selected raster image file into a safe base64 JPEG data URL (<= 900px)
 * so admins can upload real verification photos directly from their computer.
 */
function readCompressedImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      reject(new Error('Upload a PNG, JPEG, or WebP image file.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 900;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const AdminPortalModal: React.FC<AdminPortalModalProps> = ({
  open,
  brands,
  catalogUpdatedAt,
  onCatalogSync,
  onShowToast,
  onClose,
}) => {
  // Auth token kept strictly in React JS memory (never localStorage or sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [needsSetup, setNeedsSetup] = useState<boolean>(false);
  const [configuredViaEnv, setConfiguredViaEnv] = useState<boolean>(false);
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState<string>('');
  const [authError, setAuthError] = useState<string | null>(null);

  // Admin dashboard state (orders, visitors & login alerts loaded ONLY after server auth succeeds)
  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [orders, setOrders] = useState<OrderConfirmation[]>([]);
  const [visitors, setVisitors] = useState<VisitorLead[]>([]);
  const [alerts, setAlerts] = useState<AdminAlert[]>([]);
  const [unreadAlerts, setUnreadAlerts] = useState<number>(0);
  const [adminAlertPhone, setAdminAlertPhone] = useState<string>('');
  const [alertPhoneDraft, setAlertPhoneDraft] = useState<string>('');
  const [orderQuery, setOrderQuery] = useState('');
  const [visitorQuery, setVisitorQuery] = useState('');
  const [invBrandFilter, setInvBrandFilter] = useState<BrandId | 'all'>('all');
  const [invQuery, setInvQuery] = useState('');
  const [drafts, setDrafts] = useState<
    Record<string, { firstHandPrice: string; secondHandPrice: string; inStockCount: string }>
  >({});
  const [savedModelId, setSavedModelId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<boolean>(false);

  // Add new mobile form
  const [newForm, setNewForm] = useState<NewMobileFormState>(INITIAL_NEW_MOBILE);
  const [formError, setFormError] = useState<string | null>(null);

  // Full mobile detail + 3-photo editor drawer
  const [editModal, setEditModal] = useState<EditMobileFormState | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  const isDemoMode = authToken === DEMO_AUTH_TOKEN;

  const loadDemoAdminState = useCallback(() => {
    setOrders(getDemoOrders());
    setVisitors(getDemoVisitors());
    const demoAlerts = getDemoAlerts();
    setAlerts(demoAlerts);
    setUnreadAlerts(demoAlerts.filter((a) => !a.read).length);
    const savedPhone = getDemoAdminPhone();
    setAdminAlertPhone(savedPhone);
    setAlertPhoneDraft((prev) => (prev === '' ? savedPhone : prev));
  }, []);

  const handleEnterDemoAdmin = () => {
    setAuthError(null);
    setAuthToken(DEMO_AUTH_TOKEN);
    loadDemoAdminState();
    onShowToast('DEMO ADMIN UNLOCKED (LOCAL MODE).');
  };

  const authHeaders = useCallback(
    (tokenOverride?: string): Record<string, string> => {
      const tok = tokenOverride ?? authToken;
      return tok
        ? { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` }
        : { 'Content-Type': 'application/json' };
    },
    [authToken]
  );

  const fetchProtectedOrders = useCallback(
    async (tokenOverride?: string) => {
      const headers = authHeaders(tokenOverride);
      const [ordersRes, visitorsRes, alertsRes, settingsRes] = await Promise.all([
        fetch('/api/admin/orders', { headers }),
        fetch('/api/admin/visitors', { headers }),
        fetch('/api/admin/alerts', { headers }),
        fetch('/api/admin/settings', { headers }),
      ]);
      if (ordersRes.status === 401 || visitorsRes.status === 401) {
        setAuthToken(null);
        setOrders([]);
        setVisitors([]);
        setAlerts([]);
        setUnreadAlerts(0);
        return;
      }
      if (ordersRes.ok) {
        const data = (await ordersRes.json()) as { orders: OrderConfirmation[] };
        setOrders(data.orders ?? []);
      }
      if (visitorsRes.ok) {
        const data = (await visitorsRes.json()) as { visitors: VisitorLead[] };
        setVisitors(data.visitors ?? []);
      }
      if (alertsRes.ok) {
        const data = (await alertsRes.json()) as { alerts: AdminAlert[]; unreadCount: number };
        setAlerts(data.alerts ?? []);
        setUnreadAlerts(data.unreadCount ?? 0);
      }
      if (settingsRes.ok) {
        const data = (await settingsRes.json()) as { adminAlertPhone?: string };
        const nextPhone = data.adminAlertPhone ?? '';
        setAdminAlertPhone(nextPhone);
        setAlertPhoneDraft((prev) => (prev === '' ? nextPhone : prev));
      }
    },
    [authHeaders]
  );

  // Live 5s polling for new visitor login alerts while Admin Portal is unlocked
  useEffect(() => {
    if (!open || !authToken) return;
    if (isDemoMode) {
      const id = window.setInterval(() => {
        setVisitors(getDemoVisitors());
        setOrders(getDemoOrders());
        const demoAlerts = getDemoAlerts();
        setAlerts(demoAlerts);
        setUnreadAlerts(demoAlerts.filter((a) => !a.read).length);
      }, 5000);
      return () => window.clearInterval(id);
    }
    const id = window.setInterval(async () => {
      try {
        const headers = authHeaders();
        const [visRes, alRes] = await Promise.all([
          fetch('/api/admin/visitors', { headers }),
          fetch('/api/admin/alerts', { headers }),
        ]);
        if (visRes.ok) {
          const data = (await visRes.json()) as { visitors: VisitorLead[] };
          setVisitors(data.visitors ?? []);
        }
        if (alRes.ok) {
          const data = (await alRes.json()) as { alerts: AdminAlert[]; unreadCount: number };
          setAlerts(data.alerts ?? []);
          setUnreadAlerts((prev) => {
            if ((data.unreadCount ?? 0) > prev && data.alerts?.[0]) {
              onShowToast(
                `NEW LOGIN ALERT: ${data.alerts[0].visitorName} (${data.alerts[0].visitorPhone})`
              );
            }
            return data.unreadCount ?? 0;
          });
        }
      } catch {
        // Ignore transient poll failure
      }
    }, 5000);
    return () => window.clearInterval(id);
  }, [open, authToken, isDemoMode, authHeaders, onShowToast]);

  // Check server auth status whenever portal opens
  useEffect(() => {
    if (!open) return;
    if (isDemoMode) {
      setAuthError(null);
      setAuthLoading(false);
      loadDemoAdminState();
      return;
    }
    let active = true;
    setAuthError(null);
    setAuthLoading(true);

    fetch('/api/admin/auth-status', {
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
    })
      .then((res) => res.json())
      .then((data: { needsSetup: boolean; configuredViaEnv: boolean; authenticated: boolean }) => {
        if (!active) return;
        setNeedsSetup(Boolean(data.needsSetup));
        setConfiguredViaEnv(Boolean(data.configuredViaEnv));
        if (data.authenticated && authToken) {
          fetchProtectedOrders(authToken);
        } else if (!data.authenticated && authToken) {
          setAuthToken(null);
          setOrders([]);
        }
      })
      .catch(() => {
        if (active) setAuthError('Unable to reach server authentication endpoint.');
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, authToken, fetchProtectedOrders]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (needsSetup) {
      if (passwordInput.trim().length < 6) {
        setAuthError('Choose a password with at least 6 characters.');
        return;
      }
      if (passwordInput !== confirmPasswordInput) {
        setAuthError('Passwords do not match.');
        return;
      }
    } else if (!passwordInput.trim()) {
      setAuthError('Enter the admin password.');
      return;
    }

    setBusyAction(true);
    try {
      const endpoint = needsSetup ? '/api/admin/setup' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error ?? 'Authentication failed.');
        return;
      }

      setAuthToken(data.token);
      setNeedsSetup(false);
      setPasswordInput('');
      setConfirmPasswordInput('');
      await fetchProtectedOrders(data.token);
      onShowToast(needsSetup ? 'ADMIN PASSWORD SET & PORTAL UNLOCKED.' : 'ADMIN PORTAL UNLOCKED.');
    } catch {
      setAuthError('Network error while verifying admin password.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSignOut = async () => {
    if (authToken && !isDemoMode) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: authHeaders(),
      }).catch(() => {});
    }
    setAuthToken(null);
    setOrders([]);
    setVisitors([]);
    setAlerts([]);
    setUnreadAlerts(0);
    setEditModal(null);
    onShowToast('ADMIN PORTAL LOCKED.');
  };

  // Protected CRUD mutations
  const handleAddMobileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const first = Number(newForm.firstHandPrice);
    const second = Number(newForm.secondHandPrice);
    const year = Number(newForm.releaseYear);
    const stock = Number(newForm.inStockCount);

    if (newForm.name.trim().length < 2) {
      setFormError('Enter a valid mobile model name.');
      return;
    }
    if (!Number.isFinite(first) || first < 100 || !Number.isFinite(second) || second < 50) {
      setFormError('Enter valid 1st-hand (>= $100) and 2nd-hand (>= $50) prices.');
      return;
    }
    if (second > first) {
      setFormError('2nd-hand price cannot exceed 1st-hand retail MSRP.');
      return;
    }
    if (!Number.isFinite(year) || year < 2018 || year > 2027) {
      setFormError('Release year must be between 2018 and 2027.');
      return;
    }

    const validPhotos: PhoneGalleryImage[] = newForm.photos
      .filter((p) => isSafeImageUrl(p.url))
      .map((p, idx) => ({
        url: p.url.trim(),
        label: p.label.trim() || `Photo 0${idx + 1}`,
      }));

    if (validPhotos.length < 2) {
      setFormError('Provide at least 2 valid verification images (studio preset, https:// URL, or uploaded photo).');
      return;
    }

    setFormError(null);
    setBusyAction(true);
    try {
      const payload: NewMobileInput = {
        brandId: newForm.brandId,
        name: newForm.name.trim(),
        category: newForm.category,
        releaseYear: Math.round(year),
        firstHandPrice: Math.round(first),
        secondHandPrice: Math.round(second),
        baseStorage: newForm.baseStorage,
        inStockCount: Math.max(1, Math.round(stock)),
        display: newForm.display.trim(),
        processor: newForm.processor.trim(),
        camera: newForm.camera.trim(),
        batteryHealth: newForm.batteryHealth.trim(),
        colorFinish: newForm.colorFinish.trim(),
        imageUrl: validPhotos[0].url,
        galleryImages: validPhotos,
      };

      if (isDemoMode) {
        const result = addMobileToBrands(brands, payload);
        onCatalogSync(result.brands, new Date().toISOString());
        setNewForm((prev) => ({ ...prev, name: '' }));
        onShowToast(`${payload.name.toUpperCase()} PUBLISHED (DEMO MODE).`);
        return;
      }

      const res = await fetch('/api/admin/mobiles', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        brands?: MobileBrand[];
        catalogUpdatedAt?: string;
        error?: string;
      };
      if (res.status === 401) {
        setAuthToken(null);
        return;
      }
      if (!res.ok || !data.brands) {
        setFormError(data.error ?? 'Failed to add mobile.');
        return;
      }

      onCatalogSync(data.brands, data.catalogUpdatedAt ?? new Date().toISOString());
      setNewForm((prev) => ({ ...prev, name: '' }));
      onShowToast(`${payload.name.toUpperCase()} PUBLISHED WITH ${validPhotos.length} VERIFICATION PHOTOS.`);
    } catch {
      setFormError('Network error while publishing mobile.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleQuickSaveRow = async (model: PhoneModel) => {
    const draft = drafts[model.id] ?? {
      firstHandPrice: String(model.firstHandPrice),
      secondHandPrice: String(model.secondHandPrice),
      inStockCount: String(model.inStockCount),
    };
    const first = Number(draft.firstHandPrice);
    const second = Number(draft.secondHandPrice);
    const stock = Number(draft.inStockCount);
    if (!Number.isFinite(first) || !Number.isFinite(second) || !Number.isFinite(stock)) return;

    const patch: UpdateMobileInput = {
      firstHandPrice: Math.max(99, Math.round(first)),
      secondHandPrice: Math.min(Math.max(99, Math.round(first)), Math.max(49, Math.round(second))),
      inStockCount: Math.max(0, Math.round(stock)),
    };

    if (isDemoMode) {
      const nextBrands = updateMobileFull(brands, model.id, patch);
      onCatalogSync(nextBrands, new Date().toISOString());
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[model.id];
        return next;
      });
      setSavedModelId(model.id);
      window.setTimeout(() => setSavedModelId((c) => (c === model.id ? null : c)), 1400);
      onShowToast(`${model.shortName.toUpperCase()} PRICING & STOCK UPDATED.`);
      return;
    }

    const res = await fetch(`/api/admin/mobiles/${encodeURIComponent(model.id)}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(patch),
    });
    if (res.status === 401) {
      setAuthToken(null);
      return;
    }
    if (res.ok) {
      const data = (await res.json()) as { brands: MobileBrand[]; catalogUpdatedAt: string };
      onCatalogSync(data.brands, data.catalogUpdatedAt);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[model.id];
        return next;
      });
      setSavedModelId(model.id);
      window.setTimeout(() => setSavedModelId((c) => (c === model.id ? null : c)), 1400);
      onShowToast(`${model.shortName.toUpperCase()} PRICING & STOCK UPDATED.`);
    }
  };

  const openFullEditor = (brand: MobileBrand, model: PhoneModel) => {
    const existingGallery = getPhoneGallery(model);
    const photos: [GallerySlot, GallerySlot, GallerySlot] = [
      { url: existingGallery[0]?.url ?? model.imageUrl, label: existingGallery[0]?.label ?? 'Studio Overview' },
      { url: existingGallery[1]?.url ?? model.imageUrl, label: existingGallery[1]?.label ?? 'Rear Camera & Optics' },
      { url: existingGallery[2]?.url ?? STUDIO_IMAGE_PRESETS[0].url, label: existingGallery[2]?.label ?? 'Side & Condition Check' },
    ];
    setEditError(null);
    setEditModal({
      modelId: model.id,
      brandName: brand.name,
      name: model.name,
      category: model.category,
      releaseYear: String(model.releaseYear),
      firstHandPrice: String(model.firstHandPrice),
      secondHandPrice: String(model.secondHandPrice),
      inStockCount: String(model.inStockCount),
      display: model.specs.display,
      processor: model.specs.processor,
      ram: model.specs.ram,
      camera: model.specs.camera,
      batteryHealth: model.specs.batteryHealth,
      colorFinish: model.specs.colorFinish,
      photos,
    });
  };

  const handleSaveFullEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModal) return;

    const first = Number(editModal.firstHandPrice);
    const second = Number(editModal.secondHandPrice);
    const year = Number(editModal.releaseYear);
    const stock = Number(editModal.inStockCount);

    if (editModal.name.trim().length < 2) {
      setEditError('Model name is required.');
      return;
    }
    if (!Number.isFinite(first) || first < 99 || !Number.isFinite(second) || second < 49 || second > first) {
      setEditError('Check 1st-hand and 2nd-hand prices (2nd-hand must be <= 1st-hand).');
      return;
    }

    const validPhotos: PhoneGalleryImage[] = editModal.photos
      .filter((p) => isSafeImageUrl(p.url))
      .map((p, idx) => ({
        url: p.url.trim(),
        label: p.label.trim() || `Photo 0${idx + 1}`,
      }));

    if (validPhotos.length < 2) {
      setEditError('Keep at least 2 valid verification images (studio preset, https:// URL, or uploaded photo).');
      return;
    }

    setBusyAction(true);
    try {
      const patch: UpdateMobileInput = {
        name: editModal.name.trim(),
        category: editModal.category,
        releaseYear: Number.isFinite(year) ? Math.round(year) : 2024,
        firstHandPrice: Math.round(first),
        secondHandPrice: Math.round(second),
        inStockCount: Number.isFinite(stock) ? Math.max(0, Math.round(stock)) : 1,
        display: editModal.display.trim(),
        processor: editModal.processor.trim(),
        ram: editModal.ram.trim(),
        camera: editModal.camera.trim(),
        batteryHealth: editModal.batteryHealth.trim(),
        colorFinish: editModal.colorFinish.trim(),
        imageUrl: validPhotos[0].url,
        galleryImages: validPhotos,
      };

      if (isDemoMode) {
        const nextBrands = updateMobileFull(brands, editModal.modelId, patch);
        onCatalogSync(nextBrands, new Date().toISOString());
        setEditModal(null);
        onShowToast(`${patch.name?.toUpperCase()} DETAILS & PHOTOS SAVED.`);
        return;
      }

      const res = await fetch(`/api/admin/mobiles/${encodeURIComponent(editModal.modelId)}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify(patch),
      });
      if (res.status === 401) {
        setAuthToken(null);
        setEditModal(null);
        return;
      }
      const data = (await res.json()) as { brands?: MobileBrand[]; catalogUpdatedAt?: string; error?: string };
      if (!res.ok || !data.brands) {
        setEditError(data.error ?? 'Failed to save changes.');
        return;
      }

      onCatalogSync(data.brands, data.catalogUpdatedAt ?? new Date().toISOString());
      setEditModal(null);
      onShowToast(`${patch.name?.toUpperCase()} DETAILS & PHOTOS SAVED.`);
    } finally {
      setBusyAction(false);
    }
  };

  const handleRemoveMobile = async (brandId: BrandId, modelId: string, modelName: string) => {
    if (isDemoMode) {
      const result = removeMobileFromBrands(brands, brandId, modelId);
      if (!result.removed) {
        onShowToast(result.reason ?? 'COULD NOT REMOVE MOBILE.');
        return;
      }
      onCatalogSync(result.brands, new Date().toISOString());
      onShowToast(`${modelName.toUpperCase()} REMOVED FROM STORE.`);
      return;
    }

    const res = await fetch(
      `/api/admin/mobiles/${encodeURIComponent(brandId)}/${encodeURIComponent(modelId)}`,
      {
        method: 'DELETE',
        headers: authHeaders(),
      }
    );
    if (res.status === 401) {
      setAuthToken(null);
      return;
    }
    const data = (await res.json()) as { brands?: MobileBrand[]; catalogUpdatedAt?: string; error?: string };
    if (!res.ok || !data.brands) {
      onShowToast(data.error ?? 'COULD NOT REMOVE MOBILE.');
      return;
    }
    onCatalogSync(data.brands, data.catalogUpdatedAt ?? new Date().toISOString());
    onShowToast(`${modelName.toUpperCase()} REMOVED FROM STORE.`);
  };

  const handleUpdateOrderStatus = async (orderNumber: string, status: OrderStatus) => {
    if (isDemoMode) {
      const next = updateOrderStatus(orders, orderNumber, status);
      saveDemoOrders(next);
      setOrders(next);
      onShowToast(`${orderNumber} UPDATED TO ${status.toUpperCase()}.`);
      return;
    }

    const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderNumber)}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ status }),
    });
    if (res.status === 401) {
      setAuthToken(null);
      return;
    }
    if (res.ok) {
      const data = (await res.json()) as { orders: OrderConfirmation[] };
      setOrders(data.orders);
      onShowToast(`${orderNumber} UPDATED TO ${status.toUpperCase()}.`);
    }
  };

  const handleDeleteOrder = async (orderNumber: string) => {
    if (isDemoMode) {
      const next = orders.filter((o) => o.orderNumber !== orderNumber);
      saveDemoOrders(next);
      setOrders(next);
      onShowToast(`ORDER ${orderNumber} DELETED.`);
      return;
    }

    const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderNumber)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (res.status === 401) {
      setAuthToken(null);
      return;
    }
    if (res.ok) {
      const data = (await res.json()) as { orders: OrderConfirmation[] };
      setOrders(data.orders);
      onShowToast(`ORDER ${orderNumber} DELETED.`);
    }
  };

  const handleDeleteVisitor = async (id: string) => {
    if (isDemoMode) {
      const next = visitors.filter((v) => v.id !== id);
      saveDemoVisitors(next);
      setVisitors(next);
      onShowToast('VISITOR CONTACT REMOVED.');
      return;
    }

    const res = await fetch(`/api/admin/visitors/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (res.status === 401) {
      setAuthToken(null);
      return;
    }
    if (res.ok) {
      const data = (await res.json()) as { visitors: VisitorLead[] };
      setVisitors(data.visitors ?? []);
      onShowToast('VISITOR CONTACT REMOVED.');
    }
  };

  const handleSaveAlertPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoMode) {
      const phone = alertPhoneDraft.trim();
      if (phone && phone.replace(/\D/g, '').length < 7) {
        onShowToast('ENTER A VALID ADMIN MOBILE NUMBER.');
        return;
      }
      saveDemoAdminPhone(phone);
      setAdminAlertPhone(phone);
      onShowToast(phone ? `LOGIN ALERTS SET TO ${phone}` : 'ADMIN ALERT NUMBER CLEARED.');
      return;
    }

    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ adminAlertPhone: alertPhoneDraft }),
    });
    if (res.status === 401) {
      setAuthToken(null);
      return;
    }
    const data = (await res.json()) as { adminAlertPhone?: string; error?: string };
    if (!res.ok) {
      onShowToast(data.error ?? 'COULD NOT SAVE ADMIN MOBILE NUMBER.');
      return;
    }
    setAdminAlertPhone(data.adminAlertPhone ?? '');
    onShowToast(
      data.adminAlertPhone
        ? `LOGIN ALERTS SET TO ${data.adminAlertPhone}`
        : 'ADMIN ALERT NUMBER CLEARED.'
    );
  };

  const handleMarkAlertsRead = async () => {
    if (isDemoMode) {
      const readAll = alerts.map((a) => ({ ...a, read: true }));
      saveDemoAlerts(readAll);
      setAlerts(readAll);
      setUnreadAlerts(0);
      return;
    }

    const res = await fetch('/api/admin/alerts/read-all', {
      method: 'POST',
      headers: authHeaders(),
    });
    if (res.ok) {
      const data = (await res.json()) as { alerts: AdminAlert[]; unreadCount: number };
      setAlerts(data.alerts ?? []);
      setUnreadAlerts(0);
    }
  };

  const handleResetDemo = async () => {
    if (isDemoMode) {
      const fresh = resetDemoData();
      onCatalogSync(fresh.brands, new Date().toISOString());
      setOrders(fresh.orders);
      setVisitors(fresh.visitors);
      setAlerts([]);
      setUnreadAlerts(0);
      onShowToast('CATALOG (45 MOBILES) & ORDERS RESTORED.');
      return;
    }

    const res = await fetch('/api/admin/reset', {
      method: 'POST',
      headers: authHeaders(),
    });
    if (res.status === 401) {
      setAuthToken(null);
      return;
    }
    if (res.ok) {
      const data = (await res.json()) as {
        brands: MobileBrand[];
        orders: OrderConfirmation[];
        visitors?: VisitorLead[];
        catalogUpdatedAt: string;
      };
      onCatalogSync(data.brands, data.catalogUpdatedAt);
      setOrders(data.orders);
      setVisitors(data.visitors ?? []);
      onShowToast('CATALOG (45 MOBILES) & ORDERS RESTORED.');
    }
  };

  // Aggregate KPIs
  const totalModels = useMemo(() => brands.reduce((sum, b) => sum + b.models.length, 0), [brands]);
  const totalRevenue = useMemo(() => orders.reduce((sum, o) => sum + o.finalTotal, 0), [orders]);
  const totalSavings = useMemo(() => orders.reduce((sum, o) => sum + o.totalSavings, 0), [orders]);

  const filteredOrders = useMemo(() => {
    const q = orderQuery.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((order) =>
      `${order.orderNumber} ${order.customer.fullName} ${order.customer.email} ${order.customer.phone} ${order.customer.city} ${order.status}`
        .toLowerCase()
        .includes(q)
    );
  }, [orders, orderQuery]);

  const filteredVisitors = useMemo(() => {
    const q = visitorQuery.trim().toLowerCase();
    if (!q) return visitors;
    return visitors.filter((v) =>
      `${v.name} ${v.phone} ${v.source} ${v.lastAction} ${v.deviceSummary}`
        .toLowerCase()
        .includes(q)
    );
  }, [visitors, visitorQuery]);

  const inventoryRows = useMemo(() => {
    const q = invQuery.trim().toLowerCase();
    const rows: Array<{ brand: MobileBrand; model: PhoneModel }> = [];
    for (const brand of brands) {
      if (invBrandFilter !== 'all' && brand.id !== invBrandFilter) continue;
      for (const model of brand.models) {
        if (q && !`${brand.name} ${model.name} ${model.category} ${model.releaseYear}`.toLowerCase().includes(q)) {
          continue;
        }
        rows.push({ brand, model });
      }
    }
    return rows;
  }, [brands, invBrandFilter, invQuery]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Private Admin Portal"
      className="fixed inset-0 z-[1200] bg-black/50 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-hidden"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {!authToken ? (
        /* PASSWORD GATE (NEVER EXPOSES ADMIN DATA UNTIL SERVER AUTH SUCCEEDS) */
        <div className="w-full max-w-[440px] rounded-[28px] bg-[#F4F1EA] border border-black/20 shadow-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-[14px] bg-[#111111] text-white flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <div className="font-cap text-[10px] text-[#625E58]">RESTRICTED ACCESS</div>
                <h2 className="font-display-light text-[26px] leading-none text-[#111111] m-0 mt-1">
                  {needsSetup ? 'SET ADMIN PASSWORD' : 'ADMIN SIGN IN'}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin sign in"
              className="w-9 h-9 rounded-full bg-white border border-dashed border-black/40 text-[#111111] flex items-center justify-center hover:bg-[#111111] hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-[13px] text-[#625E58] m-0 leading-relaxed">
            {authLoading
              ? 'Checking server security status...'
              : needsSetup
              ? 'First-run setup: create a private admin password to protect customer orders, pricing, and daily catalog updates. (You can also configure ADMIN_PASSCODE in Secrets.)'
              : configuredViaEnv
              ? 'Enter your configured server ADMIN_PASSCODE to manage customer orders, mobile specs, pricing, and verification photos.'
              : 'Enter your private admin password to unlock customer orders, mobile listings, pricing, and verification photos.'}
          </p>

          {authError && (
            <div
              role="alert"
              className="rounded-[12px] bg-red-50 border border-red-200 px-3.5 py-2.5 text-[13px] text-red-800"
            >
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-3.5">
            <div>
              <label htmlFor="admin-password-input" className="block font-cap text-[10px] text-[#625E58] mb-1">
                {needsSetup ? 'CREATE ADMIN PASSWORD (MIN 6 CHARS)' : 'ADMIN PASSWORD'}
              </label>
              <input
                id="admin-password-input"
                type="password"
                autoFocus
                autoComplete={needsSetup ? 'new-password' : 'current-password'}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="••••••••"
                className="w-full h-11 px-3.5 rounded-[12px] bg-white border border-black/25 text-[14px] text-[#111111]"
              />
            </div>

            {needsSetup && (
              <div>
                <label htmlFor="admin-password-confirm" className="block font-cap text-[10px] text-[#625E58] mb-1">
                  CONFIRM ADMIN PASSWORD
                </label>
                <input
                  id="admin-password-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 px-3.5 rounded-[12px] bg-white border border-black/25 text-[14px] text-[#111111]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busyAction || authLoading}
              className="w-full min-h-[44px] rounded-[14px] bg-[#111111] text-white font-cap text-[11px] hover:bg-black/85 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{needsSetup ? 'SAVE PASSWORD & UNLOCK ADMIN' : 'UNLOCK ADMIN PORTAL'}</span>
            </button>
          </form>

          <div className="pt-3 border-t border-dashed border-black/20 space-y-2">
            <button
              type="button"
              onClick={handleEnterDemoAdmin}
              className="w-full min-h-[40px] px-4 rounded-[12px] bg-white border border-dashed border-black/50 text-[#111111] font-cap text-[10.5px] hover:bg-[#111111] hover:text-white hover:border-solid transition-colors"
            >
              BYPASS SERVER AUTH · ENTER DEMO ADMIN
            </button>
            <p className="text-[11px] text-[#625E58] text-center m-0">
              For demo purpose only — opens Admin Console locally when backend auth is unreachable.
            </p>
          </div>
        </div>
      ) : (
        /* AUTHENTICATED PRIVATE ADMIN OPERATIONS CONSOLE */
        <div className="w-full max-w-[1320px] h-[92vh] rounded-[28px] bg-[#F4F1EA] border border-black/20 shadow-2xl flex flex-col overflow-hidden">
          {/* Top Bar */}
          <div className="px-5 sm:px-7 py-4 bg-white border-b border-black/12 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div>
              <div className="font-cap text-[10px] text-[#625E58]">
                PRIVATE ADMIN CONSOLE · LAST SYNC {new Date(catalogUpdatedAt).toLocaleTimeString()}
              </div>
              <h2 className="font-display-light text-[26px] sm:text-[30px] leading-none text-[#111111] m-0 mt-1">
                REDIAL® <span className="italic">OPERATIONS</span> STUDIO
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleResetDemo}
                className="redial-pill !min-h-[34px] !px-3.5 gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>RESET DEMO</span>
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="redial-pill !min-h-[34px] !px-3.5 gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>LOCK &amp; SIGN OUT</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close admin console"
                className="w-9 h-9 rounded-full bg-[#111111] text-white flex items-center justify-center hover:bg-black/80 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Console Body */}
          <div className="flex-1 overflow-y-auto receipt-scroll p-5 sm:p-7 space-y-6">
            {/* 5 Live KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5 tabular-nums">
              <div className="rounded-[18px] bg-white border border-black/10 p-4">
                <div className="font-cap text-[10px] text-[#625E58]">CUSTOMER ORDERS</div>
                <div className="font-display-light text-[30px] leading-none text-[#111111] mt-1.5">
                  {orders.length}
                </div>
              </div>
              <div className="rounded-[18px] bg-white border border-black/10 p-4">
                <div className="font-cap text-[10px] text-[#625E58]">VISITOR CONTACTS</div>
                <div className="font-display-light text-[30px] leading-none text-[#111111] mt-1.5">
                  {visitors.length}
                </div>
              </div>
              <div className="rounded-[18px] bg-white border border-black/10 p-4">
                <div className="font-cap text-[10px] text-[#625E58]">GROSS REVENUE</div>
                <div className="font-display-light text-[30px] leading-none text-[#111111] mt-1.5">
                  {formatMoney(totalRevenue)}
                </div>
              </div>
              <div className="rounded-[18px] bg-white border border-black/10 p-4">
                <div className="font-cap text-[10px] text-[#625E58]">BUYER SAVINGS</div>
                <div className="font-display-light italic text-[30px] leading-none text-[#111111] mt-1.5">
                  {formatMoney(totalSavings)}
                </div>
              </div>
              <div className="rounded-[18px] bg-white border border-black/10 p-4">
                <div className="font-cap text-[10px] text-[#625E58]">ACTIVE MOBILES</div>
                <div className="font-display-light text-[30px] leading-none text-[#111111] mt-1.5">
                  {totalModels}
                </div>
              </div>
            </div>

            {/* Console Container */}
            <div className="rounded-[24px] bg-white border border-black/12 overflow-hidden">
              {/* Tabs */}
              <div
                role="tablist"
                aria-label="Private admin sections"
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-[#FAF8F4] border-b border-black/10"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'orders'}
                    onClick={() => setActiveTab('orders')}
                    className={`min-h-[36px] px-4 rounded-full font-cap text-[11px] inline-flex items-center gap-2 border transition-colors ${
                      activeTab === 'orders'
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : 'bg-white text-[#111111] border-dashed border-black/35 hover:border-solid'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>CUSTOMER ORDERS ({orders.length})</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'visitors'}
                    onClick={() => setActiveTab('visitors')}
                    className={`min-h-[36px] px-4 rounded-full font-cap text-[11px] inline-flex items-center gap-2 border transition-colors ${
                      activeTab === 'visitors'
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : 'bg-white text-[#111111] border-dashed border-black/35 hover:border-solid'
                    }`}
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>VISITOR CONTACTS ({visitors.length})</span>
                    {unreadAlerts > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[9px] leading-none">
                        {unreadAlerts} NEW
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'inventory'}
                    onClick={() => setActiveTab('inventory')}
                    className={`min-h-[36px] px-4 rounded-full font-cap text-[11px] inline-flex items-center gap-2 border transition-colors ${
                      activeTab === 'inventory'
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : 'bg-white text-[#111111] border-dashed border-black/35 hover:border-solid'
                    }`}
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>INVENTORY, DETAILS &amp; PHOTOS ({totalModels})</span>
                  </button>
                </div>

                <span className="font-cap text-[10px] text-[#625E58]">
                  DAILY &amp; WEEKLY CATALOG UPDATES SYNC LIVE
                </span>
              </div>

              {/* TAB 1: CUSTOMER DETAILS & ORDERS */}
              {activeTab === 'orders' && (
                <div className="p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h3 className="font-display-light text-[22px] leading-none text-[#111111] m-0">
                      VERIFIED CUSTOMER ORDERS &amp; SHIPPING DETAILS
                    </h3>
                    <div className="relative sm:w-[260px]">
                      <Search className="w-4 h-4 text-[#625E58] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={orderQuery}
                        onChange={(e) => setOrderQuery(e.target.value)}
                        placeholder="Search customer, email, order #..."
                        aria-label="Search customer orders"
                        className="w-full h-[36px] pl-10 pr-3.5 rounded-full bg-[#FAF8F4] border border-black/15 text-[13px] text-[#111111]"
                      />
                    </div>
                  </div>

                  {filteredOrders.length === 0 ? (
                    <div className="rounded-[18px] border border-dashed border-black/25 p-8 text-center text-[13px] text-[#625E58]">
                      No customer orders found.
                    </div>
                  ) : (
                    <div className="space-y-3.5">
                      {filteredOrders.map((order) => (
                        <div
                          key={order.orderNumber}
                          className="rounded-[18px] border border-black/12 bg-[#FAF8F4]/70 p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-dashed border-black/20">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              <span className="font-cap text-[12px] text-[#111111] font-medium">
                                {order.orderNumber}
                              </span>
                              <span className="text-[12px] text-[#625E58]">· {order.createdAt}</span>
                              <span className="font-cap text-[10px] text-[#625E58]">
                                · {order.customer.paymentMethod.toUpperCase()}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <select
                                aria-label={`Status for order ${order.orderNumber}`}
                                value={order.status}
                                onChange={(e) =>
                                  handleUpdateOrderStatus(order.orderNumber, e.target.value as OrderStatus)
                                }
                                className="h-[32px] px-3 rounded-full bg-white border border-black/25 font-cap text-[10px] text-[#111111]"
                              >
                                {ORDER_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st.toUpperCase()}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => handleDeleteOrder(order.orderNumber)}
                                aria-label={`Delete order ${order.orderNumber}`}
                                className="w-[32px] h-[32px] rounded-full bg-white border border-black/20 text-[#625E58] hover:text-red-700 hover:border-red-700 flex items-center justify-center"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.3fr] gap-4">
                            <div className="rounded-[14px] bg-white border border-black/10 p-3.5 text-[12px] space-y-1.5">
                              <div className="font-cap text-[10px] text-[#625E58]">CUSTOMER</div>
                              <div className="text-[14px] font-medium text-[#111111]">
                                {order.customer.fullName}
                              </div>
                              <div className="text-[#625E58]">
                                {order.customer.email} · {order.customer.phone}
                              </div>
                              <div className="text-[#625E58]">
                                {order.customer.address}, {order.customer.city} {order.customer.postalCode}
                              </div>
                            </div>

                            <div className="rounded-[14px] bg-white border border-black/10 p-3.5 flex flex-col justify-between gap-2">
                              <div className="space-y-1.5">
                                {order.items.map((item) => (
                                  <div
                                    key={item.key}
                                    className="flex items-center justify-between gap-2 text-[12px] tabular-nums"
                                  >
                                    <span className="font-cap text-[11px] text-[#111111] truncate">
                                      {item.brandName} {item.model.name} ({item.storageCapacity}, {item.gradeId}) × {item.quantity}
                                    </span>
                                    <span className="shrink-0">
                                      <span className="line-through text-[#625E58] mr-1.5">
                                        {formatMoney(item.firstHandPrice * item.quantity)}
                                      </span>
                                      <span className="italic text-[#111111]">
                                        {formatMoney(item.secondHandPrice * item.quantity)}
                                      </span>
                                    </span>
                                  </div>
                                ))}
                              </div>
                              <div className="pt-2 border-t border-dashed border-black/20 flex items-baseline justify-between tabular-nums">
                                <span className="text-[11px] text-[#625E58]">
                                  SAVED {formatMoney(order.totalSavings)} VS NEW
                                </span>
                                <span className="font-display-light text-[22px] leading-none text-[#111111]">
                                  PAID {formatMoney(order.finalTotal)}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: VISITOR CONTACTS & ADMIN MOBILE LOGIN ALERTS */}
              {activeTab === 'visitors' && (
                <div className="p-5 sm:p-6 space-y-5">
                  {/* Admin Mobile Number Configuration for New-Login Notifications */}
                  <form
                    onSubmit={handleSaveAlertPhone}
                    className="rounded-[18px] bg-[#FAF8F4] border border-black/15 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 font-cap text-[10px] text-[#111111]">
                        <Bell className="w-3.5 h-3.5" />
                        <span>ADMIN MOBILE NUMBER FOR NEW-LOGIN NOTIFICATIONS</span>
                      </div>
                      <p className="text-[12px] text-[#625E58] m-0">
                        {adminAlertPhone
                          ? `Active alert number: ${adminAlertPhone} — new visitor logins trigger instant alerts and 1-tap WhatsApp/SMS dispatch.`
                          : 'Enter your admin mobile number to receive new-login notifications whenever a customer enters their details.'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="tel"
                        value={alertPhoneDraft}
                        onChange={(e) => setAlertPhoneDraft(e.target.value)}
                        placeholder="+91 98765 43210"
                        aria-label="Admin mobile number for new-login notifications"
                        className="h-[36px] w-[180px] sm:w-[210px] px-3 rounded-full bg-white border border-black/20 text-[13px] text-[#111111] tabular-nums"
                      />
                      <button
                        type="submit"
                        className="h-[36px] px-4 rounded-full bg-[#111111] text-white font-cap text-[10px] hover:bg-black/85 transition-colors shrink-0"
                      >
                        SAVE NUMBER
                      </button>
                    </div>
                  </form>

                  {/* Live New-Login Notification Queue */}
                  {alerts.length > 0 && (
                    <div className="rounded-[18px] bg-white border border-black/15 p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-cap text-[10px] text-[#111111]">
                          <Bell className="w-3.5 h-3.5" />
                          <span>
                            NEW-LOGIN ALERTS ({unreadAlerts} UNREAD · {alerts.length} TOTAL)
                          </span>
                        </div>
                        {unreadAlerts > 0 && (
                          <button
                            type="button"
                            onClick={handleMarkAlertsRead}
                            className="font-cap text-[10px] text-[#111111] underline bg-transparent border-0 p-0"
                          >
                            MARK ALL READ
                          </button>
                        )}
                      </div>

                      <div className="space-y-2 max-h-[190px] overflow-y-auto receipt-scroll pr-1">
                        {alerts.slice(0, 8).map((al) => {
                          const targetDigits = (al.adminPhone || adminAlertPhone).replace(/\D/g, '');
                          const waHref = targetDigits
                            ? `https://wa.me/${targetDigits}?text=${encodeURIComponent(al.message)}`
                            : `https://wa.me/?text=${encodeURIComponent(al.message)}`;
                          const smsTarget = al.adminPhone || adminAlertPhone;
                          const smsHref = `sms:${smsTarget}?body=${encodeURIComponent(al.message)}`;

                          return (
                            <div
                              key={al.id}
                              className={`rounded-[12px] p-2.5 border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px] ${
                                al.read
                                  ? 'bg-[#FAF8F4]/60 border-black/10 text-[#625E58]'
                                  : 'bg-[#F4F1EA] border-black/30 text-[#111111]'
                              }`}
                            >
                              <div className="min-w-0">
                                <span className="font-medium">{al.visitorName}</span> ({al.visitorPhone}) ·{' '}
                                <span className="text-[11px]">{al.createdAt}</span>
                                <span className="ml-2 font-cap text-[9px] px-1.5 py-0.5 rounded bg-white border border-black/15">
                                  {al.status === 'sent' ? `SENT (${al.channel.toUpperCase()})` : 'READY'}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <a
                                  href={waHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="h-7 px-2.5 rounded-full bg-[#111111] text-white font-cap text-[9px] inline-flex items-center no-underline hover:bg-black/85"
                                >
                                  WHATSAPP ADMIN
                                </a>
                                <a
                                  href={smsHref}
                                  className="h-7 px-2.5 rounded-full bg-white border border-black/25 text-[#111111] font-cap text-[9px] inline-flex items-center no-underline hover:border-black"
                                >
                                  SMS ADMIN
                                </a>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display-light text-[22px] leading-none text-[#111111] m-0">
                        DEVICE VISITORS &amp; CAPTURED MOBILE NUMBERS
                      </h3>
                      <p className="text-[12px] text-[#625E58] m-0 mt-1">
                        Every visitor who opens the store, interacts with a device, or places an
                        order on their device appears here with their name and mobile number.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fetchProtectedOrders()}
                        className="h-[36px] px-3.5 rounded-full bg-white border border-black/20 font-cap text-[10px] text-[#111111] inline-flex items-center gap-1.5 hover:border-black transition-colors shrink-0"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>REFRESH</span>
                      </button>
                      <div className="relative sm:w-[240px]">
                        <Search className="w-4 h-4 text-[#625E58] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={visitorQuery}
                          onChange={(e) => setVisitorQuery(e.target.value)}
                          placeholder="Search name, mobile #, action..."
                          aria-label="Search visitor contacts"
                          className="w-full h-[36px] pl-10 pr-3.5 rounded-full bg-[#FAF8F4] border border-black/15 text-[13px] text-[#111111]"
                        />
                      </div>
                    </div>
                  </div>

                  {filteredVisitors.length === 0 ? (
                    <div className="rounded-[18px] border border-dashed border-black/25 p-8 text-center text-[13px] text-[#625E58]">
                      No visitor contacts captured yet. When shoppers open the storefront on their
                      device, interact, or place an order, their name and mobile number will appear
                      here immediately.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {filteredVisitors.map((visitor) => (
                        <div
                          key={visitor.id}
                          className="rounded-[18px] border border-black/12 bg-[#FAF8F4]/80 p-4 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2 pb-2 border-b border-dashed border-black/20">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[15px] font-medium text-[#111111] truncate">
                                  {visitor.name}
                                </span>
                                <span
                                  className={`font-cap text-[9px] px-2 py-0.5 rounded-full border ${
                                    visitor.source === 'order'
                                      ? 'bg-[#111111] text-white border-[#111111]'
                                      : visitor.source === 'interaction'
                                      ? 'bg-[#EAE5DC] text-[#111111] border-black/25'
                                      : 'bg-white text-[#625E58] border-black/20'
                                  }`}
                                >
                                  {visitor.source === 'order'
                                    ? 'ORDERED'
                                    : visitor.source === 'interaction'
                                    ? 'INTERACTED'
                                    : 'FIRST VISIT'}
                                </span>
                              </div>
                              <a
                                href={`tel:${visitor.phone}`}
                                className="inline-flex items-center gap-1.5 font-cap text-[12px] text-[#111111] mt-1 no-underline hover:underline tabular-nums"
                              >
                                <Phone className="w-3 h-3" />
                                <span>{visitor.phone}</span>
                              </a>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleDeleteVisitor(visitor.id)}
                              aria-label={`Remove contact ${visitor.name}`}
                              className="w-[30px] h-[30px] rounded-full bg-white border border-black/20 text-[#625E58] hover:text-red-700 hover:border-red-700 flex items-center justify-center shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="text-[12px] text-[#111111]">
                            <span className="font-cap text-[9.5px] text-[#625E58] mr-1.5">
                              LAST ACTION:
                            </span>
                            {visitor.lastAction}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#625E58] tabular-nums pt-0.5">
                            <span>
                              {visitor.deviceSummary} · {visitor.interactionsCount} event
                              {visitor.interactionsCount === 1 ? '' : 's'}
                              {visitor.orderCount > 0 ? ` · ${visitor.orderCount} order(s)` : ''}
                            </span>
                            <span>Last active: {visitor.lastSeenAt}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: INVENTORY, FULL DETAILS & 3-IMAGE MANAGER */}
              {activeTab === 'inventory' && (
                <div className="p-5 sm:p-6 space-y-7">
                  {/* Add New Mobile + 3 Verification Images Form */}
                  <form
                    onSubmit={handleAddMobileSubmit}
                    noValidate
                    className="rounded-[20px] bg-[#FAF8F4] border border-black/12 p-4 sm:p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-dashed border-black/20">
                      <div className="flex items-center gap-2">
                        <PackagePlus className="w-4 h-4 text-[#111111]" />
                        <h3 className="font-display-light text-[20px] leading-none text-[#111111] m-0">
                          ADD NEW MOBILE &amp; 3 VERIFICATION PHOTOS
                        </h3>
                      </div>
                      <span className="font-cap text-[10px] text-[#625E58]">
                        UPLOAD LOCAL PHOTOS, PASTE HTTPS URL, OR PICK STUDIO PRESET
                      </span>
                    </div>

                    {formError && (
                      <div role="alert" className="rounded-[12px] bg-red-50 border border-red-200 px-3.5 py-2 text-[12px] text-red-800">
                        {formError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label htmlFor="portal-brand" className="block font-cap text-[10px] text-[#625E58] mb-1">
                          BRAND
                        </label>
                        <select
                          id="portal-brand"
                          value={newForm.brandId}
                          onChange={(e) => setNewForm({ ...newForm, brandId: e.target.value as BrandId })}
                          className="w-full h-9 px-2.5 rounded-[10px] bg-white border border-black/20 text-[13px]"
                        >
                          {brands.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name} ({b.models.length})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="portal-name" className="block font-cap text-[10px] text-[#625E58] mb-1">
                          MODEL NAME *
                        </label>
                        <input
                          id="portal-name"
                          type="text"
                          value={newForm.name}
                          onChange={(e) => setNewForm({ ...newForm, name: e.target.value })}
                          placeholder="e.g. iPhone 16 Pro Max"
                          className="w-full h-9 px-2.5 rounded-[10px] bg-white border border-black/20 text-[13px]"
                        />
                      </div>

                      <div>
                        <label htmlFor="portal-cat" className="block font-cap text-[10px] text-[#625E58] mb-1">
                          CATEGORY
                        </label>
                        <select
                          id="portal-cat"
                          value={newForm.category}
                          onChange={(e) => setNewForm({ ...newForm, category: e.target.value as PhoneCategory })}
                          className="w-full h-9 px-2.5 rounded-[10px] bg-white border border-black/20 text-[13px]"
                        >
                          {PHONE_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="portal-year" className="block font-cap text-[10px] text-[#625E58] mb-1">
                          RELEASE YEAR
                        </label>
                        <input
                          id="portal-year"
                          type="number"
                          value={newForm.releaseYear}
                          onChange={(e) => setNewForm({ ...newForm, releaseYear: e.target.value })}
                          className="w-full h-9 px-2.5 rounded-[10px] bg-white border border-black/20 text-[13px] tabular-nums"
                        />
                      </div>

                      <div>
                        <label htmlFor="portal-p1" className="block font-cap text-[10px] text-[#625E58] mb-1">
                          1ST-HAND RETAIL (₹) *
                        </label>
                        <input
                          id="portal-p1"
                          type="number"
                          value={newForm.firstHandPrice}
                          onChange={(e) => setNewForm({ ...newForm, firstHandPrice: e.target.value })}
                          className="w-full h-9 px-2.5 rounded-[10px] bg-white border border-black/20 text-[13px] tabular-nums"
                        />
                      </div>

                      <div>
                        <label htmlFor="portal-p2" className="block font-cap text-[10px] text-[#625E58] mb-1">
                          2ND-HAND PRICE (₹) *
                        </label>
                        <input
                          id="portal-p2"
                          type="number"
                          value={newForm.secondHandPrice}
                          onChange={(e) => setNewForm({ ...newForm, secondHandPrice: e.target.value })}
                          className="w-full h-9 px-2.5 rounded-[10px] bg-white border border-black/20 text-[13px] tabular-nums"
                        />
                      </div>

                      <div>
                        <label htmlFor="portal-storage" className="block font-cap text-[10px] text-[#625E58] mb-1">
                          BASE STORAGE
                        </label>
                        <select
                          id="portal-storage"
                          value={newForm.baseStorage}
                          onChange={(e) => setNewForm({ ...newForm, baseStorage: e.target.value })}
                          className="w-full h-9 px-2.5 rounded-[10px] bg-white border border-black/20 text-[13px]"
                        >
                          <option value="128GB">128GB</option>
                          <option value="256GB">256GB</option>
                          <option value="512GB">512GB</option>
                        </select>
                      </div>

                      <div>
                        <label htmlFor="portal-stock" className="block font-cap text-[10px] text-[#625E58] mb-1">
                          STOCK UNITS
                        </label>
                        <input
                          id="portal-stock"
                          type="number"
                          value={newForm.inStockCount}
                          onChange={(e) => setNewForm({ ...newForm, inStockCount: e.target.value })}
                          className="w-full h-9 px-2.5 rounded-[10px] bg-white border border-black/20 text-[13px] tabular-nums"
                        />
                      </div>

                      <div>
                        <label htmlFor="portal-display" className="block font-cap text-[10px] text-[#625E58] mb-1">
                          DISPLAY
                        </label>
                        <input
                          id="portal-display"
                          type="text"
                          value={newForm.display}
                          onChange={(e) => setNewForm({ ...newForm, display: e.target.value })}
                          className="w-full h-9 px-2.5 rounded-[10px] bg-white border border-black/20 text-[13px]"
                        />
                      </div>

                      <div>
                        <label htmlFor="portal-cpu" className="block font-cap text-[10px] text-[#625E58] mb-1">
                          PROCESSOR
                        </label>
                        <input
                          id="portal-cpu"
                          type="text"
                          value={newForm.processor}
                          onChange={(e) => setNewForm({ ...newForm, processor: e.target.value })}
                          className="w-full h-9 px-2.5 rounded-[10px] bg-white border border-black/20 text-[13px]"
                        />
                      </div>

                      <div>
                        <label htmlFor="portal-cam" className="block font-cap text-[10px] text-[#625E58] mb-1">
                          CAMERA SYSTEM
                        </label>
                        <input
                          id="portal-cam"
                          type="text"
                          value={newForm.camera}
                          onChange={(e) => setNewForm({ ...newForm, camera: e.target.value })}
                          className="w-full h-9 px-2.5 rounded-[10px] bg-white border border-black/20 text-[13px]"
                        />
                      </div>

                      <div>
                        <label htmlFor="portal-batt" className="block font-cap text-[10px] text-[#625E58] mb-1">
                          BATTERY &amp; FINISH
                        </label>
                        <input
                          id="portal-batt"
                          type="text"
                          value={newForm.batteryHealth}
                          onChange={(e) => setNewForm({ ...newForm, batteryHealth: e.target.value })}
                          className="w-full h-9 px-2.5 rounded-[10px] bg-white border border-black/20 text-[13px]"
                        />
                      </div>
                    </div>

                    {/* 3 Verification Photo Slots */}
                    <div className="pt-2 border-t border-dashed border-black/20 space-y-2.5">
                      <div className="flex items-center gap-1.5 font-cap text-[10px] text-[#111111]">
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>3 CUSTOMER VERIFICATION IMAGES (PRESET, HTTPS URL, OR FILE UPLOAD)</span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {newForm.photos.map((slot, idx) => (
                          <div key={`new-photo-${idx}`} className="rounded-[14px] bg-white border border-black/12 p-3 space-y-2">
                            <div className="flex items-center gap-2.5">
                              <img
                                src={isSafeImageUrl(slot.url) ? slot.url : STUDIO_IMAGE_PRESETS[0].url}
                                alt={`Verification preview ${idx + 1}`}
                                referrerPolicy="no-referrer"
                                className="w-12 h-12 rounded-[10px] object-cover bg-[#EAE5DC] border border-black/10 shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <input
                                  type="text"
                                  value={slot.label}
                                  aria-label={`Photo ${idx + 1} label`}
                                  onChange={(e) => {
                                    const next = [...newForm.photos] as [GallerySlot, GallerySlot, GallerySlot];
                                    next[idx] = { ...next[idx], label: e.target.value };
                                    setNewForm({ ...newForm, photos: next });
                                  }}
                                  placeholder={`Photo 0${idx + 1} label`}
                                  className="w-full h-7 px-2 rounded-[8px] bg-[#FAF8F4] border border-black/15 text-[11px]"
                                />
                              </div>
                            </div>

                            <select
                              aria-label={`Choose studio preset for photo ${idx + 1}`}
                              value={
                                STUDIO_IMAGE_PRESETS.some((p) => p.url === slot.url) ? slot.url : '__custom__'
                              }
                              onChange={(e) => {
                                if (e.target.value === '__custom__') return;
                                const next = [...newForm.photos] as [GallerySlot, GallerySlot, GallerySlot];
                                next[idx] = { ...next[idx], url: e.target.value };
                                setNewForm({ ...newForm, photos: next });
                              }}
                              className="w-full h-8 px-2 rounded-[8px] bg-[#FAF8F4] border border-black/15 text-[11px]"
                            >
                              {STUDIO_IMAGE_PRESETS.map((p) => (
                                <option key={p.url} value={p.url}>
                                  Preset: {p.label}
                                </option>
                              ))}
                              <option value="__custom__">Custom URL / Uploaded File</option>
                            </select>

                            <div className="flex items-center gap-1.5">
                              <input
                                type="url"
                                value={slot.url.startsWith('data:image/') ? '' : slot.url}
                                aria-label={`Paste HTTPS image URL for photo ${idx + 1}`}
                                onChange={(e) => {
                                  const next = [...newForm.photos] as [GallerySlot, GallerySlot, GallerySlot];
                                  next[idx] = { ...next[idx], url: e.target.value };
                                  setNewForm({ ...newForm, photos: next });
                                }}
                                placeholder="https://... or upload ->"
                                className="flex-1 min-w-0 h-8 px-2 rounded-[8px] bg-white border border-black/15 text-[11px]"
                              />
                              <label className="h-8 px-2.5 rounded-[8px] bg-[#111111] text-white font-cap text-[9px] inline-flex items-center gap-1 cursor-pointer shrink-0 hover:bg-black/85">
                                <Upload className="w-3 h-3" />
                                <span>UPLOAD</span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp"
                                  className="sr-only"
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (!file) return;
                                    try {
                                      const dataUrl = await readCompressedImageFile(file);
                                      const next = [...newForm.photos] as [GallerySlot, GallerySlot, GallerySlot];
                                      next[idx] = { ...next[idx], url: dataUrl };
                                      setNewForm({ ...newForm, photos: next });
                                    } catch (err) {
                                      setFormError((err as Error).message);
                                    }
                                  }}
                                />
                              </label>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={busyAction}
                        className="min-h-[40px] px-5 rounded-[12px] bg-[#111111] text-white font-cap text-[11px] inline-flex items-center gap-2 hover:bg-black/85 disabled:opacity-50"
                      >
                        <PackagePlus className="w-4 h-4" />
                        <span>PUBLISH MOBILE TO CATALOG</span>
                      </button>
                    </div>
                  </form>

                  {/* Live Inventory Table */}
                  <div className="space-y-3.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <h3 className="font-display-light text-[22px] leading-none text-[#111111] m-0">
                        EDIT EXISTING MOBILES, PRICING &amp; VERIFICATION PHOTOS
                      </h3>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label="Filter inventory by brand"
                          value={invBrandFilter}
                          onChange={(e) => setInvBrandFilter(e.target.value as BrandId | 'all')}
                          className="h-[36px] px-3 rounded-full bg-[#FAF8F4] border border-black/15 font-cap text-[10px]"
                        >
                          <option value="all">ALL BRANDS ({totalModels})</option>
                          {brands.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name} ({b.models.length})
                            </option>
                          ))}
                        </select>
                        <input
                          type="search"
                          value={invQuery}
                          onChange={(e) => setInvQuery(e.target.value)}
                          placeholder="Search model..."
                          aria-label="Filter inventory models"
                          className="h-[36px] px-3.5 rounded-full bg-[#FAF8F4] border border-black/15 text-[12px]"
                        />
                      </div>
                    </div>

                    <div className="overflow-x-auto rounded-[18px] border border-black/12">
                      <table className="w-full border-collapse text-left text-[13px] min-w-[820px]">
                        <thead>
                          <tr className="bg-[#FAF8F4] border-b border-black/10 font-cap text-[10px] text-[#625E58]">
                            <th className="py-2.5 px-4 font-normal">MOBILE &amp; PHOTOS</th>
                            <th className="py-2.5 px-3 font-normal">1ST-HAND (₹)</th>
                            <th className="py-2.5 px-3 font-normal">2ND-HAND (₹)</th>
                            <th className="py-2.5 px-3 font-normal">STOCK</th>
                            <th className="py-2.5 px-4 font-normal text-right">ACTIONS</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/8">
                          {inventoryRows.map(({ brand, model }) => {
                            const draft = drafts[model.id] ?? {
                              firstHandPrice: String(model.firstHandPrice),
                              secondHandPrice: String(model.secondHandPrice),
                              inStockCount: String(model.inStockCount),
                            };
                            const photosCount = getPhoneGallery(model).length;
                            const isDirty =
                              Number(draft.firstHandPrice) !== model.firstHandPrice ||
                              Number(draft.secondHandPrice) !== model.secondHandPrice ||
                              Number(draft.inStockCount) !== model.inStockCount;
                            const justSaved = savedModelId === model.id;

                            return (
                              <tr key={model.id} className="bg-white hover:bg-[#FAF8F4]/60">
                                <td className="py-2.5 px-4">
                                  <div className="flex items-center gap-3">
                                    <img
                                      src={model.imageUrl}
                                      alt=""
                                      referrerPolicy="no-referrer"
                                      className="w-10 h-10 rounded-[10px] object-cover bg-[#EAE5DC] border border-black/10 shrink-0"
                                    />
                                    <div className="min-w-0">
                                      <div className="font-cap text-[10px] text-[#625E58]">
                                        {brand.name} · {photosCount} PHOTOS · {model.releaseYear}
                                      </div>
                                      <div className="font-medium text-[#111111] truncate max-w-[200px]">
                                        {model.name}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3">
                                  <input
                                    type="number"
                                    aria-label={`1st-hand price for ${model.name}`}
                                    value={draft.firstHandPrice}
                                    onChange={(e) =>
                                      setDrafts((prev) => ({
                                        ...prev,
                                        [model.id]: { ...draft, firstHandPrice: e.target.value },
                                      }))
                                    }
                                    className="w-[86px] h-8 px-2 rounded-[8px] bg-[#FAF8F4] border border-black/15 text-[12px] tabular-nums"
                                  />
                                </td>
                                <td className="py-2.5 px-3">
                                  <input
                                    type="number"
                                    aria-label={`2nd-hand price for ${model.name}`}
                                    value={draft.secondHandPrice}
                                    onChange={(e) =>
                                      setDrafts((prev) => ({
                                        ...prev,
                                        [model.id]: { ...draft, secondHandPrice: e.target.value },
                                      }))
                                    }
                                    className="w-[86px] h-8 px-2 rounded-[8px] bg-[#FAF8F4] border border-black/15 text-[12px] font-medium tabular-nums"
                                  />
                                </td>
                                <td className="py-2.5 px-3">
                                  <input
                                    type="number"
                                    aria-label={`Stock for ${model.name}`}
                                    value={draft.inStockCount}
                                    onChange={(e) =>
                                      setDrafts((prev) => ({
                                        ...prev,
                                        [model.id]: { ...draft, inStockCount: e.target.value },
                                      }))
                                    }
                                    className="w-[62px] h-8 px-2 rounded-[8px] bg-[#FAF8F4] border border-black/15 text-[12px] tabular-nums"
                                  />
                                </td>
                                <td className="py-2.5 px-4 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openFullEditor(brand, model)}
                                      className="h-[32px] px-2.5 rounded-[9px] bg-[#F4F1EA] border border-black/20 text-[#111111] font-cap text-[10px] inline-flex items-center gap-1 hover:border-black"
                                    >
                                      <Edit3 className="w-3 h-3" />
                                      <span>DETAILS &amp; PHOTOS</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handleQuickSaveRow(model)}
                                      className={`h-[32px] px-2.5 rounded-[9px] font-cap text-[10px] inline-flex items-center gap-1 border ${
                                        justSaved
                                          ? 'bg-emerald-900 text-white border-emerald-900'
                                          : isDirty
                                          ? 'bg-[#111111] text-white border-[#111111]'
                                          : 'bg-white text-[#111111] border-black/25 hover:border-black'
                                      }`}
                                    >
                                      {justSaved ? <Check className="w-3 h-3" /> : <Save className="w-3 h-3" />}
                                      <span>{justSaved ? 'SAVED' : 'SAVE'}</span>
                                    </button>

                                    <button
                                      type="button"
                                      disabled={brand.models.length <= 1}
                                      onClick={() => handleRemoveMobile(brand.id, model.id, model.name)}
                                      aria-label={`Remove ${model.name}`}
                                      className="h-[32px] px-2.5 rounded-[9px] bg-white border border-black/20 text-[#625E58] hover:text-red-700 hover:border-red-700 disabled:opacity-35 inline-flex items-center gap-1 font-cap text-[10px]"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      <span>REMOVE</span>
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* SUB-MODAL: FULL MOBILE DETAILS & 3-PHOTO EDITOR */}
          {editModal && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Edit details and verification photos for ${editModal.name}`}
              className="fixed inset-0 z-[1250] bg-black/45 flex items-center justify-center p-3 sm:p-6"
              onClick={(e) => {
                if (e.target === e.currentTarget) setEditModal(null);
              }}
            >
              <form
                onSubmit={handleSaveFullEdit}
                className="w-full max-w-[760px] max-h-[88vh] overflow-y-auto receipt-scroll rounded-[24px] bg-white border border-black/20 shadow-2xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-center justify-between pb-3 border-b border-dashed border-black/20">
                  <div>
                    <div className="font-cap text-[10px] text-[#625E58]">
                      EDITING {editModal.brandName} LISTING
                    </div>
                    <h3 className="font-display-light text-[24px] leading-none text-[#111111] m-0 mt-1">
                      {editModal.name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditModal(null)}
                    aria-label="Cancel edit"
                    className="w-9 h-9 rounded-full border border-dashed border-black/40 flex items-center justify-center hover:bg-[#111111] hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {editError && (
                  <div role="alert" className="rounded-[12px] bg-red-50 border border-red-200 px-3 py-2 text-[12px] text-red-800">
                    {editError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-cap text-[10px] text-[#625E58] mb-1">MODEL NAME</label>
                    <input
                      type="text"
                      value={editModal.name}
                      onChange={(e) => setEditModal({ ...editModal, name: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-[10px] bg-[#FAF8F4] border border-black/20 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="block font-cap text-[10px] text-[#625E58] mb-1">CATEGORY</label>
                    <select
                      value={editModal.category}
                      onChange={(e) => setEditModal({ ...editModal, category: e.target.value as PhoneCategory })}
                      className="w-full h-9 px-2.5 rounded-[10px] bg-[#FAF8F4] border border-black/20 text-[13px]"
                    >
                      {PHONE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-cap text-[10px] text-[#625E58] mb-1">RELEASE YEAR</label>
                    <input
                      type="number"
                      value={editModal.releaseYear}
                      onChange={(e) => setEditModal({ ...editModal, releaseYear: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-[10px] bg-[#FAF8F4] border border-black/20 text-[13px] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-cap text-[10px] text-[#625E58] mb-1">1ST-HAND (₹)</label>
                    <input
                      type="number"
                      value={editModal.firstHandPrice}
                      onChange={(e) => setEditModal({ ...editModal, firstHandPrice: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-[10px] bg-[#FAF8F4] border border-black/20 text-[13px] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-cap text-[10px] text-[#625E58] mb-1">2ND-HAND (₹)</label>
                    <input
                      type="number"
                      value={editModal.secondHandPrice}
                      onChange={(e) => setEditModal({ ...editModal, secondHandPrice: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-[10px] bg-[#FAF8F4] border border-black/20 text-[13px] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-cap text-[10px] text-[#625E58] mb-1">STOCK UNITS</label>
                    <input
                      type="number"
                      value={editModal.inStockCount}
                      onChange={(e) => setEditModal({ ...editModal, inStockCount: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-[10px] bg-[#FAF8F4] border border-black/20 text-[13px] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-cap text-[10px] text-[#625E58] mb-1">DISPLAY</label>
                    <input
                      type="text"
                      value={editModal.display}
                      onChange={(e) => setEditModal({ ...editModal, display: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-[10px] bg-[#FAF8F4] border border-black/20 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="block font-cap text-[10px] text-[#625E58] mb-1">PROCESSOR</label>
                    <input
                      type="text"
                      value={editModal.processor}
                      onChange={(e) => setEditModal({ ...editModal, processor: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-[10px] bg-[#FAF8F4] border border-black/20 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="block font-cap text-[10px] text-[#625E58] mb-1">CAMERA</label>
                    <input
                      type="text"
                      value={editModal.camera}
                      onChange={(e) => setEditModal({ ...editModal, camera: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-[10px] bg-[#FAF8F4] border border-black/20 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="block font-cap text-[10px] text-[#625E58] mb-1">BATTERY HEALTH</label>
                    <input
                      type="text"
                      value={editModal.batteryHealth}
                      onChange={(e) => setEditModal({ ...editModal, batteryHealth: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-[10px] bg-[#FAF8F4] border border-black/20 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="block font-cap text-[10px] text-[#625E58] mb-1">COLOR FINISH</label>
                    <input
                      type="text"
                      value={editModal.colorFinish}
                      onChange={(e) => setEditModal({ ...editModal, colorFinish: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-[10px] bg-[#FAF8F4] border border-black/20 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="block font-cap text-[10px] text-[#625E58] mb-1">RAM</label>
                    <input
                      type="text"
                      value={editModal.ram}
                      onChange={(e) => setEditModal({ ...editModal, ram: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-[10px] bg-[#FAF8F4] border border-black/20 text-[13px]"
                    />
                  </div>
                </div>

                {/* 3 Verification Photo Slots for Existing Mobile */}
                <div className="pt-3 border-t border-dashed border-black/20 space-y-2.5">
                  <div className="font-cap text-[10px] text-[#111111]">
                    3 VERIFICATION IMAGES (CUSTOMERS INSPECT ALL 3 VIEWS)
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {editModal.photos.map((slot, idx) => (
                      <div key={`edit-photo-${idx}`} className="rounded-[14px] bg-[#FAF8F4] border border-black/12 p-3 space-y-2">
                        <div className="flex items-center gap-2">
                          <img
                            src={isSafeImageUrl(slot.url) ? slot.url : STUDIO_IMAGE_PRESETS[0].url}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-[8px] object-cover bg-[#EAE5DC] border border-black/10 shrink-0"
                          />
                          <input
                            type="text"
                            value={slot.label}
                            onChange={(e) => {
                              const next = [...editModal.photos] as [GallerySlot, GallerySlot, GallerySlot];
                              next[idx] = { ...next[idx], label: e.target.value };
                              setEditModal({ ...editModal, photos: next });
                            }}
                            className="flex-1 min-w-0 h-7 px-2 rounded-[8px] bg-white border border-black/15 text-[11px]"
                          />
                        </div>

                        <select
                          value={
                            STUDIO_IMAGE_PRESETS.some((p) => p.url === slot.url) ? slot.url : '__custom__'
                          }
                          onChange={(e) => {
                            if (e.target.value === '__custom__') return;
                            const next = [...editModal.photos] as [GallerySlot, GallerySlot, GallerySlot];
                            next[idx] = { ...next[idx], url: e.target.value };
                            setEditModal({ ...editModal, photos: next });
                          }}
                          className="w-full h-8 px-2 rounded-[8px] bg-white border border-black/15 text-[11px]"
                        >
                          {STUDIO_IMAGE_PRESETS.map((p) => (
                            <option key={p.url} value={p.url}>
                              Preset: {p.label}
                            </option>
                          ))}
                          <option value="__custom__">Custom URL / Uploaded File</option>
                        </select>

                        <div className="flex items-center gap-1.5">
                          <input
                            type="url"
                            value={slot.url.startsWith('data:image/') ? '' : slot.url}
                            onChange={(e) => {
                              const next = [...editModal.photos] as [GallerySlot, GallerySlot, GallerySlot];
                              next[idx] = { ...next[idx], url: e.target.value };
                              setEditModal({ ...editModal, photos: next });
                            }}
                            placeholder="https://..."
                            className="flex-1 min-w-0 h-8 px-2 rounded-[8px] bg-white border border-black/15 text-[11px]"
                          />
                          <label className="h-8 px-2.5 rounded-[8px] bg-[#111111] text-white font-cap text-[9px] inline-flex items-center gap-1 cursor-pointer shrink-0">
                            <Upload className="w-3 h-3" />
                            <span>UPLOAD</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="sr-only"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                try {
                                  const dataUrl = await readCompressedImageFile(file);
                                  const next = [...editModal.photos] as [GallerySlot, GallerySlot, GallerySlot];
                                  next[idx] = { ...next[idx], url: dataUrl };
                                  setEditModal({ ...editModal, photos: next });
                                } catch (err) {
                                  setEditError((err as Error).message);
                                }
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditModal(null)}
                    className="h-[40px] px-4 rounded-[12px] border border-black/25 bg-white text-[#111111] font-cap text-[11px]"
                  >
                    CANCEL
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="h-[40px] px-5 rounded-[12px] bg-[#111111] text-white font-cap text-[11px] hover:bg-black/85 disabled:opacity-50"
                  >
                    SAVE DETAILS &amp; PHOTOS
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
