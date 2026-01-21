import { z } from "zod";
import {
  fetchAcc,
  fetchStellarTransactionsForAccount,
  fetchStellarTransactionById,
  fetchStellarOperationsForTransaction,
} from "~/lib/stellar/trx-api";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import { transactions, operations } from "~/server/db/schema";

export const transactionRouter = createTRPCRouter({
  getAcc: publicProcedure
    .input(z.object({ publicKey: z.string() }))
    .query(async ({ input }) => {
      return await fetchAcc(input.publicKey);
    }),

  getAll: publicProcedure
    .input(
      z.object({
        publicKey: z.string(),
        limit: z.number().optional().default(20),
        cursor: z.string().optional().nullable(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { publicKey, limit, cursor } = input;
      const fetched = await fetchStellarTransactionsForAccount(
        publicKey,
        limit,
        cursor ?? "",
      );

      // persist only if ctx.db exists
      if (ctx && (ctx as { db?: unknown }).db) {
        try {
          const db = ctx.db;

          // iterate records and upsert
          for (const tx of fetched.records) {
            const txRow = {
              id: tx.id,
              hash: tx.hash,
              created_at: Math.floor(new Date(tx.created_at).getTime() / 1000),
              source_account: tx.source_account,
              operation_count: tx.operation_count,
              fee_charged: String(tx.fee_charged ?? ""),
              successful: tx.successful ? 1 : 0,
              ledger: tx.ledger ?? null,
              memo: tx.memo ?? null,
              memo_type: tx.memo_type ?? null,
              envelope_xdr: null,
              result_xdr: null,
            };

            // Upsert using Drizzle - modern Drizzle supports onConflictDoUpdate.
            // If your Drizzle version is older, you may need to use an insert-then-update fallback.

            await db
              .insert(transactions)
              .values(txRow)
              .onConflictDoUpdate({
                target: transactions.id,
                set: {
                  hash: txRow.hash,
                  created_at: txRow.created_at,
                  source_account: txRow.source_account,
                  operation_count: txRow.operation_count,
                  fee_charged: txRow.fee_charged,
                  successful: txRow.successful,
                  ledger: txRow.ledger,
                  memo: txRow.memo,
                  memo_type: txRow.memo_type,
                },
              });

            // fetch and upsert operations for this tx (best-effort)
            try {
              const opsRes = await fetchStellarOperationsForTransaction(
                tx.hash,
              );
              for (const op of opsRes.records) {
                const opRow = {
                  id: op.id,
                  transaction_id: tx.id,
                  type: op.type,
                  source_account: op.source_account ?? null,
                  from_account: op.from ?? null,
                  to_account: op.to ?? null,
                  amount: op.amount ?? null,
                  asset_type: op.asset_type ?? null,
                };

                await db
                  .insert(operations)
                  .values(opRow)
                  .onConflictDoUpdate({
                    target: operations.id,
                    set: {
                      transaction_id: opRow.transaction_id,
                      type: opRow.type,
                      source_account: opRow.source_account,
                      from_account: opRow.from_account,
                      to_account: opRow.to_account,
                      amount: opRow.amount,
                      asset_type: opRow.asset_type,
                    },
                  });
              }
            } catch (opErr) {
              // log and continue; do not break the outer loop
              // eslint-disable-next-line no-console
              console.warn(
                "Failed to fetch/persist operations for tx:",
                tx.hash,
                opErr,
              );
            }
          }
        } catch (dbErr) {
          // eslint-disable-next-line no-console
          console.warn("DB persist failed:", dbErr);
        }
      }

      return fetched;
    }),

  getById: publicProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ input }) => {
      const tx = await fetchStellarTransactionById(input.id);
      const ops = (await fetchStellarOperationsForTransaction(input.id))
        .records;
      return { tx, ops };
    }),
});
