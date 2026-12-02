const root = document.querySelector('#mawjood-admin, #mawjood-owner, #mawjood-signup');

export const places = JSON.parse(root?.dataset.places ?? '{}');
