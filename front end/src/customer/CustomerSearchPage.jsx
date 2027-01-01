import MedicineResults from './MedicineResults';
import ReservationDraftFeedback, { useReservationDraft } from './ReservationDraftFeedback';
import '../admin/admin.css';
import './reservation.css';

export default function CustomerSearchPage({ continuation, searchStart }) {
    const startingSearch = new URLSearchParams(window.location.search).get('search')?.trim().slice(0, 150) ?? '';
    const draft = useReservationDraft();

    return <main className="reservation-page medicine-search-page">
        <div className="medicine-search-content">
            <MedicineResults searchStart={searchStart} continuation={continuation} startingSearch={continuation?.items[0].name ?? startingSearch} busy={false} quantityFor={draft.quantityFor} onAdd={draft.add} />
            <ReservationDraftFeedback feedback={draft.feedback} onDismiss={draft.dismiss} />
        </div>
    </main>;
}
