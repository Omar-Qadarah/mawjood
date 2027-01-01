import { createContext, lazy } from 'react';

// Deep links can return to the directory without having loaded its route first.
export const DirectoryView = createContext(lazy(() => import('./MedicineDirectory.jsx')));