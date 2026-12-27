// Key by the in-memory navigation object. Browser history stores only the notice flags,
// so reloads and history restores always use the authenticated detail request.
const created = new WeakMap();

export function rememberCreatedReservation(state, accountId, reservation) {
    if (!accountId || reservation.status !== 'pending' || !Array.isArray(reservation.items)) return;
    created.set(state, { accountId, reservation, expires: performance.now() + 10000 });
}

export function createdReservation(state, accountId, id) {
    const entry = created.get(state);
    if (!entry || entry.accountId !== accountId || String(entry.reservation.id) !== String(id)
        || performance.now() >= entry.expires) return null;
    return entry.reservation;
}
