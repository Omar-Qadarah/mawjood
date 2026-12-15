import { useId, useLayoutEffect, useRef } from 'react';

const spots = [[69, 185], [361, 81], [101, 73], [347, 207]];
const clamp = value => Math.min(1, Math.max(0, value));

function ease(time, start, end) {
    const x = clamp((time - start) / (end - start));
    return x * x * (3 - 2 * x);
}

function animate(svg, prefix) {
    const nodes = new Map(Array.from(svg.querySelectorAll('[id]'), node => [node.id.slice(prefix.length + 1), node]));
    const attr = (key, name, value) => nodes.get(key).setAttribute(name, value);
    const transform = (key, value) => attr(key, 'transform', value);
    const opacity = (key, value) => attr(key, 'opacity', clamp(value));
    const path = nodes.get('route');
    const length = path.getTotalLength();

    function draw(t) {
        const intro = ease(t, .04, .77);
        const merge = ease(t, .47, .81);
        const pin = ease(t, .83, 1.16);
        const exit = ease(t, 3.45, 4);
        const fade = 1 - exit;
        const impact = Math.sin(clamp((t - .76) / .42) * Math.PI);
        const bob = Math.sin((t - 1.18) * 5) * 3 * pin * fade;
        const y = 125 - 32 * pin * fade + bob + 10 * impact;
        const gap = 42 * (1 - intro) + 10 * (1 - merge) + 52 * exit;
        const rotation = 142 + 180 * (intro + exit);
        const scale = 1.53 - .53 * pin * fade + .17 * impact;
        const logo = ease(t, .85, 1.03) * (1 - ease(t, 3.45, 3.7));

        transform('city', `translate(216 156) scale(${1 + .09 * pin * fade}) translate(-216 -156)`);
        transform('pill', `translate(216 ${y}) rotate(${rotation}) scale(${scale})`);
        transform('left', `translate(${-gap} 0)`);
        transform('right', `translate(${gap} 0)`);
        opacity('pill', 1 - logo);
        transform('marker', `translate(216 ${y + 12}) scale(${(pin + .18 * impact) * fade})`);
        opacity('marker', pin * fade);
        transform('mark', `translate(216 ${y}) rotate(-38)`);
        opacity('mark', logo);
        opacity('glow', .45 + .48 * impact + .45 * pin * fade);

        for (let i = 0; i < 3; i++) {
            const f = clamp((t - .79 - i * .54) / 1.94);
            attr('r' + i, 'rx', 12 + f * 222);
            attr('r' + i, 'ry', 5 + f * 93);
            attr('r' + i, 'stroke-width', 3 - f * 2);
            opacity('r' + i, Math.sin(Math.PI * f) * (.94 - .7 * f) * fade);
        }

        const distance = ease(t, 1.04, 2.95) * length;
        const point = path.getPointAtLength(distance);
        attr('trail', 'stroke-dasharray', `${distance} ${length + 1}`);
        opacity('trail', fade);
        attr('bead', 'cx', point.x);
        attr('bead', 'cy', point.y);
        opacity('bead', distance > 0 ? fade : 0);
        spots.forEach((_, i) => {
            const progress = ease(t, [.86, 2.65, 1.3, 1.68][i], [1.23, 3.05, 1.65, 2.1][i]) * fade;
            transform('x' + i, `scale(${.7 + .36 * progress + .25 * Math.sin(progress * Math.PI)})`);
            opacity('x' + i, .32 + .68 * progress);
        });

        for (let i = 0; i < 22; i++) {
            const angle = i * 2.39996;
            const f = clamp((t - .77 - (i % 5) * .062) / (1.15 + i % 4 * .32));
            const radius = 24 + (1 - (1 - f) ** 3) * (57 + i % 7 * 12);
            const x = 216 + radius * Math.cos(angle);
            const y = 111 + radius * .68 * Math.sin(angle);
            const size = Math.sin(f * Math.PI) * (i % 5 === 0 ? 1 : .28);
            transform('p' + i, `translate(${x} ${y}) rotate(${f * 96}) scale(${size})`);
            opacity('p' + i, (1 - f * f) * clamp((y - 51) / 16));
        }
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const start = performance.now();
    let frame;
    function tick() {
        draw(reduced.matches ? 3.1 : ((performance.now() - start) % 4000) / 1000);
        if (!reduced.matches) frame = requestAnimationFrame(tick);
    }
    function restart() {
        cancelAnimationFrame(frame);
        tick();
    }
    tick();
    reduced.addEventListener('change', restart);
    return () => {
        reduced.removeEventListener('change', restart);
        cancelAnimationFrame(frame);
    };
}

export default function SmartSearchPulse() {
    const art = useRef(null);
    const prefix = useId();
    useLayoutEffect(() => animate(art.current, prefix), [prefix]);

    return <svg ref={art} className="smart-pulse-art" viewBox="0 0 432 256" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
        <defs>
            <radialGradient id={`${prefix}-sea`}>
                <stop stop-color="#0b674e"/>
                <stop offset=".56" stop-color="#084234"/>
                <stop offset="1" stop-color="#06251f"/>
            </radialGradient>
            <radialGradient id={`${prefix}-halo`}>
                <stop stop-color="#6effb0" stop-opacity=".64"/>
                <stop offset=".48" stop-color="#16f794" stop-opacity=".18"/>
                <stop offset="1" stop-color="#00e98c" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id={`${prefix}-jade`} x2=".6" y2="1">
                <stop stop-color="#baffd8"/>
                <stop offset=".35" stop-color="#41f598"/>
                <stop offset="1" stop-color="#00bc67"/>
            </linearGradient>
            <linearGradient id={`${prefix}-glass`} x2="0" y2="1">
                <stop stop-color="white"/>
                <stop offset=".65" stop-color="#ddfff2"/>
                <stop offset="1" stop-color="#84dcbc"/>
            </linearGradient>
            <linearGradient id={`${prefix}-fade`} x2="0" y2="1">
                <stop stop-color="#001c18" stop-opacity=".82"/>
                <stop offset=".45" stop-color="#02241d" stop-opacity="0"/>
                <stop offset="1" stop-color="#001c18" stop-opacity=".42"/>
            </linearGradient>
            <pattern id={`${prefix}-streets`} width="155" height="101" patternUnits="userSpaceOnUse" patternTransform="rotate(-26) skewX(12)">
                <path d="M0 0H155V101H0Z M48 0V61H155M96 0V61M0 28H96M20 28V101M72 61V101M120 61V101M122 0V32H155" fill="none" stroke="#7affce" strokeWidth="1.1" opacity=".18"/>
                <path d="M52 4h40v20H52zM76 65h40v32H76z" fill="#70f1a0" opacity=".08"/>
            </pattern>
            <path id={`${prefix}-pin`} d="M0 51C-7 51-43 12-43-12a43 43 0 1 1 86 0C43 12 7 51 0 51Z"/>
            <g id={`${prefix}-cross`}>
                <rect x="-13" y="-13" width="26" height="26" rx="8" fill="#06523e" stroke="#58e8ac"/>
                <path d="M0-6V6M-6 0H6" stroke="#a2ffcc" strokeWidth="4" strokeLinecap="round"/>
            </g>
            <path id={`${prefix}-spark`} d="M0-10Q1-1 9 0Q1 1 0 10Q-1 1-9 0Q-1-1 0-10" fill="#dcffcd"/>
            <path id={`${prefix}-route`} d="M69 185L119 161Q124 159 128 162L150 180Q154 183 160 181L216 156L256 137Q263 134 268 138L290 155Q295 158 301 154L337 137Q341 134 337 130L315 109Q311 105 316 102L361 81"/>
        </defs>
        <rect width="432" height="256" fill={`url(#${prefix}-sea)`}/>
        <g id={`${prefix}-city`}>
            <rect x="-50" y="-50" width="532" height="356" fill={`url(#${prefix}-streets)`}/>
            <path d="M-30 230L139 152Q172 139 179 120L247-15M69-30L153 51Q175 72 209 68L322 51L478 64M-30 43L138 201Q162 224 212 222L482 202M225 285L269 201Q280 180 306 168L472 89" fill="none" stroke="#7adfbc" strokeWidth="4" opacity=".17"/>
        </g>
        <rect width="432" height="256" fill={`url(#${prefix}-fade)`}/>
        <ellipse id={`${prefix}-glow`} cx="216" cy="128" rx="157" ry="137" fill={`url(#${prefix}-halo)`}/>
        <g fill="none" stroke="#68ffb1">
            {[0, 1, 2].map(i => <ellipse key={i} cx="216" cy="156" id={`${prefix}-r${i}`} />)}
        </g>
        <use href={`#${prefix}-route`} stroke="#94ffc6" strokeWidth="2.4" strokeDasharray="3 6" opacity=".4" fill="none"/>
        <use id={`${prefix}-trail`} href={`#${prefix}-route`} stroke="#85ffb7" strokeWidth="3.3" strokeLinecap="round" fill="none"/>
        <circle id={`${prefix}-bead`} r="4" fill="#fff"/>
        {spots.map(([x, y], i) => <g key={i} transform={`translate(${x} ${y})`}>
            <use id={`${prefix}-x${i}`} href={`#${prefix}-cross`} />
        </g>)}
        <ellipse cx="216" cy="156" rx="24" ry="8" fill="#05271c" opacity=".45"/>
        <ellipse cx="216" cy="156" rx="15" ry="5" fill="#65ffab" opacity=".65"/>
        <g id={`${prefix}-marker`}>
            <use href={`#${prefix}-pin`} y="5" fill="#027442"/>
            <use href={`#${prefix}-pin`} fill={`url(#${prefix}-jade)`} stroke="#9bfeca" strokeWidth="1.3"/>
            <path d="M-33-25Q-24-46-3-47" stroke="white" opacity=".57" strokeWidth="3" fill="none" strokeLinecap="round"/>
        </g>
        <g id={`${prefix}-pill`}>
            <g id={`${prefix}-left`}>
                <path d="M0 -12H-13a12 12 0 1 0 0 24H0Z" fill={`url(#${prefix}-jade)`} stroke="#cfffdf" strokeWidth="1.2"/>
                <path d="M-19-5Q-17-8-11-8" stroke="white" strokeWidth="2" strokeLinecap="round" fill="none"/>
            </g>
            <g id={`${prefix}-right`}>
                <path d="M0-12H13a12 12 0 1 1 0 24H0Z" fill={`url(#${prefix}-glass)`} stroke="white" strokeWidth="1.2"/>
            </g>
        </g>
        <g id={`${prefix}-mark`}>
            <rect x="-24" y="-12" width="48" height="24" rx="12" fill="none" stroke="#06281e" strokeWidth="4.5"/>
            <path d="M0-12H-12a12 12 0 0 0 0 24H0Z" fill="#06281e"/>
        </g>
        {Array.from({ length: 22 }, (_, i) => <use key={i} href={`#${prefix}-spark`} id={`${prefix}-p${i}`} />)}
    </svg>;
}
