import { z } from "zod";
import { fetchAcc, fetchStellarTransactionOperations } from "~/lib/stellar/trx-api";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";

export type Transaction = {
  id: string;
  hash: string;
  timestamp: string;
  sourceAccount: string;
  operationCount: number;
  successful: boolean;
  ledger: number;
  memo: string | undefined;
  memoType: string;
  feeCharged: number;
};

export type Account = {
  id: string;
  sequence: number;
  balance: string;
  balances: Balance[];
  subentryCount: number;
  numSponsoring: number;
  numSponsored: number;
};

export type Balance = {
  balance: string;
  asset_type: string;
  asset_code: string;
  asset_issuer: string;
};

export const transactionRouter = createTRPCRouter({
  getAcc: publicProcedure
    .input(z.object({ publicKey: z.string() }))
    .query(async ({ input }) => {
      return await fetchAcc(input.publicKey);
    }),
  // Get all transactions
  getAll: publicProcedure
    .input(
      z.object({
        publicKey: z.string(),
        cursor: z.string().nullable().optional(),
      }),
    )
    .query(async ({ input }) => {
      const transactions = await fetchStellarTransactionOperations(
        input.publicKey,
        input.cursor ?? undefined,
      );

      return {
        transactions,
      };
    }),

  // Get transaction by ID
  getById: publicProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ input }) => {
      // nothing
      return [];
    }),
});
