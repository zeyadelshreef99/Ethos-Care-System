import axios from "axios";
import api from "@/lib/api";
import { LocationRecord } from "@/types/api";
import type { CreateCaseDto } from "@/services/cases.service";

export interface Visit {
  id: string;
  name: string;
  place: string | null;
  token: string;
  createdAt: string;
  endsAt: string;
  endedAt: string | null;
  open: boolean;
  createdBy: string | null;
}

export interface VisitListItem extends Visit {
  volunteers: number;
  cases: number;
}

export interface VisitReport {
  visit: Visit;
  totals: {
    volunteers: number;
    cases: number;
    newFamilies: number;
    urgent: number;
    missingNationalId: number;
    late: number;
  };
  volunteers: { id: string; name: string; phone: string; cases: number; approved: number }[];
  needs: { name: string; requested: number }[];
  cases: {
    id: string;
    applicantName: string;
    caseType: string;
    priority: string;
    lifecycleStatus: string;
    hasNationalId: boolean;
    late: boolean;
    newFamily: boolean;
    volunteer: string | null;
    createdAt: string;
  }[];
}

export interface VisitStatsResponse {
  visits: number;
  openVisits: number;
  activeVolunteers: number;
  cases: number;
  approved: number;
  volunteers: {
    id: string;
    name: string;
    phone: string;
    visits: number;
    cases: number;
    approved: number;
  }[];
}

export interface VisitLinkInfo {
  name: string;
  place: string | null;
  endsAt: string;
  open: boolean;
}

/** رسالة الخادم العربية إن وُجدت (أخطاء التحقق ترجع قائمة إنجليزية فلا تُعرض) */
export const serverMessage = (error: unknown, fallback: string) => {
  const message = (error as { response?: { data?: { message?: unknown } } } | null)?.response
    ?.data?.message;
  return typeof message === "string" ? message : fallback;
};

export const statusOf = (error: unknown) =>
  (error as { response?: { status?: number } } | null)?.response?.status;

export const visitsService = {
  list: async () => (await api.get<VisitListItem[]>("/field-visits")).data,
  create: async (body: { name: string; place?: string; endsAt: string }) =>
    (await api.post<Visit>("/field-visits", body)).data,
  extend: async (id: string, endsAt: string) =>
    (await api.patch<Visit>(`/field-visits/${id}`, { endsAt })).data,
  close: async (id: string) => (await api.post<Visit>(`/field-visits/${id}/close`)).data,
  report: async (id: string) => (await api.get<VisitReport>(`/field-visits/${id}`)).data,
  stats: async (days: number) =>
    (await api.get<VisitStatsResponse>("/field-visits/stats", { params: { days } })).data,
};

// عميل منفصل للمتطوع: لا يرسل توكن موظف مسجّل على نفس الجهاز ولا يحوّل لصفحة الدخول
const link = axios.create({ baseURL: api.defaults.baseURL });
const auth = (session: string) => ({ headers: { Authorization: `Bearer ${session}` } });
const at = (token: string) => `/visit-links/${encodeURIComponent(token)}`;

export const visitLinkService = {
  info: async (token: string) => (await link.get<VisitLinkInfo>(at(token))).data,
  locations: async (token: string) =>
    (await link.get<LocationRecord[]>(`${at(token)}/locations`)).data,
  join: async (token: string, body: { name: string; phone: string }) =>
    (await link.post<{ session: string; sent: number }>(`${at(token)}/join`, body)).data,
  me: async (token: string, session: string) =>
    (await link.get<{ sent: number }>(`${at(token)}/me`, auth(session))).data,
  submit: async (
    token: string,
    session: string,
    payload: CreateCaseDto,
    meta: { submissionId: string; writtenAt: string },
  ) => {
    const { familyId, ...body } = payload;
    void familyId; // المتطوع لا يربط الحالة بملف أسرة؛ الخادم يربطها بالرقم القومي
    return (
      await link.post<{ sent: number }>(`${at(token)}/cases`, { ...body, ...meta }, auth(session))
    ).data;
  },
};
