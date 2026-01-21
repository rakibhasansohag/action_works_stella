const HORIZON_URL = "https://horizon.stellar.org";

/* --- Types --- */
export type StellarTransaction = {
  id: string;
  hash: string;
  created_at: string;
  source_account: string;
  operation_count: number;
  successful: boolean;
  ledger?: number;
  memo?: string | null;
  memo_type?: string | null;
  fee_charged?: string;
};

export type StellarTransactionDetail = StellarTransaction & {
  envelope_xdr?: string;
  result_xdr?: string;
};

export type StellarOperation = {
  id: string;
  type: string;
  source_account?: string;
  from?: string;
  to?: string;
  amount?: string;
  asset_type?: string;
  // keep other fields optional and typed as strings if present
};

export type FetchTransactionsResult = {
  records: StellarTransaction[];
  nextCursor: string | null;
  prevCursor: string | null;
  rawCount: number;
};

/* --- Guards / helpers --- */
function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}
function getString(
  rec: Record<string, unknown>,
  key: string,
): string | undefined {
  const v = rec[key];
  return typeof v === "string" ? v : undefined;
}
function getNumber(
  rec: Record<string, unknown>,
  key: string,
): number | undefined {
  const v = rec[key];
  if (typeof v === "number") return v;
  if (typeof v === "string" && v.trim() !== "") {
    const parsed = Number(v);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function parseTransactionRecord(
  rec: Record<string, unknown>,
): StellarTransaction | null {
  const id = getString(rec, "id");
  const hash = getString(rec, "hash");
  const created_at = getString(rec, "created_at");
  const source_account = getString(rec, "source_account");
  const operation_count = getNumber(rec, "operation_count");
  const successfulRaw = rec.successful;
  const successful =
    typeof successfulRaw === "boolean" ? successfulRaw : undefined;

  if (
    !id ||
    !hash ||
    !created_at ||
    !source_account ||
    operation_count === undefined ||
    successful === undefined
  ) {
    return null;
  }

  const ledger = getNumber(rec, "ledger") ?? undefined;
  const memo = getString(rec, "memo") ?? undefined;
  const memo_type = getString(rec, "memo_type") ?? undefined;
  const fee_charged = getString(rec, "fee_charged") ?? undefined;

  return {
    id,
    hash,
    created_at,
    source_account,
    operation_count,
    successful,
    ledger,
    memo,
    memo_type,
    fee_charged,
  };
}

function parseOperationRecord(
  rec: Record<string, unknown>,
): StellarOperation | null {
  const id = getString(rec, "id");
  const type = getString(rec, "type") ?? getString(rec, "operation_type");
  if (!id || !type) return null;

  const source_account =
    getString(rec, "source_account") ?? getString(rec, "sourceAccount");
  const from = getString(rec, "from");
  const to = getString(rec, "to") ?? getString(rec, "toAccount");
  const amount = getString(rec, "amount");
  const asset_type =
    getString(rec, "asset_type") ?? getString(rec, "assetType");

  return {
    id,
    type,
    source_account,
    from,
    to,
    amount,
    asset_type,
  };
}

/* --- fetch transactions (cursor-aware) --- */
export async function fetchStellarTransactionsForAccount(
  pubKey: string,
  limit = 20,
  cursor = "",
): Promise<FetchTransactionsResult> {
  const url = new URL(`${HORIZON_URL}/accounts/${pubKey}/transactions`);
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("order", "desc");
  if (cursor) url.searchParams.set("cursor", cursor);

  const res = await fetch(url.toString());
  if (!res.ok)
    throw new Error(`Horizon error: ${res.status} ${res.statusText}`);
  const json = (await res.json()) as unknown;
  if (!isRecord(json)) throw new Error("Unexpected horizon response");

  const embedded = json._embedded;
  const rawRecords =
    isRecord(embedded) && Array.isArray(embedded.records)
      ? (embedded.records as unknown[])
      : [];

  const records = rawRecords
    .filter(isRecord)
    .map((r) => parseTransactionRecord(r))
    .filter((t): t is StellarTransaction => t !== null);

  const links = json._links;
  const nextHref =
    isRecord(links) && isRecord(links.next)
      ? (getString(links.next, "href") ?? null)
      : null;
  const prevHref =
    isRecord(links) && isRecord(links.prev)
      ? (getString(links.prev, "href") ?? null)
      : null;

  const extractCursor = (href: string | null): string | null => {
    if (!href) return null;
    try {
      const u = new URL(href);
      return u.searchParams.get("cursor");
    } catch {
      return null;
    }
  };

  return {
    records,
    nextCursor: extractCursor(nextHref),
    prevCursor: extractCursor(prevHref),
    rawCount: records.length,
  };
}

/* --- fetch single transaction by id (detail) --- */
export async function fetchStellarTransactionById(
  txId: string,
): Promise<StellarTransactionDetail> {
  const res = await fetch(`${HORIZON_URL}/transactions/${txId}`);
  if (!res.ok)
    throw new Error(`Failed to fetch transaction ${txId}: ${res.statusText}`);
  const json = (await res.json()) as unknown;
  if (!isRecord(json)) throw new Error("Unexpected transaction response");

  const base = parseTransactionRecord(json);
  // parseTransactionRecord expects fields like id/hash etc. But the transaction endpoint returns hash/id/...
  // If parseTransactionRecord returned null, still try to construct a detail object with safe reads.
  const envelope_xdr = getString(json, "envelope_xdr") ?? undefined;
  const result_xdr = getString(json, "result_xdr") ?? undefined;

  if (base) {
    return {
      ...base,
      envelope_xdr,
      result_xdr,
    };
  }

  // fallback construction
  const id = getString(json, "id") ?? "";
  const hash = getString(json, "hash") ?? id;
  const created_at = getString(json, "created_at") ?? new Date().toISOString();
  const source_account = getString(json, "source_account") ?? "";
  const operation_count = getNumber(json, "operation_count") ?? 0;
  const successfulRaw = json.successful;
  const successful = typeof successfulRaw === "boolean" ? successfulRaw : false;

  return {
    id,
    hash,
    created_at,
    source_account,
    operation_count,
    successful,
    envelope_xdr,
    result_xdr,
    ledger: getNumber(json, "ledger") ?? undefined,
    memo: getString(json, "memo") ?? undefined,
    memo_type: getString(json, "memo_type") ?? undefined,
    fee_charged: getString(json, "fee_charged") ?? undefined,
  };
}

/* --- fetch operations for a transaction --- */
export async function fetchStellarOperationsForTransaction(
  txId: string,
  limit = 200,
  cursor = "",
): Promise<{ records: StellarOperation[] }> {
  const url = new URL(`${HORIZON_URL}/transactions/${txId}/operations`);
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("order", "asc");
  if (cursor) url.searchParams.set("cursor", cursor);

  const res = await fetch(url.toString());
  if (!res.ok)
    throw new Error(
      `Failed to fetch operations for ${txId}: ${res.statusText}`,
    );
  const json = (await res.json()) as unknown;
  if (!isRecord(json)) throw new Error("Unexpected operations response");

  const embedded = json._embedded;
  const raw =
    isRecord(embedded) && Array.isArray(embedded.records)
      ? (embedded.records as unknown[])
      : [];

  const records = raw
    .filter(isRecord)
    .map((r) => parseOperationRecord(r))
    .filter((o): o is StellarOperation => o !== null);

  return { records };
}

/* --- account fetcher (typed) --- */
export type AccountData = {
  id: string;
  sequence: string;
  balance: string;
  balances: unknown[]; // leave as unknown[] but we'll read safely in UI
  subentryCount: number;
  numSponsoring: number;
  numSponsored: number;
};

export async function fetchAcc(pubkey: string): Promise<AccountData> {
  const res = await fetch(`${HORIZON_URL}/accounts/${pubkey}`);
  if (!res.ok)
    throw new Error(`Failed to fetch account: ${res.status} ${res.statusText}`);
  const json = (await res.json()) as unknown;
  if (!isRecord(json)) throw new Error("Unexpected account response");

  const balances = Array.isArray(json.balances)
    ? (json.balances as unknown[])
    : [];
  const native = balances.find((b) => {
    if (!isRecord(b)) return false;
    const rec = b;
    return getString(rec, "asset_type") === "native";
  });
  const balanceStr = isRecord(native)
    ? (getString(native, "balance") ?? "0")
    : "0";

  return {
    id: String(json.id),
    sequence: String(json.sequence),
    balance: balanceStr,
    balances,
    subentryCount: Number(json.subentry_count ?? 0),
    numSponsoring: Number(json.num_sponsoring ?? 0),
    numSponsored: Number(json.num_sponsored ?? 0),
  };
}
