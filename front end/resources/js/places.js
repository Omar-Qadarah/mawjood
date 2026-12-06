const root = document.querySelector('#mawjood-admin, #mawjood-owner, #mawjood-signup, #mawjood-reserve[data-places]');

export const places = JSON.parse(root?.dataset.places ?? '{}');
