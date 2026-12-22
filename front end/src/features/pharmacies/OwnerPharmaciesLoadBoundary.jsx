import { retryMissingAsset } from '../../router/retryMissingAsset.js';
import Toast from '../../components/Toast.jsx';
import { Component } from 'react';

export default class OwnerPharmaciesLoadBoundary extends Component {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    componentDidCatch(error) {
        retryMissingAsset(error);
    }

    render() {
        if (!this.state.failed) return this.props.children;

        const ar = this.props.language === 'ar';
        return <section className="owner-today">
            <div className="owner-today-empty">
                <Toast error>{ar ? 'تعذّر فتح صفحة صيدلياتي.' : 'My pharmacies could not be opened.'}</Toast>
                <button type="button" className="today-outline" onClick={() => window.location.reload()}>
                    {ar ? 'إعادة تحميل الصفحة' : 'Reload page'}
                </button>
            </div>
        </section>;
    }
}
