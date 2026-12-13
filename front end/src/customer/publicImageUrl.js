// Only explicit public assets are eligible. Never send application URLs or cookies to the CDN.
const publicPaths = [
    /^\/api\/v1\/customer\/governorates\/[a-zA-Z0-9]+\/photo$/,
    /^\/api\/v1\/medicines\/catalog\/\d+\/package-photo$/,
    /^\/pharmacies\/\d+\/photos\/(profile|cover)$/,
];

export function publicImageUrl(src, width, config, origin) {
    if (!config?.images || !src || !/^[a-zA-Z0-9_-]+$/.test(config.cloud ?? '')) return null;
    const url = new URL(src, origin);
    if (url.origin !== origin || !publicPaths.some(pattern => pattern.test(url.pathname))) return null;
    url.searchParams.delete('preview');
    if (url.search && !/^\?v=[a-f0-9]{12}$/.test(url.search)) return null;
    const id = config.images[url.pathname + url.search];
    if (typeof id !== 'string' || !/^[\w-]+(?:\/[\w-]+)*$/.test(id)) return null;
    return 'https://res.cloudinary.com/' + config.cloud + '/image/upload/c_limit,w_' + width + ',f_auto,q_auto/' + id;
}
