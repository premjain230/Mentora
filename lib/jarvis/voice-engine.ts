"use client";

import { AudioInputManager } from "@/vanilla/voice/audio-input.js";
import { AudioPlaybackManager } from "@/vanilla/voice/audio-playback.js";
import { speakText, stopSpeaking } from "@/lib/voice/speech";
import { jarvisFetch, type JarvisPageContext, type JarvisVoiceState } from "./client";

export type VoiceTransport = "none" | "gemini_live" | "web_speech";

export interface SubtitleUpdate {
  role: "user" | "assistant";
  text: string;
  isFinal: boolean;
}

export interface JarvisVoiceEngineCallbacks {
  sessionId: string;
  pageContext?: JarvisPageContext | null;
  audioContext?: AudioContext | null;
  onStateChange?: (state: JarvisVoiceState, details?: { message?: string; code?: string; transport?: VoiceTransport }) => void;
  onSubtitle?: (update: SubtitleUpdate) => void;
  onTurnFinalized?: (turn: { role: "user" | "assistant"; text: string }) => void;
  onToolExecuted?: (execRes: any) => void;
  onAudioLevel?: (level: number) => void;
  onSessionIdResolved?: (sessionId: string) => void;
}

function sanitizeWsError(text: string): string {
  return String(text || "")
    .replace(/access_token=[^&\s"']+/gi, "access_token=[REDACTED]")
    .replace(/AIzaSy[A-Za-z0-9_-]+/g, "AIzaSy[REDACTED]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]");
}

/**
 * Provider-independent Voice Engine for JARVIS.
 *
 * Primary transport: Gemini Live bidirectional WebSocket (low-latency audio +
 * live input/output transcriptions + real-time function calling).
 *
 * Secondary transport: Browser SpeechRecognition + SpeechSynthesis for
 * environments where Gemini Live ephemeral tokens are unavailable, or honest
 * text-only fallback if browser audio APIs are unsupported.
 */
export class JarvisVoiceEngine {
  private callbacks: JarvisVoiceEngineCallbacks;
  private state: JarvisVoiceState = "idle";
  private transport: VoiceTransport = "none";

  private audioContext: AudioContext | null = null;
  private audioInput: any = null;
  private audioPlayback: any = null;
  private ws: WebSocket | null = null;

  private sessionId: string;
  private sessionTokenData: any = null;
  private creditReservationId: string | null = null;
  private settledReservationIds = new Set<string>();
  private resumptionHandle: string | null = null;
  private setupCompleted = false;
  private muted = false;
  private paused = false;
  private runToken = 0;

  // Streaming subtitle buffers
  private userTranscriptBuffer = "";
  private assistantTranscriptBuffer = "";
  private consecutiveSpeechChunks = 0;

  // Browser Web Speech fallback state
  private recognition: any = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;

  private visibilityHandler: (() => void) | null = null;

  constructor(callbacks: JarvisVoiceEngineCallbacks) {
    this.callbacks = callbacks;
    this.sessionId = callbacks.sessionId;
    this.audioContext = callbacks.audioContext || null;
    if (typeof document !== "undefined") {
      this.visibilityHandler = () => {
        if (
          document.visibilityState === "visible" &&
          this.audioContext &&
          this.audioContext.state === "suspended" &&
          (this.state === "listening" || this.state === "speaking" || this.state === "paused")
        ) {
          void this.audioContext.resume().catch(() => {});
        }
      };
      document.addEventListener("visibilitychange", this.visibilityHandler);
    }
  }

  getState(): JarvisVoiceState {
    return this.state;
  }

  getTransport(): VoiceTransport {
    return this.transport;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setSessionId(nextSessionId: string) {
    this.sessionId = nextSessionId;
  }

  private emitState(next: JarvisVoiceState, details: { message?: string; code?: string } = {}) {
    this.state = next;
    this.callbacks.onStateChange?.(next, {
      ...details,
      message: details.message ? sanitizeWsError(details.message) : undefined,
      transport: this.transport,
    });
  }

  async start(): Promise<void> {
    if (this.state === "connecting" || this.state === "listening" || this.state === "speaking") {
      return;
    }

    const tokenId = ++this.runToken;
    this.muted = false;
    this.paused = false;
    this.userTranscriptBuffer = "";
    this.assistantTranscriptBuffer = "";
    this.consecutiveSpeechChunks = 0;

    this.emitState("connecting", { message: "Connecting to JARVIS voice..." });

    try {
      // Request Gemini Live ephemeral session from backend
      const sessionData = await jarvisFetch<any>("/api/jarvis/voice/session", {
        method: "POST",
        body: {
          sessionId: this.sessionId,
          pageContext: this.callbacks.pageContext || null,
        },
      });

      if (this.runToken !== tokenId) return;

      if (sessionData?.sessionId && sessionData.sessionId !== this.sessionId) {
        this.sessionId = sessionData.sessionId;
        this.callbacks.onSessionIdResolved?.(sessionData.sessionId);
      }

      this.sessionTokenData = sessionData;
      this.creditReservationId =
        typeof sessionData?.creditReservationId === "string"
          ? sessionData.creditReservationId
          : null;
      this.transport = "gemini_live";
      await this.startGeminiLive(tokenId);
    } catch (liveErr: any) {
      if (this.runToken !== tokenId) return;
      await this.settleVoiceReservation("failed");
      const errMsg = liveErr?.message || "";
      // Attempt browser Web Speech fallback only if supported; otherwise report honest voice error
      const hasWebSpeech =
        typeof window !== "undefined" &&
        Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

      if (hasWebSpeech && !/not authenticated|sign in/i.test(errMsg)) {
        this.transport = "web_speech";
        this.startWebSpeechFallback(tokenId);
        return;
      }

      this.transport = "none";
      this.emitState("error", {
        code: "VOICE_UNAVAILABLE",
        message: "My voice connection is unavailable right now. You can continue through text.",
      });
    }
  }

  private async startGeminiLive(tokenId: number): Promise<void> {
    if (!AudioInputManager.isSupported()) {
      throw new Error("AudioWorklet microphone capture is not supported in this browser.");
    }

    if (!this.audioContext || this.audioContext.state === "closed") {
      const AudioCtxClass =
        typeof window !== "undefined" && (window.AudioContext || (window as any).webkitAudioContext);
      if (!AudioCtxClass) {
        throw new Error("Web Audio API is unavailable.");
      }
      this.audioContext = new AudioCtxClass();
    }
    if (this.audioContext.state === "suspended") {
      await this.audioContext.resume();
    }

    if (this.runToken !== tokenId) return;

    this.audioPlayback = new AudioPlaybackManager({
      audioContext: this.audioContext,
      onPlaybackStarted: () => {
        if (this.runToken !== tokenId) return;
        if (this.state !== "error" && this.state !== "idle") {
          this.emitState("speaking", { message: "JARVIS is speaking..." });
        }
      },
      onPlaybackEnded: () => {
        if (this.runToken !== tokenId) return;
        if (this.state !== "error" && this.state !== "idle") {
          this.emitState(this.paused || this.muted ? "paused" : "listening", {
            message: this.paused || this.muted ? "Microphone paused" : "Listening...",
          });
        }
      },
      onInterrupted: () => {
        if (this.runToken !== tokenId) return;
        this.emitState("interrupted", { message: "Speech interrupted" });
        setTimeout(() => {
          if (this.runToken === tokenId && this.state === "interrupted") {
            this.emitState(this.paused || this.muted ? "paused" : "listening", {
              message: this.paused || this.muted ? "Microphone paused" : "Listening...",
            });
          }
        }, 240);
      },
      onError: () => {},
    });
    await this.audioPlayback.ensureContext();

    if (this.runToken !== tokenId) return;

    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(this.sessionTokenData.wsUrl);
      this.ws = ws;
      let settled = false;

      ws.addEventListener("open", () => {
        try {
          const setupPayload = {
            setup: {
              model: this.sessionTokenData.model,
              generationConfig: {
                responseModalities: ["AUDIO"],
              },
              sessionResumption: this.resumptionHandle ? { handle: this.resumptionHandle } : {},
              contextWindowCompression: { slidingWindow: {} },
            },
          };
          ws.send(JSON.stringify(setupPayload));
        } catch (err) {
          if (!settled) {
            settled = true;
            reject(err);
          }
        }
      });

      ws.addEventListener("message", async (event) => {
        if (this.runToken !== tokenId) return;
        let rawText = "";
        if (typeof event.data === "string") rawText = event.data;
        else if (event.data instanceof ArrayBuffer) rawText = new TextDecoder().decode(event.data);
        else if (typeof Blob !== "undefined" && event.data instanceof Blob) rawText = await event.data.text();

        if (!rawText) return;
        let msg: any;
        try {
          msg = JSON.parse(rawText);
        } catch {
          return;
        }

        if (msg.setupComplete) {
          this.setupCompleted = true;
          if (!settled) {
            settled = true;
            resolve();
          }
          return;
        }

        if (msg.sessionResumptionUpdate?.resumable && msg.sessionResumptionUpdate?.newHandle) {
          this.resumptionHandle = String(msg.sessionResumptionUpdate.newHandle).trim();
        }

        if (msg.toolCall?.functionCalls?.length) {
          void this.handleLiveToolCalls(msg.toolCall.functionCalls, tokenId);
          return;
        }

        if (msg.serverContent) {
          const sc = msg.serverContent;

          if (sc.interrupted) {
            this.audioPlayback?.interrupt();
            this.finalizeAssistantSubtitleIfAny();
          }

          // Input speech live subtitles
          const inTrans = sc.inputTranscription?.text || sc.interimInputTranscription?.text;
          if (typeof inTrans === "string" && inTrans.trim()) {
            this.userTranscriptBuffer = sc.inputTranscription?.text
              ? `${this.userTranscriptBuffer} ${inTrans}`.trim()
              : inTrans.trim();
            this.callbacks.onSubtitle?.({
              role: "user",
              text: this.userTranscriptBuffer,
              isFinal: Boolean(sc.inputTranscription?.finished),
            });
          }

          // Output AI speech live subtitles
          const outTrans = sc.outputTranscription?.text;
          if (typeof outTrans === "string" && outTrans) {
            this.assistantTranscriptBuffer += outTrans;
            this.callbacks.onSubtitle?.({
              role: "assistant",
              text: this.assistantTranscriptBuffer.trim(),
              isFinal: Boolean(sc.outputTranscription?.finished),
            });
          }

          if (sc.modelTurn?.parts) {
            this.finalizeUserSubtitleIfAny();
            for (const part of sc.modelTurn.parts) {
              if (part.inlineData) {
                this.audioPlayback?.enqueueAudioPart(part);
              } else if (typeof part.text === "string" && part.text.trim() && !outTrans) {
                this.assistantTranscriptBuffer += part.text;
                this.callbacks.onSubtitle?.({
                  role: "assistant",
                  text: this.assistantTranscriptBuffer.trim(),
                  isFinal: false,
                });
              }
            }
          }

          if (sc.turnComplete) {
            this.finalizeUserSubtitleIfAny();
            this.finalizeAssistantSubtitleIfAny();
            this.audioPlayback?.handleTurnComplete();
          }
        }

        if (msg.error) {
          const errText = sanitizeWsError(msg.error.message || "Voice connection interrupted.");
          if (!settled) {
            settled = true;
            reject(new Error(errText));
          } else {
            this.emitState("error", {
              code: "LIVE_SERVER_ERROR",
              message: "My voice connection was interrupted. You can continue through text.",
            });
            void this.stop({ preserveErrorState: true });
          }
        }
      });

      ws.addEventListener("error", () => {
        if (!settled) {
          settled = true;
          reject(new Error("WebSocket connection failed."));
        }
      });

      ws.addEventListener("close", (ev) => {
        if (this.runToken !== tokenId) return;
        if (!settled) {
          settled = true;
          reject(new Error(ev.reason || "Voice connection closed before setup."));
          return;
        }
        if (ev.code !== 1000 && this.state !== "idle" && this.state !== "error") {
          this.emitState("error", {
            code: "VOICE_DISCONNECTED",
            message: "My voice connection was interrupted. You can continue through text.",
          });
          void this.stop({ preserveErrorState: true });
        }
      });
    });

    if (this.runToken !== tokenId) return;

    // Start microphone capture ONLY after Live setup succeeds
    this.audioInput = new AudioInputManager({
      workletUrl: "/audio-processor.js",
      onChunk: ({ base64, pcm16 }: { base64: string; pcm16?: Int16Array }) => {
        if (this.runToken !== tokenId || this.muted || this.paused) {
          this.callbacks.onAudioLevel?.(0);
          return;
        }
        let rmsVal = 0;
        if (pcm16 && pcm16.length > 0) {
          let sumSq = 0;
          const step = 4;
          let count = 0;
          for (let i = 0; i < pcm16.length; i += step) {
            const v = pcm16[i];
            sumSq += v * v;
            count++;
          }
          rmsVal = count > 0 ? Math.sqrt(sumSq / count) : 0;
        }
        const level = Math.min(1, rmsVal / 4200);
        this.callbacks.onAudioLevel?.(level);

        // Acoustic barge-in detection while AI is speaking
        if (this.state === "speaking") {
          if (rmsVal > 4200) {
            this.consecutiveSpeechChunks = 2;
          } else if (rmsVal > 1800) {
            this.consecutiveSpeechChunks += 1;
          } else {
            this.consecutiveSpeechChunks = 0;
          }
          if (this.consecutiveSpeechChunks >= 2) {
            this.consecutiveSpeechChunks = 0;
            this.interruptSpeech();
          }
        }

        if (this.ws && this.ws.readyState === WebSocket.OPEN && this.setupCompleted) {
          this.ws.send(
            JSON.stringify({
              realtimeInput: {
                audio: {
                  mimeType: "audio/pcm;rate=16000",
                  data: base64,
                },
              },
            })
          );
        }
      },
      onError: (err: any) => {
        if (this.runToken !== tokenId) return;
        this.emitState("error", {
          code: err?.code || "MIC_ERROR",
          message:
            err?.code === "PERMISSION_DENIED"
              ? "Microphone permission was denied. Enable mic access or continue through text."
              : err?.message || "Microphone capture error. You can continue through text.",
        });
        void this.stop({ preserveErrorState: true });
      },
    });

    await this.audioInput.start();
    if (this.runToken !== tokenId) return;

    // Only set listening when audioInput actually reached recording state
    if (this.audioInput.state === "recording") {
      this.emitState("listening", { message: "Listening... Speak naturally" });
    }
  }

  private async handleLiveToolCalls(functionCalls: any[], tokenId: number) {
    if (this.runToken !== tokenId) return;
    this.emitState("processing", { message: "Checking Learning Allied..." });

    const functionResponses = [];
    for (const fc of functionCalls) {
      try {
        const execRes = await jarvisFetch<any>("/api/jarvis/voice/transcript", {
          method: "POST",
          body: {
            action: "execute_tool",
            sessionId: this.sessionId,
            toolName: fc.name,
            args: fc.args || {},
            idempotencyKey: fc.id || `${fc.name}_${Date.now()}`,
            pageContext: this.callbacks.pageContext || null,
          },
        });
        this.callbacks.onToolExecuted?.(execRes);
        functionResponses.push({
          id: fc.id,
          name: fc.name,
          response: { result: execRes.result || execRes },
        });
      } catch (err: any) {
        functionResponses.push({
          id: fc.id,
          name: fc.name,
          response: { error: err?.message || "Tool execution failed." },
        });
      }
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.runToken === tokenId) {
      this.ws.send(
        JSON.stringify({
          toolResponse: {
            functionResponses,
          },
        })
      );
    }
  }

  private finalizeUserSubtitleIfAny() {
    const text = this.userTranscriptBuffer.trim();
    if (!text) return;
    this.userTranscriptBuffer = "";
    this.callbacks.onSubtitle?.({ role: "user", text, isFinal: true });
    this.callbacks.onTurnFinalized?.({ role: "user", text });
    void jarvisFetch("/api/jarvis/voice/transcript", {
      method: "POST",
      body: {
        action: "append_turn",
        sessionId: this.sessionId,
        role: "user",
        text,
        interactionMode: "hybrid",
      },
    }).catch(() => {});
  }

  private finalizeAssistantSubtitleIfAny() {
    const text = this.assistantTranscriptBuffer.trim();
    if (!text) return;
    this.assistantTranscriptBuffer = "";
    this.callbacks.onSubtitle?.({ role: "assistant", text, isFinal: true });
    this.callbacks.onTurnFinalized?.({ role: "assistant", text });
    void jarvisFetch("/api/jarvis/voice/transcript", {
      method: "POST",
      body: {
        action: "append_turn",
        sessionId: this.sessionId,
        role: "assistant",
        text,
        interactionMode: "hybrid",
      },
    }).catch(() => {});
  }

  /**
   * Immediately interrupts AI speech (both Gemini Live playback and browser SpeechSynthesis),
   * preserving already-generated transcript.
   */
  interruptSpeech() {
    if (this.transport === "gemini_live") {
      this.audioPlayback?.interrupt();
      this.finalizeAssistantSubtitleIfAny();
    }
    stopSpeaking();
    if (this.state === "speaking") {
      this.emitState("interrupted", { message: "Interrupted" });
      setTimeout(() => {
        if (this.state === "interrupted") {
          this.emitState(this.paused || this.muted ? "paused" : "listening", {
            message: this.paused || this.muted ? "Microphone paused" : "Listening...",
          });
        }
      }, 180);
    }
  }

  /**
   * Injects a typed user turn (and optional assistant reply) into an active Gemini Live session
   * so typed and spoken turns share one continuous context.
   */
  syncTypedContextToLive(userText: string, assistantText?: string) {
    if (this.transport !== "gemini_live" || !this.ws || this.ws.readyState !== WebSocket.OPEN || !this.setupCompleted) {
      return;
    }
    const turns = [{ role: "user", parts: [{ text: userText }] }];
    if (assistantText) {
      turns.push({ role: "model", parts: [{ text: assistantText }] });
    }
    try {
      this.ws.send(
        JSON.stringify({
          clientContent: {
            turns,
            turnComplete: !assistantText,
          },
        })
      );
    } catch {}
  }

  /**
   * Speaks a text response via browser SpeechSynthesis (clean markdown stripping + natural voice).
   * Ensures only one utterance speaks at a time.
   */
  speakTextWithFallback(text: string) {
    if (!text.trim()) return;
    speakText(text, {
      onStart: () => {
        this.emitState("speaking", { message: "JARVIS is speaking..." });
      },
      onEnd: () => {
        if (this.transport === "web_speech" && this.state !== "idle" && this.state !== "error") {
          this.emitState(this.paused || this.muted ? "paused" : "listening", {
            message: this.paused || this.muted ? "Microphone paused" : "Listening...",
          });
        }
      },
      onError: () => {},
    });
  }

  private startWebSpeechFallback(tokenId: number) {
    const SpeechRec =
      typeof window !== "undefined" &&
      ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
    if (!SpeechRec) {
      this.emitState("error", {
        code: "VOICE_UNSUPPORTED",
        message: "Voice recognition is unavailable in this browser. You can continue through text.",
      });
      return;
    }
    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-US";
    this.recognition = rec;

    rec.onstart = () => {
      if (this.runToken !== tokenId) return;
      this.emitState(this.muted || this.paused ? "paused" : "listening", {
        message: "Listening via browser speech...",
      });
    };

    rec.onresult = (event: any) => {
      if (this.runToken !== tokenId || this.muted || this.paused) return;
      let interim = "";
      let finalText = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) finalText += res[0].transcript;
        else interim += res[0].transcript;
      }
      if (interim.trim()) {
        this.callbacks.onSubtitle?.({ role: "user", text: interim.trim(), isFinal: false });
      }
      if (finalText.trim()) {
        this.interruptSpeech();
        this.callbacks.onSubtitle?.({ role: "user", text: finalText.trim(), isFinal: true });
        this.callbacks.onTurnFinalized?.({ role: "user", text: finalText.trim() });
      }
    };

    rec.onerror = (ev: any) => {
      if (this.runToken !== tokenId) return;
      if (ev?.error === "not-allowed") {
        this.emitState("error", {
          code: "PERMISSION_DENIED",
          message: "Microphone permission was denied. You can continue through text.",
        });
        void this.stop({ preserveErrorState: true });
      }
    };

    rec.onend = () => {
      if (this.runToken === tokenId && this.transport === "web_speech" && !this.paused && this.state !== "idle" && this.state !== "error") {
        try {
          rec.start();
        } catch {}
      }
    };

    try {
      rec.start();
    } catch {
      this.emitState("error", {
        code: "VOICE_START_FAILED",
        message: "Could not start microphone listening. You can continue through text.",
      });
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.paused = this.muted;
    if (this.audioInput && typeof this.audioInput.setMuted === "function") {
      this.audioInput.setMuted(this.muted);
    }
    if (this.muted) {
      this.callbacks.onAudioLevel?.(0);
      this.emitState("paused", { message: "Microphone muted" });
    } else if (this.state === "paused") {
      this.emitState("listening", { message: "Listening... Speak naturally" });
    }
    return this.muted;
  }

  setPaused(nextPaused: boolean) {
    this.paused = nextPaused;
    this.muted = nextPaused;
    if (this.audioInput && typeof this.audioInput.setMuted === "function") {
      this.audioInput.setMuted(nextPaused);
    }
    if (nextPaused) {
      this.callbacks.onAudioLevel?.(0);
      this.emitState("paused", { message: "Voice paused" });
    } else if (this.transport !== "none") {
      this.emitState("listening", { message: "Listening... Speak naturally" });
    }
  }

  private async settleVoiceReservation(reason: "completed" | "interrupted" | "failed"): Promise<void> {
    const resId = this.creditReservationId;
    if (!resId || this.settledReservationIds.has(resId)) return;
    this.settledReservationIds.add(resId);
    this.creditReservationId = null;

    try {
      await jarvisFetch("/api/voice-session/settle", {
        method: "POST",
        body: { reservationId: resId, reason },
      });
    } catch {
      // Server-side TTL expiry (releaseExpiredReservations) guarantees safe fallback recovery
    } finally {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("la:credits-updated"));
      }
    }
  }

  async stop({ preserveErrorState = false } = {}): Promise<void> {
    this.runToken++;
    const settleReason: "completed" | "interrupted" | "failed" = preserveErrorState
      ? this.setupCompleted
        ? "interrupted"
        : "failed"
      : this.setupCompleted
      ? "completed"
      : "failed";
    this.setupCompleted = false;
    this.callbacks.onAudioLevel?.(0);
    void this.settleVoiceReservation(settleReason);

    if (this.recognition) {
      try {
        this.recognition.onend = null;
        this.recognition.stop();
      } catch {}
      this.recognition = null;
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }

    if (this.audioInput) {
      await this.audioInput.stop().catch(() => {});
      this.audioInput = null;
    }

    if (this.audioPlayback) {
      this.audioPlayback.stop();
      this.audioPlayback = null;
    }

    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
          this.ws.close(1000, "Normal Closure");
        }
      } catch {}
      this.ws = null;
    }

    if (this.audioContext && this.audioContext.state !== "closed") {
      await this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }

    this.transport = "none";
    if (!preserveErrorState) {
      this.emitState("idle", { message: "Ready" });
    }
  }

  destroy() {
    if (this.visibilityHandler && typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.visibilityHandler);
      this.visibilityHandler = null;
    }
    void this.stop();
  }
}
