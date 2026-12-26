import * as SunCalc from "suncalc";
import type { Lang } from "../config/i18n";

// Toshkent
const LAT = 41.2995;
const LNG = 69.2401;
const TZ_OFFSET_MS = 5 * 3600 * 1000; // UTC+5, yozgi/qishki vaqt yo'q
const DAY = 24 * 3600 * 1000;

export const MONTHS: Record<Lang, string[]> = {
    uz: [
        "yanvar", "fevral", "mart", "aprel", "may", "iyun",
        "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr",
    ],
    ru: [
        "января", "февраля", "марта", "апреля", "мая", "июня",
        "июля", "августа", "сентября", "октября", "ноября", "декабря",
    ],
    en: [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December",
    ],
};

// "3-yanvar" / "3 января" / "January 3"
export function fmtMonthDay(lang: Lang, monthIndex: number, day: number): string {
    const m = MONTHS[lang][monthIndex];
    if (lang === "uz") return `${day}-${m}`;
    if (lang === "ru") return `${day} ${m}`;
    return `${m} ${day}`;
}

const PHASE_NAMES: Record<Lang, string[]> = {
    uz: [
        "Yangi oy", "O'sayotgan hilol", "Birinchi chorak", "O'sayotgan oy",
        "To'lin oy", "Kamayayotgan oy", "Oxirgi chorak", "Kamayayotgan hilol",
    ],
    ru: [
        "Новолуние", "Растущий серп", "Первая четверть", "Растущая Луна",
        "Полнолуние", "Убывающая Луна", "Последняя четверть", "Убывающий серп",
    ],
    en: [
        "New Moon", "Waxing crescent", "First quarter", "Waxing gibbous",
        "Full Moon", "Waning gibbous", "Last quarter", "Waning crescent",
    ],
};

const PHASE_EMOJI = ["🌑", "🌒", "🌓", "🌔", "🌕", "🌖", "🌗", "🌘"];

function phaseIndex(p: number): number {
    if (p < 0.03 || p >= 0.97) return 0;
    if (p < 0.22) return 1;
    if (p < 0.28) return 2;
    if (p < 0.47) return 3;
    if (p < 0.53) return 4;
    if (p < 0.72) return 5;
    if (p < 0.78) return 6;
    return 7;
}

const LABELS: Record<
    Lang,
    { lit: string; rise: string; set: string; tz: string; full: string; fresh: string }
> = {
    uz: {
        lit: "Yoritilgan qismi",
        rise: "Oy chiqishi",
        set: "Oy botishi",
        tz: "(Toshkent vaqti bilan)",
        full: "Keyingi to'lin oy",
        fresh: "Keyingi yangi oy",
    },
    ru: {
        lit: "Освещённая часть",
        rise: "Восход Луны",
        set: "Заход Луны",
        tz: "(по времени Ташкента)",
        full: "Следующее полнолуние",
        fresh: "Следующее новолуние",
    },
    en: {
        lit: "Illuminated",
        rise: "Moonrise",
        set: "Moonset",
        tz: "(Tashkent time)",
        full: "Next full moon",
        fresh: "Next new moon",
    },
};

// Toshkent sanasi bo'yicha bugungi kunning boshlanishi (UTC ms)
function tashkentDayStart(now: Date): number {
    const t = new Date(now.getTime() + TZ_OFFSET_MS);
    return Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) - TZ_OFFSET_MS;
}

function fmtTime(d: Date | null): string {
    if (!d) return "—";
    const t = new Date(d.getTime() + TZ_OFFSET_MS);
    const hh = String(t.getUTCHours()).padStart(2, "0");
    const mm = String(t.getUTCMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
}

function fmtDate(d: Date, lang: Lang): string {
    const t = new Date(d.getTime() + TZ_OFFSET_MS);
    return fmtMonthDay(lang, t.getUTCMonth(), t.getUTCDate());
}

function moonRiseSet(now: Date): { rise: Date | null; set: Date | null } {
    const start = tashkentDayStart(now);
    const end = start + DAY;

    let rise: Date | null = null;
    let set: Date | null = null;

    for (const shift of [-1, 0, 1]) {
        const times = SunCalc.getMoonTimes(new Date(start + shift * DAY + 12 * 3600 * 1000), LAT, LNG);
        for (const [key, value] of [["rise", times.rise], ["set", times.set]] as const) {
            if (!value) continue;
            const ms = value.getTime();
            if (ms < start || ms >= end) continue;
            if (key === "rise" && !rise) rise = value;
            if (key === "set" && !set) set = value;
        }
    }
    return { rise, set };
}

function nextPhase(now: Date, kind: "full" | "new"): Date | null {
    let prev = SunCalc.getMoonIllumination(now).phase;
    for (let h = 1; h <= 24 * 32; h++) {
        const t = new Date(now.getTime() + h * 3600 * 1000);
        const cur = SunCalc.getMoonIllumination(t).phase;
        if (kind === "full" && prev < 0.5 && cur >= 0.5) return t;
        if (kind === "new" && prev > 0.9 && cur < 0.1) return t;
        prev = cur;
    }
    return null;
}

export function moonReport(lang: Lang = "uz", now: Date = new Date()): string {
    const ill = SunCalc.getMoonIllumination(now);
    const idx = phaseIndex(ill.phase);
    const percent = Math.round(ill.fraction * 100);
    const { rise, set } = moonRiseSet(now);
    const full = nextPhase(now, "full");
    const fresh = nextPhase(now, "new");
    const L = LABELS[lang];

    return (
        `${PHASE_EMOJI[idx]} ${PHASE_NAMES[lang][idx]}\n` +
        `💡 ${L.lit}: ${percent}%\n\n` +
        `🌙 ${L.rise}: ${fmtTime(rise)}\n` +
        `🌘 ${L.set}: ${fmtTime(set)}\n` +
        `${L.tz}\n\n` +
        `🌕 ${L.full}: ${full ? fmtDate(full, lang) : "—"}\n` +
        `🌑 ${L.fresh}: ${fresh ? fmtDate(fresh, lang) : "—"}`
    );
}

export function moonBrief(lang: Lang = "uz", now: Date = new Date()): string {
    const ill = SunCalc.getMoonIllumination(now);
    const idx = phaseIndex(ill.phase);
    const percent = Math.round(ill.fraction * 100);
    const {rise, set} = moonRiseSet(now);
    return `${PHASE_EMOJI[idx]} ${PHASE_NAMES[lang][idx]}, ${percent}% · ↑ ${fmtTime(rise)} ↓ ${fmtTime(set)}`;
}