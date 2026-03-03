"use client";

import React, { useEffect, useRef } from "react";
// 引入必要的 Series 類型
import {
  createChart,
  ColorType,
  CrosshairMode,
  CandlestickSeries,
  HistogramSeries,
} from "lightweight-charts";

// 定義傳入的資料型別 (對應你的 Prisma Model)
interface KLineDataProps {
  timestamp: Date;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface ChartProps {
  data: KLineDataProps[];
  colors?: {
    backgroundColor?: string;
    lineColor?: string;
    textColor?: string;
    areaTopColor?: string;
    areaBottomColor?: string;
  };
}

export const KLineChart = ({ data, colors = {} }: ChartProps) => {
  const chartContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!chartContainerRef.current || data.length === 0) return;

    const handleResize = () => {
      // chart 變數在下面定義，這裡需要確保它存在
      // 實務上 resize 比較複雜，這裡簡化處理
      if (chartRef.current) {
        chartRef.current.applyOptions({
          width: chartContainerRef.current!.clientWidth,
        });
      }
    };

    // 使用 ref 來保存 chart 實例，以便在 cleanup 時銷毀
    const chartRef = { current: null as any };

    // 1. 初始化圖表
    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: {
          type: ColorType.Solid,
          color: colors.backgroundColor || "white",
        },
        textColor: colors.textColor || "black",
      },
      width: chartContainerRef.current.clientWidth,
      height: 400,
      grid: {
        vertLines: { color: "#e1e1e1" },
        horzLines: { color: "#e1e1e1" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
      },
      timeScale: {
        timeVisible: true,
        secondsVisible: false,
      },
    });

    chartRef.current = chart;

    // 2. 轉換資料格式
    const candlestickData = data.map((d) => ({
      time: (new Date(d.timestamp).getTime() / 1000) as any,
      open: d.open,
      high: d.high,
      low: d.low,
      close: d.close,
    }));

    const volumeData = data.map((d) => ({
      time: (new Date(d.timestamp).getTime() / 1000) as any,
      value: d.volume,
      color: d.close >= d.open ? "#26a69a" : "#ef5350",
    }));

    // 3. 建立 K 線系列 (v5.0+ 寫法：使用 addSeries)
    const candlestickSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#26a69a",
      downColor: "#ef5350",
      borderVisible: false,
      wickUpColor: "#26a69a",
      wickDownColor: "#ef5350",
    });
    candlestickSeries.setData(candlestickData);

    // 4. 建立成交量系列 (v5.0+ 寫法：使用 addSeries)
    const volumeSeries = chart.addSeries(HistogramSeries, {
      color: "#26a69a",
      priceFormat: {
        type: "volume",
      },
      priceScaleId: "", // 獨立 scale
    });

    volumeSeries.priceScale().applyOptions({
      scaleMargins: {
        top: 0.8,
        bottom: 0,
      },
    });
    volumeSeries.setData(volumeData);

    // 5. 響應式處理
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      chart.remove();
    };
  }, [data, colors]);

  return <div ref={chartContainerRef} className="w-full h-[400px]" />;
};
