import { searchImages, type SpaceImage } from "./imageLibraryService";
import { translateText } from "./translationService";
import type { Lang } from "../config/i18n";

type Labels = Record<Lang, string>;

export const DISCOVER_CATEGORIES: readonly {
    key: string;
    label: Labels;
    queries: string[];
}[] = [
    { key: "planets", label: { uz: "🪐 Sayyoralar", ru: "🪐 Планеты", en: "🪐 Planets" }, queries: ["jupiter planet", "saturn rings", "mars surface", "venus planet", "neptune uranus"] },
    { key: "exoplanets", label: { uz: "🌍 Ekzosayyoralar", ru: "🌍 Экзопланеты", en: "🌍 Exoplanets" }, queries: ["exoplanet", "kepler exoplanet", "exoplanet artist concept"] },
    { key: "galaxies", label: { uz: "🌌 Galaktikalar", ru: "🌌 Галактики", en: "🌌 Galaxies" }, queries: ["spiral galaxy", "andromeda galaxy", "galaxy hubble"] },
    { key: "stars", label: { uz: "⭐ Yulduzlar", ru: "⭐ Звёзды", en: "⭐ Stars" }, queries: ["star cluster", "supernova remnant", "red giant star", "star formation"] },
    { key: "nebulae", label: { uz: "☁️ Tumanliklar", ru: "☁️ Туманности", en: "☁️ Nebulae" }, queries: ["nebula hubble", "planetary nebula", "orion nebula", "pillars of creation"] },
    { key: "blackholes", label: { uz: "🕳 Qora tuynuklar", ru: "🕳 Чёрные дыры", en: "🕳 Black holes" }, queries: ["black hole", "quasar", "event horizon telescope"] },
    { key: "comets", label: { uz: "☄️ Kometa/asteroid", ru: "☄️ Кометы и астероиды", en: "☄️ Comets & asteroids" }, queries: ["comet", "asteroid", "meteor"] },
    { key: "telescopes", label: { uz: "🔭 JWST va Hubble", ru: "🔭 JWST и Hubble", en: "🔭 JWST & Hubble" }, queries: ["james webb space telescope", "hubble space telescope image", "chandra x-ray"] },
];

export type DiscoveryKey = string;

export function isDiscoveryKey(k: string): k is DiscoveryKey {
    return DISCOVER_CATEGORIES.some((c) => c.key === k);
}

// ---------- Kategoriya ro'yxati (6 soat xotirada) ----------
const listCache = new Map<string, { at: number; items: SpaceImage[] }>();
const LIST_TTL = 6 * 60 * 60 * 1000;

async function loadList(key: DiscoveryKey): Promise<SpaceImage[]> {
    const hit = listCache.get(key);
    if (hit && Date.now() - hit.at < LIST_TTL) return hit.items;

    const cat = DISCOVER_CATEGORIES.find((c) => c.key === key);
    if (!cat) return [];
    const results = await Promise.allSettled(cat.queries.map((q) => searchImages(q, 1, 30)));

    const byId = new Map<string, SpaceImage>();
    for (const r of results) {
        if (r.status !== "fulfilled") continue;
        for (const i of r.value) {
            if ((i.description ?? "").trim().length < 80) continue;
            byId.set(i.id, i);
        }
    }

    const items = [...byId.values()];
    if (items.length > 0) listCache.set(key, { at: Date.now(), items });
    return items;
}

// ---------- Foydalanuvchi nimani ko'rgan ----------
const seen = new Map<string, Set<string>>();

export async function pickCandidates(userId: number, key: DiscoveryKey, n = 4): Promise<SpaceImage[]> {
    const list = await loadList(key);
    if (list.length === 0) return [];

    const sk = `${userId}|${key}`;
    let s = seen.get(sk);
    if (!s) {
        if (seen.size > 5000) seen.clear();
        s = new Set();
        seen.set(sk, s);
    }

    let pool = list.filter((i) => !s!.has(i.id));
    if (pool.length === 0) {
        s.clear();
        pool = list;
    }

    const copy = [...pool];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, n);
}

export function markSeen(userId: number, key: DiscoveryKey, id: string) {
    seen.get(`${userId}|${key}`)?.add(id);
}

// ---------- Tavsif ----------
function shorten(text: string, max: number): string {
    const t = text.replace(/\s+/g, " ").trim();
    if (t.length <= max) return t;
    const cut = t.slice(0, max);
    const dot = cut.lastIndexOf(". ");
    return dot > 150 ? cut.slice(0, dot + 1) : cut.trimEnd() + "…";
}

// Sarlavha + tavsifni foydalanuvchi tilida qaytaradi.
// en: NASA asl matni (tarjima kerak emas). uz/ru: bitta so'rovda tarjima, keshlanadi.
export async function describeItem(item: SpaceImage, lang: Lang): Promise<{ title: string; body: string }> {
    const desc = shorten(item.description ?? "", 450);
    if (lang === "en") return { title: item.title, body: desc };

    const src = desc ? `${item.title}\n\n${desc}` : item.title;
    const tr = await translateText(src, lang);
    if (!tr) return { title: item.title, body: desc }; // tarjima ishlamasa inglizcha

    const parts = tr.split(/\n+/).map((s) => s.trim()).filter(Boolean);
    if (parts.length === 1) {
        return desc ? { title: item.title, body: parts[0] } : { title: parts[0], body: "" };
    }
    return { title: parts[0], body: parts.slice(1).join("\n\n") };
}