<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Pharmacy\DecideReviewRequestAction;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\ReviewRequestResource;
use App\Models\ReviewRequest;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

class ReviewRequestController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:120'],
            'type' => ['sometimes', Rule::in(ReviewRequest::TYPES)],
            'status' => ['sometimes', Rule::in([...ReviewRequest::STATUSES, 'decided'])],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'between:1,100'],
            'with_counts' => ['sometimes', 'boolean'],
            'governorate' => ['nullable', Rule::in(array_keys(config('jordan')))],
        ]);

        $status = $filters['status'] ?? null;
        $scoped = ReviewRequest::query()->when(isset($filters['governorate']), fn ($query) => $query
            ->whereHas('pharmacy', fn ($pharmacy) => $pharmacy->where('governorate', $filters['governorate'])));
        $reviews = (clone $scoped)->with('pharmacy:id,name_ar,name_en')
            ->when(isset($filters['type']), fn ($query) => $query->where('type', $filters['type']))
            ->when($status === 'decided', fn ($query) => $query->whereIn('status', [ReviewRequest::APPROVED, ReviewRequest::REJECTED]))
            ->when($status !== null && $status !== 'decided', fn ($query) => $query->where('status', $status))
            ->when($filters['search'] ?? null, function ($query, string $search): void {
                $pattern = '%'.strtr($search, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
                $query->where(function ($matches) use ($pattern, $search): void {
                    $matches->whereRaw("search_text LIKE ? ESCAPE '!'", [$pattern]);
                    if (ctype_digit($search) && strlen($search) < 19) {
                        $matches->orWhere('id', (int) $search);
                    }
                });
            })
            ->orderByDesc('submitted_at')->orderByDesc('id')
            ->paginate($filters['per_page'] ?? 20)->withQueryString();

        $response = ReviewRequestResource::collection($reviews);

        if ($request->boolean('with_counts')) {
            $counts = (clone $scoped)->selectRaw('status, COUNT(*) AS total')->groupBy('status')->pluck('total', 'status');
            $response->additional(['status_counts' => [
                'pending' => (int) ($counts[ReviewRequest::PENDING] ?? 0),
                'decided' => (int) ($counts[ReviewRequest::APPROVED] ?? 0) + (int) ($counts[ReviewRequest::REJECTED] ?? 0),
            ]]);
        }

        return $response;
    }

    public function show(ReviewRequest $reviewRequest): ReviewRequestResource
    {
        return ReviewRequestResource::make($reviewRequest->load(['pharmacy', 'insuranceCompany', 'submitter:id,name']));
    }

    public function approve(Request $request, ReviewRequest $reviewRequest, DecideReviewRequestAction $action): ReviewRequestResource
    {
        return $this->show($action->execute($reviewRequest, $request->user(), true));
    }

    public function reject(Request $request, ReviewRequest $reviewRequest, DecideReviewRequestAction $action): ReviewRequestResource
    {
        $request->merge(['reason' => is_string($request->input('reason')) ? trim($request->input('reason')) : $request->input('reason')]);
        $data = $request->validate(['reason' => ['required', 'string', 'max:1000']]);

        return $this->show($action->execute($reviewRequest, $request->user(), false, $data['reason']));
    }
}
