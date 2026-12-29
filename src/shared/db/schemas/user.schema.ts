import { relations } from 'drizzle-orm';
import { type AnyPgColumn, boolean, index, pgEnum, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { USER_ROLES } from '@/shared/auth/domain/auth.constants';

export const userRoleEnum = pgEnum('user_role', USER_ROLES);

export const userTable = pgTable('user', {
  id: uuid().defaultRandom().primaryKey(),
  name: varchar({ length: 100 }).notNull(),
  lastName: varchar({ length: 100 }).notNull(),
  password: varchar({ length: 128 }).notNull(),
  userName: varchar({ length: 50 }).notNull().unique(),
  email: varchar({ length: 255 }).unique(),
  isEmailVerified: boolean().default(false).notNull(),
  role: userRoleEnum().default('employee').notNull(),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp({ withTimezone: true }).$onUpdate(() => new Date()),
  deletedAt: timestamp({ withTimezone: true }),
  createdBy: uuid().references((): AnyPgColumn => userTable.id),
  updatedBy: uuid().references((): AnyPgColumn => userTable.id),
  deletedBy: uuid().references((): AnyPgColumn => userTable.id),
});

export const userSessionTable = pgTable(
  'user_session',
  {
    id: uuid().defaultRandom().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => userTable.id),
    refreshTokenHash: varchar({ length: 64 }).notNull(),
    userAgent: varchar({ length: 255 }),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index().on(t.userId)],
);

export const userSessionRelations = relations(userSessionTable, ({ one }) => ({
  user: one(userTable, {
    fields: [userSessionTable.userId],
    references: [userTable.id],
  }),
}));
