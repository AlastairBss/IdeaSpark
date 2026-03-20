import { useState } from "react";
import { Button } from "@/components/ui/button";
import { PlusCircle, MessageCircle, Zap } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import DashboardShell from "@/components/DashboardShell";
import ScoreRing from "@/components/ScoreRing";
import ChatPanel from "@/components/ChatPanel";
import { useAuth } from "@/lib/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabaseClient";
import type { DbIdea, DbMatch, DbProfile } from "@/lib/types";

const Dashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [activeChat, setActiveChat] = useState<DbMatch | null>(null);

  const {
    data: profile,
  } = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: async (): Promise<DbProfile | null> => {
      if (!user) return null;
      const { data, error } = await supabase
        .from("ideamatcherdatabase")
        .select("*")
        .eq("auth_user_id", user.id)
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data as DbProfile) ?? null;
    },
    enabled: !!user,
  });

  const {
    data: ideas,
    isLoading: ideasLoading,
    error: ideasError,
  } = useQuery({
    queryKey: ["ideas", user?.id],
    queryFn: async (): Promise<DbIdea[]> => {
      if (!user) return [];
      const { data, error } = await supabase
        .from("ideas")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as DbIdea[];
    },
    enabled: !!user,
  });

  const {
    data: matches,
    isLoading: matchesLoading,
    error: matchesError,
  } = useQuery({
    queryKey: ["matches", user?.id],
    queryFn: async (): Promise<DbMatch[]> => {
      if (!user) return [];
      const { data, error } = await supabase
        .from("matches")
        .select("*")
        .or(`user_id_1.eq.${user.id},user_id_2.eq.${user.id}`)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as DbMatch[];
    },
    enabled: !!user,
  });

  const isPremium = profile?.plan === "premium";
  const visibleMatches = matches
    ? (isPremium ? matches.slice(0, 10) : matches.slice(0, 3))
    : [];

  return (
    <DashboardShell>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground mt-1">Your ideas, scores, and matches</p>
        </div>
        <Button variant="coral" onClick={() => navigate("/new-idea")}>
          <PlusCircle className="w-4 h-4" /> Post Idea
        </Button>
      </div>

      {/* Ideas */}
      <section className="mb-12">
        <h2 className="text-lg font-semibold text-foreground mb-4">Your Ideas</h2>
        {ideasLoading && <p className="text-sm text-muted-foreground">Loading ideas...</p>}
        {ideasError && (
          <p className="text-sm text-destructive">
            Failed to load ideas.
          </p>
        )}
        <div className="grid gap-4">
          {ideas?.map((idea, i) => (
            <motion.div
              key={idea.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className="bg-card border border-border rounded-2xl p-6 shadow-card flex items-start gap-6"
            >
              <ScoreRing score={idea.ai_score ?? 0} size={80} />
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-foreground text-lg">{idea.title}</h3>
                <p className="text-muted-foreground text-sm mt-1 line-clamp-2">{idea.description}</p>
                {idea.ai_feedback && (
                  <div className="mt-3 bg-secondary/50 rounded-lg p-3">
                    <p className="text-sm text-muted-foreground">
                      <span className="font-medium text-foreground">AI Feedback:</span> {idea.ai_feedback}
                    </p>
                  </div>
                )}
                <p className="text-xs text-muted-foreground mt-2">
                  Posted {new Date(idea.created_at).toLocaleDateString()}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Matches */}
      <section>
        <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
          <Zap className="w-5 h-5 text-accent" /> Your Matches
        </h2>
        {matchesLoading && <p className="text-sm text-muted-foreground">Loading matches...</p>}
        {matchesError && (
          <p className="text-sm text-destructive">
            Failed to load matches.
          </p>
        )}
        <div className="grid md:grid-cols-2 gap-4">
          {visibleMatches.map((match, i) => {
            const isUser1 = match.user_id_1 === user?.id;
            const myIdeaId = isUser1 ? match.idea_id_1 : match.idea_id_2;
            const otherIdeaId = isUser1 ? match.idea_id_2 : match.idea_id_1;
            const myIdea = ideas?.find(idea => idea.id === myIdeaId);
            return (
            <motion.div
              key={match.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 + i * 0.1 }}
              className="bg-card border border-border rounded-2xl p-6 shadow-card"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-medium text-foreground">
                  Match for your idea {myIdea?.title ?? `#${myIdeaId}`}
                </span>
                <span className="text-xs text-muted-foreground">
                  Other idea #{otherIdeaId}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Created {new Date(match.created_at).toLocaleDateString()}
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => setActiveChat(match)}
              >
                <MessageCircle className="w-4 h-4" /> Chat
              </Button>
            </motion.div>
          );})}
        </div>
      </section>

      {/* Chat Panel */}
      {activeChat && (
        <ChatPanel match={activeChat} onClose={() => setActiveChat(null)} />
      )}
    </DashboardShell>
  );
};

export default Dashboard;
