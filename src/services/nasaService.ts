import {env} from "../config/env";

const APOD_URL = "https://science.nasa.gov/wp-json/wp/v2/apod-basic";

export type NasaApod = {
    date: string;
    title: string;
    explanation: string;
    media_type: string;
    url: string;
    hdurl?: string;
    copyright?: string;
};

type NewApodItem =  {
    date: string;
    title: string;
    media_type?: string;
    explanation?: string;
    copyright?: string;
    credit?: string;
    hdurl?: string;
    url?: string;
};

function stripHtml(html = ""): string {
    return html
        .replace(/<[^>]*>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&quot;/g, '"')
        .replace(/&#8217;|&rsquo;/g, "'")
        .replace(/&#8211;|&ndash;/g, "-")
        .replace(/&#\d+;/g, "")
        .replace(/\s+/g, " ")
        .trim();
}

function absUrl(u: string): string {
    if (u.startsWith("//")) return "https:" + u;
    if (u.startsWith("/")) return "https://science.nasa.gov" + u;
    return u;
}

function cleanCredit(s: string): string {
    return s.replace(/^(image\s+)?(credit|copyright)\s*[:\-]?\s*/i, "").trim();
}

let listCache: {at: number; items: NewApodItem[]} | null = null;

async function fetchList(): Promise<NewApodItem[]> {
    if (listCache && Date.now() - listCache.at < 30 * 60 * 1000) {
        return listCache.items;
    }

    const res = await fetch(APOD_URL, {
        signal: AbortSignal.timeout(20000),
        headers: { Accept: "application/json"},
    });
    if (!res.ok) throw new Error(`NASA APOD {res.status}`);

    const items = (await res.json()) as NewApodItem[];
    if (!Array.isArray(items) || items.length === 0) {
        throw new Error("NASA APOD bo'sh javob qaytardi");
    }

    items.sort((a, b) => b.date.localeCompare(a.date));
    listCache = { at: Date.now(), items};
    return items;
}


export async function fetchApodfromNasa(date: string): Promise<NasaApod> {
    const items = await fetchList();
    const item = items.find((i) => i.date === date);

    if (!item) {
        throw new Error(`APOD ${date} ro'yhatda yo'q (oxirgisi: ${items[0].date})`);
    }

    const mediaType = item.media_type || "image";

    const image = item.hdurl || item.url;
    if (!image) throw new Error(`APOD ${date} da rasm havolasi yo'q`);

    const credit = cleanCredit(stripHtml(item.copyright || item.credit || ""));

    return {
        date: item.date,
        title: stripHtml(item.title),
        explanation: stripHtml(item.explanation),
        media_type: mediaType,
        url: absUrl(image),
        hdurl: item.hdurl ? absUrl(item.hdurl) : undefined,
        copyright: credit || undefined,
    };
}
