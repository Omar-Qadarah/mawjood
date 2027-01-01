import { useEffect, useRef, useState } from 'react';

// Accept only a checked retail GTIN or the product field of a GS1 symbol.
function productCode(raw) {
    const code = raw.match(/^(?:\]d2|\]C1)?\x1d?(?:01|\(01\))(\d{14})/)?.[1] ?? raw;
    if (!/^(?:\d{8}|\d{12,14})$/.test(code)) return;
    const sum = [...code].reverse().reduce((n, digit, index) => n + Number(digit) * (index % 2 ? 3 : 1), 0);
    if (sum % 10 !== 0 || /^0+$/.test(code)) return;
    // A zero-padded GTIN-14 and its EAN-13 identify the same retail pack.
    return code.length === 14 && code.startsWith('0') ? code.slice(1) : code;
}

export default function BarcodeCamera({ arabic, onCancel, onResult }) {
    const video = useRef(null);
    const [error, setError] = useState('');
    const callbacks = useRef();
    callbacks.current = { onResult, onCancel };

    useEffect(() => {
        const element = video.current;
        let stopped = false, stream, timer, deadline;
        function stop() {
            stopped = true;
            clearTimeout(timer);
            clearTimeout(deadline);
            stream?.getTracks().forEach(track => track.stop());
            element.srcObject = null;
        }
        function fail(reason) {
            stop();
            setError(reason);
        }
        function hide() {
            if (document.hidden) {
                stop();
                callbacks.current.onCancel();
            }
        }
        async function start() {
            if (document.hidden) return hide();
            if (!navigator.mediaDevices?.getUserMedia) return fail('unavailable');
            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
                });
                if (stopped) return stop();
                stream.getVideoTracks()[0].onended = () => fail('unavailable');
                element.srcObject = stream;
                await element.play();
                if (stopped) return;
                const { createDecoder } = await import('./barcodeDecoder.js');
                if (stopped) return;
                const decode = createDecoder();
                function scan() {
                    if (stopped) return;
                    let value;
                    try { value = decode(element); } catch { return fail('unavailable'); }
                    const code = value && productCode(value);
                    if (code) {
                        stop();
                        callbacks.current.onResult(code);
                    } else timer = setTimeout(scan, 160);
                }
                deadline = setTimeout(() => fail('timeout'), 45000);
                scan();
            } catch (err) {
                if (!stopped) fail(err.name === 'NotAllowedError' ? 'denied' : 'unavailable');
            }
        }
        const begin = setTimeout(start, 0);
        document.addEventListener('visibilitychange', hide);
        return () => {
            clearTimeout(begin);
            document.removeEventListener('visibilitychange', hide);
            stop();
        };
    }, []);

    const message = {
        denied: arabic ? 'اسمح باستخدام الكاميرا من إعدادات المتصفح أو أدخل الرقم يدويًا.' : 'Allow camera access in browser settings or type the number manually.',
        unavailable: arabic ? 'تعذّر فتح الماسح. استخدم اتصالًا آمنًا أو أدخل الرقم يدويًا.' : 'Scanner unavailable. Use a secure connection or type the number manually.',
        timeout: arabic ? 'لم نتمكن من قراءة الباركود. حاول مجددًا أو أدخل الرقم يدويًا.' : 'No barcode read. Try again or type the number manually.',
    };
    return <>
        <video ref={video} muted playsInline hidden={!!error} style={{ width: '100%', maxHeight: '42dvh', background: '#111' }} />
        <p role="status">{message[error] || (arabic ? 'وجّه الكاميرا نحو باركود العبوة. تتم القراءة على جهازك.' : 'Point the camera at the package barcode. Scanning stays on your device.')}</p>
    </>;
}
