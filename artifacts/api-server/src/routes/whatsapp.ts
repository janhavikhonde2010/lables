import { Router, type IRouter } from "express";
import {
  GetSubscribersQueryParams,
  GetLabelsQueryParams,
  GetAnalyticsQueryParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

const WHATSAPP_BASE_URL = "https://growth.thewiseparrot.club/api/v1/whatsapp/";

interface Subscriber {
  subscriber_id?: number;
  chat_id?: string;
  first_name?: string;
  last_name?: string;
  email?: string | null;
  gender?: string | null;
  unseen_count?: number;
  label_names?: string | null;
  custom_fields?: unknown;
  last_message_time?: string | null;
  [key: string]: unknown;
}

interface ApiResponse {
  status: string;
  message: Subscriber[];
  total?: number;
  [key: string]: unknown;
}

async function fetchAllSubscribers(
  phoneNumberId: string,
  apiKey: string
): Promise<{ subscribers: Subscriber[]; error: string | null }> {
  const batchSize = 5000;
  let offset = 0;
  const all: Subscriber[] = [];

  // Fetch first batch to determine total
  const firstBatch = await fetchSubscriberBatch(phoneNumberId, apiKey, batchSize, 0);
  if (firstBatch.error || !firstBatch.data) {
    return { subscribers: [], error: firstBatch.error ?? "Failed to fetch subscribers" };
  }

  const firstData = firstBatch.data;
  const firstSubscribers = Array.isArray(firstData.message) ? firstData.message : [];
  all.push(...firstSubscribers);

  // If we got a full batch, fetch more in parallel (cap at 5 batches = 25000 subscribers)
  if (firstSubscribers.length === batchSize) {
    const totalFromApi = firstData.total;
    const estimatedTotal =
      typeof totalFromApi === "number" ? totalFromApi : batchSize * 2;
    const remainingBatches = Math.min(
      Math.ceil((estimatedTotal - batchSize) / batchSize),
      4 // max 4 more batches
    );

    const promises = [];
    for (let i = 1; i <= remainingBatches; i++) {
      offset = i * batchSize;
      promises.push(fetchSubscriberBatch(phoneNumberId, apiKey, batchSize, offset));
    }

    const results = await Promise.all(promises);
    for (const result of results) {
      if (result.data && Array.isArray(result.data.message)) {
        all.push(...result.data.message);
      }
    }
  }

  return { subscribers: all, error: null };
}

async function fetchSubscriberBatch(
  phoneNumberId: string,
  apiKey: string,
  limit: number,
  offset: number
): Promise<{ data: ApiResponse | null; error: string | null }> {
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
      signal: AbortSignal.timeout(60000),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return { data: null, error: `API error ${res.status}: ${res.statusText}. ${text.slice(0, 200)}` };
    }

    const json = (await res.json()) as ApiResponse;
    return { data: json, error: null };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { data: null, error: msg };
  }
}

function analyzeSubscribers(subscribers: Subscriber[]) {
  const monthMap: Record<string, number> = {};
  const weekMap: Record<string, number> = {};
  const dayMap: Record<string, number> = {};
  const labelMap: Record<string, number> = {};

  for (const sub of subscribers) {
    // Date analysis from last_message_time
    const dateStr = typeof sub.last_message_time === "string" ? sub.last_message_time : null;

    if (dateStr && dateStr.trim()) {
      const d = new Date(dateStr);
      if (!isNaN(d.getTime())) {
        const year = d.getFullYear();
        const month = d.toLocaleString("en-US", { month: "short" });
        const monthKey = `${month} ${year}`;
        monthMap[monthKey] = (monthMap[monthKey] ?? 0) + 1;

        const startOfYear = new Date(year, 0, 1);
        const dayOfYear = Math.floor((d.getTime() - startOfYear.getTime()) / 86400000);
        const weekNum = Math.ceil((dayOfYear + startOfYear.getDay() + 1) / 7);
        const weekKey = `W${String(weekNum).padStart(2, "0")} ${year}`;
        weekMap[weekKey] = (weekMap[weekKey] ?? 0) + 1;

        const dayKey = d.toLocaleDateString("en-US", {
          year: "numeric",
          month: "short",
          day: "numeric",
        });
        dayMap[dayKey] = (dayMap[dayKey] ?? 0) + 1;
      }
    }

    // Label analysis: label_names is a comma-separated string e.g. "Hot,Warm,Demo Booked"
    const labelNames = sub.label_names;
    if (typeof labelNames === "string" && labelNames.trim()) {
      const parts = labelNames.split(",").map((l) => l.trim()).filter(Boolean);
      for (const name of parts) {
        labelMap[name] = (labelMap[name] ?? 0) + 1;
      }
    }
  }

  const monthWise = Object.entries(monthMap)
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => new Date(a.label).getTime() - new Date(b.label).getTime());

  const weekWise = Object.entries(weekMap)
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const dayWise = Object.entries(dayMap)
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => new Date(a.label).getTime() - new Date(b.label).getTime());

  const labelWise = Object.entries(labelMap)
    .map(([label, count]) => ({ label, count, color: null }))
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
  const { subscribers, error } = await fetchAllSubscribers(phoneNumberId, apiKey);

  if (error && subscribers.length === 0) {
    res.status(500).json({ error });
    return;
  }

  const { monthWise, weekWise, dayWise, labelWise } = analyzeSubscribers(subscribers);

  res.json({
    total: subscribers.length,
    monthWise,
    weekWise,
    dayWise,
    labelWise,
    rawData: subscribers.slice(0, 200),
  });
});

router.get("/whatsapp/labels", async (req, res): Promise<void> => {
  const parsed = GetLabelsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { phoneNumberId, apiKey } = parsed.data;

  // Derive labels from subscriber data since no standalone labels endpoint exists
  const { subscribers, error } = await fetchAllSubscribers(phoneNumberId, apiKey);

  if (error && subscribers.length === 0) {
    res.status(500).json({ error });
    return;
  }

  const labelSet = new Map<string, number>();
  for (const sub of subscribers) {
    const labelNames = sub.label_names;
    if (typeof labelNames === "string" && labelNames.trim()) {
      const parts = labelNames.split(",").map((l) => l.trim()).filter(Boolean);
      for (const name of parts) {
        labelSet.set(name, (labelSet.get(name) ?? 0) + 1);
      }
    }
  }

  const labels = Array.from(labelSet.entries())
    .map(([name, count], i) => ({ id: i + 1, name, color: null, count }))
    .sort((a, b) => b.count - a.count);

  res.json({ labels, total: labels.length });
});

router.get("/whatsapp/analytics", async (req, res): Promise<void> => {
  const parsed = GetAnalyticsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { phoneNumberId, apiKey } = parsed.data;

  const { subscribers, error } = await fetchAllSubscribers(phoneNumberId, apiKey);

  const { monthWise, weekWise, dayWise, labelWise } = analyzeSubscribers(subscribers);

  // Derive unique labels from subscriber data
  const labelSet = new Map<string, number>();
  for (const sub of subscribers) {
    const labelNames = sub.label_names;
    if (typeof labelNames === "string" && labelNames.trim()) {
      const parts = labelNames.split(",").map((l) => l.trim()).filter(Boolean);
      for (const name of parts) {
        labelSet.set(name, (labelSet.get(name) ?? 0) + 1);
      }
    }
  }

  const labels = Array.from(labelSet.entries())
    .map(([name, count], i) => ({ id: i + 1, name, color: null, count }))
    .sort((a, b) => b.count - a.count);

  // Prepare sanitized raw data (avoid sending huge payload)
  const rawData = subscribers.slice(0, 200).map((s) => ({
    subscriber_id: s.subscriber_id,
    chat_id: s.chat_id,
    first_name: s.first_name,
    last_name: s.last_name,
    email: s.email,
    label_names: s.label_names,
    last_message_time: s.last_message_time,
    unseen_count: s.unseen_count,
  }));

  res.json({
    total: subscribers.length,
    monthWise,
    weekWise,
    dayWise,
    labelWise,
    labels,
    rawData,
    success: subscribers.length > 0 || !error,
    error: error ?? null,
  });
});

export default router;
