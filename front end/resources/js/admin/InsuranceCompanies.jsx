import { useEffect, useState } from 'react';
import { listAdminInsurers, saveInsurer } from '../services/insurance';
import { Field, Modal, Notice, Status, TableAction } from './ui';

export default function InsuranceCompanies() {
    const [result, setResult] = useState(null);
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [revision, setRevision] = useState(0);
    const [editing, setEditing] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        const request = new AbortController();
        listAdminInsurers({ search, page }, request.signal)
            .then(setResult)
            .catch(exception => { if (!request.signal.aborted) setError(exception.message); });
        return () => request.abort();
    }, [search, page, revision]);

    async function save(event) {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        setBusy(true);
        setError('');
        try {
            await saveInsurer(editing.id, editing.id
                ? { name: fields.get('name'), is_active: fields.has('active') }
                : { name: fields.get('name') });
            setEditing(null);
            setRevision(value => value + 1);
        } catch (exception) {
            setError(exception.message);
        } finally {
            setBusy(false);
        }
    }

    return <>
        <header className="page-heading">
            <div><h1>Insurance companies</h1><p>Manage the insurers pharmacy owners can list.</p></div>
            <button className="button primary" onClick={() => { setError(''); setEditing({}); }}>Add insurer</button>
        </header>
        {!editing && <Notice error>{error}</Notice>}
        <section className="panel">
            <div className="table-filters">
                <Field label="Search insurers"><input type="search" maxLength={120} value={search}
                    onChange={event => { setSearch(event.target.value); setPage(1); }} /></Field>
            </div>
            <div className="table-wrap"><table>
                <thead><tr><th scope="col">Insurance company</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
                <tbody>{result?.data.map(insurer => <tr key={insurer.id}>
                    <td>{insurer.name}</td>
                    <td><Status status={insurer.is_active ? 'active' : 'inactive'} /></td>
                    <td><TableAction icon="edit" label={`Edit ${insurer.name}`} onClick={() => { setError(''); setEditing(insurer); }} /></td>
                </tr>)}</tbody>
            </table></div>
            {result?.data.length === 0 && <p className="empty">No insurance companies found.</p>}
            {result && <div className="pagination">
                <button className="button secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
                <span>Page {page} of {result.last_page}</span>
                <button className="button secondary" disabled={page >= result.last_page} onClick={() => setPage(page + 1)}>Next</button>
            </div>}
        </section>
        {editing && <Modal title={editing.id ? 'Edit insurer' : 'Add insurer'} onClose={() => { if (!busy) setEditing(null); }}>
            <Notice error>{error}</Notice>
            <form className="record-form" onSubmit={save}>
                <Field label="Company name"><input name="name" defaultValue={editing.name} maxLength={120} required /></Field>
                {editing.id && <label className="checkbox"><input type="checkbox" name="active" defaultChecked={editing.is_active} />Active</label>}
                <footer className="form-actions"><button className="button primary" disabled={busy}>Save insurer</button></footer>
            </form>
        </Modal>}
    </>;
}
