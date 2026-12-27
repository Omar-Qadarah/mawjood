// Equal time steps. A horizontal tangent at extrema prevents false peaks.
export function smoothPath(points) {
    const slopes = points.slice(1).map(([, y], i) => y - points[i][1]);
    const tangents = points.map((_, i) => {
        if (!i) return slopes[0];
        if (i === slopes.length) return slopes[i - 1];
        const a = slopes[i - 1], b = slopes[i];
        return a * b > 0 ? 2 * a * b / (a + b) : 0;
    });
    let path = 'M' + points[0].join(' ');
    for (let i = 1; i < points.length; i++) {
        const [x, y] = points[i], [prevX, prevY] = points[i - 1];
        const dx = (x - prevX) / 3;
        path += ' C' + [prevX + dx, prevY + tangents[i - 1] / 3, x - dx, y - tangents[i] / 3, x, y].join(' ');
    }
    return path;
}
