import { useEffect, useState } from 'react';
import Toast from '../components/Toast';

export function FavoriteUndo({ language }) {
    const [last, setLast] = useState(null);
    const [failed, setFailed] = useState(false);
    const ar = language === 'ar';
    useEffect(() => {
        function handle({ detail }) {
            setLast(current => detail.removed ? detail : current?.identity === detail.identity ? null : current);
        }
        window.addEventListener('mawjood:favorite', handle);
        return () => window.removeEventListener('mawjood:favorite', handle);
    }, []);
    async function undo() {
        setLast(null);
        try { await last.undo(); }
        catch { setFailed(true); }
    }
    if (failed) return <Toast error onDismiss={() => setFailed(false)}>{ar ? 'تعذّر استعادة العنصر' : 'Could not restore favorite'}</Toast>;
    if (!last) return null;
    return <Toast key={last.identity} onDismiss={() => setLast(null)} detail={<bdi>{last.item.name}</bdi>}
        action={<button className="mw-toast-review" type="button" onClick={undo}>{ar ? 'تراجع' : 'Undo'}</button>}>
        {ar ? 'أُزيل من المفضلة' : 'Removed from favorites'}
    </Toast>;
}
