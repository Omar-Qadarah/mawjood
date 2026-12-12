// Keep reserved addresses intact for authentication and Stripe eligibility.
export function isPlaceholderEmail(email) {
    return /@[^@\s]+\.test$|@example\.com$/i.test(email || '');
}

export function displayEmail(email) {
    if (!email) return '—';
    if (!isPlaceholderEmail(email)) return email;
    const prefix = email.split('@')[0].slice(0, 2);
    return prefix + '•••@•••';
}
