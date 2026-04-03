import { Router, type IRouter } from "express";
import {
  GetSubscribersQueryParams,
  GetLabelsQueryParams,
  GetAnalyticsQueryParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

const WHATSAPP_BASE_URL = "https://growth.thewiseparrot.club/api/v1/whatsapp/";

interface Subscriber {
  id?: number;
  name?: string;
  phone?: string;
  created_at?: string;
  labels?: Array<{ id: number; name: string; color: string }>;
  [key: string]: unknown;
}

interface Label {
  id?: number;
  name?: string;
  color?: string;
  [key: string]: unknown;
}

async function fetchSubscribers(
  phoneNumberId: string,
  apiKey: string,
  limit = 5000,
  offset = 0
): Promise<{ data: Subscriber[] | null; error: string | null }> {
  try {
    const params = new URLSearchParams({
      apiToken: apiKey,
      phone_number_id: phoneNumberId,
      limit: String(limit),
      offset: String(offset),
    });

    const url = `${WHATSAPP_BASE_URL}subscriber/list?${params.toString()}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(30000),
    });

    if (!res.ok) {
      return { data: null, error: `API error ${res.status}: ${res.statusText}` };
    }

    const json = await res.json();
    return { data: json, error: null };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { data: null, error: msg };
  }
}

async function fetchLabels(
  phoneNumberId: string,
  apiKey: string
): Promise<{ data: Label[] | null; error: string | null }> {
  try {
    const params = new URLSearchParams({
      apiToken: apiKey,
      phone_number_id: phoneNumberId,
    });

    const url = `${WHATSAPP_BASE_URL}labels?${params.toString()}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      return { data: null, error: `Labels API error ${res.status}: ${res.statusText}` };
    }

    const json = await res.json();
    return { data: json, error: null };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { data: null, error: msg };
  }
}

function extractSubscribers(rawData: unknown): Subscriber[] {
  if (Array.isArray(rawData)) return rawData;
  if (rawData && typeof rawData === "object") {
    const obj = rawData as Record<string, unknown>;
    if (Array.isArray(obj["data"])) return obj["data"] as Subscriber[];
    if (Array.isArray(obj["subscribers"])) return obj["subscribers"] as Subscriber[];
    if (Array.isArray(obj["contacts"])) return obj["contacts"] as Subscriber[];
    if (Array.isArray(obj["results"])) return obj["results"] as Subscriber[];
    const values = Object.values(obj);
    for (const v of values) {
      if (Array.isArray(v)) return v as Subscriber[];
    }
  }
  return [];
}

function extractLabels(rawData: unknown): Label[] {
  if (Array.isArray(rawData)) return rawData;
  if (rawData && typeof rawData === "object") {
    const obj = rawData as Record<string, unknown>;
    if (Array.isArray(obj["data"])) return obj["data"] as Label[];
    if (Array.isArray(obj["labels"])) return obj["labels"] as Label[];
    const values = Object.values(obj);
    for (const v of values) {
      if (Array.isArray(v)) return v as Label[];
    }
  }
  return [];
}

function analyzeSubscribers(subscribers: Subscriber[]) {
  const monthMap: Record<string, number> = {};
  const weekMap: Record<string, number> = {};
  const dayMap: Record<string, number> = {};
  const labelMap: Record<string, { count: number; color: string | null }> = {};

  for (const sub of subscribers) {
    const raw = sub["created_at"] ?? sub["createdAt"] ?? sub["date_created"] ?? sub["timestamp"];
    const dateStr = typeof raw === "string" ? raw : null;

    if (dateStr) {
      const d = new Date(dateStr);
      if (!isNaN(d.getTime())) {
        const year = d.getFullYear();
        const month = d.toLocaleString("en-US", { month: "short" });
        const monthKey = `${month} ${year}`;
        monthMap[monthKey] = (monthMap[monthKey] ?? 0) + 1;

        const startOfYear = new Date(year, 0, 1);
        const weekNum = Math.ceil(
          ((d.getTime() - startOfYear.getTime()) / 86400000 + startOfYear.getDay() + 1) / 7
        );
        const weekKey = `W${weekNum} ${year}`;
        weekMap[weekKey] = (weekMap[weekKey] ?? 0) + 1;

        const dayKey = d.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        });
        dayMap[dayKey] = (dayMap[dayKey] ?? 0) + 1;
      }
    }

    const subLabels = sub["labels"] ?? sub["tags"] ?? sub["label"];
    if (Array.isArray(subLabels)) {
      for (const lbl of subLabels) {
        const name =
          typeof lbl === "string"
            ? lbl
            : typeof lbl === "object" && lbl !== null
            ? String((lbl as Record<string, unknown>)["name"] ?? "Unknown")
            : "Unknown";
        const color =
          typeof lbl === "object" && lbl !== null
            ? String((lbl as Record<string, unknown>)["color"] ?? "")
            : null;
        if (!labelMap[name]) {
          labelMap[name] = { count: 0, color };
        }
        labelMap[name].count += 1;
      }
    } else if (typeof subLabels === "string" && subLabels.trim()) {
      const name = subLabels.trim();
      if (!labelMap[name]) {
        labelMap[name] = { count: 0, color: null };
      }
      labelMap[name].count += 1;
    }
  }

  const monthWise = Object.entries(monthMap)
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => {
      const da = new Date(a.label);
      const db2 = new Date(b.label);
      return da.getTime() - db2.getTime();
    });

  const weekWise = Object.entries(weekMap)
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const dayWise = Object.entries(dayMap)
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => {
      const da = new Date(`${a.label} ${new Date().getFullYear()}`);
      const db2 = new Date(`${b.label} ${new Date().getFullYear()}`);
      return da.getTime() - db2.getTime();
    });

  const labelWise = Object.entries(labelMap)
    .map(([label, { count, color }]) => ({ label, count, color }))
    .sort((a, b) => b.count - a.count);

  return { monthWise, weekWise, dayWise, labelWise };
}

router.get("/whatsapp/subscribers", async (req, res): Promise<void> => {
  const parsed = GetSubscribersQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { phoneNumberId, apiKey } = parsed.data;
  const { data: rawData, error } = await fetchSubscribers(phoneNumberId, apiKey);

  if (error || !rawData) {
    res.status(500).json({ error: error ?? "Failed to fetch subscribers" });
    return;
  }

  const subscribers = extractSubscribers(rawData);
  const { monthWise, weekWise, dayWise, labelWise } = analyzeSubscribers(subscribers);

  res.json({
    total: subscribers.length,
    monthWise,
    weekWise,
    dayWise,
    labelWise,
    rawData: subscribers.slice(0, 100),
  });
});

router.get("/whatsapp/labels", async (req, res): Promise<void> => {
  const parsed = GetLabelsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { phoneNumberId, apiKey } = parsed.data;
  const { data: rawData, error } = await fetchLabels(phoneNumberId, apiKey);

  if (error || !rawData) {
    res.status(500).json({ error: error ?? "Failed to fetch labels" });
    return;
  }

  const labels = extractLabels(rawData);
  const normalized = labels.map((l) => ({
    id: typeof l["id"] === "number" ? l["id"] : null,
    name: typeof l["name"] === "string" ? l["name"] : String(l["id"] ?? "Unknown"),
    color: typeof l["color"] === "string" ? l["color"] : null,
  }));

  res.json({ labels: normalized, total: normalized.length });
});

router.get("/whatsapp/analytics", async (req, res): Promise<void> => {
  const parsed = GetAnalyticsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { phoneNumberId, apiKey } = parsed.data;

  const [subscribersResult, labelsResult] = await Promise.allSettled([
    fetchSubscribers(phoneNumberId, apiKey),
    fetchLabels(phoneNumberId, apiKey),
  ]);

  let subscribers: Subscriber[] = [];
  let labels: Label[] = [];
  let errorMsg: string | null = null;

  if (subscribersResult.status === "fulfilled" && subscribersResult.value.data) {
    subscribers = extractSubscribers(subscribersResult.value.data);
  } else if (subscribersResult.status === "fulfilled" && subscribersResult.value.error) {
    errorMsg = subscribersResult.value.error;
  } else if (subscribersResult.status === "rejected") {
    errorMsg = "Failed to fetch subscribers";
  }

  if (labelsResult.status === "fulfilled" && labelsResult.value.data) {
    labels = extractLabels(labelsResult.value.data);
  }

  const { monthWise, weekWise, dayWise, labelWise } = analyzeSubscribers(subscribers);

  const normalizedLabels = labels.map((l) => ({
    id: typeof l["id"] === "number" ? l["id"] : null,
    name: typeof l["name"] === "string" ? l["name"] : String(l["id"] ?? "Unknown"),
    color: typeof l["color"] === "string" ? l["color"] : null,
  }));

  res.json({
    total: subscribers.length,
    monthWise,
    weekWise,
    dayWise,
    labelWise,
    labels: normalizedLabels,
    rawData: subscribers.slice(0, 200),
    success: !errorMsg,
    error: errorMsg,
  });
});

export default router;
