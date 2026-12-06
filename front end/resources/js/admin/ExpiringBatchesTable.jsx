import { TableHead } from './TableSort';
import { RowActions, Status, TableAction } from './ui';

const columns = [["Batch","batch"],["Expiry date","expiry"],["Pharmacy","pharmacy"],["Medicine","medicine"],["On hand","on_hand"],["Status","status","table-cell-centered"],["Details",null,"table-action-column"]];

export function ExpiringBatchesTable({ batches, emptyText, emptyError, onDetails, sort, onSort }) {
    return <div className="table-scroll"><table>
        <caption className="sr-only">Batches expiring within 30 days</caption>
        <TableHead columns={columns} sort={sort} onSort={onSort} />
        <tbody>{batches.length ? batches.map(batch => <tr key={batch.id}>
            <td><strong>{batch.batch_no}</strong></td>
            <td>{batch.expiry_date}</td>
            <td><strong>{batch.item.pharmacy.name_en}</strong><small className="table-secondary">{batch.item.pharmacy.city}</small></td>
            <td><strong>{batch.item.medicine.name_en}</strong><small className="table-secondary">{batch.item.medicine.strength_text}</small></td>
            <td>{batch.quantity_on_hand}</td>
            <td><Status status={batch.status} /></td>
            <td className="table-action-column"><RowActions rowName={batch.batch_no}>
                <TableAction icon="view" onClick={() => onDetails(batch.item)} label={'View stock for ' + batch.batch_no} />
            </RowActions></td>
        </tr>) : <tr><td className={emptyError ? 'empty error-text' : 'empty'} colSpan={columns.length}>{emptyText}</td></tr>}</tbody>
    </table></div>;
}
