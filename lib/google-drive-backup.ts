import crypto from "crypto";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import Subject from "@/models/Subject";
import StudySession from "@/models/StudySession";
import StudyNote from "@/models/StudyNote";
import Flashcard from "@/models/Flashcard";
import Habit from "@/models/Habit";
import HabitLog from "@/models/HabitLog";
import Goal from "@/models/Goal";
import PlannerItem from "@/models/PlannerItem";
import Task from "@/models/Task";
import Exam from "@/models/Exam";
import { decryptServerSecret } from "@/lib/group-crypto";
import { stripUnsafeKeys } from "@/lib/security";
import {
  invalidateCacheKeysAsync,
  invalidateCachePrefixAsync,
} from "@/lib/server-cache";

export const GOOGLE_DRIVE_SCOPE =
  "openid email https://www.googleapis.com/auth/drive.file";

export type BackupSchedule = "manual" | "daily" | "weekly" | "monthly";

export function computeNextBackupAt(
  schedule: BackupSchedule,
  from: Date = new Date()
): Date | null {
  if (schedule === "manual") return null;
  const msBySchedule: Record<Exclude<BackupSchedule, "manual">, number> = {
    daily: 24 * 60 * 60 * 1000,
    weekly: 7 * 24 * 60 * 60 * 1000,
    monthly: 30 * 24 * 60 * 60 * 1000,
  };
  return new Date(from.getTime() + msBySchedule[schedule]);
}

export function isGoogleDriveConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export function getGoogleDriveRedirectUri(origin: string): string {
  const safeOrigin = origin.replace(/\/+$/, "");
  return `${safeOrigin}/api/backup/google/callback`;
}

export interface BackupPayload {
  format: "focusdesk-backup";
  version: 1;
  exportedAt: string;
  user: {
    name?: string;
    username?: string;
    bio?: string;
    timezone?: string;
    educationLevel?: string;
    targetExam?: string;
    dailyGoalMinutes?: number;
    theme?: Record<string, any>;
    wallpaper?: Record<string, any>;
    settings?: Record<string, any>;
  };
  data: {
    subjects: any[];
    sessions: any[];
    notes: any[];
    flashcards: any[];
    habits: any[];
    habitLogs: any[];
    goals: any[];
    plannerItems: any[];
    tasks: any[];
    exams: any[];
  };
  counts: Record<string, number>;
}

const MAX_ITEMS_PER_COLLECTION = 5000;

export async function buildUserBackupPayload(
  userId: string
): Promise<BackupPayload> {
  await connectToDatabase();
  const oid = new mongoose.Types.ObjectId(userId);

  const [
    user,
    subjects,
    sessions,
    notes,
    flashcards,
    habits,
    habitLogs,
    goals,
    plannerItems,
    tasks,
    exams,
  ] = await Promise.all([
    User.findById(oid, {
      name: 1,
      username: 1,
      bio: 1,
      timezone: 1,
      educationLevel: 1,
      targetExam: 1,
      dailyGoalMinutes: 1,
      theme: 1,
      wallpaper: 1,
      settings: 1,
    }).lean(),
    Subject.find({ userId: oid }).lean(),
    StudySession.find({ userId: oid }).sort({ startedAt: -1 }).limit(MAX_ITEMS_PER_COLLECTION).lean(),
    StudyNote.find({ userId: oid }).limit(MAX_ITEMS_PER_COLLECTION).lean(),
    Flashcard.find({ userId: oid }).limit(MAX_ITEMS_PER_COLLECTION).lean(),
    Habit.find({ userId: oid }).lean(),
    HabitLog.find({ userId: oid }).limit(MAX_ITEMS_PER_COLLECTION).lean(),
    Goal.find({ userId: oid }).lean(),
    PlannerItem.find({ userId: oid }).limit(MAX_ITEMS_PER_COLLECTION).lean(),
    Task.find({ userId: oid }).limit(MAX_ITEMS_PER_COLLECTION).lean(),
    Exam.find({ userId: oid }).lean(),
  ]);

  const subjectNameById = new Map(
    (subjects as any[]).map((s) => [s._id.toString(), s.name])
  );
  const habitNameById = new Map(
    (habits as any[]).map((h) => [h._id.toString(), h.name])
  );

  const cleanSubjects = (subjects as any[]).map((s) => ({
    name: s.name,
    color: s.color,
    icon: s.icon || "book",
  }));

  const cleanSessions = (sessions as any[]).map((s) => ({
    subjectName: s.subjectId ? subjectNameById.get(s.subjectId.toString()) || "" : "",
    task: s.task || "",
    mode: s.mode || "stopwatch",
    durationSeconds: s.durationSeconds,
    startedAt: s.startedAt,
    endedAt: s.endedAt,
    notes: s.notes || "",
  }));

  const cleanNotes = (notes as any[]).map((n) => ({
    title: n.title,
    icon: n.icon || "📝",
    subject: n.subject || "General",
    pinned: Boolean(n.pinned),
    blocks: Array.isArray(n.blocks)
      ? n.blocks.map((b: any) => ({
          id: b.id,
          type: b.type,
          content: b.content || "",
          details: b.details || "",
          checked: Boolean(b.checked),
        }))
      : [],
  }));

  const cleanFlashcards = (flashcards as any[]).map((c) => ({
    deck: c.deck || "General",
    front: c.front,
    back: c.back,
    intervalDays: c.intervalDays || 0,
    easeFactor: c.easeFactor || 2.5,
    reviews: c.reviews || 0,
    nextReviewAt: c.nextReviewAt,
  }));

  const cleanHabits = (habits as any[]).map((h) => ({
    name: h.name,
    category: h.category || "Study",
    targetDaysPerWeek: h.targetDaysPerWeek || 7,
    color: h.color || "#10b981",
  }));

  const cleanHabitLogs = (habitLogs as any[])
    .map((l) => ({
      habitName: l.habitId ? habitNameById.get(l.habitId.toString()) || "" : "",
      date: l.date,
      completed: Boolean(l.completed),
    }))
    .filter((l) => Boolean(l.habitName));

  const cleanGoals = (goals as any[]).map((g) => ({
    title: g.title,
    subjectName: g.subjectId ? subjectNameById.get(g.subjectId.toString()) || "" : "",
    type: g.type || "daily",
    targetHours: g.targetHours,
    active: g.active !== false,
  }));

  const cleanPlanner = (plannerItems as any[]).map((p) => ({
    title: p.title,
    subjectName: p.subjectId ? subjectNameById.get(p.subjectId.toString()) || "" : "",
    date: p.date,
    startTime: p.startTime,
    endTime: p.endTime,
    priority: p.priority || "medium",
    status: p.status || "pending",
    recurring: p.recurring || "none",
    notes: p.notes || "",
  }));

  const cleanTasks = (tasks as any[]).map((t) => ({
    text: t.text,
    completed: Boolean(t.completed),
    subjectName: t.subjectId ? subjectNameById.get(t.subjectId.toString()) || "" : "",
    dueDate: t.dueDate || null,
  }));

  const cleanExams = (exams as any[]).map((e) => ({
    title: e.title,
    subjectName: e.subjectId ? subjectNameById.get(e.subjectId.toString()) || "" : "",
    examDate: e.examDate,
    targetScore: e.targetScore || "",
    notes: e.notes || "",
  }));

  return {
    format: "focusdesk-backup",
    version: 1,
    exportedAt: new Date().toISOString(),
    user: user
      ? {
          name: (user as any).name,
          username: (user as any).username,
          bio: (user as any).bio,
          timezone: (user as any).timezone,
          educationLevel: (user as any).educationLevel,
          targetExam: (user as any).targetExam,
          dailyGoalMinutes: (user as any).dailyGoalMinutes,
          theme: (user as any).theme,
          wallpaper: (user as any).wallpaper,
          settings: (user as any).settings,
        }
      : {},
    data: {
      subjects: cleanSubjects,
      sessions: cleanSessions,
      notes: cleanNotes,
      flashcards: cleanFlashcards,
      habits: cleanHabits,
      habitLogs: cleanHabitLogs,
      goals: cleanGoals,
      plannerItems: cleanPlanner,
      tasks: cleanTasks,
      exams: cleanExams,
    },
    counts: {
      subjects: cleanSubjects.length,
      sessions: cleanSessions.length,
      notes: cleanNotes.length,
      flashcards: cleanFlashcards.length,
      habits: cleanHabits.length,
      habitLogs: cleanHabitLogs.length,
      goals: cleanGoals.length,
      plannerItems: cleanPlanner.length,
      tasks: cleanTasks.length,
      exams: cleanExams.length,
    },
  };
}

function asArray(val: unknown): any[] {
  return Array.isArray(val) ? val.slice(0, MAX_ITEMS_PER_COLLECTION) : [];
}

function isSafeUrlValue(raw: unknown): boolean {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("/")) return !trimmed.startsWith("//");
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("data:image/")) {
    return !lower.startsWith("data:image/svg");
  }
  if (lower.startsWith("data:audio/")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function isPlainObject(val: unknown): val is Record<string, any> {
  return Boolean(val) && typeof val === "object" && !Array.isArray(val);
}

const VALID_BLOCK_TYPES = new Set([
  "h1",
  "h2",
  "p",
  "todo",
  "bullet",
  "toggle",
  "callout",
  "code",
  "quote",
  "divider",
]);

export async function restoreUserBackupPayload(
  userId: string,
  payload: any,
  mode: "merge" | "replace" = "merge"
): Promise<{ restored: Record<string, number> }> {
  if (
    !isPlainObject(payload) ||
    payload.format !== "focusdesk-backup" ||
    !isPlainObject(payload.data)
  ) {
    throw new Error("Invalid FocusDesk backup file format.");
  }

  const d = stripUnsafeKeys(payload.data);

  // Build & sanitize all data in memory BEFORE any replace-mode deleteMany
  const subjectEntries = asArray(d.subjects)
    .map((raw) => {
      const name = typeof raw?.name === "string" ? raw.name.trim().slice(0, 80) : "";
      if (!name) return null;
      return {
        name,
        color: typeof raw.color === "string" ? raw.color.slice(0, 32) : "#ffffff",
        icon: typeof raw.icon === "string" ? raw.icon.slice(0, 32) : "book",
      };
    })
    .filter(Boolean) as Array<{ name: string; color: string; icon: string }>;

  const totalIncomingCount =
    subjectEntries.length +
    asArray(d.sessions).length +
    asArray(d.notes).length +
    asArray(d.flashcards).length +
    asArray(d.habits).length +
    asArray(d.habitLogs).length +
    asArray(d.goals).length +
    asArray(d.plannerItems).length +
    asArray(d.tasks).length +
    asArray(d.exams).length;

  if (mode === "replace" && totalIncomingCount === 0) {
    throw new Error(
      "Refusing to replace your account with an empty backup file. Choose Merge mode or upload a valid backup."
    );
  }

  await connectToDatabase();
  const oid = new mongoose.Types.ObjectId(userId);
  const userDocForCache = await User.findById(oid, { username: 1 }).lean();

  // Update only safe, sanitized profile preferences if present
  if (isPlainObject(payload.user)) {
    const cleanUser = stripUnsafeKeys(payload.user);
    const safeProfile: Record<string, any> = {};
    if (typeof cleanUser.bio === "string") safeProfile.bio = cleanUser.bio.slice(0, 500);
    if (typeof cleanUser.timezone === "string") safeProfile.timezone = cleanUser.timezone.slice(0, 64);
    if (typeof cleanUser.educationLevel === "string") safeProfile.educationLevel = cleanUser.educationLevel.slice(0, 100);
    if (typeof cleanUser.targetExam === "string") safeProfile.targetExam = cleanUser.targetExam.slice(0, 100);
    if (
      typeof cleanUser.dailyGoalMinutes === "number" &&
      Number.isFinite(cleanUser.dailyGoalMinutes) &&
      cleanUser.dailyGoalMinutes >= 10 &&
      cleanUser.dailyGoalMinutes <= 720
    ) {
      safeProfile.dailyGoalMinutes = Math.round(cleanUser.dailyGoalMinutes);
    }
    if (isPlainObject(cleanUser.wallpaper)) {
      if (cleanUser.wallpaper.url === undefined || isSafeUrlValue(cleanUser.wallpaper.url)) {
        safeProfile["wallpaper.type"] = ["color", "gradient", "preset", "image", "video", "youtube"].includes(
          cleanUser.wallpaper.type
        )
          ? cleanUser.wallpaper.type
          : "preset";
        if (typeof cleanUser.wallpaper.url === "string") {
          safeProfile["wallpaper.url"] = cleanUser.wallpaper.url.slice(0, 1000);
        }
        if (typeof cleanUser.wallpaper.overlayOpacity === "number" && Number.isFinite(cleanUser.wallpaper.overlayOpacity)) {
          safeProfile["wallpaper.overlayOpacity"] = Math.max(0, Math.min(1, cleanUser.wallpaper.overlayOpacity));
        }
        if (typeof cleanUser.wallpaper.blurAmount === "number" && Number.isFinite(cleanUser.wallpaper.blurAmount)) {
          safeProfile["wallpaper.blurAmount"] = Math.max(0, Math.min(40, cleanUser.wallpaper.blurAmount));
        }
      }
    }
    if (isPlainObject(cleanUser.settings?.sound)) {
      const snd = cleanUser.settings.sound;
      if (typeof snd.customSoundUrl === "string" && isSafeUrlValue(snd.customSoundUrl)) {
        safeProfile["settings.sound.customSoundUrl"] = snd.customSoundUrl.slice(0, 1000);
      }
    }
    if (Object.keys(safeProfile).length > 0) {
      await User.findByIdAndUpdate(oid, { $set: safeProfile });
    }
  }

  if (mode === "replace") {
    await Promise.all([
      StudySession.deleteMany({ userId: oid }),
      StudyNote.deleteMany({ userId: oid }),
      Flashcard.deleteMany({ userId: oid }),
      HabitLog.deleteMany({ userId: oid }),
      Habit.deleteMany({ userId: oid }),
      Goal.deleteMany({ userId: oid }),
      PlannerItem.deleteMany({ userId: oid }),
      Task.deleteMany({ userId: oid }),
      Exam.deleteMany({ userId: oid }),
      Subject.deleteMany({ userId: oid }),
    ]);
  }

  const restored: Record<string, number> = {};

  // 1. Subjects (upsert by name)
  const subjectMap = new Map<string, mongoose.Types.ObjectId>();
  const existingSubjects = await Subject.find({ userId: oid }).lean();
  for (const s of existingSubjects as any[]) {
    subjectMap.set(String(s.name).toLowerCase(), s._id);
  }

  let subjectsAdded = 0;
  for (const entry of subjectEntries) {
    const key = entry.name.toLowerCase();
    if (!subjectMap.has(key)) {
      const created = await Subject.create({
        userId: oid,
        name: entry.name,
        color: entry.color,
        icon: entry.icon,
      });
      subjectMap.set(key, created._id);
      subjectsAdded++;
    }
  }
  restored.subjects = subjectsAdded;

  const resolveSubjectId = (name: unknown): mongoose.Types.ObjectId | null => {
    if (typeof name !== "string" || !name.trim()) return null;
    return subjectMap.get(name.trim().toLowerCase()) || null;
  };

  // 2. Study Sessions (deduplicate by startedAt + durationSeconds in merge mode)
  const existingSessionKeys = new Set<string>();
  if (mode === "merge") {
    const curr = await StudySession.find({ userId: oid }, { startedAt: 1, durationSeconds: 1 }).lean();
    for (const s of curr as any[]) {
      existingSessionKeys.add(`${new Date(s.startedAt).toISOString()}:${s.durationSeconds}`);
    }
  }
  const sessionDocs: any[] = [];
  for (const raw of asArray(d.sessions)) {
    const startedAt = new Date(raw?.startedAt);
    const endedAt = new Date(raw?.endedAt || raw?.startedAt);
    const duration = Number(raw?.durationSeconds);
    if (Number.isNaN(startedAt.getTime()) || Number.isNaN(endedAt.getTime()) || !Number.isFinite(duration) || duration < 1) continue;
    const dedupeKey = `${startedAt.toISOString()}:${Math.round(duration)}`;
    if (existingSessionKeys.has(dedupeKey)) continue;
    existingSessionKeys.add(dedupeKey);
    sessionDocs.push({
      userId: oid,
      subjectId: resolveSubjectId(raw.subjectName),
      task: typeof raw.task === "string" ? raw.task.slice(0, 200) : "",
      mode: ["stopwatch", "countdown", "pomodoro"].includes(raw.mode) ? raw.mode : "stopwatch",
      durationSeconds: Math.round(duration),
      startedAt,
      endedAt,
      notes: typeof raw.notes === "string" ? raw.notes.slice(0, 2000) : "",
    });
  }
  if (sessionDocs.length > 0) await StudySession.insertMany(sessionDocs);
  restored.sessions = sessionDocs.length;

  // 3. Notes
  const noteDocs: any[] = [];
  const existingNoteTitles = new Set<string>();
  if (mode === "merge") {
    const currNotes = await StudyNote.find({ userId: oid }, { title: 1 }).lean();
    for (const n of currNotes as any[]) existingNoteTitles.add(String(n.title || "").toLowerCase());
  }
  for (const raw of asArray(d.notes)) {
    const title = typeof raw?.title === "string" ? raw.title.trim().slice(0, 160) : "";
    if (!title) continue;
    const titleKey = title.toLowerCase();
    if (mode === "merge" && existingNoteTitles.has(titleKey)) continue;
    existingNoteTitles.add(titleKey);
    const safeBlocks = Array.isArray(raw.blocks)
      ? raw.blocks.slice(0, 500).map((b: any, idx: number) => ({
          id: typeof b?.id === "string" && b.id.trim() ? b.id.slice(0, 64) : `blk_${idx}`,
          type: VALID_BLOCK_TYPES.has(b?.type) ? b.type : "p",
          content: typeof b?.content === "string" ? b.content.slice(0, 10000) : "",
          details: typeof b?.details === "string" ? b.details.slice(0, 10000) : "",
          checked: Boolean(b?.checked),
        }))
      : [];
    noteDocs.push({
      userId: oid,
      title,
      icon: typeof raw.icon === "string" ? raw.icon.slice(0, 16) : "📝",
      subject: typeof raw.subject === "string" ? raw.subject.slice(0, 60) : "General",
      pinned: Boolean(raw.pinned),
      blocks: safeBlocks,
    });
  }
  if (noteDocs.length > 0) await StudyNote.insertMany(noteDocs);
  restored.notes = noteDocs.length;

  // 4. Flashcards
  const existingCardKeys = new Set<string>();
  if (mode === "merge") {
    const currCards = await Flashcard.find({ userId: oid }, { deck: 1, front: 1 }).lean();
    for (const c of currCards as any[]) existingCardKeys.add(`${String(c.deck).toLowerCase()}::${String(c.front).toLowerCase()}`);
  }
  const cardDocs: any[] = [];
  for (const raw of asArray(d.flashcards)) {
    const front = typeof raw?.front === "string" ? raw.front.trim().slice(0, 500) : "";
    const back = typeof raw?.back === "string" ? raw.back.trim().slice(0, 1200) : "";
    if (!front || !back) continue;
    const deck = typeof raw.deck === "string" ? raw.deck.trim().slice(0, 60) : "General";
    const key = `${deck.toLowerCase()}::${front.toLowerCase()}`;
    if (existingCardKeys.has(key)) continue;
    existingCardKeys.add(key);
    const parsedReview = raw.nextReviewAt ? new Date(raw.nextReviewAt) : new Date();
    const safeNextReview = Number.isNaN(parsedReview.getTime()) ? new Date() : parsedReview;
    const rawInterval = Number(raw.intervalDays);
    const rawEase = Number(raw.easeFactor);
    const rawReviews = Number(raw.reviews);
    cardDocs.push({
      userId: oid,
      deck,
      front,
      back,
      intervalDays: Number.isFinite(rawInterval) ? Math.max(0, Math.min(3650, rawInterval)) : 0,
      easeFactor: Number.isFinite(rawEase) ? Math.max(1.3, Math.min(3.5, rawEase)) : 2.5,
      reviews: Number.isFinite(rawReviews) ? Math.max(0, Math.floor(rawReviews)) : 0,
      nextReviewAt: safeNextReview,
    });
  }
  if (cardDocs.length > 0) await Flashcard.insertMany(cardDocs);
  restored.flashcards = cardDocs.length;

  // 5. Habits & HabitLogs
  const habitMap = new Map<string, mongoose.Types.ObjectId>();
  const existingHabits = await Habit.find({ userId: oid }).lean();
  for (const h of existingHabits as any[]) {
    habitMap.set(String(h.name).toLowerCase(), h._id);
  }
  let habitsAdded = 0;
  for (const raw of asArray(d.habits)) {
    const name = typeof raw?.name === "string" ? raw.name.trim().slice(0, 80) : "";
    if (!name) continue;
    const key = name.toLowerCase();
    if (!habitMap.has(key)) {
      const created = await Habit.create({
        userId: oid,
        name,
        category: typeof raw.category === "string" ? raw.category.slice(0, 40) : "Study",
        targetDaysPerWeek: Math.min(7, Math.max(1, Number(raw.targetDaysPerWeek) || 7)),
        color: typeof raw.color === "string" ? raw.color.slice(0, 32) : "#10b981",
      });
      habitMap.set(key, created._id);
      habitsAdded++;
    }
  }
  restored.habits = habitsAdded;

  let habitLogsAdded = 0;
  for (const raw of asArray(d.habitLogs)) {
    const hName = typeof raw?.habitName === "string" ? raw.habitName.trim().toLowerCase() : "";
    const habitId = habitMap.get(hName);
    const date = typeof raw?.date === "string" ? raw.date.slice(0, 20) : "";
    if (!habitId || !date) continue;
    await HabitLog.updateOne(
      { userId: oid, habitId, date },
      { $set: { completed: Boolean(raw.completed) } },
      { upsert: true }
    );
    habitLogsAdded++;
  }
  restored.habitLogs = habitLogsAdded;

  // 6. Goals
  const goalDocs: any[] = [];
  const existingGoalTitles = new Set<string>();
  if (mode === "merge") {
    const currGoals = await Goal.find({ userId: oid }, { title: 1, type: 1 }).lean();
    for (const g of currGoals as any[]) existingGoalTitles.add(`${String(g.title).toLowerCase()}::${g.type}`);
  }
  for (const raw of asArray(d.goals)) {
    const title = typeof raw?.title === "string" ? raw.title.trim().slice(0, 120) : "";
    const type = ["daily", "weekly", "monthly"].includes(raw?.type) ? raw.type : "daily";
    const targetHours = Number(raw?.targetHours);
    if (!title || !Number.isFinite(targetHours) || targetHours < 0.1) continue;
    if (mode === "merge" && existingGoalTitles.has(`${title.toLowerCase()}::${type}`)) continue;
    goalDocs.push({
      userId: oid,
      title,
      subjectId: resolveSubjectId(raw.subjectName),
      type,
      targetHours,
      active: raw.active !== false,
    });
  }
  if (goalDocs.length > 0) await Goal.insertMany(goalDocs);
  restored.goals = goalDocs.length;

  // 7. Planner Items
  const plannerDocs: any[] = [];
  const existingPlannerKeys = new Set<string>();
  if (mode === "merge") {
    const currPlanner = await PlannerItem.find({ userId: oid }, { title: 1, date: 1, startTime: 1 }).lean();
    for (const p of currPlanner as any[]) existingPlannerKeys.add(`${p.date}::${p.startTime}::${String(p.title).toLowerCase()}`);
  }
  for (const raw of asArray(d.plannerItems)) {
    const title = typeof raw?.title === "string" ? raw.title.trim().slice(0, 160) : "";
    const date = typeof raw?.date === "string" ? raw.date.slice(0, 20) : "";
    const startTime = typeof raw?.startTime === "string" ? raw.startTime.slice(0, 10) : "";
    const endTime = typeof raw?.endTime === "string" ? raw.endTime.slice(0, 10) : "";
    if (!title || !date || !startTime || !endTime) continue;
    const key = `${date}::${startTime}::${title.toLowerCase()}`;
    if (existingPlannerKeys.has(key)) continue;
    plannerDocs.push({
      userId: oid,
      title,
      subjectId: resolveSubjectId(raw.subjectName),
      date,
      startTime,
      endTime,
      priority: ["low", "medium", "high"].includes(raw.priority) ? raw.priority : "medium",
      status: ["pending", "done"].includes(raw.status) ? raw.status : "pending",
      recurring: ["none", "daily", "weekly"].includes(raw.recurring) ? raw.recurring : "none",
      notes: typeof raw.notes === "string" ? raw.notes.slice(0, 1000) : "",
    });
  }
  if (plannerDocs.length > 0) await PlannerItem.insertMany(plannerDocs);
  restored.plannerItems = plannerDocs.length;

  // 8. Tasks
  const taskDocs: any[] = [];
  const existingTasks = new Set<string>();
  if (mode === "merge") {
    const currTasks = await Task.find({ userId: oid }, { text: 1 }).lean();
    for (const t of currTasks as any[]) existingTasks.add(String(t.text).toLowerCase());
  }
  for (const raw of asArray(d.tasks)) {
    const text = typeof raw?.text === "string" ? raw.text.trim().slice(0, 240) : "";
    if (!text) continue;
    if (mode === "merge" && existingTasks.has(text.toLowerCase())) continue;
    const parsedDue = raw.dueDate ? new Date(raw.dueDate) : null;
    const safeDueDate = parsedDue && !Number.isNaN(parsedDue.getTime()) ? parsedDue : null;
    existingTasks.add(text.toLowerCase());
    taskDocs.push({
      userId: oid,
      text,
      completed: Boolean(raw.completed),
      subjectId: resolveSubjectId(raw.subjectName),
      dueDate: safeDueDate,
    });
  }
  if (taskDocs.length > 0) await Task.insertMany(taskDocs);
  restored.tasks = taskDocs.length;

  // 9. Exams
  const examDocs: any[] = [];
  const existingExams = new Set<string>();
  if (mode === "merge") {
    const currExams = await Exam.find({ userId: oid }, { title: 1 }).lean();
    for (const e of currExams as any[]) existingExams.add(String(e.title).toLowerCase());
  }
  for (const raw of asArray(d.exams)) {
    const title = typeof raw?.title === "string" ? raw.title.trim().slice(0, 160) : "";
    const examDate = new Date(raw?.examDate);
    if (!title || Number.isNaN(examDate.getTime())) continue;
    if (mode === "merge" && existingExams.has(title.toLowerCase())) continue;
    examDocs.push({
      userId: oid,
      title,
      subjectId: resolveSubjectId(raw.subjectName),
      examDate,
      targetScore: typeof raw.targetScore === "string" ? raw.targetScore.slice(0, 60) : "",
      notes: typeof raw.notes === "string" ? raw.notes.slice(0, 1000) : "",
    });
  }
  if (examDocs.length > 0) await Exam.insertMany(examDocs);
  restored.exams = examDocs.length;

  const uname = (userDocForCache as any)?.username;
  await Promise.all([
    invalidateCacheKeysAsync([
      `userProfile:${userId}`,
      uname ? `publicProfile:${uname}` : "",
    ].filter(Boolean)),
    invalidateCachePrefixAsync(`analytics:${userId}:`),
    invalidateCachePrefixAsync(`weeklyReport:${userId}:`),
    invalidateCachePrefixAsync("leaderboard:"),
  ]);

  return { restored };
}

export async function refreshGoogleDriveAccessToken(
  userId: string
): Promise<{ accessToken: string; email: string; lastBackupFileId: string }> {
  await connectToDatabase();
  const user = await User.findById(userId)
    .select(
      "+googleDriveBackup.wrappedRefreshToken +googleDriveBackup.tokenIv +googleDriveBackup.tokenTag googleDriveBackup.connected googleDriveBackup.email googleDriveBackup.lastBackupFileId"
    )
    .lean();

  const gb = (user as any)?.googleDriveBackup;
  if (!gb?.connected || !gb?.wrappedRefreshToken || !gb?.tokenIv || !gb?.tokenTag) {
    throw new Error("Google Drive is not connected.");
  }

  const refreshToken = decryptServerSecret(
    gb.wrappedRefreshToken,
    gb.tokenIv,
    gb.tokenTag
  );
  if (!refreshToken) {
    throw new Error("Could not decrypt Google Drive credentials. Please reconnect Google Drive.");
  }

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID || "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.access_token) {
    throw new Error(
      "Google Drive access expired or was revoked. Please reconnect Google Drive."
    );
  }

  return {
    accessToken: json.access_token,
    email: gb.email || "",
    lastBackupFileId: gb.lastBackupFileId || "",
  };
}

export async function uploadBackupToGoogleDrive(params: {
  accessToken: string;
  jsonString: string;
  fileName: string;
  existingFileId?: string;
}): Promise<{ id: string; name: string; sizeBytes: number }> {
  const { accessToken, jsonString, fileName, existingFileId } = params;
  const boundary = `focusdesk_${crypto.randomBytes(16).toString("hex")}`;
  const metadata: Record<string, any> = {
    name: fileName,
    mimeType: "application/json",
    description: "FocusDesk encrypted-account study data backup",
  };

  const multipartBody = [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    JSON.stringify(metadata),
    `--${boundary}`,
    "Content-Type: application/json",
    "",
    jsonString,
    `--${boundary}--`,
  ].join("\r\n");

  const isUpdate = Boolean(existingFileId);
  const url = isUpdate
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId!)}?uploadType=multipart&fields=id,name,size`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size`;

  const res = await fetch(url, {
    method: isUpdate ? "PATCH" : "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  // If the previously saved file was deleted in Drive, retry creating a fresh file
  if (isUpdate && res.status === 404) {
    return uploadBackupToGoogleDrive({
      accessToken,
      jsonString,
      fileName,
    });
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.id) {
    throw new Error(json?.error?.message || "Google Drive upload failed.");
  }

  return {
    id: json.id,
    name: json.name || fileName,
    sizeBytes: Number(json.size) || Buffer.byteLength(jsonString, "utf8"),
  };
}

export async function listGoogleDriveBackups(
  accessToken: string
): Promise<Array<{ id: string; name: string; modifiedTime: string; sizeBytes: number }>> {
  const q = encodeURIComponent("name contains 'focusdesk-backup' and trashed = false");
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime%20desc&pageSize=10&fields=files(id,name,modifiedTime,size)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }
  );
  if (!res.ok) return [];
  const json = await res.json().catch(() => ({}));
  return (Array.isArray(json.files) ? json.files : []).map((f: any) => ({
    id: f.id,
    name: f.name,
    modifiedTime: f.modifiedTime,
    sizeBytes: Number(f.size) || 0,
  }));
}

export async function downloadGoogleDriveBackup(
  accessToken: string,
  fileId: string
): Promise<any> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(20000),
      cache: "no-store",
    }
  );
  if (!res.ok) {
    throw new Error("Could not download backup from Google Drive.");
  }
  const declaredLen = Number(res.headers.get("content-length") || "0");
  if (declaredLen > 10 * 1024 * 1024) {
    throw new Error("Backup file exceeds the maximum supported size (10 MB).");
  }
  const raw = await res.text();
  if (Buffer.byteLength(raw, "utf8") > 10 * 1024 * 1024) {
    throw new Error("Backup file exceeds the maximum supported size (10 MB).");
  }
  return JSON.parse(raw);
}

export async function uploadChatFileToGoogleDrive(params: {
  accessToken: string;
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  scope: "group" | "dm";
}): Promise<{ id: string; sizeBytes: number }> {
  const { accessToken, buffer, fileName, mimeType, scope } = params;
  const boundary = `focusdesk_chat_${crypto.randomBytes(16).toString("hex")}`;
  const metadata = {
    name: `focusdesk-${scope}-${fileName}`,
    description: "FocusDesk encrypted chat attachment",
  };

  const safeMime = mimeType.replace(/[\r\n]/g, "").trim() || "application/octet-stream";
  const preamble = Buffer.from(
    [
      `--${boundary}`,
      "Content-Type: application/json; charset=UTF-8",
      "",
      JSON.stringify(metadata),
      `--${boundary}`,
      `Content-Type: ${safeMime}`,
      "",
      "",
    ].join("\r\n"),
    "utf8"
  );
  const epilogue = Buffer.from(`\r\n--${boundary}--`, "utf8");
  const body = Buffer.concat([preamble, buffer, epilogue]);

  const res = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,size",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
        "Content-Length": String(body.length),
      },
      body: new Uint8Array(body),
    }
  );

  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.id) {
    throw new Error(json?.error?.message || "Google Drive file upload failed.");
  }

  return {
    id: json.id,
    sizeBytes: Number(json.size) || buffer.length,
  };
}

export async function downloadChatFileFromGoogleDrive(
  accessToken: string,
  driveFileId: string
): Promise<Buffer> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(20000),
      cache: "no-store",
    }
  );
  if (!res.ok) {
    throw new Error("Attachment could not be loaded from sender's Google Drive.");
  }
  const declaredLen = Number(res.headers.get("content-length") || "0");
  if (declaredLen > 5 * 1024 * 1024) {
    throw new Error("Attachment exceeds the maximum supported size.");
  }
  const ab = await res.arrayBuffer();
  if (ab.byteLength > 5 * 1024 * 1024) {
    throw new Error("Attachment exceeds the maximum supported size.");
  }
  return Buffer.from(ab);
}

export async function deleteGoogleDriveFile(
  accessToken: string,
  driveFileId: string
): Promise<void> {
  try {
    await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
  } catch {
    // best-effort cleanup
  }
}

export async function runScheduledBackupForUser(
  userId: string
): Promise<{ ran: boolean; reason?: string; lastBackupAt?: string; fileName?: string }> {
  await connectToDatabase();
  const user = await User.findById(userId, { googleDriveBackup: 1 }).lean();
  const gb = (user as any)?.googleDriveBackup;
  if (!gb?.connected) return { ran: false, reason: "not_connected" };

  const schedule: BackupSchedule =
    gb.schedule === "daily" || gb.schedule === "weekly" || gb.schedule === "monthly"
      ? gb.schedule
      : "manual";
  if (schedule === "manual") return { ran: false, reason: "manual" };

  const now = new Date();
  const dueDate = gb.nextBackupAt ? new Date(gb.nextBackupAt) : null;
  if (dueDate && dueDate.getTime() > now.getTime()) {
    return { ran: false, reason: "not_due" };
  }

  // Atomically advance nextBackupAt as a lightweight lock to prevent duplicate overlapping uploads
  const leaseNext = computeNextBackupAt(schedule, now);
  const claimed = await User.findOneAndUpdate(
    {
      _id: userId,
      "googleDriveBackup.connected": true,
      "googleDriveBackup.schedule": schedule,
      $or: [
        { "googleDriveBackup.nextBackupAt": null },
        { "googleDriveBackup.nextBackupAt": { $lte: now } },
      ],
    },
    { $set: { "googleDriveBackup.nextBackupAt": new Date(now.getTime() + 5 * 60 * 1000) } },
    { new: true }
  ).lean();
  if (!claimed) {
    return { ran: false, reason: "already_running" };
  }

  const { accessToken, lastBackupFileId } = await refreshGoogleDriveAccessToken(userId);
  const payload = await buildUserBackupPayload(userId);
  const jsonString = JSON.stringify(payload, null, 2);

  const uploaded = await uploadBackupToGoogleDrive({
    accessToken,
    jsonString,
    fileName: "focusdesk-backup.json",
    existingFileId: lastBackupFileId || undefined,
  });

  await User.findByIdAndUpdate(userId, {
    $set: {
      "googleDriveBackup.lastBackupAt": now,
      "googleDriveBackup.lastBackupFileId": uploaded.id,
      "googleDriveBackup.lastBackupFileName": uploaded.name,
      "googleDriveBackup.lastBackupSizeBytes": uploaded.sizeBytes,
      "googleDriveBackup.nextBackupAt": leaseNext,
    },
  });

  return {
    ran: true,
    lastBackupAt: now.toISOString(),
    fileName: uploaded.name,
  };
}
