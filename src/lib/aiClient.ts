import type {
  AiCategorizeResponse,
  AiExtractTasksResponse,
  AiRoadmapResponse,
  AiSummarizeResponse,
  ChecklistItem,
} from '../types.ts';

async function postJson<T>(url: string, payload: Record<string, unknown>): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status}).`);
  }
  return data;
}

export function generateAiRoadmap(params: {
  title: string;
  content: string;
  checklist: ChecklistItem[];
  attachmentsText: string;
  imageAttachment?: { mimeType: string; data: string };
  timezone: string;
}): Promise<AiRoadmapResponse> {
  return postJson<AiRoadmapResponse>('/api/ai/roadmap', {
    ...params,
    currentDate: new Date().toISOString(),
  });
}

export function categorizeWithAi(params: {
  title: string;
  content: string;
  attachmentsText: string;
  existingCategories: string[];
}): Promise<AiCategorizeResponse> {
  return postJson<AiCategorizeResponse>('/api/ai/categorize', params);
}

export function extractTasksWithAi(params: {
  title: string;
  content: string;
  attachmentsText: string;
  timezone: string;
}): Promise<AiExtractTasksResponse> {
  return postJson<AiExtractTasksResponse>('/api/ai/extract-tasks', {
    ...params,
    currentDate: new Date().toISOString(),
  });
}

export function summarizeWithAi(params: {
  title: string;
  content: string;
  attachmentsText: string;
}): Promise<AiSummarizeResponse> {
  return postJson<AiSummarizeResponse>('/api/ai/summarize', params);
}
