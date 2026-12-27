<?php

namespace App\Http\Controllers\Customer;

use App\Actions\Pharmacy\PublicPharmacyCatalog;
use App\Enums\PharmacyStatus;
use App\Http\Controllers\BrowserPageController;
use App\Http\Controllers\Controller;
use App\Models\Pharmacy;
use App\Support\BundledDirectoryImage;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;

class PublicPharmacyProfileController extends Controller
{
    public function __invoke(Request $request, Pharmacy $pharmacy, BrowserPageController $page): Response
    {
        abort_unless($pharmacy->status === PharmacyStatus::Active, 404);

        $photoPath = $pharmacy->photoPath('cover');
        if (! str_starts_with($photoPath ?? '', 'directory-pharmacy-photos/')) {
            $photoPath = $pharmacy->photoPath('profile');
        }
        $photoCredit = str_starts_with($photoPath ?? '', 'directory-pharmacy-photos/')
            ? (Storage::disk('local')->json($photoPath.'.json') ?? BundledDirectoryImage::credit($photoPath))
            : null;

        $openingHours = $pharmacy->opening_hours;
        $sampleOpeningHours = $openingHours && app()->environment('local')
            && Storage::disk('local')->exists(
                'demo-pharmacy-hours/'.$pharmacy->id.'/'.hash('sha256', json_encode($openingHours, JSON_THROW_ON_ERROR))
            );

        $language = $request->query('lang') === 'en' ? 'en' : 'ar';
        $cover = $pharmacy->photoUrl('cover');
        $avatar = $pharmacy->photoUrl('profile');
        $rating = Pharmacy::query()->whereKey($pharmacy->id)->withCustomerRating()->firstOrFail();
        $pageSize = 10;
        $lastReviewPage = max(1, (int) ceil($rating->rating_count / $pageSize));
        $requestedPage = filter_var($request->query('reviews_page'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        $reviewPage = min($requestedPage ?: 1, $lastReviewPage);
        $reviews = $pharmacy->reservations()->ratedByCustomer()
            ->orderByDesc('pharmacy_reviewed_at')->orderByDesc('id')->forPage($reviewPage, $pageSize)
            ->get(['id', 'pharmacy_score', 'pharmacy_review_comment', 'pharmacy_reviewed_at'])
            ->map(fn ($review) => [
                'score' => (int) $review->pharmacy_score,
                'comment' => $review->pharmacy_review_comment,
                'reviewedAt' => $review->pharmacy_reviewed_at?->toISOString(),
            ]);

        $medicineId = $request->query('medicine_id');
        $selected = null;
        if (is_string($medicineId) && preg_match('/^[1-9][0-9]{0,18}$/D', $medicineId)) {
            $date = today('Asia/Amman')->toDateString();
            $catalog = new PublicPharmacyCatalog($pharmacy);
            $selected = $catalog->cards($catalog->query(false, $date)->whereKey($medicineId)->get(), $date)->first();
        }

        return $page($request, [
            'language' => $language,
            'photoCredit' => $photoCredit,
            'profile' => [
                'selectedMedicine' => $selected,
                'id' => $pharmacy->id,
                'name' => $language === 'ar' ? ($pharmacy->name_ar ?: $pharmacy->name_en) : $pharmacy->name_en,
                'address' => $pharmacy->address,
                'city' => $pharmacy->city,
                'jfdaNumber' => ctype_digit($pharmacy->license_no ?? '') ? $pharmacy->license_no : null,
                'openingHours' => $openingHours,
                'openNow' => $pharmacy->isOpenAt(now('Asia/Amman')),
                'averageScore' => $rating->average_score === null ? null : round((float) $rating->average_score, 1),
                'ratingCount' => (int) $rating->rating_count,
                'reviews' => $reviews,
                'reviewPage' => $reviewPage,
                'lastReviewPage' => $lastReviewPage,
                'sampleOpeningHours' => $sampleOpeningHours,
                'coordinates' => [(float) $pharmacy->latitude, (float) $pharmacy->longitude],
                'phone' => $pharmacy->contactPhone(),
                'insurers' => $pharmacy->acceptedInsurers()->get(['name', 'name_ar', 'name_en'])->toBase()
                    ->map(fn ($company) => $company->displayName($language)),
                'coverUrl' => $cover ?? $avatar,
                'photoUrl' => $avatar ?? $cover,
                'photoPosition' => ! $avatar || $pharmacy->photoPath('profile') === $photoPath
                    ? ($photoCredit['focus'] ?? null) : null,
            ],
            'medicineUrl' => route('api.v1.pharmacies.medicines', $pharmacy, absolute: false),
        ]);
    }
}
