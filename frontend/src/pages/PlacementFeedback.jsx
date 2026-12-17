import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2, LoaderCircle, LockKeyhole } from "lucide-react";
import Navbar from "../components/common/Navbar";
import Footer from "../components/common/Footer";
import PlacementAutofill from "../components/PlacementAutofill";
import { fetchCompanies } from "../services/questionApi";
import "./PlacementFeedback.css";

const endpoint = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "") + "/api/feedback";
const branches = ["BE-CSE", "BE-ECE", "BE-ISE", "MBA", "MCA", "AInDS & CS-DS", "AIML & CS-ML"];

function StudentFields() {
  const [companies, setCompanies] = useState([]);
  useEffect(() => {
    const request = new AbortController();
    fetchCompanies({ signal: request.signal })
      .then(rows => setCompanies([...new Set(rows.map(row => row.name).filter(Boolean))]))
      .catch(() => {}); // Suggestions are optional. Manual entry always works.
    return () => request.abort();
  }, []);

  return (
    <section aria-labelledby="student-title">
      <h2 id="student-title"><span aria-hidden="true">01</span>About Student</h2>
      <p className="student-hint">Share only the details you’re comfortable providing.</p>
      <div className="student-fields">
        <label>College
          <input name="college" autoComplete="organization" maxLength={200}
            defaultValue="CMR Institute of Technology, Bengaluru" placeholder="Enter your college" />
        </label>
        <label>Email
          <input name="email" type="email" autoComplete="email" spellCheck={false}
            maxLength={150} placeholder="Enter your email address" />
        </label>
        <label>Branch
          <input name="branch" list="branches" autoComplete="off" maxLength={200} placeholder="Select or enter your branch" />
        </label>
        <datalist id="branches">{branches.map(name => <option key={name} value={name} />)}</datalist>
        <label>Student Full Name
          <input name="studentName" autoComplete="name" maxLength={200} placeholder="Enter your full name" />
        </label>
        <label>USN
          <input name="usn" maxLength={200} autoComplete="off" spellCheck={false}
            onBlur={e => { e.target.value = e.target.value.trim().toUpperCase(); }}
            placeholder="Enter your university seat number" />
        </label>
        <label>Company Name
          <input name="companyName" list="employers" autoComplete="off" maxLength={200}
            placeholder="Search or enter company name" />
        </label>
        <datalist id="employers">{companies.map(name => <option key={name} value={name} />)}</datalist>
        <label>What is the CTC offered? <small>Optional</small>
          <input name="ctcOffered" maxLength={200} placeholder="e.g. 6 LPA, 8.5 LPA, 12–15 LPA" />
        </label>
      </div>
    </section>
  );
}

export default function PlacementFeedback() {
  const from = useLocation().state?.from;
  const returnPath = typeof from === "string" && /^\/(?![/\\]|share-experience)/.test(from) ? from : "/";
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const attempt = useRef(null);
  const confirmation = useRef(null);

  useEffect(() => {
    if (sent) confirmation.current.focus();
  }, [sent]);

  async function submit(event) {
    event.preventDefault();
    if (busy || pending.current) return;
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    if (!/[\p{L}\p{N}]/u.test(values.experience)) {
      form.elements.experience.setCustomValidity("Add a topic or a few words about your experience.");
      form.elements.experience.reportValidity();
      return;
    }
    values.usn = values.usn.trim().toUpperCase();
    const body = JSON.stringify(values);
    pending.current = true;
    setSending(true);
    setError("");
    try {
      // A retry after a lost response must not save the same contribution twice.
      if (attempt.current?.body !== body) attempt.current = { body, id: crypto.randomUUID() };
      const response = await fetch(endpoint, {
        method: "POST", body, signal: AbortSignal.timeout(30000),
        headers: { "Content-Type": "application/json", "Idempotency-Key": attempt.current.id },
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.accepted !== true) {
        setError(response.status === 422 ? "Check the email and experience, then try again." :
          "We couldn’t confirm your submission. Your text is still here. Please try again.");
        return;
      }
      attempt.current = null;
      setSent(true);
    } catch {
      setError("We couldn’t confirm your submission. Check your connection and try again.");
    } finally {
      pending.current = false;
      setSending(false);
    }
  }

  return <>
    <Navbar />
    <main id="main-content" className="share-page" tabIndex={-1}>
      <Link className="share-back" to={returnPath}><ArrowLeft size={16} aria-hidden="true" /> Back</Link>
      {sent ? (
        <div className="share-success" role="status" tabIndex={-1} ref={confirmation}>
          <CheckCircle2 size={46} aria-hidden="true" />
          <h1>Thank you for sharing your experience!</h1>
          <p>Your contribution can help another CMRIT student prepare with confidence.</p>
          <Link className="share-send" to="/questions">Back to Questions <ArrowRight size={18} /></Link>
        </div>
      ) : <>
        <header>
          <h1>Share <span>Your Experience</span></h1>
          <p>What you remember today could help someone succeed tomorrow.</p>
        </header>
        <form onSubmit={submit} aria-busy={sending}>
          <fieldset disabled={sending}>
            <StudentFields />
            <section aria-labelledby="story-title">
              <h2 id="story-title"><span aria-hidden="true">02</span>Share Your Experience</h2>
              <PlacementAutofill onBusy={setBusy} />
              <p className="share-private">
                <LockKeyhole size={16} aria-hidden="true" />
                Your submission is saved for private review. AI may organize your experience. Leave personal details out of your story.
              </p>
              {error && <p role="alert">{error}</p>}
              <button className="share-send" type="submit" disabled={busy || sending}>
                {sending ? <>Submitting… <LoaderCircle className="animate-spin" size={18} /></> :
                  <>Submit Experience <ArrowRight size={18} aria-hidden="true" /></>}
              </button>
            </section>
          </fieldset>
        </form>
      </>}
    </main>
    <Footer />
  </>;
}
