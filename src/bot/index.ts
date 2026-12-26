import { Bot, Context, InlineKeyboard, InputFile, Keyboard } from "grammy";
import { env } from "../config/env";
import { prisma } from "../db/prisma";
import { TOPICS, isTopic } from "../config/topics";
import {
    ALL_MENU_TEXTS,
    LANGS,
    LANG_NAMES,
    menuKeyOf,
    menuLabel,
    menuLabels,
    t,
    topicLabel,
    type Lang,
    type MenuKey,
} from "../config/i18n";
import { getUserLang, setBlocked, setUserLang, touchUser, upsertTelegramUser } from "../services/userService";
import { getUserTopics, subscribe, toggleTopic } from "../services/subscriptionService";
import { apodTextFor, getApod } from "../services/apodService";
import { searchByUzbekQuery, searchImages } from "../services/imageLibraryService";
import { moonReport } from "../services/moonService";
import { meteorReport } from "../services/meteorService";
import { logUsage } from "../services/usageService";
import {
    DISCOVER_CATEGORIES,
    describeItem,
    isDiscoveryKey,
    markSeen,
    pickCandidates,
    type DiscoveryKey,
} from "../services/discoverService";
import { skyReport } from "../services/astroService";

// ---------- Til ----------
function langOf(ctx: Context): Promise<Lang> {
    if (!ctx.from) return Promise.resolve("uz");
    return getUserLang(ctx.from.id, ctx.from.language_code);
}

function langKeyboard() {
    const kb = new InlineKeyboard();
    for (const l of LANGS) kb.text(LANG_NAMES[l], `lang:${l}`).row();
    return kb;
}

async function sendLangMenu(ctx: Context) {
    await ctx.reply("🌐 Tilni tanlang / Выберите язык / Choose a language:", {
        reply_markup: langKeyboard(),
    });
}

// ---------- Asosiy menyu ----------
function mainMenu(lang: Lang) {
    const m = (k: MenuKey) => menuLabel(lang, k);
    return new Keyboard()
        .text(m("oy")).text(m("meteor")).row()
        .text(m("discover")).text(m("search")).row()
        .text(m("apod")).text(m("settings")).row()
        .text(m("sky")).text(m("feedback"))
        .resized();
}

// ---------- Yordamchilar ----------
async function settingsKeyboard(userId: number, lang: Lang) {
    const active = new Set(await getUserTopics(userId));
    const kb = new InlineKeyboard();
    for (const tp of TOPICS) {
        kb.text(
            `${active.has(tp.key) ? "✅" : "⬜️"} ${topicLabel(lang, tp.key, tp.label)}`,
            `toggle:${tp.key}`,
        ).row();
    }
    kb.text("🌐 Til / Язык / Language", "lang_menu");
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
    const text = ctx.message?.text;
    if (text) {
        if (text.startsWith("/")) return "/" + text.slice(1).split(/[\s@]/)[0].toLowerCase();
        const menu = menuKeyOf(text);
        if (menu) return `menu:${menu}`;
        return null; // oddiy matn yozilmaydi
    }
    const cb = ctx.callbackQuery?.data;
    if (cb) return `cb:${cb.split(":")[0]}`;
    return null;
}

// ---------- Holatlar ----------
const progress = new Map<string, number>(); // qidiruv: user|so'rov -> oxirgi element raqami
const lastQuery = new Map<number, string>(); // "Keyingisi" tugmasi uchun
const awaitingSearch = new Set<number>(); // "/search" dan keyin matn kutilmoqda
const awaitingFeedback = new Set<number>(); // "/feedback" dan keyin matn kutilmoqda

// ---------- Qidiruv ----------
async function runSearch(ctx: Context, q: string) {
    if (!ctx.from) return;
    const lang = await langOf(ctx);
    try {
        await ctx.replyWithChatAction("upload_photo");

        const key = `${ctx.from.id}|${q.toLowerCase()}`;
        let page = progress.get(key) ?? 0;
        let wrapped = false;

        // Ochilmagan rasmni o'tkazib yuborish uchun bir necha marta urinamiz
        for (let attempt = 0; attempt < 5; attempt++) {
            page++;
            const { items } = await searchByUzbekQuery(q, page, 1);
            const item = items[0];

            if (!item) {
                if (page === 1 || wrapped) {
                    await ctx.reply(t(lang, "search_none", { q }));
                    return;
                }
                // Hammasi ko'rib bo'lingan: boshidan boshlaymiz
                wrapped = true;
                page = 0;
                await ctx.reply(t(lang, "search_wrapped"));
                continue;
            }

            if (progress.size > 5000) progress.clear(); // xotira to'lib ketmasin
            progress.set(key, page);

            const file = await downloadImage([item.mediumUrl, item.thumbUrl]);
            if (!file) continue; // rasm ochilmasa, keyingisiga o'tamiz

            const { title, body } = await describeItem(item, lang);
            const caption = `🔍 ${title}${body ? `\n\n${body}` : ""}`.slice(0, 1000);

            lastQuery.set(ctx.from.id, q);
            await ctx.replyWithPhoto(file, {
                caption,
                reply_markup: new InlineKeyboard().text(t(lang, "search_next"), "more"),
            });
            return;
        }

        await ctx.reply(t(lang, "search_img_failed"));
    } catch (err) {
        console.error("Qidiruv xatosi: ", err);
        await ctx.reply(t(lang, "search_error"));
    }
}

async function startSearch(ctx: Context) {
    if (ctx.from) awaitingSearch.add(ctx.from.id);
    await ctx.reply(t(await langOf(ctx), "search_ask"));
}

// ---------- APOD ----------
async function sendApod(ctx: Context, date?: string) {
    const lang = await langOf(ctx);
    try {
        await ctx.replyWithChatAction("upload_photo");
        const apod = await getApod(date);
        const { title, text } = await apodTextFor(apod, lang);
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
                    `🌌 ${pick.title.slice(0, 200)}${t(lang, "apod_fallback_note")}`,
                );
                if (ok) return;
            }
        } catch (fallbackErr) {
            console.error("Zaxira ham ishlamadi:", fallbackErr);
        }

        await ctx.reply(t(lang, "apod_failed"));
    }
}

// ---------- Kashf qilish ----------
function discoverKeyboard(lang: Lang) {
    const kb = new InlineKeyboard();
    DISCOVER_CATEGORIES.forEach((c, i) => {
        kb.text(c.label[lang], `disc:${c.key}`);
        if (i % 2 === 1) kb.row();
    });
    return kb;
}

async function sendDiscoverMenu(ctx: Context) {
    const lang = await langOf(ctx);
    await ctx.reply(t(lang, "disc_ask"), { reply_markup: discoverKeyboard(lang) });
}

async function sendDiscover(ctx: Context, key: DiscoveryKey) {
    if (!ctx.from) return;
    const lang = await langOf(ctx);
    try {
        await ctx.replyWithChatAction("upload_photo");

        const candidates = await pickCandidates(ctx.from.id, key, 4);
        for (const item of candidates) {
            const file = await downloadImage([item.mediumUrl, item.thumbUrl]);
            if (!file) continue;

            const { title, body } = await describeItem(item, lang);
            const caption = `🔭 ${title}${body ? `\n\n${body}` : ""}`.slice(0, 1000);

            await ctx.replyWithPhoto(file, {
                caption,
                reply_markup: new InlineKeyboard()
                    .text(t(lang, "disc_next"), `disc:${key}`)
                    .row()
                    .text(t(lang, "disc_back"), "disc_menu"),
            });
            markSeen(ctx.from.id, key, item.id);
            return;
        }

        await ctx.reply(t(lang, "disc_none"), { reply_markup: discoverKeyboard(lang) });
    } catch (err) {
        console.error("Kashf xatosi: ", err);
        await ctx.reply(t(lang, "disc_error"));
    }
}

// ---------- Sozlamalar ----------
async function sendSettings(ctx: Context) {
    if (!ctx.from) return;
    const lang = await langOf(ctx);
    const { user } = await upsertTelegramUser(ctx.from);
    await ctx.reply(t(lang, "settings_text"), { reply_markup: await settingsKeyboard(user.id, lang) });
}

// ---------- Fikr bildirish ----------
async function startFeedback(ctx: Context) {
    if (ctx.from) awaitingFeedback.add(ctx.from.id);
    await ctx.reply(t(await langOf(ctx), "fb_ask"));
}

async function saveFeedback(ctx: Context, text: string) {
    if (!ctx.from) return;
    const lang = await langOf(ctx);
    await prisma.feedback.create({
        data: {
            telegramId: BigInt(ctx.from.id),
            username: ctx.from.username,
            firstName: ctx.from.first_name,
            text: text.slice(0, 2000),
        },
    });
    await ctx.reply(t(lang, "fb_thanks"), { reply_markup: mainMenu(lang) });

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
            const text = ctx.message?.text;
            if (text && (text.startsWith("/") || ALL_MENU_TEXTS.has(text))) {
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

        const lang = await langOf(ctx);
        await ctx.reply(t(lang, "start", { name: ctx.from.first_name ?? "👋" }), {
            reply_markup: mainMenu(lang),
        });

        // Yangi foydalanuvchiga darhol til tanlash imkoni
        if (isNew) await sendLangMenu(ctx);
    });

    // ----- Til -----
    bot.command(["lang", "til"], sendLangMenu);
    bot.callbackQuery("lang_menu", async (ctx) => {
        await ctx.answerCallbackQuery();
        await sendLangMenu(ctx);
    });
    bot.callbackQuery(/^lang:(uz|ru|en)$/, async (ctx) => {
        const lang = ctx.match[1] as Lang;
        await upsertTelegramUser(ctx.from); // foydalanuvchi bazada bo'lishi uchun
        await setUserLang(ctx.from.id, lang);
        await ctx.answerCallbackQuery();

        try {
            await ctx.editMessageReplyMarkup();
        } catch {
            // xabar allaqachon o'zgargan bo'lishi mumkin
        }
        // Yangi til menyusi eski klaviaturani almashtiradi
        await ctx.reply(t(lang, "lang_changed"), { reply_markup: mainMenu(lang) });
    });

    bot.command("settings", sendSettings);
    bot.hears(menuLabels("settings"), sendSettings);

    bot.callbackQuery(/^toggle:(.+)$/, async (ctx) => {
        const lang = await langOf(ctx);
        const topic = ctx.match[1];
        if (!isTopic(topic)) {
            return ctx.answerCallbackQuery({ text: t(lang, "unknown_topic") });
        }

        const { user } = await upsertTelegramUser(ctx.from);
        const enabled = await toggleTopic(user.id, topic);

        await ctx.answerCallbackQuery({ text: enabled ? t(lang, "toggled_on") : t(lang, "toggled_off") });
        await ctx.editMessageReplyMarkup({ reply_markup: await settingsKeyboard(user.id, lang) });
    });

    // /apod            -> bugungi rasm
    // /apod 2024-05-12 -> o'sha sanadagi rasm
    bot.command("apod", async (ctx) => {
        const lang = await langOf(ctx);
        const arg = ctx.match?.toString().trim();
        let date: string | undefined;

        if (arg) {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(arg)) {
                await ctx.reply(t(lang, "apod_bad_date"));
                return;
            }
            if (arg < "1995-06-16") {
                await ctx.reply(t(lang, "apod_too_old"));
                return;
            }
            date = arg;
        }
        await sendApod(ctx, date);
    });
    bot.hears(menuLabels("apod"), (ctx) => sendApod(ctx));

    // /search qora tuynuk
    bot.command("search", async (ctx) => {
        const q = ctx.match?.toString().trim();
        if (!q) return startSearch(ctx);

        if (ctx.from) awaitingSearch.delete(ctx.from.id);
        await runSearch(ctx, q);
    });
    bot.hears(menuLabels("search"), startSearch);

    // "Keyingisi" tugmasi: qidiruvning keyingi natijasi
    bot.callbackQuery("more", async (ctx) => {
        await ctx.answerCallbackQuery();

        const q = lastQuery.get(ctx.from.id);
        if (!q) {
            return ctx.reply(t(await langOf(ctx), "search_expired"));
        }

        // Eski tugmani olib tashlaymiz (ikki marta bosilmasin)
        try {
            await ctx.editMessageReplyMarkup();
        } catch {
            // xabar allaqachon o'zgargan bo'lsa, e'tibor bermaymiz
        }

        await runSearch(ctx, q);
    });

        // Oy va meteor hisobotlari endi foydalanuvchi tilida
    bot.command("moon", async (ctx) => ctx.reply(moonReport(await langOf(ctx))));
    bot.hears(menuLabels("oy"), async (ctx) => ctx.reply(moonReport(await langOf(ctx))));

    bot.command("meteor", async (ctx) => ctx.reply(meteorReport(await langOf(ctx))));
    bot.hears(menuLabels("meteor"), async (ctx) => ctx.reply(meteorReport(await langOf(ctx))));

    bot.command("sky", async (ctx) => ctx.reply(skyReport(await langOf(ctx))));
    bot.hears(menuLabels("sky"), async (ctx) => ctx.reply(skyReport(await langOf(ctx))));

    // Kashf qilish
    bot.command(["discover", "kashf"], sendDiscoverMenu);
    bot.hears(menuLabels("discover"), sendDiscoverMenu);

    bot.callbackQuery("disc_menu", async (ctx) => {
        await ctx.answerCallbackQuery();
        await sendDiscoverMenu(ctx);
    });

    bot.callbackQuery(/^disc:(.+)$/, async (ctx) => {
        const key = ctx.match[1];
        if (!isDiscoveryKey(key)) {
            console.warn("Noma'lum kashf kategoriyasi:", key);
            return ctx.answerCallbackQuery({ text: t(await langOf(ctx), "disc_unknown") });
        }
        await ctx.answerCallbackQuery();

        // Eski rasmdagi tugmalarni olib tashlaymiz (ikki marta bosilmasin)
        try {
            await ctx.editMessageReplyMarkup();
        } catch {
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
    bot.hears(menuLabels("feedback"), startFeedback);

    bot.command("help", async (ctx) => {
        const lang = await langOf(ctx);
        await ctx.reply(t(lang, "help"), { reply_markup: mainMenu(lang) });
    });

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
    bot.on("message:text", async (ctx) => {
        const lang = await langOf(ctx);
        await ctx.reply(t(lang, "fallback"), { reply_markup: mainMenu(lang) });
    });
}