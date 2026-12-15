import { useEffect, useRef, useState } from 'react';

export default function FilePicker({ arabic, onChange, ...props }) {
    const input = useRef(null);
    const [name, setName] = useState('');

    useEffect(() => {
        const form = input.current.form;
        const clear = () => setName('');
        form?.addEventListener('reset', clear);
        return () => form?.removeEventListener('reset', clear);
    }, []);

    const caption = name || (arabic ? 'لم يتم اختيار ملف' : 'No file selected');
    return <span className="file-picker">
        <input {...props} ref={input} type="file" title={caption} onChange={event => {
            setName(event.currentTarget.files[0]?.name ?? '');
            onChange?.(event);
        }} />
        <span className="file-action" aria-hidden="true">{arabic ? 'اختيار ملف' : 'Choose file'}</span>
        <bdi aria-hidden="true">{caption}</bdi>
    </span>;
}
