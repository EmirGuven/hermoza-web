"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, MessageCircle, SendHorizontal, X } from "lucide-react";
import { submitContact, type ActionState } from "@/app/admin/actions";
import { trackAppointment } from "@/components/contact-form";
import { hasConsent } from "@/components/cookie-consent";
import { FORM_STEP, STEPS, initialBot, leadNote, reply, type BotState, type Info } from "@/lib/chat-bot";

type Message = { role: "user" | "assistant"; content: string };

const STORE = "hermoza_chat";

/** Sağ alttaki sohbet (hazır akışlı bot, lib/chat-bot.ts). Konuşma sekme açık kaldıkça korunur (sessionStorage). */
export function ChatWidget({ metaPixelId, ...info }: Info & { metaPixelId?: string }) {
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [bot, setBot] = useState<BotState>(initialBot);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  /** null: form kapalı; metin: formdaki hazır "projeniz" notu */
  const [formNote, setFormNote] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  // Kayıtlı konuşma ilk çizimden sonra yüklenir (sunucu HTML'iyle uyuşmazlık olmasın)
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved = JSON.parse(sessionStorage.getItem(STORE) || "null");
        if (saved?.bot) {
          setMessages(saved.messages);
          setBot(saved.bot);
          setSent(saved.sent);
        }
      } catch {}
      setLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (loaded) sessionStorage.setItem(STORE, JSON.stringify({ messages: messages.slice(-30), bot, sent }));
  }, [loaded, messages, bot, sent]);

  // Sohbet açıkken bülten penceresi araya girmesin (cookie-consent.tsx bakar)
  useEffect(() => {
    document.documentElement.toggleAttribute("data-chat-open", open);
    return () => document.documentElement.removeAttribute("data-chat-open");
  }, [open]);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [open, messages, busy, formNote, sent]);

  async function send(value: string, chip = false) {
    const content = value.trim();
    if (!content || busy) return;
    const turn = reply(bot, content, info, chip);
    setMessages((m) => [...m, { role: "user", content }]);
    setText("");
    setBot(turn.state);
    setBusy(true);
    for (const line of turn.replies) {
      // Cevap anında düşmesin: uzunluğa göre kısa bir "yazıyor" süresi
      await new Promise((r) => setTimeout(r, Math.min(1600, 400 + line.length * 9)));
      setMessages((m) => [...m, { role: "assistant", content: line }]);
    }
    setBusy(false);
    if (turn.openForm && !sent) setFormNote(leadNote(turn.state));
  }

  const chips = !busy && !sent && formNote === null && bot.step < FORM_STEP ? STEPS[bot.step].chips : [];

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-4 right-4 z-[60] flex items-center gap-2.5 rounded-full bg-forest px-5 py-3.5 text-sm font-normal text-white shadow-xl ring-1 ring-white/20 transition-colors hover:bg-forest-deep"
      >
        <MessageCircle className="size-5" strokeWidth={1.5} />
        Bize yazın
      </button>
    );

  const bubble = "max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-sm font-light leading-relaxed";

  return (
    <div
      role="dialog"
      aria-label="Hermoza sohbet"
      onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      className="fixed inset-x-2 bottom-2 z-[75] flex h-[min(600px,calc(100svh-16px))] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/10 sm:left-auto sm:right-4 sm:bottom-4 sm:w-[380px]"
    >
      <header className="flex items-center justify-between bg-forest px-4 py-3 text-white">
        <div>
          <p className="text-sm font-medium tracking-wide">Hermoza</p>
          <p className="text-[11px] text-white/65">Otomatik asistan</p>
        </div>
        <button type="button" onClick={() => setOpen(false)} aria-label="Sohbeti kapat" className="p-1 text-white/70 hover:text-white">
          <X className="size-5" strokeWidth={1.5} />
        </button>
      </header>

      {/* data-clarity-mask: yazışma ve form Microsoft Clarity kayıtlarına girmez */}
      <div ref={list} data-clarity-mask="true" aria-live="polite" className="flex-1 space-y-3 overflow-y-auto overscroll-contain bg-neutral-50 p-4">
        {[{ role: "assistant", content: STEPS[0].ask } as Message, ...messages].map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : "flex"}>
            <p className={`${bubble} ${m.role === "user" ? "bg-forest text-white" : "bg-white text-ink ring-1 ring-black/5"}`}>{m.content}</p>
          </div>
        ))}
        {busy && (
          <div className="flex">
            <p className={`${bubble} flex gap-1 bg-white py-4 ring-1 ring-black/5`} aria-label="Yazıyor">
              {[0, 150, 300].map((d) => (
                <span key={d} className="size-1.5 animate-bounce rounded-full bg-forest/50" style={{ animationDelay: `${d}ms` }} />
              ))}
            </p>
          </div>
        )}
        {chips.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2">
            {chips.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => send(c, true)}
                className="rounded-full border border-forest/30 bg-white px-3 py-1.5 text-xs text-forest transition-colors hover:bg-forest hover:text-white"
              >
                {c}
              </button>
            ))}
          </div>
        )}
        {sent ? (
          <p className="flex gap-2 rounded-xl bg-white p-3 text-sm font-light text-forest ring-1 ring-forest/15">
            <Check className="mt-0.5 size-4 shrink-0" /> Bilgileriniz ekibimize ulaştı. En kısa sürede size dönüş yapacağız.
          </p>
        ) : (
          formNote !== null && (
            <LeadForm
              note={formNote}
              metaPixelId={metaPixelId}
              onClose={() => setFormNote(null)}
              onSent={() => {
                setSent(true);
                setFormNote(null);
              }}
            />
          )
        )}
      </div>

      <div className="border-t border-black/10 p-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(text);
          }}
          className="flex items-center gap-2"
        >
          <input
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={800}
            placeholder="Mesajınızı yazın"
            aria-label="Mesajınız"
            data-clarity-mask="true"
            className="min-w-0 flex-1 rounded-full bg-neutral-100 px-4 py-2.5 text-base text-ink outline-none focus:ring-1 focus:ring-forest sm:text-sm"
          />
          <button type="submit" disabled={busy || !text.trim()} aria-label="Gönder" className="rounded-full bg-rust p-2.5 text-white disabled:opacity-40">
            <SendHorizontal className="size-5" strokeWidth={1.5} />
          </button>
        </form>
        <div className="mt-2 flex justify-between gap-2 px-1 text-[10px] text-ink/50">
          <Link href="/cerez-politikasi#sohbet" className="hover:text-forest">
            Gizlilik
          </Link>
          {!sent && (
            <button type="button" onClick={() => setFormNote((n) => n ?? leadNote(bot))} className="hover:text-forest">
              Beni arayın
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function LeadForm({
  note,
  metaPixelId,
  onSent,
  onClose,
}: {
  note: string;
  metaPixelId?: string;
  onSent: () => void;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(submitContact, {});
  // Kontrollü alanlar: hata dönünce React formu sıfırlamasın
  const [values, setValues] = useState({ name: "", phone: "", email: "", message: note });

  useEffect(() => {
    if (!state.ok) return;
    if (state.appointmentRecorded && metaPixelId && /^\d+$/.test(metaPixelId) && hasConsent("pazarlama"))
      trackAppointment(metaPixelId);
    onSent();
    // Yalnızca gönderim sonucu değişince
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const field = (name: keyof typeof values) => ({
    name,
    value: values[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValues((v) => ({ ...v, [name]: e.target.value })),
    className:
      "w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-base text-ink outline-none focus:border-forest sm:text-sm",
    "data-clarity-mask": "true",
  });

  return (
    <form action={action} className="space-y-2 rounded-xl bg-white p-3 ring-1 ring-forest/20">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-forest">Size nasıl ulaşalım?</p>
        <button type="button" onClick={onClose} aria-label="Formu kapat" className="text-ink/40 hover:text-ink">
          <X className="size-4" />
        </button>
      </div>
      <input {...field("name")} required autoComplete="name" placeholder="Ad soyad" aria-label="Ad soyad" />
      <input {...field("phone")} type="tel" autoComplete="tel" placeholder="Telefon" aria-label="Telefon" />
      <input {...field("email")} type="email" autoComplete="email" placeholder="E-posta (telefon yazdıysanız şart değil)" aria-label="E-posta" />
      <textarea {...field("message")} rows={3} placeholder="Projeniz" aria-label="Projeniz" />
      {/* Bot tuzağı: gerçek kullanıcı görmez */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      {state.error && <p className="text-xs text-rust">{state.error}</p>}
      <button type="submit" disabled={pending} className="w-full rounded-lg bg-rust py-2.5 text-sm text-white disabled:opacity-60">
        {pending ? "Gönderiliyor…" : "Gönder"}
      </button>
      <p className="text-[10px] leading-snug text-ink/50">
        Bilgileriniz yalnızca size dönüş yapmak için kullanılır.{" "}
        <Link href="/cerez-politikasi" className="hover:text-forest">
          Aydınlatma metni
        </Link>
      </p>
    </form>
  );
}
