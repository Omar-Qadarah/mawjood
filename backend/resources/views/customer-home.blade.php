<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Mawjood · Find medicine for pickup</title>
    <meta name="description" content="Find medicine in stock nearby and reserve it for pickup.">
    <link rel="icon" href="{{ asset('mawjood-tab.png') }}">
    @vite('resources/js/customer/landing.js')
</head>
<body data-mobile-art="{{ asset('images/customer/mobile.png') }}"
      data-handoff-art="{{ asset('images/customer/handoff.png') }}"
      data-route-art="{{ asset('images/customer/route.png') }}"
      data-empty-door-art="{{ asset('images/customer/empty-door.png') }}">
<header class="top wrap"><span class="brand"><i aria-hidden="true"></i>Mawjood</span><a class="home-sign-in" href="{{ route('customer.reserve') }}">Sign in</a></header>
<main>
<section class="hero" aria-labelledby="title">
<div class="wrap copy">
<h1 id="title">Find it nearby. Pick it up.</h1>
<p class="description">Search for a medicine to find nearby pharmacies with it in stock. Compare prices, check hours, choose a pharmacy, and reserve your medicine online. Pick it up after the pharmacy confirms.</p>
<p class="description-mobile">Find medicine in stock nearby and reserve it for pickup.</p>
<form class="actions" action="{{ route('customer.reserve') }}" method="get" role="search">
<input name="search" type="search" aria-label="Medicine name" placeholder="Enter a medicine name" maxlength="150" required>
<button class="icon primary" type="submit" aria-label="Find medicine"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 4.5 4.5"/></svg></button>
<a class="icon" href="{{ route('customer.prescription') }}" aria-label="Read Prescription" aria-describedby="prescription-tip"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5m4-6h8m-8 3h8m-8 3h5"/></svg></a>
<div class="tip" id="prescription-tip"><strong>Read Prescription</strong> Read medicine names and strengths from a photo.<button type="button" aria-label="Dismiss prescription tip">×</button></div>
</form>
</div>
<div class="mobile-art" aria-hidden="true"><canvas width="1672" height="941"></canvas></div>
<div class="art"><canvas width="1672" height="941" role="img" aria-label="The route draws from the phone map to the pharmacy pickup door in Amman."></canvas></div>
</section>
<section class="steps wrap" aria-label="How it works">
<h2>How it works</h2>
<span><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 4.5 4.5"/></svg>Search for medicine</span>
<span><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M19 9a7 7 0 1 0-14 0c0 5 7 10 7 10s7-5 7-10Z"/><circle cx="12" cy="9" r="2.5"/></svg>Choose a pharmacy</span>
<span><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 8h12l2 12H4L6 8Zm3 0V6a3 3 0 0 1 6 0v2m-5 6 1.8 1.8L15 12.5"/></svg>Reserve for pickup</span>
</section>
<section class="pickup-guide wrap" aria-labelledby="pickup-title">
<h2 id="pickup-title">Before you pick up</h2>
<div class="pickup-questions">
<details><summary>When can I collect my medicine?</summary><p>Wait for the pharmacy to confirm, then check your pickup deadline.</p></details>
<details><summary>What should I bring?</summary><p>Bring your pickup code. If your reservation requires a prescription or ID, bring the originals.</p></details>
<details><summary>How do I pay?</summary><p>Pay at the pharmacy or use online checkout when it’s available for your reservation.</p></details>
</div>
</section>
<section class="nearby-preview wrap" aria-labelledby="nearby-title">
    <div class="nearby-copy">
        <h2 id="nearby-title">Find pharmacies near you</h2>
        <p>Explore the map and see which pharmacies are close to you.</p>
        @if (Route::has('customer.pharmacies'))
            <a class="landing-action primary" href="{{ route('customer.pharmacies') }}">Browse pharmacies</a>
        @endif
    </div>
    <div class="nearby-art">
        <img src="{{ asset('images/customer/map-preview.png') }}" alt="Illustrative Amman map with pharmacy pins" loading="lazy">
    </div>
</section>
<div class="landing-next wrap">
    <section aria-labelledby="track-title">
        <h2 id="track-title">Check your reservation</h2>
        <p>See whether the pharmacy has confirmed and when you can collect your medicine.</p>
        @if (Route::has('customer.reservations'))
            <a class="landing-action" href="{{ route('customer.reservations') }}">My reservations</a>
        @endif
    </section>
    <section aria-labelledby="owner-title">
        <h2 id="owner-title">List your pharmacy on Mawjood</h2>
        <p>Manage stock and reservations so customers can find your pharmacy and reserve medicines for pickup.</p>
        <a class="landing-action" href="{{ route('owner.portal') }}">Pharmacy owner portal</a>
    </section>
</div>
</main>
<footer class="footer wrap"><small>Mawjood</small><p class="motion-status" hidden>Reduced motion is enabled. Showing the still artwork.</p><button id="replay" class="replay" type="button" disabled>Replay route</button></footer>
</body>
</html>
