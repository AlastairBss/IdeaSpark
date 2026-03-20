import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";

const MESSAGES = [
    "🧠 Reading your idea...",
    "🤔 Hmm, interesting...",
    "📊 Checking the market size...",
    "🔍 Scanning for competitors...",
    "💡 Calculating originality...",
    "⚡ Almost done...",
];

const AIThinkingLoader = () => {
    const [index, setIndex] = useState(0);

    useEffect(() => {
        const interval = setInterval(() => {
            setIndex((prev) => (prev + 1) % MESSAGES.length);
        }, 3000);
        return () => clearInterval(interval);
    }, []);

    return (
        <div className="flex flex-col items-center justify-center py-16 gap-10">
            {/* Spinning coral ring */}
            <div className="relative w-[140px] h-[140px]">
                <svg
                    viewBox="0 0 100 100"
                    className="w-full h-full animate-spin"
                    style={{ animationDuration: "1.8s" }}
                >
                    <circle
                        cx="50"
                        cy="50"
                        r="45"
                        fill="none"
                        stroke="hsl(var(--border))"
                        strokeWidth="8"
                    />
                    <circle
                        cx="50"
                        cy="50"
                        r="45"
                        fill="none"
                        stroke="hsl(var(--coral))"
                        strokeWidth="8"
                        strokeLinecap="round"
                        strokeDasharray={2 * Math.PI * 45}
                        strokeDashoffset={2 * Math.PI * 45 * 0.7}
                    />
                </svg>
                {/* Pulsing brain emoji in the center */}
                <motion.span
                    className="absolute inset-0 flex items-center justify-center text-4xl select-none"
                    animate={{ scale: [1, 1.15, 1] }}
                    transition={{ repeat: Infinity, duration: 1.2 }}
                >
                    🧠
                </motion.span>
            </div>

            {/* Cycling messages */}
            <div className="h-8 flex items-center justify-center">
                <AnimatePresence mode="wait">
                    <motion.p
                        key={index}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.2 }}
                        className="text-lg text-muted-foreground font-medium"
                    >
                        {MESSAGES[index]}
                    </motion.p>
                </AnimatePresence>
            </div>

            {/* Subtitle */}
            <p className="text-sm text-muted-foreground/60">
                Our AI is thinking hard about your idea...
            </p>
        </div>
    );
};

export default AIThinkingLoader;
