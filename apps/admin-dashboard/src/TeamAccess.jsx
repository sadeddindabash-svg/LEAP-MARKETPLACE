// patch-team-access: Settings -> Team.
// patch-team-functions: the matrix (patch-team-functions-2: + Products, Moderation, Categories, Vehicle Data): one column per member, one row per page, its tabs and its functions; compare and change everyone in one table.
//   Page / tab: Hidden · View · Use. Function: a tick (allowed) or not (forbidden); ⚠ = sensitive (money, cancelling, rules).
//   A role (column header) fills the column; Save saves every changed column; 👁 Preview shows the portal exactly as she sees it.
import React, { useEffect, useMemo, useState } from "react";
import { Plus, Search, X, Eye, Check } from "lucide-react";
import { C, body } from "./theme";
import { PAGE_TABS, PAGE_FUNCTIONS, BUILTIN_ROLES } from "./adminAccess";

const LV = [["hidden", "H", "Hidden"], ["view", "V", "View"], ["edit", "U", "Use"]];
const LV_LOOK = { hidden: ["#EEF1F4", "#6B7A86"], view: ["#E0EFFF", "#1D4F91"], edit: ["#E3F4E8", "#1F6B3A"] };

// the functions each ready-made role allows (none of the sensitive ones)
const ROLE_FUNCTIONS = {
  Support: ["orders.address", "returns.msg", "returns.askAgain"],
  Operations: ["orders.assign", "orders.refusal", "orders.inspection", "orders.shipTogether", "orders.address", "returns.approve", "returns.msg", "returns.askAgain", "returns.limits", "hubs.assign"],
  // patch-team-functions-2
  "Photo editor": ["allProducts.photos", "categories.photos"],
  "Catalogue editor": ["allProducts.edit", "allProducts.stock", "allProducts.photos", "allProducts.photoCheck", "allProducts.hide", "allProducts.words",
    "moderation.approve", "moderation.bulk", "moderation.text", "categories.add", "categories.edit", "categories.photos", "categories.order", "categories.import",
    "vehicleData.add", "vehicleData.edit", "vehicleData.photos", "vehicleData.order", "vehicleData.import", "vehicleData.vin"],
};

// a draft: { pages: Set, levels: {}, functions: {} }
function pageOf(d, page) {
  if (!d.pages.has(page)) return "hidden";
  const tabs = PAGE_TABS[page];
  if (!tabs) return d.levels[page] === "view" ? "view" : "edit";
  const each = tabs.map(([t]) => tabOf(d, page, t));
  return each.every((x) => x === each[0]) ? each[0] : "mix";
}
function tabOf(d, page, tab) {
  if (!d.pages.has(page)) return "hidden";
  return d.levels[`${page}.${tab}`] || (d.levels[page] === "view" ? "view" : "edit");
}
function withPage(d, page, lv) {
  const pages = new Set(d.pages);
  const levels = Object.fromEntries(Object.entries(d.levels).filter(([k]) => k !== page && !k.startsWith(`${page}.`)));
  const functions = { ...d.functions };
  if (lv === "hidden") pages.delete(page); else { pages.add(page); levels[page] = lv; }
  if (lv !== "edit") for (const k of Object.keys(functions)) if (k.startsWith(`${page}.`)) delete functions[k];
  return { pages, levels, functions };
}
function withTab(d, page, tab, lv) {
  const tabs = PAGE_TABS[page];
  const levels = { ...d.levels };
  const pages = new Set(d.pages);
  if (!pages.has(page)) { pages.add(page); for (const [t] of tabs) levels[`${page}.${t}`] = "hidden"; }
  levels[`${page}.${tab}`] = lv;
  const each = tabs.map(([t]) => levels[`${page}.${t}`] || (levels[page] === "view" ? "view" : "edit"));
  if (each.every((x) => x === "hidden")) return withPage({ ...d, pages, levels }, page, "hidden");
  levels[page] = each.includes("edit") ? "edit" : "view";
  return { pages, levels, functions: { ...d.functions } };
}
function withFunction(d, page, fn, on) {
  let next = d;
  if (on && pageOf(d, page) !== "edit" && pageOf(d, page) !== "mix") next = withPage(d, page, "edit");
  const functions = { ...next.functions };
  if (on) functions[`${page}.${fn}`] = true; else delete functions[`${page}.${fn}`];
  return { ...next, functions };
}
function fromMember(m) {
  const pages = new Set(m.allowedPages === "all" ? [] : m.allowedPages || []);
  const levels = { ...((m.access && m.access.levels) || {}) };
  let functions = m.access && m.access.functions;
  if (!functions) {      // saved before the matrix: every function of her "Use" pages was allowed; show it so
    functions = {};
    const d = { pages, levels };
    for (const [page, list] of Object.entries(PAGE_FUNCTIONS)) if (pageOf(d, page) === "edit" || pageOf(d, page) === "mix") for (const [fn] of list) functions[`${page}.${fn}`] = true;
  }
  return { pages, levels, functions: { ...functions } };
}
function fromRole(name, r) {
  const levels = { ...(r.levels || {}) };
  const saved = levels.__functions;
  delete levels.__functions;
  const functions = {};
  for (const k of saved ? Object.keys(saved) : ROLE_FUNCTIONS[name] || []) functions[k] = true;
  return { pages: new Set(r.pages || []), levels, functions };
}
function sameDraft(nav, a, b) {
  for (const n of nav) {
    if (pageOf(a, n.id) !== pageOf(b, n.id)) return false;
    for (const [t] of PAGE_TABS[n.id] || []) if (tabOf(a, n.id, t) !== tabOf(b, n.id, t)) return false;
    for (const [fn] of PAGE_FUNCTIONS[n.id] || []) if (Boolean(a.functions[`${n.id}.${fn}`]) !== Boolean(b.functions[`${n.id}.${fn}`])) return false;
  }
  return true;
}

function Tri({ value, onChange, testId }) {
  return (
    <span data-testid={testId} style={{ display: "inline-flex", border: `1px solid ${C.line}`, borderRadius: 8, overflow: "hidden", background: "#fff" }}>
      {LV.map(([k, short, long]) => {
        const on = value === k;
        return (
          <button key={k} type="button" title={long} aria-label={long} aria-pressed={on} data-level={k} onClick={() => onChange(k)}
            style={{ ...body, border: "none", width: 26, height: 24, fontSize: 11.5, fontWeight: 800, cursor: "pointer", background: on ? LV_LOOK[k][0] : "#fff", color: on ? LV_LOOK[k][1] : "#9AA6B2" }}>
            {short}
          </button>
        );
      })}
      {value === "mix" && <span title="Its tabs differ" style={{ ...body, padding: "0 6px", fontSize: 11, fontWeight: 800, background: "#FFF3D6", color: "#8A5A00", display: "grid", placeItems: "center" }}>mix</span>}
    </span>
  );
}

function Tick({ on, risky, disabled, onChange, testId, label }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} aria-label={label} data-testid={testId} disabled={disabled} onClick={() => onChange(!on)}
      style={{ width: 24, height: 24, borderRadius: 7, border: `2px solid ${on ? (risky ? C.red : "#1F6B3A") : "#CFD6DD"}`, background: on ? (risky ? C.red : "#1F6B3A") : "#fff",
        color: "#fff", display: "inline-grid", placeItems: "center", cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.35 : 1, padding: 0 }}>
      {on && <Check size={14} strokeWidth={3} />}
    </button>
  );
}

export default function TeamAccess({ currentUser, nav, api, onSessionExpired, onPreview }) {
  const [members, setMembers] = useState([]);
  const [saved, setSaved] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [loadState, setLoadState] = useState("loading");
  const [error, setError] = useState(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");      // all | functions | sensitive
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ email: "", password: "", name: "", role: "Support" });
  const [roleBox, setRoleBox] = useState(null);      // { memberId, name } for "Save as a role…"
  const [done, setDone] = useState(null);

  const fail = (err) => { if (api.isExpired && api.isExpired(err)) return onSessionExpired(); setError(err.message || String(err)); };
  const load = () => {
    Promise.all([api.list(), api.roles().catch(() => [])])
      .then(([rawList, roles]) => {
        const list = (Array.isArray(rawList) ? rawList : []);
        setMembers(list);
        setSaved(Array.isArray(roles) ? roles : []);
        setDrafts(Object.fromEntries(list.filter((m) => !m.isOwner).map((m) => [m.id, fromMember(m)])));
        setLoadState("ready");
      })
      .catch((err) => { fail(err); setLoadState("error"); });
  };
  useEffect(() => { if (currentUser.isOwner) load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const allRoles = useMemo(() => ({ ...BUILTIN_ROLES, ...Object.fromEntries(saved.map((r) => [r.name, r])) }), [saved]);
  if (!currentUser.isOwner) {
    return <div style={{ ...body, padding: 20, fontSize: 12.5, color: C.muted }}>Only the owner account can manage the team's permissions.</div>;
  }
  const team = members.filter((m) => !m.isOwner);
  const owner = members.find((m) => m.isOwner);
  const roleOf = (d) => Object.keys(allRoles).find((name) => sameDraft(nav, d, fromRole(name, allRoles[name]))) || "Custom";
  const changed = team.filter((m) => drafts[m.id] && !sameDraft(nav, drafts[m.id], fromMember(m)));
  const set = (id, fn) => setDrafts((all) => ({ ...all, [id]: fn(all[id]) }));
  const asUser = (m, d) => ({ id: m.id, name: m.name, email: m.email, isOwner: false, allowedPages: [...d.pages], access: { role: roleOf(d), levels: d.levels, functions: d.functions } });

  const saveAll = async () => {
    setBusy(true); setError(null);
    try {
      for (const m of changed) {
        const d = drafts[m.id];
        await api.save(m.id, [...d.pages], { role: roleOf(d), levels: d.levels, functions: d.functions });
      }
      setDone(`Saved for ${changed.map((m) => m.name || m.email).join(", ")}.`);
      setTimeout(() => setDone(null), 3000);
      load();
    } catch (err) { fail(err); } finally { setBusy(false); }
  };
  const create = async () => {
    if (!form.email.trim() || form.password.length < 8) { setError("A valid email and a password of at least 8 characters are needed."); return; }
    setBusy(true); setError(null);
    try {
      const d = allRoles[form.role] ? fromRole(form.role, allRoles[form.role]) : { pages: new Set(), levels: {}, functions: {} };
      await api.create({ email: form.email.trim(), password: form.password, name: form.name.trim() || null, allowedPages: [...d.pages], access: { role: allRoles[form.role] ? form.role : "custom", levels: d.levels, functions: d.functions } });
      setCreating(false); setForm({ email: "", password: "", name: "", role: "Support" });
      load();
    } catch (err) { fail(err); } finally { setBusy(false); }
  };
  const remove = async (m) => {
    if (!window.confirm(`Remove ${m.name || m.email}? She can no longer sign in.`)) return;
    try { await api.remove(m.id); load(); } catch (err) { fail(err); }
  };
  const saveRole = async () => {
    const name = (roleBox.name || "").trim();
    if (!name) return;
    const d = drafts[roleBox.memberId];
    try {
      await api.saveRole({ name, pages: [...d.pages], levels: d.levels, functions: d.functions });
      setRoleBox(null);
      const r = await api.roles(); setSaved(Array.isArray(r) ? r : []);
    } catch (err) { fail(err); }
  };

  const ql = q.trim().toLowerCase();
  const rows = [];
  for (const n of nav) {
    const tabs = (PAGE_TABS[n.id] || []).map(([t, label]) => ({ kind: "tab", page: n.id, id: t, label }));
    const fns = (PAGE_FUNCTIONS[n.id] || []).map(([fn, label, risky]) => ({ kind: "fn", page: n.id, id: fn, label, risky: Boolean(risky) }));
    const match = (label) => !ql || n.label.toLowerCase().includes(ql) || label.toLowerCase().includes(ql);
    let kids = [...tabs, ...fns].filter((r) => match(r.label));
    if (filter === "functions") kids = kids.filter((r) => r.kind === "fn");
    if (filter === "sensitive") kids = kids.filter((r) => r.kind === "fn" && r.risky);
    if ((ql || filter !== "all") && !kids.length && !(filter === "all" && n.label.toLowerCase().includes(ql))) continue;
    rows.push({ kind: "page", page: n.id, label: n.label, count: fns.length });
    rows.push(...kids);
  }
  const stick = { position: "sticky", left: 0, zIndex: 1 };
  const th = { ...body, padding: "10px 8px", borderBottom: `1px solid ${C.line}`, background: "#F7F9FA", verticalAlign: "top", minWidth: 150, textAlign: "center" };
  const td = { ...body, padding: "6px 8px", borderBottom: `1px solid #EDF0F3`, textAlign: "center", fontSize: 12.5 };
  const gold = { ...body, background: C.signal, color: C.onSignal, border: "none", borderRadius: 10, padding: "8px 14px", fontWeight: 800, fontSize: 12.5, cursor: "pointer" };
  const ghost = { ...body, background: "#fff", color: C.ink, border: `1px solid ${C.line}`, borderRadius: 10, padding: "8px 12px", fontWeight: 700, fontSize: 12.5, cursor: "pointer" };
  const input = { ...body, border: `1px solid ${C.line}`, borderRadius: 8, padding: "7px 10px", fontSize: 12.5, background: "#fff" };
  const initials = (m) => String(m.name || m.email || "?").split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  const countOf = (d) => ({ pages: nav.filter((n) => pageOf(d, n.id) !== "hidden").length, fns: Object.keys(d.functions).length, risky: Object.keys(d.functions).filter((k) => { const [p, f] = k.split("."); return (PAGE_FUNCTIONS[p] || []).some(([id, , r]) => id === f && r); }).length });

  return (
    <div data-testid="team-access" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* the bar: add, find, filter, save */}
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" onClick={() => setCreating((x) => !x)} style={{ ...gold, display: "inline-flex", alignItems: "center", gap: 6 }}><Plus size={14} /> Add a member</button>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, border: `1px solid ${C.line}`, borderRadius: 10, padding: "0 10px", background: "#fff", flex: "1 1 240px", maxWidth: 380 }}>
          <Search size={14} color={C.muted} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a page, tab or function… (refund, cancel, hub)" data-leap-plain="" style={{ ...body, border: "none", outline: "none", height: 34, flex: 1, fontSize: 12.5 }} />
        </span>
        <span style={{ display: "inline-flex", gap: 4 }}>
          {[["all", "Everything"], ["functions", "Functions"], ["sensitive", "⚠ Sensitive"]].map(([k, l]) => (
            <button key={k} type="button" onClick={() => setFilter(k)} style={{ ...body, border: `1px solid ${filter === k ? C.navy : C.line}`, background: filter === k ? C.navy : "#fff", color: filter === k ? "#fff" : C.ink, borderRadius: 999, padding: "5px 11px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>{l}</button>
          ))}
        </span>
        <span style={{ flex: 1 }} />
        {done && <span style={{ ...body, fontSize: 12.5, fontWeight: 700, color: "#1F6B3A" }}>{done}</span>}
        <button type="button" disabled={!changed.length} onClick={() => setDrafts(Object.fromEntries(team.map((m) => [m.id, fromMember(m)])))} style={{ ...ghost, opacity: changed.length ? 1 : 0.5 }}>Undo changes</button>
        <button type="button" data-testid="team-save" disabled={!changed.length || busy} onClick={saveAll} style={{ ...gold, opacity: changed.length ? 1 : 0.5 }}>{changed.length ? `Save changes (${changed.length})` : "Saved"}</button>
      </div>
      {creating && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", padding: 12, background: C.goldTint, border: `1px solid ${C.signal}`, borderRadius: 12 }}>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name" style={input} />
          <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Email" style={input} />
          <input value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} type="password" placeholder="First password (8+); she changes it" style={{ ...input, minWidth: 230 }} />
          <select aria-label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} style={input}>
            {Object.keys(allRoles).map((r) => <option key={r} value={r}>{r}</option>)}
            <option value="custom">Nothing yet (tick after)</option>
          </select>
          <button type="button" disabled={busy} onClick={create} style={gold}>Add</button>
          <button type="button" onClick={() => setCreating(false)} style={ghost}>Cancel</button>
        </div>
      )}
      {error && <div style={{ ...body, fontSize: 12, color: C.red, background: C.redBg, borderRadius: 8, padding: 10 }}>{error}</div>}
      {loadState === "loading" && <div style={{ ...body, padding: 14, fontSize: 12.5, color: C.muted }}>Loading…</div>}
      {loadState === "ready" && owner && <div style={{ ...body, fontSize: 12, color: C.muted }}>{owner.name || owner.email} is the owner: always every page and every function. <b style={{ color: C.ink }}>H</b> Hidden · <b style={{ color: "#1D4F91" }}>V</b> View · <b style={{ color: "#1F6B3A" }}>U</b> Use · ✓ allowed · <span style={{ color: C.red }}>⚠</span> sensitive.</div>}
      {loadState === "ready" && !team.length && <div style={{ ...body, padding: 20, fontSize: 13, color: C.muted, background: "#fff", borderRadius: 12, border: `1px solid ${C.line}` }}>No team members yet. “Add a member” to give someone access.</div>}

      {/* the matrix */}
      {loadState === "ready" && team.length > 0 && (
        <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, overflow: "auto", maxHeight: 720 }}>
          <table data-testid="team-matrix" style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%" }}>
            <thead>
              <tr>
                <th style={{ ...th, ...stick, top: 0, zIndex: 3, textAlign: "start", minWidth: 270 }}>Page · tab · function</th>
                {team.map((m) => {
                  const d = drafts[m.id];
                  const c = countOf(d);
                  const role = roleOf(d);
                  return (
                    <th key={m.id} data-testid="team-member" style={{ ...th, position: "sticky", top: 0, zIndex: 2 }}>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                        <span style={{ width: 30, height: 30, borderRadius: "50%", background: C.navy, color: "#fff", display: "grid", placeItems: "center", fontWeight: 800, fontSize: 11.5 }}>{initials(m)}</span>
                        <b style={{ fontSize: 12.5, color: C.ink, maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={m.email}>{m.name || m.email}</b>
                        <select aria-label={`Role of ${m.name || m.email}`} data-testid={`team-role-${m.id}`} value={role} onChange={(e) => { if (e.target.value !== "Custom") setDrafts((all) => ({ ...all, [m.id]: fromRole(e.target.value, allRoles[e.target.value]) })); }}
                          style={{ ...body, fontSize: 11.5, border: `1px solid ${C.line}`, borderRadius: 7, padding: "2px 4px", background: "#fff", maxWidth: 140 }}>
                          {Object.keys(allRoles).map((r) => <option key={r} value={r}>{r}</option>)}
                          <option value="Custom">Custom</option>
                        </select>
                        <span style={{ fontSize: 11, color: C.muted, fontWeight: 600 }}>{c.pages} pages · {c.fns} functions{c.risky ? <span style={{ color: C.red }}> · ⚠ {c.risky}</span> : ""}</span>
                        <span style={{ display: "inline-flex", gap: 4 }}>
                          <button type="button" data-testid="team-preview" title={`Preview as ${m.name || m.email}`} onClick={() => onPreview(asUser(m, d), team.map((x) => asUser(x, drafts[x.id])))} style={{ ...ghost, padding: "3px 7px", fontSize: 11, display: "inline-flex", alignItems: "center", gap: 3 }}><Eye size={12} /> Preview</button>
                          {role === "Custom" && <button type="button" title="Save these ticks as a role" onClick={() => setRoleBox({ memberId: m.id, name: "" })} style={{ ...ghost, padding: "3px 7px", fontSize: 11 }}>＋ Role</button>}
                          <button type="button" title="Remove this member" onClick={() => remove(m)} style={{ ...ghost, padding: "3px 6px", display: "inline-flex" }}><X size={12} color={C.red} /></button>
                        </span>
                        {roleBox && roleBox.memberId === m.id && (
                          <span style={{ display: "inline-flex", gap: 4 }}>
                            <input autoFocus value={roleBox.name} onChange={(e) => setRoleBox({ ...roleBox, name: e.target.value })} placeholder="Role name" style={{ ...input, padding: "3px 6px", width: 100, fontSize: 11.5 }} />
                            <button type="button" onClick={saveRole} style={{ ...gold, padding: "3px 8px", fontSize: 11 }}>Save</button>
                          </span>
                        )}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                if (r.kind === "page") {
                  return (
                    <tr key={`p-${r.page}`} data-testid={`team-page-${r.page}`}>
                      <td style={{ ...td, ...stick, textAlign: "start", background: C.navy, color: "#fff", fontWeight: 800 }}>{r.label}{r.count ? <span style={{ color: C.onNavyMuted, fontWeight: 600, fontSize: 11.5 }}> · {r.count} functions</span> : null}</td>
                      {team.map((m) => (
                        <td key={m.id} style={{ ...td, background: "#F1F4F7" }}>
                          <Tri testId={`team-level-${m.id}-${r.page}`} value={pageOf(drafts[m.id], r.page)} onChange={(lv) => set(m.id, (d) => withPage(d, r.page, lv))} />
                        </td>
                      ))}
                    </tr>
                  );
                }
                if (r.kind === "tab") {
                  return (
                    <tr key={`t-${r.page}-${r.id}`}>
                      <td style={{ ...td, ...stick, background: "#fff", textAlign: "start", paddingInlineStart: 22, color: C.ink }}>▸ {r.label} <span style={{ color: C.muted, fontSize: 11 }}>tab</span></td>
                      {team.map((m) => (
                        <td key={m.id} style={td}><Tri testId={`team-level-${m.id}-${r.page}.${r.id}`} value={tabOf(drafts[m.id], r.page, r.id)} onChange={(lv) => set(m.id, (d) => withTab(d, r.page, r.id, lv))} /></td>
                      ))}
                    </tr>
                  );
                }
                return (
                  <tr key={`f-${r.page}-${r.id}`}>
                    <td style={{ ...td, ...stick, background: "#fff", textAlign: "start", paddingInlineStart: 22, color: C.ink }}>{r.label}{r.risky && <span style={{ color: C.red }}> ⚠</span>}</td>
                    {team.map((m) => {
                      const d = drafts[m.id];
                      const lv = pageOf(d, r.page);
                      const on = (lv === "edit" || lv === "mix") && Boolean(d.functions[`${r.page}.${r.id}`]);
                      return (
                        <td key={m.id} style={td}>
                          <Tick on={on} risky={r.risky} label={`${r.label} for ${m.name || m.email}`} testId={`team-fn-${m.id}-${r.page}.${r.id}`} onChange={(v) => set(m.id, (x) => withFunction(x, r.page, r.id, v))} />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              {!rows.length && <tr><td colSpan={team.length + 1} style={{ ...td, padding: 24, color: C.muted }}>Nothing matches.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <div style={{ ...body, fontSize: 11.5, color: C.muted }}>
        Ticking a function on a Hidden or View page sets the page to Use. Pages without a function list are switched as a whole for now; their functions come in the next updates.
      </div>
    </div>
  );
}
