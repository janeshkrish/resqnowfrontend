import { useEffect, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { sendReview } from "@/lib/reviews";

export const RATING_WORDS = ["Tap a star", "Poor", "Fair", "Good", "Very good", "Excellent"];

type Options = { isOpen: boolean; requestId: string; technicianId: string; /** The stars already tapped on the page. */ initialRating: number; onSent: () => void };

/** Rating a technician after a finished request: stars, an optional note, and sending both. Shared by the phone page and the desktop page. */
export function useRateTechnician({ isOpen, requestId, technicianId, initialRating, onSent }: Options) {
  const [rating, setRating] = useState(initialRating);
  const [comment, setComment] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Each time the sheet opens it starts from the stars tapped on the page, with an empty note.
  useEffect(() => {
    if (isOpen) {
      setRating(initialRating);
      setComment("");
    }
  }, [isOpen, initialRating, requestId]);

  const handleSubmit = async () => {
    if (rating === 0) {
      toast.error("Please provide a rating");
      return;
    }

    try {
      setIsSubmitting(true);
      toast.success(await sendReview({ technicianId, requestId, rating, comment }));
      onSent();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to submit rating";
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return { rating, setRating, comment, setComment, isSubmitting, handleSubmit };
}
