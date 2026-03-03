// app/market/[id]/[symbol]/page.tsx
import { prisma } from "@/lib/prisma";
import { KLineChart } from "@/components/KLineChart";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MarketRow } from "@/components/marketPage";

export default async function SymbolDetailPage({
  params,
}: {
  params: { symbol: string };
}) {
  const { symbol } = await params;

  // 1. 獲取投資標的資訊 (InvestmentTarget)
  // 注意：這裡假設你的 InvestmentTarget table 有 symbol 欄位可以用來查詢
  // 如果你是用 id 傳遞，請自行修改 where 條件
  const decodedSymbol = decodeURIComponent(symbol);
  const target = await prisma.investmentTarget.findFirst({
    where: {
      symbol: decodedSymbol,
    },
  });
  console.log(symbol);
  if (!target) {
    return notFound();
  }

  // 2. 獲取該標的的 K 線資料 (KLineData)
  // 限制拿取最近的 500 根 K 棒以優化效能
  const klineData = await prisma.kLineData.findMany({
    where: {
      symbol: decodedSymbol,
      timeframe: "1m",
    },
    orderBy: {
      timestamp: "asc",
    },
    take: 1000, // 取最後 1000 筆資料
  });

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* 頂部導航與標題 */}
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              {target.name} ({target.symbol})
            </h1>
            <p className="text-gray-500 capitalize">{decodedSymbol} 市場</p>
          </div>
          <div className="space-x-4">
            <Link href={`/market/${target.type}`}>
              <Button variant="outline">返回列表</Button>
            </Link>
          </div>
        </div>

        {/* K 線圖區塊 */}
        <Card className="mb-8 shadow-md">
          <CardHeader>
            <CardTitle>即時走勢圖 (1分K)</CardTitle>
          </CardHeader>
          <CardContent>
            {klineData.length > 0 ? (
              <KLineChart data={klineData} />
            ) : (
              <div className="h-[400px] flex items-center justify-center text-gray-400 bg-gray-100 rounded-md">
                暫無 K 線數據
              </div>
            )}
          </CardContent>
        </Card>

        {/* 這裡可以放更多資訊，例如詳細數據、公司介紹等 */}
        <div className="grid grid-cols-1 mb-6 md:grid-cols-3 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>今日開盤</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-mono">
              {klineData[klineData.length - 1]?.open || "-"}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>最高價</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-mono text-green-600">
              {klineData[klineData.length - 1]?.high || "-"}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>最低價</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-mono text-red-600">
              {klineData[klineData.length - 1]?.low || "-"}
            </CardContent>
          </Card>
        </div>
        <MarketRow target={target} />
      </div>
    </div>
  );
}
