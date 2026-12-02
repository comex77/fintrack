import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  recoveryQuestion: text("recovery_question"),
  recoveryAnswerHash: text("recovery_answer_hash"),
  role: text("role", { enum: ["owner", "member"] }).notNull().default("owner"),
  createdAt: integer("created_at").notNull(),
});

export const categories = sqliteTable("categories", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
  icon: text("icon").notNull().default("tag"),
  color: text("color").notNull().default("#57534E"),
  sortOrder: integer("sort_order").notNull().default(0),
  isArchived: integer("is_archived").notNull().default(0),
  createdAt: integer("created_at").notNull(),
});

export const transactions = sqliteTable(
  "transactions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    categoryId: text("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    amountSen: integer("amount_sen").notNull(),
    currency: text("currency").notNull().default("MYR"),
    merchant: text("merchant").notNull(),
    cardName: text("card_name"),
    note: text("note"),
    source: text("source", { enum: ["apple_pay", "manual"] })
      .notNull()
      .default("manual"),
    transactedAt: integer("transacted_at").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_transactions_user_date").on(table.userId, table.transactedAt),
    index("idx_transactions_date").on(table.transactedAt),
    index("idx_transactions_category").on(table.categoryId),
  ]
);

export const apiKeys = sqliteTable(
  "api_keys",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    keyPrefix: text("key_prefix").notNull(),
    keyHash: text("key_hash").notNull().unique(),
    lastUsedAt: integer("last_used_at"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("idx_api_keys_user").on(table.userId)]
);

export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export type User = typeof users.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type ApiKey = typeof apiKeys.$inferSelect;
export type AppSetting = typeof appSettings.$inferSelect;
