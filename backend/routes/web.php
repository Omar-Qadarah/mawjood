<?php

use App\Http\Controllers\Api\V1\Auth\LogoutController;
use App\Http\Controllers\Customer\DemoMedicinePhotoController;
use App\Http\Controllers\Customer\PharmacyDirectoryController;
use App\Http\Controllers\Customer\PublicPharmacyPhotoController;
use App\Http\Controllers\Customer\PublicPharmacyProfileController;
use App\Http\Controllers\LoginPageController;
use App\Http\Middleware\EnsurePortalAccess;
use Illuminate\Support\Facades\Route;

Route::view('/', 'auth.login', ['mode' => 'home'])->name('customer.home');
Route::view('/about', 'customer.about')->name('customer.about');
Route::view('/for-pharmacies', 'customer.for-pharmacies')->name('customer.for-pharmacies');

Route::view('/reserve', 'customer-reservation')
    ->middleware(EnsurePortalAccess::class.':reservation')->name('customer.reserve');
Route::view('/search', 'customer-reservation')->name('customer.search');
Route::view('/medicine-directory', 'customer-reservation')->name('customer.medicine-directory');
Route::view('/read-prescription', 'customer-reservation')
    ->middleware(EnsurePortalAccess::class.':customer')->name('customer.prescription');
Route::view('/my-reservations', 'customer-reservation')
    ->middleware(EnsurePortalAccess::class.':customer')->name('customer.reservations');
Route::view('/my-profile', 'customer-reservation')
    ->middleware(EnsurePortalAccess::class.':customer')->name('customer.profile');
Route::view('/pharmacy-directory', 'customer-pharmacies')->name('customer.pharmacies');
Route::post('/pharmacy-directory/search', PharmacyDirectoryController::class)
    ->middleware('throttle:45,1')->name('customer.pharmacies.search');
Route::get('/pharmacies/{pharmacy}', PublicPharmacyProfileController::class)
    ->whereNumber('pharmacy')->name('customer.pharmacies.profile');
Route::get('/pharmacies/{pharmacy}/photos/{photo}', PublicPharmacyPhotoController::class)
    ->whereNumber('pharmacy')->whereIn('photo', ['cover', 'profile'])->name('customer.pharmacies.photo');
Route::view('/signup', 'auth.login', ['mode' => 'register'])->name('customer.signup');
Route::get('/login', LoginPageController::class)->name('login');
Route::post('/logout', [LogoutController::class, 'redirectHome'])->middleware('auth')->name('logout');
Route::view('/admin', 'admin.pharmacies')->middleware(EnsurePortalAccess::class.':admin')->name('admin.pharmacies');
Route::view('/owner', 'owner.portal')->middleware(EnsurePortalAccess::class.':owner')->name('owner.portal');
Route::view('/forgot-password', 'auth.login', ['mode' => 'recover'])->name('admin.password.request');
Route::view('/reset-password', 'auth.login', ['mode' => 'reset'])->name('admin.password.reset');

Route::view('/admin/forgot-password', 'auth.login', ['mode' => 'recover']);
Route::view('/admin/reset-password', 'auth.login', ['mode' => 'reset']);

if (app()->environment('local')) {
    Route::get('/demo/medicines/{medicine}/photos/{photo}', [DemoMedicinePhotoController::class, 'show'])
        ->whereNumber('medicine')->whereIn('photo', ['package', 'contents', 'combined'])->name('demo.medicines.photo');
}
