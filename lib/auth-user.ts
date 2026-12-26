import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import User, { IUser } from "@/models/User";

/**
 * Resolves the authenticated MongoDB user from a NextAuth session.
 * Never auto-provisions missing records so deleted accounts stay deleted
 * and stale JWT cookies return 401 instead of resurrecting users with fresh credits.
 */
export async function getAuthenticatedUser(session: any): Promise<IUser | null> {
  if (!session?.user) return null;
  await connectToDatabase();

  let user: IUser | null = null;

  if (session.user.id && mongoose.Types.ObjectId.isValid(session.user.id)) {
    user = await User.findById(session.user.id);
  }

  if (!user && session.user.email) {
    user = await User.findOne({ email: session.user.email.toLowerCase() });
  }

  return user;
}
