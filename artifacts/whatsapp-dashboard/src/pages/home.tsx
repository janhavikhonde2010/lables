import React, { useState, useCallback } from "react";
import {
  useGetAnalytics,
  getGetAnalyticsQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  Loader2,
  AlertCircle,
  Database,
  Phone,
  Key,
  Users,
  Calendar,
  Tags,
  Activity,
  Download,
  FileText,
  Filter,
  RefreshCw,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import * as XLSX from "xlsx";

const CHART_COLORS = [
  "#10b981", "#059669", "#34d399", "#6ee7b7", "#a7f3d0",
  "#0ea5e9", "#38bdf8", "#7c3aed", "#a78bfa", "#f59e0b",
  "#ef4444", "#f97316", "#ec4899", "#8b5cf6", "#14b8a6",
];

function getColor(i: number) {
  return CHART_COLORS[i % CHART_COLORS.length];
}

interface Creds {
  apiKey: string;
  phoneNumberId: string;
}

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

export default function Home() {
  const [apiKey, setApiKey] = useState("");
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [submittedCreds, setSubmittedCreds] = useState<Creds | null>(null);

  // Label trend date filter state
  const [trendStart, setTrendStart] = useState("");
  const [trendEnd, setTrendEnd] = useState("");
  const [appliedTrendStart, setAppliedTrendStart] = useState<string | undefined>();
  const [appliedTrendEnd, setAppliedTrendEnd] = useState<string | undefined>();

  // Export state
  const [selectedLabels, setSelectedLabels] = useState<Set<string>>(new Set());
  const [exportStart, setExportStart] = useState("");
  const [exportEnd, setExportEnd] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportCount, setExportCount] = useState<number | null>(null);

  // Main analytics query (no date filter)
  const {
    data: analytics,
    isLoading: analyticsLoading,
    error: analyticsError,
  } = useGetAnalytics(
    {
      apiKey: submittedCreds?.apiKey ?? "",
      phoneNumberId: submittedCreds?.phoneNumberId ?? "",
    },
    {
      query: {
        enabled: !!submittedCreds?.apiKey && !!submittedCreds?.phoneNumberId,
        queryKey: getGetAnalyticsQueryKey({
          apiKey: submittedCreds?.apiKey ?? "",
          phoneNumberId: submittedCreds?.phoneNumberId ?? "",
        }),
      },
    }
  );

  // Date-filtered label trend query
  const trendParams = {
    apiKey: submittedCreds?.apiKey ?? "",
    phoneNumberId: submittedCreds?.phoneNumberId ?? "",
    startDate: appliedTrendStart,
    endDate: appliedTrendEnd,
  };

  const trendEnabled =
    !!submittedCreds?.apiKey &&
    !!submittedCreds?.phoneNumberId &&
    !!(appliedTrendStart || appliedTrendEnd);

  const {
    data: trendAnalytics,
    isLoading: trendLoading,
    isFetching: trendFetching,
  } = useGetAnalytics(trendParams, {
    query: {
      enabled: trendEnabled,
      queryKey: getGetAnalyticsQueryKey(trendParams),
    },
  });

  const handleAnalyze = (e: React.FormEvent) => {
    e.preventDefault();
    if (apiKey && phoneNumberId) {
      setSubmittedCreds({ apiKey, phoneNumberId });
    }
  };

  const handleApplyTrendFilter = () => {
    setAppliedTrendStart(trendStart || undefined);
    setAppliedTrendEnd(trendEnd || undefined);
  };

  const handleClearTrendFilter = () => {
    setTrendStart("");
    setTrendEnd("");
    setAppliedTrendStart(undefined);
    setAppliedTrendEnd(undefined);
  };

  const toggleLabel = (name: string) => {
    setSelectedLabels((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
    setExportCount(null);
    setExportError(null);
  };

  const selectAllLabels = () => {
    if (!analytics?.labels) return;
    setSelectedLabels(new Set(analytics.labels.map((l) => l.name)));
    setExportCount(null);
    setExportError(null);
  };

  const clearAllLabels = () => {
    setSelectedLabels(new Set());
    setExportCount(null);
    setExportError(null);
  };

  const fetchExportData = useCallback(async (): Promise<SubscriberRecord[]> => {
    if (!submittedCreds) return [];
    const params = new URLSearchParams({
      apiKey: submittedCreds.apiKey,
      phoneNumberId: submittedCreds.phoneNumberId,
    });
    if (selectedLabels.size > 0) {
      params.set("labels", Array.from(selectedLabels).join(","));
    }
    if (exportStart) params.set("startDate", exportStart);
    if (exportEnd) params.set("endDate", exportEnd);

    const res = await fetch(`/api/whatsapp/export?${params.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: "Export failed" }));
      throw new Error(err.error ?? "Export failed");
    }
    const json = await res.json();
    setExportCount(json.total ?? 0);
    return json.subscribers ?? [];
  }, [submittedCreds, selectedLabels, exportStart, exportEnd]);

  const handleExportCSV = async () => {
    setIsExporting(true);
    setExportError(null);
    try {
      const data = await fetchExportData();
      if (data.length === 0) {
        setExportError("No leads found for the selected filters.");
        return;
      }
      const headers = [
        "Subscriber ID", "Phone (Chat ID)", "First Name", "Last Name",
        "Email", "Labels", "Last Message Time", "Unseen Count",
      ];
      const rows = data.map((s) => [
        s.subscriber_id ?? "",
        s.chat_id ?? "",
        s.first_name ?? "",
        s.last_name ?? "",
        s.email ?? "",
        s.label_names ?? "",
        s.last_message_time ?? "",
        s.unseen_count ?? "",
      ]);
      const csvContent =
        [headers, ...rows]
          .map((row) =>
            row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")
          )
          .join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `whatsapp_leads_${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setExportError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportExcel = async () => {
    setIsExporting(true);
    setExportError(null);
    try {
      const data = await fetchExportData();
      if (data.length === 0) {
        setExportError("No leads found for the selected filters.");
        return;
      }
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
      XLSX.writeFile(wb, `whatsapp_leads_${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (err: unknown) {
      setExportError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setIsExporting(false);
    }
  };

  const isLoading = analyticsLoading;
  const hasError = !!analyticsError || (!isLoading && analytics && !analytics.success);
  const errorMsg = analyticsError
    ? (analyticsError as { message?: string }).message ?? "Failed to fetch analytics"
    : analytics?.error;

  // Determine which label data to show in trend section
  const trendData = trendEnabled && trendAnalytics ? trendAnalytics.labelWise : analytics?.labelWise ?? [];
  const trendTotal = trendEnabled && trendAnalytics ? trendAnalytics.total : analytics?.total ?? 0;

  return (
    <div className="min-h-screen bg-background text-foreground p-6 md:p-12 space-y-8 font-sans dark">
      <div className="max-w-7xl mx-auto space-y-8">

        {/* Header & Credentials */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 border-b border-border pb-8">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-white flex items-center gap-3">
              <Activity className="text-primary w-8 h-8" />
              WhatsApp Analytics
            </h1>
            <p className="text-muted-foreground mt-2 max-w-lg">
              Command center for your WhatsApp business metrics. Enter credentials to view lead analytics.
            </p>
          </div>

          <Card className="w-full md:w-[420px] border-border/50 bg-card/50 backdrop-blur">
            <CardContent className="p-4">
              <form onSubmit={handleAnalyze} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="phoneNumberId" className="text-xs text-muted-foreground uppercase tracking-wider">
                    Phone Number ID
                  </Label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="phoneNumberId"
                      value={phoneNumberId}
                      onChange={(e) => setPhoneNumberId(e.target.value)}
                      className="pl-9 bg-background/50 border-border/50 focus-visible:ring-primary"
                      placeholder="e.g. 448487611678560"
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="apiKey" className="text-xs text-muted-foreground uppercase tracking-wider">
                    API Key
                  </Label>
                  <div className="relative">
                    <Key className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="apiKey"
                      type="password"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      className="pl-9 bg-background/50 border-border/50 focus-visible:ring-primary"
                      placeholder="Your access token"
                      required
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-medium"
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Database className="w-4 h-4 mr-2" />
                  )}
                  Analyze Data
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* States */}
        {!submittedCreds ? (
          <div className="flex flex-col items-center justify-center py-24 text-center border border-dashed border-border/50 rounded-xl bg-card/10">
            <Activity className="w-16 h-16 text-muted-foreground/30 mb-4" />
            <h3 className="text-xl font-medium text-white mb-2">No Data Loaded</h3>
            <p className="text-muted-foreground">Enter your credentials above to initialize the dashboard.</p>
          </div>
        ) : isLoading ? (
          <div className="flex flex-col items-center justify-center py-24 space-y-4">
            <Loader2 className="w-12 h-12 text-primary animate-spin" />
            <p className="text-muted-foreground animate-pulse">Aggregating WhatsApp data...</p>
          </div>
        ) : hasError ? (
          <Alert variant="destructive" className="bg-destructive/10 border-destructive/20 text-destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Analytics Error</AlertTitle>
            <AlertDescription>{errorMsg}</AlertDescription>
          </Alert>
        ) : analytics ? (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 ease-out">

            {/* Key Metrics */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Card className="bg-card border-border/50">
                <CardContent className="p-6 flex flex-col justify-center items-center text-center space-y-2">
                  <div className="p-3 bg-primary/10 rounded-full mb-2">
                    <Users className="w-8 h-8 text-primary" />
                  </div>
                  <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-widest">
                    Total Leads
                  </h3>
                  <div className="text-5xl font-bold tracking-tighter text-white">
                    {analytics.total.toLocaleString()}
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-card border-border/50">
                <CardContent className="p-6 flex flex-col justify-center items-center text-center space-y-2">
                  <div className="p-3 bg-primary/10 rounded-full mb-2">
                    <Tags className="w-8 h-8 text-primary" />
                  </div>
                  <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-widest">
                    Unique Labels
                  </h3>
                  <div className="text-5xl font-bold tracking-tighter text-white">
                    {analytics.labels.length}
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-card border-border/50">
                <CardContent className="p-6 flex flex-col justify-center items-center text-center space-y-2">
                  <div className="p-3 bg-primary/10 rounded-full mb-2">
                    <Calendar className="w-8 h-8 text-primary" />
                  </div>
                  <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-widest">
                    This Month
                  </h3>
                  <div className="text-5xl font-bold tracking-tighter text-white">
                    {analytics.monthWise[analytics.monthWise.length - 1]?.count ?? 0}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Charts Row 1 — Month & Week */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="border-border/50 bg-card">
                <CardHeader>
                  <CardTitle className="text-lg font-medium text-white">Month-wise Acquisition</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={analytics.monthWise}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                        <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                        <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                        <Tooltip
                          contentStyle={{ backgroundColor: "hsl(var(--card))", borderColor: "hsl(var(--border))", color: "white" }}
                          itemStyle={{ color: "hsl(var(--primary))" }}
                        />
                        <Line
                          type="monotone"
                          dataKey="count"
                          stroke="hsl(var(--primary))"
                          strokeWidth={3}
                          dot={{ r: 4, fill: "hsl(var(--background))", strokeWidth: 2 }}
                          activeDot={{ r: 6, fill: "hsl(var(--primary))" }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-border/50 bg-card">
                <CardHeader>
                  <CardTitle className="text-lg font-medium text-white">Week-wise Acquisition</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.weekWise}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                        <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                        <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                        <Tooltip
                          cursor={{ fill: "hsl(var(--muted)/0.5)" }}
                          contentStyle={{ backgroundColor: "hsl(var(--card))", borderColor: "hsl(var(--border))", color: "white" }}
                        />
                        <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Charts Row 2 — Day & Label Pie */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card className="border-border/50 bg-card lg:col-span-2">
                <CardHeader>
                  <CardTitle className="text-lg font-medium text-white">
                    Day-wise Acquisition (Last 30 Days)
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.dayWise.slice(-30)}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                        <XAxis
                          dataKey="label"
                          stroke="hsl(var(--muted-foreground))"
                          fontSize={10}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(val) => val.split(",")[0]}
                        />
                        <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                        <Tooltip
                          cursor={{ fill: "hsl(var(--muted)/0.5)" }}
                          contentStyle={{ backgroundColor: "hsl(var(--card))", borderColor: "hsl(var(--border))", color: "white" }}
                        />
                        <Bar dataKey="count" fill="hsl(var(--primary))" radius={[2, 2, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-border/50 bg-card">
                <CardHeader>
                  <CardTitle className="text-lg font-medium text-white">Label Distribution</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col items-center justify-center">
                  <div className="h-[200px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={analytics.labelWise.slice(0, 10)}
                          cx="50%"
                          cy="50%"
                          innerRadius={55}
                          outerRadius={80}
                          paddingAngle={2}
                          dataKey="count"
                          nameKey="label"
                        >
                          {analytics.labelWise.slice(0, 10).map((_entry, index) => (
                            <Cell key={`cell-${index}`} fill={getColor(index)} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{ backgroundColor: "hsl(var(--card))", borderColor: "hsl(var(--border))", color: "white", borderRadius: "0.5rem" }}
                          itemStyle={{ color: "white" }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="w-full mt-4 max-h-[100px] overflow-y-auto space-y-1.5 pr-1">
                    {analytics.labelWise.slice(0, 10).map((item, i) => (
                      <div key={i} className="flex justify-between items-center text-sm">
                        <div className="flex items-center gap-2">
                          <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: getColor(i) }} />
                          <span className="text-muted-foreground truncate max-w-[120px]">{item.label}</span>
                        </div>
                        <span className="font-medium text-white">{item.count}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* ── LABEL ACTIVITY TREND (date-filtered) ── */}
            <Card className="border-border/50 bg-card">
              <CardHeader>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <CardTitle className="text-lg font-medium text-white flex items-center gap-2">
                      <Activity className="w-5 h-5 text-primary" />
                      Label Activity Trend
                    </CardTitle>
                    <CardDescription className="mt-1">
                      Filter label-wise lead counts by a custom date range
                    </CardDescription>
                  </div>

                  {/* Date range controls */}
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-muted-foreground uppercase tracking-wider">Start Date</span>
                      <Input
                        type="date"
                        value={trendStart}
                        onChange={(e) => setTrendStart(e.target.value)}
                        className="w-40 bg-background/50 border-border/50 text-white text-sm h-9"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-muted-foreground uppercase tracking-wider">End Date</span>
                      <Input
                        type="date"
                        value={trendEnd}
                        onChange={(e) => setTrendEnd(e.target.value)}
                        className="w-40 bg-background/50 border-border/50 text-white text-sm h-9"
                      />
                    </div>
                    <Button
                      onClick={handleApplyTrendFilter}
                      size="sm"
                      className="bg-primary hover:bg-primary/90 h-9"
                      disabled={trendLoading || trendFetching}
                    >
                      {trendLoading || trendFetching ? (
                        <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      ) : (
                        <Filter className="w-3.5 h-3.5 mr-1.5" />
                      )}
                      Apply
                    </Button>
                    {(appliedTrendStart || appliedTrendEnd) && (
                      <Button
                        onClick={handleClearTrendFilter}
                        size="sm"
                        variant="outline"
                        className="h-9 border-border/50 text-muted-foreground hover:text-white"
                      >
                        <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                        Clear
                      </Button>
                    )}
                  </div>
                </div>

                {/* Active filter badge */}
                {(appliedTrendStart || appliedTrendEnd) && (
                  <div className="flex items-center gap-2 mt-3 pt-3 border-t border-border/30">
                    <span className="text-xs text-muted-foreground">Filtered:</span>
                    {appliedTrendStart && (
                      <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-xs">
                        From {appliedTrendStart}
                      </Badge>
                    )}
                    {appliedTrendEnd && (
                      <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-xs">
                        To {appliedTrendEnd}
                      </Badge>
                    )}
                    <span className="text-xs text-muted-foreground ml-auto">
                      {trendTotal.toLocaleString()} leads in range
                    </span>
                  </div>
                )}
              </CardHeader>

              <CardContent>
                {trendLoading || trendFetching ? (
                  <div className="flex items-center justify-center h-[280px]">
                    <Loader2 className="w-8 h-8 text-primary animate-spin" />
                  </div>
                ) : trendData.length === 0 ? (
                  <div className="flex items-center justify-center h-[280px] text-muted-foreground text-sm">
                    No activity data found for the selected date range.
                  </div>
                ) : (
                  <div className="h-[320px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={trendData}
                        layout="vertical"
                        margin={{ left: 8, right: 24, top: 4, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                        <XAxis
                          type="number"
                          stroke="hsl(var(--muted-foreground))"
                          fontSize={12}
                          tickLine={false}
                          axisLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="label"
                          stroke="hsl(var(--muted-foreground))"
                          fontSize={11}
                          tickLine={false}
                          axisLine={false}
                          width={130}
                          tick={{ fill: "hsl(var(--muted-foreground))" }}
                        />
                        <Tooltip
                          cursor={{ fill: "hsl(var(--muted)/0.3)" }}
                          contentStyle={{ backgroundColor: "hsl(var(--card))", borderColor: "hsl(var(--border))", color: "white" }}
                        />
                        <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                          {trendData.map((_entry, index) => (
                            <Cell key={`trend-${index}`} fill={getColor(index)} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* ── LEAD EXPORT BY LABEL ── */}
            <Card className="border-border/50 bg-card">
              <CardHeader>
                <CardTitle className="text-lg font-medium text-white flex items-center gap-2">
                  <Download className="w-5 h-5 text-primary" />
                  Export Leads by Label
                </CardTitle>
                <CardDescription>
                  Select one or more labels and an optional date range, then download as CSV or Excel
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">

                {/* Label multi-select */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-white">
                      Select Labels
                      <span className="ml-2 text-xs text-muted-foreground">
                        ({selectedLabels.size} selected)
                      </span>
                    </span>
                    <div className="flex gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={selectAllLabels}
                        className="text-xs h-7 text-primary hover:text-primary hover:bg-primary/10"
                      >
                        Select All
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={clearAllLabels}
                        className="text-xs h-7 text-muted-foreground hover:text-white"
                      >
                        Clear All
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 max-h-60 overflow-y-auto p-1">
                    {analytics.labels.map((lbl, i) => (
                      <label
                        key={lbl.name}
                        className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                          selectedLabels.has(lbl.name)
                            ? "border-primary/40 bg-primary/10"
                            : "border-border/40 bg-background/30 hover:border-border hover:bg-background/50"
                        }`}
                      >
                        <Checkbox
                          checked={selectedLabels.has(lbl.name)}
                          onCheckedChange={() => toggleLabel(lbl.name)}
                          className="border-border/50 data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                        />
                        <div className="flex items-center gap-1.5 min-w-0">
                          <div
                            className="w-2 h-2 rounded-full flex-shrink-0"
                            style={{ backgroundColor: getColor(i) }}
                          />
                          <span className="text-sm text-muted-foreground truncate">{lbl.name}</span>
                        </div>
                        <span className="ml-auto text-xs text-primary font-medium flex-shrink-0">
                          {lbl.count ?? 0}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                <Separator className="bg-border/30" />

                {/* Export date range */}
                <div className="space-y-3">
                  <span className="text-sm font-medium text-white">Date Range (optional)</span>
                  <div className="flex flex-wrap gap-3">
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-muted-foreground uppercase tracking-wider">Start Date</span>
                      <Input
                        type="date"
                        value={exportStart}
                        onChange={(e) => { setExportStart(e.target.value); setExportCount(null); }}
                        className="w-44 bg-background/50 border-border/50 text-white text-sm h-9"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-muted-foreground uppercase tracking-wider">End Date</span>
                      <Input
                        type="date"
                        value={exportEnd}
                        onChange={(e) => { setExportEnd(e.target.value); setExportCount(null); }}
                        className="w-44 bg-background/50 border-border/50 text-white text-sm h-9"
                      />
                    </div>
                  </div>
                </div>

                {/* Export count preview */}
                {exportCount !== null && (
                  <div className="flex items-center gap-2 px-4 py-3 bg-primary/10 border border-primary/20 rounded-lg">
                    <FileText className="w-4 h-4 text-primary flex-shrink-0" />
                    <span className="text-sm text-primary font-medium">
                      {exportCount.toLocaleString()} leads match your filters
                    </span>
                  </div>
                )}

                {/* Export error */}
                {exportError && (
                  <Alert variant="destructive" className="bg-destructive/10 border-destructive/20">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>{exportError}</AlertDescription>
                  </Alert>
                )}

                {/* Export buttons */}
                <div className="flex flex-wrap gap-3">
                  <Button
                    onClick={handleExportCSV}
                    disabled={isExporting}
                    className="bg-primary hover:bg-primary/90 text-primary-foreground"
                  >
                    {isExporting ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4 mr-2" />
                    )}
                    Export as CSV
                  </Button>
                  <Button
                    onClick={handleExportExcel}
                    disabled={isExporting}
                    variant="outline"
                    className="border-primary/40 text-primary hover:bg-primary/10 hover:text-primary"
                  >
                    {isExporting ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <FileText className="w-4 h-4 mr-2" />
                    )}
                    Export as Excel
                  </Button>
                  <p className="text-xs text-muted-foreground self-center">
                    {selectedLabels.size === 0
                      ? "No label filter — exports all leads"
                      : `Exporting leads with: ${Array.from(selectedLabels).slice(0, 3).join(", ")}${selectedLabels.size > 3 ? ` +${selectedLabels.size - 3} more` : ""}`}
                  </p>
                </div>
              </CardContent>
            </Card>

          </div>
        ) : null}
      </div>
    </div>
  );
}
