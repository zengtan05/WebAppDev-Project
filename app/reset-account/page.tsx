// app/reset-account/page.tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
// 新增 Input 元件
import { Input } from "@/components/ui/input";
import { AlertTriangle, RotateCcw, Loader2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import Link from "next/link";

// 初始餘額設定為 $10,000.00
const INITIAL_BALANCE = 10000.0;

export default function ResetAccountPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [deleteHistory, setDeleteHistory] = useState(false);
  // 新增狀態來管理重設的金額，預設為 $10,000
  const [resetAmount, setResetAmount] = useState<number>(INITIAL_BALANCE);
  const router = useRouter();

  const handleReset = async () => {
    // 1. 檢查金額是否有效
    if (resetAmount <= 0) {
      toast({
        title: "輸入錯誤",
        description: "重設金額必須是一個正數。",
        variant: "destructive",
      });
      return;
    }

    // 2. 根據勾選狀態調整確認訊息
    const confirmMsg = deleteHistory
      ? `確定要重置帳戶至 $${resetAmount.toFixed(
          2
        )} 並「刪除所有紀錄」嗎？此動作將完全清空資料且無法復原。`
      : `確定要重置帳戶至 $${resetAmount.toFixed(
          2
        )} 嗎？所有的持倉將被平倉，此動作無法復原。`;

    if (!confirm(confirmMsg)) return;

    setIsLoading(true);
    try {
      // 3. 修改 fetch，加入 body 傳遞 reset_rec 和 new_balance 參數
      const res = await fetch("/api/user/reset", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          reset_rec: deleteHistory, // 傳遞給後端
          balance: resetAmount, // 傳遞給後端
        }),
      });

      if (!res.ok) throw new Error("重置請求失敗");

      toast({
        title: "重置成功",
        description: deleteHistory
          ? `您的帳戶已完全重置，餘額設定為 $${resetAmount.toFixed(
              2
            )}，所有紀錄已清空。`
          : `您的帳戶餘額已恢復為 $${resetAmount.toFixed(2)}，所有持倉已清空。`,
      });

      window.location.href = "/dashboard";
    } catch (error) {
      toast({
        title: "錯誤",
        description: "重置帳戶時發生問題，請稍後再試。",
        variant: "destructive",
      });
      setIsLoading(false);
    }
  };

  // 處理輸入框變動的函式
  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // 將輸入值轉換為浮點數，若無法轉換則設為 0
    const value = parseFloat(e.target.value);
    // 只在值有效（非 NaN 且大於 0）時更新狀態
    if (!isNaN(value) && value > 0) {
      setResetAmount(value);
    } else if (e.target.value === "") {
      // 允許清空輸入框，但實際重置時會檢查 resetAmount > 0
      setResetAmount(0);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <Card className="w-full max-w-md border-red-200 shadow-lg">
        <CardHeader className="text-center">
          <div className="mx-auto bg-red-100 p-3 rounded-full w-fit mb-4">
            <RotateCcw className="h-8 w-8 text-red-600" />
          </div>
          <CardTitle className="text-2xl text-red-700">重置模擬帳戶</CardTitle>
          <CardDescription>
            此操作將會重置您的餘額至您指定的新金額
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* 新增金額輸入區塊 */}
          <div className="space-y-2">
            <Label htmlFor="reset-amount" className="text-base font-semibold">
              重設後的新帳戶餘額 (USD)
            </Label>
            <Input
              id="reset-amount"
              type="number"
              // 限制只能輸入正數
              min="1"
              step="0.01"
              value={resetAmount > 0 ? resetAmount.toString() : ""}
              onChange={handleAmountChange}
              placeholder={INITIAL_BALANCE.toFixed(2)}
              className="text-lg p-6"
            />
            {/* 錯誤提示 */}
            {resetAmount <= 0 && (
              <p className="text-xs text-red-500">新餘額必須大於 $0.00</p>
            )}
          </div>
          {/* 結束金額輸入區塊 */}

          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>警告：此動作無法復原</AlertTitle>
            <AlertDescription>
              您的帳戶餘額將被強制設定為您輸入的新金額 (目前為{" "}
              <strong>${resetAmount.toFixed(2)}</strong>)。
              所有目前「進行中」的交易將被強制平倉。
            </AlertDescription>
          </Alert>

          {/* 勾選選項區塊 */}
          <div className="flex items-start space-x-2 border p-3 rounded-md bg-white">
            <Checkbox
              id="delete-history"
              checked={deleteHistory}
              onCheckedChange={(checked) =>
                setDeleteHistory(checked as boolean)
              }
            />
            <div className="grid gap-1.5 leading-none">
              <Label
                htmlFor="delete-history"
                className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
              >
                同時刪除所有歷史交易紀錄
              </Label>
              <p className="text-xs text-muted-foreground">
                若勾選，過去所有的交易盈虧紀錄將一併被永久刪除。
              </p>
            </div>
          </div>

          <div className="text-sm text-gray-500 text-center">
            這是一個模擬交易功能，當您虧損過多或想要重新測試策略時可以使用。
          </div>
        </CardContent>

        <CardFooter className="flex flex-col gap-3">
          <Button
            variant="destructive"
            className="w-full"
            onClick={handleReset}
            disabled={isLoading || resetAmount <= 0} // 新增檢查 resetAmount 是否有效
          >
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {/* 按鈕文字動態變化 */}
            {deleteHistory
              ? `確認重置至 $${resetAmount.toFixed(2)} 並刪除紀錄`
              : `確認重置帳戶至 $${resetAmount.toFixed(2)}`}
          </Button>

          <Link href="/dashboard" className="w-full">
            <Button variant="outline" className="w-full" disabled={isLoading}>
              取消，返回儀表板
            </Button>
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}
