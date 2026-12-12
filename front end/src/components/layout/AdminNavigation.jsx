import AdminIcon from './AdminIcon.jsx';

const groups = {
    oversight: ['dashboard', 'today', 'requests'],
    management: ['pharmacies', 'medicines', 'insurance'],
    operations: ['customers', 'reservations', 'audit'],
};

export default function AdminNavigation({ labels, section, onNavigate, mobile = false }) {
    function renderItem(item) {
        return (
            <button key={item} type="button" aria-current={item === section ? 'page' : undefined} onClick={() => onNavigate(item)}>
                {!mobile && <AdminIcon name={item} />}
                <span>{labels[item]}</span>
            </button>
        );
    }

    return (
        <nav className={mobile ? 'admin-mobile-nav' : 'admin-nav'} aria-label={labels.navigation}>
            {mobile ? Object.values(groups).flat().map(renderItem) : Object.entries(groups).map(([group, items]) => (
                <div key={group}>
                    <h2>{labels[group]}</h2>
                    {items.map(renderItem)}
                </div>
            ))}
        </nav>
    );
}
