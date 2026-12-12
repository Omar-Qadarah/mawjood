const paths = {
    fees: 'M4 6h16v12H4zM4 10h16M8 14h3',
    salesTotal: 'M4 6a2 2 0 0 1 2-2h12v4M4 6v12a2 2 0 0 0 2 2h14V8H6a2 2 0 0 1-2-2Zm16 6h-5v4h5',
    grossProfit: 'M3 18l7-7 4 4 7-9m-7 0h7v7',
    pending: 'M12 8v4h3m6 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
    pickups: 'M4 8h16v12H4zM4 8l2-4h12l2 4m-11 3a3 3 0 0 0 6 0',
    pickedUp: 'm8 12 3 3 5-6m5 3a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
    stock: 'M12 9v4m0 3v.1M10.3 4.5 3.1 17a2 2 0 0 0 1.8 3h14.2a2 2 0 0 0 1.8-3L13.7 4.5a2 2 0 0 0-3.4 0Z',
    edit: 'm16 3 5 5M4 20l4-1L21 6l-3-3L5 16l-1 4Z',
    add: 'M5 12h14m-7-7v14',
    close: 'm6 6 12 12M18 6 6 18',
    grip: 'M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01',
};
export default function DashboardIcon({ name }) {
    return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'grip' ? '3.2' : '1.7'} strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}
