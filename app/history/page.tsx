// app/history/page.tsx
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { format } from "date-fns";
import { zhTW } from "date-fns/locale";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  RefreshCw,
  ExternalLink,
  TrendingUp,
  TrendingDown,
  ArrowRight,
} from "lucide-react";

// Client Component：負責處理「進行中」的即時價格更新與「修改停損」Modal
import HistoryClient from "@/components/history-client";

export const metadata = {
  title: "交易紀錄與持倉 - 價差投資 App",
};

export default async function HistoryPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  const userId = session.user.id as string;

  // 從資料庫撈取所有交易，依照時間倒序排列
  const transactions = await prisma.transaction.findMany({
    where: { userId },
    include: {
      target: true, // 必須 include target 才能拿到 symbol 和 name
    },
    orderBy: { createdAt: "desc" },
  });

  // 分類：進行中 vs 已結算
  const openTrades = transactions.filter((t) => t.status === "OPEN");
  const closedTrades = transactions.filter((t) => t.status === "CLOSED");

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">交易紀錄與持倉</h1>
          <p className="text-gray-600 mt-2">管理您的持倉部位與查看歷史績效</p>
        </div>

        <Tabs defaultValue="open" className="space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <TabsList>
              <TabsTrigger value="open">
                進行中 ({openTrades.length})
              </TabsTrigger>
              <TabsTrigger value="closed">
                已結算 ({closedTrades.length})
              </TabsTrigger>
            </TabsList>

            <div className="flex gap-3">
              <Link href="/reset-account">
                <Button variant="destructive">重置帳號金額</Button>
              </Link>
              <Link href="/dashboard">
                <Button variant="outline">返回儀表板</Button>
              </Link>
              <Link href="/market/crypto">
                <Button>前往市場下單</Button>
              </Link>
            </div>
          </div>

          {/* === 分頁 1: 進行中的持倉 === */}
          <TabsContent value="open" className="mt-0">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <span>進行中的部位</span>
                  <div className="flex items-center gap-2 text-sm font-normal text-gray-500">
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    即時監控中
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent>
                {openTrades.length === 0 ? (
                  <div className="text-center py-12 flex flex-col items-center gap-3">
                    <div className="text-gray-500">目前沒有進行中的交易</div>
                    <Link href="/market/crypto">
                      <Button variant="link">
                        去市場看看 <ArrowRight className="ml-1 h-4 w-4" />
                      </Button>
                    </Link>
                  </div>
                ) : (
                  // 將資料傳給 Client Component 處理即時邏輯與 Modal
                  <HistoryClient initialOpenTrades={openTrades} />
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* === 分頁 2: 歷史交易紀錄 === */}
          <TabsContent value="closed" className="mt-0">
            <Card>
              <CardHeader>
                <CardTitle>歷史交易記錄</CardTitle>
              </CardHeader>
              <CardContent>
                {closedTrades.length === 0 ? (
                  <div className="text-center py-12 text-gray-500">
                    還沒有已結算的交易紀錄
                  </div>
                ) : (
                  <div className="rounded-md border overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>標的</TableHead>
                          <TableHead>方向</TableHead>
                          <TableHead>數量</TableHead>
                          <TableHead>進場價</TableHead>
                          <TableHead>出場價</TableHead>
                          <TableHead>已實現盈虧</TableHead>
                          <TableHead>結算時間</TableHead>
                          <TableHead className="text-right">詳情</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {closedTrades.map((t) => (
                          <ClosedTradeRow key={t.id} transaction={t} />
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

// 輔助組件：渲染單筆已結算交易 (Server Component)
function ClosedTradeRow({ transaction }: { transaction: any }) {
  // 簡易損益計算 (如果資料庫 exitPrice 有值)
  // 實際損益建議在平倉時寫入 DB 的 realizedPnl 欄位，這裡假設 DB 結構可能沒有 realizedPnl 欄位，先用算的
  // 但既然是 closed，理想上您的 transaction 表應該要有 `profit` 欄位。這裡假設我們動態算或讀取。

  let pnl = 0;
  if (transaction.exitPrice && transaction.exitPrice > 0) {
    const diff =
      transaction.type === "BUY"
        ? transaction.exitPrice - transaction.entryPrice
        : transaction.entryPrice - transaction.exitPrice;
    pnl = diff * transaction.amount;
  }

  // 如果您已經在 DB 存了 profit 欄位，請改用： const pnl = transaction.profit || 0;

  const isProfit = pnl >= 0;

  return (
    <TableRow>
      <TableCell className="font-medium">
        {/* 功能需求：點擊標的導向詳細頁面 */}
        <Link
          href={`/target/${transaction.target.symbol}`}
          className="group block hover:text-blue-600 transition-colors"
        >
          <div className="flex items-center gap-1">
            {transaction.target.symbol}
            <ExternalLink className="h-3 w-3 opacity-0 group-hover:opacity-100 text-gray-400 group-hover:text-blue-600" />
          </div>
          <div className="text-xs text-gray-500">{transaction.target.name}</div>
        </Link>
      </TableCell>
      <TableCell>
        <Badge variant={transaction.type === "BUY" ? "default" : "destructive"}>
          {transaction.type === "BUY" ? "做多" : "做空"}
        </Badge>
      </TableCell>
      <TableCell>
        {Number(transaction.amount).toLocaleString()}
        {transaction.leverage > 1 && (
          <span className="text-xs text-gray-500 ml-1">
            (x{transaction.leverage})
          </span>
        )}
      </TableCell>
      <TableCell>${Number(transaction.entryPrice).toFixed(2)}</TableCell>
      <TableCell>${Number(transaction.exitPrice || 0).toFixed(2)}</TableCell>
      <TableCell className={isProfit ? "text-green-600" : "text-red-600"}>
        <div className="flex items-center gap-1 font-semibold">
          {isProfit ? (
            <TrendingUp className="h-4 w-4" />
          ) : (
            <TrendingDown className="h-4 w-4" />
          )}
          ${Math.abs(pnl).toFixed(2)}
        </div>
      </TableCell>
      <TableCell>
        {format(
          new Date(
            transaction.closeAt ||
              transaction.updatedAt ||
              transaction.createdAt
          ),
          "yyyy/MM/dd HH:mm",
          { locale: zhTW }
        )}
      </TableCell>
      <TableCell className="text-right">
        <Link href={`/target/${transaction.target.symbol}`}>
          <Button variant="ghost" size="sm">
            查看線圖
          </Button>
        </Link>
      </TableCell>
    </TableRow>
  );
}
