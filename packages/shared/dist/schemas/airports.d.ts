import { z } from 'zod';
import type { Airport } from '../airports.js';
export declare const airportInputSchema: z.ZodObject<{
    code: z.ZodString;
    name: z.ZodString;
    city: z.ZodString;
    lat: z.ZodCoercedNumber<unknown>;
    lon: z.ZodCoercedNumber<unknown>;
    sortOrder: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    active: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strip>;
/** The code never changes: trips store it. */
export declare const airportUpdateSchema: z.ZodObject<{
    city: z.ZodOptional<z.ZodString>;
    lat: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
    lon: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
    name: z.ZodOptional<z.ZodString>;
    active: z.ZodOptional<z.ZodDefault<z.ZodBoolean>>;
    sortOrder: z.ZodOptional<z.ZodDefault<z.ZodCoercedNumber<unknown>>>;
}, z.core.$strip>;
export type AirportInput = z.infer<typeof airportInputSchema>;
/** One airport as the admin sees it. */
export type AirportDto = Airport & {
    sortOrder: number;
    active: boolean;
};
