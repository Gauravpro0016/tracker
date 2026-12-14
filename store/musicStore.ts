import { create } from "zustand";
import { persist } from "zustand/middleware";
import { ParsedMusic, MusicPreset, parseMusicUrl } from "@/lib/music-parser";

interface MusicState {
  currentTrack: ParsedMusic | null;
  queue: ParsedMusic[];
  currentIndex: number;
  isPlaying: boolean;
  volume: number;
  customUrlInput: string;
  recentTracks: ParsedMusic[];

  // Actions
  playTrack: (track: ParsedMusic, queue?: ParsedMusic[]) => void;
  playPreset: (preset: MusicPreset) => void;
  playFromUrl: (url: string) => boolean;
  setIsPlaying: (playing: boolean) => void;
  togglePlay: () => void;
  playNext: () => void;
  playPrev: () => void;
  setVolume: (volume: number) => void;
  stopMusic: () => void;
  setCustomUrlInput: (input: string) => void;
  clearCurrentTrack: () => void;
}

export const useMusicStore = create<MusicState>()(
  persist(
    (set, get) => ({
      currentTrack: null,
      queue: [],
      currentIndex: 0,
      isPlaying: false,
      volume: 80,
      customUrlInput: "",
      recentTracks: [],

      playTrack: (track: ParsedMusic, queue?: ParsedMusic[]) => {
        const currentRecents = get().recentTracks.filter(
          (t) => t.id !== track.id || t.type !== track.type
        );
        const updatedRecents = [track, ...currentRecents].slice(0, 10);
        const nextQueue = queue && queue.length > 0 ? queue : get().queue;
        const idx = nextQueue.findIndex(
          (t) => t.id === track.id && t.type === track.type
        );

        set({
          currentTrack: track,
          queue: idx >= 0 ? nextQueue : [track, ...nextQueue.filter((t) => t.id !== track.id)].slice(0, 30),
          currentIndex: idx >= 0 ? idx : 0,
          isPlaying: true,
          customUrlInput: track.originalUrl,
          recentTracks: updatedRecents,
        });
      },

      playPreset: (preset: MusicPreset) => {
        const track: ParsedMusic = {
          type: preset.type,
          id: preset.id,
          mediaType: preset.mediaType || "playlist",
          thumbnail: preset.thumbnail,
          uri: preset.uri,
          title: preset.title,
          subtitle: preset.subtitle,
          embedUrl: preset.embedUrl,
          originalUrl: preset.originalUrl,
        };
        get().playTrack(track);
      },

      playFromUrl: (url: string) => {
        const parsed = parseMusicUrl(url);
        if (parsed) {
          get().playTrack(parsed);
          return true;
        }
        return false;
      },

      setIsPlaying: (playing: boolean) => {
        set({ isPlaying: playing });
      },

      togglePlay: () => {
        set((state) => ({ isPlaying: !state.isPlaying }));
      },

      playNext: () => {
        const { queue, currentIndex } = get();
        if (queue.length <= 1) return;
        const nextIdx = (currentIndex + 1) % queue.length;
        const nextTrack = queue[nextIdx];
        if (nextTrack) {
          set({
            currentTrack: nextTrack,
            currentIndex: nextIdx,
            isPlaying: true,
          });
        }
      },

      playPrev: () => {
        const { queue, currentIndex } = get();
        if (queue.length <= 1) return;
        const prevIdx = (currentIndex - 1 + queue.length) % queue.length;
        const prevTrack = queue[prevIdx];
        if (prevTrack) {
          set({
            currentTrack: prevTrack,
            currentIndex: prevIdx,
            isPlaying: true,
          });
        }
      },

      setVolume: (volume: number) => {
        set({ volume: Math.max(0, Math.min(100, volume)) });
      },

      stopMusic: () => {
        set({ isPlaying: false, currentTrack: null });
      },

      setCustomUrlInput: (input: string) => {
        set({ customUrlInput: input });
      },

      clearCurrentTrack: () => {
        set({ currentTrack: null, isPlaying: false });
      },
    }),
    {
      name: "focusdesk-study-music-v2",
      partialize: (state) => ({
        currentTrack: state.currentTrack,
        queue: state.queue,
        currentIndex: state.currentIndex,
        recentTracks: state.recentTracks,
        volume: state.volume,
      }),
    }
  )
);
