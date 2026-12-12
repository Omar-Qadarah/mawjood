import DashboardIcon from './DashboardIcon.jsx';

const resizeSides = ['start', 'end', 'top', 'bottom', 'top-start', 'top-end', 'bottom-start', 'bottom-end'];
const edges = ['left', 'right', 'top', 'bottom'];

export default function DashboardCardEditor({ board, cardKey, label, item, rtl, t }) {
    const handlers = {
        onPointerMove: board.move,
        onPointerUp: board.finish,
        onPointerCancel: board.finish,
        onLostPointerCapture: board.finish,
    };

    return <>
        <div className="overview-card-tools">
            <button type="button" data-card-drag={cardKey} aria-label={t('نقل البطاقة', 'Move card') + ' · ' + label}
                onPointerDown={event => board.start(event, cardKey, 'drag')}
                onKeyDown={event => board.keyboardMove(event, cardKey)} {...handlers}><DashboardIcon name="grip" /></button>
            <button type="button" aria-label={t('إخفاء البطاقة', 'Hide card') + ' · ' + label}
                onClick={() => board.commit({ ...board.layout, hidden: [...board.layout.hidden, cardKey] })}><DashboardIcon name="close" /></button>
        </div>
        {resizeSides.map(side => <span key={side} className="overview-resize" data-resize={side}
            onPointerDown={event => board.start(event, cardKey, side)} {...handlers} />)}
        {item.side && item.side !== 'drag' && edges.map(side => {
            const horizontal = side === (rtl ? 'right' : 'left') && item.side.endsWith('start')
                || side === (rtl ? 'left' : 'right') && item.side.endsWith('end');
            const vertical = side === 'top' && item.side.startsWith('top')
                || side === 'bottom' && item.side.startsWith('bottom');
            const strength = (horizontal && item.inline?.pull) || (vertical && item.block?.pull) || 0;
            return <span key={side} className="overview-edge-stretch" data-side={side}
                data-stretched={strength > 0 || undefined} style={{ '--stretch': strength }} />;
        })}
    </>;
}
