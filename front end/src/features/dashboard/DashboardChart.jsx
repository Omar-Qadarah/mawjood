import { smoothPath } from './smoothPath.js';
import { useId, useEffect, useRef, useState } from 'react';
import { chartScale } from './chartScale.js';

export default function DashboardChart({ rows, series, slices, type, language, monetary, activity, monthly = false, dashboardPalette = false }) {
    const [active, setActive] = useState(null);
    const [pinned, setPinned] = useState(false);
    const [width, setWidth] = useState(320);
    const chart = useRef(null);
    const chartId = useId();
    const curved = type === 'line' || type === 'area';
    const styledBars = dashboardPalette && type === 'bar';
    const rtl = language === 'ar';
    const t = (ar, en) => rtl ? ar : en;
    const number = new Intl.NumberFormat(rtl ? 'ar-JO' : 'en', { maximumFractionDigits: monetary ? 3 : 0 });
    const date = new Intl.DateTimeFormat(rtl ? 'ar-JO' : 'en-GB', { month: 'short', timeZone: 'UTC', ...(monthly ? { year: 'numeric' } : { day: 'numeric' }) });
    const day = value => date.format(new Date(value + 'T12:00:00Z'));
    const values = rows.flatMap(row => series.map(item => row[item.key])).filter(value => value != null);
    const { min, max, step } = chartScale(values, monetary);
    const y = value => 100 - (value - min) * 100 / (max - min);
    const activeIndex = active ? rows.findIndex(row => row.date === active.key) : -1;
    const reversePlot = rtl && !styledBars;
    const x = index => (reversePlot ? 100 : 0) + (reversePlot ? -1 : 1) * (index + .5) * 100 / Math.max(1, rows.length);
    function swatch(index) {
        if (curved) return index ? 'var(--curve-secondary)' : 'var(--curve-primary)';
        const singleAmount = dashboardPalette && monetary && series.length === 1;
        if (styledBars) return index === 0 && !singleAmount ? 'var(--text)' : 'var(--bar-green)';
        if (dashboardPalette && series.length === 2) {
            return index === 0 ? 'var(--mobile-sales-line, var(--text))' : 'var(--mobile-secondary-line, var(--chart-gray))';
        }
        if (singleAmount) return 'var(--perch-green)';
        return index === 0 ? 'var(--text)' : 'var(--chart-gray)';
    }
    const labelSpacing = Math.max(1, Math.ceil(rows.length / Math.max(2, Math.floor((width - 50) / (monthly ? (rtl ? 112 : 92) : (rtl ? 94 : 72))))));
    const week = rows.length === 7 && !monthly;
    const recent = rows.at(-1);

    useEffect(() => {
        if (!chart.current) return;
        const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
        observer.observe(chart.current);
        return () => observer.disconnect();
    }, [type]);

    useEffect(() => {
        if (!dashboardPalette) return;
        const close = event => {
            if (!chart.current?.contains(event.target)) { setActive(null); setPinned(false); }
        };
        document.addEventListener('pointerdown', close);
        return () => document.removeEventListener('pointerdown', close);
    }, [dashboardPalette]);

    useEffect(() => {
        setActive(null);
        setPinned(false);
    }, [type, language, rows]);

    function pointProps(key, label, content) {
        return {
            'aria-label': label,
            onFocus: () => setActive({ key, content }),
            onBlur: () => { if (!pinned) setActive(null); },
            onPointerEnter: event => { if (event.pointerType === 'mouse' && !pinned) setActive({ key, content }); },
            onPointerLeave: () => { if (!pinned) setActive(null); },
            onClick: event => {
                if (dashboardPalette && event.nativeEvent.pointerType === 'mouse') return;
                const close = pinned && active?.key === key;
                setPinned(!close);
                setActive(close ? null : { key, content });
            },
        };
    }

    const segmentList = slices || (series.length > 1 ? series.map(item => [item.label, rows.reduce((sum, row) => sum + (row[item.key] || 0), 0)])
        : rows.map(row => [day(row.date), row[series[0].key]]));
    const segments = segmentList.filter(([, value]) => value > 0);
    const pieTotal = segments.reduce((sum, [, value]) => sum + value, 0);
    let sweep = 0;

    return <>
        <div className="overview-trend-body" data-week={week || undefined} onKeyDown={event => { if (event.key === 'Escape') { setActive(null); setPinned(false); } }}>
            {series.length > 1 && type !== 'pie' && <div className="overview-legend">{series.map((item, index) => <span key={item.key}><i className="overview-swatch" style={{ background: swatch(index) }} />{item.label}</span>)}</div>}
            {type === 'pie' ? <div className="overview-chart overview-pie-chart">
                {pieTotal ? <div className="overview-pie">
                    <svg className="overview-pie-disc" viewBox="0 0 100 100" aria-label={t('رسم دائري', 'Pie chart')}>
                        {segments.map(([label, value], index) => {
                            const from = sweep;
                            sweep += value / pieTotal;
                            const position = fraction => [50 + 49 * Math.sin(fraction * 2 * Math.PI), 50 - 49 * Math.cos(fraction * 2 * Math.PI)];
                            const fill = `color-mix(in srgb,var(--text) ${Math.max(22, 100 - index * 12)}%,var(--canvas))`;
                            const events = pointProps(label, `${label} ${number.format(value)}`, [label, number.format(value)]);
                            return sweep - from > .9999
                                ? <circle key={label} cx="50" cy="50" r="49" fill={fill} {...events} />
                                : <path key={label} d={`M50 50 L${position(from).join(' ')} A49 49 0 ${sweep - from > .5 ? 1 : 0} 1 ${position(sweep).join(' ')} Z`} fill={fill} {...events} />;
                        })}
                    </svg>
                    <div className="overview-pie-values">{segments.map(([label, value], index) => <button key={label} type="button" {...pointProps(label, `${label} ${number.format(value)}`, [label, number.format(value)])}>
                        <i style={{ background: `color-mix(in srgb,var(--text) ${Math.max(22, 100 - index * 12)}%,var(--canvas))` }} />{label}<b>{number.format(value)}</b>
                    </button>)}</div>
                </div> : <p className="overview-empty">{t('لا توجد قيم موجبة لعرضها دائريًا.', 'There are no positive values to plot.')}</p>}
                {active && <div className="overview-tooltip" role="tooltip"><strong>{active.content[0]}</strong>{active.content.slice(1).map(value => <span key={value}>{value}</span>)}</div>}
            </div> : <div className="overview-chart" data-styled-bars={styledBars || undefined} ref={chart}>
                <div className="overview-plot">
                    <svg key={type} data-plot={type} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                        {Array.from({ length: 5 }, (_, index) => index * 25).map(at => <line key={at} x1="0" x2="100" y1={at} y2={at} stroke="var(--line)" strokeDasharray="3 4" />)}
                        {!styledBars && series.map((item, column) => {
                            const coords = rows.map((row, index) => row[item.key] == null ? null : [x(index), y(row[item.key])]);
                            if (type === 'bar') {
                                const w = Math.min(7, 64 / Math.max(1, rows.length) / series.length);
                                return coords.map((point, index) => point && <rect key={item.key + index} style={{ transformOrigin: point[1] > y(0) ? 'top' : 'bottom' }} x={point[0] + (column - series.length / 2) * w} width={w * .88} y={Math.min(y(0), point[1])} height={Math.abs(y(0) - point[1])} fill={swatch(column)} />);
                            }
                            const sections = [];
                            let section = [];
                            for (const point of [...coords, null]) {
                                if (point) section.push(point);
                                else if (section.length) { sections.push(section); section = []; }
                            }
                            return sections.map((group, index) => {
                                const path = smoothPath(group);
                                const gradient = chartId + '-' + column + '-' + index;
                                return <g key={item.key + index}>
                                    {type === 'area' && <>
                                        <defs>
                                            <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
                                                <stop stopColor={swatch(column)} stopOpacity={column ? .23 : .34} />
                                                <stop offset="1" stopColor={swatch(column)} stopOpacity="0" />
                                            </linearGradient>
                                        </defs>
                                        <path d={path + ' L' + group.at(-1)[0] + ' ' + y(0) + ' L' + group[0][0] + ' ' + y(0) + ' Z'} fill={'url(#' + gradient + ')'} />
                                        <path d={path} fill="none" stroke={swatch(column)} strokeWidth="8" opacity=".065" />
                                    </>}
                                    <path d={path} fill="none" stroke={swatch(column)} strokeLinecap="round" strokeWidth={column ? 2 : 2.8} />
                                </g>;
                            });
                        })}
                    </svg>
                    {Array.from({ length: 5 }, (_, index) => <span key={index} className="overview-y-label" style={{ top: index * 25 + '%' }}>{number.format(min + (4 - index) * step)}</span>)}
                    {rows.map((row, index) => {
                        const values = series.map(item => `${item.label} ${row[item.key] == null ? '—' : number.format(row[item.key])}`);
                        return <div key={row.date}>
                            {(index % labelSpacing === 0 || (week && index % 3 === 0)) && <span className="overview-x-label" data-label-visible={index % labelSpacing === 0 || undefined} data-week-tick={index % 3 === 0 || undefined} style={{ left: x(index) + '%', transform: `translateX(${x(index) < 9 ? '0' : x(index) > 91 ? '-100%' : '-50%'})` }}>{day(row.date)}</span>}
                            <button type="button" className="overview-point" data-curve={curved || undefined} data-current={curved && active?.key === row.date || undefined} style={{ left: x(index) + '%', width: 100 / rows.length + '%' }}
                                {...pointProps(row.date, [day(row.date), ...values].join(', '), [day(row.date), ...values])}>
                                {styledBars && <span className="overview-styled-bars" aria-hidden="true"
                                    data-single={series.length === 1 || undefined} data-active={active?.key === row.date || undefined}>
                                    {series.map((item, column) => {
                                        const value = row[item.key];
                                        return <span key={item.key}>{value != null && value !== 0 && <i data-negative={value < 0 || undefined} style={{
                                            backgroundColor: swatch(column),
                                            transformOrigin: value < 0 ? 'top' : 'bottom',
                                            bottom: 100 - Math.max(y(0), y(value)) + '%',
                                            height: Math.abs(y(0) - y(value)) + '%',
                                        }} />}</span>;
                                    })}
                                </span>}
                                {type !== 'bar' && series.map((item, column) => row[item.key] != null &&
                                    (active?.key === row.date || (type === 'area' && !active && index === rows.length - 1) ||
                                        (rows[index - 1]?.[item.key] == null && rows[index + 1]?.[item.key] == null)) &&
                                    <i className="overview-point-mark" key={item.key} style={{ top: y(row[item.key]) + '%', '--marker-color': swatch(column) }} />)}
                            </button>
                        </div>;
                    })}
                    {curved && activeIndex >= 0 && <div className="overview-tooltip curve-tooltip" role="tooltip"
                        dir={rtl ? 'rtl' : 'ltr'} style={x(activeIndex) < 50 ? { right: 0 } : { left: 0 }}>
                        <strong>{active.content[0]}</strong>
                        {series.map((item, column) => {
                            const value = rows[activeIndex][item.key];
                            return <span key={item.key}>
                                <i style={{ background: swatch(column) }} />
                                {item.label}
                                <bdi>{value == null ? '—' : number.format(value)}</bdi>
                            </span>;
                        })}
                    </div>}
                    {!curved && active && <div className="overview-tooltip" role="tooltip" dir={rtl ? 'rtl' : 'ltr'} style={{ left: `clamp(0px, calc(${x(Math.max(0, rows.findIndex(row => row.date === active.key)))}% - 64px), calc(100% - 124px))` }}>
                        <strong>{active.content[0]}</strong>{active.content.slice(1).map(value => <span key={value}>{value}</span>)}
                    </div>}
                </div>
            </div>}
        </div>
        {activity && recent && <div className="overview-trend-summary"><b>{day(recent.date)}</b>{series.map(item => <span key={item.key}>{item.label} <b>{number.format(recent[item.key] || 0)}</b></span>)}</div>}
    </>;
}
