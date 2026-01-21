import {
  HorizonResponse,
  HorizonTransaction,
  Transaction,
} from "~/types/stellar";

const HORIZON_URL = "https://horizon.stellar.org";

export async function fetchStellarTransactionOperations(
  pubKey: string,
  cursor?: string,
  limit = 20,
) {
  try {
    const url = new URL(`${HORIZON_URL}/accounts/${pubKey}/transactions`);

    url.searchParams.set("limit", limit.toString());
    url.searchParams.set("order", "desc");
    if (cursor) url.searchParams.set("cursor", cursor);

    const res = await fetch(url.toString());

    const data = (await res.json()) as HorizonResponse<HorizonTransaction>;

    const transactions: Transaction[] = data._embedded.records.map((tx) => ({
      id: tx.id,
      hash: tx.hash,
      timestamp: tx.created_at,
      sourceAccount: tx.source_account,
      operationCount: tx.operation_count,
      successful: tx.successful,
      ledger: tx.ledger,
      memo: tx.memo,
      memoType: tx.memo_type,
      feeCharged: Number(tx.fee_charged),
    }));

    const nextCursor = data._embedded.records.at(-1)?.paging_token ?? null;

    return {
      transactions,
      cursor: nextCursor,
      hasNext: Boolean(data._links.next),
    };
  } catch (error) {
    console.error("Error fetching Stellar transactions:", error);
    throw new Error("Failed to fetch transactions from Stellar network");
  }
}

export async function fetchAcc(pubkey: string) {
  try {
    const response = await fetch(`${HORIZON_URL}/accounts/${pubkey}`);

    if (!response.ok) {
      throw new Error(`Failed to fetch account: ${response.statusText}`);
    }

    const accountData = await response.json();

    // Extract native XLM balance
    const xlmBalance = accountData.balances.find(
      (balance: any) => balance.asset_type === "native",
    );

    return {
      id: accountData.id,
      sequence: accountData.sequence,
      balance: xlmBalance?.balance || "0",
      balances: accountData.balances,
      subentryCount: accountData.subentry_count,
      numSponsoring: accountData.num_sponsoring,
      numSponsored: accountData.num_sponsored,
    };
  } catch (error) {
    console.error("Error fetching Stellar account:", error);
    throw new Error("Failed to fetch account from Stellar network");
  }
}
