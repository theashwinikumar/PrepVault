import { useRef } from "react";
import PlacementDictation from "./PlacementDictation";

// Extraction now runs on the server after the original text is safely stored.
export default function PlacementAutofill({ onBusy }) {
  const narrative = useRef(null);
  function resize() {
    const field = narrative.current;
    field.setCustomValidity("");
    field.style.height = "auto";
    field.style.height = field.scrollHeight + 2 + "px";
  }
  return <>
    <p id="story-help">Tell us whatever you remember about your placement experience. Even a small detail can help another student.</p>
    <p id="story-hint">No need to remember the exact questions. You can type or speak in your own words.</p>
    <div className="share-editor">
      <label className="sr-only" htmlFor="placement-narrative">Your experience</label>
      <textarea id="placement-narrative" name="experience" ref={narrative} required
        aria-describedby="story-help story-hint" onInput={resize} maxLength={12000}
        placeholder="I attended the Infosys interview. They asked me about SQL joins, OOP concepts and my final-year project. There was also a coding question, but I don’t remember it exactly…" />
      <PlacementDictation field={narrative} onChange={resize} onBusy={onBusy} />
    </div>
  </>;
}
