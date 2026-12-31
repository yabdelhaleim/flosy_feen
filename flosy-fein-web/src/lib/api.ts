// Base API Client
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("flosy_token");
}

export function setToken(token: string) {
  if (typeof window !== "undefined") {
    localStorage.setItem("flosy_token", token);
  }
}

export function removeToken() {
  if (typeof window !== "undefined") {
    localStorage.removeItem("flosy_token");
    localStorage.removeItem("flosy_user");
  }
}

export function getUser() {
  if (typeof window === "undefined") return null;
  const user = localStorage.getItem("flosy_user");
  return user ? JSON.parse(user) : null;
}

export function setUser(user: any) {
  if (typeof window !== "undefined") {
    localStorage.setItem("flosy_user", JSON.stringify(user));
  }
}

async function request(endpoint: string, options: RequestInit = {}) {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (res.status === 401) {
      removeToken();
      if (typeof window !== "undefined" && !window.location.pathname.includes("/auth")) {
        window.location.href = "/auth/login";
      }
    }
    const errorMsg = data?.message || "حدث خطأ غير متوقع، برجاء المحاولة لاحقاً";
    const err = new Error(errorMsg) as any;
    err.errors = data?.errors;
    err.status = res.status;
    throw err;
  }

  return data;
}

// 🔐 Authentication API
export const authApi = {
  login: async (credentials: { email: string; password: string }) => {
    const res = await request("/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    });
    if (res.data?.token) {
      setToken(res.data.token);
      setUser(res.data.user);
    }
    return res.data;
  },

  register: async (data: { name: string; email: string; password: string; password_confirmation: string }) => {
    const res = await request("/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    });
    if (res.data?.token) {
      setToken(res.data.token);
      setUser(res.data.user);
    }
    return res.data;
  },

  logout: async () => {
    try {
      await request("/auth/logout", { method: "POST" });
    } finally {
      removeToken();
    }
  },
};

// 📊 Unified Summary & Dashboard API
export const summaryApi = {
  get: async () => {
    const res = await request("/summary");
    return res.data;
  },
};

export const dashboardApi = {
  getSummary: async (month?: string) => {
    const query = month ? `?month=${month}` : "";
    const res = await request(`/dashboard${query}`);
    return res.data;
  },
};

// 💸 Expenses API
export const expenseApi = {
  getAll: async (filters?: { month?: string; category?: string; from?: string; to?: string }) => {
    const params = new URLSearchParams();
    if (filters?.month) params.append("month", filters.month);
    if (filters?.category) params.append("category", filters.category);
    if (filters?.from) params.append("from", filters.from);
    if (filters?.to) params.append("to", filters.to);

    const query = params.toString() ? `?${params.toString()}` : "";
    const res = await request(`/expenses${query}`);
    return res.data;
  },

  create: async (data: {
    title: string;
    amount: number;
    category: string;
    date: string;
    description?: string;
  }) => {
    const res = await request("/expenses", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res.data;
  },

  update: async (
    id: number,
    data: Partial<{ title: string; amount: number; category: string; date: string; description?: string }>
  ) => {
    const res = await request(`/expenses/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
    return res.data;
  },

  delete: async (id: number) => {
    return await request(`/expenses/${id}`, { method: "DELETE" });
  },
};

// 📅 Installments API
export const installmentApi = {
  getAll: async (status?: string) => {
    const query = status ? `?status=${status}` : "";
    const res = await request(`/installments${query}`);
    return res.data;
  },

  create: async (data: {
    title: string;
    amount: number;
    type: "one_time" | "recurring";
    start_date: string;
    total_installments?: number;
    description?: string;
  }) => {
    const res = await request("/installments", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res.data;
  },

  markAsPaid: async (installmentId: number, paymentId: number) => {
    const res = await request(`/installments/${installmentId}/payments/${paymentId}/pay`, {
      method: "PATCH",
    });
    return res.data;
  },

  delete: async (id: number) => {
    return await request(`/installments/${id}`, { method: "DELETE" });
  },
};

// 👤 Profile API
export const profileApi = {
  get: async () => {
    const res = await request("/profile");
    return res.data;
  },

  update: async (data: {
    name?: string;
    salary_amount?: number;
    salary_day?: number;
    youtube_api_key?: string | null;
  }) => {
    const res = await request("/profile", {
      method: "PUT",
      body: JSON.stringify(data),
    });
    setUser(res.data);
    return res.data;
  },

  exportData: async () => {
    const res = await request("/account/export");
    return res.data;
  },

  deleteAccount: async (confirmation: string) => {
    return await request("/account", {
      method: "DELETE",
      body: JSON.stringify({ confirmation }),
    });
  },
};

// 🎯 Goals & Smart Tracker API
export const goalApi = {
  getDashboard: async () => {
    const res = await request("/goals");
    return res.data;
  },
  create: async (data: {
    title: string;
    domain: string;
    total_hours: number;
    daily_minutes: number;
    start_date?: string;
    deadline: string;
    target_amount?: number | null;
  }) => {
    const res = await request("/goals", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res.data;
  },
  getOne: async (id: string | number) => {
    const res = await request(`/goals/${id}`);
    return res.data;
  },
  remove: async (id: string | number) => {
    return await request(`/goals/${id}`, { method: "DELETE" });
  },
  addSavings: async (id: string | number, amount: number) => {
    const res = await request(`/goals/${id}/savings`, {
      method: "POST",
      body: JSON.stringify({ amount }),
    });
    return res;
  },
  rebalance: async (id: string | number) => {
    const res = await request(`/goals/${id}/rebalance`, { method: "POST" });
    return res;
  },
  completeTask: async (taskId: number) => {
    const res = await request(`/goal-tasks/${taskId}/complete`, { method: "PATCH" });
    return res;
  },
  postponeTask: async (taskId: number) => {
    const res = await request(`/goal-tasks/${taskId}/postpone`, { method: "PATCH" });
    return res;
  },
  splitTask: async (taskId: number) => {
    const res = await request(`/goal-tasks/${taskId}/split`, { method: "POST" });
    return res;
  },
  getWeeklyReview: async () => {
    const res = await request("/goals/review/weekly");
    return res.data;
  },
  createReward: async (data: { title: string; xp_required: number }) => {
    const res = await request("/goals/rewards", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res.data;
  },
  claimReward: async (id: number) => {
    const res = await request(`/goals/rewards/${id}/claim`, { method: "PATCH" });
    return res;
  },
};

// 🎬 Content Studio API (Zero-AI Research & YouTube Analytics)
export const studioApi = {
  research: async (data: { keyword: string; region?: string; format?: string }) => {
    const res = await request("/studio/research", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res.data;
  },
  analyzeChannel: async (channel: string) => {
    const res = await request("/studio/channel", {
      method: "POST",
      body: JSON.stringify({ channel }),
    });
    return res.data;
  },
  scoreTitle: async (title: string) => {
    const res = await request("/studio/score-title", {
      method: "POST",
      body: JSON.stringify({ title }),
    });
    return res.data;
  },
  convertToGoal: async (data: { title: string; format?: "shorts" | "long" }) => {
    const res = await request("/studio/to-goal", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res;
  },
  getRecommendations: async (status?: string) => {
    const q = status ? `?status=${encodeURIComponent(status)}` : "";
    const res = await request(`/studio/recommendations${q}`);
    return res.data;
  },
  saveRecommendation: async (payload: {
    platform?: string;
    target_format: string;
    duration_bucket?: string;
    topic_label: string;
    edited_title?: string;
    angle_tag?: string;
    hook_pattern?: string;
    title_candidates_json?: any[];
    script_outline_json?: string[];
    opportunity_score?: number;
    confidence_score?: number;
    reasons_json?: string[];
  }) => {
    const res = await request("/studio/recommendations", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res;
  },
  rejectRecommendation: async (id: number, rejectionReason?: string) => {
    const res = await request(`/studio/recommendations/${id}/reject`, {
      method: "POST",
      body: JSON.stringify(rejectionReason ? { rejection_reason: rejectionReason } : {}),
    });
    return res;
  },
  convertRecommendationToGoal: async (id: number, title?: string) => {
    const res = await request(`/studio/recommendations/${id}/to-goal`, {
      method: "POST",
      body: JSON.stringify(title ? { title } : {}),
    });
    return res;
  },
  getFeedbackSummary: async () => {
    const res = await request("/studio/recommendations/feedback-summary");
    return res.data;
  },
  scanMatches: async () => {
    const res = await request("/studio/recommendations/scan-matches", {
      method: "POST",
    });
    return res.data;
  },
  confirmMatch: async (id: number, contentItemId: number) => {
    const res = await request(`/studio/recommendations/${id}/confirm-match`, {
      method: "POST",
      body: JSON.stringify({ content_item_id: contentItemId }),
    });
    return res;
  },
  dismissMatch: async (id: number) => {
    const res = await request(`/studio/recommendations/${id}/dismiss-match`, {
      method: "POST",
    });
    return res;
  },
};

// 🔗 YouTube OAuth 2.0 & Official Analytics API (Phase 6)
export const youtubeOAuthApi = {
  getStatus: async () => {
    const res = await request("/oauth/youtube/status");
    return res.data;
  },
  getConnectUrl: async () => {
    const res = await request("/oauth/youtube/connect");
    return res.data;
  },
  syncNow: async (connectionId?: number) => {
    const res = await request("/oauth/youtube/sync", {
      method: "POST",
      body: JSON.stringify(connectionId ? { connection_id: connectionId } : {}),
    });
    return res;
  },
  disconnect: async (connectionId: number) => {
    const res = await request("/oauth/youtube/disconnect", {
      method: "POST",
      body: JSON.stringify({ connection_id: connectionId }),
    });
    return res;
  },
};

// 🌐 Multi-Platform OAuth Connectors & Cross-Platform Analytics (Phase 7)
export const multiPlatformApi = {
  getStatus: async () => {
    const res = await request("/oauth/platforms/status");
    return res.data;
  },
  getConnectUrl: async (platform: "instagram" | "facebook" | "tiktok") => {
    const res = await request(`/oauth/platforms/${platform}/connect`);
    return res.data;
  },
  syncNow: async (platform: "instagram" | "facebook" | "tiktok", connectionId?: number) => {
    const res = await request(`/oauth/platforms/${platform}/sync`, {
      method: "POST",
      body: JSON.stringify(connectionId ? { connection_id: connectionId } : {}),
    });
    return res;
  },
  disconnect: async (platform: "instagram" | "facebook" | "tiktok", connectionId: number) => {
    const res = await request(`/oauth/platforms/${platform}/disconnect`, {
      method: "POST",
      body: JSON.stringify({ connection_id: connectionId }),
    });
    return res;
  },
};

// 💼 Brand Fit Commercial Readiness API (Phase 8 — Non-Offer)
export const brandFitApi = {
  evaluate: async () => {
    const res = await request("/intelligence/brand-fit");
    return res.data;
  },
};

// 🔮 Evidence-Gated Predictive Intelligence & Funnel Calibration (Phase 9)
export const predictiveApi = {
  get: async (platform = "youtube") => {
    const res = await request(`/intelligence/predictions?platform=${encodeURIComponent(platform)}`);
    return res.data;
  },
};

// 📢 Verified Active Advertising Opportunities (Phase 10)
export const activeAdsApi = {
  list: async (platform?: string) => {
    const q = platform ? `?platform=${encodeURIComponent(platform)}` : "";
    const res = await request(`/intelligence/active-ads${q}`);
    return res.data;
  },
};

// 🚀 Unified Growth Co-Pilot & Study Summarizer API
export const copilotApi = {
  getCampaigns: async () => {
    const res = await request("/copilot");
    return res.data;
  },
  createCampaign: async (data: {
    title: string;
    domain: string;
    objective: string;
    source_identifier?: string;
    competitor_sources?: string[];
    baseline_value?: number;
    target_gain: number;
    duration_days: number;
  }) => {
    const res = await request("/copilot", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res;
  },
  getCampaignDetail: async (id: number | string) => {
    const res = await request(`/copilot/${id}`);
    return res.data;
  },
  syncCampaign: async (id: number | string, manualValue?: number) => {
    const res = await request(`/copilot/${id}/sync`, {
      method: "POST",
      body: JSON.stringify(manualValue !== undefined ? { manual_value: manualValue } : {}),
    });
    return res;
  },
  actionToGoal: async (id: number | string, title: string) => {
    const res = await request(`/copilot/${id}/action-to-goal`, {
      method: "POST",
      body: JSON.stringify({ title }),
    });
    return res;
  },
  deleteCampaign: async (id: number | string) => {
    return await request(`/copilot/${id}`, { method: "DELETE" });
  },
  summarizeStudy: async (data: { video_url?: string; notes?: string }) => {
    const res = await request("/copilot/study/summarize", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res.data;
  },
  scheduleSpacedRepetition: async (title: string) => {
    const res = await request("/copilot/study/spaced-repetition", {
      method: "POST",
      body: JSON.stringify({ title }),
    });
    return res;
  },
};

// 💬 Smart Personal Assistant API
export const assistantApi = {
  history: async () => {
    const res = await request("/assistant/history");
    return res.data;
  },
  clearHistory: async () => {
    const res = await request("/assistant/history", { method: "DELETE" });
    return res;
  },
  chat: async (message: string, context?: Record<string, any>, replyToMessageId?: string | number | null) => {
    const body: Record<string, any> = { message, context: context || {} };
    if (replyToMessageId && /^\d+$/.test(String(replyToMessageId))) {
      body.reply_to_message_id = Number(replyToMessageId);
    }
    const res = await request("/assistant/chat", {
      method: "POST",
      body: JSON.stringify(body),
    });
    return res.data;
  },
  learn: async (data: {
    phrase?: string;
    intent?: string;
    wrong_intent?: string;
    alias?: string;
    category?: string;
  }) => {
    const res = await request("/assistant/learn", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res.data;
  },
  execute: async (type: string, payload: Record<string, any>, messageId?: string) => {
    const res = await request("/assistant/execute", {
      method: "POST",
      body: JSON.stringify({
        type,
        payload,
        message_id: messageId && /^\d+$/.test(messageId) ? Number(messageId) : undefined,
      }),
    });
    return res;
  },
};