import { z } from 'zod';
/** A phone number with its country code, as the sign-up forms send it: "+212612345678". */
export declare const intlPhoneSchema: z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>;
