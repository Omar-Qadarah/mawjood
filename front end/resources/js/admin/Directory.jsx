import { TablePagination } from './TablePagination';
import { TableHead, useTableSort } from './TableSort';
import { PharmacyReviewSummary } from './PharmacyReviewSummary';
import { useEffect, useState } from 'react';
import { api, places } from './api';
import { useTableLoader } from './useTableLoader';
import { useSavedTableFilters } from './useSavedTableFilters';
import { TableFilters } from './TableFilters';
import { PharmacyForm, weekdays } from './PharmacyForm';
import { Details, Field, Icon, LicensePopover, Modal, Notice, RowActions, Status, TableAction } from './ui';

function CustomerForm({ customer, onClose, onSave }) {
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    async function submit(event) {
        event.preventDefault();
        const body = Object.fromEntries(new FormData(event.currentTarget));
        body.is_active = Boolean(body.is_active);
        if (!body.password) delete body.password;
        setBusy(true);
        setError('');
        try {
            await onSave(body);
            onClose();
        } catch (exception) {
            setError(exception.message);
        } finally {
            setBusy(false);
        }
    }

    return <Modal title={customer ? 'Edit customer' : 'Add customer'} onClose={() => { if (!busy) onClose(); }}>
        <form className="form-grid" onSubmit={submit}>
            <div className="wide"><Notice error>{error}</Notice></div>
            <Field label="Name"><input name="name" defaultValue={customer?.name} required maxLength={150} /></Field>
            <Field label="Email"><input type="email" name="email" defaultValue={customer?.email} required maxLength={190} /></Field>
            <Field label="Password" wide><input type="password" name="password" minLength={10} required={!customer} autoComplete="new-password" placeholder={customer ? 'Leave blank to keep the current password' : undefined} /></Field>
            <label className="checkbox"><input type="checkbox" name="is_active" defaultChecked={customer?.is_active ?? true} />Active account</label>
            <footer className="form-actions wide"><button type="button" className="button secondary" onClick={onClose} disabled={busy}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save customer'}</button></footer>
        </form>
    </Modal>;
}

function formatHours(hours) {
    if (!hours) return null;
    if (!Array.isArray(hours)) return Object.entries(hours).map(([day, value]) => day + ' · ' + String(value)).join('\n');
    return hours.map((slot) => (weekdays.find(([day]) => day === slot.day)?.[1] ?? slot.date ?? '') +
        ' · ' + slot.opens_at + '–' + slot.closes_at).join('\n');
}

export function RecordDetails({ entity, record, onClose, onApproved }) {
    const pharmacy = entity === 'pharmacies';
    const memberships = (record.memberships ?? []).map((membership) => (membership.name ?? membership.pharmacy) +
        ' · ' + membership.role + (membership.is_active ? '' : ' (inactive)')).join('\n');
    const values = pharmacy ? {
        'Arabic name': record.name_ar, License: record.license_no, Status: record.status,
        Phone: record.phone, Email: record.email, Governorate: record.governorate,
        City: record.city, Address: record.address, 'Opening hours': formatHours(record.opening_hours), Memberships: memberships,
    } : {
        Email: record.email, Status: record.anonymized_at ? 'Anonymized' : record.is_active ? 'Active' : 'Inactive',
        Joined: new Date(record.created_at).toLocaleDateString(), 'Pharmacy memberships': memberships,
    };

    const pending = pharmacy && record.status === 'pending';

    return <Modal title={pharmacy ? record.name_en : record.name} onClose={onClose} wide={pending}>
        {pending ? <PharmacyReviewSummary key={record.id} application={record} onApproved={onApproved}>
            <Details values={values} />
        </PharmacyReviewSummary> : <Details values={values} />}
        <footer className="form-actions"><button className="button secondary" type="button" onClick={onClose}>Done</button></footer>
    </Modal>;
}

export function Directory({ entity, initialStatus = '', initialGovernorate = '', onClearRoute, onChanged, onDetails, refresh = 0 }) {
    const pharmacy = entity === 'pharmacies';
    const singular = pharmacy ? 'pharmacy' : 'customer';
    const path = '/admin/' + entity;
    const statuses = pharmacy ? ['pending', 'active', 'suspended'] : ['active', 'inactive'];
    const routeFilters = {};
    if (statuses.includes(initialStatus)) routeFilters.status = initialStatus;
    if (pharmacy && Object.hasOwn(places, initialGovernorate)) {
        routeFilters.governorate = initialGovernorate;
        routeFilters.city = '';
    }
    const [filters, updateFilters, resetFilters] = useSavedTableFilters(entity, {
        search: '', status: '', governorate: '', city: '',
    }, routeFilters);
    const sort = useTableSort(entity);
    const [page, setPage] = useState(1);
    const [revision, setRevision] = useState(0);
    const [results, setResults] = useState(null);
    const [message, setMessage] = useState(null);
    const [editor, setEditor] = useState(undefined);
    const [deletion, setDeletion] = useState(null);
    const [busy, setBusy] = useState(false);

    const [pageSize, setPageSize] = useState(20);
    const loadTable = useTableLoader();
    useEffect(() => {
        let current = true;
        const cancel = loadTable(filters.search, async () => {
            const query = new URLSearchParams({ page, per_page: pageSize, ...sort.params });
            Object.entries(filters).forEach(([key, value]) => { if (value.trim()) query.set(key, value.trim()); });
            try {
                const response = await api(path + '?' + query);
                if (current) {
                    if (page > response.meta.last_page) setPage(response.meta.last_page);
                    else setResults(response);
                }
            } catch (error) {
                if (current) setMessage({ error: true, text: error.message });
            }
        });

        return () => { current = false; cancel?.(); };
    }, [loadTable, path, page, filters, revision, refresh, sort.column, sort.direction, sort.params.sort, pageSize]);

    function filter(key, value) {
        setPage(1);
        updateFilters({ [key]: value, ...(key === 'governorate' ? { city: '' } : {}) });
        if (Object.hasOwn(routeFilters, key)) onClearRoute();
    }

    function clearFilters() {
        resetFilters();
        setPage(1);
        onClearRoute();
    }

    async function save(body) {
        await api(editor ? path + '/' + editor.id : path, { method: editor ? 'PATCH' : 'POST', body });
        setMessage({ text: (pharmacy ? 'Pharmacy' : 'Customer') + (editor ? ' updated.' : ' created.') });
        if (!editor) setPage(1);
        setRevision((value) => value + 1);
        onChanged();
    }

    async function remove() {
        setBusy(true);
        try {
            const target = path + '/' + deletion.id;
            await api(pharmacy ? target : target + '/anonymize', { method: pharmacy ? 'DELETE' : 'POST' });
            setDeletion(null);
            setMessage({ text: pharmacy ? 'Pharmacy deleted.' : 'Customer account anonymized.' });
            setRevision((value) => value + 1);
            onChanged();
        } catch (error) {
            setDeletion(null);
            setMessage({ error: true, text: error.message });
        } finally {
            setBusy(false);
        }
    }

    const heading = pharmacy ? 'Pharmacies' : 'Customers';
    const TableForm = pharmacy ? PharmacyForm : CustomerForm;
    return <section>
        <div className="page-heading"><div><h1>{heading}</h1><p>{pharmacy ? 'Review and manage pharmacy listings.' : 'Manage customer accounts and review pharmacy memberships.'}</p></div>
            <button type="button" className="button primary" onClick={() => setEditor(null)}><Icon name="plus" />Add {singular}</button>
        </div>
        <Notice error={message?.error}>{message?.text}</Notice>
        <div className="panel directory">
            <TableFilters onClear={clearFilters} sort={sort} onSortReset={() => setPage(1)} search={filters.search} onSearch={(value) => filter('search', value)} maxLength={100}
                placeholder={pharmacy ? 'Name, license, or city' : 'Name or email'}>
                <Field label="Status"><select value={filters.status} onChange={(event) => filter('status', event.target.value)}>
                    <option value="">All statuses</option>{statuses.map((status) =>
                        <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}</select></Field>
                {pharmacy && <>
                    <Field label="Governorate"><select value={filters.governorate} onChange={(event) => filter('governorate', event.target.value)}>
                        <option value="">All governorates</option>{Object.keys(places).map((name) => <option key={name}>{name}</option>)}</select></Field>
                    <Field label="City"><select disabled={!filters.governorate} value={filters.city} onChange={(event) => filter('city', event.target.value)}>
                        <option value="">All cities</option>{(places[filters.governorate]?.cities ?? []).map((name) => <option key={name}>{name}</option>)}</select></Field>
                </>}
            </TableFilters>
            <div className="table-scroll">
                <table>
                    <TableHead columns={pharmacy ? [["Pharmacy","name"],["License","license","table-license-column"],["City","city","table-cell-centered"],["Status","status","table-cell-centered"],["Members","members","table-cell-centered"],["Actions",null,"table-action-column"]] :
                        [["Customer","name"],["Email","email"],["Status","status","table-cell-centered"],["Memberships","members","table-cell-centered"],["Actions",null,"table-action-column"]]} sort={sort} onSort={() => setPage(1)} />
                    <tbody>
                        {results?.data.length ? results.data.map((entry) => <tr key={entry.id}>
                            <td><strong>{pharmacy ? entry.name_en : entry.name}</strong>{pharmacy && <small className="table-secondary" lang="ar">{entry.name_ar}</small>}</td>
                            {pharmacy
                                ? <td className="table-license-column"><LicensePopover pharmacy={entry.name_en} value={entry.license_no} /></td>
                                : <td>{entry.email || '—'}</td>}
                            {pharmacy && <td className="table-cell-centered">{entry.city}</td>}
                            <td><Status status={pharmacy ? entry.status : entry.anonymized_at ? 'anonymized' : entry.is_active ? 'active' : 'inactive'} /></td>
                            <td className="table-cell-centered">{entry.memberships_count}</td>
                            <td className="table-action-column"><RowActions rowName={pharmacy ? entry.name_en : entry.name}>
                                <TableAction icon={pharmacy && entry.status === 'pending' ? 'reservations' : 'view'}
                                    label={pharmacy && entry.status === 'pending' ? 'Review application for ' + entry.name_en : 'View ' + (pharmacy ? entry.name_en : entry.name)}
                                    onClick={() => onDetails(entity, entry.id)} />
                                {entry.anonymized_at ? [] : [
                                    <TableAction key="edit" icon="edit" label={'Edit ' + (pharmacy ? entry.name_en : entry.name)} onClick={() => setEditor(entry)} />,
                                    <TableAction key="remove" icon="delete" label={pharmacy ? 'Delete ' + entry.name_en : 'Anonymize ' + entry.name} onClick={() => setDeletion(entry)} />,
                                ]}
                            </RowActions></td>
                        </tr>) : <tr><td className="empty" colSpan={pharmacy ? 6 : 5}>{results ? 'No matching ' + entity + '.' : 'Loading ' + entity + '…'}</td></tr>}
                    </tbody>
                </table>
            </div>
            {results && <TablePagination meta={results.meta} pageSize={pageSize} onPageChange={setPage}
                onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />}
        </div>
        {editor !== undefined && <TableForm pharmacy={editor} customer={editor} onClose={() => setEditor(undefined)} onSave={save} />}
        {deletion && <Modal title={pharmacy ? 'Delete pharmacy?' : 'Anonymize customer account?'} onClose={() => { if (!busy) setDeletion(null); }}>
            <p>{pharmacy ? deletion.name_en + ' can only be deleted if it has no memberships or operational records.' : 'This permanently clears ' + deletion.name + '’s personal details and disables sign-in. Reservations and audit history are kept.'}</p>
            <footer className="form-actions"><button className="button secondary" onClick={() => setDeletion(null)} disabled={busy}>Cancel</button>
                <button className="button danger" onClick={remove} disabled={busy}>{pharmacy ? 'Delete pharmacy' : 'Anonymize account'}</button></footer>
        </Modal>}
    </section>;
}
