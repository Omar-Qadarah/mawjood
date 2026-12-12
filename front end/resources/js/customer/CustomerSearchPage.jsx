import { createRoot } from 'react-dom/client';
import MedicineResults from './MedicineResults';
import ReservationDraftFeedback, { useReservationDraft } from './ReservationDraftFeedback';
import '../admin/admin.css';
import './reservation.css';

const startingSearch = new URLSearchParams(window.location.search).get('search')?.trim().slice(0, 150) ?? '';

function CustomerSearchPage() {
    const draft = useReservationDraft();

    return <main className="reservation-page medicine-search-page">
        <div className="medicine-search-content">
            <MedicineResults startingSearch={startingSearch} busy={false} quantityFor={draft.quantityFor} onAdd={draft.add} />
            <ReservationDraftFeedback feedback={draft.feedback} onDismiss={draft.dismiss} />
        </div>
    </main>;
}

createRoot(document.getElementById('mawjood-reserve')).render(<CustomerSearchPage />);
