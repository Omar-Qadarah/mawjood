<?php

namespace App\Http\Requests\Api\V1\Pharmacy;

use App\Actions\Pharmacy\StagePharmacyReviewPhotos;
use App\Models\ReviewRequest;

class ResubmitReviewRequest extends PharmacyDetailsRequest
{
    public function authorize(): bool
    {
        abort_unless($this->route('reviewRequest')->status === ReviewRequest::REJECTED, 409, 'Only a rejected request can be revised.');

        return true;
    }

    protected function prepareForValidation(): void
    {
        $review = $this->route('reviewRequest');
        if ($review->status === ReviewRequest::REJECTED) {
            // Carry forward the requested changes, using live data for fields the owner did not propose to change.
            $defaults = $review->type === ReviewRequest::UPDATE
                ? array_intersect_key($review->proposed_data, $review->changes())
                : $review->proposed_data;
            if (array_key_exists('governorate', $defaults) && $defaults['governorate'] === null) {
                unset($defaults['governorate']);
            }
            $this->mergeIfMissing($defaults);
        }

        parent::prepareForValidation();
    }

    public function rules(): array
    {
        $pharmacyRules = array_replace(parent::rules() + StagePharmacyReviewPhotos::rules(), self::insurerRules(), ['status' => ['missing']]);

        return match ($this->route('reviewRequest')->type) {
            ReviewRequest::INSURANCE => [
                'name' => ['required', 'string', 'max:120', 'regex:/\S/u'],
            ],
            ReviewRequest::UPDATE => array_replace($pharmacyRules, ['license_no' => ['missing']]),
            ReviewRequest::REGISTRATION => $pharmacyRules,
        };
    }

    public function after(): array
    {
        return $this->route('reviewRequest')->type === ReviewRequest::INSURANCE ? [] : parent::after();
    }
}
