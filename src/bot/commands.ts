import type { Bot } from "grammy";
import { env } from "../config/env";
import { LANGS, type Lang } from "../config/i18n";

const COMMANDS: Record<Lang, { command: string; description: string }[]> = {
    uz: [
        { command: "start", description: "Botni boshlash" },
        { command: "apod", description: "Bugungi kosmik rasm" },
        { command: "search", description: "Kosmik arxivdan rasm qidirish" },
        { command: "discover", description: "Kosmik obyektlarni kashf qilish" },
        { command: "sky", description: "Bu kecha osmonda nima ko'rinadi"},
        { command: "moon", description: "Oy fazasi va chiqish/botish vaqti" },
        { command: "meteor", description: "Meteor yomg'irlari taqvimi" },
        { command: "settings", description: "Xabar mavzularini tanlash" },
        { command: "lang", description: "Tilni o'zgartirish" },
        { command: "feedback", description: "Fikr bildirish" },
        { command: "help", description: "Yordam" },
    ],
    ru: [
        { command: "start", description: "Начать" },
        { command: "apod", description: "Космический снимок дня" },
        { command: "search", description: "Поиск изображений в архиве" },
        { command: "discover", description: "Открывать космические объекты" },
        { command: "sky", description: "Что видно на небе этой ночью"},
        { command: "moon", description: "Фаза Луны, восход и заход" },
        { command: "meteor", description: "Календарь метеорных потоков" },
        { command: "settings", description: "Выбор тем рассылки" },
        { command: "lang", description: "Сменить язык" },
        { command: "feedback", description: "Оставить отзыв" },
        { command: "help", description: "Помощь" },
    ],
    en: [
        { command: "start", description: "Start the bot" },
        { command: "apod", description: "Today's space picture" },
        { command: "search", description: "Search the space archive" },
        { command: "discover", description: "Explore space objects" },
        { command: "sky", description: "What's visible in tonight's sky"},
        { command: "moon", description: "Moon phase and rise/set times" },
        { command: "meteor", description: "Meteor shower calendar" },
        { command: "settings", description: "Choose topics" },
        { command: "lang", description: "Change language" },
        { command: "feedback", description: "Send feedback" },
        { command: "help", description: "Help" },
    ],
};

const ADMIN_EXTRA = [
    { command: "run", description: "Admin: xabarlarni qo'lda yuborish" },
    { command: "usage", description: "Admin: foydalanish statistikasi" },
    { command: "feedbacks", description: "Admin: oxirgi fikrlar" },
];

const SHORT: Record<Lang, string> = {
    uz: "Har kuni kosmosdan qiziqarli ma'lumotlar o'zbek tilida: NASA rasmlari, Oy, meteorlar.",
    ru: "Каждый день интересные факты о космосе: снимки NASA, Луна, метеоры.",
    en: "Daily space facts: NASA pictures, the Moon, meteor showers.",
};

const LONG: Record<Lang, string> = {
    uz:
        "🚀 Kosmos haqida har kuni o'zbek tilida:\n\n" +
        "🌌 NASA arxividan rasmlar qidirish\n" +
        "🌙 Oy fazasi va chiqish/botish vaqti\n" +
        "🌠 Meteor yomg'irlari taqvimi va eslatmalar\n\n" +
        "Boshlash uchun /start ni bosing.",
    ru:
        "🚀 Космос каждый день:\n\n" +
        "🌌 Поиск изображений в архиве NASA\n" +
        "🌙 Фаза Луны, восход и заход\n" +
        "🌠 Календарь метеорных потоков и напоминания\n\n" +
        "Нажмите /start, чтобы начать.",
    en:
        "🚀 Space, every day:\n\n" +
        "🌌 Search the NASA image archive\n" +
        "🌙 Moon phase and rise/set times\n" +
        "🌠 Meteor shower calendar and reminders\n\n" +
        "Press /start to begin.",
};

// uz: til belgilanmagan (standart), ru/en: Telegram interfeys tiliga qarab
function langOpt(lang: Lang) {
    return lang === "uz" ? {} : { language_code: lang };
}

async function setupCommandsOnce(bot: Bot) {
    for (const lang of LANGS) {
        await bot.api.setMyCommands(COMMANDS[lang], langOpt(lang));
        await bot.api.setMyShortDescription(SHORT[lang], langOpt(lang));
        await bot.api.setMyDescription(LONG[lang], langOpt(lang));
    }

    // Adminlarga qo'shimcha buyruqlar
    for (const id of env.adminIds) {
        for (const lang of LANGS) {
            try {
                await bot.api.setMyCommands([...COMMANDS[lang], ...ADMIN_EXTRA], {
                    scope: { type: "chat", chat_id: Number(id) },
                    ...langOpt(lang),
                });
            } catch (err) {
                console.warn("Admin buyruqlari o'rnatilmadi:", (err as Error).message);
            }
        }
    }
}

// Tarmoq vaqtincha uzilsa, qayta urinadi (2s, 4s, 6s kutib)
async function withRetry<T>(fn: () => Promise<T>, tries = 4): Promise<T> {
    for (let i = 1; ; i++) {
        try {
            return await fn();
        } catch (err) {
            if (i >= tries) throw err;
            await new Promise((r) => setTimeout(r, 2000 * i));
        }
    }
}

export function setupCommands(bot: Bot) {
    return withRetry(() => setupCommandsOnce(bot));
}