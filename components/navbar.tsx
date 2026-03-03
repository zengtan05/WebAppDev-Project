// components/Navbar.tsx
"use client";

import { useSession, signOut } from "next-auth/react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LogOut, User, ChevronDown, Loader2 } from "lucide-react";
import { usePnL } from "@/lib/pnl-context";
import { useMemo } from "react";

export default function Navbar() {
  const { data: session, status } = useSession();
  const { data: pnlData, loading: pnlLoading } = usePnL();

  // --- 顯示邏輯核心 ---

  // 1. 決定要顯示的「權益 (Equity)」
  // 優先顯示 SSE 推送的即時權益，如果還沒載入，則顯示 Session 中的靜態餘額
  const displayEquity = useMemo(() => {
    if (pnlData) return pnlData.equity;
    return 0;
  }, [pnlData, session]);

  // 2. 決定「損益 (PnL)」文字與顏色
  const { pnlText, pnlColor } = useMemo(() => {
    const pnl = pnlData?.totalUnrealizedPnl || 0;

    // 如果正在載入且沒有資料，顯示灰色
    if (pnlLoading && !pnlData) {
      return { pnlText: "...", pnlColor: "text-gray-400" };
    }

    const text = pnl >= 0 ? `+${pnl.toFixed(2)}` : pnl.toFixed(2);
    const color =
      pnl > 0 ? "text-green-600" : pnl < 0 ? "text-red-600" : "text-gray-500";

    return { pnlText: text, pnlColor: color };
  }, [pnlData, pnlLoading]);

  if (status === "loading") {
    return <div className="bg-white shadow-sm border-b h-16" />;
  }

  return (
    <nav className="bg-white shadow-sm border-b sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center">
            <Link href="/" className="text-xl font-bold text-gray-900">
              價差投資 App
            </Link>
          </div>

          <div className="flex items-center space-x-6">
            <DropdownMenu>
              <DropdownMenuTrigger className="flex items-center text-gray-600 hover:text-gray-900">
                市場 <ChevronDown className="ml-1 h-4 w-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {["crypto", "commodities", "stocks", "etf", "forex"].map(
                  (m) => (
                    <DropdownMenuItem key={m} asChild>
                      <Link
                        href={`/market/${m}`}
                        className="w-full cursor-pointer"
                      >
                        {m === "crypto" && "加密貨幣"}
                        {m === "commodities" && "商品期貨"}
                        {m === "stocks" && "股票"}
                        {m === "etf" && "ETF"}
                        {m === "forex" && "外匯"}
                      </Link>
                    </DropdownMenuItem>
                  )
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            <Link href="/about" className="text-gray-600 hover:text-gray-900">
              關於我們
            </Link>

            {session ? (
              <div className="flex items-center space-x-6">
                {/* 資金顯示區塊 */}
                <div className="text-right">
                  <div className="text-xs text-gray-500">帳戶權益</div>

                  {/* 修正：如果完全沒資料且正在載入，顯示轉圈圈，否則顯示數字 */}
                  {status === "authenticated" && !pnlLoading ? (
                    <div className="flex items-baseline gap-2 justify-end">
                      <Link
                        href={`/history`}
                        className="group flex flex-col hover:text-blue-600 transition-colors"
                      >
                        <span className="text-lg font-bold">
                          ${toLocaleString(displayEquity)}
                        </span>
                        <span className={`text-sm font-medium ${pnlColor}`}>
                          ({pnlText})
                        </span>
                      </Link>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-gray-400">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span className="text-sm">連線中...</span>
                    </div>
                  )}
                </div>

                <div className="h-8 w-px bg-gray-300" />

                <span className="text-sm text-gray-600 hidden sm:block">
                  Hi, {session.user?.name || "Trader"}
                </span>

                <Button variant="ghost" size="sm" asChild>
                  <Link href="/profile">
                    <User className="h-4 w-4" />
                  </Link>
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    signOut({
                      callbackUrl: "/", //是這樣搞喔?
                    })
                  }
                >
                  <LogOut className="h-4 w-4 mr-1" />
                  登出
                </Button>
              </div>
            ) : (
              <>
                <Link href="/login">
                  <Button variant="outline">登入</Button>
                </Link>
                <Link href="/register">
                  <Button variant="destructive">註冊</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}

// 工具：數字千分位 + 固定兩位小數
function toLocaleString(num: number): string {
  if (isNaN(num) || num === undefined || num === null) return "0.00";
  return num.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
