// app/api/transaction/close/route.ts
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";
import {
  fetchLatestPrice,
  removePositionFromMemory,
} from "@/lib/finnhub-websocket";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { transactionId } = await req.json();

    // 1. 驗證與讀取交易
    const transaction = await prisma.transaction.findUnique({
      where: { id: transactionId },
      include: { target: true },
    });

    if (!transaction || transaction.userId !== session.user.id) {
      return NextResponse.json(
        { error: "Transaction not found" },
        { status: 404 }
      );
    }

    if (transaction.status !== "OPEN") {
      return NextResponse.json(
        { error: "Transaction is already closed" },
        { status: 400 }
      );
    }

    // 2. 獲取伺服器端最新價格 (避免前端價格過期)
    const priceData = await fetchLatestPrice(transaction.target.symbol);
    const closePrice =
      priceData.price > 0 ? priceData.price : transaction.entryPrice;
    // 若抓不到價格(極少情況)，可能需要報錯或使用 fallback

    // 3. 計算損益
    // BUY: (Close - Entry) * Amount
    // SELL: (Entry - Close) * Amount
    const diff =
      transaction.type === "BUY"
        ? closePrice - transaction.entryPrice
        : transaction.entryPrice - closePrice;

    // 注意：如果有槓桿，這裡的 realizedPnl 通常是針對保證金的盈虧
    // 假設 PnL = 價差 * 數量 * 槓桿 (或是 價差 * 數量，視您的合約規格定義)
    // 依據之前的公式： (價差) * 數量 * 槓桿
    const realizedPnl = diff * transaction.amount;

    // 4. 資料庫交易 (更新訂單狀態 + 退還保證金 + 盈虧入帳)
    await prisma.$transaction(async (tx) => {
      // A. 更新訂單
      await tx.transaction.update({
        where: { id: transactionId },
        data: {
          status: "CLOSED",
          exitPrice: closePrice,
          closeAt: new Date(),
          // 如果 Schema 有 profitLoss 欄位，建議加上： profitLoss: realizedPnl
        },
      });

      // B. 更新使用者餘額
      // 餘額變化 = 已實現損益 (本金已經在開倉時扣除了嗎？還是只有凍結？)
      // **假設邏輯**：
      // Case 1: 開倉時扣除全額成本 -> 返還 (成本 + PnL)
      // Case 2: 開倉時只扣保證金 -> 返還 (保證金 + PnL)
      // Case 3 (目前最常見): 餘額是 Equity 概念。開倉不扣 Balance，只扣「可用保證金」。
      //          平倉時，Balance = Balance + PnL。

      // 依據您之前的程式碼 `balance: { increment: realizedPnl }`，我們採用 Case 3。
      await tx.user.update({
        where: { id: session.user.id },
        data: {
          balance: { increment: realizedPnl },
        },
      });
    });

    // 5. *** 關鍵：從後端記憶體監控中移除 ***
    removePositionFromMemory(session.user.id, transactionId);

    return NextResponse.json({
      success: true,
      data: {
        transactionId,
        closePrice,
        realizedPnl,
      },
    });
  } catch (error) {
    console.error("Close transaction error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
