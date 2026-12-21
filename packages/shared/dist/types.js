export const ROLES = ['traveller', 'partner', 'admin'];
export const SERVICE_TYPES = ['stay', 'activity', 'transport'];
export const UNITS = ['night', 'person', 'group', 'day', 'trip'];
export const SEASONS = ['low', 'high', 'all'];
export const PLAN_STATUSES = [
    'draft',
    'planned',
    'sent',
    'partially_confirmed',
    'confirmed',
    'expired',
    'cancelled',
];
export const ITEM_STATUSES = ['proposed', 'sent', 'accepted', 'declined', 'expired'];
export const ANSWER_TARGET_HOURS = 24;
export const ANSWER_TARGET_DISCLAIMER = '24 hours is an answer target we are building toward, not a guarantee.';
/** Categories seeded with the first migration; admins can add more. */
export const CITY_CATEGORIES = ['cities', 'deserts', 'mountains', 'coast'];
/** Icon keys an admin can pick for a category (mapped to lucide icons on the landing pages). */
export const CATEGORY_ICONS = [
    'compass',
    'building',
    'mountain',
    'mountain-snow',
    'waves',
    'sun',
    'landmark',
    'umbrella',
];
