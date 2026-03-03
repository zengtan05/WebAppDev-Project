// components/profileForm.tsx
"use client";

import { useState } from "react";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Edit, Save, AlertTriangle } from "lucide-react"; // 引入 AlertTriangle
import { useToast } from "@/hooks/use-toast";

// 保持 FormSchema 不變
const formSchema = z.object({
  name: z.string().min(2, "姓名至少 2 個字元").max(50, "姓名最多 50 個字元"),
  bio: z.string().max(500, "簡介最多 500 個字元").optional(),
  image: z.string().url("請輸入有效圖片 URL").optional().or(z.literal("")), // 允許空字串
});

type FormData = z.infer<typeof formSchema>;

interface ProfileFormProps {
  initialUser: {
    name: string;
    bio?: string | null; // 處理 null 值
    image?: string | null; // 處理 null 值
  };
}

export default function ProfileForm({ initialUser }: ProfileFormProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  // 確保 defaultValues 處理 null 或 undefined
  const defaultValues = {
    name: initialUser.name,
    bio: initialUser.bio ?? "", // 如果 bio 是 null，使用空字串
    image: initialUser.image ?? "", // 如果 image 是 null，使用空字串
  }

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: defaultValues,
  });

  const handleCancel = () => {
    // 重設表單狀態為初始值 (從 Server Component 傳入的值)
    form.reset(defaultValues);
    setIsEditing(false);
  };

  const onSubmit = async (data: FormData) => {
    setIsLoading(true);
    try {
      // 確保傳送空字串而不是 null 給 API，或是根據 API 需求轉換
      const payload = {
          ...data,
          // 如果欄位是空字串，發送 null 給 API，以便清除資料庫欄位
          bio: data.bio === "" ? null : data.bio,
          image: data.image === "" ? null : data.image,
      }
      
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "更新失敗，請重試");
      }

      toast({
        title: "更新成功",
        description: "個人資料已儲存。",
      });
      setIsEditing(false);
      
      // 由於 NextAuth Session 更新可能需要重整，這裡建議使用 router.refresh() 
      // 但因為這是在 /profile 頁面，重新導向回 dashboard 後再回來看會是最新狀態
      // 或是直接 window.location.reload() 確保 Server Component 獲取最新資料
      // 這裡先簡單強制刷新頁面以更新 Server Component 數據
      window.location.reload(); 
      
    } catch (error: any) {
      console.error(`[PROFILE] Error: ${error.message}`);
      toast({
        title: "錯誤",
        description: error.message || "網路問題，請重試",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        
        {/* 姓名欄位 */}
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>姓名</FormLabel>
              <FormControl>
                <Input
                  placeholder="輸入姓名"
                  {...field}
                  disabled={!isEditing}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        
        {/* 簡介欄位 */}
        <FormField
          control={form.control}
          name="bio"
          render={({ field }) => (
            <FormItem>
              <FormLabel>簡介</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="告訴大家關於您的事..."
                  className="min-h-[100px]"
                  {...field}
                  disabled={!isEditing}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        
        {/* 頭像 URL 欄位 */}
        <FormField
          control={form.control}
          name="image"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center gap-2">
                頭像 (URL)
                {!isEditing && field.value && (
                    <span className="text-xs text-blue-500 font-normal hover:underline cursor-pointer"
                          onClick={() => window.open(field.value, '_blank')}>
                        點擊預覽
                    </span>
                )}
                {isEditing && (
                    <span className="text-xs text-gray-400 font-normal">
                       請確保 URL 有效
                    </span>
                )}
              </FormLabel>
              <FormControl>
                <Input
                  placeholder="https://example.com/avatar.jpg"
                  {...field}
                  disabled={!isEditing}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        
        {/* 操作按鈕 */}
        <div className="flex justify-end space-x-2 pt-4">
          {isEditing ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={handleCancel} // 使用 handleCancel 函數
                disabled={isLoading}
              >
                取消
              </Button>
              <Button type="submit" disabled={isLoading}>
                {isLoading ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-2 h-4 w-4" />
                )}
                儲存變更
              </Button>
            </>
          ) : (
            <Button type="button" onClick={() => setIsEditing(true)}>
              <Edit className="mr-2 h-4 w-4" />
              編輯資料
            </Button>
          )}
        </div>
      </form>
    </Form>
  );
}