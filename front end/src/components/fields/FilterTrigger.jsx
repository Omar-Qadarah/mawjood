import CustomerIcon from '../../customer/CustomerIcon';

export default function FilterTrigger({ title, count, open, drawer, onOpen, badge, ...button }) {
    function show() {
        if (drawer) {
            delete drawer.current.dataset.closing;
            drawer.current.showModal();
        }
        onOpen?.();
    }

    return <button {...button} type="button" aria-haspopup="dialog" aria-expanded={open}
        aria-label={count ? title + ' (' + count + ')' : title} onClick={show}>
        <CustomerIcon name="controls" />
        {count > 0 && <strong>{badge ?? count}</strong>}
    </button>;
}
