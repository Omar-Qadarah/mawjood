import { useId } from 'react';
import DashboardIcon from './DashboardIcon.jsx';

export default function DashboardCardPicker({ picker, layout, board, cards, translate, t, admin = false }) {
    const title = useId();
    const Header = admin ? 'header' : 'div';
    const close = () => picker.current.close();

    function restore(key) {
        board.commit({ ...layout, hidden: layout.hidden.filter(item => item !== key) });
        close();
    }

    return <dialog className="overview-card-picker" ref={picker} aria-labelledby={title}
        onClick={event => { if (event.target === picker.current) close(); }}>
        <Header className="overview-panel-head">
            <h3 id={title}>{t('البطاقات المخفية', 'Hidden cards')}</h3>
            <button type="button" className={admin ? 'admin-outline' : 'today-outline'} onClick={close} aria-label={t('إغلاق', 'Close')} data-portal-close="">×</button>
        </Header>
        <div data-card-picker-list>
            {layout.hidden.length ? layout.hidden.map(key => <button type="button" key={key} onClick={() => restore(key)}>
                {translate(cards[key])}<DashboardIcon name="add" />
            </button>) : <p className="overview-empty">{t('جميع البطاقات ظاهرة.', 'All cards are visible.')}</p>}
        </div>
    </dialog>;
}
