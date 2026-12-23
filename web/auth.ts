import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { checkLogin, normEmail, rateLimit, upsertOAuthUser } from "@/lib/accounts";
import { q1 } from "@/lib/db";

declare module "next-auth" {
  interface Session {
    user: { id: string; email: string; name: string; isHq: boolean; verified: boolean; image?: string | null };
  }
}

const googleReady = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export const { handlers, signIn, signOut, auth } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 14 },
  pages: { signIn: "/auth/login", error: "/auth/login" },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      authorize: async (credentials) => {
        const email = String(credentials?.email ?? "");
        const password = String(credentials?.password ?? "");
        if (!email || !password) return null;
        if (!(await rateLimit(`login:${normEmail(email)}`, 10, 600))) return null;
        const user = await checkLogin(email, password);
        if (!user) return null;
        return { id: user.id, email: user.email, name: user.name };
      },
    }),
    ...(googleReady
      ? [
          Google({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          }),
        ]
      : []),
  ],
  callbacks: {
    async jwt({ token, user, account, profile }) {
      if (account?.provider === "google") {
        const email = String(profile?.email ?? user?.email ?? "");
        if (!email || (profile as any)?.email_verified === false) throw new Error("Google account email is not verified");
        const row = await upsertOAuthUser(email, String(profile?.name ?? user?.name ?? ""));
        token.uid = row.id;
      } else if (user?.id) {
        token.uid = user.id;
      }
      if (account && token.uid) {
        // Remember which password this session was opened with, so changing it ends every older session.
        const row = await q1<{ password_changed_at: Date | null }>("SELECT password_changed_at FROM users WHERE id = $1", [token.uid]);
        token.pw = row?.password_changed_at ? new Date(row.password_changed_at).getTime() : 0;
      }
      return token;
    },
    async session({ session, token }) {
      const uid = token.uid as string | undefined;
      if (!uid) return session;
      const row = await q1<{ id: string; email: string; name: string; is_hq: boolean; email_verified_at: Date | null; password_changed_at: Date | null }>(
        "SELECT id, email, name, is_hq, email_verified_at, password_changed_at FROM users WHERE id = $1",
        [uid]
      );
      if (!row) return { ...session, user: undefined as any };
      // A session opened before the last password change is no longer valid.
      const current = row.password_changed_at ? new Date(row.password_changed_at).getTime() : 0;
      if (Number(token.pw ?? 0) !== current) return { ...session, user: undefined as any };
      session.user = { ...session.user, id: row.id, email: row.email, name: row.name, isHq: row.is_hq, verified: Boolean(row.email_verified_at) } as any;
      return session;
    },
  },
});

export const googleEnabled = googleReady;
