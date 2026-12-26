import { normalizeChannel, assertPublicPreview } from "./channel.js";

import { TelegramHttpClient } from "./http-client.js";
import { matchKeywords } from "./matching.js";
import { parseTelegramPage } from "./parser.js";

import { ParseError } from "./errors.js";

export class TelegramScraper {
  constructor(options = {}) {
    this.http = options.httpClient ?? new TelegramHttpClient(options);
  }

  
  async searchChannel(
    channelInput,
    {
      query,
      keywords = query ? [query] : [],
      matchMode = "phrase",
      maxPages = 20,
      maxResults = 100,
      signal,
    } = {},
  ) {
    // console.log("Query is  commented; maxPages set to 20 and max results set to 100")
    const channel = normalizeChannel(channelInput);

    if (!Number.isInteger(maxPages) || maxPages < 1) {
      throw new TypeError("maxPages must be a positive integer");
    }

    if (!Number.isInteger(maxResults) || maxResults < 1) {
      throw new TypeError("maxResults must be a positive integer");
    }

    if (query !== undefined && (typeof query !== "string" || !query.trim())) {
      throw new TypeError("query must be a non-empty string");
    }

    const startedAt = Date.now();

    const results = [];
    const seen = new Set();
    const seenCursors = new Set();

    let cursor;
    let pagesFetched = 0;
    let telegramPostsSeen = 0;
    let channelTitle = null;
    let stopReason = "max_pages";

    while (pagesFetched < maxPages && results.length < maxResults) {
      // Fetch the current page.
      // console.log("[SCRAPER]", {
      //   page: pagesFetched + 1,
      //   cursor,
      // });
      // console.log(pagesFetched)
      // Server side Filtering
      const { html } = await this.http.getPage(channel, {
        // query: query?.trim(),
        before: cursor,
        signal,
        pageNumber: pagesFetched + 1,
      });
      // ClientSide Filetering
      // let p = parseTelegramPage(html, channel);
      // console.log("[PARSED PAGE]", {
      //   messages: p.messages.length,
      //   nextCursor: p.nextCursor,
      // });

      // Parse Telegram HTML.
      let page;

      try {
        page = parseTelegramPage(html, channel);

        if (pagesFetched === 0) {
          assertPublicPreview(html, channel);
        }
      } catch (error) {
        throw error instanceof ParseError
          ? error
          : new ParseError(`Could not parse Telegram response for ${channel}`, {
              cause: error,
            });
      }

      pagesFetched++;

      channelTitle ||= page.channelTitle;
      telegramPostsSeen += page.messages.length;

      // Local keyword filtering and deduplication.
      // console.log("Parsed messages:");
      for (const message of page.messages) {
        const key = `${message.channel}:${message.messageId}`;

        if (seen.has(key)) {
          continue;
        }

        seen.add(key);

        const match = matchKeywords(message.text, keywords, matchMode);

        if (!match.matched) {
          continue;
        }

        results.push({
          ...message,
          searchedQuery: query ?? null,
          matchedKeywords: match.matches,
        });

        if (results.length >= maxResults) {
          break;
        }
      }

      if (results.length >= maxResults) {
        stopReason = "max_results";
        break;
      }

      // Check whether another page exists.
      if (!page.nextCursor) {
        stopReason = "no_more_pages";
        break;
      }

      // Protect against repeated pagination cursors.
      if (seenCursors.has(page.nextCursor)) {
        stopReason = "repeated_cursor";
        break;
      }

      seenCursors.add(page.nextCursor);

      // Next request uses Telegram's actual cursor.
      cursor = page.nextCursor;
    }

    // Newest-first output.
    results.sort((a, b) => {
      const aTime = a.timestamp ? Date.parse(a.timestamp) : 0;

      const bTime = b.timestamp ? Date.parse(b.timestamp) : 0;

      return bTime - aTime;
    });

    return {
      channel,
      channelTitle,
      query: query ?? null,
      keywords: Array.isArray(keywords) ? keywords : [keywords],
      matchMode,

      status: results.length ? "success" : "empty",

      pagesFetched,
      telegramPostsSeen,
      matchingPosts: results.length,
      stopReason,
      durationMs: Date.now() - startedAt,

      results,
    };
  }

  // Searches using Server side filtering and client side filtering
  async hybridSearchChannel(
    channelInput,
    {
      query,
      keywords = query ? [query] : [],
      matchMode = "phrase",
      maxPages = 20,
      maxResults = 100,
      signal,
    } = {},
  ) {
    const channel = normalizeChannel(channelInput);

    if (!Number.isInteger(maxPages) || maxPages < 1) {
      throw new TypeError("maxPages must be a positive integer");
    }

    if (!Number.isInteger(maxResults) || maxResults < 1) {
      throw new TypeError("maxResults must be a positive integer");
    }

    if (query !== undefined && (typeof query !== "string" || !query.trim())) {
      throw new TypeError("query must be a non-empty string");
    }

    const startedAt = Date.now();

    const results = [];
    const seen = new Set();

    // Independent pagination state.
    let serverCursor;
    let clientCursor;

    const serverSeenCursors = new Set();
    const clientSeenCursors = new Set();

    const useServerSearch = Boolean(query?.trim());

    let serverDone = !useServerSearch;
    let clientDone = false;

    let pagesFetched = 0;
    let serverPagesFetched = 0;
    let clientPagesFetched = 0;

    let telegramPostsSeenByServer = 0;
    let telegramPostsSeenByClient = 0;

    let channelTitle = null;
    let stopReason = "max_pages";

    // Shared deduplication and local matching.
    const collectMessages = (messages) => {
      for (const message of messages) {
        if (results.length >= maxResults) break;

        const key = `${message.channel}:${message.messageId}`;

        if (seen.has(key)) continue;

        seen.add(key);

        const match = matchKeywords(message.text, keywords, matchMode);

        if (!match.matched) continue;

        results.push({
          ...message,
          searchedQuery: query ?? null,
          matchedKeywords: match.matches,
        });
      }
    };

    while (
      pagesFetched < maxPages &&
      results.length < maxResults &&
      (!serverDone || !clientDone)
    ) {
      let serverPage = null;
      let clientPage = null;

      // 1. Server-side search.
      if (!serverDone) {
        const { html } = await this.http.getPage(channel, {
          query: query.trim(),
          before: serverCursor,
          signal,
          pageNumber: serverPagesFetched + 1,
        });

        try {
          serverPage = parseTelegramPage(html, channel);

          if (serverPagesFetched === 0) {
            assertPublicPreview(html, channel);
          }
        } catch (error) {
          throw error instanceof ParseError
            ? error
            : new ParseError(
                `Could not parse server search response for ${channel}`,
                { cause: error },
              );
        }

        serverPagesFetched++;
        telegramPostsSeenByServer += serverPage.messages.length;
        channelTitle ||= serverPage.channelTitle;

        collectMessages(serverPage.messages);

        const next = serverPage.nextCursor;

        if (!next) {
          serverDone = true;
        } else if (serverSeenCursors.has(next)) {
          serverDone = true;
          stopReason = "repeated_cursor";
        } else {
          serverSeenCursors.add(next);
          serverCursor = next;
        }
      }

      if (results.length >= maxResults) {
        stopReason = "max_results";
        break;
      }

      // 2. Client-side search using normal channel history.
      if (!clientDone) {
        const { html } = await this.http.getPage(channel, {
          before: clientCursor,
          signal,
          pageNumber: clientPagesFetched + 1,
        });

        try {
          clientPage = parseTelegramPage(html, channel);
        } catch (error) {
          throw error instanceof ParseError
            ? error
            : new ParseError(
                `Could not parse client search response for ${channel}`,
                { cause: error },
              );
        }

        clientPagesFetched++;
        telegramPostsSeenByClient += clientPage.messages.length;
        channelTitle ||= clientPage.channelTitle;

        collectMessages(clientPage.messages);

        const next = clientPage.nextCursor;

        if (!next) {
          clientDone = true;
        } else if (clientSeenCursors.has(next)) {
          clientDone = true;
          stopReason = "repeated_cursor";
        } else {
          clientSeenCursors.add(next);
          clientCursor = next;
        }
      }

      pagesFetched++;

      if (results.length >= maxResults) {
        stopReason = "max_results";
        break;
      }
    }

    if (serverDone && clientDone && stopReason !== "repeated_cursor") {
      stopReason = "no_more_pages";
    }

    results.sort((a, b) => {
      const aTime = a.timestamp ? Date.parse(a.timestamp) : 0;
      const bTime = b.timestamp ? Date.parse(b.timestamp) : 0;
      return bTime - aTime;
    });

    return {
      channel,
      channelTitle,
      query: query ?? null,
      keywords: Array.isArray(keywords) ? keywords : [keywords],
      matchMode,

      status: results.length ? "success" : "empty",

      pagesFetched,
      serverPagesFetched,
      clientPagesFetched,

      telegramPostsSeenByServer,
      telegramPostsSeenByClient,

      uniquePostsSeen: seen.size,
      matchingPosts: results.length,

      stopReason,
      durationMs: Date.now() - startedAt,

      results,
    };
  }
}
