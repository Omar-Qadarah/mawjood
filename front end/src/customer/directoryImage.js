export function localPreview(src, width, images, origin, density) {
    if (!images || !src || origin !== 'http://127.0.0.1:8000') return null;
    const url = new URL(src, origin);
    if (url.origin !== origin) return null;
    url.searchParams.delete('preview');
    if (!/^\/(?:pharmacies\/\d+\/photos\/(?:cover|profile)|api\/v1\/medicines\/catalog\/\d+\/package-photo|demo\/medicines\/\d+\/photos\/(?:package|combined)|api\/v1\/customer\/governorates\/[a-zA-Z0-9]+\/photo)$/.test(url.pathname)) return null;
    const variants = images[url.pathname + url.search];
    if (!variants) return null;

    const edges = Object.keys(variants).map(Number).sort((a, b) => a - b);
    const edge = edges.find(size => size >= width * density) ?? edges.at(-1);
    const id = variants[edge];
    if (!/^[a-f0-9]{32}$/.test(id) || edge < width) return null;
    return 'http://127.0.0.1/mawjood-directory/' + id + '.webp';
}

export function directoryImage(photo) {
    if (!photo) return photo;

    const url = new URL(photo, window.location.origin);
    if (url.origin !== window.location.origin) return photo;

    url.searchParams.set('preview', '1');
    return url.pathname + url.search + url.hash;
}
