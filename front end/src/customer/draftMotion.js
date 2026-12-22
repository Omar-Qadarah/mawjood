const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function draftOrigin(button) {
    if (!button || reduce() || !button.animate) return null;
    const image = button.closest('.medicine-package, .pharmacy-inventory-card')?.querySelector('img');
    const rect = image?.getBoundingClientRect();
    const source = image?.naturalWidth && rect.width && rect.bottom > 0 && rect.top < innerHeight
        ? rect : button.getBoundingClientRect();
    const trigger = button.closest('.reference-offer')?.querySelector('.reference-offer-packages') ?? button;
    return { trigger, src: image?.naturalWidth ? image.currentSrc : '', x: source.left + source.width / 2, y: source.top + source.height / 2 };
}

export function flyToDraft(origin, label) {
    if (!origin || !label || reduce()) return;
    const target = label.closest('.mw-toast')?.querySelector('svg');
    if (!target) return;
    const trigger = origin.trigger;
    trigger.classList.remove('draft-confirmed');
    const feedback = requestAnimationFrame(() => trigger.classList.add('draft-confirmed'));
    const bounds = target.getBoundingClientRect();
    const dx = bounds.left + bounds.width / 2 - origin.x;
    const dy = bounds.top + bounds.height / 2 - origin.y;
    const chip = document.createElement('span');
    chip.setAttribute('aria-hidden', 'true');
    Object.assign(chip.style, {
        position: 'fixed', pointerEvents: 'none', zIndex: '2147483646',
        top: origin.y - 24 + 'px', left: origin.x - 24 + 'px',
        width: '48px', height: '48px', borderRadius: '14px', display: 'grid', placeItems: 'center',
        background: origin.src ? 'white' : '#087c45', color: 'white', fontSize: '24px',
        boxShadow: '0 4px 14px #0002', overflow: 'hidden',
    });
    if (origin.src) {
        const image = new Image(42, 42);
        image.alt = '';
        image.style.objectFit = 'contain';
        image.src = origin.src;
        chip.append(image);
    } else chip.textContent = '+';
    document.body.append(chip);
    const flight = chip.animate([
        { transform: 'scale(.8)', opacity: .7 },
        { transform: 'translate(' + dx * .42 + 'px,' + (dy * .42 - Math.min(58, origin.y / 3)) + 'px) scale(1)', opacity: 1, offset: .42 },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.32)', opacity: 0 },
    ], { id: 'draft-flight', duration: 420, easing: 'cubic-bezier(.32,0,.22,1)' });
    const pulse = target.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.23)' }, { transform: 'scale(1)' }],
        { id: 'draft-arrival', delay: 315, duration: 190 });
    flight.onfinish = () => chip.remove();
    return () => {
        cancelAnimationFrame(feedback);
        trigger.classList.remove('draft-confirmed');
        flight.cancel();
        pulse.cancel();
        chip.remove();
    };
}
