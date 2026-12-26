import * as Astronomy from "astronomy-engine";
import type { Lang } from "../config/i18n";
import { fmtMonthDay, moonBrief }   from "./moonService";

type Names = Record<Lang, string>;
const names = (uz: string, ru: string, en: string): Names => ({uz, ru, en});

export interface Place {
    name: Names;
    lat: number;
    lng: number;
    elev: number; 
}

export const TASHKENT: Place = {
    name: names("Toshkent", "Ташкент", "Tashknt"),
    lat: 41.2995,
    lng: 69.2401,
    elev: 455,
};

const TZ_OFFSET_MS = 5 * 3600 * 1000;
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const STEP_MS = 10 * 60 * 1000;
const TWILIGHT_SUN_ALT = -6;
const MIN_ALT_PLANET = 10;
const MIN_ALT_STAR = 15;
const STAR_CHECK_HOUR = 22;

const PLANETS: {body: Astronomy.Body; name: Names}[] = [
    { body: Astronomy.Body.Mercury, name: names("Merkuriy", "Меркурий", "Mercury")},
    { body: Astronomy.Body.Venus, name: names("Venera", "Венера", "Venus")},
    { body: Astronomy.Body.Mars, name: names("Mars", "Марс", "Mars")},
    { body: Astronomy.Body.Jupiter, name: names("Yupiter", "Юпитер", "Jupiter")},
    { body: Astronomy.Body.Saturn, name: names("Saturn", "Сатурн", "Saturn")},
];

interface Star {
    ra: number;
    dec: number;
    mag: number;
    name: Names;
    con: Names;
}

const STARS: Star[] = [
    { ra: 6.7525, dec: -16.716, mag: -1.46, name: names("Sirius", "Сириус", "Sirius"), con: names("Katta It", "Большой Пёс", "Canis Major") },
    { ra: 14.261, dec: 19.182, mag: -0.05, name: names("Arktur", "Арктур", "Arcturus"), con: names("Cho'pon", "Волопас", "Boötes") },
    { ra: 18.6156, dec: 38.784, mag: 0.03, name: names("Vega", "Вега", "Vega"), con: names("Lira", "Лира", "Lyra") },
    { ra: 5.2782, dec: 45.998, mag: 0.08, name: names("Kapella", "Капелла", "Capella"), con: names("Aravakash", "Возничий", "Auriga") },
    { ra: 5.2423, dec: -8.2017, mag: 0.13, name: names("Rigel", "Ригель", "Rigel"), con: names("Orion", "Орион", "Orion") },
    { ra: 7.655, dec: 5.225, mag: 0.34, name: names("Prosion", "Процион", "Procyon"), con: names("Kichik It", "Малый Пёс", "Canis Minor") },
    { ra: 5.9195, dec: 7.407, mag: 0.5, name: names("Betelgeyze", "Бетельгейзе", "Betelgeuse"), con: names("Orion", "Орион", "Orion") },
    { ra: 19.8464, dec: 8.868, mag: 0.76, name: names("Altair", "Альтаир", "Altair"), con: names("Burgut", "Орёл", "Aquila") },
    { ra: 4.5987, dec: 16.509, mag: 0.86, name: names("Aldebaran", "Альдебаран", "Aldebaran"), con: names("Buqa", "Телец", "Taurus") },
    { ra: 16.4901, dec: -26.432, mag: 1.06, name: names("Antares", "Антарес", "Antares"), con: names("Chayon", "Скорпион", "Scorpius") },
    { ra: 13.4199, dec: -11.161, mag: 0.97, name: names("Spika", "Спика", "Spica"), con: names("Bokira", "Дева", "Virgo") },
    { ra: 7.7553, dec: 28.026, mag: 1.14, name: names("Polluks", "Поллукс", "Pollux"), con: names("Egizaklar", "Близнецы", "Gemini") },
    { ra: 22.9608, dec: -29.622, mag: 1.16, name: names("Fomalgaut", "Фомальгаут", "Fomalhaut"), con: names("Janubiy Baliq", "Южная Рыба", "Piscis Austrinus") },
    { ra: 20.6905, dec: 45.28, mag: 1.25, name: names("Deneb", "Денеб", "Deneb"), con: names("Oqqush", "Лебедь", "Cygnus") },
    { ra: 10.1395, dec: 11.967, mag: 1.35, name: names("Regul", "Регул", "Regulus"), con: names("Arslon", "Лев", "Leo") },
    { ra: 7.5766, dec: 31.888, mag: 1.58, name: names("Kastor", "Кастор", "Castor"), con: names("Egizaklar", "Близнецы", "Gemini") },
    { ra: 5.4189, dec: 6.35, mag: 1.64, name: names("Bellatriks", "Беллатрикс", "Bellatrix"), con: names("Orion", "Орион", "Orion") },
    { ra: 11.0621, dec: 61.751, mag: 1.79, name: names("Dubxe", "Дубхе", "Dubhe"), con: names("Katta Ayiq", "Большая Медведица", "Ursa Major") },
];

const POLARIS = {ra: 2.5303, dec: 89.264};

const COMPASS: Record<Lang, string[]> = {
    uz: ["shimol", "shimoli-sharq", "sharq", "janubi-sharq", "janub", "janubi-g'arb", "g'arb", "shimoli-g'arb"],
    ru: ["север", "северо-восток", "восток", "юго-восток", "юг", "юго-запад", "запад", "северо-запад"],
    en: ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"],
};

function compass(az: number, lang: Lang): string {
    return COMPASS[lang][Math.round((((az % 360) + 360)% 360) / 45) % 8];
}

const T: Record<
    Lang,
    {
        title: (place: string, date: string) => string;
        night: (dusk: string, dawn: string) => string;
        planets: string;
        planetLine: (n: string, from: string, to: string, peak: string, dir: string, alt: number, mag: string) => string;
        noPlanets: string;
        hidden: (list: string) => string;
        stars: string;
        starLine: (n: string, con: string, dir: string, alt: number) => string;
        polaris: (alt: number) => string;
        moon: string;
        tip: string;
    }
> = {
    uz: {
        title: (p, d) => `🌌 Bugungi tungi osmon (${p}, ${d})`,
        night: (a, b) => `🌆 Qorong'i tushishi: ${a}, tong yorishishi: ${b}`,
        planets: "🪐 Sayyoralar (yalang ko'z bilan)",
        planetLine: (n, f, t, pk, dir, alt, mag) =>
            `• ${n}: ${f} – ${t}, eng baland ${pk} (${dir}, ${alt}°), yorqinlik ${mag}`,
        noPlanets: "Bugun kechasi yalang ko'z bilan ko'rinadigan sayyora yo'q.",
        hidden: (l) => `Ko'rinmaydi: ${l}`,
        stars: `⭐ Yulduzlar (soat ${STAR_CHECK_HOUR}:00 da)`,
        starLine: (n, c, d, a) => `• ${n} (${c}): ${d}, ${a}°`,
        polaris: (a) => `• Qutb yulduzi: shimolda, ${a}° balandlikda, butun yil bir joyda turadi`,
        moon: "Oy",
        tip:
            "ℹ️ Balandlik — ufqdan burchak: cho'zilgan qo'lda mushtingiz ≈ 10°. " +
            "Yorqinlik: son qanchalik kichik (manfiy) bo'lsa, shunchalik yorqin.",
    },
    ru: {
        title: (p, d) => `🌌 Ночное небо сегодня (${p}, ${d})`,
        night: (a, b) => `🌆 Темнеет: ${a}, светает: ${b}`,
        planets: "🪐 Планеты (невооружённым глазом)",
        planetLine: (n, f, t, pk, dir, alt, mag) =>
            `• ${n}: ${f} – ${t}, выше всего в ${pk} (${dir}, ${alt}°), блеск ${mag}`,
        noPlanets: "Сегодня ночью невооружённым глазом планет не видно.",
        hidden: (l) => `Не видны: ${l}`,
        stars: `⭐ Звёзды (в ${STAR_CHECK_HOUR}:00)`,
        starLine: (n, c, d, a) => `• ${n} (${c}): ${d}, ${a}°`,
        polaris: (a) => `• Полярная звезда: на севере, высота ${a}°, весь год стоит на месте`,
        moon: "Луна",
        tip:
            "ℹ️ Высота — угол над горизонтом: кулак на вытянутой руке ≈ 10°. " +
            "Блеск: чем меньше (отрицательнее) число, тем ярче.",
    },
    en: {
        title: (p, d) => `🌌 Tonight's sky (${p}, ${d})`,
        night: (a, b) => `🌆 Dark from: ${a}, dawn at: ${b}`,
        planets: "🪐 Planets (naked eye)",
        planetLine: (n, f, t, pk, dir, alt, mag) =>
            `• ${n}: ${f} – ${t}, highest at ${pk} (${dir}, ${alt}°), magnitude ${mag}`,
        noPlanets: "No planets visible to the naked eye tonight.",
        hidden: (l) => `Not visible: ${l}`,
        stars: `⭐ Stars (at ${STAR_CHECK_HOUR}:00)`,
        starLine: (n, c, d, a) => `• ${n} (${c}): ${d}, ${a}°`,
        polaris: (a) => `• Polaris: in the north, ${a}° high, stays in the same place all year`,
        moon: "Moon",
        tip:
            "ℹ️ Altitude is the angle above the horizon: a fist at arm's length ≈ 10°. " +
            "Magnitude: the smaller (more negative) the number, the brighter.",
    },
};

function altAz(body: Astronomy.Body, date: Date, obs: Astronomy.Observer) {
    const eq = Astronomy.Equator(body, date, obs, true, true);
    const h = Astronomy.Horizon(date, obs, eq.ra, eq.dec, "normal");
    return {alt: h.altitude, az: h.azimuth};
}

function starAltAz(ra: number, dec: number, date: Date, obs: Astronomy.Observer) {
    Astronomy.DefineStar(Astronomy.Body.Star1, ra, dec, 1000);
    return altAz(Astronomy.Body.Star1, date, obs);
}

function hhmm(ms: number): string {
    const t = new Date(ms + TZ_OFFSET_MS);
    return `${String(t.getUTCHours()).padStart(2, "0")}:${String(t.getUTCMinutes()).padStart(2, "0")}`;
}

function nightBase(now: Date): number {
    const t = new Date(now.getTime() + TZ_OFFSET_MS);
    let ms = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) - TZ_OFFSET_MS;
    return ms;
}

function nightWindow(base: number, obs: Astronomy.Observer): { dusk: number; dawn: number} {
    const noon = base + 12 * HOUR;
    let dusk: number | null = null;
    let dawn: number | null = null;
    for (let t = noon; t <= noon + DAY; t += STEP_MS) {
        const {alt} = altAz(Astronomy.Body.Sun, new Date(t), obs);
        if (dusk === null) {
            if (alt < TWILIGHT_SUN_ALT) dusk = t;
        }else if (alt > TWILIGHT_SUN_ALT) {
            dawn = t;
            break;
        }
    }
    return { dusk: dusk ?? base + 18 * HOUR, dawn: dawn ?? base + 30 * HOUR};
}

interface Pass {
    from: number;
    to: number;
    peakAt: number;
    peakAlt: number;
    peakAz: number;
}

function planetPass(body: Astronomy.Body, obs: Astronomy.Observer, dusk: number, dawn: number): Pass | null {
    const runs: Pass[] = [];
    let cur: Pass | null = null;

    for (let t = dusk; t <= dawn; t += STEP_MS) {
        const {alt, az} = altAz(body, new Date(t), obs);
        if (alt >= MIN_ALT_PLANET) {
            if (!cur) cur = { from: t, to: t, peakAt: t, peakAlt: alt, peakAz: az };
            else {
                cur.to = t;
                if (alt > cur.peakAlt) Object.assign(cur, {peakAt: t, peakAlt: alt, peakAz: az });
            }
        }else if (cur) {
            runs.push(cur);
            cur = null;
        }
    }
    if (cur) runs.push(cur);

    return runs.sort((a, b) => b.peakAlt - a.peakAlt)[0] ?? null;
}

export function skyReport(lang: Lang = "uz", now: Date = new Date(), place: Place = TASHKENT): string {
    const L = T[lang];
    const obs = new Astronomy.Observer(place.lat, place.lng, place.elev);
    const base = nightBase(now);
    const { dusk, dawn} = nightWindow(base, obs);

    const d = new Date(base + TZ_OFFSET_MS);
    const dateLabel = fmtMonthDay(lang, d.getUTCMonth(), d.getUTCDate());

    const visisble: string[] = [];
    const hidden: string[] = [];
    for (const p of PLANETS) {
        const pass = planetPass(p.body, obs, dusk, dawn);
        if (!pass) {
            hidden.push(p.name[lang]);
            continue;
        }
        const rawMag = Astronomy.Illumination(p.body, new Date(pass.peakAt)).mag;
        const mag = Math.abs(rawMag) < 0.05 ? "0.0" : rawMag.toFixed(1);
        visisble.push(
            L.planetLine(
                p.name[lang],
                hhmm(pass.from),
                hhmm(pass.to),
                hhmm(pass.peakAt),
                compass(pass.peakAz, lang),
                Math.round(pass.peakAlt),
                mag,
            ),
        );
    }

    const ref = new Date(base + STAR_CHECK_HOUR * HOUR);
    const stars = STARS.map((s) => ({s, ...starAltAz(s.ra, s.dec, ref, obs)}))
        .filter((x) => x.alt >= MIN_ALT_STAR)
        .sort((a, b) => a.s.mag - b.s.mag)
        .slice(0, 6);
    const polarisAlt = Math.round(starAltAz(POLARIS.ra, POLARIS.dec, ref, obs).alt);

    const parts = [
        L.title(place.name[lang], dateLabel),
        L.night(hhmm(dusk), hhmm(dawn)),
        "",
        L.planets,
        visisble.length ? visisble.join("\n") : L.noPlanets,
        ...(visisble.length && hidden.length ? [L.hidden(hidden.join(", "))] : []),
        "",
        L.stars,
        ...stars.map((x) => 
            L.starLine(x.s.name[lang], x.s.con[lang], compass(x.az, lang), Math.round(x.alt))
        ),
        L.polaris(polarisAlt),
        "",
        `${L.moon}: ${moonBrief(lang, new Date(ref))}`,
        "",
        L.tip,
    ];
    return parts.join("\n");
}