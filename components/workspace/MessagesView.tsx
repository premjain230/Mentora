"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { useAuth } from "@/components/AuthContext";
import { initFirebase } from "@/lib/firebase";
import { workspaceRequest } from "@/lib/workspace/client";
import {
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  WorkspaceTopbar,
  formatRelativeDate,
} from "./UiPrimitives";
import {
  IconBan,
  IconCheck,
  IconCheckDouble,
  IconFlag,
  IconFolderPlus,
  IconMessageCircle,
  IconSearch,
  IconSparkles,
  IconTrophy,
  IconUsers,
  IconX,
} from "./SocialSvgs";

interface Partner {
  uid: string;
  username: string | null;
  displayName: string;
  photoURL: string | null;
  headline?: string;
}

interface Conversation {
  id: string;
  participants: string[];
  partner: Partner | null;
  lastMessageText: string;
  lastMessageType: string;
  lastMessageSenderId: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
  updatedAt: string | null;
}

interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  type: "text" | "live_practice_score" | "ai_chat" | "achievement" | "voice_note" | "call_log";
  text: string;
  payload: any;
  readBy: string[];
  reactions?: Record<string, string[]>;
  createdAt: string | null;
}

interface ActiveCallState {
  callId: string;
  callerUid: string;
  callerName: string;
  calleeUid: string;
  status: "ringing" | "connected";
  offer?: { type: RTCSdpType; sdp: string };
  answer?: { type: RTCSdpType; sdp: string } | null;
  callerIce?: string[];
  calleeIce?: string[];
  startedAt?: number;
  connectedAt?: number | null;
}

interface ShareableData {
  livePracticeResults: any[];
  aiChats: Array<{ chatId: string; title: string; mode: string; messageCount: number; updatedAt: string | null }>;
  achievements: Array<{ id: string; title: string; subtitle: string; metric: string }>;
}

const QUICK_REACTIONS = ["❤️", "😂", "😮", "🔥", "👍", "👏"];
const EMOJI_PALETTE = ["❤️", "🔥", "👏", "🎉", "😂", "🙌", "💡", "📚", "✅", "🚀", "💯", "🤝"];

function formatMsgTime(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function formatDateDivider(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((today - target) / 86400000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return d.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
}

function formatDurationClock(sec: number): string {
  const s = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

function VoiceNoteBubble({
  audioDataUrl,
  durationSec,
  waveform,
  isMine,
}: {
  audioDataUrl: string;
  durationSec: number;
  waveform?: number[];
  isMine: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);

  const bars =
    Array.isArray(waveform) && waveform.length > 0
      ? waveform
      : [28, 52, 74, 42, 85, 65, 38, 70, 92, 55, 44, 78, 62, 35, 68, 82, 48, 36, 58, 40];

  useEffect(() => {
    const audio = new Audio(audioDataUrl);
    audioRef.current = audio;

    const onTime = () => {
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : durationSec || 1;
      setCurrentSec(Math.floor(audio.currentTime));
      setProgress(Math.min(1, audio.currentTime / dur));
    };
    const onEnd = () => {
      setPlaying(false);
      setProgress(0);
      setCurrentSec(0);
    };

    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnd);
    return () => {
      audio.pause();
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnd);
    };
  }, [audioDataUrl, durationSec]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  };

  return (
    <div className={`ig-voice-note ${isMine ? "is-mine" : "is-theirs"}`}>
      <button
        type="button"
        className="ig-voice-play-btn"
        onClick={togglePlay}
        aria-label={playing ? "Pause voice message" : "Play voice message"}
      >
        {playing ? (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <rect x="6" y="5" width="4" height="14" rx="1" />
            <rect x="14" y="5" width="4" height="14" rx="1" />
          </svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <polygon points="6,4 20,12 6,20" />
          </svg>
        )}
      </button>

      <div className="ig-voice-bars" aria-hidden="true">
        {bars.map((amp, i) => {
          const filled = i / bars.length <= progress;
          return (
            <span
              key={i}
              className={`ig-voice-bar ${filled ? "is-filled" : ""}`}
              style={{ height: `${Math.max(20, Math.min(100, amp))}%` }}
            />
          );
        })}
      </div>

      <span className="ig-voice-dur">
        {playing ? formatDurationClock(currentSec) : formatDurationClock(durationSec)}
      </span>
    </div>
  );
}

export function MessagesView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [friendsTray, setFriendsTray] = useState<Partner[]>([]);
  const [activeId, setActiveId] = useState<string | null>(searchParams?.get("c") || null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [convSearch, setConvSearch] = useState("");
  const [inboxFilter, setInboxFilter] = useState<"primary" | "unread">("primary");

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [reactionTargetId, setReactionTargetId] = useState<string | null>(null);

  // Share modal state
  const [shareModal, setShareModal] = useState<"score" | "ai_chat" | "achievement" | null>(null);
  const [shareables, setShareables] = useState<ShareableData | null>(null);
  const [loadingShareables, setLoadingShareables] = useState(false);
  const [selectedScore, setSelectedScore] = useState<any | null>(null);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [chatPreviewMsgs, setChatPreviewMsgs] = useState<Array<{ id: string; role: string; content: string }>>([]);
  const [selectedMsgIds, setSelectedMsgIds] = useState<Set<string>>(new Set());
  const [shareNote, setShareNote] = useState("");

  // Inspect shared score or AI chat modal
  const [inspectPayload, setInspectPayload] = useState<{ type: "score" | "ai_chat"; data: any } | null>(null);

  // Start new chat with friend modal
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newChatSearch, setNewChatSearch] = useState("");

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Voice message recording state
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [recordDurationSec, setRecordDurationSec] = useState(0);
  const [sendingVoice, setSendingVoice] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordStartMsRef = useRef<number>(0);

  // WebRTC Voice Call state
  const [incomingCall, setIncomingCall] = useState<{ convId: string; call: ActiveCallState } | null>(null);
  const [activeCallUi, setActiveCallUi] = useState<{
    convId: string;
    callId: string;
    partnerName: string;
    partnerAvatar: string | null;
    status: "calling" | "connecting" | "connected";
  } | null>(null);
  const [callMuted, setCallMuted] = useState(false);
  const [callElapsedSec, setCallElapsedSec] = useState(0);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localCallStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const appliedAnswerCallIdRef = useRef<string | null>(null);
  const appliedIceSetRef = useRef<Set<string>>(new Set());
  const activeCallRef = useRef<{ convId: string; callId: string } | null>(null);

  const loadConversations = useCallback(async () => {
    setLoadingList(true);
    setError(null);
    try {
      const [convRes, socialRes] = await Promise.all([
        workspaceRequest<{ conversations: Conversation[] }>("messages?action=conversations"),
        workspaceRequest<{ friends: Partner[] }>("social?action=overview").catch(() => ({ friends: [] })),
      ]);
      setConversations(convRes.conversations || []);
      setFriendsTray(socialRes.friends || []);
    } catch (err: any) {
      setError(err?.message || "Could not load conversations.");
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user) void loadConversations();
    else if (!authLoading && !user) setLoadingList(false);
  }, [authLoading, user, loadConversations]);

  // Real-time conversation list + activeCall signaling listener
  useEffect(() => {
    if (!user) return;
    let unsub: (() => void) | undefined;
    let isFirst = true;
    initFirebase().then(({ db }) => {
      if (!db) return;
      const q = query(
        collection(db, "friendConversations"),
        where("participants", "array-contains", user.uid),
        orderBy("updatedAt", "desc"),
        limit(40)
      );
      unsub = onSnapshot(
        q,
        (snap) => {
          // Check for incoming or ongoing activeCall across conversations
          let foundIncoming: { convId: string; call: ActiveCallState } | null = null;
          let foundActiveDoc: { convId: string; call: ActiveCallState } | null = null;

          snap.docs.forEach((docSnap) => {
            const d = docSnap.data();
            const call = d?.activeCall as ActiveCallState | null | undefined;
            if (!call || !call.callId) return;
            if (call.calleeUid === user.uid && call.status === "ringing") {
              foundIncoming = { convId: docSnap.id, call };
            }
            if (
              activeCallRef.current &&
              activeCallRef.current.convId === docSnap.id &&
              activeCallRef.current.callId === call.callId
            ) {
              foundActiveDoc = { convId: docSnap.id, call };
            }
          });

          setIncomingCall(foundIncoming);

          // Handle remote signaling updates for our active call
          if (activeCallRef.current) {
            if (!foundActiveDoc) {
              // Remote ended the call
              cleanupCallMedia();
              setActiveCallUi(null);
            } else {
              const call = (foundActiveDoc as { convId: string; call: ActiveCallState }).call;
              const pc = pcRef.current;
              if (
                pc &&
                call.callerUid === user.uid &&
                call.answer &&
                appliedAnswerCallIdRef.current !== call.callId
              ) {
                appliedAnswerCallIdRef.current = call.callId;
                void pc
                  .setRemoteDescription(new RTCSessionDescription(call.answer))
                  .then(() => {
                    setActiveCallUi((prev) => (prev ? { ...prev, status: "connected" } : null));
                  })
                  .catch(() => {});
              }
              if (pc) {
                const remoteIceList =
                  call.callerUid === user.uid ? call.calleeIce || [] : call.callerIce || [];
                remoteIceList.forEach((raw) => {
                  if (appliedIceSetRef.current.has(raw)) return;
                  appliedIceSetRef.current.add(raw);
                  try {
                    const parsed = JSON.parse(raw);
                    void pc.addIceCandidate(new RTCIceCandidate(parsed)).catch(() => {});
                  } catch {}
                });
              }
            }
          }

          if (isFirst) {
            isFirst = false;
            return;
          }
          void workspaceRequest<{ conversations: Conversation[] }>("messages?action=conversations")
            .then((res) => setConversations(res.conversations || []))
            .catch(() => {});
        },
        () => {}
      );
    });
    return () => unsub?.();
  }, [user]);

  // Real-time active conversation messages listener
  useEffect(() => {
    if (!user || !activeId) {
      setMessages([]);
      return;
    }
    let unsub: (() => void) | undefined;
    setLoadingMsgs(true);

    void workspaceRequest<{ messages: ChatMessage[] }>(
      `messages?action=messages&conversationId=${encodeURIComponent(activeId)}`
    )
      .then((res) => {
        setMessages(res.messages || []);
        setLoadingMsgs(false);
        return workspaceRequest("messages", {
          method: "POST",
          body: { action: "mark_read", conversationId: activeId },
        });
      })
      .catch(() => setLoadingMsgs(false));

    initFirebase().then(({ db }) => {
      if (!db) return;
      const q = query(
        collection(db, "friendConversations", activeId, "messages"),
        orderBy("createdAt", "desc"),
        limit(60)
      );
      unsub = onSnapshot(
        q,
        (snap) => {
          const next = snap.docs
            .map((d) => {
              const m = d.data();
              const ts = m.createdAt?.toDate ? m.createdAt.toDate().toISOString() : m.createdAt || null;
              return {
                id: d.id,
                conversationId: m.conversationId || activeId,
                senderId: m.senderId,
                type: m.type || "text",
                text: m.text || "",
                payload: m.payload || null,
                readBy: Array.isArray(m.readBy) ? m.readBy : [],
                reactions: m.reactions && typeof m.reactions === "object" ? m.reactions : {},
                createdAt: ts,
              } as ChatMessage;
            })
            .reverse();
          setMessages(next);
          setLoadingMsgs(false);
        },
        () => setLoadingMsgs(false)
      );
    });

    return () => unsub?.();
  }, [user, activeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeId]);

  // Call duration timer
  useEffect(() => {
    if (!activeCallUi || activeCallUi.status !== "connected") {
      setCallElapsedSec(0);
      return;
    }
    const timer = setInterval(() => setCallElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [activeCallUi]);

  function cleanupCallMedia() {
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {}
      pcRef.current = null;
    }
    if (localCallStreamRef.current) {
      localCallStreamRef.current.getTracks().forEach((t) => t.stop());
      localCallStreamRef.current = null;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
    appliedAnswerCallIdRef.current = null;
    appliedIceSetRef.current.clear();
    activeCallRef.current = null;
    setCallMuted(false);
  }

  useEffect(() => {
    return () => {
      cleanupCallMedia();
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (recordStreamRef.current) {
        recordStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const createPeerConnection = (convId: string, getCallId: () => string | null) => {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
      ],
    });
    pc.ontrack = (event) => {
      if (remoteAudioRef.current && event.streams[0]) {
        remoteAudioRef.current.srcObject = event.streams[0];
        void remoteAudioRef.current.play().catch(() => {});
      }
    };
    pc.onicecandidate = (event) => {
      const cid = getCallId();
      if (event.candidate && cid) {
        void workspaceRequest("messages", {
          method: "POST",
          body: {
            action: "ice_candidate",
            conversationId: convId,
            callId: cid,
            candidate: event.candidate.toJSON(),
          },
        }).catch(() => {});
      }
    };
    return pc;
  };

  const startVoiceCall = async () => {
    if (!activeConv || !user || activeCallUi) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      localCallStreamRef.current = stream;
      let createdCallId: string | null = null;
      const pc = createPeerConnection(activeConv.id, () => createdCallId || activeCallRef.current?.callId || null);
      pcRef.current = pc;
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      setActiveCallUi({
        convId: activeConv.id,
        callId: "pending",
        partnerName: activeConv.partner?.displayName || "Friend",
        partnerAvatar: activeConv.partner?.photoURL || null,
        status: "calling",
      });

      const res = await workspaceRequest<{ activeCall: ActiveCallState }>("messages", {
        method: "POST",
        body: {
          action: "start_call",
          conversationId: activeConv.id,
          offer: { type: offer.type, sdp: offer.sdp },
        },
      });

      createdCallId = res.activeCall.callId;
      activeCallRef.current = { convId: activeConv.id, callId: createdCallId };
      setActiveCallUi((prev) => (prev ? { ...prev, callId: createdCallId! } : null));
    } catch (err: any) {
      cleanupCallMedia();
      setActiveCallUi(null);
      setError(err?.message || "Microphone access is required for voice calls.");
    }
  };

  const acceptIncomingCall = async () => {
    if (!incomingCall) return;
    const { convId, call } = incomingCall;
    setIncomingCall(null);
    setActiveId(convId);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      localCallStreamRef.current = stream;
      activeCallRef.current = { convId, callId: call.callId };
      const pc = createPeerConnection(convId, () => call.callId);
      pcRef.current = pc;
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      const convObj = conversations.find((c) => c.id === convId);
      setActiveCallUi({
        convId,
        callId: call.callId,
        partnerName: call.callerName || convObj?.partner?.displayName || "Friend",
        partnerAvatar: convObj?.partner?.photoURL || null,
        status: "connecting",
      });

      if (call.offer) {
        await pc.setRemoteDescription(new RTCSessionDescription(call.offer));
      }
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      await workspaceRequest("messages", {
        method: "POST",
        body: {
          action: "answer_call",
          conversationId: convId,
          callId: call.callId,
          answer: { type: answer.type, sdp: answer.sdp },
        },
      });

      (call.callerIce || []).forEach((raw) => {
        if (appliedIceSetRef.current.has(raw)) return;
        appliedIceSetRef.current.add(raw);
        try {
          void pc.addIceCandidate(new RTCIceCandidate(JSON.parse(raw))).catch(() => {});
        } catch {}
      });

      setActiveCallUi((prev) => (prev ? { ...prev, status: "connected" } : null));
    } catch (err: any) {
      cleanupCallMedia();
      setActiveCallUi(null);
      setError(err?.message || "Could not join voice call.");
    }
  };

  const declineIncomingCall = async () => {
    if (!incomingCall) return;
    const { convId, call } = incomingCall;
    setIncomingCall(null);
    try {
      await workspaceRequest("messages", {
        method: "POST",
        body: {
          action: "end_call",
          conversationId: convId,
          callId: call.callId,
          reason: "declined",
          durationSec: 0,
        },
      });
    } catch {}
  };

  const endActiveCall = async () => {
    const info = activeCallRef.current || (activeCallUi ? { convId: activeCallUi.convId, callId: activeCallUi.callId } : null);
    const dur = callElapsedSec;
    cleanupCallMedia();
    setActiveCallUi(null);
    if (info && info.callId !== "pending") {
      try {
        await workspaceRequest("messages", {
          method: "POST",
          body: {
            action: "end_call",
            conversationId: info.convId,
            callId: info.callId,
            reason: "ended",
            durationSec: dur,
          },
        });
      } catch {}
    }
  };

  const toggleCallMute = () => {
    if (!localCallStreamRef.current) return;
    const next = !callMuted;
    localCallStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    setCallMuted(next);
  };

  const startVoiceRecording = async () => {
    if (!activeId || recordingVoice || sendingVoice) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/mp4")
        ? "audio/mp4"
        : "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recordChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) recordChunksRef.current.push(e.data);
      };
      mediaRecorderRef.current = recorder;
      recorder.start(200);

      recordStartMsRef.current = Date.now();
      setRecordDurationSec(0);
      setRecordingVoice(true);
      setPlusOpen(false);
      setEmojiOpen(false);
      recordTimerRef.current = setInterval(() => {
        const secs = Math.floor((Date.now() - recordStartMsRef.current) / 1000);
        setRecordDurationSec(secs);
        if (secs >= 45) {
          void stopAndSendVoiceRecording();
        }
      }, 250);
    } catch {
      setError("Microphone permission is required to send voice messages.");
    }
  };

  const cancelVoiceRecording = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
    } catch {}
    if (recordStreamRef.current) {
      recordStreamRef.current.getTracks().forEach((t) => t.stop());
      recordStreamRef.current = null;
    }
    recordChunksRef.current = [];
    setRecordingVoice(false);
    setRecordDurationSec(0);
  };

  const stopAndSendVoiceRecording = async () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || !activeId) {
      cancelVoiceRecording();
      return;
    }
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const durationSec = Math.max(1, Math.round((Date.now() - recordStartMsRef.current) / 1000));
    setSendingVoice(true);

    await new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
      if (recorder.state !== "inactive") {
        recorder.stop();
      } else {
        resolve();
      }
    });

    if (recordStreamRef.current) {
      recordStreamRef.current.getTracks().forEach((t) => t.stop());
      recordStreamRef.current = null;
    }

    try {
      const blob = new Blob(recordChunksRef.current, { type: recorder.mimeType || "audio/webm" });
      recordChunksRef.current = [];
      setRecordingVoice(false);
      setRecordDurationSec(0);

      const audioDataUrl: string = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read voice recording."));
        reader.readAsDataURL(blob);
      });

      const waveform = Array.from({ length: 22 }, (_, i) =>
        Math.round(28 + Math.abs(Math.sin(i * 0.8 + durationSec)) * 64)
      );

      await workspaceRequest("messages", {
        method: "POST",
        body: {
          action: "send_message",
          conversationId: activeId,
          type: "voice_note",
          audioDataUrl,
          durationSec,
          waveform,
        },
      });
    } catch (err: any) {
      setError(err?.message || "Failed to send voice message.");
    } finally {
      setSendingVoice(false);
    }
  };

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeId) || null,
    [conversations, activeId]
  );

  const unreadTotal = useMemo(
    () => conversations.filter((c) => c.unreadCount > 0).length,
    [conversations]
  );

  const filteredConvs = useMemo(() => {
    let list = conversations;
    if (inboxFilter === "unread") {
      list = list.filter((c) => c.unreadCount > 0);
    }
    if (!convSearch.trim()) return list;
    const q = convSearch.toLowerCase();
    return list.filter(
      (c) =>
        (c.partner?.displayName || "").toLowerCase().includes(q) ||
        (c.partner?.username || "").toLowerCase().includes(q) ||
        c.lastMessageText.toLowerCase().includes(q)
    );
  }, [conversations, convSearch, inboxFilter]);

  const filteredNewChatFriends = useMemo(() => {
    if (!newChatSearch.trim()) return friendsTray;
    const q = newChatSearch.toLowerCase();
    return friendsTray.filter(
      (f) =>
        f.displayName.toLowerCase().includes(q) ||
        (f.username || "").toLowerCase().includes(q) ||
        (f.headline || "").toLowerCase().includes(q)
    );
  }, [friendsTray, newChatSearch]);

  const sharedItemsInConv = useMemo(
    () => messages.filter((m) => m.type !== "text"),
    [messages]
  );

  const sendTextMessage = async (textToSend: string) => {
    if (!activeId || !textToSend.trim() || sending) return;
    setSending(true);
    try {
      await workspaceRequest("messages", {
        method: "POST",
        body: { action: "send_message", conversationId: activeId, type: "text", text: textToSend.trim() },
      });
    } catch (err: any) {
      setError(err?.message || "Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || !draft.trim() || sending) return;
    const text = draft.trim();
    setDraft("");
    setEmojiOpen(false);
    setPlusOpen(false);
    await sendTextMessage(text);
  };

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    if (!activeId) return;
    setReactionTargetId(null);
    try {
      await workspaceRequest("messages", {
        method: "POST",
        body: { action: "toggle_reaction", conversationId: activeId, messageId, emoji },
      });
    } catch {}
  };

  const openShareModal = async (kind: "score" | "ai_chat" | "achievement") => {
    setPlusOpen(false);
    setEmojiOpen(false);
    setShareModal(kind);
    setSelectedScore(null);
    setSelectedChatId(null);
    setChatPreviewMsgs([]);
    setShareNote("");
    setLoadingShareables(true);
    try {
      const res = await workspaceRequest<ShareableData>("messages?action=shareable_items");
      setShareables(res);
    } catch (err: any) {
      setError(err?.message || "Could not load shareable items.");
    } finally {
      setLoadingShareables(false);
    }
  };

  const loadChatPreview = async (chatId: string) => {
    setSelectedChatId(chatId);
    try {
      const res = await workspaceRequest<{ messages: Array<{ id: string; role: string; content: string }> }>(
        `messages?action=chat_preview&chatId=${encodeURIComponent(chatId)}`
      );
      setChatPreviewMsgs(res.messages || []);
      setSelectedMsgIds(new Set((res.messages || []).slice(-6).map((m) => m.id)));
    } catch {
      setChatPreviewMsgs([]);
    }
  };

  const sendSharedItem = async (body: Record<string, any>) => {
    if (!activeId) return;
    setSending(true);
    try {
      await workspaceRequest("messages", {
        method: "POST",
        body: { action: "send_message", conversationId: activeId, ...body },
      });
      setShareModal(null);
    } catch (err: any) {
      setError(err?.message || "Could not share item.");
    } finally {
      setSending(false);
    }
  };

  const handleOpenNewChat = async () => {
    setNewChatOpen(true);
    setNewChatSearch("");
    if (friendsTray.length === 0) {
      try {
        const res = await workspaceRequest<{ friends: Partner[] }>("social?action=overview");
        setFriendsTray(res.friends || []);
      } catch {}
    }
  };

  const startConversationWithFriend = async (friendUid: string) => {
    try {
      const res = await workspaceRequest<{ conversation: Conversation }>("messages", {
        method: "POST",
        body: { action: "open_conversation", friendUid },
      });
      setNewChatOpen(false);
      setActiveId(res.conversation.id);
      await loadConversations();
    } catch (err: any) {
      setError(err?.message || "Could not start chat.");
    }
  };

  const handleCreateCollabWithPartner = async () => {
    if (!activeConv?.partner) return;
    try {
      const res = await workspaceRequest<{ workspace: { id: string } }>("collab", {
        method: "POST",
        body: {
          action: "create_workspace",
          name: `${activeConv.partner.displayName} & Me`,
          topic: "Shared Learning",
          inviteeUids: [activeConv.partner.uid],
        },
      });
      router.push(`/collab/${encodeURIComponent(res.workspace.id)}`);
    } catch (err: any) {
      setError(err?.message || "Could not create shared space.");
    }
  };

  const handleReportMessage = async (msg: ChatMessage) => {
    if (!activeConv?.partner) return;
    try {
      await workspaceRequest("social", {
        method: "POST",
        body: {
          action: "report_message",
          targetUid: msg.senderId,
          messageId: msg.id,
          conversationId: msg.conversationId,
          reason: "Inappropriate message",
          details: msg.text?.slice(0, 200) || "",
        },
      });
      alert("Message reported to Learning Allied safety team.");
    } catch {}
  };

  return (
    <div className="ws-shell ig-dm-shell">
      <WorkspaceTopbar
        breadcrumbs={[{ label: "Workspace", href: "/home" }, { label: "Messages" }]}
        actions={
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Link href="/friends" className="ws-btn ws-btn-sm" aria-label="Friends" title="Friends">
              <IconUsers size={14} />
              <span className="ws-btn-label">Friends</span>
            </Link>
            <button
              type="button"
              className="ws-btn ws-btn-sm ws-btn-primary"
              onClick={handleOpenNewChat}
              aria-label="New Message"
              title="New Message"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
              <span className="ws-btn-label">New Message</span>
            </button>
          </div>
        }
      />

      {error ? (
        <div style={{ padding: "8px 16px" }}>
          <ErrorBanner message={error} onRetry={loadConversations} />
        </div>
      ) : null}

      {incomingCall && !activeCallUi ? (
        <div className="ig-incoming-call-banner" role="alert">
          <div className="ig-incoming-call-info">
            <span className="ig-call-pulse-dot" aria-hidden="true" />
            <div>
              <strong>{incomingCall.call.callerName}</strong>
              <span> is calling you (Voice Call)</span>
            </div>
          </div>
          <div className="ig-incoming-call-actions">
            <button type="button" className="ig-call-accept-btn" onClick={acceptIncomingCall}>
              Accept
            </button>
            <button type="button" className="ig-call-decline-btn" onClick={declineIncomingCall}>
              Decline
            </button>
          </div>
        </div>
      ) : null}

      <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: "none" }} />

      <div className={`ig-dm-layout ${activeConv && infoOpen ? "has-info" : ""}`}>
        {/* LEFT COLUMN: Instagram-Style Direct Inbox */}
        <aside className={`ig-dm-inbox ${activeId ? "is-hidden-mobile" : ""}`}>
          <div className="ig-dm-inbox-head">
            <div className="ig-dm-account-row">
              <div className="ig-dm-account-name">
                <span>{user?.displayName || "Messages"}</span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </div>
              <button
                type="button"
                className="ig-icon-btn"
                title="New message"
                aria-label="New message"
                onClick={handleOpenNewChat}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4Z" />
                </svg>
              </button>
            </div>

            <div className="ig-dm-search-wrap">
              <IconSearch size={15} />
              <input
                type="text"
                className="ig-dm-search-input"
                placeholder="Search"
                value={convSearch}
                onChange={(e) => setConvSearch(e.target.value)}
              />
              {convSearch ? (
                <button
                  type="button"
                  className="ig-search-clear"
                  aria-label="Clear search"
                  onClick={() => setConvSearch("")}
                >
                  <IconX size={13} />
                </button>
              ) : null}
            </div>
          </div>

          {/* Instagram-Style Horizontal Friends / Notes Tray */}
          {friendsTray.length > 0 ? (
            <div className="ig-notes-tray" aria-label="Friends">
              {friendsTray.slice(0, 14).map((f) => {
                const firstName = (f.displayName || "Friend").split(" ")[0];
                const noteText = f.headline ? f.headline.slice(0, 26) : f.username ? `@${f.username}` : "Active";
                return (
                  <button
                    key={f.uid}
                    type="button"
                    className="ig-note-item"
                    onClick={() => startConversationWithFriend(f.uid)}
                    title={`Message ${f.displayName}`}
                  >
                    <div className="ig-note-bubble">{noteText}</div>
                    <div className="ig-story-ring">
                      {f.photoURL ? (
                        <img src={f.photoURL} alt={f.displayName} className="ig-note-avatar" />
                      ) : (
                        <div className="ig-note-avatar-fallback">
                          {(f.displayName || "F").charAt(0).toUpperCase()}
                        </div>
                      )}
                    </div>
                    <span className="ig-note-name">{firstName}</span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {/* Instagram Filter Tabs: Primary / Unread + Requests link */}
          <div className="ig-dm-filter-bar">
            <div className="ig-dm-filter-tabs">
              <button
                type="button"
                className={`ig-dm-filter-tab ${inboxFilter === "primary" ? "is-active" : ""}`}
                onClick={() => setInboxFilter("primary")}
              >
                Messages
              </button>
              <button
                type="button"
                className={`ig-dm-filter-tab ${inboxFilter === "unread" ? "is-active" : ""}`}
                onClick={() => setInboxFilter("unread")}
              >
                Unread{unreadTotal > 0 ? ` (${unreadTotal})` : ""}
              </button>
            </div>
            <Link href="/friends?tab=requests" className="ig-dm-requests-link">
              Requests
            </Link>
          </div>

          {/* Conversation List */}
          <div className="ig-dm-list-scroll">
            {loadingList ? (
              <LoadingBlock rows={4} />
            ) : filteredConvs.length === 0 ? (
              <div style={{ padding: 24 }}>
                <EmptyState
                  icon={<IconUsers size={22} />}
                  title={inboxFilter === "unread" ? "No unread messages" : "No messages yet"}
                  description={
                    inboxFilter === "unread"
                      ? "You're all caught up."
                      : "Tap a friend above or start a new message."
                  }
                  action={
                    inboxFilter === "primary" ? (
                      <button type="button" className="ig-btn-primary" onClick={handleOpenNewChat}>
                        Send message
                      </button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              filteredConvs.map((c) => {
                const isSelected = c.id === activeId;
                const p = c.partner;
                const initial = (p?.displayName || "F").charAt(0).toUpperCase();
                const isUnread = c.unreadCount > 0;
                const sentByMe = c.lastMessageSenderId === user?.uid;
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`ig-conv-row ${isSelected ? "is-active" : ""} ${isUnread ? "is-unread" : ""}`}
                    onClick={() => setActiveId(c.id)}
                  >
                    <div className="ig-conv-avatar-wrap">
                      {p?.photoURL ? (
                        <img src={p.photoURL} alt={p.displayName} className="ig-conv-avatar" />
                      ) : (
                        <div className="ig-conv-avatar-fallback">{initial}</div>
                      )}
                      {(p as { isOnline?: boolean } | null | undefined)?.isOnline === true ? (
                        <span className="ig-online-dot" aria-label="Online" title="Online" />
                      ) : null}
                    </div>
                    <div className="ig-conv-meta">
                      <div className="ig-conv-name">{p?.displayName || "Friend"}</div>
                      <div className="ig-conv-subrow">
                        <span className="ig-conv-preview">
                          {c.lastMessageText
                            ? `${sentByMe ? "You: " : ""}${c.lastMessageText}`
                            : "Started a chat"}
                        </span>
                        {c.lastMessageAt ? (
                          <span className="ig-conv-time">· {formatRelativeDate(c.lastMessageAt)}</span>
                        ) : null}
                      </div>
                    </div>
                    {isUnread ? <span className="ig-unread-dot" title={`${c.unreadCount} unread`} /> : null}
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* CENTER COLUMN: Active Chat Thread */}
        <main className={`ig-dm-thread ${!activeId ? "is-hidden-mobile" : ""}`}>
          {!activeConv ? (
            <div className="ig-dm-empty">
              <div className="ig-dm-empty-circle">
                <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M22 2 11 13" />
                  <path d="m22 2-7 20-4-9-9-4 20-7z" />
                </svg>
              </div>
              <h2 className="ig-dm-empty-title">Your messages</h2>
              <p className="ig-dm-empty-sub">
                Send private messages, Live Practice results, and AI study chats to a friend.
              </p>
              <button type="button" className="ig-btn-primary" onClick={handleOpenNewChat}>
                Send message
              </button>
            </div>
          ) : (
            <>
              {/* Instagram-Style Chat Header */}
              <header className="ig-dm-thread-head">
                <div className="ig-dm-thread-user">
                  <button
                    type="button"
                    className="ig-icon-btn ig-mobile-only"
                    aria-label="Back to inbox"
                    onClick={() => setActiveId(null)}
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m15 18-6-6 6-6" />
                    </svg>
                  </button>
                  <Link
                    href={`/u/${encodeURIComponent(activeConv.partner?.username || activeConv.partner?.uid || "")}`}
                    className="ig-dm-thread-user-link"
                  >
                    <div className="ig-conv-avatar-wrap is-sm">
                      {activeConv.partner?.photoURL ? (
                        <img
                          src={activeConv.partner.photoURL}
                          alt={activeConv.partner.displayName}
                          className="ig-thread-avatar"
                        />
                      ) : (
                        <div className="ig-thread-avatar-fallback">
                          {(activeConv.partner?.displayName || "F").charAt(0).toUpperCase()}
                        </div>
                      )}
                      {(activeConv.partner as { isOnline?: boolean } | null | undefined)?.isOnline === true ? (
                        <span className="ig-online-dot" aria-label="Online" title="Online" />
                      ) : null}
                    </div>
                    <div>
                      <div className="ig-thread-name">{activeConv.partner?.displayName}</div>
                      <div className="ig-thread-handle">
                        {activeConv.partner?.username
                          ? `@${activeConv.partner.username}`
                          : (activeConv.partner as { isOnline?: boolean } | null | undefined)?.isOnline === true
                          ? "Online"
                          : "Offline"}
                      </div>
                    </div>
                  </Link>
                </div>

                <div className="ig-dm-thread-actions">
                  <button
                    type="button"
                    className="ig-icon-btn"
                    onClick={startVoiceCall}
                    disabled={Boolean(activeCallUi)}
                    title="Start Voice Call"
                    aria-label="Start Voice Call"
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="ig-icon-btn"
                    onClick={handleCreateCollabWithPartner}
                    title="Create Collaborative Shared Space"
                  >
                    <IconFolderPlus size={20} />
                  </button>
                  <button
                    type="button"
                    className={`ig-icon-btn ${infoOpen ? "is-active" : ""}`}
                    onClick={() => setInfoOpen((v) => !v)}
                    title="Conversation details"
                    aria-label="Conversation details"
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M12 16v-4" />
                      <path d="M12 8h.01" />
                    </svg>
                  </button>
                </div>
              </header>

              {/* Messages Stream */}
              <div className="ig-dm-messages-scroll" onClick={() => setReactionTargetId(null)}>
                {/* Partner Profile Intro (Instagram DM classic top card) */}
                <div className="ig-dm-profile-intro">
                  {activeConv.partner?.photoURL ? (
                    <img
                      src={activeConv.partner.photoURL}
                      alt={activeConv.partner.displayName}
                      className="ig-intro-avatar"
                    />
                  ) : (
                    <div className="ig-intro-avatar-fallback">
                      {(activeConv.partner?.displayName || "F").charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="ig-intro-name">{activeConv.partner?.displayName}</div>
                  <div className="ig-intro-sub">
                    {activeConv.partner?.username ? `@${activeConv.partner.username} · ` : ""}
                    Learning Allied
                  </div>
                  <Link
                    href={`/u/${encodeURIComponent(activeConv.partner?.username || activeConv.partner?.uid || "")}`}
                    className="ig-btn-secondary"
                  >
                    View profile
                  </Link>
                </div>

                {loadingMsgs ? (
                  <LoadingBlock rows={4} />
                ) : messages.length === 0 ? (
                  <div className="ig-dm-no-msgs">
                    Say hello or tap <strong>+</strong> to share a Live Practice score or AI chat.
                  </div>
                ) : (
                  messages.map((m, idx) => {
                    const isMine = m.senderId === user?.uid;
                    const prev = idx > 0 ? messages[idx - 1] : null;
                    const next = idx < messages.length - 1 ? messages[idx + 1] : null;
                    const isFirstInGroup = !prev || prev.senderId !== m.senderId;
                    const isLastInGroup = !next || next.senderId !== m.senderId;
                    const showDateDivider =
                      !prev || formatDateDivider(prev.createdAt) !== formatDateDivider(m.createdAt);

                    const isRead =
                      isMine &&
                      activeConv.partner?.uid &&
                      m.readBy?.includes(activeConv.partner.uid);

                    const reactionEntries = Object.entries(m.reactions || {}).filter(
                      ([, uids]) => Array.isArray(uids) && uids.length > 0
                    );

                    const isHeartOnly = m.type === "text" && m.text.trim() === "❤️";

                    if (m.type === "call_log") {
                      return (
                        <React.Fragment key={m.id}>
                          {showDateDivider && m.createdAt ? (
                            <div className="ig-date-divider">{formatDateDivider(m.createdAt)}</div>
                          ) : null}
                          <div className="ig-call-log-pill">
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                            </svg>
                            <span>{m.text}</span>
                            <span style={{ opacity: 0.7 }}>· {formatMsgTime(m.createdAt)}</span>
                          </div>
                        </React.Fragment>
                      );
                    }

                    return (
                      <React.Fragment key={m.id}>
                        {showDateDivider && m.createdAt ? (
                          <div className="ig-date-divider">{formatDateDivider(m.createdAt)}</div>
                        ) : null}

                        <div
                          className={`ig-msg-row ${isMine ? "is-mine" : "is-theirs"} ${
                            isFirstInGroup ? "is-group-start" : "is-group-mid"
                          } ${reactionEntries.length > 0 ? "has-reactions" : ""}`}
                        >
                          {!isMine ? (
                            <div className="ig-msg-avatar-slot">
                              {isLastInGroup ? (
                                activeConv.partner?.photoURL ? (
                                  <img
                                    src={activeConv.partner.photoURL}
                                    alt={activeConv.partner.displayName}
                                    className="ig-msg-avatar"
                                  />
                                ) : (
                                  <div className="ig-msg-avatar-fallback">
                                    {(activeConv.partner?.displayName || "F").charAt(0).toUpperCase()}
                                  </div>
                                )
                              ) : null}
                            </div>
                          ) : null}

                          <div
                            className={`ig-msg-cluster ${isMine ? "is-mine" : "is-theirs"}`}
                            onDoubleClick={() => handleToggleReaction(m.id, "❤️")}
                          >
                            {/* Hover Action Bar */}
                            <div className={`ig-msg-hover-actions ${isMine ? "is-mine" : "is-theirs"}`}>
                              <button
                                type="button"
                                className="ig-hover-action-btn"
                                title="React"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setReactionTargetId(reactionTargetId === m.id ? null : m.id);
                                }}
                              >
                                😊
                              </button>
                              {!isMine ? (
                                <button
                                  type="button"
                                  className="ig-hover-action-btn"
                                  title="Report message"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleReportMessage(m);
                                  }}
                                >
                                  <IconFlag size={12} />
                                </button>
                              ) : null}
                            </div>

                            {reactionTargetId === m.id ? (
                              <div
                                className={`ig-reaction-picker ${isMine ? "is-mine" : "is-theirs"}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                {QUICK_REACTIONS.map((em) => (
                                  <button
                                    key={em}
                                    type="button"
                                    className="ig-reaction-pick-btn"
                                    onClick={() => handleToggleReaction(m.id, em)}
                                  >
                                    {em}
                                  </button>
                                ))}
                              </div>
                            ) : null}

                            {isHeartOnly ? (
                              <div className="ig-heart-giant" title={formatMsgTime(m.createdAt)}>
                                ❤️
                              </div>
                            ) : (
                              <div
                                className={`ig-msg-bubble ${isMine ? "is-mine" : "is-theirs"} ${
                                  m.type !== "text" ? "is-card" : ""
                                }`}
                                title={formatMsgTime(m.createdAt)}
                              >
                                {m.type === "live_practice_score" && m.payload ? (
                                  <div className="ig-shared-card">
                                    <div className="ig-shared-card-head">
                                      <IconTrophy size={14} />
                                      <span>Live Practice Result</span>
                                    </div>
                                    <div className="ig-shared-score-body">
                                      <div className="ig-score-badge">{m.payload.overallScore}</div>
                                      <div style={{ minWidth: 0 }}>
                                        <div className="ig-shared-card-title">{m.payload.categoryLabel}</div>
                                        <div className="ig-shared-card-sub">{m.payload.objective}</div>
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      className="ig-shared-card-cta"
                                      onClick={() => setInspectPayload({ type: "score", data: m.payload })}
                                    >
                                      View Full Feedback
                                    </button>
                                  </div>
                                ) : m.type === "ai_chat" && m.payload ? (
                                  <div className="ig-shared-card">
                                    <div className="ig-shared-card-head">
                                      <IconSparkles size={14} />
                                      <span>Shared AI Chat</span>
                                    </div>
                                    <div className="ig-shared-card-title" style={{ marginTop: 6 }}>
                                      {m.payload.chatTitle}
                                    </div>
                                    {m.payload.note ? (
                                      <p className="ig-shared-card-note">{m.payload.note}</p>
                                    ) : null}
                                    <div className="ig-shared-card-sub" style={{ marginTop: 4 }}>
                                      {m.payload.messages?.length || 0} messages
                                    </div>
                                    <button
                                      type="button"
                                      className="ig-shared-card-cta"
                                      onClick={() => setInspectPayload({ type: "ai_chat", data: m.payload })}
                                    >
                                      Read Conversation
                                    </button>
                                  </div>
                                ) : m.type === "achievement" && m.payload ? (
                                  <div className="ig-shared-card">
                                    <div className="ig-shared-card-head">
                                      <IconTrophy size={14} />
                                      <span>Achievement</span>
                                    </div>
                                    <div className="ig-shared-card-title" style={{ marginTop: 6 }}>
                                      {m.payload.title}
                                    </div>
                                    <div className="ig-shared-card-sub">{m.payload.subtitle}</div>
                                  </div>
                                ) : m.type === "voice_note" && m.payload?.audioDataUrl ? (
                                  <VoiceNoteBubble
                                    audioDataUrl={m.payload.audioDataUrl}
                                    durationSec={m.payload.durationSec || 1}
                                    waveform={m.payload.waveform}
                                    isMine={isMine}
                                  />
                                ) : (
                                  <div className="ig-msg-text">{m.text}</div>
                                )}
                              </div>
                            )}

                            {/* Reaction Pills */}
                            {reactionEntries.length > 0 ? (
                              <div className={`ig-msg-reactions ${isMine ? "is-mine" : "is-theirs"}`}>
                                {reactionEntries.map(([em, uids]) => (
                                  <button
                                    key={em}
                                    type="button"
                                    className={`ig-reaction-pill ${
                                      user?.uid && uids.includes(user.uid) ? "is-mine" : ""
                                    }`}
                                    onClick={() => handleToggleReaction(m.id, em)}
                                  >
                                    <span>{em}</span>
                                    {uids.length > 1 ? <span>{uids.length}</span> : null}
                                  </button>
                                ))}
                              </div>
                            ) : null}

                            {/* Seen indicator on last sent message */}
                            {isMine && idx === messages.length - 1 ? (
                              <div className="ig-seen-status">
                                {isRead ? (
                                  <>
                                    <IconCheckDouble size={12} />
                                    <span>Seen</span>
                                  </>
                                ) : (
                                  <>
                                    <IconCheck size={12} />
                                    <span>Sent · {formatMsgTime(m.createdAt)}</span>
                                  </>
                                )}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {/* Instagram-Style Pill Composer */}
              <div className="ig-dm-composer-wrap">
                {emojiOpen ? (
                  <div className="ig-emoji-popover">
                    {EMOJI_PALETTE.map((em) => (
                      <button
                        key={em}
                        type="button"
                        className="ig-emoji-btn"
                        onClick={() => {
                          setDraft((d) => `${d}${em}`);
                          inputRef.current?.focus();
                        }}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                ) : null}

                {plusOpen ? (
                  <div className="ws-panel la-plus-menu">
                    <button
                      type="button"
                      className="la-plus-item"
                      onClick={() => openShareModal("score")}
                    >
                      <IconTrophy size={16} />
                      <div>
                        <div className="la-plus-title">Share Live Practice Score</div>
                        <div className="la-plus-sub">Send a verified simulation result &amp; feedback</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      className="la-plus-item"
                      onClick={() => openShareModal("ai_chat")}
                    >
                      <IconSparkles size={16} />
                      <div>
                        <div className="la-plus-title">Share AI Chat</div>
                        <div className="la-plus-sub">Preview &amp; select messages to share safely</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      className="la-plus-item"
                      onClick={() => openShareModal("achievement")}
                    >
                      <IconTrophy size={16} />
                      <div>
                        <div className="la-plus-title">Share Learning Achievement</div>
                        <div className="la-plus-sub">Share your personal best or active streak</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      className="la-plus-item"
                      onClick={() => {
                        setPlusOpen(false);
                        void handleCreateCollabWithPartner();
                      }}
                    >
                      <IconFolderPlus size={16} />
                      <div>
                        <div className="la-plus-title">Create Shared Space</div>
                        <div className="la-plus-sub">
                          Start a collaborative dashboard with {activeConv.partner?.displayName}
                        </div>
                      </div>
                    </button>
                  </div>
                ) : null}

                {recordingVoice ? (
                  <div className="ig-dm-composer-pill ig-voice-rec-bar">
                    <button
                      type="button"
                      className="ig-composer-icon-btn"
                      onClick={cancelVoiceRecording}
                      aria-label="Cancel voice recording"
                      title="Cancel"
                    >
                      <IconX size={18} />
                    </button>
                    <div className="ig-voice-rec-status">
                      <span className="ig-voice-rec-dot" aria-hidden="true" />
                      <span>Recording {formatDurationClock(recordDurationSec)}</span>
                    </div>
                    <button
                      type="button"
                      className="ig-btn-primary"
                      style={{ height: 30, padding: "0 14px", borderRadius: 999 }}
                      disabled={sendingVoice}
                      onClick={() => void stopAndSendVoiceRecording()}
                    >
                      {sendingVoice ? "Sending..." : "Send"}
                    </button>
                  </div>
                ) : (
                <form className="ig-dm-composer-pill" onSubmit={handleSendText}>
                  <button
                    type="button"
                    className="ig-composer-icon-btn"
                    aria-label="Emoji"
                    onClick={() => {
                      setEmojiOpen((v) => !v);
                      setPlusOpen(false);
                    }}
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M8 14s1.5 2 4 2 4-2 4-2" />
                      <line x1="9" y1="9" x2="9.01" y2="9" />
                      <line x1="15" y1="9" x2="15.01" y2="9" />
                    </svg>
                  </button>

                  <input
                    ref={inputRef}
                    type="text"
                    className="ig-composer-input"
                    placeholder="Message..."
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    maxLength={2000}
                  />

                  {draft.trim() ? (
                    <button type="submit" className="ig-composer-send-text" disabled={sending}>
                      Send
                    </button>
                  ) : (
                    <div className="ig-composer-right-icons">
                      <button
                        type="button"
                        className="ig-composer-icon-btn"
                        aria-label="Record voice message"
                        title="Record voice message"
                        disabled={sendingVoice}
                        onClick={() => void startVoiceRecording()}
                      >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                          <line x1="12" y1="19" x2="12" y2="22" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        className={`ig-composer-icon-btn ${plusOpen ? "is-open" : ""}`}
                        aria-label="Share learning items"
                        title="Share score, AI chat, or space"
                        onClick={() => {
                          setPlusOpen((v) => !v);
                          setEmojiOpen(false);
                        }}
                      >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <circle cx="12" cy="12" r="10" />
                          <path d="M12 8v8M8 12h8" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        className="ig-composer-icon-btn"
                        aria-label="Send heart"
                        title="Send ❤️"
                        disabled={sending}
                        onClick={() => sendTextMessage("❤️")}
                      >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                        </svg>
                      </button>
                    </div>
                  )}
                </form>
                )}
              </div>
            </>
          )}
        </main>

        {/* RIGHT COLUMN: Instagram-Style Details Drawer */}
        {activeConv && infoOpen ? (
          <aside className="ig-dm-details">
            <div className="ig-dm-details-head">
              <strong>Details</strong>
              <button
                type="button"
                className="ig-icon-btn"
                aria-label="Close details"
                onClick={() => setInfoOpen(false)}
              >
                <IconX size={16} />
              </button>
            </div>

            <div className="ig-dm-details-scroll">
              <div className="ig-details-section">
                <div className="ig-details-label">Members</div>
                <Link
                  href={`/u/${encodeURIComponent(
                    activeConv.partner?.username || activeConv.partner?.uid || ""
                  )}`}
                  className="ig-details-member"
                >
                  {activeConv.partner?.photoURL ? (
                    <img
                      src={activeConv.partner.photoURL}
                      alt={activeConv.partner.displayName}
                      className="ig-thread-avatar"
                    />
                  ) : (
                    <div className="ig-thread-avatar-fallback">
                      {(activeConv.partner?.displayName || "F").charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>{activeConv.partner?.displayName}</div>
                    <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      {activeConv.partner?.username ? `@${activeConv.partner.username}` : "Friend"}
                    </div>
                  </div>
                </Link>
              </div>

              <div className="ig-details-section">
                <div className="ig-details-label">Shared Learning</div>
                <div className="la-info-stat-list">
                  <div className="la-info-stat-row">
                    <IconTrophy size={14} />
                    <span>Live Practice Scores</span>
                    <strong>{sharedItemsInConv.filter((i) => i.type === "live_practice_score").length}</strong>
                  </div>
                  <div className="la-info-stat-row">
                    <IconSparkles size={14} />
                    <span>AI Conversations</span>
                    <strong>{sharedItemsInConv.filter((i) => i.type === "ai_chat").length}</strong>
                  </div>
                  <div className="la-info-stat-row">
                    <IconFolderPlus size={14} />
                    <span>Achievements</span>
                    <strong>{sharedItemsInConv.filter((i) => i.type === "achievement").length}</strong>
                  </div>
                </div>

                {sharedItemsInConv.length > 0 ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 10 }}>
                    {sharedItemsInConv.slice(-4).reverse().map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="ws-panel la-info-shared-item"
                        onClick={() => {
                          if (item.type === "live_practice_score") {
                            setInspectPayload({ type: "score", data: item.payload });
                          } else if (item.type === "ai_chat") {
                            setInspectPayload({ type: "ai_chat", data: item.payload });
                          }
                        }}
                      >
                        <strong>
                          {item.type === "live_practice_score"
                            ? `${item.payload?.categoryLabel} (${item.payload?.overallScore}/100)`
                            : item.type === "ai_chat"
                            ? item.payload?.chatTitle
                            : item.payload?.title}
                        </strong>
                        <span>{formatRelativeDate(item.createdAt)}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              {activeConv.partner ? (
                <div className="ig-details-section" style={{ marginTop: "auto" }}>
                  <button
                    type="button"
                    className="ig-details-danger-btn"
                    onClick={async () => {
                      await workspaceRequest("social", {
                        method: "POST",
                        body: { action: "block_user", targetUid: activeConv.partner!.uid },
                      });
                      setActiveId(null);
                      void loadConversations();
                    }}
                  >
                    <IconBan size={15} />
                    <span>Block {activeConv.partner.displayName}</span>
                  </button>
                </div>
              ) : null}
            </div>
          </aside>
        ) : null}
      </div>

      {/* SHARE MODAL */}
      {shareModal ? (
        <div className="la-modal-backdrop" onClick={() => setShareModal(null)}>
          <div className="ws-panel la-modal" onClick={(e) => e.stopPropagation()}>
            <div className="la-modal-head">
              <h3>
                {shareModal === "score"
                  ? "Share Live Practice Score"
                  : shareModal === "ai_chat"
                  ? "Share AI Conversation"
                  : "Share Learning Achievement"}
              </h3>
              <button type="button" className="ws-btn ws-btn-sm ws-btn-ghost" onClick={() => setShareModal(null)}>
                <IconX size={15} />
              </button>
            </div>

            {loadingShareables ? (
              <LoadingBlock rows={3} />
            ) : shareModal === "score" ? (
              <div className="la-modal-body">
                {!shareables?.livePracticeResults?.length ? (
                  <EmptyState
                    title="No completed Live Practice sessions"
                    description="Complete a Live Practice simulation first to share your verified score."
                  />
                ) : (
                  <>
                    <div className="la-share-list">
                      {shareables.livePracticeResults.map((r) => (
                        <button
                          key={r.sessionId}
                          type="button"
                          className={`ws-panel la-share-option ${selectedScore?.sessionId === r.sessionId ? "is-selected" : ""}`}
                          onClick={() => setSelectedScore(r)}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <strong>{r.categoryLabel}</strong>
                            <span className="ws-pill ws-pill-accent">{r.overallScore}/100</span>
                          </div>
                          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                            {r.objective}
                          </div>
                        </button>
                      ))}
                    </div>
                    {selectedScore ? (
                      <div className="ws-panel" style={{ padding: 12, marginTop: 12 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Preview</div>
                        <div style={{ fontSize: 13 }}>
                          {selectedScore.categoryLabel} · <strong>{selectedScore.overallScore}/100</strong>
                        </div>
                        <p style={{ fontSize: 12.5, color: "var(--text-secondary)", margin: "4px 0 0" }}>
                          {selectedScore.overallAssessment}
                        </p>
                      </div>
                    ) : null}
                    <div className="la-modal-foot">
                      <button
                        type="button"
                        className="ig-btn-primary"
                        disabled={!selectedScore || sending}
                        onClick={() =>
                          sendSharedItem({
                            type: "live_practice_score",
                            sessionId: selectedScore.sessionId,
                          })
                        }
                      >
                        {sending ? "Sending…" : "Send Score Card"}
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : shareModal === "ai_chat" ? (
              <div className="la-modal-body">
                {!shareables?.aiChats?.length ? (
                  <EmptyState title="No AI chats available" description="Start an AI Chat first to share insights with friends." />
                ) : (
                  <>
                    <div className="la-share-list">
                      {shareables.aiChats.map((c) => (
                        <button
                          key={c.chatId}
                          type="button"
                          className={`ws-panel la-share-option ${selectedChatId === c.chatId ? "is-selected" : ""}`}
                          onClick={() => loadChatPreview(c.chatId)}
                        >
                          <strong>{c.title}</strong>
                          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                            {c.messageCount} messages
                          </span>
                        </button>
                      ))}
                    </div>

                    {chatPreviewMsgs.length > 0 ? (
                      <div style={{ marginTop: 12 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                          Select messages to include (private data &amp; system prompts are never shared):
                        </div>
                        <div className="la-chat-preview-list">
                          {chatPreviewMsgs.map((pm) => {
                            const checked = selectedMsgIds.has(pm.id);
                            return (
                              <label key={pm.id} className="la-chat-preview-row">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    const next = new Set(selectedMsgIds);
                                    if (checked) next.delete(pm.id);
                                    else next.add(pm.id);
                                    setSelectedMsgIds(next);
                                  }}
                                />
                                <div>
                                  <strong style={{ fontSize: 11.5, textTransform: "uppercase" }}>
                                    {pm.role}:
                                  </strong>{" "}
                                  <span style={{ fontSize: 12.5 }}>{pm.content.slice(0, 160)}</span>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                        <input
                          type="text"
                          className="ws-input"
                          style={{ marginTop: 8 }}
                          placeholder="Optional note for your friend…"
                          value={shareNote}
                          onChange={(e) => setShareNote(e.target.value)}
                        />
                      </div>
                    ) : null}

                    <div className="la-modal-foot">
                      <button
                        type="button"
                        className="ig-btn-primary"
                        disabled={!selectedChatId || selectedMsgIds.size === 0 || sending}
                        onClick={() =>
                          sendSharedItem({
                            type: "ai_chat",
                            chatId: selectedChatId,
                            selectedMessageIds: Array.from(selectedMsgIds),
                            note: shareNote,
                          })
                        }
                      >
                        {sending ? "Sharing…" : "Share Selected Messages"}
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="la-modal-body">
                {!shareables?.achievements?.length ? (
                  <EmptyState
                    title="No achievements to share yet"
                    description="Complete a Live Practice session or build a learning streak first."
                  />
                ) : (
                  <div className="la-share-list">
                    {shareables.achievements.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        className="ws-panel la-share-option"
                        disabled={sending}
                        onClick={() =>
                          sendSharedItem({
                            type: "achievement",
                            title: a.title,
                            subtitle: a.subtitle,
                            metric: a.metric,
                          })
                        }
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <strong>{a.title}</strong>
                          <span className="ws-pill ws-pill-accent">{a.metric}</span>
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{a.subtitle}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* INSPECT SHARED CARD MODAL */}
      {inspectPayload ? (
        <div className="la-modal-backdrop" onClick={() => setInspectPayload(null)}>
          <div className="ws-panel la-modal" onClick={(e) => e.stopPropagation()}>
            <div className="la-modal-head">
              <h3>
                {inspectPayload.type === "score"
                  ? `${inspectPayload.data.categoryLabel} (${inspectPayload.data.overallScore}/100)`
                  : inspectPayload.data.chatTitle}
              </h3>
              <button type="button" className="ws-btn ws-btn-sm ws-btn-ghost" onClick={() => setInspectPayload(null)}>
                <IconX size={15} />
              </button>
            </div>
            <div className="la-modal-body">
              {inspectPayload.type === "score" ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55 }}>
                    {inspectPayload.data.overallAssessment}
                  </p>
                  <div className="la-split-2">
                    {inspectPayload.data.communicationClarity ? (
                      <div className="ws-panel" style={{ padding: 10 }}>
                        <strong style={{ fontSize: 12.5 }}>Communication Clarity</strong>
                        <div style={{ fontSize: 16, fontWeight: 700 }}>
                          {inspectPayload.data.communicationClarity.score}/100
                        </div>
                      </div>
                    ) : null}
                    {inspectPayload.data.reasoningQuality ? (
                      <div className="ws-panel" style={{ padding: 10 }}>
                        <strong style={{ fontSize: 12.5 }}>Reasoning Quality</strong>
                        <div style={{ fontSize: 16, fontWeight: 700 }}>
                          {inspectPayload.data.reasoningQuality.score}/100
                        </div>
                      </div>
                    ) : null}
                  </div>
                  {inspectPayload.data.areasForImprovement?.length ? (
                    <div>
                      <strong style={{ fontSize: 13 }}>Areas to Improve</strong>
                      <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 12.5, color: "var(--text-secondary)" }}>
                        {inspectPayload.data.areasForImprovement.map((a: any, i: number) => (
                          <li key={i}>{a.issue}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {(inspectPayload.data.messages || []).map((m: any, i: number) => (
                    <div key={i} className="ws-panel" style={{ padding: 10 }}>
                      <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "var(--text-muted)" }}>
                        {m.role}
                      </div>
                      <div style={{ fontSize: 13, marginTop: 4, whiteSpace: "pre-wrap" }}>{m.content}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* ACTIVE VOICE CALL OVERLAY */}
      {activeCallUi ? (
        <div className="la-voice-overlay" role="dialog" aria-modal="true" aria-label="Voice Call">
          <div className="la-voice-card">
            <div className="la-voice-head">
              <span className="la-voice-pill">Voice Call</span>
              {activeCallUi.status === "connected" ? (
                <span className="la-voice-timer">{formatDurationClock(callElapsedSec)}</span>
              ) : null}
            </div>

            <div className={`ig-call-avatar-ring ${activeCallUi.status === "connected" ? "is-connected" : "is-ringing"}`}>
              {activeCallUi.partnerAvatar ? (
                <img src={activeCallUi.partnerAvatar} alt={activeCallUi.partnerName} className="ig-call-avatar" />
              ) : (
                <div className="ig-call-avatar-fallback">
                  {activeCallUi.partnerName.charAt(0).toUpperCase()}
                </div>
              )}
            </div>

            <div className="la-voice-status">{activeCallUi.partnerName}</div>
            <p className="la-voice-hint">
              {activeCallUi.status === "calling"
                ? "Calling..."
                : activeCallUi.status === "connecting"
                ? "Connecting audio..."
                : callMuted
                ? "Microphone muted"
                : "Connected"}
            </p>

            <div className="la-voice-controls">
              <button
                type="button"
                className={`la-voice-ctrl-btn ${callMuted ? "is-muted" : ""}`}
                onClick={toggleCallMute}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                  <line x1="12" y1="19" x2="12" y2="22" />
                </svg>
                <span>{callMuted ? "Unmute" : "Mute"}</span>
              </button>

              <button type="button" className="la-voice-end-btn" onClick={() => void endActiveCall()}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91" />
                  <line x1="22" y1="2" x2="2" y2="22" />
                </svg>
                <span>End</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* NEW MESSAGE MODAL (Instagram Style) */}
      {newChatOpen ? (
        <div className="la-modal-backdrop" onClick={() => setNewChatOpen(false)}>
          <div className="ws-panel la-modal ig-new-msg-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ig-new-msg-head">
              <span style={{ width: 28 }} />
              <strong>New message</strong>
              <button type="button" className="ig-icon-btn" onClick={() => setNewChatOpen(false)}>
                <IconX size={18} />
              </button>
            </div>
            <div className="ig-new-msg-to">
              <span>To:</span>
              <input
                type="text"
                placeholder="Search friends..."
                value={newChatSearch}
                onChange={(e) => setNewChatSearch(e.target.value)}
                autoFocus
              />
            </div>
            <div className="la-modal-body" style={{ padding: "8px 0" }}>
              {friendsTray.length === 0 ? (
                <div style={{ padding: 24 }}>
                  <EmptyState
                    title="No accepted friends yet"
                    description="Add friends first to message them."
                    action={
                      <Link href="/friends" className="ig-btn-primary">
                        Find Friends
                      </Link>
                    }
                  />
                </div>
              ) : filteredNewChatFriends.length === 0 ? (
                <div style={{ padding: 24, textAlign: "center", color: "var(--text-muted)", fontSize: 13 }}>
                  No matching friends found.
                </div>
              ) : (
                filteredNewChatFriends.map((f) => (
                  <button
                    key={f.uid}
                    type="button"
                    className="ig-new-msg-row"
                    onClick={() => startConversationWithFriend(f.uid)}
                  >
                    {f.photoURL ? (
                      <img src={f.photoURL} alt={f.displayName} className="ig-conv-avatar is-sm" />
                    ) : (
                      <div className="ig-conv-avatar-fallback is-sm">
                        {(f.displayName || "F").charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div style={{ minWidth: 0, flex: 1, textAlign: "left" }}>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{f.displayName}</div>
                      <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                        {f.username ? `@${f.username}` : f.headline || "Friend"}
                      </div>
                    </div>
                    <span className="ig-btn-secondary">Message</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
