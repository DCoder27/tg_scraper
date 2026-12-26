
function normalizeChannelKey(channel) {
  return String(channel).replace(/^@/, "").toLowerCase();
}

function deduplicateResults(channel, results = []) {
  const unique = new Map();

  for (const post of results) {
    const id = post.messageId
      ? `${channel}:${post.messageId}`
      : post.url
        ? `${channel}:${post.url}`
        : null;

    if (!id) {
      throw new Error(`Cannot identify message in ${channel}`);
    }

    const existing = unique.get(id);

    if (existing) {
      existing.matchedKeywords = [
        ...new Set([
          ...existing.matchedKeywords,
          ...(post.matchedKeywords ?? [])
        ])
      ];

      existing.searchedQueries = [
        ...new Set([
          ...existing.searchedQueries,
          ...(post.searchedQueries ?? [])
        ])
      ];
    } else {
      unique.set(id, {
        ...post,
        matchedKeywords: [...(post.matchedKeywords ?? [])],
        searchedQueries: [...(post.searchedQueries ?? [])]
      });
    }
  }

  return [...unique.values()];
}

export class MultiChannelResponse {
  constructor({
    keywords = [],
    matchMode = "any",
    maxPages = 20,
    maxResults = 100
  } = {}) {
    this.keywords = [...keywords];
    this.matchMode = matchMode;
    this.maxPages = maxPages;
    this.maxResults = maxResults;

    this.channels = new Map();
  }

  getOrCreateChannel(channel) {
    const key = normalizeChannelKey(channel);

    if (!this.channels.has(key)) {
      this.channels.set(key, {
        channel: key,
        channelTitle: null,
        status: "pending",
        searches: [],
        pagesFetched: 0,
        telegramPostsSeen: 0,
        matchingPosts: 0,
        durationMs: 0,
        results: new Map(),
        errors: []
      });
    }

    return this.channels.get(key);
  }

  addSearchResult(channel, keyword, response) {
    const entry = this.getOrCreateChannel(channel);

    entry.channelTitle ||= response.channelTitle;

    entry.searches.push({
      keyword,
      pagesFetched: response.pagesFetched,
      telegramPostsSeen: response.telegramPostsSeen,
      matchingPosts: response.matchingPosts,
      stopReason: response.stopReason,
      durationMs: response.durationMs
    });

    entry.pagesFetched += response.pagesFetched;
    entry.telegramPostsSeen += response.telegramPostsSeen;
    entry.durationMs += response.durationMs;

    for (const post of response.results) {
      const id = post.messageId
        ? `${entry.channel}:${post.messageId}`
        : `${entry.channel}:${post.url}`;

      const existing = entry.results.get(id);

      if (existing) {
        existing.matchedKeywords = [
          ...new Set([
            ...existing.matchedKeywords,
            ...post.matchedKeywords
          ])
        ];

        existing.searchedQueries = [
          ...new Set([
            ...existing.searchedQueries,
            keyword
          ])
        ];
      } else {
        entry.results.set(id, {
          ...post,
          searchedQueries: [keyword]
        });
      }
    }

    entry.matchingPosts = entry.results.size;

    entry.status = entry.results.size ? "success" : "empty";
  }

  addError(channel, keyword, error) {
    const entry = this.getOrCreateChannel(channel);

    entry.errors.push({
      keyword,
      error: error.message
    });

    entry.status = entry.searches.length ? "partial" : "failed";
  }

  getResponse() {
    const channels = {};

    for (const [key, entry] of this.channels) {
      const results = deduplicateResults(
        key,
        [...entry.results.values()]
      );

      results.sort(
        (a, b) =>
          Date.parse(b.timestamp || 0) -
          Date.parse(a.timestamp || 0)
      );

      const successfulSearches = entry.searches.length;
      const failedSearches = entry.errors.length;

      let status = "empty";

      if (failedSearches && successfulSearches) {
        status = "partial";
      } else if (failedSearches) {
        status = "failed";
      } else if (results.length) {
        status = "success";
      }

      channels[key] = {
        channel: entry.channel,
        channelTitle: entry.channelTitle,
        status,
        searches: entry.searches,
        pagesFetched: entry.pagesFetched,
        telegramPostsSeen: entry.telegramPostsSeen,
        matchingPosts: results.length,
        durationMs: entry.durationMs,
        errors: entry.errors,
        results
      };
    }

    return {
      keywords: this.keywords,
      matchMode: this.matchMode,
      maxPages: this.maxPages,
      maxResults: this.maxResults,
      totalChannels: this.channels.size,
      channels
    };
  }
}
