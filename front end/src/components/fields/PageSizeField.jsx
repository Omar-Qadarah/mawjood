export default function PageSizeField({ value, onChange, label, sizes, format, className, children, ...select }) {
    return <label className={className}>{label}
        <select {...select} value={value} onChange={event => onChange(Number(event.target.value))}>
            {children}
            {sizes.map(size => <option key={size} value={size}>{format ? format(size) : size}</option>)}
        </select>
    </label>;
}
