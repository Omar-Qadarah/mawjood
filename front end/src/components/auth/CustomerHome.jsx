import { useEffect, useMemo, useState } from 'react';
import { request } from '../../../resources/js/services/laravel';
import { getSession } from '../../../resources/js/services/auth';
import CustomerHeader from '../../../resources/js/customer/CustomerHeader.jsx';
import CustomerHomeHero from './CustomerHomeHero.jsx';
import CustomerHomeSections from './CustomerHomeSections.jsx';
import CustomerHomeFooter from './CustomerHomeFooter.jsx';
import './customerHome.css';

const emptyHome = { governorates: [], medicines: [] };

export default function CustomerHome({ language, sessionRole, theme, onLanguage, onTheme }) {
    const [home, setHome] = useState(emptyHome);
    const [contentError, setContentError] = useState(false);
    const [city, setCity] = useState(null);
    const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
    const [playing, setPlaying] = useState(!reduced);
    const [visible, setVisible] = useState(!document.hidden);
    const [direction, setDirection] = useState(1);
    const [arrived, setArrived] = useState(null);
    const [selection, setSelection] = useState(null);
    const [pinFocused, setPinFocused] = useState(false);
    const [manualCity, setManualCity] = useState(false);
    const [account, setAccount] = useState(null);
    const [network, setNetwork] = useState(null);
    const [mapFailed, setMapFailed] = useState(false);
    const governorates = useMemo(() => home.governorates.map(item => {
        const [latitude, longitude] = item.point;
        return { ...item, names: [item.name_ar, item.name_en],
            bounds: item.bounds ?? [latitude - .002, longitude - .002, latitude + .002, longitude + .002] };
    }), [home.governorates]);
    const tourCities = governorates.filter(item => item.tour_order !== null).sort((a, b) => a.tour_order - b.tour_order);
    const gallery = governorates.filter(item => item.home_order !== null).sort((a, b) => a.home_order - b.home_order);
    const active = governorates.find(item => item.id === city) ?? tourCities[0] ?? gallery[0];
    const activeId = active?.id;
    const tourPosition = tourCities.findIndex(item => item.id === activeId);
    const nextDirection = tourPosition <= 0 ? 1 : tourPosition === tourCities.length - 1 ? -1 : direction;
    const nextCity = tourCities[tourPosition + nextDirection] ?? active;
    const canAdvance = Boolean(nextCity && nextCity.id !== activeId);

    useEffect(() => {
        const controller = new AbortController();
        request('/customer/home', { query: { shelf: 1 }, signal: controller.signal })
            .then(({ data }) => { if (!controller.signal.aborted) setHome(data); })
            .catch(() => { if (!controller.signal.aborted) setContentError(true); });
        return () => controller.abort();
    }, []);
    useEffect(() => {
        const motion = matchMedia('(prefers-reduced-motion: reduce)');
        function updateMotion() { setReduced(motion.matches); if (motion.matches) setPlaying(false); }
        function updateVisibility() { setVisible(!document.hidden); }
        function closePin(event) {
            if (event.type === 'keydown' ? event.key === 'Escape' : !event.target.closest('.reference-tour-pin,.reference-tour-map-link,.reference-tour-pharmacy')) setSelection(null);
        }
        motion.addEventListener('change', updateMotion);
        document.addEventListener('visibilitychange', updateVisibility);
        document.addEventListener('pointerdown', closePin);
        document.addEventListener('keydown', closePin);
        return () => {
            motion.removeEventListener('change', updateMotion);
            document.removeEventListener('visibilitychange', updateVisibility);
            document.removeEventListener('pointerdown', closePin);
            document.removeEventListener('keydown', closePin);
        };
    }, []);
    useEffect(() => {
        if (!sessionRole) return;
        const controller = new AbortController();
        getSession(controller.signal).then(result => { if (!controller.signal.aborted) setAccount(result.data); }).catch(() => {});
        return () => controller.abort();
    }, [sessionRole]);
    useEffect(() => {
        if (!activeId) return;
        const controller = new AbortController();
        setNetwork(null);
        request('/medicines/search', { query: {
            group_by: 'pharmacy', browse_pharmacies: 1, radius: 'all', governorate: activeId, include_map: 1, in_stock: 0,
        }, signal: controller.signal }).then(data => { if (!controller.signal.aborted) setNetwork({ city: activeId, data }); })
            .catch(() => { if (!controller.signal.aborted) setNetwork({ city: activeId, data: {} }); });
        return () => controller.abort();
    }, [activeId]);

    function chooseCity(index) {
        setPlaying(false);
        setManualCity(true);
        setSelection(null);
        setPinFocused(false);
        setCity(index);
        window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' });
    }
    function advance() {
        if (!playing || !canAdvance || arrived !== activeId) return;
        setManualCity(false);
        setDirection(nextDirection);
        setSelection(null);
        setPinFocused(false);
        setCity(nextCity.id);
    }
    const pharmacies = network && network.city === activeId ? [...(network.data.map_points ?? [])]
        .filter(item => item.coordinates?.every(Number.isFinite))
        .sort((a, b) => Math.hypot(a.coordinates[0] - active.point[0], a.coordinates[1] - active.point[1])
            - Math.hypot(b.coordinates[0] - active.point[0], b.coordinates[1] - active.point[1])).slice(0, 3) : [];
    return <div className="customer-reference-home" id="home-top">
        <CustomerHeader language={language} role={sessionRole} accountId={account?.id} name={account?.name} avatar={account?.avatar_url}
            csrf={document.querySelector('meta[name=csrf-token]')?.content} theme={theme} onLanguage={onLanguage} onTheme={onTheme} />
        <main>
            <CustomerHomeHero language={language} city={active} nextCity={nextCity}
                pharmacy={pharmacies.find(item => item.id === selection) ?? pharmacies[0]}
                map={{ pharmacies, theme, playing, manualCity, selection, onArrival: setArrived, onPinFocus: setPinFocused,
                    onSelect: setSelection, onError: () => setMapFailed(true) }}
                tour={{ playing, reduced, unavailable: mapFailed, selected: selection !== null,
                    onSelect: id => setSelection(current => current === id ? null : id),
                    progressing: canAdvance && playing && visible && arrived === activeId && !selection && !pinFocused,
                    onAdvance: advance, onToggle: () => setPlaying(value => !value) }} />
            {contentError && <p role="status" className="reference-home-sections">
                {language === 'ar' ? 'تعذّر تحميل المحافظات والأدوية. يمكنك استخدام البحث.' : 'Could not load governorates and medicines. Search is still available.'}
            </p>}
            <CustomerHomeSections language={language} governorates={gallery} medicines={home.medicines} active={activeId} onSelect={chooseCity} />
        </main>
        <CustomerHomeFooter language={language} />
    </div>;
}
