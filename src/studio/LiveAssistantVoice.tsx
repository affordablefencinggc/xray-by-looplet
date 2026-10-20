import { useEffect, useRef, useState } from "react";
import { Mic, Square, Volume2 } from "lucide-react";
import { getVoiceStatus, recordingRequest, requestVoice } from "./voiceTransport";
import { assistantUiForProject, useLiveAssistant } from "./liveAssistantState";
import { useStudio } from "./store";

/**
 * Voice requests are bound to the project that was open when the user started
 * them. A copied drawing can share every source identifier, so job ID is the
 * only identity that prevents an old request from affecting the new project.
 */
export function voiceProjectScopeMatches(
  state: { job?: { id?: unknown } } | null | undefined,
  projectId: string | null | undefined,
): boolean {
  return typeof projectId === "string" && projectId.length > 0 && state?.job?.id === projectId;
}

/** A settled voice operation is safe only when its generation and project both still match. */
export function voiceOperationScopeMatches(
  state: { job?: { id?: unknown } } | null | undefined,
  projectId: string | null | undefined,
  operationGeneration: number,
  currentGeneration: number,
): boolean {
  return operationGeneration === currentGeneration && voiceProjectScopeMatches(state, projectId);
}

export function LiveAssistantVoice({ reply, onMessage }: { reply: string; onMessage: (text: string) => void }) {
  const [available, setAvailable] = useState(false), [state, setState] = useState("idle");
  const cleanup = useRef<() => void>(() => {}), generation = useRef(0);
  const jobId = useStudio((studio) => studio.job.id);
  const previousJobId = useRef(jobId);
  const operationIsCurrent = (id: number, projectId: string) =>
    voiceOperationScopeMatches(useStudio.getState(), projectId, id, generation.current);
  useEffect(() => {
    let active = true;
    getVoiceStatus().then(s => { if (active) setAvailable(s.available); }).catch(() => {});
    return () => { active = false; generation.current++; cleanup.current(); };
  }, []);
  // A job switch must stop an in-flight microphone or audio request. Do not
  // let its completion reset the new project's voice controls afterwards.
  useEffect(() => {
    if (previousJobId.current === jobId) return;
    previousJobId.current = jobId;
    generation.current++;
    cleanup.current();
    cleanup.current = () => {};
    setState("idle");
  }, [jobId]);
  const cancel = (projectId?: string) => {
    generation.current++;
    cleanup.current();
    cleanup.current = () => {};
    if (!projectId || voiceProjectScopeMatches(useStudio.getState(), projectId)) setState("idle");
  };
  async function record() {
    const projectId = useStudio.getState().job.id;
    cancel(); const id = generation.current;
    if (!operationIsCurrent(id, projectId)) return;
    setState("permission");
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw Error("Microphone recording is unavailable in this browser.");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!operationIsCurrent(id, projectId)) { stream.getTracks().forEach(t => t.stop()); return; }
      const mimeType = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find(t => MediaRecorder.isTypeSupported(t));
      if (!mimeType) { stream.getTracks().forEach(t => t.stop()); throw Error("No supported microphone audio format."); }
      const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 });
      const chunks: Blob[] = []; let size = 0;
      const abort = new AbortController();
      const timer = window.setTimeout(() => { if (recorder.state === "recording") recorder.stop(); }, 60000);
      let released = false;
      const release = () => { if (released) return; released = true; clearTimeout(timer); stream.getTracks().forEach(t => t.stop()); };
      cleanup.current = () => { recorder.onstop = null; if (recorder.state !== "inactive") recorder.stop(); release(); abort.abort(); };
      recorder.ondataavailable = e => { if (e.data.size) { chunks.push(e.data); size += e.data.size; if (size > 2 * 1024 * 1024 && recorder.state === "recording") recorder.stop(); } };
      recorder.onerror = () => {
        if (!operationIsCurrent(id, projectId)) return;
        cancel(projectId);
        if (voiceProjectScopeMatches(useStudio.getState(), projectId)) onMessage("Microphone recording failed. Please try again.");
      };
      recorder.onstop = async () => {
        release();
        if (!operationIsCurrent(id, projectId)) return;
        setState("transcribing");
        try {
          const result = await requestVoice(await recordingRequest(new Blob(chunks, { type: mimeType })), abort.signal);
          if (!operationIsCurrent(id, projectId)) return;
          if (!result.transcript?.trim()) { onMessage("No speech was detected. Try again closer to the microphone."); return; }
          // A transcript started in one project must not be appended after the user opens another.
          if (!voiceProjectScopeMatches(useStudio.getState(), projectId)) return;
          const oldDraft = assistantUiForProject(useLiveAssistant.getState(), projectId).draft;
          const combined = [oldDraft.trim(), result.transcript.trim()].filter(Boolean).join(" ");
          useLiveAssistant.setState({ draft: combined.slice(0, 1500), draftProjectId: projectId });
          onMessage(combined.length > 1500 ? "Speech added up to the 1,500-character limit. Review the instructions before sending." : "Speech added to your instructions. Review them before preparing the drawing review.");
        } catch (e) {
          if (!operationIsCurrent(id, projectId)) return;
          const message = e instanceof Error ? e.message : "Speech transcription failed.";
          cancel(projectId);
          if (voiceProjectScopeMatches(useStudio.getState(), projectId)) onMessage(message);
        }
        finally { if (operationIsCurrent(id, projectId)) setState("idle"); }
      };
      stopRecording.current = () => { if (operationIsCurrent(id, projectId) && recorder.state === "recording") recorder.stop(); };
      if (!operationIsCurrent(id, projectId)) { release(); return; }
      recorder.start(500); setState("recording");
    } catch (e) {
      if (!operationIsCurrent(id, projectId)) return;
      const message = e instanceof Error ? e.message : "Microphone access failed.";
      cancel(projectId);
      if (voiceProjectScopeMatches(useStudio.getState(), projectId)) onMessage(message);
    }
  }
  const stopRecording = useRef<() => void>(() => {});
  async function speak() {
    const projectId = useStudio.getState().job.id;
    cancel(); const id = generation.current, abort = new AbortController();
    if (!operationIsCurrent(id, projectId)) return;
    const player = new Audio(); let url: string | undefined;
    cleanup.current = () => {
      abort.abort();
      player.onended = null;
      player.onerror = null;
      player.pause();
      player.removeAttribute("src");
      if (url) URL.revokeObjectURL(url);
    };
    setState("speaking");
    try {
      const result = await requestVoice({ action: "speak", text: reply.slice(0, 3000) }, abort.signal);
      if (!operationIsCurrent(id, projectId)) return;
      if (!result.audioBase64) throw Error("No speech audio returned.");
      url = URL.createObjectURL(new Blob([Uint8Array.from(atob(result.audioBase64), c => c.charCodeAt(0))], { type: "audio/mpeg" }));
      if (!operationIsCurrent(id, projectId)) { URL.revokeObjectURL(url); return; }
      player.src = url;
      player.onended = () => { if (operationIsCurrent(id, projectId)) cancel(projectId); };
      player.onerror = () => {
        if (!operationIsCurrent(id, projectId)) return;
        cancel(projectId);
        if (voiceProjectScopeMatches(useStudio.getState(), projectId)) onMessage("Speech audio could not play.");
      };
      if (!operationIsCurrent(id, projectId)) return;
      await player.play();
      if (!operationIsCurrent(id, projectId)) return;
    } catch (e) {
      if (!operationIsCurrent(id, projectId)) return;
      const message = e instanceof Error ? e.message : "Speech playback failed.";
      cancel(projectId);
      if (voiceProjectScopeMatches(useStudio.getState(), projectId)) onMessage(message);
    }
  }
  return <div className="live-assistant-voice" aria-label="Deepgram voice">
    <div>
      {state === "recording" ? <button type="button" onClick={() => stopRecording.current()}><Square size={15} />Stop recording</button>
        : <button type="button" disabled={!available || state !== "idle"} onClick={() => void record()}><Mic size={15} />Speak instructions</button>}
      <button type="button" disabled={!available || state !== "idle" || !reply} onClick={() => void speak()}><Volume2 size={15} />Read aloud</button>
      {state !== "idle" && <button type="button" onClick={() => cancel()}>Cancel voice</button>}
    </div>
    <small role="status">{!available ? "Deepgram voice unavailable" : state === "recording" ? "Recording · stops after 60 seconds" : state === "transcribing" ? "Transcribing speech…" : state === "permission" ? "Waiting for microphone access…" : state === "speaking" ? "Reading assistant message…" : "Deepgram · Recordings go to Deepgram when you stop. Closing cancels."}</small>
  </div>;
}
