const paths = {
    plus: 'M5 12h14m-7-7v14',
    image: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm6 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm10 7-5-5-10 10',
    upload: 'M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4',
    trash: 'M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5',
    pencil: 'm4 16-1 5 5-1L20 8l-4-4L4 16Zm9-9 4 4',
    sparkles: 'M9 3l1.7 4.3L15 9l-4.3 1.7L9 15l-1.7-4.3L3 9l4.3-1.7L9 3Zm9 9 1 2.5 2.5 1L19 17l-1 2.5-1-2.5-2.5-1L17 14.5 18 12Z',

    menu: 'M5 6h14m-14 6h14m-14 6h14',
    wallet: 'M20 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0 0 4h14v12H6a2 2 0 0 1-2-2V6m16 6h-5a2 2 0 0 0 0 4h5',
    today: 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 14h2m4 0h2M8 17h2',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 4v5l3 2',
    checkCircle: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8.5 12l2.5 2.5 4.5-5',

    search: 'M21 21l-4.3-4.3M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0z',
    close: 'm6 6 12 12M18 6 6 18',
    maximize: 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5',
    minimize: 'M8 3v5H3m18 0h-5V3M3 16h5v5m8 0v-5h5',
    chevron: 'm9 6 6 6-6 6',
    dashboard: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z',
    requests: 'm3 6 2 2 4-4M12 6h9M3 12h1m8 0h9M3 18h1m8 0h9',
    pharmacies: 'M3 10l2-5h14l2 5v2a2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-2-2v-2m2 4v6h14v-6m-9 6v-4h4v4',
    medicines: 'M8 21a5 5 0 0 1-3.5-8.5l8-8a5 5 0 0 1 7 7l-8 8A5 5 0 0 1 8 21zm.5-12.5 7 7',
    insurance: 'M12 22s7-3 7-9V6l-7-4-7 4v7c0 6 7 9 7 9z',
    customers: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M13 7a4 4 0 1 0-8 0 4 4 0 1 0 8 0zm3-3.9a4 4 0 0 1 0 7.8',
    reservations: 'M9 3h6v4H9zM9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3m-5 7h6m-6 4h6m-8-4h.01m-.01 4h.01',
    audit: 'M3 12a9 9 0 1 1 2.6 6.4M3 12V5m0 7h7m2-4v4l3 2',
    account: 'M12 22s7-3 7-9V6l-7-4-7 4v7c0 6 7 9 7 9zm-3-10 2 2 4-4',
    lock: 'M6 11h12a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Zm2 0V7a4 4 0 0 1 8 0v4',
    profile: 'M20 21a8 8 0 0 0-16 0m12-14a4 4 0 1 0-8 0 4 4 0 1 0 8 0z',
    signOut: 'M10 17l5-5-5-5m5 5H3m9-8h7a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-7',
    sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5m-3 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0z',
    moon: 'M20.9 13.3A9 9 0 0 1 10.7 3.1a9 9 0 1 0 10.2 10.2z',
};

export default function AdminIcon({ name }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d={paths[name]} />
        </svg>
    );
}
