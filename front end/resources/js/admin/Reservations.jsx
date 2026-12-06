import { TablePagination } from './TablePagination';
import { TableHead, useTableSort } from './TableSort';
import { useEffect, useState } from 'react';
import { places } from '../places';
import { listReservations } from '../services/reservations';
import { useTableLoader } from './useTableLoader';
import { useSavedTableFilters } from './useSavedTableFilters';
import { TableFilters } from './TableFilters';
import { formatReservationTime, ReservationDetails } from './ReservationDetails';
import { CopyableValue, Field, Notice, Status, TableAction } from './ui';

const statuses = ['pending', 'confirmed', 'rejected', 'cancelled', 'completed', 'expired'];

export function Reservations({ initialStatus = '', initialGovernorate = '', initialDeadline = '', initialIssue = '', onClearRoute, pharmacyId }) {
    const ownerView = pharmacyId !== undefined;
    const routeFilters = {};
    if (statuses.includes(initialStatus)) routeFilters.status = initialStatus;
    if (ownerView && initialStatus === 'pending') Object.assign(routeFilters, { search: '', deadline: '' });
    if (Object.hasOwn(places, initialGovernorate)) routeFilters.governorate = initialGovernorate;
    if (initialDeadline) routeFilters.deadline = initialDeadline;
    if (ownerView && initialIssue) Object.assign(routeFilters, { issue: initialIssue, search: '', status: '', deadline: '', page: 1 });
    if (ownerView && initialDeadline) Object.assign(routeFilters, { search: '', status: '', page: 1 });
    const [filter, updateFilters, clearFilters] = useSavedTableFilters(ownerView ? (initialIssue ? 'owner-blocked-reservations' : initialDeadline ? 'owner-' + initialDeadline + '-reservations' : initialStatus === 'pending' ? 'owner-pending-reservations' : 'owner-reservations') : 'reservations', {
        search: '', status: '', governorate: '', deadline: '', issue: '', page: 1,
    }, routeFilters);
    const sort = useTableSort(ownerView ? 'owner-reservations' : 'reservations', filter.deadline ? 'deadline' : undefined);
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    const [selectedReservation, setSelectedReservation] = useState(null);
    const [revision, setRevision] = useState(0);

    const [pageSize, setPageSize] = useState(10);
    const loadTable = useTableLoader();
    useEffect(() => {
        let current = true;
        const cancel = loadTable(filter.search, () => {
            const params = new URLSearchParams({ page: filter.page, per_page: pageSize, ...sort.params });
            if (ownerView) params.set('pharmacy_id', pharmacyId);
            if (filter.status) params.set('status', filter.status);
            if (filter.deadline) params.set('deadline', filter.deadline);
            if (ownerView && filter.issue) params.set('issue', filter.issue);
            if (!ownerView && filter.governorate) params.set('governorate', filter.governorate);
            if (filter.search.trim()) params.set('search', filter.search.trim());

            let movedToLastPage = false;
            listReservations(ownerView, params)
                .then((response) => {
                    if (!current) return;
                    if (filter.page > response.meta.last_page) {
                        movedToLastPage = true;
                        updateFilters({ page: response.meta.last_page });
                    } else {
                        setResult(response);
                    }
                })
                .catch((exception) => { if (current) setError(exception.message); })
                .finally(() => { if (current && !movedToLastPage) setLoading(false); });
        });
        return () => { current = false; cancel?.(); };
    }, [loadTable, filter, sort.column, sort.direction, sort.params.sort, pageSize, ownerView, pharmacyId, revision]);

    function changeFilter(changes) {
        setLoading(true);
        setError('');
        updateFilters({ page: 1, ...changes });
        const clearsShortcut = initialIssue ? Object.hasOwn(changes, 'issue') : Object.keys(changes).some(key => Object.hasOwn(routeFilters, key));
        if (clearsShortcut) onClearRoute?.();
    }

    const rows = result?.data ?? [];
    let emptyText = 'No reservations match these filters.';
    if (loading) emptyText = 'Loading reservations…';
    else if (error) emptyText = 'Reservation results are unavailable.';
    else if (!filter.issue && !filter.deadline && !filter.status && !filter.governorate && !filter.search.trim()) emptyText = 'No reservations have been placed yet.';

    return <section aria-labelledby="reservations-heading">
        <div className="page-heading"><div><h1 id="reservations-heading">Reservations</h1>
            <p>Monitor reservation statuses and deadlines in Jordan time.</p></div></div>
        <Notice error>{error}</Notice>
        <div className="panel directory" aria-busy={loading}>
            <TableFilters sort={sort} onSortReset={() => changeFilter({})} label="Search reservations" search={filter.search} onSearch={(search) => changeFilter({ search })}
                onClear={() => {
                    setLoading(true);
                    setError('');
                    clearFilters();
                    onClearRoute?.();
                }}
                placeholder="Reservation code or pharmacy name">
                {!ownerView && <Field label="Governorate"><select value={filter.governorate} onChange={(event) => changeFilter({ governorate: event.target.value })}>
                    <option value="">All governorates</option>
                    {Object.keys(places).map((name) => <option key={name}>{name}</option>)}
                </select></Field>}
                <Field label="Status"><select value={filter.status} onChange={(event) => changeFilter({ status: event.target.value })}>
                    <option value="">All statuses</option>
                    {statuses.map((status) => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}
                </select></Field>
                {ownerView && <Field label="Issue"><select value={filter.issue} onChange={(event) => changeFilter({ issue: event.target.value })}>
                    <option value="">All reservations</option>
                    <option value="blocked_stock">Blocked by stock</option>
                </select></Field>}
                <Field label="Deadline"><select value={filter.deadline} onChange={event => changeFilter({ deadline: event.target.value })}>
                    <option value="">All deadlines</option>
                    {ownerView && <option value="awaiting_response">Awaiting response</option>}
                    <option value="upcoming">Due within 60 minutes</option>
                </select></Field>
            </TableFilters>
            <div className="table-scroll"><table>
                <TableHead columns={[["Reservation","code"],["Pharmacy","pharmacy"],["Status","status","table-cell-centered"],["Expiry deadline","deadline"],["Actions",null,"table-action-column"]]} sort={sort} onSort={() => changeFilter({})} />
                <tbody>{!loading && !error && rows.length ? rows.map((reservation) => {
                    const isResponseDeadline = reservation.status === 'pending' ||
                        (reservation.status === 'expired' && !reservation.pickup_deadline);
                    const deadline = isResponseDeadline ? reservation.response_deadline :
                        ['confirmed', 'expired'].includes(reservation.status) ? reservation.pickup_deadline : null;
                    return <tr key={reservation.id}>
                        <td><CopyableValue value={reservation.code} copyLabel={'Copy reservation code ' + reservation.code}>
                            <strong>{reservation.code}</strong>
                        </CopyableValue></td>
                        <td>{reservation.pharmacy.name_en}</td>
                        <td><Status status={reservation.status} /></td>
                        <td>{formatReservationTime(deadline)}
                            {deadline && <small className="table-secondary">{isResponseDeadline ? 'Response' : 'Pickup'}</small>}
                        </td>
                        <td className="table-action-column">
                            <TableAction icon="view" label={'View details for reservation ' + reservation.code} title="View details"
                                onClick={() => setSelectedReservation(reservation)} />
                        </td>
                    </tr>;
                }) : <tr><td className={error && !loading ? 'empty error-text' : 'empty'} colSpan="5">{emptyText}</td></tr>}</tbody>
            </table></div>
            {!loading && !error && result?.meta && <TablePagination meta={result.meta} pageSize={pageSize}
                onPageChange={(page) => changeFilter({ page })}
                onPageSizeChange={(size) => { setPageSize(size); changeFilter({ page: 1 }); }}
                item="reservation" items="reservations" />}
        </div>
        {selectedReservation && <ReservationDetails key={selectedReservation.id} reservation={selectedReservation}
            ownerView={ownerView} onClose={() => setSelectedReservation(null)} onUpdated={ownerView ? () => {
                setLoading(true);
                setError('');
                setRevision((current) => current + 1);
            } : undefined} />}
    </section>;
}
