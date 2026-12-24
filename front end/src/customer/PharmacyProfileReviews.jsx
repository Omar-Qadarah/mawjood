import PageControls from '../components/PageControls';
import { useEffect, useRef } from 'react';

export default function PharmacyProfileReviews({ profile, language }) {
    const heading = useRef(null);
    const ar = language === 'ar';
    const t = (arabic, english) => ar ? arabic : english;
    const locale = ar ? 'ar-JO' : 'en-GB';
    const number = new Intl.NumberFormat(locale);
    const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'Asia/Amman' });
    const { ratingCount, averageScore, reviews = [], reviewPage, lastReviewPage } = profile;

    useEffect(() => {
        if (location.hash !== '#profile-reviews-title') return;
        const frame = requestAnimationFrame(() => {
            heading.current?.focus({ preventScroll: true });
            heading.current?.scrollIntoView({ block: 'center' });
        });
        return () => cancelAnimationFrame(frame);
    }, []);

    function reviewPageUrl(page) {
        const url = new URL(location.href);
        if (page === 1) url.searchParams.delete('reviews_page');
        else url.searchParams.set('reviews_page', page);
        url.hash = 'profile-reviews-title';
        return url.pathname + url.search + url.hash;
    }

    return <section className="pharmacy-profile-panel pharmacy-profile-reviews" aria-labelledby="profile-reviews-title">
        <header className="pharmacy-reviews-heading">
            <h2 ref={heading} tabIndex={-1} id="profile-reviews-title">{t('التقييمات', 'Reviews')}</h2>
            {ratingCount > 0 && <p className="pharmacy-review-summary">
                <bdi>★ {number.format(averageScore)} / {number.format(5)}</bdi>
                <span>{number.format(ratingCount)} {t('تقييم', ratingCount === 1 ? 'rating' : 'ratings')}</span>
            </p>}
        </header>
        {reviews.length ? <ol className="pharmacy-review-list">{reviews.map((review, index) => {
            const score = number.format(review.score);
            return <li className="pharmacy-review-entry" key={index}>
                <div className="pharmacy-review-score">
                    <span className="pharmacy-review-stars" role="img"
                        aria-label={t(score + ' من ' + number.format(5), score + ' out of ' + number.format(5))}>
                        {'★'.repeat(review.score) + '☆'.repeat(5 - review.score)}
                    </span>
                </div>
                <div className="pharmacy-review-meta">
                    <span>{t('استلام مؤكّد', 'Verified pickup')}</span>
                    {review.reviewedAt
                        ? <time dateTime={review.reviewedAt}>{date.format(new Date(review.reviewedAt))}</time>
                        : <span>{t('تاريخ التقييم غير مسجّل', 'Review date unavailable')}</span>}
                </div>
                {review.comment && <p className="pharmacy-review-comment"><bdi dir="auto">{review.comment}</bdi></p>}
            </li>;
        })}</ol> : <p className="pharmacy-reviews-empty">{t('لا توجد تقييمات بعد.', 'No reviews yet.')}</p>}
        {lastReviewPage > 1 && <PageControls className="pharmacy-review-pagination" label={t('صفحات التقييمات', 'Review pages')} buttonClass="pharmacy-profile-secondary"
            current={reviewPage} last={lastReviewPage} hrefFor={reviewPageUrl}
            previous={t('السابق', 'Previous')} next={t('التالي', 'Next')}>
            <span>{t('صفحة', 'Page')} {number.format(reviewPage)} / {number.format(lastReviewPage)}</span>
        </PageControls>}
    </section>;
}
