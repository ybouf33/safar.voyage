import { z } from 'zod';
export declare const PASSWORD_MIN_LENGTH = 10;
/** A phone number with its country code, as the sign-up forms send it: "+212612345678". */
export declare const intlPhoneSchema: z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>;
/** Step 1 of sign-up: ask for a WhatsApp code on this number. */
export declare const phoneCodeRequestSchema: z.ZodObject<{
    phone: z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>;
    email: z.ZodOptional<z.ZodString>;
    locale: z.ZodOptional<z.ZodEnum<{
        ar: "ar";
        fr: "fr";
        en: "en";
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
/** A partner signs up with the business he would write in the application of the landing page. */
export declare const partnerRegisterSchema: z.ZodObject<{
    email: z.ZodString;
    password: z.ZodString;
    name: z.ZodString;
    phone: z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>;
    code: z.ZodString;
    business: z.ZodOptional<z.ZodObject<{
        name: z.ZodString;
        type: z.ZodEnum<{
            stay: "stay";
            activity: "activity";
            transport: "transport";
        }>;
        kind: z.ZodOptional<z.ZodEnum<{
            riad: "riad";
            hotel: "hotel";
            villa: "villa";
            driver: "driver";
            rental: "rental";
            guide: "guide";
            company: "company";
        }>>;
        details: z.ZodOptional<z.ZodObject<{
            fromCents: z.ZodOptional<z.ZodNumber>;
            checkIn: z.ZodOptional<z.ZodString>;
            checkInUntil: z.ZodOptional<z.ZodString>;
            checkOut: z.ZodOptional<z.ZodString>;
            touristTaxCents: z.ZodOptional<z.ZodNumber>;
            tariff: z.ZodOptional<z.ZodObject<{
                baseCents: z.ZodNumber;
                perKmCents: z.ZodNumber;
                minimumCents: z.ZodNumber;
                freeWaitMinutes: z.ZodNumber;
                waitHourCents: z.ZodNumber;
                nightPercent: z.ZodNumber;
                nightFrom: z.ZodString;
                nightUntil: z.ZodString;
                returnPercent: z.ZodNumber;
                dayCents: z.ZodNumber;
                dayKm: z.ZodNumber;
            }, z.core.$strip>>;
            openFrom: z.ZodOptional<z.ZodString>;
            openUntil: z.ZodOptional<z.ZodString>;
            deliveryCents: z.ZodOptional<z.ZodNumber>;
            home: z.ZodOptional<z.ZodObject<{
                bedrooms: z.ZodOptional<z.ZodNumber>;
                salons: z.ZodOptional<z.ZodNumber>;
                bathrooms: z.ZodOptional<z.ZodNumber>;
                floors: z.ZodOptional<z.ZodNumber>;
                areaM2: z.ZodOptional<z.ZodNumber>;
                guests: z.ZodOptional<z.ZodNumber>;
                stars: z.ZodOptional<z.ZodNumber>;
                sleeps: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    double: z.ZodOptional<z.ZodNumber>;
                    single: z.ZodOptional<z.ZodNumber>;
                    sofa: z.ZodOptional<z.ZodNumber>;
                    bunk: z.ZodOptional<z.ZodNumber>;
                }, z.core.$strip>>>;
                salonSleeps: z.ZodOptional<z.ZodObject<{
                    double: z.ZodOptional<z.ZodNumber>;
                    single: z.ZodOptional<z.ZodNumber>;
                    sofa: z.ZodOptional<z.ZodNumber>;
                    bunk: z.ZodOptional<z.ZodNumber>;
                }, z.core.$strip>>;
                staff: z.ZodOptional<z.ZodArray<z.ZodEnum<{
                    housekeeper: "housekeeper";
                    cook: "cook";
                    concierge: "concierge";
                    guard: "guard";
                    reception_24h: "reception_24h";
                }>>>;
                cleaningCents: z.ZodOptional<z.ZodNumber>;
                depositCents: z.ZodOptional<z.ZodNumber>;
            }, z.core.$strip>>;
            papers: z.ZodOptional<z.ZodObject<{
                licenceUntil: z.ZodOptional<z.ZodUnion<readonly [z.ZodLiteral<"">, z.ZodString]>>;
                register: z.ZodOptional<z.ZodString>;
                taxId: z.ZodOptional<z.ZodString>;
                vehiclePermit: z.ZodOptional<z.ZodString>;
                inspectedUntil: z.ZodOptional<z.ZodUnion<readonly [z.ZodLiteral<"">, z.ZodString]>>;
                insurer: z.ZodOptional<z.ZodString>;
                policy: z.ZodOptional<z.ZodString>;
                insuredUntil: z.ZodOptional<z.ZodUnion<readonly [z.ZodLiteral<"">, z.ZodString]>>;
            }, z.core.$strip>>;
            documents: z.ZodOptional<z.ZodArray<z.ZodEnum<{
                passport: "passport";
                id_card: "id_card";
                marriage_certificate: "marriage_certificate";
                driving_licence: "driving_licence";
                international_licence: "international_licence";
                credit_card: "credit_card";
                medical_certificate: "medical_certificate";
                travel_insurance: "travel_insurance";
            }>>>;
            languages: z.ZodOptional<z.ZodArray<z.ZodEnum<{
                ar: "ar";
                fr: "fr";
                en: "en";
                es: "es";
                de: "de";
                it: "it";
            }>>>;
            cancelHours: z.ZodOptional<z.ZodNumber>;
            licence: z.ZodOptional<z.ZodString>;
            address: z.ZodOptional<z.ZodString>;
            rules: z.ZodOptional<z.ZodArray<z.ZodEnum<{
                no_smoking: "no_smoking";
                no_parties: "no_parties";
                no_pets: "no_pets";
                quiet_hours: "quiet_hours";
                no_visitors: "no_visitors";
                children_welcome: "children_welcome";
            }>>>;
            moreRules: z.ZodOptional<z.ZodString>;
            amenities: z.ZodOptional<z.ZodArray<z.ZodEnum<{
                wifi: "wifi";
                breakfast: "breakfast";
                pool: "pool";
                air_conditioning: "air_conditioning";
                heating: "heating";
                parking: "parking";
                hammam: "hammam";
                terrace: "terrace";
                kitchen: "kitchen";
                restaurant: "restaurant";
                washing_machine: "washing_machine";
                step_free: "step_free";
                garden: "garden";
                barbecue: "barbecue";
                fireplace: "fireplace";
                tv: "tv";
                spa: "spa";
                gym: "gym";
                lift: "lift";
                sea_view: "sea_view";
            }>>>;
            roomCount: z.ZodOptional<z.ZodNumber>;
            vehicle: z.ZodOptional<z.ZodObject<{
                make: z.ZodOptional<z.ZodString>;
                model: z.ZodOptional<z.ZodString>;
                year: z.ZodOptional<z.ZodNumber>;
                plate: z.ZodOptional<z.ZodString>;
                seats: z.ZodOptional<z.ZodNumber>;
                bags: z.ZodOptional<z.ZodNumber>;
                level: z.ZodOptional<z.ZodEnum<{
                    essential: "essential";
                    comfort: "comfort";
                    vip: "vip";
                }>>;
                ac: z.ZodOptional<z.ZodBoolean>;
                onboard: z.ZodOptional<z.ZodArray<z.ZodEnum<{
                    wifi: "wifi";
                    water: "water";
                    charger: "charger";
                    child_seat: "child_seat";
                    screen: "screen";
                    microphone: "microphone";
                    fridge: "fridge";
                    wheelchair: "wheelchair";
                }>>>;
            }, z.core.$strip>>;
            fleetCount: z.ZodOptional<z.ZodNumber>;
            minAge: z.ZodOptional<z.ZodNumber>;
            licenceYears: z.ZodOptional<z.ZodNumber>;
            pickups: z.ZodOptional<z.ZodArray<z.ZodEnum<{
                stay: "stay";
                agency: "agency";
                airport: "airport";
            }>>>;
            fuelPolicy: z.ZodOptional<z.ZodEnum<{
                full_full: "full_full";
                same_level: "same_level";
            }>>;
            pickupIncluded: z.ZodOptional<z.ZodBoolean>;
            insured: z.ZodOptional<z.ZodBoolean>;
            firstAid: z.ZodOptional<z.ZodBoolean>;
            specialties: z.ZodOptional<z.ZodArray<z.ZodEnum<{
                desert: "desert";
                hammam: "hammam";
                water: "water";
                traditional_riad: "traditional_riad";
                guest_house: "guest_house";
                kasbah: "kasbah";
                classic_hotel: "classic_hotel";
                residence: "residence";
                hostel: "hostel";
                desert_camp: "desert_camp";
                whole_villa: "whole_villa";
                apartment: "apartment";
                country_house: "country_house";
                tourist_car: "tourist_car";
                grand_taxi: "grand_taxi";
                off_road: "off_road";
                minibus: "minibus";
                coach: "coach";
                city_car: "city_car";
                suv: "suv";
                luxury: "luxury";
                van: "van";
                motorbike: "motorbike";
                camper: "camper";
                city_guide: "city_guide";
                nature_guide: "nature_guide";
                city_walk: "city_walk";
                day_trip: "day_trip";
                quad: "quad";
                camel: "camel";
                balloon: "balloon";
                cooking: "cooking";
                trek: "trek";
                bike: "bike";
                workshop: "workshop";
            }>>>;
            intro: z.ZodOptional<z.ZodString>;
            place: z.ZodOptional<z.ZodNullable<z.ZodObject<{
                lat: z.ZodNumber;
                lon: z.ZodNumber;
            }, z.core.$strip>>>;
            extras: z.ZodOptional<z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                name: z.ZodOptional<z.ZodString>;
                cents: z.ZodNumber;
                per: z.ZodEnum<{
                    night: "night";
                    person: "person";
                    day: "day";
                    once: "once";
                }>;
            }, z.core.$strip>>>;
            roads: z.ZodOptional<z.ZodArray<z.ZodEnum<{
                desert: "desert";
                airport: "airport";
                city: "city";
                between_cities: "between_cities";
                mountains: "mountains";
            }>>>;
            years: z.ZodOptional<z.ZodNumber>;
            teamSize: z.ZodOptional<z.ZodNumber>;
            email: z.ZodOptional<z.ZodUnion<readonly [z.ZodLiteral<"">, z.ZodEmail]>>;
        }, z.core.$strip>>;
        city: z.ZodString;
        phone: z.ZodString;
        whatsapp: z.ZodOptional<z.ZodString>;
        email: z.ZodOptional<z.ZodEmail>;
        notes: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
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
