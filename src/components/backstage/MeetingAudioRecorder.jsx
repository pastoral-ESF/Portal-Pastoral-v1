import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  Square,
  Pause,
  Play,
  Scissors,
  Upload,
  Download,
  Sparkles,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { automationService } from '../../services/automationService';

const BLOCK_DURATION_SEC = 8 * 60; // 8 minutos (~2-3 MB por bloque en 32 kbps)
const MAX_DIRECT_AUDIO_BYTES = 10 * 1024 * 1024; // ~10 MB límite cómodo para Apps Script JSON base64

function pickSupportedAudioMime() {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el bloque de audio.'));
    reader.readAsDataURL(blob);
  });
}

function formatSec(sec = 0) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function MeetingAudioRecorder({
  meetingTitle = '',
  portalSettings = null,
  onTranscriptAppended,
  onToast,
}) {
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [blocks, setBlocks] = useState([]);
  const [micError, setMicError] = useState('');
  const [transcribingAll, setTranscribingAll] = useState(false);

  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const elapsedRef = useRef(0);
  const blockStartMsRef = useRef(0);
  const shouldRotateRef = useRef(false);
  const uploadInputRef = useRef(null);
  const blockCounterRef = useRef(1);

  const appsScriptReady = automationService.isStaffConfigured(portalSettings);

  useEffect(() => {
    return () => {
      try {
        if (recorderRef.current && recorderRef.current.state !== 'inactive') {
          recorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const spawnRecorderOnStream = (stream) => {
    const preferredMime = pickSupportedAudioMime();
    const options = { audioBitsPerSecond: 32000 };
    if (preferredMime) options.mimeType = preferredMime;

    let rec;
    try {
      rec = new MediaRecorder(stream, options);
    } catch {
      rec = new MediaRecorder(stream);
    }

    chunksRef.current = [];
    blockStartMsRef.current = Date.now();
    elapsedRef.current = 0;
    setElapsedSec(0);

    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunksRef.current.push(ev.data);
      }
    };

    rec.onstop = () => {
      const mimeType = rec.mimeType || preferredMime || 'audio/webm';
      const blob = new Blob(chunksRef.current, { type: mimeType });
      const durationSec = Math.max(1, Math.round((Date.now() - blockStartMsRef.current) / 1000));
      chunksRef.current = [];

      if (blob.size > 512) {
        const idx = blockCounterRef.current++;
        setBlocks((prev) => [
          ...prev,
          {
            id: `blk-${Date.now()}-${idx}`,
            index: idx,
            blob,
            mimeType,
            sizeKb: Math.max(1, Math.round(blob.size / 1024)),
            durationSec,
            status: 'ready', // 'ready' | 'transcribing' | 'done' | 'error'
            errorMsg: '',
            transcript: '',
          },
        ]);
      }

      if (shouldRotateRef.current && streamRef.current) {
        shouldRotateRef.current = false;
        spawnRecorderOnStream(streamRef.current);
      } else {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
        setRecording(false);
        setPaused(false);
      }
    };

    recorderRef.current = rec;
    rec.start(1000);
  };

  useEffect(() => {
    if (!recording || paused) return undefined;
    const timer = setInterval(() => {
      elapsedRef.current += 1;
      setElapsedSec(elapsedRef.current);
      if (
        elapsedRef.current >= BLOCK_DURATION_SEC &&
        recorderRef.current &&
        recorderRef.current.state === 'recording'
      ) {
        shouldRotateRef.current = true;
        recorderRef.current.stop();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [recording, paused]);

  const startRecording = async () => {
    setMicError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicError(
        'Este navegador no permite grabar micrófono directamente. Puedes subir un audio grabado o pegar apuntes.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      shouldRotateRef.current = false;
      setRecording(true);
      setPaused(false);
      spawnRecorderOnStream(stream);
    } catch (err) {
      setMicError(
        err?.name === 'NotAllowedError'
          ? 'Permiso de micrófono denegado. Habilita el micrófono en la barra de tu navegador.'
          : 'No se detectó un micrófono disponible en este dispositivo.'
      );
    }
  };

  const togglePause = () => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording' && rec.pause) {
      rec.pause();
      setPaused(true);
    } else if (rec.state === 'paused' && rec.resume) {
      rec.resume();
      setPaused(false);
    }
  };

  const cutBlockNow = () => {
    const rec = recorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    shouldRotateRef.current = true;
    rec.stop();
    onToast?.('Bloque cerrado. Iniciando siguiente bloque automáticamente.', 'info');
  };

  const stopRecording = () => {
    const rec = recorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    shouldRotateRef.current = false;
    rec.stop();
  };

  const handleUploadAudio = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    files.forEach((file) => {
      if (file.size > MAX_DIRECT_AUDIO_BYTES) {
        onToast?.(
          `"${file.name}" pesa ${(file.size / 1024 / 1024).toFixed(1)} MB. Procura audios menores a 10 MB (~20-30 min comprimidos) o divídelo por partes.`,
          'error'
        );
        return;
      }
      const idx = blockCounterRef.current++;
      setBlocks((prev) => [
        ...prev,
        {
          id: `blk-up-${Date.now()}-${idx}`,
          index: idx,
          blob: file,
          mimeType: file.type || 'audio/mp4',
          sizeKb: Math.max(1, Math.round(file.size / 1024)),
          durationSec: 0,
          label: file.name,
          status: 'ready',
          errorMsg: '',
          transcript: '',
        },
      ]);
    });
  };

  const downloadBlock = (blk) => {
    const ext = blk.mimeType.includes('mp4')
      ? 'm4a'
      : blk.mimeType.includes('mpeg')
        ? 'mp3'
        : 'webm';
    const url = URL.createObjectURL(blk.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reunion-bloque-${blk.index}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const transcribeBlock = async (blk) => {
    if (!appsScriptReady) {
      onToast?.(
        'Configura primero Apps Script con tu SECRET_KEY y GEMINI_API_KEY en Gestión → Avisos y Buzón → Respaldo.',
        'error'
      );
      return null;
    }

    setBlocks((prev) =>
      prev.map((b) => (b.id === blk.id ? { ...b, status: 'transcribing', errorMsg: '' } : b))
    );

    try {
      const audioBase64 = await blobToBase64(blk.blob);
      const res = await automationService.transcribeMeetingAudio(portalSettings, {
        audioBase64,
        mimeType: blk.mimeType,
        blockIndex: blk.index,
        meetingTitle,
      });

      const header = `[Bloque #${blk.index}${blk.label ? ` · ${blk.label}` : ''}]`;
      const formatted = `${header}\n${res.transcript}`;

      setBlocks((prev) =>
        prev.map((b) =>
          b.id === blk.id ? { ...b, status: 'done', transcript: res.transcript } : b
        )
      );
      onTranscriptAppended?.(formatted);
      return res.transcript;
    } catch (err) {
      const msg = err?.message || 'Error al transcribir este bloque con Gemini.';
      setBlocks((prev) =>
        prev.map((b) => (b.id === blk.id ? { ...b, status: 'error', errorMsg: msg } : b))
      );
      onToast?.(msg, 'error');
      return null;
    }
  };

  const transcribePendingBlocks = async () => {
    const pending = blocks.filter((b) => b.status === 'ready' || b.status === 'error');
    if (pending.length === 0) return;
    setTranscribingAll(true);
    let okCount = 0;
    for (const blk of pending) {
      const out = await transcribeBlock(blk);
      if (out) okCount += 1;
    }
    setTranscribingAll(false);
    if (okCount > 0) {
      onToast?.(`${okCount} bloque(s) transcritos e integrados a la reunión.`, 'success');
    }
  };

  const pendingCount = blocks.filter((b) => b.status === 'ready' || b.status === 'error').length;

  return (
    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-black uppercase tracking-wider text-indigo-900 flex items-center gap-1.5">
            <Mic className="h-4 w-4 text-rose-600" />
            <span>Grabadora Presencial por Bloques (8 min)</span>
          </div>
          <p className="text-[11px] text-slate-600">
            Graba la reunión en bloques ligeros para transcribir directo con Gemini 3.8 Flash.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!recording ? (
            <>
              <button
                type="button"
                onClick={startRecording}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 text-xs font-extrabold shadow-xs"
              >
                <Mic className="h-3.5 w-3.5" />
                <span>Grabar reunión</span>
              </button>
              <input
                ref={uploadInputRef}
                type="file"
                accept="audio/*"
                multiple
                onChange={handleUploadAudio}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 hover:border-indigo-400 text-slate-700 px-3 py-2 text-xs font-bold"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Subir audio</span>
              </button>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-rose-100 border border-rose-300 text-rose-900 px-3 py-1.5 text-xs font-black tabular-nums">
                <span
                  className={`h-2 w-2 rounded-full ${
                    paused ? 'bg-amber-500' : 'bg-rose-600 animate-ping'
                  }`}
                />
                <span>
                  {formatSec(elapsedSec)} / {formatSec(BLOCK_DURATION_SEC)}
                </span>
              </span>
              <button
                type="button"
                onClick={togglePause}
                className="inline-flex items-center gap-1 rounded-xl bg-white border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700"
              >
                {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                <span>{paused ? 'Reanudar' : 'Pausar'}</span>
              </button>
              <button
                type="button"
                onClick={cutBlockNow}
                title="Cierra este bloque para ir transcribiéndolo mientras sigues grabando"
                className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-2 text-xs font-bold"
              >
                <Scissors className="h-3.5 w-3.5" />
                <span>Cerrar bloque</span>
              </button>
              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3 py-2 text-xs font-extrabold"
              >
                <Square className="h-3.5 w-3.5" />
                <span>Detener</span>
              </button>
            </>
          )}
        </div>
      </div>

      {micError && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{micError}</span>
        </div>
      )}

      {blocks.length > 0 && (
        <div className="space-y-2 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold text-slate-700 uppercase">
              Bloques capturados ({blocks.length})
            </span>
            {pendingCount > 0 && (
              <button
                type="button"
                disabled={transcribingAll || !appsScriptReady}
                onClick={transcribePendingBlocks}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-45 text-white px-3.5 py-1.5 text-xs font-extrabold shadow-xs"
              >
                {transcribingAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>
                  {transcribingAll
                    ? 'Transcribiendo bloques...'
                    : `Transcribir ${pendingCount} bloque(s) con Gemini`}
                </span>
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            {blocks.map((blk) => (
              <div
                key={blk.id}
                className="rounded-xl bg-white border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-extrabold text-slate-800 flex items-center gap-1.5">
                    <span>
                      Bloque #{blk.index}
                      {blk.label ? ` · ${blk.label}` : ''}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">
                      ({blk.durationSec ? `${formatSec(blk.durationSec)} · ` : ''}
                      {blk.sizeKb > 1024
                        ? `${(blk.sizeKb / 1024).toFixed(1)} MB`
                        : `${blk.sizeKb} KB`})
                    </span>
                  </div>
                  {blk.errorMsg && (
                    <div className="text-[11px] text-rose-600 mt-0.5">{blk.errorMsg}</div>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {blk.status === 'done' ? (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 px-2.5 py-1 text-[11px] font-bold">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Transcrito</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={blk.status === 'transcribing' || !appsScriptReady}
                      onClick={() => transcribeBlock(blk)}
                      className="inline-flex items-center gap-1 rounded-lg bg-violet-50 hover:bg-violet-100 border border-violet-200 text-violet-800 disabled:opacity-45 px-2.5 py-1 text-[11px] font-extrabold"
                    >
                      {blk.status === 'transcribing' ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Sparkles className="h-3 w-3" />
                      )}
                      <span>
                        {blk.status === 'transcribing' ? 'Transcribiendo...' : 'Transcribir'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => downloadBlock(blk)}
                    className="rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 p-1.5"
                    title="Descargar respaldo de audio"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setBlocks((prev) => prev.filter((b) => b.id !== blk.id))}
                    className="rounded-lg text-rose-500 hover:bg-rose-50 p-1.5"
                    title="Quitar bloque"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
