// app/dashboard/page.tsx
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma"; // 引入 Prisma
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { DashboardEquity } from "@/components/dashboard-equity";
import { MarketCard } from "@/components/marketPage"; // 假設您的 MarketCard 是從這裡匯出

export const metadata = {
  title: "儀表板 - 價差投資 App",
};

export default async function DashboardPage() {
  // 1. 伺服器端檢查 session
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    redirect("/login");
  }

  // 2. 從資料庫獲取真實的投資標的
  const investmentTargets = await prisma.investmentTarget.findMany({
    orderBy: {
      symbol: "asc", // 或是依照熱門程度排序
    },
  });

  return (
    <div className="min-h-screen bg-gray-50">
      <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        <div className="px-4 py-6 sm:px-0">
          {/* Header 區域 */}
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">
                您的投資 Dashboard
              </h1>
              <p className="text-gray-500 mt-1">
                歡迎回來，{session.user.name || "Trader"}。
              </p>
            </div>

            {/* 即時權益卡片 (Client Component) */}
            <DashboardEquity initialBalance={session.user.balance} />
          </div>

          {/* 快捷操作區 (可選) */}
          <div className="mb-6 flex gap-3">
            <Link href="/history">
              <Button variant="outline">查看持倉與歷史紀錄</Button>
            </Link>
            <Link href="/market/crypto">
              <Button variant="default">前往熱門市場</Button>
            </Link>
          </div>

          <h2 className="text-xl font-semibold text-gray-800 mb-4">
            熱門交易標的
          </h2>

          {/* 投資標的列表 (Grid Layout) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {investmentTargets.length > 0 ? (
              investmentTargets.map((target) => (
                // 直接複用 MarketCard
                // 優點：這會直接帶有 SSE 即時跳動價格 + 下單 Modal 功能
                <MarketCard key={target.id} target={target} />
              ))
            ) : (
              <div className="col-span-full text-center py-10 text-gray-500 bg-white rounded-lg shadow-sm">
                目前沒有上架的投資標的，請聯繫管理員新增。
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
