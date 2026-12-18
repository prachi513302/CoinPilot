
import {
  createChart,
  CandlestickSeries,
  ColorType,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useRef } from "react";
import type { Candle } from "../../services/binanceService";

interface CandlestickChartProps {
  data: Candle[];
  loading?: boolean;
  error?: string | null;
  height?: number;
}

export function CandlestickChart({
  data,
  loading = false,
  error = null,
  height = 400,
}: CandlestickChartProps) {
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const initialCandleStartRef = useRef<number | null>(null);

  const showChart = !loading && !error && data.length > 0;

  useEffect(() => {
    const container = chartContainerRef.current;
    if (!showChart || !container) {
      return;
    }

    const chart = createChart(container, {
      width: container.clientWidth,
      height,
      layout: {
        background: {
          color: "#111827",
          type: ColorType.Solid,
        },
        textColor: "#D1D5DB",
      },
      grid: {
        vertLines: { color: "#1F2937" },
        horzLines: { color: "#1F2937" },
      },
      rightPriceScale: {
        borderColor: "#374151",
      },
      timeScale: {
        borderColor: "#374151",
        timeVisible: true,
        secondsVisible: false,
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#16A34A",
      downColor: "#DC2626",
      borderUpColor: "#16A34A",
      borderDownColor: "#DC2626",
      wickUpColor: "#16A34A",
      wickDownColor: "#DC2626",
    });

    chartRef.current = chart;
    seriesRef.current = candleSeries;
    initialCandleStartRef.current = null;

    const resizeObserver = new ResizeObserver(() => {
      chart.applyOptions({
        width: container.clientWidth,
      });
    });

    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      initialCandleStartRef.current = null;
    };
  }, [showChart, height]);

  useEffect(() => {
    if (!showChart || !seriesRef.current || !chartRef.current) {
      return;
    }

    const chartData = data.map((candle) => ({
      time: Math.floor(candle.openTime / 1000) as UTCTimestamp,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
    }));

    seriesRef.current.setData(chartData);

    const firstOpenTime = data[0]?.openTime ?? null;
    if (initialCandleStartRef.current !== firstOpenTime) {
      initialCandleStartRef.current = firstOpenTime;
      chartRef.current.timeScale().fitContent();
    }
  }, [data, showChart]);

  if (loading) {
    return (
      <div className="cp-placeholder-chart">
        Loading chart data...
      </div>
    );
  }

  if (error) {
    return (
      <div className="cp-placeholder-chart">
        Error: {error}
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="cp-placeholder-chart">
        No candle data available.
      </div>
    );
  }

  return (
    <div
      ref={chartContainerRef}
      role="img"
      aria-label="Historical candlestick price chart"
      style={{
        width: "100%",
        minHeight: height,
        overflow: "hidden",
      }}
    />
  );
}
