export interface CountryCurrencyInfo {
  country: string;
  countryCode: string;
  callingCode: string;
  currencyCode: string;
  currencySymbol: string;
  currencyName: string;
}

export const PRIMARY_PLATFORM_ADMIN_EMAIL = 'proyocollection@gmail.com';

// Sorted by callingCode length descending inside lookup for longest-prefix matching
export const COUNTRY_CURRENCY_TABLE: CountryCurrencyInfo[] = [
  { country: 'Bangladesh', countryCode: 'BD', callingCode: '+880', currencyCode: 'BDT', currencySymbol: '৳', currencyName: 'Bangladeshi Taka' },
  { country: 'United Arab Emirates', countryCode: 'AE', callingCode: '+971', currencyCode: 'AED', currencySymbol: 'د.إ', currencyName: 'UAE Dirham' },
  { country: 'Saudi Arabia', countryCode: 'SA', callingCode: '+966', currencyCode: 'SAR', currencySymbol: '﷼', currencyName: 'Saudi Riyal' },
  { country: 'Kuwait', countryCode: 'KW', callingCode: '+965', currencyCode: 'KWD', currencySymbol: 'KD', currencyName: 'Kuwaiti Dinar' },
  { country: 'Qatar', countryCode: 'QA', callingCode: '+974', currencyCode: 'QAR', currencySymbol: 'QR', currencyName: 'Qatari Riyal' },
  { country: 'Oman', countryCode: 'OM', callingCode: '+968', currencyCode: 'OMR', currencySymbol: 'RO', currencyName: 'Omani Rial' },
  { country: 'Bahrain', countryCode: 'BH', callingCode: '+973', currencyCode: 'BHD', currencySymbol: 'BD', currencyName: 'Bahraini Dinar' },
  { country: 'Nepal', countryCode: 'NP', callingCode: '+977', currencyCode: 'NPR', currencySymbol: '₨', currencyName: 'Nepalese Rupee' },
  { country: 'Hong Kong', countryCode: 'HK', callingCode: '+852', currencyCode: 'HKD', currencySymbol: 'HK$', currencyName: 'Hong Kong Dollar' },
  { country: 'Taiwan', countryCode: 'TW', callingCode: '+886', currencyCode: 'TWD', currencySymbol: 'NT$', currencyName: 'New Taiwan Dollar' },
  { country: 'Nigeria', countryCode: 'NG', callingCode: '+234', currencyCode: 'NGN', currencySymbol: '₦', currencyName: 'Nigerian Naira' },
  { country: 'Kenya', countryCode: 'KE', callingCode: '+254', currencyCode: 'KES', currencySymbol: 'KSh', currencyName: 'Kenyan Shilling' },
  { country: 'Jordan', countryCode: 'JO', callingCode: '+962', currencyCode: 'JOD', currencySymbol: 'JD', currencyName: 'Jordanian Dinar' },
  { country: 'Ireland', countryCode: 'IE', callingCode: '+353', currencyCode: 'EUR', currencySymbol: '€', currencyName: 'Euro' },
  { country: 'Portugal', countryCode: 'PT', callingCode: '+351', currencyCode: 'EUR', currencySymbol: '€', currencyName: 'Euro' },
  { country: 'Finland', countryCode: 'FI', callingCode: '+358', currencyCode: 'EUR', currencySymbol: '€', currencyName: 'Euro' },
  { country: 'India', countryCode: 'IN', callingCode: '+91', currencyCode: 'INR', currencySymbol: '₹', currencyName: 'Indian Rupee' },
  { country: 'Pakistan', countryCode: 'PK', callingCode: '+92', currencyCode: 'PKR', currencySymbol: 'Rs', currencyName: 'Pakistani Rupee' },
  { country: 'Sri Lanka', countryCode: 'LK', callingCode: '+94', currencyCode: 'LKR', currencySymbol: 'Rs', currencyName: 'Sri Lankan Rupee' },
  { country: 'United Kingdom', countryCode: 'GB', callingCode: '+44', currencyCode: 'GBP', currencySymbol: '£', currencyName: 'British Pound' },
  { country: 'Singapore', countryCode: 'SG', callingCode: '+65', currencyCode: 'SGD', currencySymbol: 'S$', currencyName: 'Singapore Dollar' },
  { country: 'Malaysia', countryCode: 'MY', callingCode: '+60', currencyCode: 'MYR', currencySymbol: 'RM', currencyName: 'Malaysian Ringgit' },
  { country: 'Indonesia', countryCode: 'ID', callingCode: '+62', currencyCode: 'IDR', currencySymbol: 'Rp', currencyName: 'Indonesian Rupiah' },
  { country: 'Philippines', countryCode: 'PH', callingCode: '+63', currencyCode: 'PHP', currencySymbol: '₱', currencyName: 'Philippine Peso' },
  { country: 'Thailand', countryCode: 'TH', callingCode: '+66', currencyCode: 'THB', currencySymbol: '฿', currencyName: 'Thai Baht' },
  { country: 'Vietnam', countryCode: 'VN', callingCode: '+84', currencyCode: 'VND', currencySymbol: '₫', currencyName: 'Vietnamese Dong' },
  { country: 'Japan', countryCode: 'JP', callingCode: '+81', currencyCode: 'JPY', currencySymbol: '¥', currencyName: 'Japanese Yen' },
  { country: 'South Korea', countryCode: 'KR', callingCode: '+82', currencyCode: 'KRW', currencySymbol: '₩', currencyName: 'South Korean Won' },
  { country: 'China', countryCode: 'CN', callingCode: '+86', currencyCode: 'CNY', currencySymbol: '¥', currencyName: 'Chinese Yuan' },
  { country: 'Australia', countryCode: 'AU', callingCode: '+61', currencyCode: 'AUD', currencySymbol: 'A$', currencyName: 'Australian Dollar' },
  { country: 'New Zealand', countryCode: 'NZ', callingCode: '+64', currencyCode: 'NZD', currencySymbol: 'NZ$', currencyName: 'New Zealand Dollar' },
  { country: 'Germany', countryCode: 'DE', callingCode: '+49', currencyCode: 'EUR', currencySymbol: '€', currencyName: 'Euro' },
  { country: 'France', countryCode: 'FR', callingCode: '+33', currencyCode: 'EUR', currencySymbol: '€', currencyName: 'Euro' },
  { country: 'Italy', countryCode: 'IT', callingCode: '+39', currencyCode: 'EUR', currencySymbol: '€', currencyName: 'Euro' },
  { country: 'Spain', countryCode: 'ES', callingCode: '+34', currencyCode: 'EUR', currencySymbol: '€', currencyName: 'Euro' },
  { country: 'Netherlands', countryCode: 'NL', callingCode: '+31', currencyCode: 'EUR', currencySymbol: '€', currencyName: 'Euro' },
  { country: 'Belgium', countryCode: 'BE', callingCode: '+32', currencyCode: 'EUR', currencySymbol: '€', currencyName: 'Euro' },
  { country: 'Austria', countryCode: 'AT', callingCode: '+43', currencyCode: 'EUR', currencySymbol: '€', currencyName: 'Euro' },
  { country: 'Switzerland', countryCode: 'CH', callingCode: '+41', currencyCode: 'CHF', currencySymbol: 'CHF', currencyName: 'Swiss Franc' },
  { country: 'Sweden', countryCode: 'SE', callingCode: '+46', currencyCode: 'SEK', currencySymbol: 'kr', currencyName: 'Swedish Krona' },
  { country: 'Norway', countryCode: 'NO', callingCode: '+47', currencyCode: 'NOK', currencySymbol: 'kr', currencyName: 'Norwegian Krone' },
  { country: 'Denmark', countryCode: 'DK', callingCode: '+45', currencyCode: 'DKK', currencySymbol: 'kr', currencyName: 'Danish Krone' },
  { country: 'Poland', countryCode: 'PL', callingCode: '+48', currencyCode: 'PLN', currencySymbol: 'zł', currencyName: 'Polish Zloty' },
  { country: 'Turkey', countryCode: 'TR', callingCode: '+90', currencyCode: 'TRY', currencySymbol: '₺', currencyName: 'Turkish Lira' },
  { country: 'Egypt', countryCode: 'EG', callingCode: '+20', currencyCode: 'EGP', currencySymbol: 'E£', currencyName: 'Egyptian Pound' },
  { country: 'South Africa', countryCode: 'ZA', callingCode: '+27', currencyCode: 'ZAR', currencySymbol: 'R', currencyName: 'South African Rand' },
  { country: 'Brazil', countryCode: 'BR', callingCode: '+55', currencyCode: 'BRL', currencySymbol: 'R$', currencyName: 'Brazilian Real' },
  { country: 'Mexico', countryCode: 'MX', callingCode: '+52', currencyCode: 'MXN', currencySymbol: 'MX$', currencyName: 'Mexican Peso' },
  { country: 'Argentina', countryCode: 'AR', callingCode: '+54', currencyCode: 'ARS', currencySymbol: 'AR$', currencyName: 'Argentine Peso' },
  { country: 'Russia', countryCode: 'RU', callingCode: '+7', currencyCode: 'RUB', currencySymbol: '₽', currencyName: 'Russian Ruble' },
  { country: 'United States / Canada', countryCode: 'US', callingCode: '+1', currencyCode: 'USD', currencySymbol: '$', currencyName: 'US Dollar' },
];

export interface CurrencyOption {
  code: string;
  symbol: string;
  name: string;
}

// Unique selectable currency list sorted alphabetically by code
export const WORLD_CURRENCIES: CurrencyOption[] = (() => {
  const seen = new Map<string, CurrencyOption>();
  for (const item of COUNTRY_CURRENCY_TABLE) {
    if (!seen.has(item.currencyCode)) {
      seen.set(item.currencyCode, {
        code: item.currencyCode,
        symbol: item.currencySymbol,
        name: item.currencyName,
      });
    }
  }
  // Ensure CAD is available manually even though +1 shares with USD
  if (!seen.has('CAD')) {
    seen.set('CAD', { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar' });
  }
  return Array.from(seen.values()).sort((a, b) => a.code.localeCompare(b.code));
})();

export const DEFAULT_CURRENCY: CurrencyOption = {
  code: 'USD',
  symbol: '$',
  name: 'US Dollar',
};

/**
 * Automatically detect country and currency from an international mobile number.
 * Supports leading "+" or "00" prefixes (e.g., "+8801712345678", "00971501234567", "+1 555 123 4567").
 * Returns null if no calling code matches.
 */
export function detectCountryCurrencyFromPhone(phone: string): CountryCurrencyInfo | null {
  if (!phone) return null;
  let cleaned = phone.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return null;

  if (cleaned.startsWith('00')) {
    cleaned = '+' + cleaned.slice(2);
  }
  if (!cleaned.startsWith('+')) {
    // Also detect common unprefixed BD mobile (01XXXXXXXXX -> 11 digits starting with 01)
    if (/^01[3-9]\d{8}$/.test(cleaned)) {
      return COUNTRY_CURRENCY_TABLE.find((c) => c.callingCode === '+880') || null;
    }
    return null;
  }

  const sorted = [...COUNTRY_CURRENCY_TABLE].sort(
    (a, b) => b.callingCode.length - a.callingCode.length
  );
  for (const entry of sorted) {
    if (cleaned.startsWith(entry.callingCode)) {
      return entry;
    }
  }
  return null;
}

export const CALLING_CODE_OPTIONS: CountryCurrencyInfo[] = [...COUNTRY_CURRENCY_TABLE].sort(
  (a, b) => a.country.localeCompare(b.country)
);

export function getCountryByCode(countryCode: string): CountryCurrencyInfo {
  return (
    COUNTRY_CURRENCY_TABLE.find((c) => c.countryCode === countryCode) ||
    COUNTRY_CURRENCY_TABLE.find((c) => c.countryCode === 'US')!
  );
}

export function combinePhoneWithCountryCode(callingCode: string, localNumber: string): string {
  const cleanedLocal = (localNumber || '').trim().replace(/^\+/, '');
  const code = (callingCode || '').trim();
  if (!cleanedLocal) return '';
  if (!code) return cleanedLocal;
  return `${code}${cleanedLocal.replace(/[\s\-()]/g, '')}`;
}

export function getCurrencyByCode(code?: string): CurrencyOption {
  if (!code) return DEFAULT_CURRENCY;
  const upper = code.toUpperCase().trim();
  return WORLD_CURRENCIES.find((c) => c.code === upper) || DEFAULT_CURRENCY;
}

/**
 * Builds the locked, non-customizable first part of the Company User ID:
 * - If company name is 1 word: take its first letter (uppercase)
 * - If company name is 2+ words: take the first letter of the first two words (uppercase)
 * - Append the last 3 digits of the provided mobile number
 * Example: "Acme" + "+15551234" -> "A234"
 * Example: "Acme Corp" + "+8801712345678" -> "AC678"
 */
export function generateCompanyIdPrefix(companyName: string, mobileNumber: string): string {
  const words = (companyName || '')
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-zA-Z0-9]/g, ''))
    .filter((w) => w.length > 0);

  let letters = '';
  if (words.length === 1) {
    letters = words[0][0].toUpperCase();
  } else if (words.length >= 2) {
    letters = `${words[0][0]}${words[1][0]}`.toUpperCase();
  }

  const digits = (mobileNumber || '').replace(/\D/g, '');
  const lastThree = digits.length >= 3 ? digits.slice(-3) : digits;

  return `${letters}${lastThree}`;
}

export function sanitizeCompanyIdSuffix(suffix: string): string {
  return (suffix || '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 16);
}

export function buildFullCompanyUserId(prefix: string, customSuffix?: string): string {
  const cleanPrefix = (prefix || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const cleanSuffix = sanitizeCompanyIdSuffix(customSuffix || '');
  if (!cleanPrefix) return cleanSuffix;
  if (!cleanSuffix) return cleanPrefix;
  return `${cleanPrefix}-${cleanSuffix}`;
}

export function formatMoney(
  amount: number,
  currencySymbol: string = '$',
  _currencyCode?: string
): string {
  const safeVal = Number.isFinite(amount) ? amount : 0;
  const rounded = Math.round(safeVal * 100) / 100;
  const sym = currencySymbol || '$';
  const formatted = Math.abs(rounded).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return rounded < 0 ? `-${sym}${formatted}` : `${sym}${formatted}`;
}
