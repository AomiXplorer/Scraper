export const meta = {
  name: "MangaDex",
  slug: "mangadex",
  version: "v1",
  description:
    "Manga catalogue from the MangaDex API: recently updated titles, search, one title with its authors and cover, its chapter feed and the tag list.",
  source: "https://mangadex.org",
  author: "Aznime",
  tags: ["manga", "catalogue", "chapters"],
};

const API = "https://api.mangadex.org";
const COVERS = "https://uploads.mangadex.org/covers";

const LIST_FIELDS = "id,title,altTitles,description,status,year,contentRating,originalLanguage,lastChapter,lastVolume,updatedAt,tags,relationships";

function coverUrl(manga) {
  const cover = (manga.relationships || []).find((entry) => entry.type === "cover_art");
  const fileName = cover && cover.attributes && cover.attributes.fileName;
  if (!fileName) return null;
  return COVERS + "/" + manga.id + "/" + fileName + ".512.jpg";
}

function shapeManga(manga) {
  const titles = manga.attributes.title || {};
  const descriptions = manga.attributes.description || {};
  return {
    id: manga.id,
    title: titles.en || titles.ja || titles["ja-ro"] || Object.values(titles)[0] || "Untitled",
    altTitles: (manga.attributes.altTitles || [])
      .map((entry) => Object.values(entry)[0])
      .filter(Boolean)
      .slice(0, 5),
    description: descriptions.en || Object.values(descriptions)[0] || null,
    status: manga.attributes.status,
    year: manga.attributes.year,
    contentRating: manga.attributes.contentRating,
    originalLanguage: manga.attributes.originalLanguage,
    lastChapter: manga.attributes.lastChapter,
    lastVolume: manga.attributes.lastVolume,
    updatedAt: manga.attributes.updatedAt,
    tags: (manga.attributes.tags || []).map((tag) => tag.attributes.name.en),
    cover: coverUrl(manga),
    url: "https://mangadex.org/title/" + manga.id,
  };
}

async function api(ctx, path, params) {
  const url = new URL(API + path);
  for (const [key, value] of Object.entries(params || {})) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value)) {
      const arrayKey = key.endsWith("]") ? key : key + "[]";
      for (const item of value) url.searchParams.append(arrayKey, item);
    } else {
      url.searchParams.set(key, String(value));
    }
  }

  const response = await ctx.fetch(url.toString(), { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error("MangaDex responded " + response.status);
  return response.json();
}

export const endpoints = [
  {
    id: "latest",
    title: "Latest updates",
    description: "Titles with the most recent chapter uploads, covers included.",
    method: "GET",
    path: "/latest",
    cacheSeconds: 180,
    params: [
      { name: "limit", in: "query", type: "number", description: "How many titles, 1 to 24", default: "12" },
      { name: "lang", in: "query", type: "string", description: "Original language filter, for example ja or ko", example: "ja" },
    ],
    sample: { count: 12, results: [] },
  },
  {
    id: "search",
    title: "Search",
    description: "Search manga by title, with paging.",
    method: "GET",
    path: "/search",
    cacheSeconds: 120,
    params: [
      { name: "q", in: "query", required: true, type: "string", description: "Title to search for", example: "one piece", maxLength: 120 },
      { name: "limit", in: "query", type: "number", description: "How many titles, 1 to 24", default: "12" },
      { name: "offset", in: "query", type: "number", description: "Rows to skip", default: "0" },
    ],
    sample: { total: 100, count: 12, offset: 0, results: [] },
  },
  {
    id: "manga",
    title: "Manga detail",
    description: "One title by its MangaDex id, with authors, artists and the latest chapter numbers.",
    method: "GET",
    path: "/manga/:id",
    cacheSeconds: 300,
    params: [
      { name: "id", in: "path", required: true, type: "string", description: "MangaDex manga id", example: "64a93898-3c15-4285-b304-3f23a6d825c6", maxLength: 64 },
    ],
    sample: { id: "64a93898-3c15-4285-b304-3f23a6d825c6", title: "One Piece", authors: [], artists: [] },
  },
  {
    id: "chapters",
    title: "Chapter feed",
    description: "The chapter list of one title in one language, ordered by chapter number.",
    method: "GET",
    path: "/chapters/:id",
    cacheSeconds: 300,
    params: [
      { name: "id", in: "path", required: true, type: "string", description: "MangaDex manga id", example: "64a93898-3c15-4285-b304-3f23a6d825c6", maxLength: 64 },
      { name: "lang", in: "query", type: "string", description: "Translated language code", default: "en" },
      { name: "limit", in: "query", type: "number", description: "How many chapters, 1 to 100", default: "40" },
    ],
    sample: { total: 1000, count: 40, results: [] },
  },
  {
    id: "tags",
    title: "Tags",
    description: "Every tag MangaDex uses, grouped by the attribute it belongs to.",
    method: "GET",
    path: "/tags",
    cacheSeconds: 3600,
    params: [],
    sample: { count: 80, groups: [] },
  },
];

export const handlers = {
  async latest(ctx, input) {
    const limit = Math.min(Math.max(Number(input.limit) || 12, 1), 24);
    const payload = await api(ctx, "/manga", {
      limit,
      "order[latestUploadedChapter]": "desc",
      "includes[]": ["cover_art", "author"],
      "contentRating[]": ["safe", "suggestive"],
      "originalLanguage[]": input.lang ? [input.lang] : undefined,
    });

    return {
      count: payload.data.length,
      results: payload.data.map(shapeManga),
    };
  },

  async search(ctx, input) {
    const limit = Math.min(Math.max(Number(input.limit) || 12, 1), 24);
    const offset = Math.min(Math.max(Number(input.offset) || 0, 0), 10_000);

    const payload = await api(ctx, "/manga", {
      title: input.q,
      limit,
      offset,
      "includes[]": ["cover_art", "author"],
      "contentRating[]": ["safe", "suggestive"],
      "order[relevance]": "desc",
    });

    return {
      total: payload.total,
      count: payload.data.length,
      offset,
      results: payload.data.map(shapeManga),
    };
  },

  async manga(ctx, input) {
    const payload = await api(ctx, "/manga/" + encodeURIComponent(input.id), {
      "includes[]": ["cover_art", "author", "artist"],
    });

    const manga = payload.data;
    if (!manga) throw new Error("No manga with id " + input.id);

    const shaped = shapeManga(manga);
    const people = (type) =>
      (manga.relationships || [])
        .filter((entry) => entry.type === type && entry.attributes)
        .map((entry) => entry.attributes.name);

    return { ...shaped, authors: people("author"), artists: people("artist") };
  },

  async chapters(ctx, input) {
    const limit = Math.min(Math.max(Number(input.limit) || 40, 1), 100);
    const lang = (input.lang || "en").slice(0, 8);

    const payload = await api(ctx, "/manga/" + encodeURIComponent(input.id) + "/feed", {
      limit,
      "translatedLanguage[]": [lang],
      "order[chapter]": "asc",
      "includes[]": ["scanlation_group"],
      "contentRating[]": ["safe", "suggestive", "erotica"],
    });

    return {
      total: payload.total,
      count: payload.data.length,
      language: lang,
      results: payload.data.map((chapter) => ({
        id: chapter.id,
        chapter: chapter.attributes.chapter,
        volume: chapter.attributes.volume,
        title: chapter.attributes.title,
        language: chapter.attributes.translatedLanguage,
        pages: chapter.attributes.pages,
        publishedAt: chapter.attributes.publishAt,
        externalUrl: chapter.attributes.externalUrl,
        group:
          (chapter.relationships || [])
            .filter((entry) => entry.type === "scanlation_group" && entry.attributes)
            .map((entry) => entry.attributes.name)[0] || null,
        url: "https://mangadex.org/chapter/" + chapter.id,
      })),
    };
  },

  async tags(ctx) {
    const payload = await api(ctx, "/manga/tag");
    const groups = new Map();

    for (const tag of payload.data) {
      const group = tag.attributes.group;
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push({ id: tag.id, name: tag.attributes.name.en, description: tag.attributes.description.en });
    }

    return {
      count: payload.data.length,
      groups: [...groups.entries()].map(([group, tags]) => ({ group, tags })),
    };
  },
};
