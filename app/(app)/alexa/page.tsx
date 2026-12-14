"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  Mic,
  MicOff,
  Radio,
  Copy,
  Check,
  RefreshCw,
  Send,
  Timer,
  Music,
  Play,
  Pause,
  Download,
  Sparkles,
  CheckCircle2,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { useTimerStore } from "@/store/timerStore";
import { useMusicStore } from "@/store/musicStore";
import {
  parseAlexaTranscript,
  buildAlexaInteractionModelJson,
} from "@/lib/alexa-commands";
import { executeParsedAlexaActions } from "@/components/alexa/AlexaCommandListener";

const QUICK_COMMANDS = [
  "Alexa, pause timer",
  "Alexa, resume timer",
  "Alexa, play music",
  "Alexa, pause timer and play music",
  "Alexa, play Lofi Beats on Spotify",
  "Alexa, play Deep Focus on Spotify",
  "Alexa, pause music",
  "Alexa, start a 25 minute timer",
];

export default function AlexaControlPage() {
  const { data: session } = useSession();
  const { isRunning: timerRunning, mode } = useTimerStore();
  const { currentTrack, isPlaying: musicPlaying } = useMusicStore();

  const [commandInput, setCommandInput] = useState("");
  const [pushListening, setPushListening] = useState(false);
  const [wakeWordActive, setWakeWordActive] = useState(false);
  const [lastHeard, setLastHeard] = useState("");
  const [commandLog, setCommandLog] = useState<
    Array<{ id: string; text: string; reply: string; time: string }>
  >([]);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const wakeRecRef = useRef<any>(null);
  const wakeActiveRef = useRef(false);

  const { data: statusData, refetch: refetchStatus } = useQuery({
    queryKey: ["integrationsStatus", session?.user?.email],
    queryFn: async () => {
      const res = await fetch("/api/integrations/status");
      if (!res.ok) return null;
      return res.json();
    },
  });

  const regenMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/alexa/commands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "regenerate_key" }),
      });
      if (!res.ok) throw new Error("Failed to regenerate key");
      return res.json();
    },
    onSuccess: () => {
      toast.success("Generated a new Alexa Skill link key!");
      refetchStatus();
    },
  });

  const runAlexaPhrase = async (phrase: string) => {
    const clean = phrase.trim();
    if (!clean) return;
    setLastHeard(clean);

    const actions = parseAlexaTranscript(clean);
    if (actions.length === 0) {
      toast.error('Unrecognized command. Try "Alexa, pause timer" or "Alexa, play music".');
      return;
    }

    const replies = await executeParsedAlexaActions(actions, { speak: true });
    setCommandLog((prev) => [
      {
        id: `${Date.now()}`,
        text: clean,
        reply: replies.join(" "),
        time: new Date().toLocaleTimeString(),
      },
      ...prev.slice(0, 14),
    ]);
  };

  // Push-to-talk single command
  const handlePushToTalk = () => {
    const SpeechRecognition =
      typeof window !== "undefined"
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;
    if (!SpeechRecognition) {
      toast.error("Browser SpeechRecognition is unavailable here. Use Chrome/Edge or type a command below!");
      return;
    }

    const rec = new SpeechRecognition();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.onstart = () => setPushListening(true);
    rec.onresult = (e: any) => {
      const transcript = e.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        runAlexaPhrase(transcript);
      }
    };
    rec.onerror = () => setPushListening(false);
    rec.onend = () => setPushListening(false);
    rec.start();
  };

  // Continuous "Alexa ..." wake-word listener
  useEffect(() => {
    wakeActiveRef.current = wakeWordActive;
    if (!wakeWordActive) {
      if (wakeRecRef.current) {
        try {
          wakeRecRef.current.stop();
        } catch {
          // ignore
        }
        wakeRecRef.current = null;
      }
      return;
    }

    const SpeechRecognition =
      typeof window !== "undefined"
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;

    if (!SpeechRecognition) {
      toast.error("Continuous voice wake-word requires Chrome or Edge.");
      setWakeWordActive(false);
      return;
    }

    const startWakeListener = () => {
      if (!wakeActiveRef.current) return;
      const rec = new SpeechRecognition();
      rec.lang = "en-US";
      rec.continuous = true;
      rec.interimResults = false;

      rec.onresult = (event: any) => {
        const last = event.results[event.results.length - 1];
        const transcript: string = last?.[0]?.transcript || "";
        if (/\balexa\b/i.test(transcript)) {
          runAlexaPhrase(transcript);
        }
      };

      rec.onend = () => {
        if (wakeActiveRef.current) {
          setTimeout(startWakeListener, 350);
        }
      };

      rec.onerror = (e: any) => {
        if (e.error === "not-allowed") {
          toast.error("Microphone access blocked.");
          setWakeWordActive(false);
        }
      };

      wakeRecRef.current = rec;
      try {
        rec.start();
      } catch {
        // ignore
      }
    };

    startWakeListener();
    toast.success('Alexa Wake Mode active! Say "Alexa, pause timer and play music" anytime.');

    return () => {
      wakeActiveRef.current = false;
      if (wakeRecRef.current) {
        try {
          wakeRecRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, [wakeWordActive]);

  const origin = typeof window !== "undefined" ? window.location.origin : "https://focusdesk.app";
  const linkCode = statusData?.alexa?.linkCode || "";
  const webhookUrl = linkCode
    ? `${origin}/api/alexa/webhook?key=${linkCode}`
    : `${origin}/api/alexa/webhook?key=YOUR_ALEXA_KEY`;

  const handleTestWebhook = async () => {
    if (!linkCode) {
      toast.error("Sign in first to test your personal Alexa webhook.");
      return;
    }
    try {
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version: "1.0",
          request: {
            type: "IntentRequest",
            intent: { name: "PauseTimerIntent" },
          },
        }),
      });
      const data = await res.json();
      toast.success(
        `Webhook OK: "${data?.response?.outputSpeech?.text}" (Syncing to active tab...)`
      );
    } catch {
      toast.error("Failed to test Alexa webhook");
    }
  };

  const handleDownloadModel = () => {
    const model = JSON.stringify(buildAlexaInteractionModelJson(), null, 2);
    const blob = new Blob([model], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "focusdesk-alexa-skill-model.json";
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Downloaded Alexa Skill Interaction Model JSON!");
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-24 animate-fade-in text-white">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-400 mb-1">
            <Radio className="w-3.5 h-3.5" />
            <span>Hands-Free Voice &amp; Smart Skill</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
            Alexa Timer &amp; Music Control
          </h1>
          <p className="text-xs text-neutral-400">
            Say &ldquo;Alexa, pause timer&rdquo;, &ldquo;Alexa, play music&rdquo;, or connect your Echo device to control FocusDesk hands-free.
          </p>
        </div>

        <Link
          href="/music"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-semibold text-white w-fit"
        >
          <Music className="w-3.5 h-3.5 text-emerald-400" />
          <span>Spotify Account</span>
        </Link>
      </div>

      {/* Live Workspace Status Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-4 rounded-2xl bg-neutral-950/70 border border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-center">
              <Timer className="w-4 h-4 text-white" />
            </div>
            <div>
              <span className="text-[10px] uppercase text-neutral-500 font-bold block">
                Focus Timer ({mode})
              </span>
              <span className="text-xs font-bold text-white">
                {timerRunning ? "Running" : "Paused / Ready"}
              </span>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
              timerRunning
                ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                : "bg-neutral-900 text-neutral-400 border border-neutral-800"
            }`}
          >
            {timerRunning ? "Active" : "Paused"}
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-neutral-950/70 border border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-center shrink-0">
              <Music className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase text-neutral-500 font-bold block">
                Audio Playback
              </span>
              <span className="text-xs font-bold text-white truncate block">
                {currentTrack ? currentTrack.title : "No track selected yet"}
              </span>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
              musicPlaying
                ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                : "bg-neutral-900 text-neutral-400 border border-neutral-800"
            }`}
          >
            {musicPlaying ? "Playing" : "Paused"}
          </span>
        </div>
      </div>

      {/* Browser Alexa Voice Console */}
      <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-sky-950/30 via-neutral-950 to-neutral-950 border border-sky-500/30 space-y-5 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-sky-400" />
              <span>In-Browser Alexa Voice Assistant</span>
            </h2>
            <p className="text-xs text-neutral-400">
              Speak directly into your mic or enable Wake Mode to listen for &ldquo;Alexa ...&rdquo; while studying.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePushToTalk}
              className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all ${
                pushListening
                  ? "bg-sky-400 text-black animate-pulse"
                  : "bg-white hover:bg-neutral-200 text-black"
              }`}
            >
              {pushListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>{pushListening ? "Listening..." : "Speak Command"}</span>
            </button>

            <button
              type="button"
              onClick={() => setWakeWordActive((w) => !w)}
              className={`px-4 py-2.5 rounded-xl font-bold text-xs border flex items-center gap-2 transition-all ${
                wakeWordActive
                  ? "bg-sky-500/20 border-sky-400 text-sky-200"
                  : "bg-neutral-900 border-neutral-800 text-neutral-300 hover:text-white"
              }`}
            >
              <Radio className={`w-4 h-4 ${wakeWordActive ? "animate-ping" : ""}`} />
              <span>{wakeWordActive ? "Wake Mode: ON" : "Enable Wake Word"}</span>
            </button>
          </div>
        </div>

        {/* Text Command Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (commandInput.trim()) {
              runAlexaPhrase(commandInput);
              setCommandInput("");
            }
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={commandInput}
            onChange={(e) => setCommandInput(e.target.value)}
            placeholder='Type or speak: "Alexa, pause timer and play music"'
            className="flex-1 px-4 py-2.5 rounded-xl bg-neutral-900/90 border border-neutral-800 focus:border-sky-400 text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!commandInput.trim()}
            className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-black font-bold text-xs flex items-center gap-1.5 disabled:opacity-40"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Run</span>
          </button>
        </form>

        {/* Quick 1-Tap Command Chips */}
        <div className="space-y-2">
          <span className="text-[10px] uppercase font-bold text-neutral-500 tracking-wider">
            Quick Alexa Commands
          </span>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_COMMANDS.map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => runAlexaPhrase(cmd)}
                className="px-3 py-1.5 rounded-xl bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-800 text-[11px] font-medium text-neutral-200 transition-colors"
              >
                &ldquo;{cmd}&rdquo;
              </button>
            ))}
          </div>
        </div>

        {lastHeard && (
          <div className="text-xs text-sky-300 flex items-center gap-2 pt-1">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>
              Last command: <strong className="text-white">&ldquo;{lastHeard}&rdquo;</strong>
            </span>
          </div>
        )}
      </div>

      {/* Command Log */}
      {commandLog.length > 0 && (
        <div className="p-5 rounded-3xl bg-neutral-950/70 border border-neutral-800 space-y-3">
          <h3 className="text-sm font-bold">Recent Alexa Actions</h3>
          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {commandLog.map((item) => (
              <div
                key={item.id}
                className="p-2.5 rounded-xl bg-neutral-900/60 border border-neutral-800 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <span className="text-neutral-300 font-medium block truncate">
                    &ldquo;{item.text}&rdquo;
                  </span>
                  <span className="text-[11px] text-sky-300">{item.reply}</span>
                </div>
                <span className="text-[10px] font-mono text-neutral-500 shrink-0">
                  {item.time}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Physical Amazon Echo / Alexa Skill Setup Card */}
      <div className="p-5 sm:p-6 rounded-3xl bg-neutral-950/80 border border-neutral-800 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800 pb-4">
          <div>
            <h3 className="text-base font-bold">Connect Physical Amazon Echo / Alexa App</h3>
            <p className="text-xs text-neutral-400">
              Use the FocusDesk Alexa Skill HTTPS Endpoint + Interaction Model in Amazon Alexa Developer Console.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadModel}
              className="px-3 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-semibold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Skill Model JSON</span>
            </button>
            <button
              type="button"
              onClick={handleTestWebhook}
              className="px-3 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-bold flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-black" />
              <span>Test Webhook</span>
            </button>
          </div>
        </div>

        {session?.user ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl bg-neutral-900/70 border border-neutral-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-bold text-neutral-500 block">
                  Your Alexa Link Key
                </span>
                <span className="font-mono font-bold text-sm text-sky-300 truncate block">
                  {linkCode || "Generating..."}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    if (!linkCode) return;
                    await navigator.clipboard.writeText(linkCode);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2000);
                    toast.success("Alexa link key copied!");
                  }}
                  className="p-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white"
                  title="Copy link key"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => regenMutation.mutate()}
                  disabled={regenMutation.isPending}
                  className="p-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300"
                  title="Regenerate key"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${regenMutation.isPending ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-neutral-900/70 border border-neutral-800 flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <span className="text-[10px] uppercase font-bold text-neutral-500 block">
                  HTTPS Skill Webhook Endpoint
                </span>
                <span className="font-mono text-xs text-neutral-300 truncate block">
                  {webhookUrl}
                </span>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(webhookUrl);
                  setCopiedWebhook(true);
                  setTimeout(() => setCopiedWebhook(false), 2000);
                  toast.success("Webhook URL copied!");
                }}
                className="px-3 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black font-bold text-xs shrink-0"
              >
                {copiedWebhook ? "Copied" : "Copy URL"}
              </button>
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-2xl bg-neutral-900/60 border border-neutral-800 flex items-center justify-between gap-3 text-xs">
            <span className="text-neutral-300">
              Sign in to generate your personal Amazon Alexa Skill link key and webhook URL.
            </span>
            <Link
              href="/login?callbackUrl=/alexa"
              className="px-4 py-2 rounded-xl bg-white text-black font-bold shrink-0"
            >
              Sign In
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
