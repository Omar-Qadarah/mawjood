<?php

use App\Http\Controllers\Api\V1\Admin\ActiveIngredientController;
use App\Http\Controllers\Api\V1\LiveUpdateController;
use App\Http\Controllers\Api\V1\PortalSearchController;
use App\Http\Controllers\Api\V1\Admin\InsuranceCompanyController;
use App\Http\Controllers\Api\V1\Auth\CustomerAddressController;
use App\Http\Controllers\Api\V1\Pharmacy\OwnerPharmacyInsuranceController;
use App\Http\Controllers\Api\V1\Auth\ChangePasswordController;
use App\Http\Controllers\Api\V1\Auth\CloseCustomerAccountController;
use App\Http\Controllers\Api\V1\Admin\AdminPharmacyController;
use App\Http\Controllers\Api\V1\Auth\AccountProfileController;
use App\Http\Controllers\Api\V1\Admin\AdminReservationController;
use App\Http\Controllers\Api\V1\Admin\AuditLogController;
use App\Http\Controllers\Api\V1\Admin\CustomerController;
use App\Http\Controllers\Api\V1\Admin\AnonymizeCustomerController;
use App\Http\Controllers\Api\V1\Admin\DashboardSummaryController;
use App\Http\Controllers\Api\V1\Admin\ExpiringInventoryBatchController;
use App\Http\Controllers\Api\V1\Admin\InventoryController;
use App\Http\Controllers\Api\V1\Admin\MedicineController;
use App\Http\Controllers\Api\V1\Admin\PharmacyApplicationSummaryController;
use App\Http\Controllers\Api\V1\Admin\PharmacyApprovalController;
use App\Http\Controllers\Api\V1\Admin\ReviewRequestController;
use App\Http\Controllers\Api\V1\Pharmacy\InsuranceCompanySuggestionController;
use App\Http\Controllers\Api\V1\Admin\PharmacyMapController;
use App\Http\Controllers\Api\V1\Admin\StockMovementController;
use App\Http\Controllers\Api\V1\Auth\LoginController;
use App\Http\Controllers\Api\V1\Auth\LogoutController;
use App\Http\Controllers\Api\V1\Auth\MeController;
use App\Http\Controllers\Api\V1\Auth\CustomerPasswordRecoveryController;
use App\Http\Controllers\Api\V1\Auth\RegisterController;
use App\Http\Controllers\Api\V1\Auth\ResetAdminPasswordController;
use App\Http\Controllers\Api\V1\Auth\SendAdminPasswordResetController;
use App\Http\Controllers\Api\V1\Medicine\MedicineSearchController;
use App\Http\Controllers\Api\V1\Medicine\PublicMedicineDetailsController;
use App\Http\Controllers\Api\V1\Medicine\RelatedMedicinesController;
use App\Http\Controllers\Api\V1\Medicine\PublicMedicineDirectoryController;
use App\Http\Controllers\Api\V1\Medicine\PublicMedicineSuggestionsController;
use App\Http\Controllers\Api\V1\Medicine\PublicMedicinePackagePhotoController;
use App\Http\Controllers\Api\V1\Customer\CustomerHomeController;
use App\Http\Controllers\Api\V1\Customer\GovernoratePhotoController;
use App\Http\Controllers\Api\V1\Medicine\PlaceSearchController;
use App\Http\Controllers\Api\V1\Medicine\ReversePlaceController;
use App\Http\Controllers\Api\V1\Medicine\SmartMedicineSearchController;
use App\Http\Controllers\Api\V1\Pharmacy\InventoryCatalogController;
use App\Http\Controllers\Api\V1\Pharmacy\OwnerStockMovementController;
use App\Http\Controllers\Api\V1\Pharmacy\OwnerInventoryPhotoController;
use App\Http\Controllers\Api\V1\Pharmacy\OwnedPharmaciesController;
use App\Http\Controllers\Api\V1\Pharmacy\OwnerPharmacyDetailsController;
use App\Http\Controllers\Api\V1\Pharmacy\OwnerReviewRequestController;
use App\Http\Controllers\Api\V1\Pharmacy\OwnerAttentionController;
use App\Http\Controllers\Api\V1\Pharmacy\OwnerOverviewController;
use App\Http\Controllers\Api\V1\Pharmacy\PharmacyController;
use App\Http\Controllers\Api\V1\Pharmacy\OwnerPharmacyPhotoController;
use App\Http\Controllers\Api\V1\Pharmacy\ReviewPharmacyPhotoController;
use App\Http\Controllers\Api\V1\Pharmacy\PublicPharmacyStockController;
use App\Http\Controllers\Api\V1\Pharmacy\PublicPharmacySuggestionsController;
use App\Http\Controllers\Api\V1\Prescription\CompletePrescriptionStockController;
use App\Http\Controllers\Api\V1\Prescription\PrescriptionController;
use App\Http\Controllers\Api\V1\Prescription\ReadPrescriptionController;
use App\Http\Controllers\Api\V1\Reservation\PickupReceiptController;
use App\Http\Controllers\Api\V1\Reservation\ReservationController;
use App\Http\Controllers\Api\V1\Reservation\CustomerReservationListController;
use App\Http\Controllers\Api\V1\Reservation\CustomerReservationNotificationController;
use App\Http\Controllers\Api\V1\Reservation\SandboxCheckoutController;
use App\Http\Controllers\Api\V1\Reservation\StripeReservationWebhookController;
use App\Http\Middleware\EnsurePharmacyOwner;
use App\Http\Middleware\EnsurePortalAccess;
use App\Http\Middleware\RejectAnonymizedAccount;
use App\Http\Middleware\ThrottleReservationCompletion;
use Illuminate\Support\Facades\Route;

Route::pattern('medicine', '[0-9]+');
Route::pattern('inventoryItem', '[0-9]+');
Route::pattern('activeIngredient', '[0-9]+');

Route::prefix('v1')
    ->name('api.v1.')
    ->group(function () {

        Route::post('stripe/reservation-webhook', StripeReservationWebhookController::class)
            ->name('stripe.reservation-webhook');

        // Public authentication routes
        Route::post('auth/register', RegisterController::class)
            ->middleware('throttle:register')
            ->name('auth.register');

        Route::post('auth/login', LoginController::class)
            ->middleware('throttle:login')
            ->name('auth.login');

        Route::post('auth/admin/login', LoginController::class)
            ->middleware('throttle:login')
            ->name('auth.admin.login');

        Route::post('auth/forgot-password', [CustomerPasswordRecoveryController::class, 'sendLink'])
            ->middleware('throttle:6,1,customer-reset-link')
            ->name('auth.forgot-password');

        Route::post('auth/reset-password', [CustomerPasswordRecoveryController::class, 'reset'])
            ->middleware('throttle:10,1,customer-reset-complete')
            ->name('auth.reset-password');

        Route::post('auth/admin/forgot-password', SendAdminPasswordResetController::class)
            ->middleware('throttle:6,1,admin-reset-link')
            ->name('auth.admin.forgot-password');

        Route::post('auth/admin/reset-password', ResetAdminPasswordController::class)
            ->middleware('throttle:10,1,admin-reset-complete')
            ->name('auth.admin.reset-password');

        Route::get('insurance-companies', [InsuranceCompanyController::class, 'publicIndex'])->name('insurance-companies');
        Route::get('pharmacies/{pharmacy}/medicines', PublicPharmacyStockController::class)
            ->whereNumber('pharmacy')->middleware('throttle:60,1,public-pharmacy-stock')->name('pharmacies.medicines');
        Route::get('medicines/search', MedicineSearchController::class)->name('medicines.search');
        Route::get('customer/home', CustomerHomeController::class)->name('customer.home');
        Route::get('customer/governorates/{code}/photo', GovernoratePhotoController::class)
            ->whereAlphaNumeric('code')->name('customer.governorate-photo');
        Route::get('pharmacies/suggestions', PublicPharmacySuggestionsController::class)->name('pharmacies.suggestions');
        Route::get('medicines/suggestions', PublicMedicineSuggestionsController::class)->name('medicines.suggestions');
        Route::get('medicines/related/{medicine}', RelatedMedicinesController::class)->whereNumber('medicine')->name('medicines.related');
        Route::get('medicines/catalog', PublicMedicineDirectoryController::class)->name('medicines.catalog.index');
        Route::get('medicines/catalog/{medicine}', PublicMedicineDetailsController::class)->whereNumber('medicine')->name('medicines.catalog.show');
        Route::get('medicines/catalog/{medicine}/package-photo', PublicMedicinePackagePhotoController::class)
            ->whereNumber('medicine')->name('medicines.catalog.photo');
        Route::get('places/search', PlaceSearchController::class)->middleware('throttle:30,1,place-search')->name('places.search');
        Route::get('places/reverse', ReversePlaceController::class)->middleware('throttle:30,1,place-reverse')->name('places.reverse');

        Route::post('medicines/smart-search', SmartMedicineSearchController::class)
            ->middleware('throttle:smart-search')->name('medicines.smart-search');

        $profileRoutes = function () {
            Route::post('profile', [AccountProfileController::class, 'update'])->name('profile.update');
            Route::get('profile/avatar', [AccountProfileController::class, 'avatar'])->name('profile.avatar');
            Route::get('profile/avatar/original', [AccountProfileController::class, 'originalAvatar'])
                ->name('profile.avatar.original');
            Route::patch('profile/password', ChangePasswordController::class)
                ->middleware('throttle:10,1')->name('profile.password');
        };

        Route::match(['POST', 'PUT', 'DELETE'], 'push-subscriptions', \App\Http\Controllers\Api\V1\PushSubscriptionController::class)
            ->middleware(['auth:sanctum', RejectAnonymizedAccount::class, 'throttle:30,1,push-subscriptions'])
            ->name('push-subscriptions');

        Route::get('live-updates', LiveUpdateController::class)
            ->middleware(['auth:sanctum', RejectAnonymizedAccount::class, 'throttle:60,1,live-updates'])
            ->name('live-updates');

        // Administrator routes
        Route::middleware(['auth:sanctum', RejectAnonymizedAccount::class, 'admin'])
            ->prefix('admin')
            ->name('admin.')
            ->group(function () use ($profileRoutes) {
                Route::group([], $profileRoutes);
                Route::get('quick-search', PortalSearchController::class)->name('quick-search');
                Route::get('pharmacy-sites', PharmacyMapController::class)->name('pharmacy-sites');
                Route::get('pharmacies/{pharmacy}/review-summary', PharmacyApplicationSummaryController::class)
                    ->name('pharmacies.review-summary');
                Route::post('pharmacies/{pharmacy}/review-summary', PharmacyApplicationSummaryController::class)
                    ->middleware('throttle:10,1')->name('pharmacies.review-summary.generate');
                Route::post('pharmacies/{pharmacy}/approve', PharmacyApprovalController::class)->name('pharmacies.approve');
                Route::get('review-requests', [ReviewRequestController::class, 'index'])->name('review-requests.index');
                Route::get('review-requests/{reviewRequest}', [ReviewRequestController::class, 'show'])->whereNumber('reviewRequest')->name('review-requests.show');
                Route::get('review-requests/{reviewRequest}/photos/{photo}', [ReviewPharmacyPhotoController::class, 'admin'])
                    ->whereNumber('reviewRequest')->whereIn('photo', ['profile', 'cover'])->name('review-requests.photos');
                Route::post('review-requests/{reviewRequest}/approve', [ReviewRequestController::class, 'approve'])->whereNumber('reviewRequest')->name('review-requests.approve');
                Route::post('review-requests/{reviewRequest}/reject', [ReviewRequestController::class, 'reject'])->whereNumber('reviewRequest')->name('review-requests.reject');
                Route::get('pharmacies/{pharmacy}/photos/{photo}', [AdminPharmacyController::class, 'photo'])
                    ->whereNumber('pharmacy')->whereIn('photo', ['profile', 'cover'])->name('pharmacies.photos');
                Route::apiResource('pharmacies', AdminPharmacyController::class);
                Route::apiResource('customers', CustomerController::class);
                Route::apiResource('insurance-companies', InsuranceCompanyController::class)
                    ->parameters(['insurance-companies' => 'insurer'])->only(['index', 'show', 'store', 'update']);
                Route::post('customers/{customer}/anonymize', AnonymizeCustomerController::class)
                    ->whereNumber('customer')->name('customers.anonymize');
                Route::get('medicines/{medicine}/package-photo', [MedicineController::class, 'packagePhoto'])
                    ->whereNumber('medicine')->name('medicines.package-photo');
                Route::apiResource('medicines', MedicineController::class);
                Route::apiResource('active-ingredients', ActiveIngredientController::class)
                    ->parameters(['active-ingredients' => 'activeIngredient']);
                Route::get('reservations', [AdminReservationController::class, 'index'])->name('reservations.index');
                Route::get('reservations/{reservation}', [AdminReservationController::class, 'showForAdmin'])
                    ->whereNumber('reservation')->name('reservations.show');
                Route::get('activity-log', AuditLogController::class)->name('activity-log.index');
                Route::get('activity-log/{event}', [AuditLogController::class, 'show'])->whereNumber('event')->name('activity-log.show');
                Route::get('dashboard/summary', DashboardSummaryController::class)
                    ->name('dashboard.summary');
            });
        Route::get('pharmacy-operations/pharmacies', OwnedPharmaciesController::class)
            ->middleware(['auth:sanctum', RejectAnonymizedAccount::class, EnsurePharmacyOwner::class.':account'])->name('pharmacy-operations.pharmacies.index');

        Route::get('pharmacy-operations/pharmacies/directory', [OwnedPharmaciesController::class, 'directory'])
            ->middleware(['auth:sanctum', RejectAnonymizedAccount::class, EnsurePharmacyOwner::class.':account'])
            ->name('pharmacy-operations.pharmacies.directory');

        Route::middleware(['auth:sanctum', RejectAnonymizedAccount::class, EnsurePharmacyOwner::class.':account'])
            ->prefix('pharmacy-operations')->name('pharmacy-operations.')
            ->group(function () use ($profileRoutes) {
                Route::get('attention', OwnerAttentionController::class)->name('attention');
                Route::get('quick-search', PortalSearchController::class)->name('quick-search');
                Route::group([], $profileRoutes);
            });

        Route::middleware(['auth:sanctum', RejectAnonymizedAccount::class, EnsurePharmacyOwner::class])
            ->prefix('pharmacy-operations')
            ->name('pharmacy-operations.')
            ->group(function () {
                Route::get('overview', OwnerOverviewController::class)->name('overview');
                Route::get('pharmacies/{pharmacy}', [OwnerPharmacyDetailsController::class, 'show'])
                    ->whereNumber('pharmacy')->name('pharmacies.show');
                Route::patch('pharmacies/{pharmacy}', [OwnerPharmacyDetailsController::class, 'update'])
                    ->whereNumber('pharmacy')->name('pharmacies.update');
                Route::match(['post', 'delete'], 'pharmacies/{pharmacy}/photos/{photo}', OwnerPharmacyPhotoController::class)
                    ->whereNumber('pharmacy')->whereIn('photo', ['cover', 'profile'])
                    ->middleware('throttle:15,1,owner-pharmacy-photos')->name('pharmacies.photos');
                Route::get('pharmacies/{pharmacy}/insurance', [OwnerPharmacyInsuranceController::class, 'show'])
                    ->whereNumber('pharmacy')->name('pharmacies.insurance.show');
                Route::patch('pharmacies/{pharmacy}/insurance', [OwnerPharmacyInsuranceController::class, 'update'])
                    ->whereNumber('pharmacy')->name('pharmacies.insurance.update');
                Route::prefix('pharmacies/{pharmacy}/review-requests')->name('pharmacies.review-requests.')
                    ->where(['pharmacy' => '[0-9]+'])->scopeBindings()->group(function () {
                        Route::get('/', [OwnerReviewRequestController::class, 'index'])->name('index');
                        Route::get('{reviewRequest}', [OwnerReviewRequestController::class, 'show'])
                            ->whereNumber('reviewRequest')->name('show');
                        Route::get('{reviewRequest}/photos/{photo}', [ReviewPharmacyPhotoController::class, 'owner'])
                            ->whereNumber('reviewRequest')->whereIn('photo', ['profile', 'cover'])->name('photos');
                        Route::post('{reviewRequest}/resubmit', [OwnerReviewRequestController::class, 'resubmit'])
                            ->whereNumber('reviewRequest')->name('resubmit');
                    });
                Route::post('insurance-company-suggestions', InsuranceCompanySuggestionController::class)->name('insurance-company-suggestions.store');
                Route::get('stock-movements', OwnerStockMovementController::class)->name('stock-movements.index');
                Route::get('inventory-catalog', InventoryCatalogController::class)->name('inventory-catalog');
                Route::get('inventory-batches/expiring', ExpiringInventoryBatchController::class)->name('inventory-batches.expiring');
                Route::apiResource('inventory-items', InventoryController::class)
                    ->parameters(['inventory-items' => 'inventoryItem']);
                Route::get('inventory-items/{inventoryItem}/photo', OwnerInventoryPhotoController::class)
                    ->whereNumber('inventoryItem')->name('inventory-items.photo');
                Route::match(['post', 'delete'], 'inventory-items/{inventoryItem}/photo', OwnerInventoryPhotoController::class)
                    ->whereNumber('inventoryItem')->middleware('throttle:15,1,owner-stock-photos')->name('inventory-items.photo.write');
                Route::post('inventory-items/{inventoryItem}/receipts', [StockMovementController::class, 'receive'])
                    ->whereNumber('inventoryItem')->name('inventory-items.receipts.store');
                Route::post('inventory-items/{inventoryItem}/batches/{batch}/adjustments', [StockMovementController::class, 'adjust'])
                    ->whereNumber(['inventoryItem', 'batch'])->name('inventory-items.adjustments.store');
                Route::post('reservations/{reservation}/complete', [AdminReservationController::class, 'complete'])
                    ->whereNumber('reservation')->middleware(ThrottleReservationCompletion::class.':reservation-completion')->name('reservations.complete');
                Route::post('reservations/{reservation}/cancel', [AdminReservationController::class, 'cancel'])
                    ->whereNumber('reservation')->name('reservations.cancel');
                Route::apiResource('reservations', AdminReservationController::class)->only(['index', 'show', 'update']);
            });

        // Authenticated routes
        Route::middleware(['auth:sanctum', RejectAnonymizedAccount::class])->group(function () {

            Route::put('account-drafts', \App\Http\Controllers\AccountDraftController::class)
                ->middleware('throttle:120,1,account-drafts')->name('account-drafts.update');
            Route::get('auth/me', MeController::class)
                ->name('auth.me');
            Route::post('auth/logout', LogoutController::class)
                ->name('auth.logout');
            Route::get('reservations/{reservation}/prescription/picker-id', [PrescriptionController::class, 'image'])
                ->whereNumber('reservation')->defaults('document', 'picker-id')->name('reservations.prescription.picker-id');
            Route::get('reservations/{reservation}/prescription/image', [PrescriptionController::class, 'image'])
                ->whereNumber('reservation')->name('reservations.prescription.image');

            Route::middleware(EnsurePortalAccess::class.':customer')->group(function () {
                Route::get('favorites', [\App\Http\Controllers\FavoriteController::class, 'index'])->name('favorites.index');
                Route::put('favorites', [\App\Http\Controllers\FavoriteController::class, 'update'])->middleware('throttle:120,1,favorites')->name('favorites.update');
                Route::patch('customer/profile/name', [AccountProfileController::class, 'updateCustomerName'])
                    ->middleware('throttle:10,1,customer-name')->name('customer.profile.name');
                Route::post('customer/profile/avatar', [AccountProfileController::class, 'updateCustomerAvatar'])
                    ->middleware('throttle:10,1,customer-avatar')->name('customer.profile.avatar.update');
                Route::delete('customer/profile/avatar', [AccountProfileController::class, 'removeCustomerAvatar'])
                    ->middleware('throttle:10,1,customer-avatar')->name('customer.profile.avatar.destroy');
                Route::patch('customer/profile/password', ChangePasswordController::class)
                    ->middleware('throttle:10,1,customer-password')->name('customer.profile.password');
                Route::delete('customer/profile', CloseCustomerAccountController::class)
                    ->middleware('throttle:5,1,customer-close')->name('customer.profile.destroy');
                Route::get('customer/profile/avatar', [AccountProfileController::class, 'avatar'])->name('customer.profile.avatar');
                Route::get('customer/profile/avatar/original', [AccountProfileController::class, 'originalAvatar'])
                    ->name('customer.profile.avatar.original');

                Route::get('customer/address', [CustomerAddressController::class, 'show'])->name('customer.address.show');
                Route::patch('customer/address', [CustomerAddressController::class, 'update'])->name('customer.address.update');
                Route::delete('customer/address', [CustomerAddressController::class, 'destroy'])->name('customer.address.destroy');

                Route::post('reservations/{reservation}/pickup-documents', [ReservationController::class, 'attachPickupDocuments'])
                    ->whereNumber('reservation')->middleware('throttle:10,1')->name('reservations.pickup-documents');
                Route::get('reservations/{reservation}/documents/prescription', [PrescriptionController::class, 'customerImage'])
                    ->whereNumber('reservation')->name('reservations.documents.prescription');
                Route::get('reservations/{reservation}/documents/identity', [PrescriptionController::class, 'customerImage'])
                    ->whereNumber('reservation')->defaults('document', 'picker-id')->name('reservations.documents.identity');
                Route::post('reservations/{reservation}/cancel', [ReservationController::class, 'cancel'])
                    ->whereNumber('reservation')->middleware('throttle:10,1,customer-reservation-cancel')->name('reservations.cancel');
                Route::post('reservations/{reservation}/rating', [ReservationController::class, 'ratePharmacy'])
                    ->whereNumber('reservation')->middleware('throttle:12,1,customer-pharmacy-rating')->name('reservations.rating');
                Route::get('reservations/{reservation}/receipt', PickupReceiptController::class)
                    ->whereNumber('reservation')->name('reservations.receipt');
                Route::post('reservations/{reservation}/pickup-code', [ReservationController::class, 'pickupCode'])
                    ->whereNumber('reservation')->middleware('throttle:10,1')->name('reservations.pickup-code');
                Route::get('customer/notifications', [CustomerReservationNotificationController::class, 'index'])
                    ->name('customer.notifications.index');
                Route::patch('customer/notifications/{notification?}', [CustomerReservationNotificationController::class, 'update'])
                    ->whereNumber('notification')->name('customer.notifications.update');
                Route::get('reservations', CustomerReservationListController::class)->name('reservations.index');
                Route::post('reservations/quote', [ReservationController::class, 'quote'])
                    ->middleware('throttle:30,1')->name('reservations.quote');
                Route::get('reservations/{reservation}', [ReservationController::class, 'show'])
                    ->whereNumber('reservation')->name('reservations.show');
                Route::post('reservations', [ReservationController::class, 'store'])->name('reservations.store');
                Route::post('reservations/{reservation}/stripe-sandbox', [SandboxCheckoutController::class, 'start'])
                    ->whereNumber('reservation')->middleware('throttle:10,1')->name('reservations.stripe-sandbox.start');
                Route::post('reservations/{reservation}/stripe-sandbox/status', [SandboxCheckoutController::class, 'reconcile'])
                    ->whereNumber('reservation')->middleware('throttle:20,1')->name('reservations.stripe-sandbox.status');

                Route::post('prescriptions/read', ReadPrescriptionController::class)
                    ->middleware('throttle:5,1')->name('prescriptions.read');
                Route::post('prescriptions/pharmacies', CompletePrescriptionStockController::class)
                    ->middleware('throttle:30,1')->name('prescriptions.pharmacies');
                Route::post('prescriptions/matches', MedicineSearchController::class)
                    ->middleware('throttle:30,1')->name('prescriptions.matches');
                Route::post('prescriptions', [PrescriptionController::class, 'store'])
                    ->middleware('throttle:10,1')->name('prescriptions.store');
            });

            // Pharmacy
            Route::post('pharmacies', [PharmacyController::class, 'store'])
                ->middleware('throttle:pharmacy-register')
                ->name('pharmacies.store');

        });

    });
