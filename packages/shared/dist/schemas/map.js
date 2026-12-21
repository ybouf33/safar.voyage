import { z } from 'zod';
export const MAP_PROVIDERS = ['maptiler', 'openfreemap'];
export const MAPTILER_STYLES = ['streets-v2', 'bright-v2', 'outdoor-v2', 'hybrid'];
export const FREE_MAP_STYLES = ['liberty', 'bright', 'positron'];
export const mapSettingsSchema = z.object({
    provider: z.enum(MAP_PROVIDERS),
    // Public browser key: it is sent to every visitor, so it should be restricted by origin at MapTiler.
    maptilerKey: z
        .string()
        .trim()
        .max(80)
        .regex(/^[A-Za-z0-9_-]*$/, 'The MapTiler key only contains letters, numbers, - and _.'),
    maptilerStyle: z.enum(MAPTILER_STYLES),
    freeStyle: z.enum(FREE_MAP_STYLES),
});
export const DEFAULT_MAP_SETTINGS = {
    provider: 'openfreemap',
    maptilerKey: '',
    maptilerStyle: 'streets-v2',
    freeStyle: 'liberty',
};
export const freeStyleUrl = (style) => `https://tiles.openfreemap.org/styles/${style}`;
export const maptilerStyleUrl = (style, key) => `https://api.maptiler.com/maps/${style}/style.json?key=${encodeURIComponent(key)}`;
