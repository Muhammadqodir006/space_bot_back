import * as SunCalc from "suncalc";
import { LANGS, type Lang } from "../config/i18n";
import { fmtMonthDay } from "./moonService";

const TZ_OFFSET_MS = 5 * 3600 * 1000;
const DAY = 24 * 3600 * 1000;

type Names = Record<Lang, string>;
const names = (uz: string, ru: string, en: string): Names => ({ uz, ru, en });

interface Shower {
    name: Names;
    start: [number, number]; // [oy, kun]
    peak: [number, number];
    end: [number, number];
    zhr: number; // ideal sharoitda soatiga meteorlar soni
}

// Sanalar taxminiy: cho'qqi har yili ±1 kunga siljishi mumkin
const SHOWERS: Shower[] = [
    { name: names("Kvadrantidlar", "Квадрантиды", "Quadrantids"), start: [12, 28], peak: [1, 3], end: [1, 12], zhr: 110 },
    { name: names("Liridlar", "Лириды", "Lyrids"), start: [4, 14], peak: [4, 22], end: [4, 30], zhr: 18 },
    { name: names("Eta-Akvaridlar", "Эта-Аквариды", "Eta Aquariids"), start: [4, 19], peak: [5, 6], end: [5, 28], zhr: 50 },
    { name: names("Perseidlar", "Персеиды", "Perseids"), start: [7, 17], peak: [8, 12], end: [8, 24], zhr: 100 },
    { name: names("Orionidlar", "Ориониды", "Orionids"), start: [10, 2], peak: [10, 21], end: [11, 7], zhr: 20 },
    { name: names("Janubiy Tavridlar", "Южные Тауриды", "Southern Taurids"), start: [9, 10], peak: [11, 5], end: [11, 20], zhr: 5 },
    { name: names("Shimoliy Tavridlar", "Северные Тауриды", "Northern Taurids"), start: [10, 20], peak: [11, 12], end: [12, 10], zhr: 5 },
    { name: names("Leonidlar", "Леониды", "Leonids"), start: [11, 6], peak: [11, 17], end: [11, 30], zhr: 15 },
    { name: names("Geminidlar", "Геминиды", "Geminids"), start: [12, 4], peak: [12, 14], end: [12, 20], zhr: 150 },
    { name: names("Ursidlar", "Урсиды", "Ursids"), start: [12, 17], peak: [12, 22], end: [12, 26], zhr: 10 },
];

// ---------- Matnlar ----------
const T: Record<
    Lang,
    {
        active: string;
        none: string;
        activeItem: (name: string, peak: string, zhr: number) => string;
        upcoming: string;
        upcomingItem: (name: string, date: string, when: string, zhr: number, moon: string) => string;
        today: string;
        tomorrow: string;
        inDays: (n: number) => string;
        moonWord: string;
        moonGood: string;
        moonMid: string;
        moonBad: string;
        tip: string;
        remTitle: (name: string, when: string) => string;
        remTonight: string;
        remIn3: (date: string) => string;
        remRate: (zhr: number) => string;
        remBest: string;
    }
> = {
    uz: {
        active: "🌠 Hozir faol:",
        none: "Hozir katta meteor yomg'iri yo'q.",
        activeItem: (n, p, z) => `• ${n} (cho'qqi ${p}, soatiga ~${z} ta)`,
        upcoming: "📅 Eng yaqin cho'qqilar:",
        upcomingItem: (n, d, w, z, m) => `☄️ ${n}: ${d} (${w})\n   soatiga ~${z} ta, ${m}`,
        today: "bugun",
        tomorrow: "ertaga",
        inDays: (n) => `${n} kundan keyin`,
        moonWord: "Oy",
        moonGood: "kuzatish uchun qulay",
        moonMid: "o'rtacha",
        moonBad: "Oy xalaqit beradi",
        tip: "Kuzatish uchun: shahar chirog'idan uzoqroq, qorong'i joyda, tungi soat 1-5 oralig'ida eng yaxshi ko'rinadi.",
        remTitle: (n, w) => `🌠 ${n} meteor yomg'iri cho'qqisi: ${w}!`,
        remTonight: "Bugun kechasi",
        remIn3: (d) => `${d} kuni (3 kundan keyin)`,
        remRate: (z) => `Soatiga ~${z} tagacha meteor ko'rish mumkin.`,
        remBest: "Eng yaxshi vaqt: tungi soat 1-5 oralig'ida, shahar chirog'idan uzoqda. Batafsil: /meteor",
    },
    ru: {
        active: "🌠 Сейчас активны:",
        none: "Сейчас крупных метеорных потоков нет.",
        activeItem: (n, p, z) => `• ${n} (пик ${p}, до ~${z} в час)`,
        upcoming: "📅 Ближайшие пики:",
        upcomingItem: (n, d, w, z, m) => `☄️ ${n}: ${d} (${w})\n   до ~${z} в час, ${m}`,
        today: "сегодня",
        tomorrow: "завтра",
        inDays: (n) => `через ${n} дн.`,
        moonWord: "Луна",
        moonGood: "хорошо для наблюдений",
        moonMid: "средне",
        moonBad: "Луна мешает",
        tip: "Для наблюдений: подальше от городских огней, в тёмном месте; лучше всего видно с 1 до 5 часов ночи.",
        remTitle: (n, w) => `🌠 Пик метеорного потока ${n}: ${w}!`,
        remTonight: "Сегодня ночью",
        remIn3: (d) => `${d} (через 3 дня)`,
        remRate: (z) => `Можно увидеть до ~${z} метеоров в час.`,
        remBest: "Лучшее время: с 1 до 5 часов ночи, вдали от городских огней. Подробнее: /meteor",
    },
    en: {
        active: "🌠 Active now:",
        none: "No major meteor shower right now.",
        activeItem: (n, p, z) => `• ${n} (peak ${p}, ~${z} per hour)`,
        upcoming: "📅 Upcoming peaks:",
        upcomingItem: (n, d, w, z, m) => `☄️ ${n}: ${d} (${w})\n   ~${z} per hour, ${m}`,
        today: "today",
        tomorrow: "tomorrow",
        inDays: (n) => `in ${n} days`,
        moonWord: "Moon",
        moonGood: "good for viewing",
        moonMid: "moderate",
        moonBad: "Moon interferes",
        tip: "Viewing tip: get away from city lights to a dark spot; best seen between 1 and 5 a.m.",
        remTitle: (n, w) => `🌠 ${n} meteor shower peaks: ${w}!`,
        remTonight: "Tonight",
        remIn3: (d) => `${d} (in 3 days)`,
        remRate: (z) => `Up to ~${z} meteors per hour.`,
        remBest: "Best time: 1-5 a.m., away from city lights. More: /meteor",
    },
};

// ---------- Sana yordamchilari ----------
// "Toshkent sanasi" UTC yarim tun ko'rinishida
function todayKey(now: Date): number {
    const t = new Date(now.getTime() + TZ_OFFSET_MS);
    return Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
}

function fmtDay(ms: number, lang: Lang): string {
    const t = new Date(ms);
    return fmtMonthDay(lang, t.getUTCMonth(), t.getUTCDate());
}

function inDays(ms: number, today: number, lang: Lang): string {
    const n = Math.round((ms - today) / DAY);
    if (n === 0) return T[lang].today;
    if (n === 1) return T[lang].tomorrow;
    return T[lang].inDays(n);
}

function isActive(s: Shower, today: number): boolean {
    const year = new Date(today).getUTCFullYear();
    for (const y of [year - 1, year]) {
        const start = Date.UTC(y, s.start[0] - 1, s.start[1]);
        const end = Date.UTC(y + (s.end[0] < s.start[0] ? 1 : 0), s.end[0] - 1, s.end[1]);
        if (start <= today && today <= end) return true;
    }
    return false;
}

function nextPeak(s: Shower, today: number): number {
    const year = new Date(today).getUTCFullYear();
    for (const y of [year, year + 1]) {
        const p = Date.UTC(y, s.peak[0] - 1, s.peak[1]);
        if (p >= today) return p;
    }
    return Date.UTC(year + 1, s.peak[0] - 1, s.peak[1]);
}

// Cho'qqi kechasi Oy qanchalik yorqin (kuzatishga xalaqit beradi)
function moonNote(peakMs: number, lang: Lang): string {
    const evening = new Date(peakMs + 17 * 3600 * 1000); // ~22:00 Toshkent
    const percent = Math.round(SunCalc.getMoonIllumination(evening).fraction * 100);
    const L = T[lang];
    const verdict = percent < 30 ? L.moonGood : percent < 70 ? L.moonMid : L.moonBad;
    return `🌙 ${L.moonWord} ${percent}% (${verdict})`;
}

// ---------- Hisobot ----------
export function meteorReport(lang: Lang = "uz", now: Date = new Date()): string {
    const today = todayKey(now);
    const L = T[lang];

    const active = SHOWERS.filter((s) => isActive(s, today));
    const upcoming = SHOWERS
        .map((s) => ({ s, peak: nextPeak(s, today) }))
        .sort((a, b) => a.peak - b.peak)
        .slice(0, 3);

    const activeText = active.length
        ? active
              .map((s) => L.activeItem(s.name[lang], fmtDay(nextPeak(s, today - 20 * DAY), lang), s.zhr))
              .join("\n")
        : L.none;

    const upcomingText = upcoming
        .map(({ s, peak }) =>
            L.upcomingItem(s.name[lang], fmtDay(peak, lang), inDays(peak, today, lang), s.zhr, moonNote(peak, lang)),
        )
        .join("\n\n");

    return `${L.active}\n${activeText}\n\n${L.upcoming}\n\n${upcomingText}\n\n${L.tip}`;
}

// Eslatma: kalit tilga bog'liq emas (bitta voqea bir marta belgilanadi),
// matn esa har til uchun tayyor
export function meteorReminder(
    now: Date = new Date(),
): { key: string; texts: Record<Lang, string> } | null {
    const today = todayKey(now);
    for (const s of SHOWERS) {
        const peak = nextPeak(s, today);
        const n = Math.round((peak - today) / DAY);
        if (n !== 3 && n !== 0) continue;

        const texts = {} as Record<Lang, string>;
        for (const lang of LANGS) {
            const L = T[lang];
            const when = n === 0 ? L.remTonight : L.remIn3(fmtDay(peak, lang));
            texts[lang] =
                `${L.remTitle(s.name[lang], when)}\n\n` +
                `${L.remRate(s.zhr)}\n` +
                `${moonNote(peak, lang)}\n\n` +
                L.remBest;
        }
        return {
            key: `${s.name.en}|${new Date(peak).toISOString().slice(0, 10)}|${n}`,
            texts,
        };
    }
    return null;
}