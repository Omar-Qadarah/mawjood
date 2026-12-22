// Repeating a reservation never increases a shared line beyond the larger requested quantity.
export function mergeDraftItems(existing, requested) {
    const lines = new Map(existing.map(item => [String(item.id), item]));
    for (const { id, name, quantity } of requested) {
        const key = String(id);
        lines.set(key, { id, name, quantity: Math.max(lines.get(key)?.quantity ?? 0, quantity) });
    }
    return [...lines.values()];
}
