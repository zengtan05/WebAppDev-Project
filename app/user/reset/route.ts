// app/api/user/reset/route.ts
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { resetUserInMemory } from "@/lib/finnhub-websocket";

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;
  const DEFAULT_BALANCE = 10000.0; // 初始金額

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
          balance: DEFAULT_BALANCE,
        },
      });
    });

    // 3. 清除後端記憶體狀態
    resetUserInMemory(userId);

    return NextResponse.json({
      success: true,
      message: "帳戶已重置",
      newBalance: DEFAULT_BALANCE,
    });
  } catch (error) {
    console.error("Reset account error:", error);
    return NextResponse.json({ error: "重置失敗" }, { status: 500 });
  }
}
