/**
 * API Service for MeetMind
 * Handles all communication with the FastAPI backend
 */

import axios from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

export interface Meeting {
  id: string;
  title: string;
  created_at: string;
  transcript: string;
  summary: string;
}

export interface MeetingListItem {
  id: string;
  title: string;
  created_at: string;
  summary_preview: string;
}

/**
 * Get all meetings
 */
export async function getMeetings(): Promise<MeetingListItem[]> {
  try {
    const response = await api.get<MeetingListItem[]>('/api/meetings');
    return response.data;
  } catch (error) {
    console.error('Error fetching meetings:', error);
    throw error;
  }
}

/**
 * Get a specific meeting by ID
 */
export async function getMeeting(id: string): Promise<Meeting> {
  try {
    const response = await api.get<Meeting>(`/api/meetings/${id}`);
    return response.data;
  } catch (error) {
    console.error('Error fetching meeting:', error);
    throw error;
  }
}

/**
 * Create a new meeting
 */
export async function createMeeting(title: string): Promise<Meeting> {
  try {
    const response = await api.post<Meeting>('/api/meetings', { title });
    return response.data;
  } catch (error) {
    console.error('Error creating meeting:', error);
    throw error;
  }
}

/**
 * Delete a meeting
 */
export async function deleteMeeting(id: string): Promise<void> {
  try {
    await api.delete(`/api/meetings/${id}`);
  } catch (error) {
    console.error('Error deleting meeting:', error);
    throw error;
  }
}

export default api;