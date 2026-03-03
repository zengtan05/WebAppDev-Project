// app/api/open/realtime/route.ts
import { subscribe, fetchLatestPrice } from "@/lib/finnhub-websocket"; // 假設你有 export fetchLatestPrice
import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma"; // 確保引入 prisma

// 定義回傳給前端的資料結構
type HoldingPayload = {
  transactionId: string;
  symbol: string;
  type: "buy" | "sell";
  amount: number;
  leverage: number;
  entryPrice: number;
  latestPrice: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
};

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return new Response("Unauthorized", { status: 401 });
  }
  const userId = session.user.id;

  const stream = new ReadableStream({
    async start(controller) {
      // 1. 從 User 表同時抓取「餘額」與「未平倉交易」
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          balance: true, // 這是使用者的現金餘額 (Cash)
          transactions: {
            where: { status: "OPEN" },
            select: {
              id: true,
              type: true,
              amount: true,
              leverage: true,
              entryPrice: true,
              target: {
                select: { symbol: true },
              },
            },
          },
        },
      });

      if (!user) {
        controller.close();
        return;
      }

      // 基礎現金餘額 (如果不進行任何交易，錢包裡的錢)
      const baseBalance = user.balance;

      // 2. 轉成 Map 快取交易資訊（靜態資料，不會變）
      // key: transactionId
      const holdings = new Map(
        user.transactions.map((t) => [
          t.id,
          {
            symbol: t.target.symbol,
            type: t.type as "BUY" | "SELL",
            amount: t.amount,
            leverage: t.leverage,
            entryPrice: t.entryPrice,
          },
        ])
      );

      // 3. 建立價格快取 (Price Cache)
      // key: symbol, value: current price
      // 這是為了計算總權益時，能拿到那些「這一秒沒有變動」的標的價格
      const priceCache = new Map<string, number>();

      // 初始化價格快取 (避免一開始價格是 0)
      // 這一步是選用的，但建議加上，否則一開始顯示的損益會不準確
      // 您可以從 global.latestPrices 讀取，或者等待第一次 WebSocket 推送
      for (const h of holdings.values()) {
        if (!priceCache.has(h.symbol)) {
          // 這裡可以呼叫一個同步的 helper 或者是先設為 entryPrice 暫代
          priceCache.set(h.symbol, h.entryPrice);
        }
      }

      // 用來控制推送頻率 (Debounce/Throttle)
      const lastPushTimes = new Map<string, number>();

      const send = (data: {
        symbol: string;
        price: number;
        timeStamp: Date;
      }) => {
        // 4. 更新該標的的最新價格到快取中
        priceCache.set(data.symbol, data.price);

        // 檢查是否需要推送 (簡單的 Throttle: 同一標的 1秒內不重複推)
        // 註：如果您希望總權益非常即時，可以移除這段，但前端負擔會變大
        if (
          lastPushTimes.has(data.symbol) &&
          Date.now() - lastPushTimes.get(data.symbol)! < 500 // 0.5秒
        ) {
          return;
        }
        lastPushTimes.set(data.symbol, Date.now());

        // 5. 計算所有持倉的損益 (使用 priceCache)
        const holdingList: HoldingPayload[] = [];
        let totalUnrealizedPnl = 0;

        for (const [txId, h] of holdings) {
          // 重點修正：這裡必須從 cache 拿對應 symbol 的價格
          // 如果 cache 還沒收到價格，暫時用進場價 (Pnl = 0)
          const currentPrice = priceCache.get(h.symbol) || h.entryPrice;

          const diff =
            h.type === "BUY"
              ? currentPrice - h.entryPrice
              : h.entryPrice - currentPrice;

          const unrealized = diff * h.amount; // 加上槓桿

          const pct =
            h.entryPrice !== 0
              ? (unrealized / (h.entryPrice * h.amount)) * 100 // 修正：分母通常是 本金 (名目價值/槓桿)，這裡簡化算報酬率
              : 0;
          // 註：通常報酬率計算看您定義，如果是保證金報酬率，分母要是 (entryPrice * amount / leverage)

          holdingList.push({
            transactionId: txId,
            symbol: h.symbol,
            type: h.type,
            amount: h.amount,
            leverage: h.leverage,
            entryPrice: h.entryPrice,
            latestPrice: currentPrice,
            unrealizedPnl: Number(unrealized.toFixed(2)),
            unrealizedPnlPct: Number(pct.toFixed(2)),
          });

          totalUnrealizedPnl += unrealized;
        }

        // 6. 計算即時帳戶權益 (Equity)
        const currentEquity = baseBalance + totalUnrealizedPnl;

        const payload = {
          equity: Number(currentEquity.toFixed(2)), // 您的目標：即時帳戶餘額
          balance: baseBalance, // 原始現金 (可選)
          totalUnrealizedPnl: Number(totalUnrealizedPnl.toFixed(2)),
          holdings: holdingList,
          updatedAt: new Date().toISOString(),
        };

        controller.enqueue(`data: ${JSON.stringify(payload)}\n\n`);
      };

      // 訂閱 Finnhub
      const unsubscribe = subscribe(send);

      // 連線關閉時清理
      req.signal.addEventListener("abort", () => {
        unsubscribe();
        controller.close();
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
