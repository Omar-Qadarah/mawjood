const reservations = () => import('../features/admin-reservations/AdminReservations.jsx');

export const adminViews = {
    today: reservations,
    dashboard: () => import('../features/admin-dashboard/AdminDashboard.jsx'),
    pharmacies: () => import('../features/admin-pharmacies/AdminPharmacies.jsx'),
    medicines: () => import('../features/admin-medicines/AdminMedicines.jsx'),
    insurance: () => import('../features/admin-insurance/AdminInsurance.jsx'),
    customers: () => import('../features/admin-customers/AdminCustomers.jsx'),
    reservations,
    audit: () => import('../features/admin-activity/AdminActivity.jsx'),
    profile: () => import('../features/admin-profile/AdminProfile.jsx'),
    requests: () => import('../features/admin-review/ReviewRequests.jsx'),
};
