export function directoryImage(photo) {
    if (!photo) return photo;

    const url = new URL(photo, window.location.origin);
    if (url.origin !== window.location.origin) return photo;

    url.searchParams.set('preview', '1');
    return url.pathname + url.search + url.hash;
}
