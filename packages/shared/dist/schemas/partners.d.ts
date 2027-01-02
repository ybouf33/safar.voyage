import { z } from 'zod';
export declare const partnerProfileSchema: z.ZodObject<{
    name: z.ZodString;
    type: z.ZodEnum<{
        stay: "stay";
        activity: "activity";
        transport: "transport";
    }>;
    kind: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        riad: "riad";
        hotel: "hotel";
        villa: "villa";
        driver: "driver";
        rental: "rental";
        guide: "guide";
        company: "company";
        chef: "chef";
    }>>>;
    city: z.ZodString;
    phone: z.ZodString;
    whatsapp: z.ZodString;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    responseTargetHours: z.ZodOptional<z.ZodNumber>;
    defaultInterests: z.ZodOptional<z.ZodArray<z.ZodString>>;
}, z.core.$strip>;
export declare const partnerItemsQuerySchema: z.ZodObject<{
    status: z.ZodOptional<z.ZodEnum<{
        sent: "sent";
        expired: "expired";
        proposed: "proposed";
        accepted: "accepted";
        declined: "declined";
    }>>;
}, z.core.$strip>;
export declare const serviceInputSchema: z.ZodObject<{
    type: z.ZodEnum<{
        stay: "stay";
        activity: "activity";
        transport: "transport";
    }>;
    title: z.ZodString;
    city: z.ZodString;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    priceCents: z.ZodNumber;
    currency: z.ZodDefault<z.ZodEnum<{
        EUR: "EUR";
        MAD: "MAD";
        USD: "USD";
        GBP: "GBP";
        CHF: "CHF";
        CAD: "CAD";
        AED: "AED";
        SAR: "SAR";
    }>>;
    unit: z.ZodEnum<{
        day: "day";
        night: "night";
        person: "person";
        group: "group";
        trip: "trip";
    }>;
    capacity: z.ZodNumber;
    minNights: z.ZodDefault<z.ZodNumber>;
    season: z.ZodDefault<z.ZodEnum<{
        low: "low";
        high: "high";
        all: "all";
    }>>;
    active: z.ZodDefault<z.ZodBoolean>;
    location: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    lat: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    lon: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    interests: z.ZodOptional<z.ZodArray<z.ZodString>>;
    stayKind: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        riad: "riad";
        hotel: "hotel";
        villa: "villa";
    }>>>;
    level: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        essential: "essential";
        comfort: "comfort";
        vip: "vip";
    }>>>;
    details: z.ZodOptional<z.ZodNullable<z.ZodObject<{
        photos: z.ZodOptional<z.ZodArray<z.ZodString>>;
        rooms: z.ZodOptional<z.ZodNumber>;
        beds: z.ZodOptional<z.ZodNumber>;
        sleeps: z.ZodOptional<z.ZodObject<{
            double: z.ZodOptional<z.ZodNumber>;
            single: z.ZodOptional<z.ZodNumber>;
            sofa: z.ZodOptional<z.ZodNumber>;
            bunk: z.ZodOptional<z.ZodNumber>;
        }, z.core.$strip>>;
        areaM2: z.ZodOptional<z.ZodNumber>;
        features: z.ZodOptional<z.ZodArray<z.ZodEnum<{
            air_conditioning: "air_conditioning";
            heating: "heating";
            tv: "tv";
            private_bathroom: "private_bathroom";
            balcony: "balcony";
            patio_view: "patio_view";
            safe: "safe";
            minibar: "minibar";
            kettle: "kettle";
            desk: "desk";
        }>>>;
        baths: z.ZodOptional<z.ZodNumber>;
        weekendCents: z.ZodOptional<z.ZodNumber>;
        highCents: z.ZodOptional<z.ZodNumber>;
        nightPrices: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodNumber>>;
        car: z.ZodOptional<z.ZodObject<{
            make: z.ZodString;
            model: z.ZodString;
            year: z.ZodNumber;
            plate: z.ZodString;
            gearbox: z.ZodEnum<{
                manual: "manual";
                automatic: "automatic";
            }>;
            fuel: z.ZodEnum<{
                diesel: "diesel";
                petrol: "petrol";
                hybrid: "hybrid";
                electric: "electric";
            }>;
            doors: z.ZodNumber;
            bags: z.ZodNumber;
            ac: z.ZodBoolean;
            kmPerDay: z.ZodNumber;
            extraKmCents: z.ZodNumber;
            depositCents: z.ZodNumber;
            weekPercent: z.ZodNumber;
            group: z.ZodOptional<z.ZodEnum<{
                city_car: "city_car";
                suv: "suv";
                luxury: "luxury";
                van: "van";
                motorbike: "motorbike";
                camper: "camper";
            }>>;
            features: z.ZodOptional<z.ZodArray<z.ZodEnum<{
                gps: "gps";
                bluetooth: "bluetooth";
                camera: "camera";
                cruise: "cruise";
                four_wheel: "four_wheel";
                sunroof: "sunroof";
                roof_rack: "roof_rack";
                helmets: "helmets";
            }>>>;
        }, z.core.$strip>>;
        ride: z.ZodOptional<z.ZodEnum<{
            day: "day";
            fare: "fare";
        }>>;
        route: z.ZodOptional<z.ZodObject<{
            from: z.ZodObject<{
                name: z.ZodString;
                lat: z.ZodNumber;
                lon: z.ZodNumber;
            }, z.core.$strip>;
            to: z.ZodObject<{
                name: z.ZodString;
                lat: z.ZodNumber;
                lon: z.ZodNumber;
            }, z.core.$strip>;
        }, z.core.$strip>>;
        outing: z.ZodOptional<z.ZodObject<{
            kind: z.ZodOptional<z.ZodEnum<{
                desert: "desert";
                hammam: "hammam";
                water: "water";
                city_walk: "city_walk";
                day_trip: "day_trip";
                quad: "quad";
                camel: "camel";
                balloon: "balloon";
                cooking: "cooking";
                trek: "trek";
                bike: "bike";
                workshop: "workshop";
                private_chef: "private_chef";
            }>>;
            effort: z.ZodOptional<z.ZodEnum<{
                easy: "easy";
                moderate: "moderate";
                hard: "hard";
            }>>;
            distanceKm: z.ZodOptional<z.ZodNumber>;
            ascentM: z.ZodOptional<z.ZodNumber>;
            driverAge: z.ZodOptional<z.ZodNumber>;
            maxKg: z.ZodOptional<z.ZodNumber>;
            minHeightCm: z.ZodOptional<z.ZodNumber>;
            gear: z.ZodOptional<z.ZodArray<z.ZodEnum<{
                helmet: "helmet";
                goggles: "goggles";
                gloves: "gloves";
                life_jacket: "life_jacket";
                wetsuit: "wetsuit";
                board: "board";
                poles: "poles";
                tent: "tent";
                apron: "apron";
                towel: "towel";
                materials: "materials";
            }>>>;
            meals: z.ZodOptional<z.ZodArray<z.ZodEnum<{
                breakfast: "breakfast";
                tea: "tea";
                lunch: "lunch";
                dinner: "dinner";
            }>>>;
            notFor: z.ZodOptional<z.ZodArray<z.ZodEnum<{
                pregnancy: "pregnancy";
                back: "back";
                heart: "heart";
                small_children: "small_children";
                reduced_mobility: "reduced_mobility";
            }>>>;
            cuisines: z.ZodOptional<z.ZodArray<z.ZodEnum<{
                moroccan: "moroccan";
                mediterranean: "mediterranean";
                french_cuisine: "french_cuisine";
                seafood: "seafood";
                barbecue_grill: "barbecue_grill";
                plant_based: "plant_based";
                pastry: "pastry";
            }>>>;
            licence: z.ZodOptional<z.ZodBoolean>;
            swim: z.ZodOptional<z.ZodBoolean>;
            separate: z.ZodOptional<z.ZodBoolean>;
            market: z.ZodOptional<z.ZodBoolean>;
            vegetarian: z.ZodOptional<z.ZodBoolean>;
            keep: z.ZodOptional<z.ZodBoolean>;
            tickets: z.ZodOptional<z.ZodBoolean>;
            overnight: z.ZodOptional<z.ZodBoolean>;
            beginners: z.ZodOptional<z.ZodBoolean>;
            groceries: z.ZodOptional<z.ZodBoolean>;
            cleanup: z.ZodOptional<z.ZodBoolean>;
        }, z.core.$strip>>;
        excludes: z.ZodOptional<z.ZodString>;
        minutes: z.ZodOptional<z.ZodNumber>;
        slots: z.ZodOptional<z.ZodArray<z.ZodString>>;
        weekdays: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
        minPeople: z.ZodOptional<z.ZodNumber>;
        minAge: z.ZodOptional<z.ZodNumber>;
        languages: z.ZodOptional<z.ZodArray<z.ZodEnum<{
            ar: "ar";
            fr: "fr";
            en: "en";
            es: "es";
            de: "de";
            it: "it";
        }>>>;
        includes: z.ZodOptional<z.ZodString>;
        bring: z.ZodOptional<z.ZodString>;
        meeting: z.ZodOptional<z.ZodString>;
        cutoffHours: z.ZodOptional<z.ZodNumber>;
        guide: z.ZodOptional<z.ZodString>;
        private: z.ZodOptional<z.ZodBoolean>;
        menu: z.ZodOptional<z.ZodString>;
        house: z.ZodOptional<z.ZodBoolean>;
        quote: z.ZodOptional<z.ZodNullable<z.ZodObject<{
            currency: z.ZodEnum<{
                EUR: "EUR";
                MAD: "MAD";
                USD: "USD";
                GBP: "GBP";
                CHF: "CHF";
                CAD: "CAD";
                AED: "AED";
                SAR: "SAR";
            }>;
            cents: z.ZodRecord<z.ZodString, z.ZodNumber>;
        }, z.core.$strip>>>;
    }, z.core.$strip>>>;
    imageUrl: z.ZodOptional<z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodString]>>>;
}, z.core.$strip>;
export declare const acceptItemSchema: z.ZodObject<{
    confirmedPriceCents: z.ZodNumber;
    message: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
/** The traveller's answer to another price. The price he read comes back with it, so a newer one is never accepted by mistake. */
export declare const priceAnswerSchema: z.ZodObject<{
    accept: z.ZodBoolean;
    priceCents: z.ZodNumber;
    offeredAt: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const declineItemSchema: z.ZodObject<{
    reason: z.ZodString;
}, z.core.$strip>;
/** A partner who can take the booking, but not exactly like this: the whole price, and what else is different. */
export declare const changeItemSchema: z.ZodObject<{
    priceCents: z.ZodNumber;
    dayIndex: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    serviceId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    message: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type ChangeItemInput = z.infer<typeof changeItemSchema>;
/** His answers from the page behind the WhatsApp link, all at once: the traveller hears about them once. */
export declare const requestAnswersSchema: z.ZodObject<{
    answers: z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
        itemId: z.ZodString;
        answer: z.ZodLiteral<"accept">;
    }, z.core.$strip>, z.ZodObject<{
        itemId: z.ZodString;
        answer: z.ZodLiteral<"decline">;
        reason: z.ZodString;
    }, z.core.$strip>, z.ZodObject<{
        priceCents: z.ZodNumber;
        dayIndex: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
        serviceId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        message: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        itemId: z.ZodString;
        answer: z.ZodLiteral<"change">;
    }, z.core.$strip>], "answer">>;
}, z.core.$strip>;
/** One confirmed booking he takes back. */
export declare const cancelConfirmedSchema: z.ZodObject<{
    itemId: z.ZodString;
}, z.core.$strip>;
export type RequestAnswer = z.infer<typeof requestAnswersSchema>['answers'][number];
/**
 * Public "Become a partner" application, from the landing page and from the partner sign-up.
 * The answer is a link on his WhatsApp, where he chooses his password: his number is proved by
 * opening it. Nothing is offered to travellers before an admin has approved the business.
 */
export declare const partnerApplicationSchema: z.ZodObject<{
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
        chef: "chef";
    }>>;
    details: z.ZodOptional<z.ZodObject<{
        quote: z.ZodOptional<z.ZodNullable<z.ZodObject<{
            currency: z.ZodEnum<{
                EUR: "EUR";
                MAD: "MAD";
                USD: "USD";
                GBP: "GBP";
                CHF: "CHF";
                CAD: "CAD";
                AED: "AED";
                SAR: "SAR";
            }>;
            cents: z.ZodRecord<z.ZodString, z.ZodNumber>;
        }, z.core.$strip>>>;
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
            coach: "coach";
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
            private_chef: "private_chef";
            moroccan: "moroccan";
            mediterranean: "mediterranean";
            french_cuisine: "french_cuisine";
            seafood: "seafood";
            barbecue_grill: "barbecue_grill";
            plant_based: "plant_based";
            pastry: "pastry";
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
                day: "day";
                night: "night";
                person: "person";
                once: "once";
            }>;
        }, z.core.$strip>>>;
        roads: z.ZodOptional<z.ZodArray<z.ZodEnum<{
            desert: "desert";
            city: "city";
            airport: "airport";
            between_cities: "between_cities";
            mountains: "mountains";
        }>>>;
        years: z.ZodOptional<z.ZodNumber>;
        teamSize: z.ZodOptional<z.ZodNumber>;
        email: z.ZodOptional<z.ZodUnion<readonly [z.ZodLiteral<"">, z.ZodEmail]>>;
        locale: z.ZodOptional<z.ZodEnum<{
            ar: "ar";
            fr: "fr";
            en: "en";
            es: "es";
        }>>;
    }, z.core.$strip>>;
    city: z.ZodString;
    phone: z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>;
    email: z.ZodString;
    notes: z.ZodOptional<z.ZodString>;
    locale: z.ZodDefault<z.ZodEnum<{
        ar: "ar";
        fr: "fr";
        en: "en";
        es: "es";
    }>>;
    ticket: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
/** The link once more, for the application this ticket belongs to. */
export declare const applicationLinkSchema: z.ZodObject<{
    ticket: z.ZodString;
    locale: z.ZodDefault<z.ZodEnum<{
        ar: "ar";
        fr: "fr";
        en: "en";
        es: "es";
    }>>;
}, z.core.$strip>;
export type PartnerProfileInput = z.infer<typeof partnerProfileSchema>;
export type PartnerApplicationInput = z.infer<typeof partnerApplicationSchema>;
export type ServiceInput = z.infer<typeof serviceInputSchema>;
export type PartnerItemsQuery = z.infer<typeof partnerItemsQuerySchema>;
/** One photo of a partner, compressed in his browser. */
export declare const partnerMediaSchema: z.ZodObject<{
    dataUrl: z.ZodString;
}, z.core.$strip>;
