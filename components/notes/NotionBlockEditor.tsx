"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Search,
  Pin,
  Trash2,
  Download,
  Copy,
  Layers,
  Heading1,
  Heading2,
  CheckSquare,
  List,
  Lightbulb,
  Code2,
  Quote,
  Minus,
  Type,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  FileText,
  Check,
  Sparkles,
  CopyPlus,
} from "lucide-react";
import {
  NoteBlock,
  NoteBlockType,
  StudyNoteData,
  NOTE_TEMPLATES,
  makeBlockId,
  blocksToMarkdown,
  extractFlashcardsFromBlocks,
  getNoteStats,
} from "@/lib/study-notes";
import { toast } from "sonner";

const EMOJI_CHOICES = ["📝", "📘", "📐", "💻", "🧪", "🎯", "⚡", "🧠"];

const SLASH_OPTIONS: Array<{
  type: NoteBlockType;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { type: "p", label: "Text", desc: "Plain paragraph", icon: Type },
  { type: "h1", label: "Heading 1", desc: "Large section title", icon: Heading1 },
  { type: "h2", label: "Heading 2", desc: "Sub-section header", icon: Heading2 },
  { type: "todo", label: "To-do List", desc: "Trackable checkbox", icon: CheckSquare },
  { type: "bullet", label: "Bullet List", desc: "Simple bullet point", icon: List },
  { type: "toggle", label: "Toggle Q&A", desc: "Collapsible answer block", icon: ChevronRight },
  { type: "callout", label: "Callout", desc: "Highlight key insight", icon: Lightbulb },
  { type: "code", label: "Code / Formula", desc: "Monospace snippet", icon: Code2 },
  { type: "quote", label: "Quote", desc: "Summary or citation", icon: Quote },
  { type: "divider", label: "Divider", desc: "Clean horizontal rule", icon: Minus },
];

interface NotionBlockEditorProps {
  notes: StudyNoteData[];
  selectedId: string | null;
  saving: boolean;
  onSelectNote: (id: string) => void;
  onCreateNote: (templateId?: string) => void;
  onDuplicateNote?: (note: StudyNoteData) => void;
  onUpdateNote: (id: string, updates: Partial<StudyNoteData>) => void;
  onDeleteNote: (id: string) => void;
  onGenerateFlashcards: (
    cards: Array<{ deck: string; front: string; back: string }>
  ) => void;
}

export default function NotionBlockEditor({
  notes,
  selectedId,
  saving,
  onSelectNote,
  onCreateNote,
  onDuplicateNote,
  onUpdateNote,
  onDeleteNote,
  onGenerateFlashcards,
}: NotionBlockEditorProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("All");
  const [emojiMenuOpen, setEmojiMenuOpen] = useState(false);
  const [slashBlockId, setSlashBlockId] = useState<string | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [mobilePagesOpen, setMobilePagesOpen] = useState(false);

  const blockRefs = useRef<Record<string, HTMLInputElement | HTMLTextAreaElement | null>>({});

  const activeNote = notes.find((n) => n._id === selectedId) || notes[0] || null;

  const subjects = useMemo(() => {
    const s = new Set<string>(notes.map((n) => n.subject || "General"));
    return ["All", ...Array.from(s)];
  }, [notes]);

  const filteredNotes = notes.filter((n) => {
    if (subjectFilter !== "All" && (n.subject || "General") !== subjectFilter) {
      return false;
    }
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      n.title.toLowerCase().includes(q) ||
      n.subject.toLowerCase().includes(q) ||
      n.blocks.some(
        (b) =>
          b.content.toLowerCase().includes(q) ||
          (b.details || "").toLowerCase().includes(q)
      )
    );
  });

  const stats = useMemo(
    () => (activeNote ? getNoteStats(activeNote.blocks) : null),
    [activeNote]
  );

  useEffect(() => {
    setSlashBlockId(null);
    setEmojiMenuOpen(false);
  }, [activeNote?._id]);

  const focusBlock = (id: string) => {
    setTimeout(() => {
      const el = blockRefs.current[id];
      if (el) el.focus();
    }, 15);
  };

  const updateBlocks = (nextBlocks: NoteBlock[]) => {
    if (!activeNote) return;
    onUpdateNote(activeNote._id, { blocks: nextBlocks });
  };

  const handleBlockChange = (blockId: string, content: string) => {
    if (!activeNote) return;
    if (content === "/") {
      setSlashBlockId(blockId);
      setSlashIndex(0);
    } else if (slashBlockId === blockId && !content.startsWith("/")) {
      setSlashBlockId(null);
    }
    const next = activeNote.blocks.map((b) =>
      b.id === blockId ? { ...b, content } : b
    );
    updateBlocks(next);
  };

  const applyBlockType = (blockId: string, nextType: NoteBlockType) => {
    if (!activeNote) return;
    const idx = activeNote.blocks.findIndex((b) => b.id === blockId);
    if (idx === -1) return;

    const current = activeNote.blocks[idx];
    const cleanContent = current.content.startsWith("/") ? "" : current.content;

    const nextBlocks = [...activeNote.blocks];
    nextBlocks[idx] = {
      ...current,
      type: nextType,
      content: nextType === "divider" ? "" : cleanContent,
      checked: nextType === "todo" || nextType === "toggle" ? Boolean(current.checked) : undefined,
      details: nextType === "toggle" ? current.details || "" : current.details,
    };

    if (nextType === "divider" && idx === nextBlocks.length - 1) {
      const afterId = makeBlockId();
      nextBlocks.push({ id: afterId, type: "p", content: "" });
      updateBlocks(nextBlocks);
      setSlashBlockId(null);
      focusBlock(afterId);
      return;
    }

    updateBlocks(nextBlocks);
    setSlashBlockId(null);
    focusBlock(blockId);
  };

  const insertBlockAfter = (afterId: string, type: NoteBlockType = "p") => {
    if (!activeNote) return;
    const idx = activeNote.blocks.findIndex((b) => b.id === afterId);
    const newId = makeBlockId();
    const newBlock: NoteBlock = {
      id: newId,
      type,
      content: "",
      ...(type === "todo" ? { checked: false } : {}),
      ...(type === "toggle" ? { checked: true, details: "" } : {}),
    };
    const nextBlocks = [...activeNote.blocks];
    nextBlocks.splice(idx + 1, 0, newBlock);
    updateBlocks(nextBlocks);
    focusBlock(newId);
  };

  const removeBlock = (blockId: string) => {
    if (!activeNote || activeNote.blocks.length <= 1) return;
    const idx = activeNote.blocks.findIndex((b) => b.id === blockId);
    const prevBlock = activeNote.blocks[idx - 1];
    const nextBlocks = activeNote.blocks.filter((b) => b.id !== blockId);
    updateBlocks(nextBlocks);
    if (prevBlock) focusBlock(prevBlock.id);
  };

  const moveBlock = (blockId: string, dir: -1 | 1) => {
    if (!activeNote) return;
    const idx = activeNote.blocks.findIndex((b) => b.id === blockId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= activeNote.blocks.length) return;
    const next = [...activeNote.blocks];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    updateBlocks(next);
  };

  const handleBlockKeyDown = (e: React.KeyboardEvent, block: NoteBlock) => {
    if (slashBlockId === block.id) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSlashIndex((i) => (i + 1) % SLASH_OPTIONS.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSlashIndex((i) => (i - 1 + SLASH_OPTIONS.length) % SLASH_OPTIONS.length);
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        applyBlockType(block.id, SLASH_OPTIONS[slashIndex].type);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setSlashBlockId(null);
        return;
      }
    }

    if (e.key === "Enter" && !e.shiftKey && block.type !== "code") {
      e.preventDefault();
      if ((block.type === "todo" || block.type === "bullet") && !block.content.trim()) {
        applyBlockType(block.id, "p");
        return;
      }
      const nextType =
        block.type === "todo" || block.type === "bullet" ? block.type : "p";
      insertBlockAfter(block.id, nextType);
    } else if (e.key === "Backspace" && block.content === "") {
      if (block.type !== "p") {
        e.preventDefault();
        applyBlockType(block.id, "p");
      } else if (activeNote && activeNote.blocks.length > 1) {
        e.preventDefault();
        removeBlock(block.id);
      }
    }
  };

  const handleCopyMarkdown = async () => {
    if (!activeNote) return;
    await navigator.clipboard.writeText(blocksToMarkdown(activeNote));
    toast.success("Copied note as Markdown");
  };

  const handleExportMarkdown = () => {
    if (!activeNote) return;
    const md = blocksToMarkdown(activeNote);
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(activeNote.title || "study-note")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")}.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Exported note as Markdown (.md)");
  };

  const handleTurnIntoCards = () => {
    if (!activeNote) return;
    const extracted = extractFlashcardsFromBlocks(
      activeNote.blocks,
      activeNote.subject || activeNote.title
    );
    if (extracted.length === 0) {
      toast.info(
        'Tip: Add Toggle Q&A blocks, "Term: Definition" bullets, or Heading + summary blocks to extract flashcards!'
      );
      return;
    }
    onGenerateFlashcards(extracted);
  };

  const handleAskAICoach = async () => {
    if (!activeNote) return;
    const md = blocksToMarkdown(activeNote);
    try {
      await navigator.clipboard.writeText(
        `Please summarize, quiz me on, and point out any gaps in these study notes:\n\n${md}`
      );
      toast.success("Study note copied for AI Coach! Paste it into the chat.");
    } catch {
      // navigate anyway
    }
    router.push("/ai");
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[68vh] min-w-0">
      {/* Left Document Sidebar */}
      <aside className="lg:col-span-4 xl:col-span-3 min-w-0 rounded-2xl bg-[#0a0a0d] border border-white/[0.08] p-3.5 flex flex-col gap-3 h-fit lg:sticky lg:top-20">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobilePagesOpen((o) => !o)}
            className="lg:hidden py-2 px-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs font-medium text-neutral-200 flex items-center gap-1 shrink-0"
            title="Toggle pages list"
          >
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${mobilePagesOpen ? "rotate-180" : ""}`}
            />
            <span>Pages ({notes.length})</span>
          </button>

          <button
            type="button"
            onClick={() => onCreateNote("blank")}
            className="flex-1 py-2 px-3 rounded-xl bg-white hover:bg-neutral-200 text-black font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Page</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setTemplatesOpen((o) => !o)}
              className="py-2 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-medium text-neutral-300 transition-colors"
              title="Student Note Templates"
            >
              Templates
            </button>

            {templatesOpen && (
              <div className="absolute right-0 mt-2 w-64 p-2 rounded-2xl bg-[#0e0e12] border border-white/[0.12] shadow-2xl z-30 space-y-1">
                {NOTE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setTemplatesOpen(false);
                      onCreateNote(tpl.id);
                    }}
                    className="w-full p-2 rounded-xl hover:bg-white/[0.06] text-left flex items-start gap-2.5 transition-colors"
                  >
                    <span className="text-base leading-none mt-0.5">{tpl.icon}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white">{tpl.name}</p>
                      <p className="text-[11px] text-neutral-500 truncate">
                        {tpl.description}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Collapsible sidebar body on mobile, always open on desktop */}
        <div className={`${mobilePagesOpen ? "flex" : "hidden lg:flex"} flex-col gap-3`}>
        {/* Search Pages */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes or content..."
            className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-black/50 border border-white/[0.07] text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-white/25"
          />
        </div>

        {/* Subject Filter Pills */}
        {subjects.length > 2 && (
          <div className="flex flex-wrap gap-1">
            {subjects.map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => setSubjectFilter(sub)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors ${
                  subjectFilter === sub
                    ? "bg-white text-black"
                    : "bg-white/[0.04] text-neutral-400 hover:text-white"
                }`}
              >
                {sub}
              </button>
            ))}
          </div>
        )}

        {/* Notes List */}
        <div className="space-y-1 max-h-60 lg:max-h-[48vh] overflow-y-auto pr-0.5">
          {filteredNotes.length === 0 ? (
            <p className="text-xs text-neutral-500 text-center py-6">
              No notes match your search
            </p>
          ) : (
            filteredNotes.map((n) => {
              const selected = activeNote?._id === n._id;
              return (
                <button
                  key={n._id}
                  type="button"
                  onClick={() => {
                    onSelectNote(n._id);
                    setMobilePagesOpen(false);
                  }}
                  className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center justify-between gap-2 transition-colors ${
                    selected
                      ? "bg-white/[0.09] text-white border border-white/[0.1]"
                      : "text-neutral-400 hover:text-white hover:bg-white/[0.04] border border-transparent"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm shrink-0">{n.icon || "📝"}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">
                        {n.title || "Untitled Note"}
                      </p>
                      <p className="text-[10px] text-neutral-500 truncate">
                        {n.subject || "General"}
                      </p>
                    </div>
                  </div>
                  {n.pinned && <Pin className="w-3 h-3 text-amber-400 shrink-0" />}
                </button>
              );
            })
          )}
        </div>
        </div>
      </aside>

      {/* Main Notion-style Block Canvas */}
      <section className="lg:col-span-8 xl:col-span-9 min-w-0 rounded-2xl bg-[#0a0a0d] border border-white/[0.08] p-4 sm:p-6 md:p-8 flex flex-col justify-between min-h-[62vh]">
        {activeNote ? (
          <div className="space-y-6">
            {/* Top Utility Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-white/[0.06]">
              <div className="flex items-center gap-2.5 flex-wrap">
                <input
                  type="text"
                  value={activeNote.subject}
                  onChange={(e) =>
                    onUpdateNote(activeNote._id, { subject: e.target.value })
                  }
                  placeholder="Subject"
                  className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.08] text-[11px] font-medium text-neutral-300 w-28 focus:outline-none focus:border-white/25"
                />
                <span className="text-[11px] text-neutral-500 flex items-center gap-1">
                  {saving ? (
                    "Saving..."
                  ) : (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      Saved
                    </>
                  )}
                </span>
                {stats && (
                  <span className="text-[11px] text-neutral-500 hidden sm:inline">
                    • {stats.words} words • ~{stats.readMinutes}m read
                    {stats.todosTotal > 0 &&
                      ` • ${stats.todosDone}/${stats.todosTotal} tasks`}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleTurnIntoCards}
                  className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-medium text-neutral-200 flex items-center gap-1.5 transition-colors"
                  title="Extract Toggle Q&A and Term: Definition blocks into Flashcards"
                >
                  <Layers className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Make Flashcards</span>
                </button>

                <button
                  type="button"
                  onClick={handleAskAICoach}
                  className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-medium text-neutral-200 flex items-center gap-1.5 transition-colors"
                  title="Copy note and open AI Study Coach"
                >
                  <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                  <span className="hidden sm:inline">Ask AI</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-neutral-400 hover:text-white transition-colors"
                  title="Copy Markdown"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-neutral-400 hover:text-white transition-colors"
                  title="Download Markdown (.md)"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>

                {onDuplicateNote && (
                  <button
                    type="button"
                    onClick={() => onDuplicateNote(activeNote)}
                    className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-neutral-400 hover:text-white transition-colors"
                    title="Duplicate page"
                  >
                    <CopyPlus className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    onUpdateNote(activeNote._id, { pinned: !activeNote.pinned })
                  }
                  className={`p-1.5 rounded-lg border transition-colors ${
                    activeNote.pinned
                      ? "bg-amber-400/15 border-amber-400/35 text-amber-300"
                      : "bg-white/[0.04] border-white/[0.08] text-neutral-400 hover:text-white"
                  }`}
                  title={activeNote.pinned ? "Unpin note" : "Pin note"}
                >
                  <Pin className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteNote(activeNote._id)}
                  className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-rose-500/15 border border-white/[0.08] hover:border-rose-500/35 text-neutral-400 hover:text-rose-400 transition-colors"
                  title="Delete note"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Checklist Progress Bar when note has todos */}
            {stats && stats.todosTotal > 0 && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-neutral-400">
                  <span>Checklist Progress</span>
                  <span className="font-mono">
                    {Math.round((stats.todosDone / stats.todosTotal) * 100)}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-300"
                    style={{
                      width: `${Math.round((stats.todosDone / stats.todosTotal) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Page Icon & Title */}
            <div className="flex items-center gap-3 relative">
              <button
                type="button"
                onClick={() => setEmojiMenuOpen((o) => !o)}
                className="w-11 h-11 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] flex items-center justify-center text-2xl shrink-0 transition-colors"
                title="Change page icon"
              >
                {activeNote.icon || "📝"}
              </button>

              {emojiMenuOpen && (
                <div className="absolute left-0 top-14 p-2 rounded-2xl bg-[#111116] border border-white/[0.12] shadow-2xl z-30 flex items-center gap-1 flex-wrap max-w-[calc(100vw-3rem)]">
                  {EMOJI_CHOICES.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        onUpdateNote(activeNote._id, { icon: em });
                        setEmojiMenuOpen(false);
                      }}
                      className="w-8 h-8 rounded-lg hover:bg-white/[0.08] flex items-center justify-center text-lg"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}

              <input
                type="text"
                value={activeNote.title}
                onChange={(e) =>
                  onUpdateNote(activeNote._id, { title: e.target.value })
                }
                placeholder="Untitled Study Page"
                className="w-full bg-transparent text-2xl sm:text-3xl font-bold tracking-tight text-white placeholder-neutral-600 focus:outline-none"
              />
            </div>

            {/* Interactive Blocks */}
            <div className="space-y-2">
              {activeNote.blocks.map((block, bIdx) => (
                <div key={block.id} className="group relative flex items-start gap-2">
                  {/* Block Reorder Controls */}
                  <div className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5 pt-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveBlock(block.id, -1)}
                      disabled={bIdx === 0}
                      className="p-0.5 rounded text-neutral-600 hover:text-white disabled:opacity-20"
                      title="Move up"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveBlock(block.id, 1)}
                      disabled={bIdx === activeNote.blocks.length - 1}
                      className="p-0.5 rounded text-neutral-600 hover:text-white disabled:opacity-20"
                      title="Move down"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Block Body */}
                  <div className="flex-1 min-w-0 relative">
                    {block.type === "divider" ? (
                      <div className="py-3 flex items-center gap-2">
                        <hr className="flex-1 border-white/[0.1]" />
                      </div>
                    ) : block.type === "toggle" ? (
                      <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-2.5 space-y-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const next = activeNote.blocks.map((b) =>
                                b.id === block.id ? { ...b, checked: !b.checked } : b
                              );
                              updateBlocks(next);
                            }}
                            className="p-1 rounded-md text-neutral-400 hover:text-white hover:bg-white/[0.06] shrink-0"
                            title={block.checked ? "Collapse answer" : "Reveal answer"}
                          >
                            <ChevronRight
                              className={`w-3.5 h-3.5 transition-transform ${
                                block.checked ? "rotate-90 text-white" : ""
                              }`}
                            />
                          </button>
                          <input
                            ref={(el) => {
                              blockRefs.current[block.id] = el;
                            }}
                            type="text"
                            value={block.content}
                            onChange={(e) => handleBlockChange(block.id, e.target.value)}
                            onKeyDown={(e) => handleBlockKeyDown(e, block)}
                            placeholder="Toggle question or heading..."
                            className="w-full bg-transparent text-sm font-medium text-white placeholder-neutral-500 focus:outline-none"
                          />
                        </div>
                        {block.checked && (
                          <textarea
                            value={block.details || ""}
                            rows={Math.max(2, (block.details || "").split("\n").length)}
                            onChange={(e) => {
                              const next = activeNote.blocks.map((b) =>
                                b.id === block.id ? { ...b, details: e.target.value } : b
                              );
                              updateBlocks(next);
                            }}
                            placeholder="Hidden answer or detailed explanation..."
                            className="w-full pl-7 bg-transparent text-xs sm:text-sm text-neutral-300 placeholder-neutral-600 focus:outline-none resize-none"
                          />
                        )}
                      </div>
                    ) : block.type === "todo" ? (
                      <div className="flex items-start gap-2.5 py-1">
                        <input
                          type="checkbox"
                          checked={Boolean(block.checked)}
                          onChange={(e) => {
                            const next = activeNote.blocks.map((b) =>
                              b.id === block.id
                                ? { ...b, checked: e.target.checked }
                                : b
                            );
                            updateBlocks(next);
                          }}
                          className="mt-1 w-4 h-4 rounded border-white/20 bg-neutral-900 accent-white cursor-pointer"
                        />
                        <input
                          ref={(el) => {
                            blockRefs.current[block.id] = el;
                          }}
                          type="text"
                          value={block.content}
                          onChange={(e) => handleBlockChange(block.id, e.target.value)}
                          onKeyDown={(e) => handleBlockKeyDown(e, block)}
                          placeholder="To-do item (type / for blocks)..."
                          className={`w-full bg-transparent text-sm focus:outline-none ${
                            block.checked
                              ? "line-through text-neutral-500"
                              : "text-neutral-200"
                          }`}
                        />
                      </div>
                    ) : block.type === "bullet" ? (
                      <div className="flex items-start gap-2.5 py-1 pl-1">
                        <span className="text-neutral-400 text-sm leading-5 select-none">•</span>
                        <input
                          ref={(el) => {
                            blockRefs.current[block.id] = el;
                          }}
                          type="text"
                          value={block.content}
                          onChange={(e) => handleBlockChange(block.id, e.target.value)}
                          onKeyDown={(e) => handleBlockKeyDown(e, block)}
                          placeholder="Bullet item (e.g. Term: Definition)..."
                          className="w-full bg-transparent text-sm text-neutral-200 placeholder-neutral-600 focus:outline-none"
                        />
                      </div>
                    ) : block.type === "callout" ? (
                      <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-400/[0.06] border border-amber-400/20">
                        <Lightbulb className="w-4 h-4 text-amber-300 mt-0.5 shrink-0" />
                        <textarea
                          ref={(el) => {
                            blockRefs.current[block.id] = el;
                          }}
                          value={block.content}
                          rows={Math.max(1, block.content.split("\n").length)}
                          onChange={(e) => handleBlockChange(block.id, e.target.value)}
                          onKeyDown={(e) => handleBlockKeyDown(e, block)}
                          placeholder="Important note or formula tip..."
                          className="w-full bg-transparent text-sm text-amber-100 placeholder-amber-200/40 focus:outline-none resize-none"
                        />
                      </div>
                    ) : block.type === "code" ? (
                      <textarea
                        ref={(el) => {
                          blockRefs.current[block.id] = el;
                        }}
                        value={block.content}
                        rows={Math.max(2, block.content.split("\n").length)}
                        onChange={(e) => handleBlockChange(block.id, e.target.value)}
                        onKeyDown={(e) => handleBlockKeyDown(e, block)}
                        placeholder="Code snippet or math formula..."
                        className="w-full p-3 rounded-xl bg-black/70 border border-white/[0.08] font-mono text-xs sm:text-sm text-emerald-300 placeholder-neutral-600 focus:outline-none focus:border-white/25 resize-y"
                      />
                    ) : block.type === "quote" ? (
                      <div className="border-l-2 border-white/30 pl-3 py-1">
                        <input
                          ref={(el) => {
                            blockRefs.current[block.id] = el;
                          }}
                          type="text"
                          value={block.content}
                          onChange={(e) => handleBlockChange(block.id, e.target.value)}
                          onKeyDown={(e) => handleBlockKeyDown(e, block)}
                          placeholder="Quote or key takeaway..."
                          className="w-full bg-transparent text-sm italic text-neutral-300 placeholder-neutral-600 focus:outline-none"
                        />
                      </div>
                    ) : (
                      <input
                        ref={(el) => {
                          blockRefs.current[block.id] = el;
                        }}
                        type="text"
                        value={block.content}
                        onChange={(e) => handleBlockChange(block.id, e.target.value)}
                        onKeyDown={(e) => handleBlockKeyDown(e, block)}
                        placeholder={
                          block.type === "h1"
                            ? "Heading 1"
                            : block.type === "h2"
                            ? "Heading 2"
                            : 'Type "/" for commands (heading, toggle Q&A, checklist, formula)...'
                        }
                        className={`w-full bg-transparent focus:outline-none placeholder-neutral-600 ${
                          block.type === "h1"
                            ? "text-xl font-bold text-white pt-2"
                            : block.type === "h2"
                            ? "text-base font-semibold text-neutral-100 pt-1.5"
                            : "text-sm text-neutral-300 py-1"
                        }`}
                      />
                    )}

                    {/* Slash Command Menu */}
                    {slashBlockId === block.id && (
                      <div className="absolute left-0 top-9 w-64 max-w-[calc(100vw-2.5rem)] p-1.5 rounded-2xl bg-[#111116] border border-white/[0.12] shadow-2xl z-40 max-h-72 overflow-y-auto">
                        <p className="px-2.5 py-1 text-[10px] uppercase tracking-wider text-neutral-500 font-semibold">
                          Turn into block
                        </p>
                        {SLASH_OPTIONS.map((opt, idx) => {
                          const Icon = opt.icon;
                          const selected = idx === slashIndex;
                          return (
                            <button
                              key={opt.type}
                              type="button"
                              onMouseEnter={() => setSlashIndex(idx)}
                              onClick={() => applyBlockType(block.id, opt.type)}
                              className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-left text-xs transition-colors ${
                                selected
                                  ? "bg-white/[0.1] text-white"
                                  : "text-neutral-400 hover:text-white"
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5 shrink-0" />
                              <div className="min-w-0">
                                <p className="font-medium leading-tight">{opt.label}</p>
                                <p className="text-[10px] text-neutral-500">{opt.desc}</p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Delete Block */}
                  {activeNote.blocks.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeBlock(block.id)}
                      className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 p-1 rounded text-neutral-500 hover:text-rose-400 transition-opacity shrink-0 mt-0.5"
                      title="Remove block"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-16 space-y-3">
            <FileText className="w-10 h-10 text-neutral-600" />
            <p className="text-sm text-neutral-400">Create your first Notion-style study page</p>
            <button
              type="button"
              onClick={() => onCreateNote("cornell")}
              className="px-4 py-2 rounded-xl bg-white text-black font-semibold text-xs"
            >
              Create Cornell Note
            </button>
          </div>
        )}

        {/* Quick Add Block Bar */}
        {activeNote && (
          <div className="pt-6 mt-6 border-t border-white/[0.06] flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-neutral-500 mr-1">Add block:</span>
            {SLASH_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const lastId = activeNote.blocks[activeNote.blocks.length - 1]?.id;
              return (
                <button
                  key={opt.type}
                  type="button"
                  onClick={() => {
                    if (lastId) insertBlockAfter(lastId, opt.type);
                    else
                      updateBlocks([
                        { id: makeBlockId(), type: opt.type, content: "" },
                      ]);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.07] text-[11px] text-neutral-300 hover:text-white flex items-center gap-1 transition-colors"
                >
                  <Icon className="w-3 h-3" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
