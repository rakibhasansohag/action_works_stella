// ===== Pagination =====
export type HorizonLinks = {
  self: { href: string };
  next?: { href: string };
  prev?: { href: string };
};

export type HorizonEmbedded<T> = {
  records: T[];
};

export type HorizonResponse<T> = {
  _links: HorizonLinks;
  _embedded: HorizonEmbedded<T>;
};

// ===== Transaction =====
export type HorizonTransaction = {
  id: string;
  hash: string;
  created_at: string;
  source_account: string;
  operation_count: number;
  successful: boolean;
  ledger: number;
  memo?: string;
  memo_type: string;
  fee_charged: string;
  paging_token: string;
};

// ===== Normalized (your app format) =====
export type Transaction = {
  id: string;
  hash: string;
  timestamp: string;
  sourceAccount: string;
  operationCount: number;
  successful: boolean;
  ledger: number;
  memo?: string;
  memoType: string;
  feeCharged: number;
};

// ===== Pagination State (frontend usable) =====
export type PaginationState = {
  cursor: string | null;
  hasNext: boolean;
  isLoading: boolean;
};
