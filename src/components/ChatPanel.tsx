import { useState, useRef, useEffect, useCallback } from "react";
import { X, Send, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/lib/AuthContext";
import type { DbMatch, DbMessage } from "@/lib/types";
import { supabase } from "@/lib/supabaseClient";

interface ChatPanelProps {
  match: DbMatch;
  onClose: () => void;
}

const ChatPanel = ({ match, onClose }: ChatPanelProps) => {
  const { user } = useAuth();
  const [messages, setMessages] = useState<DbMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  /* ── Load messages + poll for new ones every 3 s ── */
  useEffect(() => {
    let lastTimestamp: string | null = null;

    const loadMessages = async () => {
      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .eq("match_id", Number(match.id))
        .order("created_at", { ascending: true });

      if (error) {
        console.error(
          "Failed to load messages:",
          error.message,
          error.details,
          error.hint,
          error.code,
        );
      } else if (data && data.length > 0) {
        setMessages(data as DbMessage[]);
        lastTimestamp = (data[data.length - 1] as DbMessage).created_at;
      }
    };

    const pollNewMessages = async () => {
      let query = supabase
        .from("messages")
        .select("*")
        .eq("match_id", Number(match.id))
        .order("created_at", { ascending: true });

      if (lastTimestamp) {
        query = query.gt("created_at", lastTimestamp);
      }

      const { data, error } = await query;

      if (error) {
        console.error(
          "Failed to poll messages:",
          error.message,
          error.details,
          error.hint,
          error.code,
        );
        return;
      }

      if (data && data.length > 0) {
        const incoming = data as DbMessage[];
        setMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m.id));
          const fresh = incoming.filter((m) => !existingIds.has(m.id));
          return fresh.length > 0 ? [...prev, ...fresh] : prev;
        });
        lastTimestamp = incoming[incoming.length - 1].created_at;
      }
    };

    loadMessages();

    const intervalId = setInterval(pollNewMessages, 1000);

    return () => {
      clearInterval(intervalId);
    };
  }, [match.id]);

  /* ── Auto-scroll on new messages ── */
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  /* ── Send handler ── */
  const send = useCallback(async () => {
    if (!input.trim() || !user) return;

    const content = input.trim();
    setInput("");
    setSendError(null);
    setSending(true);

    try {
      const { data, error } = await supabase
        .from("messages")
        .insert({
          match_id: Number(match.id),
          sender_id: user.id,
          content,
        })
        .select()
        .single();

      if (error) {
        console.error(
          "Failed to send message:",
          error.message,
          error.details,
          error.hint,
          error.code,
        );
        setSendError(error.message ?? "Failed to send message");
        setInput(content); // restore so the user can retry
        return;
      }

      // Optimistically add the message to the local list so it appears
      // immediately, even when Supabase Realtime is not configured.
      if (data) {
        setMessages((prev) =>
          prev.some((m) => m.id === (data as DbMessage).id)
            ? prev
            : [...prev, data as DbMessage],
        );
      }

      // Fire-and-forget notification to the other user
      const recipientId =
        match.user_id_1 === user.id ? match.user_id_2 : match.user_id_1;
      if (recipientId) {
        supabase
          .from("notifications")
          .insert({
            user_id: recipientId,
            message: "You have a new message in a match conversation.",
            read: false,
          })
          .then(({ error: notifError }) => {
            if (notifError) {
              console.error(
                "Failed to send notification:",
                notifError.message,
                notifError.details,
                notifError.hint,
                notifError.code,
              );
            }
          });
      }
    } catch (err: unknown) {
      // Network failures, unexpected throws, etc.
      const msg = err instanceof Error ? err.message : String(err);
      console.error("Unexpected error sending message:", msg);
      setSendError(msg);
      setInput(content);
    } finally {
      setSending(false);
    }
  }, [input, user, match]);

  return (
    <motion.div
      initial={{ x: 400, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 400, opacity: 0 }}
      className="fixed right-0 top-0 h-full w-full max-w-md bg-card border-l border-border shadow-elevated z-50 flex flex-col"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-border">
        <div>
          <h3 className="font-semibold text-foreground">Match Chat</h3>
          <p className="text-xs text-muted-foreground">Discuss this idea connection.</p>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose}>
          <X className="w-4 h-4" />
        </Button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
        {messages.map((msg) => {
          const isMe = msg.sender_id === user?.id;
          return (
            <div key={msg.id} className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${isMe
                  ? "gradient-accent text-accent-foreground rounded-br-md"
                  : "bg-secondary text-secondary-foreground rounded-bl-md"
                  }`}
              >
                {msg.content}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Error banner */}
      <AnimatePresence>
        {sendError && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="px-5 py-2 bg-destructive/10 border-t border-destructive/30 flex items-center gap-2 text-sm text-destructive overflow-hidden"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="truncate">{sendError}</span>
            <button
              onClick={() => setSendError(null)}
              className="ml-auto text-xs underline shrink-0"
            >
              dismiss
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Input */}
      <div className="px-5 py-4 border-t border-border flex gap-2">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          placeholder="Type a message..."
          className="flex-1"
          disabled={sending}
        />
        <Button
          variant="coral"
          size="icon"
          onClick={send}
          disabled={!input.trim() || sending}
        >
          <Send className="w-4 h-4" />
        </Button>
      </div>
    </motion.div>
  );
};

export default ChatPanel;
