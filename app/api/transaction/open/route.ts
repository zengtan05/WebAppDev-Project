// app/api/trade/route.ts
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";
import {
  fetchLatestPrice,
  addPositionToMemory, // 務必確認 finnhub-websocket.ts 有匯出此函數
} from "@/lib/finnhub-websocket";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "未授權，請先登入" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const {
      symbol,
      action,
      amount,
      leverage = 1,
      stopLossPrice,
      takeProfitPrice,
    } = body;

    // 1. 驗證輸入參數
    if (!symbol || !amount || amount <= 0 || leverage <= 0) {
      return NextResponse.json({ error: "無效的交易參數" }, { status: 400 });
    }

    // 2. 獲取投資標的資訊 (確認存在並取得 ID)
    const target = await prisma.investmentTarget.findUnique({
      where: { symbol },
    });

    if (!target) {
      return NextResponse.json({ error: "找不到該投資標的" }, { status: 404 });
    }

    // 3. 獲取伺服器端最新價格 (避免前端竄改)
    // 這裡從 WebSocket 快取拿價格，確保跟即時監控一致
    const priceData = await fetchLatestPrice(symbol);
    if (!priceData || priceData.price <= 0) {
      return NextResponse.json(
        { error: "暫時無法獲取市場價格，請稍後再試" },
        { status: 503 }
      );
    }

    // 4. 計算執行價格 (加入 0.1% 點差)
    // BUY: 買貴 (Price * 1.001)
    // SELL: 賣便宜 (Price * 0.999)
    const spreadRate = 0.0005;
    const executionPrice =
      action === "BUY"
        ? priceData.price * (1 + spreadRate)
        : priceData.price * (1 - spreadRate);

    // 5. 檢查保證金是否足夠
    const requiredMargin = (executionPrice * amount) / leverage;

    // 查詢使用者當前餘額與已用保證金
    // 注意：更嚴謹的做法是計算 (權益 - 已用保證金)，這裡簡化為檢查 (餘額 - 已用保證金)
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      include: {
        transactions: {
          where: { status: "OPEN" },
        },
      },
    });

    if (!user)
      return NextResponse.json({ error: "使用者不存在" }, { status: 404 });

    // 計算目前已佔用的保證金
    const currentUsedMargin = user.transactions.reduce((sum, t) => {
      return sum + (t.entryPrice * t.amount) / t.leverage;
    }, 0);

    // 簡易風控：如果 (目前已用 + 新單需求) > 帳戶餘額，則拒絕
    // (這是一個保守的檢查，確保使用者不會開超過本金槓桿極限的單)
    if (currentUsedMargin + requiredMargin > user.balance) {
      return NextResponse.json(
        {
          error: `保證金不足。可用餘額: ${(
            user.balance - currentUsedMargin
          ).toFixed(2)}, 需要: ${requiredMargin.toFixed(2)}`,
        },
        { status: 400 }
      );
    }

    // 6. 寫入資料庫
    const transaction = await prisma.transaction.create({
      data: {
        userId: user.id,
        targetId: target.id,
        type: action,
        amount: Number(amount),
        leverage: Number(leverage),
        entryPrice: executionPrice, // 存入含點差的價格
        stopLossPrice: stopLossPrice ? Number(stopLossPrice) : null,
        takeProfitPrice: takeProfitPrice ? Number(takeProfitPrice) : null,
        status: "OPEN",
      },
      // 為了回傳給前端或更新記憶體，include target 是個好習慣
      include: {
        target: { select: { symbol: true } },
      },
    });

    // 7. *** 關鍵：同步更新記憶體中的監控狀態 ***
    // 這樣 WebSocket 迴圈下一秒就能計算這張單的損益與止損
    addPositionToMemory(transaction, user.balance);

    return NextResponse.json({
      message: "交易成功",
      transaction: {
        id: transaction.id,
        symbol: transaction.target.symbol,
        price: transaction.entryPrice,
        amount: transaction.amount,
      },
    });
  } catch (error: any) {
    console.error("[TRADE API ERROR]:", error);
    return NextResponse.json({ error: "伺服器內部錯誤" }, { status: 500 });
  }
}
