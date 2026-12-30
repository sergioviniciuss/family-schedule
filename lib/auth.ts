import { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import { prisma } from './prisma';
import bcrypt from 'bcryptjs';
import { createRateLimiter, getClientIp } from './rate-limit';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const loginsByIp = createRateLimiter({ limit: 30, windowMs: LOGIN_WINDOW_MS });
const failedLoginsByAccount = createRateLimiter({ limit: 10, windowMs: LOGIN_WINDOW_MS });

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials, req) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const ip = getClientIp(req.headers?.['x-forwarded-for']);
        const accountKey = credentials.email.toLowerCase();

        // Count the attempt before checking the password, so that parallel
        // requests cannot get past the limit.
        if (!loginsByIp.consume(ip).allowed || !failedLoginsByAccount.consume(accountKey).allowed) {
          throw new Error('RateLimited');
        }

        const user = await prisma.user.findUnique({
          where: {
            email: credentials.email,
          },
        });

        if (!user) {
          return null;
        }

        const isPasswordValid = await bcrypt.compare(credentials.password, user.password);

        if (!isPasswordValid) {
          return null;
        }

        failedLoginsByAccount.reset(accountKey);

        return {
          id: user.id,
          email: user.email,
        };
      },
    }),
  ],
  session: {
    strategy: 'jwt',
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.email = user.email;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.email = token.email as string;
      }
      return session;
    },
  },
  pages: {
    signIn: '/login',
  },
  secret: process.env.NEXTAUTH_SECRET,
};

