// Delivery address form with checks as you type (used at checkout and in My account).
// The same rules are enforced on the server.
import { useState } from 'react';
import { Field, Input, Select } from '@shared/ui';
import { cn } from '@shared/cn';

export interface Address { label?: string; name: string; phone: string; line1: string; city: string; state: string; pincode: string }
export const EMPTY_ADDRESS: Address = { label: 'Home', name: '', phone: '', line1: '', city: '', state: '', pincode: '' };

export const STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

/** "+91 98765-43210" → "9876543210" */
export const cleanPhone = (s: string) => s.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');

export function validateAddress(a: Address): Partial<Record<keyof Address, string>> {
  const e: Partial<Record<keyof Address, string>> = {};
  if (a.name.trim().length < 2 || !/[a-z]/i.test(a.name)) e.name = 'Enter the full name of the person receiving the order';
  if (!/^[6-9]\d{9}$/.test(cleanPhone(a.phone))) e.phone = 'Enter a 10-digit mobile number (starts with 6, 7, 8 or 9)';
  if (a.line1.trim().length < 6) e.line1 = 'Enter house number, street and area';
  if (a.city.trim().length < 2 || /\d/.test(a.city)) e.city = 'Enter your town or city';
  if (!STATES.includes(a.state)) e.state = 'Pick your state';
  if (!/^[1-9]\d{5}$/.test(a.pincode)) e.pincode = 'Enter a 6-digit pincode';
  return e;
}

export function AddressForm({ value, onChange, showErrors, withLabel }: { value: Address; onChange: (a: Address) => void; showErrors?: boolean; withLabel?: boolean }) {
  const [touched, setTouched] = useState<Partial<Record<keyof Address, boolean>>>({});
  const errors = validateAddress(value);
  const err = (k: keyof Address) => ((showErrors || touched[k]) ? errors[k] : undefined);
  const set = (k: keyof Address, v: string) => onChange({ ...value, [k]: v });
  const blur = (k: keyof Address) => () => setTouched((t) => ({ ...t, [k]: true }));
  const bad = (k: keyof Address) => (err(k) ? 'border-rose focus:border-rose focus:ring-rose/20' : '');
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {withLabel && (
        <div className="sm:col-span-2">
          <p className="mb-1.5 text-sm font-medium text-ink-soft dark:text-white/80">Save as</p>
          <div className="flex gap-2">{['Home', 'Work', 'Other'].map((l) => <button key={l} type="button" onClick={() => set('label', l)} aria-pressed={value.label === l} className={cn('rounded-full border px-3.5 py-1.5 text-sm', value.label === l ? 'border-cobalt-500 bg-cobalt-500 text-white' : 'border-paper-line hover:border-ink/30 dark:border-night-line')}>{l}</button>)}</div>
        </div>
      )}
      <Field label="Full name" error={err('name')}><Input data-field="name" className={bad('name')} value={value.name} onChange={(e) => set('name', e.target.value)} onBlur={blur('name')} autoComplete="name" placeholder="Name on the parcel" /></Field>
      <Field label="Mobile number" error={err('phone')} hint="For delivery updates and the courier">
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted">+91</span>
          <Input data-field="phone" className={cn('pl-11 tabular-nums', bad('phone'))} value={value.phone} inputMode="numeric" autoComplete="tel-national" maxLength={10} placeholder="98765 43210"
            onChange={(e) => set('phone', cleanPhone(e.target.value).slice(0, 10))} onBlur={blur('phone')} />
        </div>
      </Field>
      <div className="sm:col-span-2"><Field label="House, street, area" error={err('line1')}><Input data-field="line1" className={bad('line1')} value={value.line1} onChange={(e) => set('line1', e.target.value)} onBlur={blur('line1')} autoComplete="street-address" placeholder="Flat / house no., building, street, landmark" maxLength={200} /></Field></div>
      <Field label="Pincode" error={err('pincode')}><Input data-field="pincode" className={cn('tabular-nums', bad('pincode'))} value={value.pincode} inputMode="numeric" autoComplete="postal-code" maxLength={6} placeholder="6 digits" onChange={(e) => set('pincode', e.target.value.replace(/\D/g, '').slice(0, 6))} onBlur={blur('pincode')} /></Field>
      <Field label="Town / city" error={err('city')}><Input data-field="city" className={bad('city')} value={value.city} onChange={(e) => set('city', e.target.value)} onBlur={blur('city')} autoComplete="address-level2" /></Field>
      <Field label="State" error={err('state')}>
        <Select data-field="state" className={cn('w-full', bad('state'))} value={value.state} onChange={(e) => { set('state', e.target.value); setTouched((t) => ({ ...t, state: true })); }} autoComplete="address-level1">
          <option value="">Select state</option>
          {STATES.map((s) => <option key={s}>{s}</option>)}
        </Select>
      </Field>
    </div>
  );
}

/** Put the cursor on the first wrong field. */
export function focusFirstError(errors: Partial<Record<keyof Address, string>>) {
  const k = (['name', 'phone', 'line1', 'pincode', 'city', 'state'] as const).find((x) => errors[x]);
  if (k) (document.querySelector(`[data-field="${k}"]`) as HTMLElement | null)?.focus();
}
