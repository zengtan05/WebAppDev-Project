// components/dashboard-equity.tsx
"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { usePnL } from "@/lib/pnl-context";
import { Loader2, Wallet } from "lucide-react";

export function DashboardEquity({
  initialBalance,
}: {
  initialBalance: number;
}) {
  const { data: pnlData, loading } = usePnL();

  // 優先顯示 SSE 推播的 equity，還沒連上時顯示 session 裡的靜態 balance
  const displayEquity = pnlData ? pnlData.equity : 0;
  const pnl = pnlData ? pnlData.totalUnrealizedPnl : 0;

  const isProfit = pnl >= 0;

  return (
    <Card className="bg-white shadow rounded-lg w-full max-w-xs border-l-4 border-l-blue-600">
      <CardContent className="p-4 flex flex-col">
        <CardHeader className="p-0 pb-2 flex flex-row justify-between items-center space-y-0">
          <CardTitle className="text-sm font-medium text-gray-500 flex items-center gap-2">
            <Wallet className="h-4 w-4" />
            帳戶權益 (Equity)
          </CardTitle>
          {loading && !pnlData && (
            <Loader2 className="h-3 w-3 animate-spin text-gray-400" />
          )}
        </CardHeader>

        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold text-gray-900">
            $
            {displayEquity.toLocaleString(undefined, {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </span>
        </div>

        {/* 顯示未實現損益的小字 */}
        <div
          className={`text-xs font-medium mt-1 ${
            isProfit ? "text-green-600" : "text-red-600"
          }`}
        >
          未實現損益: {isProfit ? "+" : ""}
          {pnl.toFixed(2)}
        </div>
      </CardContent>
    </Card>
  );
}
