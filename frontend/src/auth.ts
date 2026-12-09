import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export interface PlantItem {
  id: number;
  code: string;
  name: string;
  city?: string | null;
}

export interface PermSet {
  view: boolean;
  create: boolean;
  update: boolean;
  delete: boolean;
  approve: boolean;
}

export interface MenuItem {
  id: number;
  slug: string;
  label: string;
  path: string | null;
  icon: string;
  parentId: number | null;
  sortOrder: number;
  perms: PermSet | null;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Credentials({
      credentials: {
        username: { label: "Username", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.username || !credentials?.password) return null;
        try {
          const res = await fetch(`${API_URL}/api/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              username: credentials.username,
              password: credentials.password,
            }),
          });
          if (!res.ok) return null;
          const json = await res.json();
          const d = json.data;
          return {
            id: String(d.user.id),
            name: d.user.name,
            email: d.user.email,
            image: d.user.avatar,
            username: d.user.username,
            roleId: d.user.roleId,
            roleName: d.user.roleName,
            isSuperAdmin: d.user.isSuperAdmin,
            accessToken: d.accessToken,
            plants: d.plants,
            menus: d.menus,
            permissions: d.permissions,
          } as any;
        } catch {
          return null;
        }
      },
    }),
  ],
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 12 * 60 * 60 },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const u = user as any;
        token.accessToken = u.accessToken;
        token.username = u.username;
        token.roleId = u.roleId;
        token.roleName = u.roleName;
        token.isSuperAdmin = u.isSuperAdmin;
        token.plants = u.plants;
        token.menus = u.menus;
        token.permissions = u.permissions;
      }
      return token;
    },
    async session({ session, token }) {
      (session as any).accessToken = token.accessToken;
      (session.user as any).id = token.sub;
      (session.user as any).username = token.username;
      (session.user as any).roleId = token.roleId;
      (session.user as any).roleName = token.roleName;
      (session.user as any).isSuperAdmin = token.isSuperAdmin;
      (session as any).plants = token.plants ?? [];
      (session as any).menus = token.menus ?? [];
      (session as any).permissions = token.permissions ?? {};
      return session;
    },
  },
});
