import { useLoaderData } from 'react-router';
import { useEffect } from 'react';
import { getPharmacyReservationStock } from '../services/reservations';
import { readReservationDrafts } from './reservationDraft';

export default function useRestoreCart({ cardSelection, user, directScope, setRestored, setKey, persistedDraft,
    setLoadingSelection, setCart, setUnavailable, setSelectionUnavailable, setError }) {
    const listingStart = useLoaderData()?.listingStart;
    useEffect(() => {
        if (!cardSelection || user?.portal !== 'customer') return;
        const request = new AbortController();
        const saved = readReservationDrafts(directScope)[cardSelection.pharmacy];
        if (directScope && saved) {
            setRestored(true);
            if (/^[a-f0-9]{32}$/.test(saved.requestKey)) setKey(saved.requestKey);
        }
        if (persistedDraft && !saved) {
            setLoadingSelection(false);
            return;
        }

        const loadStock = async () => {
            if (!saved) {
                const takeListing = await listingStart;
                const { data } = await (takeListing?.(cardSelection, request.signal)
                    ?? getPharmacyReservationStock(cardSelection.pharmacy, { listing: cardSelection.listing }, request.signal));
                return data;
            }

            const data = [];
            for (let offset = 0; offset < saved.items.length; offset += 100) {
                const listingIds = saved.items.slice(offset, offset + 100).map(item => item.id);
                const batch = await getPharmacyReservationStock(cardSelection.pharmacy, { listing_ids: listingIds }, request.signal);
                data.push(...batch.data);
            }
            return data;
        };
        loadStock()
            .then(data => {
                if (request.signal.aborted) return;
                if (!saved) {
                    if (!data.length) throw new Error('This package is no longer available at the selected pharmacy.');
                    setCart([{ listing: data[0], quantity: 1 }]);
                    return;
                }

                const listings = new Map(data.map(listing => [String(listing.id), listing]));
                setCart(saved.items.filter(item => listings.has(String(item.id))).map(item => ({
                    listing: listings.get(String(item.id)), quantity: item.quantity,
                })));
                setUnavailable(saved.items.filter(item => !listings.has(String(item.id))));
            })
            .catch(exception => {
                if (request.signal.aborted) return;
                setSelectionUnavailable(true);
                setError(exception.message);
            })
            .finally(() => { if (!request.signal.aborted) setLoadingSelection(false); });
        return () => request.abort();
    }, [user, listingStart]);
}
