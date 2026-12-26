
import { TelegramScraper } from "../../src/index.js";

const scraper = new TelegramScraper({
  maxRetries: 1,
  minRequestIntervalMs: 1000,
});

function normalizeChannel(channel) {
  return String(channel).replace(/^@/, "").toLowerCase();
}

function getPostKey(post, channel) {
  if (post.messageId !== undefined && post.messageId !== null) {
    return `${channel}:${post.messageId}`;
  }

  if (post.url) {
    return `${channel}:${post.url}`;
  }

  throw new Error(`Cannot identify Telegram post in channel: ${channel}`);
}

function getChannelStatus(successfulSearches, errors, results) {
  if (errors.length > 0 && successfulSearches > 0) {
    return "partial";
  }

  if (errors.length > 0) {
    return "failed";
  }

  return results.length > 0 ? "success" : "empty";
}

export async function executeSearch(input) {
  const {
    channels,
    keywords,
    matchMode = "any",
    maxPages = 20,
    maxResults = 100,
  } = input;

  const startedAt = Date.now();

  // Store each channel independently.
  const channelReports = new Map();
  const allErrors = [];

  for (const channelInput of channels) {
    const channel = normalizeChannel(channelInput);

    const channelReport = {
      channel,
      channelTitle: null,
      status: "pending",

      searches: [],

      pagesFetched: 0,
      telegramPostsSeen: 0,
      matchingPosts: 0,
      durationMs: 0,

      errors: [],
      results: new Map(),
    };

    // Run each keyword search for this channel.
    for (const keyword of keywords) {
      // console.log("first")
      try {
        const searchResult = await scraper.hybridSearchChannel(channel, {
          query: keyword,
          keywords: [keyword],
          matchMode,
          maxPages,
          maxResults,
        });
        // console.log(searchResult)

        channelReport.channelTitle ||= searchResult.channelTitle;

        // Record individual keyword search metrics.
        channelReport.searches.push({
          keyword,
          pagesFetched: searchResult.pagesFetched,
          telegramPostsSeen: searchResult.telegramPostsSeen,
          matchingPosts: searchResult.matchingPosts,
          stopReason: searchResult.stopReason,
          durationMs: searchResult.durationMs,
        });

        // Aggregate channel-level metrics.
        channelReport.pagesFetched += searchResult.pagesFetched;
        channelReport.telegramPostsSeen +=
          searchResult.telegramPostsSeen;
        channelReport.durationMs += searchResult.durationMs;

        // Deduplicate posts across keyword searches.
        for (const post of searchResult.results) {
          const key = getPostKey(post, channel);

          const existing = channelReport.results.get(key);

          if (existing) {
            existing.matchedKeywords = [
              ...new Set([
                ...existing.matchedKeywords,
                ...(post.matchedKeywords ?? []),
              ]),
            ];

            existing.searchedQueries = [
              ...new Set([
                ...existing.searchedQueries,
                keyword,
              ]),
            ];
          } else {
            channelReport.results.set(key, {
              ...post,

              // Preserve backward compatibility.
              searchedQuery: post.searchedQuery ?? keyword,

              searchedQueries: [keyword],
              matchedKeywords: [...(post.matchedKeywords ?? [])],
            });
          }
        }
      } catch (error) {
        const errorEntry = {
          channel,
          keyword,
          message: error.message,
        };

        channelReport.errors.push(errorEntry);
        allErrors.push(errorEntry);
      }
    }

    // Convert Map into a sorted array.
    const results = [...channelReport.results.values()].sort(
      (a, b) =>
        Date.parse(b.timestamp || 0) -
        Date.parse(a.timestamp || 0),
    );

    channelReport.matchingPosts = results.length;

    channelReport.status = getChannelStatus(
      channelReport.searches.length,
      channelReport.errors,
      results,
    );

    channelReport.results = results;

    channelReports.set(channel, channelReport);
  }

  // Convert channel Map into the unified output object.
  const channelsOutput = Object.fromEntries(
    [...channelReports.entries()].map(([channel, report]) => [
      channel,
      report,
    ]),
  );

  const channelValues = [...channelReports.values()];

  const totalSearches = channelValues.reduce(
    (sum, item) => sum + item.searches.length,
    0,
  );

  const totalPagesFetched = channelValues.reduce(
    (sum, item) => sum + item.pagesFetched,
    0,
  );

  const totalPostsSeen = channelValues.reduce(
    (sum, item) => sum + item.telegramPostsSeen,
    0,
  );

  const totalResults = channelValues.reduce(
    (sum, item) => sum + item.matchingPosts,
    0,
  );

  const successfulSearches = totalSearches;
  const hasErrors = allErrors.length > 0;

  let status = "empty";

  if (hasErrors && successfulSearches > 0) {
    status = "partial";
  } else if (hasErrors) {
    status = "error";
  } else if (totalResults > 0) {
    status = "success";
  }

  return {
    status,

    keywords,
    matchMode,
    maxPages,
    maxResults,

    totalChannels: channelReports.size,
    totalKeywords: keywords.length,
    totalSearches,
    totalPagesFetched,
    totalPostsSeen,
    totalResults,

    durationMs: Date.now() - startedAt,

    channels: channelsOutput,
    errors: allErrors,
  };
}
