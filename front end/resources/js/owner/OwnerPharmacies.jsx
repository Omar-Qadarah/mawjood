import { useEffect, useState } from 'react';
import { places } from '../places';
import { listOwnedPharmacies, registerPharmacy } from '../services/pharmacies';
import { PharmacyForm } from '../admin/PharmacyForm';
import { TableFilters } from '../admin/TableFilters';
import { TablePagination } from '../admin/TablePagination';
import { TableHead, useTableSort } from '../admin/TableSort';
import { useSavedTableFilters } from '../admin/useSavedTableFilters';
import { useTableLoader } from '../admin/useTableLoader';
import { Field, Icon, LicensePopover, Notice, RowActions, Status, TableAction } from '../admin/ui';
import { OwnerPharmacyRecord } from './OwnerPharmacyRecord';

const statuses = [['pending', 'Pending'], ['active', 'Active'], ['suspended', 'Suspended']];
const columns = [['Pharmacy', 'name'], ['License', 'license', 'table-license-column'], ['City', 'city', 'table-cell-centered'],
    ['Status', 'status', 'table-cell-centered'], ['Actions', null, 'table-action-column']];

export function OwnerPharmacies({ pharmacies, selectedPharmacy, applying, onApply, onRegistered, onSaved }) {
    const [record, setRecord] = useState(null);
    const [notice, setNotice] = useState('');
    const [result, setResult] = useState(null);
    const [tableError, setTableError] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);
    const [revision, setRevision] = useState(0);
    const [filters, setFilters, clearFilters] = useSavedTableFilters('owner-pharmacies', { search: '', status: '', governorate: '' });
    const sort = useTableSort('owner-pharmacies');
    const loadTable = useTableLoader();
    const hasPharmacies = pharmacies.length > 0;

    useEffect(() => {
        if (!hasPharmacies) return;
        const request = new AbortController();
        const cancel = loadTable(filters.search, () => {
            setTableError('');
            const query = new URLSearchParams({ page, per_page: pageSize, ...sort.params });
            Object.entries(filters).forEach(([key, value]) => { if (value.trim()) query.set(key, value.trim()); });
            listOwnedPharmacies(query, request.signal)
                .then((response) => {
                    if (request.signal.aborted) return;
                    if (page > response.meta.last_page) setPage(response.meta.last_page);
                    else setResult(response);
                }).catch((error) => { if (!request.signal.aborted) setTableError(error.message); });
        });
        return () => { cancel?.(); request.abort(); };
    }, [hasPharmacies, filters, page, pageSize, sort.column, sort.direction, sort.params.sort, revision, loadTable]);

    function filter(key, value) {
        setPage(1);
        setFilters({ [key]: value });
    }

    async function register(details) {
        const { data } = await registerPharmacy(details);
        onRegistered(data);
        setPage(1);
        clearFilters();
        setRevision(value => value + 1);
        onApply(false);
        setNotice('Pharmacy application submitted.');
    }

    return <section>
        <header className="page-heading">
            <div><h1>My pharmacies</h1><p>Manage your pharmacy details, opening hours, and applications.</p></div>
            {!applying && <button type="button" className="button primary" onClick={() => { setNotice(''); onApply(true); }}>
                <Icon name="plus" size={16} />Register a pharmacy
            </button>}
        </header>
        <Notice>{notice}</Notice>
        {applying ? <>
            <h2 className="owner-management-title">Pharmacy application</h2>
            <PharmacyForm registration inline onSave={register} onClose={() => onApply(false)} />
        </> : <>
            {selectedPharmacy?.status === 'pending' && <section className="owner-approval" aria-label="Application status">
                <span className="stat-icon"><Icon name="activity" /></span>
                <div><h2>Waiting for admin approval</h2>
                    <p>{selectedPharmacy.name_en} will become visible to customers once an administrator approves it.</p></div>
            </section>}
            {!hasPharmacies ? <section className="panel owner-empty">
                <h2>No pharmacies yet</h2>
                <p>Submit a pharmacy application with its license, location, and opening hours for admin review.</p>
            </section> : <div className="panel directory">
                <TableFilters sort={sort} onSortReset={() => setPage(1)} search={filters.search} onSearch={(value) => filter('search', value)}
                    maxLength={100} placeholder="Name, license, or city" onClear={() => { setPage(1); clearFilters(); }}>
                    <Field label="Status"><select aria-label="Status" value={filters.status} onChange={(event) => filter('status', event.target.value)}>
                        <option value="">All statuses</option>{statuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select></Field>
                    <Field label="Governorate"><select aria-label="Governorate" value={filters.governorate} onChange={(event) => filter('governorate', event.target.value)}>
                        <option value="">All governorates</option>{Object.keys(places).map((name) => <option key={name}>{name}</option>)}
                    </select></Field>
                </TableFilters>
                <Notice error>{tableError}</Notice>
                <div className="table-scroll"><table>
                    <TableHead columns={columns} sort={sort} onSort={() => setPage(1)} />
                    <tbody>{!tableError && result?.data.length ? result.data.map(site => <tr key={site.id}>
                        <td><strong>{site.name_en}</strong>{site.name_ar && <small className="table-secondary" lang="ar">{site.name_ar}</small>}</td>
                        <td className="table-license-column"><LicensePopover pharmacy={site.name_en} value={site.license_no} /></td>
                        <td className="table-cell-centered">{site.city}</td>
                        <td className="table-cell-centered"><Status status={site.status} /></td>
                        <td className="table-action-column"><RowActions rowName={site.name_en}>
                            <TableAction icon="view" label={'View ' + site.name_en} onClick={() => setRecord({ id: site.id, editing: false })} />
                            <TableAction icon="edit" label={'Edit ' + site.name_en} onClick={() => { setNotice(''); setRecord({ id: site.id, editing: true }); }} />
                        </RowActions></td>
                    </tr>) : <tr><td className={tableError ? 'empty error-text' : 'empty'} colSpan={columns.length}>
                        {tableError ? 'Pharmacies are unavailable.' : result ? 'No matching pharmacies.' : 'Loading pharmacies…'}
                    </td></tr>}</tbody>
                </table></div>
                {!tableError && result && <TablePagination meta={result.meta} pageSize={pageSize} onPageChange={setPage}
                    onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} item="pharmacy" items="pharmacies" />}
            </div>}
        </>}
        {record && <OwnerPharmacyRecord pharmacyId={record.id} editing={record.editing} onClose={() => setRecord(null)} onSaved={(updated) => {
            onSaved(updated);
            setRevision(value => value + 1);
            setNotice('Pharmacy details and opening hours saved.');
        }} />}
    </section>;
}
