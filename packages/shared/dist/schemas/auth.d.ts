import { z } from 'zod';
export declare const PASSWORD_MIN_LENGTH = 10;
/** A phone number with its country code, as the sign-up forms send it: "+212612345678". */
export declare const intlPhoneSchema: z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>;
/** Step 1 of sign-up: ask for a WhatsApp code on this number. */
export declare const phoneCodeRequestSchema: z.ZodObject<{
    phone: z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>;
    email: z.ZodOptional<z.ZodString>;
    locale: z.ZodOptional<z.ZodEnum<{
        en: "en";
        fr: "fr";
        ar: "ar";
        es: "es";
    }>>;
}, z.core.$strip>;
export declare const registerSchema: z.ZodObject<{
    email: z.ZodString;
    password: z.ZodString;
    name: z.ZodString;
    phone: z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>;
    code: z.ZodString;
}, z.core.$strip>;
export declare const loginSchema: z.ZodObject<{
    email: z.ZodString;
    password: z.ZodString;
}, z.core.$strip>;
export declare const forgotPasswordSchema: z.ZodObject<{
    email: z.ZodString;
}, z.core.$strip>;
export declare const resetPasswordSchema: z.ZodObject<{
    token: z.ZodString;
    password: z.ZodString;
}, z.core.$strip>;
export declare const changePasswordSchema: z.ZodObject<{
    currentPassword: z.ZodString;
    newPassword: z.ZodString;
}, z.core.$strip>;
export declare const acceptInviteSchema: z.ZodObject<{
    token: z.ZodString;
    name: z.ZodString;
    password: z.ZodString;
}, z.core.$strip>;
export declare const inviteCreateSchema: z.ZodObject<{
    email: z.ZodString;
    role: z.ZodEnum<{
        partner: "partner";
        admin: "admin";
    }>;
    partnerId: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const updateProfileSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    phone: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const roleSchema: z.ZodEnum<{
    traveller: "traveller";
    partner: "partner";
    admin: "admin";
}>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type PhoneCodeRequestInput = z.infer<typeof phoneCodeRequestSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
export type InviteCreateInput = z.infer<typeof inviteCreateSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
