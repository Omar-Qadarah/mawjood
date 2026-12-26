const tableSizes = [10, 20, 50, 100];

// Only store an explicit choice. URL values win for shared links and checkout returns.
export function pageSizePreference(list, sizes = tableSizes, fallback = sizes[0]) {
    const key = 'mawjood.page-size.' + list;
    return {
        read(explicit) {
            if (sizes.includes(Number(explicit))) return Number(explicit);
            try {
                const saved = Number(sessionStorage.getItem(key));
                if (sizes.includes(saved)) return saved;
            } catch { /* Storage can be disabled. */ }
            return fallback;
        },
        save(size) {
            if (sizes.includes(size)) {
                try { sessionStorage.setItem(key, String(size)); } catch { /* Keep the in-memory choice. */ }
            }
            return size;
        },
    };
}
