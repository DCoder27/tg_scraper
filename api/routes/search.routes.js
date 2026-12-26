import express from "express";
import { searchController } from "../controllers/search.controller.js";

const router = express.Router();
router.get("/health", (_, res) => {
  console.log("Called");
  return res.status(200).json({
    message: Ok,
  });
});
/**
 * 
 * OUTPUT FORMAT :
 * {
  "success": true,
  "message": "Telegram search completed.",
  "data": {
    "status": "success",
    "keywords": [
      "strike",
      "missile",
      "explosion"
    ],
    "matchMode": "phrase",
    "maxPages": 5,
    "maxResults": 100,

    "totalChannels": 2,
    "totalKeywords": 3,
    "totalSearches": 6,
    "totalPagesFetched": 30,
    "totalPostsSeen": 600,
    "totalResults": 18,
    "durationMs": 12500,

    "channels": {
      "indianexpress": {
        "channel": "indianexpress",
        "channelTitle": "The Indian Express",
        "status": "success",

        "searches": [
          {
            "keyword": "strike",
            "pagesFetched": 5,
            "telegramPostsSeen": 100,
            "matchingPosts": 8,
            "stopReason": "max_pages",
            "durationMs": 2100
          },
          {
            "keyword": "missile",
            "pagesFetched": 5,
            "telegramPostsSeen": 100,
            "matchingPosts": 4,
            "stopReason": "max_pages",
            "durationMs": 2050
          },
          {
            "keyword": "explosion",
            "pagesFetched": 5,
            "telegramPostsSeen": 100,
            "matchingPosts": 3,
            "stopReason": "max_pages",
            "durationMs": 2000
          }
        ],

        "pagesFetched": 15,
        "telegramPostsSeen": 300,
        "matchingPosts": 10,
        "durationMs": 6150,

        "errors": [],

        "results": [
          {
            "channel": "indianexpress",
            "messageId": "830847",
            "url": "https://t.me/indianexpress/830847",
            "text": "Example Telegram post mentioning a strike.",
            "timestamp": "2026-12-26T10:30:00.000Z",
            "views": 12800,
            "searchedQuery": "strike",
            "searchedQueries": [
              "strike",
              "missile"
            ],
            "matchedKeywords": [
              "strike",
              "missile"
            ]
          }
        ]
      },

      "ani_news": {
        "channel": "ani_news",
        "channelTitle": "ANI News",
        "status": "success",
        "searches": [],
        "pagesFetched": 15,
        "telegramPostsSeen": 300,
        "matchingPosts": 8,
        "durationMs": 6350,
        "errors": [],
        "results": []
      }
    },

    "errors": []
  },

  "csvFile": {
    "filename": "telegram-search-123456789.csv",
    "path": "exports/telegram-search-123456789.csv",
    "totalRecords": 18,
    "totalChannels": 2
  }
} 
 * 
 * 
 * 
 */
router.post("/", searchController);

export default router;
