/**
 * Guest demo mode masking (FEATURE_2612_05 / D4 · D5 · D6 · D7 · D9 · D12~D20).
 *
 * **Purpose**: on the web screens only, replace product names · photos · amounts · buyers ·
 *   sellers · free-text bodies with fixed fake values, and block saves · file requests while
 *   demo mode is on.
 * **File**: src/infrastructure/api/demoMask.ts
 *
 * **Usage**:
 *   // axiosInstance request interceptor
 *   const demoBlock = demoBlockMessage(config.method, config.url, config.responseType);
 *   // axiosInstance response interceptor (success bodies only)
 *   return { ...r, data: maskDemoResponse(r.data, r.config.url) };
 *
 * A fake product name looks like 「산뜻한 머그컵 482」.
 *
 * ⚠️ Same original value → same fake value; changing a list order changes every fake name.
 * ⚠️ Browser switch only — not a security boundary.
 * ❌ Do not add demo branches in screen components — mask here only (D12).
 * ❌ Do not mask `name` outside D6 — product-path top positions and the usage masterProducts / listingOptions only.
 */

export const DEMO_SAVE_BLOCKED_MESSAGE = '데모 모드에서는 저장할 수 없습니다';
export const DEMO_FILE_BLOCKED_MESSAGE = '데모 모드에서는 미리보기 · 내려받기를 할 수 없습니다';

export class DemoModeBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DemoModeBlockedError';
  }
}

type DemoNameRule = 'product' | 'option' | null;

const PRODUCT_NAME_KEYS: ReadonlySet<string> = new Set([
  'productName',
  'itemName',
  'masterProductName',
  'listingName',
  'registrationName',
  'masterName',
  'firstProductName',
  'suggestedMasterName',
]);

const OPTION_NAME_KEYS: ReadonlySet<string> = new Set([
  'optionName',
  'masterOptionName',
  'linkedOptionName',
]);

const SELLER_NAME_KEYS: ReadonlySet<string> = new Set([
  'sellerName',
  'payerSellerName',
  'fromSellerName',
  'toSellerName',
  'sellerAName',
  'sellerBName',
  'seller',
]);

const BUYER_NAME_KEYS: ReadonlySet<string> = new Set([
  'receiverName',
  'ordererName',
  'requesterName',
  'authorName',
]);

const MONEY_KEYS: ReadonlySet<string> = new Set([
  'amount',
  'unitPrice',
  'price',
  'cost',
  'grossSales',
  'totalSaving',
  'returnCharge',
  'deliveryChargeOnReturn',
  'totalAmount',
  'thresholdAmount',
  'sellingPrice',
  'freeShipOverAmount',
  'estNetProfit',
  'estFee',
  'deliveryCharge',
  'auctionSellingPrice',
  'ourTotal',
  'serviceFee',
  'salePrice',
  'newPrice',
  'oldPrice',
  'minMarginAmount',
  'marketPrice',
  'marginAmount',
  'margin',
  'lineTotal',
  'ourLineTotal',
  'lineAmount',
  'judgedPrice',
  'systemPrice',
  'fixedCost',
  'finalAmount',
  'feeAmount',
  'estSettlement',
  'costSum',
  'breakEvenPrice',
  'adjustmentTotal',
  'totalSale',
  'totalDiff',
  'shippingFeeCommission',
  'settlementAmount',
  'saleAmount',
  'returnShippingCharge',
  'refundedAmount',
  'platformDiscountAmount',
  'pendingRefundAmount',
  'payoutTotal',
  'paidAmount',
  'expectedDeliveryCost',
  'expectedBoxCost',
  'actualBoxCost',
  'discountAmount',
  'commissionAmount',
]);

// D6 rule 1: product paths whose top-level `name` is a product name.
const PRODUCT_PATH_PREFIXES: readonly string[] = [
  '/api/admin/master-products',
  '/api/products',
  '/api/admin/product-listings',
  '/api/admin/listings',
  '/api/product-listings',
];

// D6 rule 2: product usage (masterProducts / listingOptions).
const USAGE_PATH_PATTERN: RegExp = /^\/api\/products\/\d+\/usage(?:[/?]|$)/;

const INQUIRY_PATH_PREFIX: string = '/api/inquiries';
const CLAIM_PATH_PREFIX: string = '/api/claims';

// R5 ①: requests that pass even in demo mode.
const AUTH_PASS_PATHS: readonly string[] = ['/api/auth/login', '/api/auth/refresh'];

const DEMO_ADJECTIVES: readonly string[] = [
  '산뜻한',
  '포근한',
  '단단한',
  '가벼운',
  '반짝이는',
  '부드러운',
  '깔끔한',
  '든든한',
  '상큼한',
  '은은한',
  '튼튼한',
  '아늑한',
];

const DEMO_NOUNS: readonly string[] = [
  '머그컵',
  '수납함',
  '쿠션',
  '텀블러',
  '도마',
  '바구니',
  '스탠드',
  '담요',
  '접시',
  '화분',
  '수건',
  '거울',
];

const DEMO_SURNAMES: readonly string[] = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임'];

const DEMO_GIVEN_NAMES: readonly string[] = [
  '하늘',
  '서준',
  '지우',
  '민서',
  '도윤',
  '서연',
  '하준',
  '지민',
  '예린',
  '시우',
  '수아',
  '건우',
];

const DEMO_IMAGE_COUNT = 12;

// D7: photo addresses inside any string (`g` flag — use with String.prototype.replace only).
const DEMO_IMAGE_URL_PATTERN: RegExp = /https?:\/\/[^\s"'<>()]+\.(?:jpe?g|png|webp|gif)(?![A-Za-z0-9])(?:\?[^\s"'<>()]*)?/gi;

// R1: FNV-1a 32-bit hash over UTF-16 code units (non-negative integer).
function demoHash(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

// R1: three-digit number derived from the original value (7 -> "007").
function demoNumber(text: string): string {
  return String(demoHash(text) % 1000).padStart(3, '0');
}

function demoLabel(prefix: string, value: string): string {
  return prefix + demoNumber(value);
}

// R2: adjective + noun + three-digit number.
function fakeProductName(original: string): string {
  const h = demoHash(original);
  const adjective = DEMO_ADJECTIVES[Math.floor(h / 1000) % DEMO_ADJECTIVES.length];
  const noun = DEMO_NOUNS[Math.floor(h / 12000) % DEMO_NOUNS.length];
  return `${adjective} ${noun} ${demoNumber(original)}`;
}

// R2: surname + given name (no space, no number).
function fakePersonName(original: string): string {
  const h = demoHash(original);
  return DEMO_SURNAMES[h % DEMO_SURNAMES.length] + DEMO_GIVEN_NAMES[Math.floor(h / 10) % DEMO_GIVEN_NAMES.length];
}

// R4: sign × round(|value| × 37 ÷ 1000) × 10, never -0.
function scaleDemoMoney(value: number): number {
  const scaled = Math.round((Math.abs(value) * 37) / 1000) * 10;
  if (scaled === 0) return 0;
  return value < 0 ? -scaled : scaled;
}

// D6 rule 1: path-segment boundary match (a longer sibling path does not match).
function pathMatches(url: string, prefix: string): boolean {
  return url === prefix || url.startsWith(prefix + '/') || url.startsWith(prefix + '?');
}

// D7 · R8: same photo (part before the first `?`) -> same demo photo.
function demoImageUrl(original: string): string {
  const n = (demoHash(original.split('?')[0]) % DEMO_IMAGE_COUNT) + 1;
  return `${window.location.origin}/demo/${n}.svg`;
}

/** R5: message to block the request with, or null to send it. */
export function demoBlockMessage(
  method: string | undefined,
  url: string | undefined,
  responseType: string | undefined
): string | null {
  if (url !== undefined && AUTH_PASS_PATHS.includes(url)) return null;
  if (responseType === 'blob') return DEMO_FILE_BLOCKED_MESSAGE;
  if ((method ?? 'get').toLowerCase() !== 'get') return DEMO_SAVE_BLOCKED_MESSAGE;
  return null;
}

/** Returns a new masked copy of a success body; the given body is not modified. */
export function maskDemoResponse(body: unknown, url: string | undefined): unknown {
  const path = url ?? '';
  const productRule: DemoNameRule = PRODUCT_PATH_PREFIXES.some((prefix) => pathMatches(path, prefix))
    ? 'product'
    : null;
  const isUsagePath = USAGE_PATH_PATTERN.test(path);
  const isInquiryPath = path.startsWith(INQUIRY_PATH_PREFIX);
  const isClaimPath = path.startsWith(CLAIM_PATH_PREFIX);

  // Rules 1~14: the first matching row wins; null = no row matched (walk the value).
  const ruleValue = (key: string, value: unknown, nameRule: DemoNameRule): string | number | null => {
    const isText = typeof value === 'string' && value !== '';
    if (isText && PRODUCT_NAME_KEYS.has(key)) return fakeProductName(value);
    if (isText && OPTION_NAME_KEYS.has(key)) return demoLabel('옵션 ', value);
    if (isText && SELLER_NAME_KEYS.has(key)) return demoLabel('데모상점 ', value);
    if (isText && BUYER_NAME_KEYS.has(key)) return fakePersonName(value);
    if (isText && key === 'businessRegistration') return '000-00-00000';
    if (isText && key === 'accountAlias') return demoLabel('판매처 ', value);
    if (isText && key === 'vendorId') return demoLabel('DEMO', value);
    if (isText && key === 'alias') return demoLabel('카드 ', value);
    if (MONEY_KEYS.has(key) && typeof value === 'number' && Number.isFinite(value)) {
      return scaleDemoMoney(value);
    }
    if (isText && key === 'content' && isInquiryPath) return '데모용 예시 글입니다.';
    if (isText && key === 'reasonText' && isClaimPath) return '데모용 예시 사유입니다.';
    if (isText && key === 'name' && nameRule === 'product') return fakeProductName(value);
    if (isText && key === 'name' && nameRule === 'option') return demoLabel('옵션 ', value);
    return null;
  };

  // level: root = envelope, data = envelope `data`, inner = anything below.
  // nameRule applies to this object's own `name`; elementRule to the elements of this array.
  const walk = (
    value: unknown,
    level: 'root' | 'data' | 'inner',
    nameRule: DemoNameRule,
    elementRule: DemoNameRule
  ): unknown => {
    if (typeof value === 'string') {
      return value.replace(DEMO_IMAGE_URL_PATTERN, (found) => demoImageUrl(found));
    }
    if (Array.isArray(value)) {
      return value.map((item) => walk(item, 'inner', elementRule, null));
    }
    if (typeof value !== 'object' || value === null) return value;

    const result: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) {
      const masked = ruleValue(key, child, nameRule);
      if (masked !== null) {
        result[key] = masked;
      } else if (level === 'root' && key === 'data') {
        result[key] = walk(child, 'data', productRule, productRule);
      } else if (level === 'data' && key === 'content') {
        result[key] = walk(child, 'inner', null, productRule);
      } else if (level === 'data' && key === 'masterProducts' && isUsagePath) {
        result[key] = walk(child, 'inner', null, 'product');
      } else if (level === 'data' && key === 'listingOptions' && isUsagePath) {
        result[key] = walk(child, 'inner', null, 'option');
      } else {
        result[key] = walk(child, 'inner', null, null);
      }
    }
    return result;
  };

  return walk(body, 'root', null, null);
}

/** R8: true when the url is one of the bundled demo photos. */
export function isDemoImageUrl(url: string): boolean {
  return typeof window !== 'undefined' && url.startsWith(`${window.location.origin}/demo/`);
}
