import {searchImages, type SpaceImage} from "./imageLibraryService";
import { translateText } from "./translationService";

export const DISCOVER_CATEGORIES = [
    { key: "planets", label: "🪐 Sayyoralar", queries: ["jupiter planet", "saturn rings", "mars surface", "venus planet", "neptune uranus"]},
    { key: "exoplanets", label: "🌍 Ekzoplanetalar", queries: ["exoplanet", "kepler exoplanet", "exoplanet artist concept"]},
    { key: "galaxies", label: "🌌 Galaktikalar", queries: ["spiral galaxy", "andromeda galaxy", "galaxy hubble"]},
    { key: "stars", label: "⭐ Yulduzlar", queries: ["star cluster", "supernova remnant", "red giant star", "star formation"]},
    { key: "nebulae", label: "☁️ Tumanliklar", queries: ["nebula hubble", "planetary nebula", "orion nebula", "pillars of creation"]},
    { key: "blackholes", label: "🕳 Qora tuynuklar", queries: ["black hole", "quasar", "event horizon telescope"]},
    { key: "comets", label: "☄️ Kometa/asteroid", queries: ["comet", "asteroid", "meteor"]},
    { key: "telescopes", label: "🔭 JWST va Hubble", queries: ["james webb space telescope", "hubble space telescope image", "chuntra x-ray" ]},
] as const;

export type DiscoveryKey = (typeof DISCOVER_CATEGORIES)[number]["key"];

export function isDiscoveryKey(k: string): k is DiscoveryKey {
    return DISCOVER_CATEGORIES.some((c) => c.key === k);
}

const listCache = new Map<DiscoveryKey, {at: number; items: SpaceImage[] }>();
const LIST_TTL = 6 * 60 * 60 * 1000;

async function loadList(key: DiscoveryKey): Promise<SpaceImage[]> {
    const hit = listCache.get(key);
    if (hit && Date.now() - hit.at < LIST_TTL) return hit.items;

    const cat = DISCOVER_CATEGORIES.find((c) => c.key === key)!;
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
    if (items.length > 0) listCache.set(key, { at: Date.now(), items});
    return items;
}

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
    if ( pool.length === 0) {
        pool = list;
    }

    const copy = [...pool];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]]
    }
    return copy.slice(0, n);
}

export function markSeen(userId: number, key: DiscoveryKey, id: string) {
    seen.get(`${userId}|${key}`)?.add(id);
}

function shorten(text: string, max: number): string {
    const t = text.replace(/\s+/g, " ").trim();
    if (t.length <= max) return t;
    const cut = t.slice(0, max);
    const dot = cut.lastIndexOf(". ");
    return dot > 150 ? cut.slice(0, dot + 1) : cut.trimEnd() + "...";
}

export async function describeUz(item: SpaceImage): Promise<{title: string; body: string}> {
    const desc = shorten(item.description ?? "", 450);
    const src = desc ? `${item.title}\n\n${desc}` : item.title;

    const tr = await translateText(src, "uz");
    if (!tr) return {title: item.title, body: desc};

    const parts = tr.split(/\n+/).map((s) => s.trim()).filter(Boolean);
    if (parts.length === 1) {
        return desc
            ? { title: item.title, body: parts[0]}
            : {title: parts[0], body: ""};
    }
    return { title: parts[0], body: parts.slice(1).join("\n\n")};
}