import { z } from 'zod';
/** A phone number with its country code, as the sign-up forms send it: "+212612345678". */
export const intlPhoneSchema = z
    .string()
    .trim()
    .transform((value) => `+${value.replace(/\D/g, '')}`)
    .refine((value) => /^\+[1-9]\d{7,14}$/.test(value), 'Enter a valid phone number with its country code.');
