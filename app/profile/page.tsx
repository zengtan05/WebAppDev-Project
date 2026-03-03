// app/profile/page.tsx
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card"; // 引入 CardDescription
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  User,
  Wallet,
  RotateCcw,
  LayoutDashboard,
  AlertTriangle,
} from "lucide-react"; // 引入更多 icons
import ProfileForm from "@/components/profileForm";
import { CopyButton } from "@/components/copyButton";
import { prisma } from "@/lib/prisma";

// 保持 UserData 介面定義
interface UserData {
  id: string;
  name: string;
  email: string;
  image?: string;
  bio?: string;
  balance: number;
  role: string;
}

export default async function ProfilePage() {
  const session = await getServerSession(authOptions);
  //const { toast } = useToast();
  if (!session) {
    redirect("/login");
  }

  // 從 DB 拉取最新使用者資料
  const user = await prisma.user.findUnique({
    where: { id: session.user.id as string },
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      bio: true,
      balance: true,
    },
  });

  if (!user) {
    redirect("/login"); // 如果 DB 無使用者，重定向
  }

  return (
    <div className="min-h-screen bg-gray-50 py-10">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-8">
          個人設定與資料
        </h1>

        {/* 主要資訊卡片 */}
        <Card className="bg-white shadow-xl">
          <CardHeader className="space-y-4 border-b pb-4">
            <div className="flex items-center space-x-6">
              <Avatar className="h-20 w-20">
                <AvatarImage
                  src={user.image || "/default-avatar.png"}
                  alt={user.name}
                />
                <AvatarFallback>
                  <User className="h-8 w-8 text-gray-400" />
                </AvatarFallback>
              </Avatar>
              <div className="flex-grow">
                <h2 className="text-2xl font-semibold text-gray-900">
                  {user.name}
                </h2>
                <p className="text-gray-500">{user.email}</p>
                <CopyButton
                  value={`/profile/${user.id}`}
                  className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 mt-1"
                >
                  {/* <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 mt-1"> */}
                  {`ID: ${user.id}`}
                  {/* </span> */}
                </CopyButton>
              </div>
              <div className="text-right">
                <CardTitle className="text-sm font-medium text-gray-500 flex items-center justify-end gap-1">
                  <Wallet className="h-4 w-4" />
                  帳戶餘額
                </CardTitle>
                <p className="text-xl font-bold text-gray-900 mt-1">
                  $
                  {user.balance.toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                  })}
                </p>
              </div>
            </div>

            {user.bio && (
              <CardDescription className="pt-2 italic border-t mt-4 text-gray-600">
                {user.bio}
              </CardDescription>
            )}
          </CardHeader>

          <CardContent className="pt-6">
            <h3 className="text-lg font-medium mb-4 text-gray-700">
              基本資料編輯
            </h3>
            <ProfileForm initialUser={user} /> {/* 傳入 DB 資料 */}
          </CardContent>
        </Card>

        {/* 帳戶管理區塊 */}
        <Card className="mt-8 shadow-md border border-red-200">
          <CardHeader>
            <CardTitle className="text-lg text-red-600">帳戶進階管理</CardTitle>
            <CardDescription>
              執行不可逆的操作，例如重置模擬資金。
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-between items-center p-4 bg-red-50 rounded-b-lg">
            <div className="flex items-center space-x-2 text-sm text-red-700">
              <AlertTriangle className="h-4 w-4" />
              <span>清空持倉，恢復初始 $10,000 資金。</span>
            </div>
            <Link href="/reset-account" passHref>
              <Button variant="destructive" size="sm">
                <RotateCcw className="h-4 w-4 mr-2" />
                重置帳戶
              </Button>
            </Link>
          </CardContent>
        </Card>

        {/* 返回按鈕 */}
        <div className="mt-8">
          <Link href="/dashboard">
            <Button variant="outline" className="w-full">
              <LayoutDashboard className="h-4 w-4 mr-2" />
              返回 Dashboard
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
