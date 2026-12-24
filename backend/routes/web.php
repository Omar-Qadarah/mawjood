<?php

use App\Http\Controllers\Api\V1\Auth\LogoutController;
use App\Http\Controllers\Customer\DemoMedicinePhotoController;
use App\Http\Controllers\Customer\PharmacyDirectoryController;
use App\Http\Controllers\Customer\PublicPharmacyPhotoController;
use App\Http\Controllers\Customer\PublicPharmacyProfileController;
use App\Http\Controllers\GoogleLoginController;
use App\Http\Controllers\LoginPageController;
use App\Http\Controllers\BrowserPageController;
use App\Http\Middleware\EnsurePortalAccess;
use Illuminate\Support\Facades\Route;

Route::get('/', BrowserPageController::class)->name('customer.home');
Route::get('/about', BrowserPageController::class)->name('customer.about');
Route::get('/for-pharmacies', BrowserPageController::class)->name('customer.for-pharmacies');

Route::get('/reserve', BrowserPageController::class)
    ->middleware(EnsurePortalAccess::class.':reservation')->name('customer.reserve');
Route::get('/search', BrowserPageController::class)->name('customer.search');
Route::get('/medicine-directory', BrowserPageController::class)->name('customer.medicine-directory');
Route::get('/read-prescription', BrowserPageController::class)
    ->middleware(EnsurePortalAccess::class.':customer')->name('customer.prescription');
Route::get('/my-reservations', BrowserPageController::class)
    ->middleware(EnsurePortalAccess::class.':customer')->name('customer.reservations');
Route::get('/my-profile', BrowserPageController::class)
    ->middleware(EnsurePortalAccess::class.':customer')->name('customer.profile');
Route::get('/favorites', BrowserPageController::class)->name('customer.favorites');
Route::get('/pharmacy-directory', BrowserPageController::class)->name('customer.pharmacies');
Route::post('/pharmacy-directory/search', PharmacyDirectoryController::class)
    ->middleware('throttle:45,1')->name('customer.pharmacies.search');
Route::get('/pharmacies/{pharmacy}', PublicPharmacyProfileController::class)
    ->whereNumber('pharmacy')->name('customer.pharmacies.profile');
Route::get('/pharmacies/{pharmacy}/photos/{photo}', PublicPharmacyPhotoController::class)
    ->whereNumber('pharmacy')->whereIn('photo', ['cover', 'profile'])->name('customer.pharmacies.photo');
Route::get('/signup', BrowserPageController::class)->name('customer.signup');
Route::get('/auth/google', [GoogleLoginController::class, 'start'])->middleware('throttle:15,1')->name('google.start');
Route::get('/auth/google/callback', [GoogleLoginController::class, 'callback'])->middleware('throttle:15,1')->name('google.callback');
Route::get('/login', LoginPageController::class)->name('login');
Route::post('/logout', [LogoutController::class, 'redirectHome'])->middleware('auth')->name('logout');
Route::get('/admin/login', LoginPageController::class)->name('admin.login');
Route::get('/admin', BrowserPageController::class)->middleware(EnsurePortalAccess::class.':admin')->name('admin.pharmacies');
Route::get('/owner', BrowserPageController::class)->middleware(EnsurePortalAccess::class.':owner')->name('owner.portal');
Route::get('/forgot-password', BrowserPageController::class)->name('customer.password.request');
Route::get('/reset-password', BrowserPageController::class)->name('customer.password.reset');

Route::get('/admin/forgot-password', BrowserPageController::class)->name('admin.password.request');
Route::get('/admin/reset-password', BrowserPageController::class)->name('admin.password.reset');

if (app()->environment('local')) {
    Route::get('/demo/medicines/{medicine}/photos/{photo}', [DemoMedicinePhotoController::class, 'show'])
        ->whereNumber('medicine')->whereIn('photo', ['package', 'contents', 'combined'])->name('demo.medicines.photo');
}
