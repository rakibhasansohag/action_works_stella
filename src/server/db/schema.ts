import { sql } from "drizzle-orm";
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { index } from "drizzle-orm/sqlite-core";

/**
 * Simple posts table (keeps compatibility with existing postRouter)
 */
export const posts = sqliteTable(
  "post",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name"),
    createdAt: integer("createdAt")
      .default(sql`(unixepoch())`)
      .notNull(),
    updatedAt: integer("updatedAt").$onUpdate(() =>
      Math.floor(Date.now() / 1000),
    ),
  },
  (t) => [index("name_idx").on(t.name)],
);

/**
 * Transactions table
 * store created_at as epoch seconds (integer) and string fields as text
 */
export const transactions = sqliteTable(
  "transactions",
  {
    id: text("id").primaryKey(), // Horizon transaction id/hash
    hash: text("hash").notNull(),
    created_at: integer("created_at").notNull(), // unix epoch seconds
    source_account: text("source_account").notNull(),
    operation_count: integer("operation_count").notNull(),
    fee_charged: text("fee_charged").notNull(), // stroops as string
    successful: integer("successful").notNull(), // 0 or 1
    ledger: integer("ledger"),
    memo: text("memo"),
    memo_type: text("memo_type"),
    envelope_xdr: text("envelope_xdr"),
    result_xdr: text("result_xdr"),
  },
  (t) => [index("tx_source_idx").on(t.source_account)],
);

/**
 * Operations table
 */
export const operations = sqliteTable(
  "operations",
  {
    id: text("id").primaryKey(),
    transaction_id: text("transaction_id").notNull(),
    type: text("type").notNull(),
    source_account: text("source_account"),
    from_account: text("from_account"),
    to_account: text("to_account"),
    amount: text("amount"),
    asset_type: text("asset_type"),
  },
  (t) => [index("ops_tx_idx").on(t.transaction_id)],
);

/* types for convenience */
export type TransactionRow = {
  id: string;
  hash: string;
  created_at: number;
  source_account: string;
  operation_count: number;
  fee_charged: string;
  successful: number;
  ledger?: number | null;
  memo?: string | null;
  memo_type?: string | null;
  envelope_xdr?: string | null;
  result_xdr?: string | null;
};

export type OperationRow = {
  id: string;
  transaction_id: string;
  type: string;
  source_account?: string | null;
  from_account?: string | null;
  to_account?: string | null;
  amount?: string | null;
  asset_type?: string | null;
};
