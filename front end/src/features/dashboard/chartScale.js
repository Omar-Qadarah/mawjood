export function chartScale(values, monetary) {
    const high = Math.max(0, ...values), low = Math.min(0, ...values);
    const rawStep = Math.max(monetary ? .001 : 1, (high - low) / 4 || 1);
    const magnitude = 10 ** Math.floor(Math.log10(rawStep));
    let step = magnitude * ([1, 2, 5, 10].find(value => value * magnitude >= rawStep) || 10);
    // Align zero with a tick even when the series crosses zero.
    while (Math.ceil(high / step) + Math.ceil(-low / step) > 4) step *= 2;
    const min = high === 0 && low < 0 ? -4 * step : Math.floor(low / step) * step;
    const max = min + 4 * step;
    return { min, max, step };
}
