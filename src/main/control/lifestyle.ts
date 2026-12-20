import { log } from "../utils/logger";
import { webSearch } from "./search";

/** 衣：根据 wttr.in 实时天气给出穿衣建议（免密钥） */
export async function outfitAdvice(city: string): Promise<string> {
  const url = `https://wttr.in/${encodeURIComponent(city)}?format=j1`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  let data: any;
  try {
    const r = await fetch(url, { signal: controller.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    data = await r.json();
  } finally { clearTimeout(timeout); }
  const cur = data?.current_condition?.[0];
  const today = data?.weather?.[0];
  if (!cur || !today) return `找不到城市「${city}」的天气数据，无法给出穿衣建议。`;
  const feels = parseInt(cur.FeelsLikeC, 10);
  const temp = parseInt(cur.temp_C, 10);
  const desc = cur.weatherDesc?.[0]?.value || "未知";
  const wind = parseInt(cur.windspeedKmph || "0", 10);
  const maxRain = Math.max(0, ...(today.hourly || []).map((h: any) => parseInt(h.chanceofrain || "0", 10)));
  let tier: string;
  if (feels <= -10) tier = "严寒：加厚羽绒服/派克大衣、保暖内衣、围巾手套帽子，鞋子要防滑保暖";
  else if (feels <= 0) tier = "寒冷：羽绒服或厚棉服，搭毛衣/抓绒内层，戴帽子护耳";
  else if (feels <= 10) tier = "较凉：风衣/厚外套加毛衣，长裤，备一件薄羽绒以防早晚降温";
  else if (feels <= 18) tier = "微凉：夹克、卫衣或薄毛衣即可，怕冷可加背心";
  else if (feels <= 22) tier = "舒适：薄长袖、衬衫或长裤套装，一件开衫备用";
  else if (feels <= 26) tier = "温暖：短袖/T恤配长裤或长裙，带件薄外套防空调冷";
  else tier = "炎热：短袖短裤/连衣裙，防晒霜、帽子、墨镜，选透气速干面料多补水";
  let extra = "";
  if (maxRain >= 50) extra += " 今天降雨概率较高（最高约" + maxRain + "%），务必带伞、穿防滑鞋，包里备防水袋。";
  else if (maxRain >= 30) extra += " 今天有一定降雨概率（最高约" + maxRain + "%），建议带一把折叠伞。";
  if (wind >= 30) extra += " 风比较大，外套选防风款，扣好帽子和围巾。";
  if (parseInt(cur.humidity || "0", 10) >= 80 && feels >= 22) extra += " 又闷又热，穿棉麻透气面料，出汗后及时换干衣服。";
  log(`outfitAdvice: ${city} feels=${feels}`);
  return `${city}现在${desc}，气温${temp}度、体感${feels}度（${cur.humidity}%湿度，风速${wind}km/h），今日${today.mintempC}~${today.maxtempC}度。穿衣建议：${tier}。${extra}`;
}

/** 食：菜谱搜索。优先抓取 Cookpad 公开菜谱页解析 JSON-LD（食材+步骤），失败降级已有 webSearch（免密钥） */
async function fetchText(url: string, timeoutMs = 10000): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // 优先用 Electron 的 net.fetch（Chromium 网络栈可正常拿到 Cookpad 页面，Node 原生 fetch 会被其风控拦截）
    try {
      const electron = await import("electron").catch(() => null);
      const netFetch = (electron as any)?.net?.fetch;
      if (typeof netFetch === "function") {
        const r = await netFetch(url, {
          signal: controller.signal,
          headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36" },
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return await r.text();
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") throw e;
      // Electron 不可用时降级到全局 fetch
    }
    const r = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36" },
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.text();
  } finally { clearTimeout(timeout); }
}

function parseCookpadJsonLd(html: string): string | null {
  const scripts = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  for (const s of scripts) {
    let data: any;
    try { data = JSON.parse(s.trim()); } catch { continue; }
    const nodes = Array.isArray(data) ? data : data?.["@graph"] || [data];
    for (const node of nodes) {
      const ings = node?.recipeIngredient;
      if (!Array.isArray(ings) || !ings.length) continue;
      const name = String(node.name || "菜谱").trim();
      const steps: string[] = [];
      const collect = (x: any): void => {
        if (!x) return;
        if (Array.isArray(x)) x.forEach(collect);
        else if (typeof x === "string") steps.push(x);
        else if (x.item) collect(x.item);
        else if (x.text) steps.push(String(x.text));
      };
      collect(node.recipeInstructions);
      const ingText = ings.map((i: any) => String(i).trim()).filter(Boolean).join("；");
      const stepText = steps.map((s, i) => `${i + 1}. ${s.replace(/\s+/g, " ").trim()}`).join(" ");
      return `【${name}】食材：${ingText.slice(0, 400)}\n步骤：${stepText.slice(0, 900) || "（暂无详细步骤，可打开 Cookpad 链接查看）"}`;
    }
  }
  return null;
}

export async function recipeSearch(query: string): Promise<string> {
  const key = (query || "").trim();
  if (!key) return "请告诉我想做的菜名，例如「宫保鸡丁」。";
  try {
    const searchHtml = await fetchText(`https://cookpad.com/cn/search/${encodeURIComponent(key)}`);
    const ids = [...new Set([...searchHtml.matchAll(/recipes\\?\/(\d+)/g)].map((m) => m[1]))].slice(0, 3);
    const blocks: string[] = [];
    for (const id of ids) {
      try {
        const html = await fetchText(`https://cookpad.com/eng/recipes/${id}`);
        const recipe = parseCookpadJsonLd(html);
        if (recipe) blocks.push(`${recipe}\n来源：https://cookpad.com/eng/recipes/${id}`);
      } catch { /* 单篇失败跳过，继续下一篇 */ }
      if (blocks.length >= 2) break;
    }
    if (blocks.length) return `「${key}」菜谱如下：\n\n${blocks.join("\n\n")}`;
  } catch (e) { log(`recipeSearch cookpad failed: ${(e as Error).message}`); }
  const fallback = await webSearch(`${key} 菜谱 做法 食材 步骤`);
  if (!fallback || fallback.startsWith("搜索失败")) return `暂时搜不到「${key}」的菜谱，换个菜名试试，或直接问我其他菜的做法。`;
  return fallback;
}

/** 行：汇率换算，frankfurter.dev 免密钥 */
export async function currencyConvert(amount: number, from: string, to: string): Promise<string> {
  const f = (from || "USD").trim().toUpperCase();
  const t = (to || "CNY").trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(f) || !/^[A-Z]{3}$/.test(t)) return `货币代码不正确：${f}→${t}，请用三字母代码如 USD、CNY、EUR、JPY。`;
  const amt = isNaN(amount) || amount <= 0 ? 1 : amount;
  if (f === t) return `${amt} ${f} = ${amt} ${t}（同币种，无需换算）。`;
  const url = `https://api.frankfurter.dev/v1/latest?amount=${amt}&base=${encodeURIComponent(f)}&symbols=${encodeURIComponent(t)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const r = await fetch(url, { signal: controller.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data: any = await r.json();
    const rate = data?.rates?.[t];
    if (rate == null) throw new Error("未返回汇率");
    return `${amt} ${f} ≈ ${Number(rate).toFixed(2)} ${t}（按 ${data.date || "最新"} 汇率，1 ${f} ≈ ${Number(rate) / amt} ${t}）。`;
  } finally { clearTimeout(timeout); }
}

/** 行：时区换算，纯本地 Intl 计算，免密钥 */
function tzOffsetMs(timeZone: string, date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const m: Record<string, number> = {};
  for (const p of parts) if (p.type !== "literal") m[p.type] = parseInt(p.value, 10);
  return Date.UTC(m.year, m.month - 1, m.day, m.hour, m.minute, m.second) - Math.floor(date.getTime() / 1000) * 1000;
}

export async function timezoneConvert(fromZone: string, toZone: string, datetime?: string): Promise<string> {
  const from = (fromZone || "Asia/Shanghai").trim();
  const to = (toZone || "UTC").trim();
  try {
    // 校验时区合法性
    new Intl.DateTimeFormat("en-US", { timeZone: from }); new Intl.DateTimeFormat("en-US", { timeZone: to });
  } catch { return `时区不正确：${from} → ${to}。请用 IANA 时区名，如 Asia/Shanghai、America/New_York、Europe/London、UTC。`; }
  let wallUtc: number;
  let label: string;
  if (datetime && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(datetime.trim())) {
    const m = datetime.trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
    if (!m) return `时间格式不正确：${datetime}，请用 YYYY-MM-DD HH:MM。`;
    wallUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
    label = `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}`;
  } else {
    const now = new Date();
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: from, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
    const m: Record<string, string> = {};
    for (const p of parts) if (p.type !== "literal") m[p.type] = p.value;
    wallUtc = Date.UTC(+m.year, +m.month - 1, +m.day, +m.hour, +m.minute, 0);
    label = `${m.year}-${m.month}-${m.day} ${m.hour}:${m.minute}`;
  }
  const instant = new Date(wallUtc - tzOffsetMs(from, new Date(wallUtc)));
  const fmt = (tz: string) => new Intl.DateTimeFormat("zh-CN", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" }).format(instant);
  const diffH = Math.round((tzOffsetMs(to, instant) - tzOffsetMs(from, instant)) / 3600000);
  return `${label}（${from}）= ${fmt(to)}（${to}）${diffH >= 0 ? "，对方快 " + diffH + " 小时" : "，对方慢 " + Math.abs(diffH) + " 小时"}。`;
}
