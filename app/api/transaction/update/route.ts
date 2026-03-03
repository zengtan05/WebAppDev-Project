// app/api/transaction/update/route.ts
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";
import { updatePositionInMemory } from "@/lib/finnhub-websocket"; // 需確認此函數存在

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { transactionId, stopLossPrice, takeProfitPrice } = await req.json();

    // 1. 驗證該交易屬於該使用者
    const transaction = await prisma.transaction.findUnique({
      where: { id: transactionId },
    });

    if (!transaction || transaction.userId !== session.user.id) {
      return NextResponse.json(
        { error: "Transaction not found" },
        { status: 404 }
      );
    }

    if (transaction.status !== "OPEN") {
      return NextResponse.json(
        { error: "Cannot edit closed transaction" },
        { status: 400 }
      );
    }

    // 2. 更新資料庫
    const updatedTx = await prisma.transaction.update({
      where: { id: transactionId },
      data: {
        stopLossPrice,
        takeProfitPrice,
      },
    });

    // 3. *** 關鍵：更新後端記憶體監控狀態 ***
    // 這樣 WebSocket 迴圈下一秒就會使用新的止損點進行檢查
    updatePositionInMemory(session.user.id, transactionId, {
      stopLossPrice,
      takeProfitPrice,
    });

    return NextResponse.json({ success: true, data: updatedTx });
  } catch (error) {
    console.error("Update transaction error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
