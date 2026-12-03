export const meta = {
  name: "AniList",
  slug: "anilist",
  version: "v1",
  description:
    "Anime catalogue from the AniList GraphQL API: trending titles, seasonal lists, search, title detail with relations, the airing schedule and the genre list.",
  source: "https://anilist.co",
  author: "Aznime",
  tags: ["anime", "graphql", "catalogue", "schedule"],
};

const GRAPHQL = "https://graphql.anilist.co";

const MEDIA_FIELDS = `
  id
  idMal
  title { romaji english native }
  description(asHtml: false)
  coverImage { extraLarge large color }
  bannerImage
  format
  status
  episodes
  duration
  season
  seasonYear
  averageScore
  meanScore
  popularity
  genres
  isAdult
  siteUrl
  startDate { year month day }
  endDate { year month day }
  studios(isMain: true) { nodes { id name } }
`;

async function gql(ctx, query, variables) {
  const response = await ctx.fetch(GRAPHQL, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ query, variables: variables || {} }),
  });

  if (!response.ok) {
    throw new Error("AniList responded " + response.status);
  }

  const payload = await response.json();
  if (Array.isArray(payload.errors) && payload.errors.length > 0) {
    throw new Error(payload.errors.map((entry) => entry.message).join("; "));
  }
  return payload.data;
}

function seasonOf(date) {
  const month = date.getUTCMonth() + 1;
  if (month <= 3) return "WINTER";
  if (month <= 6) return "SPRING";
  if (month <= 9) return "SUMMER";
  return "FALL";
}

export const endpoints = [
  {
    id: "home",
    title: "Home",
    description: "Three lists in one call: what is trending now, what is airing this season, and the highest rated titles of all time.",
    method: "GET",
    path: "/home",
    cacheSeconds: 300,
    params: [],
    sample: {
      trending: [{ id: 1, title: { romaji: "Example" } }],
      season: [{ id: 2 }],
      top: [{ id: 3 }],
      seasonLabel: "WINTER 2026",
    },
  },
  {
    id: "search",
    title: "Search",
    description: "Search anime by title. Returns a page of matches with the total count.",
    method: "GET",
    path: "/search",
    cacheSeconds: 120,
    params: [
      { name: "q", in: "query", required: true, type: "string", description: "Title to search for", example: "naruto", maxLength: 120 },
      { name: "page", in: "query", type: "number", description: "Page number, starting at 1", default: "1" },
      { name: "perPage", in: "query", type: "number", description: "Results per page, 1 to 25", default: "12" },
    ],
    sample: { page: 1, perPage: 12, total: 240, hasNextPage: true, results: [] },
  },
  {
    id: "anime",
    title: "Anime detail",
    description: "One title by its AniList id, with relations, recommendations and streaming links.",
    method: "GET",
    path: "/anime/:id",
    cacheSeconds: 300,
    params: [
      { name: "id", in: "path", required: true, type: "number", description: "AniList media id", example: "16498" },
    ],
    sample: { id: 16498, title: {}, relations: [], recommendations: [], externalLinks: [] },
  },
  {
    id: "schedule",
    title: "Airing schedule",
    description: "Episodes airing from now, ordered by air time, with the media each belongs to.",
    method: "GET",
    path: "/schedule",
    cacheSeconds: 120,
    params: [
      { name: "limit", in: "query", type: "number", description: "How many airings to return, 1 to 50", default: "20" },
    ],
    sample: { count: 20, airings: [] },
  },
  {
    id: "genres",
    title: "Genres",
    description: "Every genre AniList uses, plus the most used tags with their rank.",
    method: "GET",
    path: "/genres",
    cacheSeconds: 3600,
    params: [],
    sample: { genres: ["Action"], tags: [{ name: "Shounen", rank: 90 }] },
  },
];

export const handlers = {
  async home(ctx) {
    const now = new Date();
    const season = seasonOf(now);
    const year = now.getUTCFullYear();

    const query = `
      query Home($season: MediaSeason, $year: Int) {
        trending: Page(perPage: 12) {
          media(sort: TRENDING_DESC, type: ANIME, isAdult: false) { ${MEDIA_FIELDS} }
        }
        season: Page(perPage: 12) {
          media(season: $season, seasonYear: $year, type: ANIME, sort: POPULARITY_DESC, isAdult: false) { ${MEDIA_FIELDS} }
        }
        top: Page(perPage: 10) {
          media(sort: SCORE_DESC, type: ANIME, isAdult: false) { ${MEDIA_FIELDS} }
        }
      }
    `;

    const data = await gql(ctx, query, { season, year });

    return {
      seasonLabel: season + " " + year,
      trending: data.trending.media,
      season: data.season.media,
      top: data.top.media,
    };
  },

  async search(ctx, input) {
    const page = Math.min(Math.max(Number(input.page) || 1, 1), 50);
    const perPage = Math.min(Math.max(Number(input.perPage) || 12, 1), 25);

    const query = `
      query Search($q: String, $page: Int, $perPage: Int) {
        Page(page: $page, perPage: $perPage) {
          pageInfo { total currentPage lastPage hasNextPage }
          media(search: $q, type: ANIME, isAdult: false, sort: SEARCH_MATCH) { ${MEDIA_FIELDS} }
        }
      }
    `;

    const data = await gql(ctx, query, { q: input.q, page, perPage });
    return {
      page,
      perPage,
      total: data.Page.pageInfo.total,
      hasNextPage: data.Page.pageInfo.hasNextPage,
      results: data.Page.media,
    };
  },

  async anime(ctx, input) {
    const query = `
      query Anime($id: Int) {
        Media(id: $id, type: ANIME) {
          ${MEDIA_FIELDS}
          synonyms
          source
          hashtag
          trailer { id site thumbnail }
          relations {
            edges {
              relationType
              node { id title { romaji english } coverImage { large } format status }
            }
          }
          recommendations(perPage: 6, sort: RATING_DESC) {
            nodes { rating mediaRecommendation { id title { romaji english } coverImage { large } averageScore } }
          }
          externalLinks { id url site type }
          streamingEpisodes { title thumbnail url site }
        }
      }
    `;

    const data = await gql(ctx, query, { id: Number(input.id) });
    if (!data.Media) throw new Error("No anime with id " + input.id);
    return data.Media;
  },

  async schedule(ctx, input) {
    const limit = Math.min(Math.max(Number(input.limit) || 20, 1), 50);
    const nowSeconds = Math.floor(Date.now() / 1000);

    const query = `
      query Schedule($now: Int, $limit: Int) {
        Page(perPage: $limit) {
          airingSchedules(airingAt_greater: $now, sort: TIME) {
            id
            episode
            airingAt
            timeUntilAiring
            media {
              id
              title { romaji english }
              coverImage { large }
              siteUrl
              episodes
              isAdult
            }
          }
        }
      }
    `;

    const data = await gql(ctx, query, { now: nowSeconds, limit });
    const airings = data.Page.airingSchedules
      .filter((entry) => entry.media && !entry.media.isAdult)
      .map((entry) => ({
        id: entry.id,
        episode: entry.episode,
        airingAt: entry.airingAt,
        airingAtIso: new Date(entry.airingAt * 1000).toISOString(),
        timeUntilAiring: entry.timeUntilAiring,
        media: entry.media,
      }));

    return { count: airings.length, airings };
  },

  async genres(ctx) {
    const query = `
      query Genres {
        GenreCollection
        MediaTagCollection { name description rank isAdult }
      }
    `;

    const data = await gql(ctx, query);
    const tags = data.MediaTagCollection
      .filter((tag) => !tag.isAdult)
      .sort((a, b) => b.rank - a.rank)
      .slice(0, 50)
      .map((tag) => ({ name: tag.name, rank: tag.rank, description: tag.description }));

    return { genres: data.GenreCollection, tags };
  },
};
