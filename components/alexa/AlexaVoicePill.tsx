"use client";

import React, { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Mic, MicOff } from "lucide-react";
import { toast } from "sonner";

export default function AlexaVoicePill() {
  const router = useRouter();
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  const handleToggleListen = () => {
    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    const SpeechRecognition =
      typeof window !== "undefined"
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;

    if (!SpeechRecognition) {
      toast.info("Opening Alexa Control Center (voice recognition unsupported in this browser)");
      router.push("/alexa");
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = "en-US";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setListening(true);
        toast.info('Listening... Say "Alexa, pause timer" or "Play music"');
      };

      recognition.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript || "";
        if (transcript) {
          window.dispatchEvent(
            new CustomEvent("focusdesk:alexa-command", {
              detail: { transcript },
            })
          );
        }
      };

      recognition.onerror = (e: any) => {
        if (e.error === "not-allowed") {
          toast.error("Microphone permission blocked.");
        }
        setListening(false);
      };

      recognition.onend = () => {
        setListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setListening(false);
      router.push("/alexa");
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggleListen}
      onContextMenu={(e) => {
        e.preventDefault();
        router.push("/alexa");
      }}
      className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-all shrink-0 ${
        listening
          ? "bg-sky-500 text-black border-sky-400 animate-pulse shadow-lg shadow-sky-500/30"
          : "border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/20 text-sky-300"
      }`}
      title='Speak an Alexa command ("Alexa, pause timer and play music") • Right-click for Alexa settings'
    >
      {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
      <span className="hidden md:inline">{listening ? "Listening..." : "Alexa"}</span>
    </button>
  );
}
