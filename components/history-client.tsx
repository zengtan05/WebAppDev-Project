// components/history-client.tsx
"use client";

import { useState } from "react";
import Link from "next/link";
import { usePnL } from "@/lib/pnl-context";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  TrendingUp,
  TrendingDown,
  Settings2,
  ExternalLink,
  Pencil,
} from "lucide-react";
import { EditPositionModal } from "./EditPositionModal";
import { ClosePositionModal } from "./ClosePositionModal"; // 新增

export default function HistoryClient({
  initialOpenTrades,
}: {
  initialOpenTrades: any[];
}) {
  const { data: pnlData, loading } = usePnL();
  const [editingPosition, setEditingPosition] = useState<any | null>(null);
  const [closingPosition, setClosingPosition] = useState<any | null>(null); // 新增

  const liveHoldings =
    pnlData?.holdings.reduce((map: any, h: any) => {
      map[h.transactionId] = h;
      return map;
    }, {}) || {};

  if (loading && !pnlData) {
    return (
      <div className="text-center py-8 text-gray-500">
        連線即時報價系統中...
      </div>
    );
  }

  return (
    <>
      <div className="rounded-md border bg-white overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>標的</TableHead>
              <TableHead>方向</TableHead>
              <TableHead>數量</TableHead>
              <TableHead>進場價</TableHead>
              <TableHead>現價</TableHead>
              <TableHead>未實現盈虧</TableHead>
              <TableHead>止損 / 止盈</TableHead> {/* 修改標題 */}
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {initialOpenTrades.map((t) => {
              const live = liveHoldings[t.id];
              // 整合靜態資料與即時資料，傳給 Modal 使用
              const mergedPosition = {
                ...t,
                latestPrice: live?.latestPrice || t.entryPrice,
                unrealizedPnl: live?.unrealizedPnl || 0,
                unrealizedPnlPct: live?.unrealizedPnlPct || 0,
              };

              const isProfit = mergedPosition.unrealizedPnl >= 0;

              return (
                <TableRow key={t.id}>
                  <TableCell className="font-medium">
                    <Link
                      href={`/target/${t.target.symbol}`}
                      className="group flex flex-col hover:text-blue-600 transition-colors"
                    >
                      <div className="flex items-center gap-1">
                        {t.target.symbol}
                        <ExternalLink className="h-3 w-3 opacity-0 group-hover:opacity-100" />
                      </div>
                      <span className="text-xs text-gray-500">
                        {t.target.name}
                      </span>
                    </Link>
                  </TableCell>

                  <TableCell>
                    <Badge
                      variant={t.type === "BUY" ? "default" : "destructive"}
                    >
                      {t.type === "BUY" ? "做多" : "做空"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {Number(t.amount).toLocaleString()}{" "}
                    <span className="text-xs text-gray-400">x{t.leverage}</span>
                  </TableCell>
                  <TableCell>${Number(t.entryPrice).toFixed(2)}</TableCell>
                  <TableCell className="font-mono font-medium">
                    ${Number(mergedPosition.latestPrice).toFixed(2)}
                  </TableCell>

                  <TableCell
                    className={isProfit ? "text-green-600" : "text-red-600"}
                  >
                    <div className="flex flex-col">
                      <div className="flex items-center gap-1 font-bold">
                        {isProfit ? (
                          <TrendingUp className="h-4 w-4" />
                        ) : (
                          <TrendingDown className="h-4 w-4" />
                        )}
                        ${Math.abs(mergedPosition.unrealizedPnl).toFixed(2)}
                      </div>
                      <span className="text-xs">
                        ({mergedPosition.unrealizedPnlPct.toFixed(2)}%)
                      </span>
                    </div>
                  </TableCell>

                  {/* 修改：將編輯按鈕整合進 SL/TP 欄位 */}
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div className="text-xs text-gray-500 flex flex-col gap-1">
                        <div className="flex items-center justify-between min-w-[80px]">
                          <span>SL:</span>
                          <span
                            className={
                              t.stopLossPrice
                                ? "text-red-600 font-mono"
                                : "text-gray-300"
                            }
                          >
                            {t.stopLossPrice ? `$${t.stopLossPrice}` : "--"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between min-w-[80px]">
                          <span>TP:</span>
                          <span
                            className={
                              t.takeProfitPrice
                                ? "text-green-600 font-mono"
                                : "text-gray-300"
                            }
                          >
                            {t.takeProfitPrice ? `$${t.takeProfitPrice}` : "--"}
                          </span>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 hover:bg-gray-100"
                        onClick={() => setEditingPosition(mergedPosition)}
                      >
                        <Pencil className="h-3.5 w-3.5 text-gray-500" />
                      </Button>
                    </div>
                  </TableCell>

                  {/* 修改：操作欄位改為平倉按鈕 */}
                  <TableCell className="text-right">
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => setClosingPosition(mergedPosition)}
                    >
                      平倉
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* 編輯 SL/TP Modal */}
      {editingPosition && (
        <EditPositionModal
          isOpen={!!editingPosition}
          onClose={() => setEditingPosition(null)}
          position={editingPosition}
        />
      )}

      {/* 確認平倉 Modal */}
      {closingPosition && (
        <ClosePositionModal
          isOpen={!!closingPosition}
          onClose={() => setClosingPosition(null)}
          position={closingPosition}
        />
      )}
    </>
  );
}
