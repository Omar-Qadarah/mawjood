const icons = {
    store: 'M3 10l2-5h14l2 5v2a2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0H3v-2m2 4v6h14v-6m-9 6v-4h4v4',
    add: 'M5 12h14m-7-7v14',
    search: 'm21 21-4-4m2-6a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
    upload: 'M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4',
    trash: 'M3 6h18M8 6V3h8v3m3 0-1 15H6L5 6m5 4v7m4-7v7',
};
export default function PharmacyIcon({ name }) {
    return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;
}
