"use client";
import { ArrowRight, ShoppingCart, DollarSign } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import Link from "next/link";
import { TradeModal } from "@/components/TradeModal"; // 引入剛剛建立的 Modal

export function MarketCard({ target }: { target: any }) {
  const [price, setPrice] = useState(0);
  const [change, setChange] = useState(0); // 這裡通常是價格變化或 Volume
  const [isLoading, setIsLoading] = useState(true);

  // 控制 Modal 狀態
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [tradeAction, setTradeAction] = useState<"BUY" | "SELL">("BUY");

  useEffect(() => {
    // 保持原有的 SSE 邏輯不變
    const eventSource = new EventSource(
      `/api/realtime?symbol=${target.symbol}`
    );

    eventSource.onopen = () => {
      setIsLoading(false);
      console.log(`[SSE] ${target.symbol} 連線成功`);
    };

    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.symbol === target.symbol) {
        setPrice(data.price);
        setChange(data.volume);
      }
    };

    eventSource.onerror = (error) => {
      // 避免頻繁 toast 報錯，實際生產環境可以降低 log 級別
      console.log(`SSE Error: ${target.symbol}`);
      eventSource.close();
      setIsLoading(false);
    };

    return () => {
      eventSource.close();
    };
  }, [target.symbol]);

  // 開啟 Modal 的處理函數
  const openTradeModal = (action: "BUY" | "SELL") => {
    if (price <= 0) {
      toast({
        title: "請稍候",
        description: "尚未取得即時報價",
        variant: "destructive",
      });
      return;
    }
    setTradeAction(action);
    setIsModalOpen(true);
  };

  return (
    <>
      <Card className="bg-white shadow-lg hover:shadow-xl transition-shadow">
        <CardHeader className="pb-2">
          <div className="flex justify-between items-start">
            <div>
              <CardTitle className="text-lg font-semibold">
                {target.name}
              </CardTitle>
              <CardDescription>{target.symbol}</CardDescription>
            </div>
            {/* 可以在這裡放 Badge 顯示 24h 漲跌 (如果有資料) */}
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">即時價格</span>
              {isLoading ? (
                <div className="h-7 w-20 bg-gray-200 animate-pulse rounded"></div>
              ) : (
                <span
                  className={`font-bold text-2xl font-mono ${
                    price > 0 ? "text-slate-900" : "text-gray-400"
                  }`}
                >
                  {price > 0 ? `$${price.toFixed(2)}` : "N/A"}
                </span>
              )}
            </div>

            <Separator />

            <div className="flex space-x-2 pt-2">
              <Button
                variant="default"
                className="flex-1 bg-green-600 hover:bg-green-700 text-white"
                onClick={() => openTradeModal("BUY")}
                disabled={isLoading}
              >
                <ShoppingCart className="mr-2 h-4 w-4" />
                做多
              </Button>
              <Button
                variant="destructive"
                className="flex-1 bg-red-600 hover:bg-red-700"
                onClick={() => openTradeModal("SELL")}
                disabled={isLoading}
              >
                <DollarSign className="mr-2 h-4 w-4" />
                做空
              </Button>
            </div>

            <Link href={`/target/${target.id}`} className="block">
              <Button
                variant="ghost"
                className="w-full text-gray-500 hover:text-gray-900"
              >
                查看詳情 <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* 這裡是重點：將 Modal 渲染在 Card 外層 (或是 React Portal) */}
      <TradeModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        symbol={target.symbol}
        currentPrice={price}
        defaultAction={tradeAction}
      />
    </>
  );
}

export function MarketRow({ target }: { target: any }) {
  const [price, setPrice] = useState(0);
  const [change, setChange] = useState(0); // 這裡通常是價格變化或 Volume
  const [isLoading, setIsLoading] = useState(true);

  // 控制 Modal 狀態
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [tradeAction, setTradeAction] = useState<"BUY" | "SELL">("BUY");

  useEffect(() => {
    // 保持原有的 SSE 邏輯不變
    const eventSource = new EventSource(
      `/api/realtime?symbol=${target.symbol}`
    );

    eventSource.onopen = () => {
      setIsLoading(false);
      console.log(`[SSE] ${target.symbol} 連線成功`);
    };

    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.symbol === target.symbol) {
        setPrice(data.price);
        setChange(data.volume);
      }
    };

    eventSource.onerror = (error) => {
      // 避免頻繁 toast 報錯，實際生產環境可以降低 log 級別
      console.error(`SSE Error: ${target.symbol}`);
      eventSource.close();
      setIsLoading(false);
    };

    return () => {
      eventSource.close();
    };
  }, [target.symbol]);

  // 開啟 Modal 的處理函數
  const openTradeModal = (action: "BUY" | "SELL") => {
    if (price <= 0) {
      toast({
        title: "請稍候",
        description: "尚未取得即時報價",
        variant: "destructive",
      });
      return;
    }
    setTradeAction(action);
    setIsModalOpen(true);
  };

  return (
    <>
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center space-x-4">
            <div className="flex-shrink-0 w-1/2">
              <div className="flex items-baseline space-x-2">
                <span className="font-bold text-2xl text-gray-600">
                  即時價格:{" "}
                </span>
                {isLoading ? (
                  // 確保 loading 狀態也與價格大小相似
                  <div className="h-7 w-20 bg-gray-200 animate-pulse rounded"></div>
                ) : (
                  <span
                    className={`font-bold text-2xl font-mono ${
                      price > 0 ? "text-slate-900" : "text-gray-400"
                    }`}
                  >
                    {price > 0 ? `$${price.toFixed(2)}` : "N/A"}
                  </span>
                )}
              </div>
            </div>
            <div className="flex-1 flex space-x-2">
              <Button
                variant="default"
                className="flex-1 bg-green-600 hover:bg-green-700 text-white"
                onClick={() => openTradeModal("BUY")}
                disabled={isLoading}
              >
                <ShoppingCart className="mr-2 h-4 w-4" />
                做多
              </Button>
              <Button
                variant="destructive"
                className="flex-1 bg-red-600 hover:bg-red-700"
                onClick={() => openTradeModal("SELL")}
                disabled={isLoading}
              >
                <DollarSign className="mr-2 h-4 w-4" />
                做空
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Modal 保持不變 */}
      <TradeModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        symbol={target.symbol}
        currentPrice={price}
        defaultAction={tradeAction}
      />
    </>
  );
}
