import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Inbox, KeyRound, LockKeyhole, RefreshCw, Search, X } from "lucide-react";
import { adminRequest } from "../../services/adminApi";
import "./Experiences.css";

const dateFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

function Experience({ item }) {
  const fields = [
    ["Student", item.studentName], ["Branch", item.branch], ["USN", item.usn],
    ["College", item.college], ["Email", item.email], ["CTC offered", item.ctcOffered],
  ];
  return (
    <details className="experience-row">
      <summary>
        <span className="experience-avatar" aria-hidden="true">{item.companyName.trim().slice(0, 1).toUpperCase() || "–"}</span>
        <span className="experience-company">
          <strong>{item.companyName.trim() || "Company unspecified"}</strong>
          <span>{item.branch || "Branch unspecified"}</span>
        </span>
        <span className="experience-excerpt">{item.experience}</span>
        <span className="experience-time">
          <time dateTime={item.createdAt}>{dateFormat.format(new Date(item.createdAt))}</time>
          <span>{item.status}</span>
        </span>
        <ChevronDown aria-hidden="true" size={18} />
      </summary>
      <div className="experience-body">
        <h2>Student’s experience</h2>
        <p>{item.experience}</p>
        <dl>{fields.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>
        ))}</dl>
      </div>
    </details>
  );
}

export default function Experiences() {
  const key = useRef("");
  const request = useRef(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");

  const lock = useCallback(() => {
    request.current?.abort();
    key.current = "";
    setResult(null);
    setBusy(false);
    setQuery("");
    setFilter("");
    setError("");
  }, []);

  useEffect(() => {
    let timer;
    function reset() {
      clearTimeout(timer);
      timer = setTimeout(lock, 10 * 60 * 1000);
    }
    reset();
    window.addEventListener("pagehide", lock);
    window.addEventListener("pointerdown", reset);
    window.addEventListener("keydown", reset);
    return () => {
      request.current?.abort();
      key.current = "";
      clearTimeout(timer);
      window.removeEventListener("pagehide", lock);
      window.removeEventListener("pointerdown", reset);
      window.removeEventListener("keydown", reset);
    };
  }, [lock]);

  async function load(page, search, accessKey = key.current) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    if (result) window.scrollTo(0, 0);
    setBusy(true);
    setError("");
    try {
      const data = await adminRequest("/api/admin/experiences/list", {
        method: "POST", cache: "no-store", redirect: "error",
        headers: { Authorization: "Bearer " + accessKey },
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]),
        body: JSON.stringify({ page, search }),
      });
      if (controller.signal.aborted) return;
      if (!Array.isArray(data?.items)) throw new Error();
      key.current = accessKey;
      setFilter(search);
      setResult(data);
    } catch (err) {
      if (controller.signal.aborted) return;
      if ([401, 403, 503].includes(err.status)) lock();
      setError(err.status === 401 || err.status === 403 ? "That key was rejected. Check it and try again." :
        err.status === 503 ? "Experience access is unavailable. Check the backend key and service." :
        "Couldn’t load submissions. Check the connection and try again.");
    } finally {
      if (request.current === controller) setBusy(false);
    }
  }

  const pages = result ? Math.ceil(result.total / result.pageSize) : 0;
  return (
    <div className="experience-admin" data-clarity-mask="true">
      <div className="experience-title">
        <div>
          <h1>Student experiences</h1>
          <p>Private placement submissions from the Share Experience form.</p>
        </div>
        {result && <button type="button" onClick={lock}><LockKeyhole /> Lock</button>}
      </div>

      {!result ? (
        <form className="experience-gate" autoComplete="off" onSubmit={event => {
          event.preventDefault();
          const input = event.currentTarget.elements.accessKey;
          const value = input.value.trim();
          input.value = "";
          load(1, "", value);
        }}>
          <span className="experience-mark"><KeyRound aria-hidden="true" /></span>
          <h2>Unlock submissions</h2>
          <p>Enter the separate access key to view student details and interview experiences.</p>
          <label htmlFor="access-key">Admin access key</label>
          <input id="access-key" type="password" name="accessKey" placeholder="Enter access key"
            required autoComplete="off" disabled={busy} maxLength={512} />
          {error && <p role="alert">{error}</p>}
          <button className="experience-primary" disabled={busy}>
            {busy ? "Checking key…" : "View experiences"} <ChevronRight />
          </button>
          <small>Locks after 10 minutes of inactivity or when you leave this page.</small>
        </form>
      ) : (
        <div className="experience-panel" aria-busy={busy}>
          <form className="experience-tools" onSubmit={e => { e.preventDefault(); load(1, query.trim()); }}>
            <label>
              <Search aria-hidden="true" />
              <input type="search" aria-label="Search submissions" autoComplete="off" maxLength={120}
                placeholder="Search submissions…" value={query}
                onChange={e => setQuery(e.target.value)} />
            </label>
            <button className="experience-primary" disabled={busy}>Search</button>
            <button type="button" disabled={busy} onClick={() => load(1, filter)}><RefreshCw /> Refresh</button>
          </form>
          <div className="experience-info">
            <span role="status">{busy ? "Loading…" : `${result.total} ${filter ? "matching " : ""}submission${result.total === 1 ? "" : "s"}`}</span>
            {filter && <button type="button" onClick={() => { setQuery(""); load(1, ""); }}>Clear filter <X /></button>}
            <span>Newest first · IST</span>
          </div>
          {error && <p role="alert">{error}</p>}
          {result.items.map(item => <Experience item={item} key={item.id} />)}
          {!result.items.length && <div className="experience-empty">
            <Inbox size={34} aria-hidden="true" />
            <h2>{filter ? "No matches found" : "No submissions yet"}</h2>
            <p>{filter ? "Try another term or clear the filter." : "Submitted experiences will appear here."}</p>
          </div>}
          {pages > 1 && <div className="experience-pages">
            <button disabled={busy || result.page <= 1} onClick={() => load(result.page - 1, filter)}><ChevronLeft /> Previous</button>
            <span>{result.page} / {pages}</span>
            <button disabled={busy || result.page >= pages} onClick={() => load(result.page + 1, filter)}>Next <ChevronRight /></button>
          </div>}
        </div>
      )}
    </div>
  );
}
