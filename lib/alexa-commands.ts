import { RemoteCommandType } from "@/models/RemoteCommand";
import { SPOTIFY_PRESETS, ParsedMusic } from "@/lib/music-parser";

export interface ParsedAlexaAction {
  command: RemoteCommandType;
  payload?: {
    query?: string;
    service?: "spotify" | "any";
    durationMinutes?: number;
  };
  speechReply: string;
}

/**
 * Parses natural spoken/typed Alexa phrases — including chained commands such as
 * "Alexa, pause timer and play music".
 */
export function parseAlexaTranscript(rawTranscript: string): ParsedAlexaAction[] {
  const cleaned = rawTranscript
    .toLowerCase()
    .replace(/\b(hey\s+)?alexa[,\s]*/gi, "")
    .replace(/\b(ask|tell)\s+focus\s*desk\s+(to\s+)?/gi, "")
    .trim();

  if (!cleaned) return [];

  // Split chained clauses like "pause timer and play spotify"
  const clauses = cleaned
    .split(/\s+(?:and then|then|and)\s+/i)
    .map((c) => c.trim())
    .filter(Boolean);

  const actions: ParsedAlexaAction[] = [];

  for (const clause of clauses) {
    // 1. Pause / Stop Timer
    if (/(pause|stop|hold|freeze).*(timer|pomodoro|clock|session|focus)/.test(clause)) {
      actions.push({
        command: "pause_timer",
        speechReply: "Timer paused.",
      });
      continue;
    }

    // 2. Reset Timer
    if (/(reset|clear|restart).*(timer|pomodoro|clock|session)/.test(clause)) {
      actions.push({
        command: "reset_timer",
        speechReply: "Timer reset.",
      });
      continue;
    }

    // 3. Start / Resume Timer (with optional minutes like "start a 25 minute timer")
    if (/(start|resume|continue|unpause|begin).*(timer|pomodoro|focus|session|clock)/.test(clause)) {
      const minMatch = clause.match(/(\d+)\s*(?:minute|min|minutes|mins)/i);
      const durationMinutes = minMatch ? parseInt(minMatch[1], 10) : undefined;
      const isResume = /(resume|continue|unpause)/.test(clause) && !durationMinutes;

      actions.push({
        command: isResume ? "resume_timer" : "start_timer",
        payload: durationMinutes ? { durationMinutes } : undefined,
        speechReply: durationMinutes
          ? `Starting a ${durationMinutes} minute focus timer.`
          : isResume
          ? "Resuming your focus timer."
          : "Starting your focus timer.",
      });
      continue;
    }

    // 4. Pause / Stop Music
    if (/(pause|stop|mute|quiet).*(music|song|track|spotify|audio|playlist)/.test(clause)) {
      actions.push({
        command: "pause_music",
        speechReply: "Music paused.",
      });
      continue;
    }

    // 5. Next / Previous Track
    if (/(next|skip).*(song|track|music)/.test(clause) || clause === "next") {
      actions.push({
        command: "next_track",
        speechReply: "Skipping to the next track.",
      });
      continue;
    }
    if (/(prev|previous|back).*(song|track|music)/.test(clause)) {
      actions.push({
        command: "prev_track",
        speechReply: "Playing previous track.",
      });
      continue;
    }

    // 6. Play Music (supports "play spotify", "play <query>")
    if (/(play|resume|start|put on).*(music|song|songs|track|playlist|spotify|lofi|beats|piano|jazz|rain)/.test(clause) || /^play\s+/.test(clause)) {
      const service: "spotify" | "any" = /\bspotify\b/.test(clause)
        ? "spotify"
        : "any";

      const query = clause
        .replace(/^(play|resume|start|put on)\s+/i, "")
        .replace(/\b(on\s+)?(spotify|music)\b/gi, "")
        .trim();

      actions.push({
        command: "play_music",
        payload: {
          service,
          ...(query ? { query } : {}),
        },
        speechReply: query
          ? `Playing ${query}${service !== "any" ? ` on ${service}` : ""}.`
          : service !== "any"
          ? `Playing your ${service} music.`
          : "Playing your study music.",
      });
      continue;
    }

    // Short fallbacks: "pause" or "resume"
    if (clause === "pause" || clause === "stop") {
      actions.push({ command: "pause_timer", speechReply: "Timer paused." });
    } else if (clause === "resume" || clause === "start") {
      actions.push({ command: "resume_timer", speechReply: "Resuming timer." });
    }
  }

  return actions;
}

export function pickDefaultOrMatchingTrack(
  service: "spotify" | "any" = "any",
  query?: string,
  currentTrack?: ParsedMusic | null,
  recentTracks: ParsedMusic[] = []
): ParsedMusic {
  const q = (query || "").toLowerCase().trim();
  const candidates: ParsedMusic[] = [
    ...(currentTrack ? [currentTrack] : []),
    ...recentTracks,
    ...SPOTIFY_PRESETS.map((p) => ({
      type: p.type,
      id: p.id,
      title: p.title,
      subtitle: p.subtitle,
      embedUrl: p.embedUrl,
      originalUrl: p.originalUrl,
    })),
  ];

  const byService =
    service === "any"
      ? candidates
      : candidates.filter((c) => c.type === service);

  if (q) {
    const matched = byService.find(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        (c.subtitle || "").toLowerCase().includes(q)
    );
    if (matched) return matched;
  }

  if (currentTrack && (service === "any" || currentTrack.type === service) && !q) {
    return currentTrack;
  }

  return byService[0] || candidates[0];
}

export function buildAlexaInteractionModelJson() {
  return {
    interactionModel: {
      languageModel: {
        invocationName: "focus desk",
        types: [
          {
            name: "MUSIC_SERVICE",
            values: [
              { name: { value: "spotify", synonyms: ["spotify music"] } },
            ],
          },
        ],
        intents: [
          {
            name: "PauseTimerIntent",
            samples: ["pause timer", "pause the timer", "stop timer", "pause my focus session"],
          },
          {
            name: "ResumeTimerIntent",
            samples: ["resume timer", "continue timer", "unpause timer"],
          },
          {
            name: "StartTimerIntent",
            slots: [{ name: "duration", type: "AMAZON.NUMBER" }],
            samples: [
              "start timer",
              "start focus timer",
              "start a {duration} minute timer",
            ],
          },
          {
            name: "ResetTimerIntent",
            samples: ["reset timer", "reset focus timer"],
          },
          {
            name: "PlayMusicIntent",
            slots: [
              { name: "query", type: "AMAZON.SearchQuery" },
              { name: "service", type: "MUSIC_SERVICE" },
            ],
            samples: [
              "play music",
              "play study music",
              "play music on {service}",
              "play {query}",
            ],
          },
          {
            name: "PauseMusicIntent",
            samples: ["pause music", "stop music", "pause spotify"],
          },
          { name: "NextTrackIntent", samples: ["next song", "skip track", "next track"] },
          { name: "AMAZON.PauseIntent", samples: [] },
          { name: "AMAZON.ResumeIntent", samples: [] },
          { name: "AMAZON.StopIntent", samples: [] },
          { name: "AMAZON.CancelIntent", samples: [] },
          { name: "AMAZON.HelpIntent", samples: [] },
        ],
      },
    },
  };
}
