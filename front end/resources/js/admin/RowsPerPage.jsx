import { Icon, TablePopover } from './ui';

const pageSizes = [5, 10, 20, 50, 100];

export default function RowsPerPage({ value, onChange }) {
    function moveFocus(event) {
        if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
        const buttons = Array.from(event.currentTarget.querySelectorAll('button'));
        const current = buttons.indexOf(event.target);
        const next = {
            ArrowUp: Math.max(0, current - 1),
            ArrowDown: Math.min(buttons.length - 1, current + 1),
            Home: 0,
            End: buttons.length - 1,
        }[event.key];
        event.preventDefault();
        buttons[next].focus();
    }

    return <div className="rows-per-page">
        <span>Rows per page</span>
        <TablePopover icon="chevron" label="Rows per page" variant="page-size" triggerValue={value}>
            {(close) => <div className="page-size-options" onKeyDown={moveFocus}>
                {pageSizes.map((size) => <button type="button" key={size} aria-pressed={size === value} onClick={() => {
                    close();
                    if (size !== value) onChange(size);
                }}>
                    {size}{size === value && <Icon name="check" size={15} />}
                </button>)}
            </div>}
        </TablePopover>
    </div>;
}
