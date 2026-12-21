import { z } from 'zod';
export declare const MAP_PROVIDERS: readonly ["maptiler", "openfreemap"];
export declare const MAPTILER_STYLES: readonly ["streets-v2", "bright-v2", "outdoor-v2", "hybrid"];
export declare const FREE_MAP_STYLES: readonly ["liberty", "bright", "positron"];
export declare const mapSettingsSchema: z.ZodObject<{
    provider: z.ZodEnum<{
        maptiler: "maptiler";
        openfreemap: "openfreemap";
    }>;
    maptilerKey: z.ZodString;
    maptilerStyle: z.ZodEnum<{
        "streets-v2": "streets-v2";
        "bright-v2": "bright-v2";
        "outdoor-v2": "outdoor-v2";
        hybrid: "hybrid";
    }>;
    freeStyle: z.ZodEnum<{
        liberty: "liberty";
        bright: "bright";
        positron: "positron";
    }>;
}, z.core.$strip>;
export type MapSettings = z.infer<typeof mapSettingsSchema>;
export declare const DEFAULT_MAP_SETTINGS: MapSettings;
export declare const freeStyleUrl: (style: string) => string;
export declare const maptilerStyleUrl: (style: string, key: string) => string;
