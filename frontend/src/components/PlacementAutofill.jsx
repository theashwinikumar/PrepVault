import { useEffect, useRef, useState } from "react";
import PlacementDictation from "./PlacementDictation";

const endpoint = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "") + "/api/voice/autofill";

export default function PlacementAutofill({ form }) {
  const narrative = useRef(null);
  const active = useRef(null);
  const [recording, setRecording] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => () => active.current?.abort(), []);

  async function fill() {
    const transcript = narrative.current.value.trim();
    if (!transcript) { setNotice("Describe your experience first."); return; }
    if (active.current || recording) return;
    const request = new AbortController();
    active.current = request;
    setLoading(true);
    setNotice("");
    try {
      const response = await fetch(endpoint, {
        method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({transcript}),
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(70000)]),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(typeof error?.detail === "string" ? error.detail : "Autofill is unavailable. Please retry.");
      }
      const result = await response.json();
      if (request.signal.aborted || !form.current) return;
      if (narrative.current.value.trim() !== transcript) {
        setNotice("Your description changed. Select Fill empty fields again."); return;
      }
      let count = 0;
      for (const [key, value] of Object.entries(result.fields)) {
        const control = form.current.elements.namedItem(key);
        if (!control || !["text","textarea"].includes(control.type) || control.value || !value) continue;
        control.value = value;
        count++;
      }
      const boxes = [...form.current.querySelectorAll('input[name="onlineSections"]')];
      if (!boxes.some(box => box.checked)) {
        for (const box of boxes) {
          if (result.onlineSections.includes(box.value)) { box.checked = true; count++; }
        }
      }
      setNotice(count ? "Suggestions added. Review and edit the details below." :
        "No empty fields matched your description. You can add more detail or continue manually.");
    } catch (err) {
      if (!request.signal.aborted) setNotice(err.message || "Autofill failed. Please retry.");
    } finally {
      active.current = null;
      if (!request.signal.aborted) setLoading(false);
    }
  }

  return <section className="mb-6 space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
    <label htmlFor="placement-narrative" className="block text-lg font-bold text-slate-900">Describe your placement experience</label>
    <p className="text-sm text-slate-600">Type or speak in English, Hindi or Hinglish. Even one topic you remember can help.</p>
    <textarea ref={narrative} id="placement-narrative" name="experience" rows={4} maxLength={12000}
      className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:ring-2 focus:ring-sky-500"
      placeholder="Infosys interview mein arrays aur SQL poocha. Exact question yaad nahi."/>
    <fieldset disabled={loading}><PlacementDictation field={narrative} onChange={()=>setNotice("")} onBusy={setRecording}/></fieldset>
    <button type="button" disabled={loading || recording} onClick={fill}
      className="rounded-lg bg-sky-600 px-4 py-2 font-semibold text-white disabled:opacity-60">
      {loading ? "Reading your experience…" : "Fill empty fields"}</button>
    <p className="text-xs text-slate-600">Autofill sends this description to the AI service. You can also fill the form manually below.</p>
    <p role="status" className="text-sm text-sky-800">{notice}</p>
  </section>;
}
