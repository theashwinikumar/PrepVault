import { Link, Navigate, useParams } from "react-router-dom";
import PublicShell from "./PublicShell";
import { useCompanies } from "../features/companies/useCompanies";
import { slugify } from "../utils/slug";

export default function CompanyPage() {
  const { slug, year } = useParams();
  const { companies, loading, error, retry } = useCompanies();
  const company = companies.find(item => item.slug === slug) || companies.find(item => slugify(item.name) === slug);
  if (!loading && !error && company && !year) {
    return <Navigate replace to={`/questions?company_id=${encodeURIComponent(company.id)}`} />;
  }
  return <PublicShell><section className="mx-auto max-w-3xl space-y-4 px-4 py-12">
    {loading ? <p role="status">Loading company…</p> : error ?
      <div role="alert">Could not load company. <button onClick={retry}>Retry</button></div> :
      company ? <><h1 className="text-2xl font-bold">{company.name}</h1>
        <p>The question bank has no verified drive-year metadata for this link.</p>
        <Link to={`/questions?company_id=${encodeURIComponent(company.id)}`}>Browse published questions for this company</Link></> :
      <><h1 className="text-2xl font-bold">Company unavailable</h1><Link to="/companies">Browse companies</Link></>}
  </section></PublicShell>;
}
