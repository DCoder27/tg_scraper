
import { validateInput } from "../validators/search.validator.js";
import { executeSearch } from "../services/search.service.js";
import { exportToCsv } from "../utils/csv.js";

export async function searchController(req, res) {
  try {
    // 1. Validate incoming request.
    const input = validateInput(req.body);

    // 2. Execute Telegram searches.
    const result = await executeSearch(input);

    // 3. Export the complete multi-channel response.
    const csvFile = await exportToCsv(result);

    // 4. Return unified response.
    return res.status(200).json({
      success: true,
      message: "Telegram search completed.",
      data: result,
      csvFile,
    });
  } catch (error) {
    if (
      error.message.includes("must be") ||
      error.message.includes("Invalid") ||
      error.message.includes("required")
    ) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    console.error("Search controller error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error.",
    });
  }
}
