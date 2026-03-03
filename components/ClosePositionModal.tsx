// components/ClosePositionModal.tsx
"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { Loader2, TrendingUp, TrendingDown, AlertTriangle } from "lucide-react";

interface ClosePositionModalProps {
  isOpen: boolean;
  onClose: () => void;
  position: any; // 包含即時價格與損益的資料
}

export function ClosePositionModal({
  isOpen,
  onClose,
  position,
}: ClosePositionModalProps) {
  const [isLoading, setIsLoading] = useState(false);

  // 計算預估數值 (以前端看到的即時價格為準)
  const isProfit = position.unrealizedPnl >= 0;
  const pnlColor = isProfit ? "text-green-600" : "text-red-600";

  const handleClosePosition = async () => {
    setIsLoading(true);
    try {
      const response = await fetch("/api/transaction/close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactionId: position.id,
          // 雖然我們傳了價格，但後端為了安全通常會再抓一次最新價格，
          // 或是您可以設計成允許一定程度的滑點 (Slippage)
          clientPrice: position.latestPrice,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "平倉失敗");
      }

      const result = await response.json();

      toast({
        title: "平倉成功",
        description: `已結算 ${
          position.target.symbol
        }，損益: $${result.data.realizedPnl.toFixed(2)}`,
      });

      onClose();
      window.location.reload(); // 重新整理以更新餘額與列表
    } catch (error: any) {
      toast({
        title: "交易失敗",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-yellow-500" />
            確認平倉
          </DialogTitle>
          <DialogDescription>
            您確定要以當前市價平掉此倉位嗎？
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-4">
          <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
            <span className="text-gray-500">交易標的</span>
            <span className="font-bold text-lg">{position.target.symbol}</span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <span className="text-xs text-gray-500">進場價格</span>
              <div className="font-mono">
                ${Number(position.entryPrice).toFixed(2)}
              </div>
            </div>
            <div className="space-y-1">
              <span className="text-xs text-gray-500">當前市價 (預估)</span>
              <div className="font-mono font-bold">
                ${Number(position.latestPrice).toFixed(2)}
              </div>
            </div>
          </div>

          <div className="border-t pt-4 mt-2">
            <div className="flex justify-between items-end">
              <span className="text-sm font-medium text-gray-700">
                預估損益
              </span>
              <div className={`flex flex-col items-end ${pnlColor}`}>
                <div className="flex items-center gap-1 text-2xl font-bold">
                  {isProfit ? (
                    <TrendingUp className="h-6 w-6" />
                  ) : (
                    <TrendingDown className="h-6 w-6" />
                  )}
                  ${Math.abs(position.unrealizedPnl).toFixed(2)}
                </div>
                <span className="text-sm font-medium">
                  {isProfit ? "+" : ""}
                  {position.unrealizedPnlPct}%
                </span>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isLoading}>
            取消
          </Button>
          <Button
            variant="destructive"
            onClick={handleClosePosition}
            disabled={isLoading}
            className="w-full sm:w-auto"
          >
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            確認平倉
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
