import mongoose from "mongoose";
import "@/models/User";
import "@/models/Subject";
import "@/models/StudySession";
import "@/models/Task";
import "@/models/PlannerItem";
import "@/models/Exam";
import "@/models/Habit";
import "@/models/HabitLog";
import "@/models/Goal";
import "@/models/StudyGroup";
import "@/models/GroupMember";
import "@/models/GroupMessage";
import "@/models/DirectConversation";
import "@/models/DirectMessage";
import "@/models/ChatAttachment";
import "@/models/AIHistory";
import "@/models/ContactMessage";
import "@/models/CreditTransaction";
import "@/models/Flashcard";
import "@/models/StudyNote";

const uri = process.env.MONGODB_URI;

if (!uri) {
  throw new Error(
    "Please define the MONGODB_URI environment variable inside .env.local or your production deployment settings."
  );
}

const MONGODB_URI: string = uri;

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  // eslint-disable-next-line no-var
  var mongoose: MongooseCache | undefined;
}

let cached: MongooseCache = global.mongoose || { conn: null, promise: null };

if (!global.mongoose) {
  global.mongoose = cached;
}

export async function connectToDatabase(): Promise<typeof mongoose> {
  // Always ensure global sanitizeFilter stays false (even across hot-reloads on an active connection),
  // because sanitizeFilter wraps internal $gte/$lte/$in/$ne/$or query operators in $eq.
  mongoose.set("sanitizeFilter", false);

  // If already connected and ready, return existing connection
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (!cached.promise) {
    const opts = {
      bufferCommands: false,
      maxPoolSize: 50,
      minPoolSize: 5,
      maxIdleTimeMS: 30000,
      connectTimeoutMS: 10000,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
      autoIndex: process.env.NODE_ENV !== "production",
    };

    // Disable global sanitizeFilter because it wraps internal $gte/$lte/$in/$ne/$or
    // query operators in $eq and breaks Mongoose 8 queries across the app.
    // All external inputs are explicitly validated via Zod, isValidObjectId, and stripUnsafeKeys.
    mongoose.set("sanitizeFilter", false);
    cached.promise = mongoose.connect(MONGODB_URI, opts).then((mongooseInstance) => {
      return mongooseInstance;
    });
  } else {
    // Ensure hot-reload resets any previously set global sanitizeFilter flag
    mongoose.set("sanitizeFilter", false);
  }

  try {
    cached.conn = await cached.promise;
  } catch (e) {
    cached.promise = null;
    throw e;
  }

  return cached.conn;
}

export default connectToDatabase;

