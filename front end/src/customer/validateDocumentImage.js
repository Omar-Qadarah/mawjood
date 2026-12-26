export const formats = ['image/jpeg', 'image/png', 'image/webp'];

export async function validateDocumentImage(next, arabic) {
    const t = (ar, en) => arabic ? ar : en;
    if (!formats.includes(next.type) || next.size > 5 * 1024 * 1024) {
        return t('اختر صورة JPEG أو PNG أو WebP بحجم لا يزيد على ٥ ميغابايت.', 'Choose a JPEG, PNG, or WebP image up to 5 MB.');
    }
    const url = URL.createObjectURL(next);
    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        return null;
    } catch {
        return t('تعذّر قراءة الصورة. اختر صورة أخرى.', 'Could not read that image. Choose another one.');
    } finally {
        URL.revokeObjectURL(url);
    }
}
