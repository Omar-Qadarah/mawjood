export const overlaps = (a, b, gap) => a.x < b.x + b.w + gap - .5 && a.x + a.w + gap - .5 > b.x &&
    a.y < b.y + b.h + gap - .5 && a.y + a.h + gap - .5 > b.y;

// Logical x starts on the right in Arabic and on the left in English.
function freeSpace(card, neighbors, width, gap) {
    let start = 0, end = width - card.w, top = 0;
    for (const other of neighbors) {
        const before = other.x + other.w + gap;
        const after = other.x - card.w - gap;
        const above = other.y + other.h + gap;
        if (above <= card.y + .5) {
            if (card.x < before - .5 && card.x > after + .5) top = Math.max(top, above);
        } else if (other.y < card.y + card.h + gap - .5) {
            if (before <= card.x + .5) start = Math.max(start, before);
            if (after >= card.x - .5) end = Math.min(end, after);
        }
    }
    return { start, end, top };
}

export function compactCards(packed, width, gap) {
    // Give a lower card room to rise before shifting the row above sideways.
    const cards = Object.values(packed).sort((a, b) => b.y - a.y || a.x - b.x);
    const result = { ...packed };
    for (const card of cards) {
        // Restrict each slide to free space that existed when the button was
        // pressed. An earlier move must not pull a whole chain of cards along.
        const others = cards.filter(other => other !== card);
        const initial = freeSpace(card, others, width, gap);
        const neighbors = others.map(other => result[other.key]);
        const current = freeSpace(card, neighbors, width, gap);
        const top = Math.max(initial.top, current.top);
        if (top < card.y - .5) {
            result[card.key] = { ...card, y: top };
            continue;
        }

        const start = Math.max(initial.start, current.start);
        const end = Math.min(initial.end, current.end);
        if (start >= card.x - .5 && end <= card.x + .5) continue;

        // Slide either way if it opens a path upwards. Prefer the shortest
        // horizontal slide for the same height, never crossing another card.
        const stops = [start, end, ...others.flatMap(other => [
            other.x + other.w + gap, other.x - card.w - gap,
        ])];
        let best = card;
        for (const x of stops) {
            if (x < start || x > end || Math.abs(x - card.x) < .5) continue;
            const candidate = { ...card, x };
            const y = Math.max(freeSpace(candidate, others, width, gap).top,
                freeSpace(candidate, neighbors, width, gap).top);
            if (y < best.y - .5 || (y === best.y && Math.abs(x - card.x) < Math.abs(best.x - card.x))) {
                best = { ...candidate, y };
            }
        }
        // A horizontal tie closes the leading gap rather than oscillating
        // between the two ends of the row on repeated clicks.
        if (best === card && start < card.x - .5) best = { ...card, x: start };
        result[card.key] = best;
    }
    return result;
}

// Any highest free position starts at the board edge or directly beyond an existing card.
export function packCards(cards, width, gap, slots = {}) {
    const placed = [];
    const byKey = new Map(cards.map(card => [card.key, card]));
    const anchored = Object.keys(slots).filter(key => byKey.has(key) &&
        Number.isFinite(slots[key]?.x) && Number.isFinite(slots[key]?.y));
    for (const key of anchored) {
        const card = byKey.get(key);
        const x = Math.max(0, Math.min(width - card.w, slots[key].x * width));
        let y = Math.max(0, slots[key].y);
        for (const other of [...placed].sort((a, b) => a.y - b.y)) {
            if (overlaps({ ...card, x, y }, other, gap)) y = other.y + other.h + gap;
        }
        placed.push({ ...card, x, y });
        byKey.delete(key);
    }
    for (const card of byKey.values()) {
        const xs = [0, ...placed.map(other => other.x + other.w + gap)].sort((a, b) => a - b);
        const ys = [0, ...placed.map(other => other.y + other.h + gap)].sort((a, b) => a - b);
        for (const y of ys) {
            const x = xs.find(left => left + card.w <= width + .5 &&
                !placed.some(other => overlaps({ ...card, x: left, y }, other, gap)));
            if (x !== undefined) {
                placed.push({ ...card, x, y });
                break;
            }
        }
    }
    return Object.fromEntries(placed.map(card => [card.key, card]));
}
