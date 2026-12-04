<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('welcome');
});

Route::view('/reserve', 'customer-reservation')->name('customer.reserve');
Route::view('/profile', 'customer-reservation')->name('customer.profile');
Route::view('/signup', 'customer-signup')->name('customer.signup');
Route::view('/login', 'admin.pharmacies')->name('login');
Route::view('/admin', 'admin.pharmacies')->name('admin.pharmacies');
Route::view('/owner', 'owner.portal')->name('owner.portal');
Route::view('/forgot-password', 'admin.password-recovery', ['mode' => 'request'])->name('admin.password.request');
Route::view('/reset-password', 'admin.password-recovery', ['mode' => 'reset'])->name('admin.password.reset');

Route::view('/admin/forgot-password', 'admin.password-recovery', ['mode' => 'request']);
Route::view('/admin/reset-password', 'admin.password-recovery', ['mode' => 'reset']);
