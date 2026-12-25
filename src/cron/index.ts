import { Bot, GrammyError } from "grammy";
import * as cron from "node-cron";
import { env } from "../config/env";
import { broadcast, markNotified, BroadcastResult } from "../services/broadcastService";
import { apodTextFor, getApod } from "../services/apodService";
import { moonReport } from "../services/moonService";
import { meteorReminder, meteorReport } from "../services/meteorService";
import { getUserLang } from "../services/userService";
import { LANGS, type Lang } from "../config/i18n";

const TIMEZONE = "Asia/Tashkent";

type JobName = "apod" | "meteor" | "moon";
const JOB_NAMES: JobName[] = ["apod", "meteor", "moon"];

async function notifyAdmins(bot: Bot, text: string) {
    for (const id of env.adminIds) {
        try {
            await bot.api.sendMessage(Number(id), text);
        } catch {
            // admin botni bloklagan bo'lishi mumkin
        }
    }
}

// Foydalanuvchi tili (xotirada keshlanadi, bazaga faqat birinchi marta boriladi)
function chatLang(chatId: number | string | bigint): Promise<Lang> {
    return getUserLang(Number(chatId));
}

async function apodJob(bot: Bot, onlyChatId?: number): Promise<BroadcastResult | null> {
    const apod = await getApod();

    // Bir kunning rasmi ikki marta yuborilmasin
    if (!onlyChatId && !(await markNotified("apod", apod.date))) {
        console.log("APOD bugun allaqachon yuborilgan");
        return null;
    }

    // Har til uchun matn bir marta tayyorlanadi (ruscha tarjima ham bir marta, keshlanadi)
    const credit = apod.copyright ? `\n\n© ${apod.copyright}` : "";
    const entries = await Promise.all(
        LANGS.map(async (lang) => {
            const { title, text } = await apodTextFor(apod, lang);
            return [
                lang,
                { head: `🌌 ${title}\n📅 ${apod.date}`, body: text.slice(0, 3900) + credit },
            ] as const;
        }),
    );
    const texts = Object.fromEntries(entries) as Record<Lang, { head: string; body: string }>;

    // Birinchi yuborishda Telegram file_id beradi, qolganlarga shuni ishlatamiz (tezroq)
    let fileId: string | undefined;

    return broadcast(
        "apod",
        async (chatId) => {
            const { head, body } = texts[await chatLang(chatId)];

            if (apod.mediaType === "image") {
                try {
                    const msg = await bot.api.sendPhoto(chatId, fileId ?? apod.url, { caption: head });
                    if (!fileId) fileId = msg.photo.at(-1)?.file_id;
                } catch (err) {
                    if (err instanceof GrammyError && (err.error_code === 403 || err.error_code === 429)) {
                        throw err;
                    }
                    await bot.api.sendMessage(chatId, `${head}\n${apod.hdUrl ?? apod.url}`);
                }
            } else {
                await bot.api.sendMessage(chatId, `${head}\n${apod.url}`);
            }
            await bot.api.sendMessage(chatId, body);
        },
        onlyChatId,
    );
}

async function meteorJob(bot: Bot, onlyChatId?: number): Promise<BroadcastResult | null> {
    // Test rejimida eslatma bo'lmasa ham to'liq taqvimni yuboramiz
    if (onlyChatId) {
        const reminder = meteorReminder();
        return broadcast(
            "meteor",
            async (id) => {
                const lang = await chatLang(id);
                await bot.api.sendMessage(id, reminder?.texts[lang] ?? meteorReport(lang));
            },
            onlyChatId,
        );
    }

    const reminder = meteorReminder();
    if (!reminder) return null; // bugun eslatma kerak emas
    if (!(await markNotified("meteor", reminder.key))) return null;

    return broadcast("meteor", async (id) => {
        await bot.api.sendMessage(id, reminder.texts[await chatLang(id)]);
    });
}

const MOON_TITLE: Record<Lang, string> = {
    uz: "🌙 Haftalik Oy xabari",
    ru: "🌙 Лунный дайджест недели",
    en: "🌙 Weekly Moon update",
};

async function moonJob(bot: Bot, onlyChatId?: number): Promise<BroadcastResult | null> {
    const texts = Object.fromEntries(
        LANGS.map((lang) => [lang, `${MOON_TITLE[lang]}\n\n${moonReport(lang)}`]),
    ) as Record<Lang, string>;

    return broadcast(
        "moon",
        async (id) => {
            await bot.api.sendMessage(id, texts[await chatLang(id)]);
        },
        onlyChatId,
    );
}

// Ishni ishga tushiradi va natijani matn ko'rinishida qaytaradi
export async function runJob(bot: Bot, name: JobName, onlyChatId?: number): Promise<string> {
    try {
        const jobs = { apod: apodJob, meteor: meteorJob, moon: moonJob };
        const r = await jobs[name](bot, onlyChatId);

        if (!r) return `${name}: yuboriladigan narsa yo'q (yoki allaqachon yuborilgan)`;

        const summary = `📊 ${name}: yuborildi ${r.sent}/${r.total}, bloklagan ${r.blocked}, xato ${r.failed}`;
        if (!onlyChatId) await notifyAdmins(bot, summary);
        return summary;
    } catch (err) {
        const msg = `⚠️ ${name} ishlamadi: ${(err as Error).message}`;
        console.error(msg);
        if (!onlyChatId) await notifyAdmins(bot, msg);
        return msg;
    }
}

export function setupJobs(bot: Bot) {
    // Faqat adminlar uchun: /run apod | /run apod me
    bot.command("run", async (ctx) => {
        console.log("🛠 /run keldi:", ctx.from?.id, "adminlar:", env.adminIds);
        if (!ctx.from || !env.adminIds.includes(BigInt(ctx.from.id))) return;

        const [name, mode] = ctx.match.toString().trim().split(/\s+/);
        if (!JOB_NAMES.includes(name as JobName)) {
            return ctx.reply(
                `Ishlatish: /run <${JOB_NAMES.join("|")}> [me]\n` +
                    "me qo'shsangiz, faqat o'zingizga yuboriladi (test).",
            );
        }

        const onlyMe = mode === "me" ? ctx.from.id : undefined;
        await ctx.reply(onlyMe ? "Faqat sizga yuborilmoqda..." : "Hamma obunachilarga yuborilmoqda...");
        const result = await runJob(bot, name as JobName, onlyMe);
        await ctx.reply(result);
    });

    // Har kuni 09:00 (Toshkent): APOD, so'ng meteor eslatmasi
    cron.schedule(
        "0 9 * * *",
        async () => {
            await runJob(bot, "apod");
            await runJob(bot, "meteor");
        },
        { timezone: TIMEZONE },
    );

    // Har dushanba 09:00: haftalik Oy xabari
    cron.schedule("0 9 * * 1", () => void runJob(bot, "moon"), { timezone: TIMEZONE });

    console.log("⏰ Kunlik xabarlar rejalashtirildi (09:00 Toshkent)");
}