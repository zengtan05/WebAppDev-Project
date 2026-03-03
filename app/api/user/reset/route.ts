// app/api/user/reset/route.ts
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse, NextRequest } from "next/server";
import { resetUserInMemory } from "@/lib/finnhub-websocket";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const { reset_rec, balance } = await req.json();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;
  const RESET_BALANCE = balance | 10000.0;

  try {
    await prisma.$transaction(async (tx) => {
      // 1. 強制關閉所有進行中的交易 (標記為 RESET)
      // 我們不計算損益，直接設 exitPrice 為 0 或進場價，並標記狀態
      await tx.transaction.updateMany({
        where: {
          userId: userId,
          status: "OPEN",
        },
        data: {
          status: "CLOSED", // 或 "RESET" 如果你想區分
          exitPrice: 0, // 強制歸零
          closeAt: new Date(),
        },
      });

      // 2. 重置使用者餘額
      await tx.user.update({
        where: { id: userId },
        data: {
          balance: RESET_BALANCE,
        },
      });

      if (reset_rec)
        await tx.transaction.deleteMany({ where: { userId: userId } });
    });

    // 3. 清除後端記憶體狀態
    resetUserInMemory(userId);

    return NextResponse.json({
      success: true,
      message: "帳戶已重置",
      newBalance: RESET_BALANCE,
    });
  } catch (error) {
    console.error("Reset account error:", error);
    return NextResponse.json({ error: "重置失敗" }, { status: 500 });
  }
}
