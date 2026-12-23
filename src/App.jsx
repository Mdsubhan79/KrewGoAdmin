import { useCallback, useEffect, useState } from "react";
import { api, getToken, setToken } from "./api.js";
import "./styles.css";

const inr = (n) => "₹" + Number(n).toLocaleString("en-IN");
const STATUSES = ["Confirmed", "Assigned", "Accepted", "On the way", "In progress", "Completed", "Cancelled"];
const fmt = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function Login({ onDone }) {
  const [f, setF] = useState({ phone: "", password: "" });
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setBusy(true); setErr("");
    try { const d = await api("/auth/admin-login", { method: "POST", body: f }); setToken(d.token); onDone(d.user); }
    catch (x) { setErr(x.message); }
    setBusy(false);
  }
  return (
    <div className="login"><form className="panel" onSubmit={submit}>
      <div className="brand">Kaamify <span>Admin</span></div>
      <p className="muted">Sign in to manage bookings, services and customers.</p>
      <label>Mobile number</label><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} inputMode="numeric" maxLength={10} autoComplete="username" />
      <label>Password</label><input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="current-password" />
      <p className="err" role="alert">{err}</p>
      <button className="btn" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
    </form></div>
  );
}

function Dashboard({ go }) {
  const [s, setS] = useState(null); const [recent, setRecent] = useState([]);
  useEffect(() => { api("/stats").then(setS); api("/bookings").then((b) => setRecent(b.slice(0, 6))); }, []);
  const cards = s ? [["Need a captain", s.unassigned, ["Bookings", "Confirmed"], s.unassigned > 0], ["Active jobs", s.active, ["Bookings", "In progress"]], ["Completed", s.completed], ["Revenue", inr(s.revenue)], ["Total bookings", s.total, ["Bookings", ""]], ["Captains", s.captains, ["Captains"]], ["Customers", s.customers, ["Customers"]], ["Unread messages", s.unread, ["Messages"]]] : [];
  return (
    <>
      <div className="cards">{cards.map(([k, v, to, hot]) => <button className={"card" + (hot ? " hot" : "")} key={k} onClick={() => to && go(...to)}><span>{k}</span><b>{v}</b></button>)}</div>
      <div className="panel"><div className="between"><h3>Latest bookings</h3><button className="btn ghost sm" onClick={() => go("Bookings", "")}>View all</button></div>
        {!recent.length ? <p className="muted">No bookings yet.</p> : <table><tbody>{recent.map((b) => <tr key={b._id}><td>{b.code}</td><td>{b.icon} {b.serviceName}</td><td>{b.date}</td><td><span className={"pill " + b.status.replace(/ /g, "")}>{b.status}</span></td><td className="r">{inr(b.total)}</td></tr>)}</tbody></table>}
      </div>
    </>
  );
}

function Bookings({ init }) {
  const [list, setList] = useState([]); const [caps, setCaps] = useState([]); const [flt, setFlt] = useState(init || ""); const [q, setQ] = useState(""); const [err, setErr] = useState("");
  const load = useCallback(() => api("/bookings" + (flt ? "?status=" + encodeURIComponent(flt) : "")).then(setList), [flt]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api("/captains").then((c) => setCaps(c.filter((x) => !x.blocked))); }, []);
  const call = async (p, body) => { setErr(""); try { await api(p, { method: "PATCH", body }); load(); } catch (e) { setErr(e.message); } };
  const shown = list.filter((b) => !q || (b.code + b.phone + b.name).toLowerCase().includes(q.toLowerCase()));
  const sorted = (b) => [...caps].sort((x, y) => Number((y.skills || []).includes(b.service)) - Number((x.skills || []).includes(b.service)));
  return (
    <>
      <div className="bar2"><input placeholder="Search code, name or phone" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={flt} onChange={(e) => setFlt(e.target.value)} aria-label="Filter by status"><option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></div>
      <p className="err" role="alert">{err}</p>
      {!shown.length && <p className="muted">No bookings found.</p>}
      {shown.map((b) => (
        <div className="panel" key={b._id}>
          <div className="between"><b>{b.icon} {b.serviceName} · {b.code}</b><b>{inr(b.finalAmount ?? b.total)}</b></div>
          <p className="muted">{b.date}, {b.slot}{b.paymentMode && ` · Paid by ${b.paymentMode}`}{b.rating && ` · ${"★".repeat(b.rating)}`}</p><p>{b.jobs.join(", ")}</p>
          <p className="muted">{b.name} · <a href={"tel:" + b.phone}>{b.phone}</a><br />{b.address}, {b.pincode}{b.note && <><br />Note: {b.note}</>}</p>
          <div className="two">
            <div><label>Status</label><select value={b.status} onChange={(e) => call(`/bookings/${b._id}/status`, { status: e.target.value })}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></div>
            <div><label>Captain</label><select value={b.captain || ""} disabled={["Completed", "Cancelled"].includes(b.status)} onChange={(e) => call(`/bookings/${b._id}/assign`, { captainId: e.target.value })}>
              <option value="">Not assigned</option>{sorted(b).map((c) => <option key={c._id} value={c._id}>{c.name}{c.city ? ` · ${c.city}` : ""}{(c.skills || []).includes(b.service) ? " ✓ skill" : ""}{c.available ? "" : " (offline)"}</option>)}</select></div>
          </div>
        </div>))}
    </>
  );
}

function Captains() {
  const [list, setList] = useState([]); const [svcs, setSvcs] = useState([]); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const blank = { name: "", phone: "", password: "", city: "", skills: [] };
  const [f, setF] = useState(blank); const [id, setId] = useState(null);
  const load = useCallback(() => api("/captains").then(setList), []);
  useEffect(() => { load(); api("/services/all").then(setSvcs); }, [load]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggle = (sid) => setF({ ...f, skills: f.skills.includes(sid) ? f.skills.filter((x) => x !== sid) : [...f.skills, sid] });
  const reset = () => { setId(null); setF(blank); setErr(""); };
  const edit = (c) => { setId(c._id); setF({ name: c.name, phone: c.phone, password: "", city: c.city || "", skills: c.skills || [] }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  async function submit(e) {
    e.preventDefault(); setErr(""); setBusy(true);
    try { await api(id ? "/captains/" + id : "/captains", { method: id ? "PUT" : "POST", body: id ? { ...f, password: f.password || undefined } : f }); reset(); load(); } catch (x) { setErr(x.message); }
    setBusy(false);
  }
  const block = async (c) => { await api("/captains/" + c._id, { method: "PUT", body: { blocked: !c.blocked } }); load(); };
  return (
    <>
      <form className="panel" onSubmit={submit}>
        <h3>{id ? "Edit captain" : "Add a captain"}</h3>
        <div className="two"><div><label>Name</label><input value={f.name} onChange={set("name")} /></div><div><label>Mobile (login ID)</label><input value={f.phone} onChange={set("phone")} inputMode="numeric" maxLength={10} disabled={!!id} /></div></div>
        <div className="two"><div><label>{id ? "New password (leave empty to keep)" : "Password (8+ characters)"}</label><input type="text" value={f.password} onChange={set("password")} autoComplete="off" /></div><div><label>City</label><input value={f.city} onChange={set("city")} /></div></div>
        <label>Services this captain can do</label>
        <div className="chips">{svcs.map((s) => <label key={s._id} className={"chip" + (f.skills.includes(s._id) ? " on" : "")}><input type="checkbox" checked={f.skills.includes(s._id)} onChange={() => toggle(s._id)} /> {s.icon} {s.name}</label>)}</div>
        <p className="err" role="alert">{err}</p>
        <button className="btn" disabled={busy}>{busy ? "Saving…" : id ? "Save changes" : "Create captain"}</button> {id && <button type="button" className="btn ghost" onClick={reset}>Cancel</button>}
      </form>
      {!list.length && <p className="muted">No captains yet. Add one above, then assign bookings to them.</p>}
      {list.map((c) => (
        <div className="panel between" key={c._id}>
          <div><b>{c.name}</b> <span className={"pill " + (c.blocked ? "Cancelled" : c.available ? "Completed" : "Assigned")}>{c.blocked ? "Disabled" : c.available ? "Online" : "Offline"}</span>
            <div className="muted"><a href={"tel:" + c.phone}>{c.phone}</a>{c.city && ` · ${c.city}`}</div>
            <div className="muted">{c.jobs} jobs · {inr(c.earned)} collected{c.rating && ` · ★ ${c.rating}`}</div></div>
          <div><button className="btn ghost sm" onClick={() => edit(c)}>Edit</button> <button className={"btn sm " + (c.blocked ? "" : "danger")} onClick={() => block(c)}>{c.blocked ? "Enable" : "Disable"}</button></div>
        </div>))}
    </>
  );
}

function Services() {
  const blank = { name: "", icon: "🛠️", desc: "", tasks: "", active: true };
  const [list, setList] = useState([]); const [f, setF] = useState(blank); const [id, setId] = useState(null);
  const [file, setFile] = useState(null); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const load = useCallback(() => api("/services/all").then(setList), []);
  useEffect(() => { load(); }, [load]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const edit = (s) => { setId(s._id); setFile(null); setF({ name: s.name, icon: s.icon, desc: s.desc || "", active: s.active, tasks: s.tasks.map((t) => `${t.name} | ${t.price}`).join("\n") }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const reset = () => { setId(null); setF(blank); setFile(null); setErr(""); };
  async function submit(e) {
    e.preventDefault(); setErr(""); setBusy(true);
    const tasks = f.tasks.split("\n").map((l) => l.split("|")).filter((p) => p[0]?.trim()).map((p) => ({ name: p[0].trim(), price: Number(p[1]) }));
    if (tasks.some((t) => !(t.price >= 0))) { setBusy(false); return setErr("Write each job as: Job name | price"); }
    const fd = new FormData();
    fd.append("name", f.name); fd.append("icon", f.icon); fd.append("desc", f.desc); fd.append("active", f.active);
    fd.append("tasks", JSON.stringify(tasks)); if (file) fd.append("image", file);
    try { await api(id ? "/services/" + id : "/services", { method: id ? "PUT" : "POST", form: fd }); reset(); load(); } catch (x) { setErr(x.message); }
    setBusy(false);
  }
  const del = async (s) => { if (confirm(`Delete ${s.name}? This cannot be undone.`)) { await api("/services/" + s._id, { method: "DELETE" }); load(); } };
  return (
    <>
      <form className="panel" onSubmit={submit}>
        <h3>{id ? "Edit service" : "Add a service"}</h3>
        <div className="two"><div><label>Name</label><input value={f.name} onChange={set("name")} /></div><div><label>Icon (emoji)</label><input value={f.icon} onChange={set("icon")} /></div></div>
        <label>Short description</label><input value={f.desc} onChange={set("desc")} />
        <label>Jobs and prices, one per line: Job name | price</label><textarea rows={5} value={f.tasks} onChange={set("tasks")} placeholder={"Tap repair | 249\nPipe fitting | 399"} />
        <label>Photo (JPG, PNG or WebP, max 5 MB, stored on Cloudinary)</label><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files[0])} />
        <label className="check"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Show on website</label>
        <p className="err" role="alert">{err}</p>
        <button className="btn" disabled={busy}>{busy ? "Saving…" : id ? "Save changes" : "Add service"}</button>{" "}
        {id && <button type="button" className="btn ghost" onClick={reset}>Cancel</button>}
      </form>
      {list.map((s) => (
        <div className="panel between" key={s._id}>
          <div className="flex">{s.image?.url ? <img src={s.image.url} alt="" className="thumb" /> : <span className="big">{s.icon}</span>}
            <div><b>{s.name}</b> {!s.active && <span className="pill Cancelled">Hidden</span>}<div className="muted">{s.tasks.length} jobs · /services/{s.slug}</div></div></div>
          <div><button className="btn ghost sm" onClick={() => edit(s)}>Edit</button> <button className="btn danger sm" onClick={() => del(s)}>Delete</button></div>
        </div>))}
    </>
  );
}

function Customers() {
  const [list, setList] = useState([]); const [q, setQ] = useState("");
  const load = useCallback(() => api("/customers").then(setList), []);
  useEffect(() => { load(); }, [load]);
  const block = async (c) => { await api("/customers/" + c._id, { method: "PATCH", body: { blocked: !c.blocked } }); load(); };
  const reset = async (c) => { const p = window.prompt(`New password for ${c.name} (8+ characters):`); if (p) { try { await api("/customers/" + c._id, { method: "PATCH", body: { password: p } }); alert("Password changed. Tell the customer."); } catch (e) { alert(e.message); } } };
  const shown = list.filter((c) => !q || (c.name + c.phone).toLowerCase().includes(q.toLowerCase()));
  return (<>
    <input placeholder="Search name or phone" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 12 }} />
    <div className="panel">{!shown.length ? <p className="muted">No customers found.</p> :
      <table><thead><tr><th>Name</th><th>Mobile</th><th>Joined</th><th></th></tr></thead><tbody>{shown.map((c) => <tr key={c._id}><td>{c.name} {c.blocked && <span className="pill Cancelled">Blocked</span>}</td><td><a href={"tel:" + c.phone}>{c.phone}</a></td><td>{fmt(c.createdAt)}</td>
        <td className="r"><button className="btn ghost sm" onClick={() => reset(c)}>Reset password</button> <button className={"btn sm " + (c.blocked ? "" : "danger")} onClick={() => block(c)}>{c.blocked ? "Unblock" : "Block"}</button></td></tr>)}</tbody></table>}</div></>);
}

function Messages() {
  const [list, setList] = useState([]);
  const load = useCallback(() => api("/messages").then(setList), []);
  useEffect(() => { load(); }, [load]);
  const read = async (id) => { await api(`/messages/${id}/read`, { method: "PATCH" }); load(); };
  const del = async (id) => { if (confirm("Delete this message?")) { await api("/messages/" + id, { method: "DELETE" }); load(); } };
  return (<>{!list.length && <p className="muted">No messages yet.</p>}{list.map((m) => (
    <div className="panel" key={m._id}>
      <div className="between"><b>{m.name} {m.type === "captain" && <span className="pill Accepted">Captain application</span>} {!m.read && <span className="pill Confirmed">New</span>}</b><span className="muted">{fmt(m.createdAt)}</span></div>
      <p className="muted">{m.trade && `${m.trade} · `}{m.phone && <a href={"tel:" + m.phone}>{m.phone}</a>} {m.email && <a href={"mailto:" + m.email}>{m.email}</a>}</p>
      <p style={{ whiteSpace: "pre-wrap" }}>{m.text}</p>
      {!m.read && <button className="btn ghost sm" onClick={() => read(m._id)}>Mark as read</button>} <button className="btn danger sm" onClick={() => del(m._id)}>Delete</button>
    </div>))}</>);
}

function Website() {
  const [f, setF] = useState(null); const [faq, setFaq] = useState(""); const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  useEffect(() => { api("/settings").then((s) => { setF(s); setFaq((s.faqs || []).map((x) => `${x.q} | ${x.a}`).join("\n")); }); }, []);
  if (!f) return <p>Loading…</p>;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function save(e) {
    e.preventDefault(); setMsg(""); setErr("");
    const faqs = faq.split("\n").map((l) => l.split("|")).filter((p) => p[0]?.trim() && p[1]?.trim()).map((p) => ({ q: p[0].trim(), a: p.slice(1).join("|").trim() }));
    try { await api("/settings", { method: "PUT", body: { ...f, faqs } }); setMsg("Saved. The website is updated."); } catch (x) { setErr(x.message); }
  }
  return (
    <form className="panel" onSubmit={save}>
      <h3>Website settings</h3><p className="muted">Everything here shows on the customer website straight away.</p>
      <div className="two"><div><label>Business name</label><input value={f.siteName || ""} onChange={set("siteName")} /></div><div><label>Visit charge (₹)</label><input type="number" min="0" value={f.visitCharge ?? 0} onChange={set("visitCharge")} /></div></div>
      <div className="two"><div><label>Support phone</label><input value={f.phone || ""} onChange={set("phone")} /></div><div><label>WhatsApp number (10 digits)</label><input value={f.whatsapp || ""} onChange={set("whatsapp")} inputMode="numeric" maxLength={10} /></div></div>
      <div className="two"><div><label>Email</label><input value={f.email || ""} onChange={set("email")} /></div><div><label>Address</label><input value={f.address || ""} onChange={set("address")} /></div></div>
      <label>Home page heading</label><input value={f.heroTitle || ""} onChange={set("heroTitle")} />
      <label>Home page sub-heading</label><textarea rows={2} value={f.heroSub || ""} onChange={set("heroSub")} />
      <label className="check"><input type="checkbox" checked={!!f.bannerOn} onChange={(e) => setF({ ...f, bannerOn: e.target.checked })} /> Show an announcement bar at the top</label>
      <input value={f.banner || ""} onChange={set("banner")} placeholder="e.g. Diwali offer: 10% off AC service" style={{ marginTop: 6 }} />
      <label>Questions and answers (one per line: Question | Answer)</label><textarea rows={6} value={faq} onChange={(e) => setFaq(e.target.value)} />
      <p className="err" role="alert">{err}</p>{msg && <p className="ok">{msg}</p>}
      <button className="btn">Save website settings</button>
    </form>
  );
}

const PAGES = { Dashboard, Bookings, Captains, Services, Customers, Messages, Website };
export default function App() {
  const [user, setUser] = useState(null); const [ready, setReady] = useState(!getToken()); const [page, setPage] = useState("Dashboard"); const [init, setInit] = useState(""); const [open, setOpen] = useState(false);
  const logout = useCallback(() => { setToken(null); setUser(null); }, []);
  useEffect(() => {
    window.addEventListener("kg-logout", logout);
    if (getToken()) api("/auth/me").then((d) => d.user.role === "admin" ? setUser(d.user) : logout()).catch(logout).finally(() => setReady(true));
    return () => window.removeEventListener("kg-logout", logout);
  }, [logout]);
  if (!ready) return null;
  if (!user) return <Login onDone={setUser} />;
  const go = (p, f = "") => { setPage(p); setInit(f); setOpen(false); };
  const Page = PAGES[page];
  return (
    <div className="shell">
      <aside className={open ? "side open" : "side"}>
        <div className="brand">Kaamify <span>Admin</span></div>
        {Object.keys(PAGES).map((p) => <button key={p} className={p === page ? "nav on" : "nav"} onClick={() => go(p)}>{p}</button>)}
        <button className="nav out" onClick={logout}>Sign out</button>
      </aside>
      <div className="main">
        <div className="top"><button className="burger" aria-label="Menu" onClick={() => setOpen(!open)}>☰</button><h1>{page}</h1><span className="muted">{user.name}</span></div>
        <div className="content"><Page key={page + init} go={go} init={init} /></div>
      </div>
    </div>
  );
}
