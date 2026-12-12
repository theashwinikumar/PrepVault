import { useEffect, useState } from "react";
import { fetchCompanies } from "../../services/questionApi";

export function useCompanies() {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    fetchCompanies({signal: controller.signal})
      .then(companies => {
        if (!Array.isArray(companies)) throw new Error("Invalid company directory response.");
        if (!controller.signal.aborted) setResult({attempt, companies});
      })
      .catch(error => {
        if (!controller.signal.aborted) setResult({attempt, error: error.message});
      });
    return () => controller.abort();
  }, [attempt]);
  return {companies: result?.companies ?? [], loading: result?.attempt !== attempt,
    error: result?.attempt === attempt ? result.error : null, retry: () => setAttempt(n => n + 1)};
}
