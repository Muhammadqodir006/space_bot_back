import type { Bot } from "grammy";
import { env } from "../config/env";
import { describe } from "node:test";

const BASE_COMMANDS = [
    { command: "start", description: "Botni boshlash" },
    { command: "apod", description: "Bugungi kosmik rasm" },
    { command: "search", description: "Kosmik arxivdan rasm qidirish" },
    { command: "discover", description: "Kosmik obyektlarni kashf qilish"},
    { command: "moon", description: "Oy fazasi va chiqish/botish vaqti" },
    { command: "meteor", description: "Meteor yomg'irlari taqvimi" },
    { command: "settings", description: "Xabar mavzularini tanlash" },
    { command: "feedback", description: "Fikr bildirish"},
    { command: "help", description: "Yordam" },
];

async function setupCommandsOnce(bot: Bot) {
    // Hamma uchun umumiy ro'yxat
    await bot.api.setMyCommands(BASE_COMMANDS);

    // Adminlarga qo'shimcha /run buyrug'i ko'rinadi
    for (const id of env.adminIds) {
        try {
            await bot.api.setMyCommands(
                [...BASE_COMMANDS, { command: "run", description: "Admin: xabarlarni qo'lda yuborish" },
                    {command: "usage", description: "Admin: foydalanish statistikasi"},
                    { command: "feedbacks", description: "Admin: oxirgi fikrlar"},
                ],
                { scope: { type: "chat", chat_id: Number(id) } },
            );
        } catch (err) {
            console.warn("Admin buyruqlari o'rnatilmadi:", (err as Error).message);
        }
    }

    // Bot profilida ko'rinadigan matnlar (/start bosishdan oldin)
    await bot.api.setMyShortDescription(
        "Har kuni kosmosdan qiziqarli ma'lumotlar o'zbek tilida: NASA rasmlari, Oy, meteorlar.",
    );
    await bot.api.setMyDescription(
        "🚀 Kosmos haqida har kuni o'zbek tilida:\n\n" +
            "🌌 NASA arxividan rasmlar qidirish\n" +
            "🌙 Oy fazasi va chiqish/botish vaqti\n" +
            "🌠 Meteor yomg'irlari taqvimi va eslatmalar\n\n" +
            "Boshlash uchun /start ni bosing.",
    );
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