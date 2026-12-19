// patch-team-access: Settings -> Team. Each member: Hidden / View / Edit for every page, and for every tab of the pages that have tabs;
// start from a role, fine-tune, "Save as a role…", and "Preview as …" (the portal exactly as she sees it; nothing can be changed there).
import React, { useEffect, useMemo, useState } from "react";
import { Plus, Search, X, Eye } from "lucide-react";
import { C, body, disp } from "./theme";
import { PAGE_TABS, BUILTIN_ROLES, pageLevel } from "./adminAccess";

const LV = { hidden: "Hidden", view: "View", edit: "Edit" };
const LV_LOOK = { hidden: ["#EEF1F4", "#6B7A86"], view: ["#E0EFFF", "#1D4F91"], edit: ["#E3F4E8", "#1F6B3A"] };

// a draft: { pages: Set, levels: {} } -> what each page / tab is
function pageOf(draft, page) {
  if (!draft.pages.has(page)) return "hidden";
  const tabs = PAGE_TABS[page];
  if (!tabs) return draft.levels[page] === "view" ? "view" : "edit";
  const each = tabs.map(([t]) => tabOf(draft, page, t));
  return each.every((x) => x === each[0]) ? each[0] : "mix";
}
function tabOf(draft, page, tab) {
  if (!draft.pages.has(page)) return "hidden";
  const t = draft.levels[`${page}.${tab}`];
  if (t) return t;
  return draft.levels[page] === "view" ? "view" : "edit";
}
function withPage(draft, page, lv) {
  const pages = new Set(draft.pages);
  const levels = Object.fromEntries(Object.entries(draft.levels).filter(([k]) => k !== page && !k.startsWith(`${page}.`)));
  if (lv === "hidden") pages.delete(page);
  else { pages.add(page); levels[page] = lv; }
  return { pages, levels };
}
function withTab(draft, page, tab, lv) {
  const tabs = PAGE_TABS[page];
  const levels = { ...draft.levels };
  const pages = new Set(draft.pages);
  if (!pages.has(page)) {      // the page was hidden: the other tabs stay hidden
    pages.add(page);
    for (const [t] of tabs) levels[`${page}.${t}`] = "hidden";
  }
  levels[`${page}.${tab}`] = lv;
  const each = tabs.map(([t]) => levels[`${page}.${t}`] || (levels[page] === "view" ? "view" : "edit"));
  if (each.every((x) => x === "hidden")) return withPage({ pages, levels }, page, "hidden");
  levels[page] = each.includes("edit") ? "edit" : "view";      // the page's own level = the highest of its tabs (the server checks this one)
  return { pages, levels };
}
const fromMember = (m) => ({ pages: new Set(m.allowedPages === "all" ? [] : m.allowedPages || []), levels: { ...((m.access && m.access.levels) || {}) } });
const fromRole = (r) => ({ pages: new Set(r.pages || []), levels: { ...(r.levels || {}) } });
function sameDraft(nav, a, b) {
  for (const n of nav) {
    if (pageOf(a, n.id) !== pageOf(b, n.id)) return false;
    for (const [t] of PAGE_TABS[n.id] || []) if (tabOf(a, n.id, t) !== tabOf(b, n.id, t)) return false;
  }
  return true;
}

function LevelSwitch({ value, onChange, disabled, testId }) {
  return (
    <span data-testid={testId} style={{ display: "inline-flex", border: `1px solid ${C.line}`, borderRadius: 9, overflow: "hidden", flexShrink: 0 }}>
      {["hidden", "view", "edit"].map((k) => {
        const on = value === k;
        return (
          <button key={k} type="button" disabled={disabled} aria-pressed={on} data-level={k} onClick={(e) => { e.stopPropagation(); onChange(k); }}
            style={{ ...body, border: "none", padding: "5px 10px", fontSize: 12, fontWeight: 800, cursor: disabled ? "default" : "pointer", background: on ? LV_LOOK[k][0] : "#fff", color: on ? LV_LOOK[k][1] : C.muted }}>
            {LV[k]}
          </button>
        );
      })}
      {value === "mix" && <span style={{ ...body, padding: "5px 10px", fontSize: 12, fontWeight: 800, background: "#FFF3D6", color: "#8A5A00" }}>Mixed</span>}
    </span>
  );
}

export default function TeamAccess({ currentUser, nav, api, onSessionExpired, onPreview }) {
  const [members, setMembers] = useState([]);
  const [saved, setSaved] = useState([]);      // roles the owner saved
  const [loadState, setLoadState] = useState("loading");
  const [error, setError] = useState(null);
  const [selId, setSelId] = useState(null);
  const [draft, setDraft] = useState({ pages: new Set(), levels: {} });
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ email: "", password: "", name: "", role: "Support" });
  const [roleName, setRoleName] = useState(null);      // "Save as a role…" box

  const fail = (err) => { if (api.isExpired && api.isExpired(err)) return onSessionExpired(); setError(err.message || String(err)); };
  const load = (keep) => {
    Promise.all([api.list(), api.roles().catch(() => [])])
      .then(([rawList, roles]) => {
        const list = Array.isArray(rawList) ? rawList : [];
        setMembers(list);
        setSaved(Array.isArray(roles) ? roles : []);
        const pick = list.find((m) => m.id === keep) || list.find((m) => !m.isOwner) || list[0];
        if (pick) { setSelId(pick.id); setDraft(fromMember(pick)); }
        setLoadState("ready");
      })
      .catch((err) => { fail(err); setLoadState("error"); });
  };
  useEffect(() => { if (currentUser.isOwner) load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const allRoles = useMemo(() => ({ ...BUILTIN_ROLES, ...Object.fromEntries(saved.map((r) => [r.name, r])) }), [saved]);
  if (!currentUser.isOwner) {
    return <div style={{ ...body, padding: 20, fontSize: 12.5, color: C.muted }}>Only the owner account can manage the team's permissions.</div>;
  }
  const sel = members.find((m) => m.id === selId) || null;
  const editable = sel && !sel.isOwner;
  const roleOf = (d) => Object.keys(allRoles).find((name) => sameDraft(nav, d, fromRole(allRoles[name]))) || "Custom";
  const current = roleOf(draft);
  const dirty = editable && !sameDraft(nav, draft, fromMember(sel));
  const asUser = (d, m) => ({ id: m.id, name: m.name, email: m.email, isOwner: false, allowedPages: [...d.pages], access: { role: roleOf(d), levels: d.levels } });

  const save = async () => {
    setBusy(true); setError(null);
    try {
      await api.save(sel.id, [...draft.pages], { role: current, levels: draft.levels });
      load(sel.id);
    } catch (err) { fail(err); } finally { setBusy(false); }
  };
  const create = async () => {
    if (!form.email.trim() || form.password.length < 8) { setError("A valid email and a password of at least 8 characters are needed."); return; }
    setBusy(true); setError(null);
    try {
      const r = allRoles[form.role] ? fromRole(allRoles[form.role]) : { pages: new Set(), levels: {} };
      const made = await api.create({ email: form.email.trim(), password: form.password, name: form.name.trim() || null, allowedPages: [...r.pages], access: { role: form.role, levels: r.levels } });
      setCreating(false); setForm({ email: "", password: "", name: "", role: "Support" });
      load(made && made.id);
    } catch (err) { fail(err); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!window.confirm(`Remove ${sel.name || sel.email}? She can no longer sign in.`)) return;
    try { await api.remove(sel.id); load(); } catch (err) { fail(err); }
  };
  const saveRole = async () => {
    const name = (roleName || "").trim();
    if (!name) return;
    try { await api.saveRole({ name, pages: [...draft.pages], levels: draft.levels }); setRoleName(null); const r = await api.roles(); setSaved(Array.isArray(r) ? r : []); } catch (err) { fail(err); }
  };

  const ql = q.trim().toLowerCase();
  const shownNav = nav.filter((n) => !ql || n.label.toLowerCase().includes(ql) || (PAGE_TABS[n.id] || []).some(([, l]) => l.toLowerCase().includes(ql)));
  const can = [], see = [];
  for (const n of nav) {
    const tabs = PAGE_TABS[n.id];
    if (!tabs) { const l = pageOf(draft, n.id); if (l === "edit") can.push(n.label); else if (l === "view") see.push(n.label); continue; }
    for (const [t, label] of tabs) { const l = tabOf(draft, n.id, t); if (l === "edit") can.push(`${n.label} › ${label}`); else if (l === "view") see.push(`${n.label} › ${label}`); }
  }
  const initials = (m) => String(m.name || m.email || "?").split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  const box = { background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, overflow: "hidden" };
  const head = { background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, color: "#fff", padding: "11px 14px", ...body, fontWeight: 800, fontSize: 13.5, display: "flex", alignItems: "center", gap: 8 };
  const gold = { ...body, background: C.signal, color: C.onSignal, border: "none", borderRadius: 10, padding: "9px 14px", fontWeight: 800, fontSize: 12.5, cursor: "pointer" };
  const ghost = { ...body, background: "#fff", color: C.ink, border: `1px solid ${C.line}`, borderRadius: 10, padding: "9px 12px", fontWeight: 700, fontSize: 12.5, cursor: "pointer" };
  const input = { ...body, border: `1px solid ${C.line}`, borderRadius: 8, padding: "8px 10px", fontSize: 12.5, background: "#fff" };

  return (
    <div data-testid="team-access" style={{ display: "grid", gridTemplateColumns: "230px minmax(0, 1fr) 270px", gap: 14, alignItems: "start" }}>
      {/* the members */}
      <div style={box}>
        <div style={head}>Team <span style={{ marginInlineStart: "auto", fontWeight: 600, color: C.onNavyMuted, fontSize: 12 }}>{members.length}</span></div>
        {loadState === "loading" && <div style={{ ...body, padding: 14, fontSize: 12.5, color: C.muted }}>Loading…</div>}
        {members.map((m) => {
          const on = m.id === selId;
          return (
            <button key={m.id} type="button" data-testid="team-member" onClick={() => { setSelId(m.id); setDraft(fromMember(m)); setRoleName(null); }}
              style={{ ...body, display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "start", padding: "10px 12px", border: "none", borderBottom: `1px solid ${C.line}`, cursor: "pointer", background: on ? C.goldTint : "#fff", boxShadow: on ? `inset 3px 0 0 ${C.signal}` : "none" }}>
              <span style={{ width: 32, height: 32, borderRadius: "50%", background: m.isOwner ? C.signal : C.navy, color: m.isOwner ? C.onSignal : "#fff", display: "grid", placeItems: "center", fontWeight: 800, fontSize: 12, flexShrink: 0 }}>{initials(m)}</span>
              <span style={{ minWidth: 0 }}>
                <b style={{ display: "block", fontSize: 13, color: C.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.name || m.email}</b>
                <span style={{ fontSize: 11.5, color: C.muted }}>{m.isOwner ? "Owner" : (m.access && m.access.role) || "Custom"}</span>
              </span>
            </button>
          );
        })}
        {!creating ? (
          <button type="button" onClick={() => setCreating(true)} style={{ ...body, margin: 12, width: "calc(100% - 24px)", border: `1.5px dashed ${C.signal}`, background: "#fff", borderRadius: 10, padding: 10, fontWeight: 800, color: C.navy, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
            <Plus size={14} /> Add a member
          </button>
        ) : (
          <div style={{ padding: 12, display: "grid", gap: 8, background: C.goldTint }}>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name" style={input} />
            <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Email" style={input} />
            <input value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} type="password" placeholder="First password (8+); she changes it" style={input} />
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} style={input}>
              {Object.keys(allRoles).map((r) => <option key={r} value={r}>{r}</option>)}
              <option value="custom">Nothing yet (choose pages after)</option>
            </select>
            <div style={{ display: "flex", gap: 6 }}><button type="button" disabled={busy} onClick={create} style={gold}>Add</button><button type="button" onClick={() => setCreating(false)} style={ghost}>Cancel</button></div>
          </div>
        )}
      </div>

      {/* the chosen member's permissions */}
      <div style={box}>
        {error && <div style={{ ...body, margin: 12, fontSize: 12, color: C.red, background: C.redBg, borderRadius: 8, padding: 10 }}>{error}</div>}
        {sel && (
          <>
            <div style={{ padding: "12px 14px", borderBottom: `1px solid ${C.line}`, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: 160 }}>
                <div style={{ ...disp, fontSize: 16, fontWeight: 800, color: C.ink }}>{sel.name || sel.email}</div>
                <div style={{ ...body, fontSize: 12, color: C.muted }}>{sel.email}{sel.isOwner ? " · the owner: always everything" : ` · ${current}`}</div>
              </div>
              {editable && <button type="button" data-testid="team-preview" onClick={() => onPreview(asUser(draft, sel), members.filter((m) => !m.isOwner).map((m) => (m.id === sel.id ? asUser(draft, m) : { ...asUser(fromMember(m), m), access: { role: (m.access && m.access.role) || "Custom", levels: (m.access && m.access.levels) || {} } })))} style={{ ...gold, display: "inline-flex", alignItems: "center", gap: 6 }}><Eye size={14} /> Preview as {sel.name || sel.email}</button>}
              {editable && <button type="button" onClick={remove} title="Remove this member" style={{ ...ghost, padding: 8, display: "inline-flex" }}><X size={15} color={C.red} /></button>}
            </div>
            {editable && (
              <>
                <div style={{ padding: "10px 14px", borderBottom: `1px solid ${C.line}` }}>
                  <div style={{ ...body, fontSize: 11, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: C.muted, marginBottom: 6 }}>Start from a role</div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    {[...Object.keys(allRoles), "Custom"].map((r) => (
                      <button key={r} type="button" data-testid="team-role" onClick={() => { if (r !== "Custom") setDraft(fromRole(allRoles[r])); }}
                        style={{ ...body, border: `1.5px solid ${r === current ? C.navy : C.line}`, background: r === current ? C.navy : "#fff", color: r === current ? "#fff" : C.ink, borderRadius: 999, padding: "5px 12px", fontWeight: 800, fontSize: 12, cursor: r === "Custom" ? "default" : "pointer" }}>{r}</button>
                    ))}
                    {current === "Custom" && roleName === null && <button type="button" onClick={() => setRoleName("")} style={{ ...body, border: `1.5px dashed ${C.line}`, background: "#fff", borderRadius: 999, padding: "5px 12px", fontWeight: 800, fontSize: 12, cursor: "pointer" }}>＋ Save as a role…</button>}
                    {roleName !== null && (
                      <span style={{ display: "inline-flex", gap: 6 }}>
                        <input autoFocus value={roleName} onChange={(e) => setRoleName(e.target.value)} placeholder="Role name, e.g. Night support" style={{ ...input, padding: "5px 8px" }} />
                        <button type="button" onClick={saveRole} style={{ ...gold, padding: "5px 10px" }}>Save role</button>
                        <button type="button" onClick={() => setRoleName(null)} style={{ ...ghost, padding: "5px 10px" }}>Cancel</button>
                      </span>
                    )}
                  </div>
                </div>
                <div style={{ padding: "10px 14px", borderBottom: `1px solid ${C.line}`, display: "flex", alignItems: "center", gap: 8 }}>
                  <Search size={14} color={C.muted} />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a page or tab…" data-leap-plain="" style={{ ...body, flex: 1, border: "none", outline: "none", fontSize: 13 }} />
                  <button type="button" onClick={() => setOpen(new Set(Object.keys(PAGE_TABS)))} style={{ ...ghost, padding: "5px 9px", fontSize: 11.5 }}>Open all</button>
                  <button type="button" onClick={() => setOpen(new Set())} style={{ ...ghost, padding: "5px 9px", fontSize: 11.5 }}>Close all</button>
                </div>
                <div style={{ padding: "6px 12px 12px", maxHeight: 560, overflowY: "auto" }}>
                  {shownNav.map((n) => {
                    const tabs = PAGE_TABS[n.id];
                    const isOpen = tabs && (open.has(n.id) || Boolean(ql));
                    return (
                      <div key={n.id} data-testid={`team-page-${n.id}`} style={{ border: `1px solid ${C.line}`, borderRadius: 11, marginTop: 7, overflow: "hidden" }}>
                        <div onClick={() => tabs && setOpen((s) => { const x = new Set(s); if (x.has(n.id)) x.delete(n.id); else x.add(n.id); return x; })}
                          style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", background: "#FAFBFC", cursor: tabs ? "pointer" : "default" }}>
                          <span style={{ width: 14, color: C.muted, fontSize: 11 }}>{tabs ? (isOpen ? "▼" : "▶") : ""}</span>
                          <span style={{ ...body, flex: 1, fontWeight: 800, fontSize: 13, color: C.ink }}>{n.label}{tabs && <span style={{ fontWeight: 600, color: C.muted, fontSize: 11.5 }}> · {tabs.length} tabs</span>}</span>
                          <LevelSwitch testId={`team-level-${n.id}`} value={pageOf(draft, n.id)} onChange={(lv) => setDraft(withPage(draft, n.id, lv))} />
                        </div>
                        {isOpen && (
                          <div style={{ padding: "2px 10px 8px 34px" }}>
                            {tabs.map(([t, label]) => (
                              <div key={t} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0", borderTop: `1px dashed ${C.line}` }}>
                                <span style={{ ...body, flex: 1, fontSize: 12.5, fontWeight: 700, color: C.ink }}>{label}</span>
                                <LevelSwitch testId={`team-level-${n.id}.${t}`} value={tabOf(draft, n.id, t)} onChange={(lv) => setDraft(withTab(draft, n.id, t, lv))} />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderTop: `1px solid ${C.line}`, background: "#FAFBFC" }}>
                  <span style={{ ...body, flex: 1, fontSize: 12.5, color: dirty ? C.amberInk : C.muted, fontWeight: 700 }}>{dirty ? "Not saved yet" : "Saved"}</span>
                  <button type="button" disabled={!dirty} onClick={() => setDraft(fromMember(sel))} style={{ ...ghost, opacity: dirty ? 1 : 0.5 }}>Undo changes</button>
                  <button type="button" data-testid="team-save" disabled={!dirty || busy} onClick={save} style={{ ...gold, opacity: dirty ? 1 : 0.5 }}>Save for {sel.name || sel.email}</button>
                </div>
              </>
            )}
          </>
        )}
      </div>

      {/* what she will see, and in plain words */}
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {editable && (
          <div style={box}>
            <div style={head}>Her side menu <span style={{ marginInlineStart: "auto", fontWeight: 600, color: C.onNavyMuted, fontSize: 12 }}>preview</span></div>
            <div style={{ padding: 10 }}>
              <div style={{ background: C.navyDeep, borderRadius: 10, padding: 8 }}>
                {nav.map((n) => {
                  const l = pageLevel(asUser(draft, sel), n.id);
                  return <div key={n.id} style={{ ...body, fontSize: 12, padding: "4px 8px", color: "#DCE5EC", opacity: l === "hidden" ? 0.25 : 1, textDecoration: l === "hidden" ? "line-through" : "none" }}>{n.label}{l === "view" && <span style={{ color: "#7FB2E8", fontSize: 10.5 }}> · view</span>}</div>;
                })}
              </div>
            </div>
          </div>
        )}
        {editable && (
          <div style={box}>
            <div style={head}>In plain words</div>
            <div data-testid="team-summary" style={{ ...body, padding: "10px 14px", fontSize: 12.5, lineHeight: 1.6, color: C.ink }}>
              <b>{sel.name || "She"} can change:</b>
              <ul style={{ margin: "4px 0 8px", paddingInlineStart: 18 }}>{can.slice(0, 10).map((x) => <li key={x}>{x}</li>)}{can.length > 10 && <li>… {can.length - 10} more</li>}{!can.length && <li>nothing</li>}</ul>
              <b>Only sees:</b>
              <ul style={{ margin: "4px 0 0", paddingInlineStart: 18 }}>{see.slice(0, 8).map((x) => <li key={x}>{x}</li>)}{see.length > 8 && <li>… {see.length - 8} more</li>}{!see.length && <li>nothing</li>}</ul>
              {!can.length && !see.length && <div style={{ color: C.red, fontWeight: 700, marginTop: 6 }}>She cannot open any page yet.</div>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
