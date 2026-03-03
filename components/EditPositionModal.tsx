// components/EditPositionModal.tsx
"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";

interface EditPositionModalProps {
  isOpen: boolean;
  onClose: () => void;
  position: any; // 傳入當前的倉位資料
}

export function EditPositionModal({
  isOpen,
  onClose,
  position,
}: EditPositionModalProps) {
  const [sl, setSl] = useState<string>(
    position?.stopLossPrice?.toString() || ""
  );
  const [tp, setTp] = useState<string>(
    position?.takeProfitPrice?.toString() || ""
  );
  const [isLoading, setIsLoading] = useState(false);

  const handleSave = async () => {
    setIsLoading(true);
    try {
      const response = await fetch("/api/transaction/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactionId: position.id,
          stopLossPrice: sl ? Number(sl) : null,
          takeProfitPrice: tp ? Number(tp) : null,
        }),
      });

      if (!response.ok) throw new Error("更新失敗");

      toast({ title: "更新成功", description: "止損止盈設定已套用" });
      onClose();
      // 這裡可以選擇 reload 頁面或是依賴 SSE 更新，這裡簡單做 reload 確保資料一致
      window.location.reload();
    } catch (error) {
      toast({
        title: "錯誤",
        description: "無法更新設定",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>調整持倉設定 ({position?.target?.symbol})</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-4 items-center gap-4">
            <Label className="text-right">進場價</Label>
            <span className="col-span-3 font-mono">
              ${Number(position?.entryPrice).toFixed(2)}
            </span>
          </div>
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="sl" className="text-right text-red-600">
              止損價 (SL)
            </Label>
            <Input
              id="sl"
              type="number"
              value={sl}
              placeholder="未設定"
              onChange={(e) => setSl(e.target.value)}
              className="col-span-3"
            />
          </div>
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="tp" className="text-right text-green-600">
              止盈價 (TP)
            </Label>
            <Input
              id="tp"
              type="number"
              value={tp}
              placeholder="未設定"
              onChange={(e) => setTp(e.target.value)}
              className="col-span-3"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isLoading}>
            取消
          </Button>
          <Button onClick={handleSave} disabled={isLoading}>
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            儲存變更
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
