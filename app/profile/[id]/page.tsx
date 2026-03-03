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

export default async function ProfilePage({
  params,
}: {
  params: { type: string };
}) {
  const { id } = await params;
  const session = await getServerSession(authOptions);
  if (!session) {
    redirect("/login");
  }

  // 從 DB 拉取最新使用者資料
  const user = await prisma.user.findUnique({
    where: { id: id as string },
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      bio: true,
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
              </div>
            </div>

            {user.bio && (
              <CardDescription className="pt-2 italic border-t mt-4 text-gray-600">
                {user.bio}
              </CardDescription>
            )}
          </CardHeader>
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
