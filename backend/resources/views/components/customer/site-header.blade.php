<div data-reference-customer-header data-language="{{ $language }}" data-role="{{ $role }}"
    data-account-id="{{ auth()->id() }}" data-name="{{ $accountName }}" data-initials="{{ $initials }}"
    data-avatar="{{ $avatarUrl }}" data-csrf="{{ csrf_token() }}" data-api-base="{{ url('/api/v1') }}" data-csrf-url="{{ url('/sanctum/csrf-cookie') }}"
    data-logout="{{ route('logout', ['lang' => $language]) }}"></div>
@vite('resources/js/customer/CustomerHeaderEntry.jsx')
