import { combineSlices, configureStore, createDynamicMiddleware, createSelector, createSlice } from '@reduxjs/toolkit';

const favorites = createSlice({
    name: 'favorites',
    initialState: { items: [], status: 'loading' },
    reducers: {
        replaced: (_, action) => action.payload,
    },
});

const reducer = combineSlices(favorites);
const middleware = createDynamicMiddleware();
export const store = configureStore({
    reducer,
    middleware: defaults => defaults().concat(middleware.middleware),
    devTools: false,
});

export const replaceFavorites = favorites.actions.replaced;
export const selectFavorites = createSelector(
    state => state.favorites.items,
    items => new Map(items.map(item => [item.type + item.id, item])),
);

// Keep RTK Query out of routes which only need favorites.
export function registerApi(api) {
    reducer.inject(api);
    middleware.addMiddleware(api.middleware);
    store.dispatch(api.util.resetApiState());
}
