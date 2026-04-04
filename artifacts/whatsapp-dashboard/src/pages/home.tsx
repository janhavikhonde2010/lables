import React, { useState, useCallback, useMemo, useEffect } from "react";
import { useGetAnalytics } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import {
  Loader2, AlertCircle, Phone, Key, Users, Calendar, Tags,
  Activity, Download, FileText, Filter, RefreshCw, TrendingUp,
  Star, ArrowLeft, ChevronRight, BarChart2, Zap,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import * as XLSX from "xlsx";

/* ─── Brand Colors ─────────────────────────────────────────── */
const BRAND = {
  blue: "#2F80ED",
  darkBlue: "#1C3D5A",
  lightBlue: "#56CCF2",
  green: "#27AE60",
  lightGreen: "#6FCF97",
  orange: "#F2994A",
  lightOrange: "#FDE8D7",
  heading: "#2D3748",
  text: "#718096",
  light: "#A0AEC0",
  bg: "#F5F7FA",
  card: "#FFFFFF",
  border: "#E2E8F0",
};

const CHART_COLORS = [
  BRAND.blue, BRAND.green, BRAND.orange, BRAND.lightBlue,
  "#7C3AED", "#EC4899", "#F59E0B", "#EF4444",
  "#14B8A6", "#8B5CF6", "#06B6D4", "#84CC16",
  "#F97316", "#A855F7", "#0EA5E9", "#22C55E",
];

function getColor(i: number) {
  return CHART_COLORS[i % CHART_COLORS.length];
}

/* ─── Helpers ───────────────────────────────────────────────── */
interface DayEntry { label: string; count: number; }

function computeToday(dayWise: DayEntry[]): number {
  const todayStr = new Date().toLocaleDateString("en-US", {
    year: "numeric", month: "short", day: "numeric",
  });
  return dayWise.find((d) => d.label === todayStr)?.count ?? 0;
}

function computeLast7Days(dayWise: DayEntry[]): number {
  const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  return dayWise.reduce((sum, d) => {
    const t = new Date(d.label).getTime();
    return !isNaN(t) && t >= cutoff ? sum + d.count : sum;
  }, 0);
}

function computeThisMonth(dayWise: DayEntry[]): number {
  const now = new Date();
  const yr = now.getFullYear();
  const mo = now.getMonth();
  return dayWise.reduce((sum, d) => {
    const dt = new Date(d.label);
    return !isNaN(dt.getTime()) && dt.getFullYear() === yr && dt.getMonth() === mo
      ? sum + d.count : sum;
  }, 0);
}

/* ─── Types ─────────────────────────────────────────────────── */
interface Creds { apiKey: string; phoneNumberId: string; }
interface SubscriberRecord {
  subscriber_id?: number | null;
  chat_id?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  label_names?: string | null;
  last_message_time?: string | null;
  unseen_count?: number | null;
}

/* ─── Stat Card ─────────────────────────────────────────────── */
interface StatCardProps {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  accent: string;
  sub?: string;
}
function StatCard({ title, value, icon, accent, sub }: StatCardProps) {
  return (
    <div
      className="rounded-2xl p-5 flex flex-col gap-3 shadow-sm transition-transform hover:-translate-y-0.5 hover:shadow-md"
      style={{ background: BRAND.card, border: `1.5px solid ${BRAND.border}` }}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium" style={{ color: BRAND.text }}>{title}</span>
        <div className="p-2 rounded-xl" style={{ background: accent + "18" }}>
          <div style={{ color: accent }}>{icon}</div>
        </div>
      </div>
      <div>
        <div className="text-3xl font-bold tracking-tight" style={{ color: BRAND.heading }}>
          {typeof value === "number" ? value.toLocaleString() : value}
        </div>
        {sub && <p className="text-xs mt-1" style={{ color: BRAND.light }}>{sub}</p>}
      </div>
      <div className="h-1 rounded-full opacity-20" style={{ background: accent }} />
    </div>
  );
}

/* ─── Section Header ─────────────────────────────────────────── */
function SectionTitle({ icon, title, description }: { icon: React.ReactNode; title: string; description?: string }) {
  return (
    <div className="flex items-start gap-3 mb-6">
      <div className="p-2 rounded-xl mt-0.5" style={{ background: BRAND.blue + "15" }}>
        <div style={{ color: BRAND.blue }}>{icon}</div>
      </div>
      <div>
        <h2 className="text-lg font-semibold" style={{ color: BRAND.heading }}>{title}</h2>
        {description && <p className="text-sm mt-0.5" style={{ color: BRAND.text }}>{description}</p>}
      </div>
    </div>
  );
}

const CACHE_KEY = "twp_creds";

/* ─── Main Component ────────────────────────────────────────── */
export default function Home() {
  const queryClient = useQueryClient();

  /* Load cached creds on first render */
  const [apiKey, setApiKey] = useState(() => {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) ?? "{}").apiKey ?? ""; }
    catch { return ""; }
  });
  const [phoneNumberId, setPhoneNumberId] = useState(() => {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) ?? "{}").phoneNumberId ?? ""; }
    catch { return ""; }
  });
  const [submittedCreds, setSubmittedCreds] = useState<Creds | null>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CACHE_KEY) ?? "null");
      if (saved?.apiKey && saved?.phoneNumberId) return saved as Creds;
    } catch { /* ignore */ }
    return null;
  });

  /* trend filter */
  const [trendStart, setTrendStart] = useState("");
  const [trendEnd, setTrendEnd] = useState("");
  const [appliedTrendStart, setAppliedTrendStart] = useState("");
  const [appliedTrendEnd, setAppliedTrendEnd] = useState("");

  /* export */
  const [selectedLabels, setSelectedLabels] = useState<Set<string>>(new Set());
  const [exportStart, setExportStart] = useState("");
  const [exportEnd, setExportEnd] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportCount, setExportCount] = useState<number | null>(null);

  /* ── Queries ── */
  const mainEnabled = !!submittedCreds?.apiKey && !!submittedCreds?.phoneNumberId;

  const { data: analytics, isLoading, error: analyticsError } = useGetAnalytics(
    { apiKey: submittedCreds?.apiKey ?? "", phoneNumberId: submittedCreds?.phoneNumberId ?? "" },
    {
      query: {
        enabled: mainEnabled,
        queryKey: ["analytics-main", submittedCreds?.apiKey, submittedCreds?.phoneNumberId],
      },
    }
  );

  const trendEnabled =
    mainEnabled && !!(appliedTrendStart || appliedTrendEnd);

  const { data: trendData, isLoading: trendLoading, isFetching: trendFetching } = useGetAnalytics(
    {
      apiKey: submittedCreds?.apiKey ?? "",
      phoneNumberId: submittedCreds?.phoneNumberId ?? "",
      startDate: appliedTrendStart || undefined,
      endDate: appliedTrendEnd || undefined,
    },
    {
      query: {
        enabled: trendEnabled,
        queryKey: ["analytics-trend", submittedCreds?.apiKey, submittedCreds?.phoneNumberId, appliedTrendStart, appliedTrendEnd],
      },
    }
  );

  /* ── Computed Stats ── */
  const today = useMemo(() => computeToday(analytics?.dayWise ?? []), [analytics]);
  const last7 = useMemo(() => computeLast7Days(analytics?.dayWise ?? []), [analytics]);
  const thisMonth = useMemo(() => computeThisMonth(analytics?.dayWise ?? []), [analytics]);
  const topLabel = analytics?.labelWise?.[0];
  const labelCount = analytics?.labels?.length ?? 0;

  /* ── Trend display data ── */
  const trendLabelData = trendEnabled && trendData ? trendData.labelWise : analytics?.labelWise ?? [];
  const trendTotal = trendEnabled && trendData ? trendData.total : analytics?.total ?? 0;
  const isFilterActive = !!(appliedTrendStart || appliedTrendEnd);

  /* ── Handlers ── */
  const handleAnalyze = (e: React.FormEvent) => {
    e.preventDefault();
    if (apiKey && phoneNumberId) {
      const creds = { apiKey, phoneNumberId };
      localStorage.setItem(CACHE_KEY, JSON.stringify(creds));
      setSubmittedCreds(creds);
    }
  };

  const [isRefreshing, setIsRefreshing] = useState(false);
  const handleRefresh = async () => {
    if (!submittedCreds) return;
    setIsRefreshing(true);
    await queryClient.invalidateQueries({ queryKey: ["analytics-main"] });
    await queryClient.refetchQueries({ queryKey: ["analytics-main"] });
    if (trendEnabled) {
      await queryClient.invalidateQueries({ queryKey: ["analytics-trend"] });
      await queryClient.refetchQueries({ queryKey: ["analytics-trend"] });
    }
    setIsRefreshing(false);
  };

  const handleApplyTrend = () => {
    setAppliedTrendStart(trendStart);
    setAppliedTrendEnd(trendEnd);
  };

  const handleClearTrend = () => {
    setTrendStart(""); setTrendEnd("");
    setAppliedTrendStart(""); setAppliedTrendEnd("");
  };

  const toggleLabel = (name: string) => {
    setSelectedLabels((prev) => {
      const next = new Set(prev);
      next.has(name) ? next.delete(name) : next.add(name);
      return next;
    });
    setExportCount(null); setExportError(null);
  };

  const fetchExportData = useCallback(async (): Promise<SubscriberRecord[]> => {
    if (!submittedCreds) return [];
    const params = new URLSearchParams({
      apiKey: submittedCreds.apiKey,
      phoneNumberId: submittedCreds.phoneNumberId,
    });
    if (selectedLabels.size > 0) params.set("labels", Array.from(selectedLabels).join(","));
    if (exportStart) params.set("startDate", exportStart);
    if (exportEnd) params.set("endDate", exportEnd);

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
    const res = await fetch(`${API_URL}/api/whatsapp/export?${params.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: "Export failed" }));
      throw new Error((err as { error?: string }).error ?? "Export failed");
    }
    const json = await res.json() as { total?: number; subscribers?: SubscriberRecord[] };
    setExportCount(json.total ?? 0);
    return json.subscribers ?? [];
  }, [submittedCreds, selectedLabels, exportStart, exportEnd]);

  const handleExportCSV = async () => {
    setIsExporting(true); setExportError(null);
    try {
      const data = await fetchExportData();
      if (!data.length) { setExportError("No leads found for the selected filters."); return; }
      const headers = ["Subscriber ID", "Phone (Chat ID)", "First Name", "Last Name", "Email", "Labels", "Last Message Time", "Unseen Count"];
      const rows = data.map((s) => [s.subscriber_id ?? "", s.chat_id ?? "", s.first_name ?? "", s.last_name ?? "", s.email ?? "", s.label_names ?? "", s.last_message_time ?? "", s.unseen_count ?? ""]);
      const csv = [headers, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `wise_parrot_leads_${new Date().toISOString().slice(0, 10)}.csv`; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { setExportError(e instanceof Error ? e.message : "Export failed"); }
    finally { setIsExporting(false); }
  };

  const handleExportExcel = async () => {
    setIsExporting(true); setExportError(null);
    try {
      const data = await fetchExportData();
      if (!data.length) { setExportError("No leads found for the selected filters."); return; }
      const rows = data.map((s) => ({
        "Subscriber ID": s.subscriber_id ?? "",
        "Phone (Chat ID)": s.chat_id ?? "",
        "First Name": s.first_name ?? "",
        "Last Name": s.last_name ?? "",
        "Email": s.email ?? "",
        "Labels": s.label_names ?? "",
        "Last Message Time": s.last_message_time ?? "",
        "Unseen Count": s.unseen_count ?? "",
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Leads");
      XLSX.writeFile(wb, `wise_parrot_leads_${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (e) { setExportError(e instanceof Error ? e.message : "Export failed"); }
    finally { setIsExporting(false); }
  };

  const hasError = !!analyticsError || (!isLoading && analytics && !analytics.success);
  const errMsg = analyticsError
    ? (analyticsError as { message?: string }).message ?? "Failed to fetch analytics"
    : analytics?.error;

  /* ══════════════════════════════════════════════════════════ */
  /* RENDER                                                     */
  /* ══════════════════════════════════════════════════════════ */
  return (
    <div className="min-h-screen font-sans" style={{ background: BRAND.bg }}>

      {/* ── Top Nav ── */}
      <header
        className="sticky top-0 z-50 flex items-center justify-between px-6 py-3 shadow-sm"
        style={{ background: BRAND.card, borderBottom: `1px solid ${BRAND.border}` }}
      >
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="The Wise Parrot" className="h-10 object-contain" />
        </div>
        <div className="flex items-center gap-2">
          {submittedCreds && (
            <button
              onClick={handleRefresh}
              disabled={isRefreshing || isLoading}
              title="Refresh analytics data"
              className="flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-xl transition-all hover:opacity-90 active:scale-95 disabled:opacity-60"
              style={{ background: BRAND.green, color: "#fff" }}
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`} />
              {isRefreshing ? "Refreshing…" : "Refresh"}
            </button>
          )}
          <a
            href="https://growth.thewiseparrot.club/dashboard"
            className="flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-xl transition-all hover:opacity-90 active:scale-95"
            style={{ background: BRAND.blue, color: "#fff" }}
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Dashboard
          </a>
        </div>
      </header>

      {/* ── Page Content ── */}
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 space-y-10">

        {/* ── Credentials Card ── */}
        <div
          className="rounded-2xl overflow-hidden shadow-md"
          style={{ background: BRAND.card, border: `1.5px solid ${BRAND.border}` }}
        >
          <div
            className="px-8 py-6"
            style={{
              background: `linear-gradient(135deg, ${BRAND.darkBlue} 0%, ${BRAND.blue} 100%)`,
            }}
          >
            <div className="flex flex-col md:flex-row items-start md:items-center gap-6">
              <div className="flex-1 text-white">
                <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
                  <BarChart2 className="w-6 h-6 opacity-80" />
                  WhatsApp Lead Analytics
                </h1>
                <p className="mt-1 opacity-70 text-sm">
                  Real-time insights from your WhatsApp subscriber data
                </p>
              </div>

              <form onSubmit={handleAnalyze} className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/50" />
                  <input
                    value={phoneNumberId}
                    onChange={(e) => setPhoneNumberId(e.target.value)}
                    placeholder="Phone Number ID"
                    required
                    className="pl-9 pr-3 py-2.5 rounded-xl text-sm w-52 outline-none focus:ring-2"
                    style={{
                      background: "rgba(255,255,255,0.12)",
                      border: "1px solid rgba(255,255,255,0.25)",
                      color: "#fff",
                    }}
                  />
                </div>
                <div className="relative">
                  <Key className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/50" />
                  <input
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="API Key"
                    required
                    className="pl-9 pr-3 py-2.5 rounded-xl text-sm w-48 outline-none focus:ring-2"
                    style={{
                      background: "rgba(255,255,255,0.12)",
                      border: "1px solid rgba(255,255,255,0.25)",
                      color: "#fff",
                    }}
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all hover:opacity-90 active:scale-95 disabled:opacity-60"
                  style={{ background: BRAND.green, color: "#fff" }}
                >
                  {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                  Analyze
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* ── Empty State ── */}
        {!submittedCreds && (
          <div
            className="flex flex-col items-center justify-center py-28 rounded-2xl border-2 border-dashed text-center"
            style={{ borderColor: BRAND.border, background: BRAND.card }}
          >
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ background: BRAND.blue + "10" }}>
              <Activity className="w-8 h-8" style={{ color: BRAND.blue }} />
            </div>
            <h3 className="text-lg font-semibold mb-1" style={{ color: BRAND.heading }}>No Data Yet</h3>
            <p style={{ color: BRAND.text }}>Enter your credentials above and click <strong>Analyze</strong> to load your dashboard.</p>
          </div>
        )}

        {/* ── Loading ── */}
        {submittedCreds && isLoading && (
          <div className="flex flex-col items-center justify-center py-28 gap-4">
            <div className="relative">
              <div className="w-16 h-16 rounded-full border-4 border-blue-100 border-t-blue-500 animate-spin" />
            </div>
            <p className="text-sm font-medium animate-pulse" style={{ color: BRAND.text }}>
              Aggregating WhatsApp subscriber data…
            </p>
          </div>
        )}

        {/* ── Error ── */}
        {submittedCreds && !isLoading && hasError && (
          <Alert variant="destructive" className="rounded-2xl">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Failed to load analytics</AlertTitle>
            <AlertDescription>{errMsg}</AlertDescription>
          </Alert>
        )}

        {/* ════════════════════════════════════════════════════ */}
        {/* DASHBOARD                                           */}
        {/* ════════════════════════════════════════════════════ */}
        {submittedCreds && !isLoading && !hasError && analytics && (
          <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-500 ease-out">

            {/* ── 6 Stat Cards ── */}
            <section>
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
                <StatCard
                  title="Total Leads"
                  value={analytics.total}
                  icon={<Users className="w-5 h-5" />}
                  accent={BRAND.blue}
                  sub="All time subscribers"
                />
                <StatCard
                  title="This Month"
                  value={thisMonth}
                  icon={<Calendar className="w-5 h-5" />}
                  accent={BRAND.green}
                  sub={new Date().toLocaleString("en-US", { month: "long", year: "numeric" })}
                />
                <StatCard
                  title="Last 7 Days"
                  value={last7}
                  icon={<TrendingUp className="w-5 h-5" />}
                  accent={BRAND.orange}
                  sub="Rolling 7-day window"
                />
                <StatCard
                  title="Today"
                  value={today}
                  icon={<Zap className="w-5 h-5" />}
                  accent={BRAND.lightBlue}
                  sub={new Date().toLocaleDateString("en-US", { weekday: "long" })}
                />
                <StatCard
                  title="Total Labels"
                  value={labelCount}
                  icon={<Tags className="w-5 h-5" />}
                  accent="#7C3AED"
                  sub="Unique categories"
                />
                <StatCard
                  title="Top Label"
                  value={topLabel?.count ?? 0}
                  icon={<Star className="w-5 h-5" />}
                  accent="#EC4899"
                  sub={topLabel?.label ?? "—"}
                />
              </div>
            </section>

            {/* ── Month + Week Charts ── */}
            <section>
              <SectionTitle icon={<TrendingUp className="w-4 h-4" />} title="Lead Acquisition Over Time" description="Track how leads are growing month by month and week by week" />
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Month-wise */}
                <div
                  className="rounded-2xl p-6 shadow-sm"
                  style={{ background: BRAND.card, border: `1px solid ${BRAND.border}` }}
                >
                  <h3 className="text-sm font-semibold mb-4" style={{ color: BRAND.heading }}>Monthly Acquisition</h3>
                  <div className="h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={analytics.monthWise}>
                        <CartesianGrid strokeDasharray="3 3" stroke={BRAND.border} vertical={false} />
                        <XAxis dataKey="label" stroke={BRAND.light} fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis stroke={BRAND.light} fontSize={11} tickLine={false} axisLine={false} />
                        <Tooltip contentStyle={{ borderRadius: "12px", border: `1px solid ${BRAND.border}`, boxShadow: "0 4px 12px rgba(0,0,0,0.08)", color: BRAND.heading }} />
                        <Line type="monotone" dataKey="count" stroke={BRAND.blue} strokeWidth={2.5} dot={{ r: 3, fill: BRAND.blue, strokeWidth: 0 }} activeDot={{ r: 5 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Week-wise */}
                <div
                  className="rounded-2xl p-6 shadow-sm"
                  style={{ background: BRAND.card, border: `1px solid ${BRAND.border}` }}
                >
                  <h3 className="text-sm font-semibold mb-4" style={{ color: BRAND.heading }}>Weekly Acquisition</h3>
                  <div className="h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.weekWise}>
                        <CartesianGrid strokeDasharray="3 3" stroke={BRAND.border} vertical={false} />
                        <XAxis dataKey="label" stroke={BRAND.light} fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis stroke={BRAND.light} fontSize={11} tickLine={false} axisLine={false} />
                        <Tooltip contentStyle={{ borderRadius: "12px", border: `1px solid ${BRAND.border}`, boxShadow: "0 4px 12px rgba(0,0,0,0.08)", color: BRAND.heading }} />
                        <Bar dataKey="count" fill={BRAND.green} radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </section>

            {/* ── Day + Pie Charts ── */}
            <section>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Day-wise */}
                <div
                  className="rounded-2xl p-6 shadow-sm lg:col-span-2"
                  style={{ background: BRAND.card, border: `1px solid ${BRAND.border}` }}
                >
                  <h3 className="text-sm font-semibold mb-4" style={{ color: BRAND.heading }}>
                    Daily Acquisition <span className="font-normal text-xs ml-1" style={{ color: BRAND.light }}>(Last 30 Days)</span>
                  </h3>
                  <div className="h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.dayWise.slice(-30)}>
                        <CartesianGrid strokeDasharray="3 3" stroke={BRAND.border} vertical={false} />
                        <XAxis dataKey="label" stroke={BRAND.light} fontSize={10} tickLine={false} axisLine={false} tickFormatter={(v) => v.split(",")[0]} />
                        <YAxis stroke={BRAND.light} fontSize={11} tickLine={false} axisLine={false} />
                        <Tooltip contentStyle={{ borderRadius: "12px", border: `1px solid ${BRAND.border}`, boxShadow: "0 4px 12px rgba(0,0,0,0.08)", color: BRAND.heading }} />
                        <Bar dataKey="count" fill={BRAND.orange} radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Label Pie */}
                <div
                  className="rounded-2xl p-6 shadow-sm"
                  style={{ background: BRAND.card, border: `1px solid ${BRAND.border}` }}
                >
                  <h3 className="text-sm font-semibold mb-4" style={{ color: BRAND.heading }}>Label Distribution</h3>
                  <div className="h-[160px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={analytics.labelWise.slice(0, 8)} cx="50%" cy="50%" innerRadius={45} outerRadius={72} paddingAngle={2} dataKey="count" nameKey="label">
                          {analytics.labelWise.slice(0, 8).map((_e, i) => (
                            <Cell key={i} fill={getColor(i)} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{ borderRadius: "12px", border: `1px solid ${BRAND.border}`, boxShadow: "0 4px 12px rgba(0,0,0,0.08)", color: BRAND.heading }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-3 space-y-1.5 max-h-[110px] overflow-y-auto pr-1">
                    {analytics.labelWise.slice(0, 8).map((item, i) => (
                      <div key={i} className="flex justify-between items-center text-xs">
                        <div className="flex items-center gap-1.5">
                          <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: getColor(i) }} />
                          <span className="truncate max-w-[120px]" style={{ color: BRAND.text }}>{item.label}</span>
                        </div>
                        <span className="font-semibold ml-1" style={{ color: BRAND.heading }}>{item.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* ── Label Activity Trend (Date Filter) ── */}
            <section>
              <div
                className="rounded-2xl shadow-sm overflow-hidden"
                style={{ background: BRAND.card, border: `1px solid ${BRAND.border}` }}
              >
                {/* Header */}
                <div className="px-6 py-5" style={{ borderBottom: `1px solid ${BRAND.border}` }}>
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-xl" style={{ background: BRAND.blue + "12" }}>
                        <Activity className="w-4 h-4" style={{ color: BRAND.blue }} />
                      </div>
                      <div>
                        <h2 className="text-base font-semibold" style={{ color: BRAND.heading }}>Label Activity Trend</h2>
                        <p className="text-xs mt-0.5" style={{ color: BRAND.text }}>
                          Filter label-wise lead counts by a custom date range
                        </p>
                      </div>
                    </div>

                    {/* Date controls */}
                    <div className="flex flex-wrap items-end gap-2.5">
                      <div className="flex flex-col gap-1">
                        <span className="text-xs font-medium" style={{ color: BRAND.light }}>From</span>
                        <input
                          type="date"
                          value={trendStart}
                          onChange={(e) => setTrendStart(e.target.value)}
                          className="rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 h-9"
                          style={{ borderColor: BRAND.border, color: BRAND.heading, background: BRAND.bg }}
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-xs font-medium" style={{ color: BRAND.light }}>To</span>
                        <input
                          type="date"
                          value={trendEnd}
                          onChange={(e) => setTrendEnd(e.target.value)}
                          className="rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 h-9"
                          style={{ borderColor: BRAND.border, color: BRAND.heading, background: BRAND.bg }}
                        />
                      </div>
                      <button
                        onClick={handleApplyTrend}
                        disabled={trendLoading || trendFetching || (!trendStart && !trendEnd)}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium h-9 transition-all hover:opacity-90 active:scale-95 disabled:opacity-50"
                        style={{ background: BRAND.blue, color: "#fff" }}
                      >
                        {trendLoading || trendFetching
                          ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          : <Filter className="w-3.5 h-3.5" />}
                        Apply
                      </button>
                      {isFilterActive && (
                        <button
                          onClick={handleClearTrend}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium h-9 transition-all hover:opacity-80"
                          style={{ background: BRAND.border, color: BRAND.text }}
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Active filter badges */}
                  {isFilterActive && (
                    <div className="flex flex-wrap items-center gap-2 mt-4 pt-4" style={{ borderTop: `1px solid ${BRAND.border}` }}>
                      <span className="text-xs" style={{ color: BRAND.light }}>Active filter:</span>
                      {appliedTrendStart && (
                        <span className="text-xs px-2.5 py-1 rounded-full font-medium" style={{ background: BRAND.blue + "15", color: BRAND.blue }}>
                          From {appliedTrendStart}
                        </span>
                      )}
                      {appliedTrendEnd && (
                        <span className="text-xs px-2.5 py-1 rounded-full font-medium" style={{ background: BRAND.blue + "15", color: BRAND.blue }}>
                          To {appliedTrendEnd}
                        </span>
                      )}
                      <span className="text-xs ml-auto" style={{ color: BRAND.text }}>
                        <strong style={{ color: BRAND.heading }}>{trendTotal.toLocaleString()}</strong> leads in range
                      </span>
                    </div>
                  )}
                </div>

                {/* Chart */}
                <div className="p-6">
                  {trendLoading || trendFetching ? (
                    <div className="flex items-center justify-center h-[320px]">
                      <div className="flex flex-col items-center gap-3">
                        <Loader2 className="w-8 h-8 animate-spin" style={{ color: BRAND.blue }} />
                        <p className="text-sm" style={{ color: BRAND.text }}>Loading filtered data…</p>
                      </div>
                    </div>
                  ) : trendLabelData.length === 0 ? (
                    <div className="flex items-center justify-center h-[320px] text-sm" style={{ color: BRAND.text }}>
                      No label activity found for the selected date range.
                    </div>
                  ) : (
                    <div className="h-[380px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={trendLabelData} layout="vertical" margin={{ left: 8, right: 32, top: 4, bottom: 4 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke={BRAND.border} horizontal={false} />
                          <XAxis type="number" stroke={BRAND.light} fontSize={11} tickLine={false} axisLine={false} />
                          <YAxis type="category" dataKey="label" stroke={BRAND.light} fontSize={11} tickLine={false} axisLine={false} width={140} tick={{ fill: BRAND.text }} />
                          <Tooltip contentStyle={{ borderRadius: "12px", border: `1px solid ${BRAND.border}`, boxShadow: "0 4px 12px rgba(0,0,0,0.08)", color: BRAND.heading }} />
                          <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                            {trendLabelData.map((_e, i) => (
                              <Cell key={i} fill={getColor(i)} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* ── Lead Export ── */}
            <section>
              <div
                className="rounded-2xl shadow-sm overflow-hidden"
                style={{ background: BRAND.card, border: `1px solid ${BRAND.border}` }}
              >
                {/* Header */}
                <div className="px-6 py-5 flex items-center gap-3" style={{ borderBottom: `1px solid ${BRAND.border}` }}>
                  <div className="p-2 rounded-xl" style={{ background: BRAND.green + "12" }}>
                    <Download className="w-4 h-4" style={{ color: BRAND.green }} />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold" style={{ color: BRAND.heading }}>Export Leads by Label</h2>
                    <p className="text-xs mt-0.5" style={{ color: BRAND.text }}>Select labels and optional date range, then download</p>
                  </div>
                </div>

                <div className="p-6 space-y-6">
                  {/* Label selector */}
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-sm font-medium" style={{ color: BRAND.heading }}>
                        Select Labels
                        <span className="ml-2 text-xs font-normal px-2 py-0.5 rounded-full" style={{ background: BRAND.blue + "15", color: BRAND.blue }}>
                          {selectedLabels.size} selected
                        </span>
                      </span>
                      <div className="flex gap-2">
                        <button
                          onClick={() => { setSelectedLabels(new Set(analytics.labels.map((l) => l.name))); setExportCount(null); }}
                          className="text-xs font-medium px-3 py-1.5 rounded-lg transition-colors hover:opacity-90"
                          style={{ background: BRAND.blue + "12", color: BRAND.blue }}
                        >Select All</button>
                        <button
                          onClick={() => { setSelectedLabels(new Set()); setExportCount(null); }}
                          className="text-xs font-medium px-3 py-1.5 rounded-lg transition-colors hover:opacity-90"
                          style={{ background: BRAND.border, color: BRAND.text }}
                        >Clear All</button>
                      </div>
                    </div>

                    <div
                      className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 max-h-56 overflow-y-auto p-1 rounded-xl"
                      style={{ background: BRAND.bg }}
                    >
                      {analytics.labels.map((lbl, i) => {
                        const isSelected = selectedLabels.has(lbl.name);
                        return (
                          <label
                            key={lbl.name}
                            className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl border cursor-pointer transition-all"
                            style={{
                              background: isSelected ? BRAND.blue + "10" : BRAND.card,
                              borderColor: isSelected ? BRAND.blue + "50" : BRAND.border,
                            }}
                          >
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={() => toggleLabel(lbl.name)}
                              className="border-gray-300 data-[state=checked]:bg-blue-500 data-[state=checked]:border-blue-500"
                            />
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: getColor(i) }} />
                              <span className="text-xs truncate" style={{ color: isSelected ? BRAND.blue : BRAND.text }}>{lbl.name}</span>
                            </div>
                            <span className="text-xs font-semibold flex-shrink-0" style={{ color: isSelected ? BRAND.blue : BRAND.light }}>
                              {lbl.count ?? 0}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div className="h-px" style={{ background: BRAND.border }} />

                  {/* Export date range */}
                  <div>
                    <p className="text-sm font-medium mb-3" style={{ color: BRAND.heading }}>Date Range <span className="font-normal text-xs" style={{ color: BRAND.light }}>(optional)</span></p>
                    <div className="flex flex-wrap gap-3">
                      <div className="flex flex-col gap-1">
                        <span className="text-xs" style={{ color: BRAND.light }}>Start Date</span>
                        <input
                          type="date"
                          value={exportStart}
                          onChange={(e) => { setExportStart(e.target.value); setExportCount(null); }}
                          className="rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 h-9"
                          style={{ borderColor: BRAND.border, color: BRAND.heading, background: BRAND.bg }}
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-xs" style={{ color: BRAND.light }}>End Date</span>
                        <input
                          type="date"
                          value={exportEnd}
                          onChange={(e) => { setExportEnd(e.target.value); setExportCount(null); }}
                          className="rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 h-9"
                          style={{ borderColor: BRAND.border, color: BRAND.heading, background: BRAND.bg }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Export result banner */}
                  {exportCount !== null && (
                    <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl text-sm" style={{ background: BRAND.green + "12", border: `1px solid ${BRAND.green}30` }}>
                      <FileText className="w-4 h-4 flex-shrink-0" style={{ color: BRAND.green }} />
                      <span style={{ color: BRAND.green }}>
                        <strong>{exportCount.toLocaleString()} leads</strong> match your filters and were exported
                      </span>
                    </div>
                  )}
                  {exportError && (
                    <Alert variant="destructive" className="rounded-xl">
                      <AlertCircle className="h-4 w-4" />
                      <AlertDescription>{exportError}</AlertDescription>
                    </Alert>
                  )}

                  {/* Export buttons */}
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      onClick={handleExportCSV}
                      disabled={isExporting}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all hover:opacity-90 active:scale-95 disabled:opacity-60"
                      style={{ background: BRAND.blue, color: "#fff" }}
                    >
                      {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                      Export CSV
                    </button>
                    <button
                      onClick={handleExportExcel}
                      disabled={isExporting}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all hover:opacity-90 active:scale-95 disabled:opacity-60"
                      style={{ background: BRAND.card, color: BRAND.green, border: `1.5px solid ${BRAND.green}50` }}
                    >
                      {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                      Export Excel
                    </button>
                    <p className="text-xs" style={{ color: BRAND.light }}>
                      {selectedLabels.size === 0
                        ? "No label filter — exports all leads"
                        : `${Array.from(selectedLabels).slice(0, 2).join(", ")}${selectedLabels.size > 2 ? ` +${selectedLabels.size - 2} more` : ""}`}
                    </p>
                  </div>
                </div>
              </div>
            </section>

          </div>
        )}

        {/* ── Footer ── */}
        <footer className="py-6 text-center text-xs" style={{ color: BRAND.light, borderTop: `1px solid ${BRAND.border}` }}>
          © {new Date().getFullYear()} The Wise Parrot · Your Loyal Digital AI Assistant
        </footer>

      </div>
    </div>
  );
}
