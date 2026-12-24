import * as Dialog from "@radix-ui/react-dialog";

import MaterialSymbol from "@/components/home/MaterialSymbol";
import { RATING_WORDS, useRateTechnician } from "@/hooks/use-rate-technician";
import { cn } from "@/lib/utils";

interface TechnicianRatingDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  requestId: string;
  technicianId: string;
  technicianName: string;
  /** The stars already tapped on the page, so the sheet opens with them chosen. */
  initialRating?: number;
  /** What was done and when: "Towing · Maruti Swift · 1 Oct". */
  detail?: string;
  onSuccess?: () => void;
}

/** Rating a technician after a finished request: stars, an optional note, and Send. */
const TechnicianRatingDialog = ({
  isOpen,
  onOpenChange,
  requestId,
  technicianId,
  technicianName,
  initialRating = 0,
  detail,
  onSuccess,
}: TechnicianRatingDialogProps) => {
  const { rating, setRating, comment, setComment, isSubmitting, handleSubmit } = useRateTechnician({
    isOpen,
    requestId,
    technicianId,
    initialRating,
    onSent: () => {
      onOpenChange(false);
      onSuccess?.();
    },
  });

  return (
    <Dialog.Root open={isOpen} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="rq-sheet-scrim" />
        <Dialog.Content className="rq-sheet rq-rate" aria-describedby={undefined}>
          <div className="rq-sheet-grab" aria-hidden="true" />
          <Dialog.Title className="rq-sheet-title">How was {technicianName}?</Dialog.Title>
          {detail ? <p className="rq-sheet-sub">{detail}</p> : null}
          <div className="rq-rate-stars" role="radiogroup" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                role="radio"
                aria-checked={rating === star}
                aria-label={`${star} ${star === 1 ? "star" : "stars"}`}
                className={cn("rq-rate-star", star <= rating && "is-on")}
                onClick={() => setRating(star)}
              >
                <MaterialSymbol name="star" />
              </button>
            ))}
          </div>
          <p className="rq-rate-word" aria-live="polite">{RATING_WORDS[rating]}</p>
          <textarea
            className="rq-rate-note"
            aria-label="Anything to add? You can leave this empty"
            placeholder="Anything to add? (you can skip this)"
            value={comment}
            onChange={(event) => setComment(event.target.value)}
          />
          <button type="button" className="rq-btn rq-btn-block rq-press" disabled={isSubmitting || rating === 0} onClick={() => void handleSubmit()}>
            {isSubmitting ? "Sending…" : "Send rating"}
          </button>
          <Dialog.Close className="rq-text-btn rq-btn-block" disabled={isSubmitting}>Not now</Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

export default TechnicianRatingDialog;
