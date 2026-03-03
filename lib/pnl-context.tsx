// lib/pnl-context.tsx
"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";

// 對應後端 API 回傳的結構
export type PnLData = {
  equity: number; // 即時帳戶權益 (Balance + PnL)
  balance: number; // 原始現金餘額
  totalUnrealizedPnl: number; // 總未實現損益
  holdings: any[]; // 持倉列表
  updatedAt: string;
};

const PnLContext = createContext<{
  data: PnLData | null;
  loading: boolean;
}>({
  data: null,
  loading: true,
});

export function PnLProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<PnLData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // 連線到新的 SSE API
    const evtSource = new EventSource("/api/realtime/open");

    evtSource.onmessage = (e) => {
      try {
        const parsed: PnLData = JSON.parse(e.data);
        setData(parsed);
        setLoading(false);
        console.log(
          `[PNL UPDATE] Equity: ${parsed.equity}, PnL: ${parsed.totalUnrealizedPnl}`
        );
      } catch (err) {
        console.error("[PNL CONTEXT] Parse error:", err);
      }
    };

    evtSource.onerror = (err) => {
      console.error("[PNL CONTEXT] SSE Error", err);
      evtSource.close();
      // 在此處可以加入重連邏輯，或者讓它保持斷線狀態直到使用者刷新
      setLoading(false);
    };

    return () => {
      evtSource.close();
    };
  }, []);

  return (
    <PnLContext.Provider value={{ data, loading }}>
      {children}
    </PnLContext.Provider>
  );
}

export const usePnL = () => useContext(PnLContext);
