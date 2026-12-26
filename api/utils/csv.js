
import fs from "node:fs/promises";
import path from "node:path";

const exportDirectory = path.resolve("exports");

function escapeCsv(value) {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

export async function exportToCsv(reportData) {
  await fs.mkdir(exportDirectory, { recursive: true });

  // Extract results from the unified multi-channel response.
  const channels = reportData?.channels ?? {};

  const results = Object.values(channels).flatMap(
    (channelReport) => channelReport.results ?? [],
  );

  const headers = [
    "channel",
    "messageId",
    "url",
    "text",
    "timestamp",
    "views",
    "searchedQuery",
    "searchedQueries",
    "matchedKeywords",
  ];

  const rows = results.map((post) => [
    post.channel,
    post.messageId,
    post.url,
    post.text,
    post.timestamp,
    post.views,
    post.searchedQuery,
    (post.searchedQueries ?? []).join("; "),
    (post.matchedKeywords ?? []).join("; "),
  ]);

  const csvContent = [
    headers.map(escapeCsv).join(","),
    ...rows.map((row) => row.map(escapeCsv).join(",")),
  ].join("\r\n");

  const filename = `telegram-search-${Date.now()}.csv`;
  const filepath = path.join(exportDirectory, filename);

  // BOM helps Excel recognize UTF-8 content.
  await fs.writeFile(filepath, "\uFEFF" + csvContent, "utf8");

  return {
    filename,
    path: filepath,
    totalRecords: results.length,
    totalChannels: Object.keys(channels).length,
  };
}
