import { useState, useRef, useEffect, useCallback } from "react";
import Papa from "papaparse";
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from "recharts";

// ─── Color palette matching the deck ────────────────────────────────────────
const TEAL   = "#00C9A7";
const NAVY   = "#0D1B2A";
const CARD   = "#1A2640";
const LIGHT  = "#1E2E48";
const GRAY   = "#8B9CC4";
const WHITE  = "#F0F4FF";
const GOLD   = "#F5C518";
const CORAL  = "#FF6B6B";
const INDIGO = "#6366F1";
const CHART_COLORS = [TEAL, INDIGO, GOLD, CORAL, "#A78BFA", "#34D399", "#FB923C"];

// ─── Sample CSV for demo ─────────────────────────────────────────────────────
const SAMPLE_CSV = `Month,Region,Product,Revenue,Units,Channel
Jan,North,Hotel Rooms,420000,840,Online
Jan,South,F&B,85000,1200,Direct
Jan,East,Spa,62000,310,Online
Jan,West,Hotel Rooms,310000,620,OTA
Feb,North,Hotel Rooms,480000,960,Online
Feb,South,F&B,92000,1300,Direct
Feb,East,Spa,70000,350,Online
Feb,West,Hotel Rooms,350000,700,OTA
Mar,North,Hotel Rooms,530000,1060,Online
Mar,South,F&B,110000,1550,Direct
Mar,East,Spa,78000,390,Online
Mar,West,Hotel Rooms,390000,780,OTA
Apr,North,Hotel Rooms,490000,980,OTA
Apr,South,F&B,95000,1350,Direct
Apr,East,Spa,66000,330,Online
Apr,West,Hotel Rooms,320000,640,Online
May,North,Hotel Rooms,560000,1120,Online
May,South,F&B,125000,1750,Direct
May,East,Spa,89000,445,Online
May,West,Hotel Rooms,410000,820,OTA`;

const SUGGESTIONS = [
  "Which region had the highest revenue overall?",
  "Show me monthly revenue trend",
  "What is the revenue breakdown by product?",
  "Which channel generates the most revenue?",
  "Compare North vs South region performance",
  "What are the top 3 months by revenue?",
];

// ─── Claude API call ─────────────────────────────────────────────────────────
async function askClaude(question, csvData) {
  const dataSummary = csvData.slice(0, 50).map(row =>
    Object.entries(row).map(([k, v]) => `${k}: ${v}`).join(", ")
  ).join("\n");
  const cols = Object.keys(csvData[0] || {});

  const prompt = `You are a business intelligence AI analyzing sales/hotel data.

Dataset columns: ${cols.join(", ")}
Total rows: ${csvData.length}
Sample data (first 50 rows):
${dataSummary}

User question: "${question}"

Respond with a JSON object (no markdown, no backticks) with these exact keys:
{
  "answer": "A clear, direct 2-3 sentence text answer with specific numbers from the data",
  "chartType": "bar" | "line" | "pie" | "none",
  "chartTitle": "Short chart title",
  "chartData": [{"name": "...", "value": number}, ...],
  "insight": "One bold business insight or recommendation based on the data",
  "metric": "Key metric label",
  "metricValue": "Key metric value (e.g. ₹4.2Cr or 34%)"
}

Rules:
- Calculate actual values from the data provided
- chartType "line" for trends over time, "bar" for comparisons, "pie" for distributions
- chartData max 8 items, sorted by value descending (except for line charts, keep chronological)
- All numbers should be formatted nicely (e.g. use commas, ₹ for currency)
- insight should be actionable and specific`;

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      messages: [{ role: "user", content: prompt }]
    })
  });

  const data = await response.json();
  const text = data.content?.map(b => b.text || "").join("") || "";
  try {
    const clean = text.replace(/```json|```/g, "").trim();
    return JSON.parse(clean);
  } catch {
    return { answer: text, chartType: "none", chartTitle: "", chartData: [], insight: "", metric: "", metricValue: "" };
  }
}

// ─── Chart renderer ───────────────────────────────────────────────────────────
function ChartDisplay({ type, data, title }) {
  if (!data || data.length === 0) return null;
  const clean = data.filter(d => d && d.name !== undefined && !isNaN(Number(d.value)));
  if (clean.length === 0) return null;

  const commonProps = { data: clean, margin: { top: 10, right: 20, bottom: 20, left: 20 } };
  const axisStyle = { fill: GRAY, fontSize: 11, fontFamily: "DM Mono, monospace" };
  const tooltipStyle = { backgroundColor: CARD, border: `1px solid ${TEAL}`, borderRadius: 8, color: WHITE, fontFamily: "DM Mono, monospace", fontSize: 12 };

  return (
    <div style={{ marginTop: 16 }}>
      <p style={{ color: GRAY, fontSize: 11, marginBottom: 8, fontFamily: "DM Mono, monospace", letterSpacing: 2, textTransform: "uppercase" }}>{title}</p>
      <ResponsiveContainer width="100%" height={220}>
        {type === "bar" ? (
          <BarChart {...commonProps}>
            <CartesianGrid strokeDasharray="3 3" stroke={LIGHT} vertical={false} />
            <XAxis dataKey="name" tick={axisStyle} axisLine={false} tickLine={false} />
            <YAxis tick={axisStyle} axisLine={false} tickLine={false} width={60} />
            <Tooltip contentStyle={tooltipStyle} cursor={{ fill: `${TEAL}18` }} />
            <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={60}>
              {clean.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
            </Bar>
          </BarChart>
        ) : type === "line" ? (
          <LineChart {...commonProps}>
            <CartesianGrid strokeDasharray="3 3" stroke={LIGHT} vertical={false} />
            <XAxis dataKey="name" tick={axisStyle} axisLine={false} tickLine={false} />
            <YAxis tick={axisStyle} axisLine={false} tickLine={false} width={60} />
            <Tooltip contentStyle={tooltipStyle} />
            <Line type="monotone" dataKey="value" stroke={TEAL} strokeWidth={3} dot={{ fill: TEAL, r: 5, strokeWidth: 0 }} activeDot={{ r: 7, fill: GOLD }} />
          </LineChart>
        ) : (
          <PieChart>
            <Pie data={clean} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} innerRadius={45} paddingAngle={3} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false} style={{ fontSize: 10, fill: WHITE, fontFamily: "DM Mono, monospace" }}>
              {clean.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} />
          </PieChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function DataTalk() {
  const [csvData, setCsvData] = useState(null);
  const [fileName, setFileName] = useState("");
  const [messages, setMessages] = useState([]);
  const [input, setInput]  = useState("");
  const [loading, setLoading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(true);
  const chatEndRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const loadCSV = useCallback((text, name) => {
    const result = Papa.parse(text, { header: true, skipEmptyLines: true, dynamicTyping: true });
    if (result.data?.length > 0) {
      setCsvData(result.data);
      setFileName(name);
      setMessages([{
        role: "system",
        text: `✓ Loaded **${name}** — ${result.data.length} rows, ${Object.keys(result.data[0]).length} columns: ${Object.keys(result.data[0]).join(", ")}. Ask me anything about your data.`,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      }]);
      setShowSuggestions(true);
    }
  }, []);

  const loadSample = () => loadCSV(SAMPLE_CSV, "lemon_tree_sales_data.csv");

  const handleFile = (file) => {
    if (!file || !file.name.endsWith(".csv")) return;
    const reader = new FileReader();
    reader.onload = e => loadCSV(e.target.result, file.name);
    reader.readAsText(file);
  };

  const handleDrop = (e) => {
    e.preventDefault(); setDragOver(false);
    handleFile(e.dataTransfer.files[0]);
  };

  const sendMessage = async (text) => {
    const q = text || input.trim();
    if (!q || !csvData) return;
    setInput(""); setLoading(true); setShowSuggestions(false);
    setMessages(m => [...m, { role: "user", text: q, time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) }]);
    try {
      const result = await askClaude(q, csvData);
      setMessages(m => [...m, { role: "assistant", ...result, time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) }]);
    } catch (e) {
      setMessages(m => [...m, { role: "assistant", answer: "Sorry, I couldn't process that. Please try again.", chartType: "none", time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) }]);
    }
    setLoading(false);
  };

  // ─── Styles ───────────────────────────────────────────────────────────────
  const styles = {
    app: { minHeight: "100vh", background: NAVY, fontFamily: "'DM Sans', 'Segoe UI', sans-serif", display: "flex", flexDirection: "column" },
    header: { padding: "14px 24px", borderBottom: `1px solid ${LIGHT}`, display: "flex", alignItems: "center", gap: 12, background: `${CARD}dd`, backdropFilter: "blur(12px)", position: "sticky", top: 0, zIndex: 10 },
    logo: { display: "flex", alignItems: "center", gap: 8 },
    logoIcon: { width: 34, height: 34, background: `linear-gradient(135deg, ${TEAL}, ${INDIGO})`, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 },
    logoText: { fontSize: 17, fontWeight: 800, color: WHITE, letterSpacing: -0.3 },
    logoSub: { fontSize: 10, color: GRAY, letterSpacing: 2, textTransform: "uppercase", fontFamily: "DM Mono, monospace" },
    badge: { marginLeft: "auto", padding: "3px 10px", borderRadius: 20, background: `${TEAL}22`, border: `1px solid ${TEAL}55`, color: TEAL, fontSize: 10, fontFamily: "DM Mono, monospace", letterSpacing: 1 },
    main: { flex: 1, display: "flex", maxWidth: 900, margin: "0 auto", width: "100%", padding: "0 16px" },
    sidebar: { width: 220, paddingTop: 24, paddingRight: 16, borderRight: `1px solid ${LIGHT}`, flexShrink: 0 },
    chat: { flex: 1, display: "flex", flexDirection: "column", paddingTop: 24, paddingLeft: 20 },
    dropZone: { border: `2px dashed ${dragOver ? TEAL : LIGHT}`, borderRadius: 14, padding: "20px 14px", textAlign: "center", cursor: "pointer", background: dragOver ? `${TEAL}08` : `${CARD}88`, transition: "all 0.2s", marginBottom: 16 },
    sideLabel: { fontSize: 10, fontFamily: "DM Mono, monospace", color: GRAY, letterSpacing: 2, textTransform: "uppercase", marginBottom: 8, marginTop: 16 },
    fileChip: { display: "flex", alignItems: "center", gap: 6, padding: "6px 10px", background: `${TEAL}18`, border: `1px solid ${TEAL}44`, borderRadius: 8, fontSize: 11, color: TEAL, fontFamily: "DM Mono, monospace", wordBreak: "break-all" },
    statRow: { display: "flex", flexDirection: "column", gap: 8, marginTop: 4 },
    statCard: { padding: "8px 10px", background: CARD, borderRadius: 8, border: `1px solid ${LIGHT}` },
    statVal: { fontSize: 18, fontWeight: 800, color: TEAL, lineHeight: 1 },
    statLbl: { fontSize: 10, color: GRAY, marginTop: 2, fontFamily: "DM Mono, monospace" },
    msgList: { flex: 1, overflowY: "auto", paddingBottom: 12 },
    msg: (role) => ({
      marginBottom: 16,
      display: "flex",
      flexDirection: role === "user" ? "row-reverse" : "row",
      alignItems: "flex-start",
      gap: 10,
    }),
    avatar: (role) => ({
      width: 30, height: 30, borderRadius: 8, flexShrink: 0,
      background: role === "user" ? `${INDIGO}44` : role === "system" ? `${GOLD}33` : `${TEAL}33`,
      border: `1px solid ${role === "user" ? INDIGO : role === "system" ? GOLD : TEAL}55`,
      display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14,
    }),
    bubble: (role) => ({
      maxWidth: "82%",
      padding: "12px 16px",
      borderRadius: role === "user" ? "16px 4px 16px 16px" : "4px 16px 16px 16px",
      background: role === "user" ? `${INDIGO}33` : role === "system" ? `${GOLD}14` : CARD,
      border: `1px solid ${role === "user" ? `${INDIGO}44` : role === "system" ? `${GOLD}33` : LIGHT}`,
      color: WHITE, fontSize: 14, lineHeight: 1.6,
    }),
    answerText: { color: WHITE, fontSize: 14, lineHeight: 1.7, marginBottom: 10 },
    insightBox: { marginTop: 12, padding: "10px 12px", background: `${TEAL}12`, border: `1px solid ${TEAL}33`, borderRadius: 8, fontSize: 12, color: TEAL, lineHeight: 1.6 },
    metricBox: { display: "inline-flex", flexDirection: "column", padding: "8px 14px", background: `${GOLD}14`, border: `1px solid ${GOLD}44`, borderRadius: 8, marginBottom: 10 },
    metricVal: { fontSize: 22, fontWeight: 800, color: GOLD, lineHeight: 1 },
    metricLbl: { fontSize: 10, color: GRAY, fontFamily: "DM Mono, monospace", marginTop: 2 },
    inputArea: { paddingTop: 12, borderTop: `1px solid ${LIGHT}` },
    suggestions: { display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 },
    pill: { padding: "5px 12px", borderRadius: 20, background: `${TEAL}14`, border: `1px solid ${TEAL}33`, color: TEAL, fontSize: 11, cursor: "pointer", transition: "all 0.15s", fontFamily: "DM Mono, monospace" },
    inputRow: { display: "flex", gap: 8 },
    input: { flex: 1, padding: "12px 16px", background: CARD, border: `1px solid ${LIGHT}`, borderRadius: 12, color: WHITE, fontSize: 14, outline: "none", fontFamily: "DM Sans, sans-serif" },
    sendBtn: { padding: "12px 18px", background: loading ? LIGHT : `linear-gradient(135deg, ${TEAL}, ${INDIGO})`, border: "none", borderRadius: 12, color: loading ? GRAY : NAVY, cursor: loading ? "default" : "pointer", fontWeight: 700, fontSize: 14, transition: "all 0.2s" },
    empty: { flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", padding: 32 },
    emptyIcon: { fontSize: 48, marginBottom: 16 },
    loadingDots: { display: "flex", gap: 4, alignItems: "center", padding: "8px 0" },
    timeStamp: { fontSize: 10, color: GRAY, fontFamily: "DM Mono, monospace", marginTop: 4, opacity: 0.6 },
  };

  const stats = csvData ? [
    { val: csvData.length, lbl: "Rows" },
    { val: Object.keys(csvData[0]).length, lbl: "Columns" },
    { val: messages.filter(m => m.role === "user").length, lbl: "Queries" },
  ] : [];

  return (
    <div style={styles.app}>
      {/* Header */}
      <div style={styles.header}>
        <div style={styles.logo}>
          <div style={styles.logoIcon}>🐇</div>
          <div>
            <div style={styles.logoText}>DataTalk</div>
            <div style={styles.logoSub}>Conversational Analytics MVP</div>
          </div>
        </div>
        <div style={styles.badge}>LIVE PROTOTYPE</div>
      </div>

      <div style={styles.main}>
        {/* Sidebar */}
        <div style={styles.sidebar}>
          <p style={{ ...styles.sideLabel, marginTop: 0 }}>Data Source</p>

          <div
            style={styles.dropZone}
            onDragOver={e => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <div style={{ fontSize: 22, marginBottom: 6 }}>📂</div>
            <div style={{ color: dragOver ? TEAL : GRAY, fontSize: 12 }}>Drop CSV here</div>
            <div style={{ color: GRAY, fontSize: 10, marginTop: 2, fontFamily: "DM Mono, monospace" }}>or click to browse</div>
            <input ref={fileInputRef} type="file" accept=".csv" style={{ display: "none" }} onChange={e => handleFile(e.target.files[0])} />
          </div>

          <button
            onClick={loadSample}
            style={{ width: "100%", padding: "9px", background: `${TEAL}18`, border: `1px solid ${TEAL}44`, borderRadius: 10, color: TEAL, fontSize: 12, cursor: "pointer", fontFamily: "DM Mono, monospace", letterSpacing: 0.5, marginBottom: 4 }}
          >
            ✨ Load Sample Data
          </button>
          <p style={{ color: GRAY, fontSize: 10, textAlign: "center", fontFamily: "DM Mono, monospace" }}>Hotel revenue dataset</p>

          {csvData && (
            <>
              <p style={styles.sideLabel}>Loaded File</p>
              <div style={styles.fileChip}>📄 {fileName}</div>
              <p style={styles.sideLabel}>Stats</p>
              <div style={styles.statRow}>
                {stats.map(s => (
                  <div key={s.lbl} style={styles.statCard}>
                    <div style={styles.statVal}>{s.val}</div>
                    <div style={styles.statLbl}>{s.lbl}</div>
                  </div>
                ))}
              </div>
            </>
          )}

          <p style={{ ...styles.sideLabel, marginTop: 20 }}>Columns</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {csvData && Object.keys(csvData[0]).map(col => (
              <div key={col} style={{ fontSize: 11, color: GRAY, fontFamily: "DM Mono, monospace", padding: "3px 0", borderBottom: `1px solid ${LIGHT}` }}>
                {col}
              </div>
            ))}
          </div>
        </div>

        {/* Chat Panel */}
        <div style={styles.chat}>
          {!csvData ? (
            <div style={styles.empty}>
              <div style={styles.emptyIcon}>🐇</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: WHITE, marginBottom: 8 }}>Talk to your data</div>
              <div style={{ color: GRAY, fontSize: 14, maxWidth: 320, lineHeight: 1.7 }}>Upload a CSV or load the sample hotel data to start having a conversation with your business intelligence.</div>
              <button onClick={loadSample} style={{ marginTop: 20, padding: "12px 28px", background: `linear-gradient(135deg, ${TEAL}, ${INDIGO})`, border: "none", borderRadius: 12, color: NAVY, fontSize: 14, fontWeight: 700, cursor: "pointer" }}>
                ✨ Try Sample Data →
              </button>
            </div>
          ) : (
            <>
              <div style={styles.msgList}>
                {messages.map((msg, i) => (
                  <div key={i} style={styles.msg(msg.role)}>
                    <div style={styles.avatar(msg.role)}>
                      {msg.role === "user" ? "👤" : msg.role === "system" ? "📂" : "🐇"}
                    </div>
                    <div>
                      <div style={styles.bubble(msg.role)}>
                        {msg.role === "system" && (
                          <div style={{ color: GOLD, fontSize: 13, lineHeight: 1.6 }}>
                            {msg.text.replace(/\*\*(.*?)\*\*/g, (_, t) => t)}
                          </div>
                        )}
                        {msg.role === "user" && <div>{msg.text}</div>}
                        {msg.role === "assistant" && (
                          <div>
                            {msg.metricValue && (
                              <div style={styles.metricBox}>
                                <div style={styles.metricVal}>{msg.metricValue}</div>
                                <div style={styles.metricLbl}>{msg.metric}</div>
                              </div>
                            )}
                            <div style={styles.answerText}>{msg.answer}</div>
                            {msg.chartType && msg.chartType !== "none" && msg.chartData?.length > 0 && (
                              <ChartDisplay type={msg.chartType} data={msg.chartData} title={msg.chartTitle} />
                            )}
                            {msg.insight && (
                              <div style={styles.insightBox}>
                                💡 <strong>Insight:</strong> {msg.insight}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      <div style={{ ...styles.timeStamp, textAlign: msg.role === "user" ? "right" : "left" }}>{msg.time}</div>
                    </div>
                  </div>
                ))}

                {loading && (
                  <div style={styles.msg("assistant")}>
                    <div style={styles.avatar("assistant")}>🐇</div>
                    <div style={styles.bubble("assistant")}>
                      <div style={styles.loadingDots}>
                        {[0, 1, 2].map(d => (
                          <div key={d} style={{ width: 8, height: 8, borderRadius: "50%", background: TEAL, animation: `bounce 1.2s ease-in-out ${d * 0.2}s infinite` }} />
                        ))}
                        <span style={{ color: GRAY, fontSize: 12, marginLeft: 6, fontFamily: "DM Mono, monospace" }}>analyzing your data...</span>
                      </div>
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              <div style={styles.inputArea}>
                {showSuggestions && (
                  <div style={styles.suggestions}>
                    {SUGGESTIONS.map((s, i) => (
                      <button
                        key={i}
                        style={styles.pill}
                        onClick={() => sendMessage(s)}
                        onMouseOver={e => e.target.style.background = `${TEAL}28`}
                        onMouseOut={e => e.target.style.background = `${TEAL}14`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
                <div style={styles.inputRow}>
                  <input
                    style={styles.input}
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    placeholder="Ask a question about your data... e.g. 'Which region had the highest revenue in Q1?'"
                    onKeyDown={e => e.key === "Enter" && sendMessage()}
                    onFocus={e => e.target.style.borderColor = TEAL}
                    onBlur={e => e.target.style.borderColor = LIGHT}
                  />
                  <button
                    style={styles.sendBtn}
                    onClick={() => sendMessage()}
                    disabled={loading}
                  >
                    {loading ? "..." : "→"}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;700;800&family=DM+Mono:wght@400;500&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: ${NAVY}; }
        ::-webkit-scrollbar-thumb { background: ${LIGHT}; border-radius: 4px; }
        @keyframes bounce {
          0%, 80%, 100% { transform: translateY(0); }
          40% { transform: translateY(-6px); }
        }
      `}</style>
    </div>
  );
}
