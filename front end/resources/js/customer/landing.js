import './landing.css';

const art = document.body.dataset;
const tip = document.getElementById('prescription-tip');
let tipTimer;
function closeTip() {
    clearTimeout(tipTimer);
    tip.hidden = true;
}
function showTip() {
    clearTimeout(tipTimer);
    tip.hidden = false;
    tipTimer = setTimeout(closeTip, 4000);
}
document.querySelector('[aria-label="Dismiss prescription tip"]').onclick = closeTip;
document.querySelector('[aria-label="Read Prescription"]').onclick = () => { if (tip.hidden) showTip(); else closeTip(); };
showTip();

const frames = document.querySelector('.art canvas');
const paint = frames.getContext('2d');
const overlay = document.createElement('canvas');
overlay.width = frames.width;
overlay.height = frames.height;
const layer = overlay.getContext('2d');
const replay = document.getElementById('replay');
const preference = matchMedia('(prefers-reduced-motion: reduce)');
const route = new Path2D('M 881 540 C 909 548 959 567 945 606 C 932 631 907 642 947 661 C 986 679 1051 687 1101 717 C 1180 760 1249 770 1314 746 C 1351 733 1389 712 1434 696 C 1473 683 1474 667 1473 631');
let scheduled;
function loadImage(src) {
    const image = new Image();
    image.src = src;
    return image.decode().then(() => image);
}
Promise.all([loadImage(art.handoffArt), loadImage(art.routeArt), loadImage(art.emptyDoorArt)]).then(([clean, original, emptyDoor]) => {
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
    function play() {
        cancelAnimationFrame(scheduled);
        document.querySelector('.motion-status').hidden = !preference.matches;
        replay.hidden = preference.matches;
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
    }
    replay.disabled = false;
    replay.addEventListener('click', play);
    preference.addEventListener('change', play);
    play();
}).catch(() => {
    const status = document.querySelector('.motion-status');
    status.hidden = false;
    status.textContent = 'The preview artwork could not be loaded.';
});

const mobileViewport = matchMedia("(max-width: 650px)");
const mobileCanvas = document.querySelector(".mobile-art canvas");
const mobilePaint = mobileCanvas.getContext("2d");
const phoneMap = new Image();
const phoneRoute = new Path2D("M 1323 529 C 1384 540 1394 572 1375 606 C 1346 656 1402 688 1472 704");
let mobileFrame;
function playMobileRoute() {
    cancelAnimationFrame(mobileFrame);
    if (!mobileViewport.matches || !phoneMap.naturalWidth) return;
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
phoneMap.addEventListener("load", playMobileRoute);
mobileViewport.addEventListener("change", playMobileRoute);
preference.addEventListener("change", playMobileRoute);
replay.addEventListener("click", playMobileRoute);
phoneMap.src = art.mobileArt;
