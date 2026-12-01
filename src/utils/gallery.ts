import type { PhoneGalleryImage, PhoneModel } from '../types/store.ts';

const SAFE_LOCAL_ASSET_RE = /^\/src\/assets\/images\/[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$/;
const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_DATA_URL_LENGTH = 2_000_000; // ~1.5MB binary cap

/**
 * Validates that a supplied image URL is safe to render in an <img src>.
 * Allows only local generated studio assets, https:// URLs, or base64 PNG/JPEG/WebP data URIs.
 * Explicitly blocks javascript:, http:, data:text/html, and SVG payloads.
 */
export function isSafeImageUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;

  if (SAFE_LOCAL_ASSET_RE.test(trimmed)) {
    return true;
  }

  if (trimmed.startsWith('data:image/')) {
    return trimmed.length <= MAX_DATA_URL_LENGTH && SAFE_DATA_IMAGE_RE.test(trimmed);
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Sanitizes a user/admin supplied list of gallery images, discarding unsafe URLs.
 */
export function sanitizeGalleryImages(
  images: unknown,
  fallbackPrimaryUrl: string
): PhoneGalleryImage[] | undefined {
  if (!Array.isArray(images)) return undefined;
  const cleaned: PhoneGalleryImage[] = [];

  for (let i = 0; i < images.length && cleaned.length < 3; i++) {
    const item = images[i] as Partial<PhoneGalleryImage> | null | undefined;
    if (!item || !isSafeImageUrl(item.url)) continue;
    cleaned.push({
      url: item.url.trim(),
      label:
        typeof item.label === 'string' && item.label.trim().length > 0
          ? item.label.trim().slice(0, 42)
          : `View 0${cleaned.length + 1}`,
      accent: typeof item.accent === 'string' ? item.accent.slice(0, 80) : undefined,
      objectPosition:
        typeof item.objectPosition === 'string' ? item.objectPosition.slice(0, 40) : undefined,
      zoomClass: typeof item.zoomClass === 'string' ? item.zoomClass.slice(0, 40) : undefined,
    });
  }

  if (cleaned.length === 0) return undefined;
  if (cleaned.length === 1 && isSafeImageUrl(fallbackPrimaryUrl)) {
    cleaned.push({
      url: cleaned[0].url,
      label: 'Optics & Rear Detail',
      objectPosition: '50% 24%',
      zoomClass: 'scale-[1.28]',
    });
  }
  return cleaned;
}

const COMPLEMENTARY_DETAIL_VIEWS: Record<string, { url: string; label: string }> = {
  '/src/assets/images/phone_apple_titanium_1796014472620.jpg': {
    url: '/src/assets/images/phone_camera_flagship_1796014477096.jpg',
    label: 'Optics & Lens Verification',
  },
  '/src/assets/images/phone_samsung_ultra_1796014472326.jpg': {
    url: '/src/assets/images/phone_apple_titanium_1796014472620.jpg',
    label: 'Frame & Side Profile',
  },
  '/src/assets/images/phone_google_bar_1796014475354.jpg': {
    url: '/src/assets/images/phone_apple_titanium_1796014472620.jpg',
    label: 'Edge & Chassis Check',
  },
  '/src/assets/images/phone_nothing_transparent_1796014473102.jpg': {
    url: '/src/assets/images/phone_google_bar_1796014475354.jpg',
    label: 'Glass Back & Seal Check',
  },
  '/src/assets/images/phone_foldable_clamshell_1796014476529.jpg': {
    url: '/src/assets/images/phone_samsung_ultra_1796014472326.jpg',
    label: 'Hinge & Display Check',
  },
  '/src/assets/images/phone_camera_flagship_1796014477096.jpg': {
    url: '/src/assets/images/phone_samsung_ultra_1796014472326.jpg',
    label: 'Chassis & Port Inspection',
  },
};

/**
 * Always returns 2–3 crisp verification images for any mobile so shoppers can inspect
 * multiple angles/details before ordering. Uses admin-managed galleryImages when present.
 */
export function getPhoneGallery(model: PhoneModel): PhoneGalleryImage[] {
  if (model.galleryImages && model.galleryImages.length >= 2) {
    return model.galleryImages.slice(0, 3);
  }

  const baseUrl = isSafeImageUrl(model.imageUrl)
    ? model.imageUrl
    : '/src/assets/images/phone_apple_titanium_1796014472620.jpg';
  const secondary = COMPLEMENTARY_DETAIL_VIEWS[baseUrl] ?? {
    url: '/src/assets/images/phone_apple_titanium_1796014472620.jpg',
    label: 'Chassis & Frame Check',
  };

  return [
    {
      url: baseUrl,
      label: 'Studio Overview',
      accent: model.imageAccent,
      objectPosition: '50% 50%',
    },
    {
      url: baseUrl,
      label: 'Camera & Finish Close-Up',
      accent: `${model.imageAccent} contrast(1.06)`,
      objectPosition: '50% 24%',
      zoomClass: 'scale-[1.32]',
    },
    {
      url: secondary.url,
      label: secondary.label,
      accent: `${model.imageAccent} brightness(1.02)`,
      objectPosition: '50% 62%',
    },
  ];
}
