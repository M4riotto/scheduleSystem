import { Paperclip } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/utils/format";

export type ThreadMessage = Prisma.TicketMessageGetPayload<{ include: { attachments: true } }>;

function formatSize(bytes: number) {
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
}

/** Conversa do chamado. viewer = quem está vendo (alinha as próprias mensagens à direita) */
export function TicketThread({ messages, viewer }: { messages: ThreadMessage[]; viewer: "ADMIN" | "CLIENT" }) {
  return (
    <ol className="space-y-4">
      {messages.map((message) => {
        if (message.authorType === "SYSTEM") {
          return (
            <li key={message.id} className="text-center text-xs text-muted-foreground">
              {message.body} · {formatDateTime(message.createdAt)}
            </li>
          );
        }
        const mine = message.authorType === viewer;
        return (
          <li key={message.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
            <div
              className={cn(
                "max-w-[85%] rounded-2xl border px-4 py-3 text-sm",
                mine ? "border-primary/20 bg-primary/10" : "border-border bg-card",
                message.isInternal && "border-dashed border-warning/50 bg-warning/5",
              )}
            >
              <p className="mb-1 text-xs text-muted-foreground">
                <strong className="text-foreground">{message.authorName}</strong> · {formatDateTime(message.createdAt)}
                {message.isInternal && <span className="ml-1 font-semibold text-warning">· nota interna</span>}
              </p>
              {/* Texto do usuário renderizado como texto puro (React escapa HTML) */}
              <p className="whitespace-pre-wrap break-words">{message.body}</p>
              {message.attachments.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {message.attachments.map((attachment) => (
                    <li key={attachment.id}>
                      <a
                        href={`/api/files/attachment/${attachment.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
                      >
                        <Paperclip className="size-3.5" /> {attachment.fileName} ({formatSize(attachment.fileSize)})
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
