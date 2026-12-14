"use client";

import React, { useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { useTimerStore } from "@/store/timerStore";
import { useMusicStore } from "@/store/musicStore";
import {
  parseAlexaTranscript,
  pickDefaultOrMatchingTrack,
  ParsedAlexaAction,
} from "@/lib/alexa-commands";

export function speakAlexaReply(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.05;
    u.pitch = 1.0;
    window.speechSynthesis.speak(u);
  } catch {
    // ignore speech errors
  }
}

export async function executeParsedAlexaActions(
  actions: ParsedAlexaAction[],
  options?: { speak?: boolean }
) {
  if (!actions || actions.length === 0) return [];

  const timer = useTimerStore.getState();
  const music = useMusicStore.getState();
  const replies: string[] = [];

  for (const act of actions) {
    switch (act.command) {
      case "pause_timer": {
        if (timer.isRunning) {
          timer.pause();
        }
        replies.push(act.speechReply);
        break;
      }
      case "resume_timer": {
        if (!timer.isRunning) {
          if (timer.accumulatedSeconds > 0 || timer.startTime !== null) {
            timer.resume();
          } else {
            timer.start();
          }
        }
        replies.push(act.speechReply);
        break;
      }
      case "start_timer": {
        const mins = act.payload?.durationMinutes;
        if (mins && mins > 0) {
          timer.setMode("countdown");
          timer.setTargetSeconds(mins * 60);
          timer.start();
        } else if (!timer.isRunning) {
          timer.start();
        }
        replies.push(act.speechReply);
        break;
      }
      case "reset_timer": {
        timer.reset();
        replies.push(act.speechReply);
        break;
      }
      case "pause_music": {
        music.setIsPlaying(false);
        replies.push(act.speechReply);
        break;
      }
      case "next_track": {
        music.playNext();
        replies.push(act.speechReply);
        break;
      }
      case "prev_track": {
        music.playPrev();
        replies.push(act.speechReply);
        break;
      }
      case "play_music": {
        const service = act.payload?.service === "spotify" ? "spotify" : "any";
        const query = act.payload?.query?.trim();
        let matchedTrack = null;

        // Try searching user's connected Spotify library when a query is spoken
        if (query) {
          try {
            const res = await fetch(
              `/api/integrations/spotify/library?q=${encodeURIComponent(query)}`
            );
            if (res.ok) {
              const data = await res.json();
              const first = data.tracks?.[0] || data.playlists?.[0];
              if (first) {
                matchedTrack = first;
                music.playTrack(first, data.tracks || [first]);
              }
            }
          } catch {
            // ignore if not connected
          }
        }

        if (!matchedTrack) {
          // If no query and track already exists on matching service, resume it; else load preset
          if (!query && music.currentTrack && (service === "any" || music.currentTrack.type === service)) {
            music.setIsPlaying(true);
          } else {
            const track = pickDefaultOrMatchingTrack(
              service,
              query,
              music.currentTrack,
              music.recentTracks
            );
            music.playTrack(track);
          }
        }

        replies.push(act.speechReply);
        break;
      }
    }
  }

  const combined = replies.join(" ");
  if (combined) {
    toast.success(`Alexa: ${combined}`);
    if (options?.speak !== false) {
      speakAlexaReply(combined);
    }
  }
  return replies;
}

export default function AlexaCommandListener() {
  const { data: session } = useSession();

  // Execute commands dispatched anywhere inside the browser (voice button, Alexa hub, test buttons)
  const handleBrowserCommand = useCallback((event: Event) => {
    const customEvent = event as CustomEvent<{ transcript?: string; actions?: ParsedAlexaAction[] }>;
    const detail = customEvent.detail || {};
    const actions =
      detail.actions || (detail.transcript ? parseAlexaTranscript(detail.transcript) : []);

    if (actions.length === 0) {
      toast.info('Try saying "Alexa, pause timer" or "Alexa, play music"');
      speakAlexaReply("I didn't catch that. Try saying pause timer or play music.");
      return;
    }

    executeParsedAlexaActions(actions, { speak: true });
  }, []);

  useEffect(() => {
    window.addEventListener("focusdesk:alexa-command", handleBrowserCommand);
    return () => window.removeEventListener("focusdesk:alexa-command", handleBrowserCommand);
  }, [handleBrowserCommand]);

  // Poll pending commands queued by physical Amazon Echo / Alexa Skill Webhook
  useEffect(() => {
    if (!session?.user) return;

    let active = true;
    const poll = async () => {
      try {
        const res = await fetch("/api/alexa/commands");
        if (!res.ok || !active) return;
        const data = await res.json();
        const cmds = data.commands || [];
        if (cmds.length > 0) {
          const actions: ParsedAlexaAction[] = cmds.map((c: any) => ({
            command: c.command,
            payload: c.payload || {},
            speechReply:
              c.command === "pause_timer"
                ? "Timer paused by Alexa."
                : c.command === "play_music"
                ? "Playing study music via Alexa."
                : c.command === "pause_music"
                ? "Music paused by Alexa."
                : "Alexa command executed.",
          }));
          executeParsedAlexaActions(actions, { speak: false });
        }
      } catch {
        // silent network retry
      }
    };

    const interval = setInterval(poll, 3500);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [session?.user]);

  return null;
}
