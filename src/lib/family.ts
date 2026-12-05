/**
 * A trusted family contact, saved only on the user's own device (localStorage),
 * so "Tell my family" becomes one tap instead of picking a contact in WhatsApp.
 */

export interface FamilyContact {
  name: string;
  /** 10-digit Indian mobile number, digits only. */
  phone: string;
}

export const FAMILY_STORAGE_KEY = 'callcheck-family-contact';

/**
 * Accepts the ways people usually write an Indian mobile number
 * ("98765 43210", "+91-9876543210", "09876543210") and returns the 10 digits,
 * or null if it is not a valid Indian mobile number.
 */
export function normalizeIndianMobile(input: string): string | null {
  let digits = input.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

export function callLink(contact: FamilyContact): string {
  return `tel:+91${contact.phone}`;
}

export function whatsAppLink(contact: FamilyContact | null, message: string): string {
  const to = contact ? `91${contact.phone}` : '';
  return `https://wa.me/${to}?text=${encodeURIComponent(message)}`;
}

/** Reads the saved contact; returns null if missing, blocked or damaged. */
export function loadFamilyContact(storage: Pick<Storage, 'getItem'>): FamilyContact | null {
  try {
    const raw = storage.getItem(FAMILY_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const { name, phone } = parsed as Record<string, unknown>;
    const clean = typeof phone === 'string' ? normalizeIndianMobile(phone) : null;
    if (!clean) return null;
    return { name: typeof name === 'string' ? name.trim().slice(0, 40) : '', phone: clean };
  } catch {
    return null;
  }
}
