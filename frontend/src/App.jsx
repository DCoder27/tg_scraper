
import { useState, useEffect } from "react";
import {
  Search,
  Radio,
  Hash,
  Activity,
  Download,
  Settings,
  LayoutDashboard,
  MessageSquare,
  Eye,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from "lucide-react";
import "./App.css";

const API_URL = "";

function App() {
  const [channels, setChannels] = useState("clashreport, OSINTdefender");
  const [keywords, setKeywords] = useState("Ukraine, Russia");
  const [matchMode, setMatchMode] = useState("any");
  const [maxPages, setMaxPages] = useState(2);
  const [maxResults, setMaxResults] = useState(20);

  const [apiOnline, setApiOnline] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searchData, setSearchData] = useState(null);
  const [csvFile, setCsvFile] = useState(null);

  useEffect(() => {
    checkApi();
  }, []);

  async function checkApi() {
    try {
      const response = await fetch(`${API_URL}/health`);
      setApiOnline(response.ok);
    } catch {
      setApiOnline(false);
    }
  }

  async function handleSearch(event) {
    event.preventDefault();

    const channelList = channels
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    const keywordList = keywords
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    if (!channelList.length || !keywordList.length) {
      setError("Please enter at least one channel and one keyword.");
      return;
    }

    setLoading(true);
    setError("");
    setSearchData(null);
    setCsvFile(null);

    try {
      const response = await fetch(`${API_URL}/api/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channels: channelList,
          keywords: keywordList,
          matchMode,
          maxPages: Number(maxPages),
          maxResults: Number(maxResults),
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Search failed.");
      }

      setSearchData(result.data);
      setCsvFile(result.csvFile);
    } catch (err) {
      setError(err.message || "Unable to connect to the API.");
    } finally {
      setLoading(false);
    }
  }

  const results = searchData
    ? Object.values(searchData.channels || {}).flatMap(
        (channel) => channel.results || [],
      )
    : [];

  // Calculate total posts scanned across all channels.
  const postsScanned = searchData
    ? Object.values(searchData.channels || {}).reduce(
        (total, channel) =>
          total + (Number(channel.telegramPostsSeen) || 0),
        0,
      )
    : 0;

  function downloadCsv() {
    if (!results.length) return;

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

    const escapeCsv = (value) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;

    const rows = results.map((post) =>
      headers.map((header) => {
        const value = post[header];
        return escapeCsv(
          Array.isArray(value) ? value.join(", ") : value,
        );
      }),
    );

    const csv = [
      headers.join(","),
      ...rows.map((row) => row.join(",")),
    ].join("\n");

    const blob = new Blob([csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download =
      csvFile?.filename || "telegram-search-results.csv";

    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Radio size={23} />
          </div>
          <div>
            <h2>TeleScrape</h2>
            <span>INTELLIGENCE PLATFORM</span>
          </div>
        </div>

        <div className="nav-label">WORKSPACE</div>

        <div className="nav-item active">
          <LayoutDashboard size={18} />
          Dashboard
        </div>

        <div className="nav-item">
          <MessageSquare size={18} />
          Telegram Search
        </div>

        <div className="nav-item">
          <Activity size={18} />
          Activity
        </div>

        <div className="sidebar-bottom">
          <div className="nav-item">
            <Settings size={18} />
            Settings
          </div>

          <div className="profile">
            <div className="avatar">TS</div>
            <div>
              <strong>Scraper Workspace</strong>
              <span>Local environment</span>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <span className="breadcrumb">Workspace /</span>
            <strong> Dashboard</strong>
          </div>

          <div className="api-indicator">
            <span
              className={`status-dot ${
                apiOnline ? "online" : "offline"
              }`}
            />
            API {apiOnline ? "Connected" : "Disconnected"}

            <button className="refresh-btn" onClick={checkApi}>
              ↻
            </button>
          </div>
        </header>

        <section className="page-heading">
          <div>
            <div className="eyebrow">TELEGRAM INTELLIGENCE</div>
            <h1>Search Dashboard</h1>
            <p>
              Search public Telegram channels and discover relevant messages.
            </p>
          </div>

          <div className="live-tag">
            <span className="status-dot online" /> LIVE WORKSPACE
          </div>
        </section>

        <section className="search-panel">
          <div className="section-title">
            <div className="section-icon">
              <Search size={19} />
            </div>

            <div>
              <h2>Configure Search</h2>
              <p>
                Define your channels, keywords and search parameters.
              </p>
            </div>
          </div>

          <form onSubmit={handleSearch}>
            <div className="form-grid">
              <div className="field">
                <label>
                  <Radio size={15} /> TELEGRAM CHANNELS
                </label>

                <input
                  value={channels}
                  onChange={(e) => setChannels(e.target.value)}
                  placeholder="channel1, channel2"
                />

                <small>
                  Separate multiple channel names with commas.
                </small>
              </div>

              <div className="field">
                <label>
                  <Hash size={15} /> SEARCH KEYWORDS
                </label>

                <input
                  value={keywords}
                  onChange={(e) => setKeywords(e.target.value)}
                  placeholder="Ukraine, Russia"
                />

                <small>
                  Separate multiple keywords with commas.
                </small>
              </div>

              <div className="field">
                <label>MATCH MODE</label>

                <select
                  value={matchMode}
                  onChange={(e) => setMatchMode(e.target.value)}
                >
                  <option value="any">Any keyword</option>
                  <option value="phrase">Exact phrase</option>
                  <option value="all-words">All words</option>
                </select>
              </div>

              <div className="field">
                <label>MAX PAGES</label>

                <input
                  type="number"
                  min="1"
                  value={maxPages}
                  onChange={(e) => setMaxPages(e.target.value)}
                />
              </div>

              <div className="field">
                <label>MAX RESULTS</label>

                <input
                  type="number"
                  min="1"
                  value={maxResults}
                  onChange={(e) => setMaxResults(e.target.value)}
                />
              </div>
            </div>

            {error && (
              <div className="error-message">
                <AlertCircle size={17} /> {error}
              </div>
            )}

            <div className="form-footer">
              <span className="form-note">
                <CheckCircle2 size={15} /> Search public Telegram channels
              </span>

              <button
                className="search-button"
                type="submit"
                disabled={loading}
              >
                {loading ? (
                  <Loader2 className="spin" size={17} />
                ) : (
                  <Search size={17} />
                )}

                {loading ? "Searching..." : "Start Search"}
              </button>
            </div>
          </form>
        </section>

        <section className="stats-grid">
          <StatCard
            icon={<Radio />}
            label="CHANNELS"
            value={searchData?.totalChannels ?? "—"}
          />

          <StatCard
            icon={<Search />}
            label="TOTAL SEARCHES"
            value={searchData?.totalSearches ?? "—"}
          />

          <StatCard
            icon={<MessageSquare />}
            label="MATCHING RESULTS"
            value={searchData?.totalResults ?? "—"}
          />

          <StatCard
            icon={<Eye />}
            label="POSTS SCANNED"
            value={searchData ? postsScanned : "—"}
          />
        </section>

        <section className="results-panel">
          <div className="results-header">
            <div>
              <h2>Search Results</h2>
              <p>{results.length} matching messages found</p>
            </div>

            <button
              className="export-button"
              onClick={downloadCsv}
              disabled={!results.length}
            >
              <Download size={16} /> Export CSV
            </button>
          </div>

          {loading ? (
            <div className="empty-state">
              <Loader2 className="spin" size={30} />
              <h3>Searching Telegram channels...</h3>
              <p>
                Please wait while the scraper processes your request.
              </p>
            </div>
          ) : results.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>CHANNEL</th>
                    <th>MESSAGE</th>
                    <th>VIEWS</th>
                    <th>MATCHED KEYWORDS</th>
                    <th>DATE</th>
                    <th>LINK</th>
                  </tr>
                </thead>

                <tbody>
                  {results.map((post, index) => (
                    <tr
                      key={`${post.messageId || post.url}-${index}`}
                    >
                      <td>
                        <span className="channel-name">
                          {post.channel || "—"}
                        </span>
                      </td>

                      <td className="message-cell">
                        {post.text || "—"}
                      </td>

                      <td>{post.views ?? "—"}</td>

                      <td>
                        <div className="keyword-tags">
                          {(post.matchedKeywords || []).map((word) => (
                            <span key={word}>{word}</span>
                          ))}
                        </div>
                      </td>

                      <td>
                        {post.timestamp
                          ? new Date(post.timestamp).toLocaleDateString()
                          : "—"}
                      </td>

                      <td>
                        {post.url && (
                          <a
                            href={post.url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Open ↗
                          </a>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state">
              <div className="empty-icon">
                <MessageSquare size={25} />
              </div>

              <h3>No search results yet</h3>
              <p>
                Configure your search above and click Start Search.
              </p>
            </div>
          )}
        </section>

        {searchData && (
          <div className="execution-info">
            <span>
              <Clock size={15} /> Execution time:{" "}
              {(searchData.durationMs / 1000).toFixed(2)}s
            </span>

            <span>Status: {searchData.status}</span>

            <span>
              Pages fetched: {searchData.totalPagesFetched}
            </span>
          </div>
        )}

        <footer>
          TeleScrape · Telegram Public Channel Search · Local Development
        </footer>
      </main>
    </div>
  );
}

function StatCard({ icon, label, value }) {
  return (
    <div className="stat-card">
      <div className="stat-icon">{icon}</div>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export default App;
