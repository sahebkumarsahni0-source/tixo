import React, { useEffect, useState } from "react";
import { adminApi } from "./api";

const TABS = [
  "Analytics",
  "Send Notifications",
  "AI Moderation Queue",
  "Appeals",
  "Blue Tick Requests",
  "Users & Bans",
  "Reports",
  "Moderation Logs",
  "Platform Settings",
];

const cardStyle = {
  background: "#1e293b",
  borderRadius: 12,
  padding: 16,
  border: "1px solid #334155",
  marginBottom: 14,
};

const btnStyle = (bg = "#3b82f6") => ({
  background: bg,
  color: "#fff",
  border: "none",
  padding: "8px 14px",
  borderRadius: 8,
  cursor: "pointer",
  fontWeight: 600,
  marginRight: 8,
});

const inputStyle = {
  width: "100%",
  padding: 10,
  marginBottom: 10,
  borderRadius: 8,
  border: "1px solid #475569",
  background: "#0f172a",
  color: "#fff",
  boxSizing: "border-box",
};

const tierBadge = (tier) => {
  if (tier === "blue") return "🔵 Blue Tick (10K+)";
  if (tier === "red") return "🔴 Red Tick (5K+)";
  if (tier === "ujla_blue") return "🩵 Ujla Blue Tick (1K+)";
  return "No Badge";
};

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("admin_access_token") || "");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [tab, setTab] = useState("Analytics");

  const [analytics, setAnalytics] = useState(null);
  const [modQueue, setModQueue] = useState([]);
  const [appeals, setAppeals] = useState([]);
  const [blueTicks, setBlueTicks] = useState([]);
  const [users, setUsers] = useState([]);
  const [reports, setReports] = useState([]);
  const [logs, setLogs] = useState([]);
  const [settings, setSettings] = useState(null);

  // Admin Custom Notification State
  const [notifTarget, setNotifTarget] = useState("user");
  const [notifUserId, setNotifUserId] = useState("");
  const [notifTitle, setNotifTitle] = useState("");
  const [notifBody, setNotifBody] = useState("");
  const [notifStatus, setNotifStatus] = useState("");

  const loadTab = async (activeTab) => {
    try {
      if (activeTab === "Analytics") setAnalytics((await adminApi.getAnalytics()).data);
      if (activeTab === "Send Notifications") setUsers((await adminApi.getUsers()).data.results || []);
      if (activeTab === "AI Moderation Queue") setModQueue((await adminApi.getModerationQueue()).data.results || []);
      if (activeTab === "Appeals") setAppeals((await adminApi.getAppeals()).data.results || []);
      if (activeTab === "Blue Tick Requests") setBlueTicks((await adminApi.getBlueTickRequests()).data.results || []);
      if (activeTab === "Users & Bans") setUsers((await adminApi.getUsers()).data.results || []);
      if (activeTab === "Reports") setReports((await adminApi.getReports()).data.results || []);
      if (activeTab === "Moderation Logs") setLogs((await adminApi.getModerationLogs()).data.results || []);
      if (activeTab === "Platform Settings") setSettings((await adminApi.getSettings()).data);
    } catch (e) {
      if (e.response?.status === 401 || e.response?.status === 403) {
        localStorage.removeItem("admin_access_token");
        setToken("");
      }
    }
  };

  useEffect(() => {
    if (token) loadTab(tab);
  }, [token, tab]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError("");
    try {
      const res = await adminApi.login(username, password);
      if (!res.data.user?.is_staff) {
        setAuthError("Admin staff privileges required.");
        return;
      }
      localStorage.setItem("admin_access_token", res.data.tokens.access);
      setToken(res.data.tokens.access);
    } catch (err) {
      setAuthError(err.response?.data?.detail || "Login failed");
    }
  };

  const handleSendNotification = async (e) => {
    e.preventDefault();
    setNotifStatus("");
    try {
      const res = await adminApi.sendNotification({
        target: notifTarget,
        user_id: notifTarget === "user" ? notifUserId : undefined,
        title: notifTitle,
        body: notifBody,
      });
      setNotifStatus(`Sent to ${res.data.sent_count} creator(s) successfully.`);
      setNotifTitle("");
      setNotifBody("");
    } catch (err) {
      setNotifStatus(err.response?.data?.detail || "Failed to send notification.");
    }
  };

  if (!token) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh" }}>
        <form onSubmit={handleLogin} style={{ ...cardStyle, width: 360 }}>
          <h2 style={{ marginTop: 0 }}>Tixo Admin Login</h2>
          {authError && <p style={{ color: "#f87171" }}>{authError}</p>}
          <input placeholder="Admin username or email" value={username} onChange={(e) => setUsername(e.target.value)} style={inputStyle} />
          <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} style={inputStyle} />
          <button type="submit" style={{ ...btnStyle("#ec4899"), width: "100%" }}>Sign In</button>
        </form>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", minHeight: "100vh" }}>
      <aside style={{ width: 240, background: "#020617", padding: 20, borderRight: "1px solid #1e293b" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}><img src="/tixo_logo.png" alt="Tixo" style={{ width: 36, height: 36, borderRadius: 8 }} /><h2 style={{ color: "#ec4899", margin: 0 }}>Tixo Admin</h2></div>
        {TABS.map((t) => (
          <div
            key={t}
            onClick={() => setTab(t)}
            style={{
              padding: "10px 12px",
              borderRadius: 8,
              cursor: "pointer",
              marginBottom: 6,
              background: tab === t ? "#1e293b" : "transparent",
              fontWeight: tab === t ? 700 : 400,
            }}
          >
            {t}
          </div>
        ))}
        <button
          onClick={() => {
            localStorage.removeItem("admin_access_token");
            setToken("");
          }}
          style={{ ...btnStyle("#475569"), marginTop: 20, width: "100%" }}
        >
          Logout
        </button>
      </aside>

      <main style={{ flex: 1, padding: 28 }}>
        <h1 style={{ marginTop: 0 }}>{tab}</h1>

        {tab === "Analytics" && analytics && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
            {Object.entries(analytics).map(([k, v]) => (
              <div key={k} style={cardStyle}>
                <div style={{ color: "#94a3b8", fontSize: 12, textTransform: "uppercase" }}>{k.replaceAll("_", " ")}</div>
                <div style={{ fontSize: 26, fontWeight: 700, marginTop: 6 }}>{String(v)}</div>
              </div>
            ))}
          </div>
        )}

        {tab === "Send Notifications" && (
          <form onSubmit={handleSendNotification} style={{ ...cardStyle, maxWidth: 540 }}>
            <h3 style={{ marginTop: 0 }}>Send Custom Notification to Creator(s)</h3>
            <select value={notifTarget} onChange={(e) => setNotifTarget(e.target.value)} style={inputStyle}>
              <option value="user">Specific Creator</option>
              <option value="creators">All Creators (with Reels)</option>
              <option value="verified">Verified Creators (Ujla Blue / Red / Blue Tick)</option>
              <option value="all">All Users</option>
            </select>
            {notifTarget === "user" && (
              <select value={notifUserId} onChange={(e) => setNotifUserId(e.target.value)} style={inputStyle} required>
                <option value="">-- Select Creator --</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>@{u.username} ({u.followers_count} followers)</option>
                ))}
              </select>
            )}
            <input placeholder="Notification Title" value={notifTitle} onChange={(e) => setNotifTitle(e.target.value)} style={inputStyle} required />
            <textarea placeholder="Write your message for the creator's notification inbox & FCM push..." value={notifBody} onChange={(e) => setNotifBody(e.target.value)} rows={4} style={inputStyle} required />
            <button type="submit" style={btnStyle("#ec4899")}>Send Notification</button>
            {notifStatus && <p style={{ color: "#34d399", marginTop: 10 }}>{notifStatus}</p>}
          </form>
        )}

        {tab === "AI Moderation Queue" && modQueue.map((item) => (
          <div key={item.id} style={cardStyle}>
            <div><strong>@{item.creator_username}</strong> — {item.video_caption || "(No caption)"}</div>
            <div style={{ color: "#fbbf24", margin: "6px 0" }}>
              Risk: {item.overall_risk_score} (Visual: {item.visual_score}, Audio: {item.audio_score}, Text: {item.text_score}) | Labels: {(item.detected_labels || []).join(", ") || "none"}
            </div>
            <button style={btnStyle("#10b981")} onClick={async () => { await adminApi.decideModeration(item.video, "approve"); loadTab(tab); }}>Approve & Publish</button>
            <button style={btnStyle("#ef4444")} onClick={async () => { await adminApi.decideModeration(item.video, "reject", "Policy violation"); loadTab(tab); }}>Reject</button>
          </div>
        ))}

        {tab === "Appeals" && appeals.map((a) => (
          <div key={a.id} style={cardStyle}>
            <div><strong>@{a.username}</strong> — {a.video_caption}</div>
            <p>Reason: {a.reason}</p>
            <button style={btnStyle("#10b981")} onClick={async () => { await adminApi.decideAppeal(a.id, "approve", "Appeal accepted"); loadTab(tab); }}>Restore Reel</button>
            <button style={btnStyle("#ef4444")} onClick={async () => { await adminApi.decideAppeal(a.id, "reject", "Violation confirmed"); loadTab(tab); }}>Deny Appeal</button>
          </div>
        ))}

        {tab === "Blue Tick Requests" && blueTicks.map((b) => (
          <div key={b.id} style={cardStyle}>
            <div><strong>@{b.username}</strong> ({b.category}) — {b.document_type}: {b.document_number_masked}</div>
            <p>{b.reason}</p>
            <button style={btnStyle("#3b82f6")} onClick={async () => { await adminApi.decideBlueTick(b.id, "approve", "Verified"); loadTab(tab); }}>Approve Blue Tick ✓</button>
            <button style={btnStyle("#ef4444")} onClick={async () => { await adminApi.decideBlueTick(b.id, "reject", "Insufficient proof"); loadTab(tab); }}>Reject</button>
          </div>
        ))}

        {tab === "Users & Bans" && users.map((u) => (
          <div key={u.id} style={cardStyle}>
            <div>
              <strong>@{u.username}</strong> • {tierBadge(u.verification_tier)} | Followers: {u.followers_count} | Strikes: {u.strike_count} | Status: {u.is_banned ? "BANNED" : "Active"}
            </div>
            <div style={{ marginTop: 8 }}>
              {!u.is_banned ? (
                <button style={btnStyle("#ef4444")} onClick={async () => { await adminApi.userAction(u.id, "ban", "Admin ban"); loadTab(tab); }}>Ban User</button>
              ) : (
                <button style={btnStyle("#10b981")} onClick={async () => { await adminApi.userAction(u.id, "unban"); loadTab(tab); }}>Unban</button>
              )}
              <button style={btnStyle("#f59e0b")} onClick={async () => { await adminApi.userAction(u.id, "suspend", "7-day suspension"); loadTab(tab); }}>Suspend 7d</button>
            </div>
          </div>
        ))}

        {tab === "Reports" && reports.map((r) => (
          <div key={r.id} style={cardStyle}>
            <div><strong>{r.target_type}</strong> ({r.status}) — {r.reason}</div>
            <p>{r.details}</p>
            {r.status === "open" && (
              <button style={btnStyle("#10b981")} onClick={async () => { await adminApi.resolveReport(r.id, "resolved"); loadTab(tab); }}>Mark Resolved</button>
            )}
          </div>
        ))}

        {tab === "Moderation Logs" && logs.map((l) => (
          <div key={l.id} style={cardStyle}>
            <div><strong>{l.action}</strong> by {l.actor_username} ({l.actor_type}) — {l.previous_status} → {l.new_status} (Risk: {l.risk_score})</div>
          </div>
        ))}

        {tab === "Platform Settings" && settings && (
          <div style={cardStyle}>
            <p>Coin to INR Rate: <strong>1 Coin = ₹{settings.coin_inr_rate}</strong></p>
            <p>Platform Gift Commission: <strong>{settings.gift_commission_percent}%</strong></p>
            <p>AI Auto-Reject Threshold: <strong>{settings.ai_auto_reject_threshold}</strong></p>
            <p>AI Human Review Threshold: <strong>{settings.ai_human_review_threshold}</strong></p>
            <p>Auto-Badge Rules: <strong>1K+ Ujla Blue • 5K+ Red • 10K+ Blue Tick</strong></p>
          </div>
        )}
      </main>
    </div>
  );
}
