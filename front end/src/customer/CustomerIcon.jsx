const paths = {
    plus: 'M12 4v16M4 12h16',
    box: 'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
    globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20Z',
    controls: 'M3 6h5m4 0h9M3 18h9m4 0h5M12 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm4 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
    heart: 'M12 21 3 12C-2 5 6-1 12 6c6-7 14-1 9 6Z',
    pill: 'M4 20a5 5 0 0 1 0-7l9-9a5 5 0 0 1 7 7l-9 9a5 5 0 0 1-7 0ZM9 9l6 6',
    book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 5 2l-2 2v1m0 3h.01',
    home: 'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',
    bookings: 'M8 4H5v17h14V4h-3M8 3h8v4H8Zm1 11 2 2 4-5',
    history: 'M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v5l3 2',
    pharmacy: 'M4 10v11h16V10M3 7l2-4h14l2 4v1a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM12 13v5m-2.5-2.5h5',
    chevron: 'm9 6 6 6-6 6',
    search: 'M21 21l-4-4M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
    menu: 'M4 6h16M4 12h16M4 18h16',
    close: 'm6 6 12 12M18 6 6 18',
    bellOff: 'M3 3l18 18M9 2.8A6 6 0 0 1 18 8c0 2.5.35 4.25.9 5.5M6.3 6.3A6 6 0 0 0 6 8c0 6-3 7-3 9h14M10 21h4',
    bell: 'M18 8a6 6 0 0 0-12 0c0 6-3 7-3 9h18c0-2-3-3-3-9M10 21h4',
    account: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 8 0 0 1 16 0',
    signIn: 'M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M3 12h12m-4-4 4 4-4 4',
    sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
    moon: 'M20 15.5A8.5 8.5 0 0 1 8.5 4 8.6 8.6 0 1 0 20 15.5Z',
    scan: 'M8 3H3v5m13-5h5v5m0 8v5h-5m-8 0H3v-5m4-7h10m-10 6h8',
};

export default function CustomerIcon({ name }) {
    return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}
