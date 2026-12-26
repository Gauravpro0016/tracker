import NextAuth from "next-auth";
import type { NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { cookies } from "next/headers";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import Subject from "@/models/Subject";
import CreditTransaction from "@/models/CreditTransaction";
import { generateUniqueReferralCode, applyReferralCode, REWARDS } from "@/lib/credits";

async function readPendingReferralCookie(): Promise<string> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get("focusdesk_ref")?.value?.trim().toUpperCase() || "";
    return /^[A-Z0-9_-]{3,32}$/.test(raw) ? raw : "";
  } catch {
    return "";
  }
}

async function provisionNewOAuthUser(params: {
  name: string;
  email: string;
  avatar: string;
}) {
  const rawBase = (params.name || "Focus User")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 18) || "scholar";
  const username = `${rawBase}${Math.floor(100000 + Math.random() * 900000)}`;
  const baseName = params.name || "Focus User";
  const referralCode = await generateUniqueReferralCode(username);

  const dbUser = await User.create({
    name: baseName,
    email: params.email.toLowerCase(),
    username,
    avatar: params.avatar || "",
    referralCode,
    aiCredits: REWARDS.STARTER_CREDITS,
    totalCreditsEarned: REWARDS.STARTER_CREDITS,
    onboardingCompleted: false,
  });

  await Promise.all([
    CreditTransaction.create({
      userId: dbUser._id,
      amount: REWARDS.STARTER_CREDITS,
      type: "starter",
      reason: "Welcome starter AI Credits",
    }),
    Subject.insertMany([
      { userId: dbUser._id, name: "Deep Work", color: "#ffffff", icon: "zap" },
      { userId: dbUser._id, name: "Coding", color: "#3b82f6", icon: "code" },
      { userId: dbUser._id, name: "Reading", color: "#10b981", icon: "book" },
      { userId: dbUser._id, name: "Mathematics", color: "#f59e0b", icon: "sigma" },
    ]),
  ]);

  return dbUser;
}

export const authConfig: NextAuthConfig = {
  providers: [
    ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? [
          Google({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          }),
        ]
      : []),
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (
          typeof credentials?.email !== "string" ||
          typeof credentials?.password !== "string"
        ) {
          return null;
        }
        const cleanEmail = credentials.email.trim().toLowerCase();
        if (!cleanEmail || cleanEmail.length > 254 || !credentials.password) {
          return null;
        }

        try {
          await connectToDatabase();
          const user = await User.findOne({ email: cleanEmail }).select("+passwordHash");

          if (!user || !user.passwordHash) {
            return null;
          }

          const isMatch = await bcrypt.compare(credentials.password, user.passwordHash);
          if (!isMatch) {
            return null;
          }

          return {
            id: user._id.toString(),
            name: user.name,
            email: user.email,
            image: user.avatar || "",
            username: user.username,
          };
        } catch (error) {
          console.error("Auth authorize error:", error);
          return null;
        }
      },
    }),
  ],
  pages: {
    signIn: "/login",
    newUser: "/register",
    error: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  useSecureCookies: process.env.NODE_ENV === "production",
  cookies: {
    sessionToken: {
      name:
        process.env.NODE_ENV === "production"
          ? "__Secure-authjs.session-token"
          : "authjs.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
    callbackUrl: {
      name:
        process.env.NODE_ENV === "production"
          ? "__Secure-authjs.callback-url"
          : "authjs.callback-url",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
    csrfToken: {
      name:
        process.env.NODE_ENV === "production"
          ? "__Host-authjs.csrf-token"
          : "authjs.csrf-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
  },
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider === "google") {
        if ((profile as any)?.email_verified !== true) {
          return false;
        }
        try {
          await connectToDatabase();
          let dbUser = await User.findOne({ email: user.email?.toLowerCase() });
          if (!dbUser && user.email) {
            dbUser = await provisionNewOAuthUser({
              name: user.name || "Focus User",
              email: user.email,
              avatar: user.image || "",
            });
          }
          if (dbUser && !dbUser.referredBy) {
            const refCookie = await readPendingReferralCookie();
            if (refCookie) {
              await applyReferralCode(dbUser._id, refCookie).catch(() => {});
            }
          }
          if (dbUser) {
            user.id = dbUser._id.toString();
            (user as any).username = dbUser.username;
            user.image = dbUser.avatar || user.image;
          }
          return true;
        } catch (e) {
          console.error("Google signIn error:", e);
          return false;
        }
      }
      return true;
    },
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.username = (user as any).username;
        token.picture = user.image;
        token.image = user.image;
      }

      // Guarantee token.id is a valid MongoDB ObjectId
      if ((!token.id || !mongoose.Types.ObjectId.isValid(token.id as string)) && token.email) {
        try {
          await connectToDatabase();
          let dbUser = await User.findOne({ email: (token.email as string).toLowerCase() });
          if (!dbUser) {
            dbUser = await provisionNewOAuthUser({
              name: (token.name as string) || "Focus User",
              email: token.email as string,
              avatar: (token.picture as string) || (token.image as string) || "",
            });
          }
          if (dbUser && !dbUser.referredBy) {
            const refCookie = await readPendingReferralCookie();
            if (refCookie) {
              await applyReferralCode(dbUser._id, refCookie).catch(() => {});
            }
          }
          if (dbUser) {
            token.id = dbUser._id.toString();
            token.sub = dbUser._id.toString();
            token.username = dbUser.username;
            token.picture = dbUser.avatar || token.picture;
            token.image = dbUser.avatar || token.image;
          }
        } catch (e) {
          console.error("JWT sync error:", e);
        }
      }

      if (trigger === "update" && token.id && mongoose.Types.ObjectId.isValid(token.id as string)) {
        try {
          await connectToDatabase();
          const fresh = await User.findById(token.id, {
            name: 1,
            username: 1,
            avatar: 1,
          }).lean();
          if (fresh) {
            token.name = (fresh as any).name || token.name;
            token.username = (fresh as any).username || token.username;
            token.picture = (fresh as any).avatar || "";
            token.image = (fresh as any).avatar || "";
          }
        } catch (e) {
          console.error("JWT update sync error:", e);
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (token && session.user) {
        session.user.id = (token.id || token.sub) as string;
        (session.user as any).username = token.username;
        session.user.image = (token.picture || token.image) as string;
      }
      return session;
    },
  },
  secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
};

export const { handlers, auth, signIn, signOut } = NextAuth(authConfig);
