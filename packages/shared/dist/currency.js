import { z } from 'zod';
/**
 * Every price is kept in euro cents, so the lines of a trip always add up. A traveller reads them
 * in the currency he chose; a partner may write them in his own, and then his exact amounts are
 * kept next to the euros (see `quoteSchema`).
 */
export const CURRENCIES = ['EUR', 'MAD', 'USD', 'GBP', 'CHF', 'CAD', 'AED', 'SAR'];
export const isCurrency = (value) => CURRENCIES.includes(value);
/** Cents of one currency in another. */
export const convertCents = (cents, from, to, rates) => (from === to ? cents : Math.round((cents / rates[from]) * rates[to]));
/* ---------- What a partner wrote, in his own currency ---------- */
/** "priceCents", "tariff.perKmCents", "nightPrices.2027-01-31", "extras.own-1.cents" */
const path = z.string().regex(/^[A-Za-z0-9_-]{1,40}(\.[A-Za-z0-9_-]{1,40}){0,3}$/);
export const quoteSchema = z.object({
    currency: z.enum(CURRENCIES),
    /** His amounts by the place of the price they belong to. */
    cents: z.record(path, z.number().int().min(0).max(1_000_000_000)),
});
/** Every price in an object, with its path. Rows of a list go by their id. */
function spotsOf(value, at = '', inPrices = false) {
    if (!value || typeof value !== 'object')
        return [];
    const holder = value;
    return Object.entries(holder).flatMap(([key, one]) => {
        if (key === 'quote')
            return [];
        const name = Array.isArray(value) ? one?.id : key;
        if (typeof name !== 'string')
            return [];
        const here = at ? `${at}.${name}` : name;
        if (typeof one === 'number')
            return inPrices || key === 'cents' || key.endsWith('Cents') ? [{ path: here, holder, key, cents: one }] : [];
        return spotsOf(one, here, key === 'nightPrices');
    });
}
/** From ten up, a converted amount is a whole one: nobody writes 813.93 dirhams. */
export const neatCents = (cents) => (Math.abs(cents) >= 1000 ? Math.round(cents / 100) * 100 : cents);
/** His amounts when he starts to write in another currency: whole ones, as prices are written. */
export function quoteIn(target, currency, rates, old) {
    if (currency === 'EUR')
        return null;
    return {
        currency,
        cents: Object.fromEntries(spotsOf(target).map(({ path: where, cents }) => {
            const own = old?.cents[where];
            const exact = own === undefined || !old ? convertCents(cents, 'EUR', currency, rates) : convertCents(own, old.currency, currency, rates);
            return [where, neatCents(exact)];
        })),
    };
}
/** The same object with its euros counted again from what he wrote. Amounts of prices that are gone are dropped. */
export function applyQuote(target, quote, rates) {
    const value = structuredClone(target);
    const cents = {};
    for (const spot of spotsOf(value)) {
        const own = Object.hasOwn(quote.cents, spot.path) ? quote.cents[spot.path] : undefined;
        // Written by something that only knows euros: kept, and from now on in his currency too.
        cents[spot.path] = own ?? convertCents(spot.cents, 'EUR', quote.currency, rates);
        if (own !== undefined)
            spot.holder[spot.key] = own === 0 ? 0 : Math.max(1, convertCents(own, quote.currency, 'EUR', rates));
    }
    return { value, quote: { currency: quote.currency, cents } };
}
