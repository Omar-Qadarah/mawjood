import { useSyncExternalStore } from 'react';

const phone = matchMedia('(max-width:730px)');
function subscribe(update) {
    phone.addEventListener('change', update);
    return () => phone.removeEventListener('change', update);
}
export default function useMobileLayout() {
    return useSyncExternalStore(subscribe, () => phone.matches);
}
