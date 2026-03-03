"use client";
import * as React from "react";
//import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
interface CopyButtonProps extends React.HTMLAttributes<HTMLButtonElement> {
  value: string; // 要複製的文字內容
  iconSize?: number;
}

export function CopyButton({
  value,
  className,
  iconSize = 16,
  children,
  ...props
}: CopyButtonProps) {
  const { toast } = useToast();
  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin + value);
      toast({ title: "已複製到剪貼簿" });
    } catch (err) {
      console.error("複製失敗:", err);
    }
  };

  return (
    <Button
      className={cn("h-6 hover:bg-zinc-100 hover:text-zinc-800", className)}
      onClick={copyToClipboard}
    >
      {children}
      <span className="sr-only">Copy</span>
    </Button>
  );
}
