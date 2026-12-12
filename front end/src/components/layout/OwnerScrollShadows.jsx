import { useEffect, useRef } from 'react';

export default function OwnerScrollShadows() {
    const layer = useRef(null);

    useEffect(() => {
        const overlay = layer.current;
        const page = overlay.parentElement;
        const panels = [...page.querySelectorAll('.owner-today-rows, .owner-today-detail')];
        let frame;

        function update() {
            const origin = overlay.getBoundingClientRect();
            panels.forEach((panel, index) => {
                const [top, bottom] = [overlay.children[index * 2], overlay.children[index * 2 + 1]];
                const bounds = panel.getBoundingClientRect();
                const scrolls = bounds.width > 0 && panel.scrollHeight > panel.clientHeight + 2;
                top.hidden = !scrolls || panel.scrollTop < 2;
                bottom.hidden = !scrolls || panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 2;
                if (!scrolls) return;

                for (const edge of [top, bottom]) {
                    edge.style.left = bounds.left + panel.clientLeft - origin.left + 'px';
                    edge.style.width = panel.clientWidth + 'px';
                }
                top.style.top = bounds.top - origin.top + 'px';
                bottom.style.top = bounds.bottom - origin.top - 16 + 'px';
            });
        }

        function schedule() {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(update);
        }

        const resize = new ResizeObserver(schedule);
        const content = new MutationObserver(schedule);
        for (const panel of panels) {
            resize.observe(panel);
            content.observe(panel, { childList: true, subtree: true, characterData: true });
            panel.addEventListener('scroll', schedule, { passive: true });
        }
        schedule();

        return () => {
            cancelAnimationFrame(frame);
            resize.disconnect();
            content.disconnect();
            for (const panel of panels) panel.removeEventListener('scroll', schedule);
        };
    }, []);

    return <div ref={layer} className="owner-today-scroll-shadows" aria-hidden="true">
        <span hidden /><span hidden data-bottom="" />
        <span hidden /><span hidden data-bottom="" />
    </div>;
}
