// Only defer voluntary dismissal. Navigation and successful saves still unmount immediately.
export default function dismissDialog(dialog, close) {
    if (!dialog?.open || !dialog.animate || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        close();
        return;
    }
    if (dialog.dataset.leaving) return;
    dialog.dataset.leaving = 'true';
    dialog.inert = true;
    const exit = dialog.animate([
        { opacity: getComputedStyle(dialog).opacity },
        { opacity: 0, translate: '0 4px', scale: .99 },
    ], { id: 'dialog-exit', duration: 115, easing: 'ease-in' });
    function finish() {
        delete dialog.dataset.leaving;
        dialog.inert = false;
        if (dialog.isConnected && dialog.open) close();
    }
    exit.finished.then(finish, finish);
}
