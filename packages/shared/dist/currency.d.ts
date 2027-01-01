import { z } from 'zod';
/**
 * Every price is kept in euro cents, so the lines of a trip always add up. A traveller reads them
 * in the currency he chose; a partner may write them in his own, and then his exact amounts are
 * kept next to the euros (see `quoteSchema`).
 */
export declare const CURRENCIES: readonly ["EUR", "MAD", "USD", "GBP", "CHF", "CAD", "AED", "SAR"];
export type Currency = (typeof CURRENCIES)[number];
export declare const isCurrency: (value: unknown) => value is Currency;
/** How much one euro is worth in each currency. */
export type Rates = Record<Currency, number>;
export type RatesDto = {
    rates: Rates; /** When they were read. */
    at: string;
    source: string;
};
/** Cents of one currency in another. */
export declare const convertCents: (cents: number, from: Currency, to: Currency, rates: Rates) => number;
export declare const quoteSchema: z.ZodObject<{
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
}, z.core.$strip>;
export type Quote = z.infer<typeof quoteSchema>;
/** From ten up, a converted amount is a whole one: nobody writes 813.93 dirhams. */
export declare const neatCents: (cents: number) => number;
/** His amounts when he starts to write in another currency: whole ones, as prices are written. */
export declare function quoteIn(target: object, currency: Currency, rates: Rates, old?: Quote | null): Quote | null;
/** The same object with its euros counted again from what he wrote. Amounts of prices that are gone are dropped. */
export declare function applyQuote<T extends object>(target: T, quote: Quote, rates: Rates): {
    value: T;
    quote: Quote;
};
