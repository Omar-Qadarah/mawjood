import { Component } from 'react';

export default class OwnerPharmaciesLoadBoundary extends Component {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    render() {
        if (!this.state.failed) return this.props.children;

        const ar = this.props.language === 'ar';
        return <section className="owner-today">
            <div className="owner-today-empty" role="alert">
                <p>{ar ? 'تعذّر فتح صفحة صيدلياتي.' : 'My pharmacies could not be opened.'}</p>
                <button type="button" className="today-outline" onClick={() => window.location.reload()}>
                    {ar ? 'إعادة تحميل الصفحة' : 'Reload page'}
                </button>
            </div>
        </section>;
    }
}
