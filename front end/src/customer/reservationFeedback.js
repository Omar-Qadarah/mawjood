// The bell still records these events. Only skip a second popup for this tab's own action.
const recent = new Map();

export function rememberReservationFeedback(id, event) {
    const key = event + ':' + id;
    clearTimeout(recent.get(key));
    recent.set(key, setTimeout(() => recent.delete(key), 30000));
}

export function alreadyAnnounced({ reservation_id, event }) {
    return recent.has(event + ':' + reservation_id);
}
