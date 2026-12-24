export default function ChangesTable({ field, before, after, className = '', children }) {
    return <table className={('admin-review-compare ' + className).trim()}>
        <thead><tr>
            <th scope="col">{field}</th>
            <th scope="col">{before}</th>
            <th scope="col">{after}</th>
        </tr></thead>
        <tbody>{children}</tbody>
    </table>;
}
