export function readReservationSelection(params) {
    const pharmacy = params.get('pharmacy') ?? '';
    const listing = params.get('listing') ?? '';
    const isId = value => /^[1-9]\d{0,18}$/.test(value);

    return isId(pharmacy) && isId(listing) ? { pharmacy, listing } : null;
}

export function reservationSelectionUrl(selection) {
    return '/reserve?' + new URLSearchParams(selection);
}
