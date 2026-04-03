import React, { useState } from "react";
import { 
  useGetAnalytics, 
  useGetSubscribers, 
  useGetLabels, 
  getGetAnalyticsQueryKey, 
  getGetSubscribersQueryKey, 
  getGetLabelsQueryKey 
} from "@workspace/api-client-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  Legend, 
  ResponsiveContainer 
} from "recharts";
import { Loader2, AlertCircle, Database, Phone, Key, Users, Calendar, Tags, Activity } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

export default function Home() {
  const [apiKey, setApiKey] = useState("");
  const [phoneNumberId, setPhoneNumberId] = useState("");
  
  const [submittedCreds, setSubmittedCreds] = useState<{ apiKey: string; phoneNumberId: string } | null>(null);

  const { data: analytics, isLoading: analyticsLoading, error: analyticsError } = useGetAnalytics(
    { apiKey: submittedCreds?.apiKey || "", phoneNumberId: submittedCreds?.phoneNumberId || "" },
    { query: { enabled: !!submittedCreds?.apiKey && !!submittedCreds?.phoneNumberId, queryKey: getGetAnalyticsQueryKey({ apiKey: submittedCreds?.apiKey || "", phoneNumberId: submittedCreds?.phoneNumberId || "" }) } }
  );

  const { data: subscribers, isLoading: subscribersLoading } = useGetSubscribers(
    { apiKey: submittedCreds?.apiKey || "", phoneNumberId: submittedCreds?.phoneNumberId || "" },
    { query: { enabled: !!submittedCreds?.apiKey && !!submittedCreds?.phoneNumberId, queryKey: getGetSubscribersQueryKey({ apiKey: submittedCreds?.apiKey || "", phoneNumberId: submittedCreds?.phoneNumberId || "" }) } }
  );

  const { data: labels, isLoading: labelsLoading } = useGetLabels(
    { apiKey: submittedCreds?.apiKey || "", phoneNumberId: submittedCreds?.phoneNumberId || "" },
    { query: { enabled: !!submittedCreds?.apiKey && !!submittedCreds?.phoneNumberId, queryKey: getGetLabelsQueryKey({ apiKey: submittedCreds?.apiKey || "", phoneNumberId: submittedCreds?.phoneNumberId || "" }) } }
  );

  const handleAnalyze = (e: React.FormEvent) => {
    e.preventDefault();
    if (apiKey && phoneNumberId) {
      setSubmittedCreds({ apiKey, phoneNumberId });
    }
  };

  const isLoading = analyticsLoading || subscribersLoading || labelsLoading;
  const isError = analyticsError || (!isLoading && analytics && !analytics.success);
  const errorMsg = analyticsError ? (analyticsError as any).message || "Failed to fetch analytics" : analytics?.error;

  const getChartColor = (index: number) => {
    const colors = ["#10b981", "#059669", "#047857", "#34d399", "#6ee7b7"];
    return colors[index % colors.length];
  };

  return (
    <div className="min-h-screen bg-background text-foreground p-6 md:p-12 space-y-8 font-sans dark">
      <div className="max-w-6xl mx-auto space-y-8">
        
        {/* Header & Configuration */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 border-b border-border pb-8">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-white flex items-center gap-3">
              <Activity className="text-primary w-8 h-8" />
              WhatsApp Analytics
            </h1>
            <p className="text-muted-foreground mt-2 max-w-lg">
              Command center for your WhatsApp business metrics. Enter your credentials to view comprehensive lead analytics.
            </p>
          </div>
          
          <Card className="w-full md:w-[400px] border-border/50 bg-card/50 backdrop-blur">
            <CardContent className="p-4">
              <form onSubmit={handleAnalyze} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="phoneNumberId" className="text-xs text-muted-foreground uppercase tracking-wider">Phone Number ID</Label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input 
                      id="phoneNumberId" 
                      value={phoneNumberId} 
                      onChange={(e) => setPhoneNumberId(e.target.value)} 
                      className="pl-9 bg-background/50 border-border/50 focus-visible:ring-primary"
                      placeholder="e.g. 123456789"
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="apiKey" className="text-xs text-muted-foreground uppercase tracking-wider">API Key</Label>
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
                <Button type="submit" className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-medium" disabled={isLoading}>
                  {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Database className="w-4 h-4 mr-2" />}
                  Analyze Data
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Dashboard Content */}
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
        ) : isError ? (
          <Alert variant="destructive" className="bg-destructive/10 border-destructive/20 text-destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Analytics Error</AlertTitle>
            <AlertDescription>
              {errorMsg}
            </AlertDescription>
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
                  <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-widest">Total Leads</h3>
                  <div className="text-5xl font-bold tracking-tighter text-white">{analytics.total.toLocaleString()}</div>
                </CardContent>
              </Card>
              
              <Card className="bg-card border-border/50">
                <CardContent className="p-6 flex flex-col justify-center items-center text-center space-y-2">
                  <div className="p-3 bg-primary/10 rounded-full mb-2">
                    <Tags className="w-8 h-8 text-primary" />
                  </div>
                  <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-widest">Labels Used</h3>
                  <div className="text-5xl font-bold tracking-tighter text-white">{analytics.labels.length}</div>
                </CardContent>
              </Card>

              <Card className="bg-card border-border/50">
                <CardContent className="p-6 flex flex-col justify-center items-center text-center space-y-2">
                  <div className="p-3 bg-primary/10 rounded-full mb-2">
                    <Calendar className="w-8 h-8 text-primary" />
                  </div>
                  <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-widest">This Month</h3>
                  <div className="text-5xl font-bold tracking-tighter text-white">
                    {analytics.monthWise[analytics.monthWise.length - 1]?.count || 0}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Charts Row 1 */}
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
                          contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', color: 'white' }}
                          itemStyle={{ color: 'hsl(var(--primary))' }}
                        />
                        <Line type="monotone" dataKey="count" stroke="hsl(var(--primary))" strokeWidth={3} dot={{ r: 4, fill: 'hsl(var(--background))', strokeWidth: 2 }} activeDot={{ r: 6, fill: 'hsl(var(--primary))' }} />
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
                          cursor={{ fill: 'hsl(var(--muted)/0.5)' }}
                          contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', color: 'white' }}
                        />
                        <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Charts Row 2 */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card className="border-border/50 bg-card lg:col-span-2">
                <CardHeader>
                  <CardTitle className="text-lg font-medium text-white">Day-wise Acquisition (Last 30 Days)</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.dayWise.slice(-30)}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                        <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false} tickFormatter={(val) => val.split(' ')[0]} />
                        <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                        <Tooltip 
                          cursor={{ fill: 'hsl(var(--muted)/0.5)' }}
                          contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', color: 'white' }}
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
                          data={analytics.labelWise}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={80}
                          paddingAngle={2}
                          dataKey="count"
                          nameKey="label"
                        >
                          {analytics.labelWise.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color || getChartColor(index)} />
                          ))}
                        </Pie>
                        <Tooltip 
                          contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', color: 'white', borderRadius: '0.5rem' }}
                          itemStyle={{ color: 'white' }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="w-full mt-4 max-h-[100px] overflow-y-auto pr-2 space-y-2">
                    {analytics.labelWise.map((label, i) => (
                      <div key={i} className="flex justify-between items-center text-sm">
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: label.color || getChartColor(i) }} />
                          <span className="text-muted-foreground truncate max-w-[120px]">{label.label}</span>
                        </div>
                        <span className="font-medium text-white">{label.count}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Recent Subscribers Table */}
            <Card className="border-border/50 bg-card">
              <CardHeader>
                <CardTitle className="text-lg font-medium text-white">Recent Subscribers</CardTitle>
                <CardDescription>Latest raw data entries from your WhatsApp business account</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="rounded-md border border-border/50 overflow-hidden">
                  <Table>
                    <TableHeader className="bg-muted/50">
                      <TableRow className="border-border/50 hover:bg-transparent">
                        <TableHead className="text-muted-foreground">ID / Phone</TableHead>
                        <TableHead className="text-muted-foreground">Name</TableHead>
                        <TableHead className="text-muted-foreground">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {analytics.rawData.slice(0, 10).map((sub: any, i) => (
                        <TableRow key={i} className="border-border/50 hover:bg-muted/20">
                          <TableCell className="font-medium font-mono text-xs">{sub.id || sub.phone || 'Unknown'}</TableCell>
                          <TableCell className="text-muted-foreground">{sub.name || 'N/A'}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20">
                              Active
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                      {analytics.rawData.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={3} className="h-24 text-center text-muted-foreground">
                            No recent subscribers found.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>

          </div>
        ) : null}

      </div>
    </div>
  );
}
