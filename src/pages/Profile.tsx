import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, BadgeCheck, Loader2 } from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import { useAuth } from "@/lib/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import type { DbIdea, DbProfile } from "@/lib/types";
import ScoreRing from "@/components/ScoreRing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const Profile = () => {
  const { user } = useAuth();
  const location = useLocation();
  const [profile, setProfile] = useState<DbProfile | null>(null);
  const [ideas, setIdeas] = useState<DbIdea[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [handle, setHandle] = useState("");
  const [bio, setBio] = useState("");
  const [skills, setSkills] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;

    // Handle Stripe return with upgrade success (e.g. /profile?upgrade=success)
    const params = new URLSearchParams(location.search);
    const upgradeSuccess = params.get("upgrade") === "success";

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [{ data: profiles }, { data: ideasData }] = await Promise.all([
          supabase
            .from("ideamatcherdatabase")
            .select("*")
            .eq("auth_user_id", user.id)
            .limit(1)
            .maybeSingle(),
          supabase
            .from("ideas")
            .select("*")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false }),
        ]);

        if (profiles) {
          let p = profiles as DbProfile;

          if (upgradeSuccess && p.plan !== "premium") {
            const { data: updated, error: planError } = await supabase
              .from("ideamatcherdatabase")
              .update({ plan: "premium" })
              .eq("id", p.id)
              .select()
              .single();
            if (!planError && updated) {
              p = updated as DbProfile;
            }
          }

          setProfile(p);
          setHandle(p.handle);
          setBio(p.bio ?? "");
          setSkills(p.skills ?? "");
        }

        if (ideasData) {
          setIdeas(ideasData as DbIdea[]);
        }
      } catch (err: any) {
        setError(err.message ?? "Failed to load profile.");
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [user?.id, location.search]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    setSaving(true);
    setError(null);
    try {
      const { error: updateError } = await supabase
        .from("ideamatcherdatabase")
        .update({
          handle,
          bio,
          skills,
        })
        .eq("id", profile.id);
      if (updateError) throw updateError;
      setProfile({ ...profile, handle, bio, skills });
    } catch (err: any) {
      setError(err.message ?? "Failed to update profile.");
    } finally {
      setSaving(false);
    }
  };

  const avgScore =
    ideas.length > 0
      ? Math.round(
          ideas.reduce((sum, idea) => sum + (idea.ai_score ?? 0), 0) / ideas.length,
        )
      : 0;

  const memberSince = profile
    ? new Date(profile.created_at).toLocaleDateString()
    : user
    ? new Date(user.created_at ?? Date.now()).toLocaleDateString()
    : "";

  const isPremium = profile?.plan === "premium";

  return (
    <DashboardShell>
      <div className="max-w-3xl mx-auto">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to dashboard
        </Link>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between mb-8">
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-3xl font-bold text-foreground">
                    {handle || user?.email || "Your profile"}
                  </h1>
                  {isPremium && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-coral/10 px-2.5 py-0.5 text-xs font-semibold text-coral">
                      <BadgeCheck className="w-3 h-3" /> Premium
                    </span>
                  )}
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  Member since {memberSince}
                </p>
              </div>
              <div className="flex flex-col items-center gap-2">
                <ScoreRing score={avgScore} size={90} />
                <span className="text-xs text-muted-foreground">
                  Overall Score (avg. idea score)
                </span>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-8">
              <form onSubmit={handleSave} className="space-y-4">
                <div>
                  <Label htmlFor="handle">Handle</Label>
                  <Input
                    id="handle"
                    value={handle}
                    onChange={e => setHandle(e.target.value)}
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="bio">Bio</Label>
                  <Textarea
                    id="bio"
                    value={bio}
                    onChange={e => setBio(e.target.value)}
                    placeholder="Tell others what you're building or interested in..."
                    className="mt-1.5 min-h-[80px]"
                  />
                </div>
                <div>
                  <Label htmlFor="skills">Skills (comma-separated)</Label>
                  <Input
                    id="skills"
                    value={skills}
                    onChange={e => setSkills(e.target.value)}
                    placeholder="e.g. React, Product, Fintech"
                    className="mt-1.5"
                  />
                </div>
                {error && <p className="text-sm text-destructive">{error}</p>}
                <Button type="submit" variant="coral" disabled={saving}>
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Saving...
                    </>
                  ) : (
                    "Save profile"
                  )}
                </Button>
                {!isPremium && (
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-2"
                    onClick={() => {
                      const checkoutUrl = import.meta.env.VITE_STRIPE_CHECKOUT_URL as string | undefined;
                      if (!checkoutUrl) {
                        setError("Stripe checkout URL is not configured.");
                        return;
                      }
                      window.location.href = checkoutUrl;
                    }}
                  >
                    Upgrade to Premium – $9.99/mo
                  </Button>
                )}
              </form>

              <div className="space-y-4">
                <h2 className="text-sm font-semibold text-foreground">Your skills</h2>
                {skills ? (
                  <div className="flex flex-wrap gap-2">
                    {skills
                      .split(",")
                      .map(s => s.trim())
                      .filter(Boolean)
                      .map(skill => (
                        <span
                          key={skill}
                          className="inline-flex items-center rounded-full bg-secondary px-3 py-1 text-xs text-secondary-foreground"
                        >
                          {skill}
                        </span>
                      ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Add some skills so others know what you bring.
                  </p>
                )}

                <h2 className="text-sm font-semibold text-foreground mt-6">
                  Recent ideas
                </h2>
                {ideas.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    You haven't posted any ideas yet.
                  </p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {ideas.slice(0, 5).map(idea => (
                      <li key={idea.id} className="flex items-center justify-between">
                        <span className="truncate mr-2">{idea.title}</span>
                        <span className="text-xs text-muted-foreground">
                          Score: {idea.ai_score ?? 0}/100
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </DashboardShell>
  );
};

export default Profile;

