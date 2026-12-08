/**
 * Offline "AI": a rule-based intent reader + planner.
 * Used when no GEMINI_API_KEY is set, or as a fallback if Gemini is down.
 * It understands the main shop goals in English and simple Hinglish.
 */
import type { Entities, GoalContext, Intent, PlannedStep } from '../types';
import { parseDateRange, parseUntil } from '../dates';
import { addDays, ymd } from '../../lib/format';

const CATEGORY_WORDS: [string, RegExp][] = [
  ['headphones', /head ?phones?|headsets?/],
  ['earbuds', /ear ?buds?|airdopes|\btws\b|airpods|\bbuds\b/],
  ['speakers', /speakers?/],
  ['smartwatches', /smart ?watch(es)?|\bwatch(es)?\b/],
  ['phones', /\b(smart)?phones?\b|\bmobiles?\b/],
  ['laptops', /laptops?|notebooks?|macbook/],
  ['tablets', /tablets?|ipads?|\btabs?\b/],
  ['accessories', /accessor(y|ies)|chargers?|power ?banks?|cables?|\bmouse\b|keyboards?/],
];

const num = (s: string) => {
  const m = s.replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(k|thousand|hazaar|hazar|lakh)?/i);
  if (!m) return undefined;
  const mult = { k: 1000, thousand: 1000, hazaar: 1000, hazar: 1000, lakh: 100000 }[(m[2] ?? '').toLowerCase() as 'k'] ?? 1;
  return Number(m[1]) * mult;
};

export function extractEntities(goal: string, known: { brands: string[] } = { brands: [] }): Entities {
  const t = ' ' + goal.toLowerCase().replace(/₹|rs\.?|inr|rupees?/g, ' rs ').replace(/\s+/g, ' ') + ' ';
  const e: Entities = {};
  const money = '(?:rs\\s*)?([\\d,]+(?:\\.\\d+)?\\s*(?:k|thousand|hazaar|hazar|lakh)?)';
  const above = t.match(new RegExp(`(?:above|over|more than|greater than|at least|>=?|min(?:imum)?)\\s*${money}`)) ?? t.match(new RegExp(`${money}\\s*(?:rs\\s*)?(?:se (?:upar|zyada|jyada|adhik)|and above|\\+)`));
  if (above) e.minAmount = num(above[1]);
  const below = t.match(new RegExp(`(?:below|under|less than|<=?|max(?:imum)?|upto)\\s*${money}`)) ?? t.match(new RegExp(`${money}\\s*(?:rs\\s*)?se kam`));
  if (below) e.maxAmount = num(below[1]);

  const order = t.match(/(?:order|ord)\s*(?:no\.?|number)?\s*#?\s*(\d{3,6})\b/) ?? t.match(/#(\d{3,6})\b/);
  if (order) e.orderNo = Number(order[1]);

  const pct = t.match(/(\d{1,2}(?:\.\d+)?)\s*(?:%|percent|per cent|pratishat)/);
  if (pct) e.percent = Number(pct[1]);
  const flatOff = t.match(/rs\s*([\d,]+)\s*(?:off|discount|ki chhoot|kam)/);
  if (flatOff && !pct) e.amount = num(flatOff[1]);

  const range = parseDateRange(t);
  Object.assign(e, range);
  const until = parseUntil(t);
  if (until) e.until = until;

  for (const [cat, rx] of CATEGORY_WORDS) if (rx.test(t)) { e.category = cat; break; }
  const brands = known.brands.filter((b) => new RegExp(`\\b${b.toLowerCase().replace(/[-]/g, '[- ]?')}\\b`).test(t));
  if (brands.length) e.brands = brands;

  for (const st of ['delivered', 'shipped', 'packed', 'placed', 'cancelled']) if (new RegExp(`\\b${st}\\b`).test(t)) { e.orderStatus = st; break; }
  if (/\bfail(ed|ing)?\b/.test(t)) e.paymentStatus = 'failed';
  if (/\b(upi)\b/.test(t)) e.method = 'upi';
  else if (/\b(card|cards)\b/.test(t) && !/coupon card/.test(t)) e.method = 'card';
  else if (/net ?banking/.test(t)) e.method = 'netbanking';

  const cancelled = t.match(/(\d+)\s*\+?\s*(?:or more\s+)?cancel/);
  if (cancelled) {
    e.minCancelled = Number(cancelled[1]);
    if (e.minAmount === e.minCancelled) delete e.minAmount; // "3+ cancelled" is a count, not ₹3
  }

  const stockTo = t.match(/stock\s*(?:of\s+.+?\s+)?(?:to|=|ko)\s*(\d+)/) ?? t.match(/(\d+)\s*(?:units|pieces|pcs)/);
  if (stockTo) e.stockValue = Number(stockTo[1]);
  const within = t.match(/(?:next|within|in)\s+(\d{1,2})\s*(?:days|din)/);
  if (within) e.days = Number(within[1]);
  else if (/this week|is hafte|7 days/.test(t) && /run out|khatam|forecast/.test(t)) e.days = 7;

  const code = goal.match(/\b(?:coupon|code)\s+([A-Z0-9]{4,20})\b/i) ?? goal.match(/\b([A-Z]{3,}[0-9]{1,4})\b/);
  if (code && code[1].toUpperCase() === code[1] && /[A-Z]/.test(code[1])) e.couponCode = code[1].toUpperCase();

  // Customer name: "Rahul's", "customer Rahul", "for Rahul", "Rahul ka/ki/ke"
  const name = goal.match(/\b([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)'s\b/) ?? goal.match(/\bcustomer\s+([A-Za-z]+(?:\s[A-Z][a-z]+)?)/i) ?? goal.match(/\b([A-Za-z]+)\s+(?:ka|ki|ke)\s+(?:order|refund|payment)/i) ?? goal.match(/\b(?:for|to|of)\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\b/);
  if (name) {
    // Drop command words that may start the match ("Refund Rahul's" -> "Rahul")
    const STOP = /^(all|the|order|orders|my|our|this|these|those|them|last|next|yesterday|today|sunday|monday|tuesday|wednesday|thursday|friday|saturday|headphones?|products?|customers?|payments?|refund|retry|block|unblock|email|mail|cancel|show|find|list|give|put|send|mark|compare|get|open)$/i;
    const words = name[1].split(' ').filter((w) => !STOP.test(w));
    if (words.length) e.customerName = words.join(' ');
  }

  // Product name for single-product changes: "price of JBL Flip 6 to 9999"
  const prod = goal.match(/(?:price|stock)\s+of\s+(.+?)\s+(?:to|=|ko)\s/i);
  if (prod) e.productName = prod[1];
  if (/export|download|csv|excel/.test(t)) e.export = true;
  const names = compareNames(goal);
  if (names.length) e.productNames = names;
  return e;
}

/**
 * Product names in a compare goal: "Compare boAt Rockerz 450, JBL Tune 510BT and Sony WH-CH520",
 * "JBL Flip 6 vs boAt Stone 1200", "compare these three products: A and B".
 */
export function compareNames(goal: string): string[] {
  let body = goal.match(/\b(?:compare|mukabla(?: karo)?|difference between)\b\s*(.*)$/i)?.[1];
  if (!body && /\s(?:vs\.?|versus)\s/i.test(goal)) body = goal;
  if (!body) return [];
  body = body
    .replace(/[?.!]+$/, '')
    .replace(/\b(?:side by side|for me|and tell me (?:which|what).*|which (?:one )?is better.*|kaun sa (?:accha|behtar).*|karo|please)\b/gi, ' ')
    .replace(/^\s*(?:(?:these|those|this|the|following|my)\b)?\s*(?:(?:two|three|four|five|2|3|4|5)\b)?\s*(?:(?:products?|items?|phones?|models?)\b)?\s*[:-]?\s*/i, '');
  return body
    .split(/\s*,\s*|\s+and\s+|\s+aur\s+|\s+vs\.?\s+|\s+versus\s+|\s+with\s+|\s*&\s*|\s+or\s+/i)
    .map((x) => x.trim())
    .filter((x) => x.length >= 2 && !/^(these|those|them|this|selected|products?|items?|sales|revenue)$/i.test(x));
}

const has = (t: string, rx: RegExp) => rx.test(t);

export function offlineIntent(goal: string, ctx: GoalContext, known: { brands: string[] }): Intent {
  const t = goal.toLowerCase();
  const entities = extractEntities(goal, known);
  const usesSelection = !!ctx.selected?.length && /\b(these|this|selected|them|those|inhe|inko|ye|yeh)\b/.test(t);
  const usesLastResult = !usesSelection && !!ctx.lastResult && /\b(them|those|they|unhe|unko|same customers|these customers)\b/.test(t);
  let intent = 'unknown';
  // "Why did this payment fail?" is a diagnosis, even when it starts with "find" or "show".
  if (has(t, /\b(why|reason|kyu|kyun|kyon|what went wrong|what happened|explain|diagnose)\b/) && has(t, /pay|txn|transaction|fail|#\d|\b\d{3,6}\b/)) {
    if (!entities.orderNo) { const n = t.match(/\b(\d{3,6})\b/); if (n) entities.orderNo = Number(n[1]); }
    return { intent: 'explain_payment', entities, confidence: 0.85, usesSelection, usesLastResult };
  }
  // "Compare A, B and C" (specific products) vs "compare sales of boAt vs JBL" (a sales report)
  if (has(t, /compare|\bvs\.?\b|versus|mukabla|difference between/) && !has(t, /sales|revenue|report|units sold|kamai|bikri/)) {
    const names = entities.productNames ?? [];
    const lower = known.brands.map((b) => b.toLowerCase());
    const onlyBrands = names.length >= 2 && names.every((n) => lower.includes(n.toLowerCase()));
    if (!onlyBrands) return { intent: 'compare_products', entities, confidence: 0.85, usesSelection: !!ctx.selected?.length && ctx.selectedType === 'product' && /\b(these|this|selected|them|those|ye|yeh|inhe)\b/.test(t), usesLastResult };
  }
  // Questions ("find / show / which ...") are lookups, never changes.
  const isQuery = /^(show|find|list|which|who|how many|get me|give me a list)\b/.test(t.trim()) || /\b(dikhao|batao)\b/.test(t);
  if (isQuery && !has(t, /run out|out of stock|khatam|forecast|compare|sales|revenue|report/)) {
    intent = has(t, /payment/) ? 'find_payments' : has(t, /customer|buyers?|users?\b/) ? 'find_customers' : has(t, /order/) ? 'find_orders' : 'find_products';
    return { intent, entities, confidence: 0.8, usesSelection, usesLastResult };
  }
  if (has(t, /retry|re-try|dobara|phir se|again/) && has(t, /payment|txn|transaction|these|them|inhe/)) intent = 'retry_payments';
  else if (has(t, /refund|paise wapas|money back|return the money/) && !has(t, /^(show|list|find|which|how many)/)) intent = 'refund_order';
  else if (has(t, /\bunblock\b/)) intent = 'unblock_customers';
  else if (has(t, /\bblock\b|ban\b/)) intent = 'block_customers';
  else if (has(t, /email|e-mail|mail\b|message|sorry/) && has(t, /them|customer|those|unhe|these|sorry/)) intent = 'email_customers';
  else if (has(t, /expire|deactivate|band karo|end (the )?coupon|stop coupon/) && has(t, /coupon|code/)) intent = 'expire_coupon';
  else if (has(t, /coupon|promo code|discount code/) && has(t, /create|make|bana|new|add|give|generate/)) intent = 'create_coupon';
  else if (has(t, /\boff\b|discount|sale|chhoot|chhut|sasta/) && (entities.percent || entities.amount)) intent = 'discount_products';
  else if (has(t, /price|daam|keemat/) && has(t, /increase|decrease|raise|lower|reduce|change|set|badha|ghata|kam|update|make/)) intent = 'change_price';
  else if (has(t, /run out|out of stock|khatam|forecast|stock (will|left)|running low|kab tak/)) intent = 'forecast_stock';
  else if (has(t, /stock|inventory|restock|units/) && has(t, /set|add|update|increase|make|restock|badha|to \d/)) intent = 'update_stock';
  else if (has(t, /\bcancel\b/) && has(t, /order|these|this/)) intent = 'cancel_order';
  else if (has(t, /mark|status|move/) && entities.orderStatus && (entities.orderNo || usesSelection)) intent = 'update_order_status';
  else if (has(t, /compare|vs\.?|versus|mukabla/) && (entities.brands?.length ?? 0) >= 1) intent = 'compare_sales';
  else if (has(t, /sales|revenue|report|kamai|bikri|best selling|top selling/)) intent = 'sales_report';
  else if (has(t, /payment/)) intent = 'find_payments';
  else if (has(t, /customer|users?\b|buyers?/)) intent = 'find_customers';
  else if (has(t, /order/)) intent = 'find_orders';
  else if (has(t, /product|item/) || entities.category || entities.brands) intent = 'find_products';
  if (usesSelection && intent === 'unknown') intent = { order: 'find_orders', payment: 'retry_payments', product: 'find_products', customer: 'find_customers', refund: 'find_orders' }[ctx.selectedType ?? 'order']!;
  return { intent, entities, confidence: intent === 'unknown' ? 0.2 : 0.85, usesSelection, usesLastResult };
}

export interface OfflinePlan { steps: PlannedStep[]; notes: string[]; question?: { text: string; options: string[] } }

export const EXAMPLE_GOALS = [
  'Retry all failed payments from yesterday above ₹2,000',
  'Refund order #1042 fully',
  'Put 10% off on all headphones till Sunday',
  'Which products will run out this week?',
  'Block customers with 3+ cancelled orders this month',
  'Compare sales of boAt vs JBL last 30 days and export',
  'Compare boAt Rockerz 450, JBL Tune 510BT and Sony WH-CH520',
  'Find why the payment for order #2455 failed',
];

export function offlinePlan(goal: string, intent: Intent, ctx: GoalContext): OfflinePlan {
  const e = intent.entities;
  const notes: string[] = [];
  const steps: PlannedStep[] = [];
  const sel = intent.usesSelection ? ctx.selected ?? [] : [];
  const add = (action: string, input: Record<string, unknown>) => steps.push({ action, input: JSON.parse(JSON.stringify(input)) });
  const dates = () => {
    if (e.from) return { from: e.from, to: e.to };
    notes.push('No date given, so I used the last 7 days.');
    return { from: ymd(addDays(new Date(), -6)), to: ymd(new Date()) };
  };

  switch (intent.intent) {
    case 'retry_payments': {
      if (sel.length && ctx.selectedType === 'payment') {
        add('highlight', { ids: sel, label: 'selected payments' });
        add('retryPayment', { paymentIds: sel });
      } else if (e.orderNo) {
        const f = { status: 'failed', q: String(e.orderNo) };
        add('searchPayments', f);
        add('navigate', { page: 'payments', filters: f });
        add('highlight', { ids: '$1.ids', label: 'failed payment' });
        add('retryPayment', { paymentIds: '$1.ids' });
      } else {
        const d = dates();
        const f = { status: 'failed', ...d, minAmount: e.minAmount, maxAmount: e.maxAmount, method: e.method };
        add('searchPayments', f);
        add('navigate', { page: 'payments', filters: f });
        add('highlight', { ids: '$1.ids', label: 'failed payments' });
        add('retryPayment', { paymentIds: '$1.ids' });
      }
      break;
    }
    case 'refund_order': {
      if (sel.length && (ctx.selectedType === 'order' || !ctx.selectedType)) {
        for (const id of sel.slice(0, 10)) add('createRefund', { orderId: id, amount: e.amount });
        if (sel.length > 10) notes.push('Only the first 10 selected orders are refunded in one goal.');
      } else if (e.orderNo) {
        add('getOrder', { orderId: e.orderNo });
        add('createRefund', { orderId: e.orderNo, amount: /full|pura|poora|complete/i.test(goal) ? undefined : e.amount ?? e.maxAmount });
      } else if (e.customerId) {
        add('searchOrders', { customerId: e.customerId, status: 'placed,packed,shipped,delivered' });
        add('navigate', { page: 'orders', filters: { customerId: e.customerId } });
        add('createRefund', { orderId: '$1.ids.0', amount: e.amount });
        notes.push("I will refund the customer's latest paid order.");
      } else {
        return { steps: [], notes, question: { text: 'Which order should I refund? Type the order number, e.g. 1042.', options: [] } };
      }
      break;
    }
    case 'discount_products':
    case 'change_price': {
      const up = /increase|raise|badha|up by|more/i.test(goal);
      const percent = e.percent !== undefined ? (intent.intent === 'discount_products' || !up ? -e.percent : e.percent) : undefined;
      const setPrice = !percent && !e.amount ? Number(goal.replace(/,/g, '').match(/(?:to|=|ko)\s*(?:₹|rs\.?)?\s*(\d{2,7})/i)?.[1]) || undefined : undefined;
      if (e.productName && setPrice) {
        add('searchProducts', { q: e.productName });
        add('updateProduct', { productId: '$1.ids.0', price: setPrice });
        break;
      }
      if (/coupon|code/i.test(goal)) return offlinePlan(goal, { ...intent, intent: 'create_coupon' }, ctx);
      if (sel.length && ctx.selectedType === 'product') {
        add('bulkUpdatePrice', { productIds: sel, percent, amount: e.amount ? (up ? e.amount : -e.amount) : undefined, setPrice, until: e.until });
        break;
      }
      const f = { category: e.category, brand: e.brands?.join(','), q: !e.category && !e.brands ? e.productName : undefined };
      if (!f.category && !f.brand && !f.q) return { steps: [], notes, question: { text: 'Which products? Name a category (like headphones) or a brand.', options: ['All headphones', 'All earbuds', 'All speakers', 'All smartwatches'] } };
      add('searchProducts', f);
      add('navigate', { page: 'products', filters: f });
      add('highlight', { ids: '$1.ids', label: 'products' });
      add('bulkUpdatePrice', { productIds: '$1.ids', percent, amount: e.amount ? (up ? e.amount : -e.amount) : undefined, setPrice, until: e.until });
      if (e.until) notes.push(`The sale ends automatically on ${new Date(e.until).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.`);
      break;
    }
    case 'create_coupon': {
      const value = e.percent ?? e.amount ?? 10;
      if (!e.percent && !e.amount) notes.push('No amount given, so I used 10% off.');
      add('createCoupon', { code: e.couponCode, type: e.amount && !e.percent ? 'flat' : 'percent', value, categories: e.category ? [e.category] : undefined, validTo: e.until ?? new Date(addDays(new Date(), 7).setHours(23, 59, 0, 0)).toISOString(), minOrder: e.minAmount });
      add('navigate', { page: 'coupons' });
      break;
    }
    case 'expire_coupon': {
      if (!e.couponCode) return { steps: [], notes, question: { text: 'Which coupon code should I expire?', options: [] } };
      add('expireCoupon', { code: e.couponCode });
      add('navigate', { page: 'coupons' });
      break;
    }
    case 'forecast_stock': {
      add('forecastStock', { days: e.days ?? 7, category: e.category });
      add('showChart', { title: `Days of stock left (next ${e.days ?? 7} days)`, type: 'bar', rows: '$1.rows', xKey: 'name', yKeys: ['daysLeft'] });
      add('navigate', { page: 'reports', filters: { tab: 'forecast' } });
      if (e.export) add('exportCSV', { rows: '$1.rows', filename: 'stock-forecast.csv' });
      break;
    }
    case 'update_stock': {
      const set = e.stockValue;
      const addN = Number(goal.match(/add\s+(\d+)/i)?.[1]) || undefined;
      if (e.productName && set !== undefined) {
        add('searchProducts', { q: e.productName });
        add('updateProduct', { productId: '$1.ids.0', stock: set });
      } else {
        const f = sel.length ? null : { category: e.category, brand: e.brands?.join(','), maxStock: /low|kam|running out/i.test(goal) ? 10 : undefined };
        if (f) {
          add('searchProducts', f);
          add('navigate', { page: 'products', filters: f });
          add('highlight', { ids: '$1.ids', label: 'products' });
        }
        add('bulkUpdateStock', { productIds: f ? '$1.ids' : sel, set: addN ? undefined : set ?? 50, add: addN });
      }
      break;
    }
    case 'block_customers':
    case 'unblock_customers': {
      const block = intent.intent === 'block_customers';
      if (sel.length && ctx.selectedType === 'customer') {
        add('blockCustomer', { customerIds: sel, blocked: block });
        break;
      }
      if (e.customerId) {
        add('blockCustomer', { customerIds: [e.customerId], blocked: block });
        break;
      }
      const f = block
        ? { minCancelled: e.minCancelled ?? 3, from: e.from ?? ymd(new Date(new Date().getFullYear(), new Date().getMonth(), 1)), to: e.to ?? ymd(new Date()) }
        : { blocked: true };
      add('searchCustomers', f);
      add('navigate', { page: 'customers', filters: f });
      add('highlight', { ids: '$1.ids', label: 'customers' });
      add('blockCustomer', { customerIds: '$1.ids', blocked: block });
      break;
    }
    case 'email_customers': {
      const target = sel.length && ctx.selectedType === 'customer' ? sel : intent.usesLastResult ? '$last.customerIds' : e.customerId ? [e.customerId] : null;
      if (!target) return { steps: [], notes, question: { text: 'Who should I email? Select customers on screen, or run a goal that finds customers first.', options: [] } };
      if (/sorry|apolog|coupon|maafi/i.test(goal)) {
        add('createCoupon', { type: 'percent', value: e.percent ?? 10, validTo: new Date(addDays(new Date(), 14).setHours(23, 59, 0, 0)).toISOString() });
        add('sendEmail', { customerIds: target, template: 'apology', coupon: '$1.code' });
        if (!e.percent) notes.push('I used a 10% sorry coupon valid for 14 days.');
      } else if (/payment|retried/i.test(goal)) add('sendEmail', { customerIds: target, template: 'payment_retry' });
      else add('sendEmail', { customerIds: target, template: 'custom', subject: 'A message from GoalPilot Gadgets', body: goal.replace(/^(email|mail|message)\s+(them|those customers)\s*/i, '') });
      break;
    }
    case 'cancel_order':
    case 'update_order_status': {
      const targets = sel.length ? sel : e.orderNo ? [String(e.orderNo)] : [];
      if (!targets.length) return { steps: [], notes, question: { text: 'Which order? Type the order number.', options: [] } };
      for (const id of targets.slice(0, 10)) {
        if (intent.intent === 'cancel_order') add('cancelOrder', { orderId: id, reason: 'Cancelled by staff via GoalPilot' });
        else add('updateOrderStatus', { orderId: id, status: e.orderStatus === 'cancelled' ? 'placed' : e.orderStatus });
      }
      add('navigate', { page: 'orders', filters: e.orderNo ? { q: e.orderNo } : {} });
      break;
    }
    case 'compare_sales':
    case 'sales_report': {
      const days = e.days ?? (e.from ? undefined : 30);
      if (!e.from && !e.days) notes.push('No period given, so I used the last 30 days.');
      const brands = e.brands;
      const groupBy = brands && brands.length > 1 ? 'brand' : /category|categories/i.test(goal) ? 'category' : /product|best|top/i.test(goal) ? 'product' : brands?.length === 1 ? 'day' : 'category';
      add('getReport', { report: 'sales', groupBy, brands, categories: e.category ? [e.category] : undefined, from: e.from, to: e.to, days });
      add('showChart', { title: brands?.length ? `Sales: ${brands.join(' vs ')}` : `Sales by ${groupBy}`, type: groupBy === 'day' ? 'line' : 'bar', rows: '$1.rows', xKey: 'key', yKeys: ['revenue'] });
      add('navigate', { page: 'reports', filters: { tab: 'sales', groupBy, brands: brands?.join(','), days } });
      if (e.export) add('exportCSV', { rows: '$1.rows', filename: `sales-${(brands ?? [groupBy]).join('-vs-').toLowerCase()}.csv` });
      break;
    }
    case 'compare_products': {
      // Ticked product rows win when the goal says "these", or when no product names were typed.
      const ticked = ctx.selectedType === 'product' ? ctx.selected ?? [] : [];
      const named = e.productNames?.length ?? 0;
      if (ticked.length && (intent.usesSelection || named < 2)) {
        if (ticked.length < 2) return { steps: [], notes, question: { text: 'Tick at least 2 products to compare, or type their names separated by commas.', options: [] } };
        add('compareProducts', { productIds: ticked.slice(0, 5) });
        if (ticked.length > 5) notes.push('I compared the first 5 selected products.');
      } else if (named >= 2) {
        add('compareProducts', { names: e.productNames!.slice(0, 5) });
        if (e.productNames!.length > 5) notes.push('I compared the first 5 products.');
      } else {
        return {
          steps: [], notes,
          question: {
            text: 'Which products should I compare? Tick 2 to 5 products on the Products page and say "compare these", or type their names separated by commas.',
            options: ['Compare boAt Rockerz 450, JBL Tune 510BT and Sony WH-CH520', 'Compare JBL Flip 6 vs boAt Stone 1200'],
          },
        };
      }
      break;
    }
    case 'explain_payment': {
      const ticked = ctx.selectedType === 'payment' || ctx.selectedType === 'order' ? ctx.selected ?? [] : [];
      if (ticked.length && (intent.usesSelection || !e.orderNo)) {
        for (const id of ticked.slice(0, 5)) add('explainPayment', ctx.selectedType === 'payment' ? { paymentId: id } : { orderId: id });
        if (ticked.length > 5) notes.push('I explained the first 5 selected payments.');
      } else if (e.orderNo) {
        add('explainPayment', { orderNo: e.orderNo });
      } else {
        return { steps: [], notes, question: { text: 'Which payment? Type its order number (e.g. 2455), or select it on the Payments page and ask "why did this fail?".', options: [] } };
      }
      break;
    }
    case 'find_payments': {
      const f = { status: e.paymentStatus ?? (/success/.test(goal) ? 'success' : undefined), from: e.from, to: e.to, minAmount: e.minAmount, maxAmount: e.maxAmount, method: e.method };
      add('searchPayments', f);
      add('navigate', { page: 'payments', filters: f });
      add('highlight', { ids: '$1.ids', label: 'payments' });
      break;
    }
    case 'find_orders': {
      const f = { status: e.orderStatus, customerId: e.customerId, from: e.from, to: e.to, minTotal: e.minAmount, maxTotal: e.maxAmount, orderNo: e.orderNo };
      add('searchOrders', f);
      add('navigate', { page: 'orders', filters: { ...f, customerId: undefined, customer: e.customerName } });
      add('highlight', { ids: '$1.ids', label: 'orders' });
      break;
    }
    case 'find_customers': {
      const f = { name: e.customerId ? undefined : e.customerName, ids: e.customerId ? [e.customerId] : undefined, minSpend: e.minAmount, minCancelled: e.minCancelled, from: e.from, to: e.to };
      add('searchCustomers', f);
      add('navigate', { page: 'customers', filters: { q: e.customerName, minSpend: e.minAmount, minCancelled: e.minCancelled, from: e.from, to: e.to } });
      add('highlight', { ids: '$1.ids', label: 'customers' });
      break;
    }
    case 'find_products': {
      const f = { category: e.category, brand: e.brands?.join(','), maxPrice: e.maxAmount, minPrice: e.minAmount, maxStock: /low stock|out of stock/i.test(goal) ? 10 : undefined };
      add('searchProducts', f);
      add('navigate', { page: 'products', filters: f });
      add('highlight', { ids: '$1.ids', label: 'products' });
      break;
    }
    default:
      return { steps: [], notes, question: { text: "Sorry, I didn't get that. Try one of these goals:", options: EXAMPLE_GOALS.slice(0, 4) } };
  }
  add('summarize', {});
  return { steps, notes };
}

/** Recovery: suggest a different path after an error. */
export function offlineRepair(step: PlannedStep, error: string): { step?: PlannedStep; note: string } | null {
  if (step.action === 'retryPayment' && /timeout|gateway|not responding/i.test(error) && step.input.gateway !== 'backup') {
    return { step: { action: 'retryPayment', input: { ...step.input, gateway: 'backup' } }, note: 'Primary gateway kept timing out, so I switched to the backup gateway.' };
  }
  if (step.action === 'createCoupon' && /already exists/i.test(error)) {
    return { step: { action: 'createCoupon', input: { ...step.input, code: undefined } }, note: 'That coupon code was taken, so I let GoalPilot pick a new code.' };
  }
  return null;
}
