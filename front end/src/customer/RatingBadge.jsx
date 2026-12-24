export default function RatingBadge({ pharmacy, number, language, name, reviews = false }) {
    const ar = language === 'ar';
    const rating = pharmacy.rating_count > 0
        ? <bdi>★ {number.format(pharmacy.average_score)} ({number.format(pharmacy.rating_count)})</bdi>
        : ar ? 'لا تقييمات' : 'No reviews';

    if (!reviews) return <span className="reference-offer-rating">{rating}</span>;
    const label = (ar ? 'تقييمات' : 'Reviews for') + ' ' + name;
    return <a className="pharmacy-directory-rating" href={pharmacy.profile_url + '#profile-reviews-title'}
        aria-label={label} title={label}>{rating}</a>;
}
