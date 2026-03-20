export interface DbIdea {
  id: number;
  user_id: string;
  title: string;
  description: string;
  problem_statement: string;
  ai_score: number | null;
  ai_feedback: string | null;
  created_at: string;
}

export interface DbMatch {
  id: number;
  user_id_1: string;
  user_id_2: string;
  idea_id_1: number;
  idea_id_2: number;
   match_score: number | null;
  created_at: string;
}

export interface DbMessage {
  id: number;
  match_id: number;
  sender_id: string;
  content: string;
  created_at: string;
}

export interface DbProfile {
  id: number;
  auth_user_id: string;
  handle: string;
  plan: string | null;
  bio: string | null;
  skills: string | null;
  created_at: string;
}

export interface DbNotification {
  id: number;
  user_id: string;
  message: string;
  read: boolean;
  created_at: string;
}

