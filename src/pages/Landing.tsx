import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Lightbulb, Zap, MessageCircle, ArrowRight } from "lucide-react";
import { useNavigate, Link } from "react-router-dom";
import { useTheme } from "@/lib/ThemeContext";

const features = [
  {
    icon: Lightbulb,
    title: "Post Your Idea",
    description: "Share your vision with a title, description, and problem statement.",
  },
  {
    icon: Zap,
    title: "Get AI Feedback",
    description: "Receive an instant score out of 100 and actionable insights.",
  },
  {
    icon: MessageCircle,
    title: "Match & Chat",
    description: "Connect with complementary ideas and collaborate in real-time.",
  },
];

const Landing = () => {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();

  const handleDoubleClick = () => {
    toggleTheme();
  };

  return (
    <div
      className="min-h-screen bg-background"
      onDoubleClick={handleDoubleClick}
    >
      {/* Nav */}
      <nav className="flex items-center justify-between px-6 py-4 max-w-7xl mx-auto">
        <Link to="/" className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg gradient-accent flex items-center justify-center">
            <Lightbulb className="w-4 h-4 text-accent-foreground" />
          </div>
          <span className="text-xl font-bold text-foreground">IdeaMatch</span>
        </Link>
        <div className="flex items-center gap-3">
          <Button variant="ghost" onClick={() => navigate("/login")}>Log in</Button>
          <Button variant="coral" onClick={() => navigate("/signup")}>Sign up</Button>
        </div>
      </nav>

      {/* Hero */}
      <section className="px-6 pt-20 pb-32 max-w-7xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          className="max-w-3xl"
        >
          <h1 className="text-5xl md:text-7xl font-bold text-foreground leading-[1.05] mb-6">
            Turn ideas into
            <br />
            <span className="text-accent">connections.</span>
          </h1>
          <p className="text-lg md:text-xl text-muted-foreground max-w-xl mb-10 leading-relaxed">
            Post your idea, get AI-powered feedback, and match with founders building complementary solutions.
          </p>
          <div className="flex flex-wrap gap-4">
            <Button variant="hero" size="lg" onClick={() => navigate("/signup")} className="px-8 py-6">
              Get started <ArrowRight className="w-5 h-5 ml-1" />
            </Button>
            <Button variant="outline" size="lg" onClick={() => navigate("/login")} className="px-8 py-6 text-base">
              I have an account
            </Button>
          </div>
        </motion.div>
      </section>

      {/* Features */}
      <section className="px-6 pb-32 max-w-7xl mx-auto">
        <div className="grid md:grid-cols-3 gap-8">
          {features.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.2 + i * 0.15 }}
              className="bg-card rounded-2xl p-8 shadow-card border border-border"
            >
              <div className="w-12 h-12 rounded-xl bg-accent/10 flex items-center justify-center mb-5">
                <f.icon className="w-6 h-6 text-accent" />
              </div>
              <h3 className="text-lg font-semibold text-card-foreground mb-2">{f.title}</h3>
              <p className="text-muted-foreground leading-relaxed">{f.description}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border px-6 py-8">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <span className="text-sm text-muted-foreground">© 2026 IdeaMatch</span>
          <span className="text-sm text-muted-foreground">Built for builders.</span>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
