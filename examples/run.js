/**
 * Example Test: 
 * 
 * node examples/run.js 
 *      --channels indianexpress,ANI_News,WIONews 
 *      --keywords "strike,missile,explosion"
 *      --matchMode any 
 *      --maxPages 20 
 *      --maxResults 100
 * 
 */


import { TelegramScraper } from "../src/index.js";
import fs from "node:fs/promises";
import path from "node:path";
import { MultiChannelResponse } from "../src/channel-reposne.js";

function escapeCsv(value) {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}
async function exportToCsv(reportData, filename = "telegram-results.csv") {
  const reports = reportData?.channels
    ? Object.values(reportData.channels)
    : Array.isArray(reportData)
      ? reportData
      : (reportData?.channelReports ?? reportData?.reports ?? []);
  const headers = [
    "channel",
    "messageId",
    "url",
    "text",
    "timestamp",
    "views",
    "searchedQueries",
    "matchedKeywords",
  ];

  const rows = reports.flatMap((report) =>
    (Array.isArray(report?.results) ? report.results : []).map((post) => [
      post.channel,
      post.messageId,
      post.url,
      post.text,
      post.timestamp,
      post.views,
      (post.searchedQueries ?? []).join("; "),
      (post.matchedKeywords ?? []).join("; "),
    ]),
  );

  const csv = [
    headers.map(escapeCsv).join(","),
    ...rows.map((row) => row.map(escapeCsv).join(",")),
  ].join("\n");

  const outputPath = path.resolve(filename);

  await fs.writeFile(outputPath, "\uFEFF" + csv, "utf8");

  console.log(`[CSV] Exported: ${outputPath}`);
  console.log(`[CSV] Total rows: ${rows.length}`);
}

function parseArgs(args) {
  const config = {
    channels: [],
    keywords: [],
    matchMode: "any",
    maxPages: 5,
    maxResults: 100,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    const [flag, inlineValue] = arg.split("=", 2);
    const value = inlineValue ?? args[++i];

    if (value === undefined) {
      throw new Error(`Missing value for ${flag}`);
    }

    switch (flag) {
      case "--channel":
      case "--channels":
        config.channels.push(
          ...value
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean),
        );
        break;

      case "--keyword":
      case "--keywords":
        config.keywords.push(
          ...value
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean),
        );
        break;

      case "--matchMode":
        config.matchMode = value;
        break;

      case "--maxPages":
        config.maxPages = Number(value);
        break;

      case "--maxResults":
        config.maxResults = Number(value);
        break;

      default:
        throw new Error(`Unknown argument: ${flag}`);
    }
  }

  if (!config.channels.length) {
    throw new Error("At least one channel is required");
  }

  if (!config.keywords.length) {
    throw new Error("At least one keyword is required");
  }

  if (!["any", "phrase", "all-words"].includes(config.matchMode)) {
    throw new Error("Invalid matchMode");
  }

  if (!Number.isInteger(config.maxPages) || config.maxPages < 1) {
    throw new Error("maxPages must be a positive integer");
  }

  if (!Number.isInteger(config.maxResults) || config.maxResults < 1) {
    throw new Error("maxResults must be a positive integer");
  }

  config.channels = [...new Set(config.channels)];
  config.keywords = [...new Set(config.keywords)];

  return config;
}

async function main() {
  const config = parseArgs(process.argv.slice(2));

  const scraper = new TelegramScraper({
    minRequestIntervalMs: 1000,
    timeoutMs: 15000,
    maxRetries: 3,
  });
  const response = new MultiChannelResponse({
    keywords: config.keywords,
    matchMode: config.matchMode,
    maxPages: config.maxPages,
    maxResults: config.maxResults,
  });

  const report = {
    channels: config.channels,
    keywords: config.keywords,
    matchMode: config.matchMode,
    maxPages: config.maxPages,
    maxResults: config.maxResults,

    totalSearches: 0,
    totalPagesFetched: 0,
    totalPostsSeen: 0,
    totalUniquePosts: 0,

    channelReports: [],
    errors: [],
  };

  // Process every channel independently.
  for (const channel of config.channels) {
    console.log(`\n========== CHANNEL: ${channel} ==========`);

    // const channelReport = {
    //   channel,
    //   searches: [],
    //   results: new Map(),
    // };

    // Search every keyword against the current channel.
    for (const keyword of config.keywords) {
      console.log(`\n[SEARCH] ${channel} -> ${keyword}`);

      report.totalSearches++;

      try {
        const result = await scraper.searchChannel(channel, {
          query: keyword,
          keywords: [keyword],
          matchMode: config.matchMode,
          maxPages: config.maxPages,
          maxResults: config.maxResults,
        });

        report.totalPagesFetched += result.pagesFetched;
        report.totalPostsSeen += result.telegramPostsSeen;

        response.addSearchResult(channel, keyword, result);

        console.log(`[RESULT] ${keyword}: ${result.matchingPosts} matches`);
      } catch (error) {
        console.error(`[ERROR] ${channel} / ${keyword}:`, error.message);
        response.addError(channel, keyword, error);
        report.errors.push({
          channel,
          keyword,
          error: error.message,
        });
      }
    }

    const channelResults =
      response.getResponse().channels[channel.replace(/^@/, "").toLowerCase()];

    console.log(
      `\n[CHANNEL COMPLETE] ${channel}: ${channelResults.matchingPosts} unique posts`,
    );
  }

  const finalResponse = response.getResponse();

  report.totalUniquePosts = Object.values(finalResponse.channels).reduce(
    (total, channel) => total + channel.matchingPosts,
    0,
  );

  report.totalChannels = finalResponse.totalChannels;

  console.log("\n========== FINAL REPORT ==========\n");

  console.log(JSON.stringify(finalResponse, null, 2));

  await exportToCsv(finalResponse);
}

main().catch((error) => {
  console.error("[FATAL]", error.message);
  process.exitCode = 1;
});
