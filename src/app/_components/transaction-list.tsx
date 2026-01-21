"use client";

import { useState } from "react";
import { api } from "~/trpc/react";
import { Card, CardHeader, CardTitle, CardContent } from "~/components/ui/card";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import type {
  StellarTransaction,
  StellarOperation,
} from "~/lib/stellar/trx-api";

const DEFAULT_PUBKEY =
  "GCMTJCWDCE6AVBJMFCYIIPSLISCOTG3W62MMYKQOWBC2M4SJ65DEMUYK";

/* --- safe type-guards for balances (UI) --- */
function isBalanceRecord(b: unknown): b is Record<string, unknown> {
  return (
    typeof b === "object" &&
    b !== null &&
    typeof (b as Record<string, unknown>).asset_type === "string"
  );
}
function getNativeBalanceFromBalances(balances: unknown[] | undefined): string {
  if (!Array.isArray(balances)) return "0";
  for (const b of balances) {
    if (!isBalanceRecord(b)) continue;
    if (b.asset_type === "native") {
      const val = b.balance;
      if (typeof val === "string") return val;
    }
  }
  return "0";
}

export function TransactionList() {
  const [pubKeyInput, setPubKeyInput] = useState(DEFAULT_PUBKEY);
  const [connectedPubKey, setConnectedPubKey] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [selectedTxHash, setSelectedTxHash] = useState<string | null>(null);
  const limit = 20;

  const { data, isLoading, error, isFetching } =
    api.transaction.getAll.useQuery(
      { publicKey: connectedPubKey ?? "", limit, cursor: cursor ?? undefined },
      {
        enabled: !!connectedPubKey,
        staleTime: 60_000,
        refetchOnWindowFocus: false,
      },
    );

  const { data: accountData, isLoading: isAccountLoading } =
    api.transaction.getAcc.useQuery(
      { publicKey: connectedPubKey ?? "" },
      { enabled: !!connectedPubKey, staleTime: 60_000 },
    );

  // details query (enabled when selectedTxHash exists)
  const details = api.transaction.getById.useQuery(
    { id: selectedTxHash ?? "" },
    { enabled: !!selectedTxHash, staleTime: 60_000 },
  );

  const handleConnect = () => {
    if (!pubKeyInput.trim()) return;
    setConnectedPubKey(pubKeyInput.trim());
    setCursor(null);
  };

  const records: StellarTransaction[] = Array.isArray(data?.records)
    ? data.records
    : [];

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <h1 className="text-3xl font-bold">Stellar Transaction History</h1>

        <div className="flex gap-2">
          <input
            type="text"
            value={pubKeyInput}
            onChange={(e) => setPubKeyInput(e.target.value)}
            placeholder="Enter Stellar public key"
            className="border-input bg-background placeholder:text-muted-foreground flex-1 rounded-md border px-3 py-2 text-sm"
          />
          <Button onClick={handleConnect}>Connect</Button>
        </div>
      </div>

      {!connectedPubKey && (
        <div className="text-muted-foreground py-12 text-center">
          Enter a Stellar public key and click Connect to view transaction
          history
        </div>
      )}

      {connectedPubKey && (isLoading || isFetching) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i}>
              <CardHeader>
                <CardTitle>
                  <Skeleton className="h-5 w-40" />
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Skeleton className="mb-2 h-4 w-full" />
                <Skeleton className="mb-2 h-4 w-2/3" />
                <Skeleton className="h-6 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {connectedPubKey && error && (
        <div className="text-destructive py-12 text-center">
          Error loading transactions: {error.message}
        </div>
      )}

      {connectedPubKey && !isLoading && records.length === 0 && (
        <div className="text-muted-foreground py-12 text-center">
          No transactions found for this account.
        </div>
      )}

      {connectedPubKey && records.length > 0 && (
        <>
          <div className="bg-card space-y-2 rounded-lg border p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-muted-foreground text-sm">Account</p>
                <p className="font-mono text-sm">
                  {connectedPubKey.slice(0, 8)}...{connectedPubKey.slice(-8)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-muted-foreground text-sm">XLM Balance</p>
                {isAccountLoading ? (
                  <p className="text-2xl font-bold">Loading...</p>
                ) : (
                  <p className="text-2xl font-bold">
                    {getNativeBalanceFromBalances(accountData?.balances)} XLM
                  </p>
                )}
              </div>
            </div>
          </div>

          <p className="text-muted-foreground">
            Showing {records.length} transactions
          </p>

          <div className="grid gap-4">
            {records.map((tx) => (
              <Card
                key={tx.id}
                className="cursor-pointer transition-shadow hover:shadow-md"
                onClick={() => setSelectedTxHash(tx.hash)}
              >
                <CardHeader>
                  <CardTitle className="font-mono text-sm">
                    {shortHash(tx.hash)}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <Row
                      label="Operations"
                      value={String(tx.operation_count)}
                    />
                    <Row label="Time" value={formatDate(tx.created_at)} />
                    <Row
                      label="Fee"
                      value={`${formatFee(tx.fee_charged)} XLM`}
                    />
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground text-sm">
                        Status
                      </span>
                      <span
                        className={`text-xs font-medium ${tx.successful ? "text-green-600" : "text-red-600"}`}
                      >
                        {tx.successful ? "✓ Success" : "✗ Failed"}
                      </span>
                    </div>
                    {tx.memo && (
                      <div className="text-muted-foreground text-xs">
                        Memo: {String(tx.memo)}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between">
            <div className="flex gap-2">
              <Button
                onClick={() => setCursor(data?.prevCursor ?? null)}
                disabled={!data?.prevCursor}
              >
                Previous
              </Button>
              <Button
                onClick={() => setCursor(data?.nextCursor ?? null)}
                disabled={!data?.nextCursor}
              >
                Next
              </Button>
            </div>
            <div className="text-muted-foreground text-sm">
              {isFetching ? "Updating..." : `Cursor: ${cursor ?? "(latest)"}`}
            </div>
          </div>
        </>
      )}

      {/* Details dialog */}
      <Dialog
        open={!!selectedTxHash}
        onOpenChange={(open) => {
          if (!open) setSelectedTxHash(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Transaction Details</DialogTitle>
          </DialogHeader>

          {details.isLoading ? (
            <div className="p-4">
              <Skeleton className="mb-2 h-6 w-1/2" />
              <Skeleton className="h-4 w-full" />
            </div>
          ) : details.data ? (
            <div className="space-y-4 overflow-hidden">
              {" "}
              {/* Added overflow-hidden to contain children */}
              {/* Transaction Hash */}
              <div>
                <div className="text-sm font-semibold">Transaction Hash</div>
                <div className="bg-muted/50 rounded p-2 font-mono text-xs break-all select-all">
                  {details.data.tx.hash}
                </div>
              </div>
              {/* Source Account - Added min-w-0 and break-all */}
              <div className="min-w-0">
                <div className="text-sm font-semibold">Source Account</div>
                <div className="text-muted-foreground font-mono text-xs break-all">
                  {details.data.tx.source_account}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="font-semibold">Ledger:</span>{" "}
                  {details.data.tx.ledger ?? "-"}
                </div>
                <div>
                  <span className="font-semibold">Time:</span>{" "}
                  {formatDate(details.data.tx.created_at)}
                </div>
                <div className="col-span-2">
                  <span className="font-semibold">Fee:</span>{" "}
                  {formatFee(details.data.tx.fee_charged)} XLM
                </div>
              </div>
              {/* Memo */}
              <div>
                <div className="text-sm font-semibold">Memo</div>
                <div className="text-muted-foreground text-xs break-all">
                  {details.data.tx.memo ?? "-"}
                </div>
              </div>
              {/* Envelope XDR - Use whitespace-pre-wrap for pre tags */}
              <div>
                <div className="text-sm font-semibold">Envelope XDR</div>
                <pre className="bg-muted text-xr max-h-32 overflow-auto rounded p-2 font-mono leading-tight break-all whitespace-pre-wrap">
                  {details.data.tx.envelope_xdr ?? "N/A"}
                </pre>
              </div>
              {/* Operations List */}
              <div>
                <div className="mb-2 text-sm font-semibold">
                  Operations ({details.data.ops.length})
                </div>
                <div className="custom-scrollbar max-h-[40vh] space-y-3 overflow-y-auto pr-2">
                  {details.data.ops.map((op: StellarOperation) => (
                    <div
                      key={op.id}
                      className="bg-muted/30 min-w-0 rounded-md border p-3"
                    >
                      <div className="mb-1 text-[10px] font-bold text-blue-600 uppercase">
                        {op.type.replace(/_/g, " ")}
                      </div>

                      {/* THIS IS THE CRITICAL FIX FOR THE ADDRESSES */}
                      <div className="flex flex-col gap-1 font-mono text-xs">
                        <div className="text-muted-foreground break-all">
                          <span className="text-foreground font-semibold">
                            From:
                          </span>{" "}
                          {op.from ?? op.source_account ?? "-"}
                        </div>
                        <div className="text-muted-foreground/50 text-center font-mono text-lg leading-none">
                          ↓
                        </div>
                        <div className="text-muted-foreground break-all">
                          <span className="text-foreground font-semibold">
                            To:
                          </span>{" "}
                          {op.to ?? "-"}
                        </div>
                      </div>

                      {op.amount && (
                        <div className="mt-2 text-sm font-bold text-green-600">
                          {op.amount}{" "}
                          <span className="text-muted-foreground text-[10px]">
                            XLM
                          </span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 text-center">No details available</div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* helpers */
function shortHash(h: string) {
  return `${h.slice(0, 12)}...${h.slice(-6)}`;
}
function formatDate(s: string) {
  try {
    return new Date(s).toLocaleString();
  } catch {
    return s;
  }
}
function formatFee(fee?: string | number) {
  const num = Number(fee ?? 0);
  if (!Number.isFinite(num)) return String(fee ?? "-");
  return (num / 10_000_000).toFixed(7).replace(/\.?0+$/, "");
}
function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground text-sm">{label}:</span>
      <span className="text-sm font-semibold">{value}</span>
    </div>
  );
}
