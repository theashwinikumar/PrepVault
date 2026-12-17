import { useCallback, useEffect, useRef, useState } from "react";
import { Mic } from "lucide-react";

const base = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "") + "/api/voice";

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
  s.stream?.getTracks().forEach(track=>track.stop());
  s.node?.disconnect();
  if (s.context && s.context.state!=="closed") s.context.close().catch(()=>{});
}

async function api(path, signal, options={}) {
  const response=await fetch(base+path,{...options,signal:AbortSignal.any([signal,AbortSignal.timeout(70000)])});
  if (!response.ok) {
    const value=await response.json().catch(()=>null);
    throw new Error(typeof value?.detail==="string"?value.detail:"Voice service is unavailable.");
  }
  return response.json();
}

export default function PlacementDictation({field,onChange,onBusy}) {
  const active=useRef(null);
  const [stage,setStage]=useState("idle");
  const [smart,setSmart]=useState(true);
  const [seconds,setSeconds]=useState(0);
  const [levels,setLevels]=useState([]);
  const [message,setMessage]=useState("");
  const [last,setLast]=useState(null);
  const cancel = useCallback(() => {
    const s=active.current;
    active.current=null;
    if (s) { s.controller.abort(); release(s); }
    setStage("idle"); onBusy(false);
  }, [onBusy]);
  useEffect(()=>{
    function hidden() {
      if (document.hidden && active.current && !active.current.blob) {
        cancel(); setMessage("Recording cancelled when you left the page.");
      }
    }
    document.addEventListener("visibilitychange",hidden);
    return ()=>{
      document.removeEventListener("visibilitychange",hidden);
      const s=active.current;
      active.current=null;
      if (s) {s.controller.abort();release(s);}
    };
  },[cancel]);

  async function processClip(s) {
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
          value=clean.cleaned_transcript;
          warnings=[...warnings,...clean.ambiguities];
        } catch {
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
      if (active.current===s) {setMessage(e.message);setStage("retry");onBusy(false);}
    }
  }
  async function start() {
    if (active.current) return;
    const s={controller:new AbortController(),chunks:[],samples:0,smart};
    active.current=s;onBusy(true);setMessage("");setStage("starting");setSeconds(0);setLevels([]);
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) throw new Error("Microphone unavailable. Use a supported browser over HTTPS or type below.");
      s.context=new AudioContext({sampleRate:16000});
      await s.context.resume();
      const limit=await api("/limits",s.controller.signal);
      if (active.current!==s) return;
      await s.context.audioWorklet.addModule("/placement-recorder.js");
      if (active.current!==s) return;
      s.stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,noiseSuppression:true,echoCancellation:true}});
      if (active.current!==s) {release(s);return;}
      s.node=new AudioWorkletNode(s.context,"placement-recorder");
      s.context.createMediaStreamSource(s.stream).connect(s.node);
      s.node.connect(s.context.destination); // Worklet outputs silence.
      const max=Math.floor(limit.max_seconds*16000);
      s.node.port.onmessage=({data})=>{
        if (active.current!==s) return;
        if (data==="stopped") {
          if (!s.samples) {cancel();setMessage("No audio captured. Try again or type your experience.");return;}
          s.blob=wav(s.chunks,s.samples);s.chunks=[];release(s);processClip(s);return;
        }
        const part=data.subarray(0,Math.min(data.length,max-s.samples));
        s.chunks.push(part);s.samples+=part.length;setSeconds(Math.floor(s.samples/16000));
        const peak=part.reduce((m,v)=>Math.max(m,Math.abs(v)),0)/32768;
        setLevels(old=>[...old.slice(-31),peak]);
        if (s.samples>=max && !s.stopping) stop();
      };
      s.stream.getAudioTracks()[0].onended=()=>{if(active.current===s && !s.stopping) stop();};
      setStage("recording");
    } catch(e) {
      if (active.current===s) {cancel();setMessage(e.name==="NotAllowedError"?"Microphone permission denied. Allow access or continue typing.":e.message);}
    }
  }
  function stop() {
    const s=active.current;
    if (!s?.node || s.stopping) return;
    s.stopping=true;s.node.port.postMessage("stop");setStage("stopping");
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
      {stage==="idle" && <><button type="button" className={button+" speak-button"} onClick={start}><Mic size={16} className="inline"/> {last?"Record again":"Speak"}</button>
      <select aria-label="Transcription mode" value={smart?"smart":"raw"} onChange={e=>setSmart(e.target.value==="smart")}><option value="smart">Smart Flow</option><option value="raw">Raw transcript</option></select></>}
      {["recording","paused"].includes(stage) && <><span>{stage==="paused"?"Paused":"● Recording"} · {seconds}s</span>
        <span aria-hidden="true" className="flex h-7 items-center gap-px">{levels.map((v,i)=><i key={i} className="w-1 rounded bg-blue-600" style={{height:Math.max(2,v*28)}}/>)}</span>
        <button type="button" className={button} onClick={pause}>{stage==="paused"?"Resume":"Pause"}</button><button type="button" className={button} onClick={stop}>Stop Recording</button></>}
      {stage==="retry" && <button type="button" className={button} onClick={()=>{onBusy(true);processClip(active.current);}}>Retry transcription</button>}
      {stage!=="idle" && <button type="button" className={button} onClick={cancel} aria-label="Cancel recording">Cancel</button>}
    </div>
    <p className="text-xs text-slate-600">Stopping sends audio for transcription. Smart Flow also sends the transcript for AI formatting. Avoid speaking personal details.</p>
    <p role="status">{({recording:"Recording in progress",paused:"Recording paused",starting:"Opening microphone…",stopping:"Finishing recording…",transcribing:"Transcribing your experience…",formatting:"Formatting your transcript…"})[stage] || message}</p>
    {last && <details><summary>Original transcript</summary><p className="whitespace-pre-wrap">{last.raw}</p>
      {last.warnings.length>0 && <p>Please check: {last.warnings.join(" · ")}</p>}
      {last.raw!==last.value && <button type="button" className={button} onClick={undo}>Undo formatting</button>}</details>}
  </div>;
}
