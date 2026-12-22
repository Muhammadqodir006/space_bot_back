import { Bot, Context, InlineKeyboard, InputFile, Keyboard } from "grammy";
import { env } from "../config/env";
import { prisma } from "../db/prisma";
import { TOPICS, isTopic } from "../config/topics";
import { setBlocked, touchUser, upsertTelegramUser } from "../services/userService";
import { getUserTopics, subscribe, toggleTopic } from "../services/subscriptionService";
import { getApod } from "../services/apodService";
import { searchByUzbekQuery, searchImages } from "../services/imageLibraryService";
import { moonReport } from "../services/moonService";
import { meteorReport } from "../services/meteorService";
import { logUsage } from "../services/usageService";
import {
    DISCOVER_CATEGORIES,
    describeUz,
    isDiscoveryKey,
    markSeen,
    pickCandidates,
    type DiscoveryKey
} from "../services/discoverService";

// ---------- Asosiy menyu ----------
const MENU = {
    oy: "🌙 Oy",
    meteor: "🌠 Meteor",
    discover: "🔭 Kashf qilish",
    search: "🔍 Qidiruv",
    apod: "🌌 Kunlik rasm",
    settings: "⚙️ Sozlamalar",
    feedback: "💬 Fikr bildirish",
} as const;

const MENU_TEXTS = new Set<string>(Object.values(MENU));

const mainMenu = new Keyboard()
    .text(MENU.oy).text(MENU.meteor).row()
    .text(MENU.discover).text(MENU.search).row()
    .text(MENU.apod).text(MENU.settings).row()
    .text(MENU.feedback)
    .resized();

// ---------- Yordamchilar ----------
async function settingsKeyboard(userId: number) {
    const active = new Set(await getUserTopics(userId));
    const kb = new InlineKeyboard();
    for (const t of TOPICS) {
        kb.text(`${active.has(t.key) ? "✅" : "⬜️"} ${t.label}`, `toggle:${t.key}`).row();
    }
    return kb;
}

// Rasmni avval URL bilan, bo'lmasa o'zimiz yuklab olib yuboradi
async function sendPhotoSafe(ctx: Context, urls: string[], caption: string): Promise<boolean> {
    for (const u of urls) {
        try {
            await ctx.replyWithPhoto(u, { caption });
            return true;
        } catch {
            try {
                const res = await fetch(u, { signal: AbortSignal.timeout(15000) });
                if (!res.ok) continue;
                const buf = Buffer.from(await res.arrayBuffer());
                await ctx.replyWithPhoto(new InputFile(buf, "space.jpg"), { caption });
                return true;
            } catch (err) {
                console.warn("Rasm yuborilmadi:", u, (err as Error).message);
            }
        }
    }
    return false;
}

// Birinchi ochiladigan manzildan rasmni yuklab oladi
async function downloadImage(urls: string[]): Promise<InputFile | null> {
    for (const u of urls) {
        try {
            const res = await fetch(u, { signal: AbortSignal.timeout(15000) });
            if (!res.ok) continue;
            const buf = Buffer.from(await res.arrayBuffer());
            return new InputFile(buf, "space.jpg");
        } catch {
            // keyingi manzilga o'tamiz
        }
    }
    return null;
}

function isAdmin(ctx: Context): boolean {
    return !!ctx.from && env.adminIds.includes(BigInt(ctx.from.id));
}

// Foydalanish jurnali uchun harakat nomini aniqlaydi
function detectAction(ctx: Context): string | null {
    const t = ctx.message?.text;
    if (t) {
        if (t.startsWith("/")) return "/" + t.slice(1).split(/[\s@]/)[0].toLowerCase();
        const menu = Object.entries(MENU).find(([, label]) => label === t);
        if (menu) return `menu:${menu[0]}`;
        return null; // oddiy matn yozilmaydi
    }
    const cb = ctx.callbackQuery?.data;
    if (cb) return `cb:${cb.split(":")[0]}`;
    return null;
}

// ---------- Holatlar ----------
const progress = new Map<string, number>(); // qidiruv: user|so'rov -> oxirgi sahifa
const lastQuery = new Map<number, string>(); // "Yana" tugmasi uchun
const awaitingSearch = new Set<number>(); // "/search" dan keyin matn kutilmoqda
const awaitingFeedback = new Set<number>(); // "/feedback" dan keyin matn kutilmoqda

// ---------- Qidiruv ----------
async function runSearch(ctx: Context, q: string) {
    try {
        await ctx.replyWithChatAction("upload_photo");

        const key = `${ctx.from?.id ?? 0}|${q.toLowerCase()}`;
        let page = (progress.get(key) ?? 0) + 1;
        let { items } = await searchByUzbekQuery(q, page, 5);

        // Hammasi ko'rib bo'lingan bo'lsa, boshidan boshlaymiz
        if (items.length === 0 && page > 1) {
            await ctx.reply("Bu so'rov bo'yicha hammasini ko'rib chiqdingiz, boshidan boshlaymiz 🔄");
            page = 1;
            ({ items } = await searchByUzbekQuery(q, page, 5));
        }

        if (items.length === 0) {
            await ctx.reply(`"${q}" bo'yicha hech narsa topilmadi. Boshqa so'z bilan urinib ko'ring!`);
            return;
        }

        if (progress.size > 5000) progress.clear(); // xotira to'lib ketmasin
        progress.set(key, page);

        // Rasmlarni parallel yuklab olamiz, ochilmaganlarini tashlaymiz
        const downloaded = await Promise.all(
            items.map(async (i) => ({
                item: i,
                file: await downloadImage([i.mediumUrl, i.thumbUrl]),
            })),
        );
        const ready = downloaded.filter((d) => d.file !== null);

        if (ready.length === 0) {
            await ctx.reply(items.map((i) => `${i.title}\n${i.thumbUrl}`).join("\n\n"));
        } else if (ready.length === 1) {
            await ctx.replyWithPhoto(ready[0].file!, {
                caption: ready[0].item.title.slice(0, 200),
            });
        } else {
            await ctx.replyWithMediaGroup(
                ready.map(({ item, file }) => ({
                    type: "photo" as const,
                    media: file!,
                    caption: item.title.slice(0, 200),
                })),
            );
        }

        // To'liq sahifa kelgan bo'lsa, davomi bo'lishi mumkin
        if (items.length === 5 && ctx.from) {
            lastQuery.set(ctx.from.id, q);
            await ctx.reply("Yana ko'rasizmi?", {
                reply_markup: new InlineKeyboard().text("➡️ Yana 5 ta", "more"),
            });
        }
    } catch (err) {
        console.error("Qidiruv xatosi: ", err);
        await ctx.reply("Qidirib bo'lmadi, birozdan keyin qayta urinib ko'ring.");
    }
}

async function startSearch(ctx: Context) {
    if (ctx.from) awaitingSearch.add(ctx.from.id);
    await ctx.reply("Nimani qidiramiz? So'zni yozing, masalan: qora tuynuk");
}

// ---------- APOD ----------
async function sendApod(ctx: Context, date?: string) {
    try {
        await ctx.replyWithChatAction("upload_photo");
        const apod = await getApod(date);

        const title = apod.titleUz ?? apod.titleEn;
        const text = apod.explanationUz ?? apod.explanationEn;
        const head = `🌌 ${title}\n📅 ${apod.date}`;

        if (apod.mediaType === "image") {
            const ok = await sendPhotoSafe(ctx, [apod.url, apod.hdUrl ?? apod.url], head);
            if (!ok) await ctx.reply(`${head}\n${apod.hdUrl ?? apod.url}`);
        } else {
            await ctx.reply(`${head}\n${apod.url}`);
        }

        const credit = apod.copyright ? `\n\n© ${apod.copyright}` : "";
        await ctx.reply(text.slice(0, 3900) + credit);
    } catch (err) {
        console.error("APOD xatosi:", err);

        // Zaxira: NASA arxividan tasodifiy rasm
        try {
            const topics = ["galaxy", "nebula", "moon", "mars", "saturn", "supernova"];
            const topic = topics[Math.floor(Math.random() * topics.length)];
            const items = await searchImages(topic, 1, 20);

            const pick = items[Math.floor(Math.random() * items.length)];
            if (pick) {
                const ok = await sendPhotoSafe(
                    ctx,
                    [pick.mediumUrl, pick.thumbUrl],
                    `🌌 ${pick.title.slice(0, 200)}\n\nNASA'ning kunlik rasmi hozir vaqtincha ishlamayapti, shuning uchun arxivdan rasm yubordim.`,
                );
                if (ok) return;
            }
        } catch (fallbackErr) {
            console.error("Zaxira ham ishlamadi:", fallbackErr);
        }

        await ctx.reply("Hozir rasmni olib bo'lmadi, birozdan keyin qayta urinib ko'ring.");
    }
}

function discoverKeyboard() {
    const kb = new InlineKeyboard();
    DISCOVER_CATEGORIES.forEach((c, i) => {
        kb.text(c.label, `disc:${c.key}`);
        if (i % 2 === 1) kb.row();
    });
    return kb;
}

async function sendDiscoverMenu(ctx: Context) {
    await ctx.reply(
        "🔭 Nimani ko'rishni xohlaysiz?\nBirini tanlang, men rasm va qisqa tushuntirish yuboraman:",
        { reply_markup: discoverKeyboard()},
    )
}

async function sendDiscover(ctx: Context, key: DiscoveryKey) {
    if (!ctx.from) return;
    try {
        await ctx.replyWithChatAction("upload_photo");

        const candidates = await pickCandidates(ctx.from.id, key, 4);
        for (const item of candidates) {
            const file = await downloadImage([item.mediumUrl, item.thumbUrl]);
            if (!file) continue;

            const {title, body} = await describeUz(item);
            const caption = `🔭 ${title}${body ? `\n\n${body}` : ""}`.slice(0, 1000);

            await ctx.replyWithPhoto(file, {
                caption,
                reply_markup: new InlineKeyboard()
                    .text("➡️ Keyingisi", `disc:${key}`)
                    .row()
                    .text("🔙 Kategoriyalar", "disc_menu"),
            });
            markSeen(ctx.from.id, key, item.id);
            return;
        }

        await ctx.reply("Hozir rasm topilmadi, boshqa kategoriyani sinab ko'ring", {
            reply_markup: discoverKeyboard(),
        });
    }catch (err) {
        console.error("Kashf xatosi: ", err);
        await ctx.reply("Hozir olib bo'lmadi, birozdan so'ng urinib ko'ring");
    }
}

// ---------- Sozlamalar ----------
const SETTINGS_TEXT = "Qaysi mavzulardan xabar olishni xohlaysiz?\nBosib yoqing yoki o'chiring:";

async function sendSettings(ctx: Context) {
    if (!ctx.from) return;
    const { user } = await upsertTelegramUser(ctx.from);
    await ctx.reply(SETTINGS_TEXT, { reply_markup: await settingsKeyboard(user.id) });
}

// ---------- Fikr bildirish ----------
async function startFeedback(ctx: Context) {
    if (ctx.from) awaitingFeedback.add(ctx.from.id);
    await ctx.reply(
        "💬 Fikringizni yozing: nima yoqdi, nima tushunarsiz bo'ldi yoki nima yetishmaydi. " +
            "Men uni to'g'ridan-to'g'ri muallifga yetkazaman.",
    );
}

async function saveFeedback(ctx: Context, text: string) {
    if (!ctx.from) return;
    await prisma.feedback.create({
        data: {
            telegramId: BigInt(ctx.from.id),
            username: ctx.from.username,
            firstName: ctx.from.first_name,
            text: text.slice(0, 2000),
        },
    });
    await ctx.reply("Rahmat! Fikringiz qabul qilindi 🙏", { reply_markup: mainMenu });

    // Adminlarga darhol xabar
    const who = `${ctx.from.first_name ?? ""}${ctx.from.username ? ` (@${ctx.from.username})` : ""}`.trim();
    for (const id of env.adminIds) {
        try {
            await ctx.api.sendMessage(Number(id), `💬 Yangi fikr\n${who}:\n\n${text.slice(0, 1500)}`);
        } catch {
            // admin botni bloklagan bo'lishi mumkin
        }
    }
}

// ---------- Bot ----------
export function createBot() {
    if (!env.BOT_TOKEN) {
        throw new Error("BOT_TOKEN .env faylida aniqlanmagan");
    }

    const bot = new Bot(env.BOT_TOKEN);

    // Har xabarda: faollik, foydalanish jurnali, kutish holatlarini tozalash
    bot.use(async (ctx, next) => {
        console.log("📩", ctx.message?.text ?? ctx.callbackQuery?.data ?? "(boshqa update)");

        if (ctx.from && !ctx.from.is_bot) {
            await touchUser(ctx.from.id);

            const action = detectAction(ctx);
            if (action) logUsage(ctx.from.id, action);

            // Buyruq yoki menyu tugmasi bosilsa, oldingi "matn kutilmoqda" bekor
            const t = ctx.message?.text;
            if (t && (t.startsWith("/") || MENU_TEXTS.has(t))) {
                awaitingSearch.delete(ctx.from.id);
                awaitingFeedback.delete(ctx.from.id);
            }
        }
        await next();
    });

    bot.command("start", async (ctx) => {
        if (!ctx.from) return;
        const { user, isNew } = await upsertTelegramUser(ctx.from);

        // Yangi user avtomatik kunlik APOD'ga obuna bo'ladi
        if (isNew) {
            await subscribe(user.id, "apod");
        }

        await ctx.reply(
            `Salom, ${ctx.from.first_name ?? "do'st"}! 🚀\n\n` +
                "Men har kuni kosmosdan qiziqarli yangiliklarni o'zbek tilida yuboraman: " +
                "NASA'ning kunlik rasmi, Oy, meteor yomg'irlari va boshqalar.\n\n" +
                "Pastdagi tugmalardan foydalaning. Qaysi mavzulardan xabar olishni " +
                "⚙️ Sozlamalar orqali tanlang.",
            { reply_markup: mainMenu },
        );
    });

    bot.command("settings", sendSettings);
    bot.hears(MENU.settings, sendSettings);

    bot.callbackQuery(/^toggle:(.+)$/, async (ctx) => {
        const topic = ctx.match[1];
        if (!isTopic(topic)) {
            return ctx.answerCallbackQuery({ text: "Noma'lum mavzu" });
        }

        const { user } = await upsertTelegramUser(ctx.from);
        const enabled = await toggleTopic(user.id, topic);

        await ctx.answerCallbackQuery({ text: enabled ? "Yoqildi ✅" : "O'chirildi" });
        await ctx.editMessageReplyMarkup({ reply_markup: await settingsKeyboard(user.id) });
    });

    // /apod            -> bugungi rasm
    // /apod 2024-05-12 -> o'sha sanadagi rasm
    bot.command("apod", async (ctx) => {
        const arg = ctx.match?.toString().trim();
        let date: string | undefined;

        if (arg) {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(arg)) {
                await ctx.reply("Sanani shunday yozing: /apod 2024-05-12");
                return;
            }
            if (arg < "1995-06-16") {
                await ctx.reply("APOD arxivi 1995-yil 16-iyundan boshlanadi.");
                return;
            }
            date = arg;
        }
        await sendApod(ctx, date);
    });
    bot.hears(MENU.apod, (ctx) => sendApod(ctx));

    // /search qora tuynuk
    bot.command("search", async (ctx) => {
        const q = ctx.match?.toString().trim();
        if (!q) return startSearch(ctx);

        if (ctx.from) awaitingSearch.delete(ctx.from.id);
        await runSearch(ctx, q);
    });
    bot.hears(MENU.search, startSearch);

    // "Yana 5 ta" tugmasi: keyingi sahifa
    bot.callbackQuery("more", async (ctx) => {
        await ctx.answerCallbackQuery();

        const q = lastQuery.get(ctx.from.id);
        if (!q) {
            return ctx.reply("Qidiruv topilmadi, /search bilan qaytadan boshlang.");
        }

        // Eski tugmani olib tashlaymiz (ikki marta bosilmasin)
        try {
            await ctx.editMessageReplyMarkup();
        } catch {
            // xabar allaqachon o'zgargan bo'lsa, e'tibor bermaymiz
        }

        await runSearch(ctx, q);
    });

    bot.command("moon", (ctx) => ctx.reply(moonReport()));
    bot.hears(MENU.oy, (ctx) => ctx.reply(moonReport()));

    bot.command("meteor", (ctx) => ctx.reply(meteorReport()));
    bot.hears(MENU.meteor, (ctx) => ctx.reply(meteorReport()));

    bot.command("discover", sendDiscoverMenu);
    bot.hears(MENU.discover, sendDiscoverMenu);

    bot.callbackQuery("disc_menu", async (ctx) => {
        await ctx.answerCallbackQuery();
        await sendDiscoverMenu(ctx);
    });

    bot.callbackQuery(/^disc:(.+)$/, async (ctx) => {
        const key = ctx.match[1];
        if (!isDiscoveryKey(key)) {
            return ctx.answerCallbackQuery({ text: "Noma'lum kategoriya"});
        }
        await ctx.answerCallbackQuery();

        try {
            await ctx.editMessageReplyMarkup();
        }catch {
            // allaqachon o'zgargan bo'lishi mumkin
        }

        await sendDiscover(ctx, key);
    });

    // /feedback matn   -> darhol saqlanadi
    // /feedback        -> keyingi xabar fikr deb olinadi
    bot.command("feedback", async (ctx) => {
        const text = ctx.match?.toString().trim();
        if (text) {
            await saveFeedback(ctx, text);
        } else {
            await startFeedback(ctx);
        }
    });
    bot.hears(MENU.feedback, startFeedback);

    bot.command("help", (ctx) =>
        ctx.reply(
            "/start - boshlash\n" +
                "/apod - bugungi kosmik rasm\n" +
                "/apod 2024-05-12 - o'sha kundagi rasm\n" +
                "/search qora tuynuk - kosmik arxivdan qidirish\n" +
                "/moon - Oy fazasi va chiqish/botish vaqti\n" +
                "/meteor - meteor yomg'irlari taqvimi\n" +
                "/discover - sayyora, galaktika, yulduzlarni kashf qilish\n" +
                "/settings - obuna mavzularini tanlash\n" +
                "/feedback - fikr bildirish",
            { reply_markup: mainMenu },
        ),
    );

    // ----- Admin: foydalanish statistikasi (oxirgi 7 kun) -----
    bot.command("usage", async (ctx) => {
        if (!isAdmin(ctx)) return ctx.reply("Bu buyruq faqat admin uchun.");

        const since = new Date(Date.now() - 7 * 24 * 3600 * 1000);
        const [rows, users] = await Promise.all([
            prisma.usageLog.groupBy({
                by: ["action"],
                where: { createdAt: { gte: since } },
                _count: { _all: true },
                orderBy: { _count: { action: "desc" } },
            }),
            prisma.usageLog.findMany({
                where: { createdAt: { gte: since } },
                distinct: ["telegramId"],
                select: { telegramId: true },
            }),
        ]);

        const lines = rows.map((r) => `${r.action}: ${r._count._all}`);
        await ctx.reply(
            `📈 Oxirgi 7 kun\nFaol userlar: ${users.length}\n\n` +
                (lines.join("\n") || "Hozircha ma'lumot yo'q"),
        );
    });

    // ----- Admin: oxirgi fikrlar -----
    bot.command("feedbacks", async (ctx) => {
        if (!isAdmin(ctx)) return ctx.reply("Bu buyruq faqat admin uchun.");

        const items = await prisma.feedback.findMany({ orderBy: { createdAt: "desc" }, take: 10 });
        if (items.length === 0) return ctx.reply("Hozircha fikr yo'q.");

        const text = items
            .map(
                (i) =>
                    `${i.createdAt.toISOString().slice(0, 10)} ${i.firstName ?? ""}` +
                    `${i.username ? ` (@${i.username})` : ""}:\n${i.text}`,
            )
            .join("\n\n");
        await ctx.reply(text.slice(0, 3900));
    });

    // "/search" yoki "/feedback" dan keyin kelgan oddiy matn
    bot.on("message:text").filter(
        (ctx) => awaitingFeedback.has(ctx.from.id) || awaitingSearch.has(ctx.from.id),
        async (ctx) => {
            const id = ctx.from.id;
            const text = ctx.message.text.trim();

            if (awaitingFeedback.has(id)) {
                awaitingFeedback.delete(id);
                await saveFeedback(ctx, text);
                return;
            }

            awaitingSearch.delete(id);
            await runSearch(ctx, text);
        },
    );

    // Foydalanuvchi botni bloklasa / qayta yoqsa (bu yerda javob yozilmaydi)
    bot.on("my_chat_member", async (ctx) => {
        if (ctx.chat.type !== "private") return;
        const status = ctx.myChatMember.new_chat_member.status;
        await setBlocked(ctx.from.id, status === "kicked");
    });

    bot.catch((err) => {
        console.error("Bot xatosi: ", err.error);
    });

    return bot;
}

// Tushunarsiz xabarlarga javob. Boshqa barcha handlerlardan KEYIN (ya'ni
// setupJobs dan keyin) ulanadi, aks holda admin /run buyrug'ini ham to'sib qo'yadi.
export function registerFallback(bot: Bot) {
    bot.on("message:text", (ctx) =>
        ctx.reply("Tushunmadim 🤔\nPastdagi tugmalardan foydalaning yoki /help ni bosing.", {
            reply_markup: mainMenu,
        }),
    );
}