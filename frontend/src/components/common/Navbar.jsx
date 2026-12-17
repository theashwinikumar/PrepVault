import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowUpRight, Bookmark, ChartNoAxesColumn, ChevronDown, CircleCheck, Plus } from "lucide-react";
import { useAdminQuestions } from "../../context/AdminQuestionContext";
import "./OceanNavbar.css";

const links = [
  ["Questions", "/questions", /^\/(?:questions|question-bank|question\/[^/]+)?\/?$/],
  ["Companies", "/companies", /^\/(?:companies|company\/[^/]+(?:\/[^/]+)?)\/?$/],
  ["About", "/about", /^\/about\/?$/],
];

// Each route mounts a new header. Remember the last label, then measure both
// labels in the current layout so the slide also works after a resize.
let previousPath;
function NavLinks({ pathname, close }) {
  const row = useRef(null);
  const active = links.find(([, , pattern]) => pattern.test(pathname))?.[1];
  useLayoutEffect(() => {
    const target = row.current.querySelector('[aria-current]');
    const start = previousPath && row.current.querySelector(`a[href="${previousPath}"]`);
    previousPath = active;
    if (!target || !start || start === target || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const from = start.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    if (!to.width) return;
    target.querySelector("i").animate([
      { transform: `translateX(${from.left - to.left}px) scaleX(${from.width / to.width})` },
      { transform: "none" },
    ], { duration: 380, easing: "cubic-bezier(.22,1,.36,1)" });
  }, [active]);

  return <div ref={row} className="ocean-links">
    {links.map(([label, path]) => (
      <Link key={path} to={path} onClick={close} aria-current={active === path ? "page" : undefined}>
        {label}<i aria-hidden="true" />
      </Link>
    ))}
  </div>;
}

function subscribe(listener) {
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}

function countStored(key) {
  try {
    const values = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(values) ? new Set(values).size : 0;
  } catch {
    return 0;
  }
}

// Read the same sets as useBookmarks and useProgress on every disclosure.
// Storage events keep the open panel in sync with other tabs.
function ProgressContent({ close }) {
  const { overview } = useAdminQuestions();
  const saved = useSyncExternalStore(subscribe, () => countStored("cmrit_bookmarks"), () => 0);
  const solved = useSyncExternalStore(subscribe, () => countStored("cmrit_completed_questions"), () => 0);
  const total = overview?.total_questions;
  const reliable = Number.isSafeInteger(total) && total > 0 && solved <= total;
  const fraction = reliable ? solved / total : 0;
  const percent = Math.round(fraction * 100);

  return <>
    <div className="ocean-heading">
      <div><small>Your preparation</small><h2>My Progress</h2></div>
      {reliable && <div className="ocean-ring" aria-hidden="true">
        <svg viewBox="0 0 60 60">
          <circle cx="30" cy="30" r="26" />
          <circle cx="30" cy="30" r="26" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - fraction * 100} />
        </svg>
        {percent}%
      </div>}
    </div>
    <div className="ocean-counts" aria-live="polite">
      <Link to="/questions?bookmarks=true" onClick={close}>
        <Bookmark size={19} aria-hidden="true" />Saved Questions<strong key={saved}>{saved}</strong>
      </Link>
      <Link to="/questions?status=solved" onClick={close}>
        <CircleCheck size={19} aria-hidden="true" />Solved Questions<strong key={solved}>{solved}</strong>
      </Link>
    </div>
    {reliable && <div className="ocean-meter" role="progressbar" aria-label="Questions solved" aria-valuenow={percent}
      aria-valuetext={`${solved} of ${total} questions solved`}>
      <span style={{ transform: `scaleX(${fraction})` }} />
    </div>}
    <p>Keep learning. Keep moving forward.</p>
  </>;
}

export default function Navbar() {
  const location = useLocation();
  return <OceanHeader key={location.pathname} location={location} />;
}

function OceanHeader({ location: { pathname, search } }) {
  const [visited, setVisited] = useState(false);
  const [menu, setMenu] = useState(false);
  const [progress, setProgress] = useState(false);
  const header = useRef(null);
  const island = useRef(null);
  const toggle = useRef(null);
  const hamburger = useRef(null);
  function close() {
    setProgress(false);
    setMenu(false);
  }

  useEffect(() => {
    const breakpoint = matchMedia("(max-width: 879px)");
    breakpoint.addEventListener("change", close);
    window.addEventListener("popstate", close);
    return () => {
      breakpoint.removeEventListener("change", close);
      window.removeEventListener("popstate", close);
    };
  }, []);

  useEffect(() => {
    if (!menu && !progress) return;
    function dismiss(event) {
      if (!header.current.contains(event.target)) close();
      else if (!island.current.contains(event.target)) setProgress(false);
    }
    function escape(event) {
      if (event.key !== "Escape") return;
      if (progress) {
        setProgress(false);
        toggle.current.focus();
      } else {
        close();
        hamburger.current.focus();
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [menu, progress]);

  return <div className="ocean-space">
    <header ref={header} className="ocean-nav">
      <div className="ocean-row">
        <Link className="ocean-brand" to="/" onClick={close} aria-label="CMRIT PrepVault">
          <img src="/cmrit/cmrit-logo.png" alt="" width="229" height="148" />
          <span><small>CMRIT</small>Prep<b>Vault</b></span>
        </Link>
        <button className="ocean-menu" type="button" ref={hamburger} aria-label="Navigation menu"
          aria-controls="ocean-navigation" aria-expanded={menu} onClick={() => setMenu(!menu)}>
          <i /><i /><i />
        </button>
        <nav id="ocean-navigation" aria-label="Main navigation" data-open={menu}>
          <NavLinks pathname={pathname} close={close} />
          <div className="ocean-island" ref={island}>
            <button type="button" ref={toggle} className="ocean-trigger" aria-expanded={progress}
              aria-controls="ocean-progress" onClick={() => { setVisited(true); setProgress(!progress); }}>
              <ChartNoAxesColumn size={18} aria-hidden="true" />My Progress<ChevronDown size={16} aria-hidden="true" />
            </button>
            <section id="ocean-progress" aria-label="My Progress" inert={!progress} data-open={progress}>
              {visited && <ProgressContent close={close} />}
            </section>
          </div>
        </nav>
        <Link className="ocean-share" to="/share-experience" state={{ from: pathname + search }}
          aria-current={pathname === "/share-experience" ? "page" : undefined} aria-label="Share Experience" onClick={close}>
          <Plus size={16} aria-hidden="true" />Share Experience<ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </header>
  </div>;
}
