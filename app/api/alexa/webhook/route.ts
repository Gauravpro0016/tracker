import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import RemoteCommand, { RemoteCommandType } from "@/models/RemoteCommand";
import { getValidSpotifyAccessToken } from "@/lib/integrations";

export const dynamic = "force-dynamic";

function alexaResponse(text: string, shouldEndSession = false) {
  return NextResponse.json({
    version: "1.0",
    response: {
      outputSpeech: {
        type: "PlainText",
        text,
      },
      shouldEndSession,
    },
  });
}

/**
 * Amazon Alexa Custom Skill HTTPS Endpoint.
 * Identifies the FocusDesk user via:
 * 1) ?key=FD-ALX-XXXX query parameter or x-focusdesk-alexa-key header
 * 2) Alexa Account Linking accessToken (if set to the linkCode)
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body) {
      return alexaResponse("Invalid Alexa request payload.", true);
    }

    const { searchParams } = new URL(req.url);
    const keyFromQuery = searchParams.get("key") || "";
    const keyFromHeader = req.headers.get("x-focusdesk-alexa-key") || "";
    const accessToken =
      body?.context?.System?.user?.accessToken ||
      body?.session?.user?.accessToken ||
      "";

    const linkCode = (keyFromQuery || keyFromHeader || accessToken).trim().toUpperCase();

    const requestType = body?.request?.type;

    if (requestType === "SessionEndedRequest") {
      return NextResponse.json({ version: "1.0" });
    }

    if (!linkCode) {
      return alexaResponse(
        "Please link your FocusDesk Alexa key in the Alexa page of your FocusDesk dashboard.",
        true
      );
    }

    await connectToDatabase();
    const user = await User.findOne({ "integrations.alexa.linkCode": linkCode });
    if (!user) {
      return alexaResponse(
        "Your FocusDesk Alexa key was not recognized. Please copy your current key from FocusDesk.",
        true
      );
    }

    if (requestType === "LaunchRequest") {
      return alexaResponse(
        "FocusDesk is connected. You can say pause timer, resume timer, play music, or pause music."
      );
    }

    if (requestType === "IntentRequest") {
      const intentName: string = body?.request?.intent?.name || "";
      const slots = body?.request?.intent?.slots || {};

      let command: RemoteCommandType | null = null;
      const payload: Record<string, any> = {};
      let speechText = "Done.";

      switch (intentName) {
        case "PauseTimerIntent":
        case "AMAZON.PauseIntent":
          command = "pause_timer";
          speechText = "Okay, I paused your FocusDesk timer.";
          break;

        case "ResumeTimerIntent":
        case "AMAZON.ResumeIntent":
          command = "resume_timer";
          speechText = "Resuming your FocusDesk study timer.";
          break;

        case "StartTimerIntent": {
          command = "start_timer";
          const minsRaw = slots?.duration?.value;
          const mins = minsRaw ? parseInt(minsRaw, 10) : undefined;
          if (mins && !Number.isNaN(mins) && mins > 0) {
            payload.durationMinutes = mins;
            speechText = `Starting a ${mins} minute timer on FocusDesk.`;
          } else {
            speechText = "Starting your FocusDesk study timer.";
          }
          break;
        }

        case "ResetTimerIntent":
          command = "reset_timer";
          speechText = "Your FocusDesk timer has been reset.";
          break;

        case "PlayMusicIntent": {
          command = "play_music";
          const rawQuery = slots?.query?.value?.trim() || "";
          const serviceRaw = slots?.service?.value?.toLowerCase() || "";
          const combined = `${serviceRaw} ${rawQuery}`.toLowerCase();
          const service = combined.includes("spotify") ? "spotify" : "any";

          const query = rawQuery
            .replace(/\b(on\s+)?spotify(\s+music)?\b/gi, "")
            .trim();

          if (query) payload.query = query;
          payload.service = service;

          // If Spotify Connect is available, also resume Spotify device
          if (user.integrations?.spotify?.connected) {
            const sp = await getValidSpotifyAccessToken(user._id.toString()).catch(() => null);
            if (sp?.accessToken) {
              await fetch("https://api.spotify.com/v1/me/player/play", {
                method: "PUT",
                headers: { Authorization: `Bearer ${sp.accessToken}` },
              }).catch(() => {});
            }
          }

          speechText = query
            ? `Playing ${query} on FocusDesk.`
            : "Playing your FocusDesk study music.";
          break;
        }

        case "PauseMusicIntent":
        case "AMAZON.StopIntent":
        case "AMAZON.CancelIntent":
          command = "pause_music";
          if (user.integrations?.spotify?.connected) {
            const sp = await getValidSpotifyAccessToken(user._id.toString()).catch(() => null);
            if (sp?.accessToken) {
              await fetch("https://api.spotify.com/v1/me/player/pause", {
                method: "PUT",
                headers: { Authorization: `Bearer ${sp.accessToken}` },
              }).catch(() => {});
            }
          }
          speechText = "Music paused.";
          break;

        case "NextTrackIntent":
        case "AMAZON.NextIntent":
          command = "next_track";
          speechText = "Skipping to the next track.";
          break;

        case "AMAZON.PreviousIntent":
          command = "prev_track";
          speechText = "Going back to the previous track.";
          break;

        case "AMAZON.HelpIntent":
          return alexaResponse(
            "You can tell FocusDesk to pause timer, resume timer, start a 25 minute timer, play music, or pause music."
          );

        default:
          return alexaResponse(
            "Try saying pause timer, start timer, or play music."
          );
      }

      if (command) {
        await RemoteCommand.create({
          userId: user._id,
          command,
          payload,
          status: "pending",
          source: "alexa_skill",
        });

        await User.findByIdAndUpdate(user._id, {
          $set: { "integrations.alexa.lastCommandAt": new Date() },
        });
      }

      return alexaResponse(speechText);
    }

    return alexaResponse("Ready for your next FocusDesk command.");
  } catch (err) {
    console.error("POST /api/alexa/webhook error:", err);
    return alexaResponse("Sorry, FocusDesk encountered an error processing that command.", true);
  }
}
