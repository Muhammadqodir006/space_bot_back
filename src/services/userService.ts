import { prisma } from "../db/prisma";
import { env } from "../config/env";
import { detectLang, type Lang } from "../config/i18n";

interface TgUser {
    id: number;
    first_name?: string;
    username?: string;
    language_code?: string;
}

// Har xabarda bazaga bormaslik uchun xotirada saqlanadi
const langCache = new Map<number, Lang>();

function isLang(v: string): v is Lang {
    return v === "uz" || v === "ru" || v === "en";
}

export async function upsertTelegramUser(from: TgUser) {
    const telegramId = BigInt(from.id);
    const existing = await prisma.user.findUnique({ where: { telegramId } });

    if (existing) {
        // language ga tegmaymiz: foydalanuvchi o'zi tanlagan til saqlanadi
        const user = await prisma.user.update({
            where: { telegramId },
            data: {
                firstName: from.first_name,
                username: from.username,
                languageCode: from.language_code,
                lastActiveAt: new Date(),
                isBlocked: false,
            },
        });
        return { user, isNew: false };
    }

    const language = detectLang(from.language_code);
    const user = await prisma.user.create({
        data: {
            telegramId,
            firstName: from.first_name,
            username: from.username,
            languageCode: from.language_code,
            language,
            isAdmin: env.adminIds.includes(telegramId),
        },
    });
    langCache.set(from.id, language);
    return { user, isNew: true };
}

export async function getUserLang(telegramId: number, fallbackCode?: string): Promise<Lang> {
    const cached = langCache.get(telegramId);
    if (cached) return cached;

    const user = await prisma.user.findUnique({
        where: { telegramId: BigInt(telegramId) },
        select: { language: true },
    });
    const lang: Lang = user && isLang(user.language) ? user.language : detectLang(fallbackCode);

    if (user) {
        if (langCache.size > 20000) langCache.clear();
        langCache.set(telegramId, lang);
    }
    return lang;
}

export async function setUserLang(telegramId: number, lang: Lang) {
    await prisma.user.updateMany({
        where: { telegramId: BigInt(telegramId) },
        data: { language: lang },
    });
    langCache.set(telegramId, lang);
}

export async function touchUser(telegramId: number) {
    await prisma.user.updateMany({
        where: { telegramId: BigInt(telegramId) },
        data: { lastActiveAt: new Date() },
    });
}

export async function setBlocked(telegramId: number, isBlocked: boolean) {
    await prisma.user.updateMany({
        where: { telegramId: BigInt(telegramId) },
        data: { isBlocked },
    });
}