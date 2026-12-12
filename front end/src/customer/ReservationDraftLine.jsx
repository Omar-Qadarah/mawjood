import { medicinePackFormatters } from './medicine-pack-format';
import { language } from './reservationLocale';

const ar = language === 'ar';
const { strengthFor, sizeFor } = medicinePackFormatters(language);
const number = new Intl.NumberFormat(ar ? 'ar-JO' : 'en-JO', { useGrouping: false });
const wholeAmount = new Intl.NumberFormat(ar ? 'ar-JO' : 'en-JO');
const fractionalAmount = new Intl.NumberFormat(ar ? 'ar-JO' : 'en-JO', { useGrouping: false, minimumIntegerDigits: 3 });

export function draftMedicineName(medicine) {
    return (ar && medicine.name_ar) || medicine.name_en || medicine.name_ar;
}

export function draftPackSpec(medicine) {
    const strength = strengthFor(medicine);
    const units = { tablet: 'قرص', capsule: 'كبسولة', dose: 'جرعة', ml: 'مل' };
    const localized = ar ? strength.replace(/\bper (tablet|capsule|dose|ml)\b/gi,
        (_, unit) => 'لكل ' + units[unit.toLowerCase()]) : strength;
    return [localized, sizeFor(medicine)].filter(Boolean).join(' · ');
}

export function validDraftQuantity(quantity, stock) {
    return /^\d+$/.test(String(quantity)) && Number(quantity) >= 1 && Number(quantity) <= Math.min(stock, 4294967295);
}

export function draftAmount(price, quantity = 1) {
    const [whole, fraction = ''] = String(price).split('.');
    const mills = BigInt(whole + fraction.padEnd(3, '0')) * BigInt(quantity);
    return wholeAmount.format(mills / 1000n) + (ar ? '٫' : '.') + fractionalAmount.format(mills % 1000n);
}

export default function ReservationDraftLine({ listing, quantity, busy, onQuantity, onRemove }) {
    const name = draftMedicineName(listing.medicine);
    const label = ar ? 'الكمية' : 'Quantity';
    const remove = ar ? 'إزالة' : 'Remove';
    const valid = validDraftQuantity(quantity, listing.available_quantity);
    const hint = 'draft-quantity-' + listing.id;

    return <div className="draft-line">
        <div><strong><bdi>{name}</bdi></strong><small>{draftPackSpec(listing.medicine)}</small>
            <small><bdi>{listing.currency} {draftAmount(listing.selling_price)}</bdi> · {ar ? 'للعبوة' : 'per pack'}</small>
        </div>
        <div className="draft-line-controls">
            <label>{label}<input type="text" inputMode="numeric" autoComplete="off" maxLength={10} dir="ltr"
                aria-label={label + ' · ' + name} aria-invalid={!valid} aria-describedby={valid ? undefined : hint}
                disabled={busy} value={typeof quantity === 'number' ? number.format(quantity) : quantity}
                onChange={event => onQuantity(event.target.value.trim().replace(/[٠-٩۰-۹]/g,
                    digit => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(digit) % 10)))} /></label>
            <button type="button" className="draft-secondary" aria-label={remove + ' · ' + name} disabled={busy} onClick={onRemove}>{remove}</button>
        </div>
        <strong><bdi>{valid ? listing.currency + ' ' + draftAmount(listing.selling_price, quantity) : '—'}</bdi></strong>
        {!valid && <small className="draft-error" id={hint}>{listing.available_quantity > 0
            ? (ar ? 'أدخل كمية من ١ إلى ' : 'Enter a quantity from 1 to ') + number.format(listing.available_quantity) + '.'
            : ar ? 'هذه العبوة غير متوفرة حاليًا. أزلها من الحجز.' : 'This pack is currently unavailable. Remove it from the reservation.'}</small>}
    </div>;
}
