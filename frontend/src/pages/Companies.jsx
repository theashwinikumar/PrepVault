import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { Building2, Search, ChevronRight } from "lucide-react";
import Navbar from "../components/common/Navbar";
import Footer from "../components/common/Footer";
import { useCompanies } from "../features/companies/useCompanies";
function CompanyCard({ company }) {
  return <Link to={`/company/${company.slug}`} className="flex items-center gap-4 rounded-lg border border-slate-300 bg-white p-4 hover:border-sky-500">
    <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-sky-100 font-bold text-sky-800">{company.name.charAt(0)}</span>
    <span className="min-w-0 flex-1"><strong className="block break-words">{company.name}</strong>
      {Number.isInteger(company.question_count) && <small>{company.question_count} published questions</small>}</span>
    <ChevronRight size={18} aria-hidden="true" />
  </Link>;
}

export default function Companies() {
  const { companies, loading, error, retry } = useCompanies();
  const [limit, setLimit] = useState(12);
  const [filter, setFilter] = useState("");
  const [highVolume, setHighVolume] = useState(false);
  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return companies.filter(company => company.name.toLowerCase().includes(q) && (!highVolume || company.question_count >= 40));
  }, [companies, filter, highVolume]);

  return (
    <div className="min-h-screen bg-white text-slate-800 font-sans flex flex-col">
      <Navbar />

      <main id="main-content" tabIndex={-1} className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-8 space-y-8">
        <h1 className="text-3xl font-extrabold tracking-tight">Companies</h1>
        {/* Search & Tier Pills Bar */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex-1 max-w-md"><label htmlFor="company-search" className="mb-2 block font-semibold">Search companies</label><div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="company-search" type="search"
                value={filter}
                onChange={(e) => { setFilter(e.target.value); setLimit(12); }}
                placeholder="Search by company name…"
                className="w-full pl-9 pr-4 py-2.5 rounded-xl text-xs sm:text-sm bg-slate-50 border border-slate-200 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
            </div>

            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={highVolume} onChange={event => { setHighVolume(event.target.checked); setLimit(12); }} />
              40+ published questions
            </label>
          </div>
        </div>
        {!loading && !error && <p role="status">{shown.length} companies found</p>}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="h-44 bg-white rounded-2xl border border-slate-200 p-5 animate-pulse" />
            ))}
          </div>
        ) : error ? (<div role="alert">Could not load companies. <button type="button" onClick={retry}>Retry</button></div>)
          : !companies.length ? (<p>No companies available yet.</p>) : shown.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
            <Building2 className="w-8 h-8 text-slate-300 mx-auto" />
            <h3 className="font-bold text-slate-800 text-base">No companies found</h3>
            <p className="text-xs text-slate-500">
              No company matched "{filter}". Try clearing your search term.
            </p>
            <button
              onClick={() => {
                setFilter("");
                setHighVolume(false);
                setLimit(12);
              }}
              className="text-xs font-semibold text-sky-600 hover:underline"
            >
              Reset Search & Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {shown.slice(0, limit).map((c) => (
              <CompanyCard key={c.slug} company={c} />
            ))}
          </div>
        )}
        {!loading && shown.length > limit && <button type="button" onClick={() => setLimit(limit + 12)} className="w-full rounded-lg border border-slate-400 py-3 font-semibold text-blue-700">Show more companies</button>}
      </main>

      <Footer />
    </div>
  );
}
