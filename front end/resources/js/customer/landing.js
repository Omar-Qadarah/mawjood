import './landing.css';
import './site.css';
import './information.css';

if (document.querySelector('.hero')) initializeLanding();

const smartSearch = document.getElementById('mawjood-home-smart-search');
if (smartSearch) {
    import('./LandingSmartSearch').then(({ default: mount }) => mount(smartSearch));
}

const enquiry = document.querySelector('[data-pharmacy-enquiry]');
if (enquiry) {
    enquiry.addEventListener('submit', event => {
        event.preventDefault();
        const fields = Array.from(enquiry.querySelectorAll('input'));
        const draft = fields.filter(field => field.value.trim())
            .map(field => `${field.labels[0].textContent.trim()}: ${field.value.trim()}`).join('\r\n');
        const result = enquiry.querySelector('[data-enquiry-draft]');
        result.querySelector('textarea').value = draft;
        result.querySelector('a').href = 'mailto:?subject=' + encodeURIComponent(enquiry.dataset.subject) + '&body=' + encodeURIComponent(draft);
        result.hidden = false;
        result.querySelector('textarea').focus();
    });
}

function initializeLanding() {
    const art = document.body.dataset;
    const frames = document.querySelector('.art canvas');
    const paint = frames.getContext('2d');
    const overlay = document.createElement('canvas');
    overlay.width = frames.width;
    overlay.height = frames.height;
    const layer = overlay.getContext('2d');
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const mobileViewport = matchMedia('(max-width: 650px)');
    const motionStatus = document.querySelector('.motion-status');
    const route = new Path2D('M 881 540 C 909 548 959 567 945 606 C 932 631 907 642 947 661 C 986 679 1051 687 1101 717 C 1180 760 1249 770 1314 746 C 1351 733 1389 712 1434 696 C 1473 683 1474 667 1473 631');
    let scheduled;
    function loadImage(src) {
        const image = new Image();
        image.src = src;
        return image.decode().then(() => image);
    }
    function prepareDesktopRoute([clean, original, emptyDoor]) {
        const pharmacist = new Path2D("M 1383 425 L 1393 428 Q 1401 444 1412 453 L 1430 467 Q 1451 449 1464 446 Q 1488 444 1508 462 L 1523 474 L 1529 512 L 1546 515 L 1561 641 L 1452 651 L 1437 643 L 1454 518 L 1474 515 L 1481 480 Q 1477 480 1462 489 Q 1450 507 1438 510 Q 1434 541 1419 548 L 1395 545 L 1383 539 Z");
        const customer = new Path2D("M 1672 650 L 1644 636 L 1634 619 Q 1604 615 1588 607 Q 1559 593 1560 585 Q 1561 580 1574 584 Q 1552 572 1558 565 Q 1563 562 1578 568 Q 1559 554 1566 549 Q 1570 546 1587 553 Q 1572 543 1581 542 Q 1591 540 1612 551 Q 1630 559 1641 578 L 1672 592 Z");
        function reach(shape, dx, dy, visibility) {
            paint.save();
            paint.translate(dx, dy);
            paint.clip(shape);
            paint.globalAlpha = visibility;
            paint.drawImage(clean, 1380, 420, 292, 240, 1380, 420, 292, 240);
            paint.restore();
        }
        function draw(progress, handoff = 0) {
            paint.drawImage(clean, 0, 0, frames.width, frames.height);
            if (handoff < 1) {
                paint.drawImage(emptyDoor, 1360, 418, 312, 263, 1360, 418, 312, 263);
            }
            layer.globalCompositeOperation = 'source-over';
            layer.clearRect(0, 0, overlay.width, overlay.height);
            layer.lineWidth = 62;
            layer.lineCap = 'round';
            layer.strokeStyle = '#fff';
            layer.setLineDash([Math.max(0.01, progress * 870), 2000]);
            layer.stroke(route);
            layer.globalCompositeOperation = 'source-in';
            layer.drawImage(original, 0, 0, frames.width, frames.height);
            paint.drawImage(overlay, 0, 0);
            if (handoff > 0 && handoff < 1) {
                const customerProgress = Math.max(0, (handoff - .13) / .87);
                const sellerReach = handoff * handoff * (3 - 2 * handoff);
                const customerReach = customerProgress * customerProgress * (3 - 2 * customerProgress);
                paint.save();
                paint.beginPath();
                paint.rect(1384, 412, 288, 265);
                paint.clip();
                reach(pharmacist, -86 * (1 - sellerReach), -11 * (1 - sellerReach), Math.min(1, handoff * 6));
                reach(customer, 108 * (1 - customerReach), 13 * (1 - customerReach), Math.min(1, customerProgress * 6));
                paint.restore();
            }
        }
        return function playDesktopRoute() {
            if (preference.matches) { draw(1, 1); return; }
            draw(0);
            const start = performance.now() + 230;
            function tick(now) {
                const progress = Math.max(0, Math.min(1, (now - start) / 2400));
                const handoff = Math.max(0, Math.min(1, (now - start - 1760) / 1010));
                if (progress > 0) draw(progress * progress * (3 - 2 * progress), handoff);
                if (handoff < 1) scheduled = requestAnimationFrame(tick);
            }
            scheduled = requestAnimationFrame(tick);
        };
    }

    const mobileCanvas = document.querySelector(".mobile-art canvas");
    const mobilePaint = mobileCanvas.getContext("2d");
    const phoneRoute = new Path2D("M 1323 529 C 1384 540 1394 572 1375 606 C 1346 656 1402 688 1472 704");
    let mobileFrame;
    function playMobileRoute(phoneMap) {
        const start = performance.now();
        function paintPhone(now) {
            const progress = preference.matches ? 1 : Math.min(1, (now - start) / 2150);
            mobilePaint.drawImage(phoneMap, 0, 0, mobileCanvas.width, mobileCanvas.height);
            if (progress > 0) {
                mobilePaint.lineCap = "round";
                mobilePaint.strokeStyle = "#08b6a6";
                mobilePaint.lineWidth = 13;
                mobilePaint.setLineDash([Math.max(.01, 300 * progress), 1600]);
                mobilePaint.stroke(phoneRoute);
            }
            if (progress < 1) mobileFrame = requestAnimationFrame(paintPhone);
        }
        paintPhone(start);
    }

    let desktopArtwork;
    let mobileArtwork;
    let artworkRequest = 0;

    async function playArtwork() {
        const request = ++artworkRequest;
        const isMobile = mobileViewport.matches;
        cancelAnimationFrame(scheduled);
        cancelAnimationFrame(mobileFrame);
        motionStatus.hidden = true;

        try {
            if (isMobile) {
                mobileArtwork ??= loadImage(art.mobileArt);
                const phoneMap = await mobileArtwork;
                if (request !== artworkRequest) return;
                playMobileRoute(phoneMap);
            } else {
                desktopArtwork ??= Promise.all([
                    loadImage(art.handoffArt),
                    loadImage(art.routeArt),
                    loadImage(art.emptyDoorArt),
                ]).then(prepareDesktopRoute);
                const playDesktopRoute = await desktopArtwork;
                if (request !== artworkRequest) return;
                playDesktopRoute();
            }
        } catch {
            if (request !== artworkRequest) return;
            motionStatus.hidden = false;
            motionStatus.textContent = document.documentElement.lang === 'ar'
                ? 'تعذّر تحميل صورة المسار.' : 'The artwork could not be loaded.';
        }
    }

    mobileViewport.addEventListener('change', playArtwork);
    preference.addEventListener('change', playArtwork);
    playArtwork();
}
