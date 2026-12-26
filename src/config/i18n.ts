export type Lang = "uz" | "ru" | "en";
export const LANGS: Lang[] = ["uz", "ru", "en"];

export const LANG_NAMES: Record<Lang, string> = {
    uz: "🇺🇿 O'zbekcha",
    ru: "🇷🇺 Русский",
    en: "🇬🇧 English",
};

// Asosiy auditoriya o'zbek, shuning uchun faqat ruscha Telegram'ga rus tili beriladi.
// Qolganlar /start dan keyin til tanlash tugmalarini ko'radi.
export function detectLang(code?: string | null): Lang {
    return (code ?? "").toLowerCase().startsWith("ru") ? "ru" : "uz";
}

const uz = {
    menu_oy: "🌙 Oy",
    menu_meteor: "🌠 Meteor",
    menu_discover: "🔭 Kashf qilish",
    menu_search: "🔍 Qidiruv",
    menu_apod: "🌌 Kunlik rasm",
    menu_settings: "⚙️ Sozlamalar",
    menu_feedback: "💬 Fikr bildirish",
    menu_sky: "🌃 Tungi osmon",

    start:
        "Salom, {name}! 🚀\n\n" +
        "Men har kuni kosmosdan qiziqarli yangiliklarni o'zbek tilida yuboraman: " +
        "NASA'ning kunlik rasmi, Oy, meteor yomg'irlari va boshqalar.\n\n" +
        "Pastdagi tugmalardan foydalaning. Qaysi mavzulardan xabar olishni " +
        "⚙️ Sozlamalar orqali tanlang.",
    settings_text: "Qaysi mavzulardan xabar olishni xohlaysiz?\nBosib yoqing yoki o'chiring:",
    lang_changed: "Til o'zgartirildi: O'zbekcha ✅",
    toggled_on: "Yoqildi ✅",
    toggled_off: "O'chirildi",
    unknown_topic: "Noma'lum mavzu",

    apod_bad_date: "Sanani shunday yozing: /apod 2024-05-12",
    apod_too_old: "APOD arxivi 1995-yil 16-iyundan boshlanadi.",
    apod_fallback_note:
        "\n\nNASA'ning kunlik rasmi hozir vaqtincha ishlamayapti, shuning uchun arxivdan rasm yubordim.",
    apod_failed: "Hozir rasmni olib bo'lmadi, birozdan keyin qayta urinib ko'ring.",

    search_ask: "Nimani qidiramiz? So'zni yozing, masalan: qora tuynuk",
    search_none: "\"{q}\" bo'yicha hech narsa topilmadi. Boshqa so'z bilan urinib ko'ring!",
    search_wrapped: "Bu so'rov bo'yicha hammasini ko'rib chiqdingiz, boshidan boshlaymiz 🔄",
    search_img_failed: "Hozir rasm ochilmadi, birozdan keyin qayta urinib ko'ring.",
    search_error: "Qidirib bo'lmadi, birozdan keyin qayta urinib ko'ring.",
    search_next: "➡️ Keyingisi",
    search_expired: "Qidiruv topilmadi, /search bilan qaytadan boshlang.",

    disc_ask: "🔭 Nimani ko'rishni xohlaysiz?\nBirini tanlang, men rasm va qisqa tushuntirish yuboraman:",
    disc_next: "➡️ Keyingisi",
    disc_back: "🔙 Kategoriyalar",
    disc_unknown: "Noma'lum kategoriya",
    disc_none: "Hozir rasm topilmadi, boshqa kategoriyani sinab ko'ring.",
    disc_error: "Hozir olib bo'lmadi, birozdan keyin qayta urinib ko'ring.",

    fb_ask:
        "💬 Fikringizni yozing: nima yoqdi, nima tushunarsiz bo'ldi yoki nima yetishmaydi. " +
        "Men uni to'g'ridan-to'g'ri muallifga yetkazaman.",
    fb_thanks: "Rahmat! Fikringiz qabul qilindi 🙏",

    help:
        "/start - boshlash\n" +
        "/apod - bugungi kosmik rasm\n" +
        "/apod 2024-05-12 - o'sha kundagi rasm\n" +
        "/search qora tuynuk - kosmik arxivdan qidirish\n" +
        "/discover - sayyora, galaktika, yulduzlarni kashf qilish\n" +
        "/sky - bu kecha osmonda nima ko'rinadi\n" +
        "/moon - Oy fazasi va chiqish/botish vaqti\n" +
        "/meteor - meteor yomg'irlari taqvimi\n" +
        "/settings - obuna mavzularini tanlash\n" +
        "/lang - tilni o'zgartirish\n" +
        "/feedback - fikr bildirish",
    fallback: "Tushunmadim 🤔\nPastdagi tugmalardan foydalaning yoki /help ni bosing.",
};

export type Key = keyof typeof uz;

const ru: Record<Key, string> = {
    menu_oy: "🌙 Луна",
    menu_meteor: "🌠 Метеоры",
    menu_discover: "🔭 Открывать космос",
    menu_search: "🔍 Поиск",
    menu_apod: "🌌 Снимок дня",
    menu_settings: "⚙️ Настройки",
    menu_feedback: "💬 Отзыв",
    menu_sky: "🌃 Ночное небо",

    start:
        "Привет, {name}! 🚀\n\n" +
        "Каждый день я присылаю интересные новости о космосе: снимок дня от NASA, " +
        "Луну, метеорные потоки и многое другое.\n\n" +
        "Пользуйтесь кнопками внизу. Темы рассылки выбираются в ⚙️ Настройках.",
    settings_text: "О каких темах вы хотите получать сообщения?\nНажмите, чтобы включить или выключить:",
    lang_changed: "Язык изменён: Русский ✅",
    toggled_on: "Включено ✅",
    toggled_off: "Выключено",
    unknown_topic: "Неизвестная тема",

    apod_bad_date: "Напишите дату так: /apod 2024-05-12",
    apod_too_old: "Архив APOD начинается с 16 июня 1995 года.",
    apod_fallback_note:
        "\n\nСнимок дня от NASA сейчас временно недоступен, поэтому я отправил изображение из архива.",
    apod_failed: "Сейчас не удалось получить снимок, попробуйте чуть позже.",

    search_ask: "Что ищем? Напишите слово, например: чёрная дыра",
    search_none: "По запросу «{q}» ничего не найдено. Попробуйте другое слово!",
    search_wrapped: "Вы просмотрели всё по этому запросу, начинаем сначала 🔄",
    search_img_failed: "Сейчас не удалось открыть изображение, попробуйте чуть позже.",
    search_error: "Не удалось выполнить поиск, попробуйте чуть позже.",
    search_next: "➡️ Дальше",
    search_expired: "Поиск не найден, начните заново через /search.",

    disc_ask: "🔭 Что хотите посмотреть?\nВыберите, и я пришлю изображение с кратким описанием:",
    disc_next: "➡️ Дальше",
    disc_back: "🔙 Категории",
    disc_unknown: "Неизвестная категория",
    disc_none: "Сейчас изображение не найдено, попробуйте другую категорию.",
    disc_error: "Сейчас не получилось, попробуйте чуть позже.",

    fb_ask:
        "💬 Напишите свой отзыв: что понравилось, что было непонятно или чего не хватает. " +
        "Я передам его автору.",
    fb_thanks: "Спасибо! Ваш отзыв принят 🙏",

    help:
        "/start - начать\n" +
        "/apod - космический снимок дня\n" +
        "/apod 2024-05-12 - снимок за эту дату\n" +
        "/search чёрная дыра - поиск в архиве\n" +
        "/discover - открывать планеты, галактики, звёзды\n" +
        "/sky - что видно на небе этой ночью\n" +
        "/moon - фаза Луны, восход и заход\n" +
        "/meteor - календарь метеорных потоков\n" +
        "/settings - выбрать темы рассылки\n" +
        "/lang - сменить язык\n" +
        "/feedback - оставить отзыв",
    fallback: "Не понял 🤔\nПользуйтесь кнопками внизу или нажмите /help.",
};

const en: Record<Key, string> = {
    menu_oy: "🌙 Moon",
    menu_meteor: "🌠 Meteors",
    menu_discover: "🔭 Discover",
    menu_search: "🔍 Search",
    menu_apod: "🌌 Picture of the day",
    menu_settings: "⚙️ Settings",
    menu_feedback: "💬 Feedback",
    menu_sky: "🌃 Night sky",

    start:
        "Hi, {name}! 🚀\n\n" +
        "Every day I send interesting space news: NASA's picture of the day, " +
        "the Moon, meteor showers and more.\n\n" +
        "Use the buttons below. Choose which topics to receive in ⚙️ Settings.",
    settings_text: "Which topics do you want to receive?\nTap to turn on or off:",
    lang_changed: "Language changed: English ✅",
    toggled_on: "Enabled ✅",
    toggled_off: "Disabled",
    unknown_topic: "Unknown topic",

    apod_bad_date: "Write the date like this: /apod 2024-05-12",
    apod_too_old: "The APOD archive starts on June 16, 1995.",
    apod_fallback_note:
        "\n\nNASA's picture of the day is temporarily unavailable, so I sent an image from the archive.",
    apod_failed: "Couldn't get the picture right now, please try again later.",

    search_ask: "What shall we look for? Type a word, e.g.: black hole",
    search_none: "Nothing found for \"{q}\". Try another word!",
    search_wrapped: "You've seen everything for this query, starting over 🔄",
    search_img_failed: "Couldn't open the image right now, please try again later.",
    search_error: "Search failed, please try again later.",
    search_next: "➡️ Next",
    search_expired: "Search not found, start again with /search.",

    disc_ask: "🔭 What would you like to see?\nPick one and I'll send an image with a short description:",
    disc_next: "➡️ Next",
    disc_back: "🔙 Categories",
    disc_unknown: "Unknown category",
    disc_none: "No image found right now, try another category.",
    disc_error: "Couldn't do that right now, please try again later.",

    fb_ask:
        "💬 Write your feedback: what you liked, what was unclear or what is missing. " +
        "I'll pass it straight to the author.",
    fb_thanks: "Thank you! Your feedback was received 🙏",

    help:
        "/start - begin\n" +
        "/apod - today's space picture\n" +
        "/apod 2024-05-12 - picture for that date\n" +
        "/search black hole - search the space archive\n" +
        "/discover - explore planets, galaxies, stars\n" +
        "sky - what's visible in tonight's sky\n" +
        "/moon - Moon phase, rise and set times\n" +
        "/meteor - meteor shower calendar\n" +
        "/settings - choose topics\n" +
        "/lang - change language\n" +
        "/feedback - send feedback",
    fallback: "I didn't get that 🤔\nUse the buttons below or press /help.",
};

const DICT: Record<Lang, Record<Key, string>> = { uz, ru, en };

export function t(lang: Lang, key: Key, vars?: Record<string, string | number>): string {
    let s = DICT[lang][key];
    if (vars) {
        for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
    }
    return s;
}

// ---------- Menyu tugmalari ----------
export type MenuKey = "oy" | "meteor" | "discover" | "search" | "apod" | "settings" | "feedback" | "sky";
export const MENU_KEYS: MenuKey[] = ["oy", "meteor", "discover", "search", "apod", "settings", "feedback", "sky"];

export function menuLabel(lang: Lang, key: MenuKey): string {
    return t(lang, `menu_${key}` as Key);
}

// Barcha tillardagi yozuvlar (bot.hears uchun)
export function menuLabels(key: MenuKey): string[] {
    return LANGS.map((l) => menuLabel(l, key));
}

export const ALL_MENU_TEXTS = new Set<string>(MENU_KEYS.flatMap((k) => menuLabels(k)));

export function menuKeyOf(text: string): MenuKey | null {
    return MENU_KEYS.find((k) => menuLabels(k).includes(text)) ?? null;
}

// ---------- Obuna mavzulari nomlari ----------
const TOPIC_LABELS: Record<"ru" | "en", Record<string, string>> = {
    ru: {
        apod: "🌌 Снимок дня (APOD)",
        mars: "🔴 Марс",
        space_weather: "☀️ Космическая погода",
        meteor: "🌠 Метеорные потоки",
        planets: "🪐 Планеты",
        moon: "🌙 Фаза Луны (раз в неделю)",
    },
    en: {
        apod: "🌌 Picture of the day (APOD)",
        mars: "🔴 Mars",
        space_weather: "☀️ Space weather",
        meteor: "🌠 Meteor showers",
        planets: "🪐 Planets",
        moon: "🌙 Moon phase (weekly)",
    },
};

// uz uchun topics.ts dagi mavjud yozuv ishlatiladi
export function topicLabel(lang: Lang, key: string, uzLabel: string): string {
    if (lang === "uz") return uzLabel;
    return TOPIC_LABELS[lang][key] ?? uzLabel;
}