import React from 'react';

export default function RowsPerPage({ value, onChange }) {
    return <label className="rows-per-page">Rows per page
        <select value={value} onChange={event => onChange(Number(event.target.value))}>
            {[5, 10, 20, 50, 100].map(size => <option key={size} value={size}>{size}</option>)}
        </select>
    </label>;
}
