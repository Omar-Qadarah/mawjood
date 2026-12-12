export const isReservationId = value => /^[1-9]\d{0,18}$/.test(value);

export function readReservationSelection(params) {
    const pharmacy = params.get('pharmacy') ?? '';
    const listing = params.get('listing') ?? '';
    return isReservationId(pharmacy) && isReservationId(listing) ? { pharmacy, listing } : null;
}

export function reservationSelectionUrl(selection) {
    return '/reserve?' + new URLSearchParams(selection);
}
