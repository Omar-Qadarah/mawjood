import PageControls from '../../components/PageControls';
import { useState } from 'react';
import { useOwnerWeek } from '../../api/ownerApi.js';
import ReservationWeek, { AgendaRows } from './ReservationWeek.jsx';
import TodayPriorities from './TodayPriorities.jsx';

export default function OwnerAgenda({ language, live, activePharmacy, region, revision, enabled, onOpen, onEvent, ...priorities }) {
    const [day, setDay] = useState('');
    const [page, setPage] = useState(1);
    const [retry, setRetry] = useState(0);
    const result = useOwnerWeek({ enabled: live && enabled, activePharmacy, region, day, page, revision: [revision, retry] });
    const t = (ar, en) => language === 'ar' ? ar : en;
    const number = new Intl.NumberFormat(t('ar-JO', 'en'));
    const meta = result.data?.meta;
    const week = result.data?.week;
    const changeDay = value => { setPage(1); setDay(value); };
    const today = <TodayPriorities {...priorities} language={language} live={live} onOpen={onOpen} />;

    if (!live || !enabled) return <div className="reservation-week">{today}</div>;

    return <ReservationWeek language={language} result={result} onDay={changeDay}
        onRetry={() => { changeDay(''); setRetry(value => value + 1); }}>
        {!day || (week && week.selected === week.today) ? today : meta && <>
            <AgendaRows language={language} items={result.data.data} onOpen={onEvent} />
            {meta.last_page > 1 && <PageControls className="agenda-pages" label={t('صفحات حجوزات اليوم المحدّد', 'Agenda pages')}
                current={page} last={meta.last_page} onPage={setPage}
                previous={t('السابق', 'Previous')} next={t('التالي', 'Next')}>
                <bdi>{number.format(page)} / {number.format(meta.last_page)}</bdi>
            </PageControls>}
        </>}
    </ReservationWeek>;
}
