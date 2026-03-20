import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Sparkles, Loader2 } from "lucide-react";
import { useNavigate, Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import ScoreRing from "@/components/ScoreRing";
import AIThinkingLoader from "@/components/AIThinkingLoader";
import DashboardShell from "@/components/DashboardShell";
import { useAuth } from "@/lib/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import { generateAIScoreWithGroq, getPairSimilarityWithGroq, generateStructuredIdeaWithGroq } from "@/lib/ai";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

const NewIdea = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [problem, setProblem] = useState("");
  const [mode, setMode] = useState<"manual" | "ai-writer">("manual");
  const [aiDraft, setAiDraft] = useState("");
  const [aiDraftLoading, setAiDraftLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ score: number; feedback: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [limitReached, setLimitReached] = useState(false);

  useEffect(() => {
    if (!user) return;
    let isMounted = true;
    const checkLimit = async () => {
      const { data: profile } = await supabase
        .from("ideamatcherdatabase")
        .select("plan")
        .eq("auth_user_id", user.id)
        .limit(1)
        .maybeSingle();
      const plan = (profile as { plan?: string } | null)?.plan ?? "free";
      if (plan === "premium") return;
      const { count } = await supabase
        .from("ideas")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id);
      if (isMounted && (count ?? 0) >= 5) {
        setLimitReached(true);
        setError("You have reached the free limit of 5 ideas. Upgrade to premium for unlimited ideas.");
      }
    };
    checkLimit();
    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setError("You must be logged in to post an idea.");
      return;
    }
    // Enforce free vs premium limits
    try {
      const { data: profile } = await supabase
        .from("ideamatcherdatabase")
        .select("*")
        .eq("auth_user_id", user.id)
        .limit(1)
        .maybeSingle();
      const plan = (profile as any)?.plan ?? "free";
      if (plan !== "premium") {
        const { count } = await supabase
          .from("ideas")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id);
        if ((count ?? 0) >= 5) {
          setError("You have reached the free limit of 5 ideas. Upgrade to premium for unlimited ideas.");
          setLimitReached(true);
          return;
        }
      }
    } catch (limitErr: any) {
      console.error(limitErr);
      setError(limitErr.message ?? "Unable to verify plan limits.");
      return;
    }
    setLoading(true);
    setError(null);
    setLimitReached(false);

    // Guarantee the loading screen is visible for at least 3 seconds
    const minDelay = new Promise((r) => setTimeout(r, 3000));

    try {
      // 0. Duplicate check — block if the user already posted a similar idea
      const { data: existingIdeas, error: existingError } = await supabase
        .from("ideas")
        .select("id, title, description, problem_statement")
        .eq("user_id", user.id);

      if (existingError) {
        console.error("Failed to fetch existing ideas for duplicate check:", existingError);
      }

      if (existingIdeas && existingIdeas.length > 0) {
        const newIdea = { title, description, problem };
        for (const existing of existingIdeas) {
          try {
            const { similarity } = await getPairSimilarityWithGroq({
              idea1: newIdea,
              idea2: {
                title: existing.title,
                description: existing.description,
                problem: existing.problem_statement,
              },
            });
            if (similarity >= 70) {
              setError("You already have a similar idea posted. Please post a unique idea.");
              setLoading(false);
              return;
            }
          } catch (simErr) {
            console.error("Similarity check failed for idea", existing.id, simErr);
            // Continue checking other ideas even if one comparison fails
          }
        }
      }

      // 1. Get AI score from Groq (runs in parallel with the min delay)
      const [ai] = await Promise.all([
        generateAIScoreWithGroq({ title, description, problem }),
        minDelay,
      ]);

      // 2. Save idea to Supabase
      const { data, error: insertError } = await supabase
        .from("ideas")
        .insert({
          title,
          description,
          problem_statement: problem,
          ai_score: ai.score,
          ai_feedback: ai.feedback,
          user_id: user.id,
        })
        .select()
        .single();

      if (insertError) throw insertError;

      console.log("[Match] Idea saved to Supabase", { ideaId: data.id, userId: user.id });

      // 3. Fetch ALL other ideas (different users)
      const { data: otherIdeas, error: othersError } = await supabase
        .from("ideas")
        .select("id, user_id, title, description, problem_statement")
        .neq("user_id", user.id);

      console.log("[Match] Fetched other ideas", { count: otherIdeas?.length ?? 0, error: othersError, otherIdeas: otherIdeas ?? [] });

      if (othersError) {
        console.error("[Match] Error fetching other ideas", othersError);
      }

      if (!othersError && otherIdeas && otherIdeas.length > 0) {
        console.log("[Match] Starting matching: comparing new idea to", otherIdeas.length, "other ideas");
        const currentIdea = {
          title: data.title,
          description: data.description,
          problem: data.problem_statement,
        };

        const matchRows: {
          user_id_1: string;
          user_id_2: string;
          idea_id_1: number;
          idea_id_2: number;
          match_score?: number;
        }[] = [];

        for (const other of otherIdeas) {
          const otherIdea = {
            title: other.title,
            description: other.description,
            problem: other.problem_statement,
          };

          try {
            console.log("[Match] Calling Groq for pair", { currentIdeaId: data.id, otherIdeaId: other.id });
            const { similarity } = await getPairSimilarityWithGroq({ idea1: currentIdea, idea2: otherIdea });
            console.log("[Match] Groq similarity result", { otherIdeaId: other.id, similarity });

            if (similarity >= 70) {
              matchRows.push({
                user_id_1: user.id,
                user_id_2: other.user_id,
                idea_id_1: data.id,
                idea_id_2: other.id,
                match_score: similarity,
              });
              console.log("[Match] Queued match (similarity >= 70)", { idea_id_1: data.id, idea_id_2: other.id, similarity });
            }
          } catch (pairErr) {
            console.error("[Match] Groq error for pair", { otherIdeaId: other.id, err: pairErr });
          }
        }

        if (matchRows.length > 0) {
          console.log("[Match] Inserting matches into Supabase", { count: matchRows.length, rows: matchRows });
          const { error: insertMatchError } = await supabase.from("matches").insert(matchRows);

          if (insertMatchError) {
            console.error("[Match] Matches insert failed (check RLS allows INSERT for authenticated users)", insertMatchError);
          } else {
            console.log("[Match] Matches inserted successfully");
            const notificationRows: { user_id: string; message: string; read: boolean }[] = [];
            const message = "You have a new match! Someone posted a similar idea.";
            for (const row of matchRows) {
              notificationRows.push({ user_id: row.user_id_1, message, read: false });
              notificationRows.push({ user_id: row.user_id_2, message, read: false });
            }
            await supabase.from("notifications").insert(notificationRows);
            console.log("[Match] Notifications inserted", { count: notificationRows.length });
          }
        } else {
          console.log("[Match] No pairs with similarity >= 70");
        }
      } else {
        console.log("[Match] No other ideas to compare against");
      }

      // 4. Store result locally for UI
      setResult({ score: data.ai_score, feedback: data.ai_feedback ?? "" });
    } catch (err: any) {
      console.error(err);
      setError(err.message ?? "Failed to analyze and save idea.");
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateWithAI = async () => {
    if (!aiDraft.trim()) {
      setError("Please describe your idea before generating.");
      return;
    }
    setError(null);
    setAiDraftLoading(true);
    try {
      const structured = await generateStructuredIdeaWithGroq({ raw: aiDraft });
      setTitle(structured.title);
      setDescription(structured.description);
      setProblem(structured.problem);
      setMode("manual");
    } catch (err: any) {
      console.error(err);
      setError(err.message ?? "Failed to generate structured idea with AI.");
    } finally {
      setAiDraftLoading(false);
    }
  };

  return (
    <DashboardShell>
      <div className="max-w-2xl mx-auto">
        <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-6 transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back to dashboard
        </Link>

        <h1 className="text-3xl font-bold text-foreground mb-2">Post a new idea</h1>
        <p className="text-muted-foreground mb-8">Share your vision and get AI-powered feedback instantly.</p>

        <AnimatePresence mode="wait">
          {loading ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.4 }}
              className="bg-card rounded-2xl border border-border p-8 shadow-card"
            >
              <AIThinkingLoader />
            </motion.div>
          ) : !result ? (
            <motion.div
              key="form"
              initial={{ opacity: 1 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <Tabs value={mode} onValueChange={v => setMode(v as "manual" | "ai-writer")}>
                <TabsList className="mb-4">
                  <TabsTrigger value="manual">Manual</TabsTrigger>
                  <TabsTrigger value="ai-writer">AI Writer</TabsTrigger>
                </TabsList>

                <TabsContent value="manual">
                  <form onSubmit={handleSubmit} className="space-y-6">
                    <div>
                      <Label htmlFor="title">Idea Title</Label>
                      <Input
                        id="title"
                        value={title}
                        onChange={e => setTitle(e.target.value)}
                        placeholder="e.g. EcoTrack — Carbon Footprint Tracker"
                        required
                        className="mt-1.5"
                      />
                    </div>
                    <div>
                      <Label htmlFor="description">Full Description</Label>
                      <Textarea
                        id="description"
                        value={description}
                        onChange={e => setDescription(e.target.value)}
                        placeholder="Describe your idea in detail..."
                        required
                        className="mt-1.5 min-h-[120px]"
                      />
                    </div>
                    <div>
                      <Label htmlFor="problem">Problem Statement</Label>
                      <Textarea
                        id="problem"
                        value={problem}
                        onChange={e => setProblem(e.target.value)}
                        placeholder="What problem does this solve?"
                        required
                        className="mt-1.5 min-h-[100px]"
                      />
                    </div>
                    {error && <p className="text-sm text-destructive">{error}</p>}
                    {limitReached && (
                      <div className="rounded-lg border border-border bg-secondary/50 p-4 space-y-3">
                        <p className="text-sm text-foreground">
                          You have reached the free limit of 5 ideas. Upgrade to premium for unlimited ideas.
                        </p>
                        <Button
                          type="button"
                          variant="coral"
                          onClick={() => navigate("/profile")}
                        >
                          Upgrade to Premium
                        </Button>
                      </div>
                    )}
                    <Button
                      type="submit"
                      variant="coral"
                      size="lg"
                      disabled={loading || limitReached}
                      className="w-full"
                    >
                      <Sparkles className="w-4 h-4" /> Get AI Score & Feedback
                    </Button>
                  </form>
                </TabsContent>

                <TabsContent value="ai-writer">
                  <div className="space-y-4">
                    <Label htmlFor="ai-writer-input">Describe your idea in plain English</Label>
                    <Textarea
                      id="ai-writer-input"
                      value={aiDraft}
                      onChange={e => setAiDraft(e.target.value)}
                      placeholder="e.g. I want to build an app where people can match with others who have similar startup ideas and work together..."
                      className="min-h-[180px] mt-1.5"
                    />
                    {error && <p className="text-sm text-destructive">{error}</p>}
                    <Button
                      type="button"
                      variant="coral"
                      size="lg"
                      className="w-full"
                      onClick={handleGenerateWithAI}
                      disabled={aiDraftLoading}
                    >
                      {aiDraftLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" /> Generating with AI...
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" /> Generate with AI
                        </>
                      )}
                    </Button>
                  </div>
                </TabsContent>
              </Tabs>
            </motion.div>
          ) : (
            <motion.div
              key="result"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="space-y-8"
            >
              <div className="bg-card rounded-2xl border border-border p-8 shadow-card text-center">
                <h2 className="text-lg font-semibold text-foreground mb-6">Your AI Score</h2>
                <ScoreRing score={result.score} size={140} />
                <p className="text-3xl font-bold text-foreground mt-4">{result.score}/100</p>
              </div>

              <div className="bg-card rounded-2xl border border-border p-8 shadow-card">
                <h2 className="text-lg font-semibold text-foreground mb-3">AI Feedback</h2>
                <p className="text-muted-foreground leading-relaxed">{result.feedback}</p>
              </div>

              <div className="flex gap-3">
                <Button variant="coral" onClick={() => navigate("/dashboard")} className="flex-1">
                  Go to Dashboard
                </Button>
                <Button variant="outline" onClick={() => { setResult(null); setTitle(""); setDescription(""); setProblem(""); }}>
                  Post Another
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </DashboardShell>
  );
};

export default NewIdea;
