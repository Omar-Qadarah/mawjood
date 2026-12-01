import { useEffect, useState } from 'react';
import { api } from './api';
import { TablePagination } from './TablePagination';
import { TableFilters } from './TableFilters';
import { TableHead, useTableSort } from './TableSort';
import { Field, Notice, Status } from './ui';
import { useSavedTableFilters } from './useSavedTableFilters';
import { useTableLoader } from './useTableLoader';

const time = new Intl.DateTimeFormat('en-JO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Amman' });

export function activityTime(date) {
    return <time dateTime={date}>{time.format(new Date(date))}</time>;
}

export function activityLabel(action) {
    if (action === 'pharmacy.updated_legacy') return 'Pharmacy updated';
    const label = action.replace(/[._]/g, ' ');
    return label.charAt(0).toUpperCase() + label.slice(1);
}

export function ActivityLog() {
    const [filters, updateFilters, clearFilters] = useSavedTableFilters('activity-log', {
        search: '', action: '', actor: '', page: 1,
    });
    const sort = useTableSort('activity-log', 'when', 'desc');
    const loadTable = useTableLoader();
    const [size, setSize] = useState(20);
    const [response, setResponse] = useState(null);
    const [actions, setActions] = useState([]);

    useEffect(() => {
        const request = new AbortController();
        const query = new URLSearchParams({ page: filters.page, per_page: size, ...sort.params });
        if (filters.search.trim()) query.set('search', filters.search.trim());
        if (filters.action) query.set('action', filters.action);
        if (filters.actor) query.set('actor', filters.actor);

        const cancel = loadTable(filters.search, () => {
            api('/admin/activity-log?' + query, { signal: request.signal })
                .then((result) => {
                    if (request.signal.aborted) return;
                    setActions(result.filters.actions);
                    setResponse({ result });
                })
                .catch((error) => { if (!request.signal.aborted) setResponse({ error: error.message }); });
        });
        return () => { request.abort(); cancel?.(); };
    }, [filters, size, loadTable, sort.params.sort, sort.params.direction]);

    function changeFilters(changes) {
        setResponse(null);
        updateFilters({ page: 1, ...changes });
    }

    const { data = [], meta } = response?.result ?? {};
    const filtered = Boolean(filters.search.trim() || filters.action || filters.actor);
    let emptyMessage = 'Loading activity…';
    if (response?.error) emptyMessage = 'Activity is unavailable.';
    else if (response) emptyMessage = filtered ? 'No activity matches these filters.' : 'No activity recorded.';

    return <section aria-labelledby="activity-heading">
        <div className="page-heading"><div><h1 id="activity-heading">Activity log</h1><p>Recorded changes and who made them. Times are shown in Jordan time.</p></div></div>
        <Notice error>{response?.error}</Notice>
        <div className="panel directory" aria-busy={!response}>
            <TableFilters label="Search activity" search={filters.search} onSearch={(search) => changeFilters({ search })}
                placeholder="Activity, record, or actor" sort={sort} onSortReset={() => changeFilters({})}
                onClear={() => { setResponse(null); clearFilters(); }}>
                <Field label="Activity"><select value={filters.action} onChange={(event) => changeFilters({ action: event.target.value })}>
                    <option value="">All activity</option>
                    {filters.action && !actions.includes(filters.action) && <option value={filters.action}>{activityLabel(filters.action)}</option>}
                    {actions.map((action) => <option key={action} value={action}>{activityLabel(action)}</option>)}
                </select></Field>
                <Field label="Actor"><select value={filters.actor} onChange={(event) => changeFilters({ actor: event.target.value })}>
                    <option value="">All actors</option>
                    <option value="named">Named user</option>
                    <option value="system">System</option>
                    <option value="unrecorded">Actor not recorded</option>
                </select></Field>
            </TableFilters>
            <div className="table-scroll"><table>
                <TableHead columns={[['When', 'when'], ['Activity', 'activity'], ['Record'], ['Status', null, 'table-cell-centered'], ['Actor']]} sort={sort}
                    onSort={() => changeFilters({})} />
                <tbody>{data.length ? data.map((event) => <tr key={event.id}>
                    <td>{activityTime(event.created_at)}</td>
                    <td>{activityLabel(event.action)}</td>
                    <td>{event.subject_name}</td>
                    <td className="table-cell-centered">{event.status ? <Status status={event.status} /> : <span aria-label="No status">—</span>}</td>
                    <td>{event.actor}</td>
                </tr>) : <tr><td className="empty" colSpan="5">{emptyMessage}</td></tr>}</tbody>
            </table></div>
            {meta && <TablePagination meta={meta} pageSize={size} onPageChange={(page) => changeFilters({ page })}
                onPageSizeChange={(value) => { setSize(value); changeFilters({}); }} item="event" items="events" />}
        </div>
    </section>;
}
