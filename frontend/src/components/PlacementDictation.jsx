import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";

const base = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "") + "/api/voice";

const HOLD_MS = 350;
const SAMPLE_RATE = 16000;
const LOCAL_LIMIT = 120 * SAMPLE_RATE;

function wav(chunks, samples) {
  const header = new DataView(new ArrayBuffer(44));
  function tag(offset, value) {
    for (let i=0; i<value.length; i++) header.setUint8(offset+i,value.charCodeAt(i));
  }
  tag(0,"RIFF"); header.setUint32(4,36+samples*2,true); tag(8,"WAVE"); tag(12,"fmt ");
  header.setUint32(16,16,true); header.setUint16(20,1,true); header.setUint16(22,1,true);
  header.setUint32(24,16000,true); header.setUint32(28,32000,true); header.setUint16(32,2,true);
  header.setUint16(34,16,true); tag(36,"data"); header.setUint32(40,samples*2,true);
  return new Blob([header,...chunks],{type:"audio/wav"});
}

function release(s) {
  clearTimeout(s.holdTimer);
  if (s.node) s.node.port.onmessage = null;
  s.stream?.getTracks().forEach(track=>track.stop());
  s.node?.disconnect();
  if (s.context && s.context.state!=="closed") s.context.close().catch(()=>{});
}

async function api(path, signal, options={}) {
  const response=await fetch(base+path,{...options,signal:AbortSignal.any([signal,AbortSignal.timeout(70000)])});
  if (!response.ok) {
    const value=await response.json().catch(()=>null);
    const fallback = response.status === 404
      ? "Voice transcription is missing on this server. Retry after the backend is updated."
      : "Can’t reach the voice service. Check the connection and retry.";
    throw new Error(response.status !== 404 && typeof value?.detail === "string" ? value.detail : fallback);
  }
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("Voice service returned an unexpected response. Please retry.");
  }
  return response.json();
}

export default function PlacementDictation({field,onChange,onBusy}) {
  const active=useRef(null);
  const [holding, setHolding] = useState(false);
  const [stage,setStage]=useState("idle");
  const [smart,setSmart]=useState(true);
  const [seconds,setSeconds]=useState(0);
  const [levels,setLevels]=useState([]);
  const [message,setMessage]=useState("");
  const [last,setLast]=useState(null);
  const cancel = useCallback(() => {
    const s=active.current;
    active.current=null;
    setHolding(false);
    if (s) { s.controller.abort(); release(s); }
    setStage("idle"); onBusy(false);
  }, [onBusy]);
  useEffect(()=>{
    function hidden() {
      if (document.hidden && active.current && !active.current.blob) {
        cancel(); setMessage("Recording cancelled when you left the page.");
      }
    }
    function escape(event) {
      if (event.key === "Escape" && active.current) {
        cancel();
        setMessage("Dictation cancelled. Your text is unchanged.");
      }
    }
    document.addEventListener("keydown", escape);
    document.addEventListener("visibilitychange",hidden);
    return ()=>{
      document.removeEventListener("keydown", escape);
      document.removeEventListener("visibilitychange",hidden);
      const s=active.current;
      active.current=null;
      if (s) {s.controller.abort();release(s);}
    };
  },[cancel]);

  async function processClip(s) {
    if (!s || s.processing || active.current !== s) return;
    s.processing = true;
    setHolding(false);
    setStage("transcribing"); setMessage("");
    const signal=s.controller.signal;
    try {
      const result=await api("/transcribe",signal,{method:"POST",body:s.blob});
      if (active.current!==s) return;
      let value=result.raw_transcript;
      if (!value?.trim()) throw new Error("No speech detected. Cancel and try again or keep typing.");
      let warnings=result.uncertain_segments || [];
      if (s.smart) {
        setStage("formatting");
        try {
          const clean=await api("/refine",signal,{method:"POST",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({transcript:value})});
          if (!clean.cleaned_transcript?.trim()) throw new Error("Empty formatting response");
          value=clean.cleaned_transcript;
          warnings=[...warnings,...(clean.ambiguities || [])];
        } catch {
          if (active.current !== s) return;
          setMessage("Formatting unavailable. The original transcript is ready.");
        }
      }
      if (active.current!==s) return;
      const previous=field.current.value;
      const start=previous.length+(previous && !/\s$/.test(previous)?1:0);
      const next=previous.padEnd(start," ")+value;
      setLast({raw:result.raw_transcript,value,start,warnings});
      if (next.length<=12000) {field.current.value=next;onChange();}
      else setMessage("The transcript exceeds the form limit. Copy the parts you want from Original transcript.");
      active.current=null;setStage("idle");onBusy(false);
    } catch(e) {
      if (active.current !== s) return;
      s.processing = false;
      const reason = e.name === "TimeoutError" ? "Transcription timed out." :
        e instanceof TypeError ? "Couldn’t connect to the voice service." : e.message;
      setMessage(reason + " Your recording is available to retry on this page.");
      setStage("retry");
      onBusy(false);
    }
  }
  async function start(pointerId = null) {
    if (active.current) return;
    const s = {
      controller: new AbortController(), chunks: [], samples: 0, smart,
      pointerId, pressedAt: performance.now(), maxSamples: LOCAL_LIMIT,
    };
    active.current = s;
    onBusy(true);
    setMessage("");
    setStage("starting");
    setSeconds(0);
    setLevels([]);
    if (pointerId !== null) {
      s.holdTimer = setTimeout(() => {
        if (active.current === s && s.pointerId !== null) setHolding(true);
      }, HOLD_MS);
    }

    // The local cap keeps recording bounded even while a remote service wakes up.
    api("/limits", s.controller.signal).then(limit => {
      if (active.current !== s || s.blob) return;
      const max = Math.floor(Math.min(limit.max_seconds * SAMPLE_RATE, (limit.max_bytes - 44) / 2));
      if (Number.isFinite(max) && max >= 1600) s.maxSamples = Math.min(LOCAL_LIMIT, max);
      if (s.samples >= s.maxSamples) {
        // A slower server may return a shorter limit after capture has started.
        let remaining = s.maxSamples;
        s.chunks = s.chunks.map(chunk => {
          const part = chunk.subarray(0, remaining);
          remaining -= part.length;
          return part;
        });
        s.samples = s.maxSamples;
        stop();
      }
    }).catch(() => {
      if (active.current === s && !s.blob) {
        setMessage("Voice service hasn’t responded. Recording locally, up to 2 minutes.");
      }
    });

    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode || !window.AudioContext) {
        throw new Error("Microphone unavailable. Use HTTPS or localhost in a supported browser, or keep typing.");
      }
      s.context = new AudioContext({ sampleRate: SAMPLE_RATE });
      // Request permission during the user gesture, in parallel with recorder setup.
      const microphone = navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, noiseSuppression: true, echoCancellation: true },
      }).then(stream => {
        if (active.current !== s) stream.getTracks().forEach(track => track.stop());
        else s.stream = stream;
      });
      await Promise.all([microphone, s.context.resume(), s.context.audioWorklet.addModule("/placement-recorder.js")]);
      if (active.current !== s) return;
      s.node = new AudioWorkletNode(s.context, "placement-recorder");
      s.context.createMediaStreamSource(s.stream).connect(s.node);
      s.node.connect(s.context.destination);
      s.node.onprocessorerror = () => {
        if (active.current === s && !s.blob) {
          cancel();
          setMessage("The recorder stopped unexpectedly. Try again or keep typing.");
        }
      };
      s.node.port.onmessage = ({ data }) => {
        if (active.current !== s || s.blob) return;
        if (data === "stopped") {
          if (s.samples < 1600) {
            cancel();
            setMessage("That recording was too short. Wait for Recording, then speak.");
            return;
          }
          if (s.samples > s.maxSamples) {
            cancel();
            setMessage("This clip exceeded the server limit. Please record a shorter message.");
            return;
          }
          s.blob = wav(s.chunks, s.samples);
          s.chunks = [];
          release(s);
          processClip(s);
          return;
        }
        const part = data.subarray(0, Math.max(0, s.maxSamples - s.samples));
        s.chunks.push(part);
        s.samples += part.length;
        setSeconds(Math.floor(s.samples / SAMPLE_RATE));
        const peak = part.reduce((m, v) => Math.max(m, Math.abs(v)), 0) / 32768;
        setLevels(old => [...old.slice(-23), peak]);
        if (s.samples >= s.maxSamples) stop();
      };
      s.stream.getAudioTracks()[0].onended = () => {
        if (active.current === s && !s.stopping) stop();
      };
      setStage("recording");
    } catch (e) {
      if (active.current !== s) return;
      cancel();
      const reasons = {
        NotAllowedError: "Microphone permission denied. Allow access or continue typing.",
        NotFoundError: "No microphone found. Connect one or continue typing.",
        NotReadableError: "The microphone is busy. Close other recording apps and retry.",
      };
      setMessage(reasons[e.name] || "Couldn’t start recording. Check your microphone and reload the page.");
    }
  }

  function stop() {
    const s = active.current;
    if (!s?.node || s.stopping) return;
    s.stopping = true;
    s.pointerId = null;
    clearTimeout(s.holdTimer);
    setHolding(false);
    s.node.port.postMessage("stop");
    setStage("stopping");
  }

  function pointerDown(event) {
    if (!event.isPrimary || event.button !== 0) return;
    if (active.current) {
      if (active.current.pointerId === null) active.current.stopPointer = event.pointerId;
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    start(event.pointerId);
  }

  function pointerUp(event) {
    const s = active.current;
    if (!s || s.stopping || s.blob || !event.isPrimary || event.button !== 0) return;
    if (s.pointerId === null) {
      if (s.stopPointer !== event.pointerId) return;
      if (s.node) stop();
      else cancel();
      return;
    }
    if (s.pointerId !== event.pointerId) return;
    s.pointerId = null;
    clearTimeout(s.holdTimer);
    setHolding(false);
    if (performance.now() - s.pressedAt < HOLD_MS) return;
    if (s.node) stop();
    else {
      cancel();
      setMessage("Released before the microphone was ready. Allow access, then try again.");
    }
  }

  function interrupt(event) {
    if (active.current?.stopPointer === event.pointerId) active.current.stopPointer = null;
    if (active.current?.pointerId === event.pointerId) {
      cancel();
      setMessage("Recording cancelled. Your text is unchanged.");
    }
  }

  // Pointer gestures are handled above. Keyboard and assistive clicks have detail 0.
  function activate(event) {
    if (event.detail !== 0) return;
    if (!active.current) start();
    else if (active.current.node) stop();
    else cancel();
  }

  function pause() {
    const paused=stage==="recording";
    active.current.node.port.postMessage(paused?"pause":"resume");
    active.current.stream.getAudioTracks().forEach(track=>{track.enabled=!paused;});
    setStage(paused?"paused":"recording");
  }
  function undo() {
    const current=field.current.value;
    if(current.slice(last.start,last.start+last.value.length)!==last.value) {
      setMessage("This passage has been edited. Copy the wording you want from Original transcript.");return;
    }
    const next=current.slice(0,last.start)+last.raw+current.slice(last.start+last.value.length);
    if(next.length>12000){setMessage("Restoring would exceed the form limit.");return;}
    field.current.value=next;onChange();setLast({...last,value:last.raw});
  }
  const button="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium";
  return <div role="group" aria-label="Voice dictation" className="share-voice space-y-2">
    <div className="flex flex-wrap items-center gap-2">
      {["idle", "starting", "recording", "paused"].includes(stage) && (
        <button type="button" className={button + " speak-button"}
          aria-describedby="dictation-help" aria-pressed={stage !== "idle"}
          onPointerDown={pointerDown} onPointerUp={pointerUp}
          onPointerCancel={interrupt} onLostPointerCapture={interrupt}
          onContextMenu={e => e.preventDefault()} onClick={activate}>
          {stage === "idle" ? <Mic size={16} aria-hidden="true" /> : <Square size={14} fill="currentColor" aria-hidden="true" />}
          {stage === "idle" ? (last ? "Record again" : "Speak") :
            stage === "starting" ? "Opening mic…" : holding ? "Release to stop" : "Stop Recording"}
        </button>
      )}
      {stage === "idle" && <select aria-label="Transcription mode" value={smart?"smart":"raw"} onChange={e=>setSmart(e.target.value==="smart")}><option value="smart">Smart Flow</option><option value="raw">Raw transcript</option></select>}
      {["recording","paused"].includes(stage) && <>
        <span className="voice-time">{stage==="paused"?"Paused":"● Recording"} · {seconds}s</span>
        <span aria-hidden="true" className="flex h-7 items-center gap-px">{levels.map((v,i)=><i key={i} className="w-1 rounded bg-blue-600" style={{height:Math.max(2,v*28)}}/>)}</span>
        <button type="button" className={button} onClick={pause}>{stage==="paused"?"Resume":"Pause"}</button>
      </>}
      {stage==="retry" && <button type="button" className={button} onClick={()=>{onBusy(true);processClip(active.current);}}>Retry transcription</button>}
      {stage!=="idle" && <button type="button" className={button} onClick={cancel} aria-label="Cancel recording">Cancel</button>}
    </div>
    <p id="dictation-help">Click to start and stop, or hold to speak and release to finish. Press Esc to cancel.</p>
    <p className="text-xs text-slate-600">Stopping sends audio for transcription. Smart Flow also sends the transcript for AI formatting. Avoid speaking personal details.</p>
    <p role="status">{({recording:message || (holding ? "Release to transcribe." : "Click Stop Recording when you finish."),paused:"Recording paused",starting:"Allow microphone access when prompted.",stopping:"Finishing recording…",transcribing:"Transcribing your experience…",formatting:"Formatting your transcript…"})[stage] || message}</p>
    {last && <details><summary>Original transcript</summary><p className="whitespace-pre-wrap">{last.raw}</p>
      {last.warnings.length>0 && <p>Please check: {last.warnings.join(" · ")}</p>}
      {last.raw!==last.value && <button type="button" className={button} onClick={undo}>Undo formatting</button>}</details>}
  </div>;
}
