"use client";

import { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Slider } from "@/components/ui/slider";
import { Loader2, TrendingUp, TrendingDown } from "lucide-react";
import { toast } from "@/hooks/use-toast";

interface TradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  symbol: string;
  currentPrice: number; // SSE 傳來的原始價格
  defaultAction?: "BUY" | "SELL";
}

export function TradeModal({
  isOpen,
  onClose,
  symbol,
  currentPrice,
  defaultAction = "BUY",
}: TradeModalProps) {
  const [action, setAction] = useState<"BUY" | "SELL">(defaultAction);
  const [amount, setAmount] = useState<number>(1);
  const [leverage, setLeverage] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 止損停利 (以百分比控制，例如 10 代表 10%)
  const [stopLossPercent, setStopLossPercent] = useState<number>(0);
  const [takeProfitPercent, setTakeProfitPercent] = useState<number>(0);

  // 當打開 Modal 時重置狀態
  useEffect(() => {
    if (isOpen) {
      setAction(defaultAction);
      setAmount(1);
      setLeverage(1); // 預設 1 倍
      setStopLossPercent(0); // 0 代表不設定
      setTakeProfitPercent(0);
    }
  }, [isOpen, defaultAction]);

  // --- 計算邏輯 ---

  // 1. 計算含點差的執行價格
  // 規則：做多買貴 (Price * 1.001)，做空賣便宜 (Price * 0.999)
  const executionPrice = useMemo(() => {
    const spread = currentPrice * 0.0005; // 0.1%
    return action === "BUY" ? currentPrice + spread : currentPrice - spread;
  }, [currentPrice, action]);

  // 2. 計算保證金 (Margin) = (價格 * 數量) / 槓桿
  const requiredMargin = useMemo(() => {
    return (executionPrice * amount) / leverage;
  }, [executionPrice, amount, leverage]);

  // 3. 計算具體的止損/止盈價格
  const stopLossPrice = useMemo(() => {
    if (stopLossPercent === 0) return null;
    // 如果是買入，止損價在下方 (Price * (1 - %))
    // 如果是賣出，止損價在上方 (Price * (1 + %))
    const factor = stopLossPercent / 100;
    return action === "BUY"
      ? executionPrice * (1 - factor)
      : executionPrice * (1 + factor);
  }, [executionPrice, stopLossPercent, action]);

  const takeProfitPrice = useMemo(() => {
    if (takeProfitPercent === 0) return null;
    // 如果是買入，止盈價在上方 (Price * (1 + %))
    // 如果是賣出，止盈價在下方 (Price * (1 - %))
    const factor = takeProfitPercent / 100;
    return action === "BUY"
      ? executionPrice * (1 + factor)
      : executionPrice * (1 - factor);
  }, [executionPrice, takeProfitPercent, action]);

  // --- 送出交易 ---
  const handleTrade = async () => {
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/transaction/open", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol,
          action,
          amount,
          leverage,
          price: executionPrice, // 傳送含點差的價格給後端驗證
          stopLossPrice: stopLossPrice
            ? Number(stopLossPrice.toFixed(2))
            : null,
          takeProfitPrice: takeProfitPrice
            ? Number(takeProfitPrice.toFixed(2))
            : null,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "交易失敗");
      }

      toast({
        title: "訂單已送出",
        description: `${action === "BUY" ? "做多" : "做空"} ${symbol} 成功`,
        variant: "default", // or "success" if configured
      });
      onClose();
      window.location.reload();
    } catch (error: any) {
      toast({
        title: "交易失敗",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isBuy = action === "BUY";

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="flex justify-between items-center">
            <span>{symbol} 交易</span>
          </DialogTitle>
          <DialogDescription>
            目前點差 0.1% • 執行價:{" "}
            <span
              className={`font-bold ${
                isBuy ? "text-green-600" : "text-red-600"
              }`}
            >
              {executionPrice ? (
                executionPrice.toFixed(2)
              ) : (
                <div className="flex items-center gap-2 text-gray-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="text-sm">連線中...</span>
                </div>
              )}
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-6 py-2">
          {/* 買賣方向切換 */}
          <Tabs
            value={action}
            onValueChange={(v) => setAction(v as "BUY" | "SELL")}
            className="w-full"
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger
                value="BUY"
                className="data-[state=active]:bg-green-100 data-[state=active]:text-green-700"
              >
                做多 (Buy)
              </TabsTrigger>
              <TabsTrigger
                value="SELL"
                className="data-[state=active]:bg-red-100 data-[state=active]:text-red-700"
              >
                做空 (Sell)
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {/* 數量與槓桿 */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>數量 (Lot)</Label>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
              />
            </div>
            <div className="space-y-2">
              <Label>槓桿 (x{leverage})</Label>
              {/* 簡單的下拉或輸入，這裡用 Input 模擬 */}
              <Input
                type="number"
                min="1"
                max="200"
                value={leverage}
                onChange={(e) => setLeverage(Number(e.target.value))}
              />
            </div>
          </div>

          {/* 止損設定 (Slider) */}
          <div className="space-y-3 p-3 bg-slate-50 rounded-md border">
            <div className="flex justify-between">
              <Label className="text-xs text-gray-500">止損 (Stop Loss)</Label>
              <span className="text-xs font-mono text-red-500">
                {stopLossPrice ? `$${stopLossPrice.toFixed(2)}` : "未設定"}
                {stopLossPercent > 0 && ` (-${stopLossPercent}%)`}
              </span>
            </div>
            <Slider
              value={[stopLossPercent]}
              onValueChange={(val) => setStopLossPercent(val[0])}
              max={50} // 最多滑到 50%
              step={0.5}
              className="py-2"
            />
          </div>

          {/* 止盈設定 (Slider) */}
          <div className="space-y-3 p-3 bg-slate-50 rounded-md border">
            <div className="flex justify-between">
              <Label className="text-xs text-gray-500">
                止盈 (Take Profit)
              </Label>
              <span className="text-xs font-mono text-green-500">
                {takeProfitPrice ? `$${takeProfitPrice.toFixed(2)}` : "未設定"}
                {takeProfitPercent > 0 && ` (+${takeProfitPercent}%)`}
              </span>
            </div>
            <Slider
              value={[takeProfitPercent]}
              onValueChange={(val) => setTakeProfitPercent(val[0])}
              max={100} // 最多滑到 100%
              step={1}
              className="py-2"
            />
          </div>

          {/* 資訊總結 */}
          <div className="bg-slate-100 p-3 rounded text-sm space-y-1">
            <div className="flex justify-between">
              <span>預估保證金:</span>
              <span className="font-bold">${requiredMargin.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-gray-500 text-xs">
              <span>預估總值:</span>
              <span>${(executionPrice * amount).toFixed(2)}</span>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            取消
          </Button>
          <Button
            className={`flex-1 ${
              isBuy
                ? "bg-green-600 hover:bg-green-700"
                : "bg-red-600 hover:bg-red-700"
            }`}
            onClick={handleTrade}
            disabled={isSubmitting || amount <= 0}
          >
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isBuy ? "確認買入" : "確認賣出"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
