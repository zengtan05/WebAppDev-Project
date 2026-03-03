// lib/finnhub-websocket.ts
import { WebSocket } from "ws";
import { prisma } from "@/lib/prisma";

// ==========================================
// 1. 定義記憶體資料結構
// ==========================================

interface CurrentCandle {
  symbol: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  minuteStart: number; // 當前分鐘的起始時間戳 (ms)
}

interface ActivePosition {
  id: string; // Transaction ID
  userId: string;
  symbol: string;
  type: "BUY" | "SELL";
  amount: number;
  entryPrice: number;
  leverage: number;
  stopLossPrice: number | null;
  takeProfitPrice: number | null;
}

interface UserState {
  id: string;
  balance: number; // 使用者的現金餘額
  positions: ActivePosition[]; // 該使用者持有的所有倉位
}

// 全域變數擴充
declare global {
  var ws: WebSocket | null;
  var isFinnhubConnecting: boolean;
  var latestPrices: Map<
    string,
    { price: number; volume: number; timeStamp: Date }
  >;
  var subscribers: Set<(data: any) => void>;
  var currentCandles: Map<string, CurrentCandle>;
  // 新增：記憶體中的使用者倉位狀態
  var userStates: Map<string, UserState>;
  // 新增：快速查找 Symbol 對應哪些 User (優化效能用)
  var symbolToUsers: Map<string, Set<string>>;
}

// 初始化全域變數
if (!global.latestPrices) {
  global.latestPrices = new Map();
  global.currentCandles = new Map<string, CurrentCandle>();
  global.subscribers = new Set();
  global.userStates = new Map();
  global.symbolToUsers = new Map();
  global.isFinnhubConnecting = false;
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// ==========================================
// 2. 核心邏輯：初始化與資料載入
// ==========================================

// 啟動時載入所有進行中的交易
async function loadOpenTransactions() {
  console.log("正在載入所有未平倉交易...");

  // 1. 抓取所有 status = OPEN 的交易，並包含 user 資訊以獲取當前餘額
  const openTransactions = await prisma.transaction.findMany({
    where: { status: "OPEN" },
    include: {
      user: {
        select: { id: true, balance: true },
      },
      target: {
        select: { symbol: true },
      },
    },
  });

  // 2. 建構記憶體狀態
  global.userStates.clear();
  global.symbolToUsers.clear();

  openTransactions.forEach((tx) => {
    // 建立 UserState
    if (!global.userStates.has(tx.userId)) {
      global.userStates.set(tx.userId, {
        id: tx.userId,
        balance: tx.user.balance,
        positions: [],
      });
    }

    const userState = global.userStates.get(tx.userId)!;

    // 加入倉位
    const position: ActivePosition = {
      id: tx.id,
      userId: tx.userId,
      symbol: tx.target.symbol,
      type: tx.type as "BUY" | "SELL",
      amount: tx.amount,
      entryPrice: tx.entryPrice,
      leverage: tx.leverage,
      stopLossPrice: (tx as any).stopLossPrice || null, // 假設您已更新 schema
      takeProfitPrice: (tx as any).takeProfitPrice || null,
    };
    userState.positions.push(position);

    // 建立索引 (Symbol -> User IDs)
    if (!global.symbolToUsers.has(tx.target.symbol)) {
      global.symbolToUsers.set(tx.target.symbol, new Set());
    }
    global.symbolToUsers.get(tx.target.symbol)!.add(tx.userId);
  });

  console.log(
    `載入完成：共監控 ${global.userStates.size} 位使用者, ${openTransactions.length} 筆交易`
  );
}

// ==========================================
// 3. 核心邏輯：即時監控與平倉
// ==========================================

// 當價格更新時被呼叫
async function checkPositions(symbol: string, currentPrice: number) {
  const affectedUserIds = global.symbolToUsers.get(symbol);
  if (!affectedUserIds) return;

  for (const userId of affectedUserIds) {
    const userState = global.userStates.get(userId);
    if (!userState) continue;

    let totalUnrealizedPnl = 0;
    let totalUsedMargin = 0;
    let equity = 0;

    // 暫存需要平倉的交易
    const positionsToClose: {
      pos: ActivePosition;
      reason: string;
      price: number;
    }[] = [];

    // 第一輪迴圈：計算 PnL 並檢查 個別訂單的止損/止盈
    for (const pos of userState.positions) {
      // 取得該倉位的當前價格 (如果不是現在更新的 symbol，就拿快取)
      let price =
        pos.symbol === symbol
          ? currentPrice
          : global.latestPrices.get(pos.symbol)?.price || pos.entryPrice;

      // 計算未實現損益
      const diff =
        pos.type === "BUY" ? price - pos.entryPrice : pos.entryPrice - price;
      const pnl = diff * pos.amount; // 這裡可能需要乘上 leverage，視您的 pnl 計算公式而定，目前保持原樣

      // 累加總體數據
      totalUnrealizedPnl += pnl;
      totalUsedMargin += (pos.entryPrice * pos.amount) / pos.leverage;

      // ---------------------------------------------------------
      // 1. 檢查個別止損 (Stop Loss)
      // ---------------------------------------------------------
      if (pos.stopLossPrice) {
        if (
          (pos.type === "BUY" && price <= pos.stopLossPrice) ||
          (pos.type === "SELL" && price >= pos.stopLossPrice)
        ) {
          positionsToClose.push({ pos, reason: "STOP_LOSS", price });
          // 如果觸發止損，就不用檢查止盈了 (雖然 executeClosePositions 會過濾，但這裡加 continue 更有效率)
          continue;
        }
      }

      // ---------------------------------------------------------
      // 2. [新增] 檢查個別停利 (Take Profit)
      // ---------------------------------------------------------
      if (pos.takeProfitPrice) {
        if (
          (pos.type === "BUY" && price >= pos.takeProfitPrice) || // 做多：價格漲過 TP
          (pos.type === "SELL" && price <= pos.takeProfitPrice) // 做空：價格跌破 TP
        ) {
          positionsToClose.push({ pos, reason: "TAKE_PROFIT", price });
          continue;
        }
      }
    }

    // 計算帳戶淨值與保證金維持率
    equity = userState.balance + totalUnrealizedPnl;

    // 避免除以 0
    let marginLevel =
      totalUsedMargin > 0 ? (equity / totalUsedMargin) * 100 : 9999;

    // 檢查強制平倉 (Liquidation)
    // 假設維持率低於 20% 強制平倉
    const LIQUIDATION_THRESHOLD = 20;

    if (marginLevel <= LIQUIDATION_THRESHOLD) {
      console.log(
        `[LIQUIDATION] User ${userId} Margin Level: ${marginLevel.toFixed(2)}%`
      );
      // 強制平倉該使用者所有倉位
      for (const pos of userState.positions) {
        // 如果該倉位已經被 SL/TP 標記了，就不用重複加 (雖然 executeClosePositions 有過濾機制)
        const alreadyMarked = positionsToClose.some((t) => t.pos.id === pos.id);
        if (alreadyMarked) continue;

        // 使用該商品最新價格
        const closePrice =
          pos.symbol === symbol
            ? currentPrice
            : global.latestPrices.get(pos.symbol)?.price || pos.entryPrice;

        positionsToClose.push({
          pos,
          reason: "LIQUIDATION",
          price: closePrice,
        });
      }
    }

    // 執行平倉操作 (寫入 DB 並更新記憶體)
    if (positionsToClose.length > 0) {
      await executeClosePositions(userState, positionsToClose);
    }
  }
}

// 執行平倉 (保持不變，但建議確認一下 realizedPnl 有乘上 leverage)
async function executeClosePositions(
  userState: UserState,
  tasks: { pos: ActivePosition; reason: string; price: number }[]
) {
  // 1. 先從記憶體中移除，避免下一個 tick 重複觸發
  const tasksToProcess = tasks.filter((t) => {
    const index = userState.positions.findIndex((p) => p.id === t.pos.id);
    if (index !== -1) {
      userState.positions.splice(index, 1);
      return true;
    }
    return false;
  });

  if (tasksToProcess.length === 0) return;

  for (const task of tasksToProcess) {
    const { pos, reason, price } = task;

    // 計算最終損益
    const diff =
      pos.type === "BUY" ? price - pos.entryPrice : pos.entryPrice - price;

    // 注意：如果有槓桿，這裡的 realizedPnl 應該也要乘上 leverage
    // 假設 PnL = 價差 * 數量 * 槓桿 (請依據您的商業邏輯確認)
    const realizedPnl = diff * pos.amount;

    try {
      await prisma.$transaction(async (tx) => {
        // 更新交易狀態
        await tx.transaction.update({
          where: { id: pos.id },
          data: {
            status: "CLOSED",
            exitPrice: price,
            closeAt: new Date(),
          },
        });

        // 更新使用者餘額
        await tx.user.update({
          where: { id: pos.userId },
          data: {
            balance: { increment: realizedPnl },
          },
        });
      });

      // 更新記憶體中的餘額
      userState.balance += realizedPnl;

      console.log(
        `[CLOSED] Tx: ${pos.id}, Reason: ${reason}, PnL: ${realizedPnl.toFixed(
          2
        )}`
      );

      // 這裡建議加上移除 global.symbolToUsers 的邏輯 (如上一個對話中的 removePositionFromMemory)
    } catch (error) {
      console.error(`平倉失敗 Tx: ${pos.id}`, error);
    }
  }
}
// ==========================================
// 4. WebSocket 連線處理 (修改原有)
// ==========================================

function connectWebSocket() {
  const apiKey = process.env.FINNHUB_API_KEY;
  if (!apiKey) {
    console.error("FINNHUB_API_KEY 未設定");
    return;
  }

  // 1. 檢查是否正在連線中 (防止 race condition)
  if (global.isFinnhubConnecting) {
    console.log("WebSocket 正在連線中，跳過重複呼叫...");
    return;
  }

  // 2. 檢查現有連線狀態
  if (global.ws) {
    // 如果連線是打開的或正在連線，則不需要做任何事
    if (
      global.ws.readyState === WebSocket.OPEN ||
      global.ws.readyState === WebSocket.CONNECTING
    ) {
      console.log("WebSocket 已經連線，使用現有連線。");
      return;
    }
    // 如果連線處於關閉中或已關閉，先清理引用
    global.ws = null;
  }

  // 設定鎖定狀態
  global.isFinnhubConnecting = true;

  // *** 連線前先載入資料庫資料 ***
  loadOpenTransactions()
    .then(() => {
      // 再次檢查，防止在 await 期間 ws 被其他程序建立 (雖有 isConnecting 保護，但多一層保險)
      if (
        global.ws &&
        (global.ws.readyState === WebSocket.OPEN ||
          global.ws.readyState === WebSocket.CONNECTING)
      ) {
        global.isFinnhubConnecting = false;
        return;
      }

      console.log("正在建立新的 Finnhub WebSocket 連線...");
      const client = new WebSocket(`wss://ws.finnhub.io?token=${apiKey}`);
      global.ws = client; // 盡早賦值

      client.on("open", async () => {
        console.log("Finnhub WebSocket 連線成功");
        global.isFinnhubConnecting = false; // 解鎖

        // 重新訂閱邏輯
        try {
          const selectSymbols = await prisma.investmentTarget.findMany({
            select: { symbol: true },
          });
          const symbols = selectSymbols.map((item) => item.symbol);
          symbols.forEach((symbol) => {
            if (client.readyState === WebSocket.OPEN) {
              client.send(JSON.stringify({ type: "subscribe", symbol }));
            }
          });
        } catch (error) {
          console.error("訂閱 Symbol 失敗:", error);
        }
      });

      client.on("message", (data) => {
        // ... (保持您原本的邏輯)
        const msg = JSON.parse(data.toString());
        if (msg.type === "trade") {
          msg.data.forEach((trade: any) => {
            global.latestPrices.set(trade.s, {
              price: trade.p,
              volume: trade.v,
              timeStamp: new Date(trade.t),
            });
            checkPositions(trade.s, trade.p);
            handleTrade(trade);
            broadcastToClients(trade.s);
          });
        }
      });

      client.on("close", () => {
        console.log("Finnhub WebSocket 斷線");
        global.ws = null;
        global.isFinnhubConnecting = false;
        // 建議：設定一個機制避免無限快速重連
        setTimeout(connectWebSocket, 5000);
      });

      client.on("error", (err) => {
        console.error("Finnhub WebSocket 錯誤:", err);
        global.isFinnhubConnecting = false;
      });
    })
    .catch((err) => {
      console.error("載入交易資料失敗，取消連線:", err);
      global.isFinnhubConnecting = false;
    });
}

// 處理每一筆成交

function handleTrade(trade: any) {
  const symbol = trade.s;
  const price = trade.p;
  const volume = trade.v || 0;
  const timestamp = trade.t; // ms
  const minuteStart = Math.floor(timestamp / 60000) * 60000; // 當前分鐘起始
  let candle = global.currentCandles.get(symbol);
  if (!candle || candle.minuteStart !== minuteStart) {
    // 新的一分鐘：先把上一根存 DB
    if (candle) {
      saveCandleToDB(candle);
      //broadcastToClients(candle); // 推給 SSE 客戶端
    }

    // 建立新 candle

    candle = {
      symbol,
      open: price,
      high: price,
      low: price,
      close: price,
      volume,
      minuteStart,
    };

    global.currentCandles.set(symbol, candle);
  } else {
    // 更新當前 candle
    candle.high = Math.max(candle.high, price);
    candle.low = Math.min(candle.low, price);
    candle.close = price;
    candle.volume += volume;
  }
}

// 存入資料庫

async function saveCandleToDB(candle: CurrentCandle) {
  try {
    await prisma.kLineData.upsert({
      where: {
        symbol_timestamp: {
          symbol: candle.symbol,
          timestamp: new Date(candle.minuteStart),
        },
      },

      update: {
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
        volume: candle.volume,
      },

      create: {
        symbol: candle.symbol,
        timeframe: "1m",
        timestamp: new Date(candle.minuteStart),
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
        volume: candle.volume,
      },
    });
  } catch (err) {
    console.error("寫入 K 線失敗:", err);
  }
}

// 推播給所有 SSE 客戶端

function broadcastToClients(symbol: string) {
  const latest = global.latestPrices.get(symbol);
  const payload = {
    symbol: symbol,
    price: latest?.price,
    volume: latest?.volume,
    timeStamp: latest?.timeStamp,
  };

  global.subscribers.forEach((cb) => {
    try {
      cb(payload);
    } catch (error) {
      console.error(`[WEBSOCKET] ${symbol} 錯誤:`, error);
    }
  });
}

// 修改 fetchLatestPrice 從快取讀 (即時)

export async function fetchLatestPrice(
  symbol: string
): Promise<{ price: number; volume: number }> {
  const latest = global.latestPrices.get(symbol);
  console.log(`[FETCH LATEST ENTRY PRICE]: ${latest?.price}`);
  if (latest) {
    return latest; // WebSocket 即時
  }
  // 拉舊資料
  try {
    // 先從 DB 拉最新 1m (如果 WebSocket 已入庫)
    const latest = await prisma.kLineData.findFirst({
      where: { symbol },
      orderBy: { timestamp: "desc" },
    });
    console.log(`[FUCKING DATABASE]: ${latest.close}`);
    return {
      price: latest.close,
      volume: latest.volume || 0,
    };
  } catch (error) {
    console.error(`[FETCH PRICE] ${symbol} 錯誤:`, error);
    return { price: -1, volume: -1 };
  }
}

// 提供給 SSE API 註冊客戶端

export function subscribe(callback: (data: any) => void) {
  global.subscribers.add(callback);
  //console.log(`[SUBSCRIBE] subscribers: ${subscribers.size}`);
  return () => global.subscribers.delete(callback);
}

// lib/finnhub-websocket.ts 的最後面加入

// ... (原本的程式碼)

// 提供給 API 下單後，手動將新單加入記憶體監控 (避免等待重啟)
export function addPositionToMemory(tx: any, userBalance: number) {
  // 1. 確保全域變數已初始化
  if (!global.userStates || !global.symbolToUsers) return;

  // 2. 獲取或建立 UserState
  let userState = global.userStates.get(tx.userId);
  if (!userState) {
    userState = {
      id: tx.userId,
      balance: userBalance,
      positions: [],
    };
    global.userStates.set(tx.userId, userState);
  } else {
    // 確保餘額是最新的
    userState.balance = userBalance;
  }

  // 3. 加入新倉位
  userState.positions.push({
    id: tx.id,
    userId: tx.userId,
    symbol: tx.target.symbol, // 注意：prisma create 時要 include target
    type: tx.type,
    amount: tx.amount,
    entryPrice: tx.entryPrice,
    leverage: tx.leverage,
    stopLossPrice: tx.stopLossPrice,
    takeProfitPrice: tx.takeProfitPrice,
  });

  // 4. 更新 Symbol 索引 (讓 checkPositions 知道這個幣多了一個人在關注)
  const symbol = tx.target.symbol;
  if (!global.symbolToUsers.has(symbol)) {
    global.symbolToUsers.set(symbol, new Set());
  }
  global.symbolToUsers.get(symbol)!.add(tx.userId);

  console.log(`[MEMORY] 新單已加入監控: ${tx.id} (${symbol})`);
}

// 在 lib/finnhub-websocket.ts 檔案最後加入並匯出

export function updatePositionInMemory(
  userId: string,
  transactionId: string,
  updates: { stopLossPrice?: number | null; takeProfitPrice?: number | null }
) {
  if (!global.userStates) return;

  const userState = global.userStates.get(userId);
  if (!userState) return;

  const position = userState.positions.find((p) => p.id === transactionId);
  if (position) {
    // 即時更新記憶體中的設定
    if (updates.stopLossPrice !== undefined)
      position.stopLossPrice = updates.stopLossPrice;
    if (updates.takeProfitPrice !== undefined)
      position.takeProfitPrice = updates.takeProfitPrice;

    console.log(
      `[MEMORY UPDATE] User ${userId} updated Tx ${transactionId}: SL=${updates.stopLossPrice}, TP=${updates.takeProfitPrice}`
    );
  }
}

// 在 lib/finnhub-websocket.ts 檔案最後加入並匯出

export function removePositionFromMemory(
  userId: string,
  transactionId: string
) {
  if (!global.userStates) return;

  const userState = global.userStates.get(userId);
  if (!userState) return;

  // 1. 找到該倉位
  const index = userState.positions.findIndex((p) => p.id === transactionId);
  if (index !== -1) {
    const position = userState.positions[index];
    const symbol = position.symbol;

    // 2. 從使用者的倉位列表中移除
    userState.positions.splice(index, 1);
    console.log(
      `[MEMORY REMOVE] Removed Tx ${transactionId} for User ${userId}`
    );

    // 3. 檢查該使用者是否還有持有該 Symbol 的其他倉位
    const hasMoreOfSymbol = userState.positions.some(
      (p) => p.symbol === symbol
    );

    // 4. 如果沒有了，從全域 Symbol 索引中移除該使用者 (減少運算量)
    if (!hasMoreOfSymbol && global.symbolToUsers) {
      const usersSet = global.symbolToUsers.get(symbol);
      if (usersSet) {
        usersSet.delete(userId);
        if (usersSet.size === 0) {
          // 如果完全沒人訂閱這個幣了，甚至可以考慮取消 WebSocket 訂閱 (視需求)
          // global.symbolToUsers.delete(symbol);
        }
      }
    }
  }
}

// app/lib/finnhub-websocket.ts 的最後面加入並匯出

// ... (原本的程式碼) ...

export function resetUserInMemory(userId: string) {
  if (!global.userStates || !global.symbolToUsers) return;

  // 1. 移除使用者的狀態 (餘額與倉位監控)
  if (global.userStates.has(userId)) {
    global.userStates.delete(userId);
    console.log(`[MEMORY RESET] User ${userId} state cleared.`);
  }

  // 2. (選用優化) 從所有 symbol 的訂閱清單中移除該 user
  // 這一步不是必須的，因為 checkPositions 會先檢查 userState 是否存在
  // 但為了記憶體整潔，建議清理：
  global.symbolToUsers.forEach((userIds, symbol) => {
    if (userIds.has(userId)) {
      userIds.delete(userId);
    }
  });
}

// 啟動（只需執行一次）

connectWebSocket();

// 導出特定函數供 API 使用
//export { subscribe, connectWebSocket }; // 確保其他地方可以 import
