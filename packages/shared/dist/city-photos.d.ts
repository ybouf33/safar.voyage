/**
 * One real photograph for every city, used wherever the app shows a place before an admin has
 * chosen his own picture. All are from Unsplash, whose licence allows free commercial use; the
 * photographers are named here because their work deserves it.
 * `x` and `y` are what must stay in view when the photo is cropped, in percent.
 */
declare const PHOTOS: {
    readonly marrakech: {
        readonly id: "1597212618440-806262de4f6b";
        readonly by: "Paul Macallan";
        readonly x: 48;
        readonly y: 46;
    };
    readonly casablanca: {
        readonly id: "1780663684974-297689cbb95c";
        readonly by: "AJ Alao";
        readonly x: 40;
        readonly y: 45;
    };
    readonly chefchaouen: {
        readonly id: "1569383746724-6f1b882b8f46";
        readonly by: "Pretty Pink";
        readonly x: 60;
        readonly y: 50;
    };
    readonly fes: {
        readonly id: "1512958789358-4effcbe171a0";
        readonly by: "Hamza Demnati";
        readonly x: 44;
        readonly y: 46;
    };
    readonly tangier: {
        readonly id: "1582919534700-acf2374f10d3";
        readonly by: "Raúl Cacho Oses";
        readonly x: 45;
        readonly y: 50;
    };
    readonly essaouira: {
        readonly id: "1624802746702-60ca95bdb605";
        readonly by: "rigel";
        readonly x: 30;
        readonly y: 45;
    };
    readonly agadir: {
        readonly id: "1630172006681-a0b1d335c9e3";
        readonly by: "Hamza Yasri";
        readonly x: 60;
        readonly y: 46;
    };
    readonly merzouga: {
        readonly id: "1704929879909-2a972afed576";
        readonly by: "Mohamed Nohassi";
        readonly x: 46;
        readonly y: 50;
    };
    readonly ouarzazate: {
        readonly id: "1627895455412-9d4bcf481378";
        readonly by: "Jannes Jacobs";
        readonly x: 46;
        readonly y: 42;
    };
    readonly dakhla: {
        readonly id: "1661426795053-08140bc5c688";
        readonly by: "Layla Ait Laaraj";
        readonly x: 55;
        readonly y: 50;
    };
    readonly taghazout: {
        readonly id: "1538053367502-742497073841";
        readonly by: "Louis Hansel";
        readonly x: 62;
        readonly y: 46;
    };
    readonly sahara: {
        readonly id: "1662009867642-933d25d401fe";
        readonly by: "Mehdi El marouazi";
        readonly x: 58;
        readonly y: 56;
    };
    readonly zagora: {
        readonly id: "1520585811532-b2f4ea024e43";
        readonly by: "Max van den Oetelaar";
        readonly x: 50;
        readonly y: 46;
    };
};
export type PhotoCity = keyof typeof PHOTOS;
export type CityPhoto = {
    src: string;
    by: string;
    x: number;
    y: number;
};
export declare const CITY_PHOTOS: Record<PhotoCity, CityPhoto>;
export {};
